import React, { useEffect, useState } from "react";
import api from "../api";

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export default function DiaryCoveragePanel({ sessions, refreshKey }) {
  const [date, setDate] = useState(localToday);
  const [sessionId, setSessionId] = useState("");
  const [type, setType] = useState("");
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setResult(null);
    setError("");
    if (!date) {
      setLoading(false);
      return;
    }
    api.get("/diaries/coverage", { params: { date, sessionId: sessionId || undefined, type: type || undefined } })
      .then(({ data }) => { if (!cancelled) setResult(data); })
      .catch((err) => {
        if (!cancelled) setError(err?.response?.data?.error || "Failed to load diary status.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [date, sessionId, type, revision, refreshKey]);

  return (
    <section className="card border-0 shadow-sm rounded-4 mb-3" aria-labelledby="diary-coverage-heading">
      <div className="card-body p-3">
        <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
          <div>
            <h4 id="diary-coverage-heading" className="h5 mb-1">Missing diaries by date</h4>
            <p className="text-muted small mb-0">
              Checks class-sections with enabled students in the selected session. At least one active diary
              of the selected type counts as submitted, including private notes. List filters below do not affect this check.
            </p>
          </div>
          <button className="btn btn-outline-primary btn-sm" disabled={loading || !date} onClick={() => setRevision((v) => v + 1)}>
            Check again
          </button>
        </div>
        <div className="row g-2 mb-3">
          <div className="col-md-4">
            <label className="form-label" htmlFor="diary-coverage-date">Diary date</label>
            <input id="diary-coverage-date" className="form-control" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="form-label" htmlFor="diary-coverage-session">Session</label>
            <select id="diary-coverage-session" className="form-select" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
              <option value="">Active session</option>
              {sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label" htmlFor="diary-coverage-type">Diary type</label>
            <select id="diary-coverage-type" className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option>
              <option value="HOMEWORK">Homework</option>
              <option value="ANNOUNCEMENT">Announcement</option>
              <option value="REMARK">Remark</option>
            </select>
          </div>
        </div>
        <div aria-live="polite">
          {loading && <p className="text-muted mb-0">Checking diary status…</p>}
          {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
          {!date && <p className="text-muted mb-0">Select a date to check missing diaries.</p>}
          {!loading && result && <>
            <div className="d-flex flex-wrap gap-2 mb-3">
              <span className="badge bg-light text-dark border">{result.session.name}</span>
              <span className="badge bg-secondary">{result.total} class-sections</span>
              <span className="badge bg-success">{result.submitted} submitted</span>
              <span className="badge bg-danger">{result.missing.length} missing</span>
            </div>
            {!result.total ? <p className="text-muted mb-0">No class-sections with enabled students in this session.</p> :
              !result.missing.length ? <div className="alert alert-success mb-0">All class-sections have a diary for this date and type.</div> :
              <div className="table-responsive" style={{ maxHeight: 300, overflowY: "auto" }}>
                <table className="table table-sm table-striped align-middle mb-0">
                  <thead><tr><th scope="col">Class</th><th scope="col">Section</th><th scope="col">Status</th></tr></thead>
                  <tbody>{result.missing.map((row) => <tr key={`${row.class_id}:${row.section_id}`}>
                    <td>{row.class_name}</td><td>{row.section_name}</td><td><span className="badge bg-warning text-dark">Missing diary</span></td>
                  </tr>)}</tbody>
                </table>
              </div>}
          </>}
        </div>
      </div>
    </section>
  );
}
