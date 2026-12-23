"use client";

import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import Topbar from "@/components/layout/Topbar";
import {
  Users, CalendarDays, Plug2,
  Plus, RefreshCw, Search, Clock, CheckCircle2, XCircle, Minus,
  ExternalLink,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid,
} from "recharts";

/* ─── Fallback de carga para vistas con code-splitting ───────────────── */
function ViewLoading() {
  return (
    <div className="flex h-full items-center justify-center bg-[#07070F]">
      <div className="flex items-center gap-3 text-slate-500">
        <RefreshCw size={18} className="animate-spin" />
        <span className="text-sm">Cargando…</span>
      </div>
    </div>
  );
}

/* ─── Vistas pesadas cargadas bajo demanda (chunks separados) ─────────── */
const DashboardView       = dynamic(() => import("@/components/modules/dashboard/DashboardView"),             { loading: ViewLoading });
// ssr:false — la vista depende de la fecha/zona horaria del navegador y carga sus datos en el cliente;
// pre-renderizarla en el servidor (UTC) provoca el error de hidratación #418.
const LeadsView           = dynamic(() => import("@/components/modules/leads/LeadsView"),                     { ssr: false, loading: ViewLoading });
const CMMIView            = dynamic(() => import("@/components/modules/cmmi/CMMIView"),                       { loading: ViewLoading });
const UsuariosView        = dynamic(() => import("@/components/modules/usuarios/UsuariosView"),               { loading: ViewLoading });
const CertificacionesView = dynamic(() => import("@/components/modules/certificaciones/CertificacionesView"), { loading: ViewLoading });
const DatasetView         = dynamic(() => import("@/components/modules/dataset/DatasetView"),                 { ssr: false, loading: ViewLoading });
const ProductosView       = dynamic(() => import("@/components/modules/productos/ProductosView"),               { loading: ViewLoading });

/* ─── DATOS MOCK ─────────────────────────────────────────────────── */

const STAGE_COLORS: Record<string, string> = {
  nuevo:       "bg-blue-500/10 text-blue-400",
  contactado:  "bg-sky-500/10 text-sky-400",
  calificado:  "bg-violet-500/10 text-violet-400",
  propuesta:   "bg-amber-500/10 text-amber-400",
  negociacion: "bg-orange-500/10 text-orange-400",
  ganado:      "bg-emerald-500/10 text-emerald-400",
  perdido:     "bg-white/[0.04] text-slate-500",
};

const mockLeads = [
  { id: "1", name: "Empresa ABC S.A.S",   email: "contacto@abc.com",        company: "Sector Público", stage: "propuesta",   source: "ODOO",   expected_revenue: 45000000  },
  { id: "2", name: "Tech Solutions Ltda", email: "info@techsol.co",          company: "Tecnología",     stage: "calificado",  source: "ODOO",   expected_revenue: 28000000  },
  { id: "3", name: "DataCorp Colombia",   email: "ventas@datacorp.co",       company: "Servicios",      stage: "negociacion", source: "ODOO",   expected_revenue: 120000000 },
  { id: "4", name: "Ministerio de TIC",   email: "compras@mintic.gov.co",    company: "Gobierno",       stage: "nuevo",       source: "Manual", expected_revenue: null      },
];

const mockMeetings = [
  { id: "1", title: "Demo producto - Empresa ABC",  description: "Presentación de la plataforma de analítica", start_at: "2026-05-28T15:00:00", status: "programada", attendees: ["Freddy Orozco", "Cliente ABC"],      lead: "Empresa ABC S.A.S"  },
  { id: "2", title: "Follow-up Tech Solutions",     description: "Revisión de propuesta técnica",              start_at: "2026-05-29T10:00:00", status: "programada", attendees: ["Freddy Orozco", "Tech Solutions"],    lead: "Tech Solutions Ltda" },
  { id: "3", title: "Kickoff DataCorp",             description: "Inicio del proyecto de implementación",      start_at: "2026-05-26T14:00:00", status: "realizada",  attendees: ["Equipo GrowData", "DataCorp"],        lead: "DataCorp Colombia"  },
];

const mockSources = [
  { id: "1", name: "ODOO CRM API",           type: "api",      status: "activa",   last_sync: "2026-05-28T12:00:00", description: "Leads y oportunidades desde ODOO"          },
  { id: "2", name: "BigQuery - DWH Principal",type: "bigquery", status: "activa",   last_sync: "2026-05-28T11:30:00", description: "Data warehouse principal GrowData"          },
  { id: "3", name: "SECOP II - Procesos de Contratación", type: "api", status: "activa", last_sync: "2026-05-28T09:00:00", description: "Consulta de procesos de contratación pública desde SECOP II" },
  { id: "4", name: "Webhook SIGID",           type: "webhook",  status: "error",    last_sync: "2026-05-20T16:00:00", description: "Notificaciones de licitaciones públicas"    },
];

const mockRepos = [
  { id: "1", name: "Listado Certificaciones",  type: "listado",    description: "Registro consolidado de certificaciones activas, vencidas y en proceso por colaborador.", tags: ["certificaciones", "personal", "vigencia"],  owner: "GrowData"      },
  { id: "2", name: "Artifact Tools",           type: "herramienta", description: "Catálogo de herramientas y artefactos tecnológicos empleados en los proyectos de la organización.", tags: ["herramientas", "tecnología", "artefactos"], owner: "Equipo TI"     },
  { id: "3", name: "Consolidado Roles",        type: "roles",      description: "Matriz de roles, responsabilidades y perfiles de acceso por área y proyecto.",              tags: ["roles", "permisos", "accesos"],             owner: "Freddy Orozco" },
  { id: "4", name: "Proveedores",              type: "proveedor",  description: "Directorio de proveedores, servicios contratados, contactos y estado de relación comercial.", tags: ["proveedores", "contratos", "comercial"],    owner: "GrowData"      },
];

const leadsByStage = [
  { stage: "Nuevo",      count: 12 }, { stage: "Contactado", count: 8  },
  { stage: "Calificado", count: 6  }, { stage: "Propuesta",  count: 4  },
  { stage: "Negociación",count: 3  }, { stage: "Ganado",     count: 2  },
];

const revenueByMonth = [
  { mes: "Ene", valor: 45 }, { mes: "Feb", valor: 78 }, { mes: "Mar", valor: 52 },
  { mes: "Abr", valor: 91 }, { mes: "May", valor: 67 },
];

/* ─── HELPERS ────────────────────────────────────────────────────── */

function formatCurrency(value: number | null) {
  if (!value) return "—";
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(value);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es-CO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/* ─── VISTAS ─────────────────────────────────────────────────────── */

// DashboardView se importa desde @/components/modules/dashboard/DashboardView
// LeadsView se importa desde @/components/modules/leads/LeadsView (integración ODOO real)

function ReunionesView() {
  const STATUS_COLORS: Record<string, string> = {
    programada: "bg-blue-500/10 text-blue-400",
    realizada:  "bg-emerald-500/10 text-emerald-400",
    cancelada:  "bg-white/[0.04] text-slate-500",
  };
  return (
    <div className="flex flex-col h-full overflow-auto">
      <Topbar title="Reuniones" subtitle="Gestión de reuniones, pendientes y seguimientos" />
      <main className="flex-1 p-3 sm:p-6 space-y-4">
        <div className="flex justify-end">
          <button className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-500 transition-colors">
            <Plus size={14} /> Nueva reunión
          </button>
        </div>
        <div className="space-y-3">
          {mockMeetings.map((m) => (
            <div key={m.id} className="bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] p-5">
              <div className="flex items-start justify-between gap-3 sm:gap-4">
                <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                  <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">
                    <CalendarDays size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-200">{m.title}</h3>
                    <p className="text-sm text-slate-500 mt-0.5">{m.description}</p>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 mt-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Clock size={12} />{formatDate(m.start_at)}</span>
                      <span className="flex items-start gap-1 min-w-0 break-words"><Users size={12} className="mt-0.5 shrink-0" />{m.attendees.join(", ")}</span>
                    </div>
                    {m.lead && <p className="text-xs text-blue-400 mt-1.5">Lead: {m.lead}</p>}
                  </div>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full shrink-0 ${STATUS_COLORS[m.status]}`}>{m.status}</span>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

function IntegracionesView() {
  const STATUS_ICONS: Record<string, React.ReactNode> = {
    activa:   <CheckCircle2 size={16} className="text-emerald-400" />,
    inactiva: <Minus        size={16} className="text-slate-500"   />,
    error:    <XCircle      size={16} className="text-rose-400"    />,
  };
  const STATUS_COLORS: Record<string, string> = {
    activa:   "bg-emerald-500/10 text-emerald-400",
    inactiva: "bg-white/[0.04] text-slate-500",
    error:    "bg-rose-500/10 text-rose-400",
  };
  const TYPE_COLORS: Record<string, string> = {
    bigquery: "bg-blue-500/10 text-blue-400",
    api:      "bg-violet-500/10 text-violet-400",
    csv:      "bg-amber-500/10 text-amber-400",
    database: "bg-cyan-500/10 text-cyan-400",
    webhook:  "bg-pink-500/10 text-pink-400",
  };
  return (
    <div className="flex flex-col h-full overflow-auto">
      <Topbar title="Integraciones" subtitle="Fuentes de datos conectadas a Grow Data Hub" />
      <main className="flex-1 p-3 sm:p-6 space-y-4">
        <div className="flex justify-end">
          <button className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-500 transition-colors">
            <Plus size={14} /> Nueva integración
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mockSources.map((s) => (
            <div key={s.id} className="bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {STATUS_ICONS[s.status]}
                    <h3 className="font-semibold text-slate-200 truncate">{s.name}</h3>
                  </div>
                  <p className="text-sm text-slate-500 mt-1">{s.description}</p>
                  <div className="flex items-center gap-2 mt-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${TYPE_COLORS[s.type]}`}>{s.type}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[s.status]}`}>{s.status}</span>
                  </div>
                </div>
                <button className="p-2 rounded-lg text-slate-600 hover:bg-white/[0.06] hover:text-slate-400 ml-2 shrink-0 transition-colors">
                  <RefreshCw size={15} />
                </button>
              </div>
              {s.last_sync && <p className="text-xs text-slate-600 mt-3">Última sincronización: {formatDate(s.last_sync)}</p>}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

function ReportesView() {
  const chartTooltip = {
    fontSize: 12,
    borderRadius: 8,
    border: "1px solid rgba(255,255,255,0.08)",
    background: "#111120",
    color: "#e2e8f0",
  };
  return (
    <div className="flex flex-col h-full overflow-auto">
      <Topbar title="Reportes" subtitle="Análisis y visualización de datos de GrowData" />
      <main className="flex-1 p-6 space-y-6">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">Leads por etapa</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={leadsByStage} barSize={28}>
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltip} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">Ingresos esperados (M COP)</h3>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={revenueByMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTooltip} cursor={{ stroke: "rgba(255,255,255,0.06)" }} />
                <Line type="monotone" dataKey="valor" stroke="#6366f1" strokeWidth={2} dot={{ fill: "#6366f1", r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </main>
    </div>
  );
}

function RepositoriosView() {
  const TYPE_COLORS: Record<string, string> = {
    listado:     "bg-blue-500/10 text-blue-400",
    herramienta: "bg-cyan-500/10 text-cyan-400",
    roles:       "bg-violet-500/10 text-violet-400",
    proveedor:   "bg-amber-500/10 text-amber-400",
  };
  return (
    <div className="flex flex-col h-full overflow-auto">
      <Topbar title="Repositorios" subtitle="Catálogo de assets de datos y documentos de GrowData" />
      <main className="flex-1 p-3 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              placeholder="Buscar asset…"
              className="pl-9 pr-4 py-2 rounded-lg border border-white/[0.07] bg-white/[0.04] text-sm text-slate-300 placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 focus:bg-white/[0.06] transition-colors w-64"
            />
          </div>
          <button className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm hover:bg-blue-500 transition-colors">
            <Plus size={14} /> Agregar asset
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {mockRepos.map((r) => (
            <div key={r.id} className="bg-white/[0.04] backdrop-blur-xl rounded-xl border border-white/[0.08] p-5 hover:border-white/[0.14] transition-colors">
              <div className="flex items-start justify-between">
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${TYPE_COLORS[r.type]}`}>{r.type}</span>
                <button className="p-1 text-slate-600 hover:text-slate-400 transition-colors"><ExternalLink size={14} /></button>
              </div>
              <h3 className="font-semibold text-slate-200 mt-3">{r.name}</h3>
              <p className="text-sm text-slate-500 mt-1">{r.description}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {r.tags.map((t) => (
                  <span key={t} className="text-xs px-2 py-0.5 rounded bg-white/[0.05] text-slate-400">#{t}</span>
                ))}
              </div>
              <p className="text-xs text-slate-600 mt-3">{r.owner}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

// CMMIView se importa desde @/components/modules/cmmi/CMMIView (módulo real por verticales)

/* ─── ROUTER PRINCIPAL ───────────────────────────────────────────── */

const VIEWS: Record<string, React.ComponentType> = {
  "/dashboard":       DashboardView as React.ComponentType,
  "/leads":           LeadsView,
  "/reuniones":       ReunionesView,
  "/integraciones":   IntegracionesView,
  "/reportes":        ReportesView,
  "/repositorios":    RepositoriosView,
  "/productos":       ProductosView,
  "/cmmi":            CMMIView,
  "/usuarios":        UsuariosView,
  "/dataset":         DatasetView,
  "/certificaciones": CertificacionesView,
};

export default function PortalPage() {
  const pathname = usePathname();
  // Prefix-match para rutas con sub-segmentos (ej: /certificaciones/microsoft/az-104)
  const View =
    VIEWS[pathname] ??
    (pathname.startsWith('/certificaciones/') ? CertificacionesView :
     pathname.startsWith('/leads/')           ? LeadsView :
     pathname.startsWith('/usuarios/')        ? UsuariosView :
     pathname.startsWith('/dataset/')         ? DatasetView :
     DashboardView);
  return <View />;
}
