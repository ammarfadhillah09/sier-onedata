import React from "react";
import { Building2, ShieldCheck } from "lucide-react";

export interface AuthFeaturePill {
  icon: React.ReactNode;
  title: string;
  description: string;
}

interface AuthSplitLayoutProps {
  eyebrow: string;
  headline: string;
  subtitle: string;
  pills: AuthFeaturePill[];
  children: React.ReactNode;
}

export function AuthSplitLayout({
  eyebrow,
  headline,
  subtitle,
  pills,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F4F7FA]">
      {/* Left Brand Panel (Clean PT SIER Corporate Navy Blueprint) */}
      <section className="lg:col-span-6 xl:col-span-7 bg-gradient-to-br from-[#06284F] via-[#083B70] to-[#0B4A82] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        {/* Subtle industrial blueprint geometric grid */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="sier-blueprint-grid"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 48 0 L 0 0 0 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#sier-blueprint-grid)" />
        </svg>

        <div className="relative z-10">
          <div className="inline-flex items-center gap-3 rounded-xl bg-white/10 border border-white/15 px-4 py-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#083B70]">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">
                SIER-OneData
              </p>
              <p className="text-[11px] text-sky-100/80">
                Single Source of Truth Data Induk PT SIER
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-sky-200/90">
              {eyebrow}
            </p>
            <h1 className="mt-2.5 text-2xl sm:text-4xl font-bold tracking-tight leading-tight text-white">
              {headline}
            </h1>
            <p className="mt-4 text-sm sm:text-[15px] text-sky-100/85 leading-relaxed">
              {subtitle}
            </p>
          </div>

          <div className="mt-8 grid sm:grid-cols-3 gap-3 max-w-2xl">
            {pills.map((pill) => (
              <div
                key={pill.title}
                className="rounded-xl bg-white/8 border border-white/12 p-4"
              >
                <div className="text-sky-200">{pill.icon}</div>
                <p className="mt-2.5 text-xs sm:text-sm font-semibold text-white">
                  {pill.title}
                </p>
                <p className="mt-1 text-[11px] text-sky-100/75 leading-relaxed">
                  {pill.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-[11px] font-medium text-sky-100">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
            <span>Modul Keuangan &amp; SDM Terisolasi Sesuai Kebijakan PT SIER</span>
          </div>
          <span className="text-[11px] text-sky-100/75 font-medium">
            &copy; 2026 PT Surabaya Industrial Estate Rungkut (Persero)
          </span>
        </div>
      </section>

      {/* Right Authentication Card Container */}
      <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8">
          {children}
        </div>
      </section>
    </div>
  );
}
