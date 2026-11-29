/* Kamai Bol: deterministic multilingual utterance parser (no network, no LLM).
 * Input : what the rider said, as text from speech recognition or the type box.
 * Output: structured entities (income, bonus, expense + category, penalty, deduction, cancels,
 *         platform, date) or an intent (report / repeat / cancel) or a yes/no answer.
 * Runs in the browser and in Node (tests).
 * Languages: Hindi (Devanagari + Roman), Hinglish, English, Telugu (digits + basic number words).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KamaiParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Normalise spelling so "aaya"/"aya", "paanch"/"panch" match; strip nukta so ज़/ज match.
  function key(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/़/g, '')
      .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ii/g, 'i');
  }

  const UNIT = new Map(), MULT = new Map(), FRAC = new Map(), PLAT = new Map(), CAT = new Map();
  const SETS = {};
  function setOf(name, words) {
    const s = SETS[name] || (SETS[name] = new Set());
    words.split(/\s+/).filter(Boolean).forEach((w) => s.add(key(w)));
  }

  // ---- number words ----
  const NUMS = [
    [0, 'shunya zero'], [1, 'ek one'], [2, 'do two'], [3, 'teen three'], [4, 'char four'],
    [5, 'panch paanch five'], [6, 'chhe chhah che chah six'], [7, 'saat seven'], [8, 'aath eight'],
    [9, 'nau nine'], [10, 'das ten'], [11, 'gyarah giyarah eleven'], [12, 'barah twelve'],
    [13, 'terah tehrah thirteen'], [14, 'chaudah fourteen'], [15, 'pandrah fifteen'],
    [16, 'solah sixteen'], [17, 'satrah seventeen'], [18, 'atharah eighteen'],
    [19, 'unnis unees nineteen'], [20, 'bees twenty'], [21, 'ikkis ikkees'], [22, 'baais bais'],
    [23, 'teis tevis'], [24, 'chaubis chaubees'], [25, 'pachchis pachis pachees'],
    [26, 'chhabbis chabbis'], [27, 'sattais'], [28, 'atthais'], [29, 'unatis unattis'],
    [30, 'tees thirty'], [31, 'ikatis'], [32, 'battis'], [33, 'taintis'], [34, 'chauntis'],
    [35, 'paintis'], [36, 'chhattis chattis'], [37, 'saintis'], [38, 'adtis'], [39, 'untalis'],
    [40, 'chalis forty'], [41, 'iktalis'], [42, 'bayalis'], [43, 'taintalis'],
    [44, 'chavalis chauvalis'], [45, 'paintalis'], [46, 'chhiyalis'], [47, 'saintalis'],
    [48, 'adtalis'], [49, 'unchas'], [50, 'pachas pachaas fifty'], [51, 'ikyavan'],
    [52, 'bavan baavan'], [53, 'tirpan'], [54, 'chauvan'], [55, 'pachpan'], [56, 'chhappan'],
    [57, 'sattavan'], [58, 'atthavan'], [59, 'unsath'], [60, 'sath sixty'], [61, 'iksath'],
    [62, 'basath'], [63, 'tirsath'], [64, 'chausath'], [65, 'painsath'], [66, 'chhiyasath'],
    [67, 'sadsath'], [68, 'adsath'], [69, 'unhattar'], [70, 'sattar seventy'], [71, 'ikhattar'],
    [72, 'bahattar'], [73, 'tihattar'], [74, 'chauhattar'], [75, 'pachhattar'],
    [76, 'chhihattar'], [77, 'satattar'], [78, 'athattar'], [79, 'unyasi'], [80, 'assi eighty'],
    [81, 'ikyasi'], [82, 'bayasi'], [83, 'tirasi'], [84, 'chaurasi'], [85, 'pachasi'],
    [86, 'chhiyasi'], [87, 'sattasi'], [88, 'atthasi'], [89, 'navasi'], [90, 'nabbe ninety'],
    [91, 'ikyanve'], [92, 'banve'], [93, 'tiranve'], [94, 'chauranve'], [95, 'panchanve'],
    [96, 'chhiyanve'], [97, 'sattanve'], [98, 'atthanve'], [99, 'ninyanve'],
    // Devanagari number words
    [1, 'एक'], [2, 'दो'], [3, 'तीन'], [4, 'चार'], [5, 'पांच पाँच'], [6, 'छह छः छे'], [7, 'सात'],
    [8, 'आठ'], [9, 'नौ'], [10, 'दस'], [11, 'ग्यारह'], [12, 'बारह'], [13, 'तेरह'], [14, 'चौदह'],
    [15, 'पंद्रह पन्द्रह'], [16, 'सोलह'], [17, 'सत्रह'], [18, 'अठारह'], [19, 'उन्नीस'],
    [20, 'बीस'], [25, 'पच्चीस'], [30, 'तीस'], [40, 'चालीस'], [50, 'पचास'], [60, 'साठ'],
    [70, 'सत्तर'], [75, 'पचहत्तर'], [80, 'अस्सी'], [90, 'नब्बे'],
    // Telugu basic number words (digits are what speech engines usually return)
    [1, 'ఒకటి'], [2, 'రెండు'], [3, 'మూడు'], [4, 'నాలుగు'], [5, 'ఐదు'], [6, 'ఆరు'], [7, 'ఏడు'],
    [8, 'ఎనిమిది'], [9, 'తొమ్మిది'], [10, 'పది'], [20, 'ఇరవై'], [30, 'ముప్పై'], [40, 'నలభై'],
    [50, 'యాభై'], [60, 'అరవై'], [70, 'డెబ్బై'], [80, 'ఎనభై'], [90, 'తొంభై']
  ];
  NUMS.forEach(([v, words]) => words.split(/\s+/).forEach((w) => UNIT.set(key(w), v)));
  [[100, 'sau hundred सौ వంద వందలు నూరు'], [1000, 'hazar hazaar hajar hajaar thousand हजार हज़ार వెయ్యి వేలు'],
   [100000, 'lakh lac lakhs लाख లక్ష']].forEach(([v, ws]) => ws.split(/\s+/).forEach((w) => MULT.set(key(w), v)));
  [[1.5, 'dedh डेढ'], [2.5, 'dhai dhaai ढाई'], [1.25, 'sawa सवा']].forEach(([v, ws]) =>
    ws.split(/\s+/).forEach((w) => FRAC.set(key(w), v)));

  // ---- platforms ----
  const PLATFORMS = {
    Zomato: 'zomato zometo jomato zomatto जोमैटो जोमाटो ज़ोमैटो ज़ोमेटो जोमेटो జొమాటో',
    Swiggy: 'swiggy swigy swiggi स्विगी स्विग्गी స్విగ్గీ స్విగ్గి',
    Rapido: 'rapido रैपिडो रेपिडो रापिडो ర్యాపిడో',
    Porter: 'porter पोर्टर పోర్టర్',
    Uber: 'uber ऊबर उबर ఉబర్',
    Ola: 'ola ओला ఓలా',
    Blinkit: 'blinkit blinket ब्लिंकिट',
    Zepto: 'zepto jepto ज़ेप्टो जेप्टो',
    Amazon: 'amazon अमेज़न अमेजन',
    Flipkart: 'flipkart फ्लिपकार्ट'
  };
  Object.keys(PLATFORMS).forEach((n) => PLATFORMS[n].split(/\s+/).forEach((w) => PLAT.set(key(w), n)));

  // ---- expense categories (ids match the spec list) ----
  const CATEGORIES = {
    Fuel: 'petrol diesel fuel cng charging पेट्रोल डीजल डीज़ल ईंधन चार्जिंग పెట్రోల్ డీజిల్ ఛార్జింగ్',
    Food: 'khana chai nashta food lunch dinner breakfast खाना चाय नाश्ता భోజనం టిఫిన్ టీ',
    Maintenance: 'maintenance service servicing oil wash washing tyre tire मेंटेनेंस सर्विस सर्विसिंग ऑयल सర్వీస్ మెయింటెనెన్స్',
    Recharge: 'recharge रिचार्ज రీఛార్జ్',
    Parking: 'parking toll पार्किंग टोल పార్కింగ్ టోల్',
    EMI: 'emi kist किस्त ईएमआई ఈఎంఐ కిస్తీ',
    Repairs: 'repair repairs puncture mechanic garage मरम्मत पंचर रिपेयर మరమ్మతు రిపేర్ పంక్చర్',
    Other: 'challan चालान చలాన్'
  };
  Object.keys(CATEGORIES).forEach((c) => CATEGORIES[c].split(/\s+/).forEach((w) => CAT.set(key(w), c)));

  // ---- keyword sets ----
  setOf('income', 'aya aye ayi ae mila mile mili kamaya kamaye kamai earned earning earnings income payout got received कमाई कमाया कमाये आए आये आया आई आयी मिला मिले मिली इनकम इन्कम వచ్చింది వచ్చాయి వచ్చినవి ఆదాయం సంపాదించాను సంపాదన');
  setOf('bonus', 'bonus incentive incentives tip बोनस इंसेंटिव टिप బోనస్ ఇన్సెంటివ్');
  setOf('expGeneric', 'gaya gayi gaye laga lagi lage kharcha kharch kharche kharchi expense expenses spent spend खर्चा खर्च खर्चे गया गई गए गये लगा लगे लगी ఖర్చు ఖర్చయింది ఖర్చయ్యాయి ఖర్చైంది');
  setOf('penalty', 'penalty penalties fine jurmana penelty पेनल्टी पेनाल्टी जुर्माना పెనాల్టీ జరిమానా');
  setOf('deduction', 'deduction deductions deducted commission kata kate kati katauti कटा कटे कटी कटौती कमीशन డిడక్షన్ కమిషన్');
  setOf('cancel', 'cancel cancelled canceled cancellation cancelation cancels कैंसिल कैंसल रद्द radd క్యాన్సిల్ రద్దు');
  setOf('countNoun', 'order orders trip trips ride rides delivery deliveries drop drops ऑर्डर आर्डर ऑर्डर्स ट्रिप राइड डिलीवरी ఆర్డర్ ఆర్డర్లు');
  SETS.cancel.forEach((w) => SETS.countNoun.add(w));
  setOf('orderNoun', 'order orders trip trips ride rides delivery deliveries ऑर्डर आर्डर ट्रिप राइड డెలివరీ ఆర్డర్');
  setOf('happened', 'hua hue hui huye हुआ हुए हुई हुये');
  setOf('connect', 'aur and और ऑर');
  setOf('stopMoney', 'rs rupaye rupees rupee rupaya rupiye rupay inr रुपये रुपए रुपया రూపాయలు రూపాయి');
  setOf('yes', 'ha han hanji haan ji sahi theek thik ok okay yes yeah yep correct right sure bilkul हाँ हां हा जी सही ठीक ओके बिल्कुल అవును సరే సరైనది');
  setOf('no', 'nahi nahin nai na galat no nope wrong नहीं नही ना गलत नो కాదు లేదు తప్పు');
  setOf('cancelCmd', 'cancel stop ruko band chhodo chodo rehne rahne forget रुको बंद छोड़ो छोडो रहने रद्द ఆపు వద్దు');
  setOf('repeat', 'repeat dobara dubara phir fir again दोबारा दुबारा फिर మళ్ళీ మరోసారి');
  setOf('other', 'other others anya dusra dusri koi अन्य दूसरा दूसरी कोई ఇతర మరొకటి');
  setOf('yesterday', 'kal yesterday कल నిన్న');
  setOf('dayBefore', 'parso parson परसों');
  setOf('week', 'hafte hafta week weekly हफ्ते हफ्ता हफ़्ते सप्ताह వారం');
  setOf('month', 'mahine mahina month monthly महीने महीना మాసం నెల');
  setOf('today', 'aaj today आज ఈరోజు ఇవాళ');
  setOf('negative', 'minus negative माइनस ऋण');
  setOf('statement', 'proof statement certificate प्रूफ स्टेटमेंट प्रमाण స్టేట్మెంట్');
  setOf('earnWord', 'earn earned earning kamaya kamaye kamai कमाया कमाये कमाई సంపాదించాను ఆదాయం');
  setOf('summary', 'hisab hisaab summary bacha bachi bachat kitna kitni total report take-home takehome balance हिसाब बचत बचा बची कितना कितनी रिपोर्ट లెక్క మిగిలింది ఎంత');
  setOf('howMuch', 'how much kitna kitni कितना कितनी ఎంత');
  setOf('more', 'more zyada jyada best most higher ज़्यादा ज्यादा ఎక్కువ');
  setOf('help', 'help madad मदद సహాయం');
  const PLATFORM_PREFIXES = ['platform', 'plateform', 'प्लेटफॉर्म', 'प्लेटफार्म', 'प्लैटफॉर्म', 'ప్లాట్'].map(key);

  // ---- tokenising ----
  function tokenize(text) {
    let s = String(text).toLowerCase().normalize('NFD').replace(/़/g, '');
    s = s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));   // Devanagari digits
    s = s.replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 0x0C66));   // Telugu digits
    while (/(\d),(\d{3})/.test(s)) s = s.replace(/(\d),(\d{3})/g, '$1$2');        // 1,450 -> 1450
    s = s.replace(/₹/g, ' ');
    const raw = s.match(/[ऀ-ॿఀ-౿]+|[a-z]+|\d+(?:\.\d+)?/g) || [];
    return raw.map((t) => (/^\d/.test(t) ? t : key(t))).filter((t) => !SETS.stopMoney.has(t));
  }

  // ---- number runs ("ek hazaar char sau pachas" -> 1450) ----
  const isDigit = (t) => /^\d/.test(t);
  const isNum = (t) => isDigit(t) || UNIT.has(t) || MULT.has(t) || FRAC.has(t);

  function canJoin(prev, cur) {
    const pd = isDigit(prev), cd = isDigit(cur);
    if (pd && cd) return false;
    if (MULT.has(cur)) return true;
    if (FRAC.has(cur)) return MULT.has(prev);
    if (MULT.has(prev)) return true;
    if (UNIT.has(prev) && UNIT.has(cur) && !cd) {
      const pv = UNIT.get(prev), cv = UNIT.get(cur);
      return pv >= 20 && pv % 10 === 0 && cv > 0 && cv < 10;
    }
    return false;
  }
  function findRuns(tokens) {
    const runs = [];
    let i = 0;
    while (i < tokens.length) {
      if (!isNum(tokens[i])) { i++; continue; }
      let j = i;
      while (j + 1 < tokens.length) {
        const nxt = tokens[j + 1];
        if (SETS.connect.has(nxt) && MULT.has(tokens[j]) && j + 2 < tokens.length &&
            isNum(tokens[j + 2]) && !MULT.has(tokens[j + 2])) { j += 2; continue; }
        if (isNum(nxt) && canJoin(tokens[j], nxt)) { j += 1; continue; }
        break;
      }
      runs.push({ s: i, e: j });
      i = j + 1;
    }
    return runs;
  }
  function evalRun(toks) {
    let total = 0, cur = 0, set = false;
    for (const t of toks) {
      if (SETS.connect.has(t)) continue;
      if (isDigit(t)) { cur += parseFloat(t); set = true; }
      else if (UNIT.has(t)) { cur += UNIT.get(t); set = true; }
      else if (FRAC.has(t)) { cur += FRAC.get(t); set = true; }
      else if (MULT.has(t)) {
        const m = MULT.get(t);
        if (m === 100) cur = (set ? cur : 1) * 100;
        else { total += (set ? cur : 1) * m; cur = 0; }
        set = true;
      }
    }
    return Math.round(total + cur);
  }

  const dist = (i, r) => (i < r.s ? r.s - i : i - r.e);
  // When two keywords are equally close to a number, the more specific role wins.
  const PRIORITY = { expense: 0, penalty: 1, deduction: 1, bonus: 2, income: 3 };
  // A specific category (petrol) beats penalty words; a generic expense verb ("laga", "gaya") loses to them: "penalty 50 laga".
  const prio = (k) => (k.type === 'expense' && !k.cat ? 1.5 : PRIORITY[k.type]);
  const MAX_AMOUNT = 1000000;

  // ---- main parse ----
  function parse(text) {
    const raw = String(text || '');
    const tokens = tokenize(raw);
    const runs = findRuns(tokens).map((r) => Object.assign(r, { value: evalRun(tokens.slice(r.s, r.e + 1)) }));
    const has = (name) => tokens.some((t) => SETS[name].has(t));

    // 1. counts (orders / cancels) vs money
    let cancels = 0, orders = 0, cancelFromCount = false;
    for (const r of runs) {
      const nxt = [tokens[r.e + 1], tokens[r.e + 2]];
      if (Number.isInteger(r.value) && r.value > 0 && r.value <= 60 && nxt.some((t) => t && SETS.countNoun.has(t))) {
        r.kind = 'count';
        if (tokens.slice(r.e + 1, r.e + 4).some((t) => SETS.cancel.has(t))) { cancels += r.value; cancelFromCount = true; }
        else orders += r.value;
      } else r.kind = r.value >= 10 ? 'money' : 'ignore';
    }

    // 2. invalid amounts
    const invalid = [];
    if (/(^|[\s(])[-−–]\s*\d/.test(raw) || has('negative')) invalid.push('negative');
    if (runs.some((r) => r.kind !== 'count' && r.value === 0)) invalid.push('zero');
    if (runs.some((r) => r.value > MAX_AMOUNT)) invalid.push('huge');
    runs.forEach((r) => { if (r.value === 0 || r.value > MAX_AMOUNT) r.kind = 'ignore'; });

    // 3. keywords claim their nearest number (within 3 tokens)
    const kws = [];
    tokens.forEach((t, idx) => {
      if (CAT.has(t)) kws.push({ idx, type: 'expense', cat: CAT.get(t) });
      else if (SETS.expGeneric.has(t)) kws.push({ idx, type: 'expense', cat: null });
      if (SETS.penalty.has(t)) kws.push({ idx, type: 'penalty' });
      if (SETS.deduction.has(t)) kws.push({ idx, type: 'deduction' });
      if (SETS.bonus.has(t)) kws.push({ idx, type: 'bonus' });
      if (SETS.income.has(t)) kws.push({ idx, type: 'income' });
    });
    const claimed = new Map();
    const claim = (ri, kw) => { if (!claimed.has(ri)) claimed.set(ri, []); claimed.get(ri).push(kw); };
    const ties = [];
    for (const kw of kws) {
      let bestD = 99, best = [];
      runs.forEach((r, ri) => {
        if (r.kind !== 'money') return;
        const d = dist(kw.idx, r);
        if (d < bestD) { bestD = d; best = [ri]; } else if (d === bestD) best.push(ri);
      });
      if (bestD > 3 || !best.length) continue;
      if (best.length === 1) claim(best[0], kw); else ties.push({ kw, cands: best });
    }
    for (const { kw, cands } of ties) {
      const sameType = cands.filter((ri) => (claimed.get(ri) || []).some((k) => k.type === kw.type));
      const empty = cands.filter((ri) => !(claimed.get(ri) || []).length);
      let pick;
      if (empty.length === 1) pick = empty[0];            // "petrol 200, khana 80": khana takes the number petrol has not
      else if (sameType.length === 1) pick = sameType[0];
      else pick = (kw.type === 'income' || kw.type === 'bonus') ? cands[0] : cands[cands.length - 1];
      claim(pick, kw);
    }

    // 4. platforms
    const plats = [];
    tokens.forEach((t, idx) => { if (PLAT.has(t)) plats.push({ idx, name: PLAT.get(t) }); });
    const platformsSeen = [...new Set(plats.map((p) => p.name))];
    const nearestRun = (idx) => {
      let best = -1, bd = 99;
      runs.forEach((r, ri) => { if (r.kind !== 'money') return; const d = dist(idx, r); if (d < bd) { bd = d; best = ri; } });
      return { ri: best, d: bd };
    };

    // 5. roles
    const out = { incomes: [], bonuses: [], expenses: [], penalties: [], cancels: 0, orders, unassigned: [] };
    const platRuns = [];   // income + bonus runs, to attach a platform
    runs.forEach((r, ri) => {
      if (r.kind !== 'money') return;
      const list = (claimed.get(ri) || []).map((k) => Object.assign({ d: dist(k.idx, r) }, k))
        .sort((a, b) => a.d - b.d || prio(a) - prio(b));
      let role = null, category = null;
      if (list.length) {
        role = list[0].type;
        if (role === 'expense') {
          const specific = list.find((k) => k.type === 'expense' && k.cat);
          category = specific ? specific.cat : null;      // null = category unknown, app will ask
        }
      } else if (plats.some((p) => { const n = nearestRun(p.idx); return n.ri === ri && n.d <= 3; })) {
        role = 'income';
      }
      if (role === 'expense') out.expenses.push({ category, amount: r.value });
      else if (role === 'penalty') out.penalties.push({ amount: r.value, deducted: true, platform: null });
      else if (role === 'deduction') out.penalties.push({ amount: r.value, deducted: true, kind: 'deduction', platform: null });
      else if (role === 'bonus') { const b = { platform: null, amount: r.value }; out.bonuses.push(b); platRuns.push({ run: r, item: b }); }
      else if (role === 'income') { const inc = { platform: null, amount: r.value }; out.incomes.push(inc); platRuns.push({ run: r, item: inc }); }
      else out.unassigned.push(r.value);
    });

    // 6. platform for each income / bonus
    plats.forEach((p) => {
      let best = null, bd = 7;
      platRuns.forEach((x) => { if (x.item.platform) return; const d = dist(p.idx, x.run); if (d < bd) { bd = d; best = x; } });
      if (best) best.item.platform = p.name;
    });
    if (platformsSeen.length === 1) {
      const only = platformsSeen[0];
      if (platRuns.length === 1 && !platRuns[0].item.platform) platRuns[0].item.platform = only;
      out.penalties.forEach((x) => { x.platform = only; });
    }

    // 7. cancellations: "ek order cancel hua" is a count; a bare "cancel" is a command
    const moneyEntities = out.incomes.length + out.bonuses.length + out.expenses.length + out.penalties.length;
    const cancelTok = has('cancel');
    out.cancelCmd = false;
    if (cancelFromCount) out.cancels = cancels;
    else if (cancelTok && (moneyEntities || has('happened') || has('orderNoun'))) out.cancels = 1;
    else if (cancelTok || has('cancelCmd')) out.cancelCmd = !moneyEntities;

    out.platforms = platformsSeen;
    out.categories = [...new Set(tokens.filter((t) => CAT.has(t)).map((t) => CAT.get(t)))];
    out.other = has('other');
    out.invalidReasons = invalid;
    out.invalid = invalid.length ? invalid[0] : null;      // falsy when the amounts are fine
    out.hasEntities = !!(moneyEntities || out.cancels);
    // dayOffset: how many days back the entry belongs to ("kal" = -1). Positive 1 / 2 in language.js means yesterday / day before.
    out.dayOffset = out.hasEntities ? (has('dayBefore') ? 2 : has('yesterday') ? 1 : 0) : 0;
    out.type = !out.hasEntities ? null
      : (out.expenses.length && !(out.incomes.length + out.bonuses.length)) ? 'expense'
      : (out.incomes.length + out.bonuses.length && !out.expenses.length) ? 'income'
      : (out.incomes.length + out.bonuses.length) ? 'mixed' : 'other';
    out.yesno = yesNo(tokens);
    out.repeat = !out.hasEntities && has('repeat');
    out.command = out.cancelCmd ? 'cancel' : out.repeat ? 'repeat' : null;
    const intent = out.hasEntities ? null : detectIntent(tokens, out);
    out.intent = intent ? intent.intent : null;
    out.period = intent ? intent.period : null;
    out.focus = intent ? intent.focus : null;
    out.category = intent ? intent.category : null;
    out.tokens = tokens;
    return out;
  }

  function yesNo(tokens) {
    if (tokens.some((t) => SETS.no.has(t))) return 'no';
    if (tokens.some((t) => SETS.yes.has(t))) return 'yes';
    return null;
  }

  function periodOf(tokens) {
    if (tokens.some((t) => SETS.month.has(t))) return 'month';
    if (tokens.some((t) => SETS.week.has(t))) return 'week';
    if (tokens.some((t) => SETS.yesterday.has(t))) return 'yesterday';
    return 'today';
  }

  function detectIntent(tokens, parsed) {
    const has = (name) => tokens.some((t) => SETS[name].has(t));
    const period = periodOf(tokens);
    const res = (intent, extra) => Object.assign({ intent, period, focus: null, category: null }, extra || {});
    if (parsed.cancelCmd || parsed.repeat) return null;      // handled as commands by the conversation
    if (has('statement') || has('month')) return res('statement', { period: 'month' });      // statement and monthly report share one view
    if (tokens.some((t) => PLATFORM_PREFIXES.some((p) => t.startsWith(p)))) return res('best_platform', { period: 'week' });
    if (parsed.platforms.length && has('more')) return res('best_platform', { period: 'week' });
    if (parsed.categories.length && (has('howMuch') || has('expGeneric') || tokens.length <= 6)) return res('category_spend', { category: parsed.categories[0] });
    if (has('yesterday')) return null;                      // yesterday's report is not offered: never answer it with today's numbers
    if (has('week')) return res('summary_week', { period: 'week' });
    if (has('summary') || has('earnWord') || has('howMuch')) {
      return res('summary_today', { focus: has('earnWord') && !tokens.some((t) => /^bacha|^bachat|^bachi$/.test(t)) ? 'earn' : 'net' });
    }
    if (has('help')) return res('help');
    return null;
  }

  return { parse, tokenize, evalRun, key, yesNo, detectIntent, MAX_AMOUNT,
           PLATFORM_NAMES: Object.keys(PLATFORMS).concat(['Other']),
           CATEGORY_IDS: ['Fuel', 'Food', 'Maintenance', 'Recharge', 'Parking', 'EMI', 'Repairs', 'Other'] };
});
