"use client";

import React, { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useData } from "@/context/DataContext";
import {
  buildAuditLookup,
  computeAuditFieldDiffs,
  getAuditActionMeta,
  isPicContinuityAuditLog,
  resolveAuditEntity,
  summarizeAuditChangesPlainText,
} from "@/lib/audit-format";
import { exportAuditLogsExcel, exportAuditLogsPdf } from "@/lib/exporters";
import { getRoleLabel } from "@/lib/rbac";
import type { AuditLogDTO } from "@/types/api";

const PAGE_SIZE = 10;

export function BisnisAuditLogsView() {
  const { auditLogs, tenants, locations, utilities, users, validations } =
    useData();

  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState<string>("ALL");
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLogDTO | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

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

  const distinctActions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))),
    [auditLogs]
  );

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

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedLogs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLogs.slice(start, start + PAGE_SIZE);
  }, [filteredLogs, safePage]);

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

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const downloadedName = await exportAuditLogsExcel(filteredLogs, {
        tenants,
        locations,
        utilities,
        users,
        validations,
      });
      setExportNotice(`Berhasil mengunduh ${downloadedName}`);
      setTimeout(() => setExportNotice(null), 3500);
    } finally {
      setExportingExcel(false);
    }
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

  const rangeStart =
    filteredLogs.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(filteredLogs.length, safePage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Riwayat Audit Log Permanen (Append-Only)
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Rekam jejak seluruh perubahan data induk lintas divisi untuk
            menjamin akuntabilitas dan kontinuitas saat pergantian PIC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={exportingExcel}
            onClick={() => void handleExportExcel()}
            className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] px-3.5 py-2 text-[12px] font-semibold text-[#15803D] transition-colors disabled:opacity-60"
          >
            {exportingExcel ? "Menyiapkan Excel..." : "Ekspor Excel (.xlsx)"}
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold transition-colors"
          >
            Unduh Bukti Audit (PDF)
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[13px] font-medium text-[#15803D]">
          {exportNotice}
        </div>
      )}

      {/* Policy Notice Banner */}
      <div className="rounded-md border border-[#E2E8F0] bg-white px-4 py-3 text-[12px] text-[#334155] leading-relaxed">
        <strong className="text-[#0F172A]">
          Kebijakan Integritas Append-Only Aktif:
        </strong>{" "}
        Catatan log terkunci secara permanen pada level basis data (operasi{" "}
        <code className="font-mono font-semibold">UPDATE</code> dan{" "}
        <code className="font-mono font-semibold">DELETE</code> dinonaktifkan
        untuk seluruh peran termasuk <strong>Admin IT</strong>).
      </div>

      {/* 3 Audit Summary KPI Cards (Zero Decorative Icons) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5">
          <p className="text-[12px] font-medium text-[#64748B]">
            Total Aktivitas Tercatat
          </p>
          <p className="mt-2 text-[24px] font-bold text-[#0F172A] tabular-nums">
            {summaryStats.total} Transaksi
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Tercatat di PostgreSQL (Append-Only)
          </p>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5">
          <p className="text-[12px] font-medium text-[#64748B]">
            Kontinuitas Pergantian PIC
          </p>
          <p className="mt-2 text-[24px] font-bold text-[#0F172A] tabular-nums">
            {summaryStats.picContinuityCount} Peristiwa
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Mutasi &amp; manajemen akun PIC terverifikasi
          </p>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5">
          <p className="text-[12px] font-medium text-[#64748B]">
            Integritas Tabel Log
          </p>
          <p
            className={`mt-2 text-[22px] font-bold ${
              summaryStats.allHmacValid ? "text-[#15803D]" : "text-[#B91C1C]"
            }`}
          >
            {summaryStats.allHmacValid
              ? "Terkunci (Immutable)"
              : "Anomali Hash Terdeteksi"}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
            {summaryStats.validHmacCount} / {summaryStats.total} HMAC-SHA256
            Valid
          </p>
        </div>
      </div>

      {/* Filter Toolbar & Audit Table */}
      <div className="bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
        <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari ID Induk, Nama PIC, atau jenis aksi..."
              className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-4 py-2 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F3D68] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={divisionFilter}
            onChange={(e) => {
              setDivisionFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#334155] focus:border-[#0F3D68] focus:outline-none"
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
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#334155] focus:border-[#0F3D68] focus:outline-none"
          >
            <option value="ALL">Semua Jenis Aksi</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {getAuditActionMeta(act).label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[13px]">
            <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Waktu (WIB)</th>
                <th className="px-4 py-3">Pelaku (PIC)</th>
                <th className="px-4 py-3 whitespace-nowrap">Divisi</th>
                <th className="px-4 py-3">Entitas &amp; ID Induk</th>
                <th className="px-4 py-3 whitespace-nowrap">Jenis Aksi</th>
                <th className="px-4 py-3">
                  Perubahan Nilai (Sebelum &rarr; Sesudah)
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Detail
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {pagedLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-[#64748B]"
                  >
                    Tidak ada riwayat perubahan pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                pagedLogs.map((log) => {
                  const entity = resolveAuditEntity(log, auditLookup);
                  const actionMeta = getAuditActionMeta(log.action);
                  const changedDiffs = computeAuditFieldDiffs(
                    log,
                    auditLookup,
                    { includeUnchanged: false }
                  );
                  const actorSummary = auditLookup.usersById.get(log.actor_id);
                  const actorName = (
                    log.actor?.full_name ??
                    actorSummary?.full_name ??
                    log.actor_id.slice(0, 8)
                  )
                    .split("(")[0]
                    .trim();
                  const actorEmail =
                    log.actor?.email ?? actorSummary?.email ?? "-";
                  const actorRole =
                    log.actor?.role ?? actorSummary?.role ?? null;
                  const isCreation = log.before_json === null;

                  return (
                    <tr key={log.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5 font-mono text-[12px] text-[#334155] whitespace-nowrap align-top">
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-[#0F172A]">
                          {actorName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          {actorEmail}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-[#334155] whitespace-nowrap align-top">
                        {getRoleLabel(actorRole)}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span className="block text-[11px] font-medium text-[#64748B]">
                          {entity.entityTypeLabel}
                        </span>
                        <span className="mt-0.5 inline-block font-mono text-[12px] font-semibold text-[#1E40AF]">
                          {entity.primaryCode}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${actionMeta.badgeClass}`}
                        >
                          {actionMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 max-w-md text-[12px] align-top">
                        {changedDiffs.length === 0 ? (
                          <span className="text-[#94A3B8]">
                            Tidak ada perubahan atribut
                          </span>
                        ) : (
                          <div className="space-y-1">
                            {changedDiffs.slice(0, 3).map((diff) => (
                              <div key={diff.key} className="leading-relaxed">
                                <span className="font-mono text-[#64748B]">
                                  {diff.label}:
                                </span>{" "}
                                {isCreation && diff.changeKind === "added" ? (
                                  <span className="font-medium text-[#15803D]">
                                    {diff.afterDisplay}
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-[#B91C1C]">
                                      {diff.beforeDisplay}
                                    </span>{" "}
                                    <span className="text-[#94A3B8]">&rarr;</span>{" "}
                                    <span className="font-semibold text-[#15803D]">
                                      {diff.afterDisplay}
                                    </span>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap align-top">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-2.5 py-1 text-[12px] font-semibold text-[#0F172A]"
                        >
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

        {/* Pagination Footer */}
        <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#64748B]">
          <span>
            Menampilkan {rangeStart}&ndash;{rangeEnd} dari {filteredLogs.length}{" "}
            transaksi tercatat (Append-Only)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1 font-medium text-[#334155] disabled:opacity-45"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1 font-medium text-[#334155] disabled:opacity-45"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* Audit Detail & HMAC Modal */}
      {selectedLog && selectedModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
          <div className="bg-white rounded-lg border border-[#CBD5E1] w-[95vw] max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-[#0F3D68] text-white px-6 py-4 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-[14px] font-bold">
                  {selectedModalData.actionMeta.label} &bull;{" "}
                  {selectedModalData.entity.entityTypeLabel} (
                  {selectedModalData.entity.primaryCode})
                </p>
                <p className="mt-1 text-[12px] text-white/80">
                  Pelaku: {selectedModalData.actorName} (
                  {selectedModalData.actorRole}) &bull;{" "}
                  {new Date(selectedLog.created_at).toLocaleString("id-ID")} WIB
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Tutup modal detail audit"
                className="rounded p-1 text-white/80 hover:bg-white/10 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-[13px]">
              <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-[#F8FAFC] text-[11px] text-[#64748B] font-semibold border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-4 py-2.5">Atribut Data</th>
                      <th className="px-4 py-2.5">Nilai Sebelum</th>
                      <th className="px-4 py-2.5">Nilai Sesudah</th>
                      <th className="px-4 py-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {selectedModalData.diffs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-6 text-center text-[#64748B]"
                        >
                          Tidak ada atribut data pada catatan ini.
                        </td>
                      </tr>
                    ) : (
                      selectedModalData.diffs.map((diff) => {
                        const isChanged = diff.changeKind !== "unchanged";
                        return (
                          <tr key={diff.key}>
                            <td className="px-4 py-2.5">
                              <span className="block font-semibold text-[#0F172A]">
                                {diff.label}
                              </span>
                              <span className="block font-mono text-[11px] text-[#64748B]">
                                {diff.key}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-[#B91C1C] break-words">
                              {selectedLog.before_json === null
                                ? "-"
                                : diff.beforeDisplay}
                            </td>
                            <td className="px-4 py-2.5 text-[#15803D] font-medium break-words">
                              {selectedLog.after_json === null
                                ? "-"
                                : diff.afterDisplay}
                            </td>
                            <td className="px-4 py-2.5 text-center whitespace-nowrap">
                              <span className="inline-block rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#334155]">
                                {diff.changeKind === "added" &&
                                selectedLog.before_json === null
                                  ? "Baru"
                                  : isChanged
                                    ? "Berubah"
                                    : "Tetap"}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Tanda Tangan Kriptografi (HMAC-SHA256)
                  </p>
                  <p className="font-mono text-[11px] text-[#0F172A] break-all mt-1">
                    {selectedLog.hmac_hash}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold ${
                    selectedLog.is_hmac_valid === true
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                  }`}
                >
                  {selectedLog.is_hmac_valid === true
                    ? "HMAC VALID • IMMUTABLE"
                    : "HMAC INVALID"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
