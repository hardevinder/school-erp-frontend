// Deduplicate by identity before grouping locations. A changed address is still
// the same passenger; deduplicating by coordinates preserves their old point.
const newerAssignment = (first, second) => {
  const a = String(first || 0).replace(/^0+/, "") || "0";
  const b = String(second || 0).replace(/^0+/, "") || "0";
  return a.length !== b.length ? a.length > b.length : a > b;
};

export const currentRoutePassengers = (stops = []) => {
  const passengers = new Map();
  stops.forEach((stop, index) => {
    const key = stop.person_id == null
      ? `unknown:${index}`
      : `${stop.person_type}:${stop.person_id}`;
    const previous = passengers.get(key);
    if (!previous || newerAssignment(stop.assignment_id, previous.assignment_id)) {
      passengers.set(key, stop);
    }
  });
  return [...passengers.values()];
};
