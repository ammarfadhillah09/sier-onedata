import type { ConflictType, Role } from "@/types/api";
import type { RoleMeta } from "@/types/frontend";

export const ALL_ROLES: Role[] = [
  "BISNIS",
  "ASET",
  "UTILITAS",
  "IT_ADMIN",
  "SEKRETARIAT",
];

export const ROLE_META: Record<Role, RoleMeta> = {
  BISNIS: {
    role: "BISNIS",
    label: "Divisi Bisnis",
    shortLabel: "Bisnis",
    description: "Pemilik data Master Tenant & pemetaan kode lokal T-xx",
    ownership: "CRUD Master Tenant • Read-Only Lokasi & Utilitas",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    defaultRoute: "/dashboard",
  },
  ASET: {
    role: "ASET",
    label: "Divisi Aset",
    shortLabel: "Aset",
    description: "Pemilik data Master Lokasi/Kavling & kode lokal AST-xx",
    ownership: "CRUD Master Lokasi • Read-Only Tenant & Utilitas",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    defaultRoute: "/dashboard",
  },
  UTILITAS: {
    role: "UTILITAS",
    label: "Divisi Utilitas",
    shortLabel: "Utilitas",
    description: "Pemilik data Master Utilitas (Air, Listrik, IPAL) & UT-xx",
    ownership: "CRUD Master Utilitas • Read-Only Tenant & Lokasi",
    badgeClass: "bg-cyan-50 text-cyan-700 border-cyan-200",
    defaultRoute: "/dashboard",
  },
  IT_ADMIN: {
    role: "IT_ADMIN",
    label: "Divisi IT",
    shortLabel: "Divisi IT",
    description: "Tata kelola Kamus Data, akun PIC & REST API Gateway",
    ownership: "Akses penuh /tata-kelola • Tanpa ubah data operasional",
    badgeClass: "bg-slate-800 text-white border-slate-700",
    defaultRoute: "/tata-kelola",
  },
  SEKRETARIAT: {
    role: "SEKRETARIAT",
    label: "Sekretariat",
    shortLabel: "Sekretariat",
    description: "Pemantau eksekutif, audit log permanen & ekspor laporan",
    ownership: "Read-Only Data Induk • Akses penuh Dashboard & Audit Log",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    defaultRoute: "/dashboard",
  },
};

export function canEditTenant(role?: Role | null): boolean {
  return role === "BISNIS";
}

export function canEditLocation(role?: Role | null): boolean {
  return role === "ASET";
}

export function canEditUtility(role?: Role | null): boolean {
  return role === "UTILITAS";
}

export function canAccessGovernance(role?: Role | null): boolean {
  return role === "IT_ADMIN";
}

export function canAccessValidationGate(role?: Role | null): boolean {
  return (
    role === "BISNIS" ||
    role === "ASET" ||
    role === "UTILITAS" ||
    role === "IT_ADMIN"
  );
}

export function canAccessRoute(href: string, role?: Role | null): boolean {
  if (href === "/tata-kelola" || href.startsWith("/tata-kelola/")) {
    return canAccessGovernance(role);
  }
  if (href === "/validation-gate" || href.startsWith("/validation-gate/")) {
    return canAccessValidationGate(role);
  }
  return Boolean(role);
}

export function canCommitValidation(role?: Role | null): boolean {
  return role === "BISNIS" || role === "ASET" || role === "UTILITAS";
}

export function canExportReports(role?: Role | null): boolean {
  return (
    role === "SEKRETARIAT" ||
    role === "IT_ADMIN" ||
    role === "BISNIS" ||
    role === "ASET" ||
    role === "UTILITAS"
  );
}

export function getRoleLabel(role?: Role | null): string {
  if (!role) return "Tidak Dikenal";
  return ROLE_META[role]?.label ?? role;
}

export function getValidationAuthorityRole(
  conflictType: ConflictType,
  payload?: Record<string, unknown> | null,
  sourceDivision?: Role
): Role {
  if (
    conflictType === "MULTI_TENANT_KAVLING" ||
    conflictType === "DOUBLE_KAVLING" ||
    conflictType === "DUPLICATE_ENTRY"
  ) {
    return "ASET";
  }
  if (
    conflictType === "DUPLICATE_TENANT" ||
    conflictType === "FORMAT_MISMATCH"
  ) {
    return "BISNIS";
  }
  if (
    (payload && (payload.meter_number || payload.utility_type)) ||
    sourceDivision === "UTILITAS"
  ) {
    return "UTILITAS";
  }
  return "BISNIS";
}

export function canExecuteValidationGate(
  userRole: Role | null | undefined,
  conflictType: ConflictType,
  payload?: Record<string, unknown> | null,
  sourceDivision?: Role
): boolean {
  return (
    Boolean(userRole) &&
    userRole === getValidationAuthorityRole(conflictType, payload, sourceDivision)
  );
}
