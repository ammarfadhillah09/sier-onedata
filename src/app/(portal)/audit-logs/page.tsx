"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { useData } from "@/context/DataContext";
import { exportAuditLogsCsv, exportAuditLogsPdf } from "@/lib/exporters";
import { getRoleLabel } from "@/lib/rbac";
import type { AuditLogDTO } from "@/types/api";

function getActionBadgeClass(action: string): string {
  if (action.includes("HANDOVER") || action.includes("USER")) {
    return "bg-indigo-50 text-indigo-800 border-indigo-200";
  }
  if (action.includes("APPROVED") || action.includes("CREATED")) {
    return "bg-emerald-50 text-emerald-800 border-emerald-200";
  }
  if (action.includes("REJECTED") || action.includes("DEACTIVATED")) {
    return "bg-red-50 text-red-700 border-red-200";
  }
  return "bg-blue-50 text-[#083B70] border-blue-200";
}

function summarizeInlineChange(log: AuditLogDTO): {
  beforeText: string | null;
  afterText: string | null;
} {
  const beforeEntries = log.before_json ? Object.entries(log.before_json) : [];
  const afterEntries = log.after_json ? Object.entries(log.after_json) : [];

  const beforeText =
    beforeEntries.length > 0
      ? beforeEntries
          .slice(0, 2)
          .map(([k, v]) => `${k}: ${String(v)}`)
          .join(", ")
      : null;

  const afterText =
    afterEntries.length > 0
      ? afterEntries
          .slice(0, 2)
          .map(([k, v]) => `${k}: ${String(v)}`)
          .join(", ")
      : null;

  return { beforeText, afterText };
}

export default function AuditLogsPage() {
  const { auditLogs } = useData();
  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState<string>("ALL");
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [selectedLog, setSelectedLog] = useState<AuditLogDTO | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const distinctActions = useMemo(() => {
    return Array.from(new Set(auditLogs.map((l) => l.action)));
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (divisionFilter !== "ALL" && log.actor?.role !== divisionFilter) {
        return false;
      }
      if (actionFilter !== "ALL" && log.action !== actionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.entity_id.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.actor?.full_name.toLowerCase().includes(q) ?? false) ||
        (log.actor?.email.toLowerCase().includes(q) ?? false) ||
        JSON.stringify(log.after_json ?? {})
          .toLowerCase()
          .includes(q)
      );
    });
  }, [auditLogs, search, divisionFilter, actionFilter]);

  const summaryStats = useMemo(() => {
    const picContinuityCount = auditLogs.filter(
      (l) => l.action.includes("HANDOVER") || l.action.startsWith("USER_")
    ).length;
    const validHmacCount = auditLogs.filter(
      (l) => l.is_hmac_valid !== false
    ).length;
    return {
      total: auditLogs.length,
      picContinuityCount,
      validHmacCount,
    };
  }, [auditLogs]);

  const diffKeys = useMemo(() => {
    if (!selectedLog) return [];
    const before = selectedLog.before_json ?? {};
    const after = selectedLog.after_json ?? {};
    return Array.from(
      new Set([...Object.keys(before), ...Object.keys(after)])
    );
  }, [selectedLog]);

  const handleExportCsv = () => {
    exportAuditLogsCsv(filteredLogs);
    setExportNotice("Berhasil mengunduh SIER-OneData_Audit_Log.csv");
    setTimeout(() => setExportNotice(null), 3500);
  };

  const handleExportPdf = () => {
    exportAuditLogsPdf(filteredLogs);
    setExportNotice("Berhasil mengunduh SIER-OneData_Bukti_Audit.pdf");
    setTimeout(() => setExportNotice(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Strictly Read-Only Header (Mockup Page 19) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#083B70]">
              Riwayat Audit Log Permanen (Append-Only)
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3 py-1 text-xs font-bold tracking-wide">
              <Lock className="h-3.5 w-3.5 text-amber-300" />
              APPEND-ONLY LOCKED
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Catatan transaksi perubahan data induk, validasi konflik, dan
            mutasi pergantian PIC di PT SIER.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            <span>Ekspor Log Audit (.csv)</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold transition-colors shadow-2xs"
          >
            <FileText className="h-4 w-4" />
            <span>Unduh Bukti Audit (PDF)</span>
            <Download className="h-4 w-4 opacity-85" />
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* Policy Notice Banner (uses "Divisi IT" — ZERO "Super Admin") */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-4 flex items-start gap-3 text-sm text-[#083B70] leading-relaxed">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-1 text-[#0B4A82]" />
        <p>
          <strong>Kebijakan Integritas Append-Only Aktif:</strong> Catatan log
          terkunci secara permanen pada level basis data (operasi{" "}
          <code className="font-mono text-xs font-semibold">UPDATE</code> dan{" "}
          <code className="font-mono text-xs font-semibold">DELETE</code>{" "}
          dinonaktifkan untuk seluruh peran termasuk <strong>Divisi IT</strong>).
        </p>
      </div>

      {/* 3 Audit Summary KPI Cards (Mockup Page 19) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Total Aktivitas Tercatat
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
              {summaryStats.total} Log
            </p>
          </div>
          <span className="h-11 w-11 rounded-xl bg-blue-50 text-[#0B4A82] flex items-center justify-center shrink-0">
            <History className="h-5 w-5" />
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Kontinuitas Pergantian PIC
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-bold text-[#083B70] tabular-nums">
              {summaryStats.picContinuityCount} Peristiwa
            </p>
          </div>
          <span className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <UserCheck className="h-5 w-5" />
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Integritas Tabel Log
            </p>
            <p className="mt-2 text-lg sm:text-xl font-bold text-emerald-700">
              Terkunci (Immutable)
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {summaryStats.validHmacCount} / {summaryStats.total} HMAC-SHA256
              Valid
            </p>
          </div>
          <span className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Lock className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ID entitas (SIER-TNT-001, K-01), nama PIC, atau jenis aksi..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={divisionFilter}
          onChange={(e) => setDivisionFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800"
        >
          <option value="ALL">Semua Divisi</option>
          <option value="BISNIS">Divisi Bisnis</option>
          <option value="ASET">Divisi Aset</option>
          <option value="UTILITAS">Divisi Utilitas</option>
          <option value="IT_ADMIN">Divisi IT</option>
          <option value="SEKRETARIAT">Sekretariat</option>
        </select>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800"
        >
          <option value="ALL">Semua Aksi</option>
          {distinctActions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[768px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3.5">Waktu (WIB)</th>
                <th className="px-4 py-3.5">Pelaku (PIC)</th>
                <th className="px-4 py-3.5">Divisi</th>
                <th className="px-4 py-3.5">Entitas &amp; ID Induk</th>
                <th className="px-4 py-3.5">Jenis Aksi</th>
                <th className="px-4 py-3.5">Perubahan Nilai</th>
                <th className="px-4 py-3.5">HMAC</th>
                <th className="px-4 py-3.5 text-right">Diff JSON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-slate-600"
                  >
                    Tidak ada riwayat perubahan pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const preview = summarizeInlineChange(log);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums align-middle">
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="px-4 py-4 align-middle leading-relaxed">
                        <p className="font-semibold text-slate-900">
                          {log.actor?.full_name ?? log.actor_id}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {log.actor?.email ?? "-"}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-slate-800 font-medium whitespace-nowrap align-middle">
                        {getRoleLabel(log.actor?.role)}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs whitespace-nowrap align-middle">
                        <span className="text-slate-600">
                          {log.entity_type}
                        </span>
                        <span className="mx-1 text-slate-400">/</span>
                        <span className="font-bold text-slate-900">
                          {log.entity_id}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap align-middle">
                        <span
                          className={`inline-flex rounded-md border px-2.5 py-1 font-mono text-xs font-bold ${getActionBadgeClass(
                            log.action
                          )}`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-4 max-w-xs text-xs space-y-1 align-middle">
                        {preview.beforeText && (
                          <p className="truncate text-red-700 font-mono">
                            - {preview.beforeText}
                          </p>
                        )}
                        {preview.afterText && (
                          <p className="truncate text-emerald-700 font-mono">
                            + {preview.afterText}
                          </p>
                        )}
                        {!preview.beforeText && !preview.afterText && (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap align-middle">
                        {log.is_hmac_valid !== false ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            VALID
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700">
                            INVALID
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-right whitespace-nowrap align-middle">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#083B70]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detail Diff
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* JSON Diff Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="bg-[#083B70] text-white px-6 py-5 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-white/15 px-2.5 py-1 font-mono text-xs font-bold">
                    {selectedLog.action}
                  </span>
                  <span className="text-sm text-sky-100">
                    {selectedLog.entity_type} &bull; {selectedLog.entity_id}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-sky-100/90">
                  Pelaku: {selectedLog.actor?.full_name ?? selectedLog.actor_id}{" "}
                  &bull;{" "}
                  {new Date(selectedLog.created_at).toLocaleString("id-ID")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-sm">
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 w-44">Atribut</th>
                      <th className="px-4 py-3 bg-red-50/60 text-red-900">
                        data_sebelum
                      </th>
                      <th className="px-4 py-3 bg-emerald-50/60 text-emerald-900">
                        data_sesudah
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-xs">
                    {diffKeys.map((key) => {
                      const prevVal = selectedLog.before_json?.[key];
                      const nextVal = selectedLog.after_json?.[key];
                      const changed =
                        JSON.stringify(prevVal) !== JSON.stringify(nextVal);
                      return (
                        <tr
                          key={key}
                          className={changed ? "bg-amber-50/30" : ""}
                        >
                          <td className="px-4 py-3 font-bold text-slate-800">
                            {key}
                          </td>
                          <td className="px-4 py-3 bg-red-50/30 text-red-800 break-all leading-relaxed">
                            {prevVal === undefined
                              ? "null"
                              : JSON.stringify(prevVal)}
                          </td>
                          <td className="px-4 py-3 bg-emerald-50/30 text-emerald-900 break-all leading-relaxed">
                            {nextVal === undefined
                              ? "null"
                              : JSON.stringify(nextVal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-red-300 mb-2">
                    JSON data_sebelum
                  </p>
                  <pre className="text-xs font-mono overflow-x-auto leading-relaxed">
                    {JSON.stringify(selectedLog.before_json, null, 2)}
                  </pre>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2">
                    JSON data_sesudah
                  </p>
                  <pre className="text-xs font-mono overflow-x-auto leading-relaxed">
                    {JSON.stringify(selectedLog.after_json, null, 2)}
                  </pre>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase text-slate-600">
                    Tanda Tangan Kriptografi (HMAC-SHA256)
                  </p>
                  <p className="font-mono text-xs text-slate-800 break-all mt-1">
                    {selectedLog.hmac_hash}
                  </p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  <Lock className="h-3.5 w-3.5" />
                  IMMUTABLE
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
