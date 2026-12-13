export function sortReportClasses(rows) {
  const rank = (name) => {
    const key = String(name || '').toLowerCase().replace(/[\s_-]/g, '');
    const early = { prenursery: -4, nursery: -3, lkg: -2, ukg: -1 };
    if (key in early) return early[key];
    const grade = key.match(/^(?:class)?(\d+)/);
    return grade ? Number(grade[1]) : 100;
  };
  return [...rows].sort((a, b) => rank(a.class_name) - rank(b.class_name) || String(a.class_name).localeCompare(String(b.class_name), undefined, { numeric: true }));
}

export function summarizeClassRows(rows, categories) {
  return Object.fromEntries([...categories, 'Total'].map(key => [key,
    rows.reduce((sum, row) => ({
      Boys: sum.Boys + Number(row[key]?.Boys || 0),
      Girls: sum.Girls + Number(row[key]?.Girls || 0),
      Total: sum.Total + Number(row[key]?.Total || 0),
    }), { Boys: 0, Girls: 0, Total: 0 }),
  ]));
}
