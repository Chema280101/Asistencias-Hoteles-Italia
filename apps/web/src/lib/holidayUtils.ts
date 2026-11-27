export interface HolidayRecord {
  name: string;
  date: Date | string;
  locationId: string | null;
}

export interface HolidayLookup {
  findHolidayName: (date: Date | string, locationId?: string | null) => string | null;
}

const WORKED_HOLIDAY_STATUSES = new Set([
  "PRESENTE",
  "TARDE",
  "JUSTIFICADO",
  "INCOMPLETO",
]);

/**
 * Extracts YYYY-MM-DD safely from a Prisma @db.Date or ISO string without local TZ shift.
 */
export function toDateOnlyKey(date: Date | string): string {
  if (typeof date === "string") {
    return date.slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

/**
 * Formats a @db.Date or ISO string as DD/MM without local TZ shift.
 */
export function formatHolidayShortDate(date: Date | string): string {
  const key = toDateOnlyKey(date);
  const [, month, day] = key.split("-");
  return `${day}/${month}`;
}

/**
 * Formats a @db.Date or ISO string as DD/MM/YYYY without local TZ shift.
 */
export function formatHolidayFullDate(date: Date | string): string {
  const key = toDateOnlyKey(date);
  const [year, month, day] = key.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Builds an O(1) lookup for active organization/location holidays.
 * Location-specific holidays take precedence over organization-wide holidays on the same date.
 */
export function buildHolidayLookup(holidays: HolidayRecord[]): HolidayLookup {
  const globalByDate = new Map<string, string>();
  const locationByDate = new Map<string, string>();

  for (const h of holidays) {
    const dateKey = toDateOnlyKey(h.date);
    if (h.locationId) {
      locationByDate.set(`${dateKey}:${h.locationId}`, h.name);
    } else {
      globalByDate.set(dateKey, h.name);
    }
  }

  return {
    findHolidayName(date: Date | string, locationId?: string | null): string | null {
      const dateKey = toDateOnlyKey(date);
      if (locationId) {
        const locMatch = locationByDate.get(`${dateKey}:${locationId}`);
        if (locMatch) return locMatch;
      }
      return globalByDate.get(dateKey) ?? null;
    },
  };
}

/**
 * Determines whether an attendance record represents an employee actually working on a holiday
 * (eligible for holiday surcharge / extra pay).
 */
export function isWorkedHolidayAttendance(
  att: {
    status: string;
    entryTime?: Date | string | null;
    entryTime2?: Date | string | null;
    workedMinutes?: number | null;
  },
  holidayName: string | null
): boolean {
  if (!holidayName) return false;
  if (!WORKED_HOLIDAY_STATUSES.has(att.status)) return false;
  return Boolean(att.entryTime || att.entryTime2 || (att.workedMinutes && att.workedMinutes > 0));
}
