/** @jest-environment node */
import ExcelJS from "exceljs";
import { buildStudentPercentageWorkbook } from "./studentPercentageExport";

const snapshot = {
  sessionName: "2025-26", className: "VI", sectionName: "A", examNames: ["Half Yearly", "Annual"],
  terms: [{ id: "7", name: "Term-1" }, { id: "12", name: "Term-2" }],
  students: [
    { name: "Example Student", admission_number: "00123", roll_number: "04", term_percentages: { 7: 50, 12: 90 }, grand_percent_weighted: 76.67 },
    { name: "Zero", admission_number: "=1+1", roll_number: 0, term_percentages: { 7: 0, 12: null }, grand_percent_weighted: null },
  ],
};

test('exports the selected term with text identifiers and selected historical class/session', async () => {
  const { workbook } = buildStudentPercentageWorkbook(snapshot, "7");
  const saved = new ExcelJS.Workbook();
  await saved.xlsx.load(await workbook.xlsx.writeBuffer());
  const sheet = saved.getWorksheet("Student Percentages");
  expect(sheet.getCell("A2").value).toBe("00123");
  expect(sheet.getCell("B2").value).toBe("04");
  expect(sheet.getCell("D2").value).toBe("VI");
  expect(sheet.getCell("F2").value).toBe("2025-26");
  expect(sheet.getCell("H2").value).toBe(0.5);
  expect(sheet.getCell("H2").numFmt).toBe("0.00%");
  expect(sheet.getCell("A3").value).toBe("=1+1");
  expect(sheet.getCell("A3").type).toBe(ExcelJS.ValueType.String);
  expect(sheet.getCell("H3").value).toBe(0);
});

test('uses backend yearly percentage rather than averaging term percentages', () => {
  const { workbook } = buildStudentPercentageWorkbook(snapshot, "year");
  expect(workbook.worksheets[0].getCell("H2").value).toBeCloseTo(0.7667);
  expect(workbook.worksheets[0].getCell("H3").value).toBeNull();
});

test('selects term by actual ID and keeps unavailable percentages blank', () => {
  const { workbook } = buildStudentPercentageWorkbook(snapshot, "12");
  expect(workbook.worksheets[0].getCell("H2").value).toBe(0.9);
  expect(workbook.worksheets[0].getCell("H3").value).toBeNull();
  expect(() => buildStudentPercentageWorkbook(snapshot, "2")).toThrow();
  expect(() => buildStudentPercentageWorkbook({ ...snapshot, terms: [snapshot.terms[1]] }, "year")).toThrow();
  expect(() => buildStudentPercentageWorkbook({ ...snapshot, students: [] }, "7")).toThrow();
});
