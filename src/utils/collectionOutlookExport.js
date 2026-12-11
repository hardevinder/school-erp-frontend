import ExcelJS from "exceljs";
import { metricLabels } from "./collectionOutlook";

export const collectionColumns = [
  ["admissionNumber", "Admission Number", 22], ["name", "Student Name", 32], ["className", "Class", 16], ["sectionName", "Section", 12],
  ["received", "Received", 20], ["pending", "Pending Till Date", 22], ["sessionPending", "Session Pending", 22],
  ["tillTotal", "Total Till Date", 22], ["expected", "Expected Session Collection", 28],
];

export function buildCollectionWorkbook({ sessionName, tillDate, feeType, metric, className, sectionName, search, filtered, totals }) {
      const workbook = new ExcelJS.Workbook();
      const summary = workbook.addWorksheet("Summary");
      summary.collectionColumns = [{ width: 32 }, { width: 55 }];
      summary.addRows([
        ["Collection Outlook", "Filtered student report"], ["Session", sessionName], ["Due cutoff", tillDate],
        ["Fee type", feeType], ["View", metricLabels[metric]], ["Class", className || "All"], ["Section", sectionName || "All"],
        ["Search", search || "None"], ["Students", filtered.length],
        ...Object.entries(totals).map(([key, value]) => [metricLabels[key], value]),
        ["Receipt scope", "All non-cancelled receipts in the selected session; excludes received fines."],
        ["Dues scope", "Current outstanding balances; cutoff selects due installments, not a historical ledger snapshot."],
      ]);
      const sheet = workbook.addWorksheet("Students", { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.collectionColumns = collectionColumns.map(([key, header, width]) => ({ key, header, width }));
      filtered.forEach((row) => sheet.addRow(row));
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, filtered.length + 1), column: collectionColumns.length } };
      sheet.addRow({ name: "TOTAL", ...totals }).font = { bold: true };
      for (let i = 5; i <= collectionColumns.length; i++) sheet.getColumn(i).numFmt = '#,##0.00';
      for (const tab of [summary, sheet]) {
        tab.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
        tab.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006653" } };
      }
  return workbook;
}
