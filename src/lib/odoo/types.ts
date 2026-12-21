export interface OdooAttachment {
  id:        number;
  name:      string;
  mimetype:  string;
  file_size: number;
}

// Respuesta cruda de ODOO (many2one = [id, nombre] | false)
export interface OdooLead {
  id: number;
  active: boolean;
  name: string;
  email_from: string | false;
  phone: string | false;
  partner_id: [number, string] | false;
  user_id: [number, string] | false;
  x_studio_linea: string | false;
  x_studio_etapa_actual: string | false;
  team_id: [number, string] | false;
  x_studio_tipo_de_oportunidad: string | false;
  x_studio_fabricante_otro: string | false;
  x_studio_edopreventa: string | false;
  x_studio_preventa: [number, string] | false;
  // la preventa se separó por línea: 1 = Consultoría (los campos originales), 2 = Datos y SI, 3 = TI
  x_por_partic_comercial?: number | false;
  x_studio_preventa2?: [number, string] | false;
  x_studio_preventa3?: [number, string] | false;
  x_studio_edopreventa2?: string | false;
  x_studio_edopreventa3?: string | false;
  x_studio_fecha_asignacion_preventa?: string | false;
  x_studio_fecha_asignacion_preventa2?: string | false;
  x_studio_fecha_asignacion_preventa3?: string | false;
  x_studio_linea2?: string | false;
  x_studio_linea3?: string | false;
  create_date: string;
  expected_revenue: number;
  x_studio_consultoria_cop: number | false;
  x_studio_datos_cop: number | false;
  x_studio_ti_cop: number | false;
  x_studio_alcance: string | false;
  x_studio_objeto: string | false;
  date_deadline: string | false;
  x_studio_fecha_efectiva_de_cierre: string | false;
  date_closed: string | false;
  x_studio_fecha_present_oferta?: string | false;
  write_date: string;
  x_studio_tipo_de_producto: string | false;
  x_studio_proyecto: string | false;
  won_status: "won" | "lost" | false;
  company_id: [number, string] | false;
}

// Modelo normalizado para el frontend
/** Preventa de un lead en una línea concreta. slot 1 = Consultoría, 2 = Datos y SI, 3 = TI. */
export interface Asignacion {
  slot: 1 | 2 | 3;
  linea: string;   // slot 1 (campo original de preventa, general): las líneas del lead; slots 2 y 3: Datos y SI / TI
  preventa: string;
  estado: string;
  fechaAsignacion: string;
}

export interface Lead {
  id: number;
  activo: boolean;
  nombre: string;
  correo: string;
  telefono: string;
  cliente: string;
  comercial: string;
  linea: string;
  etapa: string;
  equipoVentas: string;
  tipoOportunidad: string;
  fabricante: string;
  etapaPreventa: string;
  preventa: string;
  fechaCreacion: string;
  ingresosEsperados: number;
  consultoriaCOP: number;
  datosCOP: number;
  tiCOP: number;
  alcance: string;
  objeto: string;
  cierreEsperado: string;
  fechaEfectivaCierre: string;
  fechaCierre: string;
  fechaPresentacion?: string;       // x_studio_fecha_present_oferta (GMT-5)
  ultimaModificacion: string;   // write_date ajustado GMT-5
  tipoCliente: string;
  tipoVenta:   string;
  ganado:      string;
  adjuntos:    number;
  compania:    string;   // company_id de Odoo: GROW DATA SAS (COP) o GROW DATA INTERNATIONAL SA (USD)
  comercialPct: number | null;      // % de participación del comercial principal (0–1)
  comercialesApoyo: { nombre: string; pct: number }[];   // comerciales de apoyo y su % de participación (0–1)
  lineas: string[];                 // líneas de negocio del lead (puede tener varias: Consultoría, Datos y SI, TI)
  asignaciones: Asignacion[];       // una por línea con preventa o estado de preventa
  slot?: 1 | 2 | 3;                 // solo en las filas que arma Presales (una por asignación)
  fechaAsignacion?: string;         // idem: fecha de asignación de esa preventa (GMT-5)
}

// Metadatos de un campo de un modelo de Odoo (resultado de fields_get), para la página Dataset
export interface OdooFieldMeta {
  name: string;                       // nombre técnico, ej. x_studio_etapa_actual
  label: string;                      // etiqueta visible en Odoo
  type: string;                       // char, integer, many2one, selection, binary…
  relation?: string;                  // modelo relacionado (many2one / one2many / many2many)
  selection?: [string, string][];     // valores posibles (selection)
  stored: boolean;                    // false = campo calculado sin columna (no ordenable)
  required: boolean;
  readonly: boolean;
  custom: boolean;                    // campo personalizado de Odoo Studio (x_…)
  heavy: boolean;                     // binario: se excluye por defecto
}

// Entrada del chatter de una oportunidad (mail.message): nota, mensaje, correo, cambio de campos o evento del sistema
export type LeadNoteKind = "note" | "message" | "email" | "change" | "system";
export interface LeadNote {
  id: number;
  date: string;                 // fecha en UTC tal como la entrega Odoo ("YYYY-MM-DD HH:mm:ss")
  author: string;               // sin la razón social que Odoo antepone
  kind: LeadNoteKind;
  kindLabel: string;            // "Nota", "Mensaje", "Correo enviado", "Cambio", "Opportunity Created"…
  subject: string;
  body: string;                 // texto plano (el HTML de Odoo se convierte en el servidor)
  changes: { field: string; from: string; to: string }[];
  attachments: { id: number; name: string }[];
  replyTo: number | null;       // id del mensaje al que responde
}
