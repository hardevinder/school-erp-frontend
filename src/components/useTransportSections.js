import { useEffect, useRef, useState } from "react";
import api from "../api";

export const TRANSPORT_SECTIONS = ["summary", "vehicle-documents", "expenses", "shortcuts", "intelligence", "fees", "metrics", "assignments"];
if (process.env.REACT_APP_APEX_GPS_ENABLED === "true") {
  TRANSPORT_SECTIONS.push("apex-gps");
}

export default function useTransportSections() {
  const [collapsed, setCollapsed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const inFlight = useRef(false);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    api.get("/dashboard-layouts/me", { params: { dashboard_key: "transport" } })
      .then(({ data }) => {
        if (current) {
          const hidden = data?.layout?.cards?.sections?.hidden;
          setCollapsed(Array.isArray(hidden) ? hidden.filter((id) => TRANSPORT_SECTIONS.includes(id)) : []);
        }
      })
      .catch(() => { if (current) setError("Could not load your dashboard preferences."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [retry]);

  const save = async (next) => {
    if (loading || inFlight.current || error) return;
    inFlight.current = true;
    setSaving(true);
    const previous = collapsed;
    setCollapsed(next);
    try {
      await api.put("/dashboard-layouts/me", {
        dashboard_key: "transport",
        layout: { version: 1, sections: [], cards: { sections: { hidden: next } } },
      });
    } catch {
      setCollapsed(previous);
      setError("Could not save your dashboard preferences. Your previous layout has been restored.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };
  return { collapsed, loading, saving, error, retry: () => setRetry((value) => value + 1),
    toggle: (id) => save(collapsed.includes(id) ? collapsed.filter((value) => value !== id) : [...collapsed, id]),
    expensesOnly: () => save(TRANSPORT_SECTIONS.filter((id) => id !== "expenses")),
    expandAll: () => save([]),
  };
}
