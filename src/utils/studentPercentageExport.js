import ExcelJS from "exceljs";

export function buildStudentPercentageWorkbook(snapshot, period) {
  const term = snapshot.terms.find(item => String(item.id) === String(period));
  const annual = period === "year";
  if (!snapshot.students.length || (!annual && !term)) throw new Error("Generate a report for the selected term first.");
  if (annual && snapshot.terms.length < 2) throw new Error("Select exams from both terms and generate the report first.");
  const label = annual ? "Full Year" : term.name;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Student Percentages", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = [
    { header: "Admission Number", key: "admission", width: 22 },
    { header: "Roll Number", key: "roll", width: 16 },
    { header: "Student Name", key: "name", width: 32 },
    { header: "Class", key: "className", width: 16 },
    { header: "Section", key: "section", width: 14 },
    { header: "Session", key: "session", width: 18 },
    { header: "Period", key: "period", width: 20 },
    { header: "Percentage", key: "percentage", width: 16 },
  ];
  snapshot.students.forEach(student => {
    const value = annual ? student.grand_percent_weighted : student.term_percentages?.[String(period)];
    sheet.addRow({
      admission: String(student.admission_number ?? ""),
      roll: String(student.roll_number ?? ""),
      name: student.name || "",
      className: snapshot.className,
      section: snapshot.sectionName,
      session: snapshot.sessionName,
      period: label,
      percentage: value != null && Number.isFinite(Number(value)) ? Number(value) / 100 : null,
    });
  });
  sheet.getColumn("percentage").numFmt = "0.00%";
  sheet.getColumn("admission").numFmt = "@";
  sheet.getColumn("roll").numFmt = "@";
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
  sheet.getRow(1).height = 26;
  sheet.autoFilter = "A1:H1";
  const details = workbook.addWorksheet("Report Details");
  details.columns = [{ width: 24 }, { width: 100 }];
  details.addRows([
    ["Session", snapshot.sessionName], ["Class", snapshot.className],
    ["Section", snapshot.sectionName], ["Period", label],
    ["Selected exams", snapshot.examNames.join(", ")],
    ["Basis", "Selected exams, subjects and components from the generated report. Only scholastic marks count."],
    ["Full year", "Combines the weighted marks and counted maximum of the selected terms; not an average of term percentages."],
    ["Missing marks", "Uses report-card rules: missing/absent marks can contribute zero; excluded leave follows the configured counted maximum. Blank percentage means no counted maximum."],
  ]);
  details.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  return { workbook, label };
}
