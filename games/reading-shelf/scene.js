// 서재 방: 방, 책장, 스톱워치 화면 사이를 카메라가 움직이듯 오간다.
const Scene = (() => {
  const stage = $('stage'), scene = $('scene');
  let view = null, fit = null, moving = 0, member = null, reader = null, onReader = () => {}, preview = null, sat = false;
  const EASE = 'cubic-bezier(.5, 0, .2, 1)';

  /* ---------- 그리기 ---------- */
  function drawCase() { $('caseHost').innerHTML = ART.caseArt(books, COLORS); }
  let caseDue = 0;
  function drawSitter() { $('sitter').src = ART.reader(reader); sit(sat, true); }
  function build() {
    for (const { src } of Object.values(ART.LAYOUT)) new Image().src = src;      // 화면을 돌려도 바로 바뀌게 미리 받는다
    if (!$('roomBooks').childElementCount) $('roomBooks').innerHTML = ART.defs + ART.sunArt() + '<g id="caseHost"></g>';
  }

  // 화면 크기에 맞춰 그림 자리와 누르는 자리를 정한다
  function place() {
    const W = innerWidth, H = innerHeight, tall = W / H < .95, plan = ART.LAYOUT[tall ? 'tall' : 'wide'], [bx, by, bw, bh] = plan.box;
    // 꼭 보여야 하는 곳을 다 담되, 그림 밖이 드러나지 않게 한다
    const [ax, ay, aw, ah] = plan.art, s = Math.max(Math.min(W / bw, H / bh), W / aw, H / ah), hold = (v, size, a, len) => Math.min(-a * s, Math.max(size - (a + len) * s, v));
    fit = { W, H, tall, plan, s, x: hold((W - bw * s) / 2 - bx * s, W, ax, aw), y: hold((H - bh * s) / 2 - by * s, H, ay, ah) };
    const box = (el, g, x, y, w, h) => {
      const [dx, dy, k] = plan[g] ?? [0, 0, 1];
      Object.assign(el.style, { left: fit.x + (x * k + dx) * s + 'px', top: fit.y + (y * k + dy) * s + 'px', width: w * k * s + 'px', height: h * k * s + 'px' });
    };
    const art = $('roomArt');
    if (art.getAttribute('src') !== plan.src) {      // 새 방 그림이 올 때까지 방, 책, 사람을 함께 가려 자리가 어긋나 보이지 않게 한다
      stage.classList.add('wait');
      art.onload = () => stage.classList.remove('wait');
      art.src = plan.src;
    }
    box($('roomArt'), '', ...plan.art);
    box($('roomBooks'), 'case', 0, 0, 1190, 724);
    box($('sitter'), 'chair', ...ART.SITTER);
    box($('outside'), 'win', ...ART.GLASS);
    box($('toChair'), 'chair', 118, 226, 322, 452);
    box($('toCase'), 'case', 789, 113, 318, 548);
    box($('toSky'), 'win', 437, 98, 322, tall ? 285 : 333);
    box($('lamp'), 'chair', -19, -214, 892, 892);
    Outside.size(ART.GLASS[2] * plan.win[2] * s);
    if (!moving) stage.style.transform = pose(view);
  }

  // 카메라: 볼 곳(x, y)을 화면의 어느 자리에 얼마나 크게 둘지
  function pose(to) {
    if (!fit || to === 'room' || !to) return 'translate(0px, 0px) scale(1)';
    const { W, H, tall, plan, s } = fit, chair = to === 'timer', [dx, dy, z] = plan[chair ? 'chair' : 'case'];
    const px = fit.x + ((chair ? 280 : 885) * z + dx) * s, py = fit.y + ((chair ? 455 : 357) * z + dy) * s;
    const k = chair ? (tall ? Math.max(1, H * .4 / (430 * z * s)) : Math.min(1.45, W * .4 / (330 * s))) : 3.4;
    const tx = chair && !tall ? W * .2 : W / 2, ty = chair && tall ? H * .24 : H * .53;
    const lock = (v, min) => Math.min(0, Math.max(min, v));       // 그림 밖이 보이지 않게
    return `translate(${lock(tx - px * k, W - W * k)}px, ${lock(ty - py * k, (chair && tall ? H * .5 : H) - H * k)}px) scale(${k})`;
  }

  function outside() {
    const now = Weather.now, look = { season: preview?.season ?? Weather.season(), light: Weather.light(), kind: preview?.kind ?? now?.kind ?? 'clear', power: preview?.kind ? .7 : now?.power ?? 0 };
    Outside.show(look);
    scene.dataset.light = look.light;
    scene.dataset.sun = String(look.light === 'day' && !SKY[look.kind].dull);
    const text = [SEASONS[look.season], now || preview?.kind ? SKY[look.kind].name : '', now && !preview ? `${now.temp}°` : ''].filter(Boolean).join(' · ');
    $('skyTag').textContent = preview ? `${text} 미리 보기` : Weather.placed ? text : `${text} · 실제 날씨 켜기`;
    $('skyNow').textContent = now ? `지금 창밖은 ${SEASONS[Weather.season()]}, ${SKY[now.kind].name}, ${now.temp}°예요.` : Weather.placed ? '날씨를 불러오지 못했어요. 잠시 뒤 다시 확인해요.' : `지금은 ${SEASONS[Weather.season()]}이에요.`;
    $('locate').hidden = Weather.placed;
    $('unlocate').hidden = !Weather.placed;
    for (const b of $('skyPick').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.season ? b.dataset.season === look.season : b.dataset.kind === look.kind);
  }

  /* ---------- 앉기 ---------- */
  function sit(on, instant) {
    sat = on;
    scene.classList.toggle('still', !!instant);
    scene.classList.toggle('sat', on);
    if (instant) { scene.offsetWidth; scene.classList.remove('still'); }
  }

  /* ---------- 화면 전환 ---------- */
  function mark() {
    for (const v of ['room', 'shelf', 'timer']) document.body.classList.toggle('in-' + v, view === v);
    $('home').hidden = !view || view === 'room';
    if (view !== 'shelf') Finder.clear();
    $('study').inert = view !== 'timer';
    for (const id of ['toChair', 'toCase', 'toSky']) $(id).inert = view !== 'room';
  }
  async function show(next) {
    if (!member || next === view) return;
    const from = view, mine = ++moving;
    const start = scene.hidden ? pose(from) : getComputedStyle(stage).transform, fade = scene.hidden ? 0 : +getComputedStyle(scene).opacity;
    for (const el of [stage, scene]) el.getAnimations().forEach(a => a.cancel());
    view = next;
    if (from === 'shelf') { scene.hidden = false; if (caseDue !== books) { caseDue = books; drawCase(); } }
    Outside.play(next !== 'shelf');
    if (next === 'timer') sit(true); else if (!Timer.running) sit(false);
    mark();
    const quick = calm.matches, time = quick ? 1 : next === 'timer' || from === 'timer' ? 1000 : 950;
    scene.classList.add('moving');
    stage.style.transform = pose(next);
    const opts = { duration: time, easing: EASE };
    const jobs = [stage.animate([{ transform: start === 'none' ? pose('room') : start }, { transform: pose(next) }], opts)];
    if (next === 'shelf') { document.body.classList.add('fading'); jobs.push(scene.animate([{ opacity: fade }, { opacity: 1, offset: .45 }, { opacity: 0 }], { ...opts, fill: 'forwards' })); }
    if (from === 'shelf') jobs.push(scene.animate([{ opacity: fade }, { opacity: 1, offset: .55 }, { opacity: 1 }], opts));
    await Promise.all(jobs.map(j => j.finished)).catch(() => {});
    if (mine !== moving) return;
    if (next === 'shelf') { scene.hidden = true; scene.getAnimations().forEach(a => a.cancel()); }
    document.body.classList.remove('fading');
    scene.classList.remove('moving');
    moving = 0;
    place();
    const focus = { room: from === 'shelf' ? 'toCase' : 'toChair', shelf: 'home', timer: 'toggle' }[next];
    if (document.activeElement === document.body || !document.activeElement) $(focus).focus({ preventScroll: true });
  }
  function go(next) {
    if (view !== 'room' || moving) return;
    history.pushState({ view: next }, '');
    show(next);
  }
  addEventListener('popstate', e => {
    if (!member) return;
    const next = e.state?.view ?? 'room';
    // 책이나 창이 열려 있으면 뒤로 가기로 그것부터 닫는다
    const open = ['ask', 'long', 'recBox', 'addBox', 'tallyBox', 'skyBox', 'accountBox', 'goalBox', 'quoteBox', 'editor', 'reader'].find(id => $(id).open);
    if (open && view !== 'room' && next === 'room') {
      history.pushState({ view }, '');
      if (open === 'reader') closeBook(); else if (open === 'editor') $('editorClose').click(); else if (open === 'ask') $('askNo').click(); else if (open === 'quoteBox') $('quoteClose').click(); else $(open).close();
      return;
    }
    show(next);
  });
  $('home').onclick = () => { if (history.state?.view === view) history.back(); else show('room'); };
  $('toCase').onclick = () => go('shelf');
  $('toChair').onclick = async () => {
    if (!reader) setReader(await ask('의자에 앉을 사람을 골라 주세요.\n나중에 내 계정에서 바꿀 수 있어요.', '여자', '남자') ? 'woman' : 'man', true);
    go('timer');
  };

  /* ---------- 창밖 ---------- */
  $('toSky').onclick = () => { $('skyErr').textContent = ''; $('skyBox').showModal(); };
  $('skyClose').onclick = () => $('skyBox').close();
  $('skyBox').addEventListener('close', () => { preview = null; if (member) outside(); });
  $('skyPick').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    preview = { ...preview, ...(b.dataset.season ? { season: b.dataset.season } : { kind: b.dataset.kind }) };
    outside();
  };
  $('locate').onclick = async () => {
    $('locate').disabled = true;
    $('skyErr').textContent = '';
    try { await Weather.locate(); preview = null; outside(); }
    catch (e) { $('skyErr').textContent = e?.code === 1 ? '위치를 허용하지 않아서 실제 날씨를 볼 수 없어요. 브라우저의 사이트 설정에서 위치를 허용해 주세요.' : '위치를 찾지 못했어요. 잠시 뒤 다시 해 주세요.'; }
    finally { $('locate').disabled = false; }
  };
  $('unlocate').onclick = () => Weather.forget();

  function setReader(next, tell) {
    reader = next;
    drawSitter();
    if (tell) onReader(next);
  }

  let resizing = 0;
  addEventListener('resize', () => { if (member && !resizing) resizing = requestAnimationFrame(() => { resizing = 0; place(); }); });
  document.addEventListener('visibilitychange', () => { if (member) { Outside.play(!document.hidden && view !== 'shelf'); if (!document.hidden) outside(); } });
  setInterval(() => { if (member && !document.hidden && view !== 'shelf') outside(); }, 60000);

  return {
    // person: { id, reader }, save: 고른 사람을 저장하는 함수
    enter(person, save) {
      member = person; reader = person.reader ?? null; onReader = save; preview = null;
      build();
      view = 'room'; moving = 0;
      scene.hidden = false;
      stage.style.transform = '';
      history.replaceState({ view: 'room' }, '');
      Timer.open(person.id, time => {
        $('chairTag').textContent = time ? `읽는 중 ${time}` : '의자에 앉기';
        $('homeTime').textContent = time && view === 'shelf' ? ` · ${time}` : '';
        if (view === 'room' && !moving && sat !== !!time) sit(!!time);
      });
      sat = Timer.running;
      place(); drawCase(); drawSitter(); mark();
      caseDue = books;
      Weather.start(outside);
      outside();
      Outside.play(!document.hidden);
    },
    leave() {
      if (!member) return;
      member = null; view = null; moving++;
      Timer.close(); Outside.play(false);
      for (const id of ['skyBox']) if ($(id).open) $(id).close();
      for (const el of [stage, scene]) el.getAnimations().forEach(a => a.cancel());
      moving = 0;
      document.body.classList.remove('fading');
      scene.classList.remove('moving');
      scene.hidden = true;
      mark();
    },
    refreshCase() { if (member && !scene.hidden) { caseDue = books; drawCase(); } },
    setReader,
  };
})();
