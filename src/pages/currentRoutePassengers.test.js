import { currentRoutePassengers } from "./currentRoutePassengers";
test("three students with old and new addresses produce three current stops", () => {
  const old = [1, 2, 3].map(id => ({ person_type: "student", person_id: id, assignment_id: id, latitude: 27, longitude: 78 }));
  const updated = old.map(stop => ({ ...stop, assignment_id: stop.assignment_id + 10, latitude: 30, longitude: 76 }));
  const result = currentRoutePassengers([...updated, ...old]);
  expect(result).toEqual(updated);
});
test("different students at one address and employee identities remain separate", () => {
  const stops = [
    { person_type: "student", person_id: 1, assignment_id: 2 },
    { person_type: "student", person_id: 2, assignment_id: 3 },
    { person_type: "employee", person_id: 1, assignment_id: 1 },
  ];
  expect(currentRoutePassengers(stops)).toEqual(stops);
});
test("repeated copies of an assignment do not inflate passenger counts", () => {
  const stop = { person_type: "student", person_id: 1, assignment_id: "9007199254740993" };
  expect(currentRoutePassengers([stop, stop])).toEqual([stop]);
});
