import crypto from "node:crypto";
import { auth } from "@/auth";
import { prisma, UserRole, AuditAction } from "@asistencias/db";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit";
import { getLocalTodayDate, DEFAULT_TIMEZONE } from "@/lib/dateUtils";
import { dispatchWebhookEvent } from "@/lib/integrations";
import { canAssignRole, canManageTargetRole, verifyOrgForeignKeys } from "@/lib/authGuards";

const optionalUuidOrNull = z
  .string()
  .uuid()
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

const UpdateUserSchema = z.object({
  firstName: z.string().min(1, "El nombre es obligatorio").optional(),
  lastName: z.string().min(1, "El apellido es obligatorio").optional(),
  email: z.string().email("Correo electrónico inválido").optional(),
  phone: z.string().optional().nullable(),
  documentId: z.string().optional().nullable(),
  birthDate: z.string().optional().nullable(),
  role: z.nativeEnum(UserRole).optional(),
  locationId: optionalUuidOrNull,
  departmentId: optionalUuidOrNull,
  password: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => undefined)),
  scheduleId: optionalUuidOrNull,
  nfcCardUid: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  additionalLocationIds: z.array(z.string().uuid()).optional(),
  additionalDepartmentIds: z.array(z.string().uuid()).optional(),
});

// GET /api/users/[id]
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;

  const userRole = (session.user as any).role;
  if ((userRole === "EMPLEADO" || userRole === "PRACTICANTE") && id !== session.user.id) {
    return NextResponse.json({ error: "No tienes permiso" }, { status: 403 });
  }

  try {
    const user = await prisma.user.findFirst({
      where: {
        id,
        organizationId: session.user.organizationId,
      },
      include: {
        location: true,
        department: true,
        userSchedules: {
          include: {
            schedule: true,
          },
        },
        attendances: {
          orderBy: { date: "desc" },
          take: 10,
          include: {
            location: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    const { passwordHash: _, ...safeUser } = user;

    return NextResponse.json({ user: safeUser });
  } catch (error: any) {
    console.error("Error al obtener detalle de usuario:", error);
    return NextResponse.json({ error: "Error al obtener usuario" }, { status: 500 });
  }
}

// PUT /api/users/[id]
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;

  const userRole = (session.user as any).role;
  const isSelf = id === session.user.id;
  
  if ((userRole === "EMPLEADO" || userRole === "PRACTICANTE") && !isSelf) {
    return NextResponse.json({ error: "No tienes permiso" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const supervisorLocationId = (session.user as any).locationId as string | undefined;

    // Multi-tenant: Verificar que el usuario pertenezca a la organización
    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId: session.user.organizationId,
      },
      include: {
        additionalLocations: { select: { locationId: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    if (userRole === "EMPLEADO" || userRole === "PRACTICANTE") {
      // Auto-edición estricta: un colaborador/practicante solo puede actualizar datos básicos de contacto/perfil,
      // nunca rol, estado, sede, departamento, horario, NFC, correo, DNI ni contraseña sin verificación.
      delete data.role;
      delete data.isActive;
      delete data.locationId;
      delete data.departmentId;
      delete data.scheduleId;
      delete data.nfcCardUid;
      delete data.email;
      delete data.documentId;
      delete data.password;
      delete data.additionalLocationIds;
      delete data.additionalDepartmentIds;
    } else {
      if (!canManageTargetRole(userRole, existing.role)) {
        return NextResponse.json(
          { error: "No tienes permiso para modificar un usuario con este rol" },
          { status: 403 }
        );
      }

      const belongsToSupervisorLoc =
        existing.locationId === supervisorLocationId ||
        existing.additionalLocations.some((al) => al.locationId === supervisorLocationId);

      if (userRole === "SUPERVISOR" && supervisorLocationId && !belongsToSupervisorLoc) {
        return NextResponse.json(
          { error: "No tienes permiso para modificar usuarios de otra sede" },
          { status: 403 }
        );
      }

      if (data.role && !canAssignRole(userRole, data.role)) {
        return NextResponse.json(
          { error: "No tienes permiso para asignar este rol" },
          { status: 403 }
        );
      }

      const fkCheck = await verifyOrgForeignKeys({
        organizationId: session.user.organizationId,
        locationId: data.locationId,
        departmentId: data.departmentId,
        scheduleId: data.scheduleId,
        requiredLocationId: userRole === "SUPERVISOR" ? supervisorLocationId : undefined,
      });
      if (!fkCheck.valid) {
        return NextResponse.json({ error: fkCheck.error }, { status: 403 });
      }
    }

    // Verificar unicidad de correo si cambió
    if (data.email && data.email.toLowerCase() !== existing.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: data.email.toLowerCase() },
      });
      if (emailTaken) {
        return NextResponse.json(
          { error: "Ya existe otro usuario con este correo" },
          { status: 409 }
        );
      }
    }

    // Verificar unicidad de tarjeta NFC si cambió
    if (data.nfcCardUid && data.nfcCardUid.trim() !== "" && data.nfcCardUid.trim() !== existing.nfcCardUid) {
      const nfcTaken = await prisma.user.findUnique({
        where: { nfcCardUid: data.nfcCardUid.trim() },
      });
      if (nfcTaken && nfcTaken.id !== id) {
        return NextResponse.json(
          { error: "Ya existe otro usuario con esta tarjeta NFC asignada" },
          { status: 409 }
        );
      }
    }

    const updateData: any = {};
    if (data.firstName) updateData.firstName = data.firstName;
    if (data.lastName) updateData.lastName = data.lastName;
    if (data.email) updateData.email = data.email.toLowerCase();
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.documentId !== undefined) updateData.documentId = data.documentId;
    if (data.birthDate !== undefined) {
      updateData.birthDate = data.birthDate && data.birthDate.trim() !== "" ? new Date(data.birthDate) : null;
    }
    if (data.role) {
      updateData.role = data.role;
      if (data.role === UserRole.PRACTICANTE && existing.role !== UserRole.PRACTICANTE) {
        updateData.vacationDaysPerYear = 0;
      } else if (
        data.role !== UserRole.PRACTICANTE &&
        existing.role === UserRole.PRACTICANTE &&
        existing.vacationDaysPerYear === 0
      ) {
        updateData.vacationDaysPerYear = 30;
      }
    }
    if (data.locationId !== undefined) updateData.locationId = data.locationId;
    if (data.departmentId !== undefined) updateData.departmentId = data.departmentId;
    if (data.isActive !== undefined) {
      updateData.isActive = data.isActive;
      if (data.isActive === false) {
        updateData.qrInvalidatedAt = new Date();
      }
    }
    if (data.nfcCardUid !== undefined) {
      updateData.nfcCardUid = data.nfcCardUid && data.nfcCardUid.trim() !== "" ? data.nfcCardUid.trim() : null;
    }

    if (data.password) {
      updateData.passwordHash = await bcrypt.hash(data.password, 12);
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: updateData,
        include: {
          location: true,
        },
      });

      if (data.scheduleId !== undefined) {
        const effectiveNow = getLocalTodayDate(new Date(), DEFAULT_TIMEZONE);
        await tx.userSchedule.updateMany({
          where: {
            userId: id,
            OR: [{ validUntil: null }, { validUntil: { gt: effectiveNow } }],
          },
          data: { validUntil: effectiveNow },
        });

        if (data.scheduleId) {
          await tx.userSchedule.create({
            data: {
              userId: id,
              scheduleId: data.scheduleId,
              validFrom: effectiveNow,
            },
          });
        }
      }

      if (data.additionalLocationIds !== undefined) {
        const primaryLocId = data.locationId !== undefined ? data.locationId : existing.locationId;
        const extraLocIds = Array.from(
          new Set(data.additionalLocationIds.filter((lid) => lid !== primaryLocId))
        );
        await tx.userLocation.deleteMany({ where: { userId: id } });
        if (extraLocIds.length > 0) {
          const validLocs = await tx.location.findMany({
            where: { id: { in: extraLocIds }, organizationId: session.user.organizationId },
            select: { id: true },
          });
          if (validLocs.length > 0) {
            await tx.userLocation.createMany({
              data: validLocs.map((l) => ({ userId: id, locationId: l.id })),
              skipDuplicates: true,
            });
          }
        }
      }

      if (data.additionalDepartmentIds !== undefined) {
        const primaryDeptId = data.departmentId !== undefined ? data.departmentId : existing.departmentId;
        const extraDeptIds = Array.from(
          new Set(data.additionalDepartmentIds.filter((did) => did !== primaryDeptId))
        );
        await tx.userDepartment.deleteMany({ where: { userId: id } });
        if (extraDeptIds.length > 0) {
          const validDepts = await tx.department.findMany({
            where: { id: { in: extraDeptIds }, organizationId: session.user.organizationId },
            select: { id: true },
          });
          if (validDepts.length > 0) {
            await tx.userDepartment.createMany({
              data: validDepts.map((d) => ({ userId: id, departmentId: d.id })),
              skipDuplicates: true,
            });
          }
        }
      }

      return user;
    });

    // ── Log de Auditoría ───────────────────────────────────────────────────
    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: AuditAction.USER_UPDATED,
      entityType: "USER",
      entityId: id,
      oldData: {
        firstName: existing.firstName,
        lastName: existing.lastName,
        email: existing.email,
        role: existing.role,
        isActive: existing.isActive,
        locationId: existing.locationId,
      },
      newData: {
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        email: updatedUser.email,
        role: updatedUser.role,
        isActive: updatedUser.isActive,
        locationId: updatedUser.locationId,
        updatedBy: session.user.email,
      },
      req,
    });

    void dispatchWebhookEvent(session.user.organizationId, {
      eventId: `evt_${crypto.randomUUID()}`,
      eventType: "EMPLOYEE_UPDATED",
      action: "UPDATED",
      organizationSlug: "",
      user: {
        id: updatedUser.id,
        documentId: updatedUser.documentId,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        email: updatedUser.email,
        role: updatedUser.role,
        isActive: updatedUser.isActive,
      },
    });

    const { passwordHash: _p, ...safeUpdatedUser } = updatedUser;
    return NextResponse.json({ user: safeUpdatedUser });
  } catch (error: any) {
    console.error("Error al actualizar usuario:", error);
    return NextResponse.json({ error: "Error al actualizar usuario" }, { status: 500 });
  }
}

// DELETE /api/users/[id]
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;

  const userRole = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(userRole)) {
    return NextResponse.json({ error: "No tienes permiso" }, { status: 403 });
  }

  if (id === session.user.id) {
    return NextResponse.json(
      { error: "No puedes desactivar tu propia cuenta" },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId: session.user.organizationId,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    if (!canManageTargetRole(userRole, existing.role)) {
      return NextResponse.json(
        { error: "No tienes permiso para desactivar un usuario con este rol" },
        { status: 403 }
      );
    }

    if (userRole === "SUPERVISOR" && supervisorLocationId && existing.locationId !== supervisorLocationId) {
      return NextResponse.json(
        { error: "No tienes permiso para desactivar usuarios de otra sede" },
        { status: 403 }
      );
    }

    // Soft delete: desactivar usuario y revocar QR
    const user = await prisma.user.update({
      where: { id },
      data: {
        isActive: false,
        qrInvalidatedAt: new Date(),
      },
    });

    // ── Log de Auditoría ───────────────────────────────────────────────────
    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: AuditAction.USER_DEACTIVATED,
      entityType: "USER",
      entityId: id,
      oldData: { isActive: existing.isActive, email: existing.email },
      newData: { isActive: false, qrInvalidatedAt: new Date(), deactivatedBy: session.user.email },
      req,
    });

    const { passwordHash: _d, ...safeDeletedUser } = user;
    return NextResponse.json({ message: "Usuario desactivado correctamente", user: safeDeletedUser });
  } catch (error: any) {
    console.error("Error al desactivar usuario:", error);
    return NextResponse.json({ error: "Error al desactivar usuario" }, { status: 500 });
  }
}
