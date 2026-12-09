"use client";

import React from "react";
import { AuthProvider } from "@/context/AuthContext";
import { DataProvider } from "@/context/DataContext";
import { BreadcrumbProvider } from "@/context/BreadcrumbContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DataProvider>
        <BreadcrumbProvider>{children}</BreadcrumbProvider>
      </DataProvider>
    </AuthProvider>
  );
}
