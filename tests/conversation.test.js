const test = require('node:test');
const assert = require('node:assert/strict');
const { Conversation } = require('../public/js/conversation.js');
const L = require('../public/js/language.js');

const text = (r, lang) => r.msgs.map((m) => L.render(lang || 'hinglish', m)).join(' ');
const start = (said, lang) => { const c = new Conversation(); const r = c.handle(said); return { c, r, t: text(r, lang) }; };

test('happy path: speak -> read back -> confirm -> save request', () => {
  const { c, r, t } = start('Aaj Zomato se 1500 aaye, petrol 250 gaya.');
  assert.equal(c.state, 'CONFIRMATION');
  assert.equal(r.save, null, 'must not save before confirmation');
  assert.ok(r.listen, 'resumes listening after asking');
  assert.ok(t.includes('Zomato se 1500 rupaye aaye') && t.includes('petrol par 250 rupaye kharch hue') && t.includes('Kya yeh sahi hai'), t);
  const y = c.handle('Haan.');
  assert.equal(c.state, 'SAVING');
  assert.deepEqual(y.save.incomes, [{ platform: 'Zomato', amount: 1500 }]);
  assert.deepEqual(y.save.expenses, [{ category: 'Fuel', amount: 250 }]);
  c.saved();
  assert.equal(c.state, 'IDLE'); assert.equal(c.pending, null);
});

test('"haan" confirms the pending transaction, it is not parsed as a new one', () => {
  const { c } = start('Zomato se 1500 aaye');
  const y = c.handle('haan');
  assert.ok(y.save); assert.equal(y.save.incomes.length, 1);
});

test('read-back and prompts exist in all four languages', () => {
  for (const lang of ['hi', 'en', 'hinglish', 'te']) {
    const { t } = start('Zomato se 1500 aaye, petrol 250 gaya', lang);
    assert.ok(t.includes('1500') && t.includes('250'), lang + ': ' + t);
  }
});

test('missing platform: asks exactly one question, then continues', () => {
  const { c, r, t } = start('1450 aaye');
  assert.equal(c.state, 'CLARIFICATION'); assert.equal(r.msgs.length, 1);
  assert.ok(t.includes('kis platform'));
  const r2 = c.handle('Swiggy');
  assert.equal(c.state, 'CONFIRMATION');
  assert.ok(text(r2).includes('Swiggy'));
});

test('missing category: asks "kis cheez par", one question at a time', () => {
  const { c, t } = start('Rapido se 700 aaye aur 300 kharch hue');
  assert.equal(c.state, 'CLARIFICATION'); assert.equal(c.asking, 'category');
  assert.ok(t.includes('kis cheez par'));
  c.handle('petrol');
  assert.equal(c.state, 'CONFIRMATION');
  assert.equal(c.pending.expenses[0].category, 'Fuel');
});

test('both missing: platform first, then category', () => {
  const { c } = start('1450 aaye aur 300 kharch hue');
  assert.equal(c.asking, 'platform');
  c.handle('Zomato');
  assert.equal(c.asking, 'category');
  c.handle('khana');
  assert.equal(c.state, 'CONFIRMATION');
});

test('unknown after retries -> explicit Other, never blocks', () => {
  const c = new Conversation(); c.handle('1450 aaye');
  c.handle('pata nahi');                       // "don't know" -> Other straight away
  assert.equal(c.state, 'CONFIRMATION'); assert.equal(c.pending.incomes[0].platform, 'Other');
  const d = new Conversation(); d.handle('1450 aaye');
  d.handle('blah blah'); assert.equal(d.state, 'CLARIFICATION');
  d.handle('hmm hmm'); assert.equal(d.state, 'CONFIRMATION'); assert.equal(d.pending.incomes[0].platform, 'Other');
});

test('correction: "nahi" -> asks what to change -> "Petrol 350 tha" -> reads back again', () => {
  const { c } = start('Zomato se 1500 aaye, petrol 250 gaya');
  const n = c.handle('nahi');
  assert.equal(c.state, 'CORRECTION'); assert.ok(text(n).includes('change'));
  const r = c.handle('Petrol 350 tha');
  assert.equal(c.state, 'CONFIRMATION');
  assert.equal(c.pending.expenses.length, 1); assert.equal(c.pending.expenses[0].amount, 350);
  assert.ok(text(r).includes('350') && !text(r).includes('250'));
  assert.equal(r.save, null, 'a correction is not a save');
});

test('correction: "Income 1600 thi" and "Platform Swiggy tha"', () => {
  const { c } = start('Zomato se 1500 aaye');
  c.handle('nahi'); c.handle('Income 1600 thi');
  assert.equal(c.pending.incomes[0].amount, 1600); assert.equal(c.pending.incomes[0].platform, 'Zomato');
  c.handle('nahi'); c.handle('Platform Swiggy tha');
  assert.equal(c.pending.incomes[0].platform, 'Swiggy');
  assert.equal(c.pending.incomes.length, 1);
});

test('correction by a bare number ("350 tha") when only one amount exists', () => {
  const { c } = start('petrol 250 gaya');
  c.handle('nahi'); c.handle('350 tha');
  assert.equal(c.pending.expenses[0].amount, 350);
});

test('cancel discards; repeat re-reads; nothing is saved', () => {
  const { c } = start('Zomato se 1500 aaye');
  const rep = c.handle('dobara');
  assert.equal(c.state, 'CONFIRMATION'); assert.ok(text(rep).includes('1500'));
  const x = c.handle('cancel');
  assert.equal(c.state, 'IDLE'); assert.equal(c.pending, null); assert.equal(x.save, null);
});

test('implausible amount asks first ("Itna zyada?"), then still needs a yes', () => {
  const { c, t, r } = start('petrol 3000 gaya');
  assert.ok(t.includes('Itna zyada'), t); assert.equal(r.save, null);
  assert.ok(c.handle('haan').save);
});

test('negative amount is refused, nothing pending', () => {
  const { c, t } = start('petrol minus 300');
  assert.ok(t.includes('Amount sahi nahi'), t); assert.equal(c.pending, null);
});

test('SAVING ignores repeated recognition events (no duplicate transactions)', () => {
  const { c } = start('Zomato se 1500 aaye');
  assert.ok(c.handle('haan').save);
  const dup = c.handle('haan');
  assert.equal(dup.ignored, true); assert.equal(dup.save, null);
});

test('save failure goes to ERROR, keeps the pending transaction, and retry works', () => {
  const { c } = start('Zomato se 1500 aaye');
  c.handle('haan');
  const f = c.saveFailed();
  assert.equal(c.state, 'ERROR'); assert.ok(c.pending); assert.ok(text(f).includes('Save nahi'));
  assert.ok(c.handle('haan').save, 'saying yes retries the save');
});

test('report intents go to REPORTING and return to IDLE on finish()', () => {
  const c = new Conversation();
  const r = c.handle('Kitna petrol par kharch hua?');
  assert.equal(c.state, 'REPORTING'); assert.deepEqual(r.report, { intent: 'category_spend', category: 'Fuel' });
  c.finish(); assert.equal(c.state, 'IDLE');
});

test('unclear speech: first retry, second raises the manual fallback', () => {
  const c = new Conversation();
  const a = c.handle('umm blah'); assert.equal(a.fallback, false); assert.ok(text(a).includes('Samajh nahi'));
  const b = c.handle('hmm abc'); assert.equal(b.fallback, true);
});

test('manual panel feeds the same confirmation pipeline', () => {
  const c = new Conversation();
  const r = c.startManual({ incomes: [{ platform: 'Zomato', amount: 1200 }], bonuses: [], expenses: [{ category: 'Fuel', amount: 200 }], penalties: [], cancels: 0, dayOffset: 0 });
  assert.equal(c.state, 'CONFIRMATION'); assert.ok(text(r).includes('1200'));
  assert.equal(r.save, null);
});

test('language.js: every language defines every message id', () => {
  const base = Object.keys(L.T.en).sort();
  for (const l of ['hi', 'hinglish', 'te']) assert.deepEqual(Object.keys(L.T[l]).sort(), base, l);
  for (const l of Object.keys(L.T)) {
    const t = L.T[l];
    assert.ok(t.today({ inc: 1, bonus: 0, exp: 1, net: 0, diff: 5 }).length > 5);
    assert.ok(L.render(l, { id: 'saved', data: { inc: 1500, exp: 250, net: 1250, cat: 'Fuel' } }).includes('1250'));
    assert.ok(L.render(l, { id: 'category', data: { cat: 'Fuel', amt: 550 } }).includes('550'));
    assert.ok(t.best({ name: 'Zomato', net: 5, gross: 9, exp: 4, count: 2 }).includes('Zomato'));
  }
});
