import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import type { ApiResponse } from "@/types/api";

export async function POST() {
  const res = NextResponse.json<ApiResponse<null>>({
    success: true,
    data: null,
    error: null,
  });

  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return res;
}
