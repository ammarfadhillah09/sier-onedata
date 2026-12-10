import { Division, Prisma } from "@prisma/client";

/**
 * Upserts a division local code mapping (`code_mappings`) for a tenant inside an active transaction.
 */
export async function upsertDivisionCodeMapping(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    division: Division;
    localCode?: string | null;
    aliasName?: string;
  }
): Promise<string | null> {
  const code = (params.localCode ?? "").trim().toUpperCase();
  if (!code) {
    return null;
  }

  const tenant = await tx.tenant.findUnique({
    where: { id: params.tenantId },
    select: { id: true, legal_name: true },
  });

  if (!tenant) {
    throw new Error("Tenant tidak ditemukan untuk pemetaan kode lokal.");
  }

  const existingByCode = await tx.codeMapping.findUnique({
    where: {
      division_local_code: {
        division: params.division,
        local_code: code,
      },
    },
  });

  if (existingByCode && existingByCode.tenant_id !== params.tenantId) {
    throw new Error(
      `Kode lokal ${code} pada divisi ${params.division} sudah digunakan oleh tenant lain.`
    );
  }

  const existingForTenant = await tx.codeMapping.findFirst({
    where: {
      tenant_id: params.tenantId,
      division: params.division,
    },
  });

  const resolvedAlias = params.aliasName?.trim() || tenant.legal_name;

  if (existingForTenant) {
    await tx.codeMapping.update({
      where: { id: existingForTenant.id },
      data: {
        local_code: code,
        local_name_alias: resolvedAlias,
      },
    });
  } else {
    await tx.codeMapping.create({
      data: {
        tenant_id: params.tenantId,
        division: params.division,
        local_code: code,
        local_name_alias: resolvedAlias,
      },
    });
  }

  return code;
}
