/* Kamai Bol: conversation state machine. Pure logic, no DOM, no speech, no storage.
 *
 * States: IDLE, LISTENING, PROCESSING, CLARIFICATION, CONFIRMATION, CORRECTION, SAVING, REPORTING, ERROR
 * (LISTENING and PROCESSING are tracked by the app around the microphone; this class owns the rest.)
 *
 * handle(text) returns { msgs, listen, save, report, fallback, ignored }:
 *   msgs     [{id, data}] to speak (language.js turns them into text)
 *   listen   true if the app should start listening again after speaking
 *   save     draft transaction to persist; the app MUST call saved() or saveFailed() afterwards
 *   report   {intent, category} for the app to answer from saved records; then call finish()
 *   fallback true after repeated failures in IDLE: show the manual number panel
 * A transaction is only ever saved after an explicit spoken or tapped "yes".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parser.js'));
  else root.KamaiConversation = factory(root.KamaiParser);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const OTHER = new Set(['other', 'others', 'anya', 'dusra', 'koi', 'pata', 'malum', 'unknown', 'idk', 'अन्य', 'दूसरा', 'दूसरी', 'पता', 'कोई'].map(P.key));
  const isOther = (tokens) => tokens.some((t) => OTHER.has(t));

  function fromParse(p) {
    return {
      incomes: clone(p.incomes), bonuses: clone(p.bonuses), expenses: clone(p.expenses),
      penalties: clone(p.penalties), cancels: p.cancels || 0, dayOffset: p.dayOffset || 0
    };
  }

  // Merge a spoken correction / extra info into the pending transaction.
  function mergeInto(pend, p) {
    p.incomes.forEach((n) => {
      const same = n.platform && pend.incomes.find((x) => x.platform === n.platform);
      if (same) same.amount = n.amount;
      else if (pend.incomes.length === 1 && (!pend.incomes[0].platform || !n.platform)) {
        pend.incomes[0].amount = n.amount; pend.incomes[0].platform = n.platform || pend.incomes[0].platform;
      } else pend.incomes.push(clone(n));
    });
    p.bonuses.forEach((n) => {
      if (pend.bonuses.length === 1) { pend.bonuses[0].amount = n.amount; pend.bonuses[0].platform = n.platform || pend.bonuses[0].platform; }
      else pend.bonuses.push(clone(n));
    });
    p.expenses.forEach((n) => {
      const same = n.category && pend.expenses.find((x) => x.category === n.category);
      const unknown = pend.expenses.find((x) => !x.category);
      if (same) same.amount = n.amount;
      else if (unknown && n.category) { unknown.category = n.category; unknown.amount = n.amount; }
      else if (pend.expenses.length === 1 && !n.category) pend.expenses[0].amount = n.amount;
      else pend.expenses.push(clone(n));
    });
    if (p.penalties.length) pend.penalties = clone(p.penalties);
    if (p.cancels) pend.cancels = p.cancels;
    if (p.dayOffset) pend.dayOffset = p.dayOffset;
    if (!p.incomes.length && p.platforms.length && pend.incomes.length) {
      // "Swiggy nahi, Rapido": for a single income the LAST platform named is the correction
      pend.incomes.forEach((i, k) => {
        if (pend.incomes.length === 1) i.platform = p.platforms[p.platforms.length - 1];
        else if (!i.platform) i.platform = p.platforms[k] || p.platforms[0];
      });
    }
    if (!p.expenses.length && p.categories.length) {
      const unk = pend.expenses.filter((x) => !x.category);
      if (unk.length) unk.forEach((x, k) => { x.category = p.categories[k] || p.categories[0]; });
      else if (pend.expenses.length === 1) pend.expenses[0].category = p.categories[0];
    }
  }

  class Conversation {
    constructor() { this.reset(); }
    reset() { this.state = 'IDLE'; this.pending = null; this.asking = null; this.tries = 0; this.fails = 0; }

    out(o) { return Object.assign({ msgs: [], listen: false, save: null, report: null, fallback: false, ignored: false }, o); }
    say(id, data, listen) { return this.out({ msgs: [{ id, data }], listen: !!listen }); }
    fail(id, allowFallback) {
      this.fails++;
      if (allowFallback && this.fails >= 2) { this.fails = 0; return this.out({ fallback: true }); }
      return this.say(id, null, true);
    }

    handle(text) {
      const p = P.parse(text);
      if (this.state === 'SAVING') return this.out({ ignored: true });      // duplicate recognition while saving
      if (this.state === 'CLARIFICATION') return this.onClarify(p);
      if (this.state === 'CONFIRMATION' || this.state === 'ERROR') return this.onConfirm(p);
      if (this.state === 'CORRECTION') return this.onCorrect(p);
      return this.onIdle(p);                                                  // IDLE, REPORTING
    }

    // Start from the manual number panel (same pipeline from here on).
    startManual(pending) {
      this.pending = pending; this.tries = 0; this.fails = 0;
      return this.advance();
    }

    onIdle(p) {
      if (p.invalid) return this.say('invalidAmount', null, false);
      if (p.command === 'cancel') return this.say('discarded', null, false);
      if (p.hasEntities) { this.fails = 0; this.pending = fromParse(p); this.tries = 0; return this.advance(); }
      if (p.intent) {
        this.fails = 0; this.state = 'REPORTING';
        return this.out({ report: { intent: p.intent, category: p.categories[0] || null } });
      }
      return this.fail('notUnderstood', true);
    }

    // Ask ONE missing thing at a time; otherwise read the whole transaction back.
    advance() {
      const pend = this.pending;
      if (pend.incomes.some((i) => !i.platform)) { this.state = 'CLARIFICATION'; this.asking = 'platform'; return this.say('askPlatform', null, true); }
      if (pend.expenses.some((e) => !e.category)) { this.state = 'CLARIFICATION'; this.asking = 'category'; return this.say('askCategory', null, true); }
      this.state = 'CONFIRMATION'; this.asking = null; this.fails = 0;
      const bad = this.suspicious();
      return bad ? this.say('tooMuch', bad, true) : this.say('confirm', { pending: clone(pend) }, true);
    }

    suspicious() {
      const p = this.pending;
      const inc = p.incomes.find((i) => i.amount > 8000);
      if (inc) return { kind: 'income', label: inc.platform, amount: inc.amount };
      const b = p.bonuses.find((x) => x.amount > 5000);
      if (b) return { kind: 'bonus', label: null, amount: b.amount };
      const ex = p.expenses.find((e) => e.amount > (e.category === 'Fuel' ? 1500 : 3000));
      if (ex) return { kind: 'expense', label: ex.category, amount: ex.amount };
      const pen = p.penalties.find((x) => x.amount > 1000);
      if (pen) return { kind: 'penalty', label: null, amount: pen.amount };
      return null;
    }

    onClarify(p) {
      if (p.command === 'cancel') return this.discard();
      if (p.invalid) return this.say('invalidAmount', null, true);
      if (p.hasEntities) { mergeInto(this.pending, p); this.tries = 0; return this.advance(); }
      const asking = this.asking;
      if (asking === 'platform' && p.platforms.length) {
        let k = 0;
        this.pending.incomes.forEach((i) => { if (!i.platform) { i.platform = p.platforms[k] || p.platforms[0]; k++; } });
        this.tries = 0; return this.advance();
      }
      if (asking === 'category' && p.categories.length) {
        let k = 0;
        this.pending.expenses.forEach((e) => { if (!e.category) { e.category = p.categories[k] || p.categories[0]; k++; } });
        this.tries = 0; return this.advance();
      }
      this.tries++;
      if (isOther(p.tokens) || this.tries >= 2) {              // never block the rider: explicit Other
        if (asking === 'platform') this.pending.incomes.forEach((i) => { if (!i.platform) i.platform = 'Other'; });
        else this.pending.expenses.forEach((e) => { if (!e.category) e.category = 'Other'; });
        this.tries = 0; return this.advance();
      }
      return this.say(asking === 'platform' ? 'askPlatform' : 'askCategory', null, true);
    }

    onConfirm(p) {
      if (!this.pending) return this.onIdle(p);
      if (p.command === 'cancel') return this.discard();
      if (p.command === 'repeat') return this.advance();
      if (p.invalid) return this.say('invalidAmount', null, true);
      if (p.yesno === 'no') { this.state = 'CORRECTION'; return this.say('askChange', null, true); }
      if (p.hasEntities || p.platforms.length || p.categories.length) { mergeInto(this.pending, p); return this.advance(); }
      if (p.yesno === 'yes') return this.requestSave();
      return this.fail('retry', false);
    }

    onCorrect(p) {
      if (p.command === 'cancel') return this.discard();
      if (p.command === 'repeat') return this.advance();
      if (p.invalid) return this.say('invalidAmount', null, true);
      if (p.hasEntities || p.platforms.length || p.categories.length) { mergeInto(this.pending, p); return this.advance(); }
      if (p.unassigned.length === 1) {                          // bare number: "350 tha"
        const pend = this.pending, n = p.unassigned[0];
        if (pend.expenses.length === 1 && !pend.incomes.length && !pend.bonuses.length) { pend.expenses[0].amount = n; return this.advance(); }
        if (pend.incomes.length === 1 && !pend.expenses.length && !pend.bonuses.length) { pend.incomes[0].amount = n; return this.advance(); }
      }
      if (p.yesno === 'yes') return this.requestSave();
      if (p.yesno === 'no') return this.discard();
      return this.fail('retry', false);
    }

    requestSave() {
      this.state = 'SAVING';
      return this.out({ save: clone(this.pending) });
    }
    saved() { this.pending = null; this.state = 'IDLE'; this.asking = null; this.fails = 0; this.tries = 0; }
    saveFailed() { this.state = 'ERROR'; return this.say('saveFailed', null, false); }
    discard() { this.pending = null; this.state = 'IDLE'; this.asking = null; this.fails = 0; return this.say('discarded', null, false); }
    finish() { if (this.state === 'REPORTING') this.state = 'IDLE'; }
  }

  return { Conversation, mergeInto, fromParse };
});
