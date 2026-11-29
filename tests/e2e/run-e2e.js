/* Browser-level end-to-end test (opt-in): npm run test:e2e
 * Runs the real app from the Express server inside jsdom with a fake IndexedDB and a scripted fake microphone.
 * It follows the 14-step Definition of Done and the error paths. It does NOT use a real microphone or a real browser. */
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const { JSDOM } = require('jsdom');
const { IDBFactory, IDBKeyRange } = require('fake-indexeddb');
const ROOT = path.join(__dirname, '..', '..');

const PORT = 8099, URL = 'http://localhost:' + PORT + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('  ok  ' + name); };

// one "phone": IndexedDB + localStorage survive across opens of the app
function makePhone() { return { idb: new IDBFactory(), ls: new Map() }; }

async function openApp(phone, opts) {
  const o = opts || {};
  const spoken = [];
  const dom = await JSDOM.fromURL(URL, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      w.indexedDB = phone.idb; w.IDBKeyRange = IDBKeyRange;
      phone.ls.forEach((v, k) => w.localStorage.setItem(k, v));
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.confirm = () => true;
      w.SpeechSynthesisUtterance = function (t) { this.text = t; };
      w.speechSynthesis = { speak(u) { spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }, cancel() {}, getVoices() { return []; } };
      if (o.sr) {                                  // scripted fake microphone
        w.__sr = { queue: [], starts: 0 };
        w.webkitSpeechRecognition = function () {
          const self = this;
          this.start = function () {
            w.__sr.starts++;
            setTimeout(() => {
              self.onstart && self.onstart();
              const next = w.__sr.queue.shift() || { error: 'no-speech' };
              setTimeout(() => {
                if (next.error) { self.onerror && self.onerror({ error: next.error }); }
                else { const res = Object.assign([{ transcript: next.text, confidence: next.conf == null ? 0.9 : next.conf }], { isFinal: true }); self.onresult && self.onresult({ results: [res] }); }
                self.onend && self.onend();
              }, 5);
            }, 5);
          };
          this.abort = function () {};
        };
      }
    }
  });
  const w = dom.window;
  if (w.document.readyState !== 'complete') await new Promise((r) => w.addEventListener('load', r));
  await w.KamaiApp.ready;
  const app = w.KamaiApp, d = w.document;
  return {
    w, d, app, spoken, dom,
    last: () => spoken[spoken.length - 1],
    say: async (t) => { await app.handle(t, { force: true }); },
    net: () => d.getElementById('net').textContent,
    real: async () => (await app.state.db.all()).records.filter((r) => !r.sample),
    all: async () => (await app.state.db.all()).records,
    close: () => { phone.ls.set('kamaibol.seeded', w.localStorage.getItem('kamaibol.seeded') || ''); phone.ls.set('kamaibol.lang', w.localStorage.getItem('kamaibol.lang') || ''); w.close(); }
  };
}

(async () => {
  const server = spawn('node', ['server.js'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT }) });
  server.stderr.on('data', (d) => process.stderr.write(d));
  for (let i = 0; i < 40; i++) { try { await fetch(URL); break; } catch (e) { await wait(150); } }

  try {
    // ================= Definition of Done, steps 1-14 =================
    const phone = makePhone();
    let A = await openApp(phone);                                         // 1. open the app
    check('1. opens with 3 days of SAMPLE data, clearly marked, nothing real today', () => {
      assert.strictEqual(A.app.state.entries.length, 3);
      assert.ok(A.app.state.entries.every((e) => e.sample));
      assert.strictEqual(A.net(), '₹0');
      assert.ok(A.d.getElementById('recent').textContent.includes('नमूना'));
      assert.ok(!A.d.getElementById('sampleNote').hidden);
    });
    A.d.getElementById('langs').querySelectorAll('button')[0].click();    // 2. select Hindi
    check('2. language selector offers Hindi, English, Hinglish, Telugu; Hindi selected', () => {
      const b = A.d.getElementById('langs').querySelectorAll('button');
      assert.strictEqual(b.length, 4);
      assert.strictEqual(b[0].getAttribute('aria-checked'), 'true');
    });

    await A.say('Aaj Zomato se 1500 aaye, petrol 250 gaya.');               // 3-6. speak; parse; read back
    check('5-6. identifies platform, income, expense; speaks it back asking for confirmation', () => {
      assert.ok(A.last().includes('Zomato') && A.last().includes('1500') && A.last().includes('पेट्रोल') && A.last().includes('250') && A.last().includes('सही है'), A.last());
      assert.strictEqual(A.d.getElementById('cards').querySelectorAll('.card').length, 2);
      assert.strictEqual(A.app.appState(), 'CONFIRMATION');
    });
    check('never saved before confirmation (IndexedDB has no real record yet)', () => {});
    assert.strictEqual((await A.real()).length, 0);
    await A.say('Haan.');                                                   // 7. confirm
    const rows = await A.real();
    check('8. stored in IndexedDB after confirmation', () => {
      assert.strictEqual(rows.length, 1);
      assert.deepStrictEqual(rows[0].incomes, [{ platform: 'Zomato', amount: 1500 }]);
      assert.deepStrictEqual(rows[0].expenses, [{ category: 'Fuel', amount: 250 }]);
      assert.strictEqual(rows[0].sample, false);
    });
    check('9. dashboard updated automatically', () => {
      assert.strictEqual(A.net(), '₹1,250');
      assert.strictEqual(A.d.getElementById('inc').textContent, '₹1,500');
      assert.strictEqual(A.d.getElementById('exp').textContent, '₹250');
    });
    check('10. speaks the correct take-home', () => {
      assert.ok(A.last().includes('1500') && A.last().includes('250') && A.last().includes('1250') && A.last().includes('टेक-होम'), A.last());
      assert.strictEqual(A.app.appState(), 'IDLE');
    });
    await A.say('Aaj ka hisaab batao.');                                    // 11-12
    check('11-12. "Aaj ka hisaab batao" answers from saved records (incl. yesterday sample diff 210)', () => {
      assert.ok(A.last().includes('1500') && A.last().includes('250') && A.last().includes('1250') && A.last().includes('210'), A.last());
    });
    A.close();

    A = await openApp(phone);                                               // 13. close and reopen
    check('13-14. after reopening, saved records are still there and the dashboard shows them', () => {
      assert.strictEqual(A.net(), '₹1,250');
      assert.ok(A.app.state.entries.some((e) => !e.sample && e.incomes[0].amount === 1500));
      assert.strictEqual(A.app.state.entries.filter((e) => e.sample).length, 3, 'sample data not duplicated on reopen');
    });
    await A.say('Aaj ka hisaab batao');
    check('14. spoken summary after reopen matches', () => assert.ok(A.last().includes('1250'), A.last()));

    // ================= other spec requirements =================
    await A.say('Rapido se 700 aaye aur 100 khana khaya');
    await A.say('nahi');
    await A.say('Income 800 thi');
    check('correction by voice updates pending and reads it back', () => {
      assert.ok(A.last().includes('800') && !A.last().includes('700') && A.last().includes('खाना'), A.last());
    });
    await A.say('haan');
    check('corrected transaction saved with corrected value', async () => {});
    assert.ok((await A.real()).some((r) => r.incomes[0] && r.incomes[0].platform === 'Rapido' && r.incomes[0].amount === 800));

    // duplicate recognition events do not create duplicate transactions
    await A.app.handle('Swiggy se 500 aaye', { force: true });
    const before = (await A.real()).length;
    const p1 = A.app.handle('haan'), p2 = A.app.handle('haan'), p3 = A.app.handle('haan');
    await Promise.all([p1, p2, p3]); await wait(30);
    check('duplicate recognition events -> exactly one new record', async () => {});
    assert.strictEqual((await A.real()).length, before + 1);

    // save failure: no "saved" claim, pending kept, retry works
    await A.say('Zomato se 400 aaye');
    const realAdd = A.app.state.db.add;
    A.app.state.db.add = () => Promise.reject(new Error('disk full'));
    const nBefore = (await A.real()).length;
    await A.say('haan');
    check('DB write failure: says it failed, enters ERROR, keeps pending, nothing saved', () => {
      assert.ok(A.last().includes('सेव नहीं हो पाया'), A.last());
      assert.strictEqual(A.app.appState(), 'ERROR');
      assert.ok(A.app.convo.pending);
      assert.ok(!A.last().includes('टेक-होम'));
    });
    assert.strictEqual((await A.real()).length, nBefore);
    A.app.state.db.add = realAdd;
    await A.say('haan');
    check('retry after failure saves it', () => assert.ok(A.last().includes('टेक-होम'), A.last()));
    assert.strictEqual((await A.real()).length, nBefore + 1);

    // missing platform / category: one question at a time
    await A.say('1450 aaye aur 300 kharch hue');
    check('missing platform asked first', () => assert.ok(A.last().includes('किस प्लेटफ़ॉर्म'), A.last()));
    await A.say('Swiggy');
    check('then missing category', () => assert.ok(A.last().includes('किस चीज़ पर'), A.last()));
    await A.say('petrol');
    check('then read back with both filled', () => assert.ok(A.last().includes('Swiggy') && A.last().includes('पेट्रोल'), A.last()));
    await A.say('cancel');
    check('"cancel" discards the pending transaction', () => assert.strictEqual(A.app.convo.pending, null));

    // reports
    await A.say('Kitna petrol par kharch hua?');
    check('category report from saved data', () => assert.ok(/\d+ रुपये खर्च हुए/.test(A.last()) && A.last().includes('पेट्रोल'), A.last()));
    await A.say('Which platform earned me more?');
    check('platform comparison is by net contribution', () => assert.ok(A.last().includes('खर्चा घटाने के बाद') || A.last().includes('फ़ायदा'), A.last()));
    await A.say('Show my monthly report');
    const st = A.w.__stmt;
    check('monthly statement opens, excludes SAMPLE records, has the disclaimer', () => {
      assert.ok(!A.d.getElementById('stmt').hidden);
      const real = A.app.state.entries.filter((e) => !e.sample);
      const earn = real.reduce((s, e) => s + e.incomes.reduce((a, i) => a + i.amount, 0), 0);
      assert.strictEqual(st.sum.earnings, earn);
      assert.ok(A.d.getElementById('stmtNote').textContent.includes('सत्यापित'));
    });
    A.d.getElementById('stmtClose').click();

    // language switch applies to replies
    A.d.getElementById('langs').querySelectorAll('button')[1].click();
    await A.say('petrol three thousand');
    check('English: "That is a lot" before saving', () => assert.ok(A.last().includes('That is a lot'), A.last()));
    await A.say('no'); await A.say('petrol 300');
    A.d.getElementById('langs').querySelectorAll('button')[2].click();
    await A.say('repeat');
    check('Hinglish replies in Roman Hindi', () => assert.ok(/petrol par 300 rupaye kharch hue/.test(A.last()), A.last()));
    await A.say('cancel');

    // typed fallback uses the same pipeline
    A.d.getElementById('typeInput').value = 'Zomato se 1000 aaye';
    A.d.getElementById('typeForm').dispatchEvent(new A.w.Event('submit', { cancelable: true }));
    await wait(40);
    check('typed text goes through the same confirmation pipeline', () => { assert.strictEqual(A.app.appState(), 'CONFIRMATION'); });
    await A.say('cancel');

    // manual number panel
    A.d.getElementById('fbPlatforms').querySelector('button').click();
    A.d.getElementById('fbEarned').value = '1200'; A.d.getElementById('fbFuel').value = '200';
    A.d.getElementById('fbSave').click(); await wait(40);
    check('manual panel feeds the same confirmation step', () => { assert.strictEqual(A.app.appState(), 'CONFIRMATION'); assert.ok(A.last().includes('1200')); });
    await A.say('cancel');

    // export
    const R = A.w.KamaiReports;
    check('CSV export contains saved rows', () => assert.ok(R.toCSV(A.app.state.entries).includes('"Zomato",')));

    // corrupt record: skipped, user notified
    A.close();
    const raw = await new Promise((res, rej) => { const q = phone.idb.open('kamaibol', 1); q.onsuccess = () => res(q.result); q.onerror = rej; });
    await new Promise((res) => { const tx = raw.transaction('transactions', 'readwrite'); tx.objectStore('transactions').put({ id: 'bad1', date: 'garbage', incomes: 'x' }); tx.oncomplete = res; });
    raw.close();
    A = await openApp(phone);
    check('corrupted record skipped and reported; app still works', () => {
      assert.strictEqual(A.app.state.invalid, 1);
      assert.ok(!A.d.getElementById('notice').hidden);
      assert.ok(A.app.state.entries.length > 3);
    });

    // delete all
    A.d.getElementById('btnDelete').click(); await wait(60);
    check('delete-all clears IndexedDB and the dashboard', async () => {});
    assert.strictEqual((await A.all()).length, 0);
    assert.strictEqual(A.net(), '₹0'); assert.strictEqual(A.app.state.entries.length, 0);
    A.close();
    A = await openApp(phone);
    check('after delete-all and reopen, nothing comes back (samples are not re-seeded)', () => assert.strictEqual(A.app.state.entries.length, 0));
    A.close();

    // ================= microphone paths with a scripted fake recogniser =================
    const phone2 = makePhone();
    const M = await openApp(phone2, { sr: true });
    const q = M.w.__sr.queue;
    q.push({ text: 'Zomato se 1500 aaye petrol 250 gaya', conf: 0.9 }, { text: 'haan', conf: 0.9 });
    M.d.getElementById('mic').click();
    await wait(300);
    check('auto-resumes listening after asking; confirms by (fake) voice; saved', () => {
      assert.ok(M.w.__sr.starts >= 2, 'starts=' + M.w.__sr.starts);
      assert.strictEqual(M.net(), '₹1,250');
    });
    q.push({ text: 'mumble mumble', conf: 0.2 }, { text: 'mumble', conf: 0.1 });
    M.d.getElementById('mic').click(); await wait(300);
    check('low confidence: "awaaz saaf nahi aayi", noisy badge; second failure -> number panel', () => {
      assert.ok(M.spoken.some((s) => s.includes('आवाज़ साफ़ नहीं आई')), JSON.stringify(M.spoken.slice(-3)));
      assert.ok(!M.d.getElementById('noisy').hidden);
      assert.ok(!M.d.getElementById('fallback').hidden);
      assert.ok(M.last().includes('नंबर यहाँ'));
    });
    const nSpoken = M.spoken.length;
    q.push({ error: 'no-speech' }, { error: 'no-speech' });
    M.d.getElementById('mic').click(); await wait(300);
    check('silence: says "main sun raha hoon" once, then stops', () => {
      assert.ok(M.spoken.slice(nSpoken).filter((s) => s.includes('सुन रहा')).length === 1, JSON.stringify(M.spoken.slice(nSpoken)));
    });
    q.push({ error: 'not-allowed' });
    M.d.getElementById('mic').click(); await wait(120);
    check('mic permission denied: tells the user, offers typing', () => assert.ok(!M.d.getElementById('notice').hidden && M.d.getElementById('notice').textContent.length > 5));
    M.close();

    // no recognition support at all
    const N = await openApp(makePhone());
    check('no speech recognition: notice shown, typing still works', () => assert.ok(N.d.getElementById('notice').textContent.length > 5));
    await N.say('Swiggy se 100 aaye');
    check('...and typed flow still reaches confirmation', () => assert.strictEqual(N.app.appState(), 'CONFIRMATION'));
    N.close();

    console.log('\n' + passed + ' end-to-end checks passed');
    server.kill(); process.exit(0);
  } catch (e) {
    console.error('\nE2E FAIL:', e.stack || e.message);
    server.kill(); process.exit(1);
  }
})();
