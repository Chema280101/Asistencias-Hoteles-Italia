import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma, AuditAction } from "@asistencias/db";
import {
  pruneOldOperationalData,
  NOTIFICATION_RETENTION_DAYS,
  SCAN_AUDIT_RETENTION_DAYS,
} from "@/lib/jobs/retentionPruner";

describe("pruneOldOperationalData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("elimina notificaciones > 90 días y solo audit_logs ATTENDANCE_SCANNED > 180 días", async () => {
    const fixedNow = new Date("2026-11-28T12:00:00.000Z");

    vi.mocked(prisma.notification.deleteMany).mockResolvedValueOnce({ count: 14 } as any);
    vi.mocked(prisma.auditLog.deleteMany).mockResolvedValueOnce({ count: 42 } as any);

    const result = await pruneOldOperationalData(fixedNow);

    expect(result).toEqual({
      notificationsDeleted: 14,
      scanAuditLogsDeleted: 42,
    });

    const expectedNotifCutoff = new Date(
      fixedNow.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000
    );
    const expectedAuditCutoff = new Date(
      fixedNow.getTime() - SCAN_AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000
    );

    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: {
        createdAt: { lt: expectedNotifCutoff },
      },
    });

    expect(prisma.auditLog.deleteMany).toHaveBeenCalledWith({
      where: {
        action: AuditAction.ATTENDANCE_SCANNED,
        createdAt: { lt: expectedAuditCutoff },
      },
    });
  });
});
