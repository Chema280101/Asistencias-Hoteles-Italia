import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";

const CopyWeekSchema = z.object({
  targetWeekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato YYYY-MM-DD requerido"),
  locationId: z.string().optional(),
  departmentId: z.string().optional(),
  overwrite: z.boolean().optional().default(false),
});

/**
 * POST /api/schedules/matrix/copy-week
 * Duplica los ShiftOverride de la semana anterior a la semana objetivo (targetWeekStart..+6d).
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  const supervisorLocationId = (session.user as any)?.locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = CopyWeekSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos", details: parsed.error.format() }, { status: 400 });
    }

    const { targetWeekStart, locationId, departmentId, overwrite } = parsed.data;
    const targetStart = new Date(`${targetWeekStart}T00:00:00.000Z`);
    const sourceStart = new Date(targetStart.getTime() - 7 * 24 * 60 * 60 * 1000);
    const sourceEnd = new Date(targetStart.getTime() - 1 * 24 * 60 * 60 * 1000);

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

    const sourceOverrides = await prisma.shiftOverride.findMany({
      where: {
        date: { gte: sourceStart, lte: sourceEnd },
        user: whereUser,
      },
      select: {
        userId: true,
        date: true,
        scheduleId: true,
        departmentId: true,
        isDayOff: true,
      },
    });

    if (sourceOverrides.length === 0) {
      return NextResponse.json({ copiedCount: 0, message: "No hay excepciones en la semana anterior para copiar" });
    }

    let copiedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const ov of sourceOverrides) {
        const nextDate = new Date(ov.date.getTime() + 7 * 24 * 60 * 60 * 1000);
        if (overwrite) {
          await tx.shiftOverride.upsert({
            where: { userId_date: { userId: ov.userId, date: nextDate } },
            update: {
              scheduleId: ov.scheduleId,
              departmentId: ov.departmentId,
              isDayOff: ov.isDayOff,
            },
            create: {
              userId: ov.userId,
              date: nextDate,
              scheduleId: ov.scheduleId,
              departmentId: ov.departmentId,
              isDayOff: ov.isDayOff,
            },
          });
          copiedCount += 1;
        } else {
          const exists = await tx.shiftOverride.findUnique({
            where: { userId_date: { userId: ov.userId, date: nextDate } },
            select: { id: true },
          });
          if (!exists) {
            await tx.shiftOverride.create({
              data: {
                userId: ov.userId,
                date: nextDate,
                scheduleId: ov.scheduleId,
                departmentId: ov.departmentId,
                isDayOff: ov.isDayOff,
              },
            });
            copiedCount += 1;
          }
        }
      }
    });

    return NextResponse.json({
      copiedCount,
      message: `Se copiaron ${copiedCount} asignaciones desde la semana anterior`,
    });
  } catch (error: any) {
    console.error("Error al copiar semana anterior:", error);
    return NextResponse.json({ error: "Error al copiar semana anterior" }, { status: 500 });
  }
}
