import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import type { ApiResponse, UserDTO } from "@/types/api";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  return NextResponse.json<ApiResponse<UserDTO>>({
    success: true,
    data: auth.user,
    error: null,
  });
}
