import type { ReactNode } from "react";
import { Anuphan, Bodoni_Moda, Noto_Serif_Thai } from "next/font/google";
import "@/styles/flagship.css";

/**
 * Type: Bodoni Moda carries the brand (it speaks the same high-contrast
 * language as the official K monogram); Noto Serif Thai is its Thai
 * counterpart so Thai headlines keep a serif voice; Anuphan sets all running
 * text and interface labels in both scripts.
 */
const display = Bodoni_Moda({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--kg-f-display",
  display: "swap"
});

const thaiSerif = Noto_Serif_Thai({
  subsets: ["thai"],
  weight: ["300", "400", "500"],
  variable: "--kg-f-thai-serif",
  display: "swap"
});

const body = Anuphan({
  subsets: ["latin", "thai"],
  weight: ["300", "400", "500", "600"],
  variable: "--kg-f-body",
  display: "swap"
});

/**
 * Root of the flagship storefront. Every flagship style is namespaced under
 * `.kg`, so nothing here can reach the admin dashboard or untouched pages.
 */
export function FlagshipFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className={`kg ${display.variable} ${thaiSerif.variable} ${body.variable}`}
    >
      {children}
    </div>
  );
}
