"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
import {
  DashboardKpiCard,
  DashboardKpiGrid,
} from "@/components/dashboard/DashboardKpiCard";
import { UtilityModal } from "@/components/master-data/UtilityModal";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";

export function UtilitasDashboardView() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    tenants,
    locations,
    utilities,
    validations,
    auditLogs,
    kamusRules,
    stagingRows,
    dashboardStats,
    loading,
    error,
    refreshAll,
    setStagingRows,
    addUtility,
    editUtility,
  } = useData();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const actorName =
    user?.full_name.split("(")[0].trim() ?? "PIC Divisi Utilitas";

  const activeTenants = useMemo(
    () => tenants.filter((t) => t.status === "ACTIVE"),
    [tenants]
  );
  const activeLocations = useMemo(
    () => locations.filter((l) => l.is_active !== false),
    [locations]
  );
  const activeUtilities = useMemo(
    () => utilities.filter((u) => u.is_active !== false),
    [utilities]
  );

  const utilitySummary = useMemo(() => {
    const distinctMeters = new Set(
      activeUtilities.map((u) => u.meter_number)
    ).size;
    const servedTenants = new Set(
      activeUtilities.map((u) => u.tenant_id)
    ).size;
    const waterCount = activeUtilities.filter(
      (u) => u.utility_type === "WATER"
    ).length;
    const electricCount = activeUtilities.filter(
      (u) => u.utility_type === "ELECTRICITY"
    ).length;
    const ipalCount = activeUtilities.filter(
      (u) => u.utility_type === "IPAL"
    ).length;
    const utilitasMappingCount = activeTenants.filter((t) =>
      (t.code_mappings ?? []).some((m) => m.division === "UTILITAS")
    ).length;
    return {
      distinctMeters,
      servedTenants,
      waterCount,
      electricCount,
      ipalCount,
      utilitasMappingCount,
    };
  }, [activeUtilities, activeTenants]);

  const pendingGates = useMemo(
    () => validations.filter((v) => v.status === "PENDING"),
    [validations]
  );

  const utilityPendingCount = useMemo(
    () =>
      pendingGates.filter((v) => {
        const payload = v.payload_json ?? {};
        return (
          v.source_division === "UTILITAS" ||
          Boolean(payload.meter_number) ||
          Boolean(payload.utility_type)
        );
      }).length,
    [pendingGates]
  );

  const crossDivPendingCount = Math.max(
    0,
    pendingGates.length - utilityPendingCount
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
        payload.meter_number ??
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

      const isUtility =
        v.source_division === "UTILITAS" ||
        Boolean(payload.meter_number) ||
        Boolean(payload.utility_type);
      const isKavling =
        v.conflict_type === "MULTI_TENANT_KAVLING" ||
        v.conflict_type === "DOUBLE_KAVLING" ||
        v.conflict_type === "DUPLICATE_ENTRY";

      items.push({
        id: v.id,
        code,
        name,
        badgeLabel: isUtility
          ? "Verifikasi Utilitas"
          : isKavling
            ? `Konflik Kavling: ${String(payload.sier_kavling_code ?? "-")}`
            : "Normalisasi Nama",
        badgeTone: isUtility ? "blue" : isKavling ? "amber" : "red",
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
            : "Normalisasi Nama",
        badgeTone: r.statusValidasi === "CONFLICT" ? "amber" : "blue",
      });
    }

    return items;
  }, [pendingGates, stagingRows]);

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#0F172A] leading-snug">
            Ringkasan Infrastruktur &amp; Sambungan Utilitas Kawasan
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">
            Pemantauan sambungan air industri, listrik kawasan, dan IPAL lintas
            tenant yang terikat ID Induk Tunggal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2.5 text-[13px] font-semibold text-[#0F172A] transition-colors"
          >
            Impor Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="whitespace-nowrap rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2.5 text-[13px] font-semibold transition-colors"
          >
            + Tambah Utilitas Baru
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* 4 KPI Summary Cards (CSS Subgrid Aligned) */}
      <DashboardKpiGrid>
        <DashboardKpiCard
          title="Sambungan Utilitas Aktif"
          badge={loading ? "..." : `${utilitySummary.distinctMeters} Meteran`}
          badgeTone="emerald"
          value={loading ? "..." : `${activeUtilities.length} Sambungan`}
          footer={
            <>
              {utilitySummary.waterCount} Air &bull;{" "}
              {utilitySummary.electricCount} Listrik &bull;{" "}
              {utilitySummary.ipalCount} IPAL
            </>
          }
        />

        <DashboardKpiCard
          title="Okupansi Kavling Baku / Total Tenant Terlayani"
          badge={loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
          badgeTone="blue"
          value={
            loading
              ? "..."
              : `${utilitySummary.servedTenants} / ${activeTenants.length} Tenant`
          }
          footer={
            <>
              {dashboardStats.occupiedKavlings} / {dashboardStats.totalKavlings}{" "}
              Kavling Terisi &bull; {utilitySummary.utilitasMappingCount} Kode
              UT-xx
            </>
          }
        />

        <DashboardKpiCard
          title="Anomali & Konflik Utilitas"
          badge={totalAnomalies > 0 ? "Perlu Verifikasi" : "Terkendali"}
          badgeTone={totalAnomalies > 0 ? "amber" : "emerald"}
          value={loading ? "..." : `${totalAnomalies} Item`}
          footer={
            <>
              {utilityPendingCount} Pengajuan Utilitas &bull;{" "}
              {crossDivPendingCount} Konflik Lintas Divisi
            </>
          }
        />

        <DashboardKpiCard
          title="Kesiapan Integrasi API"
          badge="SIER-09 Sinkron"
          badgeTone="emerald"
          value={loading ? "..." : `${dashboardStats.dataHealthScore}% Valid`}
          footer={`${auditLogs.length} Log Audit Append-Only tercatat`}
        />
      </DashboardKpiGrid>

      {/* Lower Two-Column Workspace: Priority Queue & RBAC Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 min-w-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Antrean Validasi &amp; Konflik Prioritas
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Membutuhkan verifikasi lintas divisi sebelum sinkronisasi ke
                Master Data.
              </p>
            </div>
            <Link
              href="/validation-gate"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0 whitespace-nowrap"
            >
              Tinjau di Conflict Gate &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {priorityQueue.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-4 py-6 text-center text-[13px] text-[#64748B]">
                Tidak ada antrean validasi atau konflik utilitas yang menunggu
                verifikasi.
              </div>
            ) : (
              priorityQueue.map((item) => (
                <Link
                  key={item.id}
                  href="/validation-gate"
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors min-w-0"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 flex-1">
                    <span className="shrink-0 whitespace-nowrap font-mono text-[12px] font-semibold text-[#1E40AF]">
                      {item.code}
                    </span>
                    <span className="text-[#CBD5E1]">&bull;</span>
                    <span className="min-w-0 text-[13px] font-semibold text-[#0F172A] break-words sm:truncate">
                      {item.name}
                    </span>
                  </div>
                  <span
                    className={`self-start sm:self-center shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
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

        <section className="lg:col-span-5 min-w-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Matriks Hak Akses Divisi Anda (RBAC)
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Peran Aktif:{" "}
              <strong className="text-[#0F172A]">PIC Divisi Utilitas</strong>
            </p>
          </div>

          <div className="p-4 space-y-2.5">
            <Link
              href="/master-data?tab=tenants"
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors min-w-0"
            >
              <span className="min-w-0 truncate text-[13px] font-semibold text-[#0F172A]">
                Master Tenant ({activeTenants.length})
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>

            <Link
              href="/master-data?tab=locations"
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors min-w-0"
            >
              <span className="min-w-0 truncate text-[13px] font-semibold text-[#0F172A]">
                Master Lokasi / Kavling ({activeLocations.length})
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>

            <Link
              href="/master-data?tab=utilities"
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors min-w-0"
            >
              <span className="min-w-0 truncate text-[13px] font-semibold text-[#0F172A]">
                Master Utilitas ({activeUtilities.length})
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                Akses Edit Penuh
              </span>
            </Link>
          </div>
        </section>
      </div>

      {createModalOpen && (
        <UtilityModal
          mode="create"
          tenants={tenants}
          locations={locations}
          utilitiesCount={activeUtilities.length}
          onRefreshAll={refreshAll}
          onClose={() => setCreateModalOpen(false)}
          onCreate={addUtility}
          onUpdate={editUtility}
        />
      )}

      {importModalOpen && (
        <BisnisImportModal
          actorName={actorName}
          role={user?.role}
          tenants={tenants}
          kamusRules={kamusRules}
          onClose={() => setImportModalOpen(false)}
          onValidated={({ rows }) => {
            setStagingRows(rows);
            router.push("/validation-gate");
          }}
        />
      )}
    </div>
  );
}
