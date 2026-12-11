"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { useAuth } from "@/context/AuthContext";
import { ALL_ROLES, ROLE_META } from "@/lib/rbac";
import type { Role } from "@/types/api";

const DIVISION_QUICK_EMAILS: Record<Role, string> = {
  BISNIS: "pic.bisnis@sier.id",
  ASET: "pic.aset@sier.id",
  UTILITAS: "pic.utilitas@sier.id",
  IT_ADMIN: "admin.it@sier.id",
  SEKRETARIAT: "sekretariat@sier.id",
};

export default function LoginPage() {
  const router = useRouter();
  const { loginWithCredentials } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedDivision, setSelectedDivision] = useState<Role | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSelectDivision = (role: Role) => {
    setSelectedDivision(role);
    setEmail(DIVISION_QUICK_EMAILS[role]);
    setPassword("SierOneData2026!");
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginWithCredentials(email, password);
      if (!res.ok || !res.user) {
        setError(res.error ?? "Gagal masuk ke portal.");
        return;
      }
      router.push(ROLE_META[res.user.role].defaultRoute);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      eyebrow="SISTEM STANDARISASI & INTEGRASI BASIS DATA INDUK LINTAS DIVISI"
      headline="Satu Sumber Kebenaran Data Kawasan Industri SIER"
      subtitle="Menyatukan data induk tenant, kavling industri, utilitas, dan perizinan lintas unit kerja secara terstruktur dan teraudit."
      tags={[
        "ID Induk Tunggal",
        "Validasi Otomatis Lintas Divisi",
        "Audit Log Permanen",
      ]}
    >
      <div>
        <h2 className="text-[20px] font-bold tracking-tight text-[#0F172A]">
          Masuk ke Portal Kerja
        </h2>
        <p className="mt-1.5 text-[13px] text-[#64748B] leading-relaxed">
          Gunakan akun PIC divisi terdaftar untuk mengakses basis data induk.
        </p>
      </div>

      <form onSubmit={handleLogin} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-[12px] font-semibold text-[#0F172A] mb-1.5"
          >
            Email Korporat PIC
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => {
              const val = e.target.value;
              setEmail(val);
              const matched = ALL_ROLES.find(
                (r) =>
                  DIVISION_QUICK_EMAILS[r].toLowerCase() ===
                  val.trim().toLowerCase()
              );
              setSelectedDivision(matched ?? null);
            }}
            placeholder="pic.bisnis@sier.id"
            className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F3D68] focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="block text-[12px] font-semibold text-[#0F172A]"
            >
              Kata Sandi
            </label>
            <Link
              href="/lupa-kata-sandi"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline"
            >
              Lupa kata sandi?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="w-full rounded-md border border-[#E2E8F0] bg-white pl-3.5 pr-10 py-2.5 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F3D68] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
              aria-label={
                showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
              }
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* 5 RBAC Division Quick Selector */}
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[11px] font-semibold text-[#64748B] mb-2">
            Simulasi Akses Cepat (5 Divisi RBAC)
          </p>
          <div className="flex flex-wrap gap-2">
            {ALL_ROLES.map((roleKey) => {
              const meta = ROLE_META[roleKey];
              const isActive = selectedDivision === roleKey;
              return (
                <button
                  key={roleKey}
                  type="button"
                  onClick={() => handleSelectDivision(roleKey)}
                  className={`rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                    isActive
                      ? "bg-[#0F3D68] text-white border-[#0F3D68]"
                      : "bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F1F5F9]"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#B91C1C]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white font-semibold text-[13px] py-2.5 px-4 transition-colors disabled:opacity-60"
        >
          {submitting ? "Memverifikasi..." : "Masuk ke Sistem"}
        </button>
      </form>

      <div className="mt-5 pt-4 border-t border-[#E2E8F0] space-y-2 text-center text-[12px] text-[#64748B]">
        <p>Kendala akun atau pergantian PIC? Hubungi Administrator Divisi IT.</p>
        <p>
          Baru menerima undangan PIC?{" "}
          <Link
            href="/aktivasi"
            className="font-semibold text-[#1E40AF] hover:underline"
          >
            Aktivasi &amp; Buat Kata Sandi
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
