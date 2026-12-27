(function () {
  const cfg = window.PLAYORA_CONFIG;
  const sb = supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  const app = document.getElementById('app');
  const ERR = {
    not_authenticated: 'انتهت الجلسة، أعد تحميل الصفحة',
    bad_name: 'الاسم يجب أن يكون بين حرف و20 حرفاً',
    no_profile: 'اكتب اسمك أولاً',
    room_not_found: 'لا توجد غرفة بهذا الرمز',
    room_full: 'الغرفة ممتلئة أو بدأت اللعب',
    room_expired: 'انتهت صلاحية هذه الغرفة',
    not_in_room: 'أنت لست لاعباً في هذه الغرفة',
    not_your_turn: 'ليس دورك الآن',
    cell_taken: 'هذه الخانة مشغولة',
    not_playing: 'المباراة ليست جارية',
    too_many_rooms: 'لديك غرف مفتوحة كثيرة، أغلق بعضها أولاً',
    unknown_game: 'لعبة غير متاحة',
    column_full: 'هذا العمود ممتلئ',
    already_chosen: 'اخترت بالفعل في هذه الجولة',
    bad_choice: 'اختيار غير صحيح',
    bad_column: 'عمود غير صحيح',
    bad_move: 'حركة غير صحيحة',
    must_capture: 'عليك الأكل، الأكل إجباري',
    must_continue: 'أكمل الأكل بنفس القطعة',
    bad_message: 'اكتب رسالة أولاً',
    too_fast: 'أرسلت رسائل كثيرة، انتظر قليلاً',
    already_set: 'تم تسجيل إجابتك في هذه الجولة',
    bad_phase: 'انتهى وقت هذه الجولة',
    time_up: 'انتهى وقت هذه الجولة',
    not_finished: 'المباراة لم تنتهِ بعد'
  };
  const msg = (e) => { const m = (e && e.message) || ''; return ERR[m] || ('حدث خطأ: ' + String(m || 'غير معروف').slice(0, 80)); };
  let msgs = [], chatBox = null, uid = null, profile = null, room = null, channel = null, poll = null, online = true;

  const toastEl = document.getElementById('toast');
  let tt;
  function toast(t, err) {
    toastEl.textContent = t; toastEl.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(tt); tt = setTimeout(() => toastEl.className = 'toast', 2600);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ico = (n, c) => `<svg class="ic ${c || ''}"><use href="#i-${n}"/></svg>`;

  /* avatars */
  const AV = ['a1','a2','a3','a4','a5','a6','a7','a8','a9','a10','a11','a12'];
  let roomProfiles = {};
  const SEAL = 'M19.58,15.14 Q19.92,19.92 15.14,19.58 Q12.00,23.20 8.86,19.58 Q4.08,19.92 4.42,15.14 Q0.80,12.00 4.42,8.86 Q4.08,4.08 8.86,4.42 Q12.00,0.80 15.14,4.42 Q19.92,4.08 19.58,8.86 Q23.20,12.00 19.58,15.14Z';
  const ver = (who) => (who && who.verified) ? '<span class="vbadge" title="موثّق"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + SEAL + '" fill="url(#vseal)"/><path d="M7.4 12.3l3 3.1 6.2-6.6" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' : '';
  const initial = (n) => { const t = String(n || '؟').trim(); return t ? t.charAt(0) : '؟'; };
  const ava = (who, cls) => {
    const p = who || {};
    if (p.photo) return `<img class="av av-photo ${cls || ''}" src="${esc(p.photo)}" alt="${esc(initial(p.display_name))}" loading="lazy">`;
    const id = AV.indexOf(p.avatar) >= 0 ? p.avatar : 'a1';
    return `<span class="av av-${id} ${cls || ''}">${esc(initial(p.display_name))}</span>`;
  };
  const photoErr = (t) => toast(t, true);
  async function uploadPhoto(file, done) {
    if (!file) return;
    const okTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (okTypes.indexOf(file.type) === -1) return photoErr('اختر صورة JPEG أو PNG أو WebP');
    if (file.size > 2097152) return photoErr('الصورة أكبر من 2 ميغابايت، اختر صورة أصغر');
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { return photoErr('تعذر قراءة الصورة، جرّب صورة أخرى'); }
    const side = Math.min(bmp.width, bmp.height);
    const size = 320;
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const cx = cv.getContext('2d');
    cx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) return photoErr('تعذر تجهيز الصورة، حاول مرة أخرى');
    const path = uid + '/avatar.jpg';
    const up = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '60' });
    if (up.error) return photoErr('تعذر رفع الصورة، حاول مرة أخرى');
    const pub = sb.storage.from('avatars').getPublicUrl(path);
    const url = pub.data.publicUrl + '?t=' + Date.now();
    const r = await sb.rpc('set_photo', { p_photo: url });
    if (r.error) return photoErr('تعذر حفظ الصورة، حاول مرة أخرى');
    profile.photo = url;
    localStorage.setItem('pl_photo', url);
    roomProfiles[uid] = profile;
    paintMe();
    if (room) renderRoom();
    if (done) done(url);
  }

  async function ensureAuth() {
    let { data } = await sb.auth.getSession();
    if (!data.session) {
      const r = await sb.auth.signInAnonymously();
      if (r.error) throw r.error;
      data = r.data;
    }
    uid = data.session.user.id;
    const p = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
    profile = p.data || null;
    if (!profile) {
      const nm = (localStorage.getItem('pl_name') || '').trim();
      if (nm) {
        const av = localStorage.getItem('pl_avatar') || 'a1';
        const bi = localStorage.getItem('pl_bio') || '';
        const r2 = await sb.rpc('set_profile_full', { p_name: nm, p_avatar: av, p_bio: bi });
        if (!r2.error) {
          const p2 = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
          profile = p2.data || { id: uid, display_name: nm, avatar: av, bio: bi };
        }
      }
    }
    if (profile) {
      localStorage.setItem('pl_name', profile.display_name || '');
      localStorage.setItem('pl_avatar', profile.avatar || 'a1');
      localStorage.setItem('pl_bio', profile.bio || '');
      if (profile.photo) localStorage.setItem('pl_photo', profile.photo);
    }
    paintMe();
  }
  function paintMe() {
    const me = document.getElementById('me');
    if (profile) {
      me.hidden = false;
      document.getElementById('meName').innerHTML = ver(profile) + esc(profile.display_name);
      const slot = document.getElementById('meAv');
      if (slot) slot.innerHTML = ava(profile);
    }
    if (me && !me.dataset.bound) { me.dataset.bound = '1'; me.onclick = () => { location.hash = '#/me'; }; }
  }

  /* profile sheet */
  function openEdit() {
    if (!profile) return;
    const cur = { display_name: profile.display_name || '', avatar: profile.avatar || 'a1', bio: profile.bio || '' };
    const ov = document.createElement('div');
    ov.className = 'psheet';
    ov.innerHTML = `<div class="pc" role="dialog" aria-label="ملفي">
      <div class="ph"><h3>ملفي</h3><button class="px" id="pclose" aria-label="إغلاق">×</button></div>
      <div class="pphoto">
        <span class="pbig">${ava(profile, 'xl')}</span>
        <div class="pbtns">
          <button class="btn pri pchange" id="pgal">${ico('grid')}اختيار صورة من المعرض</button>
        </div>
        <input type="file" id="pfile" accept="image/jpeg,image/png,image/webp" hidden>
        <div class="phint">صورة مربعة، حتى 2 ميغابايت</div>
      </div>
      <div class="pavrow">${AV.map((a) => `<button class="avpick ${a === cur.avatar ? 'on' : ''}" data-a="${a}" aria-label="شكل ${a}">${ava({ avatar: a, display_name: cur.display_name })}</button>`).join('')}</div>
      <label class="plab" for="pn">الاسم</label>
      <input id="pn" maxlength="20" value="${esc(cur.display_name)}" autocomplete="off">
      <label class="plab" for="pb">نبذة قصيرة</label>
      <input id="pb" maxlength="60" value="${esc(cur.bio)}" placeholder="سطر واحد عنك" autocomplete="off">
      <button class="btn pri" id="psave">${ico('check')}حفظ</button>
    </div>`;
    document.body.appendChild(ov);
    let pick = cur.avatar;
    const close = () => ov.remove();
    const galInp = ov.querySelector('#pfile');
    ov.querySelector('#pgal').onclick = () => galInp.click();
    galInp.onchange = async () => {
      const f = galInp.files && galInp.files[0];
      if (!f) return;
      toast('جارٍ رفع الصورة...');
      await uploadPhoto(f, () => { const big = ov.querySelector('.pbig'); if (big) big.innerHTML = ava(profile, 'xl'); });
    };
    ov.querySelector('#pclose').onclick = close;
    ov.onclick = (e) => { if (e.target === ov) close(); };
    ov.querySelectorAll('.avpick').forEach((b) => b.onclick = () => {
      pick = b.dataset.a;
      ov.querySelectorAll('.avpick').forEach((x) => x.classList.toggle('on', x === b));
    });
    ov.querySelector('#psave').onclick = async () => {
      const nm = ov.querySelector('#pn').value.trim();
      const bi = ov.querySelector('#pb').value.trim();
      if (nm.length < 1) return toast('اكتب اسماً بين حرف و20 حرفاً', true);
      const { error } = await sb.rpc('set_profile_full', { p_name: nm, p_avatar: pick, p_bio: bi });
      if (error) return toast(msg(error), true);
      profile = { id: uid, display_name: nm, avatar: pick, bio: bi };
      localStorage.setItem('pl_name', nm); localStorage.setItem('pl_avatar', pick); localStorage.setItem('pl_bio', bi);
      roomProfiles[uid] = profile;
      paintMe(); close();
      if (location.hash === '#/me') viewProfile();
      if (room) { if (room.status === 'waiting') { room.host_name = nm; room.guest_name = nm; } renderRoom(); }
      toast('تم حفظ ملفك');
    };
  }

  function teardown() {
    if (channel) { sb.removeChannel(channel); channel = null; }
    if (poll) { clearInterval(poll); poll = null; }
    room = null; msgs = []; chatBox = null;
  }

  /* ---------- Home ---------- */
  const GAMES = [
    { id: 'xo', name: 'إكس أو', desc: 'مواجهة سريعة بين لاعبين', live: true, icon: 'x', type: 'استراتيجية', players: [2], dur: 3, en: 'xo tic tac toe' },
    { id: 'abj', name: 'حيوان نبات جماد', desc: 'تحدي الحروف والسرعة', live: true, icon: 'abj', type: 'كلمات', players: [2], dur: 5, en: 'scattergories names animals things letters' },
    { id: 'c4', name: 'أربعة على التوالي', desc: 'استراتيجية وتخطيط', live: true, icon: 'c4', type: 'استراتيجية', players: [2], dur: 6, en: 'connect four 4 in a row' },
    { id: 'ships', name: 'معركة السفن', desc: 'تخمين واستراتيجية' },
    { id: 'sos', name: 'إس أو إس', desc: 'كوّن الكلمة وسجّل النقاط', live: true, icon: 'sos', type: 'كلمات', players: [2], dur: 6, en: 'sos word grid' },
    { id: 'nim', name: 'لعبة نيم', desc: 'خذ آخر قطعة لتفوز', live: true, icon: 'nim', type: 'ألغاز', players: [2], dur: 4, en: 'nim matchsticks' },
    { id: 'dots', name: 'المربعات والنقاط', desc: 'أغلق المربعات واكسب دوراً إضافياً', live: true, icon: 'dots', type: 'استراتيجية', players: [2], dur: 8, en: 'dots and boxes squares' },
    { id: 'oth', name: 'أوثيلو', desc: 'احصر قطع الخصم واقلبها', live: true, icon: 'oth', type: 'استراتيجية', players: [2], dur: 9, en: 'othello reversi' },
    { id: 'man', name: 'المنقلة', desc: 'ازرع البذور واجمع الأكثر', live: true, icon: 'man', type: 'استراتيجية', players: [2], dur: 10, en: 'mancala seeds' },
    { id: 'mm', name: 'العقل المدبر', desc: 'اكسر رمز خصمك بالألوان', live: true, icon: 'mm', type: 'ألغاز', players: [2], dur: 7, en: 'mastermind code colours' },
    { id: 'wch', name: 'تحدي الكلمات', desc: 'كوّن أطول الكلمات من الحروف', live: true, icon: 'wch', type: 'كلمات', players: [2], dur: 6, en: 'word challenge letters' },
    { id: 'hl', name: 'أعلى أم أدنى', desc: 'خمّن الرقم السري قبل خصمك', live: true, icon: 'hl', type: 'ألغاز', players: [2], dur: 3, en: 'higher lower guess number' },
    { id: 'gw', name: 'من هو؟', desc: 'خمّن شخصية خصمك بالأسئلة', live: true, icon: 'gw', type: 'ألغاز', players: [2], dur: 5, en: 'guess who questions' },
    { id: 'bs', name: 'المعركة البحرية', desc: 'أغرق أسطول خصمك قبل أن يغرق أسطولك', live: true, icon: 'bs', type: 'استراتيجية', players: [2], dur: 9, en: 'battleship fleet' },
    { id: 'bg', name: 'الطاولة', desc: 'ارمِ النرد وأخرج قطعك قبل خصمك', live: true, icon: 'bg', type: 'استراتيجية', players: [2], dur: 12, en: 'backgammon dice' },
    { id: 'mathal', name: 'أكمل المثل السوداني', desc: 'أكمل المثل قبل خصمك', live: true, icon: 'mathal', type: 'كلمات', players: [1, 2], dur: 4, en: 'sudanese proverbs sayings' },
    { id: 'chk', name: 'الداما', desc: 'القفز الإجباري والملوك', live: true, icon: 'chk', type: 'استراتيجية', players: [2], dur: 10, en: 'checkers draughts' },
    { id: 'rps', name: 'حجر ورقة مقص', desc: 'جولات سريعة', live: true, icon: 'rock', type: 'أخرى', players: [2], dur: 2, en: 'rock paper scissors' }
  ];
  const TYPES = ['ألغاز', 'استراتيجية', 'كلمات', 'جماعية', 'أخرى'];
  const DUR = (m) => (m <= 4 ? 'سريعة' : m <= 8 ? 'متوسطة' : 'طويلة');

  /* PORTAL_V2 categories */
  const CATS = {
    xo: 'سرعة', abj: 'كلمات', c4: 'ذكاء', sos: 'كلمات', nim: 'ذكاء', dots: 'ذكاء',
    oth: 'لوحية', man: 'لوحية', mm: 'ذكاء', wch: 'كلمات', hl: 'سرعة', gw: 'ذكاء',
    bs: 'لوحية', bg: 'لوحية', mathal: 'كلمات', chk: 'لوحية', rps: 'سرعة', ships: 'لوحية'
  };
  function viewHome() {
    teardown();
    document.body.classList.remove('inroom', 'pfscreen');
    if (!profile) {
      app.innerHTML = `
        <section class="hero"><h1>أهلاً بك في بلايورا</h1>
        <p class="sub">منصة ألعاب عربية لاثنين عبر الإنترنت. اختر اسماً وابدأ اللعب فوراً، دون تسجيل.</p></section>
        <form class="panel row" id="nameForm">
          <div class="field"><label for="nm">اسمك في اللعب</label>
          <input id="nm" maxlength="20" autocomplete="off" placeholder="مثال: حميد" required></div>
          <button class="btn pri" type="submit">${ico('user')}ابدأ</button>
        </form>`;
      document.getElementById('nm').value = localStorage.getItem('pl_name') || '';
      document.getElementById('nameForm').onsubmit = async (e) => {
        e.preventDefault();
        const name = document.getElementById('nm').value.trim();
        const { error } = await sb.rpc('set_profile', { p_name: name });
        if (error) return toast(msg(error), true);
        localStorage.setItem('pl_name', name);
        profile = { id: uid, display_name: name }; paintMe(); viewHome();
      };
      return;
    }
    const catOf = (g) => CATS[g.id] || 'لوحية';
    const liveCount = GAMES.filter((g) => g.live).length;
    const featured = ['bs', 'bg', 'mathal'].map((id) => GAMES.find((g) => g.id === id)).filter(Boolean);
    const favKey = 'pl_favs_' + uid;
    const recKey = 'pl_recent_' + uid;
    const filKey = 'pl_filters_' + uid;
    const readArr = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const writeArr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
    let favs = readArr(favKey);
    let recent = readArr(recKey);
    let f = Object.assign({ q: '', players: '', type: '', sort: 'recent', favOnly: false }, (() => { try { return JSON.parse(localStorage.getItem(filKey) || '{}'); } catch (e) { return {}; } })());
    if (f.players && f.players !== '1' && f.players !== '2') f.players = '';
    const saveF = () => { try { localStorage.setItem(filKey, JSON.stringify(f)); } catch (e) {} };
    const typeOf = (g) => g.type || 'أخرى';
    const card = (g, quick) => `
      <div class="gcard2 ${g.live ? '' : 'soon'}" data-g="${g.id}" data-name="${g.name}" data-desc="${g.desc}" data-type="${typeOf(g)}">
        <button class="gfav ${favs.indexOf(g.id) !== -1 ? 'on' : ''}" data-g="${g.id}" aria-label="المفضلة" title="المفضلة">${ico('star')}</button>
        <div class="gicon2">${ico(g.live ? g.icon : 'grid')}</div>
        <div class="gname2">${g.name}</div>
        <div class="gdesc2">${g.desc}</div>
        <div class="gfoot">
          ${g.live ? `<button class="play mk" data-g="${g.id}">العب الآن</button>` : '<span class="soon-tag">قريباً</span>'}
          ${quick && g.live ? `<button class="play qm" data-g="${g.id}" style="margin-top:6px;background:var(--bg-secondary);border:1px solid var(--border);color:var(--primary-soft)">لعب سريع</button>` : ''}
        </div>
      </div>`;

    app.innerHTML = `
      <section class="hero2">
        <div class="hero2-art" aria-hidden="true">
          <svg viewBox="0 0 120 120" fill="none" stroke="url(#pg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C3AED"/><stop offset="1" stop-color="#A855F7"/></linearGradient></defs>
            <path d="M34 46h52a14 14 0 0113.6 17.4l-4.4 18A11 11 0 0184.6 90c-4 0-7.6-2.2-9.5-5.7L72 79H48l-3.1 5.3A11 11 0 0135.4 90a11 11 0 01-10.6-8.6l-4.4-18A14 14 0 0134 46z"/>
            <path d="M44 62v12M38 68h12"/>
            <circle cx="76" cy="64" r="2.6" fill="#A855F7" stroke="none"/>
            <circle cx="84" cy="72" r="2.6" fill="#A855F7" stroke="none"/>
            <circle cx="68" cy="72" r="2.6" fill="#A855F7" stroke="none"/>
          </svg>
        </div>
        <div class="hero2-txt">
          <h1>العب مع صديق الآن</h1>
          <p>منصة ألعاب عربية سريعة لشخصين، دون تسجيل ودون تحميل.</p>
          <button class="cta" id="browse">${ico('grid')}تصفح الألعاب</button>
        </div>
      </section>

      <section class="sec">
        <div class="sec-head"><h2>ألعاب مميزة</h2><span class="count">اختيار المنصة</span></div>
        <div class="frow">${featured.map((g) => card(g, true)).join('')}</div>
      </section>

      <section class="pjoin">
        <div class="pjoin-t">لديك رمز غرفة؟</div>
        <div class="pjoin-row">
          <input id="jc" class="code-in" maxlength="6" placeholder="------" autocomplete="off" aria-label="رمز الغرفة">
          <button class="btn pri" id="jn">${ico('door')}انضمام</button>
        </div>
      </section>

      <section class="sec" id="allgames">
        <div class="sec-head"><h2>كل الألعاب</h2><span class="count" id="gcount">${liveCount} لعبة</span></div>
        <div class="psearch">
          <div class="psfield">${ico('search')}<input id="q" type="search" autocomplete="off" placeholder="ابحث باسم اللعبة أو عدد اللاعبين" aria-label="ابحث عن لعبة"></div>
          <button class="psfilt" id="fbtn" aria-label="تصفية وترتيب">${ico('filt')}</button>
        </div>
        <div class="pquick-row" role="tablist" aria-label="اختصارات">
          <button class="pquick" data-k="all" role="tab">الكل</button>
          <button class="pquick" data-k="recent" role="tab">آخر ما لعبت</button>
          <button class="pquick" data-k="alpha" role="tab">أبجدياً</button>
          <button class="pquick" data-k="fav" role="tab">المفضلة</button>
        </div>
        <div class="fchips" id="fchips" hidden></div>
        <div class="pgrid" id="pgrid"></div>
        <div class="pempty2" id="pEmpty" hidden>
          ${ico('search')}
          <b>ما لقينا ألعاب مطابقة</b>
          <span>جرّب كلمة أخرى، أو امسح الفلاتر لعرض كل الألعاب.</span>
          <button class="btn" id="pClear">امسح الفلاتر</button>
        </div>
        <button class="psolo" id="mthsolo">${ico('mathal')}أكمل المثل: العب وحدك</button>
      </section>
      <div class="fsheet" id="fsheet" hidden>
        <div class="fscrim"></div>
        <div class="fpanel" role="dialog" aria-modal="true" aria-label="تصفية الألعاب">
          <div class="fhead"><h3>التصفية والترتيب</h3><button class="fx" aria-label="إغلاق">${ico('x')}</button></div>
          <div class="fsec"><span class="flab">عدد اللاعبين</span>
            <div class="fopts">
              <button class="fopt" data-k="players" data-v="1">لاعب واحد</button>
              <button class="fopt" data-k="players" data-v="2">لاعبان</button>
            </div>
          </div>
          <div class="fsec"><span class="flab">نوع اللعبة</span>
            <div class="fopts">${TYPES.map((t) => `<button class="fopt" data-k="type" data-v="${t}">${t}</button>`).join('')}</div>
          </div>
          <div class="fsec"><span class="flab">الترتيب</span>
            <div class="fopts">
              <button class="fopt" data-k="sort" data-v="recent">آخر ما لعبت</button>
              <button class="fopt" data-k="sort" data-v="added">الأحدث</button>
              <button class="fopt" data-k="sort" data-v="alpha">أبجدياً</button>
              <button class="fopt" data-k="sort" data-v="short">الأقصر</button>
            </div>
          </div>
          <div class="fact"><button class="btn pri" id="fapply">تطبيق الفلاتر</button><button class="btn" id="freset">إعادة تعيين</button></div>
        </div>
      </div>`;

    const sb1 = document.getElementById('mthsolo'); if (sb1) sb1.onclick = async () => {
      sb1.disabled = true; const { data, error } = await sb.rpc('mth_solo');
      if (error) { sb1.disabled = false; return toast(msg(error), true); }
      location.hash = '#/room/' + data.code;
    };
    app.querySelectorAll('.qm').forEach((b) => b.onclick = async (e) => {
      if (e) e.stopPropagation();
      app.querySelectorAll('.qm,.mk').forEach((x) => x.disabled = true);
      toast('جارٍ البحث عن خصم...');
      const { data, error } = await sb.rpc('quick_match', { p_game: b.dataset.g });
      if (error) { app.querySelectorAll('.qm,.mk').forEach((x) => x.disabled = false); return toast(msg(error), true); }
      location.hash = '#/room/' + data.code;
    });
    const go = () => { const c = document.getElementById('jc').value.trim().toUpperCase(); if (c.length === 6) location.hash = '#/room/' + c; else toast('الرمز مكوّن من 6 خانات', true); };
    document.getElementById('jn').onclick = go;
    document.getElementById('jc').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    const br = document.getElementById('browse');
    if (br) br.onclick = () => { const s = document.getElementById('allgames'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

    /* ---------- search, shortcuts and filters ---------- */
    const sortGames = (list) => {
      const byRecent = (a, b) => {
        const ia = recent.indexOf(a.id), ib = recent.indexOf(b.id);
        if (ia === -1 && ib === -1) return GAMES.indexOf(a) - GAMES.indexOf(b);
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      };
      const c = list.slice();
      if (f.sort === 'alpha') c.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      else if (f.sort === 'short') c.sort((a, b) => (a.dur || 99) - (b.dur || 99));
      else if (f.sort === 'added') c.sort((a, b) => GAMES.indexOf(b) - GAMES.indexOf(a));
      else c.sort(byRecent);
      return c;
    };
    const hay = (g) => [g.name, g.desc, g.en, typeOf(g), (g.players || [2]).map((n) => (n === 1 ? 'لاعب واحد solo' : 'لاعبان 2 players')).join(' '), DUR(g.dur || 6), 'سريعة fast'].join(' ').toLowerCase();
    const matchQ = (g, t) => !t || hay(g).indexOf(t) !== -1;
    const matchP = (g, k) => {
      if (!k) return true;
      const ps = g.players || [2];
      if (k === '1') return ps.indexOf(1) !== -1;
      if (k === '2') return ps.indexOf(2) !== -1;
      if (k === '34') return ps.some((n) => n >= 3 && n <= 4);
      if (k === '4+') return ps.some((n) => n > 4);
      return true;
    };
    const matchT = (g, k) => !k || typeOf(g) === k;
    const pass = (g) => matchQ(g, f.q) && matchP(g, f.players) && matchT(g, f.type) && (!f.favOnly || favs.indexOf(g.id) !== -1);
    const grid = document.getElementById('pgrid');
    const emptyBox = document.getElementById('pEmpty');
    const chipRow = document.getElementById('fchips');
    const renderChips = () => {
      const out = [];
      if (f.q) out.push(`<button class="fchip" data-x="q">«${esc(f.q)}»${ico('x')}</button>`);
      if (f.players) out.push(`<button class="fchip" data-x="players">${f.players === '1' ? 'لاعب واحد' : f.players === '2' ? 'لاعبان' : 'لاعبان'}${ico('x')}</button>`);
      if (f.type) out.push(`<button class="fchip" data-x="type">${esc(f.type)}${ico('x')}</button>`);
      if (f.favOnly) out.push(`<button class="fchip" data-x="favOnly">المفضلة${ico('x')}</button>`);
      if (!chipRow) return;
      chipRow.innerHTML = out.join('');
      chipRow.hidden = !out.length;
      chipRow.querySelectorAll('.fchip').forEach((b) => b.onclick = () => { const k = b.dataset.x; if (k === 'q') { f.q = ''; const qi = document.getElementById('q'); if (qi) qi.value = ''; } else if (k === 'favOnly') f.favOnly = false; else f[k] = ''; saveF(); render(); });
    };
    const render = () => {
      const list = GAMES.filter((g) => pass(g));
      const ordered = sortGames(list);
      grid.innerHTML = ordered.map((g) => card(g, false)).join('');
      const n = ordered.length;
      if (emptyBox) emptyBox.hidden = n > 0;
      const cnt = document.getElementById('gcount');
      if (cnt) cnt.textContent = n === 1 ? 'لعبة واحدة' : n + ' لعبة';
      document.querySelectorAll('.pquick').forEach((b) => b.classList.toggle('on', (b.dataset.k || 'all') === quickKey()));
      renderChips();
      bindCards();
    };
    const quickKey = () => (f.favOnly ? 'fav' : f.sort === 'alpha' ? 'alpha' : f.sort === 'recent' && !f.q && !f.players && !f.type ? 'recent' : f.sort === 'recent' ? 'recent' : 'all');
    const bindCards = () => {
      app.querySelectorAll('.gcard2').forEach((c) => c.onclick = (e) => {
        if (e.target.closest('.gfav')) return;
        const b = c.querySelector('.play.mk');
        if (b && !b.disabled) b.click();
      });
      app.querySelectorAll('.gfav').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.g;
        favs = favs.indexOf(id) === -1 ? [id].concat(favs) : favs.filter((x) => x !== id);
        writeArr(favKey, favs);
        render();
        toast(favs.indexOf(id) !== -1 ? 'أُضيفت إلى المفضلة' : 'أُزيلت من المفضلة');
      });
      app.querySelectorAll('.mk').forEach((b) => b.onclick = (e) => { if (e) e.stopPropagation(); play(b); });
    };
    const play = async (b) => {
      recent = [b.dataset.g].concat(recent.filter((x) => x !== b.dataset.g)).slice(0, 12);
      writeArr(recKey, recent);
      app.querySelectorAll('.mk').forEach((x) => x.disabled = true);
      const { data, error } = await sb.rpc('create_room', { p_game: b.dataset.g });
      if (error) { app.querySelectorAll('.mk').forEach((x) => x.disabled = false); return toast(msg(error), true); }
      location.hash = '#/room/' + data.code;
    };
    const qi = document.getElementById('q');
    let tq = null;
    if (qi) {
      qi.value = f.q || '';
      qi.oninput = () => { clearTimeout(tq); tq = setTimeout(() => { f.q = qi.value.trim(); saveF(); render(); }, 250); };
    }
    document.querySelectorAll('.pquick').forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'all') { f.favOnly = false; f.sort = 'recent'; f.q = ''; f.players = ''; f.type = ''; if (qi) qi.value = ''; }
      else if (k === 'recent') { f.favOnly = false; f.sort = 'recent'; }
      else if (k === 'alpha') { f.favOnly = false; f.sort = 'alpha'; }
      else if (k === 'fav') { f.favOnly = true; f.sort = 'recent'; }
      saveF(); render();
      const g = document.getElementById('allgames'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    /* filter sheet */
    const sheet = document.getElementById('fsheet');
    const openSheet = () => { if (!sheet) return; sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('on')); };
    const closeSheet = () => { if (!sheet) return; sheet.classList.remove('on'); setTimeout(() => { sheet.hidden = true; }, 180); };
    const fb = document.getElementById('fbtn'); if (fb) fb.onclick = openSheet;
    if (sheet) {
      const tmp = { players: f.players, type: f.type, sort: f.sort };
      const paintOpts = () => {
        sheet.querySelectorAll('.fopt').forEach((b) => {
          const k = b.dataset.k, v = b.dataset.v || '';
          b.classList.toggle('on', (tmp[k] || '') === v);
        });
      };
      sheet.querySelectorAll('.fopt').forEach((b) => b.onclick = () => {
        const k = b.dataset.k, v = b.dataset.v || '';
        tmp[k] = (tmp[k] === v) ? '' : v;
        if (k === 'sort' && !tmp[k]) tmp[k] = 'recent';
        paintOpts();
      });
      sheet.querySelector('.fscrim').onclick = closeSheet;
      sheet.querySelector('.fx').onclick = closeSheet;
      document.getElementById('fapply').onclick = () => { f.players = tmp.players; f.type = tmp.type; f.sort = tmp.sort || 'recent'; saveF(); closeSheet(); render(); };
      document.getElementById('freset').onclick = () => { tmp.players = ''; tmp.type = ''; tmp.sort = 'recent'; paintOpts(); };
      paintOpts();
    }
    const clearBtn = document.getElementById('pClear');
    if (clearBtn) clearBtn.onclick = () => { f = { q: '', players: '', type: '', sort: 'recent', favOnly: false }; saveF(); if (qi) qi.value = ''; render(); };
    render();
  }


  /* full profile screen */
  const playerCode = () => '\u200E#' + String(uid || '').replace(/-/g, '').slice(0, 6).toUpperCase();
  async function viewProfile() {
    teardown();
    document.body.classList.add('pfscreen');
    if (!profile) { location.hash = '#/'; return; }
    let st = { games: 0, wins: 0, points: 0, rank: 1 };
    try { const r = await sb.rpc('player_stats'); if (r.data) st = r.data; } catch (e) {}
    const A = window.PlayoraAudio;
    const folk = (A && A.folk) || [];
    const chosen = (A && A.getTrack && A.getTrack()) || '';
    const ours = [
      { id: 'home', t: 'مقطوعة بلايورا — الرئيسية', m: 'غناء مركّب من صنعنا، بلا آلات' },
      { id: 'room', t: 'مقطوعة بلايورا — الغرفة', m: 'غناء مركّب من صنعنا، بلا آلات' },
      { id: 'end', t: 'مقطوعة بلايورا — النهاية', m: 'غناء مركّب من صنعنا، بلا آلات' }
    ];
    const trackRow = (x) => `<div class="pftrack ${chosen === x.id ? 'on' : ''}">
        <button class="pfplay" data-p="${x.id}" aria-label="استماع">${ico('play')}</button>
        <div class="pftmeta"><b>${esc(x.t)}</b><span>${esc(x.m)}${x.a ? ' · <a href="' + x.a + '" target="_blank" rel="noopener">المصدر والترخيص</a>' : ''}</span></div>
        <button class="pfuse" data-t="${x.id}">${chosen === x.id ? 'مختارة' : 'اختيار'}</button>
      </div>`;
    app.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="vseal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9B4DFF"/><stop offset="1" stop-color="#43178A"/></linearGradient></defs></svg><section class="pfpage">
      <div class="pfdeco" aria-hidden="true">
        <span class="pfglow"></span>
        <svg class="pfwm crown" viewBox="0 0 120 100"><path d="M8 34l20 14 12-26 12 26 20-14-8 44H16z"/><rect x="14" y="82" width="60" height="8" rx="4"/></svg>
        <svg class="pfwm pad1" viewBox="0 0 24 24"><use href="#i-man"/></svg>
        <svg class="pfwm pad2" viewBox="0 0 24 24"><use href="#i-man"/></svg>
        <svg class="pfwm dia" viewBox="0 0 24 24"><path d="M12 3l7 7-7 11-7-11z"/></svg>
        <span class="pfwm dot"></span>
      </div>
      <div class="pftop">
        <span class="pfchip" title="ملف مكتمل" aria-hidden="true">${ico('shield')}</span>
        <h2>ملفي الشخصي</h2>
        <button class="pback" id="pback" aria-label="رجوع">${ico('back')}</button>
      </div>
      <div class="pfvign" aria-hidden="true"></div>
      <div class="pfhero">
        <span class="pfbloom" aria-hidden="true"></span>
        <div class="pffloats" aria-hidden="true">
          <svg class="pffloat f1" viewBox="0 0 24 24"><use href="#i-man"/></svg>
          <svg class="pffloat f2" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="9" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/><circle cx="12" cy="14" r="1.2"/></svg>
          <svg class="pffloat f3" viewBox="0 0 24 24"><path d="M12 3l7 7-7 11-7-11z"/></svg>
          <svg class="pffloat f4" viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/></svg>
          <svg class="pffloat f5" viewBox="0 0 24 24"><path d="M12 2l2.9 6.1 6.6.9-4.8 4.7 1.2 6.6L12 17.2 6.1 20.3l1.2-6.6L2.5 9l6.6-.9z"/></svg>
        </div>
        <div class="pfring">
          <svg class="pfcrown" viewBox="0 0 48 40" aria-hidden="true">
            <defs>
              <linearGradient id="pfGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#FFE08A"/><stop offset=".45" stop-color="#F5B33C"/><stop offset="1" stop-color="#C97A16"/>
              </linearGradient>
            </defs>
            <path d="M5 30L3 11l11 8L24 6l10 13 11-8-2 19z" fill="url(#pfGold)" stroke="#A25C0D" stroke-width="1.4" stroke-linejoin="round"/>
            <rect x="6" y="30" width="36" height="6" rx="3" fill="url(#pfGold)" stroke="#A25C0D" stroke-width="1.2"/>
          </svg>
          ${ava(profile, 'xl')}
          <button class="pfedit" id="pchange" aria-label="تغيير الصورة">${ico('cam')}</button>
        </div>
        <h1 class="pfname">${ver(profile)}${esc(profile.display_name)}</h1>
        <div class="pfcode">${playerCode()}</div>
        <div class="pfbio">${profile.bio ? esc(profile.bio) : 'لاعب في بلايورا'}<span class="pfbioic">${ico('man')}</span></div>
      </div>
      <div class="pfstats">
        <div class="pfstat gold"><span class="i">${ico('cup')}</span><div class="v">${st.points}</div><div class="l">النقاط</div></div>
        <div class="pfstat"><span class="i">${ico('star')}</span><div class="v">${st.games}</div><div class="l">عدد الألعاب</div></div>
        <div class="pfstat"><span class="i">${ico('rank')}</span><div class="v">${st.rank}</div><div class="l">الترتيب</div></div>
      </div>
      <button class="pfprimary" id="pedit">${ico('pen')}تعديل الملف الشخصي</button>
      <h3 class="pfh">${ico('info')}معلوماتي</h3>
      <div class="pfrows">
        <div class="pfrow"><span class="lb">${ico('man')}رمز اللاعب</span><b>${playerCode()}</b></div>
        <div class="pfrow"><span class="lb">${ico('img')}الصورة الشخصية</span><button class="pfpill" id="pchange2">تعديل</button></div>
        <div class="pfrow"><span class="lb">${ico('user')}الاسم المستعار</span><b>${esc(profile.display_name)}</b></div>
      </div>
      <div class="pfprivacy">${ico('lock')}<span>سيظهر ملفك الشخصي لخصومك في المباريات والغرف.</span></div>
      <h3 class="pfh">${ico('sound')}الصوت</h3>
      <div class="pfrows">
        <div class="pfrow"><span class="lb">${ico('mute')}الصوت</span><button class="pfsw ${A && !A.isMuted() ? 'on' : ''}" id="amute">${A && !A.isMuted() ? 'مفعّل' : 'مكتوم'}</button></div>
        <div class="pfrow"><span class="lb">${ico('sound')}خلفية صوتية</span><button class="pfsw ${A && A.isAmbience() ? 'on' : ''}" id="aamb">${A && A.isAmbience() ? 'مفعّلة' : 'متوقفة'}</button></div>
        <div class="pfrow"><span class="lb">${ico('img')}ملف صوتي من هاتفك</span><button class="pfsw" id="afile">اختيار ملف</button></div>
      </div>
      <h3 class="pfh">${ico('play')}المقطوعة التي تسمعها</h3>
      <div class="pftracks">${ours.map(trackRow).join('')}${folk.map(trackRow).join('')}</div>
      <div class="pfcredit">كل الأصوات بشرية أو من صنعنا، بلا موسيقى ولا آلات. الملف الذي تختاره من هاتفك يبقى في هاتفك ولا يُرفع.</div>
      <input type="file" id="acustom" accept="audio/*" hidden>
    </section>`;

    const navBar = document.getElementById('portalbar');
    if (navBar) [...navBar.querySelectorAll('.pbi')].forEach((x, i) => x.classList.toggle('on', i === 3));
    document.getElementById('pback').onclick = () => { location.hash = '#/'; };
    document.getElementById('pedit').onclick = () => openEdit();
    document.getElementById('pchange').onclick = () => openEdit();
    document.getElementById('pchange2').onclick = () => openEdit();
    const A2 = window.PlayoraAudio;
    const mt = document.getElementById('amute');
    if (mt) mt.onclick = () => { if (!A2) return; const m = A2.toggleMute(); mt.textContent = m ? 'مكتوم' : 'مفعّل'; mt.classList.toggle('on', !m); };
    const am = document.getElementById('aamb');
    if (am) am.onclick = () => { if (!A2) return; const v = A2.setAmbience(!A2.isAmbience()); am.textContent = v ? 'مفعّلة' : 'متوقفة'; am.classList.toggle('on', v); };
    const af = document.getElementById('afile');
    const ac = document.getElementById('acustom');
    if (af && ac) {
      af.onclick = () => ac.click();
      ac.onchange = async () => {
        const f = ac.files && ac.files[0];
        if (!f) return;
        if (f.size > 8 * 1024 * 1024) return toast('الملف كبير، اختر ملفاً أصغر من 8 ميغابايت', true);
        const ok = await A2.setCustom(f);
        toast(ok ? 'تم اختيار ملفك، وشغّله من خلفية الصوت' : 'تعذر قراءة الملف', !ok);
      };
    }
    document.querySelectorAll('.pfplay').forEach((b) => b.onclick = () => {
      if (!A2) return;
      const r = A2.preview(b.dataset.p);
      if (r === 'muted') toast('الصوت مكتوم، شغّل الصوت أولاً');
      else if (!r) toast('تعذر التشغيل', true);
    });
    document.querySelectorAll('.pfuse').forEach((b) => b.onclick = () => {
      if (!A2) return;
      A2.setTrack(b.dataset.t);
      viewProfile();
      toast('تم اختيار المقطوعة');
    });
  }

  /* ---------- Room ---------- */
  async function viewRoom(code) {
    teardown();
    mthPicked = null; mthTok = '';
    document.body.classList.add('inroom');
    if (!profile) { sessionStorage.setItem('pl_next', code); location.hash = '#/'; return; }
    app.innerHTML = '<p class="sub" style="text-align:center;padding:60px">جارٍ فتح الغرفة...</p>';
    const { data, error } = await sb.rpc('join_room', { p_code: code });
    if (error) { toast(msg(error), true); location.hash = '#/'; return; }
    room = data;
    const rp = await sb.rpc('room_players', { p_room: room.id });
    roomProfiles = {};
    if (rp.data) rp.data.forEach((x) => { roomProfiles[x.id] = x; });
    if (profile) roomProfiles[uid] = profile;
    renderRoom();
    channel = sb.channel('room-' + room.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: 'id=eq.' + room.id }, (p) => {
        if (p.new && p.new.version >= (room?room.version:-1)) { room = p.new; renderRoom(); }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'room_id=eq.' + room.id }, (p) => addMsg(p.new))
      .subscribe((s) => { online = s === 'SUBSCRIBED'; const c = document.getElementById('conn'); if (c) paintConn(c); });
    loadMsgs();
    poll = setInterval(refresh, 3000);
  }
  async function refresh() {
    if (!room) return;
    const { data } = await sb.from('rooms').select('*').eq('id', room.id).maybeSingle();
    if (data && data.version > (room?room.version:-1)) { room = data; renderRoom(); }
    loadMsgs();
  }
  /* ---------- Chat ---------- */
  async function loadMsgs() {
    if (!room) return;
    const last = msgs.length ? msgs[msgs.length - 1].id : 0;
    const { data } = await sb.from('messages').select('*').eq('room_id', room.id).gt('id', last).order('id').limit(100);
    if (data) data.forEach(addMsg);
  }
  function addMsg(m) {
    if (!room || m.room_id !== room.id || msgs.some((x) => x.id === m.id)) return;
    msgs.push(m); msgs.sort((a, b) => a.id - b.id);
    if (chatBox) paintMsgs();
  }
  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const n = new Date();
    const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    try {
      const t = new Intl.DateTimeFormat('ar', { hour: '2-digit', minute: '2-digit' }).format(d);
      if (sameDay) return t;
      return new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'short' }).format(d) + ' · ' + t;
    } catch (e) {
      const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      return sameDay ? hm : (d.getDate() + '/' + (d.getMonth() + 1) + ' ' + hm);
    }
  }
  function paintMsgs() {
    const l = chatBox.querySelector('.cmsgs');
    l.innerHTML = msgs.length ? msgs.map((m) => {
      const who = roomProfiles[m.sender] || { display_name: m.sender_name, avatar: 'a1' };
      return `<div class="cm ${m.sender === uid ? 'mine' : ''}"><span class="cav">${ava(who)}</span><div class="cbody"><span class="cn">${ver(who)}${esc(m.sender_name)}</span><span class="cb">${esc(m.body)}</span><time class="ct" dir="auto" datetime="${esc(m.created_at || '')}">${esc(fmtTime(m.created_at))}</time></div></div>`;
    }).join('') : '<div class="cempty">لا توجد رسائل بعد</div>';
    l.scrollTop = l.scrollHeight;
  }
  function mountChat() {
    if (!chatBox) {
      chatBox = document.createElement('div'); chatBox.className = 'chat';
      chatBox.innerHTML = `<div class="ch">${ico('chat')}محادثة الغرفة</div><div class="cmsgs"></div>
        <form class="cform"><input maxlength="300" placeholder="اكتب رسالة..." autocomplete="off"><button class="btn pri" type="submit">${ico('send')}إرسال</button></form>`;
      chatBox.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        const inp = chatBox.querySelector('input'), t = inp.value.trim();
        if (!t) return;
        inp.value = '';
        const { data, error } = await sb.rpc('send_message', { p_room: room.id, p_body: t });
        if (error) { inp.value = t; return toast(msg(error), true); }
        addMsg(data);
      };
      paintMsgs();
    }
    app.appendChild(chatBox);
  }
  function paintConn(c) { c.className = 'conn' + (online ? '' : ' bad'); c.innerHTML = ico('wifi') + (online ? 'متصل' : 'يعاد الاتصال...'); }

  function renderRoom() {
    const ci = chatBox && chatBox.querySelector('input'), had = ci && document.activeElement === ci, ss = had ? ci.selectionStart : 0, se = had ? ci.selectionEnd : 0, sy = window.scrollY;
    renderRoomInner();
    if (chatBox) { const cm = chatBox.querySelector('.cmsgs'); if (cm) cm.scrollTop = cm.scrollHeight; }
    if (had) { try { ci.focus({ preventScroll: true }); ci.setSelectionRange(ss, se); } catch (e) {} }
    if (Math.abs(window.scrollY - sy) > 2) window.scrollTo(0, sy);
  }
  function renderRoomInner() {
    if (room.status !== 'waiting' && room.game === 'rps') renderRPS();
    else if (room.status !== 'waiting' && room.game === 'c4') renderC4();
    else if (room.status !== 'waiting' && room.game === 'sos') renderSOS();
    else if (room.status !== 'waiting' && room.game === 'nim') renderNim();
    else if (room.status !== 'waiting' && room.game === 'dots') renderDots();
    else if (room.status !== 'waiting' && room.game === 'oth') renderOth();
    else if (room.status !== 'waiting' && room.game === 'chk') renderChk();
    else if (room.status !== 'waiting' && room.game === 'man') renderMan();
    else if (room.status !== 'waiting' && room.game === 'mm') renderMM();
    else if (room.status !== 'waiting' && room.game === 'abj') renderAbj();
    else if (room.status !== 'waiting' && room.game === 'wch') renderWch();
    else if (room.status !== 'waiting' && room.game === 'hl') renderHL();
    else if (room.status !== 'waiting' && room.game === 'mathal') renderMth();
    else if (room.status !== 'waiting' && room.game === 'gw') renderGw();
    else if (room.status !== 'waiting' && room.game === 'bs') renderBs();
    else if (room.status !== 'waiting' && room.game === 'bg') renderBg();
    else renderXO();
    if (room.status !== 'waiting') mountChat();
  }
  function actions(r) {
    return `<div class="actions">${r.status === 'finished' ? `<button class="btn pri" id="rm">${ico('refresh')}مباراة جديدة</button>` : `<button class="btn danger" id="rs">${ico('flag')}استسلام</button>`}<button class="btn ghost" id="lv">${ico('back')}مغادرة</button></div><div class="conn" id="conn"></div>`;
  }
  function bindActions(r) {
    paintConn(document.getElementById('conn'));
    const rm = document.getElementById('rm'); if (rm) rm.onclick = async () => { const { data, error } = await sb.rpc('rematch', { p_room: r.id }); if (error) return toast(msg(error), true); room = data; renderRoom(); };
    const rs = document.getElementById('rs'); if (rs) rs.onclick = async () => { if (!confirm('هل تريد الاستسلام؟')) return; const { data, error } = await sb.rpc('resign', { p_room: r.id }); if (error) return toast(msg(error), true); room = data; renderRoom(); };
    document.getElementById('lv').onclick = () => { location.hash = '#/'; };
  }
  function renderXO() {
    const r = room, host = r.host === uid;
    if (r.status === 'waiting') {
      app.innerHTML = `<div class="panel lobby">
        <h1>غرفتك جاهزة</h1><p class="sub">شارك هذا الرمز مع صديقك. تبدأ المباراة فور انضمامه.</p>
        <div class="code-box"><span class="code" id="cd">${esc(r.code)}</span>
          <button class="btn" id="cp">${ico('copy')}نسخ</button></div>
        <p class="sub"><span class="pulse"></span>بانتظار اللاعب الثاني</p>
        <div style="margin-top:22px"><button class="btn ghost" id="bk">${ico('back')}رجوع</button></div></div>`;
      document.getElementById('cp').onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(r.code) : Promise.reject()).then(() => toast('تم نسخ الرمز'), () => toast('الرمز: ' + r.code)); };
      document.getElementById('bk').onclick = () => { location.hash = '#/'; };
      return;
    }
    const marks = r.state.marks || {}, board = r.state.board || [], line = r.state.line || [];
    const oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}">
      <div class="mk">${ico(marks[id] === 'X' ? 'x' : 'o', marks[id] === 'X' ? 'x' : 'o')}</div>
      <div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    let st = '', cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، اختر خانة' : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت هذه الجولة'; cls = 'lose'; }
    app.innerHTML = `<div class="board-wrap">
      <div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>
      <div class="board">${board.map((v, i) => `<button class="cell ${v ? 'used' : ''} ${(!myTurn || v) ? 'lock' : ''} ${line.includes(i) ? 'win' : ''}" data-i="${i}" aria-label="خانة ${i + 1}">${v ? ico(v === 'X' ? 'x' : 'o', v === 'X' ? 'x' : 'o') : ''}</button>`).join('')}</div>
      <div class="actions">
        ${r.status === 'finished' ? `<button class="btn pri" id="rm">${ico('refresh')}مباراة جديدة</button>` : `<button class="btn danger" id="rs">${ico('flag')}استسلام</button>`}
        <button class="btn ghost" id="lv">${ico('back')}مغادرة</button>
      </div>
      <div class="conn" id="conn"></div></div>`;
    paintConn(document.getElementById('conn'));
    app.querySelectorAll('.cell').forEach((b) => b.onclick = async () => {
      if (!myTurn || b.classList.contains('used')) return;
      const { data, error } = await sb.rpc('xo_move', { p_room: r.id, p_cell: +b.dataset.i });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    const rm = document.getElementById('rm'); if (rm) rm.onclick = async () => {
      const { data, error } = await sb.rpc('rematch', { p_room: r.id }); if (error) return toast(msg(error), true); room = data; renderRoom();
    };
    const rs = document.getElementById('rs'); if (rs) rs.onclick = async () => {
      if (!confirm('هل تريد الاستسلام؟')) return;
      const { data, error } = await sb.rpc('resign', { p_room: r.id }); if (error) return toast(msg(error), true); room = data; renderRoom();
    };
    document.getElementById('lv').onclick = () => { location.hash = '#/'; };
  }

  /* ---------- Connect Four ---------- */
  function renderC4() {
    const r = room, host = r.host === uid, st0 = r.state, marks = st0.marks, board = st0.board, line = st0.line || [];
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk"><span class="disc d${marks[id]}"></span></div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، اختر عموداً' : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت هذه الجولة'; cls = 'lose'; }
    let cells = '';
    for (let rw = 0; rw < 6; rw++) for (let c = 0; c < 7; c++) {
      const i = rw * 7 + c, v = board[i];
      cells += `<button class="c4cell ${myTurn ? '' : 'lock'}" data-c="${c}" aria-label="عمود ${c + 1}"><span class="disc ${v ? 'd' + v : 'empty'} ${line.includes(i) ? 'win' : ''} ${st0.last === i ? 'drop' : ''}"></span></button>`;
    }
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div><div class="status ${cls}">${st}</div><div class="c4board" dir="ltr">${cells}</div>${actions(r)}</div>`;
    app.querySelectorAll('.c4cell').forEach((b) => b.onclick = async () => {
      if (!myTurn) return;
      const { data, error } = await sb.rpc('c4_move', { p_room: r.id, p_col: +b.dataset.c });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Rock Paper Scissors ---------- */
  const RPS = { rock: 'حجر', paper: 'ورقة', scissors: 'مقص' };
  function renderRPS() {
    const r = room, host = r.host === uid, s = r.state, oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    const mine = !!(s.chosen && s.chosen[uid]), theirs = !!(s.chosen && s.chosen[oppId]);
    const sc = (id) => (s.scores && s.scores[id]) || 0;
    const pl = (id, name, you) => `<div class="pl"><div class="mk score">${sc(id)}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' ? (s.chosen && s.chosen[id] ? 'اختار' : 'يفكر...') : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = mine ? 'بانتظار اختيار ' + esc(oppName) : 'الجولة ' + s.round + '، اختر الآن';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت المباراة'; cls = 'lose'; }
    let last = '';
    if (s.last) {
      const l = s.last, me = l.choices[uid], op = l.choices[oppId];
      const res = !l.winner ? 'تعادل' : (l.winner === uid ? 'فزت بالجولة' : 'خسرت الجولة');
      last = `<div class="reveal"><div class="rv">${ico(me)}<span>${RPS[me]}</span></div><div class="rvres ${!l.winner ? '' : (l.winner === uid ? 'win' : 'lose')}">الجولة ${l.round}: ${res}</div><div class="rv">${ico(op)}<span>${RPS[op]}</span></div></div>`;
    }
    const canPick = r.status === 'playing' && !mine;
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div><div class="sub" style="text-align:center">الأول إلى ${s.target} نقاط</div><div class="status ${cls}">${st}</div>${last}
      <div class="rps">${Object.keys(RPS).map((k) => `<button class="rpsb ${canPick ? '' : 'lock'}" data-k="${k}">${ico(k, 'big')}<span>${RPS[k]}</span></button>`).join('')}</div>${actions(r)}</div>`;
    app.querySelectorAll('.rpsb').forEach((b) => b.onclick = async () => {
      if (!canPick) return;
      app.querySelectorAll('.rpsb').forEach((x) => x.classList.add('lock'));
      const { data, error } = await sb.rpc('rps_choose', { p_room: r.id, p_choice: b.dataset.k });
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- SOS ---------- */
  let sosLetter = 'S';
  function renderSOS() {
    const r = room, host = r.host === uid, s = r.state, board = s.board;
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const owner = {};
    (s.lines || []).forEach((l) => l.c.forEach((i) => { owner[i] = l.by === r.host ? 'h' : 'g'; }));
    const pl = (id, name, you, tag) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk score sc-${tag}">${(s.scores && s.scores[id]) || 0}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، اختر حرفاً ثم خانة' : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت هذه المباراة'; cls = 'lose'; }
    const last = s.last ? s.last.cell : -1;
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host, 'h')}${pl(r.guest, r.guest_name, !host, 'g')}</div>
      <div class="status ${cls}">${st}</div>
      <div class="sosbar"><button class="btn ${sosLetter === 'S' ? 'pri' : ''}" data-l="S">S</button><button class="btn ${sosLetter === 'O' ? 'pri' : ''}" data-l="O">O</button></div>
      <div class="sosboard" dir="ltr">${board.map((v, i) => `<button class="scell ${v ? 'used' : ''} ${owner[i] ? 'ow-' + owner[i] : ''} ${last === i ? 'lastc' : ''} ${(!myTurn || v) ? 'lock' : ''}" data-i="${i}">${v}</button>`).join('')}</div>
      ${actions(r)}</div>`;
    app.querySelectorAll('.sosbar .btn').forEach((b) => b.onclick = () => { sosLetter = b.dataset.l; renderRoom(); });
    app.querySelectorAll('.scell').forEach((b) => b.onclick = async () => {
      if (!myTurn || b.classList.contains('used')) return;
      const { data, error } = await sb.rpc('sos_move', { p_room: r.id, p_cell: +b.dataset.i, p_letter: sosLetter });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Mastermind ---------- */
  let mmDraft = [-1, -1, -1, -1], mmRoom = null;
  function renderMM() {
    const r = room, host = r.host === uid, s = r.state;
    if (mmRoom !== r.id) { mmRoom = r.id; mmDraft = [-1, -1, -1, -1]; }
    const oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const setup = s.phase === 'setup', iReady = s.ready && s.ready[uid];
    const mine = (s.guesses && s.guesses[uid]) || [], theirs = (s.guesses && s.guesses[oppId]) || [];
    const peg = (c, extra) => `<span class="mpeg c${c} ${extra || ''}"></span>`;
    const fb = (g) => `<span class="fbk">${Array.from({ length: 4 }, (_, i) => `<i class="${i < g.b ? 'bk' : i < g.b + g.w ? 'wh' : ''}"></i>`).join('')}</span>`;
    const row = (g) => `<div class="mrow">${g.g.map((c) => peg(c)).join('')}${fb(g)}</div>`;
    let st, cls = '';
    if (r.status === 'playing') st = setup ? (iReady ? 'بانتظار ' + esc(oppName) + ' ليثبّت رمزه' : 'ثبّت رمزك السري من أربعة ألوان') : (myTurn ? 'دورك، خمّن رمز ' + esc(oppName) : 'بانتظار تخمين ' + esc(oppName));
    else if (r.result === 'draw') st = 'تعادل، لم يُكسر أي رمز';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'كسرت الرمز، فزت'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'كسر خصمك رمزك'; cls = 'lose'; }
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && (setup ? !(s.ready && s.ready[id]) : r.turn === id) ? 'turn' : ''}"><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${setup ? (s.ready && s.ready[id] ? 'ثبّت رمزه' : 'يختار رمزه') : (r.turn === id ? 'دوره الآن' : '&nbsp;')}</div></div></div>`;
    const canEdit = r.status === 'playing' && ((setup && !iReady) || (!setup && myTurn));
    const sec = s.secrets ? `<div class="sub" style="text-align:center">الرموز السرية</div><div class="mrow rev"><span>${esc(host ? r.host_name : r.guest_name)}</span>${(s.secrets[uid] || []).map((c) => peg(c)).join('')}</div><div class="mrow rev"><span>${esc(oppName)}</span>${(s.secrets[oppId] || []).map((c) => peg(c)).join('')}</div>` : '';
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>
      ${setup ? '' : `<div class="sub" style="text-align:center">تخميناتك (${mine.length}/${s.max})</div><div class="mlist">${mine.map(row).join('') || '<div class="nimempty">لا تخمينات بعد</div>'}</div>`}
      ${canEdit ? `<div class="mrow draft">${mmDraft.map((c, i) => `<button class="mpeg slot c${c}" data-i="${i}" aria-label="خانة"></button>`).join('')}</div>
        <div class="mpal">${[0, 1, 2, 3, 4, 5].map((c) => `<button class="mpeg c${c} pal" data-c="${c}" aria-label="لون"></button>`).join('')}</div>
        <div class="actions"><button class="btn pri" id="mmgo" ${mmDraft.includes(-1) ? 'disabled' : ''}>${ico('check')}${setup ? 'تثبيت الرمز' : 'تخمين'}</button></div>` : ''}
      ${!setup && theirs.length ? `<div class="sub" style="text-align:center">تخمينات ${esc(oppName)} لرمزك</div><div class="mlist small">${theirs.map(row).join('')}</div>` : ''}
      ${sec}${actions(r)}</div>`;
    app.querySelectorAll('.pal').forEach((b) => b.onclick = () => { const i = mmDraft.indexOf(-1); if (i < 0) return; mmDraft[i] = +b.dataset.c; renderRoom(); });
    app.querySelectorAll('.slot').forEach((b) => b.onclick = () => { mmDraft[+b.dataset.i] = -1; renderRoom(); });
    const go = document.getElementById('mmgo'); if (go) go.onclick = async () => {
      go.disabled = true; const code = mmDraft.slice(); mmDraft = [-1, -1, -1, -1];
      const { data, error } = await sb.rpc(setup ? 'mm_set' : 'mm_guess', setup ? { p_room: r.id, p_code: code } : { p_room: r.id, p_guess: code });
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    };
    bindActions(r);
  }

  /* ---------- Animal / Plant / Object ---------- */
  let abjDraft = ['', '', '', '', ''], abjRound = null, abjTimer = null, abjBusy = 0;
  function abjNow() { return Date.now() / 1000; }
  function abjLoop() {
    if (abjTimer) return;
    abjTimer = setInterval(async () => {
      if (!room || room.game !== 'abj' || room.status !== 'playing') { const t = document.getElementById('abjt'); if (t) t.textContent = ''; return; }
      const s = room.state, now = abjNow(), t = document.getElementById('abjt');
      if (s.phase === 'write') {
        const left = Math.max(0, Math.ceil(s.deadline - now)); if (t) t.textContent = left + ' ث';
        if (now >= s.deadline - 0.4 && !(s.submitted && s.submitted[uid]) && !abjBusy) {
          abjBusy = 1; document.querySelectorAll('.abjin').forEach((el, i) => abjDraft[i] = el.value);
          const { data } = await sb.rpc('abj_submit', { p_room: room.id, p_answers: abjDraft.slice() });
          abjBusy = 0; if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
        } else if (now > s.deadline + 3.5 && !abjBusy) {
          abjBusy = 1; const { data } = await sb.rpc('abj_tick', { p_room: room.id }); abjBusy = 0;
          if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
        }
      } else if (s.phase === 'review') {
        const left = Math.max(0, Math.ceil(s.rdeadline - now)); if (t) t.textContent = left + ' ث';
        if (now > s.rdeadline + 0.6 && !abjBusy) {
          abjBusy = 1; const { data } = await sb.rpc('abj_tick', { p_room: room.id }); abjBusy = 0;
          if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
        }
      }
    }, 1000);
  }
  function renderAbj() {
    abjLoop();
    const r = room, host = r.host === uid, s = r.state, oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    if (abjRound !== r.id + ':' + s.round) { abjRound = r.id + ':' + s.round; abjDraft = ['', '', '', '', '']; }
    const sc = (id) => (s.scores && s.scores[id]) || 0;
    const pl = (id, name, you) => `<div class="pl"><div class="mk score">${sc(id)}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${s.phase === 'write' && s.submitted && s.submitted[id] ? 'أرسل إجاباته' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = s.phase === 'write' ? (s.submitted[uid] ? 'بانتظار ' + esc(oppName) : 'اكتب كلمة لكل خانة تبدأ بالحرف') : 'راجع إجابات الخصم، لديك مهلة للاعتراض';
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'فاز خصمك بالمباراة'; cls = 'lose'; }
    const pts = (rr) => rr.res.map((x) => (host ? x.h : x.g)).reduce((p, c) => p + c, 0);
    const logs = (s.rounds_log || []);
    const last = logs.length ? logs[logs.length - 1] : null;
    const logHtml = (lg) => `<div class="abjlog"><div class="sub">الجولة ${lg.round}، الحرف ${esc(lg.letter)}</div>${s.cats.map((c, i) => { const x = lg.res[i]; const mp = host ? x.h : x.g, op = host ? x.g : x.h; return `<div class="abjrow"><span class="cat">${c}</span><span class="ans">${esc(lg.answers[uid][i] || '-')}</span><span class="ans">${esc(lg.answers[oppId][i] || '-')}</span><span class="pt ${x.x ? 'ex' : ''}">${x.x ? 'مستبعد' : mp + ' / ' + op}</span></div>`; }).join('')}</div>`;
    let body = '';
    if (r.status === 'playing' && s.phase === 'write') {
      body = `${last ? logHtml(last) : ''}<div class="abjhead"><div class="abjletter">${esc(s.letter)}</div><div class="sub">الجولة ${s.round} من ${s.rounds}</div><div class="abjtimer" id="abjt"></div></div>
        <div class="abjform">${s.cats.map((c, i) => `<label class="abjfield"><span>${c}</span><input class="abjin" data-i="${i}" maxlength="30" autocomplete="off" value="${esc(abjDraft[i])}" ${s.submitted[uid] ? 'disabled' : ''}></label>`).join('')}</div>
        ${s.submitted[uid] ? '' : `<div class="actions"><button class="btn pri" id="abjgo">${ico('check')}إرسال الإجابات</button></div>`}`;
    } else if (r.status === 'playing') {
      const mine = s.answers[uid], theirs = s.answers[oppId], my_obj = s.obj[uid], their_obj = s.obj[oppId];
      body = `<div class="abjhead"><div class="abjletter">${esc(s.letter)}</div><div class="sub">الجولة ${s.round} من ${s.rounds}، مهلة الاعتراض</div><div class="abjtimer" id="abjt"></div></div>
        <div class="abjlog">${s.cats.map((c, i) => `<div class="abjrow"><span class="cat">${c}</span><span class="ans ${their_obj[i] ? 'obj' : ''}">${esc(mine[i] || '-')}</span><span class="ans ${my_obj[i] ? 'obj' : ''}">${esc(theirs[i] || '-')}</span><button class="objbtn ${my_obj[i] ? 'on' : ''}" data-i="${i}">${my_obj[i] ? 'ألغِ الاعتراض' : 'اعتراض'}</button></div>`).join('')}</div>
        <div class="sub" style="text-align:center">الخانة المعترض عليها تستبعد لكلا اللاعبين</div>`;
    } else { body = logs.map(logHtml).join('') + `<div class="sub" style="text-align:center">المجموع: أنت ${sc(uid)} مقابل ${sc(oppId)}</div>`; }
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div><div class="status ${cls}">${st}</div>${body}${actions(r)}</div>`;
    app.querySelectorAll('.abjin').forEach((el) => el.oninput = () => { abjDraft[+el.dataset.i] = el.value; });
    const go = document.getElementById('abjgo'); if (go) go.onclick = async () => {
      go.disabled = true; abjBusy = 1; document.querySelectorAll('.abjin').forEach((el, i) => abjDraft[i] = el.value);
      const { data, error } = await sb.rpc('abj_submit', { p_room: r.id, p_answers: abjDraft.slice() }); abjBusy = 0;
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    };
    app.querySelectorAll('.objbtn').forEach((b) => b.onclick = async () => {
      const i = +b.dataset.i, on = !(s.obj[uid][i]);
      const { data, error } = await sb.rpc('abj_object', { p_room: r.id, p_cat: i, p_on: on });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Word challenge ---------- */
  let wchDraft = ['', '', '', '', ''], wchRound = null, wchTimer = null, wchBusy = 0;
  function wchNow() { return Date.now() / 1000; }
  function wchLoop() {
    if (wchTimer) return;
    wchTimer = setInterval(async () => {
      if (!room || room.game !== 'wch' || room.status !== 'playing') { const t = document.getElementById('abjt'); if (t) t.textContent = ''; return; }
      const s = room.state, now = wchNow(), t = document.getElementById('abjt');
      if (s.phase === 'write') {
        const left = Math.max(0, Math.ceil(s.deadline - now)); if (t) t.textContent = left + ' ث';
        if (now >= s.deadline - 0.4 && !(s.submitted && s.submitted[uid]) && !wchBusy) {
          wchBusy = 1; document.querySelectorAll('.abjin').forEach((el, i) => wchDraft[i] = el.value);
          const { data } = await sb.rpc('wch_submit', { p_room: room.id, p_answers: wchDraft.slice() });
          wchBusy = 0; if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
        } else if (now > s.deadline + 3.5 && !wchBusy) {
          wchBusy = 1; const { data } = await sb.rpc('wch_tick', { p_room: room.id }); wchBusy = 0;
          if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
        }
      } else if (s.phase === 'review') {
        const left = Math.max(0, Math.ceil(s.rdeadline - now)); if (t) t.textContent = left + ' ث';
        if (now > s.rdeadline + 0.6 && !wchBusy) {
          wchBusy = 1; const { data } = await sb.rpc('wch_tick', { p_room: room.id }); wchBusy = 0;
          if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
        }
      }
    }, 1000);
  }
  function renderWch() {
    wchLoop();
    const r = room, host = r.host === uid, s = r.state, oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    if (wchRound !== r.id + ':' + s.round) { wchRound = r.id + ':' + s.round; wchDraft = ['', '', '', '', '']; }
    const sc = (id) => (s.scores && s.scores[id]) || 0;
    const pl = (id, name, you) => `<div class="pl"><div class="mk score">${sc(id)}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${s.phase === 'write' && s.submitted && s.submitted[id] ? 'أرسل إجاباته' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = s.phase === 'write' ? (s.submitted[uid] ? 'بانتظار ' + esc(oppName) : 'كوّن كلمات من ثلاثة أحرف أو أكثر من الحروف المعروضة') : 'راجع إجابات الخصم، لديك مهلة للاعتراض';
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'فاز خصمك بالمباراة'; cls = 'lose'; }
    const pts = (rr) => rr.res.map((x) => (host ? x.h : x.g)).reduce((p, c) => p + c, 0);
    const logs = (s.rounds_log || []);
    const last = logs.length ? logs[logs.length - 1] : null;
    const logHtml = (lg) => `<div class="abjlog"><div class="sub">الجولة ${lg.round}، الحروف ${esc([...lg.letter].join(' '))}</div>${s.cats.map((c, i) => { const x = lg.res[i]; const mp = host ? x.h : x.g, op = host ? x.g : x.h; return `<div class="abjrow"><span class="cat">${c}</span><span class="ans">${esc(lg.answers[uid][i] || '-')}</span><span class="ans">${esc(lg.answers[oppId][i] || '-')}</span><span class="pt ${x.x ? 'ex' : ''}">${x.x ? 'مستبعد' : mp + ' / ' + op}</span></div>`; }).join('')}</div>`;
    let body = '';
    if (r.status === 'playing' && s.phase === 'write') {
      body = `${last ? logHtml(last) : ''}<div class="abjhead"><div class="abjletter rack">${[...s.letter].map((c) => `<b>${c}</b>`).join("")}</div><div class="sub">الجولة ${s.round} من ${s.rounds}</div><div class="abjtimer" id="abjt"></div></div>
        <div class="abjform">${s.cats.map((c, i) => `<label class="abjfield"><span>كلمة ${c}</span><input class="abjin" data-i="${i}" maxlength="30" autocomplete="off" value="${esc(wchDraft[i])}" ${s.submitted[uid] ? 'disabled' : ''}></label>`).join('')}</div>
        ${s.submitted[uid] ? '' : `<div class="actions"><button class="btn pri" id="abjgo">${ico('check')}إرسال الإجابات</button></div>`}`;
    } else if (r.status === 'playing') {
      const mine = s.answers[uid], theirs = s.answers[oppId], my_obj = s.obj[uid], their_obj = s.obj[oppId];
      body = `<div class="abjhead"><div class="abjletter rack">${[...s.letter].map((c) => `<b>${c}</b>`).join("")}</div><div class="sub">الجولة ${s.round} من ${s.rounds}، مهلة الاعتراض</div><div class="abjtimer" id="abjt"></div></div>
        <div class="abjlog">${s.cats.map((c, i) => `<div class="abjrow"><span class="cat">${c}</span><span class="ans ${their_obj[i] ? 'obj' : ''}">${esc(mine[i] || '-')}</span><span class="ans ${my_obj[i] ? 'obj' : ''}">${esc(theirs[i] || '-')}</span><button class="objbtn ${my_obj[i] ? 'on' : ''}" data-i="${i}">${my_obj[i] ? 'ألغِ الاعتراض' : 'اعتراض'}</button></div>`).join('')}</div>
        <div class="sub" style="text-align:center">الخانة المعترض عليها تستبعد لكلا اللاعبين</div>`;
    } else { body = logs.map(logHtml).join('') + `<div class="sub" style="text-align:center">المجموع: أنت ${sc(uid)} مقابل ${sc(oppId)}</div>`; }
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div><div class="status ${cls}">${st}</div>${body}${actions(r)}</div>`;
    app.querySelectorAll('.abjin').forEach((el) => el.oninput = () => { wchDraft[+el.dataset.i] = el.value; });
    const go = document.getElementById('abjgo'); if (go) go.onclick = async () => {
      go.disabled = true; wchBusy = 1; document.querySelectorAll('.abjin').forEach((el, i) => wchDraft[i] = el.value);
      const { data, error } = await sb.rpc('wch_submit', { p_room: r.id, p_answers: wchDraft.slice() }); wchBusy = 0;
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    };
    app.querySelectorAll('.objbtn').forEach((b) => b.onclick = async () => {
      const i = +b.dataset.i, on = !(s.obj[uid][i]);
      const { data, error } = await sb.rpc('wch_object', { p_room: r.id, p_cat: i, p_on: on });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Higher / Lower ---------- */
  function renderHL() {
    const r = room, host = r.host === uid, s = r.state;
    const oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const gs = s.guesses || [], mine = gs.filter((g) => g.by === uid).length, theirs = gs.filter((g) => g.by === oppId).length;
    const pl = (id, name, you, n) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk score">${n}/${s.max}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، خمّن الرقم السري' : 'بانتظار تخمين ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل، الرقم كان ' + s.secret;
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : (gs.length && gs[gs.length - 1].d === 'hit' ? 'أصبت الرقم ' + s.secret + '، فزت' : 'كنت الأقرب إلى ' + s.secret + '، فزت'); cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : (gs.length && gs[gs.length - 1].d === 'hit' ? 'أصاب خصمك الرقم ' + s.secret : 'كان خصمك الأقرب إلى ' + s.secret); cls = 'lose'; }
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host, gs.filter((g) => g.by === r.host).length)}${pl(r.guest, r.guest_name, !host, gs.filter((g) => g.by === r.guest).length)}</div>
      <div class="status ${cls}">${st}</div>
      <div class="hlrange"><span>${s.lo}</span><i></i><span>${s.hi}</span></div><div class="sub" style="text-align:center">الرقم السري بين هذين الرقمين</div>
      ${myTurn ? `<form class="hlform" id="hlf"><input id="hln" type="number" inputmode="numeric" min="${s.lo}" max="${s.hi}" placeholder="${s.lo} - ${s.hi}" autocomplete="off"><button class="btn pri" id="hlgo">${ico('check')}خمّن</button></form>` : ''}
      <div class="hllist">${gs.slice().reverse().map((g) => `<div class="hlrow ${g.d}"><span>${esc(g.by === uid ? 'أنت' : oppName)}</span><b>${g.n}</b><em>${g.d === 'hit' ? 'صحيح' : g.d === 'higher' ? 'أعلى' : 'أدنى'}</em></div>`).join('')}</div>
      ${actions(r)}</div>`;
    const f = document.getElementById('hlf'); if (f) { const inp = document.getElementById('hln'); inp.focus(); f.onsubmit = async (e) => {
      e.preventDefault(); const n = parseInt(inp.value, 10); if (!(n >= 1 && n <= 100)) return toast('اكتب رقماً من 1 إلى 100', true);
      document.getElementById('hlgo').disabled = true;
      const { data, error } = await sb.rpc('hl_guess', { p_room: r.id, p_n: n });
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    }; }
    bindActions(r);
  }

  /* ---------- Guess Who ---------- */
  const GW_NM = ['أحمد','محمد','عثمان','خالد','يوسف','عمر','حسن','إبراهيم','بشير','طارق','فاطمة','آمنة','مريم','سارة','هدى','نور','زينب','ليلى','سلمى','أميرة'];
  const GW_CH = [["m","black",0,0,1,"tan",1],["m","brown",1,0,0,"dark",0],["m","gray",0,1,1,"dark",1],["m","none",1,0,0,"tan",1],["m","black",0,1,0,"light",0],["m","red",0,0,1,"light",1],["m","brown",0,0,0,"dark",1],["m","none",0,1,1,"tan",0],["m","gray",1,0,1,"dark",0],["m","black",1,1,0,"tan",1],["f","black",0,0,0,"dark",1],["f","brown",1,0,0,"tan",0],["f","red",0,1,0,"light",1],["f","black",1,0,0,"light",1],["f","gray",1,1,0,"tan",0],["f","brown",0,0,0,"light",1],["f","black",0,1,0,"dark",0],["f","red",1,0,0,"tan",1],["f","brown",0,1,0,"dark",1],["f","gray",0,0,0,"light",0]];
  const GW_Q = ['هل هو ذكر؟','هل شعره أسود؟','هل شعره بني؟','هل شعره أحمر؟','هل شعره رمادي؟','هل هو أصلع؟','هل يلبس نظارة؟','هل يلبس قبعة؟','هل لديه لحية؟','هل بشرته داكنة؟','هل بشرته فاتحة؟','هل هو مبتسم؟'];
  const GW_SKIN = { dark: '#8a5a3c', tan: '#c58c5e', light: '#f1c9a5' };
  const GW_HAIR = { black: '#1c1c24', brown: '#5a3a24', red: '#b5482a', gray: '#b9bcc4' };
  const GW_SHIRT = ['#3b4a8f', '#2f6f6a', '#7a3b6b', '#8a5a2f', '#3a5f9c'];
  function gwAvatar(i) {
    const [g, hair, gl, hat, bd, sk, sm] = GW_CH[i], skin = GW_SKIN[sk], hc = GW_HAIR[hair] || '#333';
    let s = `<svg viewBox="0 0 80 80" class="gwav" aria-hidden="true"><rect width="80" height="80" rx="14" fill="#1b1d2b"/><path d="M12 80Q14 64 40 62Q66 64 68 80Z" fill="${GW_SHIRT[i % 5]}"/>`;
    if (g === 'f' && hair !== 'none') s += `<path d="M21 36Q21 12 40 12Q59 12 59 36L61 66Q40 70 19 66Z" fill="${hc}"/>`;
    s += `<ellipse cx="40" cy="42" rx="17" ry="21" fill="${skin}"/>`;
    if (bd) s += `<path d="M24 46Q40 80 56 46Q50 60 40 60Q30 60 24 46Z" fill="${hc}"/>`;
    if (hair !== 'none') s += `<path d="M22 38Q22 14 40 14Q58 14 58 38Q50 25 40 25Q30 25 22 38Z" fill="${hc}"/>`;
    if (hat) s += `<ellipse cx="40" cy="24" rx="25" ry="4" fill="#d8b04a"/><path d="M26 24Q26 8 40 8Q54 8 54 24Z" fill="#c99b2e"/>`;
    s += `<circle cx="33" cy="41" r="1.8" fill="#222"/><circle cx="47" cy="41" r="1.8" fill="#222"/>`;
    if (gl) s += `<g fill="none" stroke="#e8e8f0" stroke-width="1.6"><circle cx="33" cy="41" r="5.5"/><circle cx="47" cy="41" r="5.5"/><path d="M38.5 41h3"/></g>`;
    s += sm ? `<path d="M34 53Q40 59 46 53" fill="none" stroke="#3a1f1f" stroke-width="1.8" stroke-linecap="round"/>` : `<path d="M35 55H45" fill="none" stroke="#3a1f1f" stroke-width="1.8" stroke-linecap="round"/>`;
    return s + '</svg>';
  }
  let gwRoom = null, gwMine = null, gwOut = new Set(), gwSel = null, gwMode = 'ask', gwBusy = false;
  function gwLoad() {
    if (gwRoom === room.id) return;
    gwRoom = room.id; gwMine = null; gwSel = null; gwMode = 'ask'; gwOut = new Set();
    try { gwOut = new Set(JSON.parse(localStorage.getItem('gwo:' + room.id) || '[]')); } catch (e) {}
    sb.rpc('gw_mine', { p_room: room.id }).then(({ data }) => { if (data !== null && data !== undefined) { gwMine = data; if (room && room.game === 'gw') renderRoom(); } });
  }
  function renderGw() {
    gwLoad();
    const r = room, host = r.host === uid, s = r.state, oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && s.phase === 'play' && r.turn === uid;
    const picked = s.picked && s.picked[uid];
    const over = s.phase === 'over';
    const myCh = over ? s.secrets[uid] : gwMine;
    const oppCh = over ? s.secrets[host ? r.guest : r.host] : null;
    let st, cls = '';
    if (r.status === 'playing') {
      if (s.phase === 'pick') st = picked ? 'بانتظار ' + esc(oppName) + ' ليختار شخصيته' : 'اختر شخصيتك السرية';
      else st = myTurn ? 'دورك الآن' : 'دور ' + esc(oppName);
    } else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : (s.guesser === uid ? 'خمّنت الشخصية، فزت' : 'أخطأ خصمك في التخمين، فزت'); cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : (s.guesser === uid ? 'تخمينك خاطئ، خسرت' : 'خمّن خصمك شخصيتك، خسرت'); cls = 'lose'; }
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && s.phase === 'play' && r.turn === id ? 'turn' : ''}"><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && s.phase === 'play' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    const asked = new Set((s.log || []).filter((l) => l.by === uid).map((l) => l.q));
    const hint = r.status !== 'playing' ? '' : s.phase === 'pick' ? (picked ? '' : 'المس وجهاً لتختاره ثم اضغط تأكيد. خصمك لن يعرف اختيارك.') : !myTurn ? 'انتظر حتى يسأل خصمك أو يخمّن' : gwMode === 'ask' ? 'اختر سؤالاً. الجواب نعم أو لا. بعده يتحول الدور لخصمك.' : 'المس الوجه الذي تظن أنه شخصية خصمك ثم اضغط تأكيد التخمين.';
    const card = (i) => {
      const cls2 = ['gwc'];
      if (s.phase === 'play' && gwOut.has(i)) cls2.push('out');
      if (gwSel === i) cls2.push('sel');
      if (myCh === i) cls2.push('mine');
      if (over && oppCh === i) cls2.push('opp');
      return `<button class="${cls2.join(' ')}" data-i="${i}" ${r.status !== 'playing' ? 'disabled' : ''} aria-label="${GW_NM[i]}">${gwAvatar(i)}<span>${GW_NM[i]}</span></button>`;
    };
    const mineBox = myCh !== null && myCh !== undefined ? `<div class="gwmine">${gwAvatar(myCh)}<div><div class="sub">شخصيتك السرية</div><b>${GW_NM[myCh]}</b></div></div>` : '';
    const oppBox = over && oppCh !== null ? `<div class="gwmine">${gwAvatar(oppCh)}<div><div class="sub">شخصية ${esc(oppName)}</div><b>${GW_NM[oppCh]}</b></div></div>` : '';
    const log = (s.log || []).slice().reverse().slice(0, 14).map((l) => `<li><span>${l.by === uid ? 'أنت' : esc(oppName)}</span> ${GW_Q[l.q]} <b class="${l.a ? 'yes' : 'no'}">${l.a ? 'نعم' : 'لا'}</b></li>`).join('');
    let ctl = '';
    if (r.status === 'playing' && s.phase === 'pick' && !picked) ctl = `<div class="actions"><button class="btn pri" id="gwpick" ${gwSel === null ? 'disabled' : ''}>${ico('check')}${gwSel === null ? 'اختر وجهاً أولاً' : 'تأكيد: ' + GW_NM[gwSel] + ' شخصيتي'}</button></div>`;
    else if (myTurn) ctl = `<div class="gwtabs"><button class="btn ${gwMode === 'ask' ? 'pri' : 'ghost'}" id="gwm1">اسأل سؤالاً</button><button class="btn ${gwMode === 'guess' ? 'pri' : 'ghost'}" id="gwm2">خمّن الشخصية</button></div>` +
      (gwMode === 'ask' ? `<div class="gwq">${GW_Q.map((q, k) => `<button class="btn ghost" data-q="${k}" ${asked.has(k) ? 'disabled' : ''}>${q}</button>`).join('')}</div>` : `<div class="actions"><button class="btn pri" id="gwguess" ${gwSel === null ? 'disabled' : ''}>${ico('check')}${gwSel === null ? 'اختر وجهاً أولاً' : 'تأكيد التخمين: ' + GW_NM[gwSel]}</button></div>`);
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>
      <div class="nimrules"><b>قواعد اللعبة</b><ol><li>كل لاعب يختار شخصية سرية من اللوح.</li><li>بالدور اسأل سؤال نعم أو لا عن شخصية خصمك، وجوابه يصلك فوراً.</li><li>المس الوجوه لتشطبها حسب الأجوبة (الشطب يظهر عندك فقط).</li><li>حين تعرف الشخصية اضغط خمّن. تخمين صحيح فوز، وتخمين خاطئ خسارة.</li></ol></div>
      ${hint ? `<div class="nimhint ${myTurn || (s.phase === 'pick' && !picked) ? 'mine' : ''}">${hint}</div>` : ''}
      ${mineBox}${oppBox}
      <div class="gwgrid">${GW_NM.map((_, i) => card(i)).join('')}</div>
      ${ctl}
      ${log ? `<ul class="gwlog">${log}</ul>` : ''}
      ${actions(r)}</div>`;
    const sv = () => { try { localStorage.setItem('gwo:' + r.id, JSON.stringify([...gwOut])); } catch (e) {} };
    app.querySelectorAll('.gwc').forEach((b) => b.onclick = () => {
      const i = +b.dataset.i;
      if (s.phase === 'pick' && !picked) gwSel = i;
      else if (myTurn && gwMode === 'guess') gwSel = i;
      else if (s.phase === 'play') { if (gwOut.has(i)) gwOut.delete(i); else gwOut.add(i); sv(); }
      renderRoom();
    });
    const call = async (fn, args) => {
      if (gwBusy) return; gwBusy = true;
      const { data, error } = await sb.rpc(fn, args); gwBusy = false;
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    };
    const gp = document.getElementById('gwpick'); if (gp) gp.onclick = async () => { if (gwSel === null) return; const c = gwSel; gwMine = c; await call('gw_pick', { p_room: r.id, p_char: c }); gwSel = null; };
    const m1 = document.getElementById('gwm1'), m2 = document.getElementById('gwm2');
    if (m1) m1.onclick = () => { gwMode = 'ask'; gwSel = null; renderRoom(); };
    if (m2) m2.onclick = () => { gwMode = 'guess'; gwSel = null; renderRoom(); };
    app.querySelectorAll('.gwq [data-q]').forEach((b) => b.onclick = () => call('gw_ask', { p_room: r.id, p_q: +b.dataset.q }));
    const gg = document.getElementById('gwguess'); if (gg) gg.onclick = () => { if (gwSel === null) return; if (!confirm('تأكيد التخمين: ' + GW_NM[gwSel] + '؟ إن أخطأت تخسر المباراة.')) return; const c = gwSel; gwSel = null; call('gw_guess', { p_room: r.id, p_char: c }); };
    bindActions(r);
  }


  /* ---------- Battleship ---------- */
  let bsRoom = null, bsShips = null, bsDraft = null, bsBusy = 0;
  function bsRandom() {
    const lens = [4, 3, 3, 2], used = new Set(), out = [];
    for (const n of lens) {
      for (let t = 0; t < 500; t++) {
        const h = Math.random() < 0.5, r = Math.floor(Math.random() * (h ? 8 : 8 - n + 1)), c = Math.floor(Math.random() * (h ? 8 - n + 1 : 8));
        const cells = []; for (let k = 0; k < n; k++) cells.push(h ? r * 8 + c + k : (r + k) * 8 + c);
        if (cells.some((x) => used.has(x))) continue;
        cells.forEach((x) => used.add(x)); out.push(cells); break;
      }
    }
    return out.length === 4 ? out : bsRandom();
  }
  function bsLoad() {
    if (bsRoom === room.id) return;
    bsRoom = room.id; bsShips = null; bsDraft = bsRandom();
    sb.rpc('bs_mine', { p_room: room.id }).then(({ data }) => { if (data) { bsShips = data; if (room && room.game === 'bs') renderRoom(); } });
  }

  const BS_FIRE = '<svg viewBox="0 0 40 40"><circle cx="20" cy="22" r="14" fill="rgba(30,30,40,.45)"/><g class="fl"><path d="M20 3C22 12 31 14 31 25 31 32 26 37 20 37 14 37 9 32 9 25 9 18 14 16 15 9 17 13 18 11 20 3Z" fill="#ff6a1a"/><path d="M20 15C21 20 26 21 26 27 26 31 23 34 20 34 17 34 14 31 14 27 14 23 17 22 17 18 18 20 19 18 20 15Z" fill="#ffd24a"/></g></svg>';
  const BS_SPLASH = '<svg viewBox="0 0 40 40"><ellipse cx="20" cy="27" rx="15" ry="5" fill="none" stroke="#dff1ff" stroke-width="1.6" opacity=".85"/><ellipse cx="20" cy="27" rx="8" ry="3" fill="none" stroke="#dff1ff" stroke-width="1.6"/><path d="M20 24C18 18 14 15 12 11M20 24C20 17 20 13 20 7M20 24C22 18 26 15 28 11" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="12" cy="10" r="2.3" fill="#fff"/><circle cx="20" cy="6" r="2.3" fill="#fff"/><circle cx="28" cy="10" r="2.3" fill="#fff"/></svg>';
  function bsKind(sh, all) { if (!all) return 0; const n = sh.length; let k = 0; for (const o of all) { if (o[0] === sh[0]) return k; if (o.length === n) k++; } return 0; }
  function bsHull(n, k) {
    const W = 40 * n, m = n === 2 ? 9 : 7, y2 = 40 - m, bow = n === 2 ? 22 : 30;
    const turret = (x, d, r) => `<g transform="translate(${x},20) scale(${d},1)"><rect x="0" y="${-r * .5 - 1}" width="${r * 2}" height="2.2" fill="#232d47"/><rect x="0" y="${r * .5 - 1.2}" width="${r * 2}" height="2.2" fill="#232d47"/><circle r="${r}" fill="#667491" stroke="#232d47" stroke-width="1.4"/><circle r="${r * .5}" fill="#9aa6bf"/></g>`;
    const funnel = (x, r) => `<ellipse cx="${x}" cy="20" rx="${r}" ry="${r * .85}" fill="#3a4766" stroke="#dbe2f0" stroke-width="1.2"/><ellipse cx="${x}" cy="20" rx="${r * .55}" ry="${r * .45}" fill="#12192b"/>`;
    const bridge = (x, w) => `<rect x="${x}" y="12.5" width="${w}" height="15" rx="3.5" fill="#e6ebf4" stroke="#3c4a69" stroke-width="1.4"/><rect x="${x + w * .55}" y="14.5" width="${w * .35}" height="11" rx="1.5" fill="#2a3d6e"/><rect x="${x + w * .2}" y="19" width="${w * .25}" height="2" fill="#3c4a69"/>`;
    let sup;
    if (n === 4) sup = turret(112, 1, 8) + turret(90, 1, 8) + bridge(54, 24) + funnel(43, 6.5) + turret(28, -1, 8);
    else if (n === 3 && !k) sup = turret(80, 1, 7.5) + bridge(46, 20) + funnel(36, 5.5) + turret(22, -1, 7);
    else if (n === 3) sup = turret(82, 1, 6.5) + bridge(54, 18) + funnel(44, 4.5) + funnel(33, 4.5) + `<circle cx="16" cy="20" r="9" fill="#46557a" stroke="#dbe2f0" stroke-width="1.4"/><path d="M12 15V25M20 15V25M12 20H20" stroke="#dbe2f0" stroke-width="2"/>`;
    else sup = turret(54, 1, 5.5) + bridge(24, 20) + `<circle cx="12" cy="20" r="4" fill="#46557a" stroke="#dbe2f0" stroke-width="1.2"/>`;
    const hull = `M7 ${m}H${W - bow - 2}Q${W - 8} ${m + 1} ${W - 1} 20Q${W - 8} ${y2 - 1} ${W - bow - 2} ${y2}H7Q2 ${y2} 2 ${y2 - 4}V${m + 4}Q2 ${m} 7 ${m}Z`;
    const deck = `M9 ${m + 3}H${W - bow - 2}Q${W - 14} ${m + 4} ${W - 8} 20Q${W - 14} ${y2 - 4} ${W - bow - 2} ${y2 - 3}H9Q5 ${y2 - 3} 5 ${y2 - 6}V${m + 6}Q5 ${m + 3} 9 ${m + 3}Z`;
    return `<path d="${hull}" fill="#56658a" stroke="#1d2842" stroke-width="1.8"/><path d="${deck}" fill="#aab6cc" stroke="#6b7a99" stroke-width="1"/><path d="M8 20H${W - 10}" stroke="#8793ad" stroke-width="1" stroke-dasharray="3 4"/>${sup}`;
  }
  function bsShip(cells, k, cls) {
    const n = cells.length, h = cells[1] === cells[0] + 1, r = Math.floor(cells[0] / 8), c = cells[0] % 8, W = 40 * n;
    const st = `left:${c * 12.5}%;top:${r * 12.5}%;width:${(h ? n : 1) * 12.5}%;height:${(h ? 1 : n) * 12.5}%`;
    const g = bsHull(n, k);
    return `<div class="bsship ${cls} ${h ? 'hz' : 'vt'}" style="${st}"><svg viewBox="${h ? `0 0 ${W} 40` : `0 0 40 ${W}`}" preserveAspectRatio="none">${h ? g : `<g transform="translate(40,0) rotate(90)">${g}</g>`}</svg></div>`;
  }
  function renderBs() {
    bsLoad();
    const r = room, host = r.host === uid, s = r.state, oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    const phase = s.phase, playing = r.status === 'playing', myTurn = playing && phase === 'play' && r.turn === uid;
    const placed = s.placed && s.placed[uid];
    const over = phase === 'over';
    const mine = over ? (s.reveal && s.reveal[uid]) : (bsShips || (phase === 'place' && !placed ? bsDraft : null));
    const oppShips = over && s.reveal ? s.reveal[oppId] : null;
    const myShots = new Map((s.shots && s.shots[uid] || []).map((x) => [x[0], x[1]]));
    const oppShots = new Map((s.shots && s.shots[oppId] || []).map((x) => [x[0], x[1]]));
    const sunkCells = new Set(((s.sunk && s.sunk[uid]) || []).flat());
    const mineCells = new Set((mine || []).flat()), oppCells = new Set((oppShips || []).flat());
    const mySunk = (mine || []).filter((sh) => sh.every((x) => oppShots.has(x))).length;
    let st, cls = '';
    if (playing) {
      if (phase === 'place') st = placed ? 'بانتظار ' + esc(oppName) + ' ليرتب أسطوله' : 'رتّب أسطولك ثم أكّد';
      else st = myTurn ? 'دورك: اختر خانة لقصفها' : 'دور ' + esc(oppName);
    } else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'أغرقت كل سفن ' + esc(oppName) + '، فزت'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'أغرق ' + esc(oppName) + ' أسطولك، خسرت'; cls = 'lose'; }
    const last = s.last;
    const lastTxt = last && phase !== 'place' ? (last.by === uid ? 'قصفتَ: ' : 'قصف ' + esc(oppName) + ': ') + (last.sunk ? 'غرقت سفينة' : last.hit ? 'إصابة' : 'خطأ') : '';
    const cellsHtml = (clickable) => { let h = ''; for (let i = 0; i < 64; i++) h += `<button class="bsc" data-c="${i}" ${clickable && !myShots.has(i) ? '' : 'disabled'} aria-label="خانة ${i + 1}"></button>`; return h; };
    const mark = (i, hit) => `<div class="bsm ${hit ? 'hit' : 'miss'}" style="left:${(i % 8) * 12.5}%;top:${Math.floor(i / 8) * 12.5}%">${hit ? BS_FIRE : BS_SPLASH}</div>`;
    const kOf = (ships) => { const seen = {}; return ships.map((sh) => { const n = sh.length; seen[n] = (seen[n] || 0); return seen[n]++; }); };
    const enemyGrid = () => {
      let ov = '';
      if (oppShips) { const ks = kOf(oppShips); oppShips.forEach((sh, j) => { if (!sh.every((x) => myShots.has(x))) ov += bsShip(sh, ks[j], 'rev'); }); }
      ((s.sunk && s.sunk[uid]) || []).forEach((sh) => { ov += bsShip(sh, bsKind(sh, oppShips), 'sunk'); });
      myShots.forEach((hit, i) => { ov += mark(i, hit); });
      return cellsHtml(myTurn) + `<div class="bsov">${ov}</div>`;
    };
    const myGrid = () => {
      let ov = ''; const ks = kOf(mine || []);
      (mine || []).forEach((sh, j) => { ov += bsShip(sh, ks[j], sh.every((x) => oppShots.has(x)) ? 'sunk' : ''); });
      oppShots.forEach((hit, i) => { ov += mark(i, hit); });
      return cellsHtml(false) + `<div class="bsov">${ov}</div>`;
    };
    const ctl = playing && phase === 'place' && !placed ? `<div class="actions"><button class="btn" id="bsre">${ico('refresh')}ترتيب عشوائي جديد</button><button class="btn pri" id="bsok">${ico('check')}تأكيد الأسطول</button></div>` : '';
    const pl = (id, name, you) => `<div class="pl ${playing && phase === 'play' && r.turn === id ? 'turn' : ''}"><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div></div></div>`;
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>
      <div class="nimrules"><b>قواعد اللعبة</b><ol><li>لوح 8×8 وأسطول من 4 سفن: أطوالها 4 و3 و3 و2.</li><li>رتّب سفنك سراً (يمكنك تغيير الترتيب العشوائي قبل التأكيد).</li><li>بالدور اقصف خانة في لوح خصمك. يُخبرك الخادم فوراً: إصابة أو خطأ.</li><li>من أغرق كل سفن خصمه أولاً فاز. الخادم وحده يعرف أماكن السفن.</li></ol></div>
      ${lastTxt ? `<div class="nimhint ${last.by === uid ? 'mine' : ''}">${lastTxt}</div>` : ''}
      ${phase === 'place' ? '' : `<div class="bslab">لوح ${esc(oppName)}${myTurn ? ' (المس خانة)' : ''}</div><div class="bsgrid enemy">${enemyGrid()}</div>`}
      <div class="bslab">أسطولك${phase === 'place' ? '' : ' (' + (4 - mySunk) + ' من 4 سليمة)'}</div><div class="bsgrid mine">${myGrid()}</div>
      ${ctl}${actions(r)}</div>`;
    const call = async (fn, args) => {
      if (bsBusy) return; bsBusy = 1;
      const { data, error } = await sb.rpc(fn, args); bsBusy = 0;
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room ? room.version : -1)) { room = data; renderRoom(); }
    };
    app.querySelectorAll('.bsgrid.enemy .bsc').forEach((b) => b.onclick = () => call('bs_shoot', { p_room: r.id, p_cell: +b.dataset.c }));
    const re = document.getElementById('bsre'); if (re) re.onclick = () => { bsDraft = bsRandom(); renderRoom(); };
    const ok = document.getElementById('bsok'); if (ok) ok.onclick = async () => { const d = bsDraft; bsShips = d; await call('bs_place', { p_room: r.id, p_ships: d }); };
    bindActions(r);
  }

  /* ---------- Backgammon ---------- */
  let bgSel = null, bgBusy = 0, bgRoomId = null;
  function renderBg() {
    const r = room, host = r.host === uid, s = r.state, sg = host ? 1 : -1;
    if (bgRoomId !== r.id) { bgRoomId = r.id; bgSel = null; }
    const oppName = host ? r.guest_name : r.host_name;
    const playing = r.status === 'playing', myTurn = playing && r.turn === uid;
    const phase = s.phase, mi = host ? 0 : 1;
    const bd = (q) => sg * s.board[host ? q : 23 - q];
    const legal = (myTurn && phase === 'move') ? s.legal : [];
    const srcs = new Set(legal.map((e) => e[0]));
    if (bgSel !== null && !srcs.has(bgSel)) bgSel = null;
    const targets = bgSel === null ? [] : legal.filter((e) => e[0] === bgSel);
    const tset = new Set(targets.map((e) => e[2]));
    const W = 364, SW = W / 13, H = 300, TH = 124, R = 11.5;
    const slotOf = (q) => q < 6 ? 12 - q : q < 12 ? 11 - q : q < 18 ? q - 12 : q - 11;
    const isTop = (q) => q >= 12;
    let g = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" class="bgbd"/><rect x="${6 * SW}" y="0" width="${SW}" height="${H}" class="bgbar"/>`;
    for (let q = 0; q < 24; q++) {
      const x = slotOf(q) * SW, top = isTop(q);
      const pts = top ? `${x + 1},0 ${x + SW - 1},0 ${x + SW / 2},${TH}` : `${x + 1},${H} ${x + SW - 1},${H} ${x + SW / 2},${H - TH}`;
      g += `<polygon points="${pts}" class="bgpt ${q % 2 ? 'a' : 'b'} ${tset.has(q) ? 'tg' : ''}"/>`;
      const v = bd(q), n = Math.abs(v);
      for (let k = 0; k < Math.min(n, 5); k++) {
        const cy = top ? R + 2 + k * (R * 2 + 1) : H - R - 2 - k * (R * 2 + 1);
        g += `<circle cx="${x + SW / 2}" cy="${cy}" r="${R}" class="bgc ${v > 0 ? 'me' : 'op'} ${v > 0 && srcs.has(q) && k === Math.min(n, 5) - 1 ? (bgSel === q ? 'sel' : 'can') : ''}"/>`;
      }
      if (n > 5) { const cy = top ? R + 2 + 4 * (R * 2 + 1) : H - R - 2 - 4 * (R * 2 + 1); g += `<text x="${x + SW / 2}" y="${cy + 4}" class="bgn ${v > 0 ? 'me' : 'op'}">${n}</text>`; }
      if (tset.has(q)) g += `<circle cx="${x + SW / 2}" cy="${top ? TH - 8 : H - TH + 8}" r="6" class="bgdot"/>`;
      g += `<rect x="${x}" y="${top ? 0 : H / 2}" width="${SW}" height="${H / 2}" class="bghit" data-q="${q}"/>`;
    }
    const bx = 6 * SW + SW / 2, myBar = s.bar[mi], opBar = s.bar[1 - mi];
    for (let k = 0; k < Math.min(myBar, 4); k++) g += `<circle cx="${bx}" cy="${H / 2 + 20 + k * (R * 2 + 1)}" r="${R}" class="bgc me ${srcs.has(24) ? (bgSel === 24 ? 'sel' : 'can') : ''}"/>`;
    for (let k = 0; k < Math.min(opBar, 4); k++) g += `<circle cx="${bx}" cy="${H / 2 - 20 - k * (R * 2 + 1)}" r="${R}" class="bgc op"/>`;
    if (myBar) g += `<rect x="${6 * SW}" y="${H / 2}" width="${SW}" height="${H / 2}" class="bghit" data-q="24"/>`;
    const pip = (n, used) => `<span class="bgd ${used ? 'used' : ''}">${n}</span>`;
    let dc = '';
    if (phase === 'move') { const left = [...s.dice]; dc = (s.last && s.last.dice || s.dice).map((d) => { const i = left.indexOf(d); if (i >= 0) { left.splice(i, 1); return pip(d, 0); } return pip(d, 1); }).join(''); }
    else if (s.last && s.last.dice && s.last.dice.length) dc = s.last.dice.map((d) => pip(d, 1)).join('');
    let st, cls = '';
    if (playing) {
      if (phase === 'roll') st = myTurn ? 'دورك: ارمِ النرد' : 'دور ' + esc(oppName) + ': ينتظر رمي النرد';
      else st = myTurn ? (bgSel === null ? 'اختر قطعة لتحريكها' : 'اختر الخانة المضيئة') : 'دور ' + esc(oppName) + ' يحرّك';
    } else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'أخرجت كل قطعك، فزت'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'أخرج ' + esc(oppName) + ' كل قطعه، خسرت'; cls = 'lose'; }
    const last = s.last; let lt = '';
    if (last && last.pass) lt = (last.by === uid ? 'لا تملك حركة، تم تخطي دورك' : 'لا حركة لـ' + esc(oppName) + '، تخطى دوره');
    else if (last && last.die) lt = (last.by === uid ? 'حرّكت' : 'حرّك ' + esc(oppName)) + (last.hit ? ' وضربتَ قطعة' .replace('وضربتَ', last.by === uid ? 'وضربت' : 'وضرب') : '');
    const offBtns = targets.filter((e) => e[2] < 0).map((e) => `<button class="btn pri bgoff" data-d="${e[1]}">إخراج بالنرد ${e[1]}</button>`).join('');
    const ctl = myTurn && phase === 'roll' ? `<div class="actions"><button class="btn pri" id="bgroll">${ico('refresh')}ارمِ النرد</button></div>` : '';
    const pl = (id, name, you, off, bar) => `<div class="pl ${playing && r.turn === id ? 'turn' : ''}"><div class="mk score">${off}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${bar ? 'على الحاجز: ' + bar : '&nbsp;'}</div></div></div>`;
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host, s.off[0], s.bar[0])}${pl(r.guest, r.guest_name, !host, s.off[1], s.bar[1])}</div>
      <div class="status ${cls}">${st}</div>
      ${lt ? `<div class="nimhint ${last.by === uid ? 'mine' : ''}">${lt}</div>` : ''}
      <div class="bgdice">${dc}</div>
      <svg class="bgsvg" viewBox="0 0 ${W} ${H}">${g}</svg>
      <div class="bgleg">قطعك فاتحة وتتحرك نحو اليمين السفلي. الرقم في الأعلى هو القطع المُخرَجة.</div>
      ${offBtns ? `<div class="actions">${offBtns}</div>` : ''}${ctl}
      <div class="nimrules"><b>قواعد اللعبة</b><ol><li>لكل لاعب 15 قطعة. ارمِ نردين وحرّك قطعك بعدد النقاط، كل نرد حركة.</li><li>لا يمكنك النزول على خانة فيها قطعتان أو أكثر للخصم. قطعة الخصم المنفردة تُضرب وتذهب إلى الحاجز.</li><li>من عنده قطع على الحاجز يُدخلها أولاً في ملعب الخصم.</li><li>عندما تصبح كل قطعك في ملعبك (الربع السفلي الأيمن) تبدأ بإخراجها. من أخرج كل قطعه أولاً فاز.</li><li>الخادم يرمي النرد ويتحقق من كل حركة. إذا لم تملك حركة يُتخطى دورك تلقائياً.</li></ol></div>
      ${actions(r)}</div>`;
    const call = async (fn, args) => {
      if (bgBusy) return; bgBusy = 1;
      const { data, error } = await sb.rpc(fn, args); bgBusy = 0;
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room ? room.version : -1)) { room = data; renderRoom(); }
    };
    const rb = document.getElementById('bgroll'); if (rb) rb.onclick = () => call('bg_roll', { p_room: r.id });
    app.querySelectorAll('.bgoff').forEach((b) => b.onclick = () => { const f = bgSel; bgSel = null; call('bg_move', { p_room: r.id, p_from: f, p_die: +b.dataset.d }); });
    app.querySelectorAll('.bghit').forEach((el) => el.onclick = () => {
      const q = +el.dataset.q;
      if (!myTurn || phase !== 'move') return;
      if (bgSel !== null && tset.has(q)) { const e = targets.find((t) => t[2] === q); const f = bgSel; bgSel = null; return call('bg_move', { p_room: r.id, p_from: f, p_die: e[1] }); }
      bgSel = srcs.has(q) && bgSel !== q ? q : null; renderRoom();
    });
    bindActions(r);
  }

  /* ---------- Complete the Sudanese proverb ---------- */
  let mthTimer = null, mthBusy = 0, mthPicked = null, mthTok = '';
  function mthLoop() {
    if (mthTimer) return;
    mthTimer = setInterval(async () => {
      if (!room || room.game !== 'mathal' || room.status !== 'playing') return;
      const s = room.state, now = Date.now() / 1000, t = document.getElementById('mtht');
      let need = false;
      if (s.phase === 'prep') need = true;
      else if (s.phase === 'ask') { if (t) t.textContent = Math.max(0, Math.ceil(s.deadline - now)) + ' ث'; need = now > s.deadline + 2.5; }
      else if (s.phase === 'reveal') need = now > s.rdeadline + 0.6;
      if (need && !mthBusy) {
        mthBusy = 1; const { data } = await sb.rpc('mth_tick', { p_room: room.id }); mthBusy = 0;
        if (data && data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
      }
    }, 1000);
  }
  function renderMth() {
    mthLoop();
    const r = room, host = r.host === uid, s = r.state, oppId = host ? r.guest : r.host, oppName = host ? r.guest_name : r.host_name;
    const tok = String(s.round) + ':' + String(s.deadline || 0);
    if (s.phase === 'ask' && tok !== mthTok) { mthTok = tok; mthPicked = null; }
    const solo = !!s.solo;
    const sc = (id) => (s.scores && s.scores[id]) || 0;
    const pl = (id, name, you) => `<div class="pl"><div class="mk score">${sc(id)}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${s.phase === 'ask' && s.answered && s.answered[id] ? 'أجاب' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = s.phase === 'prep' ? 'جاري تجهيز المثل...' : s.phase === 'ask' ? (s.answered[uid] ? (solo ? '...' : 'بانتظار ' + esc(oppName)) : 'اختر تكملة المثل الصحيحة') : (s.pts[uid] > 0 ? 'إجابة صحيحة' : 'إجابة غير صحيحة');
    else if (r.result === 'solo') { st = 'انتهت الجولات: نتيجتك ' + sc(uid) + ' من 120'; cls = 'win'; }
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'فاز خصمك بالمباراة'; cls = 'lose'; }
    let body = '';
    if (r.status === 'playing' && s.phase !== 'prep') {
      const opts = s.options || [];
      const mark = (i) => s.phase === 'reveal' ? (i === s.correct ? 'right' : (s.picks[uid] === i ? 'wrong' : '')) : (mthPicked === i || (s.answered[uid] && mthPicked === i) ? 'sel' : '');
      body = `<div class="mthcard"><div class="sub">المثل رقم ${s.round} من ${s.rounds}</div><div class="mthhead">${esc(s.head)} <span class="mthgap">...</span></div>
        ${s.phase === 'ask' ? '<div class="abjtimer" id="mtht"></div>' : `<div class="mthfull">${esc(s.full)}</div><div class="sub" style="text-align:center">${solo ? (s.picks[uid] === -1 ? 'لم تجب، 0 نقطة' : 'حصلت على ' + s.pts[uid] + ' نقطة') : `أنت ${s.pts[uid]} نقطة، ${esc(oppName)} ${s.pts[oppId]} نقطة${s.picks[oppId] === -1 ? ' (لم يجب)' : ''}`}</div>`}
        <div class="mthopts">${opts.map((o, i) => `<button class="mthopt ${mark(i)} ${!solo && s.picks && s.picks[oppId] === i && s.phase === 'reveal' ? 'opp' : ''}" data-i="${i}" ${s.phase === 'ask' && !s.answered[uid] ? '' : 'disabled'}>${esc(o)}</button>`).join('')}</div>
        <div class="sub" style="text-align:center">${solo ? 'صحيح 10 نقاط، وإجابة صحيحة خلال أول 10 ثوانٍ تأخذ 5 نقاط إضافية' : 'صحيح 10 نقاط، وأسرع إجابة صحيحة تأخذ 5 نقاط إضافية'}</div></div>`;
    } else if (r.status === 'finished') {
      body = `<div class="abjlog">${(s.log || []).map((l) => `<div class="abjrow" style="grid-template-columns:1fr 54px 54px"><span class="ans" style="text-align:right">${esc(l.full)}</span><span class="pt">${l.pts[uid]}</span>${solo ? '' : `<span class="pt">${l.pts[oppId]}</span>`}</div>`).join('')}</div><div class="sub" style="text-align:center">${solo ? 'المجموع: ' + sc(uid) + ' من 120' : `المجموع: أنت ${sc(uid)} مقابل ${sc(oppId)}`}</div>`;
    } else body = '<div class="sub" style="text-align:center;margin:40px 0">لحظات...</div>';
    app.innerHTML = `<div class="board-wrap"><div class="players">${solo ? pl(r.host, r.host_name, true) : pl(r.host, r.host_name, host) + pl(r.guest, r.guest_name, !host)}</div><div class="status ${cls}">${st}</div>${body}${actions(r)}</div>`;
    app.querySelectorAll('.mthopt').forEach((b) => b.onclick = async () => {
      if (s.phase !== 'ask' || s.answered[uid]) return; mthPicked = +b.dataset.i; app.querySelectorAll('.mthopt').forEach((x) => x.disabled = true); b.classList.add('sel');
      const { data, error } = await sb.rpc('mth_answer', { p_room: r.id, p_pick: mthPicked });
      if (error && error.message === 'already_set') { mthPicked = null; const { data: fresh } = await sb.from('rooms').select('*').eq('id', r.id).maybeSingle(); if (fresh) { room = fresh; renderRoom(); } return; }
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Mancala ---------- */
  function renderMan() {
    const r = room, host = r.host === uid, s = r.state, b = s.board;
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const lo = host ? 0 : 7, olo = host ? 7 : 0, ms = host ? 6 : 13, os = host ? 13 : 6;
    const lastPit = s.last ? s.last.pit : -1;
    const pl = (id, name, you, store) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk score">${b[store]}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، اختر حفرة من صفك' : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'جمعت أكثر البذور، فزت'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'جمع خصمك بذوراً أكثر'; cls = 'lose'; }
    const top = Array.from({ length: 6 }, (_, k) => olo + 5 - k);
    const bot = Array.from({ length: 6 }, (_, k) => lo + k);
    const pit = (i, mine) => `<button class="pit ${mine && myTurn && b[i] > 0 ? 'can' : ''} ${i === lastPit ? 'lastp' : ''}" data-p="${i - lo}" ${mine ? '' : 'disabled'}>${b[i]}</button>`;
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host, 6)}${pl(r.guest, r.guest_name, !host, 13)}</div>
      <div class="status ${cls}">${st}</div><div class="sub" style="text-align:center">أنهِ الدور في مخزنك لتلعب مرة أخرى</div>
      <div class="manboard"><div class="store">${b[os]}</div><div class="mgrid">${top.map((i) => pit(i, false)).join('')}${bot.map((i) => pit(i, true)).join('')}</div><div class="store mine">${b[ms]}</div></div>
      ${actions(r)}</div>`;
    app.querySelectorAll('.pit.can').forEach((el) => el.onclick = async () => {
      app.querySelectorAll('.pit').forEach((x) => x.disabled = true);
      const { data, error } = await sb.rpc('man_move', { p_room: r.id, p_pit: +el.dataset.p });
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Nim ---------- */
  let nimSel = null;
  function renderNim() {
    const r = room, host = r.host === uid, s = r.state, heaps = s.heaps;
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    if (!myTurn || (nimSel && heaps[nimSel.h] < 1)) nimSel = null;
    if (nimSel && nimSel.n > heaps[nimSel.h]) nimSel.n = heaps[nimSel.h];
    const total = heaps.reduce((p, c) => p + c, 0);
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك الآن' : 'دور ' + esc(oppName);
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'أخذت آخر قطعة، فزت'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'أخذ خصمك آخر قطعة، خسرت'; cls = 'lose'; }
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    const hint = r.status !== 'playing' ? '' : !myTurn ? 'انتظر حتى ينتهي خصمك من دوره' : !nimSel ? 'الخطوة 1: المس صفاً لتختاره' : (nimSel.n === total ? 'ستأخذ كل القطع المتبقية وتفوز' : (heaps[nimSel.h] === nimSel.n && total - nimSel.n === 0 ? '' : 'الخطوة 2: حدد عدد القطع بالأزرار ثم اضغط خذ'));
    const last = s.last ? `<div class="sub" style="text-align:center">آخر حركة: ${s.last.by === uid ? 'أنت' : esc(oppName)} أخذ ${s.last.count} من الصف ${s.last.heap + 1}</div>` : '';
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>
      <div class="nimrules"><b>قواعد اللعبة</b><ol><li>في دورك اختر صفاً واحداً فقط، وخذ منه قطعة أو أكثر.</li><li>الدور ينتقل لخصمك بعد كل حركة.</li><li>من يأخذ <b>آخر قطعة</b> على اللوح هو الفائز.</li></ol></div>
      ${hint ? `<div class="nimhint ${myTurn ? 'mine' : ''}">${hint}</div>` : ''}
      <div class="nimboard">${heaps.map((n, h) => `<button class="nimrow ${nimSel && nimSel.h === h ? 'on' : ''} ${n ? '' : 'gone'}" data-h="${h}" ${myTurn && n ? '' : 'disabled'} aria-label="الصف ${h + 1}"><span class="rn">${h + 1}</span><span class="stones">${Array.from({ length: n }, (_, j) => `<i class="stone ${nimSel && nimSel.h === h && j >= n - nimSel.n ? 'sel' : ''}"></i>`).join('') || '<em class="nimempty">فارغ</em>'}</span></button>`).join('')}</div>
      ${myTurn ? `<div class="nimctl"><button class="btn" id="nimm" ${nimSel && nimSel.n > 1 ? '' : 'disabled'} aria-label="أقل">−</button><div class="nimcnt">${nimSel ? nimSel.n : 0}<span>قطع</span></div><button class="btn" id="nimp" ${nimSel && nimSel.n < heaps[nimSel.h] ? '' : 'disabled'} aria-label="أكثر">+</button></div>
      <div class="actions"><button class="btn pri" id="nimgo" ${nimSel ? '' : 'disabled'}>${ico('check')}${nimSel ? `خذ ${nimSel.n} من الصف ${nimSel.h + 1}` : 'اختر صفاً أولاً'}</button></div>` : last}
      ${actions(r)}</div>`;
    app.querySelectorAll('.nimrow').forEach((b) => b.onclick = () => { if (!myTurn) return; const h = +b.dataset.h; nimSel = (nimSel && nimSel.h === h) ? nimSel : { h, n: 1 }; renderRoom(); });
    const mn = document.getElementById('nimm'), pp = document.getElementById('nimp');
    if (mn) mn.onclick = () => { if (nimSel && nimSel.n > 1) { nimSel.n--; renderRoom(); } };
    if (pp) pp.onclick = () => { if (nimSel && nimSel.n < heaps[nimSel.h]) { nimSel.n++; renderRoom(); } };
    const go = document.getElementById('nimgo'); if (go) go.onclick = async () => {
      if (!nimSel) return; const sel = nimSel; nimSel = null; go.disabled = true;
      const { data, error } = await sb.rpc('nim_move', { p_room: r.id, p_heap: sel.h, p_count: sel.n });
      if (error) { toast(msg(error), true); return renderRoom(); }
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    };
    bindActions(r);
  }

  /* ---------- Dots and Boxes ---------- */
  function renderDots() {
    const r = room, host = r.host === uid, s = r.state;
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const P = 56, O = 28, last = s.last || {};
    const pl = (id, name, you, tag) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk score sc-${tag}">${(s.scores && s.scores[id]) || 0}</div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${r.status === 'playing' && r.turn === id ? 'دوره الآن' : '&nbsp;'}</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، ارسم خطاً' : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت هذه المباراة'; cls = 'lose'; }
    let g = '';
    s.boxes.forEach((o, k) => { if (o) { const br = Math.floor(k / 4), bc = k % 4; g += `<rect x="${O + bc * P + 4}" y="${O + br * P + 4}" width="${P - 8}" height="${P - 8}" rx="6" class="dbox ${o === r.host ? 'bh' : 'bg'}"/>`; } });
    const edge = (kind, i) => {
      let x1, y1, x2, y2;
      if (kind === 'h') { const rr = Math.floor(i / 4), cc = i % 4; x1 = O + cc * P; y1 = O + rr * P; x2 = x1 + P; y2 = y1; }
      else { const rr = Math.floor(i / 5), cc = i % 5; x1 = O + cc * P; y1 = O + rr * P; x2 = x1; y2 = y1 + P; }
      const drawn = (kind === 'h' ? s.h : s.v)[i] === 1, isLast = last.kind === kind && last.idx === i;
      return `<line class="dline ${drawn ? 'on' : ''} ${isLast ? 'lastl' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>` +
        (drawn || !myTurn ? '' : `<line class="dhit" data-k="${kind}" data-i="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    };
    let eg = '';
    for (let i = 0; i < 20; i++) eg += edge('h', i) + edge('v', i);
    let dots = '';
    for (let rr = 0; rr < 5; rr++) for (let cc = 0; cc < 5; cc++) dots += `<circle class="ddot" cx="${O + cc * P}" cy="${O + rr * P}" r="5"/>`;
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host, 'h')}${pl(r.guest, r.guest_name, !host, 'g')}</div>
      <div class="status ${cls}">${st}</div>
      <svg class="dotsvg" viewBox="0 0 ${O * 2 + P * 4} ${O * 2 + P * 4}">${g}${eg}${dots}</svg>${actions(r)}</div>`;
    app.querySelectorAll('.dhit').forEach((b) => b.onclick = async () => {
      const { data, error } = await sb.rpc('dots_move', { p_room: r.id, p_kind: b.dataset.k, p_idx: +b.dataset.i });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Othello ---------- */
  const ODIR = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  function othFlips(b, p, m) {
    if (b[p]) return [];
    const r0 = Math.floor(p / 8), c0 = p % 8; let res = [];
    ODIR.forEach(([dr, dc]) => {
      const t = []; let rr = r0 + dr, cc = c0 + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === 3 - m) { t.push(rr * 8 + cc); rr += dr; cc += dc; }
      if (t.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === m) res = res.concat(t);
    });
    return res;
  }
  function renderOth() {
    const r = room, host = r.host === uid, s = r.state, b = s.board;
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid, m = s.marks[uid];
    const legal = new Set(); if (myTurn) for (let p = 0; p < 64; p++) if (othFlips(b, p, m).length) legal.add(p);
    const last = s.last ? s.last.cell : -1;
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk"><span class="od o${s.marks[id]}"></span></div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${s.counts[s.marks[id]]} قطعة</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? 'دورك، اختر خانة مضيئة' : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت هذه المباراة'; cls = 'lose'; }
    const note = s.passed ? `<div class="sub" style="text-align:center">لا توجد حركة متاحة لـ ${esc(s.passed === uid ? 'أنت' : oppName)}، تم تمرير الدور</div>` : '';
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>${note}
      <div class="othboard" dir="ltr">${b.map((v, i) => `<button class="ocell ${legal.has(i) ? 'legal' : ''} ${last === i ? 'lastc' : ''}" data-i="${i}">${v ? `<span class="od o${v}"></span>` : (legal.has(i) ? '<span class="hint"></span>' : '')}</button>`).join('')}</div>${actions(r)}</div>`;
    app.querySelectorAll('.ocell').forEach((c) => c.onclick = async () => {
      if (!legal.has(+c.dataset.i)) return;
      const { data, error } = await sb.rpc('oth_move', { p_room: r.id, p_cell: +c.dataset.i });
      if (error) return toast(msg(error), true);
      if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
    });
    bindActions(r);
  }

  /* ---------- Checkers ---------- */
  const own = (v) => (v === 1 || v === 3 ? 1 : v === 2 || v === 4 ? 2 : 0);
  function chkDests(b, p, kind) {
    const v = b[p], m = own(v), r = Math.floor(p / 8), c = p % 8, res = [];
    if (!v) return res;
    const drs = (v === 3 || v === 4) ? [-1, 1] : (m === 1 ? [-1] : [1]);
    drs.forEach((dr) => [-1, 1].forEach((dc) => {
      const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc;
      if (kind === 's') { if (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 && b[r1 * 8 + c1] === 0) res.push(r1 * 8 + c1); }
      else if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && own(b[r1 * 8 + c1]) === 3 - m && b[r2 * 8 + c2] === 0) res.push(r2 * 8 + c2);
    }));
    return res;
  }
  let chkSel = null;
  function renderChk() {
    const r = room, host = r.host === uid, s = r.state, b = s.board, m = s.marks[uid];
    const oppName = host ? r.guest_name : r.host_name;
    const myTurn = r.status === 'playing' && r.turn === uid;
    const must = s.must === null || s.must === undefined ? null : s.must;
    let anyJump = false; const jumpers = new Set();
    if (myTurn) for (let p = 0; p < 64; p++) if (own(b[p]) === m && chkDests(b, p, 'j').length) { anyJump = true; jumpers.add(p); }
    if (!myTurn || (chkSel !== null && own(b[chkSel]) !== m)) chkSel = null;
    if (must !== null && myTurn) chkSel = must;
    const targets = new Set();
    if (myTurn && chkSel !== null) (anyJump ? chkDests(b, chkSel, 'j') : chkDests(b, chkSel, 's')).forEach((t) => targets.add(t));
    const last = s.last || {};
    const cnt = (mk) => b.filter((v) => own(v) === mk).length;
    const pl = (id, name, you) => `<div class="pl ${r.status === 'playing' && r.turn === id ? 'turn' : ''}"><div class="mk"><span class="od ck${s.marks[id]}"></span></div><div><div class="nm">${esc(name)}${you ? ' (أنت)' : ''}</div><div class="st">${cnt(s.marks[id])} قطعة</div></div></div>`;
    let st, cls = '';
    if (r.status === 'playing') st = myTurn ? (must !== null ? 'أكمل الأكل بنفس القطعة' : (anyJump ? 'دورك، الأكل إجباري' : 'دورك، اختر قطعة')) : 'بانتظار حركة ' + esc(oppName);
    else if (r.result === 'draw') st = 'تعادل';
    else if (r.winner === uid) { st = r.result === 'resign' ? 'فزت، استسلم خصمك' : 'فزت بالمباراة'; cls = 'win'; }
    else { st = r.result === 'resign' ? 'استسلمت' : 'خسرت هذه المباراة'; cls = 'lose'; }
    const order = m === 1 ? [...Array(64).keys()] : [...Array(64).keys()].reverse();
    app.innerHTML = `<div class="board-wrap"><div class="players">${pl(r.host, r.host_name, host)}${pl(r.guest, r.guest_name, !host)}</div>
      <div class="status ${cls}">${st}</div>
      <div class="chkboard" dir="ltr">${order.map((i) => {
        const dark = (Math.floor(i / 8) + i % 8) % 2 === 1, v = b[i];
        const sel = chkSel === i, tg = targets.has(i);
        const can = myTurn && own(v) === m && (must === null || must === i) && (!anyJump || jumpers.has(i));
        return `<button class="kcell ${dark ? 'dk' : 'lt'} ${tg ? 'tg' : ''} ${sel ? 'sel' : ''} ${last.to === i || last.from === i ? 'lastc' : ''} ${can || tg ? 'act' : ''}" data-i="${i}">${v ? `<span class="od ck${own(v)} ${v > 2 ? 'king' : ''}"></span>` : (tg ? '<span class="hint"></span>' : '')}</button>`;
      }).join('')}</div>${actions(r)}</div>`;
    app.querySelectorAll('.kcell.act').forEach((c) => c.onclick = async () => {
      const i = +c.dataset.i;
      if (targets.has(i)) {
        const from = chkSel; chkSel = null;
        const { data, error } = await sb.rpc('chk_move', { p_room: r.id, p_from: from, p_to: i });
        if (error) { toast(msg(error), true); return renderRoom(); }
        if (data.version >= (room?room.version:-1)) { room = data; renderRoom(); }
      } else { chkSel = i; renderRoom(); }
    });
    bindActions(r);
  }


  /* PORTAL_V2 bottom bar */
  function bindPortalBar() {
    const bar = document.getElementById('portalbar');
    if (!bar) return;
    const items = [...bar.querySelectorAll('.pbi')];
    const setOn = (k) => items.forEach((b, x) => b.classList.toggle('on', x === k));
    items[0].onclick = () => { if (location.hash && location.hash !== '#/') { location.hash = '#/'; } else { window.scrollTo({ top: 0, behavior: 'smooth' }); } setOn(0); };
    items[1].onclick = () => { const g = document.getElementById('pgrid'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); setOn(1); };
    items[2].onclick = () => { const j = document.getElementById('jc'); if (j) { j.scrollIntoView({ behavior: 'smooth', block: 'center' }); j.focus(); } setOn(2); };
    items[3].onclick = () => { setOn(3); if (profile) location.hash = '#/me'; else toast('لم تحدد اسمك بعد'); };
  }


  /* audio hooks (module lives in audio.js) */
  function audioHook() {
    const A = window.PlayoraAudio;
    if (!A) return;
    document.addEventListener('click', (e) => { if (e.target.closest('button')) A.sfx('button'); }, true);
    const btn = document.getElementById('mute');
    if (btn) {
      const paint = () => { btn.innerHTML = '<svg class="ic"><use href="#' + (A.isMuted() ? 'i-mute' : 'i-sound') + '"/></svg>'; };
      paint();
      btn.onclick = () => { A.toggleMute(); paint(); };
    }
    let last = '';
    const mo = new MutationObserver(() => {
      const st = document.querySelector('.status');
      if (!st) return;
      const t = st.textContent.trim();
      if (!t || t === last) return;
      last = t;
      if (t.indexOf('إجابة صحيحة') === 0) A.sfx('correct');
      else if (t.indexOf('إجابة غير صحيحة') === 0) A.sfx('wrong');
      else if (t.indexOf('فزت') === 0 || t.indexOf('خسرت') === 0 || t.indexOf('تعادل') === 0 || t.indexOf('انتهت الجولات') === 0) A.sfx('end');
      else if (t.indexOf('جارٍ البحث') === 0) A.sfx('join');
    });
    const appEl = document.getElementById('app');
    if (appEl) mo.observe(appEl, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- Router ---------- */
  function route() {
    if (location.hash === '#/me') return viewProfile();
    const m = location.hash.match(/^#\/room\/([A-Za-z0-9]{6})$/);
    if (m) return viewRoom(m[1].toUpperCase());
    const next = sessionStorage.getItem('pl_next');
    if (next && profile) { sessionStorage.removeItem('pl_next'); location.hash = '#/room/' + next; return; }
    viewHome();
  }
  app.innerHTML = '<div class="loading"><span class="spin"></span><p>جارٍ التحميل...</p></div>';
  bindPortalBar();
  audioHook();
  window.addEventListener('hashchange', route);
  ensureAuth().then(route).catch((e) => { app.innerHTML = '<p class="sub" style="text-align:center;padding:60px">تعذر الاتصال بالخادم. أعد المحاولة بعد قليل.</p>'; console.error(e); });
})();
