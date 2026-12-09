"use client";

import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  FileSpreadsheet,
  FileCode,
  Search,
  AlertTriangle,
  Clock,
  Users,
  CalendarCheck,
  Sparkles,
  Printer,
} from "lucide-react";
import { format } from "date-fns";
import { clsx } from "clsx";
import { ModalShell } from "@/components/ui/ModalShell";
import { Button } from "@/components/ui/Button";
import {
  PayrollRow,
  WorkedHolidayDetailRow,
  exportPayrollToExcel,
  exportPayrollFlatExcel,
  exportPayrollFlatCsv,
} from "@/lib/exportPayrollExcel";
import { formatUserRole } from "@/lib/exportUsersExcel";
import { useToast } from "@/providers/ToastProvider";

export interface PayrollPreviewData {
  period: { startDate: string; endDate: string };
  organizationName: string;
  ruc?: string | null;
  rows: PayrollRow[];
  workedHolidaysDetail?: WorkedHolidayDetailRow[];
}

interface PayrollPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: PayrollPreviewData | null;
}

type QuickFilter = "ALL" | "ALERTS" | "OVERTIME" | "HOLIDAYS";

/**
 * Modal de vista previa de Tareo / Pre-Planilla contable.
 * Permite validar días, faltas, tardanzas y horas extras antes de exportar a Excel o CSV plano.
 */
export function PayrollPreviewModal({
  isOpen,
  onClose,
  data,
}: Readonly<PayrollPreviewModalProps>) {
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [exportingType, setExportingType] = useState<"exec" | "flatXlsx" | "flatCsv" | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSearch("");
      setQuickFilter("ALL");
    }
  }, [isOpen]);

  const rows = data?.rows ?? [];

  const summary = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.totalEmployees += 1;
        acc.totalEffectiveDays += r.effectiveDays;
        acc.totalWorkedHours += r.totalWorkedHours || 0;
        acc.totalOvertimeHours += r.approvedOvertimeHours || 0;
        if (r.unexcusedAbsences > 0 || (r.incompleteDays || 0) > 0) {
          acc.alertEmployees += 1;
        }
        if ((r.approvedOvertimeHours || 0) > 0) {
          acc.overtimeEmployees += 1;
        }
        if ((r.workedHolidayDays || 0) > 0) {
          acc.holidayEmployees += 1;
        }
        return acc;
      },
      {
        totalEmployees: 0,
        totalEffectiveDays: 0,
        totalWorkedHours: 0,
        totalOvertimeHours: 0,
        alertEmployees: 0,
        overtimeEmployees: 0,
        holidayEmployees: 0,
      }
    );
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (quickFilter === "ALERTS" && r.unexcusedAbsences === 0 && (r.incompleteDays || 0) === 0) {
        return false;
      }
      if (quickFilter === "OVERTIME" && (r.approvedOvertimeHours || 0) === 0) {
        return false;
      }
      if (quickFilter === "HOLIDAYS" && (r.workedHolidayDays || 0) === 0) {
        return false;
      }
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.documentId.toLowerCase().includes(q) ||
        r.locationName.toLowerCase().includes(q) ||
        r.departmentName.toLowerCase().includes(q)
      );
    });
  }, [rows, quickFilter, search]);

  const handleExport = async (type: "exec" | "flatXlsx" | "flatCsv") => {
    if (!data) return;
    setExportingType(type);
    try {
      const { startDate, endDate } = data.period;
      if (type === "exec") {
        await exportPayrollToExcel(data.rows, startDate, endDate, {
          companyName: data.organizationName,
          ruc: data.ruc,
          workedHolidaysDetail: data.workedHolidaysDetail || [],
        });
        toast.success("Excel Ejecutivo de Pre-Planilla descargado");
      } else if (type === "flatXlsx") {
        await exportPayrollFlatExcel(data.rows, startDate, endDate);
        toast.success("Excel Plano Contable descargado");
      } else {
        exportPayrollFlatCsv(data.rows, startDate, endDate);
        toast.success("CSV Plano Contable descargado");
      }
    } catch (err: any) {
      toast.error(err?.message || "No se pudo exportar la pre-planilla");
    } finally {
      setExportingType(null);
    }
  };

  const periodText = data
    ? `Período: ${data.period.startDate} al ${data.period.endDate} · ${data.organizationName}`
    : "Cargando período...";

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <>
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Vista Previa de Tareo / Pre-Planilla"
      description={periodText}
      icon={FileSpreadsheet}
      iconVariant="success"
      maxWidth="7xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <p className="text-xs text-surface-500 dark:text-surface-400">
            Mostrando <span className="font-semibold text-surface-800 dark:text-surface-200">{filteredRows.length}</span> de{" "}
            <span className="font-semibold text-surface-800 dark:text-surface-200">{rows.length}</span> colaboradores
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrintPdf}
              disabled={rows.length === 0}
              icon={<Printer className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
            >
              PDF / Imprimir
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExport("flatCsv")}
              isLoading={exportingType === "flatCsv"}
              disabled={rows.length === 0}
              icon={<FileCode className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
            >
              CSV Plano Contable
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExport("flatXlsx")}
              isLoading={exportingType === "flatXlsx"}
              disabled={rows.length === 0}
              icon={<FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            >
              Excel Plano (.xlsx)
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleExport("exec")}
              isLoading={exportingType === "exec"}
              disabled={rows.length === 0}
              icon={<FileSpreadsheet className="w-4 h-4" />}
            >
              Excel Ejecutivo (.xlsx)
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Tarjetas resumen */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-850/60 border border-surface-200/80 dark:border-surface-800 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] text-surface-500 dark:text-surface-400">Colaboradores</p>
              <p className="text-base font-bold text-surface-900 dark:text-white">{summary.totalEmployees}</p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-850/60 border border-surface-200/80 dark:border-surface-800 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] text-surface-500 dark:text-surface-400">Días Efectivos (Total)</p>
              <p className="text-base font-bold text-surface-900 dark:text-white">{summary.totalEffectiveDays}</p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-850/60 border border-surface-200/80 dark:border-surface-800 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] text-surface-500 dark:text-surface-400">Horas / Extras Aprob.</p>
              <p className="text-base font-bold text-surface-900 dark:text-white">
                {summary.totalWorkedHours.toFixed(1)}h{" "}
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  (+{summary.totalOvertimeHours.toFixed(1)}h)
                </span>
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-850/60 border border-surface-200/80 dark:border-surface-800 flex items-center gap-3">
            <div
              className={clsx(
                "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                summary.alertEmployees > 0
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "bg-surface-200/70 text-surface-500 dark:bg-surface-800 dark:text-surface-400"
              )}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] text-surface-500 dark:text-surface-400">Con Faltas / Incomp.</p>
              <p className="text-base font-bold text-surface-900 dark:text-white">{summary.alertEmployees}</p>
            </div>
          </div>
        </div>

        {/* Filtros y buscador */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, DNI, sede o área..."
              className="w-full h-9 pl-9 pr-3 rounded-xl text-xs bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500/40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: `Todos (${rows.length})` },
                { id: "ALERTS", label: `Con alertas (${summary.alertEmployees})` },
                { id: "OVERTIME", label: `H. Extras (${summary.overtimeEmployees})` },
                { id: "HOLIDAYS", label: `Feriados trab. (${summary.holidayEmployees})` },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setQuickFilter(chip.id)}
                className={clsx(
                  "h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer border",
                  quickFilter === chip.id
                    ? "bg-primary-500 text-white border-primary-600 shadow-xs"
                    : "bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 border-surface-200 dark:border-surface-700 hover:bg-surface-200/70 dark:hover:bg-surface-700"
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tabla de pre-planilla */}
        <div className="rounded-xl border border-surface-200 dark:border-surface-800 overflow-hidden bg-white dark:bg-surface-900">
          <div className="overflow-x-auto max-h-[52vh]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-surface-100 dark:bg-surface-850 text-surface-600 dark:text-surface-300 border-b border-surface-200 dark:border-surface-800">
                <tr>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Colaborador</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Sede / Área</th>
                  <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">Días Efec.</th>
                  <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">Feriados (D/T)</th>
                  <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">Licencias (V/M/P)</th>
                  <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">Faltas</th>
                  <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">Incomp.</th>
                  <th className="py-2.5 px-2.5 font-bold text-center whitespace-nowrap">Tardanzas</th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">H. Trab.</th>
                  <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">H. Extras</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100 dark:divide-surface-800/80">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-surface-500 dark:text-surface-400">
                      No hay colaboradores que coincidan con el filtro actual.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((r) => {
                    const workedHol = r.workedHolidayDays || 0;
                    const incomplete = r.incompleteDays || 0;
                    const hasAlerts = r.unexcusedAbsences > 0 || incomplete > 0;
                    return (
                      <tr
                        key={r.documentId + r.email + r.fullName}
                        className={clsx(
                          "hover:bg-surface-50 dark:hover:bg-surface-850/50 transition-colors",
                          hasAlerts && "bg-amber-50/30 dark:bg-amber-950/10"
                        )}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-surface-900 dark:text-white leading-tight">
                            {r.fullName}
                          </div>
                          <div className="text-[11px] text-surface-500 dark:text-surface-400 flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono">DNI: {r.documentId}</span>
                            <span>·</span>
                            <span>{formatUserRole(r.role)}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-surface-800 dark:text-surface-200 font-medium">{r.locationName}</div>
                          <div className="text-[11px] text-surface-500 dark:text-surface-400 truncate max-w-[180px]" title={r.departmentName}>
                            {r.departmentName}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-bold text-surface-900 dark:text-white">
                          {r.effectiveDays}
                        </td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <span className="text-surface-600 dark:text-surface-300">{r.holidayDays}</span>
                          <span className="mx-1 text-surface-400">/</span>
                          <span
                            className={clsx(
                              "font-semibold",
                              workedHol > 0 ? "text-violet-600 dark:text-violet-400" : "text-surface-400"
                            )}
                            title={r.workedHolidayDetails || undefined}
                          >
                            {workedHol}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap font-mono text-[11px] text-surface-600 dark:text-surface-300">
                          {r.vacationDays}/{r.medicalLeaveDays}/{r.permitDays}
                        </td>
                        <td className="py-2.5 px-2.5 text-center">
                          {r.unexcusedAbsences > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                              {r.unexcusedAbsences}
                            </span>
                          ) : (
                            <span className="text-surface-400">0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-center">
                          {incomplete > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                              {incomplete}
                            </span>
                          ) : (
                            <span className="text-surface-400">0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          {r.lateCount > 0 ? (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              {r.lateCount} ({r.totalLateMinutes}m)
                            </span>
                          ) : (
                            <span className="text-surface-400">0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-surface-800 dark:text-surface-200">
                          {r.totalWorkedHours.toFixed(2)}h
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {r.approvedOvertimeHours > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                              <Sparkles className="w-3 h-3" />
                              +{r.approvedOvertimeHours.toFixed(2)}h
                            </span>
                          ) : (
                            <span className="text-surface-400">0.00h</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ModalShell>

      {mounted &&
        isOpen &&
        data &&
        createPortal(
          <div id="printable-report-portal" className="hidden print:block w-full bg-white text-slate-900 p-4">
            <div className="space-y-4 text-xs">
              {/* Header */}
              <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 uppercase tracking-tight">
                    Tareo / Pre-Planilla Contable
                  </h1>
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">
                    {data.organizationName}
                    {data.ruc ? ` · RUC: ${data.ruc}` : ""}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <p>
                    <strong>Período:</strong> {data.period.startDate} al {data.period.endDate}
                  </p>
                  <p>
                    <strong>Emisión:</strong> {format(new Date(), "dd/MM/yyyy HH:mm")}
                  </p>
                  <p>
                    <strong>Colaboradores:</strong> {filteredRows.length}
                  </p>
                </div>
              </div>

              {/* Resumen KPI */}
              <div className="grid grid-cols-4 gap-2 text-[11px]">
                <div className="border border-slate-300 rounded px-2.5 py-1.5">
                  <span className="text-slate-500 block">Colaboradores</span>
                  <strong className="text-sm text-slate-900">{summary.totalEmployees}</strong>
                </div>
                <div className="border border-slate-300 rounded px-2.5 py-1.5">
                  <span className="text-slate-500 block">Días Efectivos (Total)</span>
                  <strong className="text-sm text-slate-900">{summary.totalEffectiveDays}</strong>
                </div>
                <div className="border border-slate-300 rounded px-2.5 py-1.5">
                  <span className="text-slate-500 block">Horas / Extras Aprob.</span>
                  <strong className="text-sm text-slate-900">
                    {summary.totalWorkedHours.toFixed(1)}h (+{summary.totalOvertimeHours.toFixed(1)}h)
                  </strong>
                </div>
                <div className="border border-slate-300 rounded px-2.5 py-1.5">
                  <span className="text-slate-500 block">Con Faltas / Incomp.</span>
                  <strong className="text-sm text-slate-900">{summary.alertEmployees}</strong>
                </div>
              </div>

              {/* Tabla */}
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-400 text-slate-800">
                    <th className="py-1.5 px-2 text-left">DNI</th>
                    <th className="py-1.5 px-2 text-left">Colaborador</th>
                    <th className="py-1.5 px-2 text-left">Sede / Área</th>
                    <th className="py-1.5 px-1.5 text-center">D.Efec</th>
                    <th className="py-1.5 px-1.5 text-center">Fer(D/T)</th>
                    <th className="py-1.5 px-1.5 text-center">Lic(V/M/P)</th>
                    <th className="py-1.5 px-1.5 text-center">Faltas</th>
                    <th className="py-1.5 px-1.5 text-center">Incomp</th>
                    <th className="py-1.5 px-1.5 text-center">Tard.</th>
                    <th className="py-1.5 px-2 text-right">H.Trab</th>
                    <th className="py-1.5 px-2 text-right">H.Ext</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRows.map((r) => (
                    <tr key={`print-${r.documentId}-${r.email}-${r.fullName}`}>
                      <td className="py-1.5 px-2 font-mono">{r.documentId}</td>
                      <td className="py-1.5 px-2 font-semibold">{r.fullName}</td>
                      <td className="py-1.5 px-2">
                        {r.locationName} · {r.departmentName}
                      </td>
                      <td className="py-1.5 px-1.5 text-center font-bold">{r.effectiveDays}</td>
                      <td className="py-1.5 px-1.5 text-center">
                        {r.holidayDays}/{r.workedHolidayDays || 0}
                      </td>
                      <td className="py-1.5 px-1.5 text-center">
                        {r.vacationDays}/{r.medicalLeaveDays}/{r.permitDays}
                      </td>
                      <td className="py-1.5 px-1.5 text-center">{r.unexcusedAbsences}</td>
                      <td className="py-1.5 px-1.5 text-center">{r.incompleteDays || 0}</td>
                      <td className="py-1.5 px-1.5 text-center">
                        {r.lateCount > 0 ? `${r.lateCount} (${r.totalLateMinutes}m)` : "0"}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono">
                        {r.totalWorkedHours.toFixed(2)}h
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono">
                        {r.approvedOvertimeHours.toFixed(2)}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Firmas */}
              <div className="pt-8 grid grid-cols-2 gap-12 text-center text-slate-600 print-avoid-break">
                <div className="space-y-1">
                  <div className="border-t border-slate-400 w-3/4 mx-auto pt-1.5" />
                  <p className="font-bold text-[11px] text-slate-800">Responsable de RRHH / Administración</p>
                  <p className="text-[10px] text-slate-500">Firma y Sello</p>
                </div>
                <div className="space-y-1">
                  <div className="border-t border-slate-400 w-3/4 mx-auto pt-1.5" />
                  <p className="font-bold text-[11px] text-slate-800">Contabilidad / Gerencia</p>
                  <p className="text-[10px] text-slate-500">V°B° Pre-Planilla</p>
                </div>
              </div>
            </div>

            <style jsx global>{`
              @media print {
                @page {
                  size: A4 landscape;
                  margin: 8mm 10mm;
                }
              }
            `}</style>
          </div>,
          document.body
        )}
    </>
  );
}
