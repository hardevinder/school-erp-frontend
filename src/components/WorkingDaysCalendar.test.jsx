/* eslint-disable testing-library/no-unnecessary-act, testing-library/no-render-in-setup */
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import WorkingDaysCalendar from './WorkingDaysCalendar';

let root, container;
const day = (date, values = {}) => ({ date, weekday: 'Tue', code: null, is_working_day: true, marked_students: 0, description: null, notes: [], events: [], ...values });
const row = {
  class_id: 1, section_id: 1, class_name: 'Class One', section_name: 'A', total_students: 2,
  months: ['2028-02', '2028-03'].map(month => ({ month, working_days: 1, non_working_days: 1, holiday_days: 1 })),
  days: [day('2028-02-29', { code: 'H', description: 'Festival', is_working_day: false, events: [{ source: 'Holiday Management', reason: 'Festival', students: null, original_creator: { name: 'Coordinator One', current_roles: ['Coordinator'] } }], notes: ['Attendance exists on a non-working day.'] }), day('2028-03-01')],
};
function Calendar() { const [month, setMonth] = useState(''); return <WorkingDaysCalendar row={row} month={month} onMonthChange={setMonth} />; }
const click = async el => { await act(async () => Simulate.click(el)); };
beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  await act(async () => root.render(<Calendar />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

test('leap month aligns dates with weekdays and disables dates outside report period', () => {
  const grid = container.querySelector('.wd-calendar-grid');
  // February 2028 starts on Tuesday: Sunday and Monday are padding.
  expect(grid.children[7].className).toBe('wd-calendar-blank');
  expect(grid.children[8].className).toBe('wd-calendar-blank');
  expect(grid.children[9].getAttribute('aria-label')).toContain('2028-02-01');
  expect(container.querySelector('[aria-label^="2028-02-01"]').disabled).toBe(true);
  expect(container.querySelector('[aria-label^="2028-02-29"]').disabled).toBe(false);
  expect(container.querySelector('[aria-label^="2028-02-30"]')).toBeNull();
});

test('clicking holiday exposes its reason, original creator and review note', async () => {
  const date = container.querySelector('[aria-label^="2028-02-29"]');
  expect(date.textContent).toContain('Festival');
  expect(date.getAttribute('aria-label')).toContain('needs review');
  await click(date);
  const detail = container.querySelector('.wd-calendar-detail');
  expect(detail.textContent).toContain('Holiday Management');
  expect(detail.textContent).toContain('Original creator: Coordinator One (Coordinator)');
  expect(detail.textContent).toContain('Attendance exists on a non-working day.');
  expect(date.getAttribute('aria-pressed')).toBe('true');
});

test('month navigation stays within report months and clears stale selected-day details', async () => {
  expect(container.querySelector('[aria-label="Previous calendar month"]').disabled).toBe(true);
  await click(container.querySelector('[aria-label^="2028-02-29"]'));
  await click(container.querySelector('[aria-label="Next calendar month"]'));
  expect(container.querySelector('[aria-label="Calendar month"]').value).toBe('2028-03');
  expect(container.querySelector('[aria-label="Next calendar month"]').disabled).toBe(true);
  expect(container.querySelector('.wd-calendar-detail').textContent).not.toContain('Coordinator One');
  await click(container.querySelector('[aria-label^="2028-03-01"]'));
  expect(container.querySelector('.wd-calendar-detail').textContent).toContain('Default working-day rule.');
  await click(container.querySelector('[aria-label="Previous calendar month"]'));
  expect(container.querySelector('[aria-label="Calendar month"]').value).toBe('2028-02');
});
