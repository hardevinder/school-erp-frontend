import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import "./FeeInsights.css";
const money = n => Number(n || 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const cards = [
  ["collected", "Allocated fee collected", "green"], ["past", "Past due", "red"],
  ["critical", "Critical overdue (>60 days)", "critical"], ["current", "Current due (this month)", "amber"],
  ["advance", "Advance received (future heads)", "purple"], ["upcoming", "Upcoming due", "blue"],
  ["undated", "Undated outstanding", "slate"], ["opening", "Previous balance", "slate"],
];
const aging = [["age1", "1–30 days"], ["age2", "31–60 days"], ["age3", "61–90 days"], ["age4", "Over 90 days"], ["opening", "Previous balance (age unknown)"]];
export default function FeeInsights() {
  const [sessions, setSessions] = useState([]), [session, setSession] = useState("");
  const [data, setData] = useState(null), [error, setError] = useState(""), [loading, setLoading] = useState(true);
  const [cls, setCls] = useState(""), [search, setSearch] = useState(""), [mode, setMode] = useState("critical"), [refresh, setRefresh] = useState(0), [page, setPage] = useState(0), [open, setOpen] = useState(null);
  useEffect(() => { let alive = true; api.get("/sessions").then(r => {
    if (!alive) return; const list = Array.isArray(r.data) ? r.data : r.data?.data || [];
    setSessions(list); const active = list.find(s => [true, 1, "1", "true"].includes(s.is_active)) || list[0];
    if (active) setSession(String(active.id)); else { setError("No sessions found."); setLoading(false); }
  }).catch(() => { if (alive) { setError("Could not load sessions."); setLoading(false); } }); return () => { alive = false; }; }, []);
  useEffect(() => { if (!session) return; let alive = true; setLoading(true); setError(""); setData(null); setOpen(null); setCls("");
    api.get("/reports/fee-insights", { params: { session_id: session }, timeout: 180000 }).then(r => { if (alive) setData(r.data); }).catch(e => { if (alive) setError(e.response?.data?.message || "Could not load Fee Insights."); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [session, refresh]);
  const all = useMemo(() => data?.students || [], [data]);
  const classes = useMemo(() => [...new Set(all.map(s => s.className).filter(Boolean))].sort((a,b) => a.localeCompare(b, undefined, {numeric:true})), [all]);
  const rows = useMemo(() => all.filter(s => !cls || s.className === cls), [all, cls]);
  const sum = k => rows.reduce((a, s) => a + (Number(s[k]) || 0), 0);
  const count = k => rows.filter(s => s[k] > 0).length;
  const shown = rows.filter(s => (mode === "all" || s[mode] > 0) && `${s.name} ${s.admissionNumber} ${s.className}`.toLowerCase().includes(search.toLowerCase())).sort((a,b) => (b[mode] || b.past || 0) - (a[mode] || a.past || 0));
  useEffect(() => { setPage(0); setOpen(null); }, [mode, cls, search, data]);
  const classTotals = classes.map(name => ({name, amount: all.filter(s => s.className === name && (!cls || cls === name)).reduce((a,s) => a+s.past+s.current,0)})).filter(c => c.amount > 0).sort((a,b) => b.amount-a.amount);
  const max = Math.max(1, ...classTotals.map(c => c.amount));
  return <div className="fi-page">
    <div className="fi-top"><div><h2>Fee Insights</h2><p>Live fee collection, overdue balances and advance payments</p></div><div className="fi-controls"><select aria-label="Academic session" value={session} onChange={e=>setSession(e.target.value)}>{sessions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><select aria-label="Class" value={cls} onChange={e=>setCls(e.target.value)}><option value="">All classes</option>{classes.map(c=><option key={c}>{c}</option>)}</select><button onClick={()=>setRefresh(x=>x+1)} disabled={loading}>Refresh</button></div></div>
    {loading && <div role="status" className="fi-panel">Calculating fee balances…</div>}{error && <div role="alert" className="fi-error">{error}</div>}
    {data && !loading && !error && <><div className="fi-note">Live snapshot: {data.asOf} · {data.sessionName} · {rows.length} students. Dates use the existing fee-head due date.</div>
      <div className="fi-cards">{cards.map(([k,label,color])=><button key={k} className={`fi-card fi-${color} ${mode===k?"fi-selected":""}`} onClick={()=>setMode(k)}><span>{label}</span><strong>{money(sum(k))}</strong><small>{count(k)} students</small></button>)}</div>
      <div className="fi-note">Critical and previous balance are included in past due. Advance is included in collected. Undated dues are reported separately. Current due means today through month-end.</div>
      <div className="fi-grid"><section className="fi-panel"><h3>Fee aging analysis</h3><table><thead><tr><th>Overdue period</th><th>Students</th><th>Amount</th></tr></thead><tbody>{aging.map(([k,label])=><tr key={k} onClick={()=>setMode(k)}><td><button className="fi-textbtn" onClick={()=>setMode(k)}>{label}</button></td><td>{count(k)}</td><td>{money(sum(k))}</td></tr>)}</tbody></table></section>
      <section className="fi-panel"><h3>Class-wise outstanding</h3><p>Past + current due</p>{classTotals.length?classTotals.slice(0,10).map(c=><div className="fi-bar" key={c.name}><span>{c.name}</span><div><i style={{width:`${c.amount/max*100}%`}} /></div><b>{money(c.amount)}</b></div>):<p>No outstanding amounts.</p>}</section></div>
      <section className="fi-panel fi-list"><div className="fi-listtop"><h3>{cards.find(c=>c[0]===mode)?.[1] || aging.find(c=>c[0]===mode)?.[1] || "All students"} · {shown.length} students</h3><select aria-label="Balance category" value={mode} onChange={e=>setMode(e.target.value)}><option value="all">All students</option>{cards.map(([k,l])=><option key={k} value={k}>{l}</option>)}{aging.filter(([k])=>k!=="opening").map(([k,l])=><option key={k} value={k}>{l}</option>)}</select><input aria-label="Search students" placeholder="Name or admission no." value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <div className="fi-scroll"><table><thead><tr>{["Adm. no.","Student","Class","Past due","Critical","Current","Advance","Oldest overdue","Actions"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{shown.slice(page*25,page*25+25).map(s=><React.Fragment key={s.id}><tr><td>{s.admissionNumber}</td><td>{s.name}</td><td>{s.className} {s.sectionName}</td><td>{money(s.past)}</td><td className={s.critical>0?"fi-danger":""}>{money(s.critical)}</td><td>{money(s.current)}</td><td>{money(s.advance)}</td><td>{s.oldest===null?"—":<span className={s.oldest>60?"fi-alertbadge":""}>{s.oldest} days</span>}</td><td><button className="fi-textbtn" onClick={()=>setOpen(open===s.id?null:s.id)}>Details</button> {s.admissionNumber && <Link to={`/reports/student/${encodeURIComponent(s.admissionNumber)}`}>Ledger</Link>}</td></tr>{open===s.id && <tr><td colSpan="9"><table><thead><tr><th>Fee head</th><th>Due date</th><th>Category</th><th>Outstanding</th><th>Paid</th></tr></thead><tbody>{s.heads.map((h,i)=><tr key={i}><td>{h.name}</td><td>{h.date || "—"}</td><td>{h.bucket}</td><td>{money(h.pending)}</td><td>{money(h.paid)}</td></tr>)}</tbody></table></td></tr>}</React.Fragment>)}{!shown.length && <tr><td colSpan="9">No matching students.</td></tr>}</tbody></table></div>
      <div className="fi-pagination"><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(shown.length/25))}</span><button disabled={(page+1)*25>=shown.length} onClick={()=>setPage(p=>p+1)}>Next</button></div></section>
      <p className="fi-note">Collected and advance are payments allocated to fee heads, not a cash-book total or unallocated credit balance. The snapshot uses current ledger values, not historical balances.</p></>}
  </div>;
}
