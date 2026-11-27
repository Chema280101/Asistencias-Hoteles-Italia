import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import { verifyOrgForeignKeys } from "@/lib/authGuards";
import { parsePaginationParams, buildPaginationMeta } from "@/lib/pagination";
import { isOvernightSchedule } from "@/lib/scheduleResolver";
import { getLocalTodayDate, DEFAULT_TIMEZONE } from "@/lib/dateUtils";
import { prisma, Prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";

const DailyRuleSchema = z.object({
  entryHour: z.number().int().min(0).max(23),
  entryMinute: z.number().int().min(0).max(59),
  exitHour: z.number().int().min(0).max(23),
  exitMinute: z.number().int().min(0).max(59),
  toleranceMinutes: z.number().int().min(0).max(120).optional().nullable(),
  isSplit: z.boolean().optional(),
  crossesMidnight: z.boolean().optional(),
  entryHour2: z.number().int().min(0).max(23).optional().nullable(),
  entryMinute2: z.number().int().min(0).max(59).optional().nullable(),
  exitHour2: z.number().int().min(0).max(23).optional().nullable(),
  exitMinute2: z.number().int().min(0).max(59).optional().nullable(),
  toleranceMinutes2: z.number().int().min(0).max(120).optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
});

const DailyRulesSchema = z
  .record(z.enum(["1", "2", "4", "8", "16", "32", "64"]), DailyRuleSchema)
  .optional()
  .nullable();

const ScheduleSchema = z.object({
  name: z.string().min(1, "El nombre del horario es obligatorio"),
  workdaysMask: z.number().int().min(1).max(127).default(31),
  entryHour: z.number().int().min(0).max(23),
  entryMinute: z.number().int().min(0).max(59),
  exitHour: z.number().int().min(0).max(23),
  exitMinute: z.number().int().min(0).max(59),
  toleranceMinutes: z.number().int().min(0).max(120).default(5),
  isSplit: z.boolean().default(false),
  entryHour2: z.number().int().min(0).max(23).optional().nullable(),
  entryMinute2: z.number().int().min(0).max(59).optional().nullable(),
  exitHour2: z.number().int().min(0).max(23).optional().nullable(),
  exitMinute2: z.number().int().min(0).max(59).optional().nullable(),
  toleranceMinutes2: z.number().int().min(0).max(120).optional().nullable(),
  dailyRules: DailyRulesSchema,
  assignToUserId: z.string().uuid().optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
  isTemplate: z.boolean().default(false),
}).refine(
  (data) =>
    !data.isSplit ||
    (data.entryHour2 !== null &&
      data.entryHour2 !== undefined &&
      data.exitHour2 !== null &&
      data.exitHour2 !== undefined),
  {
    message: "Para un turno partido debes especificar la hora de entrada y salida del segundo tramo",
    path: ["entryHour2"],
  }
);

// GET /api/schedules
export async function GET(req: Request) {
  const session = await auth();
  const url = new URL(req.url);
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const isTemplate = url.searchParams.get("templates") === "true";
    const search = url.searchParams.get("search")?.trim() || "";
    const statusFilter = url.searchParams.get("status");
    const { hasPagination, page, pageSize, skip, take } = parsePaginationParams(
      url.searchParams,
      25
    );

    const where: any = {
      organizationId: session.user.organizationId,
      isTemplate,
    };
    if (statusFilter === "ACTIVE") where.isActive = true;
    if (statusFilter === "INACTIVE") where.isActive = false;
    if (search) {
      where.name = { contains: search, mode: "insensitive" };
    }

    const [schedules, total] = await Promise.all([
      prisma.schedule.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        skip,
        take,
        include: {
          location: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              userSchedules: {
                where: {
                  user: { isActive: true },
                  OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
                },
              },
            },
          },
        },
      }),
      hasPagination ? prisma.schedule.count({ where }) : Promise.resolve(0),
    ]);

    if (hasPagination) {
      return NextResponse.json({
        schedules,
        pagination: buildPaginationMeta(page, pageSize, total),
      });
    }

    return NextResponse.json({ schedules });
  } catch (error: any) {
    console.error("Error al obtener horarios:", error);
    return NextResponse.json({ error: "Error al obtener horarios" }, { status: 500 });
  }
}

// POST /api/schedules
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "No tienes permiso para crear horarios" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = ScheduleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const targetLocationId =
      role === "SUPERVISOR" && supervisorLocationId ? supervisorLocationId : data.locationId;
    const fkCheck = await verifyOrgForeignKeys({
      organizationId: session.user.organizationId,
      locationId: targetLocationId,
      requiredLocationId: role === "SUPERVISOR" ? supervisorLocationId : undefined,
    });
    if (!fkCheck.valid) {
      return NextResponse.json({ error: fkCheck.error }, { status: 403 });
    }
    const crossesMidnight = isOvernightSchedule(data);

    let targetUser: { id: string; locationId: string | null; departmentId: string | null } | null = null;
    if (data.assignToUserId) {
      targetUser = await prisma.user.findFirst({
        where: {
          id: data.assignToUserId,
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
        select: { id: true, locationId: true, departmentId: true },
      });
      if (!targetUser) {
        return NextResponse.json(
          { error: "Colaborador no encontrado o fuera de tu alcance" },
          { status: 404 }
        );
      }
    }

    const schedule = await prisma.$transaction(async (tx) => {
      const created = await tx.schedule.create({
        data: {
          organizationId: session.user.organizationId,
          name: data.name,
          workdaysMask: data.workdaysMask,
          entryHour: data.entryHour,
          entryMinute: data.entryMinute,
          exitHour: data.exitHour,
          exitMinute: data.exitMinute,
          toleranceMinutes: data.toleranceMinutes,
          isSplit: data.isSplit,
          crossesMidnight,
          entryHour2: data.isSplit ? data.entryHour2 : null,
          entryMinute2: data.isSplit ? data.entryMinute2 : null,
          exitHour2: data.isSplit ? data.exitHour2 : null,
          exitMinute2: data.isSplit ? data.exitMinute2 : null,
          toleranceMinutes2: data.isSplit ? (data.toleranceMinutes2 ?? data.toleranceMinutes) : null,
          dailyRules:
            data.dailyRules && Object.keys(data.dailyRules).length > 0
              ? (data.dailyRules as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          locationId: targetLocationId,
          isTemplate: data.isTemplate,
          isActive: true,
        },
      });

      if (targetUser) {
        const effectiveNow = getLocalTodayDate(new Date(), DEFAULT_TIMEZONE);
        await tx.userSchedule.updateMany({
          where: {
            userId: targetUser.id,
            OR: [{ validUntil: null }, { validUntil: { gt: effectiveNow } }],
          },
          data: { validUntil: effectiveNow },
        });
        await tx.userSchedule.create({
          data: {
            userId: targetUser.id,
            scheduleId: created.id,
            validFrom: effectiveNow,
          },
        });

        // Sincronizar automáticamente sedes y áreas adicionales declaradas en dailyRules
        if (data.dailyRules) {
          const ruleLocIds = Array.from(
            new Set(
              Object.values(data.dailyRules)
                .map((r) => r.locationId)
                .filter((id): id is string => Boolean(id) && id !== targetUser!.locationId)
            )
          );
          if (ruleLocIds.length > 0) {
            const validLocs = await tx.location.findMany({
              where: { id: { in: ruleLocIds }, organizationId: session.user.organizationId },
              select: { id: true },
            });
            if (validLocs.length > 0) {
              await tx.userLocation.createMany({
                data: validLocs.map((l) => ({ userId: targetUser!.id, locationId: l.id })),
                skipDuplicates: true,
              });
            }
          }

          const ruleDeptIds = Array.from(
            new Set(
              Object.values(data.dailyRules)
                .map((r) => r.departmentId)
                .filter((id): id is string => Boolean(id) && id !== targetUser!.departmentId)
            )
          );
          if (ruleDeptIds.length > 0) {
            const validDepts = await tx.department.findMany({
              where: { id: { in: ruleDeptIds }, organizationId: session.user.organizationId },
              select: { id: true },
            });
            if (validDepts.length > 0) {
              await tx.userDepartment.createMany({
                data: validDepts.map((d) => ({ userId: targetUser!.id, departmentId: d.id })),
                skipDuplicates: true,
              });
            }
          }
        }
      }

      return created;
    });

    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: "ENTITY_CREATED",
      entityType: "SCHEDULE",
      entityId: schedule.id,
      newData: {
        name: schedule.name,
        entryHour: schedule.entryHour,
        entryMinute: schedule.entryMinute,
        exitHour: schedule.exitHour,
        exitMinute: schedule.exitMinute,
        isSplit: schedule.isSplit,
      },
      req,
    });

    return NextResponse.json({ schedule }, { status: 201 });
  } catch (error: any) {
    console.error("Error al crear horario:", error);
    return NextResponse.json({ error: "Error al crear horario" }, { status: 500 });
  }
}
