import type { Lead } from "@/lib/odoo/types";
import type { PresalesTimeline } from "@/lib/odoo/client";
import { diasCalendario, diasHabiles } from "@/lib/festivos";
import { eventMatcher, rowKey } from "./presalesAsignaciones";

/* Cumplimiento de preventa: cada asignación (lead + preventa + línea) se compara contra una fecha límite
   del lead: el Cierre Previsto o la Fecha Presentación de Oferta.
   Entrega = primer paso de ABIERTO a CERRADO desde la asignación. */

export type Resultado = "a_tiempo" | "tarde" | "vencida" | "en_plazo" | "sin_datos" | "no_aplica";
export const RESULTADO_LABEL: Record<Resultado, string> = {
  a_tiempo: "A tiempo", tarde: "Tarde", vencida: "Vencida", en_plazo: "En plazo", sin_datos: "Sin datos", no_aplica: "No aplica",
};

export type Referencia = "cierre" | "oferta";
export const REFERENCIA_LABEL: Record<Referencia, string> = { cierre: "Cierre previsto", oferta: "Presentación de oferta" };

export interface Medicion {
  key: string;
  lead: Lead;
  asignado: string;            // fecha de asignación a preventa
  previsto: string;            // fecha límite actual según la referencia elegida
  entregado: string;
  resultado: Resultado;
  plazo: { cal: number; hab: number } | null;
  usado: { cal: number; hab: number } | null;
}

const dia = (s: string | undefined) => (s ?? "").slice(0, 10);
const dias = (a: string, b: string) => ({ cal: diasCalendario(a, b), hab: diasHabiles(a, b) });

export function medir(rows: Lead[], timeline: PresalesTimeline, hoy: string, ref: Referencia): Medicion[] {
  const match = eventMatcher(rows);
  const closes = new Map<string, string[]>();   // fila → fechas de entrega, en orden
  for (const c of timeline.closes) {
    const l = match(c.leadId, c.slot);
    if (l) closes.set(rowKey(l), [...(closes.get(rowKey(l)) ?? []), dia(c.date)]);
  }
  return rows.filter((l) => l.preventa).map((lead): Medicion => {
    const asignado = dia(lead.fechaAsignacion);
    const previsto = dia(ref === "cierre" ? lead.cierreEsperado : lead.fechaPresentacion);
    const entregado = asignado ? (closes.get(rowKey(lead)) ?? []).find((d) => d >= asignado) ?? "" : "";
    const base = { key: rowKey(lead), lead, asignado, previsto, entregado };
    if (!asignado || !previsto || previsto < asignado) return { ...base, resultado: "sin_datos", plazo: null, usado: null };
    const plazo = dias(asignado, previsto);
    if (entregado) return { ...base, resultado: entregado <= previsto ? "a_tiempo" : "tarde", plazo, usado: dias(asignado, entregado) };
    const abierto = lead.etapaPreventa.trim().toLowerCase() === "abierto" && lead.activo;
    if (!abierto) return { ...base, resultado: "no_aplica", plazo, usado: null };
    return { ...base, resultado: hoy > previsto ? "vencida" : "en_plazo", plazo, usado: dias(asignado, hoy) };
  });
}

export function resumir(ms: Medicion[], modo: "cal" | "hab") {
  const n = (r: Resultado) => ms.filter((m) => m.resultado === r).length;
  const prom = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const aTiempo = n("a_tiempo"), tarde = n("tarde"), vencidas = n("vencida");
  const base = aTiempo + tarde + vencidas;
  const medidas = ms.filter((m) => m.resultado === "a_tiempo" || m.resultado === "tarde" || m.resultado === "vencida");
  return {
    aTiempo, tarde, vencidas, enPlazo: n("en_plazo"), sinDatos: n("sin_datos"),
    cumplimiento: base ? Math.round((aTiempo / base) * 100) : null,
    plazo: prom(medidas.map((m) => m.plazo![modo])),
    usado: prom(medidas.map((m) => m.usado![modo])),
  };
}
