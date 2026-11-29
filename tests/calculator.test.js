const test = require('node:test');
const assert = require('node:assert');
const C = require('../public/js/calculator.js');

const rec = (date, o) => Object.assign({ id: 'r' + Math.random(), date, incomes: [], expenses: [], bonuses: [], penalties: [], cancels: 0 }, o);

test('net take-home = earnings + bonuses - expenses', () => {
  const s = C.summarize([rec('2026-11-28', {
    incomes: [{ platform: 'Zomato', amount: 1500 }], bonuses: [{ platform: 'Zomato', amount: 100 }],
    expenses: [{ category: 'Fuel', amount: 250 }]
  })]);
  assert.strictEqual(s.earnings, 1500);
  assert.strictEqual(s.bonuses, 100);
  assert.strictEqual(s.expenses, 250);
  assert.strictEqual(s.net, 1350);
});
test('spec scenario: 1500 earned, 250 petrol -> take-home 1250', () => {
  const s = C.summarize([rec('2026-11-28', { incomes: [{ platform: 'Zomato', amount: 1500 }], expenses: [{ category: 'Fuel', amount: 250 }] })]);
  assert.strictEqual(s.net, 1250);
});
test('penalties are tracked but NOT subtracted again when already deducted from the payout', () => {
  const s = C.summarize([rec('2026-11-28', {
    incomes: [{ platform: 'Swiggy', amount: 1000 }], expenses: [{ category: 'Fuel', amount: 200 }],
    penalties: [{ amount: 50, deducted: true }, { amount: 120, deducted: true }]
  })]);
  assert.strictEqual(s.penalties, 170);
  assert.strictEqual(s.deductions, 170);
  assert.strictEqual(s.net, 800, 'net must be 1000 - 200, not 1000 - 200 - 170');
});
test('only a penalty explicitly marked deducted:false reduces take-home', () => {
  const s = C.summarize([rec('2026-11-28', {
    incomes: [{ platform: 'Swiggy', amount: 1000 }], penalties: [{ amount: 50, deducted: true }, { amount: 80, deducted: false }]
  })]);
  assert.strictEqual(s.net, 920);
});
test('expense breakdown by category', () => {
  const s = C.summarize([
    rec('2026-11-27', { expenses: [{ category: 'Fuel', amount: 200 }, { category: 'Food', amount: 80 }] }),
    rec('2026-11-28', { expenses: [{ category: 'Fuel', amount: 100 }, { category: null, amount: 30 }] })
  ]);
  assert.deepStrictEqual(s.byCategory, { Fuel: 300, Food: 80, Other: 30 });
  assert.strictEqual(s.days, 2);
});
test('allocate splits exactly and proportionally', () => {
  assert.deepStrictEqual(C.allocate(300, [1000, 500]), [200, 100]);
  const a = C.allocate(100, [1, 1, 1]);
  assert.strictEqual(a.reduce((x, y) => x + y, 0), 100);
  assert.deepStrictEqual(C.allocate(0, [5, 5]), [0, 0]);
});
test('platform comparison ranks by NET contribution, not gross earnings', () => {
  const sum = C.summarize([
    rec('2026-11-27', { incomes: [{ platform: 'Swiggy', amount: 1000 }], expenses: [{ category: 'Fuel', amount: 600 }] }),
    rec('2026-11-28', { incomes: [{ platform: 'Zomato', amount: 900 }], expenses: [{ category: 'Fuel', amount: 100 }] })
  ]);
  const rank = C.platformRanking(sum);
  const sw = sum.platforms.Swiggy, zo = sum.platforms.Zomato;
  assert.strictEqual(sw.earnings, 1000); assert.strictEqual(sw.net, 400);
  assert.strictEqual(zo.earnings, 900);  assert.strictEqual(zo.net, 800);
  assert.strictEqual(rank[0][0], 'Zomato', 'Zomato has lower gross but higher net');
});
test('expenses are shared across same-day platforms in proportion to earnings', () => {
  const sum = C.summarize([
    rec('2026-11-28', { incomes: [{ platform: 'Zomato', amount: 1500 }, { platform: 'Rapido', amount: 500 }] }),
    rec('2026-11-28', { expenses: [{ category: 'Fuel', amount: 400 }] })     // petrol logged in a separate utterance
  ]);
  assert.strictEqual(sum.platforms.Zomato.expenses, 300);
  assert.strictEqual(sum.platforms.Rapido.expenses, 100);
  assert.strictEqual(Object.values(sum.platforms).reduce((s, p) => s + p.net, 0), 2000 - 400, 'platform nets add up to total net');
});
test('expenses on a day with no earnings stay in sharedExpenses and are never guessed onto a platform', () => {
  const sum = C.summarize([rec('2026-11-28', { expenses: [{ category: 'Fuel', amount: 250 }] })]);
  assert.strictEqual(sum.sharedExpenses, 250);
  assert.deepStrictEqual(sum.platforms, {});
  assert.strictEqual(sum.net, -250);
});
test('bonus counts toward platform gross and net', () => {
  const sum = C.summarize([rec('2026-11-28', { incomes: [{ platform: 'Zomato', amount: 1000 }], bonuses: [{ platform: 'Zomato', amount: 200 }] })]);
  assert.strictEqual(sum.platforms.Zomato.net, 1200);
});
test('category ranking sorts by spend', () => {
  const sum = C.summarize([rec('2026-11-28', { expenses: [{ category: 'Food', amount: 80 }, { category: 'Fuel', amount: 300 }] })]);
  assert.deepStrictEqual(C.categoryRanking(sum), [['Fuel', 300], ['Food', 80]]);
});
test('dates: local calendar helpers', () => {
  const now = new Date(2026, 10, 28, 15, 0);
  assert.strictEqual(C.dateStr(now), '2026-11-28');
  assert.strictEqual(C.shiftDate(now, -1), '2026-11-27');
  assert.strictEqual(C.shiftDate(now, -28), '2026-10-31');
  assert.strictEqual(C.lastDates(now, 7).length, 7);
});
test('record validation rejects corrupted records', () => {
  const good = rec('2026-11-28', { incomes: [{ platform: 'Zomato', amount: 100 }] });
  assert.strictEqual(C.validRecord(good), true);
  assert.strictEqual(C.validRecord(null), false);
  assert.strictEqual(C.validRecord(Object.assign({}, good, { id: 5 })), false);
  assert.strictEqual(C.validRecord(Object.assign({}, good, { date: 'yesterday' })), false);
  assert.strictEqual(C.validRecord(Object.assign({}, good, { incomes: [{ platform: 'Zomato', amount: -5 }] })), false);
  assert.strictEqual(C.validRecord(Object.assign({}, good, { incomes: [{ platform: 'Zomato', amount: NaN }] })), false);
  assert.strictEqual(C.validRecord(Object.assign({}, good, { expenses: 'lots' })), false);
  assert.strictEqual(C.validRecord(Object.assign({}, good, { cancels: -1 })), false);
});
