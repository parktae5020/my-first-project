// 제목 검색과 마음에 든 문장
/* ---------- 제목 검색: 책은 제자리에 두고 찾은 책만 밝게 ---------- */
const Finder = (() => {
  let hits = [], now = 0;
  const plain = text => text.normalize('NFC').toLowerCase().replace(/\s+/g, '');
  function mark() {           // 책장을 다시 그린 뒤에도 불러 표시를 맞춘다
    const word = plain($('find').value);
    hits = word ? books.filter(b => plain(b.title).includes(word)).reverse() : [];      // 위층의 최근 책부터
    now = Math.min(now, Math.max(0, hits.length - 1));
    const ids = new Set(hits.map(b => b.id));
    $('case').classList.toggle('finding', hits.length > 0);
    $('tools').classList.toggle('on', !!word);
    for (const [id, { el }] of slots) {
      el.classList.toggle('hit', ids.has(id));
      el.classList.toggle('here', hits[now]?.id === id);
    }
    $('findNote').textContent = !word ? '' : hits.length ? `${now + 1} / ${hits.length}` : '없어요';
    $('findNext').hidden = hits.length < 2;
  }
  const go = () => { if (hits.length) slots.get(hits[now].id)?.el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); };
  function step(by) { if (hits.length) { now = (now + by + hits.length) % hits.length; mark(); go(); } }
  function clear() { if ($('find').value) { $('find').value = ''; now = 0; mark(); } }
  $('find').addEventListener('input', () => { now = 0; mark(); go(); });
  $('find').addEventListener('keydown', e => {
    if (e.isComposing) return;                 // 한글을 조합하는 중의 Enter는 넘긴다
    if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
    if (e.key === 'Escape') { e.preventDefault(); clear(); }
  });
  $('findNext').onclick = () => step(1);
  return { mark, clear };
})();

/* ---------- 마음에 든 문장 ---------- */
const Quotes = (() => {
  let list = [], ready = false, only = null, editing = null, draft = '', visit = 0, busy = false;     // only: 책 한 권만 볼 때 그 책
  const make = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const of = id => list.filter(q => q.book === id);

  function draw() {
    const shown = (only ? of(only.id) : [...list]).reverse();       // 최근에 적은 문장부터
    $('quoteTitle').textContent = only ? '마음에 든 문장' : '문장 모음';
    $('quoteBook').textContent = only ? only.title : '';
    $('quoteOpen').hidden = !$('quoteForm').hidden || !ready || !books.length;
    $('quoteNone').textContent = !ready ? '문장을 불러오지 못했어요. 새로고침해 주세요.' : shown.length ? '' : !books.length ? '책을 꽂으면 그 책의 문장을 모을 수 있어요.' : '아직 모아둔 문장이 없어요.';
    const names = new Map(books.map(b => [b.id, b.title]));
    $('quoteList').replaceChildren(...shown.map(q => {
      const li = make('li', ''), foot = make('div', 'quoteFoot'), from = [only ? '' : names.get(q.book), q.page && `${q.page}쪽`].filter(Boolean).join(', ');
      const edit = make('button', 'plain', '고치기'), drop = make('button', 'plain danger', '지우기');
      edit.type = drop.type = 'button';
      edit.onclick = async () => { if (await leaveDraft()) openForm(q); };
      drop.onclick = () => remove(q);
      foot.append(make('small', '', from), edit, drop);
      li.append(make('p', 'quoteText', q.text), foot);
      return li;
    }));
  }

  function openForm(q) {
    editing = q; draft = newId();
    $('quoteForm').reset();
    $('quoteText').value = q?.text ?? '';
    $('quotePage').value = q?.page ?? '';
    $('quoteErr').textContent = '';
    $('quoteWhere').hidden = !!only || !!q;
    if (!only && !q) fillBooks($('quotePick'), Timer.book ?? books.at(-1)?.id);
    $('quoteSave').textContent = q ? '저장' : '추가';
    $('quoteForm').hidden = false;
    draw();
    $('quoteBox').scrollTop = 0;
    $('quoteText').focus();
  }
  function closeForm() { editing = null; $('quoteForm').hidden = true; draw(); }
  const written = () => !$('quoteForm').hidden && ($('quoteText').value.trim() !== (editing?.text ?? '') || $('quotePage').value.trim() !== String(editing?.page ?? ''));
  const leaveDraft = async () => !written() || await ask('쓰던 문장이 사라져요. 그만 쓸까요?', '그만 쓰기', '계속 쓰기');

  $('quoteForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const text = $('quoteText').value.trim(), page = $('quotePage').value.trim(), mine = visit, old = editing;
    const wrong = !text ? ['quoteText', '문장을 적어 주세요.'] : page && (!/^\d+$/.test(page) || +page < 1 || +page > 99999) ? ['quotePage', '쪽수는 1 이상의 숫자로 적어 주세요.'] : null;
    $('quoteErr').textContent = wrong ? wrong[1] : '';
    if (wrong) return $(wrong[0]).focus();
    const q = { ...(old ?? { id: draft, book: only?.id ?? $('quotePick').value, at: Date.now() }), text, page: page ? +page : null };
    busy = $('quoteSave').disabled = true;
    try {
      await (old ? store.editQuote(q) : store.addQuote(q));
      if (mine !== visit) return;
      list = old ? list.map(x => x.id === q.id ? q : x) : [...list, q];
      closeForm(); refreshPage();
    } catch { if (mine === visit) $('quoteErr').textContent = '저장하지 못했어요. 쓴 내용은 그대로 있으니 다시 눌러 주세요.'; }
    finally { busy = $('quoteSave').disabled = false; }
  });
  async function remove(q) {
    if (busy || !await ask('이 문장을 지울까요?\n지우면 되돌릴 수 없어요.', '지우기', '취소')) return;
    const mine = visit;
    busy = true;
    try {
      await store.removeQuote(q.id);
      if (mine !== visit) return;
      list = list.filter(x => x.id !== q.id);
      if (editing?.id === q.id) closeForm(); else draw();
      refreshPage();
    } catch { if (mine === visit) $('quoteNone').textContent = '지우지 못했어요. 잠시 뒤 다시 해 주세요.'; }
    finally { busy = false; }
  }

  function open(book) {
    only = book ?? null;
    closeForm();
    if (only && ready && !of(only.id).length) $('quoteForm').hidden = false;
    $('quoteBox').showModal();
    if (!$('quoteForm').hidden) openForm(null);
  }
  async function close() { if (await leaveDraft()) $('quoteBox').close(); }
  $('quoteOpen').onclick = () => openForm(null);
  $('quoteCancel').onclick = async () => { if (await leaveDraft()) closeForm(); };
  $('quoteClose').onclick = close;
  $('quoteBox').addEventListener('cancel', e => { e.preventDefault(); close(); });
  $('quotesAll').onclick = () => open(null);

  return {
    open,
    count: id => of(id).length,
    forget(id) { list = list.filter(q => q.book !== id); },
    async put(q) {            // 책을 꽂는 창에서 적은 문장
      const mine = visit;
      await store.addQuote(q);
      if (mine === visit) list = [...list.filter(x => x.id !== q.id), q];
    },
    async load() {
      const mine = ++visit;
      list = []; ready = false;
      const got = await store.quotes().catch(() => null);
      if (mine !== visit || !got) return;
      list = got; ready = true;
      if ($('quoteBox').open) draw();
      refreshPage();
    },
    clear() { visit++; list = []; ready = false; if ($('quoteBox').open) $('quoteBox').close(); },
  };
})();
