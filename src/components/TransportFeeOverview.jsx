import React, { useState } from "react";
import { Link } from "react-router-dom";
import "./TransportFeeOverview.css";

const amount = (value) => `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;
const percentage = (received, expected) => expected > 0 ? Math.max(0, Math.min(100, received / expected * 100)) : 0;

export default function TransportFeeOverview({ finance, canCollect }) {
  const [showAll, setShowAll] = useState(false);
  const progress = percentage(finance.received, finance.expected);
  const heads = showAll ? finance.heads : finance.heads.slice(0, 6);
  const metrics = [
    { label: "Expected fees", value: amount(finance.expected), hint: "Total amount due", icon: "bi-wallet2", tone: "expected" },
    { label: "Received", value: amount(finance.received), hint: "Payments collected", icon: "bi-check2-circle", tone: "received" },
    { label: "Pending", value: amount(finance.pending), hint: "Outstanding balance", icon: "bi-hourglass-split", tone: "pending" },
    { label: "Students pending", value: Number(finance.studentsPending || 0).toLocaleString("en-IN"), hint: "With outstanding fees", icon: "bi-people", tone: "students" },
  ];

  return (
    <section className="transport-fees mb-4" aria-labelledby="transport-fees-title">
      <header className="transport-fees-header">
        <div>
          <div className="transport-fees-eyebrow"><i className="bi bi-bar-chart-line" aria-hidden="true" /> COLLECTION INSIGHTS</div>
          <h2 id="transport-fees-title">Transport Fee Overview</h2>
          <p>A clear view of collections and outstanding transport fees.</p>
        </div>
        <div className="transport-fees-actions">
          <Link className="btn btn-outline-secondary" to="/reports/transport-summary">View pending <i className="bi bi-arrow-up-right ms-2" aria-hidden="true" /></Link>
          {canCollect && <Link className="btn btn-success" to="/transport-fee-collection"><i className="bi bi-plus-lg me-2" aria-hidden="true" />Collect fee</Link>}
        </div>
      </header>

      <div className="transport-fees-metrics">
        {metrics.map((metric) => (
          <article className={`transport-fees-metric is-${metric.tone}`} key={metric.tone}>
            <div className="transport-fees-metric-top"><span>{metric.label}</span><i className={`bi ${metric.icon}`} aria-hidden="true" /></div>
            <strong>{metric.value}</strong>
            <small>{metric.hint}</small>
          </article>
        ))}
      </div>

      <div className="transport-fees-charts">
        <div className="transport-fees-collection">
          <h3>Collection progress</h3>
          <p>Received against expected fees</p>
          <div className="transport-fees-ring" role="img" aria-label={finance.expected > 0 ? `${progress.toFixed(1)} percent collected. Received ${amount(finance.received)} of ${amount(finance.expected)} expected.` : "No expected fees available"}>
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle className="transport-fees-ring-track" cx="100" cy="100" r="80" />
              <circle className="transport-fees-ring-value" cx="100" cy="100" r="80" pathLength="100" strokeDasharray={`${progress} 100`} transform="rotate(-90 100 100)" />
            </svg>
            <div><strong>{finance.expected > 0 ? `${progress.toFixed(1)}%` : "—"}</strong><span>{finance.expected > 0 ? "collected" : "No fees yet"}</span></div>
          </div>
          <div className="transport-fees-legend">
            <div><span><i className="is-received" />Received</span><strong>{amount(finance.received)}</strong></div>
            <div><span><i className="is-pending" />Pending</span><strong>{amount(finance.pending)}</strong></div>
          </div>
          <div className="transport-fees-note"><i className="bi bi-people me-2" aria-hidden="true" /><strong>{finance.studentsPending || 0}</strong> students with pending fees</div>
        </div>

        <div className="transport-fees-breakdown">
          <div className="transport-fees-breakdown-heading"><div><h3>Collections by fee head</h3><p>Received / expected · percentage collected</p></div><span className="transport-fees-count">{finance.heads.length} heads</span></div>
          {heads.length ? <div className="transport-fees-bars">
            {heads.map((head) => {
              const pct = percentage(head.received, head.expected);
              return <div className="transport-fees-head" key={head.name}>
                <div className="transport-fees-head-label"><strong>{head.name}</strong><span>{amount(head.received)} <span className="transport-fees-muted">/ {amount(head.expected)}</span></span></div>
                <div className="transport-fees-bar-row"><div className="transport-fees-bar" role="progressbar" aria-label={`${head.name} collection`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(pct.toFixed(1))}><span style={{ width: `${pct}%` }} /></div><strong>{pct.toFixed(0)}%</strong></div>
              </div>;
            })}
          </div> : <div className="transport-fees-empty"><i className="bi bi-bar-chart" aria-hidden="true" /><strong>No fee data available</strong><p>Fee-head collections will appear here when available.</p></div>}
          {finance.heads.length > 6 && <button type="button" className="transport-fees-expand btn btn-outline-secondary" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>{showAll ? "Show fewer fee heads" : `View all ${finance.heads.length} fee heads`}<i className={`bi bi-chevron-${showAll ? "up" : "down"} ms-2`} aria-hidden="true" /></button>}
        </div>
      </div>
    </section>
  );
}
