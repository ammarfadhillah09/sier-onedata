"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Save,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { BisnisValidationGateView } from "@/components/bisnis/BisnisValidationGateView";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { canAccessValidationGate, canCommitValidation } from "@/lib/rbac";
import {
  applyNormalizeAll,
  applyNormalizeRow,
  applyResolveKavlingConflict,
  generateTemplateWorkbook,
  parseExcelFile,
  validateStagingRows,
} from "@/lib/validationEngine";
import type { ValidatedStagingRow } from "@/types/frontend";

type FilterMode = "ALL" | "VALID" | "NEEDS_FIX";

export default function ValidationGatePage() {
  const { user } = useAuth();

  if (user && !canAccessValidationGate(user.role)) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto mt-8 shadow-2xs">
        <div className="h-14 w-14 rounded-2xl bg-slate-900 text-amber-300 flex items-center justify-center mx-auto">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#083B70]">
          Akses Terbatas
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
          Halaman <strong>Validation &amp; Conflict Gate</strong> hanya tersedia
          untuk <strong>Divisi Bisnis</strong>, <strong>Divisi Aset</strong>,{" "}
          <strong>Divisi Utilitas</strong>, dan <strong>Divisi IT</strong> sesuai
          pemisahan hak akses RBAC.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-xs font-semibold transition-colors"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (user?.role === "BISNIS") {
    return <BisnisValidationGateView />;
  }

  return <StandardValidationGatePage />;
}

function StandardValidationGatePage() {
  const { user } = useAuth();
  const {
    tenants,
    kamusRules,
    validations,
    stagingRows,
    setStagingRows,
    commitStagingToMaster,
    reviewValidationGate,
  } = useData();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>("ALL");
  const [selectedRowId, setSelectedRowId] = useState<string>("");
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadMeta, setUploadMeta] = useState<{
    fileName: string;
    sheetName: string;
    blockedColumns: string[];
  } | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [committing, setCommitting] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const canCommit = canCommitValidation(user?.role);

  const counts = useMemo(() => {
    const valid = stagingRows.filter((r) => r.statusValidasi === "VALID").length;
    const warning = stagingRows.filter(
      (r) => r.statusValidasi === "WARNING"
    ).length;
    const conflict = stagingRows.filter(
      (r) => r.statusValidasi === "CONFLICT"
    ).length;
    const needFix = warning + conflict;
    return { total: stagingRows.length, valid, warning, conflict, needFix };
  }, [stagingRows]);

  const filteredRows = useMemo(() => {
    if (filterMode === "ALL") return stagingRows;
    if (filterMode === "VALID") {
      return stagingRows.filter((r) => r.statusValidasi === "VALID");
    }
    return stagingRows.filter(
      (r) => r.statusValidasi === "WARNING" || r.statusValidasi === "CONFLICT"
    );
  }, [stagingRows, filterMode]);

  const activeRow: ValidatedStagingRow | null = useMemo(() => {
    return (
      stagingRows.find((r) => r.id === selectedRowId) ??
      filteredRows[0] ??
      stagingRows[0] ??
      null
    );
  }, [stagingRows, filteredRows, selectedRowId]);

  const handleDownloadTemplate = () => {
    const buffer = generateTemplateWorkbook();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_SIER04_Data_divisi.xlsx";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processExcelFile = async (file: File) => {
    setBanner(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelFile(buffer);
      const validated = validateStagingRows(parsed.rows, tenants, kamusRules);
      setStagingRows(validated);
      setSelectedRowId(validated[0]?.id ?? "");
      setFilterMode("ALL");
      setUploadMeta({
        fileName: file.name,
        sheetName: parsed.sheetName,
        blockedColumns: parsed.blockedColumns,
      });

      const conflictCount = validated.filter(
        (r) => r.statusValidasi === "CONFLICT"
      ).length;
      const warnCount = validated.filter(
        (r) => r.statusValidasi === "WARNING"
      ).length;

      setBanner({
        type: conflictCount > 0 ? "info" : "success",
        text: `Berhasil memproses ${validated.length} baris dari sheet "${parsed.sheetName}". Terdeteksi ${warnCount} baris butuh normalisasi nama PT/Cabang dan ${conflictCount} baris konflik kavling.`,
      });
      setUploadModalOpen(false);
      setPendingFile(null);
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal membaca berkas Excel. Pastikan format .xlsx valid.",
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingFile(file);
  };

  const handleNormalizeOne = (rowId: string) => {
    const next = applyNormalizeRow(stagingRows, rowId);
    setStagingRows(next);
    setBanner({
      type: "success",
      text: "Nama entitas berhasil dinormalisasi sesuai Kamus Data (awalan PT & hapus imbuhan bebas).",
    });
  };

  const handleNormalizeAll = () => {
    const next = applyNormalizeAll(stagingRows);
    setStagingRows(next);
    setBanner({
      type: "success",
      text: "Seluruh variasi nama tanpa awalan 'PT' dan imbuhan 'Cabang' telah dinormalisasi menjadi nama induk baku.",
    });
  };

  const handleResolveConflict = (
    canonicalKey: string,
    chosenKavling: string
  ) => {
    const next = applyResolveKavlingConflict(
      stagingRows,
      canonicalKey,
      chosenKavling
    );
    setStagingRows(next);
    setBanner({
      type: "success",
      text: `Konflik kavling lintas divisi berhasil diselaraskan ke kode baku ${chosenKavling}.`,
    });
  };

  const handleCommitToMaster = async () => {
    if (!user || !canCommit || stagingRows.length === 0) return;
    setCommitting(true);
    setBanner(null);
    try {
      const res = await commitStagingToMaster(stagingRows);
      setBanner({
        type: res.skippedConflicts === 0 ? "success" : "info",
        text:
          res.skippedConflicts === 0
            ? `Sukses! ${res.committedCount} baris bersih disimpan ke PostgreSQL Master Data dan dicatat permanen ke Audit Logs.`
            : `${res.committedCount} baris valid disimpan ke PostgreSQL Master Data & Audit Logs. ${res.skippedConflicts} baris konflik dicatat ke antrean Validation Gate.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal menyimpan data ke database Master.",
      });
    } finally {
      setCommitting(false);
    }
  };

  const handleReviewDbGate = async (
    id: string,
    status: "APPROVED" | "REJECTED"
  ) => {
    setReviewingId(id);
    setBanner(null);
    try {
      await reviewValidationGate(id, status);
      setBanner({
        type: "success",
        text: `Antrean validasi berhasil diperbarui menjadi ${status} dan dicatat ke Audit Logs.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal memproses review antrean validasi.",
      });
    } finally {
      setReviewingId(null);
    }
  };

  const activeHasNameIssue = activeRow ? !activeRow.isNormalized : false;
  const activeHadKavlingConflict = Boolean(
    activeRow?.conflictPeers && activeRow.conflictPeers.length > 0
  );
  const activeNeedsBothSteps = activeHasNameIssue && activeHadKavlingConflict;

  return (
    <div className="space-y-6">
      {/* Header & Excel Upload Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#083B70]">
              Validation &amp; Conflict Gate
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
              Mesin Validasi Kamus Data Aktif
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Impor Excel sheet{" "}
            <code className="font-mono text-xs bg-slate-100 px-2 py-0.5 rounded text-slate-800">
              SIER04 Data divisi
            </code>{" "}
            (header baris ke-2). Mendeteksi awalan PT, imbuhan bebas Cabang, dan
            selisih kode kavling K-01 s.d. K-12 sebelum masuk ke Master Data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors"
          >
            <Download className="h-4 w-4 text-slate-600" />
            <span>Unduh Template Baku</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPendingFile(null);
              setUploadModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold transition-colors shadow-2xs"
          >
            <Upload className="h-4 w-4" />
            <span>Unggah File Baru</span>
          </button>

          {stagingRows.length > 0 && (
            <button
              type="button"
              onClick={handleNormalizeAll}
              disabled={
                counts.warning === 0 && stagingRows.every((r) => r.isNormalized)
              }
              className="inline-flex items-center gap-2 rounded-xl border border-[#0B4A82]/25 bg-blue-50 hover:bg-blue-100 text-[#083B70] px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
              <span>1-Click Normalize Semua</span>
            </button>
          )}
        </div>
      </div>

      {/* Upload / Action Banners */}
      {uploadMeta && uploadMeta.blockedColumns.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 leading-relaxed">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-1 text-amber-700" />
          <div>
            <span className="font-bold">
              Isolasi Data Rahasia Aktif (Keuangan &amp; SDM):
            </span>{" "}
            Kolom terlarang berikut terdeteksi pada file{" "}
            <span className="font-semibold">{uploadMeta.fileName}</span> dan
            otomatis diblokir:{" "}
            <span className="font-mono text-xs font-semibold">
              {uploadMeta.blockedColumns.join(", ")}
            </span>
            .
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm font-medium leading-relaxed ${
            banner.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-blue-200 bg-blue-50 text-[#083B70]"
          }`}
        >
          {banner.type === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-1" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-1" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Excel Staging Workspace (when Excel uploaded) */}
      {stagingRows.length > 0 ? (
        <>
          {/* File Summary & 3 Dynamic Filter Tabs (valid + needFix === total) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setFilterMode("ALL")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border transition-colors tabular-nums ${
                  filterMode === "ALL"
                    ? "bg-[#0B4A82] text-white border-[#0B4A82]"
                    : "bg-white text-slate-800 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span>Semua Baris ({counts.total})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("VALID")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border transition-colors tabular-nums ${
                  filterMode === "VALID"
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                }`}
              >
                <span>Siap Simpan / Valid ({counts.valid})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterMode("NEEDS_FIX")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border transition-colors tabular-nums ${
                  filterMode === "NEEDS_FIX"
                    ? "bg-red-600 text-white border-red-600"
                    : "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
                }`}
              >
                <span>Perlu Perbaikan / Konflik ({counts.needFix})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
              <span className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-amber-800 font-semibold">
                Normalisasi: {counts.warning}
              </span>
              <span className="rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-red-700 font-semibold">
                Konflik Kavling: {counts.conflict}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Table */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#0B4A82]" />
                  <span className="text-base font-bold text-[#083B70]">
                    Pratinjau Data Staging (
                    {uploadMeta?.sheetName ?? "SIER04 Data divisi"})
                  </span>
                </div>
                <span className="text-xs text-slate-600">
                  Klik baris untuk inspeksi &amp; perbaikan
                </span>
              </div>

              <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
                <table className="w-full min-w-[768px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3.5">Baris</th>
                      <th className="px-4 py-3.5">Kode Lokal</th>
                      <th className="px-4 py-3.5">Input Nama Tenant</th>
                      <th className="px-4 py-3.5">Kavling</th>
                      <th className="px-4 py-3.5">Status Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-10 text-center text-slate-600"
                        >
                          Tidak ada baris pada filter ini.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, idx) => {
                        const isSelected = activeRow?.id === row.id;
                        return (
                          <tr
                            key={row.id}
                            onClick={() => setSelectedRowId(row.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-blue-50/90"
                                : row.statusValidasi === "CONFLICT"
                                  ? "bg-red-50/35 hover:bg-red-50/60"
                                  : row.statusValidasi === "WARNING"
                                    ? "bg-amber-50/25 hover:bg-amber-50/50"
                                    : "hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-4 py-4 font-mono text-xs text-slate-600 whitespace-nowrap align-middle">
                              #{String(row.rowNumber || idx + 1).padStart(2, "0")}{" "}
                              <span className="font-sans font-semibold text-slate-800">
                                {row.divisi}
                              </span>
                            </td>
                            <td className="px-4 py-4 font-mono font-bold text-[#083B70] align-middle">
                              {row.kodeLokal}
                            </td>
                            <td className="px-4 py-4 align-middle leading-relaxed">
                              <p className="font-semibold text-slate-900">
                                {row.isNormalized
                                  ? row.normalizedName
                                  : row.namaTenant}
                              </p>
                              {row.isNormalized &&
                                row.normalizedName !== row.namaTenant && (
                                  <p className="mt-0.5 text-xs text-emerald-700 font-medium">
                                    Dinormalisasi dari &ldquo;{row.namaTenant}
                                    &rdquo;
                                  </p>
                                )}
                            </td>
                            <td className="px-4 py-4 font-mono font-semibold align-middle">
                              <span
                                className={
                                  row.statusValidasi === "CONFLICT"
                                    ? "text-red-700 font-bold"
                                    : "text-slate-900"
                                }
                              >
                                {row.resolvedKavling}
                              </span>
                            </td>
                            <td className="px-4 py-4 align-middle">
                              {row.statusValidasi === "VALID" ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Siap &bull; {row.suggestedTenantCode}
                                </span>
                              ) : row.statusValidasi === "WARNING" ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
                                  <Wrench className="h-3.5 w-3.5" />
                                  Perlu Normalisasi
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 border border-red-300 px-3 py-1 text-xs font-bold text-red-700">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Konflik Kavling
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Inspector Panel (Fixes Row #02!) */}
            <div className="lg:col-span-5 space-y-5">
              {activeRow && (
                <>
                  {/* Card 1: Name Normalization Card */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0B4A82]">
                          Inspeksi Baris #
                          {String(activeRow.rowNumber).padStart(2, "0")} (
                          {activeRow.divisi} &bull; {activeRow.kodeLokal})
                        </p>
                        <h3 className="text-base font-bold text-[#083B70] mt-1">
                          {activeNeedsBothSteps
                            ? "Langkah 1/2: Saran Normalisasi Otomatis"
                            : "Saran Normalisasi & Pemetaan ID Induk"}
                        </h3>
                      </div>
                      <span className="rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs font-bold text-[#083B70] tabular-nums shrink-0">
                        Kemiripan: {activeRow.similarityScore}%
                      </span>
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed">
                      Penulisan{" "}
                      <span className="font-semibold text-slate-900">
                        &lsquo;{activeRow.namaTenant}&rsquo;
                      </span>{" "}
                      {activeHasNameIssue
                        ? "terdeteksi perlu diselaraskan ke"
                        : "terstandar pada"}{" "}
                      <span className="font-bold text-[#083B70]">
                        {activeRow.suggestedName} (
                        {activeRow.suggestedTenantCode})
                      </span>
                      .
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
                        <p className="text-xs text-slate-600 uppercase font-semibold">
                          Input Asli Excel
                        </p>
                        <p className="font-semibold text-slate-900">
                          {activeRow.namaTenant}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-1.5">
                        <p className="text-xs text-emerald-700 uppercase font-semibold">
                          Standar ({activeRow.suggestedTenantCode})
                        </p>
                        <p className="font-bold text-emerald-900">
                          {activeRow.suggestedName}
                        </p>
                      </div>
                    </div>

                    {!activeRow.isNormalized ? (
                      <button
                        type="button"
                        onClick={() => handleNormalizeOne(activeRow.id)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white py-3 px-4 text-sm font-semibold transition-colors"
                      >
                        <Sparkles className="h-4 w-4 text-sky-200" />
                        <span>
                          1-Click Normalize &rarr; {activeRow.suggestedName}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          Nama entitas baku &amp; tertaut ke{" "}
                          {activeRow.suggestedTenantCode}.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card 2: Kavling Conflict Card — ONLY rendered when row actually has a kavling conflict */}
                  {activeHadKavlingConflict && activeRow.conflictPeers && (
                    <div
                      className={`rounded-2xl border p-6 shadow-2xs space-y-4 ${
                        activeRow.isConflictResolved
                          ? "bg-emerald-50/60 border-emerald-200"
                          : "bg-red-50/70 border-red-200"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {activeRow.isConflictResolved ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <h3
                            className={`text-base font-bold ${
                              activeRow.isConflictResolved
                                ? "text-emerald-900"
                                : "text-red-900"
                            }`}
                          >
                            {activeRow.isConflictResolved
                              ? `Konflik Kavling Terselesaikan (${activeRow.suggestedName})`
                              : `${activeNeedsBothSteps ? "Langkah 2/2: " : ""}Resolusi Konflik Kode Kavling Lintas Divisi`}
                          </h3>
                          <p
                            className={`text-sm mt-1 leading-relaxed ${
                              activeRow.isConflictResolved
                                ? "text-emerald-800"
                                : "text-red-800"
                            }`}
                          >
                            {activeRow.isConflictResolved
                              ? `Seluruh divisi telah diselaraskan menggunakan kavling baku ${activeRow.resolvedKavling}.`
                              : "Pilih kode kavling resmi untuk menyatukan pencatatan antar-divisi:"}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {activeRow.conflictPeers.map((peer) => (
                          <div
                            key={peer.kodeLokal}
                            className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-4 py-3 text-sm"
                          >
                            <div>
                              <span className="font-bold text-slate-900">
                                Divisi {peer.divisi}
                              </span>
                              <span className="ml-2 font-mono text-xs text-slate-600">
                                ({peer.kodeLokal})
                              </span>
                            </div>
                            <span className="font-mono font-bold text-[#083B70]">
                              Kavling {peer.kodeKavling}
                            </span>
                          </div>
                        ))}
                      </div>

                      {!activeRow.isConflictResolved && (
                        <div className="space-y-2.5 pt-1">
                          <p className="text-xs font-bold uppercase tracking-wide text-red-900">
                            Tetapkan Kode Kavling Baku:
                          </p>
                          <div className="flex flex-wrap gap-2.5">
                            {Array.from(
                              new Set(
                                activeRow.conflictPeers.map(
                                  (p) => p.kodeKavling
                                )
                              )
                            ).map((kav) => (
                              <button
                                key={kav}
                                type="button"
                                onClick={() =>
                                  handleResolveConflict(
                                    activeRow.canonicalKey,
                                    kav
                                  )
                                }
                                className="flex-1 min-w-[150px] rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold transition-colors"
                              >
                                Gunakan Kavling {kav}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* All-clean SSOT Consolidation Banner (Mockup Page 13) + Bottom Commit Bar */}
          {counts.needFix === 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 flex items-start gap-3.5 text-sm text-emerald-900 leading-relaxed">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Ringkasan Konsolidasi Single Source of Truth
                </p>
                <p className="text-emerald-800 mt-1">
                  Seluruh {counts.total} baris dari{" "}
                  {uploadMeta?.fileName ?? "file impor"} telah lulus pemeriksaan
                  Kamus Data tanpa konflik kavling dan siap disimpan ke Master
                  Data.
                </p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm">
              {counts.conflict > 0 ? (
                <span className="inline-flex items-center gap-2 text-red-700 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {counts.conflict} baris konflik kavling ditahan sebelum masuk
                  ke Master Data.
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {counts.valid} dari {counts.total} baris valid siap disimpan
                  ke PostgreSQL Master Data!
                </span>
              )}
            </div>

            {canCommit ? (
              <button
                type="button"
                disabled={committing || counts.valid + counts.warning === 0}
                onClick={handleCommitToMaster}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-3 text-sm font-bold transition-colors shadow-2xs disabled:opacity-50 shrink-0"
              >
                <Save className="h-4 w-4" />
                <span>
                  {committing
                    ? "Menyimpan ke PostgreSQL..."
                    : `Simpan ${counts.valid + counts.warning} Data Valid ke Master Sekarang`}
                </span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 shrink-0">
                <Lock className="h-4 w-4 text-slate-500" />
                <span>
                  Simpan ke Master hanya dapat dilakukan PIC Bisnis / Aset /
                  Utilitas
                </span>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <FileSpreadsheet className="h-11 w-11 text-[#0B4A82] mx-auto" />
          <p className="mt-3.5 text-base font-bold text-[#083B70]">
            Unggah Berkas Excel (.xlsx) untuk Memulai Validasi Lintas Divisi
          </p>
          <p className="mt-1.5 text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
            Klik <strong>Unggah File Baru</strong> untuk memvalidasi sheet{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
              SIER04 Data divisi
            </code>{" "}
            terhadap aturan Kamus Data sebelum disimpan ke database PostgreSQL.
          </p>
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-5 py-2.5 text-sm font-semibold"
          >
            <Upload className="h-4 w-4" />
            <span>Pilih File Excel (.xlsx)</span>
          </button>
        </div>
      )}

      {/* Database ValidationGate Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#083B70]">
              Antrean Validation Gate di Database ({validations.length})
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Catatan konflik &amp; pengajuan validasi yang tersimpan pada tabel{" "}
              <code className="font-mono text-xs">validation_gates</code>{" "}
              (disinkronkan otomatis ke Master Data saat disetujui).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[768px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3.5">ID Gate</th>
                <th className="px-4 py-3.5">Divisi Asal</th>
                <th className="px-4 py-3.5">Jenis Konflik</th>
                <th className="px-4 py-3.5">Detail &amp; Payload</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Resolusi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {validations.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-slate-600"
                  >
                    Belum ada antrean validation gate di database.
                  </td>
                </tr>
              ) : (
                validations.map((vg) => (
                  <tr key={vg.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-4 font-mono text-xs font-semibold text-[#083B70] whitespace-nowrap">
                      {vg.id}
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-900">
                      {vg.source_division}
                    </td>
                    <td className="px-4 py-4 font-mono text-xs">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
                        {vg.conflict_type}
                      </span>
                    </td>
                    <td className="px-4 py-4 max-w-md text-slate-700 leading-relaxed">
                      {vg.conflict_detail ??
                        JSON.stringify(vg.payload_json).slice(0, 120)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold border ${
                          vg.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : vg.status === "REJECTED"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {vg.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap space-x-2">
                      {vg.status === "PENDING" &&
                      (canCommit || user?.role === "IT_ADMIN") ? (
                        <>
                          <button
                            type="button"
                            disabled={reviewingId === vg.id}
                            onClick={() =>
                              void handleReviewDbGate(vg.id, "APPROVED")
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            Setujui
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === vg.id}
                            onClick={() =>
                              void handleReviewDbGate(vg.id, "REJECTED")
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            Tolak
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-600">
                          {vg.reviewer?.email ?? "-"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Unggah File Baru (.xlsx) - Mockup Page 13 */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#083B70]">
                  Unggah Berkas Impor Excel (.xlsx)
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Validasi Kamus Data otomatis sebelum masuk ke Master Data
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileInputChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0B4A82] bg-slate-50/70 hover:bg-blue-50/40 p-8 text-center transition-colors"
              >
                <Upload className="h-9 w-9 text-[#0B4A82] mx-auto" />
                <p className="mt-3 text-base font-bold text-[#083B70]">
                  {pendingFile
                    ? pendingFile.name
                    : "Klik untuk memilih file Excel (.xlsx)"}
                </p>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {pendingFile
                    ? `Ukuran: ${(pendingFile.size / 1024).toFixed(1)} KB — Siap diproses`
                    : 'Mendukung sheet "SIER04 Data divisi" (header pada baris ke-2)'}
                </p>
              </button>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    Butuh format kolom standar?
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Divisi, Kode lokal, Nama tenant dummy, Kode kavling, Status
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-[#083B70] shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template Baku
                </button>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!pendingFile}
                onClick={() => pendingFile && void processExcelFile(pendingFile)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" />
                <span>Proses &amp; Jalankan Validasi</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
