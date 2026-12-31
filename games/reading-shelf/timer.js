// 독서 스톱워치와 매일 독서 시간.
// 시작한 시각을 적어 두고 지금 시각과의 차이를 재므로, 화면을 끄거나 창을 닫아도 시간이 이어진다.
const Timer = (() => {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, LONG = 3 * HOUR;     // LONG을 넘으면 저장하기 전에 물어본다
  let who = null, saved = [], visit = 0, week = null, picked = null, ticking = 0, busy = false, sending = null;
  const dropped = new Set();                                     // 이번에 지운 기록
  const key = name => `reading-${name}:${who}`;
  const read = (name, none) => { try { return JSON.parse(localStorage.getItem(key(name))) ?? none; } catch { return none; } };
  const write = (name, value) => value == null ? localStorage.removeItem(key(name)) : localStorage.setItem(key(name), JSON.stringify(value));

  // 지금 고른 책. 고른 적이 없으면 마지막에 읽은 책이나 읽는 중인 책
  const known = id => id && (!books.length || books.some(b => b.id === id)) ? id : null;      // 책을 아직 못 불러왔으면 그대로 믿는다
  function chosen() {
    const set = who ? read('book', null) : '';
    if (set !== null) return known(set);
    return known(all().filter(s => s.book).sort((a, b) => b.end - a.end)[0]?.book) ?? books.findLast?.(b => b.reading)?.id ?? null;
  }
  const NONE = ['', '책 고르지 않음'];

  const started = () => who ? read('run', null) : null;           // 재는 중이면 시작 시각
  const kept = () => who ? read('list', []) : [];                 // 이 기기에만 있는 기록
  const all = () => { const ids = new Set(saved.map(s => s.id)); return [...saved, ...kept().filter(s => !ids.has(s.id))].filter(s => !dropped.has(s.id)); };

  const two = v => String(v).padStart(2, '0');
  const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
  const words = ms => {
    const m = Math.floor(ms / MIN), h = Math.floor(m / 60);
    return m < 1 ? (ms >= 1000 ? '1분 미만' : '0분') : [h && `${h}시간`, m % 60 && `${m % 60}분`].filter(Boolean).join(' ');
  };
  const dayOf = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
  const shift = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  const monday = t => { const d = dayOf(t); return shift(d, -((d.getDay() + 6) % 7)); };
  const label = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;

  // 날짜별 합계. 자정을 넘긴 독서는 이틀로 나눈다
  function byDay() {
    const sum = new Map(), run = started(), list = all().map(s => [s.start, s.end]);
    if (run) list.push([run, Math.max(run, Date.now())]);
    for (let [from, to] of list) while (from < to) {
      const day = dayOf(from), next = Math.min(to, shift(day, 1).getTime());
      sum.set(day.getTime(), (sum.get(day.getTime()) ?? 0) + next - from);
      from = next;
    }
    return sum;
  }

  /* ---------- 그리기 ---------- */
  function drawClock() {
    const run = started(), ms = run ? Date.now() - run : 0;
    $('time').textContent = clock(ms);
    $('hand').style.transform = `rotate(${Math.floor(ms / 1000) % 60 * 6}deg)`;
    $('dial').classList.toggle('on', !!run);
    $('toggle').textContent = run ? '멈추기' : '시작';
    $('today').textContent = words(byDay().get(dayOf(Date.now()).getTime()) ?? 0);
    const book = chosen(), spent = book && spentOn(book);
    $('bookSum').replaceChildren(...(spent ? [' · 이 책 ', Object.assign(document.createElement('b'), { textContent: words(spent) })] : []));
    onTick(run ? clock(ms) : '');
  }
  function drawPick() { fillBooks($('bookPick'), chosen(), [NONE, ['+', '+ 읽는 중인 책 추가']]); }

  /* ---------- 책마다 걸린 시간 ---------- */
  function byBook() {         // 책 id(없으면 '') → 시간. 지금 재고 있는 시간도 더한다
    const sum = new Map(), plus = (id, ms) => sum.set(known(id) ?? '', (sum.get(known(id) ?? '') ?? 0) + ms), run = started();
    for (const s of all()) plus(s.book, s.end - s.start);
    if (run) plus(chosen(), Math.max(0, Date.now() - run));
    return sum;
  }
  const spentOn = id => byBook().get(id) ?? 0;
  $('tallyOpen').onclick = () => {
    const sum = byBook(), loose = sum.get('') ?? 0, list = books.filter(b => sum.get(b.id)).sort((a, b) => sum.get(b.id) - sum.get(a.id)), most = Math.max(loose, ...list.map(b => sum.get(b.id)));
    const row = (name, note, ms) => {
      const li = document.createElement('li'), bar = document.createElement('i'), make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
      bar.style.width = ms / most * 100 + '%';
      li.append(make('span', name), make('b', words(ms)), bar);
      if (note) li.firstChild.append(make('small', note));
      return li;
    };
    $('tallyNone').textContent = list.length ? '' : '아직 책과 이어진 시간이 없어요. 스톱워치에서 읽는 책을 고르거나, 기록 보기에서 책을 골라 주세요.';
    $('tallyList').replaceChildren(...list.map(b => row(b.title, b.reading ? '읽는 중' : '', sum.get(b.id))), ...(loose ? [row('책을 고르지 않은 시간', '', loose)] : []));
    $('tallyBox').showModal();
    $('tallyClose').focus();
  };
  $('tallyClose').onclick = () => $('tallyBox').close();
  $('bookPick').onchange = () => {
    const id = $('bookPick').value;
    if (id !== '+') { write('book', id); return drawClock(); }
    drawPick();               // 추가를 그만두면 고른 책이 그대로 남게
    openEditor(null, { reading: true, added: added => { write('book', added); drawPick(); drawClock(); } });
  };
  function drawWeek() {
    const sum = byDay(), now = dayOf(Date.now()), days = Array.from({ length: 7 }, (_, i) => shift(week, i));
    if (!picked || !days.some(d => +d === +picked)) picked = days.find(d => +d === +now) ?? days[6];
    const values = days.map(d => sum.get(+d) ?? 0), most = Math.max(...values);
    const step = [10, 30, 60, 120, 180, 240, 360].find(m => m * 2 * MIN >= most) ?? 720, top = step * 2 * MIN;
    $('weekName').textContent = `${label(days[0])} ~ ${label(days[6])}`;
    $('weekSum').textContent = words(values.reduce((a, b) => a + b, 0));
    $('weekNext').disabled = +week >= +monday(Date.now());
    $('grid2').textContent = words(top);
    $('grid1').textContent = words(top / 2);
    $('bars').replaceChildren(...days.map((d, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'bar', disabled: +d > +now });
      const name = '월화수목금토일'[i];
      b.setAttribute('aria-label', `${label(d)} ${name}요일, ${words(values[i])}`);
      b.setAttribute('aria-pressed', +d === +picked);
      b.classList.toggle('now', +d === +now);
      const fill = document.createElement('i');
      fill.style.height = values[i] ? `max(4px, ${values[i] / top * 100}%)` : '0';
      const col = document.createElement('span');
      col.append(fill);
      b.append(col, Object.assign(document.createElement('em'), { textContent: name }));
      const pick = () => {
        picked = d;
        for (const el of $('bars').children) el.setAttribute('aria-pressed', el === b);
        caption(d, values[i]);
      };
      b.onclick = b.onfocus = pick;
      b.onpointerenter = e => { if (e.pointerType === 'mouse') pick(); };
      return b;
    }));
    caption(picked, sum.get(+picked) ?? 0);

    let streak = 0, d = sum.get(+now) ? now : shift(now, -1);      // 오늘 아직 안 읽었어도 어제까지의 연속은 살아 있다
    while (sum.get(+d)) { streak++; d = shift(d, -1); }
    $('streak').textContent = streak > 1 ? `${streak}일 연속으로 읽고 있어요` : '';
    const waiting = store.cloud ? kept().length : 0;
    $('unsent').textContent = waiting ? `기록 ${waiting}개는 아직 이 기기에만 있어요. 다음에 열 때 계정에 다시 저장해요.` : '';
  }
  function caption(d, ms) { $('dayName').textContent = `${label(d)}${+d === +dayOf(Date.now()) ? ' 오늘' : ''}`; $('dayTime').textContent = words(ms); $('recOpen').hidden = !ofDay(d).length; }
  const ofDay = d => all().filter(s => s.start < +shift(d, 1) && s.end > +d).sort((a, b) => a.start - b.start);
  function draw() { if (who) { drawPick(); drawClock(); drawWeek(); } }

  let onTick = () => {}, minute = 0;
  function tick() {
    clearTimeout(ticking);
    if (!who || document.hidden) return;
    drawClock();
    const m = Math.floor(Date.now() / MIN);
    if (m !== minute) { minute = m; if (started()) { const f = document.activeElement?.closest?.('#bars'); if (!f) drawWeek(); } }
    if (started()) ticking = setTimeout(tick, 1000 - (Date.now() - started()) % 1000 + 5);
  }

  /* ---------- 저장 ---------- */
  const send = () => sending ??= push().finally(() => sending = null);
  async function push() {       // 이 기기에만 있는 기록을 계정으로 보낸다
    if (!store.cloud) return;
    const list = kept(), owner = who, mine = visit;
    if (!list.length) return;
    // 책이 있는 기록에 문제가 생겨도 나머지는 저장되게 나누어 보낸다
    for (let part of [list.filter(s => !s.book), list.filter(s => s.book)]) {
      if (!part.length) continue;
      try { await store.addSessions(part); } catch (e) {
        if (e?.code !== '23503') continue;                       // 그 사이 다른 기기에서 지운 책이면 책 없이 저장한다
        try {
          const alive = new Set((await store.list()).map(b => b.id));
          await store.addSessions(part = part.map(s => alive.has(s.book) ? s : { ...s, book: null }));
        } catch { continue; }
      }
      if (owner !== who || mine !== visit) return;
      const ids = new Set(part.map(s => s.id));
      saved = [...saved.filter(s => !ids.has(s.id)), ...part];
      const rest = kept().filter(s => !ids.has(s.id));
      write('list', rest.length ? rest : null);
    }
  }
  function keep(start, end) { const book = chosen(); write('run', null); return add(start, end, dayOf(Date.now()), book); }
  async function add(start, end, day, book) {        // day: 저장한 뒤 그래프에서 보여줄 날
    write('list', [...kept(), { id: newId(), start, end, book }]);
    week = monday(day); picked = day;
    draw(); tick();
    await send();
    draw();
  }

  async function toggle() {
    if (busy || !who) return;
    $('timerNote').textContent = '';
    const run = started();
    if (!run) { write('run', Date.now()); week = monday(Date.now()); picked = null; draw(); tick(); return; }
    const end = Date.now(), ms = end - run;
    if (ms < 5000) { write('run', null); $('timerNote').textContent = '5초보다 짧아서 기록하지 않았어요.'; draw(); tick(); return; }
    if (ms < LONG) return keep(run, end);
    $('longText').textContent = `시작한 지 ${words(ms)} 지났어요. 멈추는 걸 잊었다면 실제로 읽은 시간으로 고쳐 주세요.`;
    const cap = Math.min(DAY, ms);
    $('longHour').value = Math.floor(cap / HOUR); $('longMin').value = Math.floor(cap % HOUR / MIN);
    $('longErr').textContent = '';
    $('long').showModal();
  }

  $('toggle').onclick = toggle;
  $('longForm').addEventListener('submit', e => {
    e.preventDefault();
    const run = started(), h = Number($('longHour').value || 0), m = Number($('longMin').value || 0), ms = h * HOUR + m * MIN;
    if (!run) return $('long').close();
    const most = Math.min(DAY, Date.now() - run);
    if (![h, m].every(Number.isInteger) || h < 0 || m < 0 || m > 59 || ms < MIN || ms > most) {
      $('longErr').textContent = `1분부터 ${words(most)}까지 적을 수 있어요.`;
      return;
    }
    $('long').close();
    keep(run, run + ms);
  });
  $('longDrop').onclick = () => { write('run', null); $('long').close(); draw(); tick(); };
  $('longBack').onclick = () => $('long').close();
  /* ---------- 기록 지우기 ---------- */
  const byHand = s => s.start + s.end === 2 * +dayOf(s.start) + DAY;      // 직접 추가한 기록은 그날 한가운데에 놓여 있다
  const hour = t => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const hourOn = (t, d) => +dayOf(t) === +d ? hour(t) : `${label(new Date(t))} ${hour(t)}`;
  function drawList() {
    const d = picked, list = d ? ofDay(d) : [];
    if (!list.length) return $('recBox').close();
    $('recTitle').textContent = `${label(d)} 기록`;
    $('recList').replaceChildren(...list.map(s => {
      const li = document.createElement('li'), text = document.createElement('span'), b = Object.assign(document.createElement('button'), { type: 'button', className: 'plain danger', textContent: '지우기' });
      const how = byHand(s) ? '직접 추가' : `${hourOn(s.start, d)} ~ ${hourOn(s.end, d)}`;
      text.append(Object.assign(document.createElement('b'), { textContent: words(s.end - s.start) }), Object.assign(document.createElement('small'), { textContent: how }));
      b.setAttribute('aria-label', `${how}, ${words(s.end - s.start)} 기록 지우기`);
      b.onclick = () => drop(s);
      const pick = document.createElement('select');
      pick.setAttribute('aria-label', `${how} 기록의 책`);
      fillBooks(pick, s.book, [NONE]);
      pick.onchange = () => link(s, pick.value || null);
      li.append(text, b, pick);
      return li;
    }));
  }
  async function drop(s) {
    if (busy) return;
    busy = true;
    const mine = visit;
    $('recErr').textContent = '';
    try {
      if (!await ask(`${words(s.end - s.start)} 기록을 지울까요?\n지우면 되돌릴 수 없어요.`, '지우기', '취소') || mine !== visit) return;
      await sending;                                 // 보내는 중이면 끝난 다음에 지운다
      if (mine !== visit) return;
      if (store.cloud && saved.some(x => x.id === s.id)) await store.removeSession(s.id);
      if (mine !== visit) return;
      dropped.add(s.id);
      saved = saved.filter(x => x.id !== s.id);
      const rest = kept().filter(x => x.id !== s.id);
      write('list', rest.length ? rest : null);
      $('addNote').textContent = '기록을 지웠어요.';
      draw(); drawList();
    } catch { if (mine === visit) $('recErr').textContent = '지우지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'; }
    finally { busy = false; }
  }
  async function link(s, book) {       // 기록의 책 바꾸기
    if (busy) return drawList();
    busy = true;
    const mine = visit;
    $('recErr').textContent = '';
    try {
      await sending;
      if (mine !== visit) return;
      if (store.cloud && saved.some(x => x.id === s.id)) await store.setSessionBook(s.id, book);
      if (mine !== visit) return;
      const swap = x => x.id === s.id ? { ...x, book } : x;
      saved = saved.map(swap);
      if (kept().length) write('list', kept().map(swap));
    } catch { if (mine === visit) $('recErr').textContent = '책을 바꾸지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'; }
    finally { busy = false; if (mine === visit) { draw(); drawList(); } }
  }
  $('recOpen').onclick = () => { $('recErr').textContent = ''; $('addNote').textContent = ''; drawList(); $('recBox').showModal(); $('recClose').focus(); };
  $('recClose').onclick = () => $('recBox').close();

  /* ---------- 재지 못한 시간 직접 추가 ---------- */
  // 적은 내용을 읽는다. most: 그날 더 넣을 수 있는 시간 (오늘은 자정부터 지금까지)
  function typed() {
    const [y, mo, d] = $('addDay').value.split('-').map(Number), day = y >= 2000 ? new Date(y, mo - 1, d) : null;
    const h = Number($('addHour').value || 0), m = Number($('addMin').value || 0);
    const whole = [h, m].every(Number.isInteger) && h >= 0 && m >= 0 && m < 60;
    const now = dayOf(Date.now()), had = day ? byDay().get(+day) ?? 0 : 0;
    const most = day ? Math.max(0, (+day === +now ? Date.now() - now : DAY) - had) : 0;
    return { day, late: day > now, ms: whole ? h * HOUR + m * MIN : NaN, had, most };
  }
  function look() {
    const { day, late, ms, had, most } = typed();
    $('addErr').textContent = '';
    $('addLook').textContent = day && !late && ms > 0 && ms <= most ? `${label(day)} 독서 시간: ${words(had)} → ${words(had + ms)}` : '';
  }
  $('addOpen').onclick = () => {
    const now = new Date(), iso = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    $('addForm').reset();
    $('addDay').max = iso(now);
    $('addDay').value = iso(picked && picked <= now ? picked : now);
    $('addNote').textContent = '';
    fillBooks($('addBook'), chosen(), [NONE]);
    look();
    $('addBox').showModal();
    $('addHour').focus();
  };
  $('addForm').addEventListener('input', look);
  $('addBack').onclick = () => $('addBox').close();
  $('addForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!who || !$('addBox').open) return;
    const { day, late, ms, most } = typed();
    const wrong = !day ? '날짜를 골라 주세요.' : late ? '오늘까지의 날짜만 고를 수 있어요.' : Number.isNaN(ms) ? '시간과 분은 숫자로 적어 주세요. 분은 59까지예요.'
      : ms < MIN ? '읽은 시간을 1분 이상 적어 주세요.' : most < MIN ? '이날은 더 추가할 수 있는 시간이 없어요.' : ms > most ? `이날은 ${words(most)}까지 더 추가할 수 있어요.` : '';
    $('addErr').textContent = wrong;
    if (wrong) return;
    $('addBox').close();
    const start = +day + (DAY - ms) / 2;       // 읽은 시각은 모르므로 그날 한가운데에 둔다
    $('addNote').textContent = `${label(day)}에 ${words(ms)}을 추가했어요.`;
    add(start, start + ms, day, $('addBook').value || null);
  });
  $('weekPrev').onclick = () => { week = shift(week, -7); picked = null; drawWeek(); };
  $('weekNext').onclick = () => { week = shift(week, 7); picked = null; drawWeek(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && who) { draw(); tick(); } });
  addEventListener('storage', e => { if (who && ([key('run'), key('list'), key('book')].includes(e.key))) { draw(); tick(); } });
  addEventListener('online', () => { if (who) send().then(draw); });

  return {
    get running() { return !!started(); },
    get book() { return chosen(); },
    spent(id) { const ms = who ? spentOn(id) : 0; return ms ? words(ms) : ''; },
    refresh: draw,
    words, days: byDay,       // 독서 목표에서 쓴다
    forget(id) {              // 지운 책의 시간은 책 없이 남긴다
      const loose = x => x.book === id ? { ...x, book: null } : x;
      saved = saved.map(loose);
      if (who && kept().length) write('list', kept().map(loose));
    },
    async open(id, listener) {
      const mine = ++visit;
      who = id; saved = []; week = monday(Date.now()); picked = null; onTick = listener;
      $('timerNote').textContent = $('addNote').textContent = '';
      draw(); tick();
      if (!store.cloud) return;
      await sending;
      if (mine !== visit) return;
      await send();
      const list = await store.sessions().catch(() => null);
      if (mine !== visit) return;
      if (list) saved = list;
      draw();
    },
    close() { visit++; clearTimeout(ticking); who = null; saved = []; for (const id of ['long', 'addBox', 'recBox', 'tallyBox']) if ($(id).open) $(id).close(); },
    wipe() { if (who) for (const name of ['run', 'list', 'book']) write(name, null); },
  };
})();
