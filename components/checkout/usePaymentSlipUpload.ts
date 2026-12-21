"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type PaymentSlipUpload =
  | { status: "idle" | "uploading" }
  | { status: "failed"; retryUploadId?: string }
  | { status: "ready"; uploadId: string; expiresAt: number };

const IDLE = { status: "idle" } as const;

export function usePaymentSlipUpload() {
  const [uploads, setUploads] = useState<Record<string, PaymentSlipUpload>>({});
  const requests = useRef(new Map<string, { file: File; controller: AbortController }>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const cancel = useCallback((key: string) => {
    requests.current.get(key)?.controller.abort();
    requests.current.delete(key);
    clearTimeout(timers.current.get(key));
    timers.current.delete(key);
  }, []);

  useEffect(() => {
    const activeRequests = requests.current;
    const activeTimers = timers.current;
    return () => {
      for (const request of activeRequests.values()) request.controller.abort();
      for (const timer of activeTimers.values()) clearTimeout(timer);
      activeRequests.clear();
      activeTimers.clear();
    };
  }, []);

  const resetUpload = useCallback((key?: string) => {
    if (key === undefined) {
      for (const active of new Set([...requests.current.keys(), ...timers.current.keys()])) {
        cancel(active);
      }
      setUploads({});
      return;
    }
    cancel(key);
    setUploads((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, [cancel]);

  const startUpload = useCallback(async (
    key: string,
    submissionKey: string,
    file: File,
    retryUploadId?: string
  ) => {
    if (requests.current.get(key)?.file === file) return;
    cancel(key);
    const controller = new AbortController();
    const attempt = { file, controller };
    requests.current.set(key, attempt);
    setUploads((prev) => ({ ...prev, [key]: { status: "uploading" } }));
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]);
    const started = performance.now();
    let latestUploadId = retryUploadId;
    try {
      const authorization = await fetch("/api/checkout/payment-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionKey, mimeType: file.type, bytes: file.size, retryUploadId }),
        signal
      });
      if (!authorization.ok) throw new Error("Payment upload authorization failed.");
      const { uploadId, expiresAt, uploadUrl } = await authorization.json() as {
        uploadId: string;
        expiresAt: string;
        uploadUrl: string | null;
      };
      latestUploadId = uploadId;
      if (uploadUrl) {
        const putStarted = performance.now();
        const response = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
          signal
        });
        if (!response.ok) throw new Error("Payment upload failed.");
        await response.arrayBuffer();
        performance.measure("checkout:slip-put", { start: putStarted });
      }
      const end = performance.now();
      performance.measure("checkout:slip-authorization-and-upload", { start: started, end });
      if (requests.current.get(key) !== attempt) return;
      const expires = Date.parse(expiresAt);
      if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error("Payment upload expired.");
      setUploads((prev) => ({ ...prev, [key]: { status: "ready", uploadId, expiresAt: expires } }));
      timers.current.set(key, setTimeout(() => {
        timers.current.delete(key);
        setUploads((prev) => ({ ...prev, [key]: { status: "failed" } }));
      }, expires - Date.now()));
    } catch {
      if (requests.current.get(key) === attempt) {
        setUploads((prev) => ({ ...prev, [key]: { status: "failed", retryUploadId: latestUploadId } }));
      }
    } finally {
      if (requests.current.get(key) === attempt) requests.current.delete(key);
    }
  }, [cancel]);

  return { uploads, startUpload, resetUpload, idleUpload: IDLE };
}
