"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from "react";
import type { StoreOrderRules } from "@/lib/storefront/types";

type BagDrawerContextValue = {
  isOpen: boolean;
  lastAddedLabel: string | null;
  lastAddedUniversityId: string | null;
  rules: StoreOrderRules | null;
  openBag: (options?: {
    addedLabel?: string;
    addedUniversityId?: string;
    rules?: StoreOrderRules;
  }) => void;
  closeBag: () => void;
  setRules: (rules: StoreOrderRules) => void;
};

const BagDrawerContext = createContext<BagDrawerContextValue | null>(null);

export function BagDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [lastAddedLabel, setLastAddedLabel] = useState<string | null>(null);
  const [lastAddedUniversityId, setLastAddedUniversityId] = useState<
    string | null
  >(null);
  const [rules, setRulesState] = useState<StoreOrderRules | null>(null);

  const openBag = useCallback(
    (options?: {
      addedLabel?: string;
      addedUniversityId?: string;
      rules?: StoreOrderRules;
    }) => {
      if (options?.rules) {
        setRulesState(options.rules);
      }
      setLastAddedLabel(options?.addedLabel ?? null);
      setLastAddedUniversityId(options?.addedUniversityId ?? null);
      setIsOpen(true);
    },
    []
  );

  const closeBag = useCallback(() => {
    setIsOpen(false);
  }, []);

  const setRules = useCallback((next: StoreOrderRules) => {
    setRulesState(next);
  }, []);

  const value = useMemo<BagDrawerContextValue>(
    () => ({
      isOpen,
      lastAddedLabel,
      lastAddedUniversityId,
      rules,
      openBag,
      closeBag,
      setRules
    }),
    [
      isOpen,
      lastAddedLabel,
      lastAddedUniversityId,
      rules,
      openBag,
      closeBag,
      setRules
    ]
  );

  return (
    <BagDrawerContext.Provider value={value}>
      {children}
    </BagDrawerContext.Provider>
  );
}

export function useBagDrawer(): BagDrawerContextValue {
  const ctx = useContext(BagDrawerContext);
  if (!ctx) {
    throw new Error("useBagDrawer must be used within BagDrawerProvider.");
  }
  return ctx;
}
