"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useData } from "@/context/DataContext";
import { useAuth } from "@/context/AuthContext";
import { exportDashboardExcel, exportDashboardPdf } from "@/lib/exporters";
import { ROLE_META } from "@/lib/rbac";

const emptySubscribe = () => () => {};

export default function DashboardPage() {
  const { user } = useAuth();
  const { tenants, locations, utilities, dashboardStats, loading, error } =
    useData();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const handleExportExcel = () => {
    exportDashboardExcel(
      tenants,
      locations,
      utilities,
      dashboardStats,
      dashboardStats.divisionCompliance
    );
    setExportMessage("Berhasil mengunduh SIER-OneData_Laporan_Bulanan.xlsx");
    setTimeout(() => setExportMessage(null), 3500);
  };

  const handleExportPdf = () => {
    exportDashboardPdf(
      tenants,
      locations,
      utilities,
      dashboardStats,
      dashboardStats.divisionCompliance
    );
    setExportMessage("Berhasil mengunduh SIER-OneData_Laporan_Eksekutif.pdf");
    setTimeout(() => setExportMessage(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs font-semibold text-[#1D5FA7]">
              <Calendar className="h-3.5 w-3.5" />
              Periode November 2026
            </span>
            {user && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Akses: {ROLE_META[user.role].label}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Keuangan &amp; SDM Terisolasi
            </span>
          </div>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-500">
            Ringkasan konsolidasi Single Source of Truth lintas Divisi Bisnis,
            Aset, dan Utilitas PT SIER.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-3.5 py-2 text-xs font-semibold transition-colors shadow-xs"
          >
            <FileText className="h-4 w-4" />
            <span>Ekspor Laporan PDF</span>
            <Download className="h-3.5 w-3.5 opacity-80" />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {exportMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{exportMessage}</span>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Total Tenant Aktif
            </p>
            <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#1D5FA7] flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#0B2C52]">
              {loading ? "..." : `${dashboardStats.totalActiveTenants} Entitas Induk`}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Master Tenant terstandar di database •{" "}
            <span className="font-semibold text-emerald-700">0 Duplikasi</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Okupansi Kavling
            </p>
            <span className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <MapPin className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#0B2C52]">
              {dashboardStats.occupiedKavlings} / {dashboardStats.totalKavlings} Kavling
            </span>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
              {dashboardStats.occupancyRate}%
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Terisi: {dashboardStats.occupiedKavlings} • Dipesan:{" "}
            {dashboardStats.reservedKavlings} • Kosong:{" "}
            {dashboardStats.vacantKavlings}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Data Health Score
            </p>
            <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <TrendingUp className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#0B2C52]">
              {dashboardStats.dataHealthScore}%
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                dashboardStats.dataHealthScore >= 80
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              {dashboardStats.dataHealthScore >= 80
                ? "Melampaui Target 80%"
                : "Perlu Validasi"}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-500"
              style={{ width: `${Math.min(100, dashboardStats.dataHealthScore)}%` }}
            />
          </div>
        </div>

        <Link
          href="/validation-gate"
          className={`block bg-white rounded-2xl border p-5 shadow-xs transition-all hover:shadow-md ${
            dashboardStats.pendingConflicts > 0
              ? "border-red-200 hover:border-red-300"
              : "border-emerald-200 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Konflik Menunggu Resolusi
            </p>
            <span
              className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                dashboardStats.pendingConflicts > 0
                  ? "bg-red-50 text-red-600"
                  : "bg-emerald-50 text-emerald-600"
              }`}
            >
              {dashboardStats.pendingConflicts > 0 ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-2xl sm:text-3xl font-bold ${
                dashboardStats.pendingConflicts > 0
                  ? "text-red-600"
                  : "text-emerald-700"
              }`}
            >
              {dashboardStats.pendingConflicts} Konflik
            </span>
            <span className="text-xs font-semibold text-[#1D5FA7] inline-flex items-center gap-1">
              Tinjau <ArrowRight className="h-3 w-3" />
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {dashboardStats.pendingConflicts > 0
              ? "Selisih kode kavling antar-divisi pada Validation Gate"
              : "Seluruh data lintas divisi selaras & terverifikasi"}
          </p>
        </Link>
      </div>

      {/* Charts & Efficiency Comparison Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recharts Bar Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0B2C52]">
                Skor Kepatuhan Standar Data per Divisi
              </h2>
              <p className="text-xs text-slate-500">
                Perbandingan kepatuhan ID Induk, format nama PT, &amp; kode
                kavling terhadap ambang batas 80%
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] font-semibold text-[#1D5FA7] self-start">
              Ambang Target: 80%
            </span>
          </div>

          <div className="h-72 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dashboardStats.divisionCompliance}
                  margin={{ top: 18, right: 20, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="division"
                    tick={{ fill: "#334155", fontSize: 12, fontWeight: 600 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: "#64748B", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}%`, "Skor Kepatuhan"]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine
                    y={80}
                    stroke="#DC2626"
                    strokeDasharray="5 5"
                    strokeWidth={2}
                    label={{
                      value: "Target 80%",
                      position: "insideTopRight",
                      fill: "#DC2626",
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                  <Bar dataKey="score" radius={[8, 8, 0, 0]} maxBarSize={64}>
                    {dashboardStats.divisionCompliance.map((entry) => (
                      <Cell
                        key={entry.divisionKey}
                        fill={entry.score >= 80 ? "#0B2C52" : "#D97706"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-xl text-xs text-slate-400">
                Memuat grafik kepatuhan...
              </div>
            )}
          </div>
        </div>

        {/* Efficiency Comparison Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0B2C52]">
                  Efisiensi Waktu Rekap Bulanan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbandingan durasi konsolidasi laporan manajemen sebelum &amp;
                  sesudah SIER-OneData
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-700">
                Efisiensi 83,3%
              </span>
            </div>

            <div className="mt-6 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                    <Clock className="h-4 w-4 text-slate-400" />
                    Proses Manual Sebelumnya (3 File Excel)
                  </span>
                  <span className="font-bold text-slate-800">
                    72 Jam (3 Hari)
                  </span>
                </div>
                <div className="mt-2.5 h-3 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full w-full rounded-full bg-slate-500" />
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B2C52]">
                    <CheckCircle2 className="h-4 w-4 text-[#1D5FA7]" />
                    Dengan SIER-OneData (Golden Record)
                  </span>
                  <span className="font-bold text-[#0B2C52]">
                    Kurang dari 12 Jam
                  </span>
                </div>
                <div className="mt-2.5 h-3 w-full rounded-full bg-blue-100 overflow-hidden">
                  <div className="h-full w-[16.7%] rounded-full bg-[#1D5FA7]" />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl bg-[#0B2C52] text-white p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-sky-200">
                Penghematan Siklus Rekap Bulanan
              </p>
              <p className="text-sm font-bold mt-0.5">
                72 Jam (3 Hari) &rarr; &lt; 12 Jam (Efisiensi 83,3%)
              </p>
            </div>
            <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-emerald-300 shrink-0">
              SIAP AUDIT
            </span>
          </div>
        </div>
      </div>

      {/* Active Cross-Division Conflicts Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B2C52]">
              Daftar Konflik Lintas Divisi Terkini
            </h2>
            <p className="text-xs text-slate-500">
              Ketidaksesuaian kode kavling antar-divisi yang ditahan di
              Validation &amp; Conflict Gate
            </p>
          </div>
          <Link
            href="/validation-gate"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D5FA7] hover:text-[#0B2C52]"
          >
            <span>Buka Validation &amp; Conflict Gate</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {dashboardStats.activeConflicts.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              Nol Konflik Lintas Divisi
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Seluruh kode kavling dan entitas tenant telah selaras pada Master
              Data Single Source of Truth.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">ID Induk</th>
                  <th className="px-5 py-3">Nama Tenant Baku</th>
                  <th className="px-5 py-3">Detail Bentrok Kavling</th>
                  <th className="px-5 py-3">Divisi Terkait</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboardStats.activeConflicts.map((c) => (
                  <tr key={c.canonicalKey} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[#0B2C52]">
                      {c.sierTenantCode}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {c.namaTenant}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 font-medium text-red-700">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        {c.detail}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{c.divisions}</td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        Menunggu Resolusi PIC
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href="/validation-gate"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0B2C52] hover:bg-[#103D70] text-white px-3 py-1.5 font-semibold transition-colors"
                      >
                        Tinjau
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
