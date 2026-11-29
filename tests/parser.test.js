const test = require('node:test');
const assert = require('node:assert');
const P = require('../public/js/parser.js');

const inc = (r) => r.incomes.map((i) => [i.platform, i.amount]);
const exp = (r) => r.expenses.map((e) => [e.category, e.amount]);
const bon = (r) => r.bonuses.map((b) => [b.platform, b.amount]);

test('spec example 1: "Zomato se 1500 aaye."', () => {
  const r = P.parse('Zomato se 1500 aaye.');
  assert.deepStrictEqual(inc(r), [['Zomato', 1500]]);
  assert.strictEqual(r.expenses.length, 0);
  assert.strictEqual(r.type, 'income');
});
test('spec example 2: "Petrol mein 300 kharch hue."', () => {
  const r = P.parse('Petrol mein 300 kharch hue.');
  assert.deepStrictEqual(exp(r), [['Fuel', 300]]);
  assert.strictEqual(r.incomes.length, 0);
  assert.strictEqual(r.type, 'expense');
});
test('spec example 3: income and expense in one sentence', () => {
  const r = P.parse('Aaj Swiggy se 1800 kamaye aur 250 petrol laga.');
  assert.deepStrictEqual(inc(r), [['Swiggy', 1800]]);
  assert.deepStrictEqual(exp(r), [['Fuel', 250]]);
  assert.strictEqual(r.type, 'mixed');
});
test('spec example 4: "100 rupaye bonus mila."', () => {
  const r = P.parse('100 rupaye bonus mila.');
  assert.deepStrictEqual(bon(r), [[null, 100]]);
  assert.strictEqual(r.incomes.length, 0, 'bonus must not be double-counted as income');
});
test('spec example 5: "Rapido se 700 aaye aur 100 khana khaya."', () => {
  const r = P.parse('Rapido se 700 aaye aur 100 khana khaya.');
  assert.deepStrictEqual(inc(r), [['Rapido', 700]]);
  assert.deepStrictEqual(exp(r), [['Food', 100]]);
});
test('spec example 6: "Aaj 200 rupees parking mein gaye."', () => {
  const r = P.parse('Aaj 200 rupees parking mein gaye.');
  assert.deepStrictEqual(exp(r), [['Parking', 200]]);
  assert.strictEqual(r.incomes.length, 0);
});
test('definition-of-done sentence', () => {
  const r = P.parse('Aaj Zomato se 1500 aaye, petrol 250 gaya.');
  assert.deepStrictEqual(inc(r), [['Zomato', 1500]]);
  assert.deepStrictEqual(exp(r), [['Fuel', 250]]);
});
test('Devanagari as Chrome hi-IN returns it', () => {
  const r = P.parse('आज ज़ोमैटो से 1500 आए पेट्रोल 250 गया');
  assert.deepStrictEqual(inc(r), [['Zomato', 1500]]);
  assert.deepStrictEqual(exp(r), [['Fuel', 250]]);
});
test('multiple transactions in one sentence (two platforms + two expenses + bonus)', () => {
  const r = P.parse('Swiggy se 900 aaye, Rapido se 450 aaye, petrol 200, khana 80, 100 bonus mila');
  assert.deepStrictEqual(inc(r), [['Swiggy', 900], ['Rapido', 450]]);
  assert.deepStrictEqual(exp(r), [['Fuel', 200], ['Food', 80]]);
  assert.strictEqual(r.bonuses[0].amount, 100);
});
test('numbers are not double-counted', () => {
  const r = P.parse('Zomato se 1500 aaye petrol 250 gaya');
  const all = [...r.incomes, ...r.expenses, ...r.bonuses].map((x) => x.amount).sort();
  assert.deepStrictEqual(all, [1500, 250].sort());
  assert.deepStrictEqual(r.unassigned, []);
});
test('Hindi number words', () => {
  assert.deepStrictEqual(inc(P.parse('ek hazaar chaar sau pachaas Zomato se aaye')), [['Zomato', 1450]]);
  assert.deepStrictEqual(inc(P.parse('dedh hazaar Swiggy')), [['Swiggy', 1500]]);
  assert.deepStrictEqual(exp(P.parse('petrol paanch sau')), [['Fuel', 500]]);
  assert.deepStrictEqual(exp(P.parse('पेट्रोल तीन सौ')), [['Fuel', 300]]);
  assert.deepStrictEqual(exp(P.parse('petrol do sau pachas')), [['Fuel', 250]]);
});
test('English number words', () => {
  assert.deepStrictEqual(exp(P.parse('petrol fifteen hundred')), [['Fuel', 1500]]);
  assert.deepStrictEqual(exp(P.parse('repair twenty five')), [['Repairs', 25]]);
});
test('Telugu: digits and basic number words', () => {
  const r = P.parse('జొమాటో నుండి 1200 వచ్చాయి పెట్రోల్ 300 ఖర్చు');
  assert.deepStrictEqual(inc(r), [['Zomato', 1200]]);
  assert.deepStrictEqual(exp(r), [['Fuel', 300]]);
  assert.deepStrictEqual(exp(P.parse('పెట్రోల్ మూడు వందలు')), [['Fuel', 300]]);
});
test('Hinglish thousands separator and rupee sign', () => {
  assert.deepStrictEqual(inc(P.parse('Zomato se ₹1,450 aaye')), [['Zomato', 1450]]);
});
test('platform recognition: all supported platforms', () => {
  for (const [say, name] of [['Swiggy', 'Swiggy'], ['Zomato', 'Zomato'], ['Rapido', 'Rapido'], ['Porter', 'Porter'], ['Uber', 'Uber']]) {
    assert.deepStrictEqual(inc(P.parse(say + ' se 500 aaye')), [[name, 500]], name);
  }
});
test('expense category recognition', () => {
  const cases = [['petrol', 'Fuel'], ['khana', 'Food'], ['service', 'Maintenance'], ['recharge', 'Recharge'],
    ['parking', 'Parking'], ['emi', 'EMI'], ['puncture', 'Repairs'], ['repair', 'Repairs'], ['diesel', 'Fuel']];
  for (const [w, c] of cases) assert.deepStrictEqual(exp(P.parse(w + ' 100 gaya')), [[c, 100]], w);
});
test('missing platform: income has platform null (app asks)', () => {
  assert.deepStrictEqual(inc(P.parse('1450 aaye')), [[null, 1450]]);
});
test('missing category: expense has category null (app asks)', () => {
  assert.deepStrictEqual(exp(P.parse('250 kharch hue')), [[null, 250]]);
});
test('penalty and platform deduction are tracked (separately from income/expense)', () => {
  const r = P.parse('Zomato penalty 50 laga, commission 120 kata, 1200 aaye');
  assert.deepStrictEqual(r.penalties.map((x) => x.amount).sort((a, b) => a - b), [50, 120]);
  assert.ok(r.penalties.every((x) => x.deducted === true), 'quoted payouts are already net of penalties');
  assert.deepStrictEqual(inc(r), [['Zomato', 1200]]);
  assert.strictEqual(r.expenses.length, 0);
});
test('cancelled orders count; bare "cancel" is a command', () => {
  assert.strictEqual(P.parse('ek order cancel hua').cancels, 1);
  assert.strictEqual(P.parse('do order cancel hue').cancels, 2);
  const c = P.parse('cancel');
  assert.strictEqual(c.cancelCmd, true);
  assert.strictEqual(c.hasEntities, false);
});
test('transaction date: kal = 1 day back, parso = 2, default today', () => {
  assert.strictEqual(P.parse('kal Zomato se 1000 aaye').dayOffset, 1);
  assert.strictEqual(P.parse('parso Zomato se 1000 aaye').dayOffset, 2);
  assert.strictEqual(P.parse('Zomato se 1000 aaye').dayOffset, 0);
});
test('invalid amounts: negative, zero, absurdly large', () => {
  assert.strictEqual(P.parse('petrol -300 gaya').invalid, 'negative');
  assert.strictEqual(P.parse('minus 300 petrol').invalid, 'negative');
  assert.strictEqual(P.parse('Zomato se 0 aaye').invalid, 'zero');
  assert.strictEqual(P.parse('Zomato se 99999999 aaye').invalid, 'huge');
  assert.strictEqual(P.parse('Zomato se 1500 aaye').invalid, null, 'falsy when fine');
});
test('adjacent plain numbers are not merged into one amount', () => {
  const r = P.parse('1450 300');
  assert.deepStrictEqual(r.unassigned, [1450, 300]);
  assert.strictEqual(r.hasEntities, false);
});
test('noise / gibberish yields nothing', () => {
  const r = P.parse('umm abc hello there');
  assert.strictEqual(r.hasEntities, false);
  assert.strictEqual(r.intent, null);
  assert.strictEqual(r.yesno, null);
});
test('yes / no / repeat / cancel', () => {
  assert.strictEqual(P.parse('haan').yesno, 'yes');
  assert.strictEqual(P.parse('हाँ सही').yesno, 'yes');
  assert.strictEqual(P.parse('yes correct').yesno, 'yes');
  assert.strictEqual(P.parse('nahi').yesno, 'no');
  assert.strictEqual(P.parse('sahi nahi hai').yesno, 'no');
  assert.strictEqual(P.parse('नहीं').yesno, 'no');
  assert.strictEqual(P.parse('dobara bolo').command, 'repeat');
  assert.strictEqual(P.parse('repeat').command, 'repeat');
  assert.strictEqual(P.parse('cancel').command, 'cancel');
  assert.strictEqual(P.parse('రద్దు').command, 'cancel');
  assert.strictEqual(P.parse('Which platform earned me more?').command, null, '"more" is not a repeat request');
});
test('correction phrases from the spec', () => {
  const a = P.parse('Petrol 350 tha.');
  assert.deepStrictEqual(exp(a), [['Fuel', 350]]);
  assert.strictEqual(a.incomes.length, 0);
  const b = P.parse('Income 1600 thi.');
  assert.deepStrictEqual(inc(b), [[null, 1600]]);
  const c = P.parse('Platform Swiggy tha.');
  assert.deepStrictEqual(c.platforms, ['Swiggy']);
  assert.strictEqual(c.hasEntities, false);
});
test('report queries from the spec', () => {
  const q = (s) => { const r = P.parse(s); return [r.intent, r.category]; };
  assert.deepStrictEqual(q('Aaj ka hisaab batao.'), ['summary_today', null]);
  assert.deepStrictEqual(q('How much did I earn today?'), ['summary_today', null]);
  assert.deepStrictEqual(q('Is hafte kitna bacha?'), ['summary_week', null]);
  assert.deepStrictEqual(q('Kitna petrol par kharch hua?'), ['category_spend', 'Fuel']);
  assert.deepStrictEqual(q('Which platform earned me more?'), ['best_platform', null]);
  assert.deepStrictEqual(q('Show my monthly report.'), ['statement', null]);
  assert.deepStrictEqual(q('income proof banao'), ['statement', null]);
  assert.deepStrictEqual(q('kaunsa platform zyada deta hai'), ['best_platform', null]);
  assert.deepStrictEqual(q('इस हफ्ते कितना बचा'), ['summary_week', null]);
  assert.deepStrictEqual(q('आज का हिसाब'), ['summary_today', null]);
  assert.strictEqual(q('kal ka hisaab')[0], null, 'yesterday report is not offered; never answered with today\'s numbers');
});
