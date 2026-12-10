import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "SIER-OneData | Single Source of Truth Data Induk PT SIER",
  description:
    "Sistem Standarisasi & Integrasi Basis Data Induk Lintas Divisi (Tenant, Kavling, Utilitas) PT Surabaya Industrial Estate Rungkut.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full">
      <body className="min-h-full flex flex-col bg-[#F4F7FA] text-slate-900 text-sm leading-relaxed antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
