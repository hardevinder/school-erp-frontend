import { mergeApexLocations, withLiveAge, applyLocationUpdate, appendTrailPoint } from './liveBusLocations';

const bus = { bus: { id: 1 }, trip: null, tracking_status: 'trip_not_started', location: null };
const apex = { id: 1, status: 'available', location: { latitude: 30.7, longitude: 76.8, reportedAt: '2026-12-09 12:00:00' } };

test('shows matched Apex GPS without inventing an active trip or freshness', () => {
  const [result] = mergeApexLocations([bus], [apex]);
  expect(result.tracking_status).toBe('reported');
  expect(result.trip).toBeNull();
  expect(result.location).toMatchObject({ source: 'apex', latitude: 30.7, age_seconds: null });
});

test('preserves live driver GPS and falls back for stale driver GPS', () => {
  const live = { ...bus, tracking_status: 'live', location: { latitude: 31, longitude: 77 } };
  expect(mergeApexLocations([live], [apex])[0]).toBe(live);
  expect(mergeApexLocations([{ ...live, tracking_status: 'stale' }], [apex])[0].location.source).toBe('apex');
});

test('does not add unrelated buses or use ambiguous or invalid positions', () => {
  expect(mergeApexLocations([bus], [{ ...apex, id: 2 }])).toEqual([bus]);
  expect(mergeApexLocations([bus], [{ ...apex, status: 'ambiguous' }])).toEqual([bus]);
  expect(mergeApexLocations([bus], [{ ...apex, location: { latitude: null, longitude: 76 } }])).toEqual([bus]);
  expect(mergeApexLocations([bus], [])).toEqual([bus]);
});

const T0 = Date.parse('2026-12-10T08:00:00Z');
const liveRow = {
  bus: { id: 7 },
  trip: { id: 70, trip_type: 'drop' },
  tracking_status: 'live',
  location: { latitude: 30, longitude: 76, recorded_at: '2026-12-10T08:00:00Z', age_seconds: 0 },
};

test('withLiveAge ages driver GPS and turns it stale past the threshold', () => {
  expect(withLiveAge(liveRow, T0 + 30000, 120).location.age_seconds).toBe(30);
  const stale = withLiveAge(liveRow, T0 + 121000, 120);
  expect(stale.tracking_status).toBe('stale');
  expect(stale.location.is_fresh).toBe(false);
});

test('withLiveAge leaves Apex rows and rows without a trip untouched', () => {
  const apexRow = { ...liveRow, location: { ...liveRow.location, source: 'apex' } };
  expect(withLiveAge(apexRow, T0 + 999000, 120)).toBe(apexRow);
  const noTrip = { ...liveRow, trip: null };
  expect(withLiveAge(noTrip, T0 + 999000, 120)).toBe(noTrip);
});

test('applyLocationUpdate moves the bus and ignores older or unrelated points', () => {
  const newer = { busId: 7, tripId: 70, latitude: 31, longitude: 77, speedKmh: 25, recordedAt: '2026-12-10T08:00:10Z' };
  const moved = applyLocationUpdate(liveRow, newer);
  expect(moved.location).toMatchObject({ latitude: 31, longitude: 77, speed_kmh: 25 });
  expect(moved.trip).toBe(liveRow.trip);
  expect(applyLocationUpdate(liveRow, { ...newer, recordedAt: '2026-12-10T07:59:00Z' })).toBe(liveRow);
  expect(applyLocationUpdate(liveRow, { ...newer, busId: 8 })).toBe(liveRow);
});

test('applyLocationUpdate accepts the first point of a new trip', () => {
  const update = { busId: 7, tripId: 71, tripType: 'pickup', latitude: 31, longitude: 77, recordedAt: '2026-12-10T07:00:00Z' };
  const result = applyLocationUpdate(liveRow, update);
  expect(result.trip).toMatchObject({ id: 71, trip_type: 'pickup' });
  expect(result.location.latitude).toBe(31);
});

test('appendTrailPoint keeps time order and caps length', () => {
  const trail = [{ latitude: 30, longitude: 76, recorded_at: '2026-12-10T08:00:00Z' }];
  const next = appendTrailPoint(trail, { latitude: 30.1, longitude: 76.1, recordedAt: '2026-12-10T08:00:05Z' });
  expect(next).toHaveLength(2);
  expect(appendTrailPoint(next, { latitude: 1, longitude: 1, recordedAt: '2026-12-10T08:00:01Z' })).toBe(next);
  expect(appendTrailPoint(next, { latitude: 30.2, longitude: 76.2, recordedAt: '2026-12-10T08:00:09Z' }, 2)).toHaveLength(2);
});
