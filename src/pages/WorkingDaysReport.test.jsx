/* eslint-disable testing-library/no-unnecessary-act, testing-library/no-render-in-setup */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import WorkingDaysReport from './WorkingDaysReport';
import api from '../api';
import ExcelJS from 'exceljs';

jest.mock('../api', () => ({ __esModule: true, default: { get: jest.fn() } }));
let container, root;
const totals = { calendar_days: 2, working_days: 1, non_working_days: 1, weekly_off_days: 0, holiday_days: 1, preparatory_off_days: 0, review_days: 0 };
const report = {
  start: '2026-10-12', end: '2026-10-13', class_count: 1, section_count: 1, totals,
  rows: [{ class_id: 1, section_id: 1, class_name: 'Class One', section_name: 'A', total_students: 2, ...totals,
    months: [{ month: '2026-10', ...totals }], days: [
      { date: '2026-10-12', weekday: 'Mon', is_working_day: false, code: 'H', description: 'Festival', marked_students: 2, notes: [], events: [{ source: 'Attendance holiday', reason: 'Festival', students: 2, original_creator: { name: 'Teacher One', current_roles: ['Teacher'] } }] },
      { date: '2026-10-13', weekday: 'Tue', is_working_day: true, code: null, marked_students: 0, notes: [], events: [] },
    ],
  }],
};
const button = text => [...container.querySelectorAll('button')].find(b => b.textContent === text);
const click = async el => { await act(async () => Simulate.click(el)); };
const change = async (el, value) => { await act(async () => Simulate.change(el, { target: { value } })); };
beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  api.get.mockImplementation(async url => ({ data: url === '/attendance/monthly-register/scope' ? { restricted: true, assignments: [{ classId: 1, sectionId: 1 }] } : url === '/classes' ? [{ id: 1, class_name: 'Class One' }, { id: 2, class_name: 'Class Two' }] : url === '/sessions' ? [{ id: 3, name: '2026-27', is_active: true }] : report }));
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  await act(async () => root.render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><WorkingDaysReport /></MemoryRouter>));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); jest.clearAllMocks(); jest.restoreAllMocks(); });

test('teacher class filter exposes assigned classes only; overall request retains session', async () => {
  expect(container.querySelector('#wd-class').textContent).toContain('Class One');
  expect(container.querySelector('#wd-class').textContent).not.toContain('Class Two');
  await change(container.querySelector('#wd-month'), '');
  expect(container.querySelector('#wd-year').disabled).toBe(true);
  await click(button('View Report'));
  expect(api.get).toHaveBeenLastCalledWith('/attendance/working-days', { params: expect.objectContaining({ month: '', session_id: '3' }) });
});

test('non-working drill-down displays source and original creator, with all-day toggle', async () => {
  await click(button('View Report'));
  expect(container.textContent).toContain('Attendance holiday');
  expect(container.textContent).toContain('Teacher One (Teacher)');
  expect(container.textContent).toContain('Festival');
  expect(container.textContent).not.toContain('Default working-day rule');
  const filter = [...container.querySelectorAll('select')].find(s => s.value === 'non-working');
  await change(filter, 'all');
  expect(container.textContent).toContain('Default working-day rule');
});

test('failed reload clears stale report and shows server error', async () => {
  await click(button('View Report'));
  expect(container.textContent).toContain('Festival');
  api.get.mockRejectedValueOnce({ response: { data: { message: 'Access changed' } } });
  await click(button('View Report'));
  expect(container.textContent).not.toContain('Festival');
  expect(container.querySelector('[role="alert"]').textContent).toBe('Access changed');
});

test('Excel export includes summary, monthly totals, daily reasons and original creators', async () => {
  await click(button('View Report'));
  const Workbook = ExcelJS.Workbook;
  let exported;
  jest.spyOn(ExcelJS, 'Workbook').mockImplementation(() => { exported = new Workbook(); return exported; });
  URL.createObjectURL = jest.fn(() => 'blob:working-days');
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await click(button('Export complete Excel report'));
  expect(exported.worksheets.map(sheet => sheet.name)).toEqual(['Summary', 'Monthly totals', 'Daily details']);
  expect(exported.getWorksheet('Summary').getRow(5).values).toContain('Class One');
  expect(exported.getWorksheet('Monthly totals').getRow(2).values).toContain('2026-10');
  const holiday = exported.getWorksheet('Daily details').getRow(2).values;
  expect(holiday).toContain('Festival');
  expect(holiday.join(' ')).toContain('original creator: Teacher One (Teacher)');
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
});
