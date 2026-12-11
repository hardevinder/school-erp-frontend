import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { saveAs } from "file-saver";
import api from "../api";
import { buildCollectionWorkbook, collectionColumns as columns } from "../utils/collectionOutlookExport";
import { collectionRows, filterCollectionRows, collectionTotals, metricLabels } from "../utils/collectionOutlook";

const currency = (value) => Number(value || 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export default function CollectionOutlookReport() {
  const [params, setParams] = useSearchParams();
  const [sessions, setSessions] = useState([]);
  const [sessionError, setSessionError] = useState("");
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  const sessionId = params.get("session_id") || "";
  const tillDate = params.get("tillDate") || today();
  const feeType = ["academic", "van"].includes(params.get("feeType")) ? params.get("feeType") : "all";
  const metric = metricLabels[params.get("metric")] ? params.get("metric") : "all";
  const search = params.get("search") || "";
  const className = params.get("className") || "";
  const sectionName = params.get("sectionName") || "";
  const change = (values) => {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    setParams(next, { replace: true });
    setPage(1);
  };
  useEffect(() => {
    let cancelled = false;
    api.get("/sessions").then(({ data }) => {
      if (cancelled) return;
      const list = Array.isArray(data) ? data : data.sessions || data.data || [];
      setSessions(list);
    }).catch(() => { if (!cancelled) setSessionError("Unable to load sessions. Reload the page to retry."); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!sessionId && sessions.length) {
      const active = sessions.find((s) => s.is_active || s.isActive) || sessions[0];
      setParams((previous) => { const next = new URLSearchParams(previous); next.set("session_id", active.id); return next; }, { replace: true });
    }
  }, [sessionId, sessions, setParams]);
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    setLoading(true); setError(""); setPayload(null);
    api.get("/reports/collection-outlook", { params: { session_id: sessionId, tillDate } })
      .then(({ data }) => { if (!cancelled) setPayload(data); })
      .catch((err) => { if (!cancelled) setError(err?.response?.data?.error || "Failed to load report."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [sessionId, tillDate, revision]);
  const rows = useMemo(() => collectionRows(payload || {}, feeType), [payload, feeType]);
  const filtered = useMemo(() => filterCollectionRows(rows, { search, className, sectionName, metric }), [rows, search, className, sectionName, metric]);
  const totals = useMemo(() => collectionTotals(filtered), [filtered]);
  const classes = [...new Set(rows.map((r) => r.className).filter(Boolean))];
  const sections = [...new Set(rows.filter((r) => !className || r.className === className).map((r) => r.sectionName).filter(Boolean))];
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  const currentPage = Math.min(page, pages);
  const exportExcel = async () => {
    setExporting(true);
    try {
      const workbook = buildCollectionWorkbook({ sessionName: payload.sessionName, tillDate: payload.tillDate,
        feeType, metric, className, sectionName, search, filtered, totals });
      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `collection-${feeType}-${metric}-${payload.tillDate}.xlsx`);
    } catch { setError("Excel download failed. Please try again."); }
    finally { setExporting(false); }
  };
  return <div className="container-fluid p-4">
    <div className="d-flex justify-content-between flex-wrap gap-2 mb-3">
      <div><Link to="/dashboard">Back to dashboard</Link><h2 className="mt-2">Student Collection Report</h2><p className="text-muted mb-0">{metricLabels[metric]} · {payload?.sessionName || "Select session"}</p></div>
      <div className="d-flex align-items-center gap-2"><button className="btn btn-outline-primary" disabled={loading || !sessionId} onClick={() => setRevision((v) => v + 1)}>Refresh</button>
        <button className="btn btn-success" disabled={loading || !payload || exporting || !filtered.length} onClick={exportExcel}>{exporting ? "Exporting…" : "Download Excel"}</button></div>
    </div>
    <div className="card card-body mb-3"><div className="row g-3">
      <div className="col-md-3"><label htmlFor="collection-session" className="form-label">Session</label><select id="collection-session" className="form-select" value={sessionId} onChange={(e) => change({ session_id: e.target.value, className: "", sectionName: "" })}><option value="">Select session</option>{sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div className="col-md-3"><label htmlFor="collection-date" className="form-label">Due cutoff date</label><input id="collection-date" className="form-control" type="date" value={tillDate} onChange={(e) => change({ tillDate: e.target.value })} /></div>
      <div className="col-md-3"><label htmlFor="collection-type" className="form-label">Fee type</label><select id="collection-type" className="form-select" value={feeType} onChange={(e) => change({ feeType: e.target.value })}><option value="all">All fees</option><option value="academic">Academic fee</option><option value="van">Van fee</option></select></div>
      <div className="col-md-3"><label htmlFor="collection-view" className="form-label">View</label><select id="collection-view" className="form-select" value={metric} onChange={(e) => change({ metric: e.target.value })}>{Object.entries(metricLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <div className="col-md-4"><label htmlFor="collection-search" className="form-label">Student / admission number</label><input id="collection-search" className="form-control" value={search} onChange={(e) => change({ search: e.target.value })} /></div>
      <div className="col-md-3"><label htmlFor="collection-class" className="form-label">Class</label><select id="collection-class" className="form-select" value={className} onChange={(e) => change({ className: e.target.value, sectionName: "" })}><option value="">All classes</option>{classes.map((value) => <option key={value}>{value}</option>)}</select></div>
      <div className="col-md-3"><label htmlFor="collection-section" className="form-label">Section</label><select id="collection-section" className="form-select" value={sectionName} onChange={(e) => change({ sectionName: e.target.value })}><option value="">All sections</option>{sections.map((value) => <option key={value}>{value}</option>)}</select></div>
      <div className="col-md-2 d-flex align-items-end"><button className="btn btn-outline-secondary" onClick={() => change({ search: "", className: "", sectionName: "", feeType: "all", metric: "all", tillDate: today() })}>Reset filters</button></div>
    </div></div>
    <p className="small text-muted">Received covers all non-cancelled session receipts, excluding received fines. Pending uses current outstanding balances and includes applicable dues/fines. The cutoff selects installments due by that date; it is not a historical payment snapshot.</p>
    {(error || sessionError) && <div className="alert alert-danger" role="alert">{error || sessionError}</div>}
    {loading ? <p role="status">Loading student collection report…</p> : payload && <>
      <div className="row g-3 mb-3">{["received", "pending", "sessionPending", "expected"].map((key) => <div className="col-md-3" key={key}><button className={`card card-body text-start w-100 h-100 ${metric === key ? "border-primary" : ""}`} onClick={() => change({ metric: key })}><span className="text-muted small">{metricLabels[key]}</span><strong className="fs-4">{currency(totals[key])}</strong><span className="small">For the {filtered.length} filtered students</span></button></div>)}</div>
      <div className="card"><div className="card-header d-flex justify-content-between align-items-center"><span>{filtered.length} students · Page {currentPage} of {pages}</span><div className="btn-group"><button className="btn btn-sm btn-outline-primary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><button className="btn btn-sm btn-outline-primary" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button></div></div>
        <div className="table-responsive"><table className="table table-striped table-hover mb-0"><thead><tr>{columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead><tbody>
          {filtered.slice((currentPage - 1) * 50, currentPage * 50).map((row) => <tr key={row.key}>{columns.map(([key], index) => <td key={key} className={index >= 4 ? "text-end text-nowrap" : ""}>{index >= 4 ? currency(row[key]) : row[key] || "—"}</td>)}</tr>)}
          {!filtered.length && <tr><td colSpan={columns.length} className="text-center p-4">No students match these filters.</td></tr>}
        </tbody><tfoot><tr><th colSpan={4}>Filtered totals</th>{columns.slice(4).map(([key]) => <th className="text-end text-nowrap" key={key}>{currency(totals[key])}</th>)}</tr></tfoot></table></div>
      </div>
    </>}
  </div>;
}
