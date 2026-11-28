import { prisma, AuditAction } from "@asistencias/db";

export const NOTIFICATION_RETENTION_DAYS = 90;
export const SCAN_AUDIT_RETENTION_DAYS = 180;

export interface RetentionPruneResult {
  notificationsDeleted: number;
  scanAuditLogsDeleted: number;
}

/**
 * Poda automática de tablas auxiliares de alto crecimiento para mantener PostgreSQL
 * dentro de cuotas gratuitas a largo plazo (5+ años).
 *
 * Política:
 * - `attendances`: NUNCA se elimina (conservación legal de 5 años).
 * - `notifications`: elimina registros con antigüedad mayor a 90 días.
 * - `audit_logs`: elimina solo logs rutinarios `ATTENDANCE_SCANNED` > 180 días,
 *   preservando ediciones manuales, justificaciones, usuarios, permisos y seguridad.
 */
export async function pruneOldOperationalData(
  now: Date = new Date()
): Promise<RetentionPruneResult> {
  const notifCutoff = new Date(
    now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000
  );
  const auditCutoff = new Date(
    now.getTime() - SCAN_AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000
  );

  const [notifRes, auditRes] = await Promise.all([
    prisma.notification.deleteMany({
      where: {
        createdAt: { lt: notifCutoff },
      },
    }),
    prisma.auditLog.deleteMany({
      where: {
        action: AuditAction.ATTENDANCE_SCANNED,
        createdAt: { lt: auditCutoff },
      },
    }),
  ]);

  return {
    notificationsDeleted: notifRes.count,
    scanAuditLogsDeleted: auditRes.count,
  };
}
