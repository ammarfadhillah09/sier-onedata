import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import type { ApiResponse, LoginRequest, Role, UserDTO } from "@/types/api";

export async function POST(req: NextRequest) {
  let body: Partial<LoginRequest> = {};

  try {
    body = (await req.json()) as Partial<LoginRequest>;
  } catch {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: { code: "BAD_REQUEST", message: "Format JSON tidak valid." },
      },
      { status: 400 }
    );
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!email || !password) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Email korporat PIC dan kata sandi wajib diisi.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { email },
    });

    if (!dbUser || !dbUser.is_active) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Kredensial tidak valid atau akun telah dinonaktifkan.",
          },
        },
        { status: 401 }
      );
    }

    const isMatch = await bcrypt.compare(password, dbUser.password_hash);
    if (!isMatch) {
      return NextResponse.json<ApiResponse<null>>(
        {
          success: false,
          data: null,
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Kredensial tidak valid atau akun telah dinonaktifkan.",
          },
        },
        { status: 401 }
      );
    }

    const userDto: UserDTO = {
      id: dbUser.id,
      email: dbUser.email,
      full_name: dbUser.full_name,
      role: dbUser.role as Role,
      is_active: dbUser.is_active,
      created_at: dbUser.created_at.toISOString(),
      updated_at: dbUser.updated_at.toISOString(),
    };

    const token = await signSessionToken({
      sub: userDto.id,
      email: userDto.email,
      full_name: userDto.full_name,
      role: userDto.role,
    });

    const res = NextResponse.json<ApiResponse<UserDTO>>(
      {
        success: true,
        data: userDto,
        error: null,
      },
      { status: 200 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (err) {
    return NextResponse.json<ApiResponse<null>>(
      {
        success: false,
        data: null,
        error: {
          code: "DATABASE_UNAVAILABLE",
          message:
            err instanceof Error
              ? `Koneksi database PostgreSQL gagal: ${err.message}`
              : "Gagal terhubung ke database PostgreSQL.",
        },
      },
      { status: 503 }
    );
  }
}
