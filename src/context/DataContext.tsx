"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  AuditLogDTO,
  BulkApproveValidationRequest,
  BulkApproveValidationResponseDTO,
  CreateLocationRequest,
  CreatedUserWithActivationDTO,
  Division,
  LocationDTO,
  Role,
  TenantDTO,
  TenantStatus,
  UpdateLocationRequest,
  UserDTO,
  UtilityRecordDTO,
  UtilityType,
  ValidationGateDTO,
  ValidationRuleDTO,
} from "@/types/api";
import type {
  DashboardStats,
  KamusDataRule,
  ValidatedStagingRow,
} from "@/types/frontend";
import * as dataService from "@/lib/dataService";
import { useAuth } from "@/context/AuthContext";

const SYSTEM_KAMUS_RULES: KamusDataRule[] = [
  {
    id: "RULE-PT-01",
    kategori_aturan: "Awalan Badan Usaha",
    target_skema: "tenants.legal_name",
    nilai_baku: "Wajib diawali 'PT ' (Otomatis normalisasi awalan)",
    keterangan:
      "Mendeteksi dan menstandarkan entri tanpa awalan badan usaha seperti 'Contoh A' menjadi 'PT Contoh A'.",
    is_active: true,
    updated_by: "Divisi IT",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "RULE-SFX-01",
    kategori_aturan: "Larangan Imbuhan Bebas",
    target_skema: "tenants.legal_name",
    nilai_baku: "Tolak / tautkan imbuhan bebas: Cabang, Branch, Unit, Pusat",
    keterangan:
      "Menandai variasi seperti 'PT Contoh B Cabang' untuk ditautkan ke ID Induk Tunggal perusahaan utama.",
    is_active: true,
    updated_by: "Divisi IT",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "RULE-KAV-01",
    kategori_aturan: "Format Kode Kavling Baku",
    target_skema: "locations.sier_kavling_code",
    nilai_baku: "Regex: ^K-(0[1-9]|[1-9][0-9])$ (K-01 s.d. K-99)",
    keterangan:
      "Menyeragamkan kode kavling lintas divisi pada rentang K-01 s.d. K-99 agar kompatibel dengan pemetaan kawasan SIER-09.",
    is_active: true,
    updated_by: "Divisi IT",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "RULE-DUP-01",
    kategori_aturan: "Deteksi Duplikasi & Konflik Lintas Divisi",
    target_skema: "validation_gates.conflict_type",
    nilai_baku: "Strict Kavling Cross-Check + Fuzzy Match Nama >= 85%",
    keterangan:
      "Menahan penyimpanan jika satu tenant memiliki kode kavling berbeda antar-divisi (misal K-08 vs K-09).",
    is_active: true,
    updated_by: "Divisi IT",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "RULE-SEC-01",
    kategori_aturan: "Isolasi Data Rahasia",
    target_skema: "Sistem Global (Impor, UI & REST API)",
    nilai_baku: "Blokir permanen modul & kolom Keuangan serta SDM",
    keterangan:
      "Sesuai batasan kerahasiaan PT SIER: tidak ada kolom gaji, pajak pribadi, tagihan keuangan, atau data SDM.",
    is_active: true,
    is_locked: true,
    updated_by: "Kebijakan Keamanan PT SIER",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
];

interface DataContextValue {
  tenants: TenantDTO[];
  locations: LocationDTO[];
  utilities: UtilityRecordDTO[];
  auditLogs: AuditLogDTO[];
  validations: ValidationGateDTO[];
  users: UserDTO[];
  kamusRules: KamusDataRule[];
  stagingRows: ValidatedStagingRow[];
  loading: boolean;
  error: string | null;
  dashboardStats: DashboardStats;
  refreshAll: () => Promise<void>;
  setStagingRows: React.Dispatch<React.SetStateAction<ValidatedStagingRow[]>>;
  toggleKamusRuleLocal: (ruleId: string) => void;
  addKamusRuleLocal: (
    rule: Omit<KamusDataRule, "id" | "updated_at" | "updated_by">
  ) => void;
  addTenant: (input: {
    legal_name: string;
    nib_npwp?: string | null;
    industry_sector: string;
    status?: TenantStatus;
    local_code_bisnis?: string;
    location_ids?: string[];
    contract_number?: string;
  }) => Promise<TenantDTO>;
  editTenant: (
    id: string,
    input: {
      legal_name?: string;
      nib_npwp?: string | null;
      industry_sector?: string;
      status?: TenantStatus;
    }
  ) => Promise<TenantDTO>;
  addLocation: (input: CreateLocationRequest) => Promise<LocationDTO>;
  editLocation: (
    id: string,
    input: UpdateLocationRequest
  ) => Promise<LocationDTO>;
  addUtility: (input: {
    tenant_id: string;
    location_id: string;
    utility_type: UtilityType;
    meter_number: string;
    monthly_usage: number;
    billing_period: string;
    local_code_utilitas?: string | null;
  }) => Promise<UtilityRecordDTO>;
  editUtility: (
    id: string,
    input: {
      utility_type?: UtilityType;
      meter_number?: string;
      monthly_usage?: number;
      billing_period?: string;
      is_active?: boolean;
      local_code_utilitas?: string | null;
    }
  ) => Promise<UtilityRecordDTO>;
  commitStagingToMaster: (
    rows: ValidatedStagingRow[]
  ) => Promise<{ committedCount: number; skippedConflicts: number }>;
  reviewValidationGate: (
    id: string,
    status: "APPROVED" | "REJECTED",
    note?: string,
    resolvedKavling?: string
  ) => Promise<void>;
  resolveMultiTenantConflict: (
    id: string,
    input: {
      action: "APPROVE_MULTI_TENANT" | "REJECT_CONFLICT";
      contractNumber?: string;
      resolutionNote?: string;
    }
  ) => Promise<void>;
  bulkApproveValidationGates: (
    input: BulkApproveValidationRequest
  ) => Promise<BulkApproveValidationResponseDTO>;
  addUserAccount: (input: {
    email: string;
    full_name: string;
    role: Role;
    password?: string;
  }) => Promise<CreatedUserWithActivationDTO>;
  performPicHandover: (
    oldUserId: string,
    replacement: { email: string; full_name: string; password?: string }
  ) => Promise<CreatedUserWithActivationDTO>;
  toggleUserStatus: (userId: string) => Promise<void>;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

function mapDbRulesToKamusRules(
  dbRules: ValidationRuleDTO[]
): KamusDataRule[] {
  if (dbRules.length === 0) return SYSTEM_KAMUS_RULES;
  return dbRules.map((r) => ({
    id: r.code,
    kategori_aturan: r.name,
    target_skema: r.target_schema,
    nilai_baku: r.pattern,
    keterangan: r.description,
    is_active: r.is_active,
    is_locked: r.is_locked,
    updated_by: "Divisi IT",
    updated_at: r.updated_at,
  }));
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, isReady } = useAuth();

  const [tenants, setTenants] = useState<TenantDTO[]>([]);
  const [locations, setLocations] = useState<LocationDTO[]>([]);
  const [utilities, setUtilities] = useState<UtilityRecordDTO[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDTO[]>([]);
  const [validations, setValidations] = useState<ValidationGateDTO[]>([]);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [kamusRules, setKamusRules] =
    useState<KamusDataRule[]>(SYSTEM_KAMUS_RULES);
  const [stagingRows, setStagingRows] = useState<ValidatedStagingRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAllForUser = useCallback(async (activeUser: UserDTO) => {
    setLoading(true);
    setError(null);
    try {
      const [t, l, u, a, v, usr, dbRules] = await Promise.all([
        dataService.getTenants(),
        dataService.getLocations(),
        dataService.getUtilities(),
        dataService.getAuditLogs(),
        dataService.getValidations(),
        activeUser.role === "IT_ADMIN"
          ? dataService.getUsers()
          : Promise.resolve<UserDTO[]>([]),
        dataService.getValidationRules().catch(() => [] as ValidationRuleDTO[]),
      ]);
      setTenants(t);
      setLocations(l);
      setUtilities(u);
      setAuditLogs(a);
      setValidations(v);
      setUsers(usr);
      if (dbRules.length > 0) {
        setKamusRules(mapDbRulesToKamusRules(dbRules));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data dari PostgreSQL API."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    await loadAllForUser(user);
  }, [user, loadAllForUser]);

  useEffect(() => {
    if (!isReady || !user) return;

    let active = true;
    Promise.all([
      dataService.getTenants(),
      dataService.getLocations(),
      dataService.getUtilities(),
      dataService.getAuditLogs(),
      dataService.getValidations(),
      user.role === "IT_ADMIN"
        ? dataService.getUsers()
        : Promise.resolve<UserDTO[]>([]),
      dataService.getValidationRules().catch(() => [] as ValidationRuleDTO[]),
    ])
      .then(([t, l, u, a, v, usr, dbRules]) => {
        if (!active) return;
        setTenants(t);
        setLocations(l);
        setUtilities(u);
        setAuditLogs(a);
        setValidations(v);
        setUsers(usr);
        if (dbRules.length > 0) {
          setKamusRules(mapDbRulesToKamusRules(dbRules));
        }
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat data dari PostgreSQL API."
        );
      });

    return () => {
      active = false;
    };
  }, [isReady, user]);

  const toggleKamusRuleLocal = useCallback((ruleId: string) => {
    setKamusRules((prev) =>
      prev.map((r) =>
        r.id === ruleId && !r.is_locked ? { ...r, is_active: !r.is_active } : r
      )
    );
  }, []);

  const addKamusRuleLocal = useCallback(
    (rule: Omit<KamusDataRule, "id" | "updated_at" | "updated_by">) => {
      setKamusRules((prev) => [
        ...prev,
        {
          ...rule,
          id: `RULE-USR-${String(prev.length + 1).padStart(2, "0")}`,
          updated_by: user?.full_name.split("(")[0].trim() ?? "Divisi IT",
          updated_at: new Date().toISOString(),
        },
      ]);
    },
    [user]
  );

  const addTenant = useCallback(
    async (input: {
      legal_name: string;
      nib_npwp?: string | null;
      industry_sector: string;
      status?: TenantStatus;
      local_code_bisnis?: string;
      location_ids?: string[];
      contract_number?: string;
    }) => {
      const created = await dataService.createTenant(input);
      await refreshAll();
      return created;
    },
    [refreshAll]
  );

  const editTenant = useCallback(
    async (
      id: string,
      input: {
        legal_name?: string;
        nib_npwp?: string | null;
        industry_sector?: string;
        status?: TenantStatus;
      }
    ) => {
      const updated = await dataService.updateTenant(id, input);
      await refreshAll();
      return updated;
    },
    [refreshAll]
  );

  const addLocation = useCallback(
    async (input: CreateLocationRequest) => {
      const created = await dataService.createLocation(input);
      await refreshAll();
      return created;
    },
    [refreshAll]
  );

  const editLocation = useCallback(
    async (id: string, input: UpdateLocationRequest) => {
      const updated = await dataService.updateLocation(id, input);
      await refreshAll();
      return updated;
    },
    [refreshAll]
  );

  const addUtility = useCallback(
    async (input: {
      tenant_id: string;
      location_id: string;
      utility_type: UtilityType;
      meter_number: string;
      monthly_usage: number;
      billing_period: string;
      local_code_utilitas?: string | null;
    }) => {
      const created = await dataService.createUtility(input);
      await refreshAll();
      return created;
    },
    [refreshAll]
  );

  const editUtility = useCallback(
    async (
      id: string,
      input: {
        utility_type?: UtilityType;
        meter_number?: string;
        monthly_usage?: number;
        billing_period?: string;
        is_active?: boolean;
        local_code_utilitas?: string | null;
      }
    ) => {
      const updated = await dataService.updateUtility(id, input);
      await refreshAll();
      return updated;
    },
    [refreshAll]
  );

  const commitStagingToMaster = useCallback(
    async (rows: ValidatedStagingRow[]) => {
      const res = await dataService.commitValidatedRows(rows);
      await refreshAll();
      return res;
    },
    [refreshAll]
  );

  const reviewValidationGate = useCallback(
    async (
      id: string,
      status: "APPROVED" | "REJECTED",
      note?: string,
      resolvedKavling?: string
    ) => {
      await dataService.reviewValidation(id, {
        status,
        note,
        ...(resolvedKavling ? { resolved_kavling: resolvedKavling } : {}),
      });
      await refreshAll();
    },
    [refreshAll]
  );

  const resolveMultiTenantConflict = useCallback(
    async (
      id: string,
      input: {
        action: "APPROVE_MULTI_TENANT" | "REJECT_CONFLICT";
        contractNumber?: string;
        resolutionNote?: string;
      }
    ) => {
      await dataService.reviewValidation(id, input);
      await refreshAll();
    },
    [refreshAll]
  );

  const bulkApproveValidationGates = useCallback(
    async (input: BulkApproveValidationRequest) => {
      const res = await dataService.bulkApproveValidations(input);
      await refreshAll();
      return res;
    },
    [refreshAll]
  );

  const addUserAccount = useCallback(
    async (input: {
      email: string;
      full_name: string;
      role: Role;
      password?: string;
    }) => {
      const created = await dataService.createUser(input);
      await refreshAll();
      return created;
    },
    [refreshAll]
  );

  const performPicHandover = useCallback(
    async (
      oldUserId: string,
      replacement: { email: string; full_name: string; password?: string }
    ) => {
      const created = await dataService.handoverPic(oldUserId, replacement);
      await refreshAll();
      return created;
    },
    [refreshAll]
  );

  const toggleUserStatus = useCallback(
    async (userId: string) => {
      await dataService.toggleUserActive(userId);
      await refreshAll();
    },
    [refreshAll]
  );

  const activeTenantsList = useMemo(() => (user ? tenants : []), [user, tenants]);
  const activeLocationsList = useMemo(
    () => (user ? locations : []),
    [user, locations]
  );
  const activeUtilitiesList = useMemo(
    () => (user ? utilities : []),
    [user, utilities]
  );
  const activeAuditLogsList = useMemo(
    () => (user ? auditLogs : []),
    [user, auditLogs]
  );
  const activeValidationsList = useMemo(
    () => (user ? validations : []),
    [user, validations]
  );
  const activeUsersList = useMemo(() => (user ? users : []), [user, users]);
  const activeError = user ? error : null;

  const dashboardStats = useMemo<DashboardStats>(() => {
    const onlyActiveTenants = activeTenantsList.filter(
      (t) => t.status === "ACTIVE"
    );
    const onlyActiveLocations = activeLocationsList.filter(
      (l) => l.is_active !== false
    );
    const activeTenants = onlyActiveTenants.length;
    const totalKavlings = onlyActiveLocations.length;
    const occupiedKavlings = onlyActiveLocations.filter((l) => {
      if (Array.isArray(l.occupancies)) {
        return l.occupancies.some((o) => o.status === "ACTIVE");
      }
      return l.occupancy_status === "OCCUPIED";
    }).length;
    const reservedKavlings = onlyActiveLocations.filter(
      (l) => l.occupancy_status === "RESERVED"
    ).length;
    const vacantKavlings = Math.max(
      0,
      totalKavlings - occupiedKavlings - reservedKavlings
    );
    const occupancyRate =
      totalKavlings > 0
        ? Math.min(100, Math.round((occupiedKavlings / totalKavlings) * 100))
        : 0;

    const pendingDbValidations = activeValidationsList.filter(
      (v) => v.status === "PENDING"
    );

    const activeConflicts = pendingDbValidations.map((v) => {
      const payload = v.payload_json ?? {};
      const code = String(
        payload.sier_tenant_code ??
          payload.proposed_tenant_code ??
          payload.sier_kavling_code ??
          v.id
      );
      const name = String(
        payload.legal_name ??
          payload.proposed_tenant_name ??
          payload.local_code ??
          "Entitas Validasi"
      );
      return {
        canonicalKey: v.id,
        sierTenantCode: code,
        namaTenant: name,
        detail: v.conflict_detail ?? v.conflict_type,
        divisions: v.source_division,
        peers: [],
      };
    });

    const pendingConflicts = activeConflicts.length;
    const pendingNormalizations = stagingRows.filter(
      (r) => !r.isNormalized
    ).length;

    // Division compliance based on real tenants' code_mappings and pending gates
    const divisions: Array<{ key: Division; label: string }> = [
      { key: "BISNIS", label: "Divisi Bisnis" },
      { key: "ASET", label: "Divisi Aset" },
      { key: "UTILITAS", label: "Divisi Utilitas" },
    ];

    const divisionCompliance = divisions.map((d) => {
      const totalCount = Math.max(onlyActiveTenants.length, 1);
      const mappedCount = onlyActiveTenants.filter((t) =>
        (t.code_mappings ?? []).some((m) => m.division === d.key)
      ).length;
      const pendingPenalty = pendingDbValidations.filter(
        (v) => v.source_division === d.key
      ).length;
      const rawScore =
        onlyActiveTenants.length === 0
          ? 0
          : Math.round(
              (Math.max(0, mappedCount - pendingPenalty * 0.5) / totalCount) *
                100
            );
      return {
        division: d.label,
        divisionKey: d.key,
        score: Math.min(100, Math.max(0, rawScore)),
        validCount: mappedCount,
        totalCount: onlyActiveTenants.length,
        target: 80,
      };
    });

    const avgDivScore =
      onlyActiveTenants.length === 0
        ? 0
        : divisionCompliance.reduce((acc, d) => acc + d.score, 0) /
          divisionCompliance.length;
    const dataHealthScore = Math.round(avgDivScore * 10) / 10;

    return {
      totalActiveTenants: activeTenants,
      totalTenants: onlyActiveTenants.length,
      totalKavlings,
      occupiedKavlings,
      reservedKavlings,
      vacantKavlings,
      occupancyRate,
      dataHealthScore,
      pendingConflicts,
      pendingNormalizations,
      divisionCompliance,
      activeConflicts,
    };
  }, [activeTenantsList, activeLocationsList, activeValidationsList, stagingRows]);

  return (
    <DataContext.Provider
      value={{
        tenants: activeTenantsList,
        locations: activeLocationsList,
        utilities: activeUtilitiesList,
        auditLogs: activeAuditLogsList,
        validations: activeValidationsList,
        users: activeUsersList,
        kamusRules,
        stagingRows,
        loading,
        error: activeError,
        dashboardStats,
        refreshAll,
        setStagingRows,
        toggleKamusRuleLocal,
        addKamusRuleLocal,
        addTenant,
        editTenant,
        addLocation,
        editLocation,
        addUtility,
        editUtility,
        commitStagingToMaster,
        reviewValidationGate,
        resolveMultiTenantConflict,
        bulkApproveValidationGates,
        addUserAccount,
        performPicHandover,
        toggleUserStatus,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error("useData must be used within a DataProvider");
  }
  return ctx;
}
