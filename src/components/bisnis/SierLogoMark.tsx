import React from "react";

interface SierLogoMarkProps {
  variant?: "sidebar" | "auth";
}

/**
 * Flat SIER-OneData hub-and-nodes emblem and brand lockup.
 */
export function SierLogoMark({ variant = "sidebar" }: SierLogoMarkProps) {
  const isAuth = variant === "auth";

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`flex shrink-0 items-center justify-center rounded-md ${
          isAuth
            ? "h-9 w-9 bg-white/15 border border-white/20 text-white"
            : "h-8 w-8 bg-[#0F3D68] text-white"
        }`}
      >
        <svg
          width={isAuth ? 20 : 18}
          height={isAuth ? 20 : 18}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <line
            x1="12"
            y1="12"
            x2="12"
            y2="4.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            x1="12"
            y1="12"
            x2="19"
            y2="8"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            x1="12"
            y1="12"
            x2="17"
            y2="18.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            x1="12"
            y1="12"
            x2="7"
            y2="18.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            x1="12"
            y1="12"
            x2="5"
            y2="8"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" />
          <circle cx="12" cy="4.2" r="1.7" fill="currentColor" />
          <circle cx="19.2" cy="8" r="1.7" fill="currentColor" />
          <circle cx="17.2" cy="18.6" r="1.7" fill="currentColor" />
          <circle cx="6.8" cy="18.6" r="1.7" fill="currentColor" />
          <circle cx="4.8" cy="8" r="1.7" fill="currentColor" />
        </svg>
      </div>

      <div className="min-w-0">
        <p
          className={`truncate tracking-tight font-bold ${
            isAuth
              ? "text-[15px] leading-tight text-white"
              : "text-[14px] leading-tight text-[#0F172A]"
          }`}
        >
          SIER-OneData
        </p>
        <p
          className={`truncate ${
            isAuth
              ? "text-[12px] text-white/75 mt-0.5"
              : "text-[11px] text-[#64748B] mt-0.5"
          }`}
        >
          {isAuth
            ? "PT Surabaya Industrial Estate Rungkut (Persero)"
            : "PT SIER • Single Source of Truth"}
        </p>
      </div>
    </div>
  );
}
