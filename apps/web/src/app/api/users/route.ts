import { auth } from "@/auth";
import { prisma, UserRole, AuditAction } from "@asistencias/db";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import crypto from "node:crypto";
import { generateSignedQrPayload } from "@/lib/qrCrypto";
import { logAuditEvent } from "@/lib/audit";
import { canAssignRole, verifyOrgForeignKeys } from "@/lib/authGuards";
import { getLocalTodayDate, DEFAULT_TIMEZONE } from "@/lib/dateUtils";
import { dispatchWebhookEvent } from "@/lib/integrations";

import { PASSWORD_MIN_LENGTH, validatePasswordStrength } from "@/lib/passwordPolicy";

const optionalUuidOrNull = z
  .string()
  .uuid()
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

const CreateUserSchema = z.object({
  firstName: z.string().min(1, "El nombre es obligatorio"),
  lastName: z.string().min(1, "El apellido es obligatorio"),
  email: z.string().email("Correo electrónico inválido"),
  phone: z.string().optional().nullable(),
  documentId: z.string().optional().nullable(),
  birthDate: z.string().optional().nullable(),
  role: z.nativeEnum(UserRole).default(UserRole.EMPLEADO),
  locationId: optionalUuidOrNull,
  password: z
    .string({ required_error: "La contraseña inicial es obligatoria" })
    .min(PASSWORD_MIN_LENGTH, `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`)
    .refine((val) => validatePasswordStrength(val).isValid, {
      message: "La contraseña debe incluir al menos un número y un símbolo (@#$%!).",
    }),
  scheduleId: optionalUuidOrNull,
  nfcCardUid: z.string().optional().nullable(),
  departmentId: optionalUuidOrNull,
  additionalLocationIds: z.array(z.string().uuid()).optional(),
  additionalDepartmentIds: z.array(z.string().uuid()).optional(),
});

function buildUsersWhereClause(
  organizationId: string,
  userRole: string,
  supervisorLocationId: string | undefined,
  searchParams: URLSearchParams
) {
  const search = searchParams.get("search") || "";
  const role = searchParams.get("role") as UserRole | null;
  const locationId = searchParams.get("locationId");
  const departmentId = searchParams.get("departmentId");
  const isActiveParam = searchParams.get("isActive");

  const where: any = { organizationId };
  const andFilters: any[] = [];

  const effectiveLocationId =
    userRole === "SUPERVISOR" && supervisorLocationId
      ? supervisorLocationId
      : locationId && locationId !== "ALL"
        ? locationId
        : null;

  if (effectiveLocationId) {
    andFilters.push({
      OR: [
        { locationId: effectiveLocationId },
        { additionalLocations: { some: { locationId: effectiveLocationId } } },
      ],
    });
  }

  if (departmentId && departmentId !== "ALL") {
    andFilters.push({
      OR: [
        { departmentId },
        { additionalDepartments: { some: { departmentId } } },
      ],
    });
  }

  if (search) {
    andFilters.push({
      OR: [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { documentId: { contains: search, mode: "insensitive" } },
        { nfcCardUid: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  if (andFilters.length > 0) {
    where.AND = andFilters;
  }

  if (role && Object.values(UserRole).includes(role)) {
    where.role = role;
  }

  if (isActiveParam !== null && isActiveParam !== undefined && isActiveParam !== "") {
    where.isActive = isActiveParam === "true";
  }

  return where;
}

// GET /api/users
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const userRole = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId;

  if (userRole === "EMPLEADO" || userRole === "PRACTICANTE") {
    return NextResponse.json(
      { error: "No tienes permiso para consultar el directorio de usuarios" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const where = buildUsersWhereClause(
    session.user.organizationId,
    userRole,
    supervisorLocationId,
    searchParams
  );

  try {
    const hasPagination = searchParams.has("page");
    const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
    const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;
    const parsedPageSize = Number.parseInt(searchParams.get("pageSize") || "25", 10);
    const pageSize = Number.isNaN(parsedPageSize)
      ? 25
      : Math.min(100, Math.max(10, parsedPageSize));

    const limitParam = searchParams.get("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const legacyTake =
      parsedLimit && !Number.isNaN(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined;

    const take = hasPagination ? pageSize : legacyTake;
    const skip = hasPagination ? (page - 1) * pageSize : undefined;

    const filterLocationId = searchParams.get("locationId");
    const filterDepartmentId = searchParams.get("departmentId");
    const baseOrgWhere: any = { organizationId: session.user.organizationId };
    const baseAnd: any[] = [];
    const baseLocId =
      userRole === "SUPERVISOR" && supervisorLocationId
        ? supervisorLocationId
        : filterLocationId && filterLocationId !== "ALL"
          ? filterLocationId
          : null;
    if (baseLocId) {
      baseAnd.push({
        OR: [
          { locationId: baseLocId },
          { additionalLocations: { some: { locationId: baseLocId } } },
        ],
      });
    }
    if (filterDepartmentId && filterDepartmentId !== "ALL") {
      baseAnd.push({
        OR: [
          { departmentId: filterDepartmentId },
          { additionalDepartments: { some: { departmentId: filterDepartmentId } } },
        ],
      });
    }
    if (baseAnd.length > 0) {
      baseOrgWhere.AND = baseAnd;
    }

    const [users, total, orgTotal, orgActive, orgEmployees, orgSupervisors, orgValidQrs] =
      await Promise.all([
        prisma.user.findMany({
          where,
          skip,
          take,
          orderBy: [{ isActive: "desc" }, { firstName: "asc" }],
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            documentId: true,
            birthDate: true,
            role: true,
            isActive: true,
            qrToken: true,
            qrGeneratedAt: true,
            nfcCardUid: true,
            trustedDeviceId: true,
            trustedDeviceLabel: true,
            deviceBoundAt: true,
            locationId: true,
            location: {
              select: { id: true, name: true },
            },
            departmentId: true,
            department: {
              select: { id: true, name: true },
            },
            additionalLocations: {
              select: { location: { select: { id: true, name: true } } },
            },
            additionalDepartments: {
              select: { department: { select: { id: true, name: true } } },
            },
            userSchedules: {
              where: {
                OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
              },
              include: {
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
                  },
                },
              },
              take: 1,
            },
          },
        }),
        hasPagination ? prisma.user.count({ where }) : Promise.resolve(0),
        hasPagination ? prisma.user.count({ where: baseOrgWhere }) : Promise.resolve(0),
        hasPagination
          ? prisma.user.count({ where: { ...baseOrgWhere, isActive: true } })
          : Promise.resolve(0),
        hasPagination
          ? prisma.user.count({
              where: {
                ...baseOrgWhere,
                role: { in: [UserRole.EMPLEADO, UserRole.PRACTICANTE] },
              },
            })
          : Promise.resolve(0),
        hasPagination
          ? prisma.user.count({
              where: {
                ...baseOrgWhere,
                role: { in: [UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.SUPER_ADMIN] },
              },
            })
          : Promise.resolve(0),
        hasPagination
          ? prisma.user.count({
              where: {
                ...baseOrgWhere,
                isActive: true,
                qrInvalidatedAt: null,
              },
            })
          : Promise.resolve(0),
      ]);

    const usersWithSignedQr = users.map((u) => {
      return {
        ...u,
        signedQrPayload: generateSignedQrPayload(u.id, u.qrToken),
      };
    });

    if (hasPagination) {
      return NextResponse.json({
        users: usersWithSignedQr,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
        metrics: {
          total: orgTotal,
          active: orgActive,
          employees: orgEmployees,
          supervisors: orgSupervisors,
          activeQrTokens: orgValidQrs,
        },
      });
    }

    return NextResponse.json({ users: usersWithSignedQr });
  } catch (error: any) {
    console.error("Error al obtener usuarios:", error);
    return NextResponse.json({ error: "Error al obtener usuarios" }, { status: 500 });
  }
}

// POST /api/users
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const userRole = (session.user as any).role;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(userRole)) {
    return NextResponse.json(
      { error: "No tienes permiso para crear usuarios" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = CreateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const supervisorLocationId = (session.user as any).locationId as string | undefined;

    // Validación jerárquica de roles
    if (!canAssignRole(userRole, data.role)) {
      return NextResponse.json(
        { error: "No tienes permiso para crear un usuario con este rol" },
        { status: 403 }
      );
    }

    // Si es SUPERVISOR, forzar sede asignada si no se especificó y validar FKs multi-tenant
    const targetLocationId =
      userRole === "SUPERVISOR" && supervisorLocationId && !data.locationId
        ? supervisorLocationId
        : data.locationId;

    const fkCheck = await verifyOrgForeignKeys({
      organizationId: session.user.organizationId,
      locationId: targetLocationId,
      departmentId: data.departmentId,
      scheduleId: data.scheduleId,
      requiredLocationId: userRole === "SUPERVISOR" ? supervisorLocationId : undefined,
    });
    if (!fkCheck.valid) {
      return NextResponse.json({ error: fkCheck.error }, { status: 403 });
    }

    // Verificar si el correo ya existe
    const existing = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Ya existe un usuario con este correo electrónico" },
        { status: 409 }
      );
    }

    if (data.nfcCardUid && data.nfcCardUid.trim() !== "") {
      const existingNfc = await prisma.user.findUnique({
        where: { nfcCardUid: data.nfcCardUid.trim() },
      });
      if (existingNfc) {
        return NextResponse.json(
          { error: "Ya existe un usuario registrado con esta tarjeta NFC" },
          { status: 409 }
        );
      }
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const qrToken = crypto.randomUUID();

    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId: session.user.organizationId,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email.toLowerCase(),
          phone: data.phone || null,
          documentId: data.documentId || null,
          birthDate: data.birthDate && data.birthDate.trim() !== "" ? new Date(data.birthDate) : null,
          role: data.role,
          vacationDaysPerYear: data.role === UserRole.PRACTICANTE ? 0 : 30,
          locationId: targetLocationId || null,
          departmentId: data.departmentId || null,
          passwordHash,
          qrToken,
          nfcCardUid: data.nfcCardUid && data.nfcCardUid.trim() !== "" ? data.nfcCardUid.trim() : null,
          isActive: true,
        },
        include: {
          location: true,
        },
      });

      // Asignar horario si fue proporcionado
      if (data.scheduleId) {
        await tx.userSchedule.create({
          data: {
            userId: user.id,
            scheduleId: data.scheduleId,
            validFrom: getLocalTodayDate(new Date(), DEFAULT_TIMEZONE),
          },
        });
      }

      // Asignar sedes secundarias (solo de la misma organización y distintas a la principal)
      if (data.additionalLocationIds && data.additionalLocationIds.length > 0) {
        const extraLocIds = Array.from(
          new Set(data.additionalLocationIds.filter((lid) => lid !== targetLocationId))
        );
        if (extraLocIds.length > 0) {
          const validLocs = await tx.location.findMany({
            where: { id: { in: extraLocIds }, organizationId: session.user.organizationId },
            select: { id: true },
          });
          if (validLocs.length > 0) {
            await tx.userLocation.createMany({
              data: validLocs.map((l) => ({ userId: user.id, locationId: l.id })),
              skipDuplicates: true,
            });
          }
        }
      }

      // Asignar áreas secundarias (solo de la misma organización y distintas a la principal)
      if (data.additionalDepartmentIds && data.additionalDepartmentIds.length > 0) {
        const extraDeptIds = Array.from(
          new Set(data.additionalDepartmentIds.filter((did) => did !== data.departmentId))
        );
        if (extraDeptIds.length > 0) {
          const validDepts = await tx.department.findMany({
            where: { id: { in: extraDeptIds }, organizationId: session.user.organizationId },
            select: { id: true },
          });
          if (validDepts.length > 0) {
            await tx.userDepartment.createMany({
              data: validDepts.map((d) => ({ userId: user.id, departmentId: d.id })),
              skipDuplicates: true,
            });
          }
        }
      }

      return user;
    });

    const signedQrPayload = generateSignedQrPayload(newUser.id, newUser.qrToken);

    // ── Log de Auditoría ───────────────────────────────────────────────────
    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: AuditAction.USER_CREATED,
      entityType: "USER",
      entityId: newUser.id,
      newData: {
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        email: newUser.email,
        role: newUser.role,
        locationId: newUser.locationId,
        createdBy: session.user.email,
      },
      req,
    });

    void dispatchWebhookEvent(session.user.organizationId, {
      eventId: `evt_${crypto.randomUUID()}`,
      eventType: "EMPLOYEE_UPDATED",
      action: "CREATED",
      organizationSlug: "",
      user: {
        id: newUser.id,
        documentId: newUser.documentId,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        email: newUser.email,
        role: newUser.role,
        isActive: newUser.isActive,
      },
    });

    const { passwordHash: _, ...safeUser } = newUser;

    return NextResponse.json(
      {
        user: {
          ...safeUser,
          signedQrPayload,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error al crear usuario:", error);
    return NextResponse.json({ error: "Error al crear usuario" }, { status: 500 });
  }
}
