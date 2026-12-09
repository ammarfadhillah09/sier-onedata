import { NextResponse } from "next/server";
import type { ApiError, ApiMeta, ApiResponse } from "@/types/api";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Returns a standardized portal JSON success response matching ApiResponse<T>.
 */
export function jsonSuccess<T>(
  data: T,
  meta?: ApiMeta,
  status = 200
): NextResponse<ApiResponse<T>> {
  const body: ApiResponse<T> = {
    success: true,
    data,
    ...(meta ? { meta } : {}),
    error: null,
  };

  return NextResponse.json(body, { status });
}

/**
 * Returns a standardized portal JSON error response matching ApiResponse<null>.
 */
export function jsonError(
  code: string,
  message: string,
  status: number,
  details?: unknown
): NextResponse<ApiResponse<null>> {
  const error: ApiError = {
    code,
    message,
    ...(details !== undefined ? { details } : {}),
  };

  return NextResponse.json(
    {
      success: false,
      data: null,
      error,
    },
    { status }
  );
}

/**
 * Returns a REST API Gateway v1 error response aligned with the proposal contract.
 */
export function gatewayError(
  code: string,
  message: string,
  status: number
): NextResponse {
  return NextResponse.json(
    {
      status: "error",
      code,
      message,
    },
    { status }
  );
}

export interface OptionalPaginationParams {
  enabled: boolean;
  page: number;
  limit: number;
  skip: number;
}

/**
 * Parses optional `page` and `limit` query params.
 * When neither is supplied, `enabled` is false so callers preserve unpaginated behavior.
 */
export function parseOptionalPagination(
  searchParams: URLSearchParams
):
  | { ok: true; value: OptionalPaginationParams }
  | { ok: false; response: NextResponse<ApiResponse<null>> } {
  const rawPage = searchParams.get("page");
  const rawLimit = searchParams.get("limit");
  const enabled =
    (rawPage !== null && rawPage.trim() !== "") ||
    (rawLimit !== null && rawLimit.trim() !== "");

  if (!enabled) {
    return {
      ok: true,
      value: { enabled: false, page: DEFAULT_PAGE, limit: DEFAULT_LIMIT, skip: 0 },
    };
  }

  let page = DEFAULT_PAGE;
  if (rawPage !== null && rawPage.trim() !== "") {
    const parsedPage = Number(rawPage);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      return {
        ok: false,
        response: jsonError(
          "INVALID_QUERY_PARAM",
          "Parameter 'page' harus berupa bilangan bulat positif.",
          400
        ),
      };
    }
    page = parsedPage;
  }

  let limit = DEFAULT_LIMIT;
  if (rawLimit !== null && rawLimit.trim() !== "") {
    const parsedLimit = Number(rawLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LIMIT) {
      return {
        ok: false,
        response: jsonError(
          "INVALID_QUERY_PARAM",
          `Parameter 'limit' harus berupa bilangan bulat antara 1 dan ${MAX_LIMIT}.`,
          400
        ),
      };
    }
    limit = parsedLimit;
  }

  return {
    ok: true,
    value: {
      enabled: true,
      page,
      limit,
      skip: (page - 1) * limit,
    },
  };
}

/**
 * Builds pagination metadata matching ApiMeta.
 */
export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number
): ApiMeta {
  return {
    page,
    limit,
    total,
    total_pages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

/**
 * Validates an optional enum query parameter (case-insensitive).
 */
export function parseEnumParam<T extends string>(
  rawValue: string | null,
  allowedValues: readonly T[],
  paramName: string
): { ok: true; value: T | undefined } | { ok: false; response: NextResponse<ApiResponse<null>> } {
  if (rawValue === null || rawValue.trim() === "") {
    return { ok: true, value: undefined };
  }

  const normalized = rawValue.trim().toUpperCase() as T;
  if (!allowedValues.includes(normalized)) {
    return {
      ok: false,
      response: jsonError(
        "INVALID_QUERY_PARAM",
        `Nilai '${paramName}' tidak valid. Pilihan: ${allowedValues.join(", ")}.`,
        400
      ),
    };
  }

  return { ok: true, value: normalized };
}

/**
 * Extracts a trimmed search string from `search` or `q` query params.
 */
export function parseSearchParam(searchParams: URLSearchParams): string | undefined {
  const value = searchParams.get("search") ?? searchParams.get("q");
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
