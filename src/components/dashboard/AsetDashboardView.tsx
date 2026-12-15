"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
import {
  DashboardKpiCard,
  DashboardKpiGrid,
} from "@/components/dashboard/DashboardKpiCard";
import { LocationModal } from "@/components/master-data/LocationModal";
import { getActiveLocationOccupancies } from "@/components/master-data/helpers";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";

export function AsetDashboardView() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    tenants,
    locations,
    utilities,
    validations,
    kamusRules,
    stagingRows,
    dashboardStats,
    loading,
    error,
    setStagingRows,
    addLocation,
    editLocation,
  } = useData();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const actorName = user?.full_name.split("(")[0].trim() ?? "PIC Divisi Aset";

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

  const areaMetrics = useMemo(() => {
    let totalAreaSqm = 0;
    let occupiedAreaSqm = 0;
    let multiTenantCount = 0;
    let validCodeCount = 0;

    for (const loc of activeLocations) {
      const area =
        typeof loc.area_sqm === "number" &&
        Number.isFinite(loc.area_sqm) &&
        loc.area_sqm > 0
          ? loc.area_sqm
          : 0;
      totalAreaSqm += area;
      const activeOccs = getActiveLocationOccupancies(loc);
      const isOccupied =
        activeOccs.length > 0 || loc.occupancy_status === "OCCUPIED";
      if (isOccupied) {
        occupiedAreaSqm += area;
      }
      if (activeOccs.length > 1) {
        multiTenantCount += 1;
      }
      if (
        /^(K-(0[1-9]|[1-9][0-9]+)|SIER-[A-Z0-9-]+)$/i.test(
          loc.sier_kavling_code
        ) &&
        area >= 0
      ) {
        validCodeCount += 1;
      }
    }

    return {
      totalAreaSqm,
      occupiedAreaSqm,
      multiTenantCount,
      validCodeCount,
    };
  }, [activeLocations]);

  const pendingGates = useMemo(
    () => validations.filter((v) => v.status === "PENDING"),
    [validations]
  );

  const doubleKavlingCount = useMemo(
    () =>
      pendingGates.filter(
        (v) =>
          v.conflict_type === "DOUBLE_KAVLING" ||
          v.conflict_type === "DUPLICATE_ENTRY"
      ).length +
      stagingRows.filter((r) => r.statusValidasi === "CONFLICT").length,
    [pendingGates, stagingRows]
  );

  const multiTenantPendingCount = useMemo(
    () =>
      pendingGates.filter((v) => v.conflict_type === "MULTI_TENANT_KAVLING")
        .length,
    [pendingGates]
  );

  const kavlingConflictTotal = doubleKavlingCount + multiTenantPendingCount;

  const spatialSyncRate = useMemo(() => {
    if (activeLocations.length === 0) return 0;
    const effective = Math.max(
      0,
      areaMetrics.validCodeCount - doubleKavlingCount
    );
    return Math.round((effective / activeLocations.length) * 1000) / 10;
  }, [activeLocations.length, areaMetrics.validCodeCount, doubleKavlingCount]);

  const priorityQueue = useMemo(() => {
    const items: Array<{
      id: string;
      code: string;
      name: string;
      badgeLabel: string;
      badgeTone: "amber" | "blue" | "red";
    }> = [];

    for (const v of pendingGates) {
      if (
        v.conflict_type !== "DOUBLE_KAVLING" &&
        v.conflict_type !== "DUPLICATE_ENTRY" &&
        v.conflict_type !== "MULTI_TENANT_KAVLING"
      ) {
        continue;
      }

      const payload = v.payload_json ?? {};
      const code = String(
        payload.sier_kavling_code ??
          payload.proposed_tenant_code ??
          payload.sier_tenant_code ??
          v.id
      );
      const name = String(
        payload.proposed_tenant_name ??
          payload.legal_name ??
          payload.local_code ??
          "Konflik Alokasi Kavling"
      );
      const isAsetDecision =
        v.conflict_type === "DOUBLE_KAVLING" ||
        v.conflict_type === "DUPLICATE_ENTRY";

      items.push({
        id: v.id,
        code,
        name,
        badgeLabel: isAsetDecision
          ? "Keputusan Divisi Aset"
          : "Multi-Tenant (Divisi Aset)",
        badgeTone: isAsetDecision ? "red" : "amber",
      });
    }

    for (const r of stagingRows) {
      if (r.statusValidasi !== "CONFLICT") continue;
      items.push({
        id: r.id,
        code: r.kodeKavling || r.suggestedTenantCode,
        name: r.namaTenant,
        badgeLabel: `Konflik Kavling: ${r.kodeKavling}`,
        badgeTone: "red",
      });
    }

    return items;
  }, [pendingGates, stagingRows]);

  const availableKavlings =
    dashboardStats.vacantKavlings + dashboardStats.reservedKavlings;

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#0F172A] leading-snug">
            Ringkasan Manajemen Kavling &amp; Properti Kawasan
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">
            Pemantauan alokasi kavling baku, okupansi kawasan, relasi
            multi-tenant, dan sinkronisasi spasial SIER-09.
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
            + Tambah Kavling Baru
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
          title="Total Kavling & Properti Baku"
          badge={
            loading ? "..." : `${areaMetrics.multiTenantCount} Multi-Tenant`
          }
          badgeTone="blue"
          value={loading ? "..." : `${activeLocations.length} Kavling`}
          footer={
            <>
              {dashboardStats.occupiedKavlings} Terisi &bull;{" "}
              {availableKavlings} Tersedia / Dipesan
            </>
          }
        />

        <DashboardKpiCard
          title="Tingkat Okupansi Kawasan"
          badge={loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
          badgeTone="blue"
          value={
            loading
              ? "..."
              : `${dashboardStats.occupancyRate}% • ${areaMetrics.occupiedAreaSqm.toLocaleString("id-ID")} m²`
          }
          footer={
            <>
              Terisi dari total{" "}
              {areaMetrics.totalAreaSqm.toLocaleString("id-ID")} m&sup2; lahan
              kawasan
            </>
          }
        />

        <DashboardKpiCard
          title="Konflik Kode Kavling Lintas Divisi"
          badge={kavlingConflictTotal > 0 ? "Perlu Keputusan" : "Terkendali"}
          badgeTone={kavlingConflictTotal > 0 ? "red" : "emerald"}
          value={loading ? "..." : `${kavlingConflictTotal} Item`}
          footer={
            <>
              {doubleKavlingCount} Konflik Kode Kavling &bull;{" "}
              {multiTenantPendingCount} Klaim Multi-Tenant
            </>
          }
        />

        <DashboardKpiCard
          title="Sinkronisasi Spasial SIER-09"
          badge="API v1 Aktif"
          badgeTone="emerald"
          value={loading ? "..." : `${spatialSyncRate}% Sinkron`}
          footer={
            <>
              {activeLocations.length} data kavling siap di{" "}
              <code className="font-mono text-[#1E40AF]">/api/v1/locations</code>
            </>
          }
        />
      </DashboardKpiGrid>

      {/* Lower Two-Column Workspace: Decision Queue & RBAC Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 min-w-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Antrean Keputusan Konflik Kavling
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Menunggu penetapan kode kavling baku dan verifikasi alokasi
                lintas divisi.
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
                Tidak ada konflik kode kavling yang menunggu keputusan Divisi
                Aset.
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
              <strong className="text-[#0F172A]">PIC Divisi Aset</strong>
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
              <span className="shrink-0 whitespace-nowrap rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                Akses Edit Penuh
              </span>
            </Link>

            <Link
              href="/master-data?tab=utilities"
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors min-w-0"
            >
              <span className="min-w-0 truncate text-[13px] font-semibold text-[#0F172A]">
                Master Utilitas ({activeUtilities.length})
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>
          </div>
        </section>
      </div>

      {createModalOpen && (
        <LocationModal
          mode="create"
          tenants={tenants}
          onClose={() => setCreateModalOpen(false)}
          onCreate={addLocation}
          onUpdate={editLocation}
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
