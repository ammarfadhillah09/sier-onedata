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
  Eye,
  FileSpreadsheet,
  FileText,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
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

function HealthScoreRing({ score }: { score: number }) {
  const clamped = Math.min(100, Math.max(0, score));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative h-16 w-16 shrink-0 flex items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="6"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={clamped >= 80 ? "#059669" : "#D97706"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </svg>
      <span className="absolute text-xs font-bold text-[#083B70] tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { tenants, locations, utilities, dashboardStats, loading, error } =
    useData();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [period, setPeriod] = useState("November 2026");
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Modal Rekap Laporan Konsolidasi (Mockup Page 10)
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportFormat, setReportFormat] = useState<"pdf" | "xlsx">("pdf");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeCompliance, setIncludeCompliance] = useState(true);
  const [includeTenants, setIncludeTenants] = useState(true);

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
      dashboardStats.divisionCompliance,
      { includeSummary, includeCompliance, includeTenants }
    );
    setExportMessage("Berhasil mengunduh SIER-OneData_Laporan_Eksekutif.pdf");
    setTimeout(() => setExportMessage(null), 3500);
  };

  const handleConfirmReportModal = () => {
    if (reportFormat === "pdf") {
      handleExportPdf();
    } else {
      handleExportExcel();
    }
    setReportModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#083B70]">
              Dashboard Eksekutif
            </h1>
            {user && (
              <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-800">
                {ROLE_META[user.role].label}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Keuangan &amp; SDM Terisolasi
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Ringkasan konsolidasi Single Source of Truth lintas Divisi Bisnis,
            Aset, dan Utilitas PT SIER.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative inline-flex items-center">
            <Calendar className="h-4 w-4 text-slate-600 absolute left-3.5 pointer-events-none" />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              aria-label="Pilih periode laporan"
              className="rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 py-2.5 text-sm font-semibold text-slate-800 focus:border-[#0B4A82] focus:bg-white focus:outline-none"
            >
              <option value="November 2026">November 2026</option>
              <option value="Oktober 2026">Oktober 2026</option>
              <option value="Desember 2026">Desember 2026</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold transition-colors"
          >
            <Eye className="h-4 w-4 text-slate-600" />
            <span>Pratinjau Rekap</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-4 py-2.5 text-sm font-semibold transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold transition-colors shadow-2xs"
          >
            <FileText className="h-4 w-4" />
            <span>Ekspor Laporan PDF</span>
            <Download className="h-4 w-4 opacity-85" />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-800 leading-relaxed">
          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {exportMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{exportMessage}</span>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Total Tenant Aktif
            </p>
            <span className="h-10 w-10 rounded-xl bg-blue-50 text-[#0B4A82] flex items-center justify-center shrink-0">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3.5 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
              {loading
                ? "..."
                : `${dashboardStats.totalActiveTenants} Entitas Induk`}
            </span>
          </div>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            Master Tenant terstandar &bull;{" "}
            <span className="font-semibold text-emerald-700">0 Duplikasi</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Okupansi Kavling Baku
            </p>
            <span className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <MapPin className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3.5 flex flex-wrap items-baseline gap-2.5">
            <span className="text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
              {dashboardStats.occupiedKavlings} / {dashboardStats.totalKavlings}{" "}
              Kavling
            </span>
            <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 tabular-nums">
              {dashboardStats.occupancyRate}%
            </span>
          </div>
          <p className="mt-2.5 text-sm text-slate-600 tabular-nums leading-relaxed">
            Rentang K-01 s.d. K-12 &bull; Terisi{" "}
            {dashboardStats.occupiedKavlings} &bull; Kosong{" "}
            {dashboardStats.vacantKavlings}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Data Health Score
            </p>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
                {dashboardStats.dataHealthScore}%
              </span>
            </div>
            <span
              className={`mt-2.5 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold border ${
                dashboardStats.dataHealthScore >= 80
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              {dashboardStats.dataHealthScore >= 80
                ? "Melampaui Target 80%"
                : "Target Standar >= 80%"}
            </span>
          </div>
          <HealthScoreRing score={dashboardStats.dataHealthScore} />
        </div>

        <Link
          href="/validation-gate"
          className={`block bg-white rounded-2xl border p-6 shadow-2xs transition-colors ${
            dashboardStats.pendingConflicts > 0
              ? "border-red-200 hover:border-red-300"
              : "border-emerald-200 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Konflik Menunggu Resolusi
            </p>
            <span
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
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
          <div className="mt-3.5 flex items-baseline gap-2.5">
            <span
              className={`text-2xl sm:text-3xl font-bold tabular-nums ${
                dashboardStats.pendingConflicts > 0
                  ? "text-red-600"
                  : "text-emerald-700"
              }`}
            >
              {dashboardStats.pendingConflicts} Konflik
            </span>
            <span className="text-sm font-semibold text-[#0B4A82] inline-flex items-center gap-1">
              Tinjau <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            {dashboardStats.pendingConflicts > 0
              ? "Selisih kode kavling antar-divisi pada Validation Gate"
              : "Seluruh data lintas divisi selaras & terverifikasi"}
          </p>
        </Link>
      </div>

      {/* Charts & Efficiency Comparison Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Horizontal Bar Chart (Mockup Page 2) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#083B70]">
                Skor Kepatuhan Standar Data per Divisi
              </h2>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                Kepatuhan ID Induk, awalan PT, dan kode kavling K-01 s.d. K-12
                terhadap ambang target 80%
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 self-start shrink-0">
              Ambang Target: 80%
            </span>
          </div>

          <div className="h-72 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={dashboardStats.divisionCompliance}
                  margin={{ top: 14, right: 48, left: 12, bottom: 10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: "#475569", fontSize: 12 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="division"
                    width={120}
                    tick={{ fill: "#0F172A", fontSize: 13, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}%`, "Skor Kepatuhan"]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      fontSize: "13px",
                    }}
                  />
                  <ReferenceLine
                    x={80}
                    stroke="#DC2626"
                    strokeDasharray="5 5"
                    strokeWidth={2}
                    label={{
                      value: "Target 80%",
                      position: "top",
                      fill: "#DC2626",
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  />
                  <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={28}>
                    {dashboardStats.divisionCompliance.map((entry) => (
                      <Cell
                        key={entry.divisionKey}
                        fill={entry.score >= 80 ? "#0B4A82" : "#D97706"}
                      />
                    ))}
                    <LabelList
                      dataKey="score"
                      position="right"
                      formatter={(val) => `${val ?? 0}%`}
                      style={{
                        fill: "#0F172A",
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-xl text-sm text-slate-600">
                Memuat grafik kepatuhan...
              </div>
            )}
          </div>
        </div>

        {/* Efficiency Comparison Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#083B70]">
                  Efisiensi Rekonsiliasi Laporan Bulanan
                </h2>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Perbandingan waktu rekap sebelum &amp; sesudah SIER-OneData (
                  {period})
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                Efisiensi 83,3%
              </span>
            </div>

            <div className="mt-6 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                    <Clock className="h-4 w-4 text-slate-500 shrink-0" />
                    Proses Manual (3 Excel Terpisah)
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                    72 Jam (3 Hari)
                  </span>
                </div>
                <div className="mt-3 h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full w-full rounded-full bg-slate-500" />
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#083B70]">
                    <CheckCircle2 className="h-4 w-4 text-[#0B4A82] shrink-0" />
                    Dengan SIER-OneData (Golden Record)
                  </span>
                  <span className="font-bold text-[#083B70] tabular-nums shrink-0">
                    &lt; 12 Jam
                  </span>
                </div>
                <div className="mt-3 h-2.5 w-full rounded-full bg-blue-100 overflow-hidden">
                  <div className="h-full w-[16.7%] rounded-full bg-[#0B4A82]" />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#083B70] text-white p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-sky-200">
                Penghematan Siklus Rekap Manajemen
              </p>
              <p className="text-base font-bold mt-1 tabular-nums">
                72 Jam (3 Hari) &rarr; &lt; 12 Jam
              </p>
            </div>
            <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-emerald-300 shrink-0">
              SIAP AUDIT
            </span>
          </div>
        </div>
      </div>

      {/* Active Cross-Division Conflicts Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#083B70]">
              Daftar Konflik Lintas Divisi Terkini
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Ketidaksesuaian kode kavling antar-divisi yang ditahan di
              Validation &amp; Conflict Gate
            </p>
          </div>
          <Link
            href="/validation-gate"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4A82] hover:underline shrink-0"
          >
            <span>Buka Validation &amp; Conflict Gate</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {dashboardStats.activeConflicts.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <p className="mt-3 text-base font-semibold text-slate-900">
              Nol Konflik Lintas Divisi
            </p>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Seluruh kode kavling dan entitas tenant telah selaras pada Master
              Data Single Source of Truth.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[768px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">ID Induk</th>
                  <th className="px-5 py-3.5">Nama Tenant Baku</th>
                  <th className="px-5 py-3.5">Detail Bentrok Kavling</th>
                  <th className="px-5 py-3.5">Divisi Terkait</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboardStats.activeConflicts.map((c) => (
                  <tr key={c.canonicalKey} className="hover:bg-slate-50/80">
                    <td className="px-5 py-4 font-mono font-semibold text-[#083B70] whitespace-nowrap">
                      {c.sierTenantCode}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {c.namaTenant}
                    </td>
                    <td className="px-5 py-4 leading-relaxed">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-xs font-medium text-red-800">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                        {c.detail}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-700">{c.divisions}</td>
                    <td className="px-5 py-4">
                      <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
                        Menunggu Resolusi PIC
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        href="/validation-gate"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4A82] hover:bg-[#083B70] text-white px-3.5 py-2 text-xs font-semibold transition-colors"
                      >
                        Tinjau
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Pratinjau Rekap Laporan Konsolidasi (Mockup Page 10) */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#083B70]">
                  Rekap Laporan Konsolidasi SIER-OneData
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Periode {period} &bull; Pilih format dan cakupan laporan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div>
                <p className="font-semibold text-slate-800 mb-2.5">
                  Format Berkas Ekspor
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setReportFormat("pdf")}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      reportFormat === "pdf"
                        ? "border-[#0B4A82] bg-blue-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <FileText className="h-4 w-4 text-[#0B4A82]" />
                    <p className="mt-2 font-bold text-slate-900">
                      Laporan Eksekutif (PDF)
                    </p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      Siap cetak untuk rapat manajemen &amp; sekretariat
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportFormat("xlsx")}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      reportFormat === "xlsx"
                        ? "border-emerald-600 bg-emerald-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                    <p className="mt-2 font-bold text-slate-900">
                      Workbook Multi-Sheet (.xlsx)
                    </p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      4 sheet terstruktur (Tenant, Kavling, Utilitas, KPI)
                    </p>
                  </button>
                </div>
              </div>

              {reportFormat === "pdf" && (
                <div>
                  <p className="font-semibold text-slate-800 mb-2.5">
                    Cakupan Isi Dokumen PDF
                  </p>
                  <div className="space-y-2.5">
                    <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeSummary}
                        onChange={(e) => setIncludeSummary(e.target.checked)}
                        className="rounded border-slate-300 text-[#0B4A82]"
                      />
                      <span className="font-medium text-slate-800">
                        Ringkasan Eksekutif &amp; Okupansi Kavling (K-01 s.d.
                        K-12)
                      </span>
                    </label>
                    <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeCompliance}
                        onChange={(e) => setIncludeCompliance(e.target.checked)}
                        className="rounded border-slate-300 text-[#0B4A82]"
                      />
                      <span className="font-medium text-slate-800">
                        Skor Kepatuhan Standar Data per Divisi (Target 80%)
                      </span>
                    </label>
                    <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeTenants}
                        onChange={(e) => setIncludeTenants(e.target.checked)}
                        className="rounded border-slate-300 text-[#0B4A82]"
                      />
                      <span className="font-medium text-slate-800">
                        Direktori Master Tenant &amp; Mapping Kode Lokal (
                        {tenants.length} Entitas)
                      </span>
                    </label>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between text-xs text-slate-700">
                <span>
                  Tenant: <strong className="text-slate-900">{tenants.length}</strong>{" "}
                  &bull; Kavling:{" "}
                  <strong className="text-slate-900">{locations.length}</strong>{" "}
                  &bull; Utilitas:{" "}
                  <strong className="text-slate-900">{utilities.length}</strong>
                </span>
                <span className="font-semibold text-emerald-700">
                  Keuangan &amp; SDM Terisolasi
                </span>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReportModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold"
              >
                <Download className="h-4 w-4" />
                <span>
                  Unduh {reportFormat === "pdf" ? "PDF" : "Excel (.xlsx)"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
