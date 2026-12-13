import React, { useState } from "react";
import "./ApexGpsMapDemo.css";

// Fictional test fixtures only. No provider API or real vehicle data.
const vehicles = [
  { id: "Demo A", x: 22, y: 35, status: "Recent", speed: 24, ignition: "On" },
  { id: "Demo B", x: 61, y: 56, status: "Delayed", speed: 0, ignition: "Off" },
  { id: "Demo C", x: 76, y: 23, status: "Stale", speed: null, ignition: "Unknown" },
];
export default function ApexGpsMapDemo() {
  const [selected, setSelected] = useState(vehicles[0].id);
  const vehicle = vehicles.find(v => v.id === selected);
  return <section className="card border-0 shadow-sm rounded-4 mb-3" aria-label="GPS map demo">
    <div className="card-body p-3 p-md-4">
      <h3 className="h5">ApexSecure GPS — Map preview</h3>
      <p className="alert alert-warning py-2">Simulated data only. Not a live map or actual vehicle positions.</p>
      <label htmlFor="apex-demo-vehicle" className="form-label">Demo vehicle</label>
      <select id="apex-demo-vehicle" className="form-select mb-3" value={selected} onChange={e => setSelected(e.target.value)}>
        {vehicles.map(v => <option key={v.id}>{v.id}</option>)}
      </select>
      <div className="apex-demo-grid">
        <div className="apex-demo-map" aria-label="Fictional map layout">
          {vehicles.map(v => <button key={v.id} type="button" aria-pressed={selected === v.id} className="apex-demo-marker" style={{ left: `${v.x}%`, top: `${v.y}%` }} onClick={() => setSelected(v.id)}>{v.id}</button>)}
        </div>
        <div className="border rounded-3 p-3" aria-live="polite">
          <h4 className="h6">{vehicle.id}</h4>
          <p>Demo status: {vehicle.status}</p>
          <p>Demo speed: {vehicle.speed === null ? "Unknown" : `${vehicle.speed} km/h`}</p>
          <p className="mb-0">Demo ignition: {vehicle.ignition}</p>
        </div>
      </div>
    </div>
  </section>;
}
