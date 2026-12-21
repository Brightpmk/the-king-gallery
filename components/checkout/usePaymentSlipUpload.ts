"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { optimizePaymentSlipForUpload } from "@/lib/media/client-image-optimizer";
import { validatePaymentSlipClientFile } from "@/lib/media/limits";

export type PaymentSlipUpload =
  | { status: "idle" }
  | { status: "optimizing" | "uploading" }
  | { status: "failed"; retryUploadId?: string; errorMessage?: string }
  | { status: "ready"; uploadId: string; expiresAt: number };

const IDLE: PaymentSlipUpload = { status: "idle" };

type ActiveAttempt = {
  seq: number;
  sourceFile: File;
  uploadFile: File | null;
  controller: AbortController;
  timeoutId: ReturnType<typeof setTimeout>;
};

const UPLOAD_TIMEOUT_MS = 120_000;

export function usePaymentSlipUpload() {
  const [uploads, setUploads] = useState<Record<string, PaymentSlipUpload>>({});
  const activeAttempts = useRef(new Map<string, ActiveAttempt>());
  const latestSeqByKey = useRef(new Map<string, number>());
  const completedSourceFileByKey = useRef(new Map<string, File>());
  const optimizedFileByKey = useRef(new Map<string, File>());
  const expiryTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const cancel = useCallback((key: string) => {
    const nextSeq = (latestSeqByKey.current.get(key) ?? 0) + 1;
    latestSeqByKey.current.set(key, nextSeq);

    const active = activeAttempts.current.get(key);
    if (active) {
      clearTimeout(active.timeoutId);
      active.controller.abort();
      activeAttempts.current.delete(key);
    }

    const expiryTimer = expiryTimers.current.get(key);
    if (expiryTimer) {
      clearTimeout(expiryTimer);
      expiryTimers.current.delete(key);
    }
  }, []);

  useEffect(() => {
    const attempts = activeAttempts.current;
    const timers = expiryTimers.current;
    return () => {
      for (const attempt of attempts.values()) {
        clearTimeout(attempt.timeoutId);
        attempt.controller.abort();
      }
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      attempts.clear();
      timers.clear();
    };
  }, []);

  const resetUpload = useCallback(
    (key?: string) => {
      if (key === undefined) {
        const allKeys = new Set([
          ...activeAttempts.current.keys(),
          ...expiryTimers.current.keys(),
          ...completedSourceFileByKey.current.keys(),
          ...optimizedFileByKey.current.keys()
        ]);
        for (const activeKey of allKeys) {
          cancel(activeKey);
        }
        completedSourceFileByKey.current.clear();
        optimizedFileByKey.current.clear();
        setUploads({});
        return;
      }

      cancel(key);
      completedSourceFileByKey.current.delete(key);
      optimizedFileByKey.current.delete(key);
      setUploads((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    [cancel]
  );

  const startUpload = useCallback(
    async (
      key: string,
      submissionKey: string,
      sourceFile: File,
      options?: {
        retryUploadId?: string;
        forceRetry?: boolean;
        onFileOptimized?: (optimizedFile: File) => void;
      }
    ) => {
      const active = activeAttempts.current.get(key);
      if (active && active.sourceFile === sourceFile) {
        return;
      }
      if (
        !options?.forceRetry &&
        completedSourceFileByKey.current.get(key) === sourceFile
      ) {
        return;
      }

      cancel(key);
      completedSourceFileByKey.current.delete(key);

      const seq = (latestSeqByKey.current.get(key) ?? 0) + 1;
      latestSeqByKey.current.set(key, seq);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, UPLOAD_TIMEOUT_MS);

      const attempt: ActiveAttempt = {
        seq,
        sourceFile,
        uploadFile: null,
        controller,
        timeoutId
      };
      activeAttempts.current.set(key, attempt);

      const isCurrent = () =>
        latestSeqByKey.current.get(key) === seq &&
        activeAttempts.current.get(key) === attempt;

      const started = performance.now();
      let latestUploadId = options?.retryUploadId;

      try {
        // Reuse already-optimized file on retry to avoid redundant re-encoding.
        let fileToUpload =
          options?.forceRetry ? optimizedFileByKey.current.get(key) ?? null : null;

        if (!fileToUpload) {
          setUploads((prev) => ({ ...prev, [key]: { status: "optimizing" } }));

          const optStarted = performance.now();
          const optimized = await optimizePaymentSlipForUpload(sourceFile);
          try {
            performance.measure("checkout:slip-optimization", { start: optStarted });
          } catch {
            // Ignore Performance API measurement limitations in older browsers.
          }

          if (!isCurrent()) return;

          if (!optimized.ok) {
            setUploads((prev) => ({
              ...prev,
              [key]: { status: "failed", errorMessage: optimized.message }
            }));
            return;
          }

          const clientCheck = validatePaymentSlipClientFile(optimized.file);
          if (!clientCheck.ok) {
            setUploads((prev) => ({
              ...prev,
              [key]: { status: "failed", errorMessage: clientCheck.message }
            }));
            return;
          }

          fileToUpload = optimized.file;
          optimizedFileByKey.current.set(key, fileToUpload);
          if (optimized.optimized && options?.onFileOptimized) {
            options.onFileOptimized(fileToUpload);
          }
        }

        attempt.uploadFile = fileToUpload;
        if (!isCurrent()) return;

        setUploads((prev) => ({ ...prev, [key]: { status: "uploading" } }));

        const authorization = await fetch("/api/checkout/payment-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            submissionKey,
            mimeType: fileToUpload.type,
            bytes: fileToUpload.size,
            retryUploadId: options?.retryUploadId
          }),
          signal: controller.signal
        });

        if (!authorization.ok) {
          const errPayload = (await authorization.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new Error(
            errPayload?.message ||
              "ไม่สามารถเตรียมการอัปโหลดสลิปได้ กรุณาลองอีกครั้ง"
          );
        }

        const { uploadId, expiresAt, uploadUrl } = (await authorization.json()) as {
          uploadId: string;
          expiresAt: string;
          uploadUrl: string | null;
        };
        latestUploadId = uploadId;

        if (!isCurrent()) return;

        if (uploadUrl) {
          const putStarted = performance.now();
          const response = await fetch(uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": fileToUpload.type },
            body: fileToUpload,
            credentials: "omit",
            referrerPolicy: "no-referrer",
            redirect: "error",
            signal: controller.signal
          });
          if (!response.ok) {
            throw new Error("อัปโหลดไฟล์สลิปไม่สำเร็จ กรุณาลองอีกครั้ง");
          }
          await response.arrayBuffer();
          try {
            performance.measure("checkout:slip-put", { start: putStarted });
          } catch {
            // Ignore Performance API limitations.
          }
        }

        const end = performance.now();
        try {
          performance.measure("checkout:slip-authorization-and-upload", {
            start: started,
            end
          });
        } catch {
          // Ignore Performance API limitations.
        }

        if (!isCurrent()) return;

        const expires = Date.parse(expiresAt);
        if (!Number.isFinite(expires) || expires <= Date.now()) {
          throw new Error("สลิปการชำระเงินหมดอายุแล้ว กรุณาอัปโหลดอีกครั้ง");
        }

        completedSourceFileByKey.current.set(key, sourceFile);
        setUploads((prev) => ({
          ...prev,
          [key]: { status: "ready", uploadId, expiresAt: expires }
        }));

        const expiryTimer = setTimeout(() => {
          expiryTimers.current.delete(key);
          completedSourceFileByKey.current.delete(key);
          if (latestSeqByKey.current.get(key) === seq) {
            setUploads((prev) => ({
              ...prev,
              [key]: {
                status: "failed",
                errorMessage:
                  "สลิปการชำระเงินหมดอายุแล้ว กรุณากดลองอัปโหลดอีกครั้ง"
              }
            }));
          }
        }, Math.max(1_000, expires - Date.now()));
        expiryTimers.current.set(key, expiryTimer);
      } catch (error) {
        if (!isCurrent()) return;
        const isAbort =
          error instanceof Error && error.name === "AbortError";
        const message = isAbort
          ? "การอัปโหลดสลิปหมดเวลา กรุณากดลองอัปโหลดอีกครั้ง"
          : error instanceof Error && error.message
            ? error.message
            : "ไม่สามารถอัปโหลดสลิปได้ กรุณาลองอีกครั้ง";
        setUploads((prev) => ({
          ...prev,
          [key]: {
            status: "failed",
            retryUploadId: latestUploadId,
            errorMessage: message
          }
        }));
      } finally {
        clearTimeout(timeoutId);
        if (activeAttempts.current.get(key) === attempt) {
          activeAttempts.current.delete(key);
        }
      }
    },
    [cancel]
  );

  return { uploads, startUpload, resetUpload, idleUpload: IDLE };
}
