"use client";

import React from "react";
import { BisnisDashboardView } from "@/components/bisnis/BisnisDashboardView";
import { AsetDashboardView } from "@/components/dashboard/AsetDashboardView";
import { ItDashboardView } from "@/components/dashboard/ItDashboardView";
import { SekretariatDashboardView } from "@/components/dashboard/SekretariatDashboardView";
import { UtilitasDashboardView } from "@/components/dashboard/UtilitasDashboardView";
import { useAuth } from "@/context/AuthContext";

export default function DashboardPage() {
  const { user } = useAuth();

  if (!user) return null;

  switch (user.role) {
    case "BISNIS":
      return <BisnisDashboardView />;
    case "UTILITAS":
      return <UtilitasDashboardView />;
    case "ASET":
      return <AsetDashboardView />;
    case "IT_ADMIN":
      return <ItDashboardView />;
    case "SEKRETARIAT":
      return <SekretariatDashboardView />;
    default:
      return null;
  }
}
