import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";

const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
const labels = { fuel: "Fuel", repair: "Repair", service: "Service", salary: "Driver / Conductor Salary", insurance: "Insurance", permit_tax: "Permit / Tax", tyres_spares: "Tyres / Spare Parts", toll_parking: "Toll / Parking", other: "Other" };

export default function TransportExpenseOverview({ refreshKey, autoRefresh }) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    if (!/^\d{4}-\d{2}$/.test(month)) return undefined;
    const [year, number] = month.split("-").map(Number);
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await api.get("/transport-expenses/summary", { params: {
          date_from: `${month}-01`,
          date_to: `${month}-${new Date(year, number, 0).getDate()}`,
          status: "active", approval_status: "approved",
        } });
        if (current) setResult(data);
      } catch {
        if (current) { setResult(null); setError("Could not load expenses. Please try again."); }
      } finally {
        if (current) setLoading(false);
      }
    };
    load();
    const timer = autoRefresh ? setInterval(load, 60000) : null;
    return () => { current = false; if (timer) clearInterval(timer); };
  }, [month, refreshKey, autoRefresh, retry]);
  const rows = result?.byCategory || [];
  const maximum = Math.max(1, ...rows.map((row) => Number(row.total)));
  return <div className="card border-0 shadow-sm rounded-4 mb-3"><div className="card-body p-4">
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
      <div><h3 className="h5 mb-1">Expenses by category</h3><p className="small text-muted mb-0">Approved expenses across all vehicles for the selected month. Pending, rejected and cancelled entries are excluded.</p></div>
      <div className="d-flex flex-wrap gap-2">
        <input type="month" className="form-control" style={{ width: 180 }} aria-label="Expense month" value={month} onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} />
        <Link className="btn btn-primary" to="/transport-expenses">Manage Expenses</Link>
      </div>
    </div>
    {loading ? <p role="status">Loading expenses…</p> : error ? <div role="alert" className="alert alert-warning">{error} <button className="btn btn-sm btn-outline-dark" onClick={() => setRetry((value) => value + 1)}>Retry</button></div> : <>
      <div className="h3 mb-4">{money(result?.total)} <small className="fs-6 text-muted">approved total</small></div>
      {rows.length ? <ul className="list-unstyled mb-0" aria-label="Expense category bar graph">{rows.map((row) => <li key={row.category} className="mb-3">
        <div className="d-flex justify-content-between gap-2 mb-1"><span>{labels[row.category] || row.category}</span><strong>{money(row.total)}</strong></div>
        <div className="progress" style={{ height: 14 }} aria-hidden="true"><div className="progress-bar bg-primary" style={{ width: `${Number(row.total) / maximum * 100}%` }} /></div>
      </li>)}</ul> : <p className="text-muted mb-0">No approved expenses for this month.</p>}
    </>}
  </div></div>;
}
