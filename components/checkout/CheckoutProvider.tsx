"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/components/CartProvider";
import {
  getUniversityCartBySlug,
  type UniversityCart
} from "@/lib/domain/cart";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import type { StoreConfirmedOrder } from "@/lib/storefront/types";
import { usePaymentSlipUpload, type PaymentSlipUpload } from "./usePaymentSlipUpload";

export type CheckoutCustomerDetails = {
  fullName: string;
  phone: string;
  instagram: string;
  deliveryMethod: DeliveryMethod;
  shippingAddress: string;
  pickupPointId: string;
};

export type CheckoutPaymentDraft = {
  /** Bangkok local date YYYY-MM-DD */
  transferDate: string;
  /** Bangkok local time HH:mm */
  transferTime: string;
  slipFile: File | null;
  slipPreviewUrl: string;
};

export type UniversityCheckoutSession = {
  details: CheckoutCustomerDetails;
  payment: CheckoutPaymentDraft;
  submissionKey: string;
};

export type ActiveCheckoutCartResolution =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "select_university"; carts: UniversityCart[] }
  | {
      status: "missing_university";
      requestedSlug: string;
      remainingCarts: UniversityCart[];
    }
  | { status: "ready"; universityCart: UniversityCart };

type CheckoutContextValue = {
  confirmedOrder: StoreConfirmedOrder | null;
  getSession: (universitySlug: string) => UniversityCheckoutSession;
  updateDetails: (
    universitySlug: string,
    patch: Partial<CheckoutCustomerDetails>
  ) => void;
  updateTransferDateTime: (
    universitySlug: string,
    patch: {
      transferDate?: string;
      transferTime?: string;
    }
  ) => void;
  setSlipFile: (universitySlug: string, file: File | null) => void;
  getSlipUpload: (universitySlug: string) => PaymentSlipUpload;
  retrySlipUpload: (universitySlug: string) => void;
  resetSlipUpload: (universitySlug: string) => void;
  setConfirmedOrder: (order: StoreConfirmedOrder | null) => void;
  clearEphemeralCheckout: (universitySlug?: string) => void;
};

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

function generateSubmissionKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getTodayBangkokDate(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === "year")?.value ?? "";
    const month = parts.find((p) => p.type === "month")?.value ?? "";
    const day = parts.find((p) => p.type === "day")?.value ?? "";
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback below.
  }
  return "";
}

function createInitialDetails(): CheckoutCustomerDetails {
  return {
    fullName: "",
    phone: "",
    instagram: "",
    deliveryMethod: "shipping",
    shippingAddress: "",
    pickupPointId: ""
  };
}

function createInitialPayment(): CheckoutPaymentDraft {
  return {
    transferDate: getTodayBangkokDate(),
    transferTime: "",
    slipFile: null,
    slipPreviewUrl: ""
  };
}

function createInitialSession(): UniversityCheckoutSession {
  return {
    details: createInitialDetails(),
    payment: createInitialPayment(),
    submissionKey: generateSubmissionKey()
  };
}

const EMPTY_CHECKOUT_SESSION: UniversityCheckoutSession = {
  details: {
    fullName: "",
    phone: "",
    instagram: "",
    deliveryMethod: "shipping",
    shippingAddress: "",
    pickupPointId: ""
  },
  payment: {
    transferDate: "",
    transferTime: "",
    slipFile: null,
    slipPreviewUrl: ""
  },
  submissionKey: ""
};

function normalizeSlugKey(slug: string): string {
  return slug.trim().toLowerCase() || "__default__";
}

/**
 * Ephemeral in-memory checkout provider mounted at `/checkout/layout.tsx`.
 *
 * Scopes customer contact, delivery/pickup selection, transfer date/time,
 * payment slip File/preview, and idempotent submissionKey strictly per
 * university slug without EVER writing PII or payment slips to localStorage.
 */
export function CheckoutProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<
    Record<string, UniversityCheckoutSession>
  >({});
  const sessionsRef = useRef(sessions);
  const [confirmedOrder, setConfirmedOrder] =
    useState<StoreConfirmedOrder | null>(null);
  const { uploads, startUpload, resetUpload, idleUpload } = usePaymentSlipUpload();
  const uploadsRef = useRef(uploads);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    uploadsRef.current = uploads;
  }, [uploads]);

  const previewUrlsRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const map = previewUrlsRef.current;
    return () => {
      for (const url of map.values()) {
        URL.revokeObjectURL(url);
      }
      map.clear();
    };
  }, []);

  const getSession = useCallback(
    (universitySlug: string): UniversityCheckoutSession => {
      const key = normalizeSlugKey(universitySlug);
      return sessions[key] ?? EMPTY_CHECKOUT_SESSION;
    },
    [sessions]
  );

  const updateDetails = useCallback(
    (universitySlug: string, patch: Partial<CheckoutCustomerDetails>) => {
      const key = normalizeSlugKey(universitySlug);
      setSessions((prev) => {
        const base = prev[key] ?? createInitialSession();
        return {
          ...prev,
          [key]: {
            ...base,
            details: { ...base.details, ...patch }
          }
        };
      });
    },
    []
  );

  const updateTransferDateTime = useCallback(
    (
      universitySlug: string,
      patch: { transferDate?: string; transferTime?: string }
    ) => {
      const key = normalizeSlugKey(universitySlug);
      setSessions((prev) => {
        const base = prev[key] ?? createInitialSession();
        return {
          ...prev,
          [key]: {
            ...base,
            payment: {
              ...base.payment,
              ...(patch.transferDate !== undefined
                ? { transferDate: patch.transferDate }
                : {}),
              ...(patch.transferTime !== undefined
                ? { transferTime: patch.transferTime }
                : {})
            }
          }
        };
      });
    },
    []
  );

  const setSlipFile = useCallback(
    (universitySlug: string, file: File | null) => {
      const key = normalizeSlugKey(universitySlug);
      const existingSession = sessionsRef.current[key];
      const submissionKey =
        existingSession?.submissionKey || generateSubmissionKey();
      const prevUrl = previewUrlsRef.current.get(key);
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
        previewUrlsRef.current.delete(key);
      }

      const nextPreview = file ? URL.createObjectURL(file) : "";
      if (nextPreview) {
        previewUrlsRef.current.set(key, nextPreview);
      }

      setSessions((prev) => {
        const base = prev[key] ?? createInitialSession();
        return {
          ...prev,
          [key]: {
            ...base,
            payment: {
              ...base.payment,
              slipFile: file,
              slipPreviewUrl: nextPreview
            },
            submissionKey
          }
        };
      });

      if (file) {
        void startUpload(key, submissionKey, file, {
          onFileOptimized: (optimizedFile) => {
            setSessions((prev) => {
              const current = prev[key];
              if (!current || current.payment.slipFile !== file) {
                return prev;
              }
              return {
                ...prev,
                [key]: {
                  ...current,
                  payment: {
                    ...current.payment,
                    slipFile: optimizedFile
                  }
                }
              };
            });
          }
        });
      } else {
        resetUpload(key);
      }
    },
    [resetUpload, startUpload]
  );

  const getSlipUpload = useCallback(
    (slug: string) => uploads[normalizeSlugKey(slug)] ?? idleUpload,
    [idleUpload, uploads]
  );

  const retrySlipUpload = useCallback(
    (slug: string) => {
      const key = normalizeSlugKey(slug);
      const session = sessionsRef.current[key];
      const upload = uploadsRef.current[key];
      if (
        session?.payment.slipFile &&
        upload?.status !== "optimizing" &&
        upload?.status !== "uploading"
      ) {
        const submissionKey = session.submissionKey || generateSubmissionKey();
        void startUpload(key, submissionKey, session.payment.slipFile, {
          retryUploadId:
            upload?.status === "failed" ? upload.retryUploadId : undefined,
          forceRetry: true
        });
      }
    },
    [startUpload]
  );

  const resetSlipUpload = useCallback((slug: string) => {
    resetUpload(normalizeSlugKey(slug));
  }, [resetUpload]);

  const clearEphemeralCheckout = useCallback((universitySlug?: string) => {
    if (universitySlug) {
      const key = normalizeSlugKey(universitySlug);
      resetUpload(key);
      const prevUrl = previewUrlsRef.current.get(key);
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
        previewUrlsRef.current.delete(key);
      }
      setSessions((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }

    for (const url of previewUrlsRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    previewUrlsRef.current.clear();
    resetUpload();
    setSessions({});
  }, [resetUpload]);

  const value = useMemo<CheckoutContextValue>(
    () => ({
      confirmedOrder,
      getSession,
      updateDetails,
      updateTransferDateTime,
      setSlipFile,
      getSlipUpload,
      retrySlipUpload,
      resetSlipUpload,
      setConfirmedOrder,
      clearEphemeralCheckout
    }),
    [
      confirmedOrder,
      getSession,
      updateDetails,
      updateTransferDateTime,
      setSlipFile,
      getSlipUpload,
      retrySlipUpload,
      resetSlipUpload,
      clearEphemeralCheckout
    ]
  );

  return (
    <CheckoutContext.Provider value={value}>
      {children}
    </CheckoutContext.Provider>
  );
}

export function useCheckout(): CheckoutContextValue {
  const ctx = useContext(CheckoutContext);
  if (!ctx) {
    throw new Error("useCheckout must be used within CheckoutProvider.");
  }
  return ctx;
}

/**
 * Resolves the single active `UniversityCart` for the current checkout step
 * from `?university=<slug>`, falling back automatically when exactly one
 * university cart exists, or prompting university selection when multiple exist.
 */
export function useActiveCheckoutCart(): ActiveCheckoutCartResolution {
  const searchParams = useSearchParams();
  const { hydrated, cart, universityCarts } = useCart();

  return useMemo<ActiveCheckoutCartResolution>(() => {
    if (!hydrated) {
      return { status: "loading" };
    }

    if (universityCarts.length === 0) {
      return { status: "empty" };
    }

    const requestedSlug = (searchParams.get("university") ?? "").trim();

    if (requestedSlug) {
      const matched = getUniversityCartBySlug(cart, requestedSlug);
      if (matched) {
        return { status: "ready", universityCart: matched };
      }
      return {
        status: "missing_university",
        requestedSlug,
        remainingCarts: universityCarts
      };
    }

    if (universityCarts.length === 1 && universityCarts[0]) {
      return { status: "ready", universityCart: universityCarts[0] };
    }

    return { status: "select_university", carts: universityCarts };
  }, [hydrated, cart, universityCarts, searchParams]);
}

export function buildCheckoutStepHref(
  step: "customize" | "details" | "payment" | "review",
  universitySlug: string
): string {
  return `/checkout/${step}?university=${encodeURIComponent(universitySlug)}`;
}
