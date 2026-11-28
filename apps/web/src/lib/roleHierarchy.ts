export const ROLE_HIERARCHY: Record<string, number> = {
  PRACTICANTE: 0,
  EMPLEADO: 0,
  SUPERVISOR: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

export const WORKER_ROLES = ["EMPLEADO", "PRACTICANTE"] as const;

export function isWorkerRole(role: string | null | undefined): boolean {
  return role === "EMPLEADO" || role === "PRACTICANTE";
}

/**
 * Determina si `callerRole` puede gestionar (editar/desactivar/resetear) a un usuario con `targetRole`.
 * - SUPER_ADMIN: puede gestionar cualquier rol.
 * - ADMIN: puede gestionar PRACTICANTE, EMPLEADO, SUPERVISOR y ADMIN (nunca SUPER_ADMIN).
 * - SUPERVISOR: solo puede gestionar EMPLEADO y PRACTICANTE.
 */
export function canManageTargetRole(callerRole: string, targetRole: string): boolean {
  if (callerRole === "SUPER_ADMIN") return true;
  if (callerRole === "ADMIN") {
    return targetRole !== "SUPER_ADMIN";
  }
  if (callerRole === "SUPERVISOR") {
    return targetRole === "EMPLEADO" || targetRole === "PRACTICANTE";
  }
  return false;
}

/**
 * Determina si `callerRole` puede asignar `newRole` al crear o editar un usuario.
 */
export function canAssignRole(callerRole: string, newRole: string): boolean {
  return canManageTargetRole(callerRole, newRole);
}
