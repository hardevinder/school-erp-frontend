import React, { useEffect, useState } from "react";
import api from "../api";
import ApexGpsLocations from "./ApexGpsLocations";
import "./ApexGpsOverview.css";

const count = (value) => Number.isInteger(value) && value >= 0 ? value : null;
const display = (value) => count(value) ?? "—";

export default function ApexGpsOverview() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    setResult(null);
    api.get("/apex-gps/reconciliation", { timeout: 20000 })
      .then(({ data }) => {
        if (!current) return;
        if (data?.state !== "connected") setError("GPS reconciliation is currently unavailable.");
        else setResult(data);
      })
      .catch((err) => {
        if (current) setError([401, 403].includes(err?.response?.status)
          ? "GPS overview is not available for your account or workspace."
          : "Could not load GPS reconciliation. Please try again.");
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [revision]);
  useEffect(() => {
    if (!autoRefresh || loading) return;
    const timer = setTimeout(() => setRevision(v => v + 1), 120000);
    return () => clearTimeout(timer);
  }, [autoRefresh, loading, revision]);

  const total = count(result?.totalBuses);
  const matched = count(result?.matched);
  const percentage = total > 0 && matched !== null && matched <= total ? matched / total * 100 : null;
  const checked = result?.checkedAt ? new Date(result.checkedAt) : null;
  const timestamp = checked && !Number.isNaN(checked.getTime())
    ? checked.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST" : "—";
  const metrics = result ? [
    ["Total fleet", result.totalBuses], ["Provider records", result.providerVehicles],
    ["Exact matches", result.matched], ["Unmatched buses", result.unmatched],
    ["Local format issues", result.invalidRegistration], ["Provider format issues", result.providerInvalidRegistration],
    ["Ambiguous buses", result.ambiguous], ["Unmatched provider records", result.providerUnmatched],
  ] : [];
  return <div className="card border-0 shadow-sm rounded-4 apex-gps-overview"><div className="card-body p-4">
    <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
      <div><h3 className="h5 mb-1">GPS Fleet Overview</h3><p className="small text-muted mb-0">ApexSecure integration and registration reconciliation</p></div>
      <div className="d-flex align-items-center gap-2">
        <span className={`badge ${result ? "text-bg-success" : "text-bg-secondary"}`}>{loading ? "Checking" : result ? "Connected" : "Unavailable"}</span>
        <button type="button" className="btn btn-outline-secondary btn-sm" aria-pressed={autoRefresh} onClick={() => setAutoRefresh(v => !v)}>{autoRefresh ? "Pause auto-refresh" : "Resume auto-refresh"}</button>
        <button type="button" className="btn btn-outline-primary btn-sm" disabled={loading} onClick={() => setRevision(v => v + 1)}>Refresh</button>
      </div>
    </div>
    {loading ? <p role="status" className="mb-0">Loading GPS overview…</p> : error ? <div role="alert" className="alert alert-warning mb-0">{error}</div> : result && <>
      <div className="apex-gps-grid mb-3">{metrics.map(([label, value]) => <div className="apex-gps-metric" key={label}><div className="small text-muted">{label}</div><strong className="h3 mb-0">{display(value)}</strong></div>)}</div>
      <div className="d-flex justify-content-between gap-2 mb-1"><span>Registration matching coverage</span><strong>{percentage === null ? "—" : `${percentage.toFixed(1)}%`}</strong></div>
      {percentage !== null && <div className="progress mb-3" role="progressbar" aria-label="Registration matching coverage" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100}><div className="progress-bar bg-success" style={{ width: `${percentage}%` }} /></div>}
      <p className="small text-muted mb-2">Last API check: {timestamp}. Refresh may return cached data for up to 60 seconds.</p>
      <p className="small text-muted mb-0">Exact registration matches are preliminary; unresolved records require verification. This overview does not indicate live vehicle availability.</p>
    </>}
    <ApexGpsLocations />
  </div></div>;
}
