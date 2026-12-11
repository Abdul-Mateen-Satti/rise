/* Rise: From Lazy to Leader. All data stays on this device (localStorage). */
'use strict';

const KEY = 'rise.v1';
const REMINDERS = [
  'Discipline over mood.',
  'Never miss twice.',
  'Fear is a feeling, not a command.',
  'My word is iron.',
  'Calm wins.',
  'Falling is not failing.',
  'Lead myself first.',
  'Say no without guilt.',
];
const DEFAULT_NN = [
  'Wake with Fajr / no snooze',
  'Workout',
  '1 deep focus block',
  'No phone first hour',
  'Keep every promise',
];
const CHALLENGE_DAYS = 90;

/* ---------- helpers ---------- */
const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
const today = () => keyOf(new Date());
const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const mondayOf = (k) => addDays(k, -((parseKey(k).getDay() + 6) % 7));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtLong = (k) => parseKey(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = (k) => parseKey(k).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtClock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };

/* ---------- state ---------- */
function fresh() {
  return {
    version: 1,
    why: '',
    nonNeg: DEFAULT_NN.map((text) => ({ id: uid(), text })),
    startDate: today(),
    days: {},          // 'YYYY-MM-DD' -> { checks, complete, promise, focus, focusMin, review }
    todos: [],         // { id, text, done }
    top3: {},          // 'YYYY-MM-DD' (the day it is FOR) -> [{ text, done } x3]
    fear: { week: mondayOf(today()), text: '', done: false },
    timer: null,       // { mins, end, left }
    focusMins: 25,
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.nonNeg)) return Object.assign(fresh(), s);
  } catch (e) { /* fall through */ }
  return fresh();
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Could not save. Storage full?'); }
}
function day(k = today()) {
  const d = S.days[k] || (S.days[k] = {});
  d.checks ||= {};
  d.promise ||= { text: '', status: null };
  d.focus ||= 0;
  d.focusMin ||= 0;
  d.review ||= '';
  d.complete = !!d.complete;
  return d;
}
const isDone = (k) => !!(S.days[k] && S.days[k].complete);
const isMissed = (k) => k >= S.startDate && k < today() && !isDone(k);

function refreshToday() {
  const d = S.days[today()];
  if (d) d.complete = S.nonNeg.length > 0 && S.nonNeg.every((n) => d.checks && d.checks[n.id]);
}
function ensureWeek() {
  const w = mondayOf(today());
  if (!S.fear || S.fear.week !== w) { S.fear = { week: w, text: '', done: false }; save(); }
}
function streaks() {
  const t = today();
  let cur = 0;
  let k = isDone(t) ? t : addDays(t, -1);
  while (isDone(k)) { cur++; k = addDays(k, -1); }
  let best = 0, run = 0, prev = null;
  for (const d of Object.keys(S.days).filter(isDone).sort()) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { cur, best: Math.max(best, cur) };
}
function reminderFor(k) {
  const seed = (key) => {
    let h = 2166136261;
    for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h >>> 0) % REMINDERS.length;
  };
  let i = seed(k);
  if (i === seed(addDays(k, -1))) i = (i + 1) % REMINDERS.length; // no repeat two days running
  return REMINDERS[i];
}
function getTop3(k) {
  return S.top3[k] || [0, 1, 2].map(() => ({ text: '', done: false }));
}
function setTop3(k) { return (S.top3[k] ||= getTop3(k)); }

/* ---------- UI state ---------- */
const ui = { tab: 'today', editWhy: false, editPromise: false, editFear: false, settings: false };
let installPrompt = null;

/* ---------- views ---------- */
function missWarning() {
  const y = addDays(today(), -1);
  if (!isMissed(y)) return '';
  const two = isMissed(addDays(y, -1));
  return `<div class="warn"><span class="mark">!</span><div>
    <b>Never miss twice.</b>
    ${two ? 'Two days down. The chain restarts with you, today.' : 'You missed yesterday. Today is not optional.'}
  </div></div>`;
}

function viewToday() {
  const t = today();
  const d = S.days[t] ? day(t) : { checks: {}, promise: { text: '', status: null } };
  const total = S.nonNeg.length;
  const done = S.nonNeg.filter((n) => d.checks[n.id]).length;
  const won = total > 0 && done === total;

  const why = (ui.editWhy || !S.why)
    ? `<form class="why edit" data-form="why">
        <label class="label" for="whyIn">My Why</label>
        <textarea id="whyIn" name="why" rows="2" maxlength="200" placeholder="One sentence. Why do you rise?">${esc(S.why)}</textarea>
        <button class="btn gold block">Save my why</button>
      </form>`
    : `<button class="why" data-action="editWhy" aria-label="Edit My Why"><span class="label">My Why</span><p>${esc(S.why)}</p></button>`;

  const p = d.promise;
  const promise = (!p.text || ui.editPromise)
    ? `<section class="card"><h2>Today's promise</h2>
        <p class="muted">One small promise. Make it this morning, keep it by tonight.</p>
        <form class="row" data-form="promise">
          <input name="text" maxlength="120" placeholder="Today I will…" value="${esc(p.text)}" autocomplete="off">
          <button class="btn red">Set</button>
        </form></section>`
    : `<section class="card">
        <div class="card-head"><h2>Today's promise</h2><button class="link" data-action="editPromise">Edit</button></div>
        <p class="big">${esc(p.text)}</p>
        <div class="duo">
          <button class="btn ${p.status === 'kept' ? 'gold' : 'ghost'}" data-action="promise" data-v="kept">Kept</button>
          <button class="btn ${p.status === 'broken' ? 'red' : 'ghost'}" data-action="promise" data-v="broken">Broken</button>
        </div>
        ${p.status === 'kept' ? '<p class="note gold-t">My word is iron.</p>' : ''}
        ${p.status === 'broken' ? '<p class="note red-t">Falling is not failing. Keep the next one.</p>' : ''}
      </section>`;

  const f = S.fear;
  const fear = (!f.text || ui.editFear)
    ? `<section class="card"><h2>Fear of the week</h2>
        <p class="muted">One thing you've been avoiding. Do it before Sunday ends.</p>
        <form class="row" data-form="fear">
          <input name="text" maxlength="120" placeholder="I've been avoiding…" value="${esc(f.text)}" autocomplete="off">
          <button class="btn red">Set</button>
        </form></section>`
    : `<section class="card">
        <div class="card-head"><h2>Fear of the week</h2><button class="link" data-action="editFear">Edit</button></div>
        <p class="big">${esc(f.text)}</p>
        <button class="btn block ${f.done ? 'gold' : 'ghost'}" data-action="fearDone">${f.done ? '✓ Faced it' : 'Mark done'}</button>
        ${f.done ? '<p class="note gold-t">Fear is a feeling, not a command.</p>' : ''}
      </section>`;

  return `
    ${why}
    <div class="reminder"><span class="label">Today's reminder</span><p>${esc(reminderFor(t))}</p></div>
    ${missWarning()}
    <section class="card">
      <div class="card-head"><h2>Non-negotiables</h2><span class="count ${won ? 'gold' : ''}">${done}/${total}</span></div>
      <div class="bar"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>
      ${S.nonNeg.map((n) => `
        <button class="check ${d.checks[n.id] ? 'on' : ''}" data-action="toggleNN" data-id="${n.id}" aria-pressed="${!!d.checks[n.id]}">
          <span class="box"></span><span class="txt">${esc(n.text)}</span>
        </button>`).join('')}
      ${total === 0 ? '<p class="muted">No non-negotiables yet. Add them in Settings (gear, top right).</p>' : ''}
      ${won ? '<div class="won">Day won</div>' : ''}
    </section>
    ${promise}
    ${fear}`;
}

function viewGrid() {
  const t = today();
  const { cur, best } = streaks();
  const dayN = diffDays(S.startDate, t) + 1;
  let won = 0;
  const cells = [];
  for (let i = 0; i < CHALLENGE_DAYS; i++) {
    const k = addDays(S.startDate, i);
    const cls = [isDone(k) ? 'ok' : isMissed(k) ? 'miss' : '', k === t ? 'today' : ''].join(' ');
    if (isDone(k)) won++;
    cells.push(`<button class="cell ${cls}" data-action="gridDay" data-k="${k}" aria-label="Day ${i + 1}">${i + 1}</button>`);
  }
  const over = dayN > CHALLENGE_DAYS;
  return `
    <div class="stats">
      <div class="stat hot"><b>${cur}</b><span>Current streak</span></div>
      <div class="stat"><b>${best}</b><span>Best streak</span></div>
      <div class="stat"><b>${won}</b><span>Days won</span></div>
    </div>
    ${missWarning()}
    <section class="card">
      <div class="card-head">
        <h2>${over ? '90 days complete' : `Day ${dayN} of ${CHALLENGE_DAYS}`}</h2>
        <span class="count">${fmtShort(S.startDate)}</span>
      </div>
      <div class="grid">${cells.join('')}</div>
      <div class="legend">
        <span><i style="background:var(--gold)"></i>Won</span>
        <span><i style="border:2px solid var(--red)"></i>Missed</span>
        <span><i style="border:2px solid var(--cream)"></i>Today</span>
      </div>
      ${over ? `<p class="muted" style="margin-top:14px">You finished the 90. Start the next 90 in Settings.</p>` : ''}
    </section>
    <p class="muted center">A day fills gold when every non-negotiable is done.</p>`;
}

function viewPlan() {
  const t = today(), tm = addDays(t, 1);
  const night = new Date().getHours() >= 17;
  const a = getTop3(t), b = getTop3(tm);

  const todaySec = `<section class="card">
      <div class="card-head"><h2>Top 3 today</h2><span class="count gold">${a.filter((x) => x.done && x.text).length}/3</span></div>
      ${a.every((x) => !x.text) ? '<p class="muted">Nothing planned last night. Set them now, then plan tomorrow tonight.</p>' : ''}
      ${a.map((x, i) => `
        <div class="t3 ${x.done ? 'on' : ''}">
          <button class="box-btn" data-action="top3Toggle" data-date="${t}" data-i="${i}" aria-label="Mark priority ${i + 1} done"></button>
          <input data-field="top3" data-date="${t}" data-i="${i}" maxlength="100" value="${esc(x.text)}" placeholder="Priority ${i + 1}" autocomplete="off">
        </div>`).join('')}
    </section>`;

  const tomorrowSec = `<section class="card">
      <div class="card-head"><h2>Top 3 for tomorrow</h2>${night ? '<span class="tag">Plan it tonight</span>' : ''}</div>
      <p class="muted">${fmtLong(tm)}. Decide tonight so the morning has no excuses.</p>
      ${b.map((x, i) => `
        <div class="t3">
          <span class="num">${i + 1}</span>
          <input data-field="top3" data-date="${tm}" data-i="${i}" maxlength="100" value="${esc(x.text)}" placeholder="Priority ${i + 1}" autocomplete="off">
        </div>`).join('')}
    </section>`;

  const open = S.todos.filter((x) => !x.done).length;
  const todos = `<section class="card">
      <div class="card-head"><h2>To-do</h2><span class="count">${open} open</span></div>
      <form class="row" data-form="todo" style="margin-bottom:6px">
        <input name="text" maxlength="140" placeholder="Add a task" autocomplete="off">
        <button class="btn gold" aria-label="Add task">Add</button>
      </form>
      ${S.todos.map((x) => `
        <div class="todo ${x.done ? 'on' : ''}">
          <button class="box-btn" data-action="todoToggle" data-id="${x.id}" aria-label="Toggle done"></button>
          <span class="t">${esc(x.text)}</span>
          <button class="del" data-action="todoDel" data-id="${x.id}" aria-label="Delete task">✕</button>
        </div>`).join('')}
      ${S.todos.some((x) => x.done) ? '<button class="link" data-action="clearDone" style="margin-top:6px">Clear finished</button>' : ''}
    </section>`;

  return night ? tomorrowSec + todaySec + todos : todaySec + tomorrowSec + todos;
}

const RING_R = 120, RING_C = 2 * Math.PI * RING_R;
function timerLeft() {
  const t = S.timer;
  if (!t) return S.focusMins * 60000;
  return t.left != null ? t.left : t.end - Date.now();
}
function viewFocus() {
  const d = S.days[today()];
  const n = d ? d.focus || 0 : 0;
  const mins = d ? d.focusMin || 0 : 0;
  const t = S.timer;
  const running = t && t.left == null;
  const paused = t && t.left != null;
  const sel = t ? t.mins : S.focusMins;
  let controls;
  if (!t) controls = `<button class="btn gold block" data-action="start" style="grid-column:1/-1">Start ${sel} min block</button>`;
  else if (running) controls = `<button class="btn ghost" data-action="stop">Stop</button><button class="btn red" data-action="pause">Pause</button>`;
  else controls = `<button class="btn ghost" data-action="stop">Stop</button><button class="btn gold" data-action="resume">Resume</button>`;
  return `
    <section class="card center">
      <h2>Deep focus block</h2>
      <div class="seg">${[25, 50].map((m) => `<button class="${sel === m ? 'on' : ''}" data-action="focusMins" data-m="${m}" ${t ? 'disabled' : ''}>${m} min</button>`).join('')}</div>
      <div class="ring">
        <svg viewBox="0 0 280 280" aria-hidden="true">
          <circle cx="140" cy="140" r="${RING_R}" class="track"/>
          <circle id="ringArc" cx="140" cy="140" r="${RING_R}" class="arc" stroke-dasharray="${RING_C}" stroke-dashoffset="0" transform="rotate(-90 140 140)"/>
        </svg>
        <div class="ring-txt"><div id="clock">${fmtClock(timerLeft())}</div><span class="label" style="margin-top:8px">${running ? 'Deep work' : paused ? 'Paused' : 'Ready'}</span></div>
      </div>
      <div class="duo">${controls}</div>
      ${t ? '' : '<p class="muted" style="margin-top:12px">Phone face down. One task. No switching.</p>'}
    </section>
    <section class="card">
      <div class="card-head"><h2>Blocks today</h2><span class="count gold">${n}</span></div>
      <div class="dots">${'<i></i>'.repeat(n)}</div>
      <p class="muted" style="margin-bottom:0">${n ? `${mins} minutes of deep work today.` : 'No blocks yet. Start one.'}</p>
    </section>`;
}

function viewNight() {
  const t = today();
  const d = S.days[t];
  const hist = Object.keys(S.days).filter((k) => S.days[k].review).sort().reverse();
  return `
    <section class="card">
      <span class="label">Night review · ${fmtShort(t)}</span>
      <h2 class="q">Did I live today like the man I want to be?</h2>
      <form data-form="review" class="stack">
        <textarea name="text" rows="3" maxlength="280" placeholder="One honest line.">${esc(d?.review || '')}</textarea>
        <button class="btn gold block">${d?.review ? 'Update' : 'Save'} tonight's line</button>
      </form>
      <button class="btn ghost block" data-action="tab" data-tab="plan" style="margin-top:10px">Plan tomorrow's Top 3 →</button>
    </section>
    <h3 class="section-t">History · ${hist.length} ${hist.length === 1 ? 'night' : 'nights'}</h3>
    ${hist.length ? hist.map((k) => {
      const x = S.days[k];
      const pill = x.complete ? '<span class="pill w">Day won</span>' : (k < t ? '<span class="pill m">Missed</span>' : '');
      const pr = x.promise && x.promise.status ? ` <span class="pill ${x.promise.status === 'kept' ? 'w' : 'm'}">Promise ${x.promise.status}</span>` : '';
      return `<div class="card hist"><div class="d"><span>${fmtShort(k)} ${parseKey(k).getFullYear()}</span><span>${pill}${pr}</span></div><p>${esc(x.review)}</p></div>`;
    }).join('') : '<p class="muted center">Your nights will collect here.</p>'}`;
}

function viewSettings() {
  const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return `<div class="sheet-in">
    <div class="sheet-head"><h1>Settings</h1><button class="btn ghost" data-action="closeSettings">Done</button></div>

    <section class="card">
      <h2>My Why</h2>
      <form data-form="why" class="stack" style="margin-top:10px">
        <textarea name="why" rows="2" maxlength="200" placeholder="One sentence. Why do you rise?">${esc(S.why)}</textarea>
        <button class="btn gold block">Save my why</button>
      </form>
    </section>

    <section class="card">
      <h2>Non-negotiables</h2>
      <p class="muted">Edit the text, reorder with arrows. A day is won when all are done.</p>
      ${S.nonNeg.map((n, i) => `
        <div class="nn-row">
          <input data-field="nnText" data-id="${n.id}" value="${esc(n.text)}" maxlength="80" aria-label="Non-negotiable ${i + 1}">
          <button class="mini" data-action="nnMove" data-id="${n.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button class="mini" data-action="nnMove" data-id="${n.id}" data-d="1" ${i === S.nonNeg.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
          <button class="mini x" data-action="nnDel" data-id="${n.id}" aria-label="Remove">✕</button>
        </div>`).join('')}
      <form class="row" data-form="nn" style="margin-top:10px">
        <input name="text" maxlength="80" placeholder="Add a non-negotiable" autocomplete="off">
        <button class="btn gold">Add</button>
      </form>
    </section>

    <section class="card">
      <h2>90-day challenge</h2>
      <p class="muted">Started ${fmtLong(S.startDate)}. Restarting keeps all your history.</p>
      <button class="btn red block" data-action="restart90">Start a new 90 from today</button>
    </section>

    <section class="card">
      <h2>Backup</h2>
      <p class="muted">Everything lives only on this phone. Export a backup file now and then and keep it somewhere safe (Drive, email to yourself).</p>
      <div class="duo">
        <button class="btn gold" data-action="export">Export</button>
        <button class="btn ghost" data-action="import">Import</button>
      </div>
    </section>

    ${standalone ? '' : `<section class="card">
      <h2>Install</h2>
      ${installPrompt ? '<button class="btn gold block" data-action="install" style="margin-top:10px">Add Rise to home screen</button>'
        : `<p class="muted">${iOS ? 'In Safari tap the Share button, then “Add to Home Screen”.' : 'Open your browser menu (⋮) and tap “Install app” or “Add to Home screen”.'}</p>`}
    </section>`}

    <p class="fine center">Rise · From Lazy to Leader. No account. No server. Works offline.</p>
  </div>`;
}

const VIEWS = { today: viewToday, grid: viewGrid, plan: viewPlan, focus: viewFocus, night: viewNight };

function render() {
  ensureWeek();
  refreshToday();
  $('#topDate').textContent = fmtShort(today());
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => {
    const on = b.dataset.tab === ui.tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
  $('#view').innerHTML = VIEWS[ui.tab]();
  const sheet = $('#sheet');
  if (ui.settings) {
    const top = sheet.hidden ? 0 : sheet.scrollTop;
    sheet.innerHTML = viewSettings();
    sheet.hidden = false;
    sheet.scrollTop = top;
  } else {
    sheet.hidden = true;
    sheet.innerHTML = '';
  }
  document.body.classList.toggle('noscroll', ui.settings);
  paintClock();
}

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, 2400);
}

/* ---------- focus timer ---------- */
let actx = null, wakeLock = null;
function unlockAudio() {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* no audio */ }
}
function gong() {
  if (!actx) return;
  const t0 = actx.currentTime;
  [0, 0.45, 0.9].forEach((dt) => {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = 660;
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.4);
    o.connect(g).connect(actx.destination);
    o.start(t0 + dt); o.stop(t0 + dt + 0.42);
  });
}
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
function finishBlock() {
  const t = S.timer;
  const d = day();
  d.focus += 1;
  d.focusMin += t.mins;
  S.timer = null;
  save();
  keepAwake(false);
  gong();
  if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
  toast(`Block done. ${d.focus} today. Discipline over mood.`);
  document.title = 'Rise';
  render();
}
function paintClock() {
  const t = S.timer;
  if (t && t.left == null && Date.now() >= t.end) { finishBlock(); return; }
  const left = timerLeft();
  document.title = t && t.left == null ? `${fmtClock(left)} · Rise` : 'Rise';
  if (ui.tab !== 'focus') return;
  const clock = $('#clock'), arc = $('#ringArc');
  if (clock) clock.textContent = fmtClock(left);
  if (arc) {
    const total = (t ? t.mins : S.focusMins) * 60000;
    arc.setAttribute('stroke-dashoffset', String(RING_C * (1 - left / total)));
  }
}
setInterval(paintClock, 500);

/* ---------- backup ---------- */
async function exportData() {
  const name = `rise-backup-${today()}.json`;
  const json = JSON.stringify(S, null, 2);
  const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  try {
    const file = new File([json], name, { type: 'application/json' });
    if (mobile && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Rise backup' });
      toast('Backup shared.');
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`Saved ${name}`);
}
function importData(input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      if (!data || !Array.isArray(data.nonNeg) || typeof data.days !== 'object') throw new Error('bad');
      if (!confirm('Replace everything on this phone with this backup?')) return;
      S = Object.assign(fresh(), data);
      save();
      toast('Backup restored.');
      render();
    } catch (e) {
      toast('That file is not a Rise backup.');
    }
  };
  r.readAsText(file);
}

/* ---------- actions ---------- */
const ACTIONS = {
  tab: (el) => { ui.tab = el.dataset.tab; ui.editWhy = ui.editPromise = ui.editFear = false; window.scrollTo(0, 0); },
  openSettings: () => { ui.settings = true; },
  closeSettings: () => { ui.settings = false; },
  editWhy: () => { ui.editWhy = true; },
  editPromise: () => { ui.editPromise = true; },
  editFear: () => { ui.editFear = true; },
  toggleNN: (el) => {
    const d = day();
    const id = el.dataset.id;
    d.checks[id] = !d.checks[id];
    const was = d.complete;
    refreshToday();
    if (d.complete && !was) {
      if (navigator.vibrate) navigator.vibrate([40, 60, 120]);
      toast('Day won. Lead myself first.');
    }
  },
  promise: (el) => { const p = day().promise; p.status = p.status === el.dataset.v ? null : el.dataset.v; },
  fearDone: () => { S.fear.done = !S.fear.done; },
  top3Toggle: (el) => {
    const it = setTop3(el.dataset.date)[+el.dataset.i];
    const input = el.parentElement.querySelector('input');
    if (input) it.text = input.value.trim();
    if (!it.text) { toast('Write the priority first.'); return false; }
    it.done = !it.done;
  },
  todoToggle: (el) => { const x = S.todos.find((t) => t.id === el.dataset.id); if (x) x.done = !x.done; },
  todoDel: (el) => { S.todos = S.todos.filter((t) => t.id !== el.dataset.id); },
  clearDone: () => { S.todos = S.todos.filter((t) => !t.done); },
  focusMins: (el) => { if (!S.timer) S.focusMins = +el.dataset.m; },
  start: () => { unlockAudio(); S.timer = { mins: S.focusMins, end: Date.now() + S.focusMins * 60000, left: null }; keepAwake(true); },
  pause: () => { const t = S.timer; if (t) { t.left = Math.max(0, t.end - Date.now()); t.end = null; } keepAwake(false); },
  resume: () => { unlockAudio(); const t = S.timer; if (t) { t.end = Date.now() + t.left; t.left = null; } keepAwake(true); },
  stop: () => {
    if (!confirm('Stop this block? It will not count.')) return false;
    S.timer = null; keepAwake(false);
  },
  gridDay: (el) => {
    const k = el.dataset.k;
    const n = diffDays(S.startDate, k) + 1;
    const status = isDone(k) ? 'won' : isMissed(k) ? 'missed' : k === today() ? 'in progress' : 'ahead';
    toast(`Day ${n} · ${fmtShort(k)} · ${status}`);
    return false;
  },
  nnMove: (el) => {
    const i = S.nonNeg.findIndex((n) => n.id === el.dataset.id);
    const j = i + +el.dataset.d;
    if (i < 0 || j < 0 || j >= S.nonNeg.length) return false;
    [S.nonNeg[i], S.nonNeg[j]] = [S.nonNeg[j], S.nonNeg[i]];
  },
  nnDel: (el) => {
    const n = S.nonNeg.find((x) => x.id === el.dataset.id);
    if (!n || !confirm(`Remove "${n.text}"?`)) return false;
    S.nonNeg = S.nonNeg.filter((x) => x.id !== n.id);
    refreshToday();
  },
  restart90: () => {
    if (!confirm('Start a new 90 days from today? Your history and streaks are kept.')) return false;
    S.startDate = today();
    toast('Day 1. Lead myself first.');
  },
  export: () => { exportData(); return false; },
  import: () => { $('#importFile').click(); return false; },
  install: async () => {
    if (!installPrompt) return false;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    render();
    return false;
  },
};

const FORMS = {
  why: (v) => { S.why = (v.why || '').trim(); ui.editWhy = false; if (ui.settings) toast('Why saved.'); },
  promise: (v) => {
    const text = (v.text || '').trim();
    if (!text) return false;
    const p = day().promise;
    if (p.text !== text) { p.text = text; p.status = null; }
    ui.editPromise = false;
  },
  fear: (v) => {
    const text = (v.text || '').trim();
    if (!text) return false;
    if (S.fear.text !== text) { S.fear.text = text; S.fear.done = false; }
    ui.editFear = false;
  },
  todo: (v) => {
    const text = (v.text || '').trim();
    if (!text) return false;
    S.todos.unshift({ id: uid(), text, done: false });
  },
  nn: (v) => {
    const text = (v.text || '').trim();
    if (!text) return false;
    S.nonNeg.push({ id: uid(), text });
    refreshToday();
  },
  review: (v) => {
    day().review = (v.text || '').trim();
    toast('Saved. Calm wins.');
  },
};

const FIELDS = {
  top3: (el) => {
    const list = setTop3(el.dataset.date);
    const it = list[+el.dataset.i];
    it.text = el.value.trim();
    if (!it.text) it.done = false;
  },
  nnText: (el) => {
    const n = S.nonNeg.find((x) => x.id === el.dataset.id);
    const text = el.value.trim();
    if (n && text) n.text = text; else if (n) el.value = n.text;
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.action];
  if (!fn) return;
  const r = fn(el, e);
  if (r === false) return;
  save();
  render();
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const r = FORMS[f.dataset.form](Object.fromEntries(new FormData(f)));
  if (r === false) return;
  save();
  render();
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'importFile') { importData(el); return; }
  const fn = FIELDS[el.dataset.field];
  if (!fn) return;
  fn(el);
  save();
});
// Enter in a Top 3 box moves to the next one
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.dataset.field !== 'top3') return;
  e.preventDefault();
  const all = [...document.querySelectorAll('input[data-field="top3"]')];
  const next = all[all.indexOf(e.target) + 1];
  if (next) next.focus(); else e.target.blur();
});

/* ---------- day rollover & lifecycle ---------- */
let lastDay = today();
function checkDay() {
  if (today() !== lastDay) { lastDay = today(); ui.editPromise = ui.editFear = false; render(); }
}
setInterval(checkDay, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  checkDay();
  paintClock();
  if (S.timer && S.timer.left == null) keepAwake(true);
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  if (ui.settings) render();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

render();
