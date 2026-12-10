"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Database,
  Eye,
  EyeOff,
  History,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { useAuth } from "@/context/AuthContext";
import { ALL_ROLES, ROLE_META } from "@/lib/rbac";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithCredentials } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showRbacMatrix, setShowRbacMatrix] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      eyebrow="Sistem Standarisasi & Integrasi Basis Data Induk"
      headline="Satu Sumber Kebenaran Data Kawasan Industri SIER"
      subtitle="Menyatukan data induk Tenant, Kavling/Lokasi, dan Utilitas antar divisi dengan pemetaan kode lokal (T-xx, AST-xx, UT-xx), mesin validasi otomatis, serta jejak audit permanen."
      pills={[
        {
          icon: <Database className="h-5 w-5" />,
          title: "ID Induk Tunggal",
          description:
            "Konsolidasi pencatatan terpisah menjadi entitas induk baku tanpa duplikasi.",
        },
        {
          icon: <ShieldCheck className="h-5 w-5 text-emerald-300" />,
          title: "Validasi Otomatis Lintas Divisi",
          description:
            "Deteksi awalan PT, imbuhan bebas Cabang, dan selisih kavling K-01 s.d. K-12.",
        },
        {
          icon: <History className="h-5 w-5 text-amber-300" />,
          title: "Audit Log Permanen",
          description:
            "Riwayat perubahan dan serah terima PIC terkunci append-only dengan HMAC-SHA256.",
        },
      ]}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#083B70]">
            Masuk ke Portal Kerja
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Gunakan kredensial akun PIC divisi yang terdaftar pada database
            SIER-OneData.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-[#0B4A82]">
          RBAC + JWT
        </span>
      </div>

      <form onSubmit={handleLogin} className="mt-6 space-y-5">
        <div>
          <label
            htmlFor="login-email"
            className="block text-sm font-semibold text-slate-800 mb-2"
          >
            Email Korporat PIC
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pic.bisnis@sier.id"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-semibold text-slate-800"
            >
              Kata Sandi
            </label>
            <Link
              href="/lupa-kata-sandi"
              className="text-xs font-semibold text-[#0B4A82] hover:underline"
            >
              Lupa kata sandi?
            </Link>
          </div>
          <div className="relative">
            <Lock className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-700"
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

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 leading-relaxed">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white font-semibold text-sm py-3 px-4 transition-colors shadow-xs disabled:opacity-60"
        >
          <span>{submitting ? "Memverifikasi..." : "Masuk ke Sistem"}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {/* Collapsible RBAC Matrix Reference */}
      <div className="mt-6 pt-5 border-t border-slate-200">
        <button
          type="button"
          onClick={() => setShowRbacMatrix((prev) => !prev)}
          className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#083B70] hover:text-[#0B4A82]"
        >
          <span>Matriks Kewenangan 5 Divisi (RBAC)</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${
              showRbacMatrix ? "rotate-180" : ""
            }`}
          />
        </button>

        {showRbacMatrix && (
          <div className="mt-3.5 space-y-2.5">
            {ALL_ROLES.map((r) => {
              const meta = ROLE_META[r];
              return (
                <div
                  key={r}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {meta.label}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {meta.ownership}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-slate-600">
        Baru menerima undangan PIC?{" "}
        <Link
          href="/aktivasi"
          className="font-semibold text-[#0B4A82] hover:underline"
        >
          Aktivasi &amp; Buat Kata Sandi
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
