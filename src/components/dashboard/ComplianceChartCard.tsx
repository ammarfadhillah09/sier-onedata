"use client";

import React, { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DivisionComplianceMetric } from "@/types/frontend";

const emptySubscribe = () => () => {};

function renderComplianceBarLabel(props: {
  x?: string | number;
  y?: string | number;
  width?: string | number;
  height?: string | number;
  value?: string | number | boolean | null;
}) {
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  const numericVal = Number(props.value ?? 0);
  const labelText = `${numericVal}%`;

  // Place label inside the bar when wide enough so values near 70-79%
  // never collide with the vertical dashed Target 80% reference line.
  const placeInside = numericVal >= 18 && width >= 44;
  const textX = placeInside ? x + width - 10 : x + Math.max(width, 0) + 8;
  const textY = y + height / 2;

  return (
    <text
      x={textX}
      y={textY}
      dy={4}
      textAnchor={placeInside ? "end" : "start"}
      fill={placeInside ? "#FFFFFF" : "#0F172A"}
      fontSize={12.5}
      fontWeight={700}
    >
      {labelText}
    </text>
  );
}

interface ComplianceChartCardProps {
  divisionCompliance: DivisionComplianceMetric[];
  className?: string;
}

export function ComplianceChartCard({
  divisionCompliance,
  className = "lg:col-span-7",
}: ComplianceChartCardProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  return (
    <div
      className={`${className} min-w-0 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4 min-w-0">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#0F172A]">
            Skor Kepatuhan Standar Data per Divisi
          </h2>
          <p className="mt-0.5 text-[12px] text-[#64748B] leading-relaxed">
            Kepatuhan pemetaan ID Induk, awalan badan usaha PT, dan kode kavling
            baku terhadap ambang target 80%
          </p>
        </div>
        <span className="inline-flex items-center rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C] self-start shrink-0 whitespace-nowrap">
          Ambang Target: 80%
        </span>
      </div>

      <div className="h-72 w-full min-w-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={divisionCompliance}
              margin={{ top: 24, right: 28, left: 4, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E2E8F0"
                horizontal={false}
              />
              <XAxis
                type="number"
                domain={[0, 100]}
                ticks={[0, 20, 40, 60, 80, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fill: "#475569", fontSize: 12 }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="division"
                width={114}
                tick={{ fill: "#0F172A", fontSize: 13, fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value) => [`${value}%`, "Skor Kepatuhan"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #E2E8F0",
                  fontSize: "13px",
                }}
              />
              <ReferenceLine
                x={80}
                stroke="#DC2626"
                strokeDasharray="5 5"
                strokeWidth={2}
                label={{
                  value: "Target 80%",
                  position: "top",
                  fill: "#DC2626",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              />
              <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={30}>
                {divisionCompliance.map((entry) => (
                  <Cell
                    key={entry.divisionKey}
                    fill={entry.score >= 80 ? "#0F3D68" : "#B45309"}
                  />
                ))}
                <LabelList
                  dataKey="score"
                  content={renderComplianceBarLabel}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-slate-50 rounded-xl text-sm text-slate-600">
            Memuat grafik kepatuhan...
          </div>
        )}
      </div>
    </div>
  );
}
