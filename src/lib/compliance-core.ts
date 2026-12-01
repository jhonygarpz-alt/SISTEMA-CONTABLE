/**
 * Motor del semáforo de cumplimiento (funciones puras, sin acceso a BD → probadas con Vitest).
 *
 * VERDE    información completa y vigente (documento VALIDADO)
 * AMARILLO pendiente: en revisión, borrador/rechazado dentro de plazo, próximo a vencer
 * ROJO     vencida o fuera de plazo (sin documento validado después de la fecha límite / vigencia expirada)
 * GRIS     sin registrar (aún no exigible)
 *
 * EVENTUAL (pedimentos, actos de autoridad, auditoría): no genera entregables exigibles; el semáforo
 * refleja los asuntos abiertos (pendientes de validar / con fecha límite vencida).
 *
 * % cumplimiento = periodos en VERDE / periodos exigibles.
 */
export type Light = "VERDE" | "AMARILLO" | "ROJO" | "GRIS";
export type PeriodicityLite = "MENSUAL" | "TRIMESTRAL" | "ANUAL" | "VIGENCIA" | "EVENTUAL";
export type DocStatusLite = "BORRADOR" | "EN_REVISION" | "VALIDADO" | "RECHAZADO";

export type DocLite = {
  fiscalYear: number;
  month: number | null;
  status: DocStatusLite;
  expiresAt: Date | null;
};

export type PeriodResult = { key: string; month: number | null; light: Light; required: boolean; deadline: Date | null; reason: string };
export type CategoryResult = { light: Light; required: number; fulfilled: number; pct: number | null; periods: PeriodResult[] };

export type EvalOptions = {
  periodicity: PeriodicityLite;
  year: number;
  /** meses a evaluar (sólo MENSUAL). Si se omite: todos los meses iniciados del ejercicio. */
  months?: number[];
  dueDay: number; // día límite del mes siguiente (MENSUAL)
  annualDueMonth?: number; // mes del ejercicio siguiente (ANUAL)
  now?: Date;
  /** días antes de la fecha límite / vigencia en que se marca AMARILLO */
  warnDays?: number;
  expiringDays?: number;
};

const RANK: Record<Light, number> = { ROJO: 3, AMARILLO: 2, VERDE: 1, GRIS: 0 };

export function worst(lights: Light[]): Light {
  if (!lights.length) return "GRIS";
  return lights.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "GRIS" as Light);
}

export function monthsStarted(year: number, now = new Date()): number[] {
  const y = now.getFullYear();
  const last = year < y ? 12 : year === y ? now.getMonth() + 1 : 0;
  return Array.from({ length: last }, (_, i) => i + 1);
}

function evalDeliverable(docs: DocLite[], deadline: Date, now: Date, warnDays: number): Omit<PeriodResult, "key" | "month"> {
  const passed = now > deadline;
  if (docs.some((d) => d.status === "VALIDADO")) return { light: "VERDE", required: true, deadline, reason: "Validado" };
  if (docs.some((d) => d.status === "EN_REVISION")) return { light: "AMARILLO", required: true, deadline, reason: "En revisión" };
  if (docs.length) {
    return passed
      ? { light: "ROJO", required: true, deadline, reason: "Fuera de plazo (sin validar)" }
      : { light: "AMARILLO", required: true, deadline, reason: "Pendiente de enviar a revisión" };
  }
  if (passed) return { light: "ROJO", required: true, deadline, reason: "Sin entregar – plazo vencido" };
  const daysLeft = (deadline.getTime() - now.getTime()) / 86400000;
  if (daysLeft <= warnDays) return { light: "AMARILLO", required: false, deadline, reason: "Próximo a vencer" };
  return { light: "GRIS", required: false, deadline, reason: "Sin registrar" };
}

export function evaluateCategory(docs: DocLite[], o: EvalOptions): CategoryResult {
  const now = o.now ?? new Date();
  const warn = o.warnDays ?? 7;
  const expiring = o.expiringDays ?? 30;
  const periods: PeriodResult[] = [];

  if (o.periodicity === "MENSUAL") {
    const months = o.months ?? monthsStarted(o.year, now);
    for (const m of months) {
      const deadline = new Date(o.year, m, o.dueDay, 23, 59, 59); // mes siguiente (índice 0-based = m)
      const r = evalDeliverable(docs.filter((d) => d.fiscalYear === o.year && d.month === m), deadline, now, warn);
      periods.push({ key: `${o.year}-${m}`, month: m, ...r });
    }
  } else if (o.periodicity === "TRIMESTRAL") {
    // Trimestres iniciados; fecha límite: día configurado del mes siguiente al cierre del trimestre
    const started = monthsStarted(o.year, now);
    const quarters = o.months?.length ? [...new Set(o.months.map((m) => Math.ceil(m / 3)))] : [...new Set(started.map((m) => Math.ceil(m / 3)))];
    for (const q of quarters) {
      const deadline = new Date(o.year, q * 3, o.dueDay, 23, 59, 59);
      const r = evalDeliverable(docs.filter((d) => d.fiscalYear === o.year && d.month != null && Math.ceil(d.month / 3) === q), deadline, now, Math.max(warn, 15));
      periods.push({ key: `${o.year}-T${q}`, month: q * 3, ...r });
    }
  } else if (o.periodicity === "ANUAL") {
    if (o.year <= now.getFullYear()) {
      const deadline = new Date(o.year + 1, o.annualDueMonth ?? 3, 0, 23, 59, 59); // último día del mes indicado
      const r = evalDeliverable(docs.filter((d) => d.fiscalYear === o.year), deadline, now, Math.max(warn, 30));
      periods.push({ key: `${o.year}`, month: null, ...r });
    }
  } else if (o.periodicity === "EVENTUAL") {
    const yearDocs = docs.filter((d) => d.fiscalYear === o.year);
    const open = yearDocs.filter((d) => d.status !== "VALIDADO");
    const overdue = open.filter((d) => d.expiresAt && d.expiresAt < now);
    if (yearDocs.length)
      periods.push({
        key: `${o.year}-evento`,
        month: null,
        required: false,
        deadline: null,
        light: overdue.length ? "ROJO" : open.length ? "AMARILLO" : "VERDE",
        reason: overdue.length ? `${overdue.length} asunto(s) con fecha límite vencida` : open.length ? `${open.length} asunto(s) en proceso` : `${yearDocs.length} registro(s) atendidos`,
      });
  } else {
    // VIGENCIA: se considera el documento validado más reciente de cualquier ejercicio
    const validated = docs.filter((d) => d.status === "VALIDADO");
    const pending = docs.some((d) => d.status === "EN_REVISION" || d.status === "BORRADOR");
    let r: Omit<PeriodResult, "key" | "month">;
    if (validated.length) {
      const best = validated.reduce((a, b) => {
        const ea = a.expiresAt?.getTime() ?? Infinity;
        const eb = b.expiresAt?.getTime() ?? Infinity;
        return eb > ea ? b : a;
      });
      const exp = best.expiresAt;
      if (!exp) r = { light: "VERDE", required: true, deadline: null, reason: "Vigente" };
      else if (exp < now) r = pending ? { light: "AMARILLO", required: true, deadline: exp, reason: "Vencido – renovación en revisión" } : { light: "ROJO", required: true, deadline: exp, reason: "Vencido" };
      else if ((exp.getTime() - now.getTime()) / 86400000 <= expiring) r = { light: "AMARILLO", required: true, deadline: exp, reason: "Próximo a vencer" };
      else r = { light: "VERDE", required: true, deadline: exp, reason: "Vigente" };
    } else if (pending) r = { light: "AMARILLO", required: true, deadline: null, reason: "En revisión" };
    else if (docs.length) r = { light: "ROJO", required: true, deadline: null, reason: "Rechazado – sin documento vigente" };
    else r = { light: "GRIS", required: true, deadline: null, reason: "Sin registrar" };
    periods.push({ key: "vigencia", month: null, ...r });
  }

  const required = periods.filter((p) => p.required).length;
  const fulfilled = periods.filter((p) => p.required && p.light === "VERDE").length;
  const nonGray = periods.filter((p) => p.light !== "GRIS").map((p) => p.light);
  const light: Light = nonGray.length ? worst(nonGray) : "GRIS";
  return { light, required, fulfilled, pct: required ? (fulfilled / required) * 100 : null, periods };
}

export function pct(fulfilled: number, required: number) {
  return required ? (fulfilled / required) * 100 : null;
}

/**
 * Semáforo agregado (empresa, módulo o consolidado): se basa en el % de cumplimiento para
 * no marcar en rojo a toda una empresa por un solo entregable atrasado.
 *  ≥ 95% y sin rojos → VERDE · ≥ 80% → AMARILLO · < 80% → ROJO · sin exigibles → GRIS
 */
export function aggregateLight(p: number | null, anyRed = false): Light {
  if (p == null) return "GRIS";
  if (p >= 95 && !anyRed) return "VERDE";
  if (p >= 80) return "AMARILLO";
  return "ROJO";
}
