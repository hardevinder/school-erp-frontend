import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import api from '../../api';
import DemographicGenderReport from './DemographicGenderReport';
jest.mock('../../api', () => ({ get: jest.fn() }));
jest.mock('@react-pdf/renderer', () => ({ pdf: jest.fn(), Page: 'div', Text: 'span', View: 'div', Document: 'div', StyleSheet: { create: s => s } }));
jest.mock('recharts', () => {
  const React = require('react');
  const Container = ({ children }) => React.createElement('div', null, children);
  return { ResponsiveContainer: Container, BarChart: Container, Bar: Container, XAxis: () => null, YAxis: () => null, Tooltip: () => null, Legend: () => null, CartesianGrid: () => null, LabelList: () => null };
});
let container, root;
const counts = (Boys, Girls, Total = Boys + Girls) => ({ Boys, Girls, Total });
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  api.get.mockResolvedValue({ data: {
    session: { name: '2026-27' }, categories: ['SC'], religions: ['Hindu', 'Sikh'],
    matrix: [{ class_name: '1st', SC: counts(1, 1), Total: counts(1, 1) }],
    religionMatrix: [
      { class_name: '10TH', Hindu: counts(4, 3), Total: counts(4, 3) },
      { class_name: '1st', Hindu: counts(2, 1, 4), Sikh: counts(1, 1), Total: counts(3, 2, 6) },
    ],
    missingGenderStudents: [{ id: 1, class_name: '1st', name: 'Test student', admission_number: 'TEST-1' }],
  } });
});
afterEach(() => { act(() => root.unmount()); container.remove(); jest.clearAllMocks(); });
const mountReport = async (reportType) => {
  // React DOM needs act here; this helper does not use Testing Library.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => root.render(<DemographicGenderReport reportType={reportType} />));
};
test('religion report uses religion data, session context, natural class order and filtered totals', async () => {
  await mountReport('religion');
  expect(container.querySelector('h1').textContent).toBe('Religion & gender overview');
  expect(container.textContent).toContain('Session 2026-27');
  expect(container.querySelector('.cgr-stat-total strong').textContent).toBe('13');
  expect(container.querySelector('.cgr-table tbody tr td').textContent).toBe('1st');
  expect(container.textContent).toContain('Students with missing gender (1)');
  act(() => Simulate.change(container.querySelector('input[aria-label="Search classes"]'), { target: { value: '1st' } }));
  expect(container.querySelector('.cgr-stat-total strong').textContent).toBe('6');
  expect(container.querySelector('.cgr-table tfoot').textContent).toContain('Total (Matching Classes)');
  expect(container.querySelector('.cgr-table tfoot td:last-child').textContent).toBe('6');
  act(() => container.querySelector('.cgr-view button:last-child').click());
  expect(container.textContent).toContain('Religion-wise Boys vs Girls');
});
test('caste report continues to use caste data', async () => {
  await mountReport('caste');
  expect(container.querySelector('h1').textContent).toBe('Caste & gender overview');
  expect(container.querySelector('.cgr-stat-total strong').textContent).toBe('2');
  expect(container.querySelector('.cgr-categories').textContent).toContain('SC');
});
