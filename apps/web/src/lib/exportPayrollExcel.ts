import { format } from "date-fns";
import {
  createPresenxaWorkbook,
  downloadExcelWorkbook,
  EXCEL_PALETTE,
  renderExecutiveHeader,
  styleTableHeader,
  TableColumnConfig,
} from "./excelDesignEngine";
import { formatUserRole } from "./exportUsersExcel";
import { formatAttendanceStatus } from "./attendanceFormatters";

export interface PayrollRow {
  documentId: string;
  fullName: string;
  email: string;
  role: string;
  locationName: string;
  departmentName: string;
  effectiveDays: number;
  holidayDays: number;
  workedHolidayDays?: number;
  workedHolidayHours?: number;
  workedHolidayDetails?: string;
  vacationDays: number;
  medicalLeaveDays: number;
  permitDays: number;
  unexcusedAbsences: number;
  incompleteDays?: number;
  lateCount: number;
  totalLateMinutes: number;
  totalWorkedHours: number;
  approvedOvertimeHours: number;
}

export interface WorkedHolidayDetailRow {
  date: string;
  holidayName: string;
  documentId: string;
  fullName: string;
  locationName: string;
  departmentName: string;
  status: string;
  entryTime: string;
  exitTime: string;
  workedHours: number;
}

export interface PayrollExportOptions {
  companyName?: string;
  ruc?: string | null;
  workedHolidaysDetail?: WorkedHolidayDetailRow[];
}

export async function exportPayrollToExcel(
  rows: PayrollRow[],
  startDate: string,
  endDate: string,
  options: PayrollExportOptions = {}
) {
  const companyName = options.companyName || "Empresa";
  const ruc = options.ruc || undefined;
  const now = new Date();
  const dateFormatted = format(now, "dd/MM/yyyy HH:mm");

  const workbook = createPresenxaWorkbook(
    `Tareo Pre-Planilla - ${companyName} (${startDate} al ${endDate})`
  );

  const sheet = workbook.addWorksheet("Tareo Pre-Planilla", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: true }],
  });

  renderExecutiveHeader(sheet, {
    reportTitle: `Tareo Mensual / Pre-Planilla Contable (${startDate} al ${endDate})`,
    organizationName: companyName,
    ruc,
    metaInfo: `Emisión: ${dateFormatted}  |  Colaboradores: ${rows.length}`,
    colSpan: 19,
  });

  const columns: TableColumnConfig[] = [
    { header: "DNI / Doc", key: "documentId", width: 15, align: "center", isCodeOrDoc: true },
    { header: "Colaborador", key: "fullName", width: 28, align: "left" },
    { header: "Sede", key: "locationName", width: 20, align: "left" },
    { header: "Departamento", key: "departmentName", width: 18, align: "left" },
    { header: "Rol", key: "role", width: 16, align: "center" },
    { header: "Días Efectivos", key: "effectiveDays", width: 14, align: "center" },
    { header: "Feriados Desc.", key: "holidayDays", width: 13, align: "center" },
    { header: "Feriados Trab.", key: "workedHolidayDays", width: 14, align: "center" },
    { header: "Horas Feriado", key: "workedHolidayHours", width: 14, align: "right" },
    { header: "Detalle Feriados Trabajados", key: "workedHolidayDetails", width: 32, align: "left" },
    { header: "Vacaciones", key: "vacationDays", width: 12, align: "center" },
    { header: "Desc. Médico", key: "medicalLeaveDays", width: 13, align: "center" },
    { header: "Permisos", key: "permitDays", width: 11, align: "center" },
    { header: "Faltas Injust.", key: "unexcusedAbsences", width: 13, align: "center" },
    { header: "Incompletos", key: "incompleteDays", width: 12, align: "center" },
    { header: "Tardanzas (#)", key: "lateCount", width: 13, align: "center" },
    { header: "Min. Tardanza", key: "totalLateMinutes", width: 14, align: "center" },
    { header: "Horas Trabajadas", key: "totalWorkedHours", width: 16, align: "right" },
    { header: "Horas Extras Aprob.", key: "approvedOvertimeHours", width: 18, align: "right" },
  ];

  const headerRowIdx = 5;
  styleTableHeader(sheet, headerRowIdx, columns, EXCEL_PALETTE.EMERALD_PRIMARY);

  sheet.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: columns.length },
  };

  const totals = {
    effectiveDays: 0,
    holidayDays: 0,
    workedHolidayDays: 0,
    workedHolidayHours: 0,
    vacationDays: 0,
    medicalLeaveDays: 0,
    permitDays: 0,
    unexcusedAbsences: 0,
    incompleteDays: 0,
    lateCount: 0,
    totalLateMinutes: 0,
    totalWorkedHours: 0,
    approvedOvertimeHours: 0,
  };

  const startRow = headerRowIdx + 1;
  rows.forEach((r, index) => {
    const row = sheet.getRow(startRow + index);
    row.height = 21;
    const isEven = index % 2 === 0;
    const zebraBg = isEven ? EXCEL_PALETTE.WHITE : EXCEL_PALETTE.ZEBRA_ROW;

    const workedHolidayDays = r.workedHolidayDays || 0;
    const workedHolidayHours = r.workedHolidayHours || 0;

    totals.effectiveDays += r.effectiveDays;
    totals.holidayDays += r.holidayDays;
    totals.workedHolidayDays += workedHolidayDays;
    totals.workedHolidayHours += workedHolidayHours;
    totals.vacationDays += r.vacationDays;
    totals.medicalLeaveDays += r.medicalLeaveDays;
    totals.permitDays += r.permitDays;
    totals.unexcusedAbsences += r.unexcusedAbsences;
    totals.incompleteDays += r.incompleteDays || 0;
    totals.lateCount += r.lateCount;
    totals.totalLateMinutes += r.totalLateMinutes;
    totals.totalWorkedHours += r.totalWorkedHours;
    totals.approvedOvertimeHours += r.approvedOvertimeHours;

    const values = [
      r.documentId,
      r.fullName,
      r.locationName,
      r.departmentName,
      formatUserRole(r.role),
      r.effectiveDays,
      r.holidayDays,
      workedHolidayDays,
      Number(workedHolidayHours.toFixed(2)),
      r.workedHolidayDetails || "—",
      r.vacationDays,
      r.medicalLeaveDays,
      r.permitDays,
      r.unexcusedAbsences,
      r.incompleteDays || 0,
      r.lateCount,
      r.totalLateMinutes,
      Number(r.totalWorkedHours.toFixed(2)),
      Number(r.approvedOvertimeHours.toFixed(2)),
    ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      const colDef = columns[colIdx];
      const highlightWorkedHoliday = workedHolidayDays > 0 && (colIdx === 7 || colIdx === 8);
      cell.value = val;
      cell.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: colIdx === 1 || highlightWorkedHoliday,
        color: { argb: highlightWorkedHoliday ? "FF6D28D9" : EXCEL_PALETTE.SLATE_HEADER },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: colDef.align || "left",
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: highlightWorkedHoliday ? "FFF5F3FF" : zebraBg },
      };
      cell.border = {
        top: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
        bottom: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
        left: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
        right: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
      };
      if (colDef.isCodeOrDoc) {
        cell.numFmt = "@";
      } else if (colIdx === 8 || colIdx >= 17) {
        cell.numFmt = "0.00";
      }
    });
  });

  // Fila de totales consolidados
  const totalRow = sheet.getRow(startRow + rows.length);
  totalRow.height = 24;
  const totalValues = [
    "TOTAL GENERAL",
    `${rows.length} colaboradores`,
    "",
    "",
    "",
    totals.effectiveDays,
    totals.holidayDays,
    totals.workedHolidayDays,
    Number(totals.workedHolidayHours.toFixed(2)),
    "",
    totals.vacationDays,
    totals.medicalLeaveDays,
    totals.permitDays,
    totals.unexcusedAbsences,
    totals.incompleteDays,
    totals.lateCount,
    totals.totalLateMinutes,
    Number(totals.totalWorkedHours.toFixed(2)),
    Number(totals.approvedOvertimeHours.toFixed(2)),
  ];

  totalValues.forEach((val, colIdx) => {
    const cell = totalRow.getCell(colIdx + 1);
    const colDef = columns[colIdx];
    cell.value = val;
    cell.font = {
      name: "Segoe UI",
      size: 9.5,
      bold: true,
      color: { argb: EXCEL_PALETTE.SLATE_HEADER },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F5F9" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: colDef.align || "left",
    };
    cell.border = {
      top: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_DARK_BORDER } },
      bottom: { style: "double", color: { argb: EXCEL_PALETTE.SLATE_DARK_BORDER } },
    };
    if (colIdx === 8 || colIdx >= 17) {
      cell.numFmt = "0.00";
    }
  });

  // Hoja 2: Detalle de Feriados Trabajados (para cálculo de sobretasa / pago extra)
  const holidayDetails = options.workedHolidaysDetail || [];
  const holidaySheet = workbook.addWorksheet("Feriados Trabajados", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: true }],
  });

  renderExecutiveHeader(holidaySheet, {
    reportTitle: `Detalle de Feriados Trabajados (${startDate} al ${endDate})`,
    organizationName: companyName,
    ruc,
    metaInfo: `Emisión: ${dateFormatted}  |  Registros en Feriado: ${holidayDetails.length}`,
    colSpan: 10,
  });

  const holidayColumns: TableColumnConfig[] = [
    { header: "Fecha", key: "date", width: 14, align: "center" },
    { header: "Feriado", key: "holidayName", width: 26, align: "left" },
    { header: "DNI / Doc", key: "documentId", width: 15, align: "center", isCodeOrDoc: true },
    { header: "Colaborador", key: "fullName", width: 28, align: "left" },
    { header: "Sede", key: "locationName", width: 20, align: "left" },
    { header: "Departamento", key: "departmentName", width: 18, align: "left" },
    { header: "Entrada", key: "entryTime", width: 12, align: "center" },
    { header: "Salida", key: "exitTime", width: 12, align: "center" },
    { header: "Horas Trabajadas", key: "workedHours", width: 16, align: "right" },
    { header: "Estado", key: "status", width: 15, align: "center" },
  ];

  styleTableHeader(holidaySheet, 5, holidayColumns, EXCEL_PALETTE.SLATE_HEADER);
  holidaySheet.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: 5, column: holidayColumns.length },
  };

  if (holidayDetails.length === 0) {
    const emptyRow = holidaySheet.getRow(6);
    emptyRow.height = 24;
    holidaySheet.mergeCells(6, 1, 6, holidayColumns.length);
    const cell = emptyRow.getCell(1);
    cell.value = "No se registraron asistencias trabajadas en días feriados durante este período.";
    cell.font = { name: "Segoe UI", size: 9.5, italic: true, color: { argb: EXCEL_PALETTE.SLATE_MUTED } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  } else {
    let totalHolidayHours = 0;
    holidayDetails.forEach((item, index) => {
      const r = holidaySheet.getRow(6 + index);
      r.height = 21;
      const zebraBg = index % 2 === 0 ? EXCEL_PALETTE.WHITE : EXCEL_PALETTE.ZEBRA_ROW;
      totalHolidayHours += item.workedHours;

      const vals = [
        item.date,
        item.holidayName,
        item.documentId,
        item.fullName,
        item.locationName,
        item.departmentName,
        item.entryTime,
        item.exitTime,
        Number(item.workedHours.toFixed(2)),
        formatAttendanceStatus(item.status),
      ];

      vals.forEach((val, colIdx) => {
        const cell = r.getCell(colIdx + 1);
        const colDef = holidayColumns[colIdx];
        cell.value = val;
        cell.font = {
          name: "Segoe UI",
          size: 9.5,
          bold: colIdx === 1 || colIdx === 3,
          color: { argb: colIdx === 1 ? "FF6D28D9" : EXCEL_PALETTE.SLATE_HEADER },
        };
        cell.alignment = { vertical: "middle", horizontal: colDef.align || "left" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebraBg } };
        cell.border = {
          top: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
          bottom: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
          left: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
          right: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_BORDER } },
        };
        if (colDef.isCodeOrDoc) cell.numFmt = "@";
        if (colIdx === 8) cell.numFmt = "0.00";
      });
    });

    const holTotalRow = holidaySheet.getRow(6 + holidayDetails.length);
    holTotalRow.height = 24;
    [
      "TOTAL",
      `${holidayDetails.length} feriados trabajados`,
      "",
      "",
      "",
      "",
      "",
      "",
      Number(totalHolidayHours.toFixed(2)),
      "",
    ].forEach((val, colIdx) => {
      const cell = holTotalRow.getCell(colIdx + 1);
      const colDef = holidayColumns[colIdx];
      cell.value = val;
      cell.font = { name: "Segoe UI", size: 9.5, bold: true, color: { argb: EXCEL_PALETTE.SLATE_HEADER } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F3FF" } };
      cell.alignment = { vertical: "middle", horizontal: colDef.align || "left" };
      cell.border = {
        top: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_DARK_BORDER } },
        bottom: { style: "double", color: { argb: EXCEL_PALETTE.SLATE_DARK_BORDER } },
      };
      if (colIdx === 8) cell.numFmt = "0.00";
    });
  }

  const sanitizedOrg = companyName.replace(/[^a-zA-Z0-9]/g, "_");
  await downloadExcelWorkbook(
    workbook,
    `Tareo_PrePlanilla_${sanitizedOrg}_${startDate}_${endDate}.xlsx`
  );
}

const FLAT_PAYROLL_HEADERS = [
  "DNI_DOC",
  "COLABORADOR",
  "CORREO",
  "SEDE",
  "DEPARTAMENTO",
  "ROL",
  "DIAS_EFECTIVOS",
  "FERIADOS_DESC",
  "FERIADOS_TRAB",
  "HORAS_FERIADO",
  "VACACIONES",
  "DESC_MEDICO",
  "PERMISOS",
  "FALTAS_INJUST",
  "INCOMPLETOS",
  "TARDANZAS_CANT",
  "MIN_TARDANZA",
  "HORAS_TRABAJADAS",
  "HORAS_EXTRAS_APROB",
] as const;

function buildFlatPayrollValues(r: PayrollRow): Array<string | number> {
  return [
    r.documentId === "—" ? "" : r.documentId,
    r.fullName,
    r.email || "",
    r.locationName,
    r.departmentName,
    formatUserRole(r.role),
    r.effectiveDays,
    r.holidayDays,
    r.workedHolidayDays || 0,
    Number((r.workedHolidayHours || 0).toFixed(2)),
    r.vacationDays,
    r.medicalLeaveDays,
    r.permitDays,
    r.unexcusedAbsences,
    r.incompleteDays || 0,
    r.lateCount,
    r.totalLateMinutes,
    Number((r.totalWorkedHours || 0).toFixed(2)),
    Number((r.approvedOvertimeHours || 0).toFixed(2)),
  ];
}

function escapeCsvCell(value: string | number, delimiter: string): string {
  const str = String(value ?? "");
  if (str.includes(delimiter) || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exporta el tareo en formato CSV plano (UTF-8 con BOM, sin encabezados decorativos ni totales)
 * para importación directa en software contable o planillas (CONCAR, StarSoft, Siscont, Buk, etc.).
 */
export function exportPayrollFlatCsv(
  rows: PayrollRow[],
  startDate: string,
  endDate: string,
  delimiter = ";"
) {
  const lines = [
    FLAT_PAYROLL_HEADERS.join(delimiter),
    ...rows.map((r) =>
      buildFlatPayrollValues(r)
        .map((val) => escapeCsvCell(val, delimiter))
        .join(delimiter)
    ),
  ];

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Tareo_Contable_Plano_${startDate}_${endDate}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporta el tareo en Excel (.xlsx) plano: fila 1 con encabezados estándar y 1 fila por colaborador,
 * sin títulos combinados ni filas de totales, ideal para importación contable o cruces con fórmulas.
 */
export async function exportPayrollFlatExcel(
  rows: PayrollRow[],
  startDate: string,
  endDate: string
) {
  const workbook = createPresenxaWorkbook(`Tareo Plano ${startDate} al ${endDate}`);
  const sheet = workbook.addWorksheet("Tareo_Plano");

  sheet.addRow([...FLAT_PAYROLL_HEADERS]);
  const headerRow = sheet.getRow(1);
  headerRow.font = { name: "Segoe UI", size: 10, bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: EXCEL_PALETTE.SLATE_CARD } };
    cell.border = { bottom: { style: "thin", color: { argb: EXCEL_PALETTE.SLATE_DARK_BORDER } } };
  });

  rows.forEach((r) => {
    const dataRow = sheet.addRow(buildFlatPayrollValues(r));
    dataRow.getCell(1).numFmt = "@";
    [10, 18, 19].forEach((colIdx) => {
      dataRow.getCell(colIdx).numFmt = "0.00";
    });
  });

  sheet.columns.forEach((col, idx) => {
    col.width = idx === 1 || idx === 2 ? 26 : 16;
  });

  await downloadExcelWorkbook(
    workbook,
    `Tareo_Contable_Plano_${startDate}_${endDate}.xlsx`
  );
}
