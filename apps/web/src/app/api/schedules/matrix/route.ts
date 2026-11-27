import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";

// GET /api/schedules/matrix
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  const supervisorLocationId = (session.user as any)?.locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const startDateStr = searchParams.get("startDate");
  const endDateStr = searchParams.get("endDate");
  const locationId = searchParams.get("locationId");
  const departmentId = searchParams.get("departmentId");

  if (!startDateStr || !endDateStr) {
    return NextResponse.json({ error: "startDate y endDate son requeridos" }, { status: 400 });
  }

  try {
    const startDate = new Date(`${startDateStr}T00:00:00.000Z`);
    const endDate = new Date(`${endDateStr}T23:59:59.999Z`);

    const whereUser: any = {
      organizationId: session.user.organizationId,
      isActive: true,
    };

    const andFilters: any[] = [];

    if (role === "SUPERVISOR" && supervisorLocationId) {
      andFilters.push({
        OR: [
          { locationId: supervisorLocationId },
          { additionalLocations: { some: { locationId: supervisorLocationId } } },
        ],
      });
    } else if (locationId && locationId !== "ALL") {
      if (locationId === "GLOBAL") {
        andFilters.push({ locationId: null });
      } else {
        andFilters.push({
          OR: [
            { locationId },
            { additionalLocations: { some: { locationId } } },
          ],
        });
      }
    }

    if (departmentId && departmentId !== "ALL") {
      andFilters.push({
        OR: [
          { departmentId },
          { additionalDepartments: { some: { departmentId } } },
        ],
      });
    }

    if (andFilters.length > 0) {
      whereUser.AND = andFilters;
    }

    const users = await prisma.user.findMany({
      where: whereUser,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        location: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        additionalLocations: {
          select: { location: { select: { id: true, name: true } } },
        },
        additionalDepartments: {
          select: { department: { select: { id: true, name: true } } },
        },
        userSchedules: {
          where: {
            OR: [
              { validUntil: null },
              { validUntil: { gte: startDate } }
            ]
          },
          include: {
            schedule: {
              select: {
                id: true,
                name: true,
                workdaysMask: true,
                entryHour: true,
                entryMinute: true,
                exitHour: true,
                exitMinute: true,
                isSplit: true,
                entryHour2: true,
                entryMinute2: true,
                exitHour2: true,
                exitMinute2: true,
                dailyRules: true,
              }
            }
          }
        },
        shiftOverrides: {
          where: {
            date: {
              gte: startDate,
              lte: endDate,
            }
          },
          include: {
            department: { select: { id: true, name: true } },
            schedule: {
              select: {
                id: true,
                name: true,
                entryHour: true,
                entryMinute: true,
                exitHour: true,
                exitMinute: true,
                isSplit: true,
                entryHour2: true,
                entryMinute2: true,
                exitHour2: true,
                exitMinute2: true,
                dailyRules: true,
              }
            }
          }
        }
      },
      orderBy: { firstName: "asc" }
    });

    return NextResponse.json({ users });
  } catch (error: any) {
    console.error("Error al obtener matriz:", error);
    return NextResponse.json({ error: "Error al obtener datos de matriz" }, { status: 500 });
  }
}

const UpdateMatrixSchema = z
  .object({
    userId: z.string().uuid(),
    date: z.string(), // YYYY-MM-DD
    scheduleId: z.string().uuid().nullable().optional(),
    departmentId: z.string().uuid().nullable().optional(),
    isDayOff: z.boolean().optional(),
  })
  .refine((data) => data.isDayOff === true || Boolean(data.scheduleId), {
    message: "Debes seleccionar un turno o marcar descanso",
  });

// POST /api/schedules/matrix (crear o actualizar ShiftOverride)
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateMatrixSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos", details: parsed.error.format() }, { status: 400 });
    }

    const { userId, date, scheduleId, departmentId = null, isDayOff = false } = parsed.data;
    const targetDate = new Date(`${date}T00:00:00.000Z`);

    const supervisorLocationId = (session.user as any)?.locationId as string | undefined;

    // Validar que el usuario pertenezca a la organización (y sede principal o secundaria si es supervisor)
    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: session.user.organizationId,
        ...(role === "SUPERVISOR" && supervisorLocationId
          ? {
              OR: [
                { locationId: supervisorLocationId },
                { additionalLocations: { some: { locationId: supervisorLocationId } } },
              ],
            }
          : {}),
      },
      select: { id: true },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado o no pertenece a la organización" }, { status: 404 });
    }

    if (departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: departmentId, organizationId: session.user.organizationId },
        select: { id: true },
      });
      if (!dept) {
        return NextResponse.json({ error: "Departamento inválido o no encontrado" }, { status: 404 });
      }
    }

    if (!isDayOff) {
      // Validate if schedule belongs to org
      const schedule = await prisma.schedule.findFirst({
        where: {
          id: scheduleId!,
          organizationId: session.user.organizationId,
          isActive: true,
        },
      });

      if (!schedule) {
        return NextResponse.json({ error: "Horario inválido o no encontrado" }, { status: 404 });
      }
    }

    // Upsert shift override
    const override = await prisma.shiftOverride.upsert({
      where: {
        userId_date: {
          userId,
          date: targetDate,
        },
      },
      update: {
        scheduleId: isDayOff ? null : scheduleId!,
        departmentId: isDayOff ? null : departmentId,
        isDayOff,
      },
      create: {
        userId,
        date: targetDate,
        scheduleId: isDayOff ? null : scheduleId!,
        departmentId: isDayOff ? null : departmentId,
        isDayOff,
      },
      include: {
        department: { select: { id: true, name: true } },
        schedule: {
          select: {
            id: true,
            name: true,
            entryHour: true,
            entryMinute: true,
            exitHour: true,
            exitMinute: true,
            isSplit: true,
            entryHour2: true,
            entryMinute2: true,
            exitHour2: true,
            exitMinute2: true,
            dailyRules: true,
          }
        }
      }
    });

    return NextResponse.json({ success: true, override });
  } catch (error: any) {
    console.error("Error al actualizar override:", error);
    return NextResponse.json({ error: "Error al guardar el turno" }, { status: 500 });
  }
}

// DELETE /api/schedules/matrix (eliminar ShiftOverride)
export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  const dateStr = searchParams.get("date");

  if (!userId || !dateStr) {
    return NextResponse.json({ error: "Faltan parámetros" }, { status: 400 });
  }

  try {
    const supervisorLocationId = (session.user as any)?.locationId as string | undefined;

    // Validar que el usuario pertenezca a la organización (y sede si es supervisor)
    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: session.user.organizationId,
        ...(role === "SUPERVISOR" && supervisorLocationId ? { locationId: supervisorLocationId } : {}),
      },
      select: { id: true },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado o no pertenece a la organización" }, { status: 404 });
    }

    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);

    await prisma.shiftOverride.deleteMany({
      where: {
        userId,
        date: targetDate,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    // Si no existe, no es un error crítico
    if (error.code === 'P2025') {
       return NextResponse.json({ success: true });
    }
    console.error("Error al eliminar override:", error);
    return NextResponse.json({ error: "Error al restablecer turno" }, { status: 500 });
  }
}
