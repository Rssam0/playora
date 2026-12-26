/* Playora audio — vocal pad music + interface sounds. No files, all synthesised.
   Nothing plays until the player interacts; preferences live in localStorage. */
(function () {
  const KEY = 'pl_audio';
  const prefs = Object.assign({ muted: true, music: 0, sfx: 0.65, ambience: false, track: '' }, JSON.parse(localStorage.getItem(KEY) || '{}'));
  let ctx = null, master = null, musicGain = null, sfxGain = null, pad = null, started = false;
  const DB = { correct: -12, wrong: -16, countdown: -22, start: -12, end: -14, button: -26, notification: -20, join: -18, leave: -18 };
  const lin = (db) => Math.pow(10, db / 20);
  const save = () => localStorage.setItem(KEY, JSON.stringify(prefs));

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = prefs.muted ? 0 : 1;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = prefs.music;
    musicGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = prefs.sfx;
    sfxGain.connect(master);
    return ctx;
  }

  /* ---- vocal pad: formant-filtered saws, three vowels, slow breathing ---- */
  const VOWELS = [
    { f: [700, 1220, 2600], g: [1, 0.5, 0.22], n: 'ah' },
    { f: [320, 870, 2240], g: [1, 0.35, 0.12], n: 'oo' },
    { f: [270, 2290, 3010], g: [1, 0.28, 0.16], n: 'ee' }
  ];
  function startPad() {
    if (pad || !ctx) return;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(musicGain);
    const voices = [];
    const base = [110, 110.4, 164.8, 220]; // one voice per part, slightly detuned pairs
    const oscs = [];
    const filters = [];
    base.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 3 ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      const fg = ctx.createGain();
      fg.gain.value = 0.11 / (i + 1);
      o.connect(fg);
      oscs.push(o);
      // three formant band-passes per voice
      const bank = VOWELS.map((v) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 7;
        bp.frequency.value = v.f[0];
        const g = ctx.createGain();
        g.gain.value = 0;
        fg.connect(bp); bp.connect(g); g.connect(out);
        return { bp: bp, g: g };
      });
      filters.push(bank);
      o.start();
    });
    // breath: filtered noise, very low
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.value = 0.012;
    noise.connect(nf); nf.connect(ng); ng.connect(out);
    noise.start();

    // slow vowel morph + breathing
    let vi = 0;
    const morph = () => {
      const v = VOWELS[vi % VOWELS.length];
      filters.forEach((bank) => {
        bank.forEach((b, k) => {
          const t = ctx.currentTime;
          b.bp.frequency.cancelScheduledValues(t);
          b.bp.frequency.linearRampToValueAtTime(v.f[k], t + 6);
          b.g.gain.cancelScheduledValues(t);
          b.g.gain.linearRampToValueAtTime(v.g[k] * 0.9, t + 6);
        });
      });
      vi++;
    };
    morph();
    const morphTimer = setInterval(morph, 11000);
    const breath = () => {
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.linearRampToValueAtTime(0.16 + Math.random() * 0.05, t + 3.5);
      out.gain.linearRampToValueAtTime(0.06, t + 8);
    };
    breath();
    const breathTimer = setInterval(breath, 9000);
    pad = { out: out, oscs: oscs, noise: noise, timers: [morphTimer, breathTimer] };
  }

  function stopPad() {
    if (!pad) return;
    pad.timers.forEach(clearInterval);
    try { pad.out.gain.value = 0; pad.oscs.forEach((o) => o.stop()); pad.noise.stop(); } catch (e) {}
    pad = null;
  }

  /* ---- interface sounds ---- */
  function tone(freq, dur, type, level, when, glide) {
    const t = when || ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }
  const SFX = {
    correct: () => { const t = ctx.currentTime; tone(660, 0.12, 'sine', lin(DB.correct), t); tone(990, 0.18, 'sine', lin(DB.correct) * 0.8, t + 0.09); },
    wrong: () => { const t = ctx.currentTime; tone(220, 0.3, 'triangle', lin(DB.wrong), t, 150); },
    countdown: () => tone(1200, 0.08, 'square', lin(DB.countdown)),
    start: () => { const t = ctx.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'sine', lin(DB.start) * 0.7, t + i * 0.13)); },
    end: () => { const t = ctx.currentTime; [784, 659, 523, 392].forEach((f, i) => tone(f, 0.22, 'sine', lin(DB.end) * 0.7, t + i * 0.16)); },
    button: () => tone(880, 0.05, 'sine', lin(DB.button)),
    notification: () => { const t = ctx.currentTime; tone(880, 0.1, 'sine', lin(DB.notification), t); tone(1174, 0.14, 'sine', lin(DB.notification) * 0.8, t + 0.1); },
    join: () => { const t = ctx.currentTime; tone(440, 0.16, 'sine', lin(DB.join), t, 660); },
    leave: () => { const t = ctx.currentTime; tone(560, 0.14, 'sine', lin(DB.leave), t, 340); }
  };

  function sfx(name) {
    if (prefs.muted) return;
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    const f = SFX[name];
    if (!f) return;
    // duck the music under important sounds
    if (name === 'correct' || name === 'wrong' || name === 'start' || name === 'end') {
      const t = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(t);
      musicGain.gain.linearRampToValueAtTime(prefs.music * 0.12, t + 0.08);
      musicGain.gain.linearRampToValueAtTime(prefs.music, t + 0.9);
    }
    f();
  }

  function unlock() {
    if (started) return;
    started = true;
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  }


  /* ---- original vocal-only tracks (our own renders, no instruments) ---- */
  const TRACKS = { home: 'playora-home.mp3', room: 'playora-room.mp3', end: 'playora-end.mp3' };

  /* human voices recorded by others, free licences, credits shown in the profile screen */
  const FOLK = [
    { id: 'shenandoah', file: 'playora-folk-shenandoah.mp3',
      t: 'Shenandoah — أغنية شعبية أمريكية', m: 'غناء Singing Sergeants, US Air Force Band 2017 · ملكية عامة · 2:12',
      a: 'https://commons.wikimedia.org/wiki/File:Shenandoah.ogg' },
    { id: 'yale', file: 'playora-folk-yale.mp3',
      t: 'Bright College Years — Yale Whiffenpoofs', m: 'غناء 2006 Yale Whiffenpoofs · CC BY 3.0 · 1:44',
      a: 'https://commons.wikimedia.org/wiki/File:Bright_College_Years.ogg' },
    { id: 'twinkle', file: 'playora-folk-twinkle.mp3',
      t: 'Twinkle Twinkle Little Star', m: 'غناء Dcoetzee 2012 · CC0 1.0 · 2:06',
      a: 'https://commons.wikimedia.org/wiki/File:Twinkle_Twinkle_Little_Star_-_sung_with_full_lyrics.ogg' }
  ];
  const folkFile = (id) => { const f = FOLK.filter((x) => x.id === id)[0]; return f ? f.file : ''; };
  let el = null, curTrack = '', customUrl = null;

  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('playora', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('audio'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function storeCustom(file) {
    const d = await db();
    await new Promise((res, rej) => {
      const tx = d.transaction('audio', 'readwrite');
      tx.objectStore('audio').put(file, 'custom');
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  async function loadCustom() {
    try {
      const d = await db();
      return await new Promise((res, rej) => {
        const tx = d.transaction('audio', 'readonly');
        const q = tx.objectStore('audio').get('custom');
        q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error);
      });
    } catch (e) { return null; }
  }

  function stopTrack() {
    if (!el) return;
    try { el.pause(); } catch (e) {}
    el = null; curTrack = '';
  }
  function playTrack(name) {
    if (prefs.muted || !prefs.ambience) return;
    if (curTrack === name && el) return;
    stopTrack();
    const src = customUrl || TRACKS[name] || folkFile(name);
    if (!src) return;
    el = new Audio(src);
    el.loop = true;
    el.volume = 0;
    el.play().then(() => {
      curTrack = name;
      const t = performance.now();
      const fade = () => {
        const k = Math.min(1, (performance.now() - t) / 2500);
        if (el) el.volume = prefs.music * k;
        if (k < 1) requestAnimationFrame(fade);
      };
      fade();
    }).catch(() => { el = null; });
  }

  /* one-shot listen, never loops, obeys the mute switch */
  let pvEl = null;
  function stopPreview() { if (pvEl) { try { pvEl.pause(); } catch (e) {} pvEl = null; } }
  function preview(id) {
    if (!ensure()) return false;
    if (prefs.muted) return 'muted';
    if (ctx.state === 'suspended') ctx.resume();
    stopPreview();
    const src = TRACKS[id] || folkFile(id) || (id === 'custom' ? customUrl : '');
    if (!src) return false;
    pvEl = new Audio(src);
    pvEl.loop = false;
    try { const node = ctx.createMediaElementSource(pvEl); node.connect(master); } catch (e) { pvEl.volume = prefs.music; }
    pvEl.onended = () => { pvEl = null; };
    pvEl.play().catch(() => { pvEl = null; });
    return true;
  }

  const api = {
    folk: FOLK,
    preview: preview,
    stopPreview: stopPreview,
    getTrack: () => prefs.track || '',
    setTrack: function (id) {
      prefs.track = id || ''; save();
      if (prefs.ambience && !prefs.muted) { stopTrack(); playTrack(prefs.track || 'home'); }
      return prefs.track;
    },
    unlock: unlock,
    sfx: sfx,
    isMuted: () => prefs.muted,
    toggleMute: function () {
      prefs.muted = !prefs.muted;
      save();
      if (!ensure()) return prefs.muted;
      if (ctx.state === 'suspended') ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(prefs.muted ? 0 : 1, ctx.currentTime + 0.12);
      if (!prefs.muted && prefs.ambience) playTrack(curTrack || 'home');
      if (prefs.muted || !prefs.ambience) { stopPad(); stopTrack(); }
      return prefs.muted;
    },
    setMusic: function (v) { prefs.music = Math.max(0, Math.min(1, v)); save(); if (musicGain) musicGain.gain.value = prefs.music; },
    setAmbience: function (on) {
      prefs.ambience = !!on; save();
      if (!ensure()) return prefs.ambience;
      if (prefs.ambience && !prefs.muted) { if (ctx.state === 'suspended') ctx.resume(); playTrack(curTrack || 'home'); } else { stopPad(); stopTrack(); }
      return prefs.ambience;
    },
    isAmbience: () => !!prefs.ambience,
    track: function (name) { if (!prefs.ambience || prefs.muted) return; playTrack(prefs.track || name); },
    stopTrack: stopTrack,
    setCustom: async function (file) {
      if (!file) return false;
      await storeCustom(file);
      if (customUrl) URL.revokeObjectURL(customUrl);
      customUrl = URL.createObjectURL(file);
      prefs.custom = true; save();
      stopTrack(); playTrack('home');
      return true;
    },
    clearCustom: async function () {
      try { const d = await db(); await new Promise((res) => { const tx = d.transaction('audio', 'readwrite'); tx.objectStore('audio').delete('custom'); tx.oncomplete = res; tx.onerror = res; }); } catch (e) {}
      if (customUrl) URL.revokeObjectURL(customUrl);
      customUrl = null; prefs.custom = false; save(); stopTrack();
    },
    hasCustom: () => !!customUrl,
    restoreCustom: async function () { const f = await loadCustom(); if (f) { customUrl = URL.createObjectURL(f); return true; } return false; },
    setSfx: function (v) { prefs.sfx = Math.max(0, Math.min(1, v)); save(); if (sfxGain) sfxGain.gain.value = prefs.sfx; },
    prefs: prefs
  };
  window.PlayoraAudio = api;

  // nothing plays before a real interaction
  const first = () => { unlock(); document.removeEventListener('pointerdown', first); document.removeEventListener('keydown', first); };
  document.addEventListener('pointerdown', first, { passive: true });
  document.addEventListener('keydown', first);
})();
