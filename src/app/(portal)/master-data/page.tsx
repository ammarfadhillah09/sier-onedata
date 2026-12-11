"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  FileSpreadsheet,
  Lock,
  MapPin,
  Plus,
  Search,
  Zap,
} from "lucide-react";
import { BisnisMasterDataView } from "@/components/bisnis/BisnisMasterDataView";
import { LocationModal } from "@/components/master-data/LocationModal";
import { LocationTab } from "@/components/master-data/LocationTab";
import { TenantModal } from "@/components/master-data/TenantModal";
import { TenantProfile360 } from "@/components/master-data/TenantProfile360";
import { TenantTab } from "@/components/master-data/TenantTab";
import { UtilityModal } from "@/components/master-data/UtilityModal";
import { UtilityTab } from "@/components/master-data/UtilityTab";
import { useAuth } from "@/context/AuthContext";
import { useBreadcrumb } from "@/context/BreadcrumbContext";
import { useData } from "@/context/DataContext";
import {
  canAccessValidationGate,
  canEditLocation,
  canEditTenant,
  canEditUtility,
} from "@/lib/rbac";
import type { LocationDTO, TenantDTO, UtilityRecordDTO } from "@/types/api";
import type { MasterDataTab } from "@/types/frontend";

const TAB_BREADCRUMBS: Record<MasterDataTab, string[]> = {
  tenants: ["Beranda", "Direktori Data Induk", "Master Tenant"],
  locations: ["Beranda", "Direktori Data Induk", "Master Lokasi / Kavling"],
  utilities: ["Beranda", "Direktori Data Induk", "Master Utilitas"],
};

export default function MasterDataPage() {
  const { user } = useAuth();

  if (user?.role === "BISNIS") {
    return (
      <Suspense fallback={null}>
        <BisnisMasterDataView />
      </Suspense>
    );
  }

  return <StandardMasterDataPage />;
}

function StandardMasterDataPage() {
  const { user } = useAuth();
  const { setBreadcrumbTrail } = useBreadcrumb();
  const {
    tenants,
    locations,
    utilities,
    auditLogs,
    dashboardStats,
    refreshAll,
    addTenant,
    editTenant,
    addLocation,
    editLocation,
    addUtility,
    editUtility,
  } = useData();

  const [activeTab, setActiveTab] = useState<MasterDataTab>("tenants");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Full 360 Tenant Detail View state
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);

  // Modals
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

  const allowTenantWrite = canEditTenant(user?.role);
  const allowLocationWrite = canEditLocation(user?.role);
  const allowUtilityWrite = canEditUtility(user?.role);

  const selectedTenant = useMemo(
    () =>
      selectedTenantId
        ? (tenants.find((t) => t.id === selectedTenantId) ?? null)
        : null,
    [selectedTenantId, tenants]
  );

  useEffect(() => {
    if (selectedTenant) {
      setBreadcrumbTrail([
        "Beranda",
        "Direktori Data Induk",
        "Detail Tenant",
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

  const handleSwitchTab = (tab: MasterDataTab) => {
    setActiveTab(tab);
    setStatusFilter("ALL");
  };

  const canAddCurrentTab =
    (activeTab === "tenants" && allowTenantWrite) ||
    (activeTab === "locations" && allowLocationWrite) ||
    (activeTab === "utilities" && allowUtilityWrite);

  const handleAddCurrentTab = () => {
    if (activeTab === "tenants") setTenantModal({ mode: "create" });
    if (activeTab === "locations") setLocationModal({ mode: "create" });
    if (activeTab === "utilities") setUtilityModal({ mode: "create" });
  };

  const currentAddLabel =
    activeTab === "tenants"
      ? "Tambah Tenant Baru"
      : activeTab === "locations"
        ? "Tambah Kavling"
        : "Tambah Data Utilitas";

  return (
    <div className="space-y-6">
      {selectedTenant ? (
        <TenantProfile360
          tenant={selectedTenant}
          locations={locations}
          utilities={utilities}
          auditLogs={auditLogs}
          allowTenantWrite={allowTenantWrite}
          allowLocationWrite={allowLocationWrite}
          allowUtilityWrite={allowUtilityWrite}
          onBack={() => setSelectedTenantId(null)}
          onEditTenant={(t) => setTenantModal({ mode: "edit", item: t })}
          onEditLocation={(l) => setLocationModal({ mode: "edit", item: l })}
          onEditUtility={(u) => setUtilityModal({ mode: "edit", item: u })}
        />
      ) : (
        <>
          {/* Top Info & Underline Tabs */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#083B70]">
                  Direktori Data Induk (Single Source of Truth)
                </h1>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Pusat konsolidasi Master Tenant, Master Lokasi / Kavling (K-01
                  s.d. K-12), dan Master Utilitas yang terikat ID Induk Tunggal.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {canAccessValidationGate(user?.role) && (
                  <Link
                    href="/validation-gate"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold transition-colors"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-[#0B4A82]" />
                    <span>Impor Excel (.xlsx)</span>
                  </Link>
                )}
                {canAddCurrentTab ? (
                  <button
                    type="button"
                    onClick={handleAddCurrentTab}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold transition-colors shadow-2xs"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{currentAddLabel}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700">
                    <Lock className="h-3.5 w-3.5 text-slate-500" />
                    <span>Read-Only sesuai RBAC</span>
                  </div>
                )}
              </div>
            </div>

            {/* 3 Master Data Underline Tabs */}
            <div className="flex gap-2 overflow-x-auto whitespace-nowrap border-b border-slate-200 [&>button]:shrink-0">
              <button
                type="button"
                onClick={() => handleSwitchTab("tenants")}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === "tenants"
                    ? "border-[#0B4A82] text-[#083B70]"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Building2 className="h-4 w-4" />
                <span>Master Tenant ({tenants.length})</span>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    allowTenantWrite
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {allowTenantWrite ? "Akses Edit" : "Read-Only"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchTab("locations")}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === "locations"
                    ? "border-[#0B4A82] text-[#083B70]"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <MapPin className="h-4 w-4" />
                <span>Master Lokasi / Kavling ({locations.length})</span>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    allowLocationWrite
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {allowLocationWrite ? "Akses Edit" : "Read-Only"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchTab("utilities")}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === "utilities"
                    ? "border-[#0B4A82] text-[#083B70]"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Zap className="h-4 w-4" />
                <span>Master Utilitas ({utilities.length})</span>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    allowUtilityWrite
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {allowUtilityWrite ? "Akses Edit" : "Read-Only"}
                </span>
              </button>
            </div>

            {/* Search & Filter */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari ID Induk (SIER-TNT-xxx), Nama PT Baku, Kode Kavling, atau Kode Lokal (T-01, AST-01, UT-01)..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 focus:border-[#0B4A82] focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                {activeTab === "tenants" && (
                  <>
                    <option value="ACTIVE">Aktif</option>
                    <option value="INACTIVE">Non-Aktif</option>
                  </>
                )}
                {activeTab === "locations" && (
                  <>
                    <option value="OCCUPIED">OCCUPIED</option>
                    <option value="RESERVED">RESERVED</option>
                    <option value="VACANT">VACANT</option>
                  </>
                )}
                {activeTab === "utilities" && (
                  <>
                    <option value="WATER">Air Industri (WATER)</option>
                    <option value="ELECTRICITY">Listrik (ELECTRICITY)</option>
                    <option value="IPAL">IPAL</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {activeTab === "tenants" && (
            <TenantTab
              tenants={tenants}
              locations={locations}
              utilities={utilities}
              conflictMap={conflictMap}
              search={search}
              statusFilter={statusFilter}
              allowTenantWrite={allowTenantWrite}
              onSelectTenant={setSelectedTenantId}
              onEditTenant={(t) => setTenantModal({ mode: "edit", item: t })}
            />
          )}

          {activeTab === "locations" && (
            <LocationTab
              locations={locations}
              tenants={tenants}
              search={search}
              statusFilter={statusFilter}
              allowLocationWrite={allowLocationWrite}
              onEditLocation={(l) =>
                setLocationModal({ mode: "edit", item: l })
              }
            />
          )}

          {activeTab === "utilities" && (
            <UtilityTab
              utilities={utilities}
              tenants={tenants}
              search={search}
              statusFilter={statusFilter}
              allowUtilityWrite={allowUtilityWrite}
              onEditUtility={(u) => setUtilityModal({ mode: "edit", item: u })}
            />
          )}
        </>
      )}

      {tenantModal && (
        <TenantModal
          mode={tenantModal.mode}
          item={tenantModal.item}
          tenantsCount={tenants.length}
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
    </div>
  );
}
