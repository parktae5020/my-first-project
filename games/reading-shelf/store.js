// 책 저장소. config.js에 Supabase 정보가 있으면 인터넷에, 없으면 이 브라우저(IndexedDB)에만 저장한다.
// 책 한 권: { id, createdAt, title, pages, rating, review, color, reading, finished, files }. reading이면 아직 읽는 중이고 별점은 0이다.
// finished는 다 읽은 날('2026-01-31')이고, 읽는 중이거나 모르면 null
// 독서 목표: { day: 분, month: 권, year: 권 }, 정하지 않은 것은 null
// 문장 하나: { id, book, text, page, at }. book은 책의 id, page는 쪽수이거나 null
// files는 예전의 사진 기능으로 올려 둔 파일. 화면에는 쓰지 않고, 책을 지울 때 함께 지운다.

const dayText = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// 다 읽은 날을 적기 전에 꽂은 책은 꽂은 날로 본다
const finishedOf = (day, reading, createdAt) => reading ? null : day === undefined ? dayText(createdAt) : day;

/* ---------- 브라우저 저장 ---------- */
function openTable(dbName, table, keyPath) {
  let opening;
  const open = () => opening ??= new Promise((ok, fail) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(table, keyPath ? { keyPath } : undefined);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => { opening = null; fail(req.error); };
  });
  return async (mode, action) => {
    const db = await open();
    return new Promise((ok, fail) => {
      const tx = db.transaction(table, mode);
      const req = action(tx.objectStore(table));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  };
}

function localStore() {
  const run = openTable('reading-shelf', 'books', 'id'), notes = openTable('reading-shelf-quotes', 'quotes', 'id');
  const goals = () => JSON.parse(localStorage.getItem('reading-goals') ?? '{}');
  return {
    cloud: false,
    async list() {
      const books = await run('readonly', s => s.getAll());
      return books.map(b => ({ ...b, finished: finishedOf(b.finished, b.reading, b.createdAt) })).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    },
    async save(book) { await run('readwrite', s => s.put(book)); return book; },
    async remove(book) {
      await run('readwrite', s => s.delete(book.id));
      for (const q of await notes('readonly', s => s.getAll())) if (q.book === book.id) await notes('readwrite', s => s.delete(q.id));
    },
    quotes: async () => (await notes('readonly', s => s.getAll())).sort((a, b) => a.at - b.at),
    addQuote: q => notes('readwrite', s => s.put(q)),
    editQuote: q => notes('readwrite', s => s.put(q)),
    removeQuote: id => notes('readwrite', s => s.delete(id)),
    goals: async () => goals(),
    async setGoal(kind, value) { localStorage.setItem('reading-goals', JSON.stringify({ ...goals(), [kind]: value })); },
  };
}

/* ---------- Supabase 저장 ---------- */
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
const LIB_HASH = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';

function cloudStore({ url, key }) {
  let connecting, uid = null;
  const connect = () => connecting ??= new Promise((ok, fail) => {
    const el = Object.assign(document.createElement('script'), { src: LIB, integrity: LIB_HASH, crossOrigin: 'anonymous' });
    el.onload = () => { try { ok(supabase.createClient(url, key)); } catch (e) { fail(e); } };
    el.onerror = () => fail(new Error('library'));
    document.head.append(el);
  });
  const must = ({ data, error }) => { if (error) throw error; return data; };
  const files = async () => (await connect()).storage.from('photos');
  indexedDB.deleteDatabase('reading-shelf-photos');       // 예전에 이 기기에 받아 둔 사진 사본을 비운다
  const quietly = job => job.catch(() => {});

  const fromRow = r => ({
    id: r.id, createdAt: r.created_at, title: r.title, pages: r.pages, rating: Number(r.rating),
    review: r.review, color: r.color, reading: !!r.reading, finished: finishedOf(r.finished_on, r.reading, r.created_at), files: [r.spine_path, r.cover_path].filter(Boolean),
  });
  async function rowsOf(table, order) {      // 한 번에 1000개씩 모두 받는다
    const db = await connect(), rows = [];
    for (;;) {
      const part = must(await db.from(table).select('*').order(order).order('id').range(rows.length, rows.length + 999));
      rows.push(...part);
      if (part.length < 1000) return rows;
    }
  }

  return {
    cloud: true,
    connect,
    setUser(id) { uid = id; },

    list: async () => (await rowsOf('books', 'created_at')).map(fromRow),

    async save(book) {
      const db = await connect(), row = { id: book.id, title: book.title, pages: book.pages, rating: book.rating, review: book.review, color: book.color };
      const put = r => db.from('books').upsert(r).select().single();
      let done = await put({ ...row, reading: !!book.reading, finished_on: book.finished ?? null });
      // supabase_추가기능.sql을 실행하기 전이라도 책은 저장할 수 있게
      if (done.error?.code === 'PGRST204') done = await put({ ...row, reading: !!book.reading });
      if (done.error?.code === 'PGRST204' && !book.reading) done = await put(row);
      return fromRow(must(done));
    },

    async remove(book) {
      must(await (await connect()).from('books').delete().eq('id', book.id));
      if (book.files.length) await quietly((await files()).remove(book.files));
    },

    // 독서 시간. { id, start, end, book }의 시각은 밀리초, book은 책의 id이거나 null
    sessions: async () => (await rowsOf('reading_sessions', 'started_at')).map(r => ({ id: r.id, start: Date.parse(r.started_at), end: Date.parse(r.ended_at), book: r.book_id ?? null })),
    async addSessions(list) {
      const rows = list.map(s => ({ id: s.id, started_at: new Date(s.start).toISOString(), ended_at: new Date(s.end).toISOString(), ...(s.book && { book_id: s.book }) }));
      must(await (await connect()).from('reading_sessions').upsert(rows, { onConflict: 'id', ignoreDuplicates: true }));
    },
    async setSessionBook(id, book) { must(await (await connect()).from('reading_sessions').update({ book_id: book }).eq('id', id)); },

    // 마음에 든 문장
    quotes: async () => (await rowsOf('quotes', 'created_at')).map(r => ({ id: r.id, book: r.book_id, text: r.body, page: r.page, at: Date.parse(r.created_at) })),
    async addQuote(q) { must(await (await connect()).from('quotes').upsert({ id: q.id, book_id: q.book, body: q.text, page: q.page }, { onConflict: 'id', ignoreDuplicates: true })); },
    async editQuote(q) { must(await (await connect()).from('quotes').update({ body: q.text, page: q.page }).eq('id', q.id)); },
    async removeQuote(id) { must(await (await connect()).from('quotes').delete().eq('id', id)); },

    // 독서 목표. 한 사람에 한 줄이고, 바꾼 목표만 보낸다
    async goals() {
      const row = must(await (await connect()).from('goals').select('*').maybeSingle());
      return { day: row?.day_minutes ?? null, month: row?.month_books ?? null, year: row?.year_books ?? null };
    },
    async setGoal(kind, value) {
      must(await (await connect()).from('goals').upsert({ user_id: uid, [{ day: 'day_minutes', month: 'month_books', year: 'year_books' }[kind]]: value }, { onConflict: 'user_id' }));
    },

    async removeSession(id) { must(await (await connect()).from('reading_sessions').delete().eq('id', id)); },

    async deleteAccount() {
      const db = await connect(), box = await files();
      for (;;) {              // 사진을 모두 지운 다음 계정을 지운다
        const found = must(await box.list(uid, { limit: 1000 }));
        if (!found.length) break;
        const gone = must(await box.remove(found.map(f => `${uid}/${f.name}`)));
        if (!gone.length) throw new Error('photos remain');
      }
      must(await db.rpc('delete_my_account'));
    },
  };
}

const store = SUPABASE.url.trim() && SUPABASE.key.trim()
  ? cloudStore({ url: SUPABASE.url.trim(), key: SUPABASE.key.trim() })
  : localStore();
