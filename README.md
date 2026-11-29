# Kamai Bol (कमाई बोल)

**A voice-first earnings and expense tracker for India's gig workers.** A delivery rider, bike-taxi rider or auto driver says what they earned and spent in one sentence. The app reads it back, they confirm by voice, and it tells them their real take-home. No forms, no typing, no menus.

> Challenge theme: **Livelihoods and small business**
> Core flow: **Speak → Understand → Read back → Confirm by voice → Save → Spoken summary**

## The problem
Riders work across Swiggy, Zomato, Rapido, Porter and others. Each app shows only gross payouts. Nobody tracks fuel, EMI, penalties and repairs, so a rider can't tell whether an extra shift is worth it, and with no records, lenders see "no income proof". Expense apps get abandoned within days because they need typing, English and free hands.

## Run it
Needs Node 18+ and **Chrome or Edge** (Android Chrome is the target device).

```bash
npm install
npm start
# open http://localhost:8080 and allow the microphone
```

No API keys, no `.env`, no accounts, no paid services. `localhost` counts as a secure context, so the microphone works without HTTPS.

**Deploying:** `public/` is fully static (all data lives in the browser), so it can go on any static host (Netlify, GitHub Pages, Vercel, Cloudflare Pages). The host must serve **HTTPS** or the browser will block the microphone.

## Try it (say these)
1. Pick Hindi or English. Tap the mic and say **"Aaj Zomato se 1500 aaye, petrol 250 gaya."**
2. It answers *"Zomato से 1500 रुपये आए, पेट्रोल पर 250 रुपये खर्च हुए. क्या यह सही है?"* and shows the cards. It starts listening again by itself.
3. Say **"haan"**. It saves to IndexedDB, updates the dashboard and says *"आज की कुल कमाई 1500 रुपये है. पेट्रोल पर 250 रुपये खर्च हुए. आपका टेक-होम 1250 रुपये है."*
4. Ask: **"Aaj ka hisaab batao"**, **"Kitna petrol par kharch hua?"**, **"Is hafte kitna bacha?"**, **"Which platform earned me more?"**, **"Show my monthly report"**.
5. Correct by voice: log something, say **"nahi"**, then **"Petrol 350 tha"**, **"Income 1600 thi"** or **"Platform Swiggy tha"**.
6. Other phrases that parse: *"Petrol mein 300 kharch hue"*, *"Aaj Swiggy se 1800 kamaye aur 250 petrol laga"*, *"100 rupaye bonus mila"*, *"Rapido se 700 aaye aur 100 khana khaya"*, *"Aaj 200 rupees parking mein gaye"*, *"kal 500 petrol laga"*.

Three days of **sample data** are preloaded on first run so reports work immediately. They are marked `SAMPLE` everywhere, can be removed with one button, and are **never** included in the income statement.

## Conversation state machine
`IDLE → LISTENING → PROCESSING → (CLARIFICATION) → CONFIRMATION ⇄ CORRECTION → SAVING → IDLE`, plus `REPORTING` for questions and `ERROR` when a save fails. `conversation.js` is pure logic with no DOM, speech or storage, so it is unit-tested directly.

- The app always knows what it expects next, so "haan" confirms the pending transaction instead of being parsed as a new one.
- It asks **one** question at a time: platform first, then expense category. After two unknown answers (or "pata nahi") it records an explicit **Other** rather than blocking.
- **Nothing is saved without an explicit yes** (spoken or the big ✓ button). "Cancel" or "rehne do" discards. "Dobara" repeats the read-back.
- **Duplicate recognition events** are ignored (same text within 1.5 s, and input is ignored while `SAVING`), so one "haan" cannot create two records.
- Tapping the mic while the app is speaking **interrupts** it.
- "Saved" is spoken **only after IndexedDB confirms the write**. If the write fails the app says so, enters `ERROR`, keeps the pending transaction, and saying "haan" retries.

## Accounting (`calculator.js`)
```
Net take-home = earnings + bonuses − expenses
```
- Penalties and platform deductions are **tracked separately**. By default a penalty is assumed to be already deducted from the payout the rider reports, so it is **not subtracted twice**. Only a penalty explicitly marked `deducted: false` reduces take-home.
- **Platform comparison is by net contribution**, never gross alone. Each day's expenses are split across that day's platforms in proportion to what each one paid (so petrol logged in a separate sentence still counts). Expenses on a day with no earnings logged stay in a separate "shared" line instead of being guessed onto a platform. This is an allocation, not a measurement: a rider who burns more fuel on one platform's long trips will not see that here.
- The 30-day **income statement** (period, earnings, bonuses, expenses, net, platform breakdown, daily records) is labelled *"Self-declared income statement – based on user-entered records. Not independently verified."* It has a print/PDF layout and CSV export, and excludes sample data.

## When things go wrong
| Situation | Behaviour |
|---|---|
| Low recognition confidence (< 0.45) | Doesn't guess. "आवाज़ साफ़ नहीं आई, दोबारा बोलिए", 🔇 badge, listens again. |
| Two failures in a row (noise or not understood) | Opens a big-button manual panel (platform chips + numeric fields) that feeds the **same confirmation step**. |
| Accents / misheard words | Requests 3 recogniser alternatives and picks the one that parses into something meaningful. |
| Mixed languages in one sentence | Devanagari, Roman Hindi, Hinglish and English all parse; loan words (petrol, order, cancel, bonus) and platform names work in any language. |
| Silence | "मैं सुन रहा हूँ" once, then stops listening. |
| Unusually high amount (petrol > ₹1,500, other expense > ₹3,000, income > ₹8,000) | Asks "इतना ज़्यादा?" before the normal confirmation. |
| Negative amount ("minus 300") | Refused: "रकम सही नहीं लगी". |
| Mic blocked / no speech recognition / unsupported language | Says so and moves focus to the text box, which uses the same pipeline. |
| Corrupted IndexedDB record | Skipped and counted; the user is told how many. The rest still load. |
| IndexedDB unavailable | Clear notice; nothing is claimed as saved. |

## Privacy
- Records are stored **only in this browser's IndexedDB**. The Express server only serves static files and never receives financial data.
- No account, no analytics, no personal information collected.
- **Export** (JSON, CSV) and **Delete all data** are in the footer.
- **Speech recognition is done by your browser.** In Chrome and Edge it can send audio to the browser vendor's online speech service, so voice data does **not** always stay on the device. This is stated in the app footer.
- Safety: the app shows "use only when safely parked; do not use while riding or driving".

## Languages
| Language | Status |
|---|---|
| Hindi (Devanagari) | Primary, tested in parser and conversation tests |
| English (India) | Primary, tested |
| Hinglish (Roman Hindi) | Primary, tested. Listens as Hindi, replies in Roman letters |
| Telugu | **Progressive support, not native-speaker tested.** Works mostly through digits and loan words (petrol, Zomato). Replies and labels need review by a native speaker. |

## Project layout
```
public/
  index.html  css/style.css  assets/logo.svg
  js/
    parser.js        rule-based multilingual transaction parser (browser + Node)
    calculator.js    take-home, penalty rule, category and platform totals
    reports.js       daily / weekly / category / platform / 30-day statement, CSV
    conversation.js  the state machine (pure logic)
    language.js      spoken replies and UI text: hi, en, hinglish, te
    database.js      IndexedDB (add resolves only on transaction complete)
    voice.js         Web Speech API wrapper (recognition + synthesis)
    app.js           UI and orchestration
server.js            Express static server
tests/               node:test unit tests + tests/e2e/run-e2e.js
```
The parser is deterministic and rule-based (no LLM, no network), so it is fast, free and testable. Its limit is phrasing: it handles the sentence shapes riders use, Hindi number words ("ek hazaar chaar sau pachaas", "dedh hazaar") and English ones, but unusual phrasing falls back to a re-ask rather than a guess.

## Testing: what was and was not verified
```bash
npm test           # 59 unit tests (node:test): parser, calculator, conversation, language
npm run test:e2e   # 36 browser-level checks (jsdom, fake IndexedDB, scripted fake microphone)
```
**Verified (automated):**
- Parser: income, expense, multiple items per sentence, bonus, Hindi/English number words, Hinglish vs Devanagari, all six platforms, all categories, missing platform/category, invalid and negative amounts, correction fragments, commands, dates, report intents.
- Calculator: net take-home, penalty not double-counted (and `deducted:false` penalties are), category breakdown, net-based platform ranking where the gross leader is NOT the net leader, expense allocation that sums exactly, shared expenses, corrupted-record validation.
- Conversation: confirmation, one-question-at-a-time clarification, corrections, cancel/repeat, implausible amounts, duplicate events, save failure and retry.
- End to end (the 14-step Definition of Done): sentence → read-back → "haan" → record in IndexedDB → dashboard → spoken take-home → "Aaj ka hisaab batao" → **close and reopen** → records still present. Also tested: DB write failure, duplicate events, corrupt record, delete-all, auto-resume listening, low-confidence audio, silence, mic denied, no speech recognition.
- Run in real headless **Chromium at 390 px width** (touch emulation, typed input) against the Express server: the Definition-of-Done sentence, read-back, "haan", dashboard update, spoken take-home, "Aaj ka hisaab batao", **page reload with the take-home still ₹1,250 from real IndexedDB**, category and platform queries, a spoken correction in English, no horizontal scroll, the statement showing only real (non-sample) records, and no console errors.

**Not verified (please test before relying on them):**
- **Real speech recognition and real voices.** The automated tests script the recogniser, so actual accuracy on Indian accents, background noise and Hindi number words is untested. Real recogniser output (digits vs words, spelling of platform names) may differ from the test scripts.
- **Android Chrome on a real device.** Layout was checked at phone width in desktop Chromium only.
- Telugu with native speakers.
- Text-to-speech voice availability: on devices without a Hindi or Telugu voice the browser falls back to another voice, or the reply is shown but not spoken.

## Known limitations
- Chrome and Edge only for voice. Firefox has no speech recognition; typing still works.
- Speech recognition needs an internet connection in Chrome/Edge.
- "kal" is read as *yesterday* (it can also mean *tomorrow* in Hindi); the read-back states the date so the rider can correct it.
- Numbers below 10 are ignored as amounts, to avoid mistaking counts ("do order cancel") for money.
- Self-declared statements are not accepted as proof by lenders by themselves; verification against payout screenshots and bank credits is future work.

## Roadmap
1. WhatsApp voice-note and phone-call channels (same parser, server-side speech-to-text) so no install is needed.
2. Payout screenshot reading to cross-check spoken numbers.
3. Lender-ready verified statements with NBFC / cooperative bank partners.
4. Native-speaker reviewed Telugu, Tamil, Bengali and Marathi.
