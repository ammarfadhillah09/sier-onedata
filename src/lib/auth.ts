import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify, SignJWT } from "jose";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { generateAuditHmac, generateNextAuditId } from "@/lib/audit";
import type { ApiResponse, Role, UserDTO } from "@/types/api";

export const SESSION_COOKIE_NAME = "sier_session";
export const ACTIVATION_TOKEN_TTL_HOURS = 24;

/**
 * Hashes a raw activation token with SHA-256 before storing or querying in PostgreSQL.
 */
export function hashActivationToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Generates a single-use activation token pair and expiration timestamp.
 */
export function generateActivationToken(
  ttlHours = ACTIVATION_TOKEN_TTL_HOURS
): { rawToken: string; tokenHash: string; expiresAt: Date } {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashActivationToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  return { rawToken, tokenHash, expiresAt };
}

/**
 * Generates a high-entropy unguessable placeholder password when no temporary password is provided.
 */
export function generateRandomPlaceholderPassword(): string {
  return randomBytes(32).toString("hex");
}

export interface SessionJwtPayload {
  sub: string;
  email: string;
  full_name: string;
  role: Role;
}

export function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is not configured.");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  payload: SessionJwtPayload
): Promise<string> {
  return new SignJWT({
    sub: payload.sub,
    email: payload.email,
    full_name: payload.full_name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.email || !payload.role) {
      return null;
    }
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      full_name: String(payload.full_name ?? ""),
      role: payload.role as Role,
    };
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(
  req: NextRequest
): Promise<UserDTO | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const claims = await verifySessionToken(token);
  if (!claims) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: claims.sub },
  });

  if (!dbUser || !dbUser.is_active) {
    return null;
  }

  return {
    id: dbUser.id,
    email: dbUser.email,
    full_name: dbUser.full_name,
    role: dbUser.role as Role,
    is_active: dbUser.is_active,
    created_at: dbUser.created_at.toISOString(),
    updated_at: dbUser.updated_at.toISOString(),
  };
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: Role[]
): Promise<
  { user: UserDTO; errorResponse?: never } | { user?: never; errorResponse: NextResponse<ApiResponse<null>> }
> {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return {
        errorResponse: NextResponse.json<ApiResponse<null>>(
          {
            success: false,
            data: null,
            error: {
              code: "UNAUTHORIZED",
              message: "Sesi autentikasi tidak valid atau telah berakhir.",
            },
          },
          { status: 401 }
        ),
      };
    }

    if (allowedRoles && !allowedRoles.includes(user.role)) {
      return {
        errorResponse: NextResponse.json<ApiResponse<null>>(
          {
            success: false,
            data: null,
            error: {
              code: "FORBIDDEN",
              message: `Akses ditolak. Fitur ini hanya diizinkan untuk role: ${allowedRoles.join(", ")}.`,
            },
          },
          { status: 403 }
        ),
      };
    }

    return { user };
  } catch (err) {
    return {
      errorResponse: NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "DATABASE_UNAVAILABLE",
            message:
              err instanceof Error
                ? `Gagal memverifikasi sesi database: ${err.message}`
                : "Layanan database tidak tersedia.",
          },
        },
        { status: 503 }
      ),
    };
  }
}

export function verifyGatewayApiKey(
  req: NextRequest
): NextResponse<ApiResponse<null>> | null {
  const providedKey = req.headers.get("x-api-key") ?? "";
  const configuredKey = process.env.REST_API_KEY;

  if (!providedKey || !configuredKey) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UNAUTHORIZED_API_KEY",
          message:
            "Header X-API-Key tidak valid atau tidak sesuai dengan konfigurasi REST_API_KEY.",
        },
      },
      { status: 401 }
    );
  }

  const providedBuf = Buffer.from(providedKey, "utf8");
  const configuredBuf = Buffer.from(configuredKey, "utf8");
  if (
    providedBuf.length !== configuredBuf.length ||
    !timingSafeEqual(providedBuf, configuredBuf)
  ) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "UNAUTHORIZED_API_KEY",
          message:
            "Header X-API-Key tidak valid atau tidak sesuai dengan konfigurasi REST_API_KEY.",
        },
      },
      { status: 401 }
    );
  }

  return null;
}

export async function writeAuditLog(
  tx: Prisma.TransactionClient,
  params: {
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    before_json: Record<string, unknown> | null;
    after_json: Record<string, unknown> | null;
  }
) {
  const hmacHash = generateAuditHmac({
    actor_id: params.actor_id,
    action: params.action,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    before_json: params.before_json,
    after_json: params.after_json,
  });

  const payloadData = {
    actor_id: params.actor_id,
    action: params.action,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    before_json:
      params.before_json === null
        ? Prisma.DbNull
        : (params.before_json as Prisma.InputJsonObject),
    after_json:
      params.after_json === null
        ? Prisma.DbNull
        : (params.after_json as Prisma.InputJsonObject),
    hmac_hash: hmacHash,
  };

  const id = await generateNextAuditId(tx);

  try {
    return await tx.auditLog.create({
      data: {
        id,
        ...payloadData,
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const fallbackId = await generateNextAuditId(tx, {
        withCollisionSuffix: true,
      });
      return tx.auditLog.create({
        data: {
          id: fallbackId,
          ...payloadData,
        },
      });
    }
    throw err;
  }
}
