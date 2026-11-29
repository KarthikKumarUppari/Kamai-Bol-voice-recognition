/* Kamai Bol: answers to spoken questions, built from the rider's SAVED records (never hardcoded).
 * answer() returns { msg: {id, data}, view?, statement? }: language.js turns msg into words;
 * app.js opens the printable statement when view === 'statement'.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calculator.js'));
  else root.KamaiReports = factory(root.KamaiCalc);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const STATEMENT_LABEL = 'Self-declared income statement – based on user-entered records. Not independently verified.';

  const dateStr = (offset, now) => C.shiftDate(now == null ? Date.now() : now, -(offset || 0));   // offset 1 = yesterday
  const lastDates = (n, now) => C.lastDates(now == null ? Date.now() : now, n);
  const within = (records, dates) => { const set = new Set(dates); return (records || []).filter((r) => set.has(r.date)); };

  function dailyRows(records, dates) {
    return dates.slice().sort().map((d) => {
      const s = C.summarize(within(records, [d]));
      return { date: d, earnings: s.earnings, bonuses: s.bonuses, expenses: s.expenses, net: s.net, cancels: s.cancels };
    }).filter((r) => r.earnings || r.bonuses || r.expenses || r.cancels);
  }

  // 30-day statement. Sample data is NEVER included: only the rider's own records.
  function statementModel(records, now) {
    const own = (records || []).filter((r) => !r.sample);
    const dates = lastDates(30, now);
    const recs = within(own, dates);
    return {
      label: STATEMENT_LABEL, from: dates[dates.length - 1], to: dates[0],
      generatedAt: new Date(now == null ? Date.now() : now).toISOString(),
      sum: C.summarize(recs), daily: dailyRows(recs, dates), empty: recs.length === 0
    };
  }

  function answer(intent, records, now, opts) {
    now = now == null ? Date.now() : now;
    const g = (s) => s.earnings + s.bonuses;
    if (intent === 'summary_today') {
      const t = C.summarize(within(records, [dateStr(0, now)]));
      if (!t.days) return { msg: { id: 'noDataToday' } };
      const y = C.summarize(within(records, [dateStr(1, now)]));
      return { msg: { id: 'today', data: { inc: g(t), bonus: t.bonuses, exp: t.expenses, net: t.net, diff: y.days ? t.net - y.net : null } } };
    }
    if (intent === 'summary_week') {
      const w = C.summarize(within(records, lastDates(7, now)));
      return w.days ? { msg: { id: 'week', data: { days: w.days, inc: g(w), exp: w.expenses, net: w.net } } } : { msg: { id: 'noData' } };
    }
    if (intent === 'category_spend') {
      const w = C.summarize(within(records, lastDates(7, now)));
      const cat = opts && opts.category;
      if (!cat) return { msg: { id: 'week', data: { days: w.days, inc: g(w), exp: w.expenses, net: w.net } } };
      return w.days ? { msg: { id: 'category', data: { cat, amt: w.byCategory[cat] || 0 } } } : { msg: { id: 'noData' } };
    }
    if (intent === 'best_platform') {
      const w = C.summarize(within(records, lastDates(7, now)));
      const rank = C.platformRanking(w).filter(([, p]) => p.earnings + p.bonuses > 0);
      if (!rank.length) return { msg: { id: 'noData' } };
      const [name, p] = rank[0];                       // ranked by NET contribution, never gross alone
      return { msg: { id: 'best', data: { name, net: p.net, gross: p.earnings + p.bonuses, exp: p.expenses, count: rank.length } } };
    }
    if (intent === 'statement') {
      const st = statementModel(records, now);
      if (st.empty) return { msg: { id: 'noData' } };
      return { view: 'statement', statement: st, msg: { id: 'statement', data: { days: st.sum.days, inc: st.sum.earnings, bonus: st.sum.bonuses, exp: st.sum.expenses, net: st.sum.net } } };
    }
    return { msg: { id: 'notUnderstood' } };
  }

  // ---- export (every cell quoted so spreadsheets keep text intact) ----
  const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  function toCSV(records) {
    const rows = [['date', 'type', 'platform', 'category', 'amount', 'source']];
    (records || []).slice().sort((a, b) => (a.date + String(a.ts || 0).padStart(15, '0')).localeCompare(b.date + String(b.ts || 0).padStart(15, '0'))).forEach((r) => {
      const src = r.sample ? 'sample' : 'user';
      (r.incomes || []).forEach((x) => rows.push([r.date, 'income', x.platform || 'Other', '', x.amount, src]));
      (r.bonuses || []).forEach((x) => rows.push([r.date, 'bonus', x.platform || 'Other', '', x.amount, src]));
      (r.expenses || []).forEach((x) => rows.push([r.date, 'expense', '', x.category || 'Other', x.amount, src]));
      (r.penalties || []).forEach((x) => rows.push([r.date, 'penalty', x.platform || '', '', x.amount, src]));
      if (r.cancels) rows.push([r.date, 'cancelled_orders', '', '', r.cancels, src]);
    });
    return rows.map((r) => r.map(q).join(',')).join('\n');
  }

  return { STATEMENT_LABEL, dateStr, lastDates, within, statementModel, answer, toCSV };
});
