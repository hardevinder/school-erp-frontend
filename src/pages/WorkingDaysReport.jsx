import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ExcelJS from 'exceljs';
import api from '../api';
import WorkingDaysCalendar from '../components/WorkingDaysCalendar';
import './MonthlyAttendanceRegister.css';

const now = new Date();
const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const list = value => Array.isArray(value) ? value : value?.data || value?.classes || value?.sessions || [];
const metrics = [['calendar_days', 'Calendar days'], ['working_days', 'Working'], ['non_working_days', 'Non-working'], ['weekly_off_days', 'Weekly off'], ['holiday_days', 'Holiday'], ['preparatory_off_days', 'Preparatory off'], ['review_days', 'Review']];
const creator = event => event.original_creator ? `${event.original_creator.name} (${event.original_creator.current_roles.join(', ') || 'Role unavailable'})` : 'Not recorded / unavailable';
const type = day => ({ H: 'Holiday', WO: 'Weekly off', PO: 'Preparatory off' }[day.code] || 'Working');

export default function WorkingDaysReport() {
  const [filters, setFilters] = useState({ class_id: '', session_id: '', month: String(now.getMonth() + 1), year: String(now.getFullYear()) });
  const [classes, setClasses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [report, setReport] = useState(null);
  const [selected, setSelected] = useState('');
  const [dayFilter, setDayFilter] = useState('non-working');
  const [detailMonth, setDetailMonth] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get('/attendance/monthly-register/scope'), api.get('/classes'), api.get('/sessions')]).then(([scope, cls, ses]) => {
      if (cancelled) return;
      const access = scope.data;
      setClasses(list(cls.data).filter(c => !access.restricted || access.assignments.some(a => Number(a.classId) === Number(c.id))));
      const rows = list(ses.data);
      setSessions(rows);
      const active = rows.find(s => s.is_active || s.is_current || s.status === 'active');
      if (active) setFilters(f => ({ ...f, session_id: String(active.id) }));
    }).catch(e => { if (!cancelled) setError(e.response?.data?.message || 'Unable to load filters.'); });
    return () => { cancelled = true; };
  }, []);
  const load = async () => {
    setBusy(true); setError(''); setReport(null);
    try {
      const { data } = await api.get('/attendance/working-days', { params: filters });
      setReport(data); setSelected(data.rows.length ? '0' : ''); setDetailMonth('');
    } catch (e) { setError(e.response?.data?.message || 'Unable to load report.'); }
    finally { setBusy(false); }
  };
  const row = report?.rows[Number(selected)];
  const days = (row?.days || []).filter(d => (!detailMonth || d.date.startsWith(detailMonth)) && (dayFilter === 'all' || (dayFilter === 'non-working' && !d.is_working_day) || (dayFilter === 'working' && d.is_working_day) || (dayFilter === 'review' && d.notes.length)));
  const download = async () => {
    setExporting(true);
    try {
      const book = new ExcelJS.Workbook();
      const summary = book.addWorksheet('Summary');
      summary.addRow(['Working-day report', report.start, report.end]);
      summary.addRow(['Counts use the current enabled student roster. Future dates are planned calendar days.']);
      summary.addRow(['Original creator is not the last editor. Roles shown are current roles.']);
      summary.addRow(['Class', 'Section', 'Students', ...metrics.map(m => m[1])]);
      report.rows.forEach(r => summary.addRow([r.class_name, r.section_name, r.total_students, ...metrics.map(([key]) => r[key])]));
      summary.addRow(['Overall (class-section days)', '', '', ...metrics.map(([key]) => report.totals[key])]);
      const monthly = book.addWorksheet('Monthly totals');
      monthly.addRow(['Class', 'Section', 'Month', ...metrics.map(m => m[1])]);
      const detail = book.addWorksheet('Daily details');
      detail.addRow(['Class', 'Section', 'Date', 'Weekday', 'Type', 'Reason', 'Weekly-off overlap', 'Marked students', 'Source and original creator', 'Review notes']);
      report.rows.forEach(r => {
        r.months.forEach(m => monthly.addRow([r.class_name, r.section_name, m.month, ...metrics.map(([key]) => m[key])]));
        r.days.forEach(d => detail.addRow([r.class_name, r.section_name, d.date, d.weekday, type(d), d.description || '', d.weekly_off ? 'Sunday' : '', d.marked_students, d.events.map(e => `${e.source}: ${e.reason}; original creator: ${creator(e)}${e.students !== null ? `; ${e.students} student(s)` : ''}`).join('\n'), d.notes.join(' ')]));
      });
      for (const sheet of book.worksheets) {
        sheet.columns.forEach(c => { c.width = 22; });
        sheet.getRow(1).font = { bold: true };
        sheet.views = [{ state: 'frozen', ySplit: 1 }];
      }
      const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a'); a.href = url; a.download = `working-days-${report.start}-${report.end}.xlsx`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (_) { setError('Unable to export report. Please try again.'); }
    finally { setExporting(false); }
  };
  return <div className="monthly-register-page container-fluid py-3">
    <section className="monthly-register-hero"><div><div className="hero-kicker">Academic Operations</div><h2>Class Working Days</h2><p>Monthly and overall working days, holidays, weekly offs and marking sources.</p></div><div className="hero-icon"><i className="bi bi-calendar3" /></div></section>
    <div className="card border-0 shadow-sm mb-3"><div className="card-body"><div className="row g-3 align-items-end">
      <div className="col-md-3"><label className="form-label" htmlFor="wd-session">Session</label><select id="wd-session" className="form-select" value={filters.session_id} onChange={e => setFilters({ ...filters, session_id: e.target.value })}><option value="">Calendar year (all sessions)</option>{sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div className="col-md-3"><label className="form-label" htmlFor="wd-class">Class</label><select id="wd-class" className="form-select" value={filters.class_id} onChange={e => setFilters({ ...filters, class_id: e.target.value })}><option value="">All accessible classes</option>{classes.map(c => <option key={c.id} value={c.id}>{c.class_name}</option>)}</select></div>
      <div className="col-md-2"><label className="form-label" htmlFor="wd-month">Period</label><select id="wd-month" className="form-select" value={filters.month} onChange={e => setFilters({ ...filters, month: e.target.value })}><option value="">Overall {filters.session_id ? 'session' : 'year'}</option>{monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
      <div className="col-md-2"><label className="form-label" htmlFor="wd-year">Year</label><input id="wd-year" className="form-control" type="number" min="2000" max="2200" disabled={!filters.month && !!filters.session_id} value={filters.year} onChange={e => setFilters({ ...filters, year: e.target.value })} /></div>
      <div className="col-md-2"><button className="btn btn-primary w-100" disabled={busy} onClick={load}>{busy ? 'Loading…' : 'View Report'}</button></div>
    </div></div></div>
    <p className="small text-muted">Sunday is the current weekly off. Saturday counts as working unless a holiday is recorded. Counts describe the calendar, including future dates, and do not prove that teaching took place. Attendance-based closures use the current enabled student roster; historical transfers or disabled students can affect completeness.</p>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {report && <>
      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3"><div><strong>{report.start} to {report.end}</strong> · {report.class_count} classes · {report.section_count} class-section groups</div><button className="btn btn-outline-success" onClick={download} disabled={exporting || !report.rows.length}>{exporting ? 'Exporting…' : 'Export complete Excel report'}</button></div>
      <div className="row g-3 mb-3">{[['working_days', 'Working class-section days'], ['non_working_days', 'Non-working class-section days'], ['review_days', 'Class-section days to review']].map(([key, label]) => <div className="col-md-4" key={key}><div className="card border-0 shadow-sm h-100"><div className="card-body"><small>{label}</small><h3>{report.totals[key]}</h3></div></div></div>)}</div>
      <p className="small text-muted">Overall totals sum each class-section separately, not unique school dates. Holiday, weekly off and preparatory off columns are mutually exclusive; a holiday on Sunday counts once as a holiday. Sections remain separate because attendance-marked holidays can differ.</p>
      <div className="card border-0 shadow-sm mb-3"><div className="card-body"><h5>Class &amp; section summary</h5><div className="table-responsive"><table className="table table-hover align-middle"><thead><tr><th>Class / Section</th><th>Students</th>{metrics.map(([key, label]) => <th key={key}>{label}</th>)}<th>Details</th></tr></thead><tbody>{report.rows.map((r, i) => <tr key={`${r.class_id}-${r.section_id}`} className={String(i) === selected ? 'table-primary' : ''}><td>{r.class_name} / {r.section_name}</td><td>{r.total_students}</td>{metrics.map(([key]) => <td key={key}>{r[key]}</td>)}<td><button className="btn btn-sm btn-outline-primary" onClick={() => { setSelected(String(i)); setDetailMonth(''); }}>View days</button></td></tr>)}{!report.rows.length && <tr><td colSpan="10">No classes or sections found for this selection.</td></tr>}</tbody></table></div></div></div>
      {row && <section className="card border-0 shadow-sm"><div className="card-body">
        <h5>{row.class_name} / {row.section_name} — day details</h5>
        {!row.total_students && <div className="alert alert-info">No enabled students in this selection. Only calendar holidays and weekly offs can be evaluated.</div>}
        <div className="table-responsive mb-3"><table className="table table-sm"><thead><tr><th>Month</th>{metrics.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead><tbody>{row.months.map(m => <tr key={m.month}><td><button className="btn btn-link btn-sm p-0" onClick={() => setDetailMonth(m.month)}>{m.month}</button></td>{metrics.map(([key]) => <td key={key}>{m[key]}</td>)}</tr>)}</tbody></table></div>
        <WorkingDaysCalendar key={`${row.class_id}-${row.section_id}-${report.start}-${report.end}`} row={row} month={detailMonth} onMonthChange={setDetailMonth} />
        <h6>Daily detail list</h6>
        <div className="d-flex gap-3 flex-wrap mb-3"><label>Show <select className="form-select" value={dayFilter} onChange={e => setDayFilter(e.target.value)}><option value="non-working">Non-working days</option><option value="working">Working days</option><option value="all">All days</option><option value="review">Needs review</option></select></label><label>Month <select className="form-select" value={detailMonth} onChange={e => setDetailMonth(e.target.value)}><option value="">All report months</option>{row.months.map(m => <option key={m.month}>{m.month}</option>)}</select></label></div>
        <p className="small text-muted">Sources distinguish Holiday Management entries from attendance markings. Names identify the original record creator, not necessarily the person who later changed the holiday. Roles shown are current roles; missing creators are shown as unavailable.</p>
        <div className="table-responsive"><table className="table align-middle"><thead><tr><th>Date</th><th>Type / Reason</th><th>Source &amp; original creator</th><th>Attendance records</th><th>Review notes</th></tr></thead><tbody>{days.map(d => <tr key={d.date}><td className="text-nowrap">{d.date}<br /><small>{d.weekday}</small></td><td><strong>{type(d)}</strong><div>{d.description}</div>{d.weekly_off && d.code !== 'WO' && <small>Also Sunday weekly off</small>}</td><td>{d.events.map((e, i) => <div key={i} className="mb-2"><strong>{e.source}</strong>: {e.reason}<br /><small>{creator(e)}{e.students !== null ? ` · ${e.students} student(s)` : ''}{e.created_at ? ` · Created ${String(e.created_at).slice(0, 10)}` : ''}</small></div>)}{!d.events.length && (d.weekly_off ? 'Automatic weekly-off rule' : 'Default working-day rule')}</td><td>{d.marked_students} / {row.total_students}</td><td>{d.notes.map(n => <div key={n} className="text-warning-emphasis">{n}</div>)}</td></tr>)}{!days.length && <tr><td colSpan="5" className="text-muted">No days match this filter.</td></tr>}</tbody></table></div>
      </div></section>}
    </>}
    <Link className="btn btn-link mt-3" to="/monthly-attendance-register">Open student monthly register</Link>
  </div>;
}
