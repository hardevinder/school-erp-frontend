import React from 'react';
const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export default function TransactionOverview({ summary, paymentModes, transportLabel, error, updatedAt }) {
  const rows = summary?.data || [];
  const total = Number(summary?.grandTotal || 0);
  const sum = key => rows.reduce((n, row) => n + (Number(row[key]) || 0), 0);
  const ready = !!updatedAt;
  return <section className="txn-overview" aria-label="Today's collection summary">
    <div className="txn-section-heading"><div><h2>Today’s collection</h2><p>Entries recorded today · Selected academic session · Cancelled entries excluded</p></div><span>{updatedAt ? `Updated ${updatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'Loading summary…'}</span></div>
    {error && <div className="alert alert-warning py-2" role="alert">{error}{ready ? ' Showing the last successful update.' : ''}</div>}
    <div className="txn-stat-grid">
      <article className="txn-stat txn-stat-total"><i className="bi bi-wallet2" /><span>Total collection</span><strong>{ready ? money(total) : '—'}</strong><small>Fees + {transportLabel.toLowerCase()} + fines</small></article>
      {[
        ['Fee received', 'TotalFeeReceived', 'cash-stack', 'Fee payments received'],
        [transportLabel, 'TotalVanFee', 'bus-front', 'Transport payments received'],
        ['Fine collected', 'TotalFine', 'receipt', 'Included in total collection'],
      ].map(([label, key, icon, note]) => <article className="txn-stat" key={key}><i className={`bi bi-${icon}`} /><span>{label}</span><strong>{ready ? money(sum(key)) : '—'}</strong><small>{note}</small></article>)}
    </div>
    <div className="txn-payment-panel"><div className="txn-panel-title"><h3>Payment breakdown</h3><span>Actual payment modes</span></div>
      <div className="txn-mode-grid">{paymentModes.map((mode, index) => {
        const share = total > 0 ? Math.max(0, Math.min(100, mode.TotalAmountCollected / total * 100)) : 0;
        return <div className="txn-mode" key={mode.key} style={{ '--mode-color': ['#227e6d', '#537fb8', '#a17baf', '#b28b3c'][index % 4] }}><div><span><i className={`bi bi-${String(mode.PaymentMode).toLowerCase() === 'cash' ? 'cash' : 'bank'}`} /> {mode.PaymentMode}</span><b>{money(mode.TotalAmountCollected)}</b></div><div className="txn-mode-track"><span style={{ width: `${share}%` }} /></div><small>{share.toFixed(1)}% of collection</small></div>;
      })}</div>
      {ready && !paymentModes.length && <p className="txn-empty">No payments recorded for this session today.</p>}
      <div className="txn-concessions"><span><i className="bi bi-tag" /> Fee concession <b>{ready ? money(sum('TotalConcession')) : '—'}</b></span><span>{transportLabel} concession <b>{ready ? money(sum('TotalVanFeeConcession')) : '—'}</b></span><small>Concessions are not cash collected.</small></div>
    </div>
    {ready && rows.length > 0 && <details className="txn-head-summary"><summary>Fee-head summary <span>{rows.length} heads <i className="bi bi-chevron-down" /></span></summary><div className="table-responsive"><table className="table mb-0"><thead><tr><th>Fee head</th><th>Fee received</th><th>{transportLabel}</th><th>Fine</th><th>Collected</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.Fee_Head ?? index}><th scope="row">{row.FeeHeadingName || 'Unassigned head'}</th>{['TotalFeeReceived', 'TotalVanFee', 'TotalFine', 'TotalAmountCollected'].map(key => <td key={key}>{money(row[key])}</td>)}</tr>)}</tbody></table></div></details>}
  </section>;
}
