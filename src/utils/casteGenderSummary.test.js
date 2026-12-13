import { sortReportClasses, summarizeClassRows } from './casteGenderSummary';

test('sorts early years and numbered classes naturally without mutating the source', () => {
  const rows = ['10TH', '1st', 'UKG', 'Nursery', 'Pre Nursery', '9TH', 'LKG'].map(class_name => ({ class_name }));
  expect(sortReportClasses(rows).map(r => r.class_name)).toEqual(['Pre Nursery', 'Nursery', 'LKG', 'UKG', '1st', '9TH', '10TH']);
  expect(rows[0].class_name).toBe('10TH');
});

test('filtered totals retain students with unspecified gender and do not include hidden classes', () => {
  const rows = [
    { class_name: '1st', SC: { Boys: 2, Girls: 1, Total: 4 }, Total: { Boys: 2, Girls: 1, Total: 4 } },
    { class_name: '2nd', SC: { Boys: 10, Girls: 5, Total: 15 }, Total: { Boys: 10, Girls: 5, Total: 15 } },
  ];
  const summary = summarizeClassRows(rows.filter(r => r.class_name === '1st'), ['SC', 'General']);
  expect(summary.Total).toEqual({ Boys: 2, Girls: 1, Total: 4 });
  expect(summary.SC.Total).toBe(4);
  expect(summary.General.Total).toBe(0);
  expect(summarizeClassRows([], ['SC']).Total.Total).toBe(0);
});
