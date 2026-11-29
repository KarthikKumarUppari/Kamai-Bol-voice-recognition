/* Kamai Bol: UI + orchestration.
 * Flow: speak -> parse -> read back -> confirm by voice -> save (IndexedDB) -> spoken summary.
 * Conversation logic lives in conversation.js, accounting in calculator.js, storage in database.js.
 */
(function () {
  'use strict';

  const L = window.KamaiLang, R = window.KamaiReports, C = window.KamaiCalc, P = window.KamaiParser;
  const V = window.KamaiVoice, DB = window.KamaiDB, Conv = window.KamaiConversation.Conversation;
  const $ = (id) => document.getElementById(id);
  const LS_LANG = 'kamaibol.lang', LS_SEEDED = 'kamaibol.seeded';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  const S = { lang: 'hi', entries: [], db: null, mode: 'idle', processing: false, lastText: '', lastAt: 0, noisyFails: 0, silences: 0, invalid: 0 };
  const convo = new Conv();
  const U = () => L.UI[S.lang];
  const fmt = (n) => (n < 0 ? '-₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const catName = (c) => L.catName(c, S.lang);

  // ---------------- sample data (clearly marked, never part of the income statement) ----------------
  function sampleData() {
    const mk = (off, incomes, bonuses, expenses, penalties, cancels) => ({
      id: 'sample-' + off, ts: Date.now() - off * 864e5, date: R.dateStr(off), sample: true,
      incomes, bonuses, expenses, penalties, cancels
    });
    return [
      mk(3, [{ platform: 'Swiggy', amount: 1350 }], [], [{ category: 'Fuel', amount: 300 }], [{ amount: 60, deducted: true }], 2),
      mk(2, [{ platform: 'Zomato', amount: 1100 }], [{ platform: 'Zomato', amount: 150 }], [{ category: 'Fuel', amount: 260 }, { category: 'Food', amount: 90 }], [], 0),
      mk(1, [{ platform: 'Rapido', amount: 900 }, { platform: 'Swiggy', amount: 420 }], [], [{ category: 'Fuel', amount: 280 }], [], 1)
    ];
  }

  // ---------------- state shown to the user ----------------
  function appState() {
    if (S.mode === 'listening') return 'LISTENING';
    if (S.processing && S.mode !== 'speaking') return convo.state === 'SAVING' ? 'SAVING' : 'PROCESSING';
    return convo.state;
  }
  function refreshState() {
    document.body.dataset.state = appState();
    document.body.dataset.mode = S.mode;
    const u = U(), st = S.mode === 'listening' ? u.listening : S.mode === 'speaking' ? u.speaking : S.processing ? (convo.state === 'SAVING' ? u.saving : u.processing) : u.tap;
    $('statusText').textContent = st;
    $('mic').setAttribute('aria-pressed', String(S.mode === 'listening'));
    $('mic').setAttribute('aria-label', S.mode === 'listening' ? u.tapStop : u.tap);
  }
  function notice(text) { const n = $('notice'); n.textContent = text || ''; n.hidden = !text; }
  const showNoisy = (on) => { $('noisy').hidden = !on; };
  const setTranscript = (t) => { $('transcript').textContent = t ? '“' + t + '”' : ''; };

  // ---------------- rendering ----------------
  function applyUI() {
    const u = U();
    document.documentElement.lang = S.lang === 'hinglish' ? 'hi-Latn' : S.lang;
    document.querySelectorAll('[data-ui]').forEach((el) => { if (u[el.dataset.ui] != null) el.textContent = u[el.dataset.ui]; });
    document.querySelectorAll('[data-ui-ph]').forEach((el) => { el.placeholder = u[el.dataset.uiPh] || ''; });
    $('stmtTitle').textContent = u.stmtTitle;
    $('stmtNote').textContent = u.stmtNote;
    $('today').textContent = new Date().toLocaleDateString(L.LANGS[S.lang].tts, { weekday: 'short', day: 'numeric', month: 'short' });
    renderLangs(); renderChips(); renderFbPlatforms(); refreshState();
  }
  function renderLangs() {
    const box = $('langs'); box.innerHTML = '';
    Object.keys(L.LANGS).forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === S.lang));
      b.textContent = L.LANGS[k].label;
      b.addEventListener('click', () => setLang(k));
      box.appendChild(b);
    });
  }
  function renderChips() {
    const u = U(), box = $('quick'); box.innerHTML = '';
    [['summary_today', u.chipToday], ['summary_week', u.chipWeek], ['best_platform', u.chipPlatform], ['statement', u.chipProof]].forEach(([intent, label]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.addEventListener('click', () => quickReport(intent, label));
      box.appendChild(b);
    });
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function renderSummary() {
    const t = C.summarize(R.within(S.entries, [R.dateStr(0)]));
    $('inc').textContent = fmt(t.earnings + t.bonuses);
    $('exp').textContent = fmt(t.expenses);
    $('net').textContent = fmt(t.net);
    $('net').classList.toggle('neg', t.net < 0);
  }
  function entryLine(e) {
    const parts = [];
    e.incomes.forEach((i) => parts.push((i.platform || '?') + ' ' + fmt(i.amount)));
    e.bonuses.forEach((b) => parts.push(U().bonusLabel + ' ' + fmt(b.amount)));
    e.expenses.forEach((x) => parts.push(catName(x.category) + ' −' + fmt(x.amount)));
    if (e.cancels) parts.push(U().cancelLabel + ' ' + e.cancels);
    return parts.join(' · ');
  }
  function renderRecent() {
    const ul = $('recent'); ul.innerHTML = '';
    const rows = S.entries.slice().sort((a, b) => (b.date + String(b.ts || 0).padStart(15, '0')).localeCompare(a.date + String(a.ts || 0).padStart(15, '0'))).slice(0, 8);
    if (!rows.length) { const li = el('li', null, U().noRecords); ul.appendChild(li); return; }
    rows.forEach((e) => {
      const li = el('li');
      const left = el('div');
      const line = el('div', null, entryLine(e));
      if (e.sample) line.appendChild(el('span', 'tag', U().sampleTag));
      left.append(line, el('div', 'when', e.date));
      const net = C.summarize([e]).net;
      li.append(left, el('div', 'net', fmt(net)));
      ul.appendChild(li);
    });
  }
  function renderReports() {
    const w = C.summarize(R.within(S.entries, R.lastDates(7)));
    const t = $('platTable'); t.innerHTML = '';
    const head = el('tr'); [U().colPlatform, U().colEarned, U().colExp, U().colNet].forEach((h) => head.appendChild(el('th', null, h))); t.appendChild(head);
    C.platformRanking(w).forEach(([name, p]) => {
      const tr = el('tr'); [name === 'Other' ? U().other : name, fmt(p.earnings + p.bonuses), fmt(p.expenses), fmt(p.net)].forEach((c) => tr.appendChild(el('td', null, c))); t.appendChild(tr);
    });
    if (w.sharedExpenses) { const tr = el('tr'); [U().shared, '', fmt(w.sharedExpenses), ''].forEach((c) => tr.appendChild(el('td', null, c))); t.appendChild(tr); }
    const box = $('catBars'); box.innerHTML = '';
    const rank = C.categoryRanking(w), max = rank.length ? rank[0][1] : 1;
    rank.forEach(([cat, amt]) => {
      const row = el('div', 'catrow'); const bar = el('i'); bar.style.width = Math.max(3, Math.round((amt / max) * 100)) + '%';
      const track = el('div'); track.appendChild(bar);
      row.append(el('span', null, catName(cat)), track, el('b', null, fmt(amt))); box.appendChild(row);
    });
  }
  function card(kind, name, amount, missing, sub) {
    const c = el('div', 'card ' + kind + (missing ? ' missing' : ''));
    const n = el('span', 'name', name); if (sub) n.appendChild(el('span', 'sub', sub));
    c.append(n, el('span', 'amt', kind === 'cancel' ? String(amount) : fmt(amount)));
    return c;
  }
  function renderCards() {
    const box = $('cards'); box.innerHTML = '';
    const p = convo.pending;
    if (!p) { box.hidden = true; return; }
    box.hidden = false;
    const sub = p.dayOffset ? R.dateStr(p.dayOffset) : null;
    p.incomes.forEach((i) => box.appendChild(card('income', i.platform || '?', i.amount, !i.platform, sub)));
    p.bonuses.forEach((b) => box.appendChild(card('income', U().bonusLabel, b.amount, false, sub)));
    p.expenses.forEach((e) => box.appendChild(card('expense', e.category ? catName(e.category) : '?', e.amount, !e.category, sub)));
    p.penalties.forEach((x) => box.appendChild(card('penalty', U().penaltyLabel, x.amount)));
    if (p.cancels) box.appendChild(card('cancel', U().cancelLabel, p.cancels));
    if (convo.state === 'CONFIRMATION' || convo.state === 'ERROR') {
      const row = el('div', 'actions');
      const y = el('button', 'big-btn', U().yes), n = el('button', 'big-btn no', U().no);
      y.type = n.type = 'button';
      y.addEventListener('click', () => { interrupt(); handle('haan', { force: true }); });
      n.addEventListener('click', () => { interrupt(); handle('nahi', { force: true }); });
      row.append(y, n); box.appendChild(row);
    }
  }
  function render() {
    renderSummary(); renderRecent(); renderReports(); renderCards();
    const hasSample = S.entries.some((e) => e.sample);
    $('sampleNote').hidden = !hasSample;
    $('btnSample').textContent = hasSample ? U().removeSample : U().loadSample;
    refreshState();
  }

  // ---------------- voice output / input ----------------
  function interrupt() { V.stopSpeaking(); V.stopListening(); if (S.mode !== 'idle') { S.mode = 'idle'; refreshState(); } }

  async function speakMsgs(msgs, listen) {
    if (!msgs || !msgs.length) return;
    const text = msgs.map((m) => L.render(S.lang, m)).join(' ');
    $('bubble').textContent = text;
    V.stopListening();
    S.mode = 'speaking'; refreshState();
    const res = await V.speak(text, L.LANGS[S.lang].tts);
    if (S.mode === 'speaking') { S.mode = 'idle'; refreshState(); }
    if (res.interrupted) return;                 // user tapped the mic or switched language
    if (listen) startListening();
  }

  function startListening() {
    if (!V.supportsRecognition) { notice(U().noSR); $('typeInput').focus(); return; }
    V.stopSpeaking();
    const ok = V.listen(L.LANGS[S.lang].rec, {
      onStart() { S.mode = 'listening'; refreshState(); },
      onInterim(t) { setTranscript(t); },
      onFinal(alts) { S.mode = 'idle'; refreshState(); onHeard(alts); },
      onEnd(info) { S.mode = 'idle'; refreshState(); onRecEnd(info); }
    });
    if (!ok) { S.mode = 'idle'; refreshState(); }
  }

  // Of the recogniser's alternatives, pick the one that makes the most sense (helps with accents).
  function choose(alts) {
    let best = alts[0], bs = -1;
    alts.forEach((a, i) => {
      const p = P.parse(a.text);
      const s = (p.hasEntities ? 3 : 0) + (p.intent ? 2 : 0) + (p.yesno ? 2 : 0) + (p.platforms.length ? 1 : 0) + (p.categories.length ? 1 : 0) + (a.conf || 0) - i * 0.01;
      if (s > bs) { bs = s; best = a; }
    });
    return best;
  }
  function onHeard(alts) {
    const best = choose(alts);
    setTranscript(best.text);
    if (best.conf > 0 && best.conf < 0.45) return onNoisy();    // low confidence: don't guess
    handle(best.text);
  }
  function onRecEnd(info) {
    const err = info && info.error;
    if (info && info.aborted) return;
    if (err === 'not-allowed' || err === 'service-not-allowed') { notice(U().noMic); $('typeInput').focus(); return; }
    if (err === 'language-not-supported') { notice(U().noLang); $('typeInput').focus(); return; }
    if (err === 'aborted') return;
    if (!err || err === 'no-speech') return onSilence();
    onNoisy();                                                   // network, audio-capture, ...
  }
  function onSilence() {
    S.silences++;
    if (S.silences === 1) return run(null, [{ id: 'nudge' }], true);   // "I'm listening", once
    S.silences = 0;                                                    // then stop quietly
  }
  function onNoisy() {
    S.noisyFails++; showNoisy(true);
    if (S.noisyFails >= 2) { S.noisyFails = 0; showFallback(); return run(null, [{ id: 'fallbackOffer' }], false); }
    run(null, [{ id: 'retry' }], true);
  }
  function understood() { S.noisyFails = 0; S.silences = 0; showNoisy(false); notice(''); }

  // ---------------- the pipeline (voice and typed text both come through handle) ----------------
  async function perform(r) {
    if (r.ignored) return null;
    if (r.save) return doSave(r.save);
    if (r.report) {
      const ans = R.answer(r.report.intent, S.entries, Date.now(), { category: r.report.category });
      convo.finish();
      if (ans.view === 'statement') showStatement(ans.statement);
      return { msgs: [ans.msg], listen: false };
    }
    if (r.fallback) { showFallback(); return { msgs: [{ id: 'fallbackOffer' }], listen: false }; }
    return { msgs: r.msgs, listen: r.listen };
  }

  // Persist FIRST; only after IndexedDB confirms the write do we update the UI and say "saved".
  async function doSave(draft) {
    const rec = Object.assign({ id: 'tx-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), ts: Date.now(), date: R.dateStr(draft.dayOffset || 0), sample: false }, clone(draft));
    delete rec.dayOffset;
    try {
      if (!S.db) throw new Error('database unavailable');
      await S.db.add(rec);
      S.entries.push(rec);
      convo.saved(); hideFallback();
      const t = C.summarize(R.within(S.entries, [rec.date]));
      const cats = Object.keys(t.byCategory);
      return { msgs: [{ id: 'saved', data: { inc: t.earnings + t.bonuses, exp: t.expenses, net: t.net, cat: cats.length === 1 ? cats[0] : null } }], listen: false };
    } catch (e) {
      const m = convo.saveFailed();
      return { msgs: m.msgs, listen: false };
    }
  }

  // r: conversation result (or null) ; msgs/listen: direct messages (used for retry/nudge prompts)
  async function run(r, msgs, listen) {
    let out;
    S.processing = true; refreshState();
    try { out = r ? await perform(r) : { msgs, listen }; } finally { S.processing = false; }
    render();
    if (out) await speakMsgs(out.msgs, out.listen);
  }

  async function handle(text, opts) {
    text = String(text || '').trim();
    if (!text) return;
    const now = Date.now();
    if (!(opts && opts.force) && text === S.lastText && now - S.lastAt < 1500) return;   // duplicate recognition event
    S.lastText = text; S.lastAt = now;
    if (S.processing) return;
    understood();
    setTranscript(text);
    await run(convo.handle(text));
  }

  async function quickReport(intent, label) {
    interrupt(); setTranscript(label); understood();
    const ans = R.answer(intent, S.entries, Date.now(), { category: null });
    if (ans.view === 'statement') showStatement(ans.statement);
    await run(null, [ans.msg], false);
  }

  // ---------------- manual number panel (same pipeline) ----------------
  let fbPlatform = null;
  function renderFbPlatforms() {
    const box = $('fbPlatforms'); box.innerHTML = '';
    ['Zomato', 'Swiggy', 'Rapido', 'Uber', 'Porter', 'Other'].forEach((n) => {
      const b = el('button', null, n === 'Other' ? U().other : n);
      b.type = 'button'; b.setAttribute('aria-pressed', String(fbPlatform === n));
      b.addEventListener('click', () => { fbPlatform = fbPlatform === n ? null : n; renderFbPlatforms(); });
      box.appendChild(b);
    });
  }
  function showFallback() { $('fallback').hidden = false; try { $('fallback').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* ignore */ } }
  function hideFallback() { $('fallback').hidden = true; fbPlatform = null; ['fbEarned', 'fbFuel', 'fbCancels'].forEach((id) => { $(id).value = ''; }); renderFbPlatforms(); }
  function fbSubmit() {
    const inc = Math.max(0, parseInt($('fbEarned').value, 10) || 0), fuel = Math.max(0, parseInt($('fbFuel').value, 10) || 0), can = Math.max(0, parseInt($('fbCancels').value, 10) || 0);
    if (!inc && !fuel && !can) return;
    const pend = { incomes: [], bonuses: [], expenses: [], penalties: [], cancels: can, dayOffset: 0 };
    if (inc) pend.incomes.push({ platform: fbPlatform || 'Other', amount: inc });
    if (fuel) pend.expenses.push({ category: 'Fuel', amount: fuel });
    understood(); hideFallback();
    run(convo.startManual(pend));
  }

  // ---------------- income statement ----------------
  function showStatement(st) {
    const u = U(), body = $('stmtBody'); body.innerHTML = '';
    body.appendChild(el('p', 'sub', u.stmtPeriod + ': ' + st.from + ' → ' + st.to));
    const t1 = el('table');
    const row = (tb, cells, cls) => { const tr = el('tr'); if (cls) tr.className = cls; cells.forEach((c) => tr.appendChild(el('td', null, c))); tb.appendChild(tr); };
    C.platformRanking(st.sum).forEach(([n, p]) => row(t1, [n === 'Other' ? u.other : n, fmt(p.earnings + p.bonuses)]));
    row(t1, [u.earned, fmt(st.sum.earnings)]);
    row(t1, [u.stmtBonus, fmt(st.sum.bonuses)]);
    row(t1, [u.spent, fmt(st.sum.expenses)]);
    row(t1, [u.takeHome, fmt(st.sum.net)], 'total');
    body.appendChild(t1);
    body.appendChild(el('p', 'sub', u.stmtDeductions + ': ' + fmt(st.sum.deductions)));
    body.appendChild(el('h3', null, u.stmtDaily));
    const t2 = el('table', 'daily');
    st.daily.forEach((d) => row(t2, [d.date, fmt(d.earnings + d.bonuses) + ' − ' + fmt(d.expenses), fmt(d.net)]));
    body.appendChild(t2);
    window.__stmt = st;
    $('stmt').hidden = false;
  }

  // ---------------- export / delete ----------------
  function download(name, mime, text) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const exportJson = () => download('kamai-bol-records.json', 'application/json', JSON.stringify({ exported: new Date().toISOString(), records: S.entries }, null, 2));
  const exportCsv = () => download('kamai-bol-records.csv', 'text/csv;charset=utf-8', R.toCSV(S.entries));

  async function deleteAll() {
    if (!window.confirm(U().confirmDelete)) return;
    try { if (S.db) await S.db.clear(); } catch (e) { notice('Could not delete: ' + e.message); return; }
    S.entries = []; convo.reset(); lsSet(LS_SEEDED, '1'); render(); $('bubble').textContent = U().hint;
  }
  async function toggleSample() {
    try {
      if (S.entries.some((e) => e.sample)) { await S.db.removeSamples(); S.entries = S.entries.filter((e) => !e.sample); }
      else { const s = sampleData(); await S.db.addMany(s); S.entries = S.entries.concat(s); }
    } catch (e) { notice(e.message); }
    render();
  }

  function setLang(l) {
    interrupt(); S.lang = l; lsSet(LS_LANG, l); applyUI(); render();
    $('bubble').textContent = U().hint; setTranscript('');
  }

  // ---------------- boot ----------------
  async function boot() {
    const saved = lsGet(LS_LANG); if (saved && L.LANGS[saved]) S.lang = saved;
    applyUI(); $('bubble').textContent = U().hint;
    if (!V.supportsRecognition) notice(U().noSR);
    try {
      S.db = await DB.open();
      const { records, invalid } = await S.db.all();
      S.entries = records; S.invalid = invalid;
      if (invalid) notice(U().corrupt + invalid);
      if (!lsGet(LS_SEEDED)) {                                 // first run only: preload clearly-marked sample data
        lsSet(LS_SEEDED, '1');
        if (!records.length) { const s = sampleData(); await S.db.addMany(s); S.entries = s; }
      }
    } catch (e) { S.db = null; notice(U().noDb); }
    render();
  }

  $('mic').addEventListener('click', () => {
    if (V.listening) { V.stopListening(); S.mode = 'idle'; refreshState(); return; }
    S.silences = 0; interrupt(); startListening();            // tapping while the app speaks interrupts it
  });
  $('typeForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = $('typeInput').value.trim(); if (!v) return;
    $('typeInput').value = ''; interrupt(); handle(v, { force: true });
  });
  $('fbSave').addEventListener('click', fbSubmit);
  $('stmtClose').addEventListener('click', () => { $('stmt').hidden = true; });
  $('stmtPrint').addEventListener('click', () => window.print());
  $('stmtCsv').addEventListener('click', () => { try { download('kamai-bol-statement.csv', 'text/csv;charset=utf-8', R.toCSV(S.entries.filter((e) => !e.sample))); } catch (e) { /* ignore */ } });
  $('btnExportJson').addEventListener('click', exportJson);
  $('btnExportCsv').addEventListener('click', exportCsv);
  $('btnDelete').addEventListener('click', deleteAll);
  $('btnSample').addEventListener('click', toggleSample);

  window.KamaiApp = { handle, state: S, convo, appState, ready: boot() };   // handy for demos, debugging and tests
})();
