/* Kamai Bol: spoken replies and UI labels.
 * Languages: Hindi (hi), English (en), Hinglish (hinglish: Hindi in Roman letters), Telugu (te).
 * Hindi/English/Hinglish are the primary languages. Telugu is PROGRESSIVE support: speech recognition
 * mostly works through digits and loan words (petrol, Zomato), and the replies need native-speaker review.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KamaiLang = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // rec = language the speech recogniser listens in; tts = language the voice speaks in.
  // Hinglish: riders speak Hindi with English words, so we listen in hi-IN, but reply in Roman letters, which an en-IN voice reads best.
  const LANGS = {
    hi: { label: 'हिंदी', rec: 'hi-IN', tts: 'hi-IN', tested: true },
    en: { label: 'English', rec: 'en-IN', tts: 'en-IN', tested: true },
    hinglish: { label: 'Hinglish', rec: 'hi-IN', tts: 'en-IN', tested: true },
    te: { label: 'తెలుగు', rec: 'te-IN', tts: 'te-IN', tested: false }
  };

  const CAT = {
    Fuel: { hi: 'पेट्रोल', en: 'petrol', hinglish: 'petrol', te: 'పెట్రోల్' },
    Charging: { hi: 'चार्जिंग', en: 'charging', hinglish: 'charging', te: 'ఛార్జింగ్' },
    Repair: { hi: 'मरम्मत', en: 'repair', hinglish: 'repair', te: 'రిపేర్' },
    Food: { hi: 'खाना', en: 'food', hinglish: 'khana', te: 'భోజనం' },
    Parking: { hi: 'पार्किंग', en: 'parking', hinglish: 'parking', te: 'పార్కింగ్' },
    EMI: { hi: 'ईएमआई', en: 'EMI', hinglish: 'EMI', te: 'EMI' },
    Recharge: { hi: 'रिचार्ज', en: 'recharge', hinglish: 'recharge', te: 'రీఛార్జ్' },
    Challan: { hi: 'चालान', en: 'challan', hinglish: 'challan', te: 'చలాన్' },
    Penalty: { hi: 'पेनल्टी', en: 'penalty', hinglish: 'penalty', te: 'పెనాల్టీ' },
    Other: { hi: 'अन्य खर्चा', en: 'other expenses', hinglish: 'dusra kharcha', te: 'ఇతర ఖర్చు' }
  };
  const catName = (c, l) => (CAT[c || 'Other'] || CAT.Other)[l];

  // ---------------- spoken replies ----------------
  const T = {
    hi: {
      income: (p, a) => (p ? `${p} से ${a} रुपये आए` : `${a} रुपये आए`),
      bonus: (a) => `${a} रुपये बोनस`,
      expense: (c, a) => `${c} पर ${a} रुपये खर्च हुए`,
      penalty: (a) => `पेनल्टी ${a} रुपये`,
      cancels: (n) => `${n} ऑर्डर कैंसिल`,
      day: (o) => (o === 1 ? 'कल का हिसाब' : 'परसों का हिसाब'),
      confirm: (parts) => `${parts.join(', ')}. क्या यह सही है?`,
      tooMuch: (label, a) => `इतना ज़्यादा? ${label} ${a} रुपये. क्या यह सही है?`,
      saved: (o) => `आज की कुल कमाई ${o.inc} रुपये है. ` + (o.exp ? (o.cat ? `${o.cat} पर ${o.exp} रुपये खर्च हुए. ` : `कुल खर्चा ${o.exp} रुपये. `) : '') + `आपका टेक-होम ${o.net} रुपये है.`,
      retry: 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए.',
      notUnderstood: 'समझ नहीं आया. ऐसे बोलिए: ज़ोमैटो से 1200 आए, पेट्रोल 300.',
      askPlatform: 'यह कमाई किस प्लेटफ़ॉर्म से हुई?',
      askCategory: 'यह खर्चा किस चीज़ पर हुआ?',
      askChange: 'कौन सी जानकारी बदलनी है? जैसे: पेट्रोल 350 था.',
      nudge: 'मैं सुन रहा हूँ.',
      fallbackOffer: 'आवाज़ साफ़ नहीं आ रही. आप नंबर यहाँ डाल सकते हैं.',
      discarded: 'ठीक है, रद्द कर दिया.',
      invalidAmount: 'रकम सही नहीं लगी. कृपया दोबारा बताइए.',
      saveFailed: 'सेव नहीं हो पाया. फिर से कोशिश करने के लिए हाँ बोलिए.',
      noData: 'अभी कोई रिकॉर्ड नहीं है.',
      noDataToday: 'आज अभी कुछ दर्ज नहीं है.',
      today: (o) => `आज की कमाई ${o.inc} रुपये` + (o.bonus ? `, इसमें ${o.bonus} बोनस` : '') + `. खर्चा ${o.exp} रुपये. टेक-होम ${o.net} रुपये.` +
        (o.diff > 0 ? ` कल से ${o.diff} ज़्यादा.` : o.diff < 0 ? ` कल से ${-o.diff} कम.` : ''),
      week: (o) => `पिछले 7 दिन में ${o.days} दिन की कमाई ${o.inc}, खर्चा ${o.exp}. टेक-होम ${o.net} रुपये.`,
      category: (o) => `पिछले 7 दिन में ${o.cat} पर ${o.amt} रुपये खर्च हुए.`,
      best: (o) => o.count > 1
        ? `खर्चा घटाने के बाद सबसे ज़्यादा फ़ायदा ${o.name} से हुआ: ${o.net} रुपये. इसकी कमाई ${o.gross} और खर्चा ${o.exp} था.`
        : `अभी सिर्फ़ ${o.name} का रिकॉर्ड है: कमाई ${o.gross}, खर्चा ${o.exp}, फ़ायदा ${o.net} रुपये.`,
      statement: (o) => `30 दिन का स्टेटमेंट तैयार है. ${o.days} दिन, कमाई ${o.inc}, बोनस ${o.bonus}, खर्चा ${o.exp}, टेक-होम ${o.net} रुपये. यह खुद बताई गई जानकारी है, किसी ने सत्यापित नहीं की.`
    },
    en: {
      income: (p, a) => (p ? `${a} rupees earned from ${p}` : `${a} rupees earned`),
      bonus: (a) => `${a} rupees bonus`,
      expense: (c, a) => `${a} rupees spent on ${c}`,
      penalty: (a) => `penalty ${a} rupees`,
      cancels: (n) => `${n} cancelled ${n === 1 ? 'order' : 'orders'}`,
      day: (o) => (o === 1 ? "yesterday's entry" : 'entry from two days ago'),
      confirm: (parts) => `${parts.join(', ')}. Is this correct?`,
      tooMuch: (label, a) => `That is a lot. ${label} ${a} rupees. Is this correct?`,
      saved: (o) => `Today's total earning is ${o.inc} rupees. ` + (o.exp ? (o.cat ? `${o.exp} rupees were spent on ${o.cat}. ` : `Total expenses are ${o.exp} rupees. `) : '') + `Your take-home is ${o.net} rupees.`,
      retry: "I couldn't hear that clearly. Please say it again.",
      notUnderstood: "Sorry, I didn't get that. Try: Zomato 1200, petrol 300.",
      askPlatform: 'Which platform did this earning come from?',
      askCategory: 'What was this expense for?',
      askChange: 'Which detail should I change? For example: petrol was 350.',
      nudge: "I'm listening.",
      fallbackOffer: "It's too noisy. You can enter the numbers here.",
      discarded: 'Okay, cancelled.',
      invalidAmount: "That amount doesn't look right. Please say it again.",
      saveFailed: "I couldn't save that. Say yes to try again.",
      noData: 'No records yet.',
      noDataToday: 'Nothing logged today yet.',
      today: (o) => `Today you earned ${o.inc} rupees` + (o.bonus ? `, including ${o.bonus} bonus` : '') + `, spent ${o.exp}, and your take-home is ${o.net}.` +
        (o.diff > 0 ? ` That is ${o.diff} more than yesterday.` : o.diff < 0 ? ` That is ${-o.diff} less than yesterday.` : ''),
      week: (o) => `In the last 7 days, over ${o.days} days, you earned ${o.inc} and spent ${o.exp}. Take-home is ${o.net} rupees.`,
      category: (o) => `In the last 7 days you spent ${o.amt} rupees on ${o.cat}.`,
      best: (o) => o.count > 1
        ? `After expenses, ${o.name} left you the most: ${o.net} rupees. It earned ${o.gross} with ${o.exp} in expenses.`
        : `Only ${o.name} has records so far: earned ${o.gross}, expenses ${o.exp}, net ${o.net} rupees.`,
      statement: (o) => `Your 30-day statement is ready. ${o.days} days, earnings ${o.inc}, bonuses ${o.bonus}, expenses ${o.exp}, take-home ${o.net} rupees. It is self-declared and not independently verified.`
    },
    hinglish: {
      income: (p, a) => (p ? `${p} se ${a} rupaye aaye` : `${a} rupaye aaye`),
      bonus: (a) => `${a} rupaye bonus`,
      expense: (c, a) => `${c} par ${a} rupaye kharch hue`,
      penalty: (a) => `penalty ${a} rupaye`,
      cancels: (n) => `${n} order cancel`,
      day: (o) => (o === 1 ? 'kal ka hisaab' : 'parso ka hisaab'),
      confirm: (parts) => `${parts.join(', ')}. Kya yeh sahi hai?`,
      tooMuch: (label, a) => `Itna zyada? ${label} ${a} rupaye. Kya yeh sahi hai?`,
      saved: (o) => `Aaj aapki total earning ${o.inc} rupaye hai. ` + (o.exp ? (o.cat ? `${o.cat} par ${o.exp} rupaye kharch hue. ` : `Total kharcha ${o.exp} rupaye. `) : '') + `Aapka take-home ${o.net} rupaye hai.`,
      retry: 'Aawaz saaf nahi aayi, dobara boliye.',
      notUnderstood: 'Samajh nahi aaya. Aise boliye: Zomato se 1200 aaye, petrol 300.',
      askPlatform: 'Yeh earning kis platform se hui?',
      askCategory: 'Yeh kharcha kis cheez par hua?',
      askChange: 'Kaunsi information change karni hai? Jaise: petrol 350 tha.',
      nudge: 'Main sun raha hoon.',
      fallbackOffer: 'Aawaz saaf nahi aa rahi. Aap number yahan daal sakte hain.',
      discarded: 'Theek hai, cancel kar diya.',
      invalidAmount: 'Amount sahi nahi laga. Dobara bataiye.',
      saveFailed: 'Save nahi ho paya. Dobara try karne ke liye haan boliye.',
      noData: 'Abhi koi record nahi hai.',
      noDataToday: 'Aaj abhi kuch darj nahi hai.',
      today: (o) => `Aaj ki kamai ${o.inc} rupaye` + (o.bonus ? `, isme ${o.bonus} bonus` : '') + `. Kharcha ${o.exp}. Take-home ${o.net} rupaye.` +
        (o.diff > 0 ? ` Kal se ${o.diff} zyada.` : o.diff < 0 ? ` Kal se ${-o.diff} kam.` : ''),
      week: (o) => `Pichhle 7 din mein ${o.days} din ki kamai ${o.inc}, kharcha ${o.exp}. Take-home ${o.net} rupaye.`,
      category: (o) => `Pichhle 7 din mein ${o.cat} par ${o.amt} rupaye kharch hue.`,
      best: (o) => o.count > 1
        ? `Kharcha ghatane ke baad sabse zyada fayda ${o.name} se hua: ${o.net} rupaye. Kamai ${o.gross}, kharcha ${o.exp}.`
        : `Abhi sirf ${o.name} ka record hai: kamai ${o.gross}, kharcha ${o.exp}, fayda ${o.net} rupaye.`,
      statement: (o) => `30 din ka statement taiyaar hai. ${o.days} din, kamai ${o.inc}, bonus ${o.bonus}, kharcha ${o.exp}, take-home ${o.net} rupaye. Yeh khud batayi hui jaankari hai, kisi ne verify nahi ki.`
    },
    te: {
      income: (p, a) => (p ? `${p} నుండి ${a} రూపాయలు వచ్చాయి` : `${a} రూపాయలు వచ్చాయి`),
      bonus: (a) => `${a} రూపాయల బోనస్`,
      expense: (c, a) => `${c} కోసం ${a} రూపాయలు ఖర్చు`,
      penalty: (a) => `పెనాల్టీ ${a} రూపాయలు`,
      cancels: (n) => `${n} ఆర్డర్ క్యాన్సిల్`,
      day: (o) => (o === 1 ? 'నిన్నటి లెక్క' : 'మొన్నటి లెక్క'),
      confirm: (parts) => `${parts.join(', ')}. ఇది సరైనదేనా?`,
      tooMuch: (label, a) => `ఇంత ఎక్కువా? ${label} ${a} రూపాయలు. సరైనదేనా?`,
      saved: (o) => `ఈరోజు మొత్తం ఆదాయం ${o.inc} రూపాయలు. ` + (o.exp ? `ఖర్చు ${o.exp} రూపాయలు. ` : '') + `మీ టేక్-హోమ్ ${o.net} రూపాయలు.`,
      retry: 'స్పష్టంగా వినబడలేదు, మళ్లీ చెప్పండి.',
      notUnderstood: 'అర్థం కాలేదు. ఇలా చెప్పండి: జొమాటో నుండి 1200 వచ్చాయి, పెట్రోల్ 300.',
      askPlatform: 'ఈ ఆదాయం ఏ ప్లాట్‌ఫారమ్ నుండి వచ్చింది?',
      askCategory: 'ఈ ఖర్చు దేని కోసం?',
      askChange: 'ఏ సమాచారం మార్చాలి? ఉదాహరణ: పెట్రోల్ 350.',
      nudge: 'వింటున్నాను.',
      fallbackOffer: 'శబ్దం ఎక్కువగా ఉంది. సంఖ్యలను ఇక్కడ నమోదు చేయండి.',
      discarded: 'సరే, రద్దు చేశాను.',
      invalidAmount: 'మొత్తం సరిగా లేదు. మళ్లీ చెప్పండి.',
      saveFailed: 'సేవ్ కాలేదు. మళ్లీ ప్రయత్నించడానికి అవును అనండి.',
      noData: 'ఇంకా రికార్డులు లేవు.',
      noDataToday: 'ఈరోజు ఇంకా ఏమీ నమోదు కాలేదు.',
      today: (o) => `ఈరోజు ఆదాయం ${o.inc}. ఖర్చు ${o.exp}. టేక్-హోమ్ ${o.net} రూపాయలు.` + (o.diff > 0 ? ` నిన్న కంటే ${o.diff} ఎక్కువ.` : o.diff < 0 ? ` నిన్న కంటే ${-o.diff} తక్కువ.` : ''),
      week: (o) => `గత 7 రోజుల్లో ఆదాయం ${o.inc}, ఖర్చు ${o.exp}. టేక్-హోమ్ ${o.net} రూపాయలు.`,
      category: (o) => `గత 7 రోజుల్లో ${o.cat} కోసం ${o.amt} రూపాయలు ఖర్చు అయ్యాయి.`,
      best: (o) => `ఖర్చులు తీసేసిన తర్వాత ${o.name} నుండి ఎక్కువ మిగిలింది: ${o.net} రూపాయలు.`,
      statement: (o) => `30 రోజుల స్టేట్‌మెంట్ సిద్ధంగా ఉంది. ${o.days} రోజులు, ఆదాయం ${o.inc}, ఖర్చు ${o.exp}, టేక్-హోమ్ ${o.net}. ఇది మీరు చెప్పిన సమాచారం, ఎవరూ ధృవీకరించలేదు.`
    }
  };

  function parts(lang, p) {
    const t = T[lang], out = [];
    if (p.dayOffset) out.push(t.day(p.dayOffset));
    p.incomes.forEach((i) => out.push(t.income(i.platform, i.amount)));
    p.bonuses.forEach((b) => out.push(t.bonus(b.amount)));
    p.expenses.forEach((e) => out.push(t.expense(catName(e.category, lang), e.amount)));
    p.penalties.forEach((x) => out.push(t.penalty(x.amount)));
    if (p.cancels) out.push(t.cancels(p.cancels));
    return out;
  }

  // Turn a message descriptor {id, data} into the text to speak and show.
  function render(lang, m) {
    const t = T[lang], d = m.data || {};
    if (m.id === 'confirm') return t.confirm(parts(lang, d.pending));
    if (m.id === 'tooMuch') return t.tooMuch(d.kind === 'expense' ? catName(d.label, lang) : (d.label || ''), d.amount);
    if (m.id === 'category') return t.category({ cat: catName(d.cat, lang), amt: d.amt });
    if (m.id === 'saved') return t.saved(Object.assign({}, d, { cat: d.cat ? catName(d.cat, lang) : null }));
    const f = t[m.id];
    return typeof f === 'function' ? f(d) : f;
  }

  // ---------------- UI labels (Telugu falls back to English for anything not translated) ----------------
  const EN = {
    tagline: 'Speak. Your earnings are tracked.',
    earned: 'Earnings', spent: 'Expenses', takeHome: 'Take-home',
    tap: 'Tap to talk', tapStop: 'Tap to stop', listening: 'Listening…', speaking: 'Speaking…', processing: 'Thinking…',
    yes: '✓ Yes', no: '✗ No',
    typeLabel: 'Mic not working? Type what you would say (same pipeline as voice)', typePh: 'e.g. Zomato 1450 earned, petrol 300', send: 'Send',
    chipToday: "Today's summary", chipWeek: 'This week', chipPlatform: 'Which platform pays most?', chipProof: 'Income statement',
    fbTitle: 'Enter numbers here', fbPlatform: 'Platform', fbEarned: 'Earned ₹', fbFuel: 'Petrol ₹', fbCancels: 'Cancelled', fbSave: 'Continue',
    recent: 'Recent transactions', noRecords: 'No records yet. Tap the mic and say your day.', sampleTag: 'SAMPLE',
    breakdown: 'Expense breakdown (7 days)', platformTitle: 'Platform comparison (7 days, net)',
    colPlatform: 'Platform', colEarned: 'Earned', colExp: 'Expenses', colNet: 'Net',
    shared: 'Shared expenses (days with no earnings logged)', platNote: "Net = earnings + bonus − that platform's share of expenses. Each day's expenses are split across that day's platforms in proportion to what each paid. Gross earnings alone do not show which platform is better.",
    exportJson: 'Export JSON', exportCsv: 'Export CSV', deleteAll: 'Delete all data', loadSample: 'Load sample data', removeSample: 'Remove sample data',
    confirmDelete: 'Delete ALL records from this device? This cannot be undone.',
    privacy: 'Your records stay on this device (IndexedDB) and are never sent to our server. Voice recognition is done by your browser, and in Chrome/Edge it may send your voice to the browser vendor\'s speech service. No account needed.',
    driving: '⚠ Use only when safely parked. Do not use while riding or driving.',
    sampleNote: 'Sample data is included in reports and marked SAMPLE. It is never included in the income statement.',
    stmtTitle: 'Income statement (30 days)', stmtNote: 'Self-declared income statement – based on user-entered records. Not independently verified.',
    stmtPeriod: 'Period', stmtDaily: 'Daily records', stmtTotal: 'Total', stmtDeductions: 'Platform deductions / penalties (tracked, already in payouts)',
    stmtBonus: 'Bonuses', close: 'Close', print: 'Print / PDF',
    noisy: 'Too noisy', noSR: 'This browser has no speech recognition. Use Chrome or Edge, or type below.',
    noLang: 'Voice input is not available for this language in this browser. Pick Hindi or English, or type below.',
    noMic: 'Microphone is blocked. Allow it in the browser, or type below.',
    noDb: 'Cannot store records in this browser (IndexedDB unavailable). Nothing will be saved.',
    corrupt: 'Some stored records were unreadable and were skipped: ',
    hint: 'Tap the mic and say: "Zomato 1450 earned, petrol 300, one order cancelled"',
    cancelLabel: 'Cancelled', penaltyLabel: 'Penalty', bonusLabel: 'Bonus', daysLogged: 'days logged', other: 'Other',
    statusNet: 'Take-home today', savedOk: 'Saved', saving: 'Saving…'
  };
  const UI = {
    en: EN,
    hi: Object.assign({}, EN, {
      tagline: 'बोलिए, हिसाब अपने आप',
      earned: 'कमाई', spent: 'खर्चा', takeHome: 'टेक-होम',
      tap: 'बोलने के लिए दबाइए', tapStop: 'रुकने के लिए दबाइए', listening: 'सुन रहा हूँ…', speaking: 'बोल रहा हूँ…', processing: 'समझ रहा हूँ…',
      yes: '✓ हाँ', no: '✗ नहीं',
      typeLabel: 'माइक नहीं चल रहा? जो बोलते, वो यहाँ लिखिए', typePh: 'जैसे: ज़ोमैटो से 1450 आए, पेट्रोल 300', send: 'भेजें',
      chipToday: 'आज का हिसाब', chipWeek: 'इस हफ़्ते', chipPlatform: 'कौन सा प्लेटफ़ॉर्म ज़्यादा देता है?', chipProof: 'इनकम स्टेटमेंट',
      fbTitle: 'नंबर यहाँ डालिए', fbPlatform: 'प्लेटफ़ॉर्म', fbEarned: 'कमाई ₹', fbFuel: 'पेट्रोल ₹', fbCancels: 'कैंसिल', fbSave: 'आगे बढ़ें',
      recent: 'हाल के रिकॉर्ड', noRecords: 'अभी कुछ नहीं है. माइक दबाकर अपना दिन बताइए.', sampleTag: 'नमूना',
      breakdown: 'खर्चे का बंटवारा (7 दिन)', platformTitle: 'प्लेटफ़ॉर्म तुलना (7 दिन, खर्चा घटाकर)',
      colPlatform: 'प्लेटफ़ॉर्म', colEarned: 'कमाई', colExp: 'खर्चा', colNet: 'फ़ायदा',
      shared: 'साझा खर्चा (जिन दिनों कमाई दर्ज नहीं)', platNote: 'फ़ायदा = कमाई + बोनस − उस प्लेटफ़ॉर्म के खर्चे का हिस्सा. हर दिन का खर्चा उसी दिन की कमाई के अनुपात में बाँटा जाता है. सिर्फ़ कुल कमाई से नहीं पता चलता कि कौन सा प्लेटफ़ॉर्म बेहतर है.',
      exportJson: 'JSON निकालें', exportCsv: 'CSV निकालें', deleteAll: 'सब डेटा मिटाएं', loadSample: 'नमूना डेटा डालें', removeSample: 'नमूना डेटा हटाएं',
      confirmDelete: 'इस फ़ोन से सारे रिकॉर्ड मिटा दें? यह वापस नहीं होगा.',
      privacy: 'आपके रिकॉर्ड इसी फ़ोन में (IndexedDB) रहते हैं, हमारे सर्वर पर नहीं जाते. आवाज़ पहचान आपका ब्राउज़र करता है; Chrome/Edge में आपकी आवाज़ ब्राउज़र कंपनी की स्पीच सर्विस पर जा सकती है. खाता बनाने की ज़रूरत नहीं.',
      driving: '⚠ सिर्फ़ सुरक्षित जगह रुककर इस्तेमाल करें. चलाते समय न करें.',
      sampleNote: 'नमूना डेटा रिपोर्ट में दिखता है और "नमूना" लिखा होता है. इनकम स्टेटमेंट में कभी नहीं जुड़ता.',
      stmtTitle: 'इनकम स्टेटमेंट (30 दिन)', stmtNote: 'खुद बताई गई इनकम का स्टेटमेंट – यूज़र के दर्ज रिकॉर्ड पर आधारित. किसी ने सत्यापित नहीं किया.',
      stmtPeriod: 'अवधि', stmtDaily: 'रोज़ के रिकॉर्ड', stmtTotal: 'कुल', stmtDeductions: 'प्लेटफ़ॉर्म कटौती / पेनल्टी (गिनती के लिए, पेआउट में पहले से कटी)',
      stmtBonus: 'बोनस', close: 'बंद करें', print: 'प्रिंट / PDF',
      noisy: 'शोर ज़्यादा है', noSR: 'इस ब्राउज़र में आवाज़ पहचान नहीं है. Chrome या Edge इस्तेमाल करें, या नीचे लिखिए.',
      noLang: 'इस ब्राउज़र में यह भाषा नहीं चल रही. हिंदी या English चुनें, या नीचे लिखिए.',
      noMic: 'माइक बंद है. ब्राउज़र में अनुमति दें, या नीचे लिखिए.',
      noDb: 'इस ब्राउज़र में रिकॉर्ड सेव नहीं हो सकते. कुछ भी सेव नहीं होगा.',
      corrupt: 'कुछ पुराने रिकॉर्ड पढ़े नहीं जा सके, छोड़ दिए: ',
      hint: 'माइक दबाकर बोलिए: "ज़ोमैटो से 1450 आए, पेट्रोल 300, एक ऑर्डर कैंसिल हुआ"',
      cancelLabel: 'कैंसिल', penaltyLabel: 'पेनल्टी', bonusLabel: 'बोनस', daysLogged: 'दिन दर्ज', other: 'अन्य',
      statusNet: 'आज का टेक-होम', savedOk: 'सेव हो गया', saving: 'सेव हो रहा है…'
    }),
    hinglish: Object.assign({}, EN, {
      tagline: 'Boliye, hisaab apne aap',
      earned: 'Kamai', spent: 'Kharcha', takeHome: 'Take-home',
      tap: 'Bolne ke liye dabaiye', tapStop: 'Rukne ke liye dabaiye', listening: 'Sun raha hoon…', speaking: 'Bol raha hoon…', processing: 'Samajh raha hoon…',
      yes: '✓ Haan', no: '✗ Nahi',
      typeLabel: 'Mic nahi chal raha? Jo bolte, woh yahan likhiye', typePh: 'jaise: Zomato se 1450 aaye, petrol 300', send: 'Bhejein',
      chipToday: 'Aaj ka hisaab', chipWeek: 'Is hafte', chipPlatform: 'Kaunsa platform zyada deta hai?', chipProof: 'Income statement',
      fbTitle: 'Number yahan daaliye', fbPlatform: 'Platform', fbEarned: 'Kamai ₹', fbFuel: 'Petrol ₹', fbCancels: 'Cancel', fbSave: 'Aage badhein',
      recent: 'Haal ke records', noRecords: 'Abhi kuch nahi hai. Mic dabakar apna din bataiye.', sampleTag: 'SAMPLE',
      breakdown: 'Kharche ka batwara (7 din)', platformTitle: 'Platform comparison (7 din, kharcha ghatakar)',
      colPlatform: 'Platform', colEarned: 'Kamai', colExp: 'Kharcha', colNet: 'Fayda',
      shared: 'Shared kharcha (jin dino kamai darj nahi)', platNote: 'Fayda = kamai + bonus − us platform ke kharche ka hissa. Har din ka kharcha usi din ki kamai ke anupaat mein baanta jaata hai. Sirf gross kamai se nahi pata chalta ki kaunsa platform behtar hai.',
      exportJson: 'JSON export', exportCsv: 'CSV export', deleteAll: 'Saara data mitaiye', loadSample: 'Sample data daaliye', removeSample: 'Sample data hataiye',
      confirmDelete: 'Is phone se saare records mita dein? Yeh wapas nahi hoga.',
      privacy: 'Aapke records isi phone mein (IndexedDB) rehte hain, hamare server par nahi jaate. Awaaz pehchan aapka browser karta hai; Chrome/Edge mein aapki awaaz browser company ki speech service par ja sakti hai. Account ki zaroorat nahi.',
      driving: '⚠ Sirf surakshit jagah ruk kar use karein. Chalate samay nahi.',
      sampleNote: 'Sample data reports mein dikhta hai aur SAMPLE likha hota hai. Income statement mein kabhi nahi judta.',
      stmtTitle: 'Income statement (30 din)', stmtNote: 'Khud bataye gaye income ka statement – user ke darj records par aadharit. Kisi ne verify nahi kiya.',
      stmtPeriod: 'Avadhi', stmtDaily: 'Roz ke records', stmtTotal: 'Kul', stmtDeductions: 'Platform deductions / penalties (tracked, payout mein pehle se kate)',
      stmtBonus: 'Bonus', close: 'Band karein', print: 'Print / PDF',
      noisy: 'Shor zyada hai', noSR: 'Is browser mein awaaz pehchan nahi hai. Chrome ya Edge use karein, ya neeche likhiye.',
      noLang: 'Is browser mein yeh bhasha nahi chal rahi. Hindi ya English chuniye, ya neeche likhiye.',
      noMic: 'Mic band hai. Browser mein permission dijiye, ya neeche likhiye.',
      noDb: 'Is browser mein records save nahi ho sakte. Kuch bhi save nahi hoga.',
      corrupt: 'Kuch purane records padhe nahi ja sake, chhod diye: ',
      hint: 'Mic dabakar boliye: "Zomato se 1450 aaye, petrol 300, ek order cancel hua"',
      cancelLabel: 'Cancel', penaltyLabel: 'Penalty', bonusLabel: 'Bonus', daysLogged: 'din darj', other: 'Other',
      statusNet: 'Aaj ka take-home', savedOk: 'Save ho gaya', saving: 'Save ho raha hai…'
    }),
    te: Object.assign({}, EN, {
      tagline: 'మాట్లాడండి, లెక్క ఆటోమేటిక్',
      earned: 'ఆదాయం', spent: 'ఖర్చు', takeHome: 'టేక్-హోమ్',
      tap: 'మాట్లాడడానికి నొక్కండి', tapStop: 'ఆపడానికి నొక్కండి', listening: 'వింటున్నాను…', speaking: 'చెబుతున్నాను…',
      yes: '✓ అవును', no: '✗ కాదు', send: 'పంపండి', fbSave: 'కొనసాగించండి',
      cancelLabel: 'క్యాన్సిల్', penaltyLabel: 'పెనాల్టీ', bonusLabel: 'బోనస్'
    })
  };

  return { LANGS, T, UI, CAT, catName, render, parts };
});
