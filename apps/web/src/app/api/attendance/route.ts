import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { AttendanceStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getLocalTodayDate } from "@/lib/dateUtils";

// GET /api/attendance
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const orgId = session.user.organizationId;
  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const startDateParam = searchParams.get("startDate");
  const endDateParam = searchParams.get("endDate");
  const status = searchParams.get("status") as AttendanceStatus | null;
  const locationId = searchParams.get("locationId");
  const departmentId = searchParams.get("departmentId");
  const search = searchParams.get("search") || "";

  const where: any = {};

  if (orgId) {
    where.user = {
      organizationId: orgId,
    };
  }

  // Date filtering (@db.Date compatibility)
  if (startDateParam && endDateParam) {
    const sDate = startDateParam.includes("T") ? startDateParam.split("T")[0] : startDateParam;
    const eDate = endDateParam.includes("T") ? endDateParam.split("T")[0] : endDateParam;
    where.date = {
      gte: new Date(`${sDate}T00:00:00.000Z`),
      lte: new Date(`${eDate}T00:00:00.000Z`),
    };
  } else if (dateParam) {
    const cleanDate = dateParam.includes("T") ? dateParam.split("T")[0] : dateParam;
    where.date = new Date(`${cleanDate}T00:00:00.000Z`);
  } else {
    // Default to today in local timezone
    const today = getLocalTodayDate(new Date());
    where.date = today;
  }

  // Status filtering
  if (status && Object.values(AttendanceStatus).includes(status)) {
    where.status = status;
  }

  // RBAC Scoping & Location filtering
  const userRole = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId;

  if (userRole === "EMPLEADO" || userRole === "PRACTICANTE") {
    where.userId = session.user.id;
  } else if (userRole === "SUPERVISOR" && supervisorLocationId) {
    where.locationId = supervisorLocationId;
  } else if (locationId) {
    where.locationId = locationId;
  }

  // Department filtering
  if (departmentId && departmentId !== "ALL") {
    where.user = {
      ...(where.user || {}),
      departmentId,
    };
  }

  // Search filtering
  if (search) {
    where.user = {
      ...(where.user || {}),
      OR: [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { documentId: { contains: search, mode: "insensitive" } },
        { nfcCardUid: { contains: search, mode: "insensitive" } },
      ],
    };
  }

  const summaryWhere: any = { ...where };
  delete summaryWhere.status;

  try {
    const hasPagination = searchParams.has("page");
    const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
    const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;
    const parsedPageSize = Number.parseInt(searchParams.get("pageSize") || "25", 10);
    const pageSize = Number.isNaN(parsedPageSize)
      ? 25
      : Math.min(100, Math.max(10, parsedPageSize));

    const [attendances, total, groupedCounts, pendingDniCount] = await Promise.all([
      prisma.attendance.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        skip: hasPagination ? (page - 1) * pageSize : undefined,
        take: hasPagination ? pageSize : undefined,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              photoUrl: true,
              documentId: true,
              role: true,
              department: {
                select: {
                  id: true,
                  name: true,
                },
              },
              userSchedules: {
                where: {
                  OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
                },
                include: {
                  schedule: true,
                },
                take: 1,
              },
            },
          },
          location: {
            select: {
              id: true,
              name: true,
              address: true,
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
              id: true,
              name: true,
            },
          },
        },
      }),
      hasPagination ? prisma.attendance.count({ where }) : Promise.resolve(0),
      hasPagination
        ? prisma.attendance.groupBy({
            by: ["status"],
            where: summaryWhere,
            _count: { _all: true },
          })
        : Promise.resolve([]),
      hasPagination
        ? prisma.attendance.count({
            where: {
              ...summaryWhere,
              OR: [
                { requiresManagerApproval: true },
                { notes: { contains: "[PENDIENTE_VALIDACION_DNI]" } },
              ],
            },
          })
        : Promise.resolve(0),
    ]);

    const formattedAttendances = attendances;

    let summary;
    if (hasPagination) {
      const countByStatus = new Map<AttendanceStatus, number>();
      let summaryTotal = 0;
      for (const row of groupedCounts) {
        countByStatus.set(row.status, row._count._all);
        summaryTotal += row._count._all;
      }
      summary = {
        total: summaryTotal,
        present: countByStatus.get(AttendanceStatus.PRESENTE) || 0,
        late: countByStatus.get(AttendanceStatus.TARDE) || 0,
        absent: countByStatus.get(AttendanceStatus.AUSENTE) || 0,
        abandoned: countByStatus.get(AttendanceStatus.ABANDONO_PUESTO) || 0,
        incomplete: countByStatus.get(AttendanceStatus.INCOMPLETO) || 0,
        pending: countByStatus.get(AttendanceStatus.PENDIENTE) || 0,
        justified:
          (countByStatus.get(AttendanceStatus.JUSTIFICADO) || 0) +
          (countByStatus.get(AttendanceStatus.PERMISO) || 0) +
          (countByStatus.get(AttendanceStatus.VACACIONES) || 0) +
          (countByStatus.get(AttendanceStatus.DESCANSO_MEDICO) || 0),
        pendingDniCount,
      };

      return NextResponse.json({
        attendances: formattedAttendances,
        summary,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      });
    }

    // Summary statistics for the filtered date (legacy unpaginated)
    summary = {
      total: attendances.length,
      present: attendances.filter(
        (a) => a.status === AttendanceStatus.PRESENTE
      ).length,
      late: attendances.filter((a) => a.status === AttendanceStatus.TARDE).length,
      absent: attendances.filter((a) => a.status === AttendanceStatus.AUSENTE).length,
      abandoned: attendances.filter(
        (a) => a.status === AttendanceStatus.ABANDONO_PUESTO
      ).length,
      incomplete: attendances.filter(
        (a) => a.status === AttendanceStatus.INCOMPLETO
      ).length,
      pending: attendances.filter(
        (a) => a.status === AttendanceStatus.PENDIENTE
      ).length,
      justified: attendances.filter(
        (a) =>
          a.status === AttendanceStatus.JUSTIFICADO ||
          a.status === AttendanceStatus.PERMISO ||
          a.status === AttendanceStatus.VACACIONES ||
          a.status === AttendanceStatus.DESCANSO_MEDICO
      ).length,
      pendingDniCount: attendances.filter(
        (a) => a.requiresManagerApproval || a.notes?.includes("[PENDIENTE_VALIDACION_DNI]")
      ).length,
    };

    return NextResponse.json({ attendances: formattedAttendances, summary });
  } catch (error: any) {
    console.error("Error al obtener asistencias:", error);
    return NextResponse.json(
      { error: error?.message || "Error al obtener asistencias" },
      { status: 500 }
    );
  }
}
