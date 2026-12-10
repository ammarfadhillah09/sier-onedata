"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Lock,
  UserCheck,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { activatePicAccount, verifyActivationToken } from "@/lib/dataService";
import { evaluatePasswordStrength } from "@/lib/password";
import { getRoleLabel } from "@/lib/rbac";
import type { ActivationTokenInfoDTO } from "@/types/api";

interface TokenVerificationState {
  token: string;
  info: ActivationTokenInfoDTO | null;
  error: string | null;
}

function AktivasiFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const token = searchParams.get("token")?.trim() ?? "";

  const [verification, setVerification] =
    useState<TokenVerificationState | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    verifyActivationToken(token)
      .then((info) => {
        if (!cancelled) {
          setVerification({ token, info, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setVerification({
            token,
            info: null,
            error:
              err instanceof Error
                ? err.message
                : "Tautan aktivasi tidak valid atau telah kedaluwarsa.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const tokenInfo =
    token && verification?.token === token ? verification.info : null;
  const tokenError = !token
    ? "Tautan aktivasi tidak memiliki token verifikasi. Silakan minta tautan aktivasi resmi dari Divisi IT."
    : verification?.token === token
      ? verification.error
      : null;
  const verifyingToken = Boolean(token) && verification?.token !== token;

  const checks = useMemo(() => {
    const strength = evaluatePasswordStrength(password);
    const matches = password.length > 0 && password === confirmPassword;
    return {
      ...strength,
      matches,
    };
  }, [password, confirmPassword]);

  const canSubmit =
    Boolean(tokenInfo) &&
    checks.valid &&
    checks.matches &&
    consentChecked &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !token) return;

    setSubmitError(null);
    setSubmitting(true);
    try {
      await activatePicAccount({ token, password });
      setActivated(true);
      setTimeout(() => {
        router.push("/login");
      }, 1500);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan kata sandi baru. Silakan coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#083B70]">
            Buat Kata Sandi Baru
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Lengkapi aktivasi akun PIC sebelum mengakses portal kerja
            SIER-OneData.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-700">
          Aktivasi PIC
        </span>
      </div>

      {verifyingToken ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-600">
          Memverifikasi tautan aktivasi akun PIC...
        </div>
      ) : tokenError || !tokenInfo ? (
        <div className="mt-6 space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <div className="space-y-1">
              <p className="font-bold">Tautan Aktivasi Tidak Valid</p>
              <p className="leading-relaxed">
                {tokenError ??
                  "Tautan aktivasi tidak valid atau sudah pernah digunakan."}
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white font-semibold text-sm py-2.5 px-4 transition-colors"
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>
      ) : (
        <>
          {/* Invited PIC Summary Card */}
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">
                {tokenInfo.full_name}
              </span>
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#0B4A82]">
                {getRoleLabel(tokenInfo.role)}
              </span>
            </div>
            <p className="font-mono text-[11px] text-slate-600">
              {tokenInfo.email}
            </p>
          </div>

          {activated ? (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Kata Sandi Akun PIC Berhasil Disimpan</span>
              </div>
              <p className="text-emerald-800 leading-relaxed">
                Mengalihkan ke halaman masuk portal SIER-OneData...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {submitError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 10 karakter"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-10 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {/* Strength Meter */}
                <div className="mt-2 grid grid-cols-4 gap-1.5">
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
                <div className="mt-2 space-y-1 text-[11px]">
                  <p
                    className={
                      checks.minLen
                        ? "text-emerald-700 font-medium"
                        : "text-slate-500"
                    }
                  >
                    {checks.minLen ? "✓" : "•"} Minimal 10 karakter
                  </p>
                  <p
                    className={
                      checks.complex
                        ? "text-emerald-700 font-medium"
                        : "text-slate-500"
                    }
                  >
                    {checks.complex ? "✓" : "•"} Kombinasi huruf besar, angka
                    &amp; simbol
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                {confirmPassword.length > 0 && (
                  <p
                    className={`mt-1.5 text-[11px] font-medium ${
                      checks.matches ? "text-emerald-700" : "text-red-600"
                    }`}
                  >
                    {checks.matches
                      ? "Konfirmasi kata sandi cocok."
                      : "Kata sandi belum cocok."}
                  </p>
                )}
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#0B4A82] focus:ring-[#0B4A82]"
                />
                <span>
                  Saya memahami bahwa hak akses dibatasi sesuai role divisi
                  (RBAC) dan seluruh aktivitas tercatat permanen di Audit Log.
                </span>
              </label>

              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white font-semibold text-sm py-2.5 px-4 transition-colors shadow-xs disabled:opacity-45"
              >
                <span>
                  {submitting
                    ? "Menyimpan Kata Sandi..."
                    : "Simpan Kata Sandi & Masuk ke Portal"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </>
      )}

      <p className="mt-5 text-center text-[11px] text-slate-500">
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
          <div className="py-12 text-center text-xs text-slate-500">
            Memuat formulir aktivasi akun PIC...
          </div>
        }
      >
        <AktivasiFormInner />
      </Suspense>
    </AuthSplitLayout>
  );
}
