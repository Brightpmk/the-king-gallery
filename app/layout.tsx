import type { Metadata, Viewport } from "next";
import { Anuphan, Bodoni_Moda } from "next/font/google";
import { BagDrawerProvider } from "@/components/BagDrawerProvider";
import { CartProvider } from "@/components/CartProvider";
import { BagDrawer } from "@/components/storefront/BagDrawer";
import { StorefrontMotionProvider } from "@/components/storefront/StorefrontMotion";
import { BRAND } from "@/lib/domain/brand";
import "./globals.css";

const bodoniModa = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--sf-font-display-loaded"
});

const anuphan = Anuphan({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
  variable: "--sf-font-sans-loaded"
});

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
  themeColor: "#FFFFFF"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${bodoniModa.variable} ${anuphan.variable}`}
    >
      <body>
        <StorefrontMotionProvider>
          <CartProvider>
            <BagDrawerProvider>
              <a href="#main-content" className="skip-link th-cta">
                ข้ามไปยังเนื้อหาหลัก
              </a>
              <div className="app-shell">{children}</div>
              <BagDrawer />
            </BagDrawerProvider>
          </CartProvider>
        </StorefrontMotionProvider>
      </body>
    </html>
  );
}
