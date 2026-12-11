/* eslint-disable testing-library/no-unnecessary-act, testing-library/no-node-access */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import api from "../api";
import useTransportSections from "./useTransportSections";
import TransportExpenseOverview from "./TransportExpenseOverview";
jest.mock("../api", () => ({ get: jest.fn(), put: jest.fn() }));
let container;
let root;
let preferences;
function Harness() { preferences = useTransportSections(); return <div>{preferences.collapsed.join(",")}</div>; }
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
test("loads saved sections and saves expenses-only layout to the current user endpoint", async () => {
  api.get.mockResolvedValue({ data: { layout: { cards: { sections: { hidden: ["fees"] } } } } });
  api.put.mockResolvedValue({ data: {} });
  await act(async () => root.render(<Harness />));
  expect(preferences.collapsed).toEqual(["fees"]);
  await act(async () => preferences.expensesOnly());
  expect(preferences.collapsed).toContain("shortcuts");
  expect(preferences.collapsed).not.toContain("expenses");
  expect(api.put).toHaveBeenCalledWith("/dashboard-layouts/me", expect.objectContaining({
    dashboard_key: "transport", layout: expect.objectContaining({ cards: { sections: { hidden: preferences.collapsed } } }),
  }));
  await act(async () => preferences.expandAll());
  expect(preferences.collapsed).toEqual([]);
});
test("failed persistence restores previous sections and displays an error", async () => {
  api.get.mockResolvedValue({ data: { layout: null } });
  api.put.mockRejectedValue(new Error("offline"));
  await act(async () => root.render(<Harness />));
  await act(async () => preferences.toggle("fees"));
  expect(preferences.collapsed).toEqual([]);
  expect(preferences.error).toMatch(/Could not save/);
});
test("expense graph requests approved active totals and renders category amounts", async () => {
  api.get.mockResolvedValue({ data: { total: 2500, byCategory: [{ category: "fuel", total: 2500 }] } });
  await act(async () => root.render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TransportExpenseOverview autoRefresh={false} refreshKey={0} /></MemoryRouter>));
  expect(api.get).toHaveBeenCalledWith("/transport-expenses/summary", { params: expect.objectContaining({ status: "active", approval_status: "approved", date_from: expect.stringMatching(/^\d{4}-\d{2}-01$/) }) });
  expect(container.textContent).toContain("Fuel");
  expect(container.textContent).toContain("2,500");
  expect(container.querySelector('a[href="/transport-expenses"]')).not.toBeNull();
});
