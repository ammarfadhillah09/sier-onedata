"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Lock,
  UserCheck,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { getRoleLabel } from "@/lib/rbac";
import type { Role } from "@/types/api";

function AktivasiFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const invitedName = searchParams.get("name")?.trim() || "PIC Divisi Terdaftar";
  const invitedEmail =
    searchParams.get("email")?.trim() || "pic.divisi@sier.id";
  const invitedRole = (searchParams.get("role")?.trim() as Role) || "BISNIS";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [activated, setActivated] = useState(false);

  const checks = useMemo(() => {
    const minLen = password.length >= 10;
    const hasUpper = /[A-Z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);
    const matches = password.length > 0 && password === confirmPassword;
    return {
      minLen,
      complex: hasUpper && hasNumber && hasSymbol,
      matches,
      score:
        (minLen ? 1 : 0) +
        (hasUpper ? 1 : 0) +
        (hasNumber ? 1 : 0) +
        (hasSymbol ? 1 : 0),
    };
  }, [password, confirmPassword]);

  const canSubmit =
    checks.minLen && checks.complex && checks.matches && consentChecked;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setActivated(true);
    setTimeout(() => {
      router.push("/login");
    }, 1500);
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#083B70]">
            Buat Kata Sandi Baru
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Lengkapi aktivasi akun PIC sebelum mengakses portal kerja
            SIER-OneData.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
          Aktivasi PIC
        </span>
      </div>

      {/* Invited PIC Summary Card */}
      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-slate-900">{invitedName}</span>
          <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#0B4A82]">
            {getRoleLabel(invitedRole)}
          </span>
        </div>
        <p className="font-mono text-xs text-slate-600">{invitedEmail}</p>
      </div>

      {activated ? (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2 leading-relaxed">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Kata Sandi Akun PIC Terkonfirmasi</span>
          </div>
          <p className="text-emerald-800">
            Mengalihkan ke halaman masuk portal SIER-OneData...
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="new-password"
              className="block text-sm font-semibold text-slate-800 mb-2"
            >
              Kata Sandi Baru
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 10 karakter"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Strength Meter */}
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-1.5 rounded-full transition-colors ${
                    checks.score >= step
                      ? checks.score === 4
                        ? "bg-emerald-600"
                        : "bg-amber-500"
                      : "bg-slate-200"
                  }`}
                />
              ))}
            </div>
            <div className="mt-2.5 space-y-1 text-xs">
              <p
                className={
                  checks.minLen ? "text-emerald-700 font-semibold" : "text-slate-600"
                }
              >
                {checks.minLen ? "✓" : "•"} Minimal 10 karakter
              </p>
              <p
                className={
                  checks.complex ? "text-emerald-700 font-semibold" : "text-slate-600"
                }
              >
                {checks.complex ? "✓" : "•"} Kombinasi huruf besar, angka &amp;
                simbol
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-sm font-semibold text-slate-800 mb-2"
            >
              Konfirmasi Kata Sandi Baru
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi kata sandi baru"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {confirmPassword.length > 0 && (
              <p
                className={`mt-2 text-xs font-semibold ${
                  checks.matches ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {checks.matches
                  ? "Konfirmasi kata sandi cocok."
                  : "Kata sandi belum cocok."}
              </p>
            )}
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#0B4A82] focus:ring-[#0B4A82]"
            />
            <span>
              Saya memahami bahwa hak akses dibatasi sesuai role divisi (RBAC)
              dan seluruh aktivitas tercatat permanen di Audit Log.
            </span>
          </label>

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white font-semibold text-sm py-3 px-4 transition-colors shadow-xs disabled:opacity-45"
          >
            <span>Simpan Kata Sandi &amp; Masuk ke Portal</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-xs text-slate-600">
        Sudah memiliki kata sandi aktif?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#0B4A82] hover:underline"
        >
          Masuk di sini
        </Link>
      </p>
    </>
  );
}

export default function AktivasiPage() {
  return (
    <AuthSplitLayout
      eyebrow="Aktivasi Akun Person-in-Charge"
      headline="Aktifkan Akses Terstandar SIER-OneData"
      subtitle="Tetapkan kata sandi pribadi untuk akun PIC divisi Anda sebelum mengelola atau memvalidasi data induk kawasan PT SIER."
      pills={[
        {
          icon: <Lock className="h-5 w-5" />,
          title: "Enkripsi Kata Sandi",
          description:
            "Kredensial diamankan dengan standar hashing bcrypt & sesi JWT terproteksi.",
        },
        {
          icon: <History className="h-5 w-5 text-amber-300" />,
          title: "Jejak Audit Terikat SIER ID",
          description:
            "Setiap perubahan data master terhubung ke identitas PIC secara permanen.",
        },
        {
          icon: <UserCheck className="h-5 w-5 text-emerald-300" />,
          title: "Kontrol Akses Berbasis Peran (RBAC)",
          description:
            "Kewenangan baca dan ubah dipisahkan secara tegas untuk tiap divisi operasional.",
        },
      ]}
    >
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm text-slate-600">
            Memuat formulir aktivasi akun PIC...
          </div>
        }
      >
        <AktivasiFormInner />
      </Suspense>
    </AuthSplitLayout>
  );
}
