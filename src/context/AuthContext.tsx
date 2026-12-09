"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ApiResponse, UserDTO } from "@/types/api";

interface AuthContextValue {
  user: UserDTO | null;
  isReady: boolean;
  loginWithCredentials: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; user?: UserDTO }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [isReady, setIsReady] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) {
        setUser(null);
        return;
      }
      const json = (await res.json()) as ApiResponse<UserDTO>;
      setUser(json.success && json.data ? json.data : null);
    } catch {
      setUser(null);
    } finally {
      setIsReady(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setUser(null);
          return;
        }
        const json = (await res.json()) as ApiResponse<UserDTO>;
        if (active) {
          setUser(json.success && json.data ? json.data : null);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        });

        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
          return {
            ok: false,
            error: `Server mengembalikan respons tidak valid (HTTP ${res.status}).`,
          };
        }

        const json = (await res.json()) as ApiResponse<UserDTO>;
        if (!res.ok || !json.success || !json.data) {
          return {
            ok: false,
            error:
              json.error?.message ||
              "Kredensial tidak valid atau gagal masuk ke sistem.",
          };
        }

        setUser(json.data);
        return { ok: true, user: json.data };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? `Gagal menghubungi server autentikasi: ${err.message}`
              : "Gagal menghubungi server autentikasi.",
        };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isReady,
        loginWithCredentials,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
