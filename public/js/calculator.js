/* Kamai Bol: all money maths lives here so it can be unit-tested.
 *
 * ACCOUNTING RULES
 *   Net take-home = earnings + bonuses - expenses
 *   Penalties and platform deductions are tracked separately and are NOT subtracted again by default:
 *   the payout a rider quotes is already after them, so subtracting would double-count.
 *   Only a penalty explicitly marked `deducted: false` (not yet taken out of any payout) reduces take-home.
 *   Platform comparison ranks by NET CONTRIBUTION, never by gross earnings: each day's expenses are shared
 *   across that day's platforms in proportion to what each one paid. Expenses on a day with no earnings at
 *   all stay in `sharedExpenses` instead of being guessed onto a platform.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KamaiCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const sum = (a) => (a || []).reduce((s, x) => s + (x.amount || 0), 0);
  const unpaidPenalties = (a) => (a || []).filter((x) => x.deducted === false).reduce((s, x) => s + (x.amount || 0), 0);
  const validAmount = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1e7;

  // ---- dates: local calendar days as YYYY-MM-DD ----
  function dateStr(d) {
    const x = d instanceof Date ? d : new Date(d);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  function shiftDate(now, days) {
    const d = new Date(now instanceof Date ? now.getTime() : now);
    d.setDate(d.getDate() + days);
    return dateStr(d);
  }
  const lastDates = (now, n) => Array.from({ length: n }, (_, i) => shiftDate(now, -i));

  // Largest-remainder split so the shares add up exactly to the total.
  function allocate(total, weights) {
    const wsum = weights.reduce((a, b) => a + b, 0);
    if (!wsum || !total) return weights.map(() => 0);
    const raw = weights.map((w) => (w / wsum) * total);
    const out = raw.map(Math.floor);
    let left = total - out.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return out;
  }

  // Per-platform contribution. Returns { platforms: {name: {...}}, shared }.
  function platformBreakdown(records) {
    const rows = {};
    const row = (p) => rows[p] || (rows[p] = { earnings: 0, bonuses: 0, expenses: 0, penalties: 0, net: 0 });
    const byDate = {};
    (records || []).forEach((r) => { (byDate[r.date] = byDate[r.date] || []).push(r); });
    let shared = 0;
    for (const date of Object.keys(byDate)) {
      const gross = {};
      let dayExpenses = 0;
      byDate[date].forEach((r) => {
        (r.incomes || []).forEach((i) => { const p = i.platform || 'Other'; row(p).earnings += i.amount; gross[p] = (gross[p] || 0) + i.amount; });
        (r.bonuses || []).forEach((b) => { const p = b.platform || 'Other'; row(p).bonuses += b.amount; gross[p] = (gross[p] || 0) + b.amount; });
        (r.penalties || []).forEach((x) => { if (x.platform) row(x.platform).penalties += x.amount; });
        dayExpenses += sum(r.expenses);
      });
      const names = Object.keys(gross);
      if (!names.length) { shared += dayExpenses; continue; }
      allocate(dayExpenses, names.map((n) => gross[n])).forEach((v, i) => { row(names[i]).expenses += v; });
    }
    Object.values(rows).forEach((x) => { x.net = x.earnings + x.bonuses - x.expenses; });
    return { platforms: rows, shared };
  }

  // ---- summaries ----
  function summarize(records) {
    const s = { earnings: 0, bonuses: 0, expenses: 0, penalties: 0, deductions: 0, cancels: 0, net: 0, gross: 0, byCategory: {}, platforms: {}, sharedExpenses: 0, dates: [], days: 0 };
    const dates = new Set();
    let unpaid = 0;
    for (const r of records || []) {
      dates.add(r.date);
      s.earnings += sum(r.incomes);
      s.bonuses += sum(r.bonuses);
      s.expenses += sum(r.expenses);
      s.penalties += sum(r.penalties);
      unpaid += unpaidPenalties(r.penalties);
      s.cancels += r.cancels || 0;
      (r.expenses || []).forEach((e) => { const c = e.category || 'Other'; s.byCategory[c] = (s.byCategory[c] || 0) + e.amount; });
    }
    s.deductions = s.penalties;                          // everything the platform took, tracked separately from net
    s.gross = s.earnings + s.bonuses;
    s.net = s.gross - s.expenses - unpaid;               // only penalties marked deducted:false reduce take-home
    const b = platformBreakdown(records);
    s.platforms = b.platforms; s.sharedExpenses = b.shared;
    s.dates = [...dates].sort(); s.days = s.dates.length;
    return s;
  }
  const platformRanking = (s) => Object.entries(s.platforms || {}).sort((a, b) => b[1].net - a[1].net);
  const categoryRanking = (s) => Object.entries(s.byCategory || {}).sort((a, b) => b[1] - a[1]);

  // ---- validation: corrupted local records are skipped, never summed ----
  function validList(list) { return Array.isArray(list) && list.every((x) => x && validAmount(x.amount)); }
  function validRecord(r) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) return false;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return false;
    if (!validList(r.incomes) || !validList(r.expenses)) return false;
    for (const k of ['bonuses', 'penalties']) if (r[k] != null && !validList(r[k])) return false;
    if (r.cancels != null && !(Number.isInteger(r.cancels) && r.cancels >= 0)) return false;
    return true;
  }

  return { sum, validAmount, validRecord, dateStr, shiftDate, lastDates, allocate, platformBreakdown, summarize, platformRanking, categoryRanking };
});
