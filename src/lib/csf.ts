/**
 * Lectura de la Constancia de Situación Fiscal (CSF) emitida por el SAT (personas morales).
 * Se extrae el texto del PDF y se interpretan los campos por sus etiquetas oficiales.
 * Las funciones de interpretación son puras (probadas con Vitest).
 */

export type CsfData = {
  rfc: string;
  razonSocial: string | null;
  regimenCapital: string | null;
  nombreComercial: string | null;
  idCIF: string | null;
  lugarEmision: string | null;
  fechaEmision: string | null; // ISO yyyy-mm-dd
  fechaInicioOperaciones: string | null;
  estatusPadron: string | null;
  domicilio: {
    codigoPostal: string | null;
    tipoVialidad: string | null;
    vialidad: string | null;
    numeroExterior: string | null;
    numeroInterior: string | null;
    colonia: string | null;
    localidad: string | null;
    municipio: string | null;
    entidad: string | null;
    entreCalle: string | null;
    yCalle: string | null;
  };
  domicilioTexto: string | null;
  actividades: { orden: number; actividad: string; porcentaje: number; inicio: string }[];
  regimenes: { regimen: string; inicio: string }[];
  obligaciones: { descripcion: string; vencimiento: string; inicio: string }[];
};

const MESES: Record<string, number> = { ENERO: 1, FEBRERO: 2, MARZO: 3, ABRIL: 4, MAYO: 5, JUNIO: 6, JULIO: 7, AGOSTO: 8, SEPTIEMBRE: 9, SETIEMBRE: 9, OCTUBRE: 10, NOVIEMBRE: 11, DICIEMBRE: 12 };

function fechaLarga(s: string | null | undefined): string | null {
  if (!s) return null;
  const m = s.toUpperCase().match(/(\d{1,2})\s+DE\s+([A-ZÁÉÍÓÚ]+)\s+DE\s+(\d{4})/);
  if (!m || !MESES[m[2]]) return null;
  return `${m[3]}-${String(MESES[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

const clean = (s: string | null | undefined) => {
  const v = s?.replace(/\s+/g, " ").trim();
  return v ? v : null;
};

/** Valor entre una etiqueta y la siguiente etiqueta conocida */
function between(text: string, label: string, nextLabels: string[]): string | null {
  const i = text.indexOf(label);
  if (i < 0) return null;
  const start = i + label.length;
  let end = text.length;
  for (const n of nextLabels) {
    const j = text.indexOf(n, start);
    if (j >= 0 && j < end) end = j;
  }
  return clean(text.slice(start, end));
}

const ADDRESS_LABELS = [
  "Código Postal:",
  "Tipo de Vialidad:",
  "Nombre de Vialidad:",
  "Número Exterior:",
  "Número Interior:",
  "Nombre de la Colonia:",
  "Nombre de la Localidad:",
  "Nombre del Municipio o Demarcación Territorial:",
  "Nombre de la Entidad Federativa:",
  "Entre Calle:",
  "Y Calle:",
  "Correo Electrónico:",
  "Tel. Fijo",
  "Actividades Económicas:",
];

export function parseCsfText(raw: string): CsfData | null {
  const text = raw.replace(/Página \[?\d+\]? de \[?\d+\]?/g, " ").replace(/\s+/g, " ");
  if (!/CONSTANCIA DE SITUACI[OÓ]N FISCAL/i.test(text)) return null;
  const rfc = text.match(/RFC:\s*([A-ZÑ&]{3,4}\d{6}[A-Z\d]{3})/)?.[1];
  if (!rfc) return null;

  const emision = text.match(/Lugar y Fecha de Emisi[oó]n\s+(.+?)\s+A\s+(\d{1,2}\s+DE\s+[A-ZÁÉÍÓÚ]+\s+DE\s+\d{4})/i);
  const d = (l: string) => between(text, l, ADDRESS_LABELS.filter((x) => x !== l));
  const domicilio = {
    codigoPostal: d("Código Postal:"),
    tipoVialidad: d("Tipo de Vialidad:"),
    vialidad: d("Nombre de Vialidad:"),
    numeroExterior: d("Número Exterior:"),
    numeroInterior: d("Número Interior:"),
    colonia: d("Nombre de la Colonia:"),
    localidad: d("Nombre de la Localidad:"),
    municipio: d("Nombre del Municipio o Demarcación Territorial:"),
    entidad: d("Nombre de la Entidad Federativa:"),
    entreCalle: d("Entre Calle:"),
    yCalle: d("Y Calle:"),
  };

  const actText = between(text, "Actividades Económicas:", ["Regímenes:"]) ?? "";
  const actividades = [...actText.replace(/Orden Actividad Económica Porcentaje Fecha Inicio Fecha Fin/i, "").matchAll(/(\d+)\s+(.+?)\s+(\d{1,3})\s+(\d{2}\/\d{2}\/\d{4})/g)].map((m) => ({ orden: Number(m[1]), actividad: m[2].trim(), porcentaje: Number(m[3]), inicio: m[4] }));

  const regText = between(text, "Regímenes:", ["Obligaciones:"]) ?? "";
  const regimenes = [...regText.replace(/Régimen Fecha Inicio Fecha Fin/i, "").matchAll(/(.+?)\s+(\d{2}\/\d{2}\/\d{4})(?:\s+\d{2}\/\d{2}\/\d{4})?/g)].map((m) => ({ regimen: m[1].trim(), inicio: m[2] }));

  const oblText = between(text, "Obligaciones:", ["Sus datos personales", "Cadena Original"]) ?? "";
  const obligaciones = [...oblText.replace(/Descripción de la Obligación Descripción Vencimiento Fecha Inicio Fecha Fin/i, "").matchAll(/(.+?)\s+((?:A más tardar|Dentro de|A mas tardar|Anual|Mensual)[^]*?\.)\s+(\d{2}\/\d{2}\/\d{4})(?:\s+\d{2}\/\d{2}\/\d{4})?/g)].map((m) => ({ descripcion: m[1].trim(), vencimiento: m[2].trim(), inicio: m[3] }));

  const parts = [
    [domicilio.tipoVialidad, domicilio.vialidad, domicilio.numeroExterior].filter(Boolean).join(" "),
    domicilio.numeroInterior && !/^(SIN N[UÚ]MERO|S\/?N|N\/?A)$/i.test(domicilio.numeroInterior) ? `INT. ${domicilio.numeroInterior.replace(/^INT(ERIOR)?\.?\s+/i, "")}` : null,
    domicilio.colonia ? `COL. ${domicilio.colonia}` : null,
    domicilio.localidad && domicilio.localidad !== domicilio.municipio && !/NO ESPECIFICADA/i.test(domicilio.localidad) ? domicilio.localidad : null,
    domicilio.municipio,
    domicilio.entidad,
    domicilio.codigoPostal ? `C.P. ${domicilio.codigoPostal}` : null,
  ].filter(Boolean);

  return {
    rfc,
    razonSocial: between(text, "Denominación/Razón Social:", ["Régimen Capital:", "Nombre Comercial:"]),
    regimenCapital: between(text, "Régimen Capital:", ["Nombre Comercial:", "Fecha inicio de operaciones:"]),
    nombreComercial: between(text, "Nombre Comercial:", ["Fecha inicio de operaciones:"]),
    idCIF: text.match(/idCIF:\s*(\d+)/)?.[1] ?? null,
    lugarEmision: clean(emision?.[1]?.replace(/\s+,/g, ",")),
    fechaEmision: fechaLarga(emision?.[2]),
    fechaInicioOperaciones: fechaLarga(between(text, "Fecha inicio de operaciones:", ["Estatus en el padrón:"])),
    estatusPadron: between(text, "Estatus en el padrón:", ["Fecha de último cambio de estado:", "Datos del domicilio"]),
    domicilio,
    domicilioTexto: parts.length ? parts.join(", ") : null,
    actividades,
    regimenes,
    obligaciones,
  };
}

/** Razón social completa: "OD SOLUTIONS" + "SOCIEDAD ANONIMA DE CAPITAL VARIABLE" → "OD SOLUTIONS SA DE CV" */
export function razonSocialCompleta(c: Pick<CsfData, "razonSocial" | "regimenCapital">): string | null {
  if (!c.razonSocial) return null;
  const abrev: Record<string, string> = {
    "SOCIEDAD ANONIMA DE CAPITAL VARIABLE": "SA DE CV",
    "SOCIEDAD ANONIMA": "SA",
    "SOCIEDAD DE RESPONSABILIDAD LIMITADA DE CAPITAL VARIABLE": "S DE RL DE CV",
    "SOCIEDAD DE RESPONSABILIDAD LIMITADA": "S DE RL",
    "SOCIEDAD ANONIMA PROMOTORA DE INVERSION DE CAPITAL VARIABLE": "SAPI DE CV",
    "SOCIEDAD CIVIL": "SC",
    "ASOCIACION CIVIL": "AC",
  };
  const reg = c.regimenCapital?.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  // Régimen compuesto, p. ej. "SAPI DE CV, SOCIEDAD FINANCIERA DE OBJETO MULTIPLE, ENTIDAD NO REGULADA"
  const partes: Record<string, string> = { "SOCIEDAD FINANCIERA DE OBJETO MULTIPLE": "SOFOM", "ENTIDAD NO REGULADA": "ENR", "ENTIDAD REGULADA": "ER" };
  const suf = reg ? reg.split(/\s*,\s*/).map((x) => abrev[x] ?? partes[x] ?? x).join(", ") : null;
  return suf && !c.razonSocial.toUpperCase().endsWith(suf) ? `${c.razonSocial} ${suf}` : c.razonSocial;
}

/** Extrae el texto de un PDF (servidor). */
export async function pdfText(buf: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join(" ") : text;
}

export async function readCsf(buf: Buffer): Promise<CsfData | null> {
  try {
    return parseCsfText(await pdfText(buf));
  } catch {
    return null;
  }
}
