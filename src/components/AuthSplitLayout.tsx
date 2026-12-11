import React from "react";
import { SierLogoMark } from "@/components/bisnis/SierLogoMark";

interface AuthSplitLayoutProps {
  eyebrow?: string;
  headline: string;
  subtitle: string;
  tags: string[];
  children: React.ReactNode;
}

export function AuthSplitLayout({
  eyebrow,
  headline,
  subtitle,
  tags,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F8FAFC]">
      {/* Left Brand Panel: solid corporate navy #0F3D68 */}
      <section className="hidden lg:flex lg:col-span-6 bg-[#0F3D68] text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
        {/* Subtle flat architectural wireframe boxes matching Figma */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute left-12 top-24 grid grid-cols-12 gap-3 w-[340px] opacity-20">
            <div className="col-span-8 h-24 rounded-md border border-white/40" />
            <div className="col-span-4 h-24 rounded-md border border-white/40" />
            <div className="col-span-12 h-16 rounded-md border border-white/40" />
          </div>
          <div className="absolute left-[46%] top-0 bottom-0 border-l border-dashed border-white/15" />
        </div>

        <div className="relative z-10">
          <SierLogoMark variant="auth" />
        </div>

        <div className="relative z-10 my-auto py-10 max-w-lg">
          {eyebrow && (
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#93C5FD]">
              {eyebrow}
            </p>
          )}
          <h1
            className={`${
              eyebrow ? "mt-3" : ""
            } text-[30px] xl:text-[34px] font-bold tracking-tight leading-[1.2] text-white`}
          >
            {headline}
          </h1>
          <p className="mt-4 text-[14px] text-white/80 leading-relaxed">
            {subtitle}
          </p>

          {tags.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center rounded-full border border-white/25 bg-white/[0.08] px-3.5 py-1.5 text-[12px] font-medium text-white"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="relative z-10 pt-4">
          <div className="inline-flex items-center rounded-md border border-white/20 bg-white/[0.06] px-3.5 py-2 text-[12px] text-white/80">
            &copy; 2026 PT Surabaya Industrial Estate Rungkut (Persero)
          </div>
        </div>
      </section>

      {/* Right Form Panel */}
      <section className="lg:col-span-6 flex flex-col items-center justify-start sm:justify-center gap-5 px-4 py-8 sm:p-10 bg-[#F8FAFC]">
        <div className="lg:hidden w-full max-w-[440px] rounded-lg bg-[#0F3D68] px-4 py-3.5">
          <SierLogoMark variant="auth" />
        </div>

        <div className="w-full max-w-[440px] bg-white rounded-lg border border-[#E2E8F0] p-6 sm:p-8">
          {children}
        </div>

        <p className="lg:hidden w-full max-w-[440px] text-center text-[12px] text-[#64748B]">
          &copy; 2026 PT Surabaya Industrial Estate Rungkut (Persero)
        </p>
      </section>
    </div>
  );
}
