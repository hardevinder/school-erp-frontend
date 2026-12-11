import React, { useEffect, useState, useRef } from "react";
import api from "../api";

const labels = { rc: "RC", insurance: "Insurance", fitness: "Fitness certificate", permit: "Permit", puc: "Pollution (PUC)", road_tax: "Road tax", other: "Other" };
const stages = { "30_days": "30-day reminder", "15_days": "15-day reminder", "7_days": "7-day reminder", "1_day": "Final reminder", expired: "Expired" };
const base = "/buses/document-reminders";
export default function VehicleDocumentReminders({ refreshKey, autoRefresh }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const action = useRef(false);
  useEffect(() => {
    let active = true, pending = false;
    async function load() {
      if (!active || pending || action.current) return;
      pending = true;
      try {
        const { data: result } = await api.get(base);
        if (!Array.isArray(result?.reminders) || !Number.isSafeInteger(result.unreadCount) || result.unreadCount < 0) throw new Error("Invalid response");
        if (active) { setData(result); setError(""); }
      } catch { if (active) { setData(null); setError("Could not load document reminders."); } }
      finally { pending = false; }
    }
    load();
    const timer = autoRefresh ? setInterval(load, 60000) : null;
    return () => { active = false; if (timer !== null) clearInterval(timer); };
  }, [refreshKey, autoRefresh, version]);
  async function mark(id) {
    if (action.current) return;
    action.current = true; setBusy(true);
    try { await api.patch(id === null ? `${base}/read-all` : `${base}/${id}/read`); }
    catch { setError("Could not mark reminders as read. Please retry."); }
    finally { action.current = false; setBusy(false); setVersion(n => n + 1); }
  }
  return <section className="border-top mt-4 pt-3" aria-label="Document expiry reminders">
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <h3 className="h6 mb-0">Document expiry reminders {data && <span className="badge text-bg-primary">{data.unreadCount} unread</span>}</h3>
      <div className="d-flex flex-wrap gap-2">
        <button type="button" className="btn btn-outline-secondary btn-sm" disabled={busy} onClick={() => setVersion(n => n + 1)}>Refresh reminders</button>
        <button type="button" className="btn btn-outline-primary btn-sm" disabled={busy || !data?.unreadCount} onClick={() => mark(null)}>Mark all as read</button>
      </div>
    </div>
    {error && <p className="alert alert-warning" role="alert">{error}</p>}
    {!data && !error && <p className="text-muted" role="status">Loading reminders…</p>}
    {data && !data.reminders.length && <p className="text-muted mb-0">No document reminders recorded yet.</p>}
    {data?.reminders.map(r => <div key={r.id} className="border rounded-3 p-3 mb-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
      <div>
        <div className="fw-semibold">{labels[r.kind] || "Document"}{r.bus_no != null ? ` · Bus ${r.bus_no}` : ""}</div>
        <div className="small">{stages[r.milestone] || "Expiry reminder"} · Expiry: {r.expires_on}</div>
        <span className={`badge text-bg-${r.is_read ? "secondary" : r.milestone === "expired" ? "danger" : "warning"}`}>{r.is_read ? "Read" : "Unread"}</span>
      </div>
      {!r.is_read && <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => mark(r.id)}>Mark as read</button>}
    </div>)}
    {data?.reminders.length === 100 && <p className="small text-muted">Showing latest 100 reminders. Mark all as read includes older current reminders.</p>}
  </section>;
}
