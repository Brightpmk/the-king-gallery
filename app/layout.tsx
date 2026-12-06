import type { Metadata, Viewport } from "next";
import { CartProvider } from "@/components/CartProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { BRAND } from "@/lib/domain/brand";
import { buildThemeInitScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} — ${BRAND.taglineEn}`,
    template: `%s | ${BRAND.name}`
  },
  description: BRAND.taglineTh
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF9F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0B" }
  ]
};

const themeInitScript = buildThemeInitScript();

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <CartProvider>
            <a href="#main-content" className="skip-link th-cta">
              ข้ามไปยังเนื้อหาหลัก
            </a>
            <div className="app-shell">{children}</div>
          </CartProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
