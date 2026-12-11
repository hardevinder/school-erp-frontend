export const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
export const metricLabels = {
  pending: "Pending Till Date", sessionPending: "Whole Session Pending",
  expected: "Expected Session Collection", received: "Received", tillTotal: "Total Till Date", all: "All Students",
};
export function collectionRows(payload, feeType = "all") {
  const rows = new Map();
  const admissions = new Map();
  (payload.students || []).forEach((student) => {
    const key = String(student.studentId || student.id || `admission:${student.admissionNumber}`);
    let pending = 0, sessionPending = 0;
    for (const head of student.heads || []) {
      if (feeType !== "all" && Boolean(head.isTransport) !== (feeType === "van")) continue;
      const whole = Math.max(Number(head.remaining) || 0, 0) + Math.max(Number(head.fine ?? head.fineAmount) || 0, 0);
      sessionPending += whole;
      if (head.isOpeningBalance || (head.dueDate && String(head.dueDate).slice(0, 10) <= payload.tillDate)) pending += whole;
    }
    // Overall cards use the authoritative dataset totals; fee-type cards use head totals.
    if (feeType === "all") {
      pending = Number(student.totalDueTillDate) || 0;
      sessionPending = Number(student.totalDueAllTime) || 0;
    }
    rows.set(key, { key, name: student.name, admissionNumber: String(student.admissionNumber || ""),
      className: student.className || "", sectionName: student.sectionName || "", pending, sessionPending, received: 0 });
    if (student.admissionNumber) admissions.set(String(student.admissionNumber), key);
  });
  (payload.receipts || []).forEach((receipt, index) => {
    const student = receipt.Student || {};
    const admission = String(receipt.AdmissionNumber || student.admission_number || "");
    const id = receipt.Student_ID || student.id;
    const key = (id && rows.has(String(id)) ? String(id) : admissions.get(admission)) ||
      (id ? String(id) : admission ? `admission:${admission}` : `unlinked:${index}`);
    if (!rows.has(key)) rows.set(key, { key, name: student.name || "Student record unavailable", admissionNumber: admission,
      className: student.Class?.class_name || "", sectionName: student.Section?.section_name || "", pending: 0, sessionPending: 0, received: 0 });
    const row = rows.get(key);
    row.received += (feeType !== "van" ? Number(receipt.Fee_Recieved) || 0 : 0) +
      (feeType !== "academic" ? Number(receipt.VanFee) || 0 : 0);
  });
  return [...rows.values()].map((row) => ({ ...row, received: money(row.received), pending: money(row.pending),
    sessionPending: money(row.sessionPending), expected: money(row.received + row.sessionPending), tillTotal: money(row.received + row.pending) }))
    .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.name.localeCompare(b.name));
}
export function filterCollectionRows(rows, { search = "", className = "", sectionName = "", metric = "all" }) {
  const q = search.trim().toLowerCase();
  return rows.filter((row) => (!className || row.className === className) && (!sectionName || row.sectionName === sectionName) &&
    (!q || `${row.name} ${row.admissionNumber}`.toLowerCase().includes(q)) &&
    (metric === "all" || (metric === "received" ? row.received !== 0 : row[metric] > 0)));
}
export function collectionTotals(rows) {
  return rows.reduce((total, row) => {
    for (const key of ["received", "pending", "sessionPending", "expected", "tillTotal"]) total[key] = money(total[key] + row[key]);
    return total;
  }, { received: 0, pending: 0, sessionPending: 0, expected: 0, tillTotal: 0 });
}
