// Only merge provider records already matched and authorized by the server.
export function mergeApexLocations(buses, apexBuses) {
  const byId = new Map(apexBuses.map(bus => [String(bus.id), bus]));
  return buses.map(row => {
    const apex = byId.get(String(row.bus?.id));
    if (row.tracking_status === "live" && row.location) return row;
    if (apex?.status !== "available" || !apex.location) return row;
    const { latitude, longitude } = apex.location;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
        (latitude === 0 && longitude === 0)) return row;
    return { ...row, tracking_status: "reported", location: {
      ...apex.location, source: "apex", age_seconds: null, recorded_at: null,
    } };
  });
}

const timeOf = (value) => {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

// Recompute driver-GPS age and live/stale status against the current clock, so
// a bus that stops reporting turns stale without waiting for the next poll.
export function withLiveAge(row, nowMs, freshSeconds) {
  if (!row?.trip || !row.location || row.location.source === "apex") return row;
  const recordedMs = timeOf(row.location.recorded_at);
  if (recordedMs === null) return row;
  const ageSeconds = Math.max(0, Math.round((nowMs - recordedMs) / 1000));
  const isFresh = ageSeconds <= freshSeconds;
  const trackingStatus = isFresh ? "live" : "stale";
  if (row.location.age_seconds === ageSeconds && row.tracking_status === trackingStatus) return row;
  return {
    ...row,
    tracking_status: trackingStatus,
    location: { ...row.location, age_seconds: ageSeconds, is_fresh: isFresh },
  };
}

// Apply a busLocationUpdated socket payload. Returns the same row when the
// payload is for another bus or older than the position already shown.
export function applyLocationUpdate(row, payload) {
  if (Number(row?.bus?.id) !== Number(payload?.busId)) return row;
  const latitude = Number(payload.latitude);
  const longitude = Number(payload.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return row;
  const incomingMs = timeOf(payload.recordedAt);
  const currentMs = row.location?.source === "apex" ? null : timeOf(row.location?.recorded_at);
  const sameTrip = !row.trip || Number(row.trip.id) === Number(payload.tripId);
  if (sameTrip && incomingMs !== null && currentMs !== null && incomingMs < currentMs) return row;
  return {
    ...row,
    trip: sameTrip && row.trip
      ? row.trip
      : { id: payload.tripId, trip_type: payload.tripType, status: "started", started_at: null },
    location: {
      latitude,
      longitude,
      accuracy_meters: payload.accuracyMeters ?? null,
      speed_kmh: payload.speedKmh ?? null,
      heading: payload.heading ?? null,
      recorded_at: payload.recordedAt || new Date().toISOString(),
    },
  };
}

// Extend the selected trip's trail with a live point, keeping time order and
// a bounded length.
export function appendTrailPoint(trail, payload, maxPoints = 1000) {
  const latitude = Number(payload?.latitude);
  const longitude = Number(payload?.longitude);
  const recordedMs = timeOf(payload?.recordedAt);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || recordedMs === null) return trail;
  const last = trail[trail.length - 1];
  const lastMs = timeOf(last?.recorded_at);
  if (lastMs !== null && recordedMs <= lastMs) return trail;
  const next = [...trail, { latitude, longitude, recorded_at: payload.recordedAt }];
  return next.length > maxPoints ? next.slice(next.length - maxPoints) : next;
}
