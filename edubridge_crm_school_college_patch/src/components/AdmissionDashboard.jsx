// File: src/components/AdmissionDashboard.jsx
// ✅ Admission Dashboard (Enquiries + Registrations + Admission Assessments + Quick Links)
// ✅ Role-safe (admission/frontoffice/admin/superadmin can view; others see warning)
// ✅ Recent Enquiries + Recent Registrations
// ✅ IMPORTANT: Uses React Router navigation (Link / useNavigate) so NO FULL PAGE RELOAD
// ✅ Uses same api instance: import api from "../api"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import { useInstitution } from "../institution/InstitutionContext";
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar } from "recharts";
import "./AdmissionDashboardGraphics.css";

/* ---------------- Roles helper ---------------- */
const getRoleFlags = () => {
  const singleRole = localStorage.getItem("userRole");
  const multiRoles = JSON.parse(localStorage.getItem("roles") || "[]");
  const roles = (multiRoles.length ? multiRoles : [singleRole].filter(Boolean)).map((r) =>
    String(r || "").toLowerCase()
  );

  return {
    roles,
    isAdmin: roles.includes("admin"),
    isSuperadmin: roles.includes("superadmin"),
    isFrontoffice: roles.includes("frontoffice"),
    isAdmission: roles.includes("admission"),
  };
};

/* ---------------- Small utils ---------------- */
const asArray = (d) => {
  if (Array.isArray(d)) return d;
  if (!d) return [];
  return d.rows || d.items || d.results || d.data || [];
};

const initials = (name) => {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => (p[0] || "").toUpperCase()).join("") || "?";
};

const safe = (v, fb = "—") => (v === null || v === undefined || v === "" ? fb : String(v));

const fmtDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString("en-IN");
};

const badgeClassForFee = (st) => {
  const s = String(st || "").toLowerCase();
  if (s === "paid") return "bg-success";
  if (s === "unpaid") return "bg-warning text-dark";
  return "bg-secondary";
};

const badgeClassForRegStatus = (st) => {
  const s = String(st || "").toLowerCase();
  if (s === "admitted") return "bg-success";
  if (s === "selected") return "bg-primary";
  if (s === "rejected") return "bg-danger";
  if (s === "registered") return "bg-secondary";
  return "bg-dark";
};

/* ---------------- Component ---------------- */
export default function AdmissionDashboard() {
  const navigate = useNavigate();
  const { isCollege, institution } = useInstitution();
  // This is an institution-specific view, never a browser-only tenant selector.
  const institutionName = institution?.name || (isCollege ? "College" : "School");
  const programmeLabel = isCollege ? "Programme" : "Class";
  const [programmeFilter, setProgrammeFilter] = useState("ALL");
  const { isAdmin, isSuperadmin, isFrontoffice, isAdmission } = useMemo(getRoleFlags, []);
  const canUse = isAdmission || isFrontoffice || isAdmin || isSuperadmin;

  // State
  const [recentEnquiries, setRecentEnquiries] = useState([]);
  const [recentRegistrations, setRecentRegistrations] = useState([]);

  const [loading, setLoading] = useState({
    enquiries: false,
    registrations: false,
  });

  const [error, setError] = useState("");

  // auto refresh
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const timersRef = useRef({});

  const POLLING_INTERVAL = 25000; // 25s

  // API base paths
  const ENQ_BASE = "/enquiries";
  const REG_BASE = "/registrations";

  // App routes
  const PROJECTION_HREF = "/reports/student-strength-projection";
  const ADMISSION_ASSESSMENTS_HREF = "/admission-assessments";

  /* ---------------- Fetchers ---------------- */
  const fetchRecentEnquiries = useCallback(async () => {
    if (!canUse) return;
    setLoading((s) => ({ ...s, enquiries: true }));
    try {
      const res = await api.get(ENQ_BASE);
      const list = asArray(res.data);
      setRecentEnquiries(Array.isArray(list) ? list : []);
      setError("");
      setLastUpdated(new Date());
    } catch (e) {
      console.error("fetchRecentEnquiries error:", e);
      setError(e?.response?.data?.message || "Failed to load enquiries.");
    } finally {
      setLoading((s) => ({ ...s, enquiries: false }));
    }
  }, [canUse]);

  const fetchRecentRegistrations = useCallback(async () => {
    if (!canUse) return;
    setLoading((s) => ({ ...s, registrations: true }));
    try {
      const res = await api.get(REG_BASE);
      const list = asArray(res.data);
      setRecentRegistrations(Array.isArray(list) ? list : []);
      setError("");
      setLastUpdated(new Date());
    } catch (e) {
      console.error("fetchRecentRegistrations error:", e);
      setError(e?.response?.data?.message || "Failed to load registrations.");
    } finally {
      setLoading((s) => ({ ...s, registrations: false }));
    }
  }, [canUse]);

  const refreshAll = useCallback(() => {
    fetchRecentEnquiries();
    fetchRecentRegistrations();
  }, [fetchRecentEnquiries, fetchRecentRegistrations]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Auto refresh
  useEffect(() => {
    Object.values(timersRef.current || {}).forEach(clearInterval);
    timersRef.current = {};

    if (!autoRefresh || !canUse) return;

    timersRef.current.enq = setInterval(fetchRecentEnquiries, POLLING_INTERVAL);
    timersRef.current.reg = setInterval(fetchRecentRegistrations, POLLING_INTERVAL);

    return () => Object.values(timersRef.current || {}).forEach(clearInterval);
  }, [autoRefresh, canUse, fetchRecentEnquiries, fetchRecentRegistrations]);

  /* ---------------- Derived KPI ---------------- */
  const enqKpis = useMemo(() => {
    const total = recentEnquiries.length;
    const withPhone = recentEnquiries.filter((e) => !!e.phone).length;
    return { total, withPhone };
  }, [recentEnquiries]);

  const regKpis = useMemo(() => {
    const total = recentRegistrations.length;
    const paid = recentRegistrations.filter((r) => String(r.fee_status || "").toLowerCase() === "paid").length;
    const admitted = recentRegistrations.filter((r) => String(r.status || "").toLowerCase() === "admitted").length;
    return { total, paid, admitted };
  }, [recentRegistrations]);

  // Charts are computed from API-returned records. If an endpoint is paginated,
  // values represent the loaded page, not an institution-wide total.
  const chartData = useMemo(() => {
    const byDay = new Map();
    recentEnquiries.forEach((e) => {
      const dt = new Date(e.enquiry_date || e.createdAt || e.created_at);
      if (Number.isNaN(dt.getTime())) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      byDay.set(key, (byDay.get(key) || 0) + 1);
    });
    const trends = Array.from(byDay.entries()).sort(([a], [b]) => a.localeCompare(b))
      .slice(-14).map(([date, enquiries]) => ({ date: date.slice(5), enquiries }));
    const statuses = new Map();
    const programmes = new Map();
    const sources = new Map();
    recentEnquiries.forEach((e) => {
      const status = String(e.status || "OPEN").toUpperCase();
      statuses.set(status, (statuses.get(status) || 0) + 1);
      const programme = String(isCollege
        ? (e.programme_interested || e.programme_name || e.course_interested || e.class_interested || "Not specified")
        : (e.class_interested || e.programme_interested || e.programme_name || "Not specified")).trim();
      programmes.set(programme, (programmes.get(programme) || 0) + 1);
      const source = String(e.lead_source || e.source || "Not recorded").trim();
      sources.set(source, (sources.get(source) || 0) + 1);
    });
    return {
      trends,
      statuses: Array.from(statuses, ([name, value]) => ({ name, value })),
      programmes: Array.from(programmes, ([name, value]) => ({ name, value })).sort((a,b) => b.value-a.value).slice(0, 7),
      sources: Array.from(sources, ([name, value]) => ({ name, value })).sort((a,b) => b.value-a.value).slice(0, 5),
      followups: recentEnquiries.filter((e) => e.next_follow_up_at && new Date(e.next_follow_up_at).getTime() <= Date.now() && !["ADMITTED", "CLOSED", "CANCELLED"].includes(String(e.status || "").toUpperCase())).length,
    };
  }, [recentEnquiries, isCollege]);
  // Filters only the already-loaded records; totals and graphs remain clearly scoped.
  const programmeOptions = useMemo(() => chartData.programmes.map((p) => p.name), [chartData.programmes]);
  const displayEnquiries = useMemo(() => recentEnquiries.filter((e) => {
    if (programmeFilter === "ALL") return true;
    const value = isCollege
      ? (e.programme_interested || e.programme_name || e.course_interested || e.class_interested || "Not specified")
      : (e.class_interested || e.programme_interested || e.programme_name || "Not specified");
    return String(value).trim() === programmeFilter;
  }), [recentEnquiries, programmeFilter, isCollege]);
  useEffect(() => { setProgrammeFilter("ALL"); }, [isCollege, institution?.id]);
  const CHART_COLORS = ["#3665f3", "#13b989", "#a16af7", "#ffb342", "#ff6f96", "#7b92bd"];

  /* ---------------- Quick Links ---------------- */
  const quickLinks = useMemo(
    () => [
      {
        label: "Enquiries",
        icon: "bi-chat-dots",
        href: "/enquiries",
        gradient: "linear-gradient(135deg, var(--edb-primary), var(--edb-primary-dark))",
      },
      {
        label: "Registrations",
        icon: "bi-person-plus",
        href: "/registrations",
        gradient: "linear-gradient(135deg, var(--edb-primary), var(--edb-primary-dark))",
      },
      {
        label: "Admission Assessments",
        icon: "bi-ui-checks-grid",
        href: ADMISSION_ASSESSMENTS_HREF,
        gradient: "linear-gradient(135deg, var(--edb-primary), var(--edb-primary-dark))",
      },
      {
        label: "Projection Report",
        icon: "bi-graph-up-arrow",
        href: PROJECTION_HREF,
        gradient: "linear-gradient(135deg, var(--edb-primary), var(--edb-primary-dark))",
      },
      {
        label: "Academic Calendar",
        icon: "bi-calendar3",
        href: "/academic-calendar-view",
        gradient: "linear-gradient(135deg, var(--edb-primary), var(--edb-primary-dark))",
      },
    ],
    []
  );

  /* ---------------- KPI Tiles ---------------- */
  const kpiTiles = useMemo(
    () => [
      { title: "Recent Enquiries", value: enqKpis.total, variant: "info" },
      { title: "Enquiries w/ Phone", value: enqKpis.withPhone, variant: "secondary" },
      { title: "Recent Registrations", value: regKpis.total, variant: "success" },
      { title: "Paid (Recent)", value: regKpis.paid, variant: "primary" },
      { title: "Admitted (Recent)", value: regKpis.admitted, variant: "warning" },
      {
        title: "Admission Assessments",
        value: "Open",
        variant: "dark",
        isLink: true,
        href: ADMISSION_ASSESSMENTS_HREF,
      },
      {
        title: "Projection Report",
        value: "Open",
        variant: "dark",
        isLink: true,
        href: PROJECTION_HREF,
      },
    ],
    [enqKpis, regKpis]
  );

  if (!canUse) {
    return (
      <div className="container mt-4">
        <h1 className="h3 mb-2">Admission Dashboard</h1>
        <div className="alert alert-warning">You don’t have access to Admission dashboard.</div>
      </div>
    );
  }

  return (
    <main className="admission-command-center">
      <header className="acc-topbar">
        <div>
          <h1>{isCollege ? "College Admissions CRM" : "School Admissions CRM"}</h1>
          <p>{institutionName} <span>·</span> Lead Management <span>·</span> Counselling <span>·</span> Admissions</p>
        </div>
        <div className="acc-toolbar">
          <span className="acc-type-badge"><i className={`bi ${isCollege ? "bi-mortarboard" : "bi-buildings"}`} /> {isCollege ? "College Mode" : "School Mode"}</span>
          <span className="acc-snapshot">{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString('en-IN', {hour:'2-digit',minute:'2-digit'})}` : 'Loading data…'}</span>
          <button type="button" onClick={refreshAll} className="acc-refresh"><i className="bi bi-arrow-clockwise" /> Refresh</button>
        </div>
      </header>
      {error && <div className="acc-error" role="alert">{error} <button type="button" onClick={refreshAll}>Try again</button></div>}
      <section className="acc-kpis">
        {[
          {label:'Total Leads', value:enqKpis.total, icon:'bi-people', tone:'blue', caption:'Enquiries in API response'},
          {label:'Applications / Registrations', value:regKpis.total, icon:'bi-file-earmark-text', tone:'green', caption:'Registrations in API response'},
          {label:'Confirmed Admissions', value:regKpis.admitted, icon:'bi-mortarboard', tone:'purple', caption:'Status: admitted'},
          {label:'Pending Follow-ups', value:chartData.followups, icon:'bi-calendar-check', tone:'orange', caption:'Due from loaded enquiries'},
        ].map(item => <article key={item.label} className={`acc-kpi acc-${item.tone}`}>
          <div className="acc-kpi-icon"><i className={`bi ${item.icon}`}/></div>
          <div><strong>{item.value.toLocaleString('en-IN')}</strong><div className="acc-kpi-label">{item.label}</div><small>{item.caption}</small></div>
        </article>)}
      </section>
      <section className="acc-graphs">
        <article className="acc-card acc-trend">
          <div className="acc-card-heading"><h2><i className="bi bi-graph-up-arrow"/> Enquiry Trend</h2><span>Recent dates</span></div>
          {chartData.trends.length ? <div className="acc-line-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData.trends} margin={{top:12,right:15,left:-18,bottom:2}}><defs><linearGradient id="accTrendGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2267fa" stopOpacity={0.28}/><stop offset="100%" stopColor="#2267fa" stopOpacity={0.02}/></linearGradient></defs><CartesianGrid stroke="#edf1f8" vertical={false}/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#64748b'}}/><YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{fontSize:11,fill:'#64748b'}}/><Tooltip/><Area type="monotone" dataKey="enquiries" stroke="#2267fa" strokeWidth={3} fill="url(#accTrendGradient)" dot={{r:3,fill:'#2267fa'}} activeDot={{r:6}}/></AreaChart></ResponsiveContainer></div> : <div className="acc-empty">No dated enquiry data available yet.</div>}
        </article>
        <article className="acc-card acc-status">
          <div className="acc-card-heading"><h2><i className="bi bi-sliders"/> Enquiry Status Distribution</h2></div>
          {chartData.statuses.length ? <div className="acc-status-inner"><div className="acc-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chartData.statuses} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" stroke="#fff" strokeWidth={2}>{chartData.statuses.map((_,i)=><Cell key={i} fill={CHART_COLORS[i%CHART_COLORS.length]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer><div className="acc-donut-center"><b>{enqKpis.total}</b><small>Enquiries</small></div></div><div className="acc-status-legend">{chartData.statuses.map((s,i)=><div key={s.name}><span className="acc-dot" style={{background:CHART_COLORS[i%CHART_COLORS.length]}}/><span>{s.name}</span><strong>{s.value} ({enqKpis.total ? (s.value*100/enqKpis.total).toFixed(1):0}%)</strong></div>)}</div></div> : <div className="acc-empty">No status data available yet.</div>}
        </article>
        <article className="acc-card acc-programmes">
          <div className="acc-card-heading"><h2><i className="bi bi-bar-chart-line"/> {programmeLabel}-wise Enquiries</h2></div>
          {chartData.programmes.length ? <div className="acc-programme-bars">{chartData.programmes.map((p,i)=><div className="acc-programme" key={p.name}><span title={p.name}>{p.name}</span><div className="acc-bar-track"><div style={{width:`${Math.max(2,100*p.value/Math.max(1,...chartData.programmes.map(x=>x.value)))}%`,background:CHART_COLORS[i%CHART_COLORS.length]}}/></div><strong>{p.value}</strong></div>)}</div> : <div className="acc-empty">{programmeLabel}-wise data will appear when enquiries are recorded.</div>}
        </article>
      </section>
      <section className="acc-lower">
        <article className="acc-card acc-insights">
          <div className="acc-card-heading"><h2><i className="bi bi-bullseye"/> Key Insights</h2></div>
          <div className="acc-insight-row"><div className="acc-insight-value green"><i className="bi bi-person-plus"/> {regKpis.total}</div><span>Registrations in the current API response</span></div>
          <div className="acc-insight-row"><div className="acc-insight-value blue"><i className="bi bi-people"/> {enqKpis.withPhone}</div><span>Enquiries with a contact number</span></div>
          <div className="acc-insight-row"><div className="acc-insight-value purple"><i className="bi bi-mortarboard"/> {regKpis.admitted}</div><span>Registrations marked admitted</span></div>
          <div className="acc-insight-row"><div className="acc-insight-value orange"><i className="bi bi-calendar-check"/> {chartData.followups}</div><span>Pending follow-ups requiring attention</span></div>
        </article>
        <article className="acc-card acc-recent">
          <div className="acc-card-heading"><h2><i className="bi bi-people"/> Recent Leads</h2><div className="acc-table-tools"><label htmlFor="acc-programme-filter">{programmeLabel}</label><select id="acc-programme-filter" value={programmeFilter} onChange={(e) => setProgrammeFilter(e.target.value)}><option value="ALL">All {isCollege ? "Programmes" : "Classes"}</option>{programmeOptions.map((name) => <option key={name} value={name}>{name}</option>)}</select><Link to="/enquiries">View All <i className="bi bi-arrow-right"/></Link></div></div>
          <div className="acc-table-wrap"><table><thead><tr><th>#</th><th>Student Name</th><th>Mobile</th><th>{programmeLabel}</th><th>Source</th><th>Status</th><th>Assigned To</th><th>Enquiry Date</th></tr></thead><tbody>
            {displayEnquiries.length ? [...displayEnquiries].sort((a,b)=>new Date(b.enquiry_date||b.createdAt||0)-new Date(a.enquiry_date||a.createdAt||0)).slice(0,7).map((e,i)=><tr key={e.id||i}><td>{i+1}</td><td className="acc-student">{safe(e.student_name)}</td><td>{safe(e.phone)}</td><td>{safe(isCollege ? (e.programme_interested || e.programme_name || e.course_interested || e.class_interested) : (e.class_interested || e.programme_interested || e.programme_name))}</td><td>{safe(e.lead_source||e.source)}</td><td><span className={`acc-badge acc-badge-${String(e.status||'OPEN').toLowerCase()}`}>{safe(e.status,'OPEN')}</span></td><td>{safe(e.assigned_counsellor_name||e.assigned_to_name||e.assignedTo?.name)}</td><td>{fmtDate(e.enquiry_date||e.createdAt||e.created_at)}</td></tr>) : <tr><td colSpan={8} className="acc-table-empty">{loading.enquiries?'Loading leads…':'No leads match this filter.'}</td></tr>}
          </tbody></table></div>
          <div className="acc-footnote">Showing data from the current institution’s existing admission APIs. Figures represent returned records only; pagination may limit totals. Programme/class values use existing enquiry fields. No demo figures are inserted.</div>
        </article>
      </section>
      <div className="acc-actions"><Link to="/enquiries" className="acc-action-primary"><i className="bi bi-people"/> Manage Leads</Link><Link to="/registrations">Registrations</Link><Link to="/admission-assessments">Admission Assessments</Link></div>
    </main>
  );
}
