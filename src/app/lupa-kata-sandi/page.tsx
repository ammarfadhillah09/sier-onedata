"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  History,
  KeyRound,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";

export default function LupaKataSandiPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  return (
    <AuthSplitLayout
      eyebrow="Pemulihan Akses Akun PIC"
      headline="Keamanan Akses Berbasis Peran Lintas Divisi"
      subtitle="Pengaturan ulang kata sandi PIC terhubung dengan verifikasi Divisi IT dan tercatat dalam jejak audit keamanan sistem."
      pills={[
        {
          icon: <KeyRound className="h-5 w-5" />,
          title: "Tautan Pemulihan Terenkripsi",
          description:
            "Tautan reset hanya dikirim ke email korporat PT SIER yang masih aktif.",
        },
        {
          icon: <ShieldCheck className="h-5 w-5 text-emerald-300" />,
          title: "Validasi Role Divisi",
          description:
            "Hak akses operasional tetap terikat pada divisi masing-masing PIC.",
        },
        {
          icon: <History className="h-5 w-5 text-amber-300" />,
          title: "Tercatat di Audit Log",
          description:
            "Setiap permintaan pemulihan akses terekam untuk kepatuhan tata kelola IT.",
        },
      ]}
    >
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4A82] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Kembali ke Halaman Masuk</span>
      </Link>

      <h2 className="mt-5 text-xl font-bold text-[#083B70]">
        Atur Ulang Kata Sandi
      </h2>
      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
        Masukkan alamat email korporat PIC yang terdaftar untuk menerima
        instruksi pemulihan kata sandi.
      </p>

      {submitted ? (
        <div className="mt-6 space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2 leading-relaxed">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Permintaan Pemulihan Dicatat</span>
            </div>
            <p className="text-emerald-800">
              Apabila email{" "}
              <span className="font-mono font-semibold">{email}</span> terdaftar
              sebagai PIC aktif, tautan pemulihan akan diproses oleh
              administrator Divisi IT PT SIER.
            </p>
          </div>
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white font-semibold text-sm py-3 px-4 transition-colors"
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="reset-email"
              className="block text-sm font-semibold text-slate-800 mb-2"
            >
              Email Korporat PIC
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama.pic@sier.id"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white font-semibold text-sm py-3 px-4 transition-colors shadow-xs"
          >
            Kirim Tautan Pemulihan Kata Sandi
          </button>
        </form>
      )}

      <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 leading-relaxed">
        <p className="font-semibold text-[#083B70]">Catatan Keamanan</p>
        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
          Untuk mutasi pegawai atau serah terima jabatan PIC divisi, hubungi{" "}
          <strong className="text-slate-800">Divisi IT</strong> agar hak akses
          akun lama dinonaktifkan dan dialihkan melalui mekanisme{" "}
          <em>PIC Handover</em> resmi.
        </p>
      </div>
    </AuthSplitLayout>
  );
}
