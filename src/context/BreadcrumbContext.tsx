"use client";

import React, { createContext, useCallback, useContext, useState } from "react";

interface BreadcrumbContextValue {
  customTrail: string[] | null;
  setBreadcrumbTrail: (trail: string[] | null) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextValue | undefined>(
  undefined
);

export function BreadcrumbProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [customTrail, setCustomTrail] = useState<string[] | null>(null);

  const setBreadcrumbTrail = useCallback((trail: string[] | null) => {
    setCustomTrail(trail);
  }, []);

  return (
    <BreadcrumbContext.Provider value={{ customTrail, setBreadcrumbTrail }}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

export function useBreadcrumb(): BreadcrumbContextValue {
  const ctx = useContext(BreadcrumbContext);
  if (!ctx) {
    throw new Error("useBreadcrumb must be used within a BreadcrumbProvider");
  }
  return ctx;
}
