import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import api from '../../api';
import DailyCollection from './DailyCollection';
jest.mock('../../api', () => ({ get: jest.fn() }));
let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div'); document.body.appendChild(container);
  root = createRoot(container); api.get.mockReset();
});
afterEach(() => { act(() => root.unmount()); container.remove(); });
const render = async (sessionId = 1) => {
  // React DOM rendering needs act to flush effects; this is not Testing Library.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => root.render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><DailyCollection sessionId={sessionId} autoRefresh={false} /></MemoryRouter>));
};
test('loads the selected session, renders the actual breakdown and aborts on session change', async () => {
  api.get.mockResolvedValue({ data: [{ PaymentMode: 'Cash', feeHeadingName: 'Tuition', totalFeeReceived: 120 }] });
  await render();
  const first = api.get.mock.calls[0][1];
  expect(first.params.session_id).toBe(1);
  expect(first.params.dateType).toBe('recorded');
  expect(first.params.startDate).toBe(first.params.endDate);
  expect(container.textContent).toContain('₹120');
  expect(container.textContent).toContain('Tuition');
  await render(2);
  expect(first.signal.aborted).toBe(true);
  expect(api.get.mock.calls[1][1].params.session_id).toBe(2);
});
test('failed loading does not show a false empty or zero collection', async () => {
  api.get.mockRejectedValue(new Error('offline'));
  await render();
  expect(container.textContent).toContain('Could not refresh collections');
  expect(container.textContent).not.toContain('₹0');
  expect(container.textContent).not.toContain('No collections for this day');
});
test('successful empty response shows an explicit empty day', async () => {
  api.get.mockResolvedValue({ data: [] });
  await render();
  expect(container.textContent).toContain('No collections for this day');
  expect(container.textContent).toContain('₹0');
});

test('switching to transaction date requests that basis and explains backdated receipts', async () => {
  api.get.mockResolvedValue({ data: [] });
  await render();
  const select = container.querySelector('#collection-date-basis');
  await act(async () => {
    select.value = 'transaction';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(api.get.mock.calls[1][1].params.dateType).toBe('transaction');
  expect(container.textContent).toContain('regardless of when they were entered');
});
