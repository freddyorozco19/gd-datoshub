"use client";

import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  RefreshCw, Search, Download, ChevronUp, ChevronDown,
  Users, AlertCircle,
  ChevronLeft, ChevronRight,
  ChevronsLeft, ChevronsRight, X,
  Sparkles, Calendar,
  Trophy, Maximize2, Briefcase, ClipboardList,
  Paperclip,
} from "lucide-react";
import type { Lead } from "@/lib/odoo/types";
import Topbar from "@/components/layout/Topbar";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import FilterSelect from "./FilterSelect";
import DateRangeSlider from "./DateRangeSlider";
import FitRow from "./FitRow";
import PresalesView from "./PresalesView";
import LeadDetailModal from "./LeadDetailModal";
import { uniqueEtapaActual } from "./etapaOrder";
import InfoTip, { type InfoContent } from "@/components/ui/InfoTip";
import UpdatedAgo from "@/components/ui/UpdatedAgo";

/* ── helpers ─────────────────────────────────────────────────────────── */

const COP = (v: number) =>
  v ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(v) : "—";

const unique = (arr: string[]) =>
  ["ALL", ...Array.from(new Set(arr.filter(Boolean))).sort()];

const fmtDate = (s: string) => (s ? s.substring(0, 10) : "—");

// Odoo entrega create_date en UTC sin sufijo de zona ("YYYY-MM-DD HH:MM:SS"); se interpreta como
// UTC explícito y se muestra en hora local del navegador, igual que el resto de la app.
const fmtStamp = (utc: string) => {
  const d = new Date(utc.replace(" ", "T") + "Z");
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// versión corta para listas estrechas: "04/12/26 08:32" y "$ 1.800 M" (el monto exacto va en el tooltip)
const fmtStampShort = (utc: string) => {
  const d = new Date(utc.replace(" ", "T") + "Z");
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const COPShort = (v: number) => (v >= 1e6 ? `$ ${Math.round(v / 1e6).toLocaleString("es-CO")} M` : COP(v));

const WON_STYLE: Record<string, string> = {
  Ganado:     "bg-emerald-500/10 text-emerald-400",
  Perdido:    "bg-rose-500/10 text-rose-400",
  Pendiente:  "bg-blue-500/10 text-blue-400",
};

const ETAPA_STYLE: Record<string, string> = {
  "Nuevo":               "bg-white/[0.06] text-slate-400",
  "En proceso":          "bg-sky-500/10 text-sky-400",
  "Propuesta enviada":   "bg-violet-500/10 text-violet-400",
  "Negociación":         "bg-amber-500/10 text-amber-400",
  "Ganado":              "bg-emerald-500/10 text-emerald-400",
  "Perdido":             "bg-rose-500/10 text-rose-400",
};

/* ── alias de visualización para nombres de línea ───────────────────── */
const lineaLabel = (l: string): string => {
  if (l.toUpperCase().startsWith("DATOS Y SISTEMAS")) return "DATOS";
  return l;
};

/* ── paleta de colores para líneas ──────────────────────────────────── */
const LINE_PALETTE = [
  { bar: "bg-blue-500",    badge: "bg-blue-500/10 text-blue-400",    text: "text-blue-400",    glow: "shadow-[0_0_12px_-2px_rgba(59,130,246,0.6)]"  },
  { bar: "bg-violet-500",  badge: "bg-violet-500/10 text-violet-400",text: "text-violet-400",  glow: "shadow-[0_0_12px_-2px_rgba(139,92,246,0.6)]"  },
  { bar: "bg-emerald-500", badge: "bg-emerald-500/10 text-emerald-400",text: "text-emerald-400",glow: "shadow-[0_0_12px_-2px_rgba(16,185,129,0.6)]"  },
  { bar: "bg-amber-500",   badge: "bg-amber-500/10 text-amber-400",  text: "text-amber-400",   glow: "shadow-[0_0_12px_-2px_rgba(245,158,11,0.6)]"  },
  { bar: "bg-rose-500",    badge: "bg-rose-500/10 text-rose-400",    text: "text-rose-400",    glow: "shadow-[0_0_12px_-2px_rgba(244,63,94,0.6)]"   },
  { bar: "bg-cyan-500",    badge: "bg-cyan-500/10 text-cyan-400",    text: "text-cyan-400",    glow: "shadow-[0_0_12px_-2px_rgba(6,182,212,0.6)]"   },
  { bar: "bg-orange-500",  badge: "bg-orange-500/10 text-orange-400",text: "text-orange-400",  glow: "shadow-[0_0_12px_-2px_rgba(249,115,22,0.6)]"  },
  { bar: "bg-indigo-500",  badge: "bg-indigo-500/10 text-indigo-400",text: "text-indigo-400",  glow: "shadow-[0_0_12px_-2px_rgba(99,102,241,0.6)]"  },
];

/* ── skeleton de tabla ────────────────────────────────────────────────── */
function TableSkeleton() {
  return (
    <div className="flex-1 min-w-0 bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.05] bg-black/20 backdrop-blur-md">
        <div className="h-3 w-44 bg-white/[0.08] rounded animate-pulse" />
      </div>
      <div className="divide-y divide-white/[0.04]">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-3 py-3 animate-pulse">
            <div className="h-3 rounded bg-white/[0.08]" style={{ width: `${100 + (i % 4) * 35}px` }} />
            <div className="h-3 w-24 rounded bg-white/[0.06]" />
            <div className="h-3 w-20 rounded bg-white/[0.06]" />
            <div className="h-3 w-16 rounded bg-white/[0.06]" />
            <div className="h-3 w-12 rounded bg-white/[0.06]" />
            <div className="h-3 w-16 rounded bg-white/[0.06] ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* "Cómo se calcula" de los widgets de Business */
const BINFO: Record<string, InfoContent> = {
  actividad: { rule: "Mapa de calor de las últimas 13 semanas: cada cuadro es un día y su color, cuántos leads se crearon ese día (hora de Bogotá). Un clic abre los leads de ese día.", fields: ["create_date"] },
  asignadas: { rule: "Los 3 leads creados más recientemente, con filtro opcional por línea. Un clic abre el detalle del lead.", fields: ["create_date", "x_studio_linea"] },
  ganados: { rule: "Los 3 leads ganados más recientes (por fecha de cierre; si falta, por la última modificación). La fecha que se muestra es la del paso a Oferta Ganada en el historial de etapas.", fields: ["won_status", "date_closed", "stage_id (historial)"] },
  top: { rule: "Ranking de comerciales. Leads: todos los registrados. Ganados: solo los leads ganados. Ingresos: suma del ingreso esperado de los leads ganados (no de los registrados).", note: "GROW DATA va en COP y GD INTERNATIONAL en USD, y aquí se suman como si fueran la misma moneda.", fields: ["user_id", "won_status", "expected_revenue"] },
  dia: { rule: "Leads creados en la fecha elegida (hora de Bogotá), agrupados por línea. Usa las flechas o el calendario para cambiar de día.", fields: ["create_date", "x_studio_linea"] },
};

/* ── mapa de calor ───────────────────────────────────────────────────── */
function LeadHeatmap({ leads }: { leads: Lead[] }) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const { weeks, monthLabels } = useMemo(() => {
    const WEEKS = 13;
    const countByDay: Record<string, number> = {};
    leads.forEach((l) => {
      const day = l.fechaCreacion.substring(0, 10);
      countByDay[day] = (countByDay[day] || 0) + 1;
    });

    const today = new Date();
    today.setHours(today.getHours() - 5);
    const dow = today.getDay();
    const daysToMonday = dow === 0 ? 6 : dow - 1;
    const anchor = new Date(today);
    anchor.setDate(today.getDate() - daysToMonday - (WEEKS - 1) * 7);

    // 1ª pasada: contar por día solo dentro de la ventana visible
    const grid: { date: string; count: number }[][] = [];
    const mlabels: { weekIdx: number; label: string }[] = [];
    let lastMonth = -1;
    let maxCount  = 0;

    for (let w = 0; w < WEEKS; w++) {
      const week: { date: string; count: number }[] = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(anchor);
        dt.setDate(anchor.getDate() + w * 7 + d);
        const dateStr = dt.toISOString().substring(0, 10);
        const count   = countByDay[dateStr] || 0;
        if (count > maxCount) maxCount = count;
        if (d === 0 && dt.getMonth() !== lastMonth) {
          mlabels.push({ weekIdx: w, label: dt.toLocaleDateString("es-CO", { month: "short" }) });
          lastMonth = dt.getMonth();
        }
        week.push({ date: dateStr, count });
      }
      grid.push(week);
    }

    // 2ª pasada: intensidad por cuartiles respecto al máximo visible
    const levelFor = (count: number): number => {
      if (count === 0) return 0;
      const r = count / maxCount;
      if (r <= 0.25) return 1;
      if (r <= 0.5)  return 2;
      if (r <= 0.75) return 3;
      return 4;
    };
    const weeksArr = grid.map((week) =>
      week.map(({ date, count }) => ({ date, count, level: levelFor(count) }))
    );

    return { weeks: weeksArr, monthLabels: mlabels };
  }, [leads]);

  const COLORS = ["bg-white/[0.06]", "bg-blue-900/60", "bg-blue-700/60", "bg-blue-500", "bg-blue-400"];
  const DAY_LABELS = ["L", "", "X", "", "V", "", "D"];

  return (
    <div className="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.015] backdrop-blur-xl p-4 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.45)] overflow-hidden">
      {/* sheen superior, efecto de cristal */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
      <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

      <div className="relative mb-3">
        <div className="flex items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5"><span className="text-sm font-semibold text-slate-100 uppercase tracking-wide">Actividad leads</span><InfoTip {...BINFO.actividad} /></span>
        </div>
      </div>

      <div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {/* etiquetas de mes */}
          <div style={{ display: "flex", gap: 3, paddingLeft: 19 }}>
            {weeks.map((_, wi) => {
              const ml = monthLabels.find((m) => m.weekIdx === wi);
              return (
                <div key={wi} style={{ flex: 1, minWidth: 0, fontSize: 8, color: "#94a3b8", lineHeight: 1, whiteSpace: "nowrap" }}>
                  {ml ? ml.label : ""}
                </div>
              );
            })}
          </div>
          {/* cuadrícula */}
          <div style={{ display: "flex", gap: 3 }}>
            {/* etiquetas de día */}
            <div style={{ display: "flex", flexDirection: "column", gap: 3, width: 16, flexShrink: 0 }}>
              {DAY_LABELS.map((l, i) => (
                <div key={i} style={{ flex: 1, fontSize: 8, color: "#94a3b8", display: "flex", alignItems: "center" }}>{l}</div>
              ))}
            </div>
            {/* columnas de semana */}
            {weeks.map((week, wi) => (
              <div key={wi} style={{ display: "flex", flexDirection: "column", gap: 3, flex: 1, minWidth: 0 }}>
                {week.map(({ date, count, level }) => (
                  <button
                    key={date}
                    type="button"
                    onClick={() => count > 0 && setSelectedDay(date)}
                    disabled={count === 0}
                    title={`${date}: ${count} lead${count !== 1 ? "s" : ""}`}
                    className={`rounded-sm transition-opacity hover:opacity-70 ${count > 0 ? "cursor-pointer" : "cursor-default"} ${COLORS[level]}`}
                    style={{ width: "100%", aspectRatio: "1 / 1" }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {selectedDay && (
        <DayLeadsModal
          leads={leads.filter((l) => l.fechaCreacion.startsWith(selectedDay))}
          date={selectedDay}
          onClose={() => setSelectedDay(null)}
        />
      )}
    </div>
  );
}

/* ── modal: tabla de leads del día ──────────────────────────────────── */
interface DayLeadsModalProps { leads: Lead[]; date?: string; title?: string; heading?: string; suffix?: string; showCloseDate?: boolean; showEstadoPreventaChips?: boolean; hideLinea?: boolean; onClose: () => void; }

export function DayLeadsModal({ leads, date, title, heading, suffix, showCloseDate, showEstadoPreventaChips, hideLinea, onClose }: DayLeadsModalProps) {
  const dateLabel = date
    ? new Date(date + "T12:00:00").toLocaleDateString("es-CO", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
      })
    : "";
  const headerTitle = title ?? dateLabel;

  const [mLinea,     setMLinea]     = useState("ALL");
  const [mComercial, setMComercial] = useState("ALL");
  const [mEstado,    setMEstado]    = useState("ALL");
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [mSort, setMSort] = useState<{ key: keyof Lead; dir: "asc" | "desc" }>(
    showCloseDate ? { key: "fechaCierre", dir: "desc" } : { key: "nombre", dir: "asc" }
  );

  const mOpts = useMemo(() => ({
    linea:     unique(leads.map((l) => l.linea)),
    comercial: unique(leads.map((l) => l.comercial)),
    estado:    unique(leads.map((l) => l.ganado)),
  }), [leads]);

  // chip de Estado Preventa seleccionado ("ALL" = sin filtrar); solo se usa con showEstadoPreventaChips
  const [mEstadoPrev, setMEstadoPrev] = useState("ALL");
  const estadoPrevOf = (l: Lead) => l.etapaPreventa || "Sin etapa";

  // leads tras aplicar los filtros de los selectores (sin el chip): base de los conteos de los chips,
  // para que se recalculen con Línea/Comercial/Estado y sigan cuadrando con la tabla
  const baseFiltered = useMemo(() => {
    let data = leads;
    if (mLinea     !== "ALL") data = data.filter((l) => l.linea     === mLinea);
    if (mComercial !== "ALL") data = data.filter((l) => l.comercial === mComercial);
    if (mEstado    !== "ALL") data = data.filter((l) => l.ganado    === mEstado);
    return data;
  }, [leads, mLinea, mComercial, mEstado]);

  const estadoPrevChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of baseFiltered) counts.set(estadoPrevOf(l), (counts.get(estadoPrevOf(l)) ?? 0) + 1);
    // el chip seleccionado se conserva aunque los demás filtros lo dejen en 0
    if (mEstadoPrev !== "ALL" && !counts.has(mEstadoPrev)) counts.set(mEstadoPrev, 0);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [baseFiltered, mEstadoPrev]);

  const mFiltered = useMemo(() => {
    let data = [...baseFiltered];
    if (showEstadoPreventaChips && mEstadoPrev !== "ALL") data = data.filter((l) => estadoPrevOf(l) === mEstadoPrev);
    data.sort((a, b) => {
      const av = a[mSort.key] ?? "", bv = b[mSort.key] ?? "";
      const cmp = String(av).localeCompare(String(bv), "es", { numeric: true });
      return mSort.dir === "asc" ? cmp : -cmp;
    });
    return data;
  }, [baseFiltered, showEstadoPreventaChips, mEstadoPrev, mSort]);

  function mToggleSort(key: keyof Lead) {
    setMSort((s) => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" });
  }

  const anyActive = mLinea !== "ALL" || mComercial !== "ALL" || mEstado !== "ALL" || (!!showEstadoPreventaChips && mEstadoPrev !== "ALL");

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape" && !detailLead) onClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, detailLead]);

  const modal = (
    <div
      className="dashboard-shell fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ backgroundColor: "var(--app-modal-overlay)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-panel backdrop-blur-2xl rounded-2xl shadow-2xl shadow-black/60 w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="app-bar modal-header flex items-center justify-between px-4 sm:px-6 h-[60px] shrink-0 border-b border-white/[0.07]">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-slate-100 capitalize">{headerTitle}</h2>
              {heading && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400">{heading}</span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {mFiltered.length}{mFiltered.length !== leads.length && ` de ${leads.length}`}{" "}
              {leads.length === 1 ? "lead registrado" : "leads registrados"}
              {heading && (suffix ?? " en esta línea")}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-300 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 sm:px-6 py-3 border-b border-white/[0.05] bg-black/20 backdrop-blur-md">
          {([
            ...(hideLinea ? [] : [{ label: "Línea",     val: mLinea,     set: setMLinea,     opts: mOpts.linea }]),
            { label: "Comercial", val: mComercial, set: setMComercial, opts: mOpts.comercial },
            { label: "Estado",    val: mEstado,    set: setMEstado,    opts: mOpts.estado },
          ] as { label: string; val: string; set: (v: string) => void; opts: string[] }[]).map(({ label, val, set, opts }) => (
            <div key={label} className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">{label}:</span>
              <select value={val} onChange={(e) => set(e.target.value)}
                className="text-xs border border-white/[0.08] rounded-lg px-2 py-1.5 bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-blue-400 text-slate-300">
                {opts.map((o) => <option key={o} value={o}>{o === "ALL" ? "Todos" : o}</option>)}
              </select>
            </div>
          ))}
          {anyActive && (
            <button onClick={() => { setMLinea("ALL"); setMComercial("ALL"); setMEstado("ALL"); setMEstadoPrev("ALL"); }}
              className="text-xs text-blue-400 hover:underline ml-auto">
              Limpiar filtros
            </button>
          )}
        </div>

        {showEstadoPreventaChips && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 sm:px-6 py-2.5 border-b border-white/[0.05] bg-black/10">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap mr-1">Estado Preventa:</span>
            <button type="button" onClick={() => setMEstadoPrev("ALL")}
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors whitespace-nowrap ${
                mEstadoPrev === "ALL" ? "filter-option-selected border-blue-500/40" : "filter-option bg-white/[0.04] border-white/[0.08] text-slate-400"
              }`}>
              Todos <span className="tabular-nums opacity-70">{baseFiltered.length}</span>
            </button>
            {estadoPrevChips.map(([name, count]) => (
              <button key={name} type="button" onClick={() => setMEstadoPrev(mEstadoPrev === name ? "ALL" : name)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors whitespace-nowrap ${
                  mEstadoPrev === name ? "filter-option-selected border-blue-500/40" : "filter-option bg-white/[0.04] border-white/[0.08] text-slate-400"
                }`}>
                {name} <span className="tabular-nums opacity-70">{count}</span>
              </button>
            ))}
          </div>
        )}

        <div className="overflow-auto flex-1">
          {mFiltered.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-slate-400 text-sm">Sin leads con los filtros seleccionados</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 z-10 bg-[#0D0D1A] border-b border-white/[0.07]">
                <tr>
                  {([
                    ["id","ID"], ["nombre","Nombre"], ["cliente","Cliente"], ["comercial","Comercial"], ["linea","Línea"], ["etapa","Etapa"],
                    ...(showCloseDate ? [["etapa","Etapa Actual"]] as [keyof Lead, string][] : []),
                    ["tipoOportunidad","Tipo Oportunidad"], ["preventa","Preventa"], ["fechaCreacion","Fecha Creación"], ["ingresosEsperados","Ingresos Esp."],
                    ...(showCloseDate ? [["fechaCierre","Fecha Cierre"]] as [keyof Lead, string][] : []),
                    ["ganado","Estado"],
                  ] as [keyof Lead, string][]).map(([key, label]) => (
                    <th key={`${key}-${label}`} onClick={() => mToggleSort(key)}
                      className="th-sort text-left px-4 py-3 font-semibold uppercase tracking-wide whitespace-nowrap cursor-pointer select-none">
                      <span className="flex items-center gap-1">
                        {label}
                        {mSort.key === key
                          ? mSort.dir === "asc" ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                          : <ChevronDown size={12} className="opacity-20" />}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {mFiltered.map((lead) => (
                  <tr key={lead.id} onClick={() => setDetailLead(lead)}
                    className="row-hover cursor-pointer group">
                    <td className="lead-name px-4 py-3 font-medium whitespace-nowrap tabular-nums">{lead.id}</td>
                    <td className="px-4 py-3">
                      <p className="lead-name font-medium max-w-[180px] truncate" title={lead.nombre}>{lead.nombre}</p>
                      {lead.correo && <p className="text-slate-400 truncate max-w-[180px] text-[11px]">{lead.correo}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-[140px]"><span className="truncate block" title={lead.cliente}>{lead.cliente || "—"}</span></td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{lead.comercial || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-slate-600">{lead.linea || "—"}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-slate-600">{lead.etapa || "—"}</span>
                    </td>
                    {showCloseDate && (
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-slate-600">{lead.etapa || "—"}</span>
                      </td>
                    )}
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{lead.tipoOportunidad || "—"}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{lead.preventa || "—"}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap tabular-nums">{lead.fechaCreacion ? lead.fechaCreacion.substring(0, 10) : "—"}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-200 whitespace-nowrap">{lead.ingresosEsperados ? COP(lead.ingresosEsperados) : "—"}</td>
                    {showCloseDate && (
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{lead.fechaCierre ? lead.fechaCierre.substring(0, 10) : "—"}</td>
                    )}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-slate-600">{lead.ganado}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* detalle del lead — mismo popup que "Últimas asignadas" */}
      {detailLead && <LeadDetailModal lead={detailLead} onClose={() => setDetailLead(null)} historyField="etapaActual" />}
    </div>
  );
  return createPortal(modal, document.body);
}

/* ── widget: últimas 5 leads asignadas ──────────────────────────────── */
function RecentLeadsWidget({ leads }: { leads: Lead[] }) {
  const [lineaFilter, setLineaFilter] = useState<string[]>([]);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [expanded, setExpanded] = useState(false);

  const availableLineas = useMemo(
    () => Array.from(new Set(leads.map((l) => l.linea).filter(Boolean))).sort(),
    [leads]
  );

  const lineaColor = useMemo(() => {
    const map: Record<string, typeof LINE_PALETTE[0]> = {};
    availableLineas.forEach((l, i) => { map[l] = LINE_PALETTE[i % LINE_PALETTE.length]; });
    return map;
  }, [availableLineas]);

  function toggleLinea(linea: string) {
    setLineaFilter((prev) =>
      prev.includes(linea) ? prev.filter((l) => l !== linea) : [...prev, linea]
    );
  }

  // sin líneas seleccionadas = todas
  const allRecent = useMemo(() =>
    [...leads]
      .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion))
      .filter((l) => lineaFilter.length === 0 || lineaFilter.includes(l.linea)),
    [leads, lineaFilter]
  );
  const recent = useMemo(() => allRecent.slice(0, 3), [allRecent]);

  return (
    <div className="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.015] backdrop-blur-xl p-4 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.45)] overflow-hidden">
      {/* sheen superior, efecto de cristal */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
      <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-violet-500/10 blur-3xl pointer-events-none" />

      <div className="relative flex items-center justify-center mb-3">
        <span className="text-sm font-semibold text-slate-100 uppercase tracking-wide">Últimas asignadas</span>
        {allRecent.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Ver todas las asignadas"
            className="absolute right-0 p-1 rounded-lg text-slate-500 hover:text-violet-400 hover:bg-white/[0.06] transition-colors"
          >
            <Maximize2 size={13} />
          </button>
        )}
      </div>
      <InfoTip {...BINFO.asignadas} className="absolute bottom-1.5 right-2 z-10 text-slate-500 hover:text-slate-200" />

      {availableLineas.length > 0 && (
        <div className="flex gap-1 mb-3 overflow-x-auto pb-0.5">
          {availableLineas.map((linea) => {
            const palette = lineaColor[linea] ?? LINE_PALETTE[0];
            const active = lineaFilter.includes(linea);
            return (
              <button
                key={linea}
                type="button"
                title={linea}
                onClick={() => toggleLinea(linea)}
                className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all duration-150 whitespace-nowrap ${
                  active
                    ? `${palette.badge} border-current/[0.15]`
                    : "text-slate-500 bg-white/[0.03] border-white/[0.06] hover:text-slate-300 hover:bg-white/[0.05] hover:border-white/[0.12]"
                }`}
              >
                {lineaLabel(linea)}
              </button>
            );
          })}
        </div>
      )}

      {recent.length === 0 ? (
        <p className="text-xs text-slate-400 text-center py-4">Sin leads</p>
      ) : (
        <div className="relative divide-y divide-white/[0.05]">
          {recent.map((lead, i) => {
            const fecha = lead.fechaCreacion ? lead.fechaCreacion.substring(0, 10) : "";
            const hora  = lead.fechaCreacion && lead.fechaCreacion.length >= 16 ? lead.fechaCreacion.substring(11, 16) : "";
            return (
              <button key={lead.id} type="button" onClick={() => setSelectedLead(lead)}
                className="row-hover w-full flex gap-2.5 items-start text-left px-2 py-2.5 rounded-lg transition-colors group cursor-pointer">
                <span className="text-[11px] font-bold text-slate-500 mt-0.5 w-3.5 shrink-0 text-right group-hover:text-white transition-colors">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate leading-snug group-hover:text-white transition-colors" title={lead.nombre}>{lead.nombre}</p>
                  {lead.cliente && <p className="text-[11px] truncate leading-tight mt-0.5 font-medium text-slate-500">{lead.cliente}</p>}
                  {fecha && <p className="text-[11px] text-slate-500 leading-tight mt-1 whitespace-nowrap">{fecha}{hora && <> · {hora}</>}</p>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedLead && <LeadDetailModal lead={selectedLead} onClose={() => setSelectedLead(null)} historyField="etapaActual" />}
      {expanded && (
        <DayLeadsModal leads={allRecent} title="Leads asignados" hideLinea onClose={() => setExpanded(false)} />
      )}
    </div>
  );
}

/* ── widget: últimos 3 leads ganados ─────────────────────────────────── */
function RecentWonWidget({ leads }: { leads: Lead[] }) {
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [expanded, setExpanded] = useState(false);

  const allWon = useMemo(() =>
    leads
      .filter((l) => l.ganado === "Ganado")
      .sort((a, b) => (b.fechaCierre || b.ultimaModificacion).localeCompare(a.fechaCierre || a.ultimaModificacion)),
    [leads]
  );
  const won = useMemo(() => allWon.slice(0, 3), [allWon]);

  // fecha exacta en que cada lead pasó a su etapa ganadora — se lee del historial de stage_id
  // (ver LeadDetailModal/Historial); solo se pide para los 3 que se muestran, no para toda la lista
  const [wonDates, setWonDates] = useState<Record<number, string | null>>({});
  useEffect(() => {
    won.forEach((lead) => {
      if (lead.id in wonDates) return;
      fetch(`/api/presales/history?leadId=${lead.id}&field=etapaActual&limit=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setWonDates((prev) => ({ ...prev, [lead.id]: d?.entries?.[0]?.date ?? null })))
        .catch(() => setWonDates((prev) => ({ ...prev, [lead.id]: null })));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won]);

  return (
    <div className="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.015] backdrop-blur-xl p-4 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.45)] overflow-hidden">
      {/* sheen superior, efecto de cristal */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
      <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

      <div className="relative flex items-center justify-center mb-3">
        <span className="text-sm font-semibold text-slate-100 uppercase tracking-wide whitespace-nowrap">Últimos ganados</span>
        {allWon.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Ver todos los ganados"
            className="absolute right-0 p-1 rounded-lg text-slate-500 hover:text-emerald-400 hover:bg-white/[0.06] transition-colors"
          >
            <Maximize2 size={13} />
          </button>
        )}
      </div>

      <InfoTip {...BINFO.ganados} className="absolute bottom-1.5 right-2 z-10 text-slate-500 hover:text-slate-200" />

      {won.length === 0 ? (
        <p className="text-xs text-slate-400 text-center py-4">Sin leads ganados</p>
      ) : (
        <div className="relative divide-y divide-white/[0.05]">
          {won.map((lead, i) => {
            // fecha exacta del cambio a la etapa ganadora si ya llegó; mientras carga o si no hay
            // historial, se cae a la fecha de cierre de Odoo (sin hora) como aproximación
            const wonDate = wonDates[lead.id];
            const fecha = wonDate ? fmtStampShort(wonDate) : lead.id in wonDates && lead.fechaCierre ? lead.fechaCierre.substring(0, 10) : "";
            return (
              <button key={lead.id} type="button" onClick={() => setSelectedLead(lead)}
                className="row-hover w-full flex gap-2.5 items-start text-left px-2 py-2.5 rounded-lg transition-colors group cursor-pointer">
                <span className="text-[11px] font-bold text-slate-500 mt-0.5 w-3.5 shrink-0 text-right group-hover:text-white transition-colors">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate leading-snug group-hover:text-white transition-colors" title={lead.nombre}>{lead.nombre}</p>
                  {lead.cliente && <p className="text-[11px] truncate leading-tight mt-0.5 font-medium text-slate-500">{lead.cliente}</p>}
                  {(fecha || lead.ingresosEsperados > 0) && (
                    <p className="text-[11px] text-slate-500 leading-tight mt-1 whitespace-nowrap truncate tabular-nums" title={lead.ingresosEsperados > 0 ? COP(lead.ingresosEsperados) : undefined}>
                      {fecha}
                      {fecha && lead.ingresosEsperados > 0 && " · "}
                      {lead.ingresosEsperados > 0 && COPShort(lead.ingresosEsperados)}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedLead && <LeadDetailModal lead={selectedLead} onClose={() => setSelectedLead(null)} historyField="etapaActual" />}
      {expanded && (
        <DayLeadsModal leads={allWon} title="Leads ganados" showCloseDate onClose={() => setExpanded(false)} />
      )}
    </div>
  );
}

/* ── widget: ranking de comerciales ────────────────────────────────── */
function ComercialRankingWidget({ leads }: { leads: Lead[] }) {
  const [sortBy, setSortBy] = useState<"leads" | "ganados" | "ingresos">("leads");
  const [selectedComercial, setSelectedComercial] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const comercialLeads = useMemo(
    () => {
      if (!selectedComercial) return [];
      const byComercial = leads.filter((l) => (l.comercial || "Sin asignar") === selectedComercial);
      // ganados e ingresos se calculan sobre los leads ganados; leads, sobre todos los registrados
      if (sortBy === "ganados" || sortBy === "ingresos") return byComercial.filter((l) => l.ganado === "Ganado");
      return byComercial;
    },
    [leads, selectedComercial, sortBy]
  );

  const fullRanking = useMemo(() => {
    const map: Record<string, { leads: number; ganados: number; ingresos: number }> = {};
    leads.forEach((l) => {
      const k = l.comercial || "Sin asignar";
      if (!map[k]) map[k] = { leads: 0, ganados: 0, ingresos: 0 };
      map[k].leads++;
      if (l.ganado === "Ganado") {
        map[k].ganados++;
        map[k].ingresos += l.ingresosEsperados || 0;   // ingresos = total de los leads ganados, no de los registrados
      }
    });
    return Object.entries(map)
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b[sortBy] - a[sortBy]);
  }, [leads, sortBy]);

  const ranking = useMemo(() => fullRanking.slice(0, 5), [fullRanking]);

  const maxVal = Math.max(...ranking.map((r) => r[sortBy]), 1);
  const maxValFull = Math.max(...fullRanking.map((r) => r[sortBy]), 1);

  function fmt(r: typeof ranking[0]) {
    if (sortBy === "ingresos") {
      const n = (v: number) => v.toLocaleString("es-CO", { maximumFractionDigits: 1 });
      return r.ingresos >= 1_000_000_000 ? `$${n(r.ingresos / 1_000_000_000)} mil M`
        : r.ingresos >= 1_000_000 ? `$${n(r.ingresos / 1_000_000)} M`
        : r.ingresos > 0 ? `$${Math.round(r.ingresos / 1_000).toLocaleString("es-CO")} K` : "$0";
    }
    return String(r[sortBy]);
  }

  return (
    <div className="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.015] backdrop-blur-xl p-4 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.45)] overflow-hidden">
      {/* sheen superior, efecto de cristal */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
      <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

      <div className="relative flex items-center justify-center mb-3">
        <span className="inline-flex items-center gap-1.5"><span className="text-sm font-semibold text-slate-100 uppercase tracking-wide">Top comercial</span><InfoTip {...BINFO.top} /></span>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          title="Ver ranking completo"
          className="absolute right-0 p-1 rounded-lg text-slate-500 hover:text-blue-400 hover:bg-white/[0.06] transition-colors"
        >
          <Maximize2 size={13} />
        </button>
      </div>

      {/* tabs de ordenamiento */}
      <div className="flex gap-1 mb-3">
        {(["leads", "ganados", "ingresos"] as const).map((key) => (
          <button
            key={key}
            onClick={() => setSortBy(key)}
            className={`flex-1 text-[11px] font-semibold py-1.5 rounded-lg border transition-all duration-150 capitalize ${
              sortBy === key
                ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                : "text-slate-500 bg-white/[0.03] border-white/[0.06] hover:text-slate-300 hover:bg-white/[0.05]"
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {ranking.map((r, i) => (
          <button
            key={r.name}
            type="button"
            onClick={() => setSelectedComercial(r.name)}
            title={`Ver leads de ${r.name}`}
            className="w-full text-left rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-blue-500/10 transition-colors group focus:outline-none"
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4 text-center shrink-0 text-[11px] font-bold text-slate-300">{i + 1}</span>
                <span className="text-xs text-slate-200 truncate leading-none group-hover:text-blue-400 transition-colors" title={r.name}>{r.name}</span>
              </div>
              <span className="text-[11px] font-bold text-slate-600 shrink-0 ml-2">{fmt(r)}</span>
            </div>
            <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden ml-5">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.round((r[sortBy] / maxVal) * 100)}%` }}
              />
            </div>
          </button>
        ))}
      </div>

      {selectedComercial && (
        <DayLeadsModal
          leads={comercialLeads}
          title={selectedComercial}
          onClose={() => setSelectedComercial(null)}
        />
      )}

      {expanded && createPortal(
        <div
          className="dashboard-shell fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          style={{ backgroundColor: "var(--app-modal-overlay)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setExpanded(false); }}
        >
          <div className="modal-panel backdrop-blur-2xl rounded-2xl shadow-2xl shadow-black/60 w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden">
            <div className="app-bar modal-header flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-white/[0.12] shrink-0"><Users size={15} /></div>
                <h2 className="font-semibold text-base text-white">Ranking completo</h2>
              </div>
              <button onClick={() => setExpanded(false)} className="p-2 rounded-lg text-slate-300 hover:bg-white/[0.1] hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 px-5 py-4">
              <div className="flex gap-1 mb-4">
                {(["leads", "ganados", "ingresos"] as const).map((key) => (
                  <button
                    key={key}
                    onClick={() => setSortBy(key)}
                    className={`flex-1 text-[11px] font-semibold py-1.5 rounded-lg border transition-all duration-150 capitalize ${
                      sortBy === key
                        ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        : "text-slate-500 bg-white/[0.03] border-white/[0.06] hover:text-slate-300 hover:bg-white/[0.05]"
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {fullRanking.map((r, i) => (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => { setSelectedComercial(r.name); setExpanded(false); }}
                    title={`Ver leads de ${r.name}`}
                    className="w-full text-left rounded-lg px-2 py-1.5 -mx-2 hover:bg-blue-500/10 transition-colors group focus:outline-none"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 text-center shrink-0 text-xs font-bold text-slate-400">{i + 1}</span>
                        <span className="text-sm text-slate-200 truncate group-hover:text-blue-400 transition-colors" title={r.name}>{r.name}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-500 shrink-0 ml-2">{fmt(r)}</span>
                    </div>
                    <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden ml-7">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.round((r[sortBy] / maxValFull) * 100)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ── widget: Leads por día ───────────────────────────────────────────── */
function TodayLeadsWidget({ leads }: { leads: Lead[] }) {
  function todayGMT5() {
    const d = new Date(); d.setHours(d.getHours() - 5);
    return d.toISOString().substring(0, 10);
  }

  const [selectedDate, setSelectedDate] = useState<string>(todayGMT5);
  const [modal, setModal] = useState<{ leads: Lead[]; heading?: string } | null>(null);
  const isToday = selectedDate === todayGMT5();
  const dateInputRef = useRef<HTMLInputElement>(null);

  function openDatePicker() {
    const el = dateInputRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  }

  function shiftDay(delta: number) {
    const d = new Date(selectedDate + "T12:00:00");
    d.setDate(d.getDate() + delta);
    const next = d.toISOString().substring(0, 10);
    if (next <= todayGMT5()) setSelectedDate(next);
  }

  const dayLeads = leads.filter((l) => l.fechaCreacion.startsWith(selectedDate));
  const byLinea  = dayLeads.reduce<Record<string, number>>((acc, l) => {
    const k = l.linea || "Sin línea"; acc[k] = (acc[k] || 0) + 1; return acc;
  }, {});
  const sorted = Object.entries(byLinea).sort((a, b) => b[1] - a[1]);
  const max    = Math.max(...sorted.map(([, v]) => v), 1);
  const [y, m, d] = selectedDate.split("-");
  const fmtLabel = `${d}/${m}/${y}`;

  return (
    <div className="w-56 shrink-0 flex flex-col gap-2">
      <div className="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.015] backdrop-blur-xl p-4 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.45)] overflow-hidden">
        {/* sheen superior, efecto de cristal */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
        <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

        <div className="relative flex items-center justify-center mb-3">
          <span className="inline-flex items-center gap-1.5"><span className="text-sm font-semibold text-slate-100 uppercase tracking-wide">Leads del día</span><InfoTip {...BINFO.dia} /></span>
        </div>

        <div className="relative flex items-center gap-1 mb-4">
          <button onClick={() => shiftDay(-1)} className="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 transition-colors shrink-0"><ChevronLeft size={14} /></button>

          <button
            type="button"
            onClick={() => setModal({ leads: dayLeads })}
            disabled={dayLeads.length === 0}
            title="Ver tabla de leads"
            className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:border-white/[0.18] hover:bg-white/[0.06] disabled:cursor-default disabled:hover:bg-white/[0.04] disabled:hover:border-white/[0.1] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            <span className="text-xs font-semibold text-slate-100 capitalize truncate">{fmtLabel}</span>
            <span
              role="button"
              tabIndex={0}
              title="Elegir fecha"
              onClick={(e) => { e.stopPropagation(); openDatePicker(); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); openDatePicker(); } }}
              className="shrink-0 p-1 -m-1 rounded text-slate-400 hover:text-slate-200 transition-colors"
            >
              <Calendar size={14} />
            </span>
          </button>
          <input ref={dateInputRef} type="date" value={selectedDate} max={todayGMT5()}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            tabIndex={-1} className="sr-only" />

          <button onClick={() => shiftDay(1)} disabled={isToday}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 disabled:opacity-30 transition-colors shrink-0"><ChevronRight size={14} /></button>
        </div>

        {sorted.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">Sin leads en esta fecha</p>
        ) : (
          <div className="space-y-3">
            {sorted.map(([linea, count], i) => {
              const palette = LINE_PALETTE[i % LINE_PALETTE.length];
              const pct = Math.round((count / max) * 100);
              return (
                <button
                  key={linea}
                  onClick={() => setModal({ leads: dayLeads.filter((l) => (l.linea || "Sin línea") === linea), heading: linea })}
                  title={`Ver los ${count} lead(s) de ${linea}`}
                  className="w-full text-left group cursor-pointer focus:outline-none"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-slate-600 group-hover:text-blue-400 truncate max-w-[130px] transition-colors" title={linea}>{linea}</span>
                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full shrink-0 ${palette.badge}`}>{count}</span>
                  </div>
                  <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden ring-blue-300 group-hover:ring-2 transition-all">
                    <div className={`h-full ${palette.bar} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <LeadHeatmap leads={leads} />

      <RecentLeadsWidget leads={leads} />
      <RecentWonWidget leads={leads} />
      <ComercialRankingWidget leads={leads} />

      {modal && <DayLeadsModal leads={modal.leads} date={selectedDate} heading={modal.heading} onClose={() => setModal(null)} />}
    </div>
  );
}

/* ── tipos locales ───────────────────────────────────────────────────── */
type SortKey = keyof Lead;
type SortDir = "asc" | "desc";
const PAGE_SIZE = 20;

interface Filters {
  comercial:       string;
  linea:           string;
  etapaPreventa:   string;
  preventa:        string;
  activo:          string;
  etapa:           string;  // funnel click
  dateFrom:        string;
  dateTo:          string;
}


/* ── componente principal ────────────────────────────────────────────── */
type LeadsTab = "business" | "presales";

export default function LeadsView() {
  // la pestaña activa vive en la URL (/leads, /leads/business, /leads/presales) para
  // que las tabs sean enlaces reales: se pueden abrir en pestaña/ventana nueva, copiar el link, etc.
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlTab: LeadsTab = pathname.endsWith("/presales") ? "presales" : "business";
  // Presales solo para perfiles Líder y Administrador (rol en app_metadata)
  const [canViewPresales, setCanViewPresales] = useState(false);
  useEffect(() => {
    createClient().auth.getUser().then(({ data: { user } }) => {
      const role = (user?.app_metadata as { role?: string } | undefined)?.role;
      setCanViewPresales(role === "admin" || role === "leader");
    });
  }, []);
  // estado activo/inactivo de cada preventa (gestionado en Presales); columna "Estado Preventa" en Business
  const [presalesActive, setPresalesActive] = useState<Record<string, boolean>>({});
  useEffect(() => {
    fetch("/api/presales/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.statuses) return;
        setPresalesActive(Object.fromEntries((d.statuses as { name: string; active: boolean }[]).map((s) => [s.name, s.active])));
      })
      .catch(() => {});
  }, []);
  function estadoPreventa(preventa: string): { label: string; cls: string } {
    if (!preventa) return { label: "—", cls: "text-slate-600" };
    if (!(preventa in presalesActive)) return { label: "Nuevo", cls: "bg-blue-500/10 text-blue-400" };
    return presalesActive[preventa]
      ? { label: "Activo", cls: "bg-emerald-500/10 text-emerald-400" }
      : { label: "Inactivo", cls: "bg-rose-500/10 text-rose-400" };
  }

  const [leads,     setLeads]     = useState<Lead[]>([]);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState<string | null>(null);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);

  // 1. detalle desde tabla principal
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  // 7. leads nuevos desde último sync
  const [newLeadIds,    setNewLeadIds]    = useState<Set<number>>(new Set());
  const prevLeadIdsRef = useRef<Set<number>>(new Set());
  const isFirstLoad    = useRef(true);
  const frozenBodyRef    = useRef<HTMLTableSectionElement>(null);
  const scrollBodyRef    = useRef<HTMLTableSectionElement>(null);
  const frozenColRef     = useRef<HTMLDivElement>(null);   // div absoluto de NOMBRE
  const rightScrollRef   = useRef<HTMLDivElement>(null);   // overflow-x-auto oculto
  const extScrollRef     = useRef<HTMLDivElement>(null);   // scrollbar externo visible
  const extScrollInner   = useRef<HTMLDivElement>(null);   // div fantasma que da el ancho

  const [search,  setSearch]  = useState("");
  const [filters, setFilters] = useState<Filters>({
    comercial: "ALL", linea: "ALL",
    etapaPreventa: "ALL", preventa: "ALL", activo: "ALL",
    etapa: "ALL", dateFrom: "", dateTo: "",
  });
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "ultimaModificacion", dir: "desc" });
  const [currentPage, setCurrentPage] = useState(1);

  /* fetch */
  async function loadLeads() {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch("/api/odoo/leads");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error desconocido");
      const incoming: Lead[] = data.leads ?? [];

      if (!isFirstLoad.current) {
        const newIds = new Set(
          incoming.filter((l) => !prevLeadIdsRef.current.has(l.id)).map((l) => l.id)
        );
        setNewLeadIds(newIds);
      } else {
        isFirstLoad.current = false;
      }

      prevLeadIdsRef.current = new Set(incoming.map((l) => l.id));
      setLeads(incoming);
      setLastFetch(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadLeads(); }, []);
  /* enlace profundo desde la búsqueda global: /leads?lead=ID abre el detalle de ese lead */
  const deepLeadId = Number(searchParams.get("lead")) || 0;
  useEffect(() => {
    const l = deepLeadId ? leads.find((x) => x.id === deepLeadId) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (l) setSelectedLead(l);
  }, [deepLeadId, leads]);
  useEffect(() => { setCurrentPage(1); }, [filters, search, sort]);

  /* una sola columna: todas las preventas del lead (una por línea asignada) */
  const preventasDe = (l: Lead) => Array.from(new Set([l.preventa, ...(l.asignaciones ?? []).map((a) => a.preventa)].filter(Boolean))).join(" · ");

  /* opciones de filtros */
  const opts = useMemo(() => ({
    comercial:       unique(leads.map((l) => l.comercial)),
    linea:           unique(leads.map((l) => l.linea)),
    etapaPreventa:   unique(leads.map((l) => l.etapaPreventa)),
    preventa:        unique(leads.flatMap((l) => [l.preventa, ...(l.asignaciones ?? []).map((a) => a.preventa)])),
    etapa:           uniqueEtapaActual(leads.map((l) => l.etapa)),
  }), [leads]);

  /* límites del slider de fecha — del primer lead cargado a hoy */
  const dateBounds = useMemo(() => {
    const today = new Date().toISOString().substring(0, 10);
    if (!leads.length) {
      const d = new Date();
      d.setFullYear(d.getFullYear() - 1);
      return { min: d.toISOString().substring(0, 10), max: today };
    }
    const days = leads.map((l) => l.fechaCreacion.substring(0, 10)).filter(Boolean).sort();
    return { min: days[0], max: days[days.length - 1] > today ? days[days.length - 1] : today };
  }, [leads]);

  /* datos filtrados */
  const filtered = useMemo(() => {
    let data = [...leads];
    if (filters.comercial       !== "ALL") data = data.filter((l) => l.comercial       === filters.comercial);
    if (filters.linea           !== "ALL") data = data.filter((l) => l.linea           === filters.linea);
    if (filters.etapaPreventa   !== "ALL") data = data.filter((l) => l.etapaPreventa   === filters.etapaPreventa);
    if (filters.preventa        !== "ALL") data = data.filter((l) => l.preventa === filters.preventa || (l.asignaciones ?? []).some((a) => a.preventa === filters.preventa));
    if (filters.activo          !== "ALL") data = data.filter((l) => String(l.activo)  === filters.activo);
    if (filters.etapa           !== "ALL") data = data.filter((l) => l.etapa           === filters.etapa);
    // 2. rango de fechas
    if (filters.dateFrom) data = data.filter((l) => l.fechaCreacion >= filters.dateFrom);
    if (filters.dateTo)   data = data.filter((l) => l.fechaCreacion.substring(0, 10) <= filters.dateTo);

    if (search.trim()) {
      const q = search.toLowerCase();
      data = data.filter((l) =>
        l.nombre.toLowerCase().includes(q) ||
        l.cliente.toLowerCase().includes(q) ||
        l.comercial.toLowerCase().includes(q) ||
        l.etapa.toLowerCase().includes(q)
      );
    }

    data.sort((a, b) => {
      const av = a[sort.key] ?? "", bv = b[sort.key] ?? "";
      const cmp = String(av).localeCompare(String(bv), "es", { numeric: true });
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return data;
  }, [leads, filters, search, sort]);

  /* paginación */
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated  = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);
  const goTo = useCallback((p: number) => setCurrentPage(Math.max(1, Math.min(p, totalPages))), [totalPages]);

  /* sincroniza alturas entre la columna fija y las columnas scrollables */
  useEffect(() => {
    const syncHeights = () => {
      const fRows = frozenBodyRef.current ? Array.from(frozenBodyRef.current.rows) : [];
      const sRows = scrollBodyRef.current ? Array.from(scrollBodyRef.current.rows) : [];
      const n = Math.min(fRows.length, sRows.length);
      if (n === 0) return;
      for (let i = 0; i < n; i++) { fRows[i].style.height = ""; sRows[i].style.height = ""; }
      const heights: number[] = [];
      // alturas con decimales (offsetHeight las redondea hacia abajo y la fila crecía hasta su contenido en una sola tabla: el desfase se acumulaba fila a fila).
      // Se redondea hacia arriba y se fija el mismo valor entero en las dos tablas.
      for (let i = 0; i < n; i++) heights.push(Math.ceil(Math.max(fRows[i].getBoundingClientRect().height, sRows[i].getBoundingClientRect().height)));
      for (let i = 0; i < n; i++) { fRows[i].style.height = `${heights[i]}px`; sRows[i].style.height = `${heights[i]}px`; }
    };

    const r1 = requestAnimationFrame(() => requestAnimationFrame(syncHeights));
    const t1 = setTimeout(syncHeights, 120);

    let rafId = 0;
    const debouncedSync = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(syncHeights); };
    const ro = new ResizeObserver(debouncedSync);
    if (frozenBodyRef.current) ro.observe(frozenBodyRef.current);
    if (scrollBodyRef.current) ro.observe(scrollBodyRef.current);

    return () => { cancelAnimationFrame(r1); clearTimeout(t1); cancelAnimationFrame(rafId); ro.disconnect(); };
  }, [paginated, loading]);

  /* sincroniza scroll horizontal entre el contenedor oculto y el scrollbar externo */
  useEffect(() => {
    const table = rightScrollRef.current;
    const bar   = extScrollRef.current;
    if (!table || !bar) return;
    let busy = false;
    const onTable = () => { if (!busy) { busy = true; bar.scrollLeft   = table.scrollLeft; busy = false; } };
    const onBar   = () => { if (!busy) { busy = true; table.scrollLeft = bar.scrollLeft;   busy = false; } };
    table.addEventListener("scroll", onTable, { passive: true });
    bar.addEventListener("scroll",   onBar,   { passive: true });
    return () => { table.removeEventListener("scroll", onTable); bar.removeEventListener("scroll", onBar); };
  }, [paginated, loading]);

  /* mantiene el ancho del scrollbar externo igual al scrollWidth de la tabla */
  useEffect(() => {
    const table = rightScrollRef.current;
    const inner = extScrollInner.current;
    if (!table || !inner) return;
    const update = () => { inner.style.width = table.scrollWidth + "px"; };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(table);
    return () => ro.disconnect();
  }, [paginated, loading]);

  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (filters.comercial       !== "ALL") c++;
    if (filters.linea           !== "ALL") c++;
    if (filters.etapaPreventa   !== "ALL") c++;
    if (filters.preventa        !== "ALL") c++;
    if (filters.activo          !== "ALL") c++;
    if (filters.etapa           !== "ALL") c++;
    if (search.trim())                     c++;
    return c;
  }, [filters, search]);

  function clearFilters() {
    setFilters({
      comercial: "ALL", linea: "ALL",
      etapaPreventa: "ALL", preventa: "ALL", activo: "ALL",
      etapa: "ALL", dateFrom: "", dateTo: "",
    });
    setSearch("");
  }

  function toggleSort(key: SortKey) {
    setSort((s) => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" });
  }

  function exportCSV() {
    const cols: (keyof Lead)[] = ["id","activo","nombre","correo","telefono","cliente","comercial","linea","etapa","equipoVentas","tipoOportunidad","preventa","ingresosEsperados","ganado","ultimaModificacion"];
    const header = cols.join(";");
    const rows   = filtered.map((l) => cols.map((c) => `"${String(l[c]).replace(/"/g, '""')}"`).join(";"));
    const csv    = [header, ...rows].join("\n");
    const blob   = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url    = URL.createObjectURL(blob);
    const a      = document.createElement("a");
    a.href = url; a.download = `leads_${new Date().toISOString().substring(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  const sortIcon = (col: SortKey) =>
    sort.key === col
      ? sort.dir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />
      : <ChevronDown size={13} className="opacity-20" />;


  const newCount = newLeadIds.size;

  // el tab efectivo ignora la URL si el usuario no puede ver Presales (ej. entró por link directo)
  const tab: LeadsTab = canViewPresales ? urlTab : "business";

  const tabItems: { id: LeadsTab; href: string; label: string; icon: typeof Users }[] = [
    { id: "business", href: "/leads/business", label: "Business", icon: Briefcase },
    { id: "presales", href: "/leads/presales", label: "Presales", icon: ClipboardList },
  ];
  const topbarTabs = (
    <>
      {tabItems.map(({ id, href, label, icon: Icon }) => {
        const active = id === tab;
        return (
          <Link
            key={id}
            href={href}
            className={`relative flex items-center gap-1.5 px-4 h-full text-xs font-medium transition-colors hover:bg-white/[0.04] ${
              active ? "text-blue-400" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <Icon size={13} />
            {label}
            <span
              className="absolute bottom-0 left-0 right-0 h-[2px] rounded-t-full transition-all"
              style={{
                background: active ? "rgba(96,165,250,1)" : "transparent",
                boxShadow: active ? "0 0 8px rgba(96,165,250,0.6)" : "none",
              }}
            />
          </Link>
        );
      })}
    </>
  );

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Topbar title="Leads" subtitle="Oportunidades sincronizadas desde ODOO CRM" tabs={canViewPresales ? topbarTabs : undefined} />

      {tab === "presales" && canViewPresales ? (
        <PresalesView leads={leads} loading={loading} error={error} onReload={loadLeads} updatedAt={lastFetch} LeadsListModal={DayLeadsModal} />
      ) : (
      <div className="flex-1 overflow-auto p-5 space-y-4 relative">

        {/* ── barra de filtros (sin panel envolvente) ── */}
        <div>
          {/* una sola línea siempre: si no cabe, toda la barra se reduce proporcionalmente (FitRow) */}
          <FitRow compact={false} minScale={0.4}
            left={<>
            <FilterSelect label="Línea"          value={filters.linea}         onChange={(v) => setFilters((f) => ({ ...f, linea: v }))}         options={opts.linea} />
            <FilterSelect label="Comercial"      value={filters.comercial}     onChange={(v) => setFilters((f) => ({ ...f, comercial: v }))}     options={opts.comercial} />
            <FilterSelect label="Etapa Actual"   value={filters.etapa}         onChange={(v) => setFilters((f) => ({ ...f, etapa: v }))}         options={opts.etapa} />
            <FilterSelect label="Estado Preventa" value={filters.etapaPreventa} onChange={(v) => setFilters((f) => ({ ...f, etapaPreventa: v }))} options={opts.etapaPreventa} />
            <FilterSelect
              label="Preventa" value={filters.preventa}
              onChange={(v) => setFilters((f) => ({ ...f, preventa: v }))}
              options={opts.preventa}
              headerAction={activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  title={`Limpiar todo (${activeFilterCount})`}
                  className="text-slate-500 hover:text-rose-400 transition-colors"
                >
                  <X size={11} />
                </button>
              )}
            />

            <div className="w-px self-stretch bg-white/[0.08] shrink-0 mx-0.5" />

            {/* rango de fechas — slider único con popup de configuración */}
            <DateRangeSlider
              min={dateBounds.min}
              max={dateBounds.max}
              from={filters.dateFrom}
              to={filters.dateTo}
              onChange={(from, to) => setFilters((f) => ({ ...f, dateFrom: from, dateTo: to }))}
            />

            </>}
            right={<>
            <div className="w-px self-stretch bg-white/[0.08] shrink-0 mx-0.5" />

            {/* búsqueda + acciones */}
            <div className="flex flex-col gap-1.5 shrink-0">
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap text-center">Buscar</label>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nombre, cliente…"
                    className="pl-8 pr-3 py-2 text-xs rounded-lg w-44 bg-white/[0.04] border border-white/[0.1] hover:border-white/[0.18] focus:outline-none focus:border-blue-500/60 text-slate-200 placeholder-slate-600 transition-colors"
                  />
                </div>

                {/* botones de acción — solo icono */}
                <UpdatedAgo at={lastFetch} />
                <button
                  onClick={loadLeads}
                  disabled={loading}
                  title="Sincronizar ODOO"
                  className="flex items-center justify-center p-2 rounded-lg border border-white/[0.1] bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:border-white/[0.18] disabled:opacity-50 transition-colors shrink-0"
                >
                  <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                </button>
                <button
                  onClick={exportCSV}
                  disabled={!filtered.length}
                  title="Exportar CSV"
                  className="flex items-center justify-center p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 transition-colors shrink-0"
                >
                  <Download size={14} />
                </button>
              </div>
            </div>
            </>}
          />
        </div>

        {/* ── error ── */}
        {error && (
          <div className="flex items-start gap-3 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3 text-sm text-rose-400">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Error al conectar con ODOO</p>
              <p className="text-xs mt-0.5 opacity-80">{error}</p>
            </div>
          </div>
        )}

        {/* 9. skeleton primer carga */}
        {loading && !leads.length && (
          <div className="flex items-start gap-4">
            <TableSkeleton />
            <div className="w-56 shrink-0 space-y-2">
              {[80, 120].map((h) => (
                <div key={h} className="bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] p-4 animate-pulse" style={{ height: h }}>
                  <div className="h-3 w-28 bg-white/[0.08] rounded mb-3" />
                  <div className="space-y-2">
                    <div className="h-2 bg-white/[0.06] rounded w-full" />
                    <div className="h-2 bg-white/[0.06] rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && leads.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <p className="text-sm">Sin resultados. Haz clic en Sincronizar.</p>
          </div>
        )}

        {leads.length > 0 && (
          <div className="flex items-start gap-4">

            {/* ── tabla ── */}
            <div className="flex-1 min-w-0 bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] overflow-hidden">
              {/* tabla — scrollbar nativo oculto con CSS; scrollbar externo debajo */}
              <div className="relative" style={{ paddingLeft: 244 }}>

                {/* ── columna NOMBRE: absoluta, nunca dentro del área scrollable ── */}
                <div ref={frozenColRef} className="absolute left-0 top-0 z-20 border-r border-white/[0.07]" style={{ width: 244 }}>
                <table className="leads-table text-xs w-full">
                  <thead>
                    <tr className="bg-black/20 backdrop-blur-md border-b border-white/[0.07]">
                      <th
                        onClick={() => toggleSort("nombre")}
                        className="text-left px-3 py-3 font-semibold text-slate-400 uppercase tracking-wide cursor-pointer hover:text-white select-none whitespace-nowrap"
                      >
                        <span className="flex items-center gap-1">Nombre {sortIcon("nombre")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody ref={frozenBodyRef}>
                    {filtered.length === 0 ? (
                      <tr><td className="px-3 py-12" /></tr>
                    ) : paginated.map((lead, i) => {
                      const isNew = newLeadIds.has(lead.id);
                      return (
                        <tr
                          key={lead.id}
                          onClick={() => setSelectedLead(lead)}
                          className={`border-b border-white/[0.06] transition-colors cursor-pointer group ${
                            isNew ? "bg-emerald-500/10 hover:bg-emerald-500/20" : i % 2 === 1 ? "bg-white/[0.02] hover:bg-blue-500/10" : "hover:bg-blue-500/10"
                          }`}
                        >
                          <td className="px-3 py-3">
                            <div className="flex items-start gap-1.5">
                              {isNew && (
                                <span className="mt-0.5 shrink-0 text-[11px] font-bold px-1 py-px rounded bg-emerald-500 text-white uppercase leading-tight">NEW</span>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-white max-w-[200px] truncate" title={lead.nombre}>{lead.nombre}</p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  {lead.correo && <p className="text-slate-500 truncate max-w-[170px] text-[11px]">{lead.correo}</p>}
                                  {lead.adjuntos > 0 && (
                                    <span className="flex items-center gap-0.5 text-[11px] text-slate-500 shrink-0">
                                      <Paperclip size={9} />{lead.adjuntos}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>{/* ── cierre div NOMBRE absoluto ── */}

                {/* ── panel derecho: scrollbar nativo oculto con .no-scrollbar; scrollbar externo fuera ── */}
                <div ref={rightScrollRef} className="overflow-x-auto no-scrollbar" style={{ scrollbarWidth: "none" } as React.CSSProperties}>
                <div className="w-full min-w-max">
                  <table className="leads-table text-xs w-full">
                    <thead>
                      <tr className="bg-black/20 backdrop-blur-md border-b border-white/[0.07]">
                        {(
                          [
                            ["id",                 "ID"],
                            ["cliente",            "Cliente"],
                            ["comercial",          "Comercial"],
                            ["linea",              "Línea"],
                            ["preventa",           "Preventa"],
                            ["etapaPreventa",      "Etapa Preventa"],
                          ] as [SortKey, string][]
                        ).map(([key, label]) => (
                          <th
                            key={key}
                            onClick={() => toggleSort(key)}
                            className="text-left px-3 py-3 font-semibold text-slate-400 uppercase tracking-wide cursor-pointer hover:text-white select-none whitespace-nowrap"
                          >
                            <span className="flex items-center gap-1">{label}{sortIcon(key)}</span>
                          </th>
                        ))}
                        <th className="text-left px-3 py-3 font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">
                          Estado Preventa
                        </th>
                        {(
                          [
                            ["fechaCreacion",      "Fecha Creación"],
                            ["ingresosEsperados",  "Ingresos Esp."],
                            ["cierreEsperado",     "Cierre Esp."],
                            ["etapa",              "Etapa Actual"],
                            ["ganado",             "Ganado"],
                            ["activo",             "Activo"],
                            ["ultimaModificacion", "Actualizado"],
                          ] as [SortKey, string][]
                        ).map(([key, label]) => (
                          <th
                            key={key}
                            onClick={() => toggleSort(key)}
                            className="text-left px-3 py-3 font-semibold text-slate-400 uppercase tracking-wide cursor-pointer hover:text-white select-none whitespace-nowrap"
                          >
                            <span className="flex items-center gap-1">{label}{sortIcon(key)}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody ref={scrollBodyRef}>
                      {filtered.length === 0 ? (
                        <tr>
                          <td colSpan={13} className="px-4 py-12 text-center text-slate-400 text-sm">
                            Sin leads con los filtros aplicados
                          </td>
                        </tr>
                      ) : paginated.map((lead, i) => {
                        const isNew = newLeadIds.has(lead.id);
                        return (
                          <tr
                            key={lead.id}
                            onClick={() => setSelectedLead(lead)}
                            className={`border-b border-white/[0.06] transition-colors cursor-pointer ${
                              isNew ? "bg-emerald-500/10 hover:bg-emerald-500/20" : i % 2 === 1 ? "bg-white/[0.02] hover:bg-blue-500/10" : "hover:bg-blue-500/10"
                            }`}
                          >
                            <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{lead.id}</td>
                            <td className="px-3 py-3 text-slate-300 max-w-[160px]"><span className="truncate block" title={lead.cliente}>{lead.cliente || "—"}</span></td>
                            <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{lead.comercial || "—"}</td>
                            <td className="px-3 py-3 whitespace-nowrap max-w-[180px]">
                              {lead.linea ? <span className="text-slate-300 truncate inline-block max-w-full align-bottom" title={lead.linea}>{lineaLabel(lead.linea)}</span> : <span className="text-slate-600">—</span>}
                            </td>
                            <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{preventasDe(lead) || "—"}</td>
                            <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{lead.etapaPreventa || "—"}</td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              {(() => { const ep = estadoPreventa(lead.preventa); return ep.cls.startsWith("text-")
                                ? <span className={ep.cls}>{ep.label}</span>
                                : <span className={`px-2 py-0.5 rounded-full font-medium ${ep.cls}`}>{ep.label}</span>; })()}
                            </td>
                            <td className="px-3 py-3 text-slate-400 whitespace-nowrap">{lead.fechaCreacion ? lead.fechaCreacion.substring(0, 10) : "—"}</td>
                            <td className="px-3 py-3 text-right font-semibold text-white whitespace-nowrap">{lead.ingresosEsperados ? COP(lead.ingresosEsperados) : "—"}</td>
                            <td className="px-3 py-3 text-slate-400 whitespace-nowrap">{lead.cierreEsperado || "—"}</td>
                            <td className="px-3 py-3">
                              <span className={`px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${ETAPA_STYLE[lead.etapa] ?? "bg-white/[0.06] text-slate-300"}`}>{lead.etapa || "—"}</span>
                            </td>
                            <td className="px-3 py-3">
                              <span className={`px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${WON_STYLE[lead.ganado] ?? "bg-white/[0.06] text-slate-300"}`}>{lead.ganado || "—"}</span>
                            </td>
                            <td className="px-3 py-3 text-center text-slate-300">
                              {lead.activo ? "Sí" : "No"}
                            </td>
                            <td className="px-3 py-3 text-slate-400 whitespace-nowrap">{lead.ultimaModificacion || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </div>{/* ── cierre overflow-x-auto oculto ── */}

              </div>{/* ── cierre relative wrapper ── */}

              {/* scrollbar externo — fuera de la tabla, sincronizado por JS */}
              <div
                ref={extScrollRef}
                className="overflow-x-auto border-t border-white/[0.05]"
                style={{ marginLeft: 244 }}
              >
                <div ref={extScrollInner} style={{ height: 1 }} />
              </div>

              {/* pie: datetime + conteo + paginación */}
              <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.05] bg-black/20 backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">
                    {totalPages > 1
                      ? `${((currentPage - 1) * PAGE_SIZE) + 1}–${Math.min(currentPage * PAGE_SIZE, filtered.length)} de ${filtered.length} registros`
                      : `${filtered.length} registros`}
                  </span>
                  {lastFetch && (
                    <span className="text-xs text-slate-600">· actualizado {lastFetch.toLocaleTimeString("es-CO")}</span>
                  )}
                  {newCount > 0 && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400">
                      <Sparkles size={10} />
                      {newCount} nuevo{newCount > 1 ? "s" : ""}
                    </span>
                  )}
                  {loading && <RefreshCw size={13} className="animate-spin text-blue-500" />}
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center gap-1">
                    <button onClick={() => goTo(1)} disabled={currentPage === 1} className="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.08] disabled:opacity-30 transition-colors"><ChevronsLeft size={14} /></button>
                    <button onClick={() => goTo(currentPage - 1)} disabled={currentPage === 1} className="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.08] disabled:opacity-30 transition-colors"><ChevronLeft size={14} /></button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                      .reduce<(number | "…")[]>((acc, p, i, arr) => {
                        if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("…");
                        acc.push(p); return acc;
                      }, [])
                      .map((item, i) =>
                        item === "…" ? (
                          <span key={`e-${i}`} className="px-1 text-xs text-slate-400">…</span>
                        ) : (
                          <button key={item} onClick={() => goTo(item as number)}
                            className={`min-w-[28px] h-7 rounded-lg text-xs font-medium transition-colors ${currentPage === item ? "bg-blue-600 text-white" : "text-slate-500 hover:bg-white/[0.08]"}`}>
                            {item}
                          </button>
                        )
                      )}
                    <button onClick={() => goTo(currentPage + 1)} disabled={currentPage === totalPages} className="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.08] disabled:opacity-30 transition-colors"><ChevronRight size={14} /></button>
                    <button onClick={() => goTo(totalPages)} disabled={currentPage === totalPages} className="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.08] disabled:opacity-30 transition-colors"><ChevronsRight size={14} /></button>
                  </div>
                )}
              </div>
            </div>

            <TodayLeadsWidget leads={filtered} />
          </div>
        )}
      </div>
      )}

      {/* 1. modal detalle desde tabla principal */}
      {selectedLead && <LeadDetailModal lead={selectedLead} onClose={() => { setSelectedLead(null); if (new URLSearchParams(window.location.search).has("lead")) window.history.replaceState(null, "", pathname); }} historyField="etapaActual" />}
    </div>
  );
}
