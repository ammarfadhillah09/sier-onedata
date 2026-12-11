"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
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
import { BisnisAuditLogsView } from "@/components/bisnis/BisnisAuditLogsView";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  buildAuditLookup,
  computeAuditFieldDiffs,
  getAuditActionMeta,
  isPicContinuityAuditLog,
  resolveAuditEntity,
  summarizeAuditChangesPlainText,
} from "@/lib/audit-format";
import { exportAuditLogsCsv, exportAuditLogsPdf } from "@/lib/exporters";
import { getRoleLabel } from "@/lib/rbac";
import type { AuditLogDTO } from "@/types/api";

export default function AuditLogsPage() {
  const { user } = useAuth();

  if (user?.role === "BISNIS") {
    return <BisnisAuditLogsView />;
  }

  return <StandardAuditLogsPage />;
}

function StandardAuditLogsPage() {
  const { auditLogs, tenants, locations, utilities, users, validations } =
    useData();
  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState<string>("ALL");
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [selectedLog, setSelectedLog] = useState<AuditLogDTO | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const auditLookup = useMemo(
    () =>
      buildAuditLookup({
        tenants,
        locations,
        utilities,
        users,
        validations,
        auditLogs,
      }),
    [tenants, locations, utilities, users, validations, auditLogs]
  );

  const distinctActions = useMemo(() => {
    return Array.from(new Set(auditLogs.map((l) => l.action)));
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const actorRole =
        log.actor?.role ?? auditLookup.usersById.get(log.actor_id)?.role;
      if (divisionFilter !== "ALL" && actorRole !== divisionFilter) {
        return false;
      }
      if (actionFilter !== "ALL" && log.action !== actionFilter) {
        return false;
      }
      if (!q) return true;

      const entity = resolveAuditEntity(log, auditLookup);
      const actionMeta = getAuditActionMeta(log.action);
      const actorSummary = auditLookup.usersById.get(log.actor_id);
      const actorName = log.actor?.full_name ?? actorSummary?.full_name ?? "";
      const actorEmail = log.actor?.email ?? actorSummary?.email ?? "";
      const changeText = summarizeAuditChangesPlainText(log, auditLookup);

      return (
        entity.primaryCode.toLowerCase().includes(q) ||
        (entity.secondaryLabel?.toLowerCase().includes(q) ?? false) ||
        entity.entityTypeLabel.toLowerCase().includes(q) ||
        log.entity_id.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q) ||
        actionMeta.label.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        actorName.toLowerCase().includes(q) ||
        actorEmail.toLowerCase().includes(q) ||
        changeText.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditLookup, search, divisionFilter, actionFilter]);

  const summaryStats = useMemo(() => {
    const picContinuityCount = auditLogs.filter((l) =>
      isPicContinuityAuditLog(l)
    ).length;
    const validHmacCount = auditLogs.filter(
      (l) => l.is_hmac_valid === true
    ).length;
    return {
      total: auditLogs.length,
      picContinuityCount,
      validHmacCount,
      allHmacValid:
        auditLogs.length === 0 || validHmacCount === auditLogs.length,
    };
  }, [auditLogs]);

  const selectedModalData = useMemo(() => {
    if (!selectedLog) return null;
    const entity = resolveAuditEntity(selectedLog, auditLookup);
    const actionMeta = getAuditActionMeta(selectedLog.action);
    const allDiffs = computeAuditFieldDiffs(selectedLog, auditLookup, {
      includeUnchanged: true,
    });
    // Place changed fields first so auditors immediately see what changed
    const sortedDiffs = [...allDiffs].sort((a, b) => {
      const aChanged = a.changeKind !== "unchanged" ? 0 : 1;
      const bChanged = b.changeKind !== "unchanged" ? 0 : 1;
      return aChanged - bChanged;
    });
    const actorSummary = auditLookup.usersById.get(selectedLog.actor_id);
    const actorName =
      selectedLog.actor?.full_name ??
      actorSummary?.full_name ??
      selectedLog.actor_id.slice(0, 8);
    const actorRole = getRoleLabel(
      selectedLog.actor?.role ?? actorSummary?.role
    );

    return {
      entity,
      actionMeta,
      diffs: sortedDiffs,
      actorName,
      actorRole,
    };
  }, [selectedLog, auditLookup]);

  const handleExportCsv = () => {
    exportAuditLogsCsv(filteredLogs, {
      tenants,
      locations,
      utilities,
      users,
      validations,
    });
    setExportNotice("Berhasil mengunduh SIER-OneData_Audit_Log.csv");
    setTimeout(() => setExportNotice(null), 3500);
  };

  const handleExportPdf = () => {
    exportAuditLogsPdf(filteredLogs, {
      tenants,
      locations,
      utilities,
      users,
      validations,
    });
    setExportNotice("Berhasil mengunduh SIER-OneData_Bukti_Audit.pdf");
    setTimeout(() => setExportNotice(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Strictly Read-Only Header */}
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

      {/* Policy Notice Banner */}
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

      {/* 3 Audit Summary KPI Cards */}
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
            <p className="mt-1 text-xs text-slate-500">
              Khusus mutasi &amp; manajemen akun PIC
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
            <p
              className={`mt-2 text-lg sm:text-xl font-bold ${
                summaryStats.allHmacValid ? "text-emerald-700" : "text-red-700"
              }`}
            >
              {summaryStats.allHmacValid
                ? "Terkunci (Immutable)"
                : "Anomali Hash Terdeteksi"}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {summaryStats.validHmacCount} / {summaryStats.total} HMAC-SHA256
              Valid
            </p>
          </div>
          <span
            className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
              summaryStats.allHmacValid
                ? "bg-emerald-50 text-emerald-700"
                : "bg-red-50 text-red-700"
            }`}
          >
            {summaryStats.allHmacValid ? (
              <Lock className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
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
            placeholder="Cari kode bisnis (SIER-TNT-001, SIER-RKT-A01), nomor meter, nama PIC, atau jenis aksi..."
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
          <option value="ALL">Semua Jenis Aksi</option>
          {distinctActions.map((act) => (
            <option key={act} value={act}>
              {getAuditActionMeta(act).label}
            </option>
          ))}
        </select>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3.5 whitespace-nowrap">Waktu (WIB)</th>
                <th className="px-4 py-3.5 min-w-[200px]">Pelaku (PIC)</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Divisi</th>
                <th className="px-4 py-3.5 min-w-[180px]">
                  Entitas &amp; ID Induk
                </th>
                <th className="px-4 py-3.5 whitespace-nowrap">Jenis Aksi</th>
                <th className="px-4 py-3.5 min-w-[280px]">Perubahan Nilai</th>
                <th className="px-4 py-3.5 whitespace-nowrap">HMAC</th>
                <th className="px-4 py-3.5 text-right whitespace-nowrap">
                  Detail
                </th>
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
                  const entity = resolveAuditEntity(log, auditLookup);
                  const actionMeta = getAuditActionMeta(log.action);
                  const changedDiffs = computeAuditFieldDiffs(
                    log,
                    auditLookup,
                    { includeUnchanged: false }
                  );
                  const actorSummary = auditLookup.usersById.get(log.actor_id);
                  const actorName =
                    log.actor?.full_name ??
                    actorSummary?.full_name ??
                    log.actor_id.slice(0, 8);
                  const actorEmail =
                    log.actor?.email ?? actorSummary?.email ?? "-";
                  const actorRole =
                    log.actor?.role ?? actorSummary?.role ?? null;
                  const isCreation = log.before_json === null;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums align-top">
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </td>

                      <td className="px-4 py-4 min-w-[200px] align-top leading-snug">
                        <p
                          className="font-semibold text-slate-900"
                          title={
                            !log.actor && !actorSummary
                              ? `ID Pelaku: ${log.actor_id}`
                              : undefined
                          }
                        >
                          {actorName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 break-all">
                          {actorEmail}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-slate-800 font-medium whitespace-nowrap align-top">
                        {getRoleLabel(actorRole)}
                      </td>

                      <td className="px-4 py-4 min-w-[180px] align-top">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          {entity.entityTypeLabel}
                        </span>
                        <span
                          title={`ID Penuh: ${entity.fullId}`}
                          className={`mt-0.5 inline-block text-xs font-bold text-[#083B70] ${
                            entity.isFallback
                              ? "font-mono underline decoration-dotted cursor-help"
                              : ""
                          }`}
                        >
                          {entity.primaryCode}
                        </span>
                        {entity.secondaryLabel && (
                          <span className="block mt-0.5 text-xs text-slate-600 whitespace-normal break-words">
                            {entity.secondaryLabel}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap align-top">
                        <span
                          title={`Kode Aksi: ${log.action}`}
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${actionMeta.badgeClass}`}
                        >
                          {actionMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-4 min-w-[280px] max-w-md whitespace-normal break-words text-xs align-top">
                        {changedDiffs.length === 0 ? (
                          <span className="text-slate-400 italic">
                            Tidak ada perubahan atribut
                          </span>
                        ) : (
                          <div className="space-y-1.5">
                            {changedDiffs.map((diff) => (
                              <div
                                key={diff.key}
                                className="whitespace-normal break-words leading-relaxed"
                              >
                                <span className="font-semibold text-slate-700">
                                  {diff.label}:
                                </span>{" "}
                                {isCreation && diff.changeKind === "added" ? (
                                  <span className="font-medium text-emerald-700">
                                    {diff.afterDisplay}
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-red-700 line-through decoration-red-400/70">
                                      {diff.beforeDisplay}
                                    </span>
                                    <span className="mx-1.5 text-slate-400 font-semibold">
                                      &rarr;
                                    </span>
                                    <span className="font-semibold text-emerald-700">
                                      {diff.afterDisplay}
                                    </span>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap align-top">
                        {log.is_hmac_valid === true ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            VALID
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            INVALID
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4 text-right whitespace-nowrap align-top">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#083B70] transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detail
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

      {/* Full Diff & HMAC Verification Modal */}
      {selectedLog && selectedModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-3xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="bg-[#083B70] text-white px-6 py-5 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-bold">
                    {selectedModalData.actionMeta.label}
                  </span>
                  <span className="text-sm font-semibold text-sky-100">
                    {selectedModalData.entity.entityTypeLabel} &bull;{" "}
                    {selectedModalData.entity.primaryCode}
                  </span>
                  {selectedModalData.entity.secondaryLabel && (
                    <span className="text-xs text-sky-200">
                      ({selectedModalData.entity.secondaryLabel})
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-sky-100/90">
                  Pelaku: <strong>{selectedModalData.actorName}</strong> (
                  {selectedModalData.actorRole}) &bull;{" "}
                  {new Date(selectedLog.created_at).toLocaleString("id-ID")} WIB
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-sky-200/80 break-all">
                  Kode Aksi: {selectedLog.action} &bull; ID Teknis Entitas:{" "}
                  {selectedLog.entity_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Tutup modal detail audit"
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto text-sm">
              {/* Translated Field-by-Field Diff Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 w-48">Atribut Data</th>
                      <th className="px-4 py-3 bg-red-50/60 text-red-900">
                        Nilai Sebelum
                      </th>
                      <th className="px-4 py-3 bg-emerald-50/60 text-emerald-900">
                        Nilai Sesudah
                      </th>
                      <th className="px-3 py-3 w-24 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {selectedModalData.diffs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-6 text-center text-slate-500"
                        >
                          Tidak ada atribut data pada catatan ini.
                        </td>
                      </tr>
                    ) : (
                      selectedModalData.diffs.map((diff) => {
                        const isChanged = diff.changeKind !== "unchanged";
                        return (
                          <tr
                            key={diff.key}
                            className={
                              isChanged ? "bg-amber-50/30" : "opacity-75"
                            }
                          >
                            <td className="px-4 py-3 align-top">
                              <span className="block font-semibold text-slate-900">
                                {diff.label}
                              </span>
                              <span className="block font-mono text-[11px] text-slate-400">
                                {diff.key}
                              </span>
                            </td>
                            <td className="px-4 py-3 bg-red-50/25 text-red-800 whitespace-normal break-words leading-relaxed align-top">
                              {selectedLog.before_json === null
                                ? "-"
                                : diff.beforeDisplay}
                            </td>
                            <td className="px-4 py-3 bg-emerald-50/25 text-emerald-900 font-medium whitespace-normal break-words leading-relaxed align-top">
                              {selectedLog.after_json === null
                                ? "-"
                                : diff.afterDisplay}
                            </td>
                            <td className="px-3 py-3 text-center align-top whitespace-nowrap">
                              {diff.changeKind === "added" &&
                              selectedLog.before_json === null ? (
                                <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                  Baru
                                </span>
                              ) : isChanged ? (
                                <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                  Berubah
                                </span>
                              ) : (
                                <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                  Tetap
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

              {/* Raw Forensic JSON Payloads */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-red-300 mb-2">
                    Payload Mentah (before_json)
                  </p>
                  <pre className="text-xs font-mono overflow-x-auto whitespace-pre-wrap break-words leading-relaxed">
                    {JSON.stringify(selectedLog.before_json, null, 2)}
                  </pre>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2">
                    Payload Mentah (after_json)
                  </p>
                  <pre className="text-xs font-mono overflow-x-auto whitespace-pre-wrap break-words leading-relaxed">
                    {JSON.stringify(selectedLog.after_json, null, 2)}
                  </pre>
                </div>
              </div>

              {/* Cryptographic HMAC-SHA256 Verification Box */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase text-slate-600">
                    Tanda Tangan Kriptografi (HMAC-SHA256)
                  </p>
                  <p className="font-mono text-xs text-slate-800 break-all mt-1">
                    {selectedLog.hmac_hash}
                  </p>
                </div>
                {selectedLog.is_hmac_valid === true ? (
                  <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    HMAC VALID &bull; IMMUTABLE
                  </span>
                ) : (
                  <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    HMAC INVALID
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
