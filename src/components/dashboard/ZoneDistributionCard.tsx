"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Layers, MapPin } from "lucide-react";
import type { LocationDTO } from "@/types/api";

interface ZoneDistributionCardProps {
  locations: LocationDTO[];
  loading: boolean;
}

export function ZoneDistributionCard({
  locations,
  loading,
}: ZoneDistributionCardProps) {
  const zoneDistribution = useMemo(() => {
    const grouped = new Map<
      string,
      {
        zoneName: string;
        totalKavlings: number;
        occupiedCount: number;
        reservedCount: number;
        vacantCount: number;
        totalAreaSqm: number;
      }
    >();

    let totalAreaAllSqm = 0;
    let totalVacantAll = 0;

    for (const loc of locations) {
      if (loc.is_active === false) continue;
      const rawZone = loc.zone_block?.trim() ?? "";
      const zoneName =
        !rawZone || rawZone === "-" ? "Zona Belum Diisi" : rawZone;
      const area =
        typeof loc.area_sqm === "number" &&
        Number.isFinite(loc.area_sqm) &&
        loc.area_sqm > 0
          ? loc.area_sqm
          : 0;

      totalAreaAllSqm += area;
      if (loc.occupancy_status === "VACANT") {
        totalVacantAll += 1;
      }

      const existing = grouped.get(zoneName) ?? {
        zoneName,
        totalKavlings: 0,
        occupiedCount: 0,
        reservedCount: 0,
        vacantCount: 0,
        totalAreaSqm: 0,
      };

      existing.totalKavlings += 1;
      existing.totalAreaSqm += area;
      if (loc.occupancy_status === "OCCUPIED") {
        existing.occupiedCount += 1;
      } else if (loc.occupancy_status === "RESERVED") {
        existing.reservedCount += 1;
      } else {
        existing.vacantCount += 1;
      }

      grouped.set(zoneName, existing);
    }

    const zones = Array.from(grouped.values())
      .map((z) => ({
        ...z,
        occupancyPct:
          z.totalKavlings > 0
            ? Math.round((z.occupiedCount / z.totalKavlings) * 100)
            : 0,
      }))
      .sort(
        (a, b) =>
          b.totalKavlings - a.totalKavlings ||
          b.totalAreaSqm - a.totalAreaSqm ||
          a.zoneName.localeCompare(b.zoneName, "id-ID")
      );

    return {
      zones,
      totalAreaAllSqm,
      totalVacantAll,
    };
  }, [locations]);

  return (
    <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between gap-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F3D75]">
              Sebaran Kavling per Zona Kawasan
            </h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Distribusi hunian dan luas lahan kavling per blok kawasan
            </p>
          </div>
          <span className="h-9 w-9 rounded-xl bg-slate-50 border border-slate-200 text-[#0F3D75] flex items-center justify-center shrink-0">
            <Layers className="h-4 w-4" />
          </span>
        </div>

        {loading && locations.length === 0 ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
            Memuat data sebaran zona kavling...
          </div>
        ) : zoneDistribution.zones.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-9 text-center">
            <MapPin className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="mt-2.5 text-sm font-semibold text-slate-800">
              Belum Ada Data Lokasi Kavling
            </p>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Tambahkan data kavling pada modul Master Data untuk melihat
              distribusi okupansi per zona kawasan.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3.5 max-h-64 overflow-y-auto pr-1">
            {zoneDistribution.zones.map((zone) => (
              <div
                key={zone.zoneName}
                className="rounded-xl border border-slate-200/90 bg-slate-50/60 px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {zone.zoneName}
                  </span>
                  <span className="shrink-0 inline-flex items-center rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-[#0F3D75] tabular-nums">
                    {zone.occupiedCount} / {zone.totalKavlings} Terisi (
                    {zone.occupancyPct}%)
                  </span>
                </div>

                <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0F3D75] transition-all duration-300"
                    style={{ width: `${zone.occupancyPct}%` }}
                  />
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                  <span>
                    {zone.vacantCount} Kosong
                    {zone.reservedCount > 0
                      ? ` • ${zone.reservedCount} Dipesan`
                      : ""}
                  </span>
                  <span className="font-medium text-slate-700">
                    {zone.totalAreaSqm > 0
                      ? `Luas ${zone.totalAreaSqm.toLocaleString("id-ID")} m²`
                      : "Luas belum diisi"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Aggregate Footer Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="text-slate-700 tabular-nums">
          <span>
            Total Lahan:{" "}
            <strong className="text-slate-900">
              {zoneDistribution.totalAreaAllSqm.toLocaleString("id-ID")} m²
            </strong>
          </span>
          <span className="mx-2 text-slate-300">&bull;</span>
          <span>
            Siap Huni:{" "}
            <strong className="text-emerald-700">
              {zoneDistribution.totalVacantAll} Kosong
            </strong>
          </span>
        </div>
        <Link
          href="/master-data"
          className="inline-flex items-center gap-1 font-semibold text-[#0F3D75] hover:underline shrink-0"
        >
          <span>Lihat Master Lokasi</span>
          <span aria-hidden="true">&rarr;</span>
        </Link>
      </div>
    </div>
  );
}
