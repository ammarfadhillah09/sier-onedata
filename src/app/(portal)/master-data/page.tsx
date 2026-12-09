"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Droplets,
  Edit3,
  Eye,
  Lock,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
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

export default function MasterDataPage() {
  const { user } = useAuth();
  const {
    tenants,
    locations,
    utilities,
    dashboardStats,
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

  // Modals
  const [profileTenant, setProfileTenant] = useState<TenantDTO | null>(null);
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

  const [uTenantId, setUTenantId] = useState("");
  const [uLocationId, setULocationId] = useState("");
  const [uType, setUType] = useState<UtilityType>("WATER");
  const [uMeter, setUMeter] = useState("");
  const [uUsage, setUUsage] = useState("1000");
  const [uPeriod, setUPeriod] = useState("2026-11");

  const allowTenantWrite = canEditTenant(user?.role);
  const allowLocationWrite = canEditLocation(user?.role);
  const allowUtilityWrite = canEditUtility(user?.role);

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
    if (/\b(Cabang|Branch|Unit)\b/i.test(trimmed)) {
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
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan tenant.");
    } finally {
      setSaving(false);
    }
  };

  const openLocationCreate = () => {
    setFormError(null);
    setLCode(`K-${String(locations.length + 1).padStart(2, "0")}`);
    setLZone("Kawasan Industri Rungkut");
    setLArea("4500");
    setLStatus("VACANT");
    setLTenantId("");
    setLocationModal({ mode: "create" });
  };

  const openLocationEdit = (l: LocationDTO) => {
    setFormError(null);
    setLCode(l.sier_kavling_code);
    setLZone(l.zone_block);
    setLArea(String(l.area_sqm));
    setLStatus(l.occupancy_status);
    setLTenantId(l.tenant_id ?? "");
    setLocationModal({ mode: "edit", item: l });
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    if (!/^(K-\d{2}|SIER-[A-Z0-9-]+)$/i.test(lCode.trim())) {
      setFormError(
        "Pelanggaran Kamus Data: Format kode kavling harus K-XX atau SIER-XXX."
      );
      return;
    }
    setSaving(true);
    try {
      if (locationModal?.mode === "create") {
        await addLocation({
          sier_kavling_code: lCode.trim().toUpperCase(),
          zone_block: lZone,
          area_sqm: Number(lArea),
          occupancy_status: lStatus,
          tenant_id: lTenantId || null,
        });
      } else if (locationModal?.item) {
        await editLocation(locationModal.item.id, {
          zone_block: lZone,
          area_sqm: Number(lArea),
          occupancy_status: lStatus,
          tenant_id: lTenantId || null,
        });
      }
      setLocationModal(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan lokasi.");
    } finally {
      setSaving(false);
    }
  };

  const openUtilityCreate = () => {
    setFormError(null);
    setUTenantId(tenants[0]?.id ?? "");
    setULocationId(locations[0]?.id ?? "");
    setUType("WATER");
    setUMeter(`MTR-WTR-${String(utilities.length + 1).padStart(2, "0")}`);
    setUUsage("1200");
    setUPeriod("2026-11");
    setUtilityModal({ mode: "create" });
  };

  const openUtilityEdit = (u: UtilityRecordDTO) => {
    setFormError(null);
    setUTenantId(u.tenant_id);
    setULocationId(u.location_id);
    setUType(u.utility_type);
    setUMeter(u.meter_number);
    setUUsage(String(u.monthly_usage));
    setUPeriod(u.billing_period);
    setUtilityModal({ mode: "edit", item: u });
  };

  const handleSaveUtility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    setSaving(true);
    try {
      if (utilityModal?.mode === "create") {
        await addUtility({
          tenant_id: uTenantId,
          location_id: uLocationId,
          utility_type: uType,
          meter_number: uMeter,
          monthly_usage: Number(uUsage),
          billing_period: uPeriod,
        });
      } else if (utilityModal?.item) {
        await editUtility(utilityModal.item.id, {
          utility_type: uType,
          meter_number: uMeter,
          monthly_usage: Number(uUsage),
          billing_period: uPeriod,
        });
      }
      setUtilityModal(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan utilitas.");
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

  return (
    <div className="space-y-5">
      {/* Top Info & Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B2C52]">
              Direktori Data Induk Terpadu (Single Source of Truth)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pusat konsolidasi Master Tenant, Master Lokasi/Kavling, dan Master
              Utilitas yang diikat satu ID Induk Tunggal.
            </p>
          </div>
          {canAddCurrentTab ? (
            <button
              type="button"
              onClick={handleAddCurrentTab}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-4 py-2 text-xs font-semibold transition-colors shadow-xs self-start"
            >
              <Plus className="h-4 w-4" />
              <span>
                {activeTab === "tenants"
                  ? "Tambah Tenant Baru"
                  : activeTab === "locations"
                    ? "Tambah Kavling Baru"
                    : "Tambah Meter Utilitas"}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-600 self-start">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>Mode Read-Only pada tab ini sesuai RBAC</span>
            </div>
          )}
        </div>

        {/* 3 Master Data Tabs */}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => handleSwitchTab("tenants")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-all ${
              activeTab === "tenants"
                ? "bg-[#0B2C52] text-white border-[#0B2C52] shadow-xs"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Building2 className="h-4 w-4" />
            <span>Master Tenant ({tenants.length})</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                allowTenantWrite
                  ? "bg-emerald-500/20 text-emerald-200"
                  : activeTab === "tenants"
                    ? "bg-white/15 text-sky-100"
                    : "bg-slate-100 text-slate-500"
              }`}
            >
              {allowTenantWrite ? "Akses Edit" : "Read-Only"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab("locations")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-all ${
              activeTab === "locations"
                ? "bg-[#0B2C52] text-white border-[#0B2C52] shadow-xs"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <MapPin className="h-4 w-4" />
            <span>Master Lokasi/Kavling ({locations.length})</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                allowLocationWrite
                  ? "bg-emerald-500/20 text-emerald-200"
                  : activeTab === "locations"
                    ? "bg-white/15 text-sky-100"
                    : "bg-slate-100 text-slate-500"
              }`}
            >
              {allowLocationWrite ? "Akses Edit" : "Read-Only"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab("utilities")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-all ${
              activeTab === "utilities"
                ? "bg-[#0B2C52] text-white border-[#0B2C52] shadow-xs"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Zap className="h-4 w-4" />
            <span>Master Utilitas ({utilities.length})</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                allowUtilityWrite
                  ? "bg-emerald-500/20 text-emerald-200"
                  : activeTab === "utilities"
                    ? "bg-white/15 text-sky-100"
                    : "bg-slate-100 text-slate-500"
              }`}
            >
              {allowUtilityWrite ? "Akses Edit" : "Read-Only"}
            </span>
          </button>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID Induk (SIER-TNT-xxx), Nama PT Baku, Kode Kavling, atau Kode Lokal (T-01, AST-01, UT-01)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-900 focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 focus:border-[#1D5FA7] focus:outline-none"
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
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">ID Induk Tunggal</th>
                  <th className="px-4 py-3.5">Nama Tenant Baku</th>
                  <th className="px-4 py-3.5">Kavling Baku</th>
                  <th className="px-4 py-3.5">Layanan Utilitas</th>
                  <th className="px-4 py-3.5">Mapping Kode Lokal (3 Divisi)</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTenants.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Data induk tidak ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredTenants.map((t) => {
                    const loc = locations.find((l) => l.tenant_id === t.id);
                    const tUtils = utilities.filter((u) => u.tenant_id === t.id);
                    const conflictDetail = conflictMap.get(t.sier_tenant_code);
                    const bisnisCode =
                      t.code_mappings?.find((m) => m.division === "BISNIS")
                        ?.local_code ?? "-";
                    const asetCode =
                      t.code_mappings?.find((m) => m.division === "ASET")
                        ?.local_code ?? "-";
                    const utilitasCode =
                      t.code_mappings?.find((m) => m.division === "UTILITAS")
                        ?.local_code ?? "-";

                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-mono font-bold text-[#0B2C52] whitespace-nowrap">
                          <span className="inline-flex rounded-lg bg-blue-50 border border-blue-200 px-2 py-1">
                            {t.sier_tenant_code}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-slate-900 text-sm">
                            {t.legal_name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            NIB/NPWP: {t.nib_npwp ?? "-"} • {t.industry_sector}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          {conflictDetail ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              Konflik: {conflictDetail}
                            </span>
                          ) : loc ? (
                            <div>
                              <span className="font-mono font-bold text-slate-800">
                                {loc.sier_kavling_code}
                              </span>
                              <p className="text-[11px] text-slate-500">
                                {loc.zone_block}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-400">Belum dialokasikan</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {tUtils.length === 0 ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              Array.from(
                                new Set(tUtils.map((u) => u.utility_type))
                              ).map((type) => (
                                <span
                                  key={type}
                                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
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
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                            <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-700">
                              {bisnisCode}
                            </span>
                            <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-semibold text-indigo-700">
                              {asetCode}
                            </span>
                            <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2 py-0.5 font-semibold text-cyan-800">
                              {utilitasCode}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              t.status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-600 border border-slate-200"
                            }`}
                          >
                            {t.status === "ACTIVE" ? "Aktif" : "Non-Aktif"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setProfileTenant(t)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700"
                            title="Kartu Profil Induk SSOT"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profil
                          </button>
                          <button
                            type="button"
                            disabled={!allowTenantWrite}
                            onClick={() => openTenantEdit(t)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B2C52] disabled:opacity-40 disabled:cursor-not-allowed"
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
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <span>
              Menampilkan {filteredTenants.length} entitas induk tunggal (0
              duplikasi).
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" />
              Keuangan &amp; SDM Terisolasi
            </span>
          </div>
        </div>
      )}

      {/* Tab 2: Master Lokasi / Kavling */}
      {activeTab === "locations" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">Kode Kavling Baku</th>
                  <th className="px-4 py-3.5">Zona / Blok Kawasan</th>
                  <th className="px-4 py-3.5">Luas Lahan</th>
                  <th className="px-4 py-3.5">Status Okupansi</th>
                  <th className="px-4 py-3.5">Tenant Penghuni (ID Induk)</th>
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
                      <td className="px-4 py-3.5 font-mono font-bold text-[#0B2C52]">
                        {loc.sier_kavling_code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">
                        {loc.zone_block}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-700">
                        {loc.area_sqm.toLocaleString("id-ID")} m²
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                            loc.occupancy_status === "OCCUPIED"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : loc.occupancy_status === "RESERVED"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {loc.occupancy_status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {loc.tenant ? (
                          <div>
                            <span className="font-semibold text-slate-900">
                              {loc.tenant.legal_name}
                            </span>
                            <span className="ml-2 font-mono text-[11px] text-[#1D5FA7]">
                              ({loc.tenant.sier_tenant_code})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">
                            Kosong / Belum Terisi
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono">
                        <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {asetCode}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={!allowLocationWrite}
                          onClick={() => openLocationEdit(loc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B2C52] disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            allowLocationWrite
                              ? "Edit Master Lokasi"
                              : "Hanya Divisi Aset yang dapat mengubah Master Lokasi"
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
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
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
                  const linkedTenant = tenants.find((t) => t.id === ut.tenant_id);
                  const utCode =
                    linkedTenant?.code_mappings?.find(
                      (m) => m.division === "UTILITAS"
                    )?.local_code ?? "-";
                  return (
                    <tr key={ut.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-mono font-bold text-[#0B2C52]">
                        {ut.meter_number}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                            ut.utility_type === "WATER"
                              ? "bg-sky-50 text-sky-700 border-sky-200"
                              : ut.utility_type === "ELECTRICITY"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-teal-50 text-teal-800 border-teal-200"
                          }`}
                        >
                          {ut.utility_type === "WATER" && (
                            <Droplets className="h-3 w-3" />
                          )}
                          {ut.utility_type === "ELECTRICITY" && (
                            <Zap className="h-3 w-3" />
                          )}
                          {ut.utility_type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {ut.tenant?.legal_name ?? "-"}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {ut.tenant?.sier_tenant_code ?? "-"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-semibold text-slate-800">
                        {ut.location?.sier_kavling_code ?? "-"}
                      </td>
                      <td className="px-4 py-3.5 font-mono font-semibold text-slate-800">
                        {ut.monthly_usage.toLocaleString("id-ID")}{" "}
                        {ut.utility_type === "ELECTRICITY" ? "kWh" : "m³"}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-600">
                        {ut.billing_period}
                      </td>
                      <td className="px-4 py-3.5 font-mono">
                        <span className="rounded-md bg-cyan-50 border border-cyan-200 px-2 py-0.5 text-[11px] font-semibold text-cyan-800">
                          {utCode}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={!allowUtilityWrite}
                          onClick={() => openUtilityEdit(ut)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B2C52] disabled:opacity-40 disabled:cursor-not-allowed"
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

      {/* Modal: Kartu Profil Induk (Single Source of Truth) */}
      {profileTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full shadow-2xl overflow-hidden">
            <div className="bg-[#0B2C52] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">
                  Kartu Profil Induk (Single Source of Truth)
                </p>
                <h3 className="text-lg font-bold">
                  {profileTenant.sier_tenant_code} — {profileTenant.legal_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProfileTenant(null)}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 text-xs">
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-slate-500">NIB / NPWP</p>
                  <p className="mt-1 font-mono font-bold text-slate-900">
                    {profileTenant.nib_npwp ?? "-"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-slate-500">Sektor Industri</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {profileTenant.industry_sector}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-slate-500">Kavling Terikat</p>
                  <p className="mt-1 font-mono font-bold text-[#0B2C52]">
                    {locations.find((l) => l.tenant_id === profileTenant.id)
                      ?.sier_kavling_code ?? "Belum Terikat"}
                  </p>
                </div>
              </div>

              <div>
                <p className="font-bold text-[#0B2C52] mb-2">
                  Pemetaan Kode Lokal Lintas Divisi (mapping_kode_lokal)
                </p>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-3.5 py-2.5">Divisi Asal</th>
                        <th className="px-3.5 py-2.5">Kode Lokal</th>
                        <th className="px-3.5 py-2.5">Alias Nama Sebelum Standarisasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(profileTenant.code_mappings ?? []).map((m) => (
                        <tr key={m.id}>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-700">
                            {m.division}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono font-bold text-[#1D5FA7]">
                            {m.local_code}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            {m.local_name_alias}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <p className="font-bold text-[#0B2C52] mb-2">
                  Sambungan Layanan Utilitas Terdaftar
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {utilities
                    .filter((u) => u.tenant_id === profileTenant.id)
                    .map((u) => (
                      <div
                        key={u.id}
                        className="rounded-xl border border-slate-200 p-3 flex items-center justify-between"
                      >
                        <div>
                          <p className="font-mono font-bold text-slate-900">
                            {u.meter_number}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {u.utility_type} • Periode {u.billing_period}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[#1D5FA7]">
                          {u.monthly_usage.toLocaleString("id-ID")}{" "}
                          {u.utility_type === "ELECTRICITY" ? "kWh" : "m³"}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create/Edit Tenant (Divisi Bisnis Only) */}
      {tenantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveTenant}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2C52]">
                {tenantModal.mode === "create"
                  ? "Tambah Master Tenant Baru"
                  : `Edit Tenant ${tenantModal.item?.sier_tenant_code}`}
              </h3>
              <button
                type="button"
                onClick={() => setTenantModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Perusahaan Terstandar (Wajib awalan PT)
              </label>
              <input
                type="text"
                required
                value={tLegalName}
                onChange={(e) => setTLegalName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1D5FA7] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NIB / NPWP Perusahaan
                </label>
                <input
                  type="text"
                  value={tNibNpwp}
                  onChange={(e) => setTNibNpwp(e.target.value)}
                  placeholder="07.xxx.xxx.x-609.000"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#1D5FA7] focus:outline-none"
                />
              </div>
              {tenantModal.mode === "create" ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Lokal Bisnis
                  </label>
                  <input
                    type="text"
                    required
                    value={tLocalCode}
                    onChange={(e) => setTLocalCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#1D5FA7] focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status Tenant
                  </label>
                  <select
                    value={tStatus}
                    onChange={(e) => setTStatus(e.target.value as TenantStatus)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1D5FA7] focus:outline-none"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sektor Industri
              </label>
              <input
                type="text"
                required
                value={tSector}
                onChange={(e) => setTSector(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#1D5FA7] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTenantModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan & Catat Audit"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create/Edit Location (Divisi Aset Only) */}
      {locationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveLocation}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2C52]">
                {locationModal.mode === "create"
                  ? "Tambah Kavling Baku"
                  : `Edit Kavling ${locationModal.item?.sier_kavling_code}`}
              </h3>
              <button
                type="button"
                onClick={() => setLocationModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Kavling (K-XX)
                </label>
                <input
                  type="text"
                  required
                  disabled={locationModal.mode === "edit"}
                  value={lCode}
                  onChange={(e) => setLCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Luas Lahan (m²)
                </label>
                <input
                  type="number"
                  required
                  min={100}
                  value={lArea}
                  onChange={(e) => setLArea(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Zona / Blok Kawasan
              </label>
              <input
                type="text"
                required
                value={lZone}
                onChange={(e) => setLZone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Okupansi
                </label>
                <select
                  value={lStatus}
                  onChange={(e) =>
                    setLStatus(e.target.value as OccupancyStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="OCCUPIED">OCCUPIED</option>
                  <option value="RESERVED">RESERVED</option>
                  <option value="VACANT">VACANT</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tenant Penghuni
                </label>
                <select
                  value={lTenantId}
                  onChange={(e) => setLTenantId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">— Kosong —</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.sier_tenant_code} ({t.legal_name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLocationModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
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
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2C52]">
                {utilityModal.mode === "create"
                  ? "Tambah Meter Utilitas"
                  : `Edit Utilitas ${utilityModal.item?.meter_number}`}
              </h3>
              <button
                type="button"
                onClick={() => setUtilityModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {formError}
              </div>
            )}

            {utilityModal.mode === "create" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tenant Induk
                  </label>
                  <select
                    value={uTenantId}
                    onChange={(e) => setUTenantId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.sier_tenant_code} — {t.legal_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kavling Baku
                  </label>
                  <select
                    value={uLocationId}
                    onChange={(e) => setULocationId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.sier_kavling_code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Layanan
                </label>
                <select
                  value={uType}
                  onChange={(e) => setUType(e.target.value as UtilityType)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="WATER">WATER (Air Industri)</option>
                  <option value="ELECTRICITY">ELECTRICITY (Listrik)</option>
                  <option value="IPAL">IPAL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Meter
                </label>
                <input
                  type="text"
                  required
                  value={uMeter}
                  onChange={(e) => setUMeter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pemakaian Bulanan
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={uUsage}
                  onChange={(e) => setUUsage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Periode Tagih
                </label>
                <input
                  type="text"
                  required
                  value={uPeriod}
                  onChange={(e) => setUPeriod(e.target.value)}
                  placeholder="2026-11"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUtilityModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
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
