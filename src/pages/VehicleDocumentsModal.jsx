import React, { useEffect, useRef, useState } from "react";
import api from "../api";

const types = { rc: "Registration certificate", insurance: "Insurance", fitness: "Fitness certificate", permit: "Route permit", puc: "PUC", road_tax: "Road tax", other: "Other" };
const initial = { kind: "insurance", document_number: "", issued_on: "", expires_on: "", notes: "" };
const statuses = { valid: ["Valid", "success"], expiring_soon: ["Expiring within 30 days", "warning"], critical: ["Critical", "danger"], expired: ["Expired", "danger"], no_expiry: ["No expiry recorded", "secondary"], invalid_date: ["Invalid date", "danger"] };
const errorText = (e) => typeof e?.response?.data?.message === "string" ? e.response.data.message : "Operation failed. Please try again.";

export default function VehicleDocumentsModal({ bus, onClose }) {
  const dialog = useRef(null);
  const [form, setForm] = useState(initial);
  const [renewing, setRenewing] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  const base = `/buses/${encodeURIComponent(bus.id)}/documents`;
  useEffect(() => { const el = dialog.current; if (el && !el.open) el.showModal(); return () => { if (el?.open) el.close(); }; }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get(base).then(({ data }) => { if (active) setRows(Array.isArray(data.documents) ? data.documents : []); })
      .catch(e => { if (active) { setRows([]); setError(errorText(e)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base, version]);
  const change = (e) => setForm(v => ({ ...v, [e.target.name]: e.target.value }));
  const action = async (fn) => {
    setBusy(true); setError(""); setNotice("");
    try { await fn(); } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); setVersion(v => v + 1); }
  };
  const add = (e) => { e.preventDefault(); action(async () => {
    if (renewing && !window.confirm("Save renewal and archive the previous record? Attach the new certificate after saving.")) return;
    await api.post(renewing ? `${base}/${renewing.id}/renew` : base, { ...form, issued_on: form.issued_on || null, expires_on: form.expires_on || null });
    setNotice(renewing ? "Renewal saved. Previous record archived. Attach the new certificate below." : "Document saved. You can now attach its certificate below.");
    setRenewing(null); setForm(initial);
  }); };
  const beginRenewal = (row) => {
    setRenewing(row); setForm({...initial,kind:row.kind,document_number:row.document_number});
    setError(""); setNotice(""); dialog.current?.querySelector("form")?.scrollIntoView({block:"start"});
  };
  const attach = (row, file) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024 || !/\.(pdf|jpe?g|png)$/i.test(file.name)) { setError("Select a PDF, JPEG or PNG up to 20 MB."); return; }
    action(async () => { const body = new FormData(); body.append("file", file); await api.post(`${base}/${row.id}/file`, body, { headers: { "Content-Type": "multipart/form-data" } }); setNotice("Attachment uploaded."); });
  };
  const download = (row) => action(async () => {
    const { data } = await api.get(`${base}/${row.id}/file`, { responseType: "blob" });
    const ext = ({ "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" })[row.file_mime] || "bin";
    const url = URL.createObjectURL(data); const a = document.createElement("a");
    a.href = url; a.download = `vehicle-document-${row.id}.${ext}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const archive = (row) => { if (window.confirm("Archive this document? Its record and attachment will be retained.")) action(async () => { await api.patch(`${base}/${row.id}/archive`); setNotice("Document archived."); }); };
  return <dialog ref={dialog} aria-labelledby="vehicle-doc-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }} style={{ width: "min(1100px, 96vw)", maxHeight: "90vh", overflow: "auto", border: 0, borderRadius: 16, padding: 24, background: "var(--edb-surface, white)", color: "var(--edb-text, #212529)", boxShadow: "0 0 0 100vmax rgba(0,0,0,.45)" }}>
    <div className="d-flex justify-content-between align-items-start gap-3 mb-3"><div><h2 id="vehicle-doc-title" className="h4">Vehicle documents</h2><p className="text-muted mb-0">{bus.bus_no} · {bus.reg_no || "Registration not set"}</p></div><button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={onClose}>Close</button></div>
    {error && <div role="alert" className="alert alert-danger">{error}</div>}
    {notice && <div role="status" className="alert alert-success">{notice}</div>}
    <form className="row g-3 border rounded p-3 mb-4 mx-0" onSubmit={add}>
      <h3 className="h6">{renewing ? "Renew document" : "Add document"}</h3>
      {renewing && <div className="alert alert-info mb-0">Renewing {types[renewing.kind] || renewing.kind} · Previous expiry: {renewing.expires_on || "Not recorded"}. The previous record and attachment will be retained in history. Attach the new certificate after saving.</div>}
      <div className="col-md-6"><label htmlFor="vd-kind" className="form-label">Document type</label><select id="vd-kind" name="kind" className="form-select" value={form.kind} disabled={Boolean(renewing) || busy} onChange={change}>{Object.entries(types).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="col-md-6"><label htmlFor="vd-number" className="form-label">Document number</label><input id="vd-number" name="document_number" className="form-control" required maxLength={120} value={form.document_number} onChange={change}/></div>
      <div className="col-md-6"><label htmlFor="vd-issue" className="form-label">Issue date</label><input id="vd-issue" name="issued_on" type="date" className="form-control" value={form.issued_on} onChange={change}/></div>
      <div className="col-md-6"><label htmlFor="vd-expiry" className="form-label">Expiry date</label><input id="vd-expiry" name="expires_on" type="date" min={form.issued_on || undefined} required={!['rc','other'].includes(form.kind)} className="form-control" value={form.expires_on} onChange={change}/></div>
      <div className="col-12"><label htmlFor="vd-notes" className="form-label">Remarks</label><textarea id="vd-notes" name="notes" className="form-control" maxLength={500} value={form.notes} onChange={change}/></div>
      <div className="col-12"><button className="btn btn-primary" disabled={busy || loading}>{renewing ? "Save renewal" : "Save document"}</button>{renewing && <button type="button" className="btn btn-outline-secondary ms-2" disabled={busy} onClick={() => {setRenewing(null);setForm(initial);}}>Cancel renewal</button>}</div>
    </form>
    <div className="d-flex justify-content-between align-items-center mb-2"><h3 className="h6 mb-0">Document records</h3><button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy || loading} onClick={() => { setError(""); setVersion(v => v + 1); }}>Refresh</button></div>
    <p className="small text-muted">Expiry warnings appear within 30 days. Archived records are retained as history.</p>
    {loading ? <p role="status">Loading documents…</p> : rows.length === 0 ? <p>No document records found.</p> : <div className="row g-3">{rows.map(row => { const [label, tone] = row.archived_at ? ["Archived", "secondary"] : statuses[row.expiry_status] || ["Unknown", "secondary"]; return <div className="col-12 col-md-6" key={row.id}><article className="border rounded p-3 h-100"><div className="d-flex justify-content-between gap-2"><strong>{types[row.kind] || row.kind}</strong><span className={`badge text-bg-${tone}`}>{label}</span></div><p className="mb-1">{row.document_number}</p><div className="small">Issued: {row.issued_on || "—"} · Expires: {row.expires_on || "—"}</div>{!row.archived_at && row.days_remaining != null && <div className="small">{row.days_remaining < 0 ? `${-row.days_remaining} days overdue` : `${row.days_remaining} days remaining`}</div>}{row.notes && <p className="small mt-2">{row.notes}</p>}<div className="d-flex flex-wrap gap-2 mt-3">{row.has_file ? <button className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => download(row)}>Download</button> : !row.archived_at && <label className="btn btn-sm btn-outline-primary">Attach PDF/image<input type="file" className="visually-hidden" aria-label={`Attach ${types[row.kind] || row.kind} ${row.id}`} accept=".pdf,.jpg,.jpeg,.png" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; attach(row,file); }}/></label>}{!row.archived_at && <button type="button" className="btn btn-sm btn-outline-success" disabled={busy || Boolean(renewing)} onClick={() => beginRenewal(row)}>Renew</button>}{!row.archived_at && <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => archive(row)}>Archive</button>}</div></article></div>; })}</div>}
  </dialog>;
}
