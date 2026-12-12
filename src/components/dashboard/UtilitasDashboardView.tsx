"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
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

  const utilitySummary = useMemo(() => {
    const distinctMeters = new Set(utilities.map((u) => u.meter_number)).size;
    const servedTenants = new Set(utilities.map((u) => u.tenant_id)).size;
    const waterCount = utilities.filter((u) => u.utility_type === "WATER").length;
    const electricCount = utilities.filter(
      (u) => u.utility_type === "ELECTRICITY"
    ).length;
    const ipalCount = utilities.filter((u) => u.utility_type === "IPAL").length;
    const utilitasMappingCount = tenants.filter((t) =>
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
  }, [utilities, tenants]);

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
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Ringkasan Infrastruktur &amp; Sambungan Utilitas Kawasan
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Pemantauan sambungan air industri, listrik kawasan, dan IPAL lintas
            tenant yang terikat ID Induk Tunggal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2.5 text-[13px] font-semibold text-[#0F172A] transition-colors"
          >
            Impor Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2.5 text-[13px] font-semibold transition-colors"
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

      {/* 4 KPI Summary Cards (100% Real-Time PostgreSQL, Zero Decorative Icons) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Sambungan Utilitas Aktif
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] tabular-nums">
              {loading ? "..." : `${utilitySummary.distinctMeters} Meteran`}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${utilities.length} Sambungan`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {utilitySummary.waterCount} Air &bull;{" "}
              {utilitySummary.electricCount} Listrik &bull;{" "}
              {utilitySummary.ipalCount} IPAL
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Okupansi Kavling Baku / Total Tenant Terlayani
            </p>
            <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF] tabular-nums">
              {loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading
                ? "..."
                : `${utilitySummary.servedTenants} / ${tenants.length} Tenant`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {dashboardStats.occupiedKavlings} / {dashboardStats.totalKavlings}{" "}
              Kavling Terisi &bull; {utilitySummary.utilitasMappingCount} Kode
              UT-xx
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Anomali &amp; Konflik Utilitas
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
              {utilityPendingCount} Pengajuan Utilitas &bull;{" "}
              {crossDivPendingCount} Konflik Lintas Divisi
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Kesiapan Integrasi API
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
                Membutuhkan verifikasi lintas divisi sebelum sinkronisasi ke
                Master Data.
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
                Tidak ada antrean validasi atau konflik utilitas yang menunggu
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
              <strong className="text-[#0F172A]">PIC Divisi Utilitas</strong>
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
              <span className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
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
              <span className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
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
          utilitiesCount={utilities.length}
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
