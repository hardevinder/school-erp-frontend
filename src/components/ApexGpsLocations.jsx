import React, { useEffect, useState } from 'react';
import api from '../api';

const unavailable = {
  invalid_registration: 'This bus needs a valid registration number.',
  ambiguous: 'Multiple records match this registration. Verify the records before viewing a location.',
  unmatched: 'No ApexSecure record matches this bus.',
  invalid_location: 'ApexSecure has not supplied valid coordinates for this bus.',
};
export default function ApexGpsLocations() {
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(''); setResult(null);
    api.get('/apex-gps/locations', { timeout: 20000 }).then(({ data }) => {
      if (!active) return;
      if (data?.state !== 'connected' || !Array.isArray(data.buses)) throw new Error('Unavailable');
      setResult(data);
      setSelected(previous => data.buses.some(bus => String(bus.id) === previous) ? previous : String(data.buses[0]?.id ?? ''));
    }).catch(() => { if (active) setError('Bus locations are unavailable. Please try again.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  useEffect(() => {
    if (!autoRefresh || loading) return;
    const timer = setTimeout(() => setRevision(v => v + 1), 60000);
    return () => clearTimeout(timer);
  }, [autoRefresh, loading, revision]);
  const bus = result?.buses.find(item => String(item.id) === selected);
  const location = bus?.location;
  // Allow for every possible timezone offset before marking a record over a day old.
  const reported = location?.reportedAt ? Date.parse(location.reportedAt.replace(' ', 'T') + 'Z') : NaN;
  const stale = Number.isFinite(reported) && Date.now() - reported > 38 * 60 * 60 * 1000;
  const bbox = location ? [Math.max(-180, location.longitude - 0.015), Math.max(-90, location.latitude - 0.01), Math.min(180, location.longitude + 0.015), Math.min(90, location.latitude + 0.01)].join(',') : '';
  return <section className="border-top mt-4 pt-4" aria-label="Individual bus locations">
    <div className="d-flex flex-wrap justify-content-between gap-2 mb-3">
      <h4 className="h5">Individual bus location</h4>
      <div className="d-flex gap-2">
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-pressed={autoRefresh} onClick={() => setAutoRefresh(v => !v)}>{autoRefresh ? 'Pause location refresh' : 'Resume location refresh'}</button>
        <button type="button" className="btn btn-sm btn-outline-primary" disabled={loading} onClick={() => setRevision(v => v + 1)}>Refresh locations</button>
      </div>
    </div>
    {loading ? <p role="status">Loading bus locations…</p> : error ? <p role="alert" className="alert alert-warning">{error}</p> : !result?.buses.length ? <p>No active buses are available.</p> : <>
      <label htmlFor="apex-location-bus" className="form-label">Select bus</label>
      <select id="apex-location-bus" className="form-select mb-3" value={selected} onChange={event => setSelected(event.target.value)}>
        {result.buses.map(item => <option key={item.id} value={item.id}>{item.registration || `Bus ${item.id}`}</option>)}
      </select>
      {!location ? <p role="status">{unavailable[bus?.status] || 'Location unavailable.'}</p> : <>
        <p className={`alert ${stale ? 'alert-warning' : 'alert-info'} py-2`} role="status">{stale ? 'Stale GPS record — this location is over a day old.' : 'Last reported location — current movement is not confirmed.'}</p>
        <p className="mb-1">GPS update: {location.reportedAt || 'Unknown'} <span className="text-muted">(provider time; timezone unconfirmed)</span></p>
        <p>Reported speed: {location.speed === null ? 'Unknown' : `${location.speed} km/h`} · Ignition: {location.ignition}</p>
        <iframe title={`Last reported location of ${bus.registration}`} width="100%" height="350" className="border rounded" loading="lazy" referrerPolicy="no-referrer" src={`https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(`${location.latitude},${location.longitude}`)}`} />
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.latitude},${location.longitude}`)}`} target="_blank" rel="noopener noreferrer">Open location in Google Maps</a>
      </>}
      <p className="small text-muted mt-2 mb-0">Locations refresh every minute when enabled. Refreshing does not mean the GPS device has sent a new position.</p>
    </>}
  </section>;
}
