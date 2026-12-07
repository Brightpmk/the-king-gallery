import type { Metadata, Viewport } from "next";
import { CartProvider } from "@/components/CartProvider";
import { BRAND } from "@/lib/domain/brand";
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
  themeColor: "#FAF9F6"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body>
        <CartProvider>
          <a href="#main-content" className="skip-link th-cta">
            ข้ามไปยังเนื้อหาหลัก
          </a>
          <div className="app-shell">{children}</div>
        </CartProvider>
      </body>
    </html>
  );
}
