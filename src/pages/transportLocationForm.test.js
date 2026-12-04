import { updateTransportLocationField } from "./transportLocationForm";
const original = { pickupAddress: "Old pickup", pickupLatitude: 30, pickupLongitude: 76, dropAddress: "Old drop", dropLatitude: 31, dropLongitude: 77 };
test("typing a new address clears its old point without changing the other trip", () => {
  const next = updateTransportLocationField(original, "pickupAddress", "New pickup", false);
  expect(next.pickupLatitude).toBeNull();
  expect(next.pickupLongitude).toBeNull();
  expect(next.dropLatitude).toBe(31);
  expect(original.pickupLatitude).toBe(30);
});
test("same-as-pickup clears both points and copies newly entered coordinates", () => {
  const next = updateTransportLocationField(original, "pickupAddress", "New pickup", true);
  expect(next.dropAddress).toBe("New pickup");
  expect(next.dropLatitude).toBeNull();
  expect(next.dropLongitude).toBeNull();
  const located = updateTransportLocationField(next, "pickupLatitude", 32, true);
  expect(located.dropLatitude).toBe(32);
});
test("drop edits clear only the drop point", () => {
  const next = updateTransportLocationField(original, "dropAddress", "New drop", false);
  expect(next.dropLatitude).toBeNull();
  expect(next.dropLongitude).toBeNull();
  expect(next.pickupLatitude).toBe(30);
});
test("unchanged address and unrelated fields preserve coordinates", () => {
  expect(updateTransportLocationField(original, "pickupAddress", original.pickupAddress, false)).toEqual(original);
  expect(updateTransportLocationField(original, "pickupStop", "Gate", false).pickupLatitude).toBe(30);
});
