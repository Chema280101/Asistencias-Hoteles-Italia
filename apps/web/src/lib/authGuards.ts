import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { prisma, UserRole } from "@asistencias/db";
export {
  ROLE_HIERARCHY,
  WORKER_ROLES,
  isWorkerRole,
  canManageTargetRole,
  canAssignRole,
} from "@/lib/roleHierarchy";

/**
 * Valida que las claves foráneas opcionales (`locationId`, `departmentId`, `scheduleId`)
 * pertenezcan a `organizationId` (y opcionalmente a `requiredLocationId` para supervisores).
 */
export async function verifyOrgForeignKeys(params: {
  organizationId: string;
  locationId?: string | null;
  departmentId?: string | null;
  scheduleId?: string | null;
  requiredLocationId?: string | null;
}): Promise<{ valid: true } | { valid: false; error: string }> {
  const { organizationId, locationId, departmentId, scheduleId, requiredLocationId } = params;

  if (locationId) {
    if (requiredLocationId && locationId !== requiredLocationId) {
      return { valid: false, error: "No tienes permiso para asignar una sede distinta a la tuya" };
    }
    const loc = await prisma.location.findFirst({
      where: { id: locationId, organizationId },
      select: { id: true },
    });
    if (!loc) {
      return { valid: false, error: "La sede especificada no pertenece a esta organización" };
    }
  }

  if (departmentId) {
    const dept = await prisma.department.findFirst({
      where: { id: departmentId, organizationId },
      select: { id: true },
    });
    if (!dept) {
      return { valid: false, error: "El departamento especificado no pertenece a esta organización" };
    }
  }

  if (scheduleId) {
    const sched = await prisma.schedule.findFirst({
      where: {
        id: scheduleId,
        organizationId,
        ...(requiredLocationId
          ? { OR: [{ locationId: null }, { locationId: requiredLocationId }] }
          : {}),
      },
      select: { id: true },
    });
    if (!sched) {
      return { valid: false, error: "El horario especificado no pertenece a esta organización o sede" };
    }
  }

  return { valid: true };
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  locationId?: string;
}

export type AuthResult =
  | { success: true; user: AuthenticatedUser }
  | { success: false; response: NextResponse };

/**
 * Valida que la sesión exista y que el usuario tenga uno de los roles permitidos.
 * Por defecto solo permite personal administrativo y supervisores.
 */
export async function requireAuthUser(
  allowedRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.SUPERVISOR]
): Promise<AuthResult> {
  const session = await auth();

  if (!session?.user?.id || !session?.user?.organizationId) {
    return {
      success: false,
      response: NextResponse.json(
        { error: "No autenticado. Inicie sesión para continuar." },
        { status: 401 }
      ),
    };
  }

  const role = session.user.role as UserRole;

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return {
      success: false,
      response: NextResponse.json(
        { error: "Acceso denegado: permisos insuficientes." },
        { status: 403 }
      ),
    };
  }

  return {
    success: true,
    user: {
      id: session.user.id,
      email: session.user.email || "",
      name: session.user.name || "",
      role,
      organizationId: session.user.organizationId,
      organizationName: session.user.organizationName,
      locationId: session.user.locationId,
    },
  };
}
