/**
 * Utilidades de fecha y zona horaria para AsistControl / Presenxa.
 * Garantiza que en servidores en la nube (Vercel, Render, Docker con TZ=UTC)
 * las fechas y horas se calculen siempre con la zona horaria de la organización (por defecto America/Lima).
 */

export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || "America/Lima";

/**
 * Retorna la fecha local en formato 'YYYY-MM-DD' según la zona horaria especificada.
 * Ejemplo: Si en UTC son las 00:34 del 18 de agosto, pero en Lima son las 19:34 del 17 de agosto,
 * retornará '2026-08-17'.
 */
export function getLocalDateString(
  date: Date | string | number = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;

  // Usar el locale 'en-CA' para obtener formato ISO 'YYYY-MM-DD' garantizado
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(d);
}

/**
 * Retorna un objeto Date que representa la medianoche UTC del día local (para almacenar en columnas @db.Date de Prisma).
 * Ejemplo: '2026-08-17T00:00:00.000Z'
 */
export function getLocalTodayDate(
  date: Date | string | number = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): Date {
  const dateStr = getLocalDateString(date, timeZone);
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Extrae la hora, minuto y segundo locales exactos en la zona horaria especificada.
 */
export function getLocalTimeParts(
  date: Date | string | number = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): { hour: number; minute: number; second: number } {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone || DEFAULT_TIMEZONE,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = formatter.formatToParts(d);
  const hour = Number.parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10);
  const minute = Number.parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
  const second = Number.parseInt(parts.find((p) => p.type === "second")?.value || "0", 10);

  return { hour: hour === 24 ? 0 : hour, minute, second };
}

/**
 * Construye un Date UTC exacto a partir de una fecha calendario ('YYYY-MM-DD') y una hora local ('hour:minute')
 * en la zona horaria indicada, independientemente de la zona horaria del servidor.
 */
export function buildZonedDateTime(
  baseDateStr: string,
  hour: number,
  minute: number,
  timeZone: string = DEFAULT_TIMEZONE,
  dayOffset = 0
): Date {
  const [year, month, day] = baseDateStr.split("-").map(Number);
  const targetLocalMs = Date.UTC(year, month - 1, day + dayOffset, hour, minute, 0, 0);
  const utcGuess = new Date(targetLocalMs);

  const shownDateStr = getLocalDateString(utcGuess, timeZone);
  const [ly, lm, ld] = shownDateStr.split("-").map(Number);
  const { hour: lh, minute: lmin, second: lsec } = getLocalTimeParts(utcGuess, timeZone);
  const shownLocalMs = Date.UTC(ly, lm - 1, ld, lh, lmin, lsec, 0);

  return new Date(utcGuess.getTime() + (targetLocalMs - shownLocalMs));
}

/**
 * Formatea una fecha u hora según la zona horaria local.
 * Soporta patrones comunes: 'HH:mm', 'HH:mm:ss', 'yyyy-MM-dd', 'dd/MM/yyyy HH:mm'.
 */
export function formatLocalTime(
  date: Date | string | number = new Date(),
  formatPattern: "HH:mm" | "HH:mm:ss" | "yyyy-MM-dd" | "dd/MM/yyyy" | "dd/MM/yyyy HH:mm" = "HH:mm:ss",
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  const tz = timeZone || DEFAULT_TIMEZONE;

  const dateStr = getLocalDateString(d, tz); // YYYY-MM-DD
  const [year, month, day] = dateStr.split("-");
  const { hour, minute, second } = getLocalTimeParts(d, tz);

  const pad = (n: number) => String(n).padStart(2, "0");
  const hh = pad(hour);
  const mm = pad(minute);
  const ss = pad(second);

  switch (formatPattern) {
    case "HH:mm":
      return `${hh}:${mm}`;
    case "HH:mm:ss":
      return `${hh}:${mm}:${ss}`;
    case "yyyy-MM-dd":
      return dateStr;
    case "dd/MM/yyyy":
      return `${day}/${month}/${year}`;
    case "dd/MM/yyyy HH:mm":
      return `${day}/${month}/${year} ${hh}:${mm}`;
    default:
      return `${hh}:${mm}:${ss}`;
  }
}

export interface OvertimeScheduleInfo {
  entryHour?: number;
  entryMinute?: number;
  exitHour: number;
  exitMinute: number;
  isSplit?: boolean;
  crossesMidnight?: boolean;
  exitHour2?: number | null;
  exitMinute2?: number | null;
}

/**
 * Calcula los minutos de sobretiempo (horas extras) a partir de la hora real de salida
 * comparada contra el horario programado. Umbral mínimo: 15 minutos.
 * Soporta turnos nocturnos y salidas que cruzan la medianoche (ej. salida 23:00 -> marca 00:45).
 */
export function computeOvertime(
  exitDate: Date,
  schedule: OvertimeScheduleInfo | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
  minThresholdMinutes = 15,
  entryDate?: Date | null,
  shiftDateStr?: string | null
): { overtimeMinutes: number; overtimeStatus: "NONE" | "PENDING" } {
  if (!schedule) {
    return { overtimeMinutes: 0, overtimeStatus: "NONE" };
  }

  const targetHour =
    schedule.isSplit && schedule.exitHour2 !== null && schedule.exitHour2 !== undefined
      ? schedule.exitHour2
      : schedule.exitHour;
  const targetMinute =
    schedule.isSplit && schedule.exitHour2 !== null && schedule.exitHour2 !== undefined
      ? (schedule.exitMinute2 ?? 0)
      : schedule.exitMinute;

  const scheduledExitMins = targetHour * 60 + targetMinute;

  if (shiftDateStr || entryDate) {
    const hasEntryHours =
      typeof schedule.entryHour === "number" && typeof schedule.entryMinute === "number";
    const entryLocalParts = entryDate ? getLocalTimeParts(entryDate, timeZone) : null;
    const actualEntryMins = entryLocalParts
      ? entryLocalParts.hour * 60 + entryLocalParts.minute
      : 0;
    const entryMins = hasEntryHours
      ? schedule.entryHour! * 60 + schedule.entryMinute!
      : actualEntryMins;
    const isOvernight = Boolean(schedule.crossesMidnight) || scheduledExitMins <= entryMins;

    let baseDateStr: string;
    let dayOffset: number;

    if (shiftDateStr) {
      baseDateStr = shiftDateStr;
      dayOffset = isOvernight ? 1 : 0;
    } else {
      baseDateStr = getLocalDateString(entryDate!, timeZone);
      // Si el turno es nocturno (ej. 23:30 -> 07:30) pero el empleado entró tarde después de medianoche (00:05),
      // entryDate ya pertenece al día +1, por lo que la salida esperada ocurre ese mismo día (dayOffset = 0).
      const arrivedPostMidnight =
        isOvernight && hasEntryHours && actualEntryMins - entryMins < -720;
      dayOffset = isOvernight && !arrivedPostMidnight ? 1 : 0;
    }

    const scheduledExitDate = buildZonedDateTime(
      baseDateStr,
      targetHour,
      targetMinute,
      timeZone,
      dayOffset
    );
    const diff = Math.round((exitDate.getTime() - scheduledExitDate.getTime()) / 60000);
    if (diff >= minThresholdMinutes) {
      return { overtimeMinutes: diff, overtimeStatus: "PENDING" };
    }
    return { overtimeMinutes: 0, overtimeStatus: "NONE" };
  }

  const { hour, minute } = getLocalTimeParts(exitDate, timeZone);
  const actualExitMins = hour * 60 + minute;

  let diff = actualExitMins - scheduledExitMins;
  // Si el turno terminaba tarde (ej. 23:00) y la salida real cruzó la medianoche (ej. 00:45)
  if (diff < -720) {
    diff += 24 * 60;
  }

  if (diff >= minThresholdMinutes) {
    return { overtimeMinutes: diff, overtimeStatus: "PENDING" };
  }

  return { overtimeMinutes: 0, overtimeStatus: "NONE" };
}
