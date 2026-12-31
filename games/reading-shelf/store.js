// 책 저장소. config.js에 Supabase 정보가 있으면 인터넷에, 없으면 이 브라우저(IndexedDB)에만 저장한다.
// 책 한 권: { id, createdAt, title, pages, rating, review, color, spine: Blob|null, cover: Blob|null, paths }
// paths = { spine, cover }는 인터넷에 저장된 사진의 위치. 사진은 나중에 photo()로 따로 받는다.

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
  const run = openTable('reading-shelf', 'books', 'id');
  return {
    cloud: false,
    async list() {
      const books = await run('readonly', s => s.getAll());
      return books.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    },
    async save(book) { await run('readwrite', s => s.put(book)); return book; },
    remove: book => run('readwrite', s => s.delete(book.id)),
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
  const cache = openTable('reading-shelf-photos', 'photos');      // 받은 사진은 이 기기에 보관해 다시 받지 않는다
  const quietly = job => job.catch(() => {});

  const fromRow = r => ({
    id: r.id, createdAt: r.created_at, title: r.title, pages: r.pages, rating: Number(r.rating),
    review: r.review, color: r.color, spine: null, cover: null, paths: { spine: r.spine_path, cover: r.cover_path },
  });

  return {
    cloud: true,
    connect,
    setUser(id) { uid = id; },
    forget: () => quietly(cache('readwrite', s => s.clear())),    // 로그아웃하면 이 기기의 사진을 지운다

    async list() {
      const db = await connect(), rows = [];
      for (;;) {              // 한 번에 1000권씩
        const part = must(await db.from('books').select('*').order('created_at').order('id').range(rows.length, rows.length + 999));
        rows.push(...part);
        if (part.length < 1000) return rows.map(fromRow);
      }
    },

    async photo(path) {
      const kept = await quietly(cache('readonly', s => s.get(path)));
      if (kept) return kept;
      const blob = must(await (await files()).download(path));
      await quietly(cache('readwrite', s => s.put(blob, path)));
      return blob;
    },

    // changed: 사진을 바꾼 면의 이름들 ('spine', 'cover')
    async save(book, changed) {
      const db = await connect(), box = await files();
      const old = book.paths ?? { spine: null, cover: null }, paths = { ...old }, added = [];
      try {
        for (const side of changed) {
          paths[side] = null;
          if (!book[side]) continue;
          const path = `${uid}/${book.id}-${side}-${Date.now().toString(36)}.jpg`;
          must(await box.upload(path, book[side], { contentType: 'image/jpeg' }));
          added.push(path);
          paths[side] = path;
          await quietly(cache('readwrite', s => s.put(book[side], path)));
        }
        const row = must(await db.from('books').upsert({
          id: book.id, title: book.title, pages: book.pages, rating: book.rating, review: book.review,
          color: book.color, spine_path: paths.spine, cover_path: paths.cover,
        }).select().single());
        const gone = changed.map(side => old[side]).filter(Boolean);
        if (gone.length) await quietly(box.remove(gone));
        return { ...fromRow(row), spine: book.spine, cover: book.cover };
      } catch (e) {
        if (added.length) await quietly(box.remove(added));
        throw e;
      }
    },

    async remove(book) {
      must(await (await connect()).from('books').delete().eq('id', book.id));
      const gone = Object.values(book.paths ?? {}).filter(Boolean);
      if (gone.length) await quietly((await files()).remove(gone));
    },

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
