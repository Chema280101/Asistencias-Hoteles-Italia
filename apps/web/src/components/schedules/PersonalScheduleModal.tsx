"use client";

import { useState, useEffect } from "react";
import {
  UserCog,
  CalendarDays,
  FileText,
  Check,
  Building,
  Layers,
  Clock,
  Sparkles,
} from "lucide-react";
import { clsx } from "clsx";
import { ModalShell } from "@/components/ui/ModalShell";
import { FormField, getFormInputClass } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface SimpleOption {
  id: string;
  name: string;
}

interface UserOption {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  documentId?: string | null;
}

interface DayRuleDraft {
  entry: string;
  exit: string;
  isSplit: boolean;
  entry2: string;
  exit2: string;
  locationId: string;
  departmentId: string;
}

export interface CreatedPersonalSchedule {
  id: string;
  name: string;
  entryHour: number;
  entryMinute: number;
  exitHour: number;
  exitMinute: number;
  isSplit?: boolean;
  entryHour2?: number | null;
  entryMinute2?: number | null;
  exitHour2?: number | null;
  exitMinute2?: number | null;
  dailyRules?: Record<string, any> | null;
}

interface PersonalScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (schedule: CreatedPersonalSchedule, userId: string) => void;
  fixedUser?: { id: string; firstName: string; lastName: string } | null;
  locations?: SimpleOption[];
  departments?: SimpleOption[];
}

const DAYS_OF_WEEK = [
  { bit: 1, label: "Lun", fullLabel: "Lunes" },
  { bit: 2, label: "Mar", fullLabel: "Martes" },
  { bit: 4, label: "Mié", fullLabel: "Miércoles" },
  { bit: 8, label: "Jue", fullLabel: "Jueves" },
  { bit: 16, label: "Vie", fullLabel: "Viernes" },
  { bit: 32, label: "Sáb", fullLabel: "Sábado" },
  { bit: 64, label: "Dom", fullLabel: "Domingo" },
];

const DEFAULT_DAY_DRAFT: DayRuleDraft = {
  entry: "08:00",
  exit: "17:00",
  isSplit: false,
  entry2: "15:00",
  exit2: "19:00",
  locationId: "",
  departmentId: "",
};

function buildInitialDaysMap(): Record<string, DayRuleDraft> {
  const map: Record<string, DayRuleDraft> = {};
  for (const d of DAYS_OF_WEEK) {
    map[String(d.bit)] = { ...DEFAULT_DAY_DRAFT };
  }
  return map;
}

export function PersonalScheduleModal({
  isOpen,
  onClose,
  onCreated,
  fixedUser = null,
  locations: propLocations,
  departments: propDepartments,
}: PersonalScheduleModalProps) {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [locations, setLocations] = useState<SimpleOption[]>(propLocations || []);
  const [departments, setDepartments] = useState<SimpleOption[]>(propDepartments || []);

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [name, setName] = useState<string>("");
  const [nameTouched, setNameTouched] = useState(false);
  const [workdaysMask, setWorkdaysMask] = useState<number>(31);
  const [toleranceMinutes, setToleranceMinutes] = useState<number>(10);
  const [dayDrafts, setDayDrafts] = useState<Record<string, DayRuleDraft>>(buildInitialDaysMap);

  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (propLocations) setLocations(propLocations);
  }, [propLocations]);

  useEffect(() => {
    if (propDepartments) setDepartments(propDepartments);
  }, [propDepartments]);

  useEffect(() => {
    if (!isOpen) return;

    setError("");
    setWorkdaysMask(31);
    setToleranceMinutes(10);
    setDayDrafts(buildInitialDaysMap());
    setNameTouched(false);

    if (fixedUser) {
      setSelectedUserId(fixedUser.id);
      setName(`Personal · ${fixedUser.firstName} ${fixedUser.lastName}`.trim());
    } else {
      setSelectedUserId("");
      setName("");
    }

    const fetches: Promise<void>[] = [];
    if (!fixedUser && users.length === 0) {
      fetches.push(
        fetch("/api/users?isActive=true")
          .then((r) => r.json())
          .then((d) => {
            if (Array.isArray(d.users)) setUsers(d.users);
          })
          .catch(() => {})
      );
    }
    if ((!propLocations || propLocations.length === 0) && locations.length === 0) {
      fetches.push(
        fetch("/api/locations")
          .then((r) => r.json())
          .then((d) => {
            if (Array.isArray(d.locations)) setLocations(d.locations);
          })
          .catch(() => {})
      );
    }
    if ((!propDepartments || propDepartments.length === 0) && departments.length === 0) {
      fetches.push(
        fetch("/api/departments")
          .then((r) => r.json())
          .then((d) => {
            if (Array.isArray(d.departments)) setDepartments(d.departments);
          })
          .catch(() => {})
      );
    }
    void Promise.all(fetches);
  }, [isOpen, fixedUser]);

  if (!isOpen) return null;

  const handleSelectUser = (uid: string) => {
    setSelectedUserId(uid);
    if (!nameTouched) {
      const found = users.find((u) => u.id === uid);
      if (found) {
        setName(`Personal · ${found.firstName} ${found.lastName}`.trim());
      }
    }
  };

  const toggleDay = (bit: number) => {
    if (workdaysMask & bit) {
      if (workdaysMask === bit) return;
      setWorkdaysMask(workdaysMask & ~bit);
    } else {
      setWorkdaysMask(workdaysMask | bit);
    }
  };

  const updateDay = (bitKey: string, patch: Partial<DayRuleDraft>) => {
    setDayDrafts((prev) => ({
      ...prev,
      [bitKey]: { ...(prev[bitKey] || DEFAULT_DAY_DRAFT), ...patch },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const targetUserId = fixedUser?.id || selectedUserId;
    if (!targetUserId) {
      setError("Selecciona el colaborador al que se le asignará este horario.");
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Ingresa un nombre para el horario personalizado.");
      return;
    }

    const activeDays = DAYS_OF_WEEK.filter((d) => Boolean(workdaysMask & d.bit));
    if (activeDays.length === 0) {
      setError("Selecciona al menos un día laboral.");
      return;
    }

    const dailyRules: Record<string, any> = {};
    let firstRule: any = null;

    for (const day of activeDays) {
      const key = String(day.bit);
      const draft = dayDrafts[key] || DEFAULT_DAY_DRAFT;
      const [eH, eM] = draft.entry.split(":").map(Number);
      const [xH, xM] = draft.exit.split(":").map(Number);
      if (Number.isNaN(eH) || Number.isNaN(eM) || Number.isNaN(xH) || Number.isNaN(xM)) {
        setError(`Ingresa horas válidas para ${day.fullLabel}.`);
        return;
      }

      let eH2: number | null = null;
      let eM2: number | null = null;
      let xH2: number | null = null;
      let xM2: number | null = null;
      if (draft.isSplit) {
        const [pEH2, pEM2] = draft.entry2.split(":").map(Number);
        const [pXH2, pXM2] = draft.exit2.split(":").map(Number);
        if (Number.isNaN(pEH2) || Number.isNaN(pEM2) || Number.isNaN(pXH2) || Number.isNaN(pXM2)) {
          setError(`Ingresa horas válidas para el Tramo 2 de ${day.fullLabel}.`);
          return;
        }
        eH2 = pEH2;
        eM2 = pEM2;
        xH2 = pXH2;
        xM2 = pXM2;
      }

      const rule = {
        entryHour: eH,
        entryMinute: eM,
        exitHour: xH,
        exitMinute: xM,
        toleranceMinutes: Number(toleranceMinutes) || 0,
        isSplit: draft.isSplit,
        entryHour2: eH2,
        entryMinute2: eM2,
        exitHour2: xH2,
        exitMinute2: xM2,
        toleranceMinutes2: draft.isSplit ? Number(toleranceMinutes) || 0 : null,
        locationId: draft.locationId || null,
        departmentId: draft.departmentId || null,
      };
      dailyRules[key] = rule;
      if (!firstRule) firstRule = rule;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          workdaysMask,
          entryHour: firstRule.entryHour,
          entryMinute: firstRule.entryMinute,
          exitHour: firstRule.exitHour,
          exitMinute: firstRule.exitMinute,
          toleranceMinutes: Number(toleranceMinutes) || 0,
          isSplit: Boolean(firstRule.isSplit),
          entryHour2: firstRule.isSplit ? firstRule.entryHour2 : null,
          entryMinute2: firstRule.isSplit ? firstRule.entryMinute2 : null,
          exitHour2: firstRule.isSplit ? firstRule.exitHour2 : null,
          exitMinute2: firstRule.isSplit ? firstRule.exitMinute2 : null,
          toleranceMinutes2: firstRule.isSplit ? Number(toleranceMinutes) || 0 : null,
          dailyRules,
          assignToUserId: targetUserId,
          locationId: null,
          isTemplate: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo crear el horario personalizado.");
        return;
      }
      onCreated(data.schedule, targetUserId);
      onClose();
    } catch {
      setError("Error de conexión al guardar el horario personalizado.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const footer = (
    <>
      <Button type="button" variant="secondary" size="lg" onClick={onClose} disabled={isSubmitting}>
        Cancelar
      </Button>
      <Button
        type="submit"
        form="personal-schedule-form"
        variant="primary"
        size="lg"
        isLoading={isSubmitting}
        icon={<Check className="w-4 h-4" />}
      >
        {isSubmitting ? "Guardando y asignando..." : "Crear y Asignar al Colaborador"}
      </Button>
    </>
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      preventClose={isSubmitting}
      closeOnBackdropClick={false}
      title="Crear Horario para Colaborador"
      description="Configura horas, sedes y áreas distintas por día y asígnalo en un solo paso"
      icon={UserCog}
      iconVariant="primary"
      maxWidth="3xl"
      footer={footer}
    >
      <form id="personal-schedule-form" onSubmit={handleSubmit} className="space-y-5 py-2" noValidate>
        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="px-4 py-3 rounded-2xl bg-danger-500/15 border border-danger-500/30 text-danger-700 dark:text-danger-300 text-xs font-medium"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fixedUser ? (
            <div className="p-3.5 rounded-2xl bg-primary-50/70 dark:bg-primary-500/10 border border-primary-200 dark:border-primary-500/30 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {fixedUser.firstName.charAt(0)}
                {fixedUser.lastName.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary-700 dark:text-primary-300">
                  Colaborador Seleccionado
                </p>
                <p className="text-sm font-bold text-surface-900 dark:text-white truncate">
                  {fixedUser.firstName} {fixedUser.lastName}
                </p>
              </div>
            </div>
          ) : (
            <FormField label="Colaborador" icon={UserCog} required>
              <CustomSelect
                value={selectedUserId}
                onChange={handleSelectUser}
                hasLeftIcon
                options={[
                  { value: "", label: "Seleccionar colaborador..." },
                  ...users.map((u) => ({
                    value: u.id,
                    label: `${u.firstName} ${u.lastName}`.trim(),
                    description: u.documentId ? `DNI: ${u.documentId}` : u.email,
                  })),
                ]}
              />
            </FormField>
          )}

          <FormField label="Nombre del Horario Personal" icon={FileText} required>
            <input
              type="text"
              required
              placeholder="Ej: Personal · Juan Pérez"
              value={name}
              onChange={(e) => {
                setNameTouched(true);
                setName(e.target.value);
              }}
              className={getFormInputClass({ hasLeftIcon: true })}
            />
          </FormField>
        </div>

        {/* Días laborales y tolerancia */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-primary-500" />
              Días que labora
            </label>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-surface-500 dark:text-surface-400 font-medium flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Tolerancia:
              </span>
              <input
                type="number"
                min={0}
                max={60}
                value={toleranceMinutes}
                onChange={(e) => setToleranceMinutes(Math.max(0, Number.parseInt(e.target.value) || 0))}
                className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-xs font-mono text-center text-surface-900 dark:text-white"
              />
              <span className="text-[11px] text-surface-500">min</span>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 sm:gap-2">
            {DAYS_OF_WEEK.map((d) => {
              const active = Boolean(workdaysMask & d.bit);
              return (
                <button
                  key={d.bit}
                  type="button"
                  onClick={() => toggleDay(d.bit)}
                  className={clsx(
                    "py-2 rounded-xl text-xs font-semibold border transition cursor-pointer",
                    active
                      ? "bg-primary-500 text-white border-primary-600 shadow-xs"
                      : "bg-surface-50 dark:bg-white/5 text-surface-500 dark:text-surface-400 border-surface-200 dark:border-white/10 hover:bg-surface-100 dark:hover:bg-white/10"
                  )}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Configuración día por día */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-surface-600 dark:text-surface-400">
            <Sparkles className="w-3.5 h-3.5 text-primary-500 shrink-0" />
            <span>
              Define las horas de cada día. Si eliges sedes o áreas distintas, se vincularán automáticamente al colaborador.
            </span>
          </div>

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
            {DAYS_OF_WEEK.filter((d) => Boolean(workdaysMask & d.bit)).map((day) => {
              const key = String(day.bit);
              const cfg = dayDrafts[key] || DEFAULT_DAY_DRAFT;

              return (
                <div
                  key={key}
                  className="p-3 rounded-2xl bg-surface-50 dark:bg-surface-900/60 border border-surface-200 dark:border-white/10 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-surface-900 dark:text-white w-20 shrink-0">
                      {day.fullLabel}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        aria-label={`Entrada ${day.fullLabel}`}
                        value={cfg.entry}
                        onChange={(e) => updateDay(key, { entry: e.target.value })}
                        className="px-2 py-1.5 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                      />
                      <span className="text-xs text-surface-400">a</span>
                      <input
                        type="time"
                        aria-label={`Salida ${day.fullLabel}`}
                        value={cfg.exit}
                        onChange={(e) => updateDay(key, { exit: e.target.value })}
                        className="px-2 py-1.5 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                      />
                    </div>

                    <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-surface-600 dark:text-surface-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.isSplit}
                        onChange={(e) => updateDay(key, { isSplit: e.target.checked })}
                        className="w-3.5 h-3.5 rounded text-primary-500"
                      />
                      Partido
                    </label>
                  </div>

                  {cfg.isSplit && (
                    <div className="flex items-center gap-1.5 sm:pl-22 text-xs">
                      <span className="text-[11px] font-semibold text-info-600 dark:text-info-400">Tramo 2:</span>
                      <input
                        type="time"
                        aria-label={`Entrada Tramo 2 ${day.fullLabel}`}
                        value={cfg.entry2}
                        onChange={(e) => updateDay(key, { entry2: e.target.value })}
                        className="px-2 py-1 rounded-lg bg-info-50/50 dark:bg-info-950/30 border border-info-200 dark:border-info-500/30 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                      />
                      <span className="text-xs text-surface-400">a</span>
                      <input
                        type="time"
                        aria-label={`Salida Tramo 2 ${day.fullLabel}`}
                        value={cfg.exit2}
                        onChange={(e) => updateDay(key, { exit2: e.target.value })}
                        className="px-2 py-1 rounded-lg bg-info-50/50 dark:bg-info-950/30 border border-info-200 dark:border-info-500/30 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                      />
                    </div>
                  )}

                  {(locations.length > 0 || departments.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:pl-22 pt-1">
                      {locations.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-surface-400 shrink-0" />
                          <select
                            aria-label={`Sede ${day.fullLabel}`}
                            value={cfg.locationId}
                            onChange={(e) => updateDay(key, { locationId: e.target.value })}
                            className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-[11px] text-surface-700 dark:text-surface-200 outline-none focus:border-primary-500"
                          >
                            <option value="">Sede habitual</option>
                            {locations.map((loc) => (
                              <option key={loc.id} value={loc.id}>
                                Sede: {loc.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {departments.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-surface-400 shrink-0" />
                          <select
                            aria-label={`Área ${day.fullLabel}`}
                            value={cfg.departmentId}
                            onChange={(e) => updateDay(key, { departmentId: e.target.value })}
                            className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-[11px] text-surface-700 dark:text-surface-200 outline-none focus:border-primary-500"
                          >
                            <option value="">Área habitual</option>
                            {departments.map((dept) => (
                              <option key={dept.id} value={dept.id}>
                                Área: {dept.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
