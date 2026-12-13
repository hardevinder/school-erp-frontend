import { summarizeDailyCollection } from './dailyCollection';

test('reconciles payment modes and heads including transport and fines, excluding concessions and cancellations', () => {
  const result = summarizeDailyCollection([
    { feeHeadingName: 'Tuition', PaymentMode: ' Cash ', totalFeeReceived: '100', totalVanFee: '20', totalFine: '5', totalConcession: 50 },
    { feeHeadingName: 'Tuition', PaymentMode: 'UPI', totalFeeReceived: 70 },
    { feeHeadingName: 'Annual', PaymentMode: 'Cheque', totalFeeReceived: 30 },
    { feeHeadingName: 'Annual', PaymentMode: 'Cash', totalFeeReceived: 900, status: 'cancelled' },
  ]);
  expect(result.total).toBe(225);
  expect(result.modes).toEqual({ Cash: 125, Online: 70, Other: 30 });
  expect(result.heads[0]).toEqual({ name: 'Tuition', Cash: 125, Online: 70, Other: 0, total: 195 });
  expect(result.heads.reduce((sum, h) => sum + h.total, 0)).toBe(result.total);
  expect(result.entries).toBe(3);
});

test('keeps unknown modes separate and supports fallback fields and missing heads', () => {
  const result = summarizeDailyCollection([{ PaymentMode: null, Fee_Recieved: '10', VanFee: '2', Fine_Amount: '1' }]);
  expect(result.modes.Other).toBe(13);
  expect(result.heads[0].name).toBe('Unassigned fee head');
  expect(summarizeDailyCollection([]).total).toBe(0);
});
