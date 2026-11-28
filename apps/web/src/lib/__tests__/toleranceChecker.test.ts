import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@asistencias/db";
import { checkToleranceWeeklyLimit } from "@/lib/toleranceChecker";

describe("checkToleranceWeeklyLimit", () => {
  const today = new Date("2026-11-25T00:00:00.000Z"); // Miércoles

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("usa límite por defecto de 2 cuando maxWeeklyTolerances no está configurado", async () => {
    vi.mocked(prisma.attendance.count).mockResolvedValueOnce(0);
    const first = await checkToleranceWeeklyLimit("u1", {}, today, 8 * 60 + 5, 8 * 60, 10);
    expect(first).toEqual({
      isLate: false,
      diffLate: 0,
      usedTolerance: true,
      exceededTolerance: false,
      isLastTolerance: false,
    });

    vi.mocked(prisma.attendance.count).mockResolvedValueOnce(1);
    const second = await checkToleranceWeeklyLimit("u1", {}, today, 8 * 60 + 5, 8 * 60, 10);
    expect(second).toEqual({
      isLate: false,
      diffLate: 0,
      usedTolerance: true,
      exceededTolerance: false,
      isLastTolerance: true,
    });

    vi.mocked(prisma.attendance.count).mockResolvedValueOnce(2);
    const third = await checkToleranceWeeklyLimit("u1", {}, today, 8 * 60 + 5, 8 * 60, 10);
    expect(third).toEqual({
      isLate: true,
      diffLate: 5,
      usedTolerance: true,
      exceededTolerance: true,
      isLastTolerance: false,
    });
  });

  it("respeta un límite semanal personalizado (ej. 4)", async () => {
    vi.mocked(prisma.attendance.count).mockResolvedValueOnce(3);
    const fourth = await checkToleranceWeeklyLimit(
      "u1",
      { maxWeeklyTolerances: 4 },
      today,
      8 * 60 + 4,
      8 * 60,
      10
    );
    expect(fourth.isLate).toBe(false);
    expect(fourth.isLastTolerance).toBe(true);
    expect(fourth.exceededTolerance).toBe(false);
  });

  it("trata maxWeeklyTolerances = 0 como modo estricto (tardanza inmediata)", async () => {
    vi.mocked(prisma.attendance.count).mockResolvedValueOnce(0);
    const res = await checkToleranceWeeklyLimit(
      "u1",
      { maxWeeklyTolerances: 0 },
      today,
      8 * 60 + 2,
      8 * 60,
      10
    );
    expect(res.isLate).toBe(true);
    expect(res.exceededTolerance).toBe(true);
    expect(res.diffLate).toBe(2);
  });

  it("permite tolerancias ilimitadas cuando maxWeeklyTolerances es null explícito", async () => {
    const res = await checkToleranceWeeklyLimit(
      "u1",
      { maxWeeklyTolerances: null },
      today,
      8 * 60 + 5,
      8 * 60,
      10
    );
    expect(res).toEqual({
      isLate: false,
      diffLate: 0,
      usedTolerance: true,
      exceededTolerance: false,
      isLastTolerance: false,
    });
    expect(prisma.attendance.count).not.toHaveBeenCalled();
  });
});
