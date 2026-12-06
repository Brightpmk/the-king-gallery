import type { Metadata } from "next";
import { BRAND } from "@/lib/domain/brand";
import "@/styles/admin.css";

export const metadata: Metadata = {
  title: {
    default: `Staff Admin | ${BRAND.name}`,
    template: `%s | Staff Admin | ${BRAND.name}`
  },
  robots: {
    index: false,
    follow: false
  }
};

export default function AdminRootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
