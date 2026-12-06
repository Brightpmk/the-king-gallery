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
import type { DeliveryMethod } from "@/lib/domain/pricing";
import type { StoreConfirmedOrder } from "@/lib/storefront/types";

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

type CheckoutContextValue = {
  details: CheckoutCustomerDetails;
  payment: CheckoutPaymentDraft;
  submissionKey: string;
  confirmedOrder: StoreConfirmedOrder | null;
  updateDetails: (patch: Partial<CheckoutCustomerDetails>) => void;
  updateTransferDateTime: (patch: {
    transferDate?: string;
    transferTime?: string;
  }) => void;
  setSlipFile: (file: File | null) => void;
  rotateSubmissionKey: () => void;
  setConfirmedOrder: (order: StoreConfirmedOrder | null) => void;
  clearEphemeralCheckout: () => void;
};

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

function generateSubmissionKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `kg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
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

/**
 * Ephemeral in-memory checkout provider mounted at `/checkout/layout.tsx`.
 *
 * Preserves customer contact, delivery/pickup selection, transfer date/time,
 * payment slip File/preview, idempotent submissionKey, and confirmed order
 * receipt across `/checkout/*` step navigation without EVER writing customer
 * PII, addresses, transfer timestamps, or slips to localStorage.
 */
export function CheckoutProvider({ children }: { children: ReactNode }) {
  const [details, setDetails] = useState<CheckoutCustomerDetails>(
    createInitialDetails
  );
  const [payment, setPayment] = useState<CheckoutPaymentDraft>(
    createInitialPayment
  );
  const [submissionKey, setSubmissionKey] = useState<string>(
    generateSubmissionKey
  );
  const [confirmedOrder, setConfirmedOrder] =
    useState<StoreConfirmedOrder | null>(null);

  const previewUrlRef = useRef<string>("");

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = "";
      }
    };
  }, []);

  const rotateSubmissionKey = useCallback(() => {
    setSubmissionKey(generateSubmissionKey());
  }, []);

  const updateDetails = useCallback(
    (patch: Partial<CheckoutCustomerDetails>) => {
      setDetails((prev) => ({ ...prev, ...patch }));
      setSubmissionKey(generateSubmissionKey());
    },
    []
  );

  const updateTransferDateTime = useCallback(
    (patch: { transferDate?: string; transferTime?: string }) => {
      setPayment((prev) => ({
        ...prev,
        ...(patch.transferDate !== undefined
          ? { transferDate: patch.transferDate }
          : {}),
        ...(patch.transferTime !== undefined
          ? { transferTime: patch.transferTime }
          : {})
      }));
      setSubmissionKey(generateSubmissionKey());
    },
    []
  );

  const setSlipFile = useCallback((file: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }

    const nextPreview = file ? URL.createObjectURL(file) : "";
    previewUrlRef.current = nextPreview;

    setPayment((prev) => ({
      ...prev,
      slipFile: file,
      slipPreviewUrl: nextPreview
    }));
    setSubmissionKey(generateSubmissionKey());
  }, []);

  const clearEphemeralCheckout = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
    setDetails(createInitialDetails());
    setPayment(createInitialPayment());
    setSubmissionKey(generateSubmissionKey());
  }, []);

  const value = useMemo<CheckoutContextValue>(
    () => ({
      details,
      payment,
      submissionKey,
      confirmedOrder,
      updateDetails,
      updateTransferDateTime,
      setSlipFile,
      rotateSubmissionKey,
      setConfirmedOrder,
      clearEphemeralCheckout
    }),
    [
      details,
      payment,
      submissionKey,
      confirmedOrder,
      updateDetails,
      updateTransferDateTime,
      setSlipFile,
      rotateSubmissionKey,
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
