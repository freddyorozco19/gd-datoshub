"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import type { Lead } from "@/lib/odoo/types";
import type { PresalesTimeline } from "@/lib/odoo/client";
import FilterSelect from "./FilterSelect";
import LeadDetailModal from "./LeadDetailModal";
import { expandAsignaciones } from "./presalesAsignaciones";
import { medir, resumir, RESULTADO_LABEL, REFERENCIA_LABEL, type Medicion, type Referencia, type Resultado } from "./cumplimiento";

/* Cumplimiento de preventa: asignación → fecha límite (Cierre Previsto o Presentación de Oferta) frente a la fecha en que la preventa pasó a CERRADO. */

const PILL: Record<Resultado, string> = {
  a_tiempo: "bg-emerald-500/10 text-emerald-400", tarde: "bg-amber-500/10 text-amber-500", vencida: "bg-rose-500/10 text-rose-400",
  en_plazo: "bg-blue-500/10 text-blue-400", sin_datos: "bg-white/[0.06] text-slate-400", no_aplica: "bg-white/[0.06] text-slate-500",
};
const tono = (v: number) => (v >= 80 ? "#1D9E75" : v >= 60 ? "#EF9F27" : "#E24B4A");
const uniq = (a: string[]) => ["ALL", ...Array.from(new Set(a.filter(Boolean))).sort()];
const hoyISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const num = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("es-CO", { maximumFractionDigits: 1 })} d`);
const panel = "rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4";

export default function CumplimientoView({ leads, loading, error }: { leads: Lead[]; loading: boolean; error: string | null }) {
  const [timeline, setTimeline] = useState<PresalesTimeline | null>(null);
  const [tlError, setTlError] = useState<string | null>(null);
  const [modo, setModo] = useState<"hab" | "cal">("hab");
  const [ref, setRef] = useState<Referencia>("cierre");
  const [anio, setAnio] = useState(() => String(new Date().getFullYear()));
  const [fLinea, setFLinea] = useState("ALL");
  const [fPreventa, setFPreventa] = useState("ALL");
  const [fCompania, setFCompania] = useState("ALL");
  const [persona, setPersona] = useState<string | null>(null);
  const [fRes, setFRes] = useState<Resultado | null>(null);
  const [selected, setSelected] = useState<Lead | null>(null);

  useEffect(() => {
    fetch("/api/presales/timeline")
      .then(async (r) => { if (!r.ok) throw new Error(); setTimeline(await r.json()); })
      .catch(() => setTlError("No se pudo leer el historial de Odoo."));
  }, []);

  const rows = useMemo(() => expandAsignaciones(leads), [leads]);
  const todas = useMemo(() => (timeline ? medir(rows, timeline, hoyISO(), ref) : []), [rows, timeline, ref]);
  const anios = useMemo(() => ["ALL", ...Array.from(new Set(todas.map((m) => m.previsto.slice(0, 4)).filter(Boolean))).sort().reverse()], [todas]);
  const filtradas = useMemo(() => todas.filter((m) =>
    (anio === "ALL" || m.previsto.startsWith(anio)) &&
    (fLinea === "ALL" || m.lead.linea === fLinea) &&
    (fPreventa === "ALL" || m.lead.preventa === fPreventa) &&
    (fCompania === "ALL" || m.lead.compania === fCompania)
  ), [todas, anio, fLinea, fPreventa, fCompania]);

  const total = resumir(filtradas, modo);
  const porPersona = useMemo(() => {
    const g = new Map<string, Medicion[]>();
    for (const m of filtradas) g.set(m.lead.preventa, [...(g.get(m.lead.preventa) ?? []), m]);
    return [...g.entries()].map(([name, ms]) => ({ name, ...resumir(ms, modo) }))
      .filter((p) => p.cumplimiento !== null || p.enPlazo > 0 || p.sinDatos > 0)
      .sort((a, b) => (b.cumplimiento ?? -1) - (a.cumplimiento ?? -1) || b.aTiempo - a.aTiempo);
  }, [filtradas, modo]);

  const orden: Resultado[] = ["vencida", "tarde", "en_plazo", "a_tiempo", "sin_datos", "no_aplica"];
  const detalle = filtradas
    .filter((m) => (!persona || m.lead.preventa === persona) && (!fRes || m.resultado === fRes))
    .sort((a, b) => orden.indexOf(a.resultado) - orden.indexOf(b.resultado) || b.previsto.localeCompare(a.previsto));

  if (error || tlError) return <p className="p-8 text-sm text-center text-rose-500">{error || tlError}</p>;
  if (!timeline || (loading && !leads.length)) {
    return <div className="flex-1 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" /> Cargando…</div>;
  }

  const kpi = (label: string, value: string, sub: string, res: Resultado | null) => (
    <button type="button" onClick={() => { setFRes(res); setPersona(null); }} className={`kpi-click ${panel} text-left cursor-pointer ${res && fRes === res ? "!border-blue-500/60" : ""}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-2xl font-semibold tabular-nums text-slate-100">{value}</p>
      <p className="text-[11px] text-slate-500">{sub}</p>
    </button>
  );
  const th = "py-2 px-2 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap";
  const td = "py-2 px-2 text-right tabular-nums text-slate-300 whitespace-nowrap";

  return (
    <div className="flex-1 overflow-auto px-5 pb-5 pt-2.5 space-y-4 relative">
      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect label="Año (fecha límite)" value={anio} onChange={setAnio} options={anios} widthClass="w-40" />
        <FilterSelect label="Línea" value={fLinea} onChange={setFLinea} options={uniq(todas.map((m) => m.lead.linea))} />
        <FilterSelect label="Preventa" value={fPreventa} onChange={(v) => { setFPreventa(v); setPersona(null); }} options={uniq(todas.map((m) => m.lead.preventa))} widthClass="w-56" />
        <FilterSelect label="Compañía" value={fCompania} onChange={setFCompania} options={uniq(todas.map((m) => m.lead.compania))} widthClass="w-48" />
        <div className="ml-auto flex gap-1" role="group" aria-label="Medir contra">
          {(Object.keys(REFERENCIA_LABEL) as Referencia[]).map((k) => (
            <button key={k} type="button" aria-pressed={ref === k} onClick={() => setRef(k)}
              className={`pill-option px-3 py-2 rounded-lg text-xs font-medium border ${ref === k ? "!border-blue-500/60 !bg-blue-500/10 !text-blue-400" : ""}`}>{REFERENCIA_LABEL[k]}</button>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label="Tipo de días">
          {([["hab", "Días hábiles"], ["cal", "Días calendario"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={modo === k} onClick={() => setModo(k)}
              className={`pill-option px-3 py-2 rounded-lg text-xs font-medium border ${modo === k ? "!border-blue-500/60 !bg-blue-500/10 !text-blue-400" : ""}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpi("Cumplimiento", total.cumplimiento === null ? "—" : `${total.cumplimiento} %`, "a tiempo ÷ (a tiempo + tarde + vencidas)", null)}
        {kpi("A tiempo", String(total.aTiempo), "cerradas en plazo", "a_tiempo")}
        {kpi("Tarde", String(total.tarde), "cerradas después", "tarde")}
        {kpi("Vencidas", String(total.vencidas), "abiertas y pasadas de fecha", "vencida")}
        {kpi("En plazo", String(total.enPlazo), `${total.sinDatos} sin datos para medir`, "en_plazo")}
      </div>

      <div className={`${panel} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead><tr className="border-b border-white/[0.07]">
            <th className={`${th} !text-left`}>Preventa</th><th className={`${th} !text-left w-64`}>Cumplimiento</th>
            <th className={th}>A tiempo</th><th className={th}>Tarde</th><th className={th}>Vencidas</th><th className={th}>En plazo</th>
            <th className={th} title="Promedio de días entre la asignación y la fecha límite">Plazo prom.</th>
            <th className={th} title="Promedio de días entre la asignación y la entrega (o hoy, si está vencida)">Usado prom.</th>
          </tr></thead>
          <tbody>
            {porPersona.map((p) => (
              <tr key={p.name} tabIndex={0} onClick={() => setPersona(persona === p.name ? null : p.name)} onKeyDown={(e) => { if (e.key === "Enter") setPersona(persona === p.name ? null : p.name); }}
                className={`row-hover cursor-pointer border-b border-white/[0.04] ${persona === p.name ? "bg-blue-500/10" : ""}`}>
                <td className="py-2 px-2 font-medium text-slate-200">{p.name}</td>
                <td className="py-2 px-2">
                  <span className="flex items-center gap-2">
                    <span className="flex-1 h-2 rounded-full bg-white/[0.08] overflow-hidden">
                      <span className="block h-full rounded-full" style={{ width: `${p.cumplimiento ?? 0}%`, backgroundColor: tono(p.cumplimiento ?? 0) }} />
                    </span>
                    <span className="w-10 text-right tabular-nums text-slate-300">{p.cumplimiento === null ? "—" : `${p.cumplimiento} %`}</span>
                  </span>
                </td>
                <td className={td}>{p.aTiempo}</td><td className={td}>{p.tarde}</td><td className={td}>{p.vencidas}</td><td className={td}>{p.enPlazo}</td>
                <td className={td}>{num(p.plazo)}</td><td className={td}>{num(p.usado)}</td>
              </tr>
            ))}
            {!porPersona.length && <tr><td colSpan={8} className="py-6 text-center text-slate-500">No hay asignaciones con estos filtros.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className={`${panel} overflow-x-auto`}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-200">
            Asignaciones{persona ? ` · ${persona}` : ""}{fRes ? ` · ${RESULTADO_LABEL[fRes]}` : ""} ({detalle.length})
          </h3>
          {(persona || fRes) && <button type="button" onClick={() => { setPersona(null); setFRes(null); }} className="text-[11px] text-blue-400 hover:underline">Ver todas</button>}
        </div>
        <div className="max-h-[26rem] overflow-y-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-white/[0.07]">
              <th className={`${th} !text-left`}>Lead</th><th className={`${th} !text-left`}>Preventa</th><th className={th}>Asignado</th><th className={th}>{REFERENCIA_LABEL[ref]}</th>
              <th className={th}>Entregado</th><th className={th}>Plazo</th><th className={th}>Usado</th><th className={th}>Resultado</th>
            </tr></thead>
            <tbody>
              {detalle.map((m) => (
                <tr key={m.key} tabIndex={0} onClick={() => setSelected(m.lead)} onKeyDown={(e) => { if (e.key === "Enter") setSelected(m.lead); }}
                  className="row-hover cursor-pointer border-b border-white/[0.04]">
                  <td className="py-2 px-2 max-w-[18rem] truncate font-medium text-slate-200" title={m.lead.nombre}>{m.lead.nombre}</td>
                  <td className="py-2 px-2 max-w-[13rem] truncate text-slate-400" title={m.lead.preventa}>{m.lead.preventa}</td>
                  <td className={td}>{m.asignado || "—"}</td>
                  <td className={td}>{m.previsto || "—"}</td>
                  <td className={td}>{m.entregado || "—"}</td>
                  <td className={td}>{m.plazo ? num(m.plazo[modo]) : "—"}</td>
                  <td className={td}>{m.usado ? num(m.usado[modo]) : "—"}</td>
                  <td className="py-2 px-2 text-right"><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${PILL[m.resultado]}`}>{RESULTADO_LABEL[m.resultado]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Se mide contra la fecha que tiene hoy el lead. Sin datos: falta la fecha de asignación o la fecha límite, o esta es anterior a la asignación. Días hábiles: sin sábados, domingos ni festivos de Colombia.
        </p>
      </div>

      {selected && <LeadDetailModal lead={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
