import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { collectionToday, summarizeDailyCollection } from './dailyCollection';
import './InstitutionSnapshot.css';

const money = (n) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export default function DailyCollection({ sessionId, autoRefresh }) {
  const [date, setDate] = useState(collectionToday);
  const [followToday, setFollowToday] = useState(true);
  const [dateType, setDateType] = useState('recorded');
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState({ rows: null, busy: true, error: '', updated: null });
  useEffect(() => {
    if (!sessionId) return undefined;
    const controller = new AbortController();
    let pending = false;
    setState({ rows: null, busy: true, error: '', updated: null });
    const fetchRows = async () => {
      if (pending) return;
      const today = collectionToday();
      if (followToday && date !== today) { setDate(today); return; }
      pending = true;
      setState(s => ({ ...s, busy: true }));
      try {
        const { data } = await api.get('/reports/day-wise', {
          params: { startDate: date, endDate: date, session_id: sessionId, dateType },
          signal: controller.signal,
        });
        if (!Array.isArray(data)) throw new Error('Invalid report');
        if (!controller.signal.aborted) setState({ rows: data, busy: false, error: '', updated: new Date() });
      } catch (error) {
        if (!controller.signal.aborted) setState(s => ({ ...s, busy: false, error: 'Could not refresh collections. Please retry.' }));
      } finally { pending = false; }
    };
    fetchRows();
    const timer = autoRefresh ? setInterval(() => { if (!document.hidden) fetchRows(); }, 60000) : null;
    return () => { controller.abort(); clearInterval(timer); };
  }, [sessionId, date, dateType, followToday, autoRefresh, refresh]);
  const summary = useMemo(() => summarizeDailyCollection(state.rows || []), [state.rows]);
  const ready = state.rows !== null;
  return <section className="daily-collection" aria-label="Daily collection summary" aria-busy={state.busy}>
    <div className="daily-collection-heading">
      <div><span className="daily-eyebrow">DAILY COLLECTION</span><h3>{date === collectionToday() ? "Today's collection" : 'Day’s collection'}</h3><p>Selected academic session · {dateType === 'recorded' ? 'Recorded date' : 'Transaction date'} · IST</p></div>
      <div className="daily-controls">
        <label className="visually-hidden" htmlFor="collection-date-basis">Collection date basis</label>
        <select id="collection-date-basis" value={dateType} onChange={e => setDateType(e.target.value)}>
          <option value="recorded">Recorded date</option><option value="transaction">Transaction date</option>
        </select>
        <label className="visually-hidden" htmlFor="collection-date">Collection date</label>
        <input id="collection-date" type="date" value={date} max={collectionToday()} onChange={e => { if (e.target.value) { setDate(e.target.value); setFollowToday(e.target.value === collectionToday()); } }} />
        <button type="button" className="btn btn-sm btn-outline-primary" disabled={state.busy || !sessionId} onClick={() => setRefresh(n => n + 1)} aria-label="Refresh daily collection"><i className={`bi bi-arrow-clockwise ${state.busy ? 'daily-refreshing' : ''}`} /></button>
      </div>
    </div>
    <p className="mb-3">{dateType === 'recorded' ? 'Payments entered on this day, including backdated receipts. Uses the recorded-date basis of Transactions Management.' : 'Payments dated this day, regardless of when they were entered. Backdated receipts may appear on a different day in Transactions Management.'}</p>
    {state.error && <div className="alert alert-warning py-2" role="alert">{state.error} {ready && 'Showing the last successful update.'}</div>}
    <div className="daily-money-grid">
      <div className="daily-total"><span>Total collected</span><strong>{ready ? money(summary.total) : '—'}</strong><small>{ready ? `${summary.entries} transaction entries` : 'Loading collections…'}</small></div>
      {Object.entries(summary.modes).map(([mode, value]) => <div className={`daily-mode daily-mode-${mode.toLowerCase()}`} key={mode}>
        <i className={`bi bi-${mode === 'Cash' ? 'cash-stack' : mode === 'Online' ? 'phone' : 'bank'}`} /><span>{mode}</span><strong>{ready ? money(value) : '—'}</strong>
        <div className="daily-meter"><span style={{ width: `${summary.total > 0 ? Math.max(0, Math.min(100, value / summary.total * 100)) : 0}%` }} /></div>
        <small>{mode === 'Other' ? 'Cheque & other modes' : mode === 'Online' ? 'UPI, cards & bank transfers' : 'Cash payments'}</small>
      </div>)}
    </div>
    {ready && <>
      <div className="daily-components"><span>Fees <b>{money(summary.fee)}</b></span><span>Transport <b>{money(summary.transport)}</b></span><span>Fine <b>{money(summary.fine)}</b></span></div>
      <details className="daily-heads" open><summary>Fee-head breakdown <span>{summary.heads.length} heads</span></summary>
        <p className="mb-2">Includes transport and fines under each transaction’s fee head. Cancelled entries and concessions are excluded.</p>
        {summary.entries ? <div className="daily-table-scroll"><table><caption className="visually-hidden">Collections by fee head and payment mode, including transport and fine</caption><thead><tr><th>Fee head</th><th>Cash</th><th>Online</th><th>Other</th><th>Total</th></tr></thead><tbody>{summary.heads.map(head => <tr key={head.name}><th scope="row">{head.name}</th>{['Cash', 'Online', 'Other', 'total'].map(key => <td key={key}>{money(head[key])}</td>)}</tr>)}</tbody><tfoot><tr><th>Total</th>{Object.values(summary.modes).map((value, i) => <td key={i}>{money(value)}</td>)}<td>{money(summary.total)}</td></tr></tfoot></table></div> : <div className="daily-empty"><i className="bi bi-receipt" /><strong>No collections for this day</strong><span>Recorded payments will appear here after refresh.</span></div>}
      </details>
    </>}
    <footer><span><i className={`daily-status ${state.error ? 'daily-status-error' : ''}`} />{state.busy ? 'Updating…' : state.updated ? `Updated ${state.updated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}${autoRefresh ? ' · Refreshes every minute' : ' · Auto-refresh paused'}` : 'Collection data unavailable'}</span><Link to="/reports/day-wise">Open day-wise report <i className="bi bi-arrow-up-right" /></Link></footer>
  </section>;
}
