import ExcelJS from "exceljs";
import { buildCollectionWorkbook } from "./collectionOutlookExport";
import { collectionTotals } from "./collectionOutlook";

test("Excel includes all filtered rows, numeric totals, filters and text admission numbers", async () => {
  const filtered = Array.from({ length: 60 }, (_, i) => ({ admissionNumber: `00${i}`, name: `Student ${i}`,
    className: "1st", sectionName: "A", received: 20, pending: 10, sessionPending: 40, tillTotal: 30, expected: 60 }));
  const workbook = buildCollectionWorkbook({ sessionName: "2026-27", tillDate: "2026-12-11", feeType: "academic",
    metric: "pending", className: "1st", sectionName: "A", search: "Student", filtered, totals: collectionTotals(filtered) });
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(await workbook.xlsx.writeBuffer());
  const students = restored.getWorksheet("Students");
  expect(students.rowCount).toBe(62);
  expect(students.getCell("A2").value).toBe("000");
  expect(students.getCell("E62").value).toBe(1200);
  expect(students.getCell("I62").value).toBe(3600);
  expect(restored.getWorksheet("Summary").getCell("B6").value).toBe("1st");
  expect(restored.getWorksheet("Summary").getCell("B9").value).toBe(60);
  expect(students.views[0].ySplit).toBe(1);
  expect(students.autoFilter).toBeTruthy();
});
