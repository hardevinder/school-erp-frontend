import { collectionRows, filterCollectionRows, collectionTotals } from "./collectionOutlook";
const payload = {
  tillDate: "2026-12-11",
  students: [{ id: 1, studentId: 1, name: "Asha", admissionNumber: "001", className: "1st", sectionName: "A",
    totalDueTillDate: 110, totalDueAllTime: 310,
    heads: [{ remaining: 100, fine: 10, dueDate: "2026-12-01" },
      { remaining: 200, isTransport: true, dueDate: "2027-01-01" }] }],
  receipts: [
    { Student_ID: 1, AdmissionNumber: "001", Fee_Recieved: "50", VanFee: "20" },
    { Student_ID: 1, AdmissionNumber: "001", Fee_Recieved: "25", VanFee: "0" },
    { Student_ID: 2, AdmissionNumber: "002", Fee_Recieved: "300", VanFee: "10",
      Student: { name: "Bina", Class: { class_name: "2nd" }, Section: { section_name: "B" } } },
  ],
};
test("reconciles partial payments and receipt-only students without counting receipts twice", () => {
  const rows = collectionRows(payload);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ admissionNumber: "001", received: 95, pending: 110, sessionPending: 310, expected: 405, tillTotal: 205 });
  expect(collectionTotals(rows)).toEqual({ received: 405, pending: 110, sessionPending: 310, expected: 715, tillTotal: 515 });
});
test("academic and van receipts and dues reconcile with combined totals", () => {
  const academic = collectionTotals(collectionRows(payload, "academic"));
  const van = collectionTotals(collectionRows(payload, "van"));
  const combined = collectionTotals(collectionRows(payload));
  for (const key of Object.keys(combined)) expect(academic[key] + van[key]).toBe(combined[key]);
  expect(van.pending).toBe(0);
  expect(van.sessionPending).toBe(200);
});
test("filters student identity, class, section and selected balance before summaries/export", () => {
  const rows = collectionRows(payload);
  expect(filterCollectionRows(rows, { metric: "pending" })).toHaveLength(1);
  expect(filterCollectionRows(rows, { metric: "received" })).toHaveLength(2);
  expect(filterCollectionRows(rows, { search: "002", className: "2nd", sectionName: "B" })[0].name).toBe("Bina");
  expect(filterCollectionRows(rows, { className: "1st", sectionName: "B" })).toEqual([]);
});
test("opening balances are due without a due date and negative remaining is clamped", () => {
  const rows = collectionRows({ ...payload, receipts: [], students: [{ ...payload.students[0], heads: [
    { remaining: 40, isOpeningBalance: true }, { remaining: -50, dueDate: "2026-01-01" },
  ] }] }, "academic");
  expect(rows[0].pending).toBe(40);
  expect(rows[0].sessionPending).toBe(40);
});
test("keeps negative receipt adjustments in the received report", () => {
  const rows = collectionRows({ receipts: [{ Student_ID: 8, Fee_Recieved: -20 }] });
  expect(filterCollectionRows(rows, { metric: "received" })).toHaveLength(1);
  expect(collectionTotals(rows).received).toBe(-20);
});
