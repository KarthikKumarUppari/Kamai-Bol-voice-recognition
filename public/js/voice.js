/* Kamai Bol: thin wrapper around the browser's Web Speech API (recognition + synthesis).
 * Note: in Chrome and Edge, recognition is performed by the browser vendor's online speech service.
 */
(function (root) {
  'use strict';
  const w = root;
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  const synth = w.speechSynthesis || null;
  let rec = null, manualStop = false, speakToken = 0, voices = [];

  if (synth) { voices = synth.getVoices(); synth.onvoiceschanged = () => { voices = synth.getVoices(); }; }

  function pickVoice(lang) {
    if (!voices.length && synth) voices = synth.getVoices();
    const l = lang.toLowerCase(), short = l.split('-')[0];
    return voices.find((v) => v.lang.toLowerCase().replace('_', '-') === l) ||
           voices.find((v) => v.lang.toLowerCase().startsWith(short)) || null;
  }

  const Voice = {
    supportsRecognition: !!SR,
    supportsSpeech: !!(synth && w.SpeechSynthesisUtterance),

    // Start listening. callbacks: onStart(), onInterim(text), onFinal([{text, conf}]), onEnd({error, aborted})
    listen(lang, cb) {
      if (!SR) return false;
      Voice.stopListening();
      const r = new SR(); rec = r; manualStop = false;
      r.lang = lang; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
      let finals = null, error = null;
      r.onstart = () => cb.onStart && cb.onStart();
      r.onresult = (ev) => {
        const res = ev.results[ev.results.length - 1];
        if (cb.onInterim) cb.onInterim(res[0].transcript);
        if (res.isFinal) finals = Array.from(res).map((a) => ({ text: a.transcript, conf: a.confidence }));
      };
      r.onerror = (ev) => { error = ev.error; };
      r.onend = () => {
        if (rec !== r) return;                                  // superseded
        rec = null;
        if (manualStop) return cb.onEnd && cb.onEnd({ aborted: true });
        if (finals) return cb.onFinal && cb.onFinal(finals);
        cb.onEnd && cb.onEnd({ error });
      };
      try { r.start(); } catch (e) { rec = null; return false; }
      return true;
    },
    stopListening() { if (rec) { manualStop = true; const r = rec; rec = null; try { r.abort(); } catch (e) { /* ignore */ } } },
    get listening() { return !!rec; },

    // Speak text. Resolves when finished or interrupted. Interruption (stopSpeaking) resolves with {interrupted:true}.
    speak(text, lang) {
      return new Promise((resolve) => {
        if (!Voice.supportsSpeech) return resolve({ skipped: true });
        try { synth.cancel(); } catch (e) { /* ignore */ }
        const token = ++speakToken;
        const u = new w.SpeechSynthesisUtterance(text);
        u.lang = lang; const v = pickVoice(lang); if (v) u.voice = v; u.rate = 0.95;
        let done = false;
        const finish = () => { if (done) return; done = true; clearTimeout(guard); resolve({ interrupted: token !== speakToken }); };
        const guard = setTimeout(finish, Math.max(5000, text.length * 150));   // some engines never fire onend
        u.onend = finish; u.onerror = finish;
        synth.speak(u);
      });
    },
    stopSpeaking() { speakToken++; if (synth) { try { synth.cancel(); } catch (e) { /* ignore */ } } }
  };

  w.KamaiVoice = Voice;
})(typeof self !== 'undefined' ? self : this);
