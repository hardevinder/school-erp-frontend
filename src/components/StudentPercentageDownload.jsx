import React, { useState } from "react";
import { saveAs } from "file-saver";

export default function StudentPercentageDownload({ snapshot, stale }) {
  const [period, setPeriod] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = period || String(snapshot.terms[0]?.id || "");
  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const { buildStudentPercentageWorkbook } = await import("../utils/studentPercentageExport");
      const { workbook, label } = buildStudentPercentageWorkbook(snapshot, selected);
      const buffer = await workbook.xlsx.writeBuffer();
      const filename = `Student_Percentages_${snapshot.sessionName}_${snapshot.className}_${snapshot.sectionName}_${label}`.replace(/[^a-zA-Z0-9_-]/g, "_");
      saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`);
    } catch (err) {
      setError(err.message || "Could not download Excel. Please try again.");
    } finally { setBusy(false); }
  };
  return <section className="panel mb-3" aria-label="Student percentage Excel export">
    <h5>Download Student Percentages</h5>
    <div className="d-flex flex-wrap align-items-end gap-3">
      <div>
        <label htmlFor="percentage-export-period" className="form-label">Result period</label>
        <select id="percentage-export-period" className="form-select" value={selected} onChange={event => setPeriod(event.target.value)} disabled={busy || stale}>
          {snapshot.terms.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
          <option value="year" disabled={snapshot.terms.length < 2}>Full Year (both terms)</option>
        </select>
      </div>
      <button type="button" className="btn btn-success" disabled={busy || stale || !selected} onClick={download}>
        {busy ? "Preparing Excel…" : "Download Percentage Excel"}
      </button>
    </div>
    <p className="small text-muted mt-2 mb-0">Exports all {snapshot.students.length} loaded students with admission number, roll number, name, class, section, session and percentage. Uses the selected exams, subjects and components. For a full-year result, select all required exams and components from both terms before generating.</p>
    {stale && <p className="text-warning mt-2 mb-0" role="status">Filters changed. Generate the report again before downloading.</p>}
    {error && <p className="text-danger mt-2 mb-0" role="alert">{error}</p>}
  </section>;
}
