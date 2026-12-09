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
          <div className="inline-flex items-center gap-3.5 rounded-xl bg-white/10 border border-white/15 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-[#083B70]">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight text-white">
                SIER-OneData
              </p>
              <p className="text-xs text-sky-100/90">
                Single Source of Truth Data Induk PT SIER
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-200">
              {eyebrow}
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight leading-snug text-white">
              {headline}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-sky-100/90 leading-relaxed">
              {subtitle}
            </p>
          </div>

          <div className="mt-8 grid sm:grid-cols-3 gap-4 max-w-2xl">
            {pills.map((pill) => (
              <div
                key={pill.title}
                className="rounded-xl bg-white/10 border border-white/15 p-4 sm:p-5"
              >
                <div className="text-sky-200">{pill.icon}</div>
                <p className="mt-3 text-sm font-semibold text-white">
                  {pill.title}
                </p>
                <p className="mt-1.5 text-xs text-sky-100/85 leading-relaxed">
                  {pill.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-2 text-xs font-medium text-sky-100">
            <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>
              Modul Keuangan &amp; SDM Terisolasi Sesuai Kebijakan PT SIER
            </span>
          </div>
          <span className="text-xs text-sky-100/85 font-medium">
            &copy; 2026 PT Surabaya Industrial Estate Rungkut (Persero)
          </span>
        </div>
      </section>

      {/* Right Authentication Card Container */}
      <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xs p-7 sm:p-8">
          {children}
        </div>
      </section>
    </div>
  );
}
