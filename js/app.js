// 키워봐도될까 — 내 생활 그대로 30일 키워 보고 반려 준비도를 확인하는 입양 전 체험
import * as db from './db.js?v=202612031251';
import * as E from './engine.js?v=202612031251';
import { C, loadContent, eventById, lessonById, foodById, momentById } from './content.js?v=202612031251';
import { track } from './track.js?v=202612031251';
import { roomHTML, mountRoom, timeOfDay, loadAnim, clipInfo } from './room.js?v=202612031251';
import { openGames, GAMES, titleOf } from './games.js?v=202612031251';
import * as K from './care.js?v=202612031251';
import { openShop, openVet, openTreats } from './shop.js?v=202612031251';
import * as M from './money.js?v=202612031251';
import { isApp, initNative, scheduleCare, exactAlarm, shareImage, saveWidget, widgetCount } from './native.js?v=202612031251';
import { makeCard } from './card.js?v=202612031251';
import { runGuide } from './guide.js?v=202612031251';
import { handCare } from './handcare.js?v=202612031251';
import { sfx, ambient, stopAmbient, soundOn, setSound } from './sound.js?v=202612031251';
import * as F from './fun.js?v=202612031251';
import { training } from './train.js?v=202612031251';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 빠른 체험(지인 테스트용): 주소에 ?dev 또는 설정에서 켜기 — 시간을 앞으로 돌려 30일을 짧게 겪어 본다
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* 저장 불가 */ } };
let DEV = new URLSearchParams(location.search).has('dev') || lsGet('kiwo:fast') === '1';
const { won, toMin, toHM, TYPES, COURSE_DAYS } = E;

// ---------- 상태 ----------
const fresh = () => ({
  profile: null, stats: E.startStats(), results: {}, arrange: {}, closed: [], lastClosed: 0,
  dayEvents: {}, answers: [], pending: [], seen: [], chains: [], triggers: [], ledger: [],
  quiz: { right: 0, total: 0 }, offset: 0, petted: {}, freePlay: {},
  cash: 0, work: {}, workLog: [], spendLog: [], best: {}, // 지갑(원) — 미니게임 한 판 = 1시간 근무(js/money.js, 11/3). 옛 코인은 migrate로 원으로
  wearing: { neck: null, head: null }, inv: null, skin: null, allergy: null, vet: { visits: 0, lastExam: null }, buyLog: [], treatLog: {}, careNotes: [], // 살림·피부(care.js)
});
let S = fresh();
const save = () => db.put('kv', S, 'state');

const now = () => new Date(Date.now() + S.offset);
const todayKey = () => E.dayKeyOf(now());
const nowMin = () => { const d = now(); return d.getHours() * 60 + d.getMinutes(); };
const P = () => S.profile;
const T = () => TYPES[P().type];
const species = () => T().species;
const petName = () => P()?.name || '아이';
const fill = (t) => E.fill(t, petName());
const dayNow = () => E.dayNo(P().startKey, todayKey());
const keyOf = (n) => E.addDays(P().startKey, n - 1);
// 코스: month = 아기 시절 30일, year = 첫 1년을 30일에(하루 ≈ 1.8주 — 아기·청소년·어른을 다 겪는다)
const course = () => E.courseOf(P());
const isYear = () => course() === 'year';
const ageW = (n) => E.ageWeeks(n, course());
const courseDone = () => (isYear() ? '첫 1년' : '30일');
const imgOf = (type, stage) => `art/pet/${type}_${stage}.webp`;
const word = { dog: '강아지', cat: '고양이' };
// 성격(js/fun.js) — 아이마다 하나, 첫 '지금 일어나는 일'에 답하면 드러난다(S.personaSeen)
const persona = () => (S.persona ??= F.personaOf(P().seed));
const personaName = () => F.personaLabel(persona(), species());

// ---------- 살림·피부 ----------
// 숨은 알레르기와 데려온 날의 살림은 펫마다 정해진 난수로(같은 사람이면 같은 결과). 예전 저장본에도 채워 준다
function initCare() {
  const r = E.rng(`${P().seed}:care`);
  S.allergy = K.pickAllergy(r, C.shop.allergy[species()]);
  S.inv = K.starterInv(C.shop, species(), S.allergy, r);
  S.skin = K.skinStart();
  S.vet = S.vet ?? { visits: 0, lastExam: null };
}
const careApi = {
  S: () => S, save: () => save(), shop: () => C.shop, costs: () => C.costs, species: () => species(), type: () => P().type,
  day: () => dayNow(), key: () => todayKey(), weeks: () => ageW(dayNow()), weight: () => E.weightClass(P().type, ageW(dayNow())),
  toast: (m) => toast(m), openSheet: (h, o) => openSheet(h, o), showSources: (k) => showSources(k), track: (n) => track(n), won: (n) => won(n),
  fx: (st, f) => E.applyFx(st, f), room: () => ROOM, rerender: () => route(),
};
const NOTE = {
  itch_start: ['피부', '{name:이/가} 자꾸 몸을 긁고 발을 핥아요', '가려움의 흔한 원인은 벼룩·진드기, 피부 감염, 아토피, 음식 알레르기예요. 병원에서 원인을 하나씩 좁혀 가요.'],
  infected: ['피부', '긁은 자리가 빨개지고 냄새가 나요', '계속 긁으면 피부에 2차 세균 감염이 생길 수 있어요. 병원에 가 보세요.'],
  healed: ['피부', '피부 감염이 가라앉았어요', '처방대로 꾸준히 치료한 덕분이에요. 가려움의 원인(음식 등)이 남아 있으면 다시 생길 수 있어요.'],
  itch_gone: ['피부', '가려움이 줄었어요', '요즘 덜 긁어요. 무엇이 달라졌는지(사료·간식) 기억해 두세요.'],
  trial_broken: ['피부', '식이 제한 중에 다른 걸 먹였어요', '처방 사료와 물 말고 다른 걸 먹으면 시험 결과를 믿기 어려워져요. 간식·다른 사료는 시험이 끝날 때까지 참아요.'],
  trial_better: ['피부', '식이 제한 4주째, 가려움이 거의 사라졌어요', '병원에서 재도전 시험(예전 사료를 다시 먹여 원인 확인)을 상의해 보세요.'],
  found: ['피부', '원인을 찾았어요', ''],
  challenge_clear: ['피부', '다시 먹여도 괜찮았어요', '2주 동안 예전 사료를 먹였는데 가려움이 돌아오지 않았어요. 그 사료의 재료는 원인이 아닐 가능성이 커요.'],
  food_out: ['살림', '사료가 다 떨어졌어요', '펫샵에서 사 와야 내일 밥을 줄 수 있어요.'],
};

// ---------- 앱 돌봄 알림 ----------
// 오늘 남은 요청과 내일 요청을 그 시각에 알린다(집 비운 시간의 요청·빠른 체험은 빼고)
function careAlarms(ask) {
  if (!isApp || !P() || S.offset) return;
  const d = dayNow(), at = (key, hm) => { const [y, m, dd] = key.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
  const items = [];
  for (const n of [d, d + 1]) {
    if (n < 1 || n > COURSE_DAYS) continue;
    const key = keyOf(n);
    for (const t of E.dayPlan(P(), key)) {
      const when = at(key, t.time);
      if (t.away || when <= new Date() || statusFor(t, key, n)) continue;
      items.push({ at: when, title: `${petName()} — ${t.label}`, body: `지금 ${t.label} 시간이에요. ${E.WINDOW}분 안에 챙기면 '제때'예요.` });
    }
  }
  scheduleCare(items, ask);
}
// 홈 화면 위젯에 넘길 한 장: 오늘·내일 돌봄 시각(빠른 체험이면 그 가상 시각)과 한 일. 집 비운 시간 요청은 낮 돌봄으로 따로 정하니 뺀다
function widgetSnap() {
  if (!isApp || !P()) return;
  const d = dayNow(), at = (key, hm) => { const [y, m, dd] = key.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return +new Date(y, m - 1, dd, h, mi); };
  const tasks = [];
  for (const n of [d, d + 1]) {
    if (n < 1 || n > COURSE_DAYS) continue;
    const key = keyOf(n);
    for (const t of E.dayPlan(P(), key)) if (!t.away) tasks.push({ t: at(key, t.time), label: t.label, kind: t.kind, done: !!statusFor(t, key, n) });
  }
  saveWidget({ v: 1, name: petName(), sprite: `${P().type}_${E.stageOf(ageW(Math.min(Math.max(d, 1), COURSE_DAYS)))}`, startKey: P().startKey, total: COURSE_DAYS,
    offset: S.offset || 0, wake: P().life.wake, sleep: P().life.sleep, sick: S.skin?.state === 'infected', ended: S.closed.length >= COURSE_DAYS, tasks });
}

// ---------- 알림·시트 ----------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2400);
}
function openSheet(html, { onClose } = {}) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-back"></div><section class="sheet" role="dialog" aria-modal="true"><span class="grip" aria-hidden="true"></span>${html}</section>`;
  root.classList.add('on');
  const close = () => { root.classList.remove('on'); root.innerHTML = ''; onClose?.(); };
  root.querySelector('.sheet-back').addEventListener('click', close);
  const sheet = root.querySelector('.sheet');
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  return { sheet, close };
}
function sourcesHTML(keys) {
  const list = [...new Set(keys)].map((k) => C.sources[k]).filter(Boolean);
  return `<ul class="src-list">${list.map((s) => `<li><span class="grade ${s.grade}">${s.grade}</span><b>${esc(s.org)}</b> — ${esc(s.title)}${s.year ? ` (${s.year})` : ''}<br><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a></li>`).join('')}</ul>
    <p class="fine">A 법령·정부·수의학회 · B 대형 조사 · C 언론·업체 공개가(참고). 진료비는 2025 진료비 게시제 전국 평균이에요.</p>`;
}
function showSources(keys) {
  openSheet(`<h2>출처</h2>${sourcesHTML(keys)}<button class="btn btn-wide" data-close>닫기</button>`);
}

// ---------- 하루 처리 (지난날 마감·사건 준비) ----------
function arrangeOf(key) { return S.arrange[key] ?? null; }
function statusFor(task, key, n) {
  const r = S.results[task.id];
  if (r) return r;
  const arr = arrangeOf(key);
  if (task.away && arr && arr !== 'none') return { status: 'done', how: arr };
  if (n === 1 && toMin(task.time) < (P().startMin ?? 0)) return { status: 'skip' };
  return null;
}
function ensureEvents(n) {
  const key = keyOf(n);
  if (S.dayEvents[key]) return;
  const picks = E.pickEvents(P(), n, { events: C.events.items, seen: new Set(S.seen), chains: S.chains, triggers: S.triggers, lateToday: E.isLateDay(P(), key) });
  S.dayEvents[key] = picks.map((e) => e.id);
  for (const e of picks) { S.seen.push(e.id); S.pending.push({ id: e.id, day: n }); }
}
function aloneFor(key, n, visited) {
  if (n !== 1) return E.aloneStretch(P(), key, visited);
  const st = P().startMin ?? 0;
  return E.awaySpans(P(), key).reduce((m, [a, b]) => Math.max(m, b - Math.max(a, st)), 0);
}
function closeDayN(n) {
  const key = keyOf(n);
  const plan = E.dayPlan(P(), key);
  const results = {};
  for (const t of plan) results[t.id] = statusFor(t, key, n) ?? { status: 'missed' };
  const arr = arrangeOf(key);
  const visited = !!arr && arr !== 'none';
  const stretch = aloneFor(key, n, visited);
  const r = E.closeDay(P(), key, plan, results, stretch);
  S.stats = E.applyFx(S.stats, r.fx);
  S.triggers = r.triggers;
  S.closed.push({ day: n, key, count: r.count, alone: stretch, over: r.over, sitter: arr === 'sitter' ? 1 : 0, fx: r.fx });
  if (S.inv) {
    const did = (kind) => plan.some((t) => t.kind === kind && ['done', 'late'].includes(results[t.id]?.status));
    const c = K.closeCareDay(S.inv, S.skin, C.shop, { day: n, fed: did('feed'), cleaned: did('potty') || did('litter'), treatsGiven: S.treatLog[key] || [], allergy: S.allergy, species: species() });
    S.stats = E.applyFx(S.stats, c.fx);
    for (const code of c.notes) S.careNotes.push({ day: n, code, read: false });
  }
  // 아픈데(건강 50 미만) 그날 병원에 안 가면 더 나빠진다(11/3 사용자 "건강이 안 좋을 때 병원 보내기")
  if (S.stats.health < 50 && S.vet?.lastExam !== n) S.stats = E.applyFx(S.stats, { health: -3 });
  S.lastClosed = n;
  (S.album ??= []).push(albumEntry(n, S.closed.at(-1)));
  // 마감 후 지난 날의 무작위 사건은 남기지 않는다(병원·법 같은 정해진 일만 이어서)
  S.pending = S.pending.filter((p) => p.day > n || ['fixed', 'chain'].includes(eventById(p.id)?.when.type) || p.day === n);
}
// ---------- 하루 사진 앨범 ----------
// 하루를 마감할 때 한 장: 그날 모습(제때 챙김 → 기쁨, 많이 놓침 → 배고픔, 건강 낮음 → 아픔)과 한 줄(자란 날·그날 사건·쓰다듬기 순)
const DAY_LINES = ['하루 종일 제때 챙겨 줬어요', '배부르게 먹고 일찍 잠들었어요', '오늘은 졸졸 따라다녔어요', '창가에서 한참 놀았어요', '이름을 부르니 고개를 돌렸어요', '낮잠을 길게 잤어요'];
function albumEntry(n, c, past = false) {   // past: 예전 저장본 채우기 — 그날 건강은 모르니 응답 기록으로만
  const st = E.stageOf(ageW(n)), prev = n > 1 ? E.stageOf(ageW(n - 1)) : st;
  const tot = c.count.done + c.count.late + c.count.missed;
  const ratio = tot ? (c.count.done + c.count.late * 0.5) / tot : 1;
  const ev = S.answers.find((a) => a.day === n && eventById(a.id));
  const petted = S.petted[keyOf(n)] || 0;
  const state = !past && S.stats.health < 50 ? 'sick' : c.count.missed >= 3 ? 'hungry' : ratio >= 0.8 ? 'happy' : 'idle';
  let cap;
  if (st !== prev) cap = st === 'teen' ? '청소년이 된 날' : '어른이 된 날';
  else if (ev) cap = fill(eventById(ev.id).title);
  else if (S.moLog?.some((x) => x.day === n)) cap = fill(momentById(S.moLog.filter((x) => x.day === n).at(-1).id)?.title ?? '');
  else if (ratio < 0.5) cap = '오늘은 많이 기다렸어요';
  else if (petted >= 3) cap = '많이 쓰다듬어 준 날';
  else if (ratio >= 0.8) cap = DAY_LINES[n % DAY_LINES.length];
  else cap = '조용히 지나간 하루';
  return { day: n, stage: st, state, cap };
}
const picSrc = (a) => `art/pet/${P().type}_${a.stage}_${a.state}.webp`;
const tilt = (n) => `${(((n * 37) % 7) - 3) * 0.9}deg`;
const picHTML = (a) => `<button class="album-item" data-pic="${a.day}"><figure class="photo" style="--r:${tilt(a.day)}"><img src="${picSrc(a)}" alt="" loading="lazy"><figcaption>${a.day}일째</figcaption></figure><small>${esc(a.cap)}</small></button>`;
function openPic(day, fresh = false) {
  const a = S.album?.find((x) => x.day === day);
  if (!a) return;
  const [y, m, d] = keyOf(day).split('-').map(Number);
  const { sheet } = openSheet(`<span class="label">${fresh ? '어제의 한 장' : `${courseDone()} 앨범`}</span>
    <div class="pic-big"><figure class="photo" style="--r:${tilt(day)}"><img src="${picSrc(a)}" alt=""><figcaption>${day}일째 · ${E.ageLabel(ageW(day))}</figcaption></figure></div>
    <h2 class="center">${esc(a.cap)}</h2><p class="sub center" style="margin-top:0">${m}월 ${d}일</p>
    ${fresh ? '<a class="btn btn-soft btn-wide" href="#/book" data-album data-close>앨범 전체 보기</a>' : ''}<button class="btn btn-wide" data-close>닫기</button>`);
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-album]')) bookSeg = 'album'; });
}

function sync() {
  if (!P() || S.farewell) return;
  const d = dayNow();
  const last = Math.min(d - 1, COURSE_DAYS);
  let changed = false;
  for (let n = S.lastClosed + 1; n <= last; n++) {
    ensureEvents(n); closeDayN(n); changed = true;
    // 건강·마음·습관이 모두 0 — 텅 빈 집(12/3 사용자 "책임에 대한 경각심")
    if (S.stats.health <= 0 && S.stats.bond <= 0 && S.stats.habit <= 0) { S.farewell = { day: n }; track('farewell'); break; }
  }
  if (d <= COURSE_DAYS && !S.dayEvents[keyOf(d)]) { ensureEvents(d); changed = true; }
  if (billMonths(Math.min(d, COURSE_DAYS))) changed = true;
  if (changed) save();
}
// 1년 코스: 데려온 지 한 달이 지날 때마다 그달 양육비(평균)를 장부에 적는다 — 30일 동안 1년 치 돈이 쌓이는 걸 본다
function billMonths(d) {
  if (!isYear()) return false;
  const m = C.costs.monthly[species()];
  let added = false;
  S.billed = S.billed ?? 1;                       // 첫 달은 시작할 때 적었다
  for (let n = 2; n <= d; n++) {
    const mo = E.monthNo(n, 'year');
    if (mo > S.billed) { S.billed = mo; S.ledger.push({ day: n, label: `${mo}번째 달 양육비(사료·간식·용품 평균, 병원비 제외)`, amount: m.amount, src: m.src }); added = true; }
  }
  return added;
}
// 사건이 보이는 시각: 평일 = 퇴근 30분 뒤, 주말·재택 = 오전 11시 (야근 사건은 오후 3시)
function eventShowMin(e, n) {
  if (e.when.cond === 'lateNight') return toMin('15:00');
  const key = keyOf(n);
  const spans = E.awaySpans(P(), key);
  if (E.isWeekend(key) || !spans.length) return toMin('11:00');
  return Math.min(spans[0][1] + 30, toMin(P().life.sleep) - 30);
}
function visibleEvents() {
  const d = dayNow();
  return S.pending.filter((p) => p.day < d || (p.day === d && nowMin() >= eventShowMin(eventById(p.id), p.day)));
}

// ---------- 라우팅 ----------
function setTab(name) {
  document.body.dataset.route = name;
  if (name !== 'today') stopAmbient();   // 배경음은 방 화면에서만
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
  const b = $('#day-badge');
  if (P()) { const d = dayNow(); b.hidden = false; b.textContent = d > COURSE_DAYS ? '체험 완료' : `${d}일째 / ${COURSE_DAYS}`; }
}
function route() {
  if (!P()) return onboarding();
  sync();
  const h = location.hash.replace('#/', '');
  const [name] = h.split('/');
  if (name === 'book') return book();
  if (name === 'learn' && !S.farewell) return learn();
  if (name === 'report') return report();
  if (S.farewell) return farewell();
  return today();
}
window.addEventListener('hashchange', route);

// ---------- 시작: 입양 서류 작성 ----------
function onboarding() {
  document.body.dataset.route = 'onboard';
  const dr = {
    species: 'dog', type: 'small', route: 'shelter', name: '',
    life: { wake: '07:00', leave: '08:20', back: '19:00', sleep: '23:30', late: 1, weekendOut: false, remote: false },
    home: { kind: 'apt', rent: false, petOK: 'yes' },
    people: { live: 'alone', agree: 'na', helper: false },
    allergy: 'none', budget: 200000, course: 'month',
  };
  let step = 0;
  const N = 3;   // 10/22 9단계 → 3단계: 아이 고르기 · 이름과 내 하루. 집·가족·예산은 들어가서 '서류 마저 쓰기'(papersSheet)
  let dayMode = 'office';
  const chip = (attr, val, cur, label) => `<button class="chip${val === cur ? ' on' : ''}" ${attr}="${val}">${label}</button>`;
  const PICK_LINE = { small: '작고 차분 · 산책 짧게', medium: '활발 · 산책 하루 2번', large: '큰 활동견 · 운동 많이', short: '단모 · 놀이 하루 2~3번', long: '장모 · 매일 빗질' };
  const steps = [
    () => `<p class="ob-k">입양 전 30일 체험</p><h1>키우고 싶은 마음,<br>내 생활로 먼저 확인해 봐요</h1>
      <div class="hero"><figure class="photo"><span class="clip"></span><img src="${imgOf('medium', 'baby')}" alt="아기 강아지 사진"><figcaption>입양 신청서 첨부 사진</figcaption></figure></div>
      <p class="ob-sub">내 출퇴근 시간 그대로 아기 ${word.dog}·${word.cat}를 키워 봐요. 밥·배변·산책·훈련·병원·돈까지 겪고, 끝나면 <b>반려 준비도</b>를 솔직하게 알려 드려요.</p>
      <div class="ob-note">법정 입양 전 교육(동물사랑배움터)을 대신하지 않아요. 모든 비용·건강 정보에 출처를 달았어요.</div>`,
    () => `<p class="ob-k">1 / 2 · 만나 볼 아이</p><h1>누구를 데려올까요?</h1>
      <div class="pick-grid five">${Object.entries(TYPES).map(([k, t]) => `<button class="pick${dr.type === k ? ' on' : ''}" data-type="${k}"><img src="${imgOf(k, 'baby')}" alt=""><b>${word[t.species]}</b><small>${PICK_LINE[k]}</small></button>`).join('')}</div>
      <p class="fine" style="margin-top:8px">${word[TYPES[dr.type].species]} 월 양육비 평균 ${won(C.costs.monthly[TYPES[dr.type].species].amount)}(병원비 제외) · 다 크면 ${TYPES[dr.type].adultKg} · ${TYPES[dr.type].exercise} <button class="src-btn" data-src="kb2025,kennelclub">출처</button></p>
      <div class="q"><p>데려오는 길</p><div class="chips">${Object.entries(C.costs.adopt).map(([k, a]) => chip('data-route', k, dr.route, `${a.label}${a.amount ? ` ${Math.round(a.amount / 10000)}만원` : ''}`)).join('')}</div></div>`,
    () => `<p class="ob-k">2 / 2 · 이름과 체험 방식</p>
      <div class="ob-name"><figure class="photo"><img src="${imgOf(dr.type, 'baby')}" alt=""></figure><div><h1>이름을 지어 주세요</h1>
      <input class="ob-input" id="f-name" maxlength="8" placeholder="예: 보리" value="${esc(dr.name)}" autocomplete="off">
      <div class="chips" style="margin-top:8px">${['보리', '콩이', '두부', '호두', '나비'].map((x) => `<button class="chip" data-nm="${x}">${x}</button>`).join('')}</div></div></div>
      <div class="q"><p>체험 코스</p><div class="chips">${chip('data-course', 'month', dr.course, '아기 시절 30일')}${chip('data-course', 'year', dr.course, '첫 1년을 30일에')}</div></div>
      <div class="q"><p>체험 방식</p><div class="chips">${chip('data-fast', 'no', dr.fast ? 'yes' : 'no', '실제 시간대로')}${chip('data-fast', 'yes', dr.fast ? 'yes' : 'no', '빠른 체험(시간 앞당기기)')}</div></div>
      <p class="fine">내 하루(출퇴근·잠 시간)와 집·가족·예산 같은 입양 서류는 집에 들어가서 써요.</p>`,
  ];
  const ok = () => (step === N - 1 ? !!dr.name.trim() : true);
  const draw = () => {
    view.innerHTML = `<section class="onboard">${steps[step]()}
      <div class="ob-nav">${step ? '<button class="btn" id="ob-back">이전</button>' : '<span></span>'}<button class="btn btn-main" id="ob-next" ${ok() ? '' : 'disabled'}>${step === 0 ? '체험 시작하기' : step === N - 1 ? (dr.name ? `${esc(dr.name)}${E.josa(dr.name, '과/와').slice(-1)} 시작` : '이름을 지어 주세요') : '다음'}</button></div></section>`;
    window.scrollTo(0, 0);
  };
  const readTimes = () => {
    for (const [id, k] of [['f-wake', 'wake'], ['f-leave', 'leave'], ['f-back', 'back'], ['f-sleep', 'sleep']]) { const el = $('#' + id); if (el?.value) dr.life[k] = el.value; }
  };
  view.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    readTimes();
    if (b.id === 'ob-back') { step--; return draw(); }
    if (b.id === 'ob-next') {
      if (step < N - 1) { step++; return draw(); }
      return start({ ...dr, papers: false, lifeSet: false });   // 11/24: 내 하루는 집에서(openLife) — 그전엔 기본값(출근 08:20~19:00)
    }
    const d = b.dataset;
    if (d.type) { dr.type = d.type; dr.species = TYPES[d.type].species; }
    if (d.route) dr.route = d.route;
    if (d.day) { dayMode = d.day; if (d.day === 'office') Object.assign(dr.life, { leave: '08:20', back: '19:00', remote: false }); if (d.day === 'remote') dr.life.remote = true; }
    if (d.remote) dr.life.remote = d.remote === 'yes';
    if (d.late) dr.life.late = Number(d.late);
    if (d.wout) dr.life.weekendOut = d.wout === 'yes';
    if (d.nm) dr.name = d.nm;
    if (d.fast) dr.fast = d.fast === 'yes';
    if (d.course) dr.course = d.course;
    draw();
  };
  view.oninput = (e) => {
    if (e.target.id === 'f-budget') { dr.budget = Number(e.target.value); $('#budget-out').textContent = won(dr.budget); }
    if (e.target.id === 'f-name') { dr.name = e.target.value.trim(); $('#ob-next').disabled = !ok(); $('#ob-next').textContent = dr.name ? `${dr.name}${E.josa(dr.name, '과/와').slice(-1)} 시작` : '이름을 지어 주세요'; }
  };
  draw();
}

function start(dr) {
  view.onclick = null; view.oninput = null;
  S = fresh();
  const key = todayKey();
  if (dr.fast) { DEV = true; lsSet('kiwo:fast', '1'); }
  S.profile = { ...dr, seed: crypto.randomUUID?.() ?? String(Math.random()), startKey: key, startMin: nowMin(), startedAt: Date.now() };
  const a = C.costs.adopt[dr.route];
  if (a.amount) S.ledger.push({ day: 1, label: `입양비 — ${a.label}`, amount: a.amount, src: a.src });
  const m = C.costs.monthly[TYPES[dr.type].species];
  S.ledger.push({ day: 1, label: '첫 달 양육비(사료·간식·용품 평균, 병원비 제외)', amount: m.amount, src: m.src });
  initCare();
  save();
  track('start');
  location.hash = '#/';
  route();
  // 데려오는 길 스토리 → 집 → 내 하루 시트(11/24). 첫 돌봄 알림 허락은 스토리 뒤에 묻는다
  openStory(() => {
    toast(`${dr.name}${E.josa(dr.name, '이/가').slice(-1)} 집에 왔어요`);
    careAlarms(true);
    if (!lifeDone()) openLife();   // 바로 연다 — 늦게 열면 첫날 길잡이(시트가 없으면 시작)가 먼저 떠서 겹쳤다
  });
}

// ---------- 입양 서류 마저 쓰기(10/22 온보딩 3단계로 줄이면서 뒤로 옮김) ----------
// 집·임대 허락, 함께 사는 사람·동의·도와줄 사람, 알레르기, 한 달 예산 — 리포트의 '환경·돈' 점수에 쓴다. 예전 저장본은 이미 쓴 것으로 본다
const papersDone = () => P().papers !== false;
function openPapers() {
  const d = { home: { ...P().home }, people: { ...P().people }, allergy: P().allergy, budget: P().budget };
  const chip = (attr, val, cur, label) => `<button class="chip${val === cur ? ' on' : ''}" ${attr}="${val}">${label}</button>`;
  const body = () => `<span class="label">입양 서류</span><h2>마저 써 주세요</h2><p class="sub" style="margin-top:0">입양 기관들이 꼭 묻는 것들이에요. 리포트의 환경·돈 점수에 쓰여요.</p>
    <div class="q"><p>집 형태</p><div class="chips">${[['apt', '아파트·빌라'], ['oneroom', '원룸·오피스텔'], ['house', '단독주택']].map(([v, l]) => chip('data-kind', v, d.home.kind, l)).join('')}</div></div>
    <div class="q"><p>자가인가요, 임대인가요?</p><div class="chips">${chip('data-rent', 'no', d.home.rent ? 'yes' : 'no', '자가·가족 집')}${chip('data-rent', 'yes', d.home.rent ? 'yes' : 'no', '전월세')}</div></div>
    ${d.home.rent ? `<div class="q"><p>계약서에 반려동물이 허락돼 있나요?</p><div class="chips">${[['yes', '허락받았어요'], ['no', '금지예요'], ['unknown', '잘 몰라요']].map(([v, l]) => chip('data-petok', v, d.home.petOK, l)).join('')}</div></div>` : ''}
    <div class="q"><p>함께 사는 사람</p><div class="chips">${chip('data-live', 'alone', d.people.live, '혼자 살아요')}${chip('data-live', 'family', d.people.live, '가족·동거인과')}</div></div>
    ${d.people.live === 'family' ? `<div class="q"><p>모두 동의했나요?</p><div class="chips">${chip('data-agree', 'all', d.people.agree, '모두 찬성')}${chip('data-agree', 'some', d.people.agree, '반대하는 사람이 있어요')}</div></div>` : ''}
    <div class="q"><p>바쁠 때 부탁할 사람</p><div class="chips">${chip('data-helper', 'yes', d.people.helper ? 'yes' : 'no', '있어요')}${chip('data-helper', 'no', d.people.helper ? 'yes' : 'no', '없어요')}</div></div>
    <div class="q"><p>동물 털 알레르기</p><div class="chips">${[['none', '없어요'], ['yes', '있는 사람이 있어요'], ['unknown', '확인 안 해 봤어요']].map(([v, l]) => chip('data-allergy', v, d.allergy, l)).join('')}</div></div>
    <div class="q"><p>한 달 예산(사료·용품·병원·돌봄 합쳐서) <b id="pp-bud">${won(d.budget)}</b></p><input type="range" id="pp-budget" min="50000" max="600000" step="10000" value="${d.budget}" aria-label="한 달 예산">
      <p class="fine" style="margin:4px 0 0">${word[species()]} 월 양육비 평균 ${won(C.costs.monthly[species()].amount)}(병원비 제외) <button class="src-btn" data-src="kb2025,kara_adopt,dogstrust_ready">출처</button></p></div>
    <button class="btn btn-main btn-wide" id="pp-save">다 썼어요</button><button class="btn btn-wide" data-close>나중에</button>`;
  const { sheet, close } = openSheet(body(), { onClose: () => route() });
  const redraw = () => { const y = sheet.scrollTop; sheet.innerHTML = `<span class="grip" aria-hidden="true"></span>${body()}`; sheet.scrollTop = y; };
  sheet.addEventListener('input', (e) => { if (e.target.id === 'pp-budget') { d.budget = Number(e.target.value); $('#pp-bud', sheet).textContent = won(d.budget); } });
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    if (b.id === 'pp-save') { Object.assign(P(), { home: d.home, people: d.people, allergy: d.allergy, budget: d.budget, papers: true }); await save(); toast('입양 서류를 다 썼어요'); return close(); }
    const x = b.dataset;
    if (x.kind) d.home.kind = x.kind;
    if (x.rent) { d.home.rent = x.rent === 'yes'; d.home.petOK = d.home.rent ? 'unknown' : 'yes'; }
    if (x.petok) d.home.petOK = x.petok;
    if (x.live) { d.people.live = x.live; d.people.agree = x.live === 'family' ? 'all' : 'na'; }
    if (x.agree) d.people.agree = x.agree;
    if (x.helper) d.people.helper = x.helper === 'yes';
    if (x.allergy) d.allergy = x.allergy;
    if (Object.keys(x).length) redraw();
  });
}

// ---------- 내 하루(11/24 — 온보딩에서 집 화면으로 옮김, 사용자 "내 인적사항을 적는거는 집화면에서") ----------
// 쓰기 전엔 기본값(기상 07:00·출근 08:20~19:00·취침 23:30)으로 돌봄 요청이 온다. 예전 저장본(lifeSet 없음)은 쓴 것으로 본다
const lifeDone = () => P().lifeSet !== false;
function openLife() {
  const L = { ...P().life };
  let mode = L.remote ? 'remote' : (L.leave === '08:20' && L.back === '19:00' && L.wake === '07:00' && L.sleep === '23:30' ? 'office' : 'custom');
  const chip = (attr, val, cur, label) => `<button class="chip${val === cur ? ' on' : ''}" ${attr}="${val}">${label}</button>`;
  const body = () => `<span class="label">내 하루</span><h2>${esc(petName())}${E.josa(petName(), '을/를').slice(-1)} 언제 챙길 수 있나요?</h2><p class="sub" style="margin-top:0">밥·배변·산책 요청이 이 시간에 맞춰 와요. 집을 비우는 동안은 '낮 돌봄'으로 따로 정해요.</p>
    <div class="q"><div class="chips">${chip('data-day', 'office', mode, '출근 08:20~19:00')}${chip('data-day', 'remote', mode, '재택')}${chip('data-day', 'custom', mode, '직접 입력')}</div>
      ${mode === 'custom' ? `<div class="card" style="margin-top:8px">
        <div class="field"><label for="l-wake">일어나는 시간</label><input type="time" id="l-wake" value="${L.wake}"></div>
        <div class="field"><label>재택 근무</label><div class="chips">${chip('data-remote', 'no', L.remote ? 'yes' : 'no', '아니요')}${chip('data-remote', 'yes', L.remote ? 'yes' : 'no', '네')}</div></div>
        <div ${L.remote ? 'hidden' : ''}>
          <div class="field"><label for="l-leave">집을 나서는 시간</label><input type="time" id="l-leave" value="${L.leave}"></div>
          <div class="field"><label for="l-back">집에 오는 시간</label><input type="time" id="l-back" value="${L.back}"></div>
          <div class="field"><label>야근(주)</label><div class="chips">${[0, 1, 2, 3].map((n) => chip('data-late', String(n), String(L.late), n ? `${n}번` : '없음')).join('')}</div></div>
        </div>
        <div class="field"><label for="l-sleep">자는 시간</label><input type="time" id="l-sleep" value="${L.sleep}"></div>
        <div class="field"><label>토요일 외출</label><div class="chips">${chip('data-wout', 'no', L.weekendOut ? 'yes' : 'no', '집에 있어요')}${chip('data-wout', 'yes', L.weekendOut ? 'yes' : 'no', '보통 나가요')}</div></div>
      </div>` : `<p class="fine" style="margin:6px 0 0">기상 ${L.wake} · 취침 ${L.sleep}${L.remote ? '' : ` · 야근 주 ${L.late}번`} 기준. 다르면 '직접 입력'.</p>`}</div>
    <button class="btn btn-main btn-wide" id="l-save">이대로 할게요</button><button class="btn btn-wide" data-close>나중에</button>`;
  const { sheet, close } = openSheet(body(), { onClose: () => route() });
  const readTimes = () => { for (const k of ['wake', 'leave', 'back', 'sleep']) { const el = $('#l-' + k, sheet); if (el?.value) L[k] = el.value; } };
  const redraw = () => { const y = sheet.scrollTop; sheet.innerHTML = `<span class="grip" aria-hidden="true"></span>${body()}`; sheet.scrollTop = y; };
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    readTimes();
    if (b.id === 'l-save') {
      if (!L.remote && toMin(L.back) <= toMin(L.leave)) return toast('집에 오는 시간이 나서는 시간보다 늦어야 해요');
      Object.assign(P(), { life: L, lifeSet: true }); await save();
      careAlarms(false); widgetSnap();
      toast('내 하루에 맞춰 돌봄 시간을 바꿨어요'); return close();
    }
    const x = b.dataset;
    if (x.day) { mode = x.day; if (x.day === 'office') Object.assign(L, { wake: '07:00', leave: '08:20', back: '19:00', sleep: '23:30', remote: false }); if (x.day === 'remote') L.remote = true; }
    if (x.remote) L.remote = x.remote === 'yes';
    if (x.late) L.late = Number(x.late);
    if (x.wout) L.weekendOut = x.wout === 'yes';
    if (Object.keys(x).length) redraw();
  });
}

// ---------- 데려오는 길 스토리(11/24 사용자 "처음 게임 시작할때 스토리가 부족한거 같아 … 입양하는 루트에 맞춰서 사진 스토리") ----------
// 길(보호소·펫숍·브리더)마다 4장 + 마지막 '집에 온 날'은 고른 아이. 그림 art/story/*.webp(원본 art/raw/story, Gemini 수채 그림체), 문구는 출처 있는 사실만(볼트 동물-제도 8절)
const STORY = {
  shelter: [
    { img: 'shelter_1', t: '2025년 보호센터에 들어온 95,685마리 중 새 가족을 만난 건 4마리 중 1마리예요.', src: ['shelter2025'] },
    { img: 'shelter_2', t: '먼저 입양 교육을 듣고 신청서를 써요. 절차는 지역마다 조금씩 달라요.', src: ['seoul_adopt', 'epis_course'] },
    { img: 'shelter_3', t: '상담하고, 아이를 한두 번 만나 본 뒤에 정해요.', src: ['seoul_adopt'] },
    { img: 'shelter_4', t: { dog: '센터는 동물등록을 마치고 보내요. 데리러 갈 땐 이동장을 챙겨요.', cat: '데리러 갈 땐 이동장을 챙겨요. 중성화를 마치고 보내는 센터도 있어요.' }, src: { dog: ['law_adopt', 'suwon_adopt'], cat: ['seoul_adopt', 'suwon_adopt'] } },
  ],
  shop: [
    { img: 'shop_1', t: '펫숍 분양비는 평균 89만 원이에요.', src: ['kb2025'] },
    { img: 'shop_2', t: '생후 2개월이 안 된 아기를 파는 건 법으로 금지돼 있어요.', src: ['law_adopt'] },
    { img: 'shop_3', t: { dog: '판매자는 내 이름으로 동물등록을 신청한 뒤에 넘겨줘야 해요.', cat: '고양이 등록은 의무가 아니지만, 원하면 내장형 칩으로 할 수 있어요.' }, src: { dog: ['law_adopt'], cat: ['cat_register'] } },
    { img: 'shop_4', t: { dog: '이동장과 첫 용품도 챙겨요. 사료·용품만 한 달 평균 16만 원쯤 들어요.', cat: '이동장과 첫 용품도 챙겨요. 사료·모래·용품만 한 달 평균 14만 원쯤 들어요.' }, src: ['kb2025'] },
  ],
  breeder: [
    { img: 'breeder_1', t: '전문 브리더 분양비는 평균 101만 원이에요.', src: ['kb2025'] },
    { img: { dog: 'breeder_2_dog', cat: 'breeder_2_cat' }, t: '법은 12개월이 안 된 어미의 교배·출산을 금지해요. 어미와 형제들이 사는 곳을 봐요.', src: ['law_adopt'] },
    { img: 'breeder_3', t: { dog: '브리더도 내 이름으로 동물등록을 신청한 뒤에 넘겨줘야 해요.', cat: '고양이 등록은 의무가 아니지만, 원하면 내장형 칩으로 할 수 있어요.' }, src: { dog: ['law_adopt'], cat: ['cat_register'] } },
    { img: { dog: 'breeder_4_dog', cat: 'breeder_4_cat' }, t: '택배처럼 보내는 건 안 돼요. 직접 데려오거나 동물운송업자를 통해서만 받아요.', src: ['law_adopt'] },
  ],
};
const ROUTE_TITLE = { shelter: '보호소에서 데려오기', shop: '펫숍에서 데려오기', breeder: '브리더에게서 데려오기' };
function openStory(done) {
  const sp = species(), pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v[sp] : v);
  const pages = [...(STORY[P().route] || STORY.shelter).map((p) => ({ img: pick(p.img), t: pick(p.t), src: pick(p.src) })),
    { img: `home_${P().type}`, t: `오늘부터 ${petName()}${E.josa(petName(), '과/와').slice(-1)} 함께하는 30일이 시작돼요.`, src: null }];
  const el = document.createElement('div');
  el.className = 'story'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', ROUTE_TITLE[P().route] || '입양 이야기');
  document.body.appendChild(el); document.body.classList.add('storying');
  let i = 0;
  const end = () => { el.remove(); document.body.classList.remove('storying'); track('story_end'); done?.(); };
  const draw = () => {
    const p = pages[i];
    el.innerHTML = `<img class="story-img${p.img.startsWith('home_') ? ' low' : ''}" src="art/story/${p.img}.webp" alt="">
      <div class="story-cap"><p>${esc(p.t)}${p.src ? ` <button class="src-btn" data-src="${p.src.join(',')}">출처</button>` : ''}</p>
        <div class="story-nav"><span class="story-k">${ROUTE_TITLE[P().route] || ''} · ${i + 1} / ${pages.length}</span>
        <span class="story-dots">${pages.map((_, j) => `<i${j === i ? ' class="on"' : ''}></i>`).join('')}</span>
        ${i < pages.length - 1 ? '<button class="story-skip" data-skip>건너뛰기</button>' : ''}<button class="btn btn-main story-next" data-next>${i < pages.length - 1 ? '다음' : '집으로'}</button></div></div>`;
    const nx = pages[i + 1]; if (nx) new Image().src = `art/story/${nx.img}.webp`;   // 다음 장 미리 받기
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.src) return showSources(b.dataset.src.split(','));
    if (b?.dataset.skip != null) { track('story_skip'); return end(); }
    if (b?.dataset.next != null || e.target.classList.contains('story-img')) { if (i < pages.length - 1) { i++; draw(); } else end(); }
  });
  draw();
}

// ---------- 오늘 ----------
// 지금 모습: 문구 + 상태 그림(평소·기쁨·배고픔·잠·아픔·말썽)
function moodOf(plan, key) {
  const nm = nowMin();
  const sleep = toMin(P().life.sleep), wake = toMin(P().life.wake);
  if (nm >= sleep || nm < wake) return { text: '새근새근 자고 있어요', state: 'sleep' };
  const hungry = plan.some((t) => t.kind === 'feed' && E.taskPhase(t, nm) !== 'early' && !statusFor(t, key, dayNow()));
  if (hungry) return { text: '배가 고파서 밥그릇 앞을 서성여요', state: 'hungry' };
  if (S.stats.health < 50) return { text: '기운이 없어 보여요', state: 'sick' };
  if (now() - (S.lastDone ?? 0) < 20 * 60000) return { text: species() === 'dog' ? '신이 나서 꼬리를 흔들어요' : '기분이 좋아 장난감을 쫓아요', state: 'happy' };
  const ad = E.adaptOf(dayNow(), course());
  if (ad.phase === 'new') return { text: species() === 'dog' ? '새 집이 낯설어 구석에서 조심조심 살펴요' : '구석에 숨어 조용히 주변을 살펴요', state: 'idle' };
  // 마음이 많이 상하면(마음 25 미만) 보호자를 피해 숨는다(11/3 사용자) — 방에선 소파 쪽 끝으로 가 거의 안 보이고, 만지려 하면 더 멀리
  if (S.stats.bond < 25) return { text: species() === 'dog' ? '마음이 상해 보호자를 피해 숨었어요' : '마음이 상해 소파 뒤로 숨어 버렸어요', state: 'idle', avoid: true };
  if (S.stats.habit < 15) return { text: species() === 'dog' ? '심심해서 뭔가를 물어뜯고 있어요' : '심심해서 사고를 치고 있어요', state: 'oops' };
  if (ad.phase === 'learn' && S.stats.bond < 50) return { text: '조금씩 새 집에 익숙해지는 중이에요', state: 'idle' };
  if (S.stats.bond < 30) return { text: '아직 보호자를 조금 어려워해요', state: 'idle' };
  if (S.personaSeen) return { text: F.IDLE_LINE[species()][persona()], state: 'idle' };
  return { text: species() === 'dog' ? '졸졸 따라다니며 눈을 맞춰요' : '창밖을 구경하다 눈을 깜빡여요', state: 'idle' };
}
const STATE_STAGES = new Set(['baby', 'teen', 'adult']); // 상태 그림(6가지)이 있는 단계
const photoOf = (stage, state) => (STATE_STAGES.has(stage) ? `art/pet/${P().type}_${stage}_${state}.webp` : imgOf(P().type, stage));
function today() {
  setTab('today');
  const d = dayNow();
  if (d > COURSE_DAYS) {
    view.innerHTML = `<section class="card done-day"><span class="stamp">${courseDone()} 완료</span><h2 style="margin-top:14px">${esc(petName())}${E.josa(petName(), '과/와').slice(-1)} ${courseDone()}을 함께했어요</h2><p class="sub">이제 반려 준비도 리포트를 확인해 보세요.</p><a class="btn btn-main btn-wide" href="#/report">리포트 보기</a>${yearOffer()}</section>${lifeOffer()}`;
    view.onclick = (e) => { if (e.target.closest('[data-year]')) confirmYear(); const l = e.target.closest('[data-life]'); if (l) wantLife(l); };
    return;
  }
  const key = todayKey();
  const plan = E.dayPlan(P(), key);
  const nm = nowMin();
  const weeks = ageW(d);
  const stage = E.stageOf(weeks);
  const spans = E.awaySpans(P(), key);
  const awayTasks = plan.filter((t) => t.away && statusFor(t, key, d)?.status !== 'skip');
  const arr = arrangeOf(key);
  const stretch = aloneFor(key, d, !!arr && arr !== 'none');
  const limit = E.aloneLimit(species(), weeks);
  const evs = visibleEvents();
  let mood = S.skin?.state !== 'ok' && S.skin ? { text: S.skin.state === 'infected' ? '피부가 빨갛게 부어 계속 긁어요' : '자꾸 몸을 긁고 발을 핥아요', state: S.skin.state === 'infected' ? 'sick' : 'idle' } : moodOf(plan, key);
  const firstAway = awayTasks.length ? Math.min(...awayTasks.map((t) => toMin(t.time))) : 0;
  const canArrange = awayTasks.length > 0 && nm < firstAway + E.WINDOW;
  const helperOK = P().people.helper || P().people.live === 'family';
  const arrLabel = { self: '내가 점심에 들러요', helper: '가족·지인에게 부탁했어요', sitter: '펫시터를 불렀어요', none: '오늘은 못 챙겨요' };
  const sleepNow = nm >= toMin(P().life.sleep) || nm < toMin(P().life.wake);
  const mo = !sleepNow && S.moment ? momentById(S.moment.id) : null;   // 지금 일어나는 일(답하기 전)
  const acts = actsFor(plan, key, d, nm, stage);
  const openKinds = acts.filter((a) => a.cls === 'now').map((a) => a.kind);
  // 강아지 낮잠(11/11 공부 반영): 할 일·지금 일어나는 일·아픔·피부 문제가 없을 때만. 할 일이 생기면 깬다
  const nap = !sleepNow && !openKinds.length && !mo && species() === 'dog' && ['idle', 'happy'].includes(mood.state) && !mood.avoid && (!S.skin || S.skin.state === 'ok') && E.napAt(stage, nm);
  if (nap) { mood = { text: '쿨쿨 낮잠 자는 중이에요', state: 'sleep' }; strokeTip('nap_dog'); }
  const roomState = sleepNow || nap ? 'sleep' : mo && ['idle', 'happy'].includes(mood.state) ? mo.state : mood.state;
  const NEED = { feed: '배고파요!', potty: '쉬 마려워요', walk: '나가고 싶어요!', play: '놀아 주세요!', litter: '화장실이 지저분해요', train: '뭐 배울까요?', brush: '털이 엉켰어요' };
  const need = !sleepNow && openKinds.length ? NEED[openKinds[0]] : mo ? `❗ ${fill(mo.title)}` : roomState === 'sick' ? '몸이 안 좋아요…' : !sleepNow && S.skin?.state !== 'ok' ? '긁적긁적…' : '';
  // 말풍선을 누르면: 할 일이면 그 일, '지금 일어나는 일'이면 그 이야기, 아프거나 긁으면 병원(왼쪽 알림과 같은 곳으로)
  const needOn = !sleepNow && openKinds.length ? `data-act="${openKinds[0]}"` : mo ? `data-mo="${mo.id}"` : need ? 'data-hud="vet"' : '';
  // 배고프면 '낑낑'/'야옹' — 5분에 한 번까지(1분마다 다시 그려도 계속 울지 않게)
  if (need === NEED.feed && Date.now() - lastCall > 300000) { lastCall = Date.now(); setTimeout(() => sfx.call(species()), 1200); }
  const dirty = (kind) => plan.some((t) => t.kind === kind && E.taskPhase(t, nm) !== 'early' && !statusFor(t, key, d));
  const prop = species() === 'dog' ? { pad: dirty('potty') ? 'used' : 'clean' } : { litter: dirty('litter') ? 'used' : 'clean' };
  // 방 안 물건이 맡는 일(밥그릇·패드·화장실·현관)은 물건을 누르고, 나머지는 오른쪽 아래 도구로
  const OBJ = new Set(species() === 'dog' ? ['feed', 'potty', 'walk'] : ['feed', 'litter']);
  const spots = Object.fromEntries(acts.filter((a) => OBJ.has(a.kind)).map((a) => [a.kind, { cls: a.cls, sub: a.sub }]));
  const tools = acts.filter((a) => !OBJ.has(a.kind));
  tools.push({ kind: 'treat', label: '간식', icon: 'treat', cls: '', sub: `${Object.values(S.inv.treats).reduce((x, y) => x + y, 0)}개` });
  if (S.skin.rx && species() === 'dog') { const w = S.skin.baths.filter((x) => x > d - 7).length; tools.push({ kind: 'bath', label: '약욕', icon: 'bath', cls: w < K.BATHS_PER_WEEK && !S.skin.baths.includes(d) ? 'now' : 'done', sub: `이번 주 ${w}/${K.BATHS_PER_WEEK}` }); }
  if (S.skin.rx && species() === 'cat') { const t = S.skin.med.includes(d); tools.push({ kind: 'meds', label: '약', icon: 'pill', cls: t ? 'done' : 'now', sub: t ? '오늘 ✓' : '지금!' }); }
  const low = (n) => (n <= 2 ? ' class="low"' : '');
  const foodLeft = K.ensureFood(S.inv) ? S.inv.food[S.inv.cur] : 0;
  const notes = S.careNotes.map((x, i) => ({ ...x, i })).filter((x) => !x.read).slice(-3);
  const mg = (k, label, c) => `<span>${label}<i style="--v:${S.stats[k]}%;--c:${c}"></i></span>`;
  const KIND = { vet: '병원', food: '음식', behavior: '행동', life: '생활', law: '법·의무' };
  const awayAlert = awayTasks.length && (canArrange || arr);
  view.innerHTML = `<section class="game" id="game">
    ${roomHTML({ type: P().type, stage, state: roomState, tod: timeOfDay(nm), need, needOn, prop: { ...prop, bowl: 'empty' }, spots })}
    <div class="hud hud-tl"><div class="hud-card">
      <div class="hud-name"><b>${esc(petName())}</b><span>${E.ageLabel(weeks)} · ${d}일째/${COURSE_DAYS}</span><em class="hud-pers">${S.personaSeen ? `${esc(personaName())}${F.learned(species(), S.tricks).length ? ` · 재주 ${F.learned(species(), S.tricks).length}` : ''}` : '성격 ?'}</em><time>${toHM(nm)}</time></div>
      <div class="mini-g">${mg('health', '건강', 'var(--sky)')}${mg('bond', '마음', 'var(--apricot)')}${mg('habit', '습관', 'var(--forest)')}</div>
      <p class="hud-stock"><span${low(foodLeft)}>사료 ${foodLeft}일분</span><span${low(species() === 'dog' ? S.inv.pads : S.inv.litter)}>${species() === 'dog' ? '패드' : '모래'} ${species() === 'dog' ? S.inv.pads : S.inv.litter}일분</span></p>
      <p class="hud-mood">${esc(fill(`{name:은/는} ${sleepNow ? '새근새근 자고 있어요' : mood.text}`))}</p>
    </div>
      ${mo ? `<button class="alert hot mo" data-mo="${mo.id}"><span class="pill now">지금</span><span>${esc(fill(mo.title))}</span></button>` : ''}
      ${!lifeDone() ? '<button class="alert hot" data-hud="life"><span class="pill life">내 하루</span><span>내 하루 알려 주기 · 돌봄 시간이 맞춰져요</span></button>' : ''}
      ${!papersDone() && (S.personaSeen || d >= 2) ? `<button class="alert${d >= 3 ? ' hot' : ''}" data-hud="papers"><span class="pill law">서류</span><span>입양 서류 마저 쓰기 · 집·가족·예산</span></button>` : ''}
      ${S.stats.health < 50 && !sleepNow ? `<button class="alert hot" data-hud="vet"><span class="pill vet">병원</span><span>기운이 없어요 — 병원에 데려가 보세요 (건강 ${S.stats.health})</span></button>` : ''}
      ${evs.map((p) => { const e = eventById(p.id); return `<button class="alert hot" data-ev="${e.id}"><span class="pill ${e.kind}">${KIND[e.kind]}</span><span>${esc(fill(e.title))}</span></button>`; }).join('')}
      ${notes.map((x) => `<button class="alert hot" data-note="${x.i}"><span class="pill vet">${NOTE[x.code][0]}</span><span>${esc(fill(NOTE[x.code][1]))}</span></button>`).join('')}
      ${awayAlert ? `<button class="alert${arr ? '' : ' hot'}" data-hud="away"><span class="pill life">낮</span><span>${arr ? arrLabel[arr] : `${toHM(spans[0][0])}~${toHM(spans[0][1])} 누가 챙길까요?`}</span></button>` : ''}
      <button class="alert" data-hud="plan"><span class="pill law">오늘</span><span>일정 · 혼자 ${stretch ? `${Math.floor(stretch / 60)}시간${stretch % 60 ? ` ${stretch % 60}분` : ''}` : '없음'}${limit && stretch > limit ? ' ⚠' : ''}</span></button>
    </div>
    <nav class="hud hud-tr" aria-label="메뉴">
      <button class="hud-btn coin${S.cash < 0 ? ' debt' : ''}" data-hud="wallet" aria-label="지갑">${S.cash < 0 ? '빚 ' : ''}${won(Math.abs(S.cash))}</button><button class="hud-btn" data-hud="shop">샵</button><button class="hud-btn${S.stats.health < 50 ? ' pulse' : ''}" data-hud="vet">병원</button><button class="hud-btn" data-hud="games">미니게임</button>
      <button class="hud-btn icon" data-hud="menu" aria-label="메뉴·설정"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg></button>
    </nav>
    <div class="hud hud-br">${tools.map((a) => `<button class="tool ${a.cls}" data-act="${a.kind}">${ICON[a.icon]}<b>${a.label}</b><small>${a.sub}</small></button>`).join('')}</div>
    ${DEV ? `<div class="hud hud-dev"><button class="hud-btn" data-dev="h">+1시간</button><button class="hud-btn" data-dev="h3">+3시간</button><button class="hud-btn" data-dev="d">다음 날</button></div>` : ''}
    <div class="rotate-hint${lsGet('kiwo:portrait') ? ' dismissed' : ''}" id="rotate-hint"><b>휴대폰을 가로로 돌려 주세요</b><p>방 전체가 한 화면에 보여요.</p>
      <div class="chips" style="justify-content:center"><button class="btn btn-main" data-hud="land">가로 화면으로</button><button class="btn" data-hud="portrait">세로로 볼게요</button></div></div>
  </section>`;
  view.onclick = onTodayClick;
  ROOM = mountRoom({
    type: P().type, stage, state: roomState,
    wear: Object.values(S.wearing).filter(Boolean).map((id) => C.shop.items.find((i) => i.id === id)).filter(Boolean).map((i) => ({ src: `art/wear/${i.art}.webp`, art: i.art, slot: i.slot, wf: i.wf, fb: i.fb, hs: i.hs, tuck: !!i.tuck })),
    canPet: () => !sleepNow,
    shy: sleepNow ? 0 : E.adaptOf(d, course()).shy,
    avoid: !sleepNow && !!mood.avoid,
    onTip: (code) => strokeTip(code === 'shy' ? `shy_${species()}` : code === 'avoid' ? `avoid_${species()}` : code),
    onStroke: (n) => {
      if (sleepNow) { if (n === 1) ROOM?.nudge('자는 아이는 깨우지 말고 쉬게 둬요'); return; }
      if (n === 3) {
        const k = todayKey();
        S.petted[k] = (S.petted[k] || 0) + 1;
        if (S.petted[k] <= (S.personaSeen && persona() === 'cuddle' ? 7 : 5)) { S.stats = E.applyFx(S.stats, { bond: 1 }); save(); }
      }
    },
  });
  track('day_open');
  careAlarms(false);
  widgetSnap();
  scheduleMoment(sleepNow);
  ambient(sleepNow ? 'night' : timeOfDay(nm));
  // 처음 한 번: 첫날 길잡이(자랐어요 카드보다 먼저)
  if (!S.guided) { setTimeout(() => startGuide(), 700); return; }
  if (!S.adaptSeen && E.adaptOf(d, course()).phase === 'new') { S.adaptSeen = true; save(); setTimeout(() => adaptCard(), 500); return; }
  // 1년 코스: 단계가 바뀐 첫날 한 번 '자랐어요' 카드
  if (isYear() && stage !== (S.grown ?? 'baby')) { const was = S.grown ?? 'baby'; S.grown = stage; save(); growCard(was, stage, weeks); return; }
  // 새로 마감된 날이 있으면 '어제의 한 장'
  const pic = S.album?.at(-1);
  if (pic && pic.day > (S.albumSeen ?? 0)) { S.albumSeen = pic.day; save(); setTimeout(() => { if (!$('#sheet-root').classList.contains('on') && !document.body.classList.contains('guiding')) openPic(pic.day, true); }, 600); return; }
  // 둘째 날부터 한 번: 홈 화면 위젯 안내(안드로이드 앱, 아직 안 놓았을 때만)
  if (!S.widgetTip && d >= 2) widgetHint();
}
async function widgetHint() {
  if ((await widgetCount()) !== 0 || $('#sheet-root').classList.contains('on') || document.body.classList.contains('guiding') || document.body.classList.contains('storying')) return;
  S.widgetTip = true; save();
  openSheet(`<span class="label">홈 화면 위젯</span><h2>${esc(fill('{name:을/를} 홈 화면에 둘 수 있어요'))}</h2><p>앱을 열지 않아도 지금 챙길 돌봄과 다음 돌봄 시간이 보여요.</p>
    <ul class="tips"><li>홈 화면 빈 곳을 길게 눌러요</li><li><b>위젯</b>을 누르고 '키워봐도될까'를 찾아요</li><li>'키워봐도될까 돌봄'을 끌어다 놓아요</li></ul><button class="btn btn-main btn-wide" data-close>알겠어요</button>`);
}
// 첫날 길잡이: 방의 물건·버튼을 하나씩 밝혀 짚어 준다. 세로 화면 안내가 떠 있으면 사라진 뒤에, 창이 열려 있으면 닫힌 뒤에
function startGuide(force = false) {
  if (document.body.dataset.route !== 'today' || document.body.classList.contains('guiding') || (!force && S.guided)) return;
  const hint = $('#rotate-hint');
  if ($('#sheet-root').classList.contains('on') || document.body.classList.contains('storying') || (hint && getComputedStyle(hint).display !== 'none')) { setTimeout(() => startGuide(force), 1500); return; }   // 11/24: 데려오는 길 스토리가 끝난 뒤에
  // 첫 실행은 그림을 받는 중일 수 있다 — 아이 그림이 뜬 뒤에 시작해야 '쓰다듬기'가 빈자리를 비추지 않는다
  const pimg = $('#pet-img');
  if (pimg && !pimg.complete) { pimg.addEventListener('load', () => setTimeout(() => startGuide(force), 300), { once: true }); return; }
  const dog = species() === 'dog', nm = petName();
  const baby = E.stageOf(ageW(dayNow())) === 'baby';
  // 10/22 길잡이 10장 → 5장(첫인상이 설명서가 되지 않게). 나머지는 화면이 반짝이며 알려 준다
  runGuide([
    { sel: '#pet', title: `${nm}${E.josa(nm, '이/가').slice(-1)} 집에 왔어요`, text: '손가락(마우스)으로 몸을 문질러 쓰다듬어 주세요. 가만히 보고 있으면 이것저것 일을 저질러요.' },
    { sel: '.hud-tl .hud-card', title: '상태 카드', text: '건강·마음·습관과 남은 사료·패드가 보여요. 성격은 지내 보면 알게 돼요.' },
    { sel: '.prop-bowl', title: '반짝이면 지금 할 일', text: `밥·${dog ? '패드·현관' : '화장실'}처럼 방 물건이 반짝이면 눌러요. 요청 시각 ${E.EARLY}분 전부터 ${E.WINDOW}분 안이면 '제때'예요.` },
    { sel: '.hud-br', title: '놀이·훈련·간식', text: `훈련에선 칭찬 타이밍을 맞춰 재주를 가르쳐요. ${baby && dog ? '접종 전엔 바깥 구경, 그 뒤엔 산책이에요.' : '빗질은 엉킨 털을 직접 살살 빗어요.'}` },
    { sel: '.hud-tr', title: '샵·병원·미니게임', text: `사료가 떨어지면 샵, 아프면 병원. 미니게임 한 판 = 1시간 일한 돈이에요(시급 ${won(M.WAGE)}). 톱니바퀴엔 수첩·리포트가 있어요.${isApp ? ' 요청 시각마다 알림이 와요.' : ''}` },
  ], { onDone: () => { S.guided = true; save(); momentNextAt = 0; scheduleMoment(false); if (!S.adaptSeen && E.adaptOf(dayNow(), course()).phase === 'new') { S.adaptSeen = true; save(); setTimeout(() => adaptCard(), 400); } } });
}
// 쓰다듬는 자리 팁(코스마다 한 번): 고양이 꼬리 쪽 / 강아지 가슴 쪽 — 작은 연구라 단정하지 않게
const TIPS = {
  cat_tail: ['꼬리 쪽은 싫어해요', '고양이를 쓰다듬는 연구에서 꼬리 뿌리 쪽을 만질 때 싫은 반응(꼬리를 탁탁 치기·귀 눕히기·피하기)이 가장 많았어요. 연구진은 꼬리 쪽은 피하라고 권해요. 머리 쪽부터 쓰다듬어 보세요.', ['ellis2015_cat']],
  dog_chest: ['가슴 쪽을 쓰다듬었어요', '개 28마리를 살펴본 작은 연구에서 가슴을 쓰다듬을 때 몸이 차분해지는 신호(미주신경 활동 증가)가 나왔대요. 다만 아이마다 좋아하는 자리가 달라요 — 몸을 기대 오는지 피하는지 살펴 주세요.', ['kuhne2014_dog']],
};
TIPS.avoid_dog = ['마음이 상해서 피해요', '스트레스를 받거나 마음이 힘든 개는 숨거나, 사람에게서 뒷걸음질 치며 피하기도 해요. 억지로 붙잡지 말고 밥·산책·놀이를 제때 챙기며 기다려 주세요. 스스로 다가오면 그때 부드럽게 쓰다듬어 주세요.', ['dogstrust_stress', 'bluecross_dog_stress']];
TIPS.avoid_cat = ['마음이 상해서 숨었어요', '고양이는 스트레스를 받으면 오래 숨어 있거나 사람을 피하는 식으로 조용히 드러내요. 억지로 꺼내지 말고 밥·화장실·놀이를 제때 챙기며 기다려 주세요. 스스로 나오면 그때 다가가세요.', ['icatcare_stress', 'bluecross_cat_stress']];
TIPS.tug_rules = ['터그 놀이에도 규칙이 있어요', '줄은 너무 세게 당기지 말고, 아이가 너무 흥분하면 손을 몸 가까이 가만히 두고 잠깐 멈췄다가 다시 해요. 이빨이 손에 닿으면 그 판은 잠깐 쉬어요 — 이빨은 장난감에만!', ['bluecross_play', 'rspca_play'], '놀이'];
TIPS.shy_dog = ['아직 낯설어해요', '데려온 첫 3일쯤은 새 집에 적응하는 시간이에요. 숨거나, 잠이 많거나, 덜 먹고 사람을 망설이는 게 흔해요. 억지로 만지기보다 조용한 자리를 마련하고 밥·배변 시간을 일정하게 지켜 주세요. 스스로 다가오면 그때 쓰다듬어 주세요.', ['hsnt_333']];
TIPS.brush_long = ['엉킨 털은 가위로 자르지 마세요', '털이 긴 고양이는 매일 빗어 주는 게 좋아요. 다리 안쪽·엉덩이·가슴·목둘레가 잘 엉켜요. 엉킨 털은 피부에 바짝 붙어 있어서 가위로 자르다 다칠 수 있어요 — 심하면 동물병원에 맡겨요.', ['vca_longhair'], '빗질'];
TIPS.brush_rough = ['살살, 짧게 빗어 주세요', '엉킨 털을 세게 당기면 아파서 빗질 자체를 싫어하게 될 수 있어요. 짧게 여러 번 살살 풀고, 끝나면 칭찬해 주세요.', [], '빗질'];
TIPS.litter_daily = ['화장실은 하루 한 번 이상', '고양이는 깨끗한 화장실을 좋아해요. 뭉친 모래는 하루 한 번 이상 떠내고, 일주일에 한 번은 모래를 다 갈고 통을 씻어요. 화장실은 고양이 수보다 하나 더 두는 게 권장이에요.', ['aspca_litter'], '화장실'];
TIPS.nap_dog = ['낮잠 자는 중이에요', '강아지는 밤에만 자지 않아요. 보호자 2,300여 명의 기록에서 생후 16주 강아지는 하루 평균 11.2시간을 잤고, 그중 낮잠이 3시간 반쯤(중앙값)이었어요. 12개월이 되면 낮잠이 3시간쯤으로 조금 줄어요. 할 일 시간이 되면 깨어나요.', ['kinsman2020'], '잠'];
TIPS.feed_cat = ['고양이는 조금씩 자주 먹어요', '마음대로 먹게 두면 고양이는 하루 6~8번, 한 번에 조금씩 먹어요. 새벽과 해 질 녘에 가장 많이 먹고요. 하루 양을 4번에 나눠 준 실험에서도 몸무게는 한 번에 준 것과 같았어요 — 여러 번 나눠 줘도 괜찮아요.', ['parker2019_cat', 'eyre2025_cat', 'camara2020_cat'], '밥'];
TIPS.stairs_puppy = ['계단은 안아서', '노르웨이에서 큰 개 강아지 501마리를 따라간 연구에서, 생후 3개월까지 계단을 오르내린 강아지는 고관절 이형성(엉덩이 관절이 어긋나는 병) 위험이 높았어요. 같은 시기에 부드럽고 조금 울퉁불퉁한 땅에서 목줄 없이 뛴 강아지는 위험이 낮았고요. 연구진도 3개월까지는 계단을 피하라고 권해요.', ['krontveit2012'], '바깥 구경'];
TIPS.toy_rotate = ['장난감은 바꿔 가며', '고양이에게 같은 장난감을 연달아 세 번 주자 놀이가 거의 사라졌지만, 색이 다른 장난감으로 바꾸자 처음보다 더 신나게 놀았다는 실험이 있어요. 개도 같은 장난감을 계속 주면 흥미를 잃었다가 새 장난감에는 다시 놀았고요. 장난감 몇 개를 번갈아 주세요.', ['hall2002_toy', 'pullen2012_toy'], '놀이'];
TIPS.shy_cat = ['아직 낯설어해요', '새 고양이는 처음 며칠 숨어 지내는 게 아주 흔해요. 2~3일은 조용한 방 하나에서 지내게 하고, 관심을 억지로 주지 말고 옆에 앉아 고양이가 먼저 다가오게 기다려 주세요.', ['spca_nz_cat']];
// 데려온 뒤 적응 — 첫날 한 번. 강아지는 보호소들이 쓰는 3·3·3, 고양이는 SPCA 안내. 보호소에서 왔으면 한 줄 더
const ADAPT = {
  dog: [['처음 3일 — 낯섦', '숨거나 잠이 많고, 덜 먹고 사람을 망설일 수 있어요. 조용한 자리, 일정한 밥·배변 시간이 먼저예요. 친구·가족 소개는 미뤄요.'], ['3주 — 생활 익히기', '마음이 조금 놓이면서 성격이 보이기 시작하고, 하루 흐름을 익혀요.'], ['3개월 — 집처럼', '많은 아이가 이때쯤 편해져요. 다만 아이마다 달라서 더 오래 걸리기도 해요.']],
  cat: [['처음 2~3일 — 방 하나', '조용한 방 하나에서 지내게 하고, 집의 다른 곳은 한 방씩 천천히 열어 줘요.'], ['숨는 건 흔해요', '며칠 숨어 지내도 걱정하지 마세요. 관심을 억지로 주지 말고 먼저 다가오게 기다려요.'], ['몇 주~몇 달', '완전히 자리 잡기까지 몇 주에서 몇 달이 걸릴 수 있어요.']],
};
function adaptCard() {
  if ($('#sheet-root').classList.contains('on') || document.body.classList.contains('guiding')) { setTimeout(adaptCard, 1500); return; }
  const sp = species(), shelter = P().route === 'shelter';
  const src = [sp === 'dog' ? 'hsnt_333' : 'spca_nz_cat', ...(shelter ? ['suwon_adopt'] : [])];
  const { sheet } = openSheet(`<span class="label">데려온 첫날</span><h2>${esc(fill('{name:은/는} 지금 적응하는 중이에요'))}</h2>
    <ul class="tips">${ADAPT[sp].map(([t, x]) => `<li><b>${t}</b><br>${x}</li>`).join('')}</ul>
    ${shelter ? '<p class="sub">보호소에서 온 아이는 생활환경이 크게 바뀌어요. 보호센터들도 환경 변화로 행동 문제가 생길 수 있으니 서두르지 말라고 안내해요.</p>' : ''}
    <p class="fine">이 체험에서도 ${isYear() ? '첫날은' : '처음 3일은'} 구석에서 지내고 만지면 움찔해요. ${isYear() ? '' : '3주까지는 조금 덜 돌아다녀요. '}경험칙이라 아이마다 달라요.</p>
    <button class="src-btn" data-src="${src.join(',')}">출처</button><button class="btn btn-main btn-wide" data-close>천천히 기다려 줄게요</button>`);
  sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (b) showSources(b.dataset.src.split(',')); });
}
function strokeTip(code) {
  S.tips = S.tips ?? {};
  if (S.tips[code] || !TIPS[code]) return;
  S.tips[code] = true; save();
  const [title, text, src, label = '쓰다듬기'] = TIPS[code];
  setTimeout(() => {
    if (document.body.classList.contains('storying')) { delete S.tips[code]; save(); return; }   // 11/24: 데려오는 길 스토리 위로 뜨지 않게 — 다음 기회에 다시
    if ($('#sheet-root').classList.contains('on')) return;
    const { sheet } = openSheet(`<span class="label">${label}</span><h2>${esc(title)}</h2><p>${esc(text)}</p>${src.length ? `<button class="src-btn" data-src="${src.join(',')}">출처</button>` : ''}<button class="btn btn-wide" data-close>알겠어요</button>`);
    sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (b) showSources(b.dataset.src.split(',')); });
  }, 900);
}
// 자라면 달라지는 것(1년 코스) — 줄마다 출처
const GROW = {
  teen: {
    title: '청소년이 됐어요',
    dog: [['기초 접종 마무리 — 마지막 접종은 생후 16주 이후, 6개월 무렵 한 번 더', 'wsava2024'], ['바깥 구경 대신 진짜 산책 — 다 크면 운동 {ex}', 'kennelclub'], ['이갈이 시기(영구치 생후 3~7개월) — 씹어도 되는 것을 챙겨 주세요', 'vca_teething'], ['생후 6개월 무렵부터 밥은 하루 2번', 'vca_dog_feed'], ['중성화 상담 시기 — 몸집에 따라 6개월 무렵~15개월', 'aaha_canine2019']],
    cat: [['기초 접종 마무리 — 고양이는 생후 16~20주까지 맞히고, 6개월 무렵 한 번 더', 'aafp_vax2020'], ['중성화 상담 시기 — 생후 5개월 무렵까지 권하는 수의사회가 있어요', 'aafp_peds2020'], ['생후 6개월 무렵부터 밥은 하루 2번 이상', 'vca_cat_feed']],
  },
  adult: {
    title: '어른이 됐어요',
    dog: [['혼자 두는 시간은 다 커도 4시간 이하가 권장', 'rspca_alone'], ['1살 또는 다 자랐을 때 중 늦은 쪽에 어른 사료로(큰 아이는 더 늦게)', 'vca_adultfood'], ['평균 수명 약 {life}년 — 긴 시간이 이제 시작이에요', 'banfield2023']],
    cat: [['1살 무렵(다 자랐을 때) 어른 사료로', 'vca_adultfood'], ['평균 수명 약 {life}년 — 긴 시간이 이제 시작이에요', 'banfield2023']],
  },
};
function growCard(was, stage, weeks) {
  const g = GROW[stage];
  if (!g) return;
  sfx.fanfare();
  const rows = g[species()].map(([t, src]) => [t.replace('{ex}', T().exercise ?? '').replace('{life}', String(Math.round(LIFESPAN[P().type] * 10) / 10)), src]);
  const fig = (st, cap, rot) => `<figure class="photo" style="transform:rotate(${rot}deg)"><img src="${photoOf(st, 'happy')}" alt=""><figcaption>${cap}</figcaption></figure>`;
  const { sheet } = openSheet(`<div class="grow-pics">${fig(was, was === 'baby' ? '아기 때' : '청소년 때', -3)}<span aria-hidden="true">→</span>${fig(stage, '지금', 2)}</div>
    <span class="label">${E.ageLabel(weeks)}</span><h2>${esc(fill(`{name:이/가} ${g.title}`))}</h2>
    <ul class="tips">${rows.map(([t]) => `<li>${esc(t)}</li>`).join('')}</ul>
    <button class="src-btn" data-src="${[...new Set(rows.map((r) => r[1]))].join(',')}">출처</button><button class="btn btn-main btn-wide" data-close>계속 키우기</button>`);
  sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (b) showSources(b.dataset.src.split(',')); });
}
// 30일(아기 시절) 코스를 마친 사람에게: 같은 아이·같은 생활로 1년 코스
const yearOffer = () => (isYear() ? '' : `<button class="btn btn-soft btn-wide" data-year style="margin-top:8px">같은 아이로 '첫 1년' 코스 해 보기</button><p class="fine" style="margin:6px 0 0">30일 동안 1년이 흘러요. 청소년·어른으로 자라며 이갈이·중성화·사춘기·사료 바꾸기를 겪고, 1년 양육비가 장부에 쌓여요.</p>`);
// 평생 모드 수요 측정(11/3 사용자 결정 — 출시 후 다운로드가 보이면 인앱 결제로 붙인다). 지금은 '관심 있어요'만 센다
const lifeOffer = () => {
  track('life_offer');
  const want = lsGet('kiwo:lifeWant');
  return `<section class="card life-offer"><span class="stamp">준비 중</span><h2 style="margin-top:10px">${esc(petName())}${E.josa(petName(), '과/와').slice(-1)} 평생 함께 키우기</h2>
    <p class="sub" style="margin:0">체험이 끝나도 같은 아이와 계속 살아요. 어른·노년으로 나이 들고, 해마다 생일과 계절이 돌아와요. 지금 만들지 고민 중이에요.</p>
    <button class="btn ${want ? '' : 'btn-main'} btn-wide" data-life style="margin-top:10px"${want ? ' disabled' : ''}>${want ? '관심 표시했어요 — 나오면 업데이트 소식으로 알려 드려요' : '이런 모드가 있으면 좋겠어요'}</button></section>`;
};
function wantLife(b) {
  if (lsGet('kiwo:lifeWant')) return;
  try { localStorage.setItem('kiwo:lifeWant', new Date().toISOString().slice(0, 10)); } catch { /* 저장 불가 */ }
  track('life_want');
  b.disabled = true; b.classList.remove('btn-main'); b.textContent = '관심 표시했어요 — 나오면 업데이트 소식으로 알려 드려요';
  toast('고마워요! 의견이 모이면 만들게요');
}
function confirmYear() {
  const { sheet, close } = openSheet(`<h2>첫 1년 코스를 시작할까요?</h2><p class="sub">${esc(petName())}, 생활 시간·집·예산은 그대로 두고 생후 8주부터 다시 시작해요. 지금 기록(리포트 포함)은 지워져요.</p><button class="btn btn-main btn-wide" id="do-year">1년 코스 시작</button><button class="btn btn-wide" data-close>취소</button>`);
  $('#do-year', sheet).addEventListener('click', () => {
    const p = P();
    close();
    start({ species: p.species, type: p.type, route: p.route, name: p.name, life: p.life, home: p.home, people: p.people, allergy: p.allergy, budget: p.budget, course: 'year', fast: DEV });
  });
}
let ROOM = null;
let BUSY = false;
let lastCall = 0;
const ICON = {
  bowl: '<svg viewBox="0 0 32 32"><path d="M4 15h24c0 7-5 11-12 11S4 22 4 15z"/><path d="M10 12c1-2 3-3 6-3s5 1 6 3"/></svg>',
  pad: '<svg viewBox="0 0 32 32"><rect x="5" y="7" width="22" height="18" rx="2"/><path d="M9 11h14M9 16h14M9 21h9"/></svg>',
  litter: '<svg viewBox="0 0 32 32"><path d="M4 13h24l-3 12H7z"/><path d="M8 13c2-3 5-4 8-4s6 1 8 4"/></svg>',
  leash: '<svg viewBox="0 0 32 32"><circle cx="9" cy="9" r="5"/><path d="M13 12l12 13M22 25h5v-5"/></svg>',
  ball: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="10"/><path d="M8 11c5 2 11 2 16 0M8 21c5-2 11-2 16 0"/></svg>',
  feather: '<svg viewBox="0 0 32 32"><path d="M6 26L22 10"/><path d="M22 10c4-4 6-4 6-4s0 6-5 9c-3 2-6 1-6 1s-1-3 5-6z"/></svg>',
  star: '<svg viewBox="0 0 32 32"><path d="M16 5l3 7 7 .6-5.4 4.6 1.7 7.3L16 20.8 9.7 24.5l1.7-7.3L6 12.6l7-.6z"/></svg>',
  comb: '<svg viewBox="0 0 32 32"><rect x="5" y="9" width="22" height="6" rx="2"/><path d="M8 15v8M12 15v8M16 15v8M20 15v8M24 15v8"/></svg>',
  treat: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="10"/><circle cx="12" cy="13" r="1.3"/><circle cx="19" cy="12" r="1.3"/><circle cx="17" cy="19" r="1.3"/></svg>',
  bath: '<svg viewBox="0 0 32 32"><path d="M4 16h24v3a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7z"/><path d="M8 16V8a3 3 0 0 1 6 0"/><circle cx="20" cy="10" r="1.5"/><circle cx="24" cy="7" r="1"/></svg>',
  pill: '<svg viewBox="0 0 32 32"><rect x="5" y="11" width="22" height="10" rx="5" transform="rotate(-35 16 16)"/><path d="M13 9l6 14" /></svg>',
  hand: '<svg viewBox="0 0 32 32"><path d="M10 28c-3-3-5-7-6-11-1-2 2-3 3-1l2 3V8c0-2 3-2 3 0v8h1V5c0-2 3-2 3 0v11h1V7c0-2 3-2 3 0v10h1V10c0-2 3-2 3 0v11c0 4-1 7-3 9z"/></svg>',
};
// 할 일 버튼과 지금 상태: 지금!/늦었어요/다음 시각/오늘 완료/집 비움
function actsFor(plan, key, d, nm, stage) {
  const dog = species() === 'dog';
  const list = dog
    ? [['feed', '밥 주기', 'bowl'], ['potty', '패드 갈기', 'pad'], ['walk', stage === 'baby' ? '바깥 구경' : '산책', 'leash'], ['play', '놀아 주기', 'ball'], ['train', '훈련', 'star'], ['brush', '빗질', 'comb']]
    : [['feed', '밥 주기', 'bowl'], ['litter', '화장실', 'litter'], ['play', '사냥 놀이', 'feather'], ['brush', '빗질', 'comb'], ['train', '훈련', 'star'], ['free', '장난감', 'ball']];
  return list.map(([kind, label, icon]) => {
    if (kind === 'pet') return { kind, label, icon, cls: '', sub: '몸을 문질러요' };
    if (kind === 'free') return { kind, label, icon, cls: '', sub: '언제든' };
    const ts = plan.filter((t) => t.kind === kind);
    if (!ts.length) return { kind, label, icon, cls: '', sub: '언제든' };
    const open = ts.find((t) => !statusFor(t, key, d) && E.taskPhase(t, nm) !== 'early' && !(t.away && arrangeOf(key) === 'none'));
    if (open) {
      if (open.away && !arrangeOf(key)) return { kind, label, icon, cls: 'away', sub: '집 비움', task: open };
      return { kind, label, icon, cls: 'now', sub: E.taskPhase(open, nm) === 'open' ? '지금!' : '늦었어요', task: open };
    }
    const next = ts.find((t) => !statusFor(t, key, d) && E.taskPhase(t, nm) === 'early');
    if (next) return { kind, label, icon, cls: '', sub: next.time, next };
    return { kind, label, icon, cls: 'done', sub: '오늘 완료' };
  });
}
// 손 돌봄(js/handcare.js): 이 돌봄들은 버튼 한 번이 아니라 확대 화면에서 손으로 끝까지 해야 '했어요'가 된다
const HAND = new Set(['brush', 'potty', 'litter']);
const hands = (kind) => {
  const stage = E.stageOf(ageW(dayNow()));
  track(`hand_${kind}`);
  return handCare(kind, { type: P().type, stage, cat: species() === 'cat', longHair: !!T().brushDaily });
};
// 손으로 놀아 주기(11/3 사용자 "터그놀이는 터치로, 낚싯대는 터치 좌우로 같이 놀아 주는 느낌"): 터그 로프(강아지)·깃털 낚싯대(고양이)를 샀으면
// 확대 화면에서 직접 논다. 끝까지 하면 { ok, toy, rough }, 그 장난감이 없으면 null(예전처럼 버튼 한 번 놀이)
// 11/3 사용자 "놀아 주는 것도 3D로 진짜처럼": 우리 아이 3D와 Blender 장난감으로 노는 화면(js/play3d.js — 터그 tug3d·낚싯대 wand3d)을 먼저,
// WebGL이 없거나 3D를 못 불러오면 예전 2D 손 놀이(js/handcare.js)로
const webgl3d = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };
async function handPlay() {
  const id = species() === 'dog' ? 'toy_tug' : 'toy_wand';
  if (!(S.inv?.toys ?? []).includes(id)) return null;
  let r = null;
  if (webgl3d()) {
    try {
      const m = await import('./play3d.js?v=202612031251');
      track(`play3d_${id}`);
      r = await (id === 'toy_tug' ? m.tug3d : m.wand3d)({ type: P().type, stage: E.stageOf(ageW(dayNow())) });
    } catch (e) { console.error(e); r = null; }
  }
  if (!r) r = await hands(id === 'toy_tug' ? 'tug' : 'wand');
  return { ...r, toy: C.shop.items.find((i) => i.id === id) };
}
// 세게 당기거나 '잠깐'을 무시했으면 마음이 조금 내려가고 한 번 알려 준다
function playAfter(r) {
  if (r.rough >= 2) { S.stats = E.applyFx(S.stats, { bond: -1 }); toast('너무 세게 놀아서 조금 겁먹었어요'); strokeTip('tug_rules'); }
}
// 세게 빗었으면(엉킨 털이 당겨짐) 마음이 조금 내려가고 한 번 알려 준다. 장모 고양이는 첫 빗질 뒤 엉킨 털 안내
function brushAfter(rough) {
  if (rough >= 3) { S.stats = E.applyFx(S.stats, { bond: -1 }); toast('세게 빗어서 빗질을 조금 무서워해요'); strokeTip('brush_rough'); }
  else if (P().type === 'long') strokeTip('brush_long');
}
async function doAct(kind) {
  if (BUSY || !ROOM) return;
  const key = todayKey(), d = dayNow(), nm = nowMin();
  const plan = E.dayPlan(P(), key);
  const a = actsFor(plan, key, d, nm, E.stageOf(ageW(d))).find((x) => x.kind === kind);
  if (kind === 'pet') return ROOM.nudge('아이 몸에 손을 대고 살살 문질러 보세요');
  if (kind === 'treat') return openTreats(careApi);
  if (kind === 'train') return trainAct(a);
  if (kind === 'bath' || kind === 'meds') return careAct(kind);
  if (kind === 'walk' && a?.cls === 'now' && S.wearing.neck !== 'w_tag') toast('인식표 없이 외출하면 과태료 대상이에요 — 펫샵 옷·액세서리에서 달아 주세요');
  if (kind === 'feed' && a?.cls === 'now' && !K.ensureFood(S.inv)) { ROOM.nudge('사료가 없어요 — 펫샵에서 사 와요'); return setTimeout(() => openShop(careApi, 'food'), 900); }
  if (kind === 'potty' && a?.cls === 'now' && S.inv.pads <= 0) { ROOM.nudge('새 패드가 없어요 — 펫샵에서 사 와요'); return setTimeout(() => openShop(careApi, 'hygiene'), 900); }
  if (kind === 'litter' && a?.cls === 'now' && S.inv.litter <= 0) { ROOM.nudge('모래가 없어요 — 펫샵에서 사 와요'); return setTimeout(() => openShop(careApi, 'hygiene'), 900); }
  if (nm >= toMin(P().life.sleep) || nm < toMin(P().life.wake)) return ROOM.nudge('지금은 잘 시간이에요');
  if (a?.task && a.cls === 'now') {
    BUSY = true;
    const status = E.judge(a.task, nm);   // 손 돌봄을 시작한 시각으로 판정
    if (HAND.has(kind)) {
      const r = await hands(kind);
      if (!r.ok) { BUSY = false; return; }
      if (kind === 'brush') brushAfter(r.rough);
      if (kind === 'litter') strokeTip('litter_daily');
    }
    if (kind === 'play') {
      const r = await handPlay();
      if (r && !r.ok) { BUSY = false; return; }
      if (r) { S.stats = E.applyFx(S.stats, { habit: 1 }); playAfter(r); }
    }
    S.results[a.task.id] = { status, at: nm };
    S.lastDone = now().getTime();
    await save();
    track('task_done');
    await ROOM.play(kind);
    BUSY = false;
    toast(status === 'done' ? `${a.task.label} — 제때 했어요` : `${a.task.label} — 늦었지만 챙겼어요`);
    if (kind === 'feed' && species() === 'cat') strokeTip('feed_cat');
    if (kind === 'walk' && species() === 'dog' && ageW(d) < 16) strokeTip('stairs_puppy');
    return today();
  }
  if (a?.cls === 'away') return ROOM.nudge('지금은 집에 없어요 — 아래에서 낮 돌봄을 정해요');
  // 요청이 없을 때 자유롭게 놀아 주기: 하루 3번까지 마음 +1
  if (kind === 'play' || kind === 'free') {
    const n = S.freePlay[key] || 0;
    if (n >= 3) return ROOM.nudge('오늘은 충분히 놀았어요. 쉬는 것도 중요해요');
    BUSY = true;
    // 펫샵에서 산 장난감이 있으면 그걸로 — 심심함(습관)도 덜어 준다(11/3 사용자 "장난감도 실제 상품으로")
    // 같은 장난감을 같은 날 세 번째로 쓰면 시큰둥 — 마음 보너스 없음. 다른 장난감이 있으면 그걸로 바꿔 논다(11/11 공부 반영, Hall 2002·Pullen 2012)
    const toys = (S.inv?.toys ?? []).map((id) => C.shop.items.find((i) => i.id === id)).filter(Boolean);
    const tu = S.toyUse?.key === key ? S.toyUse : { key, id: null, n: 0 };
    const tired = (id) => tu.id === id && tu.n >= 2;
    const handId = species() === 'dog' ? 'toy_tug' : 'toy_wand';
    const fresh = toys.filter((t) => !tired(t.id) && t.id !== handId);
    const hp = kind === 'play' && !(tired(handId) && fresh.length) ? await handPlay() : null;   // 터그·낚싯대가 있으면 손으로
    if (hp && !hp.ok) { BUSY = false; return; }
    S.freePlay[key] = n + 1;
    const toy = hp?.toy ?? (fresh[0] ?? (toys.length ? toys[n % toys.length] : null));
    const bored = !!toy && tired(toy.id);
    if (toy) S.toyUse = { key, id: toy.id, n: tu.id === toy.id ? tu.n + 1 : 1 };
    const bond = bored ? 0 : hp ? 2 : 1;
    S.stats = E.applyFx(S.stats, toy ? { bond, habit: 1 } : { bond: 1 });
    if (hp) playAfter(hp);
    if (toy) toast(bored ? `${toy.emoji} 같은 장난감만 해서 시큰둥해요 — 습관 +1 · 다른 장난감이 있으면 바꿔 줘요` : `${toy.emoji} ${E.josa(toy.name.split('(')[0].trim(), '으로/로')} 놀아 줬어요 — 마음 +${bond} · 습관 +1`);
    if (bored || (toy && tu.id && tu.id !== toy.id && tired(tu.id))) strokeTip('toy_rotate');
    S.lastDone = now().getTime();
    await save();
    await ROOM.play('play');
    BUSY = false;
    return today();
  }
  // 빗질 요청이 없는 날(주 1회 빗질 성향)도 하루 한 번은 손으로 빗어 줄 수 있다: 마음 +1
  if (kind === 'brush' && a?.cls === '' && !a.next) {
    S.brushed ??= {};
    if (S.brushed[key]) return ROOM.nudge('오늘은 이미 빗어 줬어요');
    BUSY = true;
    const r = await hands('brush');
    BUSY = false;
    if (!r.ok) return;
    S.brushed[key] = true;
    S.stats = E.applyFx(S.stats, { bond: 1 });
    brushAfter(r.rough);
    S.lastDone = now().getTime();
    await save();
    return today();
  }
  if (a?.next) {
    const tip = kind === 'feed' ? ' 밥은 정해진 시간에 정해진 양을 주는 게 좋아요.' : '';
    return ROOM.nudge(`다음 ${a.next.label}은 ${a.next.time}예요.${tip}`);
  }
  return ROOM.nudge(`오늘 ${a?.label ?? ''}은 다 했어요`);
}
// 약욕(개, 주 2회)·먹는 약(고양이, 하루 1번) — 병원에서 처방받았을 때만
async function careAct(kind) {
  const d = dayNow();
  const sk = S.skin;
  if (kind === 'bath') {
    if (S.inv.medshampoo <= 0) return ROOM.nudge('약용 샴푸를 다 썼어요 — 병원에서 다시 처방받아요');
    if (sk.baths.includes(d)) return ROOM.nudge('오늘은 이미 씻겼어요. 너무 자주 씻기면 피부가 마를 수 있어요');
    if (BUSY) return;
    BUSY = true;
    const r = await hands('bath');
    BUSY = false;
    if (!r.ok) return;
    S.inv.medshampoo--; sk.baths.push(d);
  } else {
    if (S.inv.meds <= 0) return ROOM.nudge('약을 다 먹였어요');
    if (sk.med.includes(d)) return ROOM.nudge('오늘 약은 이미 먹였어요');
    S.inv.meds--; sk.med.push(d);
  }
  if (S.inv.medshampoo <= 0 && S.inv.meds <= 0) sk.rx = sk.state === 'infected';
  BUSY = true;
  await save();
  track(kind);
  await ROOM.play(kind);
  BUSY = false;
  today();
}
function openNote(i) {
  const nt = S.careNotes[i];
  if (!nt) return;
  nt.read = true; save();
  const [tag, title, text] = NOTE[nt.code];
  const body = nt.code === 'found' ? `예전 사료를 다시 먹였더니 가려움이 돌아왔어요 → <b>${K.PROTEIN[S.skin.found]}</b> 알레르기로 확인됐어요. 앞으로 ${K.PROTEIN[S.skin.found]}이(가) 없는 사료·간식을 골라요. 펫샵에서 피해야 할 상품에 표시가 붙어요.` : esc(text);
  const { sheet, close } = openSheet(`<span class="pill vet">${tag}</span><h2>${esc(fill(title))}</h2><p>${body}</p>
    <div class="chips">${tag === '살림' ? '<button class="chip" data-go="shop">펫샵 가기</button>' : '<button class="chip" data-go="vet">병원 가기</button>'}</div>
    <button class="btn btn-wide" data-close>확인</button>`, { onClose: () => route() });
  sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b) return; close(); if (b.dataset.go === 'shop') openShop(careApi, 'food'); else openVet(careApi); });
}
function taskRow(t, key, d, nm) {
  const st = statusFor(t, key, d);
  const phase = E.taskPhase(t, nm);
  let right;
  if (st?.status === 'skip') right = '<span class="st skip">시작 전</span>';
  else if (st?.status === 'done') right = `<span class="st done">${st.how ? { self: '내가 들름', helper: '부탁함', sitter: '펫시터' }[st.how] : '제때 ✓'}</span>`;
  else if (st?.status === 'late') right = '<span class="st late">늦음</span>';
  else if (st?.status === 'missed') right = '<span class="st missed">놓침</span>';
  else if (t.away && arrangeOf(key) === 'none') right = '<span class="st missed">못 챙김</span>';
  else if (phase === 'early') right = '<span class="st wait">예정</span>';
  else if (t.away && !arrangeOf(key)) right = phase === 'open' ? '<span class="st late">집 비움</span>' : '<span class="st missed">놓침</span>';
  else right = `<button class="btn btn-sm ${phase === 'open' ? 'btn-main' : 'btn-soft'}" data-task="${t.id}">${phase === 'open' ? '했어요' : '늦게라도 했어요'}</button>`;
  const sub = t.away ? '집 비운 시간' : `${t.minutes}분 정도`;
  return `<li class="task${phase === 'open' && !st ? ' open' : ''}"><time>${t.time}</time><span><span class="t-label">${esc(t.label)}</span><span class="t-sub">${sub}</span></span>${right}</li>`;
}
async function markTask(id) {
  const t = E.dayPlan(P(), todayKey()).find((x) => x.id === id);
  const status = E.judge(t, nowMin());
  S.results[t.id] = { status, at: nowMin() };
  S.lastDone = now().getTime();
  await save();
  track('task_done');
  toast(status === 'done' ? `${t.label} — 제때 했어요` : `${t.label} — 늦었지만 챙겼어요`);
}
async function setArrange(v) {
  const key = todayKey();
  const prev = S.arrange[key];
  const sit = C.costs.care.sitter_hour.amount;
  // 펫시터 요금도 미니게임으로 번 돈으로(외상 안 됨, 11/3 사용자)
  if (v === 'sitter' && prev !== 'sitter' && !M.spend(S, sit, '낮 돌봄 — 방문 펫시터 1시간', { day: dayNow() })) { toast(`펫시터 요금이 ${won(sit - Math.max(0, S.cash))} 모자라요 — 미니게임으로 ${M.hoursOf(sit - Math.max(0, S.cash))}시간 더 일해야 해요`); return false; }
  if (prev === 'sitter' && v !== 'sitter') { S.ledger = S.ledger.filter((l) => !(l.day === dayNow() && l.tag === 'sitter-day')); M.refund(S, sit, '낮 돌봄 — 방문 펫시터 1시간', { day: dayNow() }); }
  if (v === 'sitter' && prev !== 'sitter') S.ledger.push({ day: dayNow(), label: '낮 돌봄 — 방문 펫시터 1시간', amount: C.costs.care.sitter_hour.amount, src: C.costs.care.sitter_hour.src, tag: 'sitter-day' });
  S.arrange[key] = v;
  await save();
}
async function onTodayClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.src) return showSources(b.dataset.src.split(','));
  if (b.dataset.act) return doAct(b.dataset.act);
  if (b.dataset.ev) return openEvent(b.dataset.ev);
  if (b.dataset.mo) return openMoment(b.dataset.mo);
  if (b.dataset.dev) return devAction(b.dataset.dev);
  if (b.dataset.hud) return hudAction(b.dataset.hud);
  if (b.dataset.note) return openNote(Number(b.dataset.note));
}

// ---------- 게임 화면 구석 버튼 ----------
async function goLandscape() {
  try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* 전체 화면 불가 */ }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* iOS 등 방향 고정 불가 */ }
}
function hudAction(k) {
  if (k === 'land') { lsSet('kiwo:portrait', null); return goLandscape(); }
  if (k === 'portrait') { lsSet('kiwo:portrait', '1'); $('#rotate-hint')?.classList.add('dismissed'); return; }
  if (k === 'menu') return openMenu();
  if (k === 'away') return openAway();
  if (k === 'plan') return openPlan();
  if (k === 'papers') return openPapers();
  if (k === 'life') return openLife();
  if (k === 'games') return openMiniGames();
  if (k === 'wallet') return openWallet();
  if (k === 'shop') return openShop(careApi);
  if (k === 'vet') return openVet(careApi);
}
function openMiniGames() {
  const name = `${P().type}_${E.stageOf(ageW(dayNow()))}`;
  const pet = clipInfo(name, 'walk') ?? { src: `art/sprite/${name}_idle.webp`, ratio: 1 };
  track('games_open');
  openGames({
    species: species(), type: P().type, stage: E.stageOf(ageW(dayNow())), petName: petName(), pet, cash: S.cash, hours: S.work[todayKey()] || 0, best: { ...S.best },
    // 한 판 = 1시간 근무: 시급 + 점수 성과급(게임별 최고 보상 기준 0~1), 하루 시간 제한 없음(11/3 사용자)
    onReward: (game, score) => {
      const perf = GAMES[game].perf(score);
      const r = M.work(S, { day: dayNow(), key: todayKey(), game, score, perf });
      S.best[game] = Math.max(S.best[game] || 0, score);
      sfx.coin();
      save();
      track('game_end');
      // 시급 기준(money.js FULL_AT 0.4)을 조정하려고 게임별 점수 구간만 센다 — 0점·시급 일부(<0.4)·시급 다(0.4~0.7)·잘함(0.7~)
      track(`perf_${game}_${perf <= 0 ? 'zero' : perf < M.FULL_AT ? 'lo' : perf < 0.7 ? 'mid' : 'hi'}`);
      return r;
    },
    onClose: () => route(),
  });
}
function openWallet() {
  const hours = S.work[todayKey()] || 0;
  const todayPay = S.workLog.filter((l) => l.day === dayNow()).reduce((t, l) => t + l.pay, 0);
  const rows = [...S.workLog.slice(-5).map((l, i) => ({ day: l.day, o: i, label: `${titleOf(l.game, species())} 1시간`, sub: `시급 ${won(l.base)}${l.bonus ? ` + 성과급 ${won(l.bonus)}` : ''}`, won: l.pay })),
    ...S.spendLog.slice(-5).map((l, i) => ({ day: l.day, o: i + 0.5, label: l.label, sub: l.debt ? `외상 ${won(l.debt)}` : '', won: -l.won }))].sort((x, y) => x.day - y.day || x.o - y.o).slice(-8).reverse();
  const { sheet, close } = openSheet(`<h2>지갑 <span class="${S.cash < 0 ? 'bad' : ''}">${S.cash < 0 ? `빚 ${won(-S.cash)}` : won(S.cash)}</span></h2>
    <p class="sub">미니게임 한 판은 <b>1시간 일한 것</b>으로 쳐요. 시급은 2027년 최저임금 <b>${won(M.WAGE)}</b>, 잘하면 성과급이 최대 50% 더 붙어요 <button class="src-btn" data-src="${M.WAGE_SRC.join(',')}">출처</button>. 사료·간식·병원비는 전부 이 돈으로 내요. 병원비만 모자라면 외상으로 달아 두고, 다음에 번 돈에서 먼저 갚아져요.</p>
    <p class="mood">오늘 ${hours}시간 일해서 ${won(todayPay)} 벌었어요</p>
    ${rows.length ? `<ul class="timeline">${rows.map((l) => `<li class="task"><time>${l.day}일째</time><span><span class="t-label">${esc(l.label)}</span><span class="t-sub">${l.sub}</span></span><span class="st ${l.won >= 0 ? 'done' : 'missed'}">${l.won >= 0 ? '+' : '−'}${won(Math.abs(l.won))}</span></li>`).join('')}</ul>` : '<p class="fine">아직 번 돈이 없어요. 미니게임으로 일해 보세요.</p>'}
    <button class="btn btn-main btn-wide" id="w-play">일하러 가기(미니게임)</button><button class="btn btn-wide" data-close>닫기</button>`);
  sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (b) showSources(b.dataset.src.split(',')); });
  $('#w-play', sheet).addEventListener('click', () => { close(); openMiniGames(); });
}
function openMenu() {
  const { sheet, close } = openSheet(`<h2>메뉴</h2>
    <div class="menu-grid"><a class="btn" href="#/book" data-close>수첩·가계부</a><a class="btn" href="#/learn" data-close>배움</a><a class="btn" href="#/report" data-close>리포트</a><button class="btn" id="m-full">전체 화면</button><button class="btn" id="m-guide">길잡이 다시 보기</button></div>
    <button class="btn btn-soft btn-wide" id="m-settings">설정</button><button class="btn btn-wide" data-close>닫기</button>`);
  $('#m-full', sheet).addEventListener('click', () => { close(); goLandscape(); });
  $('#m-guide', sheet).addEventListener('click', () => { close(); setTimeout(() => startGuide(true), 250); });
  $('#m-settings', sheet).addEventListener('click', () => { close(); openSettings(); });
}
function openAway() {
  const key = todayKey(), d = dayNow(), nm = nowMin();
  const plan = E.dayPlan(P(), key);
  const awayTasks = plan.filter((t) => t.away && statusFor(t, key, d)?.status !== 'skip');
  if (!awayTasks.length) return;
  const spans = E.awaySpans(P(), key);
  const arr = arrangeOf(key);
  const canArrange = nm < Math.min(...awayTasks.map((t) => toMin(t.time))) + E.WINDOW;
  const helperOK = P().people.helper || P().people.live === 'family';
  const { sheet, close } = openSheet(`<h2>${toHM(spans[0][0])}~${toHM(spans[0][1])} 집을 비워요</h2>
    <p class="sub">그사이 ${awayTasks.map((t) => t.label).join('·')}${E.josa(awayTasks.at(-1).label, '이/가').slice(-1)} 있어요. 누가 챙길까요?</p>
    <div class="chips">${[['self', '내가 점심에 들른다'], ...(helperOK ? [['helper', '가족·지인에게 부탁']] : []), ['sitter', `펫시터 1시간 ${won(C.costs.care.sitter_hour.amount)}`], ['none', '못 챙긴다']].map(([v, l]) => `<button class="chip${arr === v ? ' on' : ''}" data-arr="${v}" ${canArrange ? '' : 'disabled'}>${l}</button>`).join('')}</div>
    <p class="fine" style="margin:8px 0 0">'내가 들른다'는 실제로 가능할 때만 골라 주세요.${canArrange ? '' : ' 이미 집을 비운 시간이라 바꿀 수 없어요.'} <button class="src-btn" data-src="dogmate_price">요금 출처</button></p>
    <button class="btn btn-wide" data-close>닫기</button>`, { onClose: () => route() });
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.src) return showSources(b.dataset.src.split(','));
    if (!b?.dataset.arr) return;
    if (await setArrange(b.dataset.arr) === false) return;
    close();
  });
}
function openPlan() {
  const key = todayKey(), d = dayNow(), nm = nowMin();
  const plan = E.dayPlan(P(), key);
  const weeks = ageW(d);
  const arr = arrangeOf(key);
  const stretch = aloneFor(key, d, !!arr && arr !== 'none');
  const limit = E.aloneLimit(species(), weeks);
  const { sheet, close } = openSheet(`<h2>오늘 일정</h2>
    <ul class="timeline">${plan.map((t) => taskRow(t, key, d, nm)).join('')}</ul>
    <p class="fine" style="margin:8px 0 0">요청 시각부터 ${E.WINDOW}분 안에 하면 '제때', 지나면 '늦음', 그날 안에 못 하면 '놓침'이에요. 앱 버전에선 이 시각에 알림이 와요.</p>
    <div class="card"><h2>오늘 혼자 있는 시간</h2>
      <div class="alone"><div class="alone-bar">${stretch ? `<i class="${limit && stretch > limit ? 'over' : ''}" style="width:${Math.min(100, (stretch / 720) * 100)}%"></i>` : ''}${limit ? `<b style="left:${(limit / 720) * 100}%"></b>` : ''}</div><b>${stretch ? `${Math.floor(stretch / 60)}시간 ${stretch % 60 ? `${stretch % 60}분` : ''}` : '없음'}</b></div>
      <p class="fine" style="margin:6px 0 0">${limit ? `세로선 = 지금 월령의 권장 한계 약 ${Math.round(limit / 60 * 10) / 10}시간 (아기는 '월령 1개월당 1시간', 성견도 4시간 이하)` : '고양이는 혼자 두는 시간의 공식 기준을 찾지 못했어요 — 길수록 놀이·교감이 더 필요해요.'} <button class="src-btn" data-src="hw_potty,rspca_alone">출처</button></p></div>
    <p class="fine">${species() === 'dog' ? '강아지' : '고양이'} 몸에 손가락(마우스)을 대고 문지르면 쓰다듬어 줄 수 있어요.</p>
    <button class="btn btn-wide" data-close>닫기</button>`, { onClose: () => route() });
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.src) return showSources(b.dataset.src.split(','));
    if (!b?.dataset.task) return;
    await markTask(b.dataset.task);
    close();
  });
}

// ---------- 사건 ----------
function openEvent(id) {
  const p = S.pending.find((x) => x.id === id);
  const e = eventById(id);
  if (!p || !e) return;
  sfx.ding();
  const n = p.day;
  const ctx = { w: E.weightClass(P().type, ageW(n)), species: species() };
  const evState = { vet: 'sick', food: 'hungry', behavior: 'oops', life: 'idle', law: 'idle' }[e.kind];
  const { sheet, close } = openSheet(`<figure class="photo ev-photo"><img src="${photoOf(E.stageOf(ageW(n)), evState)}" alt=""></figure><span class="pill ${e.kind}">${{ vet: '병원', food: '음식', behavior: '행동', life: '생활', law: '법·의무' }[e.kind]}</span>
    <h2>${esc(fill(e.title))}</h2><p>${esc(fill(e.text))}</p>
    <div id="ev-choices">${e.choices.map((c, i) => `<button class="choice" data-ci="${i}">${esc(fill(c.label))}</button>`).join('')}</div>
    <div id="ev-after"></div>
    ${e.vet ? '<p class="disclaimer">수의학적 진단이 아니에요. 실제로 이상 증상이 보이면 바로 동물병원에 문의하세요.</p>' : ''}`, { onClose: () => route() });
  sheet.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    if (b.dataset.lesson) { close(); return openLesson(b.dataset.lesson); }
    if (b.dataset.food) { close(); return openFood(b.dataset.food); }
    if (b.dataset.ci == null) return;
    const c = e.choices[Number(b.dataset.ci)];
    const items = c.cost.map((it) => E.resolveCost(C.costs, it, ctx));
    const vetOf = (raw) => typeof raw === 'string' && /^(vet|illness)/.test(raw);
    const payOf = (ch) => ch.cost.map((raw) => ({ raw, it: E.resolveCost(C.costs, raw, ctx) })).filter(({ raw }) => !(typeof raw === 'string' && raw.startsWith('monthly.')));
    const needCash = (ch) => payOf(ch).filter(({ raw }) => !vetOf(raw)).reduce((t, { it }) => t + it.amount, 0);
    const allBlocked = e.choices.every((ch) => needCash(ch) > Math.max(0, S.cash));   // 고를 수 있는 게 없으면(벌금 등) 외상으로
    if (needCash(c) > Math.max(0, S.cash) && !allBlocked) { const short = needCash(c) - Math.max(0, S.cash); toast(`${won(short)} 모자라요 — 다른 선택을 하거나 미니게임으로 ${M.hoursOf(short)}시간 더 일해 오세요`); return; }
    for (const { raw, it } of payOf(c)) M.spend(S, it.amount, `${fill(e.title)} — ${it.label}`, { day: dayNow(), debt: vetOf(raw) || allBlocked });
    for (const it of items) S.ledger.push({ day: dayNow(), label: `${fill(e.title)} — ${it.label}`, amount: it.amount, src: it.src });
    S.stats = E.applyFx(S.stats, c.fx);
    S.answers.push({ id: e.id, day: dayNow(), choice: Number(b.dataset.ci), score: c.score, kind: e.kind });
    S.pending = S.pending.filter((x) => x.id !== id);
    if (c.next) S.chains.push({ id: c.next.id, day: Math.min(COURSE_DAYS, n + E.afterDays(c.next.after, course())) });
    await save();
    track('event_answer');
    const sum = items.reduce((s, it) => s + it.amount, 0);
    $('#ev-choices', sheet).innerHTML = `<button class="choice" disabled style="border-color:var(--ink)">${esc(fill(c.label))}</button>`;
    $('#ev-after', sheet).innerHTML = `<div class="reply ${c.score > 0 ? 'good' : c.score < 0 ? 'bad' : ''}">
        <b>${c.score > 0 ? '좋은 선택이에요' : c.score < 0 ? '실제라면 위험할 수 있어요' : '이렇게 됐어요'}</b><p style="margin:4px 0 0">${esc(fill(c.reply))}</p>
        ${items.length ? `<p class="cost">장부 +${won(sum)} · 지갑 ${S.cash < 0 ? `빚 ${won(-S.cash)}` : won(S.cash)} <span class="fine">(${items.map((it) => `${esc(it.label)} ${won(it.amount)}`).join(' · ')})</span></p>` : ''}
      </div>
      <div class="chips" style="margin-top:10px">${e.lesson ? `<button class="chip" data-lesson="${e.lesson}">레슨: ${esc(lessonById(e.lesson).title)}</button>` : ''}${e.food ? `<button class="chip" data-food="${e.food}">음식 카드 보기</button>` : ''}<button class="chip" data-src="${e.src.join(',')}">출처 보기</button></div>
      <button class="btn btn-main btn-wide" data-close>확인</button>`;
  });
}

// ---------- 지금 일어나는 일(js/fun.js · content/moments.json) ----------
// 방을 보고 있으면: 길잡이가 끝나고 20초 뒤 첫 번째, 그다음 4분마다(하루 4번까지). 답하기 전엔 다음 일이 안 생긴다
let momentTimer = null;
let momentNextAt = 0;
function scheduleMoment(sleepNow) {
  clearTimeout(momentTimer);
  if (sleepNow || !S.guided || S.moment || dayNow() > COURSE_DAYS) return;
  if (((S.moCount ??= {})[todayKey()] || 0) >= F.MOMENT_DAY_CAP) return;
  if (!momentNextAt) momentNextAt = Date.now() + (S.moLog?.length ? F.MOMENT_GAP_MS / 2 : F.MOMENT_FIRST_MS);
  momentTimer = setTimeout(fireMoment, Math.max(1000, momentNextAt - Date.now()));
}
function fireMoment() {
  if (!P() || S.moment || document.body.dataset.route !== 'today') return;
  // 창·손 돌봄·게임·길잡이가 열려 있으면 조금 뒤에
  if ($('#sheet-root').classList.contains('on') || ['playing', 'guiding', 'handcare', 'storying'].some((k) => document.body.classList.contains(k)) || BUSY) { momentTimer = setTimeout(fireMoment, 5000); return; }
  const key = todayKey();
  S.moCount ??= {};
  const n = S.moCount[key] || 0;
  const log = S.moLog ?? [];
  const m = F.pickMoment(C.moments.items, { species: species(), stage: E.stageOf(ageW(dayNow())), persona: persona(), seed: P().seed, key, n,
    recent: log.map((x) => x.id), todaySeen: log.filter((x) => x.key === key).map((x) => x.id) });
  if (!m) return;
  S.moment = { id: m.id, at: Date.now() };
  S.moCount[key] = n + 1;
  momentNextAt = Date.now() + F.MOMENT_GAP_MS;
  save();
  track('moment');
  sfx.ding();
  today();
  ROOM?.nudge(`❗ ${fill(m.title)}`);
}
function openMoment(id) {
  const m = momentById(id);
  if (!m || S.moment?.id !== id) return;
  const stage = E.stageOf(ageW(dayNow()));
  const { sheet } = openSheet(`<figure class="photo ev-photo"><img src="${photoOf(stage, m.state)}" alt=""></figure><span class="pill now">지금</span>
    <h2>${esc(fill(m.title))}</h2><p>${esc(fill(m.text))}</p>
    <div id="mo-choices">${m.choices.map((c, i) => `<button class="choice" data-ci="${i}">${esc(fill(c.label))}</button>`).join('')}</div><div id="mo-after"></div>`, { onClose: () => route() });
  sheet.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    if (b.dataset.ci == null || !S.moment) return;
    const c = m.choices[Number(b.dataset.ci)];
    S.stats = E.applyFx(S.stats, c.fx || {});
    (S.moLog ??= []).push({ id, key: todayKey(), day: dayNow(), good: c.good });
    S.moment = null;
    const reveal = !S.personaSeen;
    S.personaSeen = true;
    if (c.good > 0) S.lastDone = now().getTime();
    await save();
    c.good > 0 ? sfx.coin() : sfx.pop();
    const fx = Object.entries(c.fx || {}).filter(([, v]) => v).map(([k, v]) => `${{ health: '건강', bond: '마음', habit: '습관' }[k]} ${v > 0 ? '+' : ''}${v}`).join(' · ');
    const P_ = F.PERSONAS[persona()];
    $('#mo-choices', sheet).innerHTML = `<button class="choice" disabled style="border-color:var(--ink)">${esc(fill(c.label))}</button>`;
    $('#mo-after', sheet).innerHTML = `<div class="reply ${c.good > 0 ? 'good' : c.good < 0 ? 'bad' : ''}">
        <b>${c.good > 0 ? '좋은 대응이에요' : c.good < 0 ? '실제라면 피하는 게 좋아요' : '이렇게 됐어요'}</b><p style="margin:4px 0 0">${esc(fill(F.replyOf(c, persona())))}</p>${fx ? `<p class="cost">${fx}</p>` : ''}</div>
      ${c.src?.length ? `<div class="chips" style="margin-top:8px"><button class="chip" data-src="${c.src.join(',')}">출처 보기</button></div>` : ''}
      ${reveal ? `<div class="persona-card"><span class="label">지내 보니 알게 됐어요</span><h2>${esc(fill(`{name:은/는} ${E.josa(personaName(), '이에요/예요')}!`))}</h2><p class="sub" style="margin:0 0 6px">${esc(P_.line[species()])}</p><ul class="tips">${P_.traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><p class="fine" style="margin:0">성격은 아이마다 다르고 자라면서 달라지기도 해요. 앞으로 일어나는 일과 반응, 훈련 속도가 성격에 따라 달라져요.</p></div>` : ''}
      <button class="btn btn-main btn-wide" data-close>확인</button>`;
    if (reveal) sfx.fanfare();
  });
}

// ---------- 훈련(js/train.js) ----------
// 강아지: 저녁 '짧은 훈련' 요청이 열려 있으면 끝까지 하면 '했어요'. 그 밖엔 언제든 — 하루 첫 훈련은 마음 +1
async function trainAct(a) {
  if (BUSY || !ROOM) return;
  const nm = nowMin();
  if (nm >= toMin(P().life.sleep) || nm < toMin(P().life.wake)) return ROOM.nudge('지금은 잘 시간이에요');
  if (a?.cls === 'away') return ROOM.nudge('지금은 집에 없어요');
  BUSY = true;
  const key = todayKey();
  const status = a?.task && a.cls === 'now' ? E.judge(a.task, nm) : null;
  track('train_go');
  const r = await training({ type: P().type, stage: E.stageOf(ageW(dayNow())), species: species(), persona: persona(), prog: S.tricks ?? {}, petName: petName() });
  S.tricks = r.prog;
  if (r.ok) {
    if (status) S.results[a.task.id] = { status, at: nm };
    S.trainDay ??= {};
    if (!S.trainDay[key]) { S.trainDay[key] = true; S.stats = E.applyFx(S.stats, { bond: 1, habit: status ? 0 : 1 }); }
    S.lastDone = now().getTime();
  }
  await save();
  BUSY = false;
  if (r.learnedNow.length) { track('trick'); toast(`새 재주: ${r.learnedNow.join('·')}!`); }
  else if (status && r.ok) toast(status === 'done' ? `${a.task.label} — 제때 했어요` : `${a.task.label} — 늦었지만 챙겼어요`);
  today();
}

// ---------- 수첩 ----------
let bookSeg = 'money';
function book() {
  setTab('book');
  const total = S.ledger.reduce((s, l) => s + l.amount, 0);
  const proj = E.monthlyProjection(P(), C.costs, { sitterPerMonth: sitterMonthly() });
  const y = C.costs.yearly[species()];
  const segs = { money: '가계부', album: '앨범', health: '건강', time: '시간' };
  let body = '';
  if (bookSeg === 'album') {
    const al = [...(S.album ?? [])].reverse();
    body = `<section class="card"><h2>${courseDone()} 앨범</h2><p class="fine" style="margin:0">하루가 끝날 때마다 한 장씩 담겨요.</p>
      ${al.length ? `<div class="album">${al.map(picHTML).join('')}</div>` : '<p class="sub">첫 하루가 지나면 사진이 생겨요.</p>'}</section>`;
  } else if (bookSeg === 'money') {
    // 지갑 요약(11/3): 미니게임으로 일한 시간·번 돈·지갑에서 나간 돈 — 아래 장부는 '실제라면 드는 돈'(평균 양육비 포함) 추정
    const hrs = S.workLog.length, earnedAll = S.workLog.reduce((t, l) => t + l.pay, 0), spentAll = S.spendLog.reduce((t, l) => t + l.won, 0);
    body = `<section class="card"><span class="label">내 지갑</span><p class="big-num${S.cash < 0 ? ' bad' : ''}" style="margin:2px 0">${S.cash < 0 ? `빚 ${won(-S.cash)}` : won(S.cash)}</p>
        <p class="fine" style="margin:0">미니게임으로 ${hrs}시간 일해 ${won(earnedAll)} 벌고, 사료·병원비 등으로 ${won(spentAll)} 썼어요(시급 ${won(M.WAGE)} 기준 ${spentAll > 0 ? M.hoursOf(spentAll) : 0}시간어치).</p></section>
      <section class="card"><span class="label">지금까지 쓴 돈(장부 — 실제라면)</span><p class="big-num" style="margin:2px 0">${won(total)}</p>
        <div class="cmp"><div><span class="fine">한 달 예상</span><b>${won(proj.total)}</b><span class="fine">양육비 ${won(proj.living)} + 병원비 월 환산 ${won(proj.vet)}${proj.care ? ` + 낮 돌봄 ${won(proj.care)}` : ''}</span></div>
        <div><span class="fine">내 예산</span><b style="color:${P().budget >= proj.total ? 'var(--forest)' : 'var(--warn)'}">${won(P().budget)}</b><span class="fine">${P().budget >= proj.total ? '감당 가능' : `한 달 ${won(proj.total - P().budget)} 부족`}</span></div></div>
        <p class="fine" style="margin:10px 0 0">1년이면 ${Math.round(y.min / 10000)}만~${Math.round(y.max / 10000)}만원 [계산]. 병원비 월 환산 = 치료비를 쓴 집의 2년 치료비 ÷ 24 [계산]. <button class="src-btn" data-src="kb2025,mafra2025,vetfee2025">출처</button></p></section>
      <section class="card"><h2>장부</h2><ul class="ledger">${[...S.ledger].reverse().map((l) => `<li><span>${l.day}일째</span><span>${esc(l.label)}</span><b>${won(l.amount)}</b></li>`).join('') || '<li><span></span><span class="sub">아직 없어요</span><b></b></li>'}</ul></section>`;
  } else if (bookSeg === 'health') {
    const vet = S.answers.filter((a) => ['vet', 'food'].includes(a.kind));
    body = `<section class="card"><h2>병원·건강 기록</h2><ul class="ledger">${vet.map((a) => { const e = eventById(a.id); return `<li><span>${a.day}일째</span><span>${esc(fill(e.title))}<br><small class="sub">${esc(fill(e.choices[a.choice].label))}</small></span><b>${a.score > 0 ? '✓' : a.score < 0 ? '!' : '·'}</b></li>`; }).join('') || '<li><span></span><span class="sub">아직 없어요</span><b></b></li>'}</ul></section>
      <section class="card"><h2>예방접종, 기준이 두 가지</h2>${lessonBody(lessonById('vaccine_two'))}</section>`;
  } else {
    const d = Math.min(dayNow(), COURSE_DAYS + 1);
    const cells = Array.from({ length: COURSE_DAYS }, (_, i) => {
      const n = i + 1;
      const c = S.closed.find((x) => x.day === n);
      let cls = '';
      if (c) { const tot = c.count.done + c.count.late + c.count.missed; const r = tot ? (c.count.done + c.count.late * 0.5) / tot : 1; cls = r >= 0.8 ? 'g' : r >= 0.5 ? 'm' : 'b'; }
      return `<span class="dcell ${cls}${n === d ? ' t' : ''}">${n}</span>`;
    }).join('');
    const plan = E.dayPlan(P(), todayKey());
    const careMin = plan.reduce((s, t) => s + t.minutes, 0);
    const avg = S.closed.length ? Math.round(S.closed.reduce((s, c) => s + c.alone, 0) / S.closed.length) : null;
    body = `<section class="card"><h2>30일 달력</h2><p class="fine" style="margin:0">초록 = 제때 80% 이상 · 연두 = 절반 이상 · 주황 = 절반 미만</p><div class="days">${cells}</div></section>
      <section class="card"><h2>하루에 드는 시간</h2><p class="big-num" style="margin:0">약 ${careMin}분</p><p class="sub" style="margin:4px 0 0">오늘 요청된 돌봄을 모두 더한 시간이에요(이동·청소 시간 제외). ${species() === 'dog' ? `다 크면 운동만 ${T().exercise}예요.` : '고양이 보호자는 실내 놀이에 하루 평균 78분을 쓴대요.'}</p>
      ${avg != null ? `<p class="sub">지난 ${S.closed.length}일 평균 최장 혼자 있는 시간: <b>${Math.floor(avg / 60)}시간 ${avg % 60}분</b></p>` : ''}<button class="src-btn" data-src="kennelclub,kb2025">출처</button></section>`;
  }
  view.innerHTML = `<div class="seg">${Object.entries(segs).map(([k, l]) => `<button class="${bookSeg === k ? 'on' : ''}" data-seg="${k}">${l}</button>`).join('')}</div>${body}`;
  view.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.seg) { bookSeg = b.dataset.seg; return book(); }
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    if (b.dataset.pic) return openPic(Number(b.dataset.pic));
  };
}
function sitterMonthly() {
  const days = S.closed.length || 1;
  const sit = S.closed.reduce((s, c) => s + c.sitter, 0);
  return Math.round((sit / days) * 30) * C.costs.care.sitter_hour.amount;
}

// ---------- 배움 ----------
let learnSeg = 'food';
let foodSp = null;
const VERDICT = { no: '주면 안 돼요', avoid: '피하세요', small: '조금·조건부', low: '위험 낮음', ok: '소량 괜찮아요' };
function learn() {
  setTab('learn');
  foodSp = foodSp ?? species();
  const segs = { food: '음식 카드', lesson: '레슨', src: '출처 전체' };
  let body = '';
  if (learnSeg === 'food') {
    const items = C.foods.items.filter((f) => f[foodSp]);
    body = `<section class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div class="chips">${['dog', 'cat'].map((sp) => `<button class="chip${foodSp === sp ? ' on' : ''}" data-fsp="${sp}">${word[sp]}</button>`).join('')}</div><button class="btn btn-sm btn-main" data-quiz>줘도 될까? 퀴즈</button></div>
      <p class="fine" style="margin:8px 0 0">${esc(C.foods.rule.text)}${foodSp === 'cat' ? ` ${esc(C.foods.cat_note)}` : ''}</p>
      <div class="food-grid">${items.map((f) => `<button class="food" data-food="${f.id}">${emojiHTML(f)}<b>${esc(f.name)}</b><span class="verdict ${f[foodSp]}">${VERDICT[f[foodSp]]}</span></button>`).join('')}</div>
      <p class="fine" style="margin-top:10px">퀴즈 기록 ${S.quiz.right}/${S.quiz.total} — 리포트 '지식'에 들어가요.</p></section>`;
  } else if (learnSeg === 'lesson') {
    const ls = C.lessons.items.filter((l) => l.species === 'both' || l.species === species());
    body = `<ul class="lesson-list">${ls.map((l) => `<li><button data-lesson="${l.id}"><b>${esc(l.title)}</b><small>${esc(l.lead)}</small></button></li>`).join('')}</ul>
      <section class="card"><h2>법정 입양 전 교육</h2><p class="sub" style="margin:0">동물사랑배움터의 반려견·반려묘 입양 전 교육(각 90분, 무료)은 이 앱과 함께 꼭 들어 보세요.</p><a class="btn btn-soft btn-wide" href="${C.sources.epis_course.url}" target="_blank" rel="noopener">동물사랑배움터 열기</a></section>`;
  } else {
    body = `<section class="card"><h2>이 앱이 쓰는 모든 출처</h2>${sourcesHTML(Object.keys(C.sources).filter((k) => !k.startsWith('_')))}</section>`;
  }
  view.innerHTML = `<div class="seg">${Object.entries(segs).map(([k, l]) => `<button class="${learnSeg === k ? 'on' : ''}" data-seg="${k}">${l}</button>`).join('')}</div>${body}`;
  view.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.seg) { learnSeg = b.dataset.seg; return learn(); }
    if (b.dataset.fsp) { foodSp = b.dataset.fsp; return learn(); }
    if (b.dataset.food) return openFood(b.dataset.food);
    if (b.dataset.lesson) return openLesson(b.dataset.lesson);
    if (b.dataset.quiz != null) return quiz();
  };
}
const emojiHTML = (f) => (f.emoji ? `<span class="em" aria-hidden="true">${f.emoji}</span>` : `<span class="em txt" aria-hidden="true">${esc(f.name[0])}</span>`);
function openFood(id) {
  const f = foodById(id);
  const row = (sp) => (f[sp] ? `<p style="margin:4px 0"><b>${word[sp]}</b> <span class="verdict ${f[sp]}">${VERDICT[f[sp]]}</span></p>` : '');
  openSheet(`<div class="center">${emojiHTML(f)}</div><h2 class="center">${esc(f.name)}</h2>${row('dog')}${row('cat')}
    ${f.why ? `<p><b>왜?</b> ${esc(f.why)}</p>` : ''}${f.symptom ? `<p><b>증상</b> ${esc(f.symptom)}</p>` : ''}${f.note ? `<p class="sub">${esc(f.note)}</p>` : ''}
    <p class="disclaimer">먹었다면 양·시간·몸무게를 메모하고 바로 동물병원에 전화하세요. 일반 정보이며 진료를 대신하지 않아요.</p>
    <button class="src-btn" data-srcf="${f.src.join(',')}">출처 보기</button><button class="btn btn-wide" data-close>닫기</button>`).sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-srcf]'); if (b) showSources(b.dataset.srcf.split(',')); });
}
function lessonBody(l) {
  return `<p style="margin:0 0 6px"><b>${esc(l.lead)}</b></p>${l.do?.length ? `<ul class="do-list">${l.do.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${l.dont?.length ? `<ul class="dont-list">${l.dont.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${l.fact ? `<p class="sub">${esc(l.fact)}</p>` : ''}<button class="src-btn" data-srcl="${l.src.join(',')}">출처 보기</button>`;
}
function openLesson(id) {
  const l = lessonById(id);
  openSheet(`<span class="label">레슨</span><h2>${esc(l.title)}</h2>${lessonBody(l)}<button class="btn btn-wide" data-close>닫기</button>`).sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-srcl]'); if (b) showSources(b.dataset.srcl.split(',')); });
}
view.addEventListener('click', (e) => { const b = e.target.closest('[data-srcl]'); if (b) showSources(b.dataset.srcl.split(',')); });
function quiz() {
  const sp = foodSp;
  const pool = C.foods.items.filter((f) => f[sp] && ['no', 'ok', 'small', 'avoid'].includes(f[sp]));
  const r = E.rng(`${Date.now()}`);
  // '안 돼요'만 눌러도 다 맞지 않게 괜찮은 음식을 2개까지 섞는다
  const mix = (a) => a.sort(() => r() - 0.5);
  const safe = mix(pool.filter((f) => ['ok', 'small'].includes(f[sp]))).slice(0, 2);
  const qs = mix([...safe, ...mix(pool.filter((f) => !safe.includes(f) && !['ok', 'small'].includes(f[sp]))).slice(0, 5 - safe.length)]);
  let i = 0, right = 0;
  const { sheet, close } = openSheet('<div id="qz"></div>', { onClose: () => learn() });
  const draw = (fb) => {
    const f = qs[i];
    $('#qz', sheet).innerHTML = i >= qs.length
      ? `<div class="quiz-q"><span class="stamp">${right} / ${qs.length}</span><p>퀴즈 기록이 리포트 '지식'에 들어가요.</p></div><button class="btn btn-main btn-wide" data-close>닫기</button>`
      : `<span class="label">${word[sp]} · ${i + 1} / ${qs.length}</span><div class="quiz-q">${emojiHTML(f)}<h2>${esc(f.name)}, 줘도 될까요?</h2></div>
        ${fb ?? `<div class="quiz-btns"><button class="btn btn-soft" data-a="yes">조금은 괜찮아요</button><button class="btn btn-warn" data-a="no">안 돼요</button></div>`}`;
  };
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a) {
      const f = qs[i];
      const safe = ['ok', 'small'].includes(f[sp]);
      const good = (b.dataset.a === 'yes') === safe;
      if (good) right++;
      S.quiz.total++; if (good) S.quiz.right++;
      await save();
      return draw(`<div class="reply ${good ? 'good' : 'bad'}"><b>${good ? '맞아요' : '아니에요'} — ${VERDICT[f[sp]]}</b><p style="margin:4px 0 0">${esc(f.why || f.note || '')} ${esc(f.symptom || '')}</p></div><button class="btn btn-main btn-wide" data-nx>다음</button>`);
    }
    if (b.dataset.nx != null) { i++; return draw(); }
  });
  draw();
}

// ---------- 리포트 ----------
const LIFESPAN = { small: 13.53, medium: 12.7, large: 11.51, short: 11.18, long: 11.18 }; // Banfield 2023 (개는 체형별, 고양이 전체)
// 입양 준비물 — 체험에서 실제로 쓴 것(먹인 사료·패드/모래)과 법·안내로 꼭 필요한 것. 값은 펫샵 표(다나와 판매가)에 있는 것만 적고 합한다.
// 제휴 링크는 앱에 넣지 않는다: '자세한 준비물 글'(content/links.json, 쇼핑 커넥트에 연동된 블로그) 안에만 — 비어 있으면 버튼을 숨긴다
function prepCard() {
  const sp = species(), dog = sp === 'dog';
  const item = (id) => C.shop.items.find((i) => i.id === id);
  const cur = item(S.inv?.cur) ?? K.itemsFor(C.shop, sp).find((i) => i.cat === 'food' && !i.rx);
  const found = S.skin?.found;
  const rows = [
    { id: 'food', name: cur.name.replace(/\s*\d+(\.\d+)?kg$/, ''), sub: found ? `체험에서 먹인 사료예요. ${K.PROTEIN[found]} 알레르기를 찾았으니 ${K.PROTEIN[found]}이(가) 없는 사료로 골라요.` : '체험에서 먹인 사료예요.', price: cur.price, unit: cur.name.match(/\d+(\.\d+)?kg$/)?.[0], src: cur.src },
    dog ? { id: 'pads', name: '배변 패드', sub: '체험에서 하루 1장씩 썼어요.', price: item('pads100').price, unit: '100매', src: item('pads100').src }
      : { id: 'litter', name: '고양이 모래', sub: '뭉친 모래는 하루 한 번 이상 떠내고, 일주일에 한 번 다 갈아요.', price: item('litter10').price, unit: '10L', src: [...item('litter10').src, 'aspca_litter'] },
    !dog && { id: 'box', name: '화장실', sub: '고양이 수보다 하나 더 두는 게 권장이에요(한 마리면 2개).', src: ['aspca_litter'] },
    { id: 'bowls', name: '밥그릇·물그릇', sub: '밥그릇과 물그릇을 따로 둬요.' },
    { id: 'carrier', name: '이동장', sub: dog ? '보호센터에 데리러 갈 때 목줄이나 이동장을 챙겨요(수원시 안내). 병원 갈 때도 써요.' : '보호센터에 데리러 갈 때 이동장을 챙겨요(수원시 안내). 병원 갈 때도 써요.', src: ['suwon_adopt'] },
    dog && { id: 'tag', name: '인식표', sub: '외출할 땐 법으로 인식표를 달아야 해요.', price: item('w_tag').price, src: item('w_tag').src },
    dog && { id: 'leash', name: '목줄 또는 가슴줄', sub: '외출할 땐 목줄·가슴줄 같은 안전조치가 법으로 정해져 있어요.', src: ['law_walk'] },
    T().brushDaily && { id: 'brush', name: '빗', sub: sp === 'cat' ? '털이 길어 매일 빗어 줘야 해요. 엉킨 털은 가위로 자르지 않아요.' : '체험에서 매일 빗었어요. 털이 잘 엉키는 아이예요.', src: sp === 'cat' ? ['vca_longhair'] : [] },
    !dog && { id: 'toy', name: '사냥 놀이 장난감', sub: '낚싯대 장난감처럼 쫓고 잡는 놀이를 매일 해 줘요.', src: ['icatcare_play'] },
  ].filter(Boolean);
  const sum = rows.reduce((s, r) => s + (r.price || 0), 0);
  const done = rows.filter((r) => S.prep?.[r.id]).length;
  const link = C.links?.prep?.[sp];
  const srcs = [...new Set(rows.flatMap((r) => r.src || []))];
  return `<section class="card prep"><h2>입양 준비물</h2><p class="sub" style="margin:0 0 6px">체험에서 쓴 것과 꼭 필요한 것만 추렸어요. 준비한 건 눌러서 체크해요 · <span class="prep-n">${done}</span>/${rows.length}</p>
    <div class="prep-list">${rows.map((r) => `<button class="prep-row${S.prep?.[r.id] ? ' on' : ''}" data-prep="${r.id}" aria-pressed="${!!S.prep?.[r.id]}"><i aria-hidden="true"></i><span><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></span>${r.price ? `<em>${won(r.price)}${r.unit ? `<small>${r.unit}</small>` : ''}</em>` : ''}</button>`).join('')}</div>
    <p class="fine" style="margin:8px 0 0">값은 2026년 판매가 예시(다나와)로, 값이 확인된 것만 합하면 약 ${won(sum)}이에요 [계산]. 같은 물건도 파는 곳마다 달라요.</p>
    <button class="src-btn" data-src="${srcs.join(',')}">출처</button>
    ${link ? `<a class="btn btn-soft btn-wide" href="${esc(link)}" target="_blank" rel="noopener" data-prep-link style="margin-top:8px">자세한 준비물 글 보기</a><p class="fine" style="margin:6px 0 0">블로그 글로 이어져요. 글 안의 상품 링크는 제휴 링크라, 그 링크로 사면 앱 만든 사람이 수수료를 받을 수 있어요. 값은 같아요.</p>` : ''}</section>`;
}
function report() {
  setTab('report');
  const d = dayNow();
  if (S.closed.length < 7) {
    view.innerHTML = `<section class="card locked"><span class="stamp warn">작성 중</span><h2 style="margin-top:14px">7일을 지내면 중간 점검을 볼 수 있어요</h2><p>지금 ${Math.min(d, COURSE_DAYS)}일째 · 마감된 날 ${S.closed.length}일</p><p class="fine">리포트는 지난날의 실제 응답·선택으로만 만들어요.</p></section>`;
    view.onclick = null;
    return;
  }
  if (!papersDone()) {
    view.innerHTML = `<section class="card locked"><span class="stamp warn">서류 필요</span><h2 style="margin-top:14px">입양 서류를 마저 써 주세요</h2><p>집·가족·알레르기·예산을 알아야 환경·돈 점수를 낼 수 있어요. 1분이면 돼요.</p><button class="btn btn-main btn-wide" data-papers>서류 쓰기</button></section>`;
    view.onclick = (e) => { if (e.target.closest('[data-papers]')) openPapers(); };
    return;
  }
  const rep = E.buildReport({ profile: P(), days: S.closed, answers: S.answers, costs: C.costs, quiz: S.quiz });
  track('report_view');
  if (S.closed.length >= COURSE_DAYS) track('finish');
  const final = S.closed.length >= COURSE_DAYS;
  const V = { ready: ['지금 준비됐어요', '', '시간·돈·환경·지식·꾸준함이 모두 기준을 넘었어요.'], conditional: ['이런 조건이면 가능해요', 'warn', '몇 가지만 준비하면 함께할 수 있어요.'], notyet: ['아직은 이르다', 'warn', '지금 입양하면 서로 힘들어질 수 있어요. 아래를 먼저 해결해 보세요.'] }[rep.verdict];
  const AX = { time: '시간', money: '돈', env: '환경', knowledge: '지식', consistency: '꾸준함' };
  const life = LIFESPAN[P().type];
  const y = C.costs.yearly[species()];
  view.innerHTML = `
    <section class="card verdict-box"><span class="label">${final ? `${courseDone()} 최종 리포트` : `중간 점검 · ${S.closed.length}일 기준`}</span><br><span class="stamp ${V[1]}" style="margin-top:10px">${V[0]}</span><h2>${esc(petName())}${E.josa(petName(), '과/와').slice(-1)} ${S.closed.length}일</h2><p class="sub" style="margin:0">${V[2]}</p>
      <button class="btn btn-main btn-wide" data-card style="margin-top:12px">결과 카드 만들기 · 공유</button></section>
    <section class="card"><h2>반려 준비도</h2><div class="axes">${Object.entries(rep.axes).map(([k, v]) => `<div class="axis"><span>${AX[k]}</span><span class="bar"><i class="${v >= 70 ? '' : v >= 50 ? 'mid' : 'low'}" style="width:${v}%"></i></span><span>${v}</span></div>`).join('')}</div>
      <p class="fine" style="margin:10px 0 0">제때 ${rep.counts.done} · 늦음 ${rep.counts.late} · 놓침 ${rep.counts.missed} · 사건 판단 ${S.answers.length}번 · 퀴즈 ${S.quiz.right}/${S.quiz.total}</p></section>
    ${S.album?.length ? `<section class="card"><h2>${courseDone()} 앨범</h2><div class="album-strip">${S.album.map(picHTML).join('')}</div><a class="btn btn-soft btn-wide" href="#/book" data-album>앨범 전체 보기</a></section>` : ''}
    ${rep.blockers.length ? `<section class="card"><h2>먼저 풀어야 할 것</h2><ul class="tips">${rep.blockers.map((b) => `<li style="border-left-color:var(--warn)">${esc(b)}</li>`).join('')}</ul></section>` : ''}
    ${rep.tips.length ? `<section class="card"><h2>이렇게 준비해 보세요</h2><ul class="tips">${rep.tips.map((t) => `<li>${esc(t.text)}</li>`).join('')}</ul></section>` : ''}
    <section class="card"><h2>앞으로의 시간</h2><div class="future"><figure class="photo" style="transform:rotate(2deg)"><img src="${photoOf('adult', 'happy')}" alt="다 자란 모습"><figcaption>다 자라면</figcaption></figure>
      <p class="sub" style="margin:0">${esc(petName())}${E.josa(petName(), '은/는').slice(-1)} 평균적으로 약 <b>${Math.round(life * 10) / 10}년</b>을 살아요. 1년 양육비 ${Math.round(y.min / 10000)}만~${Math.round(y.max / 10000)}만원이면, 평생 약 <b>${Math.round((y.min * life) / 1000000) * 100}만~${Math.round((y.max * life) / 1000000) * 100}만원</b> [계산]. 나이가 들수록 치료비가 늘어요(KB 조사 — 개 7세·고양이 6세 이후 더 크게). 나이 들면 1년에 1~2번 피·소변 검사를 권해요(AAHA).</p></div>
      <button class="src-btn" data-src="banfield2023,kb2025,mafra2025,aaha_senior2023">출처</button></section>
    ${prepCard()}
    <section class="card next-steps"><h2>실제 입양까지</h2>
      <a href="${C.sources.epis_course.url}" target="_blank" rel="noopener">1. 입양 전 교육 받기<small>동물사랑배움터 반려견·반려묘 각 90분, 무료. 보호센터에서 입양할 때 수료증을 내요.</small></a>
      <a href="https://www.animal.go.kr" target="_blank" rel="noopener">2. 기다리는 아이 찾기<small>국가동물보호정보시스템 '반려동물 입양'에서 지역 보호센터의 아이를 볼 수 있어요.</small></a>
      <div class="step">3. 보호센터 방문<small>신분증·교육 수료증·목줄이나 이동장을 챙겨요. 미성년자는 입양할 수 없고, 보호센터 입양은 파양할 수 없어요(수원시 안내).</small></div>
      <div class="step">4. 데려온 뒤<small>동물등록을 하고, 사는 곳의 입양비 지원을 확인해요. 예: 서울 금천구 2026년 마리당 최대 25만 원(진료·접종·중성화·미용, 내장형 등록 조건, 입양 1년 안 신청). 지자체마다 달라요.</small></div>
      <button class="src-btn" data-src="epis_course,suwon_adopt,geumcheon_adopt2026">출처</button>
      ${P().route !== 'shelter' ? '<p class="fine">이번엔 펫숍·브리더를 골랐지만, 보호센터에서 기다리는 아이들도 함께 살펴보세요.</p>' : ''}
      <p class="fine">이 앱은 입양을 권하거나 말리는 앱이 아니라 판단을 돕는 도구예요.</p></section>
    ${final ? `${lifeOffer()}${yearOffer()}<button class="btn btn-wide" data-restart>다른 아이로 다시 체험하기</button>` : S.farewell ? '<button class="btn btn-main btn-wide" data-restart>처음부터 다시 시작</button>' : ''}`;
  view.onclick = (e) => {
    if (e.target.closest('[data-album]')) bookSeg = 'album';
    if (e.target.closest('[data-prep-link]')) track('prep_link');
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    if (b.dataset.prep) { S.prep ??= {}; S.prep[b.dataset.prep] = !S.prep[b.dataset.prep]; b.classList.toggle('on', S.prep[b.dataset.prep]); b.setAttribute('aria-pressed', String(S.prep[b.dataset.prep])); $('.prep-n').textContent = document.querySelectorAll('.prep-row.on').length; save(); return; }
    if (b.dataset.life != null) return wantLife(b);
    if (b.dataset.year != null) return confirmYear();
    if (b.dataset.restart != null) return confirmReset();
    if (b.dataset.card != null) return openCard(rep, V[0], rep.verdict === 'ready', final);
    if (b.dataset.pic) return openPic(Number(b.dataset.pic));
  };
}

// 결과 카드: 그림을 만들어 미리 보여 주고 공유(웹은 공유 시트 또는 내려받기, 앱은 안드로이드 공유 창)
async function openCard(rep, verdict, good, final) {
  const nm = petName(), wa = E.josa(nm, '과/와').slice(-1);
  const stage = final ? (isYear() ? 'adult' : 'baby') : E.stageOf(ageW(Math.min(dayNow(), COURSE_DAYS)));
  const title = final ? `${nm}${wa} 함께한 ${courseDone()}` : `${nm}${wa} 함께한 ${S.closed.length}일 · 중간 점검`;
  const { sheet, close } = openSheet('<h2>결과 카드</h2><div class="card-prev"><span class="sub">그리는 중…</span></div><div id="card-btns"></div><p class="fine">예산·생활 시간·집 정보는 카드에 넣지 않아요.</p><button class="btn btn-wide" data-close>닫기</button>');
  const blob = await makeCard({ name: nm, typeLabel: `${word[species()]} · ${T().label}`, title, verdict, good, axes: rep.axes, photo: photoOf(stage, 'happy'), url: 'rlawnstlr001-design.github.io/kiwobwado' });
  if (!blob || !sheet.isConnected) return;
  const u = URL.createObjectURL(blob);
  $('.card-prev', sheet).innerHTML = `<img src="${u}" alt="결과 카드 미리 보기">`;
  $('#card-btns', sheet).innerHTML = '<button class="btn btn-main btn-wide" id="card-share">공유하기 · 저장</button>';
  $('#card-share', sheet).addEventListener('click', async () => {
    const r = await shareImage(blob, `kiwobwado-${Date.now()}.png`, `${nm}${wa} 함께한 ${final ? courseDone() : `${S.closed.length}일`} — 반려 준비도 "${verdict}". 입양 전에 내 생활로 먼저 키워 보기 https://rlawnstlr001-design.github.io/kiwobwado/`);
    if (r === 'shared') { toast('공유했어요'); close(); } else if (r === 'saved') toast('이미지를 저장했어요'); else if (r === 'fail') toast('공유하지 못했어요');
  });
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) URL.revokeObjectURL(u); });
}

// ---------- 이별: 돌보지 않아 건강·마음·습관이 모두 0 ----------
// 12/3 사용자 "생명을 책임지는 건 결코 쉬운 일이 아닙니다" — 아이가 없는 거실(빈 밥그릇, 창밖 옅은 무지개)과 안내 문구, 처음부터 다시 시작
function farewell() {
  setTab('farewell');
  const sr = $('#sheet-root'); if (sr.classList.contains('on')) { sr.classList.remove('on'); sr.innerHTML = ''; }   // 열려 있던 안내 창은 닫고 보여 준다
  const nm = esc(petName());
  view.innerHTML = `<section class="farewell">
    <div class="fw-room" role="img" aria-label="${nm}${E.josa(petName(), '이/가').slice(-1)} 없는 텅 빈 거실"><img src="art/room/room.webp" alt=""><i class="fw-rainbow"></i><img class="fw-bowl" src="art/prop/bowl_empty.webp" alt=""></div>
    <h2>${nm}의 자리가 비었어요</h2>
    <p class="sub">${S.farewell.day}일째, 밥·${species() === 'dog' ? '산책' : '화장실'}·놀이를 오래 챙기지 못해 건강·마음·습관이 모두 0이 됐어요.</p>
    <p class="fw-quote">생명을 책임지는 건<br>결코 쉬운 일이 아닙니다.</p>
    <p class="fine">2025년 한 해에만 보호센터에 들어온 아이가 95,685마리예요. <button class="src-btn" data-src="shelter2025">출처</button></p>
    <button class="btn btn-main btn-wide" data-restart>처음부터 다시 시작</button>
    <p class="fw-last">진짜 아이에게는 '다시'란 없습니다.</p>
    ${S.closed.length >= 7 && papersDone() ? '<a class="btn btn-wide" href="#/report">지금까지의 기록 보기</a>' : ''}</section>`;
  view.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.src) return showSources(b.dataset.src.split(','));
    if (b.dataset.restart != null) return confirmReset();
  };
}

// ---------- 설정 ----------
function confirmReset() {
  const { sheet, close } = openSheet(`<h2>처음부터 다시 할까요?</h2><p class="sub">${esc(petName())}의 기록이 모두 지워져요. 되돌릴 수 없어요.</p><button class="btn btn-warn btn-wide" id="do-reset">지우고 다시 시작</button><button class="btn btn-wide" data-close>취소</button>`);
  $('#do-reset', sheet).addEventListener('click', async () => { S = fresh(); await save(); close(); location.hash = '#/'; route(); });
}
$('#btn-settings').addEventListener('click', () => openSettings());
// 버튼 누르는 소리(작게). 방 물건·도구(자기 소리가 있다)와 미니게임 판은 뺀다
document.addEventListener('click', (e) => {
  const b = e.target.closest('button, a.btn, .tabbar a');
  if (!b || b.disabled || b.closest('.mg-body') || b.dataset.act) return;
  sfx.tap();
}, true);
function openSettings() {
  if (!P()) return;
  const { sheet } = openSheet(`<h2>설정</h2>
    <div class="card" style="margin-top:0"><p style="margin:0"><b>${esc(petName())}</b> · ${T().label} · ${E.COURSES[course()].label} · ${E.dayNo(P().startKey, todayKey()) > COURSE_DAYS ? '체험 완료' : `${dayNow()}일째`}</p>
    <p class="sub" style="margin:4px 0 0">기상 ${P().life.wake} · ${P().life.remote ? '재택' : `출근 ${P().life.leave} · 귀가 ${P().life.back}`} · 취침 ${P().life.sleep} · 예산 ${papersDone() ? won(P().budget) : '서류 작성 전'}</p><button class="btn btn-soft btn-wide" data-close data-hud-life>${lifeDone() ? '내 하루 바꾸기' : '내 하루 알려 주기'}</button>${papersDone() ? '' : '<button class="btn btn-soft btn-wide" data-close data-hud-papers>입양 서류 마저 쓰기</button>'}</div>
    <p class="sub">모든 기록은 이 기기에만 저장돼요. 펫 이름·생활 시간·예산은 서버로 보내지 않아요.</p>
    <p class="disclaimer">비용은 공식 통계·진료비 게시제 평균이며 지역·병원마다 달라요. 건강 정보는 일반 정보이며 진료를 대신하지 않아요.</p>
    <div class="card"><h2>소리</h2><p class="sub" style="margin:0">효과음(밥 먹는 소리·골골·버튼)과 배경음(방 공기·창밖 새소리)을 따로 켜고 꺼요. 이 기기에만 저장돼요.</p>
      <div class="chips" style="margin-top:8px"><button class="chip${soundOn('sfx') ? ' on' : ''}" id="s-sfx">효과음 ${soundOn('sfx') ? '켜짐' : '꺼짐'}</button><button class="chip${soundOn('amb') ? ' on' : ''}" id="s-amb">배경음 ${soundOn('amb') ? '켜짐' : '꺼짐'}</button></div></div>
    <div class="card"><h2>빠른 체험 ${DEV ? '켜짐' : '꺼짐'}</h2><p class="sub" style="margin:0">30일을 기다리지 않고 시간을 앞으로 돌려 볼 수 있어요(체험해 보는 분용). 방 화면 위쪽에 시간 이동 버튼이 생겨요.</p><button class="btn btn-soft btn-wide" id="s-fast">${DEV ? '빠른 체험 끄기' : '빠른 체험 켜기'}</button></div>
    ${isApp ? '<div class="card"><h2>돌봄 알림</h2><p class="sub" style="margin:0">밥·배변·산책 시간마다 알림이 와요. 갤럭시는 <b>알람 및 리마인더</b>를 허용해야 제시각에 와요(안 하면 몇 분 늦을 수 있어요).</p><button class="btn btn-soft btn-wide" id="s-exact">알람 및 리마인더 설정 열기</button></div>' : ''}
    <button class="btn btn-wide" id="s-reset">처음부터 다시</button><button class="btn btn-wide" data-close>닫기</button>`);
  $('#s-reset', sheet).addEventListener('click', confirmReset);
  $('[data-hud-papers]', sheet)?.addEventListener('click', () => setTimeout(openPapers, 250));
  $('[data-hud-life]', sheet)?.addEventListener('click', () => setTimeout(openLife, 250));
  $('#s-exact', sheet)?.addEventListener('click', async () => { const ok = await exactAlarm(true); toast(ok ? '정확한 알림이 켜져 있어요' : '설정에서 허용해 주세요'); });
  for (const k of ['sfx', 'amb']) $(`#s-${k}`, sheet).addEventListener('click', (e) => { const v = !soundOn(k); setSound(k, v); e.currentTarget.classList.toggle('on', v); e.currentTarget.textContent = `${k === 'sfx' ? '효과음' : '배경음'} ${v ? '켜짐' : '꺼짐'}`; if (v && k === 'sfx') sfx.tap(); });
  $('#s-fast', sheet).addEventListener('click', () => { DEV = !DEV; lsSet('kiwo:fast', DEV ? '1' : null); track(DEV ? 'fast_on' : 'fast_off'); location.reload(); });
}

// ---------- 개발용 시간 이동 (?dev) ----------
async function devAction(a) {
  if (a === 'h') S.offset += 3600000;
  if (a === 'h3') S.offset += 3 * 3600000;
  if (a === 'd') { const n = now(); const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, ...P().life.wake.split(':').map(Number)); S.offset += next - n + 60000; }
  if (a === 'all') {
    const key = todayKey(); const nm = nowMin();
    for (const t of E.dayPlan(P(), key)) if (toMin(t.time) <= nm && !statusFor(t, key, dayNow())) S.results[t.id] = { status: E.judge(t, toMin(t.time) + 5), at: toMin(t.time) + 5 };
  }
  await save();
  route();
}

// ---------- 시작 ----------
(async function init() {
  try {
    await Promise.all([loadContent(), loadAnim()]);
  } catch {
    view.innerHTML = '<section class="card locked"><h2>내용을 불러오지 못했어요</h2><p>인터넷 연결을 확인하고 다시 열어 주세요.</p></section>';
    return;
  }
  const saved = await db.get('kv', 'state').catch(() => null);
  if (saved?.profile) S = { ...fresh(), ...saved };
  M.migrate(S);
  // 11/3 소고기 키튼 사료 → 오리 키튼 사료(소고기 주재료 키튼 건사료가 시장에 없어서) — 예전 저장본의 재고·지금 사료를 옮긴다
  if (S.inv?.food?.food_beef_c != null) { S.inv.food.food_duck_c = (S.inv.food.food_duck_c || 0) + S.inv.food.food_beef_c; delete S.inv.food.food_beef_c; }
  if (S.inv?.cur === 'food_beef_c') S.inv.cur = 'food_duck_c';
  if (S.skin?.trial?.prev === 'food_beef_c') S.skin.trial.prev = 'food_duck_c';
  if (P() && !S.inv) { initCare(); save(); }
  if (P() && !S.album) { S.album = S.closed.map((c) => albumEntry(c.day, c, true)); S.albumSeen = S.lastClosed; save(); }
  db.askPersist();
  initNative({
    // 뒤로 가기: 열린 창 → 미니게임·펫샵 → 다른 화면이면 방으로, 방이면 앱 종료
    onBack: () => {
      const guide = $('.guide'); if (guide) { guide.end?.(); return true; }
      const back = $('#sheet-root .sheet-back'); if (back) { back.click(); return true; }
      const x = document.querySelector('.mg .mg-x, .mg [data-x]'); if (x) { x.click(); return true; }
      if (P() && document.body.dataset.route !== 'today' && document.body.dataset.route !== 'onboard') { location.hash = '#/'; return true; }
      return false;
    },
    onResume: () => { if (P() && !document.body.classList.contains('playing') && !document.body.classList.contains('guiding')) route(); },
  });
  if (DEV) window.__kiwo = { get S() { return S; }, get room() { return ROOM; }, save, route }; // 빠른 체험(지인 테스트·점검)용 상태 보기
  route();
  // 화면을 켜 둔 채 시간이 지나면(응답 창이 열리고 닫힘) 다시 그린다
  const quiet = () => ['playing', 'guiding', 'handcare', 'storying'].some((k) => document.body.classList.contains(k));
  setInterval(() => { if (P() && !$('#sheet-root').classList.contains('on') && !quiet() && document.body.dataset.route !== 'onboard') route(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && P() && !quiet()) route(); });
})();
