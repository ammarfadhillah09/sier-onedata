"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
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
      eyebrow="SISTEM STANDARISASI & INTEGRASI BASIS DATA INDUK LINTAS DIVISI"
      headline="Satu Sumber Kebenaran Data Kawasan Industri SIER"
      subtitle="Menyatukan data induk tenant, kavling industri, utilitas, dan perizinan lintas unit kerja secara terstruktur dan teraudit."
      tags={[
        "ID Induk Tunggal",
        "Validasi Otomatis Lintas Divisi",
        "Audit Log Permanen",
      ]}
    >
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1E40AF] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Kembali ke Halaman Masuk</span>
      </Link>

      <h2 className="mt-4 text-[20px] font-bold tracking-tight text-[#0F172A]">
        Atur Ulang Kata Sandi
      </h2>
      <p className="mt-1.5 text-[13px] text-[#64748B] leading-relaxed">
        Masukkan Email Korporat atau SIER ID Anda. Sistem akan mengirimkan tautan
        pemulihan kata sandi sekali pakai.
      </p>

      {submitted ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-[13px] text-[#15803D] space-y-1.5 leading-relaxed">
            <p className="font-semibold">Permintaan Pemulihan Dicatat</p>
            <p className="text-[12px]">
              Apabila email{" "}
              <span className="font-mono font-semibold">{email}</span> terdaftar
              sebagai PIC aktif, tautan pemulihan akan diproses oleh
              administrator Divisi IT PT SIER.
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
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="reset-email"
              className="block text-[12px] font-semibold text-[#0F172A] mb-1.5"
            >
              Email Korporat PIC atau SIER ID
            </label>
            <input
              id="reset-email"
              type="text"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pic.bisnis@sier.id"
              className="w-full rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F3D68] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white font-semibold text-[13px] py-2.5 px-4 transition-colors"
          >
            Kirim Tautan Pemulihan Kata Sandi
          </button>
        </form>
      )}

      <div className="mt-5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[12px] text-[#334155] leading-relaxed">
        <span className="font-semibold text-[#0F172A]">Catatan Keamanan:</span>{" "}
        Jika akun Anda berstatus Nonaktif karena mutasi divisi, silakan hubungi
        Administrator Divisi IT untuk proses Serah Terima PIC (Handover).
      </div>
    </AuthSplitLayout>
  );
}
