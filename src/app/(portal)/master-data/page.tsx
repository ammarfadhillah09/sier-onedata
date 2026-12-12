"use client";

import React, { Suspense } from "react";
import { BisnisMasterDataView } from "@/components/bisnis/BisnisMasterDataView";

export default function MasterDataPage() {
  return (
    <Suspense fallback={null}>
      <BisnisMasterDataView />
    </Suspense>
  );
}
