/* Playora profile screen — built from the approved design file. Rendered in a
   shadow root so the design's own CSS cannot collide with the rest of the site. */
window.PF3_TPL = `<svg xmlns="http://www.w3.org/2000/svg"
     style="position:absolute;width:0;height:0;overflow:hidden"
     aria-hidden="true">

  <symbol id="pd-back" viewBox="0 0 24 24">
    <path d="M15 18l-6-6 6-6"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round"/>
  </symbol>

  <symbol id="pd-shield" viewBox="0 0 24 24">
    <path d="M12 2L21 6v6c0 5-4 8-9 10-5-2-9-5-9-10V6z"
      fill="currentColor"/>
    <path d="M8 12l2.5 2.5L16 9"
      fill="none" stroke="#090817"
      stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round"/>
  </symbol>

  <symbol id="pd-verified" viewBox="0 0 24 24">
    <path d="M12 1l3 2 4-.2 1 3.7 3 2.5-1.3 3.8.5 3.8-3.5 2-2 3.5-3.7-1.1L9 22l-2-3.5-3.5-2 .5-3.8L2.7 9l3-2.5 1-3.7 4 .2z"
      fill="currentColor"/>
    <path d="M7.5 12l3 3 6-6"
      fill="none" stroke="#fff"
      stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round"/>
  </symbol>

  <symbol id="pd-crown" viewBox="0 0 64 64">
    <path d="M7 19l13 12 12-23 12 23 13-12-5 34H12z"
      fill="currentColor"/>
    <path d="M12 46h40v7H12z"
      fill="#F59E0B"/>
    <circle cx="7" cy="17" r="5" fill="#FDE68A"/>
    <circle cx="32" cy="7" r="5" fill="#FDE68A"/>
    <circle cx="57" cy="17" r="5" fill="#FDE68A"/>
  </symbol>

  <symbol id="pd-camera" viewBox="0 0 24 24">
    <path d="M4 7h3l2-2h6l2 2h3v12H4z"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linejoin="round"/>
    <circle cx="12" cy="13" r="4"
      fill="none" stroke="currentColor"
      stroke-width="2"/>
  </symbol>

  <symbol id="pd-controller" viewBox="0 0 24 24">
    <path d="M7 8h10c3 0 5 3 5 7 0 3-2 5-4 3l-3-3H9l-3 3c-2 2-4 0-4-3 0-4 2-7 5-7z"
      fill="none" stroke="currentColor"
      stroke-width="1.8"/>
    <path d="M7 11v5m-2.5-2.5h5"
      stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round"/>
    <circle cx="16" cy="12" r="1"
      fill="currentColor"/>
    <circle cx="18" cy="15" r="1"
      fill="currentColor"/>
  </symbol>

  <symbol id="pd-trophy" viewBox="0 0 24 24">
    <path d="M6 3h12v5a6 6 0 01-12 0z"
      fill="currentColor"/>
    <path d="M6 5H3v3a4 4 0 004 4M18 5h3v3a4 4 0 01-4 4M12 14v5m-5 2h10m-8-2h6"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round"/>
  </symbol>

  <symbol id="pd-star" viewBox="0 0 24 24">
    <path d="M12 2l3 6 7 1-5 5 1 8-6-3.5L6 22l1-8-5-5 7-1z"
      fill="currentColor"/>
  </symbol>

  <symbol id="pd-rank" viewBox="0 0 24 24">
    <rect x="5" y="3" width="14" height="18"
      rx="3" fill="currentColor"/>
    <path d="M8 9h8M8 15h8"
      stroke="#090817" stroke-width="2"
      stroke-linecap="round"/>
  </symbol>

  <symbol id="pd-edit" viewBox="0 0 24 24">
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L8 18l-4 1 1-4z"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round"/>
  </symbol>

  <symbol id="pd-id" viewBox="0 0 24 24">
    <path d="M4 5h16v14H4z"
      fill="none" stroke="currentColor"
      stroke-width="2"/>
    <circle cx="9" cy="10" r="2"
      fill="currentColor"/>
    <path d="M6 16c1-3 5-3 6 0m3-6h3m-3 4h3"
      fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round"/>
  </symbol>

  <symbol id="pd-image" viewBox="0 0 24 24">
    <rect x="3" y="3" width="18" height="18"
      rx="3" fill="none" stroke="currentColor"
      stroke-width="2"/>
    <circle cx="8.5" cy="8.5" r="1.5"
      fill="currentColor"/>
    <path d="M4 17l5-5 4 4 3-3 4 4"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linejoin="round"/>
  </symbol>

  <symbol id="pd-user" viewBox="0 0 24 24">
    <circle cx="12" cy="8" r="4"
      fill="none" stroke="currentColor"
      stroke-width="2"/>
    <path d="M4 21c0-5 3-7 8-7s8 2 8 7"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round"/>
  </symbol>

  <symbol id="pd-lock" viewBox="0 0 24 24">
    <rect x="4" y="10" width="16" height="11"
      rx="2" fill="currentColor"/>
    <path d="M8 10V7a4 4 0 018 0v3"
      fill="none" stroke="currentColor"
      stroke-width="2"/>
    <circle cx="12" cy="15" r="1.5"
      fill="#090817"/>
  </symbol>

  <symbol id="pd-home" viewBox="0 0 24 24">
    <path d="M3 11l9-8 9 8v10h-6v-7H9v7H3z"
      fill="none" stroke="currentColor"
      stroke-width="2" stroke-linejoin="round"/>
  </symbol>

  <symbol id="pd-games" viewBox="0 0 24 24">
    <path d="M7 7h10c3 0 5 3 5 7 0 3-2 5-4 3l-3-3H9l-3 3c-2 2-4 0-4-3 0-4 2-7 5-7z"
      fill="none" stroke="currentColor"
      stroke-width="2"/>
  </symbol>

</svg><style>/* =================================
   PLAYORA PROFILE
   Reference viewport: 390px
   No external dependencies
================================= */

:root {
  color-scheme: dark;

  --bg: #090817;
  --surface: #111025;
  --card: #17142B;
  --card-2: #201A3C;
  --card-3: #252044;

  --purple: #7C3AED;
  --purple-light: #A855F7;
  --purple-soft: #C4B5FD;
  --purple-border: #493078;

  --text: #F8FAFC;
  --muted: #A69DBD;
  --muted-2: #77708F;

  --gold: #FBBF24;
  --green: #10B981;

  --font: system-ui, "Segoe UI", sans-serif;

  --screen-padding: 18px;
  --card-radius: 17px;
  --button-radius: 16px;

  --nav-height: 76px;

  --ease: cubic-bezier(.2,.7,.2,1);
}

* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}

html, body {
  margin: 0;
  width: 100%;
  min-height: 100%;
  background: #070612;
  color: var(--text);
  font-family: var(--font);
}

body {
  display: flex;
  justify-content: center;
  overflow: hidden;
}

button {
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button:focus-visible {
  outline: 2px solid var(--purple-light);
  outline-offset: 3px;
}

svg {
  display: block;
}

/* APP SHELL */

.app {
  position: relative;
  width: 100%;
  max-width: 430px;
  height: 100vh;
  height: 100dvh;
  min-height: 550px;
  overflow: hidden;

  background:
    radial-gradient(
      ellipse at 50% 22%,
      rgba(85, 27, 180, .17),
      transparent 43%
    ),
    radial-gradient(
      ellipse at 10% 80%,
      rgba(67, 35, 153, .10),
      transparent 40%
    ),
    var(--bg);

  border: 2px solid #6932A3;
  border-radius: 28px;

  box-shadow:
    0 0 24px rgba(124, 58, 237, .12),
    inset 0 0 35px rgba(124, 58, 237, .035);
}

/* SCROLLABLE CONTENT */

.profile-scroll {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;

  padding-bottom:
    calc(var(--nav-height) + env(safe-area-inset-bottom) + 12px);

  scrollbar-width: none;
}

.profile-scroll::-webkit-scrollbar {
  display: none;
}

/* HEADER */

.header {
  height: 54px;
  padding: 0 16px;

  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-back {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;

  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--purple-soft);
}

.header-title {
  display: flex;
  align-items: center;
  gap: 12px;

  font-size: 19px;
  line-height: 26px;
  font-weight: 750;
}

.header-badge {
  width: 40px;
  height: 40px;

  display: grid;
  place-items: center;

  border: 1px solid rgba(168,85,247,.28);
  border-radius: 13px;

  background: linear-gradient(
    145deg,
    #29204D,
    #17132D
  );

  color: var(--purple-light);

  box-shadow:
    0 0 15px rgba(124,58,237,.15);
}

/* AVATAR STAGE */

.avatar-stage {
  position: relative;
  height: 226px;
  isolation: isolate;
}

/* Background decoration */

.decor-crown {
  position: absolute;
  width: 68px;
  height: 68px;

  top: 48px;
  left: 43px;

  color: #7835DB;
  opacity: .48;

  filter: drop-shadow(0 0 12px rgba(124,58,237,.45));

  z-index: -1;
}

.decor-controller {
  position: absolute;
  width: 75px;
  height: 75px;

  top: 105px;
  right: 24px;

  color: #6D42C6;
  opacity: .18;

  transform: rotate(-15deg);
  z-index: -1;
}

.decor-star {
  position: absolute;
  width: 13px;
  height: 13px;

  color: var(--purple);
  opacity: .65;
}

.star-one {
  top: 76px;
  left: 72px;
}

.star-two {
  top: 142px;
  right: 47px;
  width: 10px;
  height: 10px;
}

/* Avatar */

.avatar-wrap {
  position: absolute;

  width: 160px;
  height: 160px;

  top: 68px;
  left: 50%;

  transform: translateX(-50%);
}

/* Outer glow */

.avatar-glow {
  position: absolute;
  inset: -10px;

  border-radius: 50%;

  background: rgba(124,58,237,.15);

  filter: blur(15px);
  z-index: -1;
}

/* Main ring */

.avatar-ring {
  position: absolute;
  inset: 0;

  padding: 4px;
  border-radius: 50%;

  background: linear-gradient(
    140deg,
    #D8A5FF 0%,
    #A855F7 35%,
    #6930D1 70%,
    #C084FC 100%
  );

  box-shadow:
    0 0 8px rgba(168,85,247,.75),
    0 0 20px rgba(124,58,237,.42),
    0 0 38px rgba(124,58,237,.20);
}

.avatar-image {
  display: block;
  width: 100%;
  height: 100%;

  border-radius: 50%;
  object-fit: cover;
  object-position: center;

  background: #211744;
  border: 2px solid #130E29;
}

/* Crown on avatar */

.avatar-crown {
  position: absolute;

  width: 42px;
  height: 42px;

  top: -8px;
  left: 8px;

  color: var(--gold);

  filter:
    drop-shadow(0 0 5px rgba(251,191,36,.5))
    drop-shadow(0 0 10px rgba(251,191,36,.22));

  transform: rotate(-14deg);
  z-index: 3;
}

/* Camera button */

.avatar-camera {
  position: absolute;

  width: 40px;
  height: 40px;

  right: -5px;
  bottom: 5px;

  display: grid;
  place-items: center;

  border: 2px solid #A855F7;
  border-radius: 50%;

  background: #21173F;
  color: var(--text);

  box-shadow:
    0 0 12px rgba(124,58,237,.35);

  z-index: 4;
}

.avatar-camera svg {
  width: 20px;
  height: 20px;
}

/* PLAYER NAME */

.identity {
  min-height: 66px;
  padding: 0 16px;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
}

.name-line {
  direction: ltr;

  display: flex;
  align-items: center;
  justify-content: center;

  gap: 7px;

  font-size: 27px;
  line-height: 34px;
  font-weight: 800;
  letter-spacing: -.5px;
}

.verified {
  width: 22px;
  height: 22px;
  flex-shrink: 0;

  color: #A855F7;

  filter:
    drop-shadow(0 0 5px rgba(168,85,247,.4));
}

.player-bio {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;

  font-size: 14px;
  line-height: 21px;
  font-weight: 500;

  color: #D4C9EB;
}

.player-bio svg {
  width: 17px;
  height: 17px;
  color: var(--purple-light);
}

/* STATS */

.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;

  padding: 0 18px;
  margin-top: 4px;
}

.stat-card {
  height: 102px;
  min-width: 0;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;

  border: 1px solid #39305D;
  border-radius: 17px;

  background: linear-gradient(
    145deg,
    rgba(30,25,57,.98),
    rgba(17,15,37,.98)
  );

  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.025);
}

.stat-icon {
  width: 25px;
  height: 25px;
  margin-bottom: 1px;
}

.stat-number {
  font-size: 19px;
  line-height: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 13px;
  line-height: 19px;
  font-weight: 500;
  color: var(--muted);
}

/* EDIT BUTTON */

.edit-area {
  padding: 16px 18px 0;
}

.edit-button {
  width: 100%;
  height: 54px;

  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;

  border: 1px solid rgba(216,180,254,.35);
  border-radius: 16px;

  background: linear-gradient(
    105deg,
    #923CF4 0%,
    #6D20E8 100%
  );

  color: white;

  font-size: 15px;
  line-height: 22px;
  font-weight: 750;

  box-shadow:
    0 5px 18px rgba(124,58,237,.20),
    inset 0 1px 0 rgba(255,255,255,.20);

  transition:
    transform 120ms ease,
    filter 150ms ease;
}

.edit-button:active {
  transform: scale(.98);
  filter: brightness(.88);
}

.edit-button svg {
  width: 19px;
  height: 19px;
}

/* DETAILS */

.details {
  padding: 0 18px;
  margin-top: 17px;
}

.section-title {
  margin: 0 0 11px;

  font-size: 16px;
  line-height: 23px;
  font-weight: 750;
}

.details-card {
  overflow: hidden;

  border: 1px solid #39305D;
  border-radius: 16px;

  background: rgba(25,21,47,.72);
}

.detail-row {
  min-height: 44px;
  padding: 0 12px;

  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;

  border-bottom: 1px solid rgba(124,58,237,.12);

  font-size: 14px;
  line-height: 20px;
}

.detail-row:last-child {
  border-bottom: 0;
}

.detail-label {
  display: flex;
  align-items: center;
  gap: 8px;

  color: #E5DDF4;
  font-weight: 600;
}

.detail-label svg {
  width: 19px;
  height: 19px;
  color: var(--purple-light);
}

.detail-value {
  color: var(--text);
  font-weight: 500;
}

.detail-edit {
  border: 0;
  border-radius: 8px;
  padding: 4px 9px;

  background: #30205B;
  color: var(--purple-soft);

  font-size: 12px;
  line-height: 18px;
}

/* PRIVACY CARD */

.privacy-card {
  min-height: 63px;

  margin: 11px 18px 0;
  padding: 10px 13px;

  display: flex;
  align-items: center;
  gap: 12px;

  border: 1px solid #39305D;
  border-radius: 16px;

  background: linear-gradient(
    110deg,
    #19152F,
    #21183C
  );
}

.privacy-icon {
  width: 24px;
  height: 24px;
  flex-shrink: 0;

  color: var(--gold);
}

.privacy-text {
  flex: 1;
  text-align: center;

  font-size: 12px;
  line-height: 19px;
  font-weight: 600;

  color: #D8CDEB;
}

/* BOTTOM NAVIGATION */

.bottom-nav {
  position: absolute;
  z-index: 10;

  right: 0;
  bottom: 0;
  left: 0;

  height: calc(var(--nav-height) + env(safe-area-inset-bottom));

  padding: 5px 8px env(safe-area-inset-bottom);

  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-items: stretch;

  border-top: 1px solid #39305D;
  border-radius: 20px 20px 0 0;

  background: rgba(13,10,29,.97);

  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.nav-item {
  min-width: 0;
  min-height: 60px;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;

  border: 0;
  border-radius: 14px;

  background: transparent;
  color: #A99ACF;

  font-size: 12px;
  line-height: 17px;
  font-weight: 600;
}

.nav-item svg {
  width: 24px;
  height: 24px;
}

.nav-item.active {
  color: #C084FC;

  background: linear-gradient(
    180deg,
    rgba(124,58,237,.20),
    rgba(124,58,237,.04)
  );

  text-shadow: 0 0 10px rgba(168,85,247,.4);
}

.nav-item.active svg {
  filter: drop-shadow(0 0 6px rgba(168,85,247,.7));
}

/* RESPONSIVE: SMALL PHONES */

@media (max-width: 350px) {
  :root {
    --screen-padding: 14px;
  }

  .stats {
    padding-inline: 14px;
    gap: 5px;
  }

  .stat-card {
    height: 94px;
  }

  .avatar-wrap {
    width: 144px;
    height: 144px;
  }

  .avatar-stage {
    height: 210px;
  }

  .name-line {
    font-size: 24px;
  }

  .details,
  .edit-area {
    padding-inline: 14px;
  }
}

/* RESPONSIVE: DESKTOP */

@media (min-width: 600px) {
  body {
    align-items: center;
    padding: 24px;
    overflow: auto;
  }

  .app {
    width: 100%;
    max-width: 430px;
    height: min(900px, calc(100dvh - 48px));
    min-height: 650px;

    border-radius: 28px;
  }
}

/* REDUCED MOTION */

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
/* ---- live integration overrides ---- */
.pf3{height:auto;min-height:0;max-width:none;border:0;border-radius:0;box-shadow:none;background:transparent;display:block;overflow:visible}
.pf3 .profile-scroll{height:auto;overflow:visible;--nav-height:88px;padding-bottom:calc(var(--nav-height) + env(safe-area-inset-bottom) + 12px)}
.pf3 .avatar-stage{height:216px}
.pf3 .avatar-wrap{width:144px;height:144px;top:56px}
.pf3 .avatar-ring{display:block}
.pf3 .avatar-image{width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;background:#1A1430}
.pf3 .avatar-initial{width:100%;height:100%;border-radius:50%;display:grid;place-items:center;font-size:58px;font-weight:800;color:#fff}
.pf3 .avatar-camera{display:grid}
.pf3 .verified[hidden]{display:none}
.pf3 .pf3-audio{margin-top:6px}
.pf3 .pf3-audio .details-card{padding:2px 0}
.pf3 .track{display:flex;align-items:center;gap:10px;padding:11px 14px;border-bottom:1px solid rgba(73,48,120,.45)}
.pf3 .track:last-child{border-bottom:0}
.pf3 .track .tp{width:34px;height:34px;border-radius:50%;border:1px solid rgba(168,85,247,.45);background:rgba(124,58,237,.18);color:#C4B5FD;display:grid;place-items:center;flex:none}
.pf3 .track .tp svg{width:14px;height:14px}
.pf3 .track .tm{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.pf3 .track .tm b{font-size:13px;font-weight:700;color:#F8FAFC}
.pf3 .track .tm span{font-size:11px;color:#A69DBD;line-height:1.5}
.pf3 .track .tm a{color:#C4B5FD;text-decoration:none}
.pf3 .track .tu{min-height:30px;padding:0 10px;border-radius:9px;border:1px solid #493078;background:#17142B;color:#C4B5FD;font-size:12px;font-weight:700;font-family:inherit}
.pf3 .track.on .tu{background:linear-gradient(135deg,#7C3AED,#A855F7);color:#fff;border-color:transparent}
.pf3 .sw{min-height:30px;padding:0 10px;border-radius:9px;border:1px solid #493078;background:#17142B;color:#C4B5FD;font-size:12px;font-weight:700;font-family:inherit}
.pf3 .sw.on{background:linear-gradient(135deg,#7C3AED,#A855F7);color:#fff;border-color:transparent}
</style><div class="pf3">

  <div class="profile-scroll">

    <!-- HEADER -->
    <header class="header">

      <button class="header-back"
              type="button"
              aria-label="رجوع">
        <svg width="23" height="23">
          <use href="#pd-back"/>
        </svg>
      </button>

      <div class="header-title">
        <span>ملفي الشخصي</span>

        <div class="header-badge">
          <svg width="23" height="23">
            <use href="#pd-shield"/>
          </svg>
        </div>
      </div>

    </header>

    <!-- AVATAR -->
    <section class="avatar-stage">

      <svg class="decor-crown">
        <use href="#pd-crown"/>
      </svg>

      <svg class="decor-controller">
        <use href="#pd-controller"/>
      </svg>

      <svg class="decor-star star-one">
        <use href="#pd-star"/>
      </svg>

      <svg class="decor-star star-two">
        <use href="#pd-star"/>
      </svg>

      <div class="avatar-wrap">

        <div class="avatar-glow"></div>

        <div class="avatar-ring">
          <img
            class="avatar-image"
            src="YOUR_AVATAR_URL"
            alt="صورة اللاعب"
          >
        </div>

        <!-- Player crown -->
        <svg class="avatar-crown"
             aria-label="لاعب مميز">
          <use href="#pd-crown"/>
        </svg>

        <!-- Camera -->
        <button class="avatar-camera"
                type="button"
                aria-label="تغيير الصورة">
          <svg>
            <use href="#pd-camera"/>
          </svg>
        </button>

      </div>

    </section>

    <!-- PLAYER IDENTITY -->
    <section class="identity">

      <div class="name-line">

        <span id="player-name">Hmeed</span>

        <!-- Only show if player is verified -->
        <svg class="verified"
             aria-label="حساب موثق">
          <use href="#pd-verified"/>
        </svg>

      </div>

      <div class="player-bio" dir="rtl">
        <span>لاعب يحب التحدي</span>
        <svg>
          <use href="#pd-controller"/>
        </svg>
      </div>

    </section>

    <!-- STATISTICS -->
    <section class="stats" aria-label="إحصائيات اللاعب">

      <article class="stat-card">

        <svg class="stat-icon" style="color:#FBBF24">
          <use href="#pd-trophy"/>
        </svg>

        <strong class="stat-number">1280</strong>
        <span class="stat-label">النقاط</span>

      </article>

      <article class="stat-card">

        <svg class="stat-icon" style="color:#A855F7">
          <use href="#pd-star"/>
        </svg>

        <strong class="stat-number">24</strong>
        <span class="stat-label">عدد الألعاب</span>

      </article>

      <article class="stat-card">

        <svg class="stat-icon" style="color:#A855F7">
          <use href="#pd-rank"/>
        </svg>

        <strong class="stat-number">#3</strong>
        <span class="stat-label">الترتيب</span>

      </article>

    </section>

    <!-- EDIT PROFILE -->
    <section class="edit-area">

      <button class="edit-button" type="button">

        <span>تعديل الملف الشخصي</span>

        <svg>
          <use href="#pd-edit"/>
        </svg>

      </button>

    </section>

    <!-- PLAYER DETAILS -->
    <section class="details">

      <h2 class="section-title">معلوماتي</h2>

      <div class="details-card">

        <div class="detail-row">

          <span class="detail-label">
            <span>رمز اللاعب</span>
            <svg><use href="#pd-controller"/></svg>
          </span>

          <span class="detail-value" dir="ltr">#HMEED</span>

        </div>

        <div class="detail-row">

          <span class="detail-label">
            <span>الصورة الشخصية</span>
            <svg><use href="#pd-image"/></svg>
          </span>

          <button class="detail-edit" type="button">
            تعديل
          </button>

        </div>

        <div class="detail-row">

          <span class="detail-label">
            <span>الاسم المستعار</span>
            <svg><use href="#pd-user"/></svg>
          </span>

          <span class="detail-value">Hmeed</span>

        </div>

      </div>

    </section>

    <!-- PRIVACY -->
    <section class="privacy-card">

      <svg class="privacy-icon">
        <use href="#pd-lock"/>
      </svg>

      <p class="privacy-text">
        سيظهر ملفك الشخصي لخصومك
        <br>
        في المباريات والغرف
      </p>

    </section>

  </div>

  

</div>`;

window.PF3_GRAD = {a1:'linear-gradient(135deg,#7C3AED,#A855F7)',a2:'linear-gradient(135deg,#0EA5E9,#22D3EE)',a3:'linear-gradient(135deg,#10B981,#34D399)',a4:'linear-gradient(135deg,#F59E0B,#FBBF24)',a5:'linear-gradient(135deg,#EF4444,#FB7185)',a6:'linear-gradient(135deg,#8B5CF6,#EC4899)',a7:'linear-gradient(135deg,#0F766E,#14B8A6)',a8:'linear-gradient(135deg,#1D4ED8,#60A5FA)',a9:'linear-gradient(135deg,#B45309,#F97316)',a10:'linear-gradient(135deg,#4C1D95,#7C3AED)',a11:'linear-gradient(135deg,#BE123C,#F43F5E)',a12:'linear-gradient(135deg,#334155,#64748B)'};
