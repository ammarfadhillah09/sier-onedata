"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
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
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
      <div>
        <h2 className="text-[20px] font-bold tracking-tight text-[#0F172A]">
          Buat Kata Sandi Baru
        </h2>
        <p className="mt-1.5 text-[13px] text-[#64748B] leading-relaxed">
          Lengkapi pengaturan kata sandi untuk mengaktifkan akses portal kerja
          Anda.
        </p>
      </div>

      {verifyingToken ? (
        <div className="mt-5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center text-[13px] text-[#334155]">
          Memverifikasi tautan aktivasi akun PIC...
        </div>
      ) : tokenError || !tokenInfo ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-4 text-[13px] text-[#B91C1C] space-y-1">
            <p className="font-semibold">Tautan Aktivasi Tidak Valid</p>
            <p className="text-[12px] leading-relaxed">
              {tokenError ??
                "Tautan aktivasi tidak valid atau sudah pernah digunakan."}
            </p>
          </div>
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white font-semibold text-[13px] py-2.5 px-4 transition-colors"
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>
      ) : (
        <>
          {/* Invited PIC Summary Card */}
          <div className="mt-5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[12px] space-y-1">
            <p className="font-bold text-[#0F172A]">{tokenInfo.full_name}</p>
            <p className="text-[#64748B]">
              Email: <span className="font-mono text-[#0F172A]">{tokenInfo.email}</span>
            </p>
            <p className="font-semibold text-[#1E40AF]">
              Role Akses: {getRoleLabel(tokenInfo.role)}
            </p>
          </div>

          {activated ? (
            <div className="mt-5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-[13px] text-[#15803D] space-y-1.5">
              <p className="font-semibold">
                Kata Sandi Akun PIC Berhasil Disimpan
              </p>
              <p className="text-[12px] leading-relaxed">
                Mengalihkan ke halaman masuk portal SIER-OneData...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {submitError && (
                <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#B91C1C]">
                  {submitError}
                </div>
              )}

              <div>
                <label
                  htmlFor="new-password"
                  className="block text-[12px] font-semibold text-[#0F172A] mb-1.5"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 10 karakter"
                    className="w-full rounded-md border border-[#E2E8F0] bg-white pl-3.5 pr-10 py-2.5 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F3D68] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={
                      showPassword
                        ? "Sembunyikan kata sandi baru"
                        : "Tampilkan kata sandi baru"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="confirm-password"
                    className="block text-[12px] font-semibold text-[#0F172A]"
                  >
                    Konfirmasi Kata Sandi Baru
                  </label>
                  {confirmPassword.length > 0 && (
                    <span
                      className={`text-[12px] font-medium ${
                        checks.matches ? "text-[#15803D]" : "text-[#B91C1C]"
                      }`}
                    >
                      {checks.matches
                        ? "Kata sandi cocok"
                        : "Kata sandi belum cocok"}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className={`w-full rounded-md border bg-white pl-3.5 pr-10 py-2.5 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none ${
                      confirmPassword.length > 0 && checks.matches
                        ? "border-[#15803D]"
                        : "border-[#E2E8F0] focus:border-[#0F3D68]"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((p) => !p)}
                    aria-label={
                      showConfirmPassword
                        ? "Sembunyikan konfirmasi kata sandi"
                        : "Tampilkan konfirmasi kata sandi"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Strength Meter Card */}
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#334155]">
                    Kekuatan Kata Sandi
                  </span>
                  <span
                    className={`font-semibold ${
                      checks.score === 4
                        ? "text-[#15803D]"
                        : checks.score >= 2
                          ? "text-[#B45309]"
                          : "text-[#64748B]"
                    }`}
                  >
                    {checks.score === 4
                      ? "Kuat"
                      : checks.score >= 2
                        ? "Sedang"
                        : "Lemah"}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        checks.score >= step
                          ? checks.score === 4
                            ? "bg-[#15803D]"
                            : "bg-[#D97706]"
                          : "bg-[#E2E8F0]"
                      }`}
                    />
                  ))}
                </div>
                <div className="space-y-1 text-[12px] pt-1">
                  <p
                    className={
                      checks.minLen
                        ? "text-[#15803D] font-medium"
                        : "text-[#64748B]"
                    }
                  >
                    {checks.minLen ? "Terpenuhi:" : "Syarat:"} Minimal 10
                    karakter
                  </p>
                  <p
                    className={
                      checks.complex
                        ? "text-[#15803D] font-medium"
                        : "text-[#64748B]"
                    }
                  >
                    {checks.complex ? "Terpenuhi:" : "Syarat:"} Kombinasi huruf
                    besar, angka &amp; simbol
                  </p>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-[12px] text-[#334155] leading-relaxed cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded border-[#CBD5E1] text-[#0F3D68] focus:ring-[#0F3D68]"
                />
                <span>
                  Saya memahami batasan hak akses Divisi (RBAC) dan menyetujui
                  bahwa setiap perubahan data tercatat permanen dalam Riwayat
                  Audit Log PT SIER.
                </span>
              </label>

              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white font-semibold text-[13px] py-2.5 px-4 transition-colors disabled:opacity-45"
              >
                {submitting
                  ? "Menyimpan Kata Sandi..."
                  : "Simpan Kata Sandi & Masuk ke Portal"}
              </button>
            </form>
          )}
        </>
      )}

      <p className="mt-5 pt-4 border-t border-[#E2E8F0] text-center text-[12px] text-[#64748B]">
        Sudah memiliki kata sandi aktif?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#1E40AF] hover:underline"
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
      headline="Aktivasi Mandiri Akun Penanggung Jawab Data (PIC)"
      subtitle="Untuk menjaga keamanan dan akuntabilitas Audit Log, kata sandi diatur langsung oleh masing-masing PIC divisi tanpa diketahui administrator."
      tags={["Enkripsi Kata Sandi", "Jejak Audit Terikat SIER ID"]}
    >
      <Suspense
        fallback={
          <div className="py-10 text-center text-[13px] text-[#64748B]">
            Memuat formulir aktivasi akun PIC...
          </div>
        }
      >
        <AktivasiFormInner />
      </Suspense>
    </AuthSplitLayout>
  );
}
