"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BisnisAppShell } from "@/components/bisnis/BisnisAppShell";
import { useAuth } from "@/context/AuthContext";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isReady } = useAuth();

  useEffect(() => {
    if (isReady && !user) {
      router.replace("/login");
    }
  }, [isReady, user, router]);

  if (!isReady || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3 text-[#334155]">
          <div className="h-8 w-8 rounded-full border-2 border-[#0F3D68] border-t-transparent animate-spin" />
          <p className="text-[13px] font-medium text-[#64748B]">
            Memverifikasi sesi terotorisasi SIER-OneData...
          </p>
        </div>
      </div>
    );
  }

  return <BisnisAppShell user={user}>{children}</BisnisAppShell>;
}
