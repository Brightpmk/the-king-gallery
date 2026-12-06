"use client";

import { useRef, type KeyboardEvent } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { ThemePreference, ThemeScope } from "@/lib/theme";

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  ariaLabel: string;
  Icon: typeof Sun;
}> = [
  {
    value: "light",
    label: "Light",
    ariaLabel: "โหมดสว่าง (Light)",
    Icon: Sun
  },
  {
    value: "dark",
    label: "Dark",
    ariaLabel: "โหมดมืด (Dark)",
    Icon: Moon
  },
  {
    value: "system",
    label: "System",
    ariaLabel: "ตามระบบ (System)",
    Icon: Monitor
  }
];

export type ThemeSwitcherProps = {
  /**
   * Optional explicit scope override. Omit to follow the active route scope
   * (`storefront` or `admin`), or pass `"admin"` inside the admin shell.
   */
  scope?: ThemeScope;
  className?: string;
  ariaLabel?: string;
};

export function ThemeSwitcher({
  scope,
  className,
  ariaLabel = "เลือกธีมการแสดงผล"
}: ThemeSwitcherProps) {
  const { preference, hydrated, setPreference } = useTheme(scope);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIndex = hydrated
    ? THEME_OPTIONS.findIndex((option) => option.value === preference)
    : -1;

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    let targetIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      targetIndex = (currentIndex + 1) % THEME_OPTIONS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      targetIndex =
        (currentIndex - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    } else if (event.key === "Home") {
      targetIndex = 0;
    } else if (event.key === "End") {
      targetIndex = THEME_OPTIONS.length - 1;
    }

    if (targetIndex === null) {
      return;
    }

    event.preventDefault();
    const nextOption = THEME_OPTIONS[targetIndex];
    if (!nextOption) {
      return;
    }
    setPreference(nextOption.value);
    buttonRefs.current[targetIndex]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={className ? `theme-switcher ${className}` : "theme-switcher"}
    >
      {THEME_OPTIONS.map((option, index) => {
        const isSelected = hydrated && option.value === preference;
        const tabIndex =
          activeIndex === -1
            ? index === 0
              ? 0
              : -1
            : isSelected
              ? 0
              : -1;
        const Icon = option.Icon;

        return (
          <button
            key={option.value}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={option.ariaLabel}
            title={option.ariaLabel}
            tabIndex={tabIndex}
            data-active={isSelected ? "true" : "false"}
            className="theme-switcher-option"
            onClick={() => setPreference(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
            <span className="theme-switcher-label">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
