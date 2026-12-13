const STOP_MS = 30 * 60 * 1000;
const GAP_MS = 5 * 60 * 1000;
const DRIFT_METERS = 40;
const distance = (a, b) => {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos((a.latitude + b.latitude) * rad / 2);
  const y = (b.latitude - a.latitude) * rad;
  return Math.hypot(x, y) * 6371000;
};

// Provider time has no timezone: use it only for ordering and elapsed intervals.
export function observeApexMovement(previous, location, observedAt = Date.now()) {
  const { latitude, longitude, reportedAt, speed } = location || {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
      (latitude === 0 && longitude === 0) ||
      !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(reportedAt || '')) return previous;
  const time = Date.parse(reportedAt.replace(' ', 'T') + 'Z');
  if (!Number.isFinite(time) || (previous && time <= previous.time)) return previous;
  const point = { latitude, longitude, reportedAt };
  const seed = () => ({ time, observedAt, anchor: point, points: [point], stopped: false,
    stationarySince: speed === 0 ? time : null, id: reportedAt });
  // Do not draw an invented path over missing observations or count them as a stop.
  if (!previous || time - previous.time > GAP_MS || observedAt - previous.observedAt > GAP_MS) return seed();
  const moved = distance(previous.anchor, point) >= DRIFT_METERS;
  if (moved) {
    return { ...seed(), points: previous.stopped ? [previous.anchor, point] : [...previous.points, point].slice(-2000),
      id: previous.stopped ? reportedAt : previous.id, stationarySince: speed === 0 ? time : null };
  }
  const stationarySince = speed === 0 ? (previous.stationarySince ?? time) : null;
  return { ...previous, time, observedAt, stationarySince,
    stopped: previous.stopped || (stationarySince !== null && time - stationarySince >= STOP_MS) };
}
