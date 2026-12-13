import React from "react";
import { Link } from "react-router-dom";
import { useRoles } from "../hooks/useRoles";
import "./FeeInsightsBanner.css";

export default function FeeInsightsBanner() {
  const { activeRole } = useRoles();
  const role = (activeRole || "").toLowerCase();

  if (!["admin", "superadmin", "accounts"].includes(role)) {
    return null;
  }

  return (
    <Link
      to="/reports/fee-insights"
      className="eb-fi-compact"
    >
      <span className="eb-fi-compact-icon">
        <i className="bi bi-bar-chart-line-fill" />
      </span>

      <span className="eb-fi-compact-content">
        <span className="eb-fi-compact-title">
          Fee Insights
          <small className="eb-fi-compact-badge">NEW</small>
        </span>

        <span className="eb-fi-compact-subtitle">
          Dues & Collection Analytics
        </span>
      </span>

      <i className="bi bi-arrow-right eb-fi-compact-arrow" />
    </Link>
  );
}
