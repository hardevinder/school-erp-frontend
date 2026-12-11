export const collectionToday = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export function summarizeDailyCollection(rows) {
  const modes = { Cash: 0, Online: 0, Other: 0 };
  const heads = new Map();
  let fee = 0, transport = 0, fine = 0, entries = 0;
  for (const row of rows) {
    if (String(row.status || '').trim().toLowerCase() === 'cancelled') continue;
    const amount = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
    const f = amount(row.totalFeeReceived ?? row.Fee_Recieved);
    const t = amount(row.totalVanFee ?? row.VanFee);
    const n = amount(row.totalFine ?? row.Fine_Amount);
    const mode = String(row.PaymentMode || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const group = mode === 'cash' ? 'Cash' : /^(online|hdfc|smart_hdfc|smartgateway|netbanking|net_banking)$|upi|card|bank_transfer/.test(mode) ? 'Online' : 'Other';
    modes[group] += f + t + n;
    const head = row.feeHeadingName || 'Unassigned fee head';
    if (!heads.has(head)) heads.set(head, { name: head, Cash: 0, Online: 0, Other: 0, total: 0 });
    heads.get(head)[group] += f + t + n;
    heads.get(head).total += f + t + n;
    fee += f; transport += t; fine += n; entries += 1;
  }
  return { modes, heads: [...heads.values()].sort((a, b) => b.total - a.total), fee, transport, fine, total: fee + transport + fine, entries };
}
