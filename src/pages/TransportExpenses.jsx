import React, { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api";
import Swal from "sweetalert2";
import "./Transportation.css";

const CATEGORIES = [
  ["fuel", "Fuel"],
  ["repair", "Repair"],
  ["service", "Service"],
  ["salary", "Driver / Conductor Salary"],
  ["insurance", "Insurance"],
  ["permit_tax", "Permit / Tax"],
  ["tyres_spares", "Tyres / Spare Parts"],
  ["toll_parking", "Toll / Parking"],
  ["other", "Other"],
];

const categoryName = (value) =>
  CATEGORIES.find(([key]) => key === value)?.[1] || value || "-";
const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const billUrl = (value) => {
  if (!value) return "";
  try {
    return new URL(value, api.defaults.baseURL || window.location.origin).href;
  } catch {
    return value;
  }
};
const emptyForm = () => ({
  expense_date: today(),
  due_date: "",
  category: "fuel",
  amount: "",
  bus_id: "",
  transportation_id: "",
  session_id: "",
  vendor: "",
  payment_mode: "",
  reference_no: "",
  odometer_reading: "",
  fuel_quantity: "",
  fuel_rate: "",
  tank_status: "",
  odometer_scan: null,
  description: "",
  bill: null,
});

function FleetDashboard({ buses, sessions, refreshVersion }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [busId, setBusId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError("");
    api.get("/transport-expenses/dashboard", { params: { month, bus_id: busId, session_id: sessionId }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setData(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || "Failed to load dashboard"); });
    return () => controller.abort();
  }, [month, busId, sessionId, refreshVersion, retry]);
  const bars = (rows, label) => {
    const max = Math.max(1, ...rows.map(r => r.amount));
    return rows.length ? rows.map((r, i) => <div key={i} className="mb-3"><div className="d-flex justify-content-between gap-2"><span>{label(r)}</span><strong>{money(r.amount)}</strong></div><div className="progress" style={{ height: 10 }}><div className="progress-bar" style={{ width: `${Math.max(0, r.amount / max * 100)}%` }} /></div></div>) : <p className="text-muted">No approved expenses.</p>;
  };
  const change = data?.previous > 0 ? ((data.totals.approved - data.previous) / data.previous * 100).toFixed(1) : null;
  return <section className="card shadow-sm mb-3"><div className="card-body">
    <h3 className="h5">Fleet Expense Dashboard</h3>
    <p className="text-muted small">Independent dashboard filters. Payments are amounts recorded against expenses dated in the selected month, not cash paid during that month.</p>
    <div className="row g-2 mb-3"><div className="col-md-4"><label className="form-label">Expense month</label><input type="month" className="form-control" value={month} onChange={e => { if (e.target.value) setMonth(e.target.value); }} /></div><div className="col-md-4"><label className="form-label">Vehicle</label><select className="form-select" value={busId} onChange={e => setBusId(e.target.value)}><option value="">All vehicles</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_no} {b.reg_no || ""}</option>)}</select></div><div className="col-md-4"><label className="form-label">Session</label><select className="form-select" value={sessionId} onChange={e => setSessionId(e.target.value)}><option value="">All sessions</option>{sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div></div>
    {error ? <div className="alert alert-danger">{error} <button className="btn btn-sm btn-outline-danger" onClick={() => setRetry(n => n + 1)}>Retry</button></div> : !data ? <p>Loading dashboard…</p> : <>
      <div className="row g-2 mb-3">{[["Approved", "approved"], ["Recorded payments", "paid"], ["Outstanding", "outstanding"], ["Overdue", "overdue"], ["Pending approval", "pending"], ["Rejected", "rejected"]].map(([label,key]) => <div key={key} className="col-6 col-lg-4"><div className="border rounded p-3 h-100"><small>{label}</small><h4 className="mb-0">{money(data.totals[key])}</h4></div></div>)}</div>
      <div className="alert alert-light border">Previous month: <strong>{money(data.previous)}</strong> · {change === null ? "Percentage comparison unavailable (zero previous spend)" : `${Number(change) > 0 ? "+" : ""}${change}% vs previous month`}</div>
      <div className="row g-3"><div className="col-lg-4"><h4 className="h6">Six-month approved trend</h4>{bars(data.trend, r => r.month)}</div><div className="col-lg-4"><h4 className="h6">Category expenditure</h4>{bars(data.categories, r => categoryName(r.category))}</div><div className="col-lg-4"><h4 className="h6">Highest-cost vehicles (top 10)</h4>{bars(data.vehicles.slice(0,10), r => { const bus = buses.find(b => String(b.id) === String(r.bus_id)); return bus ? `${bus.bus_no} ${bus.reg_no || ""}` : r.bus_id ? `Vehicle #${r.bus_id}` : "Unassigned vehicle"; })}</div></div>
    </>}
  </div></section>;
}

function VendorLedger({ refreshVersion, onSelect }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError("");
    api.get("/transport-expenses/vendor-ledger", { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setData(data.vendors || []); })
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || "Failed to load vendors"); });
    return () => controller.abort();
  }, [refreshVersion, retry]);
  const rows = (data || []).filter(v => v.vendor_name.toLowerCase().includes(search.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const current = Math.min(page, pages);
  return <section className="card shadow-sm mb-3"><div className="card-body">
    <h3 className="h5">Vendor Ledger</h3>
    <p className="small text-muted">All-time active expenses across all vehicles and sessions. Vendors are grouped by trimmed, case-insensitive name; blank names are excluded. Outstanding includes unreconciled historical payments.</p>
    <label className="form-label">Find vendor</label><input type="search" className="form-control mb-3" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
    {error ? <div className="alert alert-danger">{error} <button className="btn btn-sm btn-outline-danger" onClick={() => setRetry(n => n + 1)}>Retry</button></div> : !data ? <p>Loading vendors…</p> : <>
      <div className="row g-2 mb-3">{[["Approved", "approved"], ["Recorded payments", "paid"], ["Outstanding / unreconciled", "outstanding"]].map(([label,key]) => <div className="col-md-4" key={key}><div className="border rounded p-2"><small>{label}</small><h4>{money(rows.reduce((sum,r) => sum + r[key], 0))}</h4></div></div>)}</div>
      <div className="table-responsive"><table className="table table-sm align-middle"><thead><tr><th>Vendor</th><th>Entries</th><th>Approved</th><th>Paid</th><th>Outstanding</th><th>Pending</th><th>Rejected</th><th>Action</th></tr></thead><tbody>
      {rows.length === 0 ? <tr><td colSpan="8" className="text-muted text-center">No matching vendors.</td></tr> : rows.slice((current-1)*25,current*25).map(v => <tr key={v.vendor_key}><td>{v.vendor_name}</td><td>{v.records}</td>{["approved","paid","outstanding","pending","rejected"].map(key => <td key={key}>{money(v[key])}</td>)}<td><button className="btn btn-sm btn-outline-primary" onClick={() => onSelect(v)}>View expenses</button></td></tr>)}
      </tbody></table></div><div className="d-flex gap-2 align-items-center"><button className="btn btn-sm btn-outline-secondary" disabled={current <= 1} onClick={() => setPage(current-1)}>Previous</button><span>Page {current} of {pages} · {rows.length} vendors</span><button className="btn btn-sm btn-outline-secondary" disabled={current >= pages} onClick={() => setPage(current+1)}>Next</button></div>
    </>}
  </div></section>;
}

function FuelEfficiency({ buses, refreshVersion }) {
  const [vehicle, setVehicle] = useState("");
  const [from, setFrom] = useState(() => today().slice(0, 7) + "-01");
  const [to, setTo] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setData(null); setError(""); setLoading(false);
    if (!vehicle || !from || !to || from > to) return;
    const controller = new AbortController();
    setLoading(true);
    api.get("/transport-expenses/fuel-efficiency", { params: { bus_id: vehicle, date_from: from, date_to: to }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setData(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || "Failed to load fuel efficiency"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [vehicle, from, to, refreshVersion]);
  const decimal = n => n == null ? "Not available" : Number(n).toFixed(2);
  return <section className="card shadow-sm mb-3"><div className="card-body">
    <h3 className="h5">Fuel Efficiency & Running Costs</h3>
    <p className="small text-muted">Full-to-full intervals ending in the selected dates, including partial refills. Opening fills may be before the selected dates. Only complete, approved intervals count; figures are fuel costs only, not total operating costs.</p>
    <div className="row g-2 mb-3"><div className="col-md-4"><label className="form-label">Vehicle</label><select className="form-select" value={vehicle} onChange={e => setVehicle(e.target.value)}><option value="">Select vehicle</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_no}{b.reg_no ? ` (${b.reg_no})` : ""}</option>)}</select></div><div className="col-md-4"><label className="form-label">From</label><input type="date" className="form-control" value={from} onChange={e => setFrom(e.target.value)} /></div><div className="col-md-4"><label className="form-label">To</label><input type="date" className="form-control" value={to} onChange={e => setTo(e.target.value)} /></div></div>
    {from > to && <div className="alert alert-warning">Invalid date range.</div>}{error && <div className="alert alert-danger">{error}</div>}{loading && <p>Loading fuel efficiency…</p>}
    {data && <><div className="row g-2 mb-3">{[["Distance (km)", decimal(data.totals.km)], ["Fuel (L)", decimal(data.totals.litres)], ["Fuel cost", money(data.totals.cost)], ["KM / litre", decimal(data.totals.km_per_litre)], ["Fuel cost / km", data.totals.cost_per_km == null ? "Not available" : money(data.totals.cost_per_km)]].map(([label,value]) => <div className="col" key={label}><div className="border rounded p-2"><small>{label}</small><h5>{value}</h5></div></div>)}</div>
    {!data.intervals.length && <div className="alert alert-info">No complete verified full-tank intervals in this range.</div>}
    <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Opening fill</th><th>Closing fill</th><th>KM</th><th>Litres</th><th>Cost</th><th>KM/L</th><th>Cost/KM</th></tr></thead><tbody>{data.intervals.map(r => <tr key={r.end_id}><td>{r.start_date}</td><td>{r.end_date}</td><td>{decimal(r.km)}</td><td>{decimal(r.litres)}</td><td>{money(r.cost)}</td><td>{decimal(r.km_per_litre)}</td><td>{money(r.cost_per_km)}</td></tr>)}</tbody></table></div>
    {data.warnings.length > 0 && <div className="alert alert-warning"><strong>Entries requiring review ({data.warnings.length})</strong><ul className="mb-0">{data.warnings.map((w,i) => <li key={i}>{w.date} · Expense #{w.id}: {w.reason}</li>)}</ul></div>}
    <small className="text-muted">The latest open interval is excluded until another approved full-tank fill. Low-mileage warnings are review indicators, not proof of misuse.</small></>}
  </div></section>;
}

function MaintenancePanel({ buses, refreshVersion }) {
  const [vehicle, setVehicle] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState({kind:"service", due_date:"", due_km:"", notes:""});
  const kinds = {service:"Service",repair:"Repair",tyres:"Tyres",insurance:"Insurance",permit:"Permit",fitness:"Fitness certificate",puc:"PUC",other:"Other"};
  useEffect(() => {
    setData(null); setError("");
    if (!vehicle) return;
    const controller = new AbortController();
    api.get("/transport-expenses/maintenance", {params:{bus_id:vehicle},signal:controller.signal})
      .then(({data})=>{if(!controller.signal.aborted) setData(data);})
      .catch(e=>{if(!controller.signal.aborted) setError(e.response?.data?.message || "Failed to load maintenance");});
    return ()=>controller.abort();
  },[vehicle,refreshVersion,retry]);
  const save = async e => {
    e.preventDefault(); if(busy) return;
    setBusy(true);
    try { await api.post("/transport-expenses/maintenance",{...form,bus_id:vehicle}); setForm({kind:"service",due_date:"",due_km:"",notes:""}); setRetry(v=>v+1); }
    catch(e){Swal.fire("Error",e.response?.data?.message || "Failed to save reminder","error");}
    finally{setBusy(false);}
  };
  const complete = async r => {
    if(busy) return;
    const options = Object.fromEntries(data.history.map(h=>[h.id,`#${h.id} · ${h.expense_date} · ${categoryName(h.category)} · ${money(h.amount)}`]));
    const answer = await Swal.fire({title:"Complete reminder?",input:"select",inputOptions:options,inputPlaceholder:"No linked expense",showCancelButton:true,confirmButtonText:"Mark completed"});
    if(!answer.isConfirmed) return;
    setBusy(true);
    try{await api.post(`/transport-expenses/maintenance/${r.id}/complete`,{expense_id:answer.value || null});setRetry(v=>v+1);}
    catch(e){Swal.fire("Error",e.response?.data?.message || "Failed to complete reminder","error");}
    finally{setBusy(false);}
  };
  return <section className="card shadow-sm mb-3"><div className="card-body">
    <h3 className="h5">Maintenance & Service Reminders</h3>
    <p className="small text-muted">Upcoming: within 30 days or 500 km. Odometer status uses the latest approved expense reading, not live mileage. Reminders appear here only.</p>
    <label className="form-label">Vehicle</label><select disabled={busy} className="form-select mb-3" value={vehicle} onChange={e=>setVehicle(e.target.value)}><option value="">Select vehicle</option>{buses.map(b=><option key={b.id} value={b.id}>{b.bus_no} {b.reg_no || ""}</option>)}</select>
    {error && <div className="alert alert-danger">{error} <button className="btn btn-sm btn-outline-danger" onClick={()=>setRetry(v=>v+1)}>Retry</button></div>}
    {vehicle && !data && !error && <p>Loading maintenance…</p>}
    {data && <><p>Last recorded odometer: <strong>{data.latest ? `${data.latest.odometer_reading} km (${data.latest.expense_date})` : "Not available"}</strong></p>
    <form className="row g-2 mb-3" onSubmit={save}>
      <div className="col-md-3"><label className="form-label">Type</label><select className="form-select" value={form.kind} onChange={e=>setForm(v=>({...v,kind:e.target.value}))}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
      <div className="col-md-3"><label className="form-label">Due date</label><input className="form-control" type="date" value={form.due_date} onChange={e=>setForm(v=>({...v,due_date:e.target.value}))} /></div>
      <div className="col-md-3"><label className="form-label">Due odometer (km)</label><input className="form-control" type="number" min="0.01" step="0.01" value={form.due_km} onChange={e=>setForm(v=>({...v,due_km:e.target.value}))} /></div>
      <div className="col-md-3"><label className="form-label">Notes</label><input className="form-control" maxLength={500} value={form.notes} onChange={e=>setForm(v=>({...v,notes:e.target.value}))} /></div>
      <div className="col-12"><button disabled={busy || (!form.due_date && !form.due_km)} className="btn btn-primary">Add Reminder</button></div>
    </form>
    <div className="table-responsive"><table className="table table-sm align-middle"><thead><tr><th>Type</th><th>Due date</th><th>Due km</th><th>Notes</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.reminders.map(r=><tr key={r.id}><td>{kinds[r.kind]}</td><td>{r.due_date || "—"}</td><td>{r.due_km ?? "—"}</td><td>{r.notes || "—"}</td><td><span className={`badge ${r.reminder_status === "overdue" ? "bg-danger" : ["due","upcoming","odometer_unknown"].includes(r.reminder_status) ? "bg-warning text-dark" : r.reminder_status === "completed" ? "bg-success" : "bg-secondary"}`}>{r.reminder_status.replaceAll("_"," ")}</span></td><td>{r.completed_at ? (r.expense_id ? `Expense #${r.expense_id}` : "Completed") : <button disabled={busy} className="btn btn-sm btn-outline-success" onClick={()=>complete(r)}>Complete</button>}</td></tr>)}</tbody></table></div>
    {!data.reminders.length && <p>No reminders yet.</p>}<small className="text-muted">Showing up to 200 reminders.</small>
    <h4 className="h6 mt-3">Recent approved maintenance expenses (latest 50)</h4><div className="table-responsive"><table className="table table-sm"><thead><tr><th>Date</th><th>Category</th><th>Vendor</th><th>Odometer</th><th>Amount</th></tr></thead><tbody>{data.history.map(h=><tr key={h.id}><td>{h.expense_date}</td><td>{categoryName(h.category)}</td><td>{h.vendor || "—"}</td><td>{h.odometer_reading ?? "—"}</td><td>{money(h.amount)}</td></tr>)}</tbody></table></div>
    {!data.history.length && <p>No approved maintenance expenses.</p>}</>}
  </div></section>;
}

function BudgetRecurringPanel({ buses, refreshVersion, onDraft }) {
  const [month,setMonth]=useState(()=>today().slice(0,7));
  const [budget,setBudget]=useState({bus_id:"",category:"fuel",amount:""});
  const [recurring,setRecurring]=useState({bus_id:"",category:"salary",amount:"",vendor:"",notes:"",next_due:today(),interval_months:1});
  const [data,setData]=useState(null),[reminders,setReminders]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    setData(null);setReminders(null);setError("");
    const c=new AbortController();
    Promise.all([api.get("/transport-expenses/budgets",{params:{month},signal:c.signal}),api.get("/transport-expenses/recurring",{signal:c.signal})])
      .then(([a,b])=>{if(!c.signal.aborted){setData(a.data);setReminders(b.data);}})
      .catch(e=>{if(!c.signal.aborted)setError(e.response?.data?.message || "Failed to load planning data");});
    return ()=>c.abort();
  },[month,refreshVersion,retry]);
  const action=async(fn)=>{if(busy)return;setBusy(true);try{await fn();setRetry(v=>v+1);}catch(e){Swal.fire("Error",e.response?.data?.message || "Operation failed","error");}finally{setBusy(false);}};
  const vehicleName=id=>buses.find(b=>String(b.id)===String(id))?.bus_no || `Vehicle #${id}`;
  const vehicleOptions=buses.map(b=><option key={b.id} value={b.id}>{b.bus_no} {b.reg_no || ""}</option>);
  const categoryOptions=CATEGORIES.map(([k,v])=><option key={k} value={k}>{v}</option>);
  const commonFields=(value,setValue)=><><div className="col-md-3"><label className="form-label">Vehicle</label><select required className="form-select" value={value.bus_id} onChange={e=>setValue(v=>({...v,bus_id:e.target.value}))}><option value="">Select vehicle</option>{vehicleOptions}</select></div><div className="col-md-3"><label className="form-label">Category</label><select className="form-select" value={value.category} onChange={e=>setValue(v=>({...v,category:e.target.value}))}>{categoryOptions}</select></div><div className="col-md-3"><label className="form-label">Amount (₹)</label><input required type="number" min="0.01" max="9999999999.99" step="0.01" className="form-control" value={value.amount} onChange={e=>setValue(v=>({...v,amount:e.target.value}))}/></div></>;
  const confirmAction=async(r,stop)=>{const answer=await Swal.fire({title:stop?"Stop recurring reminder?":"Advance to next due date?",text:stop?"Existing expenses will not be affected.":"Only advances the reminder; does not create or pay an expense.",showCancelButton:true,confirmButtonText:stop?"Stop":"Advance"});if(answer.isConfirmed)await action(()=>api.post(`/transport-expenses/recurring/${r.id}/${stop?"stop":"advance"}`,{next_due:r.next_due}));};
  return <section className="card shadow-sm mb-3"><div className="card-body">
    <h3 className="h5">Budget & Recurring Expenses</h3><p className="text-muted small">Monthly budgets compare approved active expenses by vehicle and category. Recurring reminders do not automatically create expenses or payments. Administrator access is required to change plans.</p>
    <label className="form-label">Budget month</label><input type="month" className="form-control mb-3" min="2000-01" max="2099-12" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/>
    {error && <div className="alert alert-danger">{error} <button className="btn btn-sm btn-outline-danger" onClick={()=>setRetry(v=>v+1)}>Retry</button></div>}
    {!data && !error && <p>Loading planning data…</p>}
    <form className="row g-2 mb-3" onSubmit={e=>{e.preventDefault();action(()=>api.put("/transport-expenses/budgets",{...budget,month}));}}>{commonFields(budget,setBudget)}<div className="col-md-3 d-flex align-items-end"><button disabled={busy} className="btn btn-primary">Save / Update Budget</button></div></form>
    {data && <><div className="row g-2 mb-3">{[["Planned",data.rows.reduce((s,r)=>s+Number(r.amount),0)],["Actual (budgeted)",data.rows.reduce((s,r)=>s+Number(r.actual),0)],["Unbudgeted expenses",data.unbudgeted]].map(([label,value])=><div className="col-md-4" key={label}><div className="border rounded p-2"><small>{label}</small><h5>{money(value)}</h5></div></div>)}</div><div className="table-responsive"><table className="table table-sm align-middle"><thead><tr><th>Vehicle</th><th>Category</th><th>Budget</th><th>Actual</th><th>Remaining</th><th>Status</th></tr></thead><tbody>{data.rows.map(r=>{const remaining=Number(r.amount)-Number(r.actual);return <tr key={r.id}><td>{vehicleName(r.bus_id)}</td><td>{categoryName(r.category)}</td><td>{money(r.amount)}</td><td>{money(r.actual)}</td><td>{money(remaining)}</td><td><span className={`badge ${remaining<0?"bg-danger":Number(r.actual)>=Number(r.amount)*0.9?"bg-warning text-dark":"bg-success"}`}>{remaining<0?"Over budget":Number(r.actual)>=Number(r.amount)*0.9?"Near limit":"Within budget"}</span></td></tr>;})}</tbody></table></div>{!data.rows.length && <p>No budgets set for this month.</p>}</>}
    <h4 className="h6 mt-4">Recurring expense reminders</h4><form className="row g-2 mb-3" onSubmit={e=>{e.preventDefault();action(async()=>{await api.post("/transport-expenses/recurring",recurring);setRecurring(v=>({...v,amount:"",vendor:"",notes:""}));});}}>{commonFields(recurring,setRecurring)}
    <div className="col-md-3"><label className="form-label">Next due</label><input required type="date" className="form-control" value={recurring.next_due} onChange={e=>setRecurring(v=>({...v,next_due:e.target.value}))}/></div><div className="col-md-3"><label className="form-label">Frequency</label><select className="form-select" value={recurring.interval_months} onChange={e=>setRecurring(v=>({...v,interval_months:Number(e.target.value)}))}>{[[1,"Monthly"],[3,"Quarterly"],[6,"Half-yearly"],[12,"Yearly"]].map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div><div className="col-md-3"><label className="form-label">Vendor</label><input maxLength={255} className="form-control" value={recurring.vendor} onChange={e=>setRecurring(v=>({...v,vendor:e.target.value}))}/></div><div className="col-md-3"><label className="form-label">Notes</label><input maxLength={500} className="form-control" value={recurring.notes} onChange={e=>setRecurring(v=>({...v,notes:e.target.value}))}/></div><div className="col-md-3 d-flex align-items-end"><button disabled={busy} className="btn btn-primary">Add Reminder</button></div></form>
    {reminders && <><div className="table-responsive"><table className="table table-sm align-middle"><thead><tr><th>Vehicle / Category</th><th>Vendor</th><th>Amount</th><th>Next due</th><th>Frequency</th><th>Status</th><th>Actions</th></tr></thead><tbody>{reminders.rows.map(r=>{const days=(Date.parse(r.next_due)-Date.parse(reminders.today))/86400000;return <tr key={r.id}><td>{vehicleName(r.bus_id)} / {categoryName(r.category)}</td><td>{r.vendor || "—"}</td><td>{money(r.amount)}</td><td>{r.next_due}</td><td>{r.interval_months} month(s)</td><td><span className={`badge ${days<0?"bg-danger":days<=7?"bg-warning text-dark":"bg-secondary"}`}>{days<0?"Overdue":days===0?"Due today":days<=7?"Upcoming":"Scheduled"}</span></td><td><div className="d-flex flex-wrap gap-1"><button className="btn btn-sm btn-outline-primary" onClick={()=>onDraft(r)}>Prepare Expense</button><button disabled={busy} className="btn btn-sm btn-outline-success" onClick={()=>confirmAction(r,false)}>Advance</button><button disabled={busy} className="btn btn-sm btn-outline-danger" onClick={()=>confirmAction(r,true)}>Stop</button></div></td></tr>;})}</tbody></table></div>{!reminders.rows.length && <p>No active recurring reminders.</p>}</>}
  </div></section>;
}

// CSV cells containing spreadsheet formula prefixes are escaped, including vendor text.
function downloadExpenseCsv(filename, headers, rows) {
  const cell = value => {
    let text = String(value ?? "");
    if (typeof value !== "number" && /^[\s\uFEFF]*[=+@\-\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const csv = [headers, ...rows].map(row => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExpenseReports({ filters, refreshVersion }) {
  const [from,setFrom] = useState(filters.date_from || today().slice(0,4)+"-01-01");
  const [to,setTo] = useState(filters.date_to || today());
  const [kind,setKind] = useState("vehicle");
  const [data,setData] = useState(null), [busy,setBusy] = useState(false), [error,setError] = useState("");
  const [allStatuses,setAllStatuses] = useState(true);
  const requestKey = JSON.stringify([filters,from,to,allStatuses,refreshVersion]);
  const [loadedKey,setLoadedKey] = useState("");
  const current = loadedKey === requestKey ? data : null;
  const generate = async e => {
    e.preventDefault(); setBusy(true); setData(null); setError("");
    try {
      const params = { ...filters, date_from:from, date_to:to, include_payments:"1" };
      if (allStatuses) { delete params.status; delete params.approval_status; }
      const response = await api.get("/transport-expenses/report", {params});
      setData(response.data); setLoadedKey(requestKey);
    } catch(e) { setError(e.response?.data?.message || "Unable to generate report"); }
    finally { setBusy(false); }
  };
  const headers = ["Group","Approved (INR)","Paid (INR)","Outstanding (INR)"];
  const summaryRows = current?.summaries?.[kind] || [];
  const summaryValues = summaryRows.map(r=>[r.label,r.approved,r.paid,r.outstanding]);
  const filename = name => `transport-${name}-${from}-to-${to}.csv`;
  const printSummary = () => {
    const win = window.open("", "_blank", "width=1000,height=750");
    if (!win) { Swal.fire("Print blocked", "Allow popups to print the report.", "warning"); return; }
    const doc = win.document; doc.title = "Transport expense report";
    const add = (parent, tag, value) => { const el=doc.createElement(tag); el.textContent=String(value); parent.appendChild(el); return el; };
    const style=add(doc.head,"style","body{font:14px Arial;margin:32px} table{border-collapse:collapse;width:100%} td,th{border:1px solid #bbb;padding:8px;text-align:left} tr{break-inside:avoid} @media print{body{margin:0}}");
    style.type="text/css";
    add(doc.body,"h1","Transport expense report — "+kind); add(doc.body,"p",`${from} to ${to}; ${current.expenses.length} matching expenses`);
    add(doc.body,"p","Filters: "+Object.entries(filters).filter(([k,v])=>v && (!allStatuses || !["status","approval_status"].includes(k)) && !["date_from","date_to"].includes(k)).map(([k,v])=>`${k}: ${v}`).join("; "));
    add(doc.body,"p","Approved: "+money(current.totals.approved)+" | Paid: "+money(current.totals.paid)+" | Outstanding: "+money(current.totals.outstanding));
    const table=doc.createElement("table");doc.body.appendChild(table); const head=doc.createElement("tr");table.appendChild(head);headers.forEach(h=>add(head,"th",h));
    summaryRows.forEach(r=>{const tr=doc.createElement("tr");table.appendChild(tr);[r.label,money(r.approved),money(r.paid),money(r.outstanding)].forEach(v=>add(tr,"td",v));});
    win.focus(); win.print();
  };
  return <div className="card shadow-sm mb-3"><div className="card-body"><h3 className="h5">Reports & Analytics</h3><p className="small text-muted">Reports use the expense table filters and the date range below, not its current page. Payments are lifetime recorded payments against the selected expenses, not cash flow by payment date.</p>
    <form className="row g-2 align-items-end mb-3" onSubmit={generate}><div className="col-md-3"><label className="form-label">From</label><input required type="date" className="form-control" value={from} onChange={e=>setFrom(e.target.value)}/></div><div className="col-md-3"><label className="form-label">To</label><input required type="date" className="form-control" value={to} min={from} onChange={e=>setTo(e.target.value)}/></div><div className="col-md-3"><label className="form-check-label"><input type="checkbox" className="form-check-input me-2" checked={allStatuses} onChange={e=>setAllStatuses(e.target.checked)}/>Include all statuses</label></div><div className="col-md-3"><button className="btn btn-primary" disabled={busy}>{busy?"Generating…":"Generate Report"}</button></div></form>
    {error && <div className="alert alert-danger">{error}</div>}
    {current && <><p>{current.expenses.length} matching expenses</p><div className="row g-2 mb-3">{Object.entries(current.totals).map(([k,v])=><div key={k} className="col-md-2"><div className="border rounded p-2"><small className="text-capitalize">{k}</small><h5>{money(v)}</h5></div></div>)}</div>
      <div className="d-flex flex-wrap gap-2 mb-3"><select aria-label="Report grouping" className="form-select w-auto" value={kind} onChange={e=>setKind(e.target.value)}>{[["vehicle","Vehicle-wise"],["vendor","Vendor-wise"],["category","Category-wise"],["month","Monthly trend"]].map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button className="btn btn-outline-primary" onClick={()=>downloadExpenseCsv(filename(kind),headers,summaryValues)}>Summary CSV</button><button className="btn btn-outline-primary" onClick={()=>downloadExpenseCsv(filename("expenses"),["ID","Date","Vehicle","Registration","Route","Session","Category","Vendor","Reference","Description","Status","Approval","Amount","Paid","Due date"],current.expenses.map(r=>[r.id,r.date,r.vehicle,r.registration,r.route,r.session,r.category,r.vendor,r.reference,r.description,r.status,r.approval,r.amount,r.paid,r.due_date]))}>Expenses CSV</button><button className="btn btn-outline-primary" onClick={()=>downloadExpenseCsv(filename("payments"),["ID","Expense ID","Payment date","Amount","Mode","Reference","Remarks"],current.payments.map(r=>[r.id,r.expense_id,r.payment_date,Number(r.amount),r.payment_mode,r.reference_no,r.remarks]))}>Payments CSV</button><button className="btn btn-outline-secondary" onClick={printSummary}>Print / Save PDF</button></div>
      <div className="table-responsive"><table className="table table-sm"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{summaryRows.map(r=><tr key={r.label}><td>{r.label}</td><td>{money(r.approved)}</td><td>{money(r.paid)}</td><td>{money(r.outstanding)}</td></tr>)}</tbody></table></div>{!summaryRows.length && <p>No approved active expenses match this selection.</p>}</>}
  </div></div>;
}

export default function TransportExpenses() {
  const [showReports,setShowReports] = useState(false);
  const [showPlanning,setShowPlanning]=useState(false);
  const [showMaintenance, setShowMaintenance] = useState(false);
  const [showFuelEfficiency, setShowFuelEfficiency] = useState(false);
  const [showVendors, setShowVendors] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [policy, setPolicy] = useState(null);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [paymentPanel, setPaymentPanel] = useState(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentForm, setPaymentForm] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [totals, setTotals] = useState(null);
  const [vehicleHistory, setVehicleHistory] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [searchInput, setSearchInput] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [filters, setFilters] = useState({
    date_from: "",
    date_to: "",
    category: "",
    bus_id: "",
    transportation_id: "",
    session_id: "",
    status: "active",
    approval_status: "",
    search: "",
    vendor_key: "",
  });

  const loadMasters = useCallback(async () => {
    const [busRes, routeRes, sessionRes] = await Promise.all([
      api.get("/buses"),
      api.get("/transportations"),
      api.get("/sessions"),
    ]);
    setBuses(busRes.data?.buses || busRes.data || []);
    setRoutes(routeRes.data?.transportations || routeRes.data || []);
    setSessions(sessionRes.data?.sessions || sessionRes.data || []);
  }, []);

  const loadExpenses = useCallback(async (signal) => {
    setLoading(true);
    setTotals(null);
    setVehicleHistory(null);
    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== "")
      );
      const { data } = await api.get("/transport-expenses", {
        params: { ...params, page, limit: pageSize },
        signal,
      });
      if (signal?.aborted) return;
      const lastPage = Math.max(1, Math.ceil(Number(data.count || 0) / pageSize));
      if (page > lastPage) setPage(lastPage);
      setExpenses(data.expenses || []);
      setTotals(data.totals || null);
      setVehicleHistory(data.vehicleHistory || null);
      setCount(Number(data.count || 0));
    } catch (error) {
      if (!signal?.aborted) Swal.fire("Error", error.response?.data?.message || "Failed to load expenses", "error");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [filters, page, pageSize]);

  useEffect(() => {
    loadMasters().catch(() => Swal.fire("Error", "Failed to load transport masters", "error"));
  }, [loadMasters]);
  useEffect(() => {
    const controller = new AbortController();
    loadExpenses(controller.signal);
    return () => controller.abort();
  }, [loadExpenses, refreshVersion]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchInput.trim();
      if (search !== filters.search) {
        setPage(1);
        setFilters((current) => ({ ...current, search }));
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, filters.search]);

  const activeSessionId = useMemo(
    () => sessions.find((session) => session.is_active)?.id || "",
    [sessions]
  );

  const openNew = () => {
    setEditingId(null);
    setForm({ ...emptyForm(), session_id: activeSessionId });
    setShowForm(true);
  };

  const openEdit = (expense) => {
    setEditingId(expense.id);
    setForm({
      expense_date: expense.expense_date || today(),
      due_date: expense.due_date || "",
      category: expense.category || "other",
      amount: expense.amount || "",
      bus_id: expense.bus_id || "",
      transportation_id: expense.transportation_id || "",
      session_id: expense.session_id || "",
      vendor: expense.vendor || "",
      payment_mode: expense.payment_mode || "",
      reference_no: expense.reference_no || "",
      odometer_reading: expense.odometer_reading || "",
      fuel_quantity: Number(expense.fuel_quantity) > 0 ? expense.fuel_quantity : "",
      fuel_rate: Number(expense.fuel_rate) > 0 ? expense.fuel_rate : "",
      tank_status: expense.tank_status || "",
      odometer_scan: null,
      description: expense.description || "",
      bill: null,
    });
    setShowForm(true);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.bus_id) {
      return Swal.fire("Required", "Please select a vehicle.", "warning");
    }
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
        bus_id: form.bus_id || null,
        transportation_id: form.transportation_id || null,
        session_id: form.session_id || null,
        odometer_reading: form.odometer_reading || null,
        fuel_quantity: form.category === "fuel" ? form.fuel_quantity || null : null,
        fuel_rate: form.category === "fuel" ? form.fuel_rate || null : null,
        tank_status: form.category === "fuel" ? form.tank_status : null,
      };
      const data = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        if (key === "bill" || key === "odometer_scan") return;
        data.append(key, value === null || value === undefined ? "" : value);
      });
      if (form.bill) data.append("bill", form.bill);
      if (form.category === "fuel" && form.odometer_scan) data.append("odometer_scan", form.odometer_scan);
      const config = { headers: { "Content-Type": "multipart/form-data" } };
      if (editingId) await api.put(`/transport-expenses/${editingId}`, data, config);
      else await api.post("/transport-expenses", data, config);
      setShowForm(false);
      setRefreshVersion((current) => current + 1);
      Swal.fire("Saved", "Transport expense saved successfully.", "success");
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to save expense", "error");
    }
  };

  const cancelExpense = async (expense) => {
    const result = await Swal.fire({
      title: "Cancel expense?",
      input: "text",
      inputLabel: "Cancellation reason",
      inputValidator: (value) => (!String(value || "").trim() ? "Reason is required" : undefined),
      showCancelButton: true,
      confirmButtonText: "Cancel expense",
      confirmButtonColor: "#dc3545",
    });
    if (!result.isConfirmed) return;
    try {
      await api.post(`/transport-expenses/${expense.id}/cancel`, { reason: result.value });
      setRefreshVersion((current) => current + 1);
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to cancel expense", "error");
    }
  };

  const reviewExpense = async (expense, action) => {
    let reason = "";
    if (action === "reject") {
      const result = await Swal.fire({
        title: "Reject expense?",
        input: "text",
        inputLabel: "Reason",
        inputValidator: (value) => (!String(value || "").trim() ? "Reason is required" : undefined),
        showCancelButton: true,
        confirmButtonText: "Reject",
        confirmButtonColor: "#dc3545",
      });
      if (!result.isConfirmed) return;
      reason = result.value;
    }
    try {
      await api.post(`/transport-expenses/${expense.id}/review`, { action, reason });
      setRefreshVersion((current) => current + 1);
      Swal.fire("Updated", `Expense ${action === "approve" ? "approved" : "rejected"}.`, "success");
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to review expense", "error");
    }
  };

  const openPayments = async (expense) => {
    setPaymentBusy(true);
    try {
      const { data } = await api.get(`/transport-expenses/${expense.id}/payments`);
      setPaymentPanel({ ...expense, ...data });
      setPaymentForm({ amount: "", payment_date: today(), payment_mode: "", reference_no: "", remarks: "", request_id: globalThis.crypto.randomUUID() });
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Failed to load payments", "error");
    } finally { setPaymentBusy(false); }
  };
  const savePayment = async (event) => {
    event.preventDefault();
    if (paymentBusy) return;
    setPaymentBusy(true);
    try {
      await api.post(`/transport-expenses/${paymentPanel.id}/payments`, paymentForm);
      setPaymentPanel(null);
      setRefreshVersion((current) => current + 1);
      Swal.fire("Saved", "Payment recorded successfully.", "success");
    } catch (error) {
      Swal.fire("Error", error.response?.data?.message || "Could not confirm payment. Retry without changing the details.", "error");
    } finally { setPaymentBusy(false); }
  };
  const openPolicy = async () => {
    try { const { data } = await api.get("/transport-expenses/approval-policy"); setPolicy(data); }
    catch (error) { Swal.fire("Error", error.response?.data?.message || "Failed to load policy", "error"); }
  };
  const savePolicy = async (event) => {
    event.preventDefault(); setPolicyBusy(true);
    try { const { data } = await api.put("/transport-expenses/approval-policy", { enabled: policy.enabled, categories: policy.categories, threshold: policy.threshold === "" ? null : policy.threshold }); setPolicy(data); Swal.fire("Saved", "Approval policy updated", "success"); }
    catch (error) { Swal.fire("Error", error.response?.data?.message || "Failed to save policy", "error"); }
    finally { setPolicyBusy(false); }
  };
  const field = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const filter = (name, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [name]: value }));
  };
  const resetFilters = () => {
    setPage(1);
    setSearchInput("");
    setFilters({ date_from: "", date_to: "", category: "", bus_id: "", transportation_id: "", session_id: "", status: "active", approval_status: "", search: "", vendor_key: "" });
  };

  const openVendor = (vendor) => {
    resetFilters();
    setFilters(current => ({ ...current, vendor_key: vendor.vendor_key, status: "" }));
    setShowVendors(false);
  };
  const selectedVehicle = buses.find(bus => String(bus.id) === String(filters.bus_id));
  const openVehicleHistory = (busId) => {
    resetFilters();
    setFilters(current => ({ ...current, bus_id: String(busId), status: "" }));
  };
  const historyReady = !loading && vehicleHistory && String(vehicleHistory.bus_id) === String(filters.bus_id);

  return (
    <div className="container-fluid py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 className="mb-0">Transport Expenses</h2>
          <small className="text-muted">Track expenses by vehicle, route, or both</small>
        </div>
        <div className="d-flex flex-wrap gap-2"><button className="btn btn-outline-primary" onClick={()=>setShowReports(v=>!v)}>{showReports ? "Hide Reports" : "Reports & Analytics"}</button><button className="btn btn-outline-primary" onClick={()=>setShowPlanning(v=>!v)}>{showPlanning ? "Hide Planning" : "Budget & Recurring"}</button><button className="btn btn-outline-primary" onClick={()=>setShowMaintenance(v=>!v)}>{showMaintenance ? "Hide Maintenance" : "Maintenance"}</button><button className="btn btn-outline-primary" onClick={() => setShowFuelEfficiency(v => !v)}>{showFuelEfficiency ? "Hide Fuel Efficiency" : "Fuel Efficiency"}</button><button className="btn btn-outline-primary" onClick={() => setShowVendors(v => !v)}>{showVendors ? "Hide Vendors" : "Vendor Ledger"}</button><button className="btn btn-outline-primary" onClick={() => setShowDashboard(v => !v)}>{showDashboard ? "Hide Dashboard" : "Owner Dashboard"}</button><button className="btn btn-outline-warning" onClick={() => { resetFilters(); setFilters(current => ({ ...current, status: "active", approval_status: "pending" })); }}>Approval Inbox</button><button className="btn btn-outline-secondary" onClick={openPolicy}>Approval Rules</button><button className="btn btn-primary" onClick={openNew}>+ Add Expense</button></div>
      </div>
      {showReports && <ExpenseReports filters={filters} refreshVersion={refreshVersion} />}
      {showPlanning && <BudgetRecurringPanel buses={buses} refreshVersion={refreshVersion} onDraft={r=>{setEditingId(null);setForm({...emptyForm(),session_id:activeSessionId,bus_id:r.bus_id,category:r.category,amount:r.amount,vendor:r.vendor || "",description:r.notes || "",expense_date:r.next_due});setShowForm(true);setShowPlanning(false);}} />}
      {showMaintenance && <MaintenancePanel buses={buses} refreshVersion={refreshVersion} />}
      {showFuelEfficiency && <FuelEfficiency buses={buses} refreshVersion={refreshVersion} />}
      {showVendors && <VendorLedger refreshVersion={refreshVersion} onSelect={openVendor} />}
      {filters.vendor_key && <div className="alert alert-info d-flex justify-content-between align-items-center"><span>Vendor expense history: <strong>{filters.vendor_key}</strong></span><button className="btn btn-sm btn-outline-secondary" onClick={() => filter("vendor_key", "")}>Clear vendor</button></div>}
      {showDashboard && <FleetDashboard buses={buses} sessions={sessions} refreshVersion={refreshVersion} />}

      <div className="mb-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
        <small className="text-muted">Expense totals across all pages and statuses, using the selected date, vehicle, route, category, session, vendor and search filters. Status and approval filters affect the table only.</small>
        <small className="text-muted">Table records: {loading ? "…" : count}</small>
      </div>
      <div className="row g-2 mb-3" aria-live="polite">
        {[
          ["approved", "Approved Expenses", "text-success"],
          ["pending", "Pending Approval", "text-warning"],
          ["rejected", "Rejected Amount", "text-danger"],
          ["active", "Total Active Entries", "text-primary"],
          ["cancelled", "Cancelled Expenses", "text-secondary"],
          ["paid", "Recorded Payments", "text-success"],
          ["outstanding", "Unreconciled / Outstanding", "text-primary"],
          ["overdue", "Overdue Balance", "text-danger"],
        ].map(([key, label, color]) => (
          <div className="col-6 col-md-4 col-xl" key={key}>
            <div className="card shadow-sm h-100"><div className="card-body">
              <small className="text-muted">{label}</small>
              <h4 className={`mb-0 ${color}`}>{loading ? "…" : totals?.[key] == null ? "—" : money(totals[key])}</h4>
            </div></div>
          </div>
        ))}
      </div>
      {!loading && !totals && <div className="alert alert-warning py-2">Expense totals unavailable. Check that the updated backend is running.</div>}
      <small className="d-block text-muted mb-3">Total active entries includes approved, pending and rejected amounts. Only approved expenses count as recognized expenditure; approval does not mean payment.</small>

      <small className="d-block text-muted mb-3">Historical payments are not inferred from payment mode or reference. Reconcile existing expenses by recording actual payments before relying on outstanding totals.</small>
      <div className="card shadow-sm mb-3"><div className="card-body row g-2">
        <div className="col-md-2"><label className="form-label">From</label><input type="date" className="form-control" value={filters.date_from} onChange={(e) => filter("date_from", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">To</label><input type="date" className="form-control" value={filters.date_to} onChange={(e) => filter("date_to", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">Category</label><select className="form-select" value={filters.category} onChange={(e) => filter("category", e.target.value)}><option value="">All</option>{CATEGORIES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        <div className="col-md-2"><label className="form-label">Vehicle</label><select className="form-select" value={filters.bus_id} onChange={(e) => filter("bus_id", e.target.value)}><option value="">All</option>{buses.map((bus) => <option key={bus.id} value={bus.id}>{bus.bus_no}{bus.reg_no ? ` (${bus.reg_no})` : ""}</option>)}</select></div>
        <div className="col-md-2"><label className="form-label">Route</label><select className="form-select" value={filters.transportation_id} onChange={(e) => filter("transportation_id", e.target.value)}><option value="">All</option>{routes.map((route) => <option key={route.id} value={route.id}>{route.RouteName}</option>)}</select></div>
        <div className="col-md-2"><label className="form-label">Status</label><select className="form-select" value={filters.status} onChange={(e) => filter("status", e.target.value)}><option value="active">Active</option><option value="cancelled">Cancelled</option><option value="">All</option></select></div>
        <div className="col-md-3"><label className="form-label">Approval Status</label><select className="form-select" value={filters.approval_status} onChange={e => filter("approval_status", e.target.value)}><option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>
        <div className="col-md-3"><label className="form-label">Academic Session</label><select className="form-select" value={filters.session_id} onChange={(e) => filter("session_id", e.target.value)}><option value="">All sessions</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}</select></div>
        <div className="col-md-6"><label className="form-label">Search Expenses</label><input type="search" className="form-control" placeholder="Vendor, reference number or description" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} /></div>
        <div className="col-md-3 d-flex align-items-end"><button type="button" className="btn btn-outline-secondary w-100" onClick={resetFilters}>Reset Filters</button></div>
      </div></div>

      {filters.bus_id && <section className="card shadow-sm mb-3" aria-label="Vehicle expense history">
        <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div><strong>Vehicle Expense History</strong><div className="small text-muted">{selectedVehicle ? `${selectedVehicle.bus_no}${selectedVehicle.reg_no ? ` (${selectedVehicle.reg_no})` : ""}` : `Vehicle #${filters.bus_id}`}</div></div>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={resetFilters}>All Vehicles</button>
        </div>
        <div className="card-body">
          <p className="small text-muted mb-2">Approved, active expenses across all pages, using the current date, route, category, session and search filters. Payments are lifetime recorded payments against these expenses, not payments made during the selected date range.</p>
          {loading ? <p className="mb-0">Loading vehicle history…</p> : !historyReady ? <p className="text-warning mb-0">Vehicle breakdown unavailable. Check the updated backend.</p> : <div className="table-responsive"><table className="table table-sm align-middle mb-0">
            <thead><tr><th>Category</th><th className="text-end">Approved records</th><th className="text-end">Approved amount</th><th className="text-end">Recorded payments</th><th className="text-end">Outstanding / unreconciled</th></tr></thead>
            <tbody>{vehicleHistory.categories.length === 0 ? <tr><td colSpan="5" className="text-muted text-center">No approved expenses for these filters.</td></tr> : vehicleHistory.categories.map(item => <tr key={item.category}><td>{categoryName(item.category)}</td><td className="text-end">{item.records}</td><td className="text-end">{money(item.approved)}</td><td className="text-end">{money(item.paid)}</td><td className="text-end">{money(item.outstanding)}</td></tr>)}</tbody>
            <tfoot><tr className="fw-semibold"><td>Total</td><td className="text-end">{vehicleHistory.categories.reduce((sum, item) => sum + item.records, 0)}</td><td className="text-end">{money(vehicleHistory.categories.reduce((sum, item) => sum + item.approved, 0))}</td><td className="text-end">{money(vehicleHistory.categories.reduce((sum, item) => sum + item.paid, 0))}</td><td className="text-end">{money(vehicleHistory.categories.reduce((sum, item) => sum + item.outstanding, 0))}</td></tr></tfoot>
          </table></div>}
        </div>
      </section>}

      {policy && <div className="card shadow-sm mb-3"><form onSubmit={savePolicy}><div className="card-header d-flex justify-content-between"><strong>Expense Approval Rules</strong><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPolicy(null)}>Close</button></div><div className="card-body">
        <fieldset disabled={!policy.can_configure || policyBusy}><label className="form-check mb-2"><input className="form-check-input" type="checkbox" checked={policy.enabled} onChange={e => setPolicy(p => ({ ...p, enabled: e.target.checked }))} /> Enable approval rules for manual expenses</label>
        <div className="d-flex flex-wrap gap-3 mb-3">{CATEGORIES.map(([key, label]) => <label key={key} className="form-check"><input type="checkbox" className="form-check-input" checked={policy.categories.includes(key)} onChange={e => setPolicy(p => ({ ...p, categories: e.target.checked ? [...p.categories, key] : p.categories.filter(c => c !== key) }))} /> {label}</label>)}</div>
        <label className="form-label">Require approval at or above amount (optional)</label><input type="number" min="0.01" step="0.01" className="form-control" value={policy.threshold ?? ""} onChange={e => setPolicy(p => ({ ...p, threshold: e.target.value }))} />
        <small className="text-muted d-block my-2">Selected category OR threshold triggers approval. Driver fuel always requires approval. Rules do not retroactively change existing entries.</small>{policy.can_configure && <button className="btn btn-primary" disabled={policyBusy}>Save Rules</button>}</fieldset></div></form></div>}
      {showForm && <div className="card shadow-sm border-primary mb-3"><div className="card-header fw-semibold">{editingId ? "Edit Expense" : "New Expense"}</div><form onSubmit={save}><div className="card-body row g-3">
        <div className="col-md-2"><label className="form-label">Date *</label><input required type="date" className="form-control" value={form.expense_date} onChange={(e) => field("expense_date", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">Payment Due Date</label><input type="date" min={form.expense_date} className="form-control" value={form.due_date} onChange={(e) => field("due_date", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">Category *</label><select required className="form-select" value={form.category} onChange={(e) => field("category", e.target.value)}>{CATEGORIES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        <div className="col-md-2"><label className="form-label">Amount *</label><input required min="0.01" step="0.01" type="number" className="form-control" value={form.amount} onChange={(e) => field("amount", e.target.value)} /></div>
        <div className="col-md-3"><label className="form-label">Vehicle *</label><select required className="form-select" value={form.bus_id} onChange={(e) => field("bus_id", e.target.value)}><option value="">Select vehicle</option>{buses.map((bus) => <option key={bus.id} value={bus.id}>{bus.bus_no}{bus.reg_no ? ` (${bus.reg_no})` : ""}</option>)}</select></div>
        <div className="col-md-3"><label className="form-label">Route (optional)</label><select className="form-select" value={form.transportation_id} onChange={(e) => field("transportation_id", e.target.value)}><option value="">No route / vehicle only</option>{routes.map((route) => <option key={route.id} value={route.id}>{route.RouteName}</option>)}</select></div>
        <div className="col-md-2"><label className="form-label">Session</label><select className="form-select" value={form.session_id} onChange={(e) => field("session_id", e.target.value)}><option value="">None</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}</select></div>
        <div className="col-md-2"><label className="form-label">Vendor</label><input className="form-control" value={form.vendor} onChange={(e) => field("vendor", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">Legacy Payment Mode / Note</label><input className="form-control" value={form.payment_mode} onChange={(e) => field("payment_mode", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">Invoice / Expense Reference</label><input className="form-control" value={form.reference_no} onChange={(e) => field("reference_no", e.target.value)} /></div>
        <div className="col-md-2"><label className="form-label">Odometer</label><input min="0" step="0.01" type="number" className="form-control" value={form.odometer_reading} onChange={(e) => field("odometer_reading", e.target.value)} /></div>
        {form.category === "fuel" && <div className="col-md-2"><label className="form-label">Fuel Qty (L)</label><input min="0.01" step="0.01" type="number" className="form-control" value={form.fuel_quantity} onChange={(e) => field("fuel_quantity", e.target.value)} /></div>}
        {form.category === "fuel" && <><div className="col-md-2"><label className="form-label">Rate / Litre</label><input min="0.01" step="0.01" type="number" className="form-control" value={form.fuel_rate} onChange={(e) => field("fuel_rate", e.target.value)} /></div><div className="col-md-2"><label className="form-label">Tank Status</label><select className="form-select" value={form.tank_status} onChange={(e) => field("tank_status", e.target.value)}><option value="">Not recorded</option><option value="full">Full Tank</option><option value="partial">Partial Refill</option></select></div><div className="col-md-4"><label className="form-label">Odometer Scan</label><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="form-control" onChange={(e) => field("odometer_scan", e.target.files?.[0] || null)} /></div></>}
        {form.category === "fuel" && <div className="col-md-6"><label className="form-label">Fuel Calculation (preview)</label><div className="border rounded p-2">{Number(form.fuel_quantity) > 0 && Number(form.fuel_rate) > 0 && Number(form.amount) > 0 ? <>Expected: {money(Number((Number(form.fuel_quantity) * Number(form.fuel_rate)).toFixed(2)))} · Variance: {money(Number(form.amount) - Number((Number(form.fuel_quantity) * Number(form.fuel_rate)).toFixed(2)))}</> : <span className="text-muted">Not verified — enter quantity, rate and amount.</span>}</div></div>}
        <div className="col-md-4"><label className="form-label">Bill / Receipt</label><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="form-control" onChange={(e) => field("bill", e.target.files?.[0] || null)} /><small className="text-muted">PDF/JPG/PNG/WebP, maximum 10 MB{editingId ? ". Leave blank to keep the existing bill." : "."}</small></div>
        <div className="col-12"><label className="form-label">Description</label><textarea className="form-control" rows="2" value={form.description} onChange={(e) => field("description", e.target.value)} /></div>
      </div><div className="card-footer d-flex justify-content-end gap-2"><button type="button" className="btn btn-outline-secondary" onClick={() => setShowForm(false)}>Close</button><button className="btn btn-primary">Save Expense</button></div></form></div>}

      {paymentPanel && paymentForm && <div className="card border-primary shadow-sm mb-3">
        <div className="card-header d-flex justify-content-between align-items-center"><strong>Payments — Expense #{paymentPanel.id}</strong><button type="button" disabled={paymentBusy} className="btn btn-sm btn-outline-secondary" onClick={() => setPaymentPanel(null)}>Close</button></div>
        <div className="card-body">
          <p>Expense: {money(paymentPanel.amount)} · Recorded: {money(paymentPanel.paid_amount)} · Balance: {money(Number(paymentPanel.amount) - Number(paymentPanel.paid_amount))}</p>
          <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Date</th><th>Amount</th><th>Mode</th><th>Reference</th><th>Remarks</th></tr></thead><tbody>{(paymentPanel.payments || []).map((p) => <tr key={p.id}><td>{p.payment_date}</td><td>{money(p.amount)}</td><td>{p.payment_mode}</td><td>{p.reference_no || "—"}</td><td>{p.remarks || "—"}</td></tr>)}</tbody></table></div>
          {!paymentPanel.payments?.length && <p className="text-muted">No payments recorded.</p>}
          {paymentPanel.status === "active" && paymentPanel.approval_status === "approved" && Number(paymentPanel.amount) > Number(paymentPanel.paid_amount) && <form onSubmit={savePayment} className="row g-2">
            <div className="col-md-2"><label className="form-label">Payment amount</label><input required type="number" min="0.01" step="0.01" max={(Number(paymentPanel.amount) - Number(paymentPanel.paid_amount)).toFixed(2)} className="form-control" value={paymentForm.amount} onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))} /></div>
            <div className="col-md-2"><label className="form-label">Payment date</label><input required type="date" max={today()} className="form-control" value={paymentForm.payment_date} onChange={(e) => setPaymentForm((p) => ({ ...p, payment_date: e.target.value }))} /></div>
            <div className="col-md-2"><label className="form-label">Mode</label><select required className="form-select" value={paymentForm.payment_mode} onChange={(e) => setPaymentForm((p) => ({ ...p, payment_mode: e.target.value }))}><option value="">Select</option>{["Cash", "UPI", "Bank Transfer", "Cheque", "Card", "Other"].map((mode) => <option key={mode}>{mode}</option>)}</select></div>
            <div className="col-md-3"><label className="form-label">Transaction reference</label><input maxLength="100" className="form-control" value={paymentForm.reference_no} onChange={(e) => setPaymentForm((p) => ({ ...p, reference_no: e.target.value }))} /></div>
            <div className="col-md-3"><label className="form-label">Remarks</label><input maxLength="500" className="form-control" value={paymentForm.remarks} onChange={(e) => setPaymentForm((p) => ({ ...p, remarks: e.target.value }))} /></div>
            <div className="col-12"><button disabled={paymentBusy} className="btn btn-primary">{paymentBusy ? "Saving…" : "Record Payment"}</button></div>
          </form>}
        </div>
      </div>}
      <div className="card shadow-sm"><div className="table-responsive"><table className="table table-hover align-middle mb-0"><thead><tr><th>Date</th><th>Category</th><th>Vehicle</th><th>Vendor / Details</th><th>Fuel Check</th><th>Scans</th><th className="text-end">Amount</th><th>Approval</th><th>Payment</th><th>Actions</th></tr></thead><tbody>
        {loading ? <tr><td colSpan="10" className="text-center py-4">Loading…</td></tr> : expenses.length === 0 ? <tr><td colSpan="10" className="text-center text-muted py-4">No expenses found.</td></tr> : expenses.map((expense) => {
          const verified = Number(expense.fuel_quantity) > 0 && Number(expense.fuel_rate) > 0 &&
            expense.calculated_amount != null && Number(expense.calculated_amount) > 0 &&
            expense.amount_variance != null && expense.amount_variance !== "" &&
            Number.isFinite(Number(expense.amount_variance));
          const variance = Number(expense.amount_variance || 0);
          const mismatch = verified && Math.abs(variance) > 1;
          const payable = expense.status === "active" && expense.approval_status === "approved";
          const paid = Number(expense.paid_amount || 0);
          const balance = Math.max(0, (Math.round(Number(expense.amount) * 100) - Math.round(paid * 100)) / 100);
          const overdue = payable && balance > 0 && expense.due_date && expense.due_date < today();
          return <tr key={expense.id} className={expense.status === "cancelled" ? "table-secondary" : ""}>
            <td>{expense.expense_date}<div><small className="text-muted">{expense.recorded_at ? new Date(expense.recorded_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : ""}</small></div></td>
            <td>{categoryName(expense.category)}{expense.tank_status && <div><small className="text-muted">{expense.tank_status === "full" ? "Full tank" : "Partial refill"}</small></div>}</td>
            <td>{expense.bus_id ? <button type="button" className="btn btn-link p-0 text-start" onClick={() => openVehicleHistory(expense.bus_id)} title="View complete vehicle expense history">{expense.bus?.bus_no || `Vehicle #${expense.bus_id}`}</button> : "-"}<div><small className="text-muted">{expense.bus?.reg_no || ""}</small></div></td>
            <td><div>{expense.vendor || "-"}</div><small className="text-muted">{expense.description || ""}</small><div><small>{expense.reference_no || ""}</small></div></td>
            <td>{expense.category === "fuel" ? <><div>{expense.fuel_quantity || "-"} L × {expense.fuel_rate ? money(expense.fuel_rate).replace("₹", "₹") : "-"}</div><small className={!verified ? "text-muted" : mismatch ? "text-danger fw-semibold" : "text-success"}>{!verified ? "Not verified" : mismatch ? `Mismatch ${money(Math.abs(variance))}` : "Within ₹1 tolerance"}</small><div><small className="text-muted">Odo: {expense.odometer_reading || "-"} km</small></div></> : "-"}</td>
            <td><div className="d-flex flex-column gap-1">{expense.odometer_scan_url && <a href={billUrl(expense.odometer_scan_url)} target="_blank" rel="noreferrer">Odometer</a>}{expense.bill_url && <a href={billUrl(expense.bill_url)} target="_blank" rel="noreferrer">Fuel slip / bill</a>}{!expense.odometer_scan_url && !expense.bill_url && "-"}</div></td>
            <td className="text-end fw-semibold">{money(expense.amount)}{expense.calculated_amount && <div><small className="text-muted">Expected {money(expense.calculated_amount)}</small></div>}</td>
            <td>{expense.status === "active" ? <span className={`badge ${expense.approval_status === "approved" ? "bg-success" : expense.approval_status === "rejected" ? "bg-danger" : "bg-warning text-dark"}`}>{expense.approval_status || "pending"}</span> : <span className={`badge ${expense.status === "active" ? "bg-success" : "bg-secondary"}`}>{expense.status}</span>}</td>
            <td>{expense.paid_amount == null ? <span className="text-muted">Unavailable</span> : !payable ? <span className="text-muted">Not payable</span> : <><span className={`badge ${balance === 0 ? "bg-success" : overdue ? "bg-danger" : "bg-warning text-dark"}`}>{balance === 0 ? "Paid" : paid > 0 ? "Partially paid" : "Unpaid / unverified"}</span>{overdue && <div className="text-danger small">Overdue</div>}<div className="small">Paid: {money(paid)}</div><div className="small">Balance: {money(balance)}</div>{expense.due_date && <div className="small">Due: {expense.due_date}</div>}<button type="button" disabled={paymentBusy} className="btn btn-sm btn-outline-primary mt-1" onClick={() => openPayments(expense)}>{balance > 0 ? "Payments / Record" : "Payment History"}</button></>}</td>
            <td>{expense.status === "active" && <div className="d-flex flex-wrap gap-1">{expense.approval_status === "pending" && <><button className="btn btn-sm btn-success" onClick={() => reviewExpense(expense, "approve")}>Approve</button><button className="btn btn-sm btn-outline-danger" onClick={() => reviewExpense(expense, "reject")}>Reject</button></>}<button className="btn btn-sm btn-outline-primary" onClick={() => openEdit(expense)}>Edit</button><button className="btn btn-sm btn-outline-danger" disabled={paid > 0} onClick={() => cancelExpense(expense)}>Cancel</button></div>}</td>
          </tr>;
        })}
      </tbody></table></div>
        <div className="card-footer d-flex flex-wrap align-items-center justify-content-between gap-3">
          <small className="text-muted" aria-live="polite">{loading ? "Loading records…" : `Showing ${count && expenses.length ? (page - 1) * pageSize + 1 : 0}–${count && expenses.length ? Math.min((page - 1) * pageSize + expenses.length, count) : 0} of ${count} records`}</small>
          <div className="d-flex align-items-center gap-2">
            <label htmlFor="expense-page-size" className="small text-nowrap">Rows per page</label>
            <select id="expense-page-size" className="form-select form-select-sm w-auto" value={pageSize} onChange={(e) => { setPage(1); setPageSize(Number(e.target.value)); }}>
              {[25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
          <nav aria-label="Expense pagination" className="d-flex flex-wrap align-items-center gap-1">
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={loading || page <= 1} onClick={() => setPage(1)}>First</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={loading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
            <span className="small px-2">Page {page} of {totalPages}</span>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={loading || page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Next</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={loading || page >= totalPages} onClick={() => setPage(totalPages)}>Last</button>
          </nav>
        </div>
      </div>
    </div>
  );
}
