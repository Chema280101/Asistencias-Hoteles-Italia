import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { AttendanceStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  parseISO,
  format,
} from "date-fns";
import { es } from "date-fns/locale";
import { buildHolidayLookup, isWorkedHolidayAttendance } from "@/lib/holidayUtils";

// GET /api/reports/detailed?period=TODAY|WEEK|MONTH|CUSTOM&startDate=...&endDate=...&locationId=...&role=...
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const userRole = (session.user as any)?.role;
  const supervisorLocationId = (session.user as any)?.locationId;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(userRole)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") || "MONTH";
  const startDateParam = searchParams.get("startDate");
  const endDateParam = searchParams.get("endDate");
  const rawLocationId = searchParams.get("locationId");
  const locationId =
    userRole === "SUPERVISOR" && supervisorLocationId ? supervisorLocationId : rawLocationId;
  const departmentId = searchParams.get("departmentId");
  const roleParam = searchParams.get("role");
  const userId = searchParams.get("userId");

  const now = new Date();
  let start: Date;
  let end: Date;
  let periodLabel = "";

  switch (period) {
    case "TODAY":
      start = startOfDay(now);
      end = endOfDay(now);
      periodLabel = `Diario: ${format(now, "dd 'de' MMMM, yyyy", { locale: es })}`;
      break;

    case "WEEK":
      start = startOfWeek(now, { weekStartsOn: 1 });
      end = endOfWeek(now, { weekStartsOn: 1 });
      periodLabel = `Semanal: Del ${format(start, "dd/MM/yyyy")} al ${format(end, "dd/MM/yyyy")}`;
      break;

    case "MONTH":
      if (startDateParam && startDateParam.length === 7) {
        const [y, m] = startDateParam.split("-").map(Number);
        start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
        end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      } else {
        start = startOfMonth(now);
        end = endOfMonth(now);
      }
      periodLabel = `Mensual: ${format(start, "MMMM yyyy", { locale: es }).toUpperCase()}`;
      break;

    case "CUSTOM":
    default:
      if (startDateParam && endDateParam) {
        const sClean = startDateParam.split("T")[0];
        const eClean = endDateParam.split("T")[0];
        start = new Date(`${sClean}T00:00:00.000Z`);
        end = new Date(`${eClean}T23:59:59.999Z`);
        periodLabel = `Periodo: Del ${sClean.split("-").reverse().join("/")} al ${eClean.split("-").reverse().join("/")}`;
      } else {
        start = startOfMonth(now);
        end = endOfMonth(now);
        periodLabel = `Mensual: ${format(start, "MMMM yyyy", { locale: es }).toUpperCase()}`;
      }
      break;
  }

  const userWhere: any = {
    organizationId: session.user.organizationId,
  };
  if (roleParam && roleParam !== "ALL") {
    userWhere.role = roleParam;
  }
  if (departmentId && departmentId !== "ALL") {
    userWhere.departmentId = departmentId;
  }
  if (userId && userId !== "ALL") {
    userWhere.id = userId;
  }

  const where: any = {
    user: userWhere,
    date: {
      gte: start,
      lte: end,
    },
  };

  if (locationId && locationId !== "ALL") {
    where.locationId = locationId;
  }

  try {
    const [organization, attendances, targetUser, holidays] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: session.user.organizationId },
        select: {
          id: true,
          name: true,
          type: true,
          slug: true,
          logoUrl: true,
          settings: true,
        },
      }),
      prisma.attendance.findMany({
        where,
        orderBy: [{ date: "asc" }, { entryTime: "asc" }],
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              documentId: true,
              role: true,
            },
          },
          location: {
            select: {
              id: true,
              name: true,
            },
          },
          location2: {
            select: {
              id: true,
              name: true,
            },
          },
          department: {
            select: {
              id: true,
              name: true,
            },
          },
          kiosk: {
            select: {
              name: true,
            },
          },
        },
      }),
      userId && userId !== "ALL"
        ? prisma.user.findFirst({
            where: {
              id: userId,
              organizationId: session.user.organizationId,
            },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              documentId: true,
              email: true,
              role: true,
              department: { select: { id: true, name: true } },
              location: { select: { id: true, name: true } },
            },
          })
        : Promise.resolve(null),
      prisma.holiday.findMany({
        where: {
          organizationId: session.user.organizationId,
          isActive: true,
          date: { gte: start, lte: end },
        },
        select: {
          name: true,
          date: true,
          locationId: true,
        },
      }),
    ]);

    const holidayLookup = buildHolidayLookup(holidays);
    const enrichedAttendances = attendances.map((a) => {
      const holidayName = holidayLookup.findHolidayName(a.date, a.locationId);
      const isWorkedHoliday = isWorkedHolidayAttendance(a, holidayName);
      return {
        ...a,
        holidayName,
        isWorkedHoliday,
      };
    });

    const workedHolidayCount = enrichedAttendances.filter((a) => a.isWorkedHoliday).length;
    const workedHolidayMinutes = enrichedAttendances.reduce(
      (acc, a) => acc + (a.isWorkedHoliday ? a.workedMinutes || 0 : 0),
      0
    );

    const totalRecords = attendances.length;
    const presentCount = attendances.filter(
      (a) => a.status === AttendanceStatus.PRESENTE
    ).length;
    const lateCount = attendances.filter(
      (a) => a.status === AttendanceStatus.TARDE
    ).length;
    const absentCount = attendances.filter(
      (a) => a.status === AttendanceStatus.AUSENTE
    ).length;
    const abandonedCount = attendances.filter(
      (a) => a.status === AttendanceStatus.ABANDONO_PUESTO
    ).length;
    const justifiedCount = attendances.filter(
      (a) =>
        a.status === AttendanceStatus.JUSTIFICADO ||
        a.status === AttendanceStatus.PERMISO ||
        a.status === AttendanceStatus.VACACIONES ||
        a.status === AttendanceStatus.DESCANSO_MEDICO
    ).length;

    const totalLateMinutes = attendances.reduce(
      (acc, a) => acc + (a.status === AttendanceStatus.TARDE ? a.lateMinutes || 0 : 0),
      0
    );

    const totalWorkedMinutes = attendances.reduce(
      (acc, a) => acc + (a.workedMinutes || 0),
      0
    );

    const totalAttended = presentCount + lateCount;
    const punctualPercentage =
      totalAttended > 0 ? Math.round((presentCount / totalAttended) * 100) : 0;

    const EXEMPT_STATUSES = new Set<AttendanceStatus>([
      AttendanceStatus.FERIADO,
      AttendanceStatus.DIA_LIBRE,
      AttendanceStatus.VACACIONES,
      AttendanceStatus.DESCANSO_MEDICO,
      AttendanceStatus.PENDIENTE,
    ]);
    const evaluatedRecords = attendances.filter((a) => !EXEMPT_STATUSES.has(a.status)).length;

    const attendanceRate =
      evaluatedRecords > 0 ? Math.round((totalAttended / evaluatedRecords) * 100) : 0;

    return NextResponse.json({
      organization,
      periodLabel: targetUser
        ? `${periodLabel} — ${targetUser.lastName}, ${targetUser.firstName}`
        : periodLabel,
      worker: targetUser,
      generatedAt: format(now, "dd/MM/yyyy HH:mm:ss"),
      metrics: {
        totalRecords,
        presentCount,
        lateCount,
        absentCount,
        abandonedCount,
        justifiedCount,
        totalLateMinutes,
        totalWorkedMinutes,
        totalWorkedHours: (totalWorkedMinutes / 60).toFixed(1),
        workedHolidayCount,
        workedHolidayHours: (workedHolidayMinutes / 60).toFixed(1),
        punctualPercentage,
        attendanceRate,
      },
      attendances: enrichedAttendances,
    });
  } catch (error: any) {
    console.error("[REPORTS_DETAILED_ERROR]", error);
    return NextResponse.json(
      { error: "Error al generar reporte detallado" },
      { status: 500 }
    );
  }
}
