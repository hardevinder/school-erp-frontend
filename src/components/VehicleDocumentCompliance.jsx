import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import VehicleDocumentReminders from "./VehicleDocumentReminders";

const cards = [
  ["Total vehicles", "totalVehicles", "primary"],
  ["Active documents", "activeDocuments", "primary"],
  ["Valid (over 30 days)", "valid", "success"],
  ["Due within 30 days", "dueWithin30Days", "warning"],
  ["Critical (0–7 days)", "critical", "warning"],
  ["Expired", "expired", "danger"],
];

export default function VehicleDocumentCompliance({ refreshKey, autoRefresh }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [manual, setManual] = useState(0);
  useEffect(() => {
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending || !active) return;
      pending = true;
      setLoading(true);
      try {
        const response = await api.get("/buses/document-compliance");
        const result = response.data;
        if (!result || !cards.every(([, key]) => Number.isSafeInteger(result[key]) && result[key] >= 0)) {
          throw new Error("Invalid compliance response");
        }
        if (active) { setData(result); setError(""); }
      } catch {
        if (active) { setData(null); setError("Could not load vehicle document compliance. Please retry."); }
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    }
    refresh();
    const timer = autoRefresh ? setInterval(refresh, 300000) : null;
    return () => { active = false; if (timer !== null) clearInterval(timer); };
  }, [refreshKey, autoRefresh, manual]);

  return <section className="card shadow-sm rounded-4 mb-3" aria-label="Vehicle document compliance">
    <div className="card-body p-3 p-md-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 className="h5 mb-1">Vehicle document compliance</h2>
          <p className="small text-muted mb-0">Insurance, PUC, fitness, tax, permit and RC.</p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline-secondary" disabled={loading} onClick={() => setManual(n => n + 1)}>Refresh</button>
          <Link className="btn btn-primary" to="/buses">Manage Documents</Link>
        </div>
      </div>
      {error && <div className="alert alert-warning" role="alert">{error}</div>}
      {loading && <p className="small text-muted" role="status">Updating document counts…</p>}
      {data && <>
        <div className="row g-3">
          {cards.map(([label, key, tone]) => <div className="col-6 col-lg-4 col-xl-2" key={key}>
            <div className={`border border-${tone} rounded-3 p-3 h-100`}>
              <div className="small text-muted">{label}</div>
              <div className={`fs-3 fw-semibold text-${tone}`}>{data[key]}</div>
            </div>
          </div>)}
        </div>
        <p className="small text-muted mt-3 mb-0">As of {data.today || "—"} (IST). The 30-day total includes critical documents. No expiry: {data.noExpiry ?? "—"}. Invalid dates: {data.invalidDate ?? "—"}.</p>
        <p className="small text-muted mb-0">Counts above reflect recorded documents, including multiple records of the same type.</p>
        {data.coverage ? <section className="border-top mt-3 pt-3" aria-label="Required document coverage">
          <h3 className="h6">Required document coverage</h3>
          <div className="row g-2 mb-3">
            {[["Expected", "expectedDocuments"], ["Recorded types", "recordedDocuments"], ["Missing records", "missingDocuments"], ["Missing attachments", "missingAttachments"], ["Ready beyond 30 days", "completeVehicles"], ["Vehicles needing attention", "vehiclesRequiringAttention"]].map(([label,key]) => <div className="col-6 col-lg-4" key={key}><div className="border rounded-3 p-2 h-100"><div className="small text-muted">{label}</div><div className="fs-4 fw-semibold">{data.coverage[key]}</div></div></div>)}
          </div>
          <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Document type</th><th>Missing</th><th>No attachment</th><th>Recorded but needs attention</th></tr></thead><tbody>{data.coverage.byKind.map(r => <tr key={r.kind}><th scope="row">{({insurance:"Insurance",puc:"Pollution (PUC)",fitness:"Fitness certificate",road_tax:"Road tax",permit:"Permit",rc:"RC"})[r.kind]}</th><td>{r.missing}</td><td>{r.missingAttachment}</td><td>{r.attention}</td></tr>)}</tbody></table></div>
          <p className="small text-muted">Six required types per active vehicle. Ready means each type has an attachment and validity beyond 30 days (RC without expiry is accepted). Attachment presence does not verify authenticity.</p>
        </section> : <p className="small text-muted">Document coverage unavailable; update the backend.</p>}
        {data.expired > 0 && <div className="alert alert-danger mt-3 mb-0">{data.expired} document(s) expired. Review and renew promptly.</div>}
        {data.dueWithin30Days > 0 && <div className="alert alert-warning mt-3 mb-0">{data.dueWithin30Days} document(s) due within 30 days.</div>}
      </>}
      <VehicleDocumentReminders refreshKey={refreshKey} autoRefresh={autoRefresh} />
    </div>
  </section>;
}
