"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, Eye, RotateCcw, Search } from "lucide-react";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
import { BisnisLocationDetailModal } from "@/components/bisnis/BisnisLocationDetailModal";
import { BisnisTenantModal } from "@/components/bisnis/BisnisTenantModal";
import {
  BisnisTenantProfile360,
  type BisnisDetailTab,
} from "@/components/bisnis/BisnisTenantProfile360";
import { LocationModal } from "@/components/master-data/LocationModal";
import { UtilityModal } from "@/components/master-data/UtilityModal";
import {
  formatOccupancyRoleLabel,
  getActiveLocationOccupancies,
  getActiveTenantOccupancies,
  getLocationAsetCodes,
  getLocationTenants,
  getTenantDivisionCode,
  isLocationAreaUnset,
  isLocationZoneUnset,
} from "@/components/master-data/helpers";
import { useAuth } from "@/context/AuthContext";
import { useBreadcrumb } from "@/context/BreadcrumbContext";
import { useData } from "@/context/DataContext";
import {
  canEditLocation,
  canEditTenant,
  canEditUtility,
  getRoleLabel,
} from "@/lib/rbac";
import type { LocationDTO, TenantDTO, UtilityRecordDTO } from "@/types/api";
import type { MasterDataTab } from "@/types/frontend";

const TAB_BREADCRUMBS: Record<MasterDataTab, string[]> = {
  tenants: ["Beranda", "Direktori Data Induk", "Master Tenant"],
  locations: ["Beranda", "Direktori Data Induk", "Master Lokasi / Kavling"],
  utilities: ["Beranda", "Direktori Data Induk", "Master Utilitas"],
};

function parseInitialTab(param: string | null): MasterDataTab {
  if (param === "locations" || param === "utilities" || param === "tenants") {
    return param;
  }
  return "tenants";
}

export function BisnisMasterDataView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { setBreadcrumbTrail } = useBreadcrumb();
  const {
    tenants,
    locations,
    utilities,
    auditLogs,
    kamusRules,
    dashboardStats,
    refreshAll,
    setStagingRows,
    addTenant,
    editTenant,
    addLocation,
    editLocation,
    addUtility,
    editUtility,
  } = useData();

  const urlTab = parseInitialTab(searchParams.get("tab"));
  const [tabOverride, setTabOverride] = useState<{
    forUrlTab: MasterDataTab;
    tab: MasterDataTab;
  } | null>(null);
  const activeTab =
    tabOverride && tabOverride.forUrlTab === urlTab ? tabOverride.tab : urlTab;
  const [search, setSearch] = useState("");
  const [archiveFilter, setArchiveFilter] = useState<
    "ACTIVE" | "ARCHIVED" | "ALL"
  >("ACTIVE");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const [archiveConfirm, setArchiveConfirm] = useState<{
    kind: "tenant" | "location" | "utility";
    id: string;
    code: string;
    label: string;
    nextActive: boolean;
  } | null>(null);
  const [archiveSubmitting, setArchiveSubmitting] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [selectedTenantState, setSelectedTenantState] = useState<{
    id: string;
    tab: BisnisDetailTab;
  } | null>(null);

  const [detailLocation, setDetailLocation] = useState<LocationDTO | null>(null);

  const [tenantModal, setTenantModal] = useState<{
    mode: "create" | "edit";
    item?: TenantDTO;
  } | null>(null);
  const [locationModal, setLocationModal] = useState<{
    mode: "create" | "edit";
    item?: LocationDTO;
  } | null>(null);
  const [utilityModal, setUtilityModal] = useState<{
    mode: "create" | "edit";
    item?: UtilityRecordDTO;
  } | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);

  const allowTenantWrite = canEditTenant(user?.role);
  const allowLocationWrite = canEditLocation(user?.role);
  const allowUtilityWrite = canEditUtility(user?.role);

  const actorName =
    user?.full_name.split("(")[0].trim() ?? getRoleLabel(user?.role);

  const selectedTenant = useMemo(
    () =>
      selectedTenantState
        ? (tenants.find((t) => t.id === selectedTenantState.id) ?? null)
        : null,
    [selectedTenantState, tenants]
  );

  useEffect(() => {
    if (selectedTenant) {
      setBreadcrumbTrail([
        "Direktori Data Induk",
        "Master Tenant",
        selectedTenant.sier_tenant_code,
      ]);
    } else {
      setBreadcrumbTrail(TAB_BREADCRUMBS[activeTab]);
    }
    return () => setBreadcrumbTrail(null);
  }, [activeTab, selectedTenant, setBreadcrumbTrail]);

  const conflictMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of dashboardStats.activeConflicts) {
      map.set(c.sierTenantCode, c.detail);
    }
    return map;
  }, [dashboardStats.activeConflicts]);

  const activeTenantsList = useMemo(
    () => tenants.filter((t) => t.status === "ACTIVE"),
    [tenants]
  );
  const activeLocationsList = useMemo(
    () => locations.filter((l) => l.is_active !== false),
    [locations]
  );
  const activeUtilitiesList = useMemo(
    () => utilities.filter((u) => u.is_active !== false),
    [utilities]
  );

  const scopedTenantsList = useMemo(() => {
    if (archiveFilter === "ACTIVE") return activeTenantsList;
    if (archiveFilter === "ARCHIVED") {
      return tenants.filter((t) => t.status !== "ACTIVE");
    }
    return tenants;
  }, [tenants, activeTenantsList, archiveFilter]);

  const scopedLocationsList = useMemo(() => {
    if (archiveFilter === "ACTIVE") return activeLocationsList;
    if (archiveFilter === "ARCHIVED") {
      return locations.filter((l) => l.is_active === false);
    }
    return locations;
  }, [locations, activeLocationsList, archiveFilter]);

  const scopedUtilitiesList = useMemo(() => {
    if (archiveFilter === "ACTIVE") return activeUtilitiesList;
    if (archiveFilter === "ARCHIVED") {
      return utilities.filter((u) => u.is_active === false);
    }
    return utilities;
  }, [utilities, activeUtilitiesList, archiveFilter]);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (archiveFilter === "ACTIVE" && t.status !== "ACTIVE") return false;
      if (archiveFilter === "ARCHIVED" && t.status === "ACTIVE") return false;
      if (!q) return true;
      const tenantOccs = getActiveTenantOccupancies(t, locations);
      const localCodes = (t.code_mappings ?? [])
        .map((m) => m.local_code.toLowerCase())
        .join(" ");
      return (
        t.sier_tenant_code.toLowerCase().includes(q) ||
        t.legal_name.toLowerCase().includes(q) ||
        (t.nib_npwp ?? "").toLowerCase().includes(q) ||
        t.industry_sector.toLowerCase().includes(q) ||
        tenantOccs.some(
          (occ) =>
            occ.kavlingCode.toLowerCase().includes(q) ||
            occ.zoneBlock.toLowerCase().includes(q) ||
            occ.contractNumber.toLowerCase().includes(q)
        ) ||
        localCodes.includes(q)
      );
    });
  }, [tenants, locations, search, archiveFilter]);

  const totalCodeMappings = useMemo(
    () =>
      filteredTenants.reduce(
        (sum, t) => sum + (t.code_mappings?.length ?? 0),
        0
      ),
    [filteredTenants]
  );

  const filteredLocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return locations.filter((l) => {
      const isLocActive = l.is_active !== false;
      if (archiveFilter === "ACTIVE" && !isLocActive) return false;
      if (archiveFilter === "ARCHIVED" && isLocActive) return false;
      if (statusFilter !== "ALL" && l.occupancy_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const locationTenants = getLocationTenants(l);
      const activeOccs = getActiveLocationOccupancies(l);
      const asetCodes = getLocationAsetCodes(l, tenants);
      return (
        l.sier_kavling_code.toLowerCase().includes(q) ||
        l.zone_block.toLowerCase().includes(q) ||
        locationTenants.some(
          (t) =>
            t.legal_name.toLowerCase().includes(q) ||
            t.sier_tenant_code.toLowerCase().includes(q)
        ) ||
        activeOccs.some((o) => o.contractNumber.toLowerCase().includes(q)) ||
        asetCodes.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [locations, tenants, search, archiveFilter, statusFilter]);

  const filteredUtilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return utilities.filter((u) => {
      const isUtActive = u.is_active !== false;
      if (archiveFilter === "ACTIVE" && !isUtActive) return false;
      if (archiveFilter === "ARCHIVED" && isUtActive) return false;
      if (statusFilter !== "ALL" && u.utility_type !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const utCode = getTenantDivisionCode(u.tenant_id, "UTILITAS", tenants);
      return (
        u.meter_number.toLowerCase().includes(q) ||
        u.utility_type.toLowerCase().includes(q) ||
        utCode.toLowerCase().includes(q) ||
        (u.tenant?.legal_name.toLowerCase().includes(q) ?? false) ||
        (u.tenant?.sier_tenant_code.toLowerCase().includes(q) ?? false) ||
        (u.location?.sier_kavling_code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [utilities, tenants, search, archiveFilter, statusFilter]);

  const handleSwitchTab = (tab: MasterDataTab) => {
    setTabOverride({ forUrlTab: urlTab, tab });
    setArchiveFilter("ACTIVE");
    setStatusFilter("ALL");
    setSearch("");
  };

  const handleConfirmArchiveToggle = async () => {
    if (!archiveConfirm) return;
    setArchiveSubmitting(true);
    setArchiveError(null);
    try {
      if (archiveConfirm.kind === "tenant") {
        await editTenant(archiveConfirm.id, {
          status: archiveConfirm.nextActive ? "ACTIVE" : "INACTIVE",
        });
      } else if (archiveConfirm.kind === "location") {
        await editLocation(archiveConfirm.id, {
          is_active: archiveConfirm.nextActive,
        });
      } else {
        await editUtility(archiveConfirm.id, {
          is_active: archiveConfirm.nextActive,
        });
      }
      setArchiveConfirm(null);
    } catch (err) {
      setArchiveError(
        err instanceof Error
          ? err.message
          : "Gagal memperbarui status arsip data."
      );
    } finally {
      setArchiveSubmitting(false);
    }
  };

  const canAddCurrentTab =
    (activeTab === "tenants" && allowTenantWrite) ||
    (activeTab === "locations" && allowLocationWrite) ||
    (activeTab === "utilities" && allowUtilityWrite);

  const currentAddLabel =
    activeTab === "tenants"
      ? "+ Tambah Tenant Baru"
      : activeTab === "locations"
        ? "+ Tambah Kavling Baru"
        : "+ Tambah Utilitas Baru";

  const handleOpenCreateModal = () => {
    if (activeTab === "tenants") setTenantModal({ mode: "create" });
    if (activeTab === "locations") setLocationModal({ mode: "create" });
    if (activeTab === "utilities") setUtilityModal({ mode: "create" });
  };

  return (
    <div className="space-y-5">
      {selectedTenant ? (
        <BisnisTenantProfile360
          key={`${selectedTenant.id}-${selectedTenantState?.tab ?? "summary"}`}
          tenant={selectedTenant}
          locations={locations}
          utilities={utilities}
          auditLogs={auditLogs}
          initialTab={selectedTenantState?.tab ?? "summary"}
          allowTenantWrite={allowTenantWrite}
          allowLocationWrite={allowLocationWrite}
          allowUtilityWrite={allowUtilityWrite}
          onBack={() => setSelectedTenantState(null)}
          onEditTenant={(t) => setTenantModal({ mode: "edit", item: t })}
          onEditLocation={(l) => setLocationModal({ mode: "edit", item: l })}
          onEditUtility={(u) => setUtilityModal({ mode: "edit", item: u })}
        />
      ) : (
        <>
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
                Direktori Data Induk (Single Source of Truth)
              </h1>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Pusat konsolidasi Master Tenant, Lokasi/Kavling, dan Utilitas
                yang diikat oleh satu ID Induk Tunggal.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {canAddCurrentTab ? (
                <>
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2 text-[13px] font-semibold text-[#0F172A] transition-colors"
                  >
                    Impor Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenCreateModal}
                    className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[13px] font-semibold transition-colors"
                  >
                    {currentAddLabel}
                  </button>
                </>
              ) : (
                <span className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[12px] font-medium text-[#64748B]">
                  {activeTab === "tenants"
                    ? "Mode Read-Only • Dikelola Divisi Bisnis"
                    : activeTab === "locations"
                      ? "Mode Read-Only • Dikelola Divisi Aset"
                      : "Mode Read-Only • Dikelola Divisi Utilitas"}
                </span>
              )}
            </div>
          </div>

          {/* 3 Master Data Underline Tabs */}
          <div className="flex gap-2 overflow-x-auto whitespace-nowrap border-b border-[#E2E8F0] [&>button]:shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchTab("tenants")}
              className={`inline-flex items-center gap-2 px-3 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
                activeTab === "tenants"
                  ? "border-[#0F3D68] text-[#0F3D68]"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <span>
                Master Tenant (
                {activeTab === "tenants"
                  ? scopedTenantsList.length
                  : activeTenantsList.length}
                )
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  allowTenantWrite
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {allowTenantWrite ? "Akses Edit" : "Read-Only"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTab("locations")}
              className={`inline-flex items-center gap-2 px-3 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
                activeTab === "locations"
                  ? "border-[#0F3D68] text-[#0F3D68]"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <span>
                Master Lokasi / Kavling (
                {activeTab === "locations"
                  ? scopedLocationsList.length
                  : activeLocationsList.length}
                )
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  allowLocationWrite
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {allowLocationWrite ? "Akses Edit" : "Read-Only"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTab("utilities")}
              className={`inline-flex items-center gap-2 px-3 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
                activeTab === "utilities"
                  ? "border-[#0F3D68] text-[#0F3D68]"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <span>
                Master Utilitas (
                {activeTab === "utilities"
                  ? scopedUtilitiesList.length
                  : activeUtilitiesList.length}
                )
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  allowUtilityWrite
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {allowUtilityWrite ? "Akses Edit" : "Read-Only"}
              </span>
            </button>
          </div>

          {/* Search, Filter & Table Surface */}
          <div className="bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    activeTab === "tenants"
                      ? "Cari ID Induk (SIER-TNT-xxx), Nama PT baku, Kode Kavling, Nomor Kontrak, atau Kode Lokal..."
                      : activeTab === "locations"
                        ? "Cari Kode Kavling, Zona / Blok, Nomor Kontrak, atau ID Tenant Induk..."
                        : "Cari Kode Lokal (UT-xx), Nomor Meter, ID Induk Tenant, atau Kavling..."
                  }
                  className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-4 py-2 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F3D68] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter Status Arsip"
                value={archiveFilter}
                onChange={(e) =>
                  setArchiveFilter(
                    e.target.value as "ACTIVE" | "ARCHIVED" | "ALL"
                  )
                }
                className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#334155] focus:border-[#0F3D68] focus:outline-none"
              >
                <option value="ACTIVE">Status: Aktif</option>
                <option value="ARCHIVED">Status: Arsip / Nonaktif</option>
                <option value="ALL">Status: Semua</option>
              </select>

              {activeTab !== "tenants" && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#334155] focus:border-[#0F3D68] focus:outline-none"
                >
                  {activeTab === "locations" && (
                    <>
                      <option value="ALL">
                        Okupansi: Semua ({scopedLocationsList.length})
                      </option>
                      <option value="OCCUPIED">OCCUPIED</option>
                      <option value="RESERVED">RESERVED</option>
                      <option value="VACANT">VACANT</option>
                    </>
                  )}
                  {activeTab === "utilities" && (
                    <>
                      <option value="ALL">
                        Layanan: Semua ({scopedUtilitiesList.length})
                      </option>
                      <option value="WATER">Air Industri (WATER)</option>
                      <option value="ELECTRICITY">Listrik (ELECTRICITY)</option>
                      <option value="IPAL">IPAL</option>
                    </>
                  )}
                </select>
              )}
            </div>

            {/* Tab 1: Master Tenant */}
            {activeTab === "tenants" && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-left text-[13px]">
                    <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
                      <tr>
                        <th className="px-4 py-3">ID Induk Tunggal</th>
                        <th className="px-4 py-3">Nama Tenant Baku</th>
                        <th className="px-4 py-3">Kavling Baku</th>
                        <th className="px-4 py-3">Layanan Utilitas</th>
                        <th className="px-4 py-3">
                          Mapping Kode Lokal (3 Divisi)
                        </th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredTenants.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-12 text-center text-[#64748B]"
                          >
                            Data induk tenant tidak ditemukan.
                          </td>
                        </tr>
                      ) : (
                        filteredTenants.map((t) => {
                          const tenantOccs = getActiveTenantOccupancies(
                            t,
                            locations
                          );
                          const tUtils = utilities.filter(
                            (u) =>
                              u.tenant_id === t.id &&
                              (t.status !== "ACTIVE" || u.is_active !== false)
                          );
                          const conflictDetail = conflictMap.get(
                            t.sier_tenant_code
                          );
                          const bisnisCode =
                            getTenantDivisionCode(t.id, "BISNIS", tenants) ||
                            "-";
                          const asetCode =
                            getTenantDivisionCode(t.id, "ASET", tenants) || "-";
                          const utilitasCode =
                            getTenantDivisionCode(t.id, "UTILITAS", tenants) ||
                            "-";

                          const utilitySummary = Array.from(
                            new Set(
                              tUtils.map((u) =>
                                u.utility_type === "WATER"
                                  ? "Air"
                                  : u.utility_type === "ELECTRICITY"
                                    ? "Listrik"
                                    : "IPAL"
                              )
                            )
                          ).join(", ");

                          return (
                            <tr key={t.id} className="hover:bg-[#F8FAFC]">
                              <td className="px-4 py-3.5 font-mono text-[12px] font-semibold text-[#1E40AF] whitespace-nowrap align-middle">
                                {t.sier_tenant_code}
                              </td>
                              <td className="px-4 py-3.5 align-middle">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedTenantState({
                                      id: t.id,
                                      tab: "summary",
                                    })
                                  }
                                  className="font-semibold text-[#0F172A] hover:text-[#0F3D68] hover:underline text-left"
                                >
                                  {t.legal_name}
                                </button>
                                <p className="mt-0.5 text-[11px] text-[#64748B]">
                                  NIB: {t.nib_npwp ?? "-"} &bull;{" "}
                                  {t.industry_sector}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 align-middle">
                                {tenantOccs.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {tenantOccs.map((occ) => (
                                      <span
                                        key={occ.id}
                                        title={
                                          isLocationZoneUnset(occ.zoneBlock)
                                            ? `Kontrak: ${occ.contractNumber}`
                                            : `Kontrak: ${occ.contractNumber} • ${occ.zoneBlock}`
                                        }
                                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                          occ.occupancyRole === "EXPANSION"
                                            ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                                            : occ.occupancyRole === "CO_TENANT"
                                              ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                                              : "border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A]"
                                        }`}
                                      >
                                        {occ.kavlingCode} &bull;{" "}
                                        {formatOccupancyRoleLabel(
                                          occ.occupancyRole
                                        )}
                                      </span>
                                    ))}
                                  </div>
                                ) : conflictDetail ? (
                                  <span
                                    title={conflictDetail}
                                    className="inline-block rounded border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]"
                                  >
                                    Menunggu Verifikasi Kavling
                                  </span>
                                ) : (
                                  <span className="text-[12px] text-[#64748B]">
                                    Belum dialokasikan
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-[12px] text-[#334155] align-middle">
                                {utilitySummary || "-"}
                              </td>
                              <td className="px-4 py-3.5 align-middle">
                                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                                  <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-semibold text-[#1E40AF]">
                                    {bisnisCode}
                                  </span>
                                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-semibold text-[#334155]">
                                    {asetCode}
                                  </span>
                                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-semibold text-[#334155]">
                                    {utilitasCode}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                                {conflictDetail ? (
                                  <span className="inline-block rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                                    Perlu Verifikasi
                                  </span>
                                ) : t.status === "ACTIVE" ? (
                                  <span className="inline-block rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                                    Aktif
                                  </span>
                                ) : (
                                  <span className="inline-block rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                                    Arsip / Nonaktif
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap align-middle">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    title="Lihat Profil 360°"
                                    aria-label={`Lihat Profil 360° ${t.legal_name}`}
                                    onClick={() =>
                                      setSelectedTenantState({
                                        id: t.id,
                                        tab: "summary",
                                      })
                                    }
                                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#334155] hover:text-[#0F172A] transition-colors"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                  {allowTenantWrite && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setTenantModal({
                                            mode: "edit",
                                            item: t,
                                          })
                                        }
                                        className="inline-flex h-7 items-center rounded border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] px-2.5 text-[12px] font-semibold text-[#1E40AF]"
                                      >
                                        Edit
                                      </button>
                                      {t.status === "ACTIVE" ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setArchiveError(null);
                                            setArchiveConfirm({
                                              kind: "tenant",
                                              id: t.id,
                                              code: t.sier_tenant_code,
                                              label: t.legal_name,
                                              nextActive: false,
                                            });
                                          }}
                                          className="inline-flex h-7 items-center gap-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 px-2.5 text-[12px] font-semibold text-amber-800"
                                        >
                                          <Archive className="h-3.5 w-3.5" />
                                          Arsipkan
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setArchiveError(null);
                                            setArchiveConfirm({
                                              kind: "tenant",
                                              id: t.id,
                                              code: t.sier_tenant_code,
                                              label: t.legal_name,
                                              nextActive: true,
                                            });
                                          }}
                                          className="inline-flex h-7 items-center gap-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 text-[12px] font-semibold text-emerald-800"
                                        >
                                          <RotateCcw className="h-3.5 w-3.5" />
                                          Pulihkan
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[12px] text-[#64748B]">
                  Menampilkan {filteredTenants.length} entitas induk tunggal
                  (terkonsolidasi dari {totalCodeMappings} catatan lintas
                  divisi &bull; 0 duplikasi)
                </div>
              </>
            )}

            {/* Tab 2: Master Lokasi / Kavling (Read-Only, Many-to-Many badges + Multi-Tenant indicator) */}
            {activeTab === "locations" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-[13px]">
                  <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-4 py-3">Kode Kavling Baku</th>
                      <th className="px-4 py-3">Kode Lokal Aset</th>
                      <th className="px-4 py-3">Zona / Blok Kawasan</th>
                      <th className="px-4 py-3">Luas Lahan (m&sup2;)</th>
                      <th className="px-4 py-3">Tenant Terhubung (ID Induk)</th>
                      <th className="px-4 py-3">Status Okupansi</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredLocations.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-12 text-center text-[#64748B]"
                        >
                          Data kavling tidak ditemukan.
                        </td>
                      </tr>
                    ) : (
                      filteredLocations.map((loc) => {
                        const activeOccs = getActiveLocationOccupancies(loc);
                        const asetCodes = getLocationAsetCodes(loc, tenants);
                        const isMultiTenant = activeOccs.length > 1;

                        return (
                          <tr key={loc.id} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[12px] font-semibold text-[#1E40AF]">
                                  {loc.sier_kavling_code}
                                </span>
                                {isMultiTenant && (
                                  <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#1E40AF]">
                                    Multi-Tenant ({activeOccs.length})
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              {asetCodes.length === 0 ? (
                                <span className="text-[12px] text-[#64748B]">
                                  -
                                </span>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {asetCodes.map((code) => (
                                    <span
                                      key={code}
                                      className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#334155]"
                                    >
                                      {code}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-[#0F172A]">
                              {isLocationZoneUnset(loc.zone_block) ? (
                                <span className="text-[12px] italic text-[#94A3B8]">
                                  Belum diisi
                                </span>
                              ) : (
                                loc.zone_block
                              )}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[#334155] tabular-nums">
                              {isLocationAreaUnset(loc.area_sqm) ? (
                                <span className="font-sans text-[12px] italic text-[#94A3B8]">
                                  Belum diisi
                                </span>
                              ) : (
                                <>
                                  {loc.area_sqm.toLocaleString("id-ID")} m&sup2;
                                </>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              {activeOccs.length === 0 ? (
                                <span className="text-[12px] text-[#64748B]">
                                  &mdash; (Belum Ada Penyewa)
                                </span>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {activeOccs.map((occ) => (
                                    <button
                                      key={occ.id}
                                      type="button"
                                      onClick={() =>
                                        setSelectedTenantState({
                                          id: occ.tenantId,
                                          tab: "asset",
                                        })
                                      }
                                      title={`Kontrak ${occ.contractNumber}`}
                                      className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-2.5 py-1 text-[11px] text-left"
                                    >
                                      <span className="font-semibold text-[#0F172A]">
                                        {occ.tenant?.legal_name ?? "-"}
                                      </span>
                                      <span className="font-mono text-[#1E40AF]">
                                        ({occ.tenant?.sier_tenant_code ?? "-"})
                                      </span>
                                      <span className="text-[#64748B]">
                                        &bull;{" "}
                                        {formatOccupancyRoleLabel(
                                          occ.occupancyRole
                                        )}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                    activeOccs.length > 0 ||
                                    loc.occupancy_status === "OCCUPIED"
                                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                                      : loc.occupancy_status === "RESERVED"
                                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                                        : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                                  }`}
                                >
                                  {activeOccs.length > 0
                                    ? "OCCUPIED"
                                    : loc.occupancy_status}
                                </span>
                                {loc.is_active === false && (
                                  <span className="inline-block rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                                    Arsip / Nonaktif
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  title="Lihat Detail Kavling"
                                  aria-label={`Lihat Detail Kavling ${loc.sier_kavling_code}`}
                                  onClick={() => setDetailLocation(loc)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#334155] hover:text-[#0F172A] transition-colors"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                {allowLocationWrite && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLocationModal({
                                          mode: "edit",
                                          item: loc,
                                        })
                                      }
                                      className="inline-flex h-7 items-center rounded border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] px-2.5 text-[12px] font-semibold text-[#1E40AF]"
                                    >
                                      Edit
                                    </button>
                                    {loc.is_active !== false ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setArchiveError(null);
                                          setArchiveConfirm({
                                            kind: "location",
                                            id: loc.id,
                                            code: loc.sier_kavling_code,
                                            label: isLocationZoneUnset(
                                              loc.zone_block
                                            )
                                              ? "Zona belum diisi"
                                              : loc.zone_block,
                                            nextActive: false,
                                          });
                                        }}
                                        className="inline-flex h-7 items-center gap-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 px-2.5 text-[12px] font-semibold text-amber-800"
                                      >
                                        <Archive className="h-3.5 w-3.5" />
                                        Arsipkan
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setArchiveError(null);
                                          setArchiveConfirm({
                                            kind: "location",
                                            id: loc.id,
                                            code: loc.sier_kavling_code,
                                            label: isLocationZoneUnset(
                                              loc.zone_block
                                            )
                                              ? "Zona belum diisi"
                                              : loc.zone_block,
                                            nextActive: true,
                                          });
                                        }}
                                        className="inline-flex h-7 items-center gap-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 text-[12px] font-semibold text-emerald-800"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Pulihkan
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tab 3: Master Utilitas (Read-Only) */}
            {activeTab === "utilities" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-[13px]">
                  <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-4 py-3">Kode Lokal Utilitas</th>
                      <th className="px-4 py-3">Tenant Terhubung (ID Induk)</th>
                      <th className="px-4 py-3">Kavling Baku</th>
                      <th className="px-4 py-3">Layanan &amp; Pemakaian</th>
                      <th className="px-4 py-3">Nomor Meter</th>
                      <th className="px-4 py-3">Periode</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredUtilities.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-12 text-center text-[#64748B]"
                        >
                          Data utilitas tidak ditemukan.
                        </td>
                      </tr>
                    ) : (
                      filteredUtilities.map((ut) => {
                        const utCode =
                          getTenantDivisionCode(
                            ut.tenant_id,
                            "UTILITAS",
                            tenants
                          ) || "-";
                        const unit =
                          ut.utility_type === "ELECTRICITY" ? "kWh" : "m³";
                        const typeLabel =
                          ut.utility_type === "WATER"
                            ? "Air Industri"
                            : ut.utility_type === "ELECTRICITY"
                              ? "Listrik Kawasan"
                              : "Pengolahan Limbah (IPAL)";

                        return (
                          <tr key={ut.id} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3.5">
                              <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E40AF]">
                                {utCode}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-[12px]">
                              <span className="font-semibold text-[#0F172A]">
                                {ut.tenant?.legal_name ?? "-"}
                              </span>{" "}
                              <span className="font-mono text-[#1E40AF]">
                                ({ut.tenant?.sier_tenant_code ?? "-"})
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[12px] font-semibold text-[#0F172A]">
                              {ut.location?.sier_kavling_code ?? "-"}
                            </td>
                            <td className="px-4 py-3.5 text-[12px] text-[#334155] tabular-nums">
                              {typeLabel} (
                              {ut.monthly_usage.toLocaleString("id-ID")} {unit})
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[12px] text-[#334155]">
                              {ut.meter_number}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[12px] text-[#64748B]">
                              {ut.billing_period}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {ut.is_active !== false ? (
                                <span className="inline-block rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                                  Aktif
                                </span>
                              ) : (
                                <span className="inline-block rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                                  Arsip / Nonaktif
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  title="Lihat Profil 360°"
                                  aria-label={`Lihat Profil 360° ${ut.tenant?.legal_name ?? ut.meter_number}`}
                                  onClick={() =>
                                    setSelectedTenantState({
                                      id: ut.tenant_id,
                                      tab: "utilities",
                                    })
                                  }
                                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#334155] hover:text-[#0F172A] transition-colors"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                {allowUtilityWrite && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setUtilityModal({
                                          mode: "edit",
                                          item: ut,
                                        })
                                      }
                                      className="inline-flex h-7 items-center rounded border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] px-2.5 text-[12px] font-semibold text-[#1E40AF]"
                                    >
                                      Edit
                                    </button>
                                    {ut.is_active !== false ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setArchiveError(null);
                                          setArchiveConfirm({
                                            kind: "utility",
                                            id: ut.id,
                                            code: ut.meter_number,
                                            label: `${typeLabel} • ${ut.billing_period}`,
                                            nextActive: false,
                                          });
                                        }}
                                        className="inline-flex h-7 items-center gap-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 px-2.5 text-[12px] font-semibold text-amber-800"
                                      >
                                        <Archive className="h-3.5 w-3.5" />
                                        Arsipkan
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setArchiveError(null);
                                          setArchiveConfirm({
                                            kind: "utility",
                                            id: ut.id,
                                            code: ut.meter_number,
                                            label: `${typeLabel} • ${ut.billing_period}`,
                                            nextActive: true,
                                          });
                                        }}
                                        className="inline-flex h-7 items-center gap-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 text-[12px] font-semibold text-emerald-800"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Pulihkan
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {detailLocation && (
        <BisnisLocationDetailModal
          location={detailLocation}
          allowLocationWrite={allowLocationWrite}
          onClose={() => setDetailLocation(null)}
          onSelectTenantProfile={(tenantId) =>
            setSelectedTenantState({ id: tenantId, tab: "asset" })
          }
          onEditLocation={(loc) =>
            setLocationModal({ mode: "edit", item: loc })
          }
        />
      )}

      {tenantModal && (
        <BisnisTenantModal
          mode={tenantModal.mode}
          item={tenantModal.item}
          tenants={tenants}
          locations={locations}
          actorName={actorName}
          onClose={() => setTenantModal(null)}
          onCreate={addTenant}
          onUpdate={editTenant}
        />
      )}

      {locationModal && (
        <LocationModal
          mode={locationModal.mode}
          item={locationModal.item}
          tenants={tenants}
          onClose={() => setLocationModal(null)}
          onCreate={addLocation}
          onUpdate={editLocation}
        />
      )}

      {utilityModal && (
        <UtilityModal
          mode={utilityModal.mode}
          item={utilityModal.item}
          tenants={tenants}
          locations={locations}
          utilitiesCount={utilities.length}
          onRefreshAll={refreshAll}
          onClose={() => setUtilityModal(null)}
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

      {archiveConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-confirm-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                  archiveConfirm.nextActive
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                {archiveConfirm.nextActive ? (
                  <RotateCcw className="h-5 w-5" />
                ) : (
                  <Archive className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="archive-confirm-title"
                  className="text-[16px] font-bold text-[#0F172A]"
                >
                  {archiveConfirm.nextActive
                    ? "Konfirmasi Pemulihan Data"
                    : "Konfirmasi Pengarsipan Data"}
                </h2>
                <p className="mt-1 text-[13px] text-[#475569]">
                  {archiveConfirm.nextActive
                    ? "Data berikut akan diaktifkan kembali ke daftar Master Data aktif:"
                    : "Data berikut akan diarsipkan (soft-delete) tanpa menghapus riwayat database dan dapat dipulihkan kapan saja:"}
                </p>
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px]">
                  <div className="font-mono font-bold text-[#0F3D68]">
                    {archiveConfirm.code}
                  </div>
                  <div className="mt-0.5 text-[#334155]">
                    {archiveConfirm.label}
                  </div>
                </div>
              </div>
            </div>

            {archiveError && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] font-medium text-rose-800">
                {archiveError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={archiveSubmitting}
                onClick={() => {
                  setArchiveError(null);
                  setArchiveConfirm(null);
                }}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={archiveSubmitting}
                onClick={handleConfirmArchiveToggle}
                className={`rounded-md px-4 py-2 text-[13px] font-semibold text-white transition-colors disabled:opacity-60 ${
                  archiveConfirm.nextActive
                    ? "bg-emerald-700 hover:bg-emerald-800"
                    : "bg-amber-700 hover:bg-amber-800"
                }`}
              >
                {archiveSubmitting
                  ? "Memproses..."
                  : archiveConfirm.nextActive
                    ? "Ya, Pulihkan"
                    : "Ya, Arsipkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
