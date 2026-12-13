import { observeApexMovement } from './apexMovementTrail';
const point = (minute, longitude = 76.7, speed = 0) => ({
  latitude: 30.7, longitude, speed,
  reportedAt: `2026-12-10 08:${String(minute).padStart(2, '0')}:00`,
});
const observe = (state, minute, longitude, speed) => observeApexMovement(state, point(minute, longitude, speed), minute * 60000);

test('draws movement, ignores drift, completes after 30 minutes and starts a new route', () => {
  let state = observe(null, 0);
  state = observe(state, 1, 76.701, 20);
  expect(state.points).toHaveLength(2);
  state = observe(state, 2, 76.702, 0);
  for (let minute = 3; minute <= 31; minute++) state = observe(state, minute, 76.70201, 0);
  expect(state.stopped).toBe(false);
  expect(state.points).toHaveLength(3);
  state = observe(state, 32, 76.702, 0);
  expect(state.stopped).toBe(true);
  state = observe(state, 33, 76.703, 15);
  expect(state.stopped).toBe(false);
  expect(state.points).toHaveLength(2);
  expect(state.points[0].longitude).toBe(76.702);
});

test('short stops remain in the same route', () => {
  let state = observe(null, 0);
  state = observe(state, 1, 76.701, 10);
  state = observe(state, 2, 76.701, 0);
  state = observe(state, 3, 76.702, 10);
  expect(state.points).toHaveLength(3);
  expect(state.id).toBe(point(0).reportedAt);
});

test('cached and out-of-order reports never confirm a stop', () => {
  const state = observe(null, 1);
  expect(observeApexMovement(state, point(1), 40 * 60000)).toBe(state);
  expect(observe(state, 0)).toBe(state);
  expect(state.stopped).toBe(false);
});

test('missing observations break the path instead of implying a route or stop', () => {
  const state = observe(observe(null, 0), 1, 76.701, 20);
  const next = observe(state, 35, 76.8, 0);
  expect(next.points).toHaveLength(1);
  expect(next.stopped).toBe(false);
  const paused = observeApexMovement(state, point(2, 76.702), 40 * 60000);
  expect(paused.points).toHaveLength(1);
});

test('rejects invalid coordinates and missing timestamps; unknown speed does not confirm a stop', () => {
  expect(observeApexMovement(undefined, { ...point(0), latitude: null })).toBeUndefined();
  expect(observeApexMovement(undefined, { ...point(0), reportedAt: null })).toBeUndefined();
  let state = observe(null, 0);
  for (let minute = 1; minute <= 35; minute++) state = observe(state, minute, 76.7, null);
  expect(state.stopped).toBe(false);
});
