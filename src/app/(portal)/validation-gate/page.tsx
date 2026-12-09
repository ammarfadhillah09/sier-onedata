"use client";

import React, { useMemo, useRef, useState } from "react";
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
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { canCommitValidation } from "@/lib/rbac";
import {
  applyNormalizeAll,
  applyNormalizeRow,
  applyResolveKavlingConflict,
  generateTemplateWorkbook,
  parseExcelFile,
  validateStagingRows,
} from "@/lib/validationEngine";
import type { ValidatedStagingRow } from "@/types/frontend";

type FilterMode = "ALL" | "VALID" | "WARNING" | "CONFLICT";

export default function ValidationGatePage() {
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
    return { total: stagingRows.length, valid, warning, conflict };
  }, [stagingRows]);

  const filteredRows = useMemo(() => {
    if (filterMode === "ALL") return stagingRows;
    return stagingRows.filter((r) => r.statusValidasi === filterMode);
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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner(null);

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelFile(buffer);
      const validated = validateStagingRows(parsed.rows, tenants, kamusRules);
      setStagingRows(validated);
      setSelectedRowId(validated[0]?.id ?? "");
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
        text: `Berhasil membaca ${validated.length} baris dari sheet "${parsed.sheetName}". Terdeteksi ${warnCount} baris butuh normalisasi nama PT/Cabang dan ${conflictCount} baris terkait konflik kavling.`,
      });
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

  return (
    <div className="space-y-5">
      {/* Header & Excel Upload Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#0B2C52]">
              Validation &amp; Conflict Gate — Impor Excel Lintas Divisi
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              Mesin Validasi Kamus Data Aktif
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Mendukung sheet{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
              SIER04 Data divisi
            </code>{" "}
            (header baris ke-2). Mendeteksi awalan PT, imbuhan bebas Cabang, dan
            konflik kavling antar-divisi sebelum disimpan ke PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Download className="h-4 w-4 text-slate-500" />
            <span>Unduh Template .xlsx</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5FA7] hover:bg-[#174E8A] text-white px-3.5 py-2 text-xs font-semibold transition-colors shadow-xs"
          >
            <Upload className="h-4 w-4" />
            <span>Unggah File .xlsx</span>
          </button>

          {stagingRows.length > 0 && (
            <button
              type="button"
              onClick={handleNormalizeAll}
              disabled={
                counts.warning === 0 && stagingRows.every((r) => r.isNormalized)
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4 text-sky-300" />
              <span>1-Click Normalize Semua</span>
            </button>
          )}
        </div>
      </div>

      {/* Upload / Action Banners */}
      {uploadMeta && uploadMeta.blockedColumns.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <span className="font-bold">
              Isolasi Data Rahasia Aktif (Keuangan &amp; SDM):
            </span>{" "}
            Kolom terlarang berikut terdeteksi pada file{" "}
            <span className="font-semibold">{uploadMeta.fileName}</span> dan
            otomatis diblokir:{" "}
            <span className="font-mono font-semibold">
              {uploadMeta.blockedColumns.join(", ")}
            </span>
            .
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium ${
            banner.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-blue-200 bg-blue-50 text-[#0B2C52]"
          }`}
        >
          {banner.type === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Excel Staging Workspace (when Excel uploaded) */}
      {stagingRows.length > 0 ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                filterMode === "ALL"
                  ? "bg-[#0B2C52] text-white border-[#0B2C52]"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <p className="text-[11px] opacity-80 font-medium">
                Total Baris Staging
              </p>
              <p className="text-xl font-bold mt-0.5">{counts.total} Baris</p>
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("VALID")}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                filterMode === "VALID"
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50"
              }`}
            >
              <p className="text-[11px] opacity-80 font-medium">
                Siap Simpan / Valid
              </p>
              <p className="text-xl font-bold mt-0.5">{counts.valid} Baris</p>
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("WARNING")}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                filterMode === "WARNING"
                  ? "bg-amber-600 text-white border-amber-600"
                  : "bg-white text-amber-800 border-amber-200 hover:bg-amber-50"
              }`}
            >
              <p className="text-[11px] opacity-80 font-medium">
                Normalisasi PT / Cabang
              </p>
              <p className="text-xl font-bold mt-0.5">{counts.warning} Baris</p>
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("CONFLICT")}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                filterMode === "CONFLICT"
                  ? "bg-red-600 text-white border-red-600"
                  : "bg-white text-red-700 border-red-200 hover:bg-red-50"
              }`}
            >
              <p className="text-[11px] opacity-80 font-medium">
                Konflik Kavling (Ditahan)
              </p>
              <p className="text-xl font-bold mt-0.5">
                {counts.conflict} Baris
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-[#1D5FA7]" />
                  <span className="text-sm font-bold text-[#0B2C52]">
                    Pratinjau Data Staging (
                    {uploadMeta?.sheetName ?? "SIER04 Data divisi"})
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  Klik baris untuk inspeksi &amp; perbaikan
                </span>
              </div>

              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                      <th className="px-3.5 py-3">Divisi</th>
                      <th className="px-3.5 py-3">Kode Lokal</th>
                      <th className="px-3.5 py-3">Input Nama Tenant</th>
                      <th className="px-3.5 py-3">Kavling</th>
                      <th className="px-3.5 py-3">Status Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row) => {
                      const isSelected = activeRow?.id === row.id;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedRowId(row.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-blue-50/90"
                              : row.statusValidasi === "CONFLICT"
                                ? "bg-red-50/40 hover:bg-red-50/70"
                                : row.statusValidasi === "WARNING"
                                  ? "bg-amber-50/30 hover:bg-amber-50/60"
                                  : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-3.5 py-3 font-semibold text-slate-700">
                            {row.divisi}
                          </td>
                          <td className="px-3.5 py-3 font-mono font-bold text-[#0B2C52]">
                            {row.kodeLokal}
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-semibold text-slate-900">
                              {row.isNormalized
                                ? row.normalizedName
                                : row.namaTenant}
                            </p>
                            {row.isNormalized &&
                              row.normalizedName !== row.namaTenant && (
                                <p className="text-[10px] text-emerald-700">
                                  Dinormalisasi dari &ldquo;{row.namaTenant}
                                  &rdquo;
                                </p>
                              )}
                          </td>
                          <td className="px-3.5 py-3 font-mono font-semibold">
                            <span
                              className={
                                row.statusValidasi === "CONFLICT"
                                  ? "text-red-700 font-bold"
                                  : "text-slate-800"
                              }
                            >
                              {row.resolvedKavling}
                            </span>
                          </td>
                          <td className="px-3.5 py-3">
                            {row.statusValidasi === "VALID" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Valid • {row.suggestedTenantCode}
                              </span>
                            ) : row.statusValidasi === "WARNING" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                <Wrench className="h-3 w-3" />
                                Perlu Normalisasi
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 border border-red-300 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                                <AlertTriangle className="h-3 w-3" />
                                Konflik Kavling
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 space-y-4">
              {activeRow && (
                <>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D5FA7]">
                          Inspektur Baris ({activeRow.divisi} •{" "}
                          {activeRow.kodeLokal})
                        </p>
                        <h3 className="text-sm font-bold text-[#0B2C52] mt-0.5">
                          Saran Normalisasi &amp; Pemetaan ID Induk
                        </h3>
                      </div>
                      <span className="rounded-lg bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-bold text-[#0B2C52]">
                        Fuzzy Match: {activeRow.similarityScore}%
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <p className="text-[10px] text-slate-500 uppercase font-semibold">
                          Input Asli Excel
                        </p>
                        <p className="mt-1 font-semibold text-slate-800">
                          {activeRow.namaTenant}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                        <p className="text-[10px] text-emerald-700 uppercase font-semibold">
                          Saran Nama Baku ({activeRow.suggestedTenantCode})
                        </p>
                        <p className="mt-1 font-bold text-emerald-900">
                          {activeRow.suggestedName}
                        </p>
                      </div>
                    </div>

                    {!activeRow.isNormalized ? (
                      <button
                        type="button"
                        onClick={() => handleNormalizeOne(activeRow.id)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white py-2.5 px-4 text-xs font-semibold transition-colors"
                      >
                        <Sparkles className="h-4 w-4 text-sky-300" />
                        <span>
                          1-Click Normalize &amp; Tautkan ke{" "}
                          {activeRow.suggestedName}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          Nama entitas telah baku dan tertaut ke{" "}
                          {activeRow.suggestedTenantCode}.
                        </span>
                      </div>
                    )}
                  </div>

                  {activeRow.conflictPeers &&
                    activeRow.conflictPeers.length > 0 && (
                      <div
                        className={`rounded-2xl border p-5 shadow-xs space-y-3.5 ${
                          activeRow.isConflictResolved
                            ? "bg-emerald-50/60 border-emerald-200"
                            : "bg-red-50/70 border-red-200"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {activeRow.isConflictResolved ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <h3
                              className={`text-sm font-bold ${
                                activeRow.isConflictResolved
                                  ? "text-emerald-900"
                                  : "text-red-900"
                              }`}
                            >
                              {activeRow.isConflictResolved
                                ? `Konflik Kavling Terselesaikan (${activeRow.suggestedName})`
                                : `Deteksi Konflik Kavling Lintas Divisi (${activeRow.suggestedName})`}
                            </h3>
                            <p
                              className={`text-xs mt-0.5 ${
                                activeRow.isConflictResolved
                                  ? "text-emerald-700"
                                  : "text-red-700"
                              }`}
                            >
                              {activeRow.isConflictResolved
                                ? `Seluruh divisi telah diselaraskan menggunakan kavling baku ${activeRow.resolvedKavling}.`
                                : "Pilih kode kavling resmi untuk menyatukan pencatatan antar-divisi:"}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {activeRow.conflictPeers.map((peer) => (
                            <div
                              key={peer.kodeLokal}
                              className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs"
                            >
                              <div>
                                <span className="font-bold text-slate-800">
                                  Divisi {peer.divisi}
                                </span>
                                <span className="ml-2 font-mono text-[11px] text-slate-500">
                                  ({peer.kodeLokal})
                                </span>
                              </div>
                              <span className="font-mono font-bold text-[#0B2C52]">
                                Kavling {peer.kodeKavling}
                              </span>
                            </div>
                          ))}
                        </div>

                        {!activeRow.isConflictResolved && (
                          <div className="space-y-2 pt-1">
                            <p className="text-[11px] font-bold text-red-900">
                              Resolusi Konflik (Tetapkan Kavling Baku):
                            </p>
                            <div className="flex flex-wrap gap-2">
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
                                  className="flex-1 min-w-[140px] rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-3 py-2 text-xs font-semibold transition-colors"
                                >
                                  Gunakan {kav} (Samakan Semua)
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

          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs">
              {counts.conflict > 0 ? (
                <span className="inline-flex items-center gap-2 text-red-700 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {counts.conflict} baris konflik kavling ditahan sebelum
                  masuk ke Master Data.
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Seluruh {counts.total} baris bersih dan siap disimpan ke
                  PostgreSQL Master Data!
                </span>
              )}
            </div>

            {canCommit ? (
              <button
                type="button"
                disabled={committing || counts.valid + counts.warning === 0}
                onClick={handleCommitToMaster}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-xs font-bold transition-colors shadow-xs disabled:opacity-50 shrink-0"
              >
                <Save className="h-4 w-4" />
                <span>
                  {committing
                    ? "Menyimpan ke PostgreSQL..."
                    : `Simpan Data Valid ke Master (${counts.valid + counts.warning}/${counts.total})`}
                </span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600 shrink-0">
                <Lock className="h-3.5 w-3.5" />
                <span>
                  Simpan ke Master hanya dapat dilakukan PIC Bisnis / Aset /
                  Utilitas
                </span>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <FileSpreadsheet className="h-10 w-10 text-[#1D5FA7] mx-auto" />
          <p className="mt-3 text-sm font-bold text-[#0B2C52]">
            Unggah Berkas Excel (.xlsx) untuk Memulai Validasi Lintas Divisi
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-lg mx-auto">
            Klik <strong>Unggah File .xlsx</strong> untuk memvalidasi sheet{" "}
            <code className="font-mono bg-slate-100 px-1 rounded">
              SIER04 Data divisi
            </code>{" "}
            secara otomatis terhadap aturan Kamus Data sebelum disimpan ke
            database PostgreSQL.
          </p>
        </div>
      )}

      {/* Database ValidationGate Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0B2C52]">
              Antrean Validation Gate di Database ({validations.length})
            </h3>
            <p className="text-xs text-slate-500">
              Catatan konflik &amp; pengajuan validasi yang tersimpan pada tabel{" "}
              <code className="font-mono">validation_gates</code>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">ID Gate</th>
                <th className="px-4 py-3">Divisi Asal</th>
                <th className="px-4 py-3">Jenis Konflik</th>
                <th className="px-4 py-3">Detail &amp; Payload</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Resolusi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {validations.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada antrean validation gate di database.
                  </td>
                </tr>
              ) : (
                validations.map((vg) => (
                  <tr key={vg.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0B2C52]">
                      {vg.id}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-700">
                      {vg.source_division}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                        {vg.conflict_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-md text-slate-600">
                      {vg.conflict_detail ??
                        JSON.stringify(vg.payload_json).slice(0, 120)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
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
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {vg.status === "PENDING" &&
                      (canCommit || user?.role === "IT_ADMIN") ? (
                        <>
                          <button
                            type="button"
                            disabled={reviewingId === vg.id}
                            onClick={() =>
                              void handleReviewDbGate(vg.id, "APPROVED")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
                          >
                            <ThumbsUp className="h-3 w-3" />
                            Setujui
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === vg.id}
                            onClick={() =>
                              void handleReviewDbGate(vg.id, "REJECTED")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
                          >
                            <ThumbsDown className="h-3 w-3" />
                            Tolak
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400">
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
    </div>
  );
}
