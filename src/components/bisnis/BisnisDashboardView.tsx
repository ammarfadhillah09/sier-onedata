"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BisnisTenantModal } from "@/components/bisnis/BisnisTenantModal";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";

export function BisnisDashboardView() {
  const { user } = useAuth();
  const {
    tenants,
    locations,
    utilities,
    validations,
    auditLogs,
    stagingRows,
    dashboardStats,
    loading,
    error,
    addTenant,
    editTenant,
  } = useData();

  const [createModalOpen, setCreateModalOpen] = useState(false);

  const actorName = user?.full_name.split("(")[0].trim() ?? "PIC Divisi Bisnis";

  const totalCodeMappings = useMemo(() => {
    return tenants.reduce(
      (sum, t) => sum + (t.code_mappings?.length ?? 0),
      0
    );
  }, [tenants]);

  const pendingGates = useMemo(
    () => validations.filter((v) => v.status === "PENDING"),
    [validations]
  );

  const kavlingConflictCount = useMemo(
    () =>
      pendingGates.filter(
        (v) =>
          v.conflict_type === "MULTI_TENANT_KAVLING" ||
          v.conflict_type === "DOUBLE_KAVLING" ||
          v.conflict_type === "DUPLICATE_ENTRY"
      ).length +
      stagingRows.filter((r) => r.statusValidasi === "CONFLICT").length,
    [pendingGates, stagingRows]
  );

  const nameNormCount = useMemo(
    () =>
      pendingGates.filter(
        (v) =>
          v.conflict_type === "DUPLICATE_TENANT" ||
          v.conflict_type === "FORMAT_MISMATCH"
      ).length +
      stagingRows.filter((r) => r.statusValidasi === "WARNING").length,
    [pendingGates, stagingRows]
  );

  const totalAnomalies =
    pendingGates.length +
    stagingRows.filter((r) => r.statusValidasi !== "VALID").length;

  const priorityQueue = useMemo(() => {
    const items: Array<{
      id: string;
      code: string;
      name: string;
      badgeLabel: string;
      badgeTone: "amber" | "blue" | "red";
    }> = [];

    for (const v of pendingGates) {
      const payload = v.payload_json ?? {};
      const code = String(
        payload.proposed_tenant_code ??
          payload.sier_tenant_code ??
          payload.sier_kavling_code ??
          v.id
      );
      const name = String(
        payload.proposed_tenant_name ??
          payload.legal_name ??
          payload.local_code ??
          "Entitas Validasi"
      );

      const isMultiTenant = v.conflict_type === "MULTI_TENANT_KAVLING";
      const isKavling =
        v.conflict_type === "DOUBLE_KAVLING" ||
        v.conflict_type === "DUPLICATE_ENTRY";
      const isName =
        v.conflict_type === "DUPLICATE_TENANT" ||
        v.conflict_type === "FORMAT_MISMATCH";

      const kav = payload.sier_kavling_code
        ? String(payload.sier_kavling_code)
        : "";

      items.push({
        id: v.id,
        code,
        name,
        badgeLabel: isMultiTenant
          ? `Multi-Tenant: ${kav || "Kavling"}`
          : isKavling
            ? "Konflik Kavling"
            : isName
              ? "Normalisasi Nama Baku"
              : "Perlu Verifikasi",
        badgeTone: isMultiTenant || isKavling ? "amber" : isName ? "blue" : "red",
      });
    }

    for (const r of stagingRows) {
      if (r.statusValidasi === "VALID") continue;
      items.push({
        id: r.id,
        code: r.suggestedTenantCode,
        name: r.namaTenant,
        badgeLabel:
          r.statusValidasi === "CONFLICT"
            ? `Konflik Kavling: ${r.kodeKavling}`
            : "Normalisasi Nama Baku",
        badgeTone: r.statusValidasi === "CONFLICT" ? "amber" : "blue",
      });
    }

    return items;
  }, [pendingGates, stagingRows]);

  const availableKavlings =
    dashboardStats.vacantKavlings + dashboardStats.reservedKavlings;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Ringkasan Kesehatan Data Induk (Single Source of Truth)
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Pemantauan sinkronisasi identitas tenant, alokasi kavling, dan
            sambungan utilitas lintas divisi.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          className="self-start sm:self-auto rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2.5 text-[13px] font-semibold transition-colors shrink-0"
        >
          + Tambah Tenant Baru
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* 4 KPI Summary Cards (100% Real-Time Database, Zero Decorative Icons) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Total Entitas Tenant Baku
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
              0 Duplikasi
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${tenants.length} Entitas`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              Terkonsolidasi dari {totalCodeMappings} pemetaan divisi
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Kavling Terpetakan (Master Lokasi)
            </p>
            <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF] tabular-nums">
              {loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading
                ? "..."
                : `${dashboardStats.occupiedKavlings} / ${dashboardStats.totalKavlings} Kavling`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {dashboardStats.occupiedKavlings} Kavling Unik Terisi &bull;{" "}
              {availableKavlings} Tersedia / Dipesan
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Anomali &amp; Konflik Lintas Divisi
            </p>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                totalAnomalies > 0
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                  : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
              }`}
            >
              {totalAnomalies > 0 ? "Perlu Verifikasi" : "Terkendali"}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${totalAnomalies} Item`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {kavlingConflictCount} Konflik / Multi-Tenant &bull;{" "}
              {nameNormCount} Normalisasi Nama
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Kesiapan Integrasi API Pusat
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
              SIER-09 Sinkron
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${dashboardStats.dataHealthScore}% Valid`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {auditLogs.length} Log Audit Append-Only tercatat
            </p>
          </div>
        </div>
      </div>

      {/* Lower Two-Column Workspace: Priority Queue & RBAC Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-7 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Antrean Validasi &amp; Konflik Prioritas
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Membutuhkan konfirmasi lintas divisi sebelum sinkronisasi penuh.
              </p>
            </div>
            <Link
              href="/validation-gate"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0"
            >
              Tinjau di Conflict Gate &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {priorityQueue.length === 0 ? (
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6 text-center text-[13px] text-[#64748B]">
                Tidak ada antrean konflik atau normalisasi yang menunggu
                verifikasi.
              </div>
            ) : (
              priorityQueue.map((item) => (
                <Link
                  key={item.id}
                  href="/validation-gate"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-[#1E40AF]">
                      {item.code}
                    </span>
                    <span className="text-[#CBD5E1]">&bull;</span>
                    <span className="text-[13px] font-semibold text-[#0F172A] truncate">
                      {item.name}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.badgeTone === "amber"
                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                        : item.badgeTone === "blue"
                          ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                          : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                    }`}
                  >
                    {item.badgeLabel}
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="xl:col-span-5 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Matriks Hak Akses Divisi Anda (RBAC)
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Peran Aktif:{" "}
              <strong className="text-[#0F172A]">PIC Divisi Bisnis</strong>
            </p>
          </div>

          <div className="p-4 space-y-2.5">
            <Link
              href="/master-data?tab=tenants"
              className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
            >
              <span className="text-[13px] font-semibold text-[#0F172A]">
                Master Tenant ({tenants.length})
              </span>
              <span className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                Akses Edit Penuh
              </span>
            </Link>

            <Link
              href="/master-data?tab=locations"
              className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
            >
              <span className="text-[13px] font-semibold text-[#0F172A]">
                Master Lokasi / Kavling ({locations.length})
              </span>
              <span className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>

            <Link
              href="/master-data?tab=utilities"
              className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
            >
              <span className="text-[13px] font-semibold text-[#0F172A]">
                Master Utilitas ({utilities.length})
              </span>
              <span className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>
          </div>
        </section>
      </div>

      {createModalOpen && (
        <BisnisTenantModal
          mode="create"
          tenants={tenants}
          locations={locations}
          actorName={actorName}
          onClose={() => setCreateModalOpen(false)}
          onCreate={addTenant}
          onUpdate={editTenant}
        />
      )}
    </div>
  );
}
