"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Database,
  History,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ALL_ROLES, ROLE_META } from "@/lib/rbac";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithCredentials } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F4F7FA]">
      {/* Left Brand Panel (PT SIER Deep Corporate Navy) */}
      <section className="lg:col-span-6 xl:col-span-7 bg-gradient-to-br from-[#071E3A] via-[#0B2C52] to-[#134278] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky-400/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 bottom-10 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-3 rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 backdrop-blur-xs">
            <Building2 className="h-6 w-6 text-sky-300" />
            <div>
              <p className="text-base font-bold tracking-tight">SIER-OneData</p>
              <p className="text-[11px] text-sky-200/80">
                PT Surabaya Industrial Estate Rungkut (Persero)
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">
              Sistem Standarisasi &amp; Integrasi Basis Data Induk Lintas Divisi
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-white">
              Satu Sumber Kebenaran Data Kawasan Industri SIER
            </h1>
            <p className="mt-4 text-sm sm:text-base text-sky-100/80 leading-relaxed">
              Menyatukan data induk Tenant, Kavling/Lokasi, dan Utilitas antar
              divisi secara terstandar dengan pemetaan kode lokal (
              <code className="text-sky-200 font-mono text-xs">T-xx</code>,{" "}
              <code className="text-sky-200 font-mono text-xs">AST-xx</code>,{" "}
              <code className="text-sky-200 font-mono text-xs">UT-xx</code>),
              mesin validasi otomatis, dan jejak audit permanen.
            </p>
          </div>

          <div className="mt-8 grid sm:grid-cols-3 gap-3 max-w-2xl">
            <div className="rounded-xl bg-white/8 border border-white/10 p-4">
              <Database className="h-5 w-5 text-sky-300" />
              <p className="mt-2.5 text-sm font-semibold">ID Induk Tunggal</p>
              <p className="mt-1 text-xs text-sky-200/75 leading-relaxed">
                Konsolidasi pencatatan terpisah menjadi entitas induk baku tanpa
                duplikasi.
              </p>
            </div>
            <div className="rounded-xl bg-white/8 border border-white/10 p-4">
              <Sparkles className="h-5 w-5 text-emerald-300" />
              <p className="mt-2.5 text-sm font-semibold">
                Validation Gate Otomatis
              </p>
              <p className="mt-1 text-xs text-sky-200/75 leading-relaxed">
                Deteksi awalan PT, imbuhan bebas Cabang, dan konflik kavling
                lintas divisi.
              </p>
            </div>
            <div className="rounded-xl bg-white/8 border border-white/10 p-4">
              <History className="h-5 w-5 text-amber-300" />
              <p className="mt-2.5 text-sm font-semibold">
                Audit Log Append-Only
              </p>
              <p className="mt-1 text-xs text-sky-200/75 leading-relaxed">
                Riwayat mutasi PIC dan perubahan data terkunci permanen dengan
                HMAC-SHA256.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-4 py-2 text-xs font-medium text-emerald-200">
            <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>
              Modul Keuangan &amp; SDM Terisolasi Penuh Sesuai Kebijakan
              Kerahasiaan PT SIER
            </span>
          </div>
          <span className="text-[11px] text-sky-200/60">
            Surabaya Innovathon 2026 • Tim MARFF
          </span>
        </div>
      </section>

      {/* Right Authentication Panel */}
      <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#0B2C52]">
                Masuk ke Portal Kerja
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Gunakan kredensial akun PIC divisi terdaftar pada database
                SIER-OneData.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-semibold text-[#1D5FA7]">
              RBAC + JWT
            </span>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Korporat PIC
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama.pic@sier.id"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#1D5FA7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#1D5FA7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white font-semibold text-sm py-2.5 px-4 transition-colors shadow-xs disabled:opacity-60"
            >
              <span>{submitting ? "Memverifikasi..." : "Masuk ke Sistem"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* RBAC Matriks Reference */}
          <div className="mt-7 pt-6 border-t border-slate-200">
            <p className="text-xs font-bold text-[#0B2C52] uppercase tracking-wide mb-3">
              Matriks Kewenangan 5 Divisi (RBAC)
            </p>
            <div className="space-y-2">
              {ALL_ROLES.map((r) => {
                const meta = ROLE_META[r];
                return (
                  <div
                    key={r}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {meta.ownership}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-slate-400">
            Kendala akun atau mutasi PIC? Hubungi Administrator Divisi IT.
          </p>
        </div>
      </section>
    </div>
  );
}
