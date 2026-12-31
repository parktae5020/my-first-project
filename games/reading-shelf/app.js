const PAGES_PER_PX = 5;     // 책장 안쪽 너비 1픽셀에 들어가는 페이지 수 (400픽셀 = 2000페이지)
const COLORS = [            // [표지 색, 글자 색]
  ['#7d2f2a', '#f0cf8a'], ['#234a63', '#ecd9a8'], ['#d9a441', '#40260f'], ['#3f5f42', '#eedfae'],
  ['#e4d8bd', '#5a2f22'], ['#56395f', '#eccb95'], ['#b9572f', '#fdebc6'], ['#2b2f3a', '#dcb768'],
  ['#8fa9a3', '#1f3336'], ['#a8455a', '#fbe3c8'],
];

const $ = id => document.getElementById(id);
let books = [];

/* ---------- 층 계산 ---------- */
// 추가한 순서대로 꽂고, 자리가 모자라면 그 층을 꽉 차게 늘린 뒤 위에 새 층을 만든다.
// 결과는 아래층부터: [{ used, items: [{ book, share }] }] (share = 층에서 차지하는 비율 0~1)
function layout(list, room) {   // room = 한 층에 들어가는 페이지 수
  const floors = [];
  let floor = null;
  const add = () => floors.push(floor = { used: 0, items: [] });
  for (const book of list) {
    const size = Math.min(book.pages, room);
    if (!floor) add();
    else if (floor.used + size > room) {
      const ratio = room / floor.used;
      floor.items.forEach(i => i.share *= ratio);
      floor.used = room;
      add();
    }
    floor.items.push({ book, share: size / room });
    floor.used += size;
  }
  if (!floor) add();
  return floors;
}

/* ---------- 책장 그리기 ---------- */
const slots = new Map();      // 책 id → { el, book, urls }
const floorEls = [];          // 아래층부터
const plus = Object.assign(document.createElement('button'), { type: 'button', className: 'plus', textContent: '+' });
plus.setAttribute('aria-label', '새로 읽은 책 추가');
plus.onclick = () => openEditor(null);
const hint = Object.assign(document.createElement('p'), { className: 'hint', textContent: '첫 책을 꽂아 보세요' });

function tallness(id) {       // 책마다 키를 조금씩 다르게 (0.88~1)
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 997;
  return 0.88 + (n % 7) * 0.02;
}

function makeFace(side, book, urls) {
  const face = document.createElement('span');
  face.className = 'face ' + side;
  if (book[side]) {
    const url = URL.createObjectURL(book[side]);
    urls.push(url);
    // 옆면은 사진이 잘리지 않게 전체를 보여 주고 남는 곳은 흐린 사진으로 채운다
    for (const cls of side === 'spine' ? ['blur', 'fit'] : ['']) {
      face.append(Object.assign(new Image(), { src: url, alt: '', className: cls, draggable: false }));
    }
  } else {
    face.classList.add('auto');
    face.append(Object.assign(document.createElement('b'), { textContent: book.title }));
  }
  return face;
}

function slotFor(book) {
  let slot = slots.get(book.id);
  if (!slot) {
    const el = Object.assign(document.createElement('button'), { type: 'button', className: 'slot' });
    el.style.setProperty('--tall', tallness(book.id));
    slots.set(book.id, slot = { el, book: null, urls: [] });
    bindSlot(slot);
  }
  if (slot.book !== book) {
    slot.urls.forEach(URL.revokeObjectURL);
    slot.urls = [];
    slot.book = book;
    const [cloth, foil] = COLORS[book.color % COLORS.length];
    slot.el.style.setProperty('--cloth', cloth);
    slot.el.style.setProperty('--foil', foil);
    slot.el.setAttribute('aria-label', `${book.title}, 별점 ${book.rating.toFixed(1)}점, 독후감 보기`);
    const inner = Object.assign(document.createElement('span'), { className: 'book' });
    inner.append(makeFace('spine', book, slot.urls), Object.assign(document.createElement('span'), { className: 'top' }));
    slot.el.replaceChildren(inner);
  }
  return slot;
}

function render() {
  const width = $('floors').clientWidth || 1;
  const room = Math.max(1, width * PAGES_PER_PX);   // 화면이 넓을수록 한 층에 많이 꽂힌다
  const floors = layout(books, room);
  const ids = new Set(books.map(b => b.id));
  for (const [id, slot] of slots) if (!ids.has(id)) {
    slot.urls.forEach(URL.revokeObjectURL);
    slot.el.remove();
    slots.delete(id);
  }

  const first = !floorEls.length;
  while (floorEls.length > floors.length) floorEls.pop().remove();
  while (floorEls.length < floors.length) {
    const el = Object.assign(document.createElement('div'), { className: first ? 'floor' : 'floor rise' });
    el.append(Object.assign(document.createElement('div'), { className: 'books' }));
    $('floors').prepend(el);          // 새 층은 맨 위
    floorEls.push(el);
  }

  const height = floorEls[0].firstChild.clientHeight;
  floors.forEach((floor, i) => {
    const box = floorEls[i].firstChild;
    floor.items.forEach(({ book, share }, n) => {
      const { el } = slotFor(book);
      if (box.children[n] !== el) box.insertBefore(el, box.children[n] ?? null);
      el.style.width = share * 100 + '%';
      const w = share * width;
      el.classList.toggle('thin', w < 22);
      const name = el.querySelector('.spine b');
      if (name) {
        name.hidden = w < 13;
        const lines = w >= 60 ? 2 : 1;            // 두꺼운 책은 긴 제목을 두 줄로
        name.classList.toggle('wrap', lines > 1);
        name.style.fontSize = Math.max(10, Math.min(w * .5 / lines, 26, height * .62 * lines / book.title.length)) + 'px';
      }
    });
  });

  const last = floors.at(-1);
  const box = floorEls.at(-1).firstChild;
  box.append(plus);
  plus.style.left = last.used / room * 100 + '%';
  plus.classList.toggle('onpost', (1 - last.used / room) * width < 52);
  if (books.length) hint.remove(); else box.append(hint);
}

/* ---------- 책 꺼내기 ---------- */
const PULL_MS = 400;          // 책을 꺼내는 시간 (style.css의 .book transition과 같게)
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let reading = null;           // 펼쳐 보고 있는 책

function pull(slot) {
  if (slot.el.classList.contains('open')) return;
  slots.forEach(s => s !== slot && putBack(s));
  slot.el.classList.add('open');
  loadFonts(slot.book);       // 펼치기 전에 미리 받아 둔다
  slot.pulledAt = performance.now();
}
function putBack(slot) { slot.el.classList.remove('open'); }

function bindSlot(slot) {
  const { el } = slot;
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !reading) pull(slot); });
  el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !reading) putBack(slot); });
  el.addEventListener('click', () => {
    if (reading) return;
    pull(slot);
    reading = slot;
    // 다 꺼낸 다음 펼친다
    setTimeout(openBook, Math.max(0, PULL_MS + 50 - (performance.now() - slot.pulledAt)));
  });
}

/* ---------- 펼친 책 ---------- */
const reader = $('reader'), tome = $('tome'), coverLeaf = $('coverLeaf'), turner = $('turner');
let phase = 'closed';         // closed → opening → open ⇄ flip → closing → closed
let run = 0;                  // 닫을 때 올려서 진행 중이던 동작을 멈춘다
let size = null;              // 한 면의 크기와 위치 { two, w, h, left, top }
let pages = [];               // 면마다 { head, text }
let view = 0;                 // 지금 펼친 곳
let coverUrls = [];

const setStars = (el, rating) => el.style.setProperty('--fill', rating / 5 * 100 + '%');
const views = () => Math.ceil(pages.length / (size.two ? 2 : 1));
// 펼친 곳의 [왼쪽 면, 오른쪽 면]. 휴대폰은 오른쪽 면만 쓴다
const sides = v => size.two ? [pages[v * 2], pages[v * 2 + 1]] : [null, pages[v]];

function measure() {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const two = vw >= 760;
  let h = Math.max(260, Math.min(660, vh - 130));
  const w = Math.round(two ? Math.min(h * .72, (vw - 80) / 2) : Math.min(h * .72, vw - 44));
  if (!two) h = Math.min(h, w * 1.75);
  h = Math.round(h);
  size = { two, w, h, left: Math.round(two ? vw / 2 : (vw - w) / 2), top: Math.round((vh - h) / 2 - 8) };
  tome.style.cssText = `left:${size.left}px;top:${size.top}px;width:${w}px;height:${h}px;--bh:${h}px`;
}

function pageEl(page) {
  const el = document.createElement('div');
  el.className = 'page';
  if (!page) return el;
  const { book } = reading;
  const make = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  if (page.head) {
    const score = make('p', 'score'), stars = make('span', 'stars');
    stars.setAttribute('aria-hidden', 'true');
    setStars(stars, book.rating);
    score.append(stars, make('span', '', book.rating.toFixed(1)));
    el.append(make('h2', '', book.title), score);
    if (size.two) el.classList.add('front');
  }
  if (page.text !== null) el.append(make('div', book.review ? 'text' : 'text none', page.text));
  if (page.head) {
    const row = make('div', 'actions');
    for (const [act, label, cls] of [['delete', '삭제', 'plain danger'], ['edit', '수정', 'plain']]) {
      const b = make('button', cls, label);
      b.type = 'button';
      b.dataset.act = act;
      row.append(b);
    }
    el.append(row);
  }
  return el;
}

// 독후감을 면 크기에 맞게 나눈다
function paginate() {
  const text = reading.book.review || '아직 독후감을 쓰지 않았어요.';
  pages = size.two ? [{ head: true, text: null }] : [];
  let i = 0;
  while (i < text.length) {
    const head = !size.two && !pages.length;
    const el = pageEl({ head, text: '' });
    $('probe').replaceChildren(el);
    const box = el.querySelector('.text');
    if (head && box.clientHeight < 60) { pages.push({ head, text: '' }); continue; }
    let lo = 1, hi = Math.min(text.length - i, 3000);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      box.textContent = text.slice(i, i + mid);
      if (box.scrollHeight <= box.clientHeight) lo = mid; else hi = mid - 1;
    }
    let end = i + lo;
    if (end < text.length) {
      const word = /[A-Za-z0-9]+$/.exec(text.slice(i, end));       // 영어 단어 중간에서 끊지 않기
      if (word && word.index > 0 && /[A-Za-z0-9]/.test(text[end])) end = i + word.index;
      else if (/[\uDC00-\uDFFF]/.test(text[end]) && end - 1 > i) end--;   // 그림 문자 중간에서 끊지 않기
    }
    pages.push({ head, text: text.slice(i, end) });
    i = end;
    if (text[i] === '\n') i++;
  }
  $('probe').replaceChildren();
}

function show() {
  const [left, right] = sides(view);
  $('left').replaceChildren(pageEl(left));
  $('right').replaceChildren(pageEl(right));
  updateNav();
}
function updateNav() {
  $('nav').hidden = views() < 2;
  $('pageNo').textContent = `${view + 1} / ${views()}`;
  $('prev').disabled = view === 0;
  $('next').disabled = view === views() - 1;
}

// 움직임이 끝나면 마지막 모습을 그대로 남긴다. 도중에 닫혔으면 false
async function move(el, from, to, ms, easing = 'ease-in-out') {
  const mine = run;
  el.style.transform = to;
  if (!calm.matches) {
    try { await el.animate([{ transform: from }, { transform: to }], { duration: ms, easing }).finished; } catch { return false; }
  }
  return mine === run;
}

// 책장에서 꺼낸 자리의 모습. style.css의 .slot.open .book과 이어진다
function shelfPose(slot) {
  const r = slot.el.getBoundingClientRect();
  const s = r.height / size.h;
  tome.style.setProperty('--sw', r.width / s + 'px');
  const x = r.right - size.left, y = r.top + r.height / 2 - (size.top + size.h / 2);
  return `translate(${x}px, ${y}px) perspective(1200px) translateZ(60px) rotateX(-14deg) rotateY(90deg) scale3d(${s}, ${s}, ${s})`;
}
const flatPose = x => `translate(${x}px, 0px) perspective(1200px) translateZ(0px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
const shutPose = () => flatPose(size.two ? -size.w / 2 : 0);
const leafAt = deg => `translateZ(1px) rotateY(${deg}deg)`;
const turnAt = deg => `translateZ(.4px) rotateY(${deg}deg)`;

// 독후감에 쓰인 글자의 글꼴을 받아야 면을 정확히 나눌 수 있다
const loadFonts = book => Promise.all([
  document.fonts.load('18px "Gowun Batang"', book.review || '가'),
  document.fonts.load('700 28px "Gowun Batang"', book.title),
]).catch(() => {});
const wait = ms => new Promise(ok => setTimeout(ok, ms));

function relayout() {
  const old = views();
  measure();
  dress(reading);
  tome.style.transform = flatPose(0);
  paginate();
  view = Math.min(views() - 1, Math.floor(view * views() / old));
  show();
}
function dress(slot) {        // 책장에 있던 책과 같은 색
  for (const name of ['--cloth', '--foil']) tome.style.setProperty(name, slot.el.style.getPropertyValue(name));
}
function settle() {           // 다 움직인 뒤에는 입체 효과를 꺼서 글자를 선명하게
  phase = 'open';
  tome.classList.add('flat');
}

async function openBook() {
  const slot = reading, { book } = slot;
  let fontsReady = false;
  const fonts = loadFonts(book).then(() => fontsReady = true);
  await Promise.race([fonts, wait(600)]);
  const inTime = fontsReady;
  const mine = ++run;
  phase = 'opening';
  view = 0;
  reader.setAttribute('aria-label', book.title);
  reader.showModal();
  reader.focus();
  measure();
  dress(slot);
  $('tomeCover').replaceChildren(makeFace('cover', book, coverUrls));
  $('tomeSpine').replaceChildren(makeFace('spine', book, coverUrls));
  const name = $('tomeSpine').querySelector('b'), shelfName = slot.el.querySelector('.spine b');
  if (name) {                 // 책장에 있던 책등과 같은 비율의 글자
    name.hidden = shelfName.hidden;
    name.className = shelfName.className;
    name.style.fontSize = parseFloat(shelfName.style.fontSize) * size.h / slot.el.offsetHeight + 'px';
  }
  paginate();
  show();
  $('nav').classList.add('wait');
  coverLeaf.style.transform = leafAt(0);
  const from = shelfPose(slot);
  slot.el.classList.add('out');
  if (!await move(tome, from, shutPose(), 750, 'cubic-bezier(.4, 0, .2, 1)')) return;
  await wait(calm.matches ? 0 : 350);      // 앞표지를 잠깐 보여준다
  if (mine !== run) return;
  const [ok] = await Promise.all([
    move(coverLeaf, leafAt(0), leafAt(-180), 850),
    move(tome, shutPose(), flatPose(0), 850),
  ]);
  if (!ok) return;
  settle();
  $('nav').classList.remove('wait');
  if (!inTime) fonts.then(() => { if (mine === run && phase === 'open') relayout(); });
}

async function flip(dir) {
  const to = view + dir;
  if (phase !== 'open' || to < 0 || to >= views()) return;
  phase = 'flip';
  tome.classList.remove('flat');
  const [left, right] = sides(view), [newLeft, newRight] = sides(to);
  $('turnFront').replaceChildren(pageEl(dir > 0 ? right : newRight));
  $('turnBack').replaceChildren(pageEl(dir > 0 ? newLeft : left));
  turner.hidden = false;
  if (dir > 0) $('right').replaceChildren(pageEl(newRight));
  else $('left').replaceChildren(pageEl(newLeft));
  view = to;
  updateNav();
  const done = await move(turner, turnAt(dir > 0 ? 0 : -180), turnAt(dir > 0 ? -180 : 0), 600);
  if (!done) return;
  show();
  turner.hidden = true;
  settle();
}

async function closeBook() {
  if (phase === 'closing') return;
  if (phase !== 'open') return dropBook();      // 움직이는 중이면 바로 닫기
  const slot = reading;
  phase = 'closing';
  tome.classList.remove('flat');
  $('nav').classList.add('wait');
  reader.classList.add('leaving');
  const [ok] = await Promise.all([
    move(coverLeaf, leafAt(-180), leafAt(0), 500),
    move(tome, flatPose(0), shutPose(), 500),
  ]);
  if (!ok || !await move(tome, shutPose(), shelfPose(slot), 550, 'cubic-bezier(.4, 0, .2, 1)')) return;
  dropBook();
}

function dropBook() {         // 펼친 책을 치우고 책장에 돌려놓는다
  if (phase === 'closed') return;
  run++;
  phase = 'closed';
  tome.classList.remove('flat');
  $('nav').classList.add('wait');
  const slot = reading;
  reading = null;
  reader.getAnimations({ subtree: true }).forEach(a => a.cancel());
  reader.classList.remove('leaving');
  turner.hidden = true;
  if (reader.open) reader.close();
  coverUrls.forEach(URL.revokeObjectURL);
  coverUrls = [];
  slot.el.classList.remove('out');
  requestAnimationFrame(() => { if (reading !== slot) putBack(slot); });
}

reader.addEventListener('cancel', e => { if (e.target === reader) { e.preventDefault(); closeBook(); } });
reader.addEventListener('close', e => { if (e.target === reader) dropBook(); });
reader.addEventListener('click', e => {
  if (e.target === reader) return closeBook();  // 책 바깥
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act || phase !== 'open') return;
  const { book } = reading;
  if (act === 'edit') { dropBook(); openEditor(book); }
  if (act === 'delete') removeBook(book);
});
$('readerClose').onclick = closeBook;
$('prev').onclick = () => flip(-1);
$('next').onclick = () => flip(1);
reader.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') flip(1);
  if (e.key === 'ArrowLeft') flip(-1);
});
let touch = null;             // 옆으로 밀어서 넘기기
tome.addEventListener('pointerdown', e => { touch = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; });
tome.addEventListener('pointerup', e => {
  if (!touch) return;
  const dx = e.clientX - touch[0], dy = e.clientY - touch[1];
  touch = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) flip(dx < 0 ? 1 : -1);
});
addEventListener('resize', () => {
  if (phase === 'closed') return;
  if (phase !== 'open') {     // 움직이는 중에는 너비가 바뀐 경우에만 닫는다
    if ((document.documentElement.clientWidth >= 760) !== size?.two) dropBook();
    return;
  }
  relayout();
});
reader.addEventListener('wheel', e => e.preventDefault(), { passive: false });   // 뒤의 책장이 움직이지 않게

async function removeBook(book) {
  if (!await ask(`'${book.title}'을(를) 책장에서 뺄까요?\n독후감과 사진도 지워지고 되돌릴 수 없어요.`, '삭제', '그대로 두기')) return;
  try {
    await store.remove(book);
  } catch {
    dropBook();
    return notify('책을 지우지 못했어요. 잠시 뒤 다시 해 주세요.');
  }
  dropBook();
  books = books.filter(b => b.id !== book.id);
  render();
}

/* ---------- 책 추가, 수정 ---------- */
const FIELDS = ['title', 'pages', 'rating', 'review'];
let editing = null;           // 수정 중인 책, 추가할 때는 null
let photos = { spine: null, cover: null };
let dirty = false;
let changed = new Set();      // 사진을 바꾼 면
let photoJobs = 0;
let draftId = '';

function openEditor(book) {
  editing = book;
  dirty = false;
  changed = new Set();
  draftId = newId();          // 저장을 다시 눌러도 같은 책으로 남게
  $('form').reset();
  for (const f of FIELDS) {
    $(f).value = book ? (f === 'rating' ? book.rating.toFixed(1) : book[f]) : '';
    showError(f, '');
  }
  $('photoErr').textContent = $('formErr').textContent = '';
  setStars($('formStars'), book?.rating ?? 0);
  setPhoto('spine', book?.spine ?? null);
  setPhoto('cover', book?.cover ?? null);
  $('editorTitle').textContent = book ? '책 수정' : '새로 읽은 책';
  $('submit').textContent = book ? '저장' : '추가';
  $('editor').showModal();
  $('editor').scrollTop = 0;
  $('title').focus();
}

function showError(field, text) {
  const err = $(field + 'Err');
  if (err) err.textContent = text;
  $(field).setAttribute('aria-invalid', !!text);
}

function check() {
  const title = $('title').value.trim();
  const pages = $('pages').value.trim();
  const rating = $('rating').value.trim();
  const errors = {
    title: title ? '' : '책 이름을 적어 주세요.',
    pages: !/^\d+$/.test(pages) || +pages < 1 ? '1 이상의 숫자로 적어 주세요.' : +pages > 99999 ? '99999 이하로 적어 주세요.' : '',
    rating: /^\d(\.\d)?$/.test(rating) && +rating <= 5 ? '' : '0부터 5까지, 소수점은 한 자리만 적어 주세요.',
  };
  for (const f in errors) showError(f, errors[f]);
  const bad = Object.keys(errors).find(f => errors[f]);
  if (bad) { $(bad).focus(); return null; }
  return { title, pages: +pages, rating: +rating, review: $('review').value.trim() };
}

$('form').addEventListener('input', e => {
  dirty = true;
  if (FIELDS.includes(e.target.id)) showError(e.target.id, '');
  if (e.target.id === 'rating') {
    const n = parseFloat(e.target.value);
    setStars($('formStars'), n >= 0 && n <= 5 ? n : 0);
  }
});

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('submit').disabled) return;
  const values = check();
  if (!values) return;
  const old = editing, mine = visit;
  let book = old ? { ...old, ...values, ...photos } : {
    id: draftId,
    createdAt: Math.max(Date.now(), (+books.at(-1)?.createdAt || 0) + 1),
    color: nextColor(), ...values, ...photos,
  };
  $('submit').disabled = true;
  $('formErr').textContent = '';
  try {
    book = await store.save(book, [...changed]);
  } catch {
    $('formErr').textContent = '저장하지 못했어요. 쓴 내용은 그대로 있으니 다시 눌러 주세요.';
    return;
  } finally {
    $('submit').disabled = photoJobs > 0;
  }
  if (mine !== visit) return;
  $('editor').close();
  books = old ? books.map(b => b.id === old.id ? book : b) : [...books, book];
  render();
  loadPhotos(book);
  if (!old) {
    const { el } = slots.get(book.id);
    el.classList.add('drop');
    setTimeout(() => el.classList.remove('drop'), 900);
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
});

function newId() {            // 파일로 열어도 되는 UUID
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = b[6] & 15 | 64;
  b[8] = b[8] & 63 | 128;
  return [...b].map((n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + n.toString(16).padStart(2, '0')).join('');
}

function nextColor() {        // 최근 책들과 겹치지 않는 색
  const recent = books.slice(-4).map(b => b.color);
  const free = COLORS.map((_, i) => i).filter(i => !recent.includes(i));
  return free[Math.floor(Math.random() * free.length)];
}

async function tryClose() {
  if (dirty && !await ask('쓰던 내용이 사라져요. 닫을까요?', '닫기', '계속 쓰기')) return;
  $('editor').close();
}
$('editorClose').onclick = tryClose;
$('editor').addEventListener('cancel', e => {
  if (e.target !== $('editor')) return;         // 사진 고르기를 취소한 경우
  e.preventDefault();
  tryClose();
});

/* ---------- 사진 ---------- */
const photoBox = side => document.querySelector(`.photo[data-side=${side}]`);

function setPhoto(side, blob) {
  photos = { ...photos, [side]: blob };
  const img = photoBox(side).querySelector('img');
  if (img.src) URL.revokeObjectURL(img.src);
  if (blob) img.src = URL.createObjectURL(blob); else img.removeAttribute('src');
  img.hidden = !blob;
  photoBox(side).querySelector('button').hidden = !blob;
}

async function shrink(file) { // 긴 쪽을 1000픽셀 이하로 줄여 JPEG로 저장
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('toBlob')), 'image/jpeg', .82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

for (const side of ['spine', 'cover']) {
  const input = $(side + 'File');
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    $('photoErr').textContent = '';
    photoJobs++;
    $('submit').disabled = true;
    try {
      const blob = await shrink(file);
      changed.add(side);
      setPhoto(side, blob);
    } catch {
      $('photoErr').textContent = '이 사진은 열 수 없어요. JPG나 PNG 사진으로 넣어 주세요.';
    } finally {
      $('submit').disabled = --photoJobs > 0;
    }
  });
  photoBox(side).querySelector('button').onclick = () => { dirty = true; changed.add(side); setPhoto(side, null); };
}

/* ---------- 확인 창, 알림 ---------- */
let answer = null;            // 확인 창의 답을 기다리는 함수
function ask(text, yes, no) {
  $('askText').textContent = text;
  $('askYes').textContent = yes;
  $('askNo').textContent = no;
  $('ask').showModal();
  $('askNo').focus();
  return new Promise(ok => answer = ok);
}
function reply(value) {
  $('ask').close();
  answer?.(value);
  answer = null;
}
$('askYes').onclick = () => reply(true);
$('askNo').onclick = () => reply(false);
$('ask').addEventListener('cancel', e => { e.preventDefault(); reply(false); });   // Esc

function notify(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}

/* ---------- 책장 열기, 닫기 ---------- */
let visit = 0;                // 사람이 바뀌면 올려서 이전 사람의 결과를 버린다

async function openShelf() {
  const mine = ++visit;
  notify(store.cloud ? '책을 꽂는 중이에요.' : '');
  plus.disabled = false;
  try {
    const list = await store.list();
    if (mine !== visit) return;
    books = list;
    notify('');
  } catch {
    if (mine !== visit) return;
    plus.disabled = true;     // 불러오지 못한 책장에 새로 꽂지 않게
    notify('책장을 불러오지 못했어요. 새로고침해 주세요.');
  }
  $('case').hidden = false;
  render();
  books.forEach(loadPhotos);
}

function closeShelf() {
  visit++;
  dropBook();
  for (const id of ['ask', 'editor', 'accountBox']) if ($(id).open) $(id).close();
  books = [];
  render();
  $('case').hidden = true;
  notify('');
}

// 인터넷에 저장된 사진은 책을 먼저 꽂은 뒤 받아서 입힌다
async function loadPhotos(book) {
  const mine = visit;
  for (const side of ['spine', 'cover']) {
    const path = book.paths?.[side];
    if (!path || book[side]) continue;
    const blob = await store.photo(path).catch(() => null);
    if (mine !== visit) return;
    const now = books.find(b => b.id === book.id);
    if (!blob || now?.paths?.[side] !== path) continue;
    const full = { ...now, [side]: blob };
    books = books.map(b => b === now ? full : b);
    if (editing?.id === book.id && $('editor').open) {
      editing = full;
      if (!changed.has(side)) setPhoto(side, blob);
    }
    render();
  }
}

let seen = 0;
new ResizeObserver(() => {
  const width = $('case').clientWidth;
  if (width && width !== seen) { seen = width; render(); }
}).observe($('case'));
