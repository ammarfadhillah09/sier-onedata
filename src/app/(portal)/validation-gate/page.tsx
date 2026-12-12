"use client";

import React from "react";
import Link from "next/link";
import { BisnisValidationGateView } from "@/components/bisnis/BisnisValidationGateView";
import { useAuth } from "@/context/AuthContext";
import { canAccessValidationGate } from "@/lib/rbac";

export default function ValidationGatePage() {
  const { user } = useAuth();

  if (user && !canAccessValidationGate(user.role)) {
    return (
      <div className="bg-white rounded-lg border border-[#E2E8F0] p-8 sm:p-10 text-center max-w-xl mx-auto mt-8">
        <span className="inline-block rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-[11px] font-semibold text-[#B45309]">
          Akses Terbatas RBAC
        </span>
        <h2 className="mt-3 text-[18px] font-bold text-[#0F172A]">
          Validation &amp; Conflict Gate Tidak Tersedia
        </h2>
        <p className="mt-2 text-[13px] text-[#64748B] leading-relaxed">
          Halaman <strong>Validation &amp; Conflict Gate</strong> hanya tersedia
          untuk <strong>Divisi Bisnis</strong>, <strong>Divisi Aset</strong>,{" "}
          <strong>Divisi Utilitas</strong>, dan <strong>Divisi IT</strong> sesuai
          pemisahan hak akses RBAC.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/dashboard"
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold transition-colors"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <BisnisValidationGateView />;
}
