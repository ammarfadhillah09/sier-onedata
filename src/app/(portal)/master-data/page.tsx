"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Droplets,
  Edit3,
  Eye,
  FileSpreadsheet,
  Lock,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { TenantDetail360 } from "@/components/TenantDetail360";
import { useAuth } from "@/context/AuthContext";
import { useBreadcrumb } from "@/context/BreadcrumbContext";
import { useData } from "@/context/DataContext";
import { getLocations, getTenants } from "@/lib/dataService";
import { canEditLocation, canEditTenant, canEditUtility } from "@/lib/rbac";
import type {
  LocationDTO,
  OccupancyStatus,
  TenantDTO,
  TenantStatus,
  UtilityRecordDTO,
  UtilityType,
} from "@/types/api";
import type { MasterDataTab } from "@/types/frontend";

const TAB_BREADCRUMBS: Record<MasterDataTab, string[]> = {
  tenants: ["Beranda", "Direktori Data Induk", "Master Tenant"],
  locations: ["Beranda", "Direktori Data Induk", "Master Lokasi / Kavling"],
  utilities: ["Beranda", "Direktori Data Induk", "Master Utilitas"],
};

export default function MasterDataPage() {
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

  // Form states
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [tLegalName, setTLegalName] = useState("");
  const [tNibNpwp, setTNibNpwp] = useState("");
  const [tSector, setTSector] = useState("");
  const [tStatus, setTStatus] = useState<TenantStatus>("ACTIVE");
  const [tLocalCode, setTLocalCode] = useState("");

  const [lCode, setLCode] = useState("");
  const [lZone, setLZone] = useState("");
  const [lArea, setLArea] = useState("4000");
  const [lStatus, setLStatus] = useState<OccupancyStatus>("VACANT");
  const [lTenantId, setLTenantId] = useState("");
  const [lLocalCodeAset, setLLocalCodeAset] = useState("");

  const [uTenantId, setUTenantId] = useState("");
  const [uLocationId, setULocationId] = useState("");
  const [uType, setUType] = useState<UtilityType>("WATER");
  const [uMeter, setUMeter] = useState("");
  const [uUsage, setUUsage] = useState("1000");
  const [uPeriod, setUPeriod] = useState("2026-11");
  const [uLocalCodeUtilitas, setULocalCodeUtilitas] = useState("");
  const [utilityTenantsOverride, setUtilityTenantsOverride] = useState<
    TenantDTO[] | null
  >(null);
  const [utilityLocationsOverride, setUtilityLocationsOverride] = useState<
    LocationDTO[] | null
  >(null);
  const [loadingUtilityOptions, setLoadingUtilityOptions] = useState(false);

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

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      const loc = locations.find((l) => l.tenant_id === t.id);
      const localCodes = (t.code_mappings ?? [])
        .map((m) => m.local_code.toLowerCase())
        .join(" ");
      return (
        t.sier_tenant_code.toLowerCase().includes(q) ||
        t.legal_name.toLowerCase().includes(q) ||
        (t.nib_npwp ?? "").toLowerCase().includes(q) ||
        t.industry_sector.toLowerCase().includes(q) ||
        (loc?.sier_kavling_code.toLowerCase().includes(q) ?? false) ||
        localCodes.includes(q)
      );
    });
  }, [tenants, locations, search, statusFilter]);

  const filteredLocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return locations.filter((l) => {
      if (statusFilter !== "ALL" && l.occupancy_status !== statusFilter)
        return false;
      if (!q) return true;
      return (
        l.sier_kavling_code.toLowerCase().includes(q) ||
        l.zone_block.toLowerCase().includes(q) ||
        (l.tenant?.legal_name.toLowerCase().includes(q) ?? false) ||
        (l.tenant?.sier_tenant_code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [locations, search, statusFilter]);

  const filteredUtilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return utilities.filter((u) => {
      if (statusFilter !== "ALL" && u.utility_type !== statusFilter)
        return false;
      if (!q) return true;
      return (
        u.meter_number.toLowerCase().includes(q) ||
        u.utility_type.toLowerCase().includes(q) ||
        (u.tenant?.legal_name.toLowerCase().includes(q) ?? false) ||
        (u.tenant?.sier_tenant_code.toLowerCase().includes(q) ?? false) ||
        (u.location?.sier_kavling_code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [utilities, search, statusFilter]);

  const liveTenantValidationWarning = useMemo(() => {
    const trimmed = tLegalName.trim();
    if (!trimmed) return null;
    if (!/^PT\s+/i.test(trimmed)) {
      return 'Kamus Data: Awalan badan usaha "PT " belum tercantum di awal nama perusahaan.';
    }
    if (/\b(Cabang|Branch|Unit|Pusat)\b/i.test(trimmed)) {
      return 'Kamus Data: Imbuhan bebas ("Cabang", "Branch", "Unit") dilarang pada Nama Induk Baku.';
    }
    return null;
  }, [tLegalName]);

  const openTenantCreate = () => {
    setFormError(null);
    setTLegalName("PT ");
    setTNibNpwp("");
    setTSector("Manufaktur Industri");
    setTStatus("ACTIVE");
    setTLocalCode(`T-${String(tenants.length + 1).padStart(2, "0")}`);
    setTenantModal({ mode: "create" });
  };

  const openTenantEdit = (t: TenantDTO) => {
    setFormError(null);
    setTLegalName(t.legal_name);
    setTNibNpwp(t.nib_npwp ?? "");
    setTSector(t.industry_sector);
    setTStatus(t.status);
    setTenantModal({ mode: "edit", item: t });
  };

  const handleSaveTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const trimmed = tLegalName.trim();
    if (!/^PT\s+/i.test(trimmed)) {
      setFormError(
        'Pelanggaran Kamus Data: Nama perusahaan wajib diawali badan usaha "PT ".'
      );
      return;
    }
    if (/\b(Cabang|Branch|Unit|Pusat)\b/i.test(trimmed)) {
      setFormError(
        'Pelanggaran Kamus Data: Imbuhan bebas seperti "Cabang" tidak diperbolehkan pada Nama Induk.'
      );
      return;
    }

    setSaving(true);
    try {
      if (tenantModal?.mode === "create") {
        await addTenant({
          legal_name: trimmed,
          nib_npwp: tNibNpwp.trim() || null,
          industry_sector: tSector,
          status: tStatus,
          local_code_bisnis: tLocalCode,
        });
      } else if (tenantModal?.item) {
        await editTenant(tenantModal.item.id, {
          legal_name: trimmed,
          nib_npwp: tNibNpwp.trim() || null,
          industry_sector: tSector,
          status: tStatus,
        });
      }
      setTenantModal(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan tenant."
      );
    } finally {
      setSaving(false);
    }
  };

  // Semua tenant & kavling dari API/database terbaru (tanpa filter penyembunyi)
  const utilityTenantOptions = utilityTenantsOverride ?? tenants;
  const utilityLocationOptions = utilityLocationsOverride ?? locations;

  const getTenantDivisionCode = (
    tenantId: string,
    division: "ASET" | "UTILITAS",
    sourceTenants: TenantDTO[] = utilityTenantOptions
  ): string => {
    if (!tenantId) return "";
    return (
      sourceTenants
        .find((t) => t.id === tenantId)
        ?.code_mappings?.find((m) => m.division === division)?.local_code ?? ""
    );
  };

  const openLocationCreate = () => {
    setFormError(null);
    setLCode("");
    setLZone("");
    setLArea("");
    setLStatus("VACANT");
    setLTenantId("");
    setLLocalCodeAset("");
    setLocationModal({ mode: "create" });
  };

  const openLocationEdit = (l: LocationDTO) => {
    setFormError(null);
    setLCode(l.sier_kavling_code);
    setLZone(l.zone_block);
    setLArea(String(l.area_sqm));
    setLStatus(l.occupancy_status);
    setLTenantId(l.tenant_id ?? "");
    setLLocalCodeAset(getTenantDivisionCode(l.tenant_id ?? "", "ASET"));
    setLocationModal({ mode: "edit", item: l });
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    if (!/^(K-(0[1-9]|1[0-2])|SIER-[A-Z0-9-]+)$/i.test(lCode.trim())) {
      setFormError(
        "Pelanggaran Kamus Data: Format kode kavling harus K-01 s.d. K-12 atau SIER-XXX."
      );
      return;
    }
    if (lLocalCodeAset.trim() && !lTenantId) {
      setFormError(
        "Pilih Tenant Penghuni terlebih dahulu untuk menyimpan Kode Lokal Aset."
      );
      return;
    }
    setSaving(true);
    try {
      const normalizedAsetCode = lLocalCodeAset.trim().toUpperCase() || null;
      if (locationModal?.mode === "create") {
        await addLocation({
          sier_kavling_code: lCode.trim().toUpperCase(),
          zone_block: lZone,
          area_sqm: Number(lArea),
          occupancy_status: lStatus,
          tenant_id: lTenantId || null,
          local_code_aset: normalizedAsetCode,
        });
      } else if (locationModal?.item) {
        await editLocation(locationModal.item.id, {
          zone_block: lZone,
          area_sqm: Number(lArea),
          occupancy_status: lStatus,
          tenant_id: lTenantId || null,
          local_code_aset: normalizedAsetCode,
        });
      }
      setLocationModal(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan lokasi."
      );
    } finally {
      setSaving(false);
    }
  };

  const findAllocatedLocations = (
    tenantId: string,
    sourceTenants: TenantDTO[],
    sourceLocations: LocationDTO[]
  ): LocationDTO[] => {
    if (!tenantId) return [];
    const seen = new Set<string>();
    const combined: LocationDTO[] = [];
    for (const loc of sourceLocations) {
      if (loc.tenant_id === tenantId && !seen.has(loc.id)) {
        seen.add(loc.id);
        combined.push(loc);
      }
    }
    const tenantRecord = sourceTenants.find((t) => t.id === tenantId);
    for (const embeddedLoc of tenantRecord?.locations ?? []) {
      if (!seen.has(embeddedLoc.id)) {
        seen.add(embeddedLoc.id);
        combined.push(embeddedLoc);
      }
    }
    return combined;
  };

  const locationsOfTenant = (tenantId: string): LocationDTO[] =>
    findAllocatedLocations(
      tenantId,
      utilityTenantOptions,
      utilityLocationOptions
    );

  const effectiveUTenantId = uTenantId || utilityTenantOptions[0]?.id || "";
  const utilityTenantLocations = locationsOfTenant(effectiveUTenantId);
  const utilityAllocatedIds = new Set(utilityTenantLocations.map((l) => l.id));
  const utilityOtherLocations = utilityLocationOptions.filter(
    (l) => !utilityAllocatedIds.has(l.id)
  );
  const utilityHasAllocatedLocation = utilityTenantLocations.length > 0;
  const effectiveULocationId =
    uLocationId ||
    (utilityHasAllocatedLocation ? utilityTenantLocations[0].id : "");

  const handleUtilityTenantChange = (tenantId: string) => {
    setUTenantId(tenantId);
    setULocationId(locationsOfTenant(tenantId)[0]?.id ?? "");
    setULocalCodeUtilitas(getTenantDivisionCode(tenantId, "UTILITAS"));
  };

  const closeUtilityModal = () => {
    setUtilityModal(null);
    setUtilityTenantsOverride(null);
    setUtilityLocationsOverride(null);
    setLoadingUtilityOptions(false);
  };

  const openUtilityCreate = () => {
    setFormError(null);
    const firstTenantId = tenants[0]?.id ?? "";
    setUTenantId(firstTenantId);
    setULocationId(
      findAllocatedLocations(firstTenantId, tenants, locations)[0]?.id ?? ""
    );
    setUType("WATER");
    setUMeter(`MTR-WTR-${String(utilities.length + 1).padStart(2, "0")}`);
    setUUsage("1200");
    setUPeriod("2026-11");
    setULocalCodeUtilitas(
      getTenantDivisionCode(firstTenantId, "UTILITAS", tenants)
    );
    setUtilityTenantsOverride(null);
    setUtilityLocationsOverride(null);
    setLoadingUtilityOptions(true);
    setUtilityModal({ mode: "create" });

    void refreshAll();
    void Promise.all([getTenants(), getLocations()])
      .then(([freshTenants, freshLocations]) => {
        setUtilityTenantsOverride(freshTenants);
        setUtilityLocationsOverride(freshLocations);
        setUTenantId((prevTenantId) => {
          const nextTenantId = prevTenantId || freshTenants[0]?.id || "";
          setULocationId((prevLocId) => {
            if (prevLocId) return prevLocId;
            return (
              findAllocatedLocations(
                nextTenantId,
                freshTenants,
                freshLocations
              )[0]?.id ?? ""
            );
          });
          setULocalCodeUtilitas(
            (prevCode) =>
              prevCode ||
              getTenantDivisionCode(nextTenantId, "UTILITAS", freshTenants)
          );
          return nextTenantId;
        });
      })
      .catch(() => {
        // Fallback smoothly to current DataContext state
      })
      .finally(() => {
        setLoadingUtilityOptions(false);
      });
  };

  const openUtilityEdit = (u: UtilityRecordDTO) => {
    setFormError(null);
    setUTenantId(u.tenant_id);
    setULocationId(u.location_id);
    setUType(u.utility_type);
    setUMeter(u.meter_number);
    setUUsage(String(u.monthly_usage));
    setUPeriod(u.billing_period);
    setULocalCodeUtilitas(getTenantDivisionCode(u.tenant_id, "UTILITAS"));
    setUtilityModal({ mode: "edit", item: u });
  };

  const handleSaveUtility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    if (
      utilityModal?.mode === "create" &&
      (!effectiveUTenantId || !effectiveULocationId)
    ) {
      setFormError(
        "Pilih tenant dan kavling baku terlebih dahulu sebelum menyimpan data utilitas."
      );
      return;
    }
    setSaving(true);
    try {
      const normalizedUtilitasCode =
        uLocalCodeUtilitas.trim().toUpperCase() || null;
      if (utilityModal?.mode === "create") {
        await addUtility({
          tenant_id: effectiveUTenantId,
          location_id: effectiveULocationId,
          utility_type: uType,
          meter_number: uMeter,
          monthly_usage: Number(uUsage),
          billing_period: uPeriod,
          local_code_utilitas: normalizedUtilitasCode,
        });
      } else if (utilityModal?.item) {
        await editUtility(utilityModal.item.id, {
          utility_type: uType,
          meter_number: uMeter,
          monthly_usage: Number(uUsage),
          billing_period: uPeriod,
          local_code_utilitas: normalizedUtilitasCode,
        });
      }
      closeUtilityModal();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan utilitas."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchTab = (tab: MasterDataTab) => {
    setActiveTab(tab);
    setStatusFilter("ALL");
  };

  const canAddCurrentTab =
    (activeTab === "tenants" && allowTenantWrite) ||
    (activeTab === "locations" && allowLocationWrite) ||
    (activeTab === "utilities" && allowUtilityWrite);

  const handleAddCurrentTab = () => {
    if (activeTab === "tenants") openTenantCreate();
    if (activeTab === "locations") openLocationCreate();
    if (activeTab === "utilities") openUtilityCreate();
  };

  const currentAddLabel =
    activeTab === "tenants"
      ? "Tambah Tenant Baru"
      : activeTab === "locations"
        ? "Tambah Kavling"
        : "Tambah Data Utilitas";

  const previewAutoSierCode = `SIER-TNT-${String(tenants.length + 1).padStart(3, "0")}`;

  return (
    <div className="space-y-6">
      {selectedTenant ? (
        <TenantDetail360
          tenant={selectedTenant}
          locations={locations}
          utilities={utilities}
          auditLogs={auditLogs}
          allowTenantWrite={allowTenantWrite}
          allowLocationWrite={allowLocationWrite}
          allowUtilityWrite={allowUtilityWrite}
          onBack={() => setSelectedTenantId(null)}
          onEditTenant={openTenantEdit}
          onEditLocation={openLocationEdit}
          onEditUtility={openUtilityEdit}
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
                <Link
                  href="/validation-gate"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold transition-colors"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#0B4A82]" />
                  <span>Impor Excel (.xlsx)</span>
                </Link>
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

          {/* Tab 1: Master Tenant */}
          {activeTab === "tenants" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[768px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5">ID Induk Tunggal</th>
                      <th className="px-4 py-3.5">Nama Tenant Baku</th>
                      <th className="px-4 py-3.5">Kavling Baku</th>
                      <th className="px-4 py-3.5">Layanan Utilitas</th>
                      <th className="px-4 py-3.5">
                        Mapping Kode Lokal (3 Divisi)
                      </th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTenants.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-12 text-center text-slate-600"
                        >
                          Data induk tidak ditemukan.
                        </td>
                      </tr>
                    ) : (
                      filteredTenants.map((t) => {
                        const loc = locations.find((l) => l.tenant_id === t.id);
                        const tUtils = utilities.filter(
                          (u) => u.tenant_id === t.id
                        );
                        const conflictDetail = conflictMap.get(
                          t.sier_tenant_code
                        );
                        const bisnisCode =
                          t.code_mappings?.find((m) => m.division === "BISNIS")
                            ?.local_code ?? "-";
                        const asetCode =
                          t.code_mappings?.find((m) => m.division === "ASET")
                            ?.local_code ?? "-";
                        const utilitasCode =
                          t.code_mappings?.find(
                            (m) => m.division === "UTILITAS"
                          )?.local_code ?? "-";

                        return (
                          <tr key={t.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-4 font-mono font-bold text-[#083B70] whitespace-nowrap align-middle">
                              <span className="inline-flex rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs">
                                {t.sier_tenant_code}
                              </span>
                            </td>
                            <td className="px-4 py-4 align-middle leading-relaxed">
                              <button
                                type="button"
                                onClick={() => setSelectedTenantId(t.id)}
                                className="font-bold text-slate-900 text-sm hover:text-[#0B4A82] hover:underline text-left"
                              >
                                {t.legal_name}
                              </button>
                              <p className="mt-1 text-xs text-slate-600">
                                NIB/NPWP: {t.nib_npwp ?? "-"} &bull;{" "}
                                {t.industry_sector}
                              </p>
                            </td>
                            <td className="px-4 py-4 align-middle leading-relaxed">
                              {conflictDetail ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700">
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                  Konflik: {conflictDetail}
                                </span>
                              ) : loc ? (
                                <div>
                                  <span className="font-mono font-bold text-slate-900">
                                    {loc.sier_kavling_code}
                                  </span>
                                  <p className="mt-0.5 text-xs text-slate-600">
                                    {loc.zone_block}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-slate-500">
                                  Belum dialokasikan
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-4 align-middle">
                              <div className="flex flex-wrap gap-1.5">
                                {tUtils.length === 0 ? (
                                  <span className="text-slate-500">-</span>
                                ) : (
                                  Array.from(
                                    new Set(tUtils.map((u) => u.utility_type))
                                  ).map((type) => (
                                    <span
                                      key={type}
                                      className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800"
                                    >
                                      {type === "WATER"
                                        ? "Air"
                                        : type === "ELECTRICITY"
                                          ? "Listrik"
                                          : "IPAL"}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4 align-middle">
                              <div className="flex flex-wrap gap-2 font-mono text-xs">
                                <span className="rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 font-semibold text-blue-800">
                                  {bisnisCode}
                                </span>
                                <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-semibold text-indigo-800">
                                  {asetCode}
                                </span>
                                <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2.5 py-1 font-semibold text-cyan-800">
                                  {utilitasCode}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-4 align-middle">
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                  t.status === "ACTIVE"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-slate-100 text-slate-700 border border-slate-200"
                                }`}
                              >
                                {t.status === "ACTIVE" ? "Aktif" : "Non-Aktif"}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right whitespace-nowrap space-x-2 align-middle">
                              <button
                                type="button"
                                onClick={() => setSelectedTenantId(t.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                                title="Buka Profil Terpadu 360°"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Profil 360°
                              </button>
                              <button
                                type="button"
                                disabled={!allowTenantWrite}
                                onClick={() => openTenantEdit(t)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70] disabled:opacity-40 disabled:cursor-not-allowed"
                                title={
                                  allowTenantWrite
                                    ? "Edit Master Tenant"
                                    : "Hanya Divisi Bisnis yang dapat mengubah Master Tenant"
                                }
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                <span>
                  Menampilkan {filteredTenants.length} entitas induk tunggal (0
                  duplikasi).
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <ShieldCheck className="h-4 w-4" />
                  Keuangan &amp; SDM Terisolasi
                </span>
              </div>
            </div>
          )}

          {/* Tab 2: Master Lokasi / Kavling */}
          {activeTab === "locations" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[768px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5">Kode Kavling Baku</th>
                      <th className="px-4 py-3.5">Zona / Blok Kawasan</th>
                      <th className="px-4 py-3.5">Luas Lahan</th>
                      <th className="px-4 py-3.5">Status Okupansi</th>
                      <th className="px-4 py-3.5">
                        Tenant Penghuni (ID Induk)
                      </th>
                      <th className="px-4 py-3.5">Kode Lokal Aset</th>
                      <th className="px-4 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLocations.map((loc) => {
                      const linkedTenant = loc.tenant_id
                        ? tenants.find((t) => t.id === loc.tenant_id)
                        : null;
                      const asetCode =
                        linkedTenant?.code_mappings?.find(
                          (m) => m.division === "ASET"
                        )?.local_code ?? "-";
                      return (
                        <tr key={loc.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-4 font-mono font-bold text-[#083B70]">
                            {loc.sier_kavling_code}
                          </td>
                          <td className="px-4 py-4 font-medium text-slate-900">
                            {loc.zone_block}
                          </td>
                          <td className="px-4 py-4 font-mono text-slate-800 tabular-nums">
                            {loc.area_sqm.toLocaleString("id-ID")} m²
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold border ${
                                loc.occupancy_status === "OCCUPIED"
                                  ? "bg-blue-50 text-blue-800 border-blue-200"
                                  : loc.occupancy_status === "RESERVED"
                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                    : "bg-slate-100 text-slate-700 border-slate-200"
                              }`}
                            >
                              {loc.occupancy_status}
                            </span>
                          </td>
                          <td className="px-4 py-4 leading-relaxed">
                            {loc.tenant ? (
                              <div>
                                <span className="font-semibold text-slate-900">
                                  {loc.tenant.legal_name}
                                </span>
                                <span className="ml-2 font-mono text-xs text-[#0B4A82] font-semibold">
                                  ({loc.tenant.sier_tenant_code})
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-500">
                                Kosong / Belum Terisi
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4 font-mono">
                            <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                              {asetCode}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-right">
                            <button
                              type="button"
                              disabled={!allowLocationWrite}
                              onClick={() => openLocationEdit(loc)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70] disabled:opacity-40 disabled:cursor-not-allowed"
                              title={
                                allowLocationWrite
                                  ? "Edit Master Lokasi"
                                  : "Hanya Divisi Aset atau Divisi IT yang dapat mengubah Master Lokasi"
                              }
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Master Utilitas */}
          {activeTab === "utilities" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[768px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5">Nomor Meter</th>
                      <th className="px-4 py-3.5">Jenis Layanan</th>
                      <th className="px-4 py-3.5">Tenant (ID Induk)</th>
                      <th className="px-4 py-3.5">Kavling Baku</th>
                      <th className="px-4 py-3.5">Pemakaian Bulanan</th>
                      <th className="px-4 py-3.5">Periode</th>
                      <th className="px-4 py-3.5">Kode Lokal Utilitas</th>
                      <th className="px-4 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUtilities.map((ut) => {
                      const linkedTenant = tenants.find(
                        (t) => t.id === ut.tenant_id
                      );
                      const utCode =
                        linkedTenant?.code_mappings?.find(
                          (m) => m.division === "UTILITAS"
                        )?.local_code ?? "-";
                      const isContohAElectricity =
                        ut.utility_type === "ELECTRICITY" &&
                        (ut.tenant?.legal_name
                          .toLowerCase()
                          .includes("contoh a") ||
                          ut.tenant?.sier_tenant_code === "SIER-TNT-001");

                      return (
                        <tr key={ut.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-4 font-mono font-bold text-[#083B70]">
                            {ut.meter_number}
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                                ut.utility_type === "WATER"
                                  ? "bg-sky-50 text-sky-800 border-sky-200"
                                  : ut.utility_type === "ELECTRICITY"
                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                    : "bg-teal-50 text-teal-800 border-teal-200"
                              }`}
                            >
                              {ut.utility_type === "WATER" && (
                                <Droplets className="h-3.5 w-3.5" />
                              )}
                              {ut.utility_type === "ELECTRICITY" && (
                                <Zap className="h-3.5 w-3.5" />
                              )}
                              {ut.utility_type}
                            </span>
                          </td>
                          <td className="px-4 py-4 leading-relaxed">
                            <p className="font-semibold text-slate-900">
                              {ut.tenant?.legal_name ?? "-"}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-slate-600">
                              {ut.tenant?.sier_tenant_code ?? "-"}
                            </p>
                          </td>
                          <td className="px-4 py-4 font-mono font-semibold text-slate-900">
                            {ut.location?.sier_kavling_code ?? "-"}
                          </td>
                          <td className="px-4 py-4 font-mono font-semibold text-slate-900 tabular-nums">
                            {ut.monthly_usage.toLocaleString("id-ID")}{" "}
                            {ut.utility_type === "ELECTRICITY" ? "kWh" : "m³"}
                            {isContohAElectricity && (
                              <span className="ml-2 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-800">
                                555 kVA
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4 font-mono text-slate-700">
                            {ut.billing_period}
                          </td>
                          <td className="px-4 py-4 font-mono">
                            <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2.5 py-1 text-xs font-semibold text-cyan-800">
                              {utCode}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-right">
                            <button
                              type="button"
                              disabled={!allowUtilityWrite}
                              onClick={() => openUtilityEdit(ut)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70] disabled:opacity-40 disabled:cursor-not-allowed"
                              title={
                                allowUtilityWrite
                                  ? "Edit Master Utilitas"
                                  : "Hanya Divisi Utilitas yang dapat mengubah Master Utilitas"
                              }
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Create/Edit Tenant (Divisi Bisnis Only — Page 12) */}
      {tenantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveTenant}
            className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#083B70]">
                  {tenantModal.mode === "create"
                    ? "Tambah Entitas Master Tenant Baru"
                    : `Edit Tenant ${tenantModal.item?.sier_tenant_code}`}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Pemilik Data: Divisi Bisnis &bull; Terikat Kamus Data Standar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTenantModal(null)}
                className="rounded-lg p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {tenantModal.mode === "create" && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-center justify-between text-sm">
                  <span className="text-slate-700 font-medium">
                    ID Induk Tunggal Otomatis:
                  </span>
                  <span className="font-mono font-bold text-[#083B70]">
                    {previewAutoSierCode}
                  </span>
                </div>
              )}

              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 leading-relaxed">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Nama Perusahaan Terstandar (Wajib awalan PT)
                </label>
                <input
                  type="text"
                  required
                  value={tLegalName}
                  onChange={(e) => setTLegalName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                />
                {liveTenantValidationWarning && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>{liveTenantValidationWarning}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    NIB / NPWP Perusahaan
                  </label>
                  <input
                    type="text"
                    value={tNibNpwp}
                    onChange={(e) => setTNibNpwp(e.target.value)}
                    placeholder="07.xxx.xxx.x-609.000"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                  />
                </div>
                {tenantModal.mode === "create" ? (
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Kode Lokal Bisnis (T-xx)
                    </label>
                    <input
                      type="text"
                      required
                      value={tLocalCode}
                      onChange={(e) => setTLocalCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Status Tenant
                    </label>
                    <select
                      value={tStatus}
                      onChange={(e) =>
                        setTStatus(e.target.value as TenantStatus)
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Sektor Industri
                </label>
                <input
                  type="text"
                  required
                  value={tSector}
                  onChange={(e) => setTSector(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0B4A82] focus:outline-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setTenantModal(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan & Catat Audit"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create/Edit Location (Divisi Aset & Divisi IT) */}
      {locationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveLocation}
            className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#083B70]">
                {locationModal.mode === "create"
                  ? "Tambah Kavling Baru"
                  : `Edit Kavling ${locationModal.item?.sier_kavling_code}`}
              </h3>
              <button
                type="button"
                onClick={() => setLocationModal(null)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Kode Kavling
                </label>
                <input
                  type="text"
                  required
                  disabled={locationModal.mode === "edit"}
                  value={lCode}
                  onChange={(e) => setLCode(e.target.value)}
                  placeholder="Contoh: SIER-PIER-D06"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Luas Lahan (m²)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={lArea}
                  onChange={(e) => setLArea(e.target.value)}
                  placeholder="Contoh: 5000"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Blok Kawasan
              </label>
              <input
                type="text"
                required
                value={lZone}
                onChange={(e) => setLZone(e.target.value)}
                placeholder="Contoh: PIER Blok D"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Tenant Penghuni (Opsional)
                </label>
                <select
                  value={lTenantId}
                  onChange={(e) => {
                    const nextTenantId = e.target.value;
                    setLTenantId(nextTenantId);
                    setLLocalCodeAset(
                      getTenantDivisionCode(nextTenantId, "ASET")
                    );
                    if (nextTenantId && lStatus === "VACANT") {
                      setLStatus("OCCUPIED");
                    } else if (!nextTenantId && lStatus === "OCCUPIED") {
                      setLStatus("VACANT");
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  <option value="">— Kosong / Belum Ada Penghuni —</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.sier_tenant_code} — {t.legal_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Status Okupansi
                </label>
                <select
                  value={lStatus}
                  onChange={(e) =>
                    setLStatus(e.target.value as OccupancyStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  <option value="VACANT">VACANT</option>
                  <option value="RESERVED">RESERVED</option>
                  <option value="OCCUPIED">OCCUPIED</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Kode Lokal Aset (Opsional)
              </label>
              <input
                type="text"
                value={lLocalCodeAset}
                onChange={(e) => setLLocalCodeAset(e.target.value)}
                placeholder="Contoh: AST-RKT-K07"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase"
              />
              <p className="mt-1.5 text-xs text-slate-600">
                Disimpan ke <code className="font-mono">code_mappings</code>{" "}
                dan tampil di kolom Mapping Kode Lokal (3 Divisi) jika Tenant
                Penghuni dipilih.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setLocationModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan & Catat Audit"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create/Edit Utility (Divisi Utilitas Only) */}
      {utilityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveUtility}
            className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#083B70]">
                {utilityModal.mode === "create"
                  ? "Tambah Data Utilitas"
                  : `Edit Utilitas ${utilityModal.item?.meter_number}`}
              </h3>
              <button
                type="button"
                onClick={closeUtilityModal}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                {formError}
              </div>
            )}

            {utilityModal.mode === "create" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Tenant Induk
                  </label>
                  <select
                    value={effectiveUTenantId}
                    onChange={(e) => handleUtilityTenantChange(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    {utilityTenantOptions.length === 0 && (
                      <option value="">Belum ada tenant terdaftar</option>
                    )}
                    {utilityTenantOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.sier_tenant_code} — {t.legal_name}
                        {t.status !== "ACTIVE" ? " (Non-Aktif)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {loadingUtilityOptions
                      ? "Memperbarui daftar tenant terbaru dari database..."
                      : `${utilityTenantOptions.length} tenant dari database`}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Kavling Baku
                  </label>
                  <select
                    value={effectiveULocationId}
                    onChange={(e) => setULocationId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    {utilityHasAllocatedLocation ? (
                      <>
                        <optgroup label="Kavling Teralokasi untuk Tenant Ini">
                          {utilityTenantLocations.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.sier_kavling_code} — {l.zone_block}
                            </option>
                          ))}
                        </optgroup>
                        {utilityOtherLocations.length > 0 && (
                          <optgroup label="Semua Kavling Lainnya">
                            {utilityOtherLocations.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.sier_kavling_code} — {l.zone_block} (
                                {l.occupancy_status})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    ) : (
                      <>
                        <option value="">— Pilih kavling —</option>
                        {utilityLocationOptions.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.sier_kavling_code} — {l.zone_block} (
                            {l.occupancy_status})
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                  <p
                    className={`mt-1.5 text-xs ${
                      utilityHasAllocatedLocation
                        ? "text-emerald-700"
                        : "text-amber-800"
                    }`}
                  >
                    {utilityHasAllocatedLocation
                      ? `Terisi otomatis (${utilityLocationOptions.length} kavling tersedia): ${utilityTenantLocations
                          .map((l) => `${l.sier_kavling_code} (${l.zone_block})`)
                          .join(", ")}`
                      : `Tenant ini belum memiliki kavling teralokasi (${utilityLocationOptions.length} kavling tersedia).`}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Jenis Layanan
                </label>
                <select
                  value={uType}
                  onChange={(e) => setUType(e.target.value as UtilityType)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  <option value="WATER">WATER (Air Industri)</option>
                  <option value="ELECTRICITY">ELECTRICITY (Listrik)</option>
                  <option value="IPAL">IPAL</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Nomor Meter
                </label>
                <input
                  type="text"
                  required
                  value={uMeter}
                  onChange={(e) => setUMeter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Pemakaian Bulanan
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={uUsage}
                  onChange={(e) => setUUsage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Periode Tagih
                </label>
                <input
                  type="text"
                  required
                  value={uPeriod}
                  onChange={(e) => setUPeriod(e.target.value)}
                  placeholder="2026-11"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Kode Lokal Utilitas (Opsional)
              </label>
              <input
                type="text"
                value={uLocalCodeUtilitas}
                onChange={(e) => setULocalCodeUtilitas(e.target.value)}
                placeholder="Contoh: UTL-KLS-106"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase"
              />
              <p className="mt-1.5 text-xs text-slate-600">
                Disimpan ke <code className="font-mono">code_mappings</code>{" "}
                untuk tenant terkait agar tampil di kolom Mapping Kode Lokal (3
                Divisi).
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeUtilityModal}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan & Catat Audit"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
