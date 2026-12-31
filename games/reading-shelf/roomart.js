// 방 그림의 자리와, 책장 안의 책. 좌표는 원래 그림(1190×724)의 것이다.
const ART = (() => {
  const n = v => Math.round(v * 100) / 100;
  const poly = (pts, fill, more = '') => `<polygon points="${pts.map(p => p.map(n).join(',')).join(' ')}" fill="${fill}" ${more}/>`;
  const line = (pts, color, width = 1, more = '') => `<path d="M${pts.map(p => p.map(n).join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="${width}" ${more}/>`;
  const GLASS = [487, 141, 222, 258], SITTER = [170, 215, 230, 485];

  /* ---------- 책장: 비스듬히 놓인 칸을 원근에 맞춰 채운다 ---------- */
  const X0 = 805, X1 = 965.5;                                             // 칸의 왼쪽, 오른쪽 끝
  const BAYS = [[234, 268, 285, 343], [293, 357, 344.5, 432], [353, 446, 401.5, 520]];     // 칸마다 왼위, 오른위, 왼아래, 오른아래
  function shelf([a, b, c, d]) {
    const s0 = c - a, s1 = d - b;
    const P = (u, v) => { const t = u / s1 / ((1 - u) / s0 + u / s1), top = a + (b - a) * t, bot = c + (d - c) * t; return [X0 + (X1 - X0) * t, top + (bot - top) * v]; };
    return { P, back: u => [15 - 9 * u, -4.5 - 4 * u] };                  // back: 책 윗면이 안쪽으로 물러나는 방향
  }
  const safe = c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c, DEEP = 259, INK = '#24100a';      // DEEP: 원근을 펴면 앞면의 너비
  // 방에서는 멀리서 본 책답게, 두꺼울수록 두께를 덜 늘린다. 칸 너비에 대한 비율이고 .17을 넘지 않는다
  const thick = pages => .17 * (1 - Math.exp(-pages / 750));
  function pack(books) {      // 추가한 순서대로 아래 칸부터. 세 칸을 넘으면 모두 조금씩 얇게
    for (let k = 1; ; k *= .95) {
      const floors = [[]];
      let used = 0;
      for (const book of books) {
        const w = thick(book.pages) * k;
        if (used + w > .93) { floors.push([]); used = 0; }
        floors.at(-1).push({ book, w });
        used += w;
      }
      if (floors.length <= 3) return floors;
    }
  }
  const LEAN = .17, HIGH = 92;                                            // 기댄 책의 기울기, 원근을 펴면 칸의 높이
  function caseArt(books, colors) {
    let s = '';
    pack(books).forEach((items, level) => {
      const { P: front, back } = shelf(BAYS[2 - level]);
      const IN = .32, set = (u, v) => { const [x, y] = front(u, v), [dx, dy] = back(u); return [x + dx * IN, y + dy * IN]; };      // 칸 앞에서 조금 안쪽
      let P = set;
      const face = (u0, u1, v0, v1, fill, more) => poly([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], fill, more);
      const total = items.reduce((t, i) => t + i.w, 0);
      let u = .03, before = null;
      if (items.length) s += face(0, Math.min(1, total + .08), .93, 1.03, '#0d0402', 'opacity=".5"');
      for (const [i, { book: b, w }] of items.entries()) {
        const top = 1 - .8 * tallness(b.id), leans = i > 1 && i === items.length - 1 && w < .075 && total < .8;
        // 기댄 책: 아래를 오른쪽으로 빼고, 위가 옆 책에 닿게 한다
        const slide = leans ? LEAN * (1 - Math.max(top, before)) * HIGH / DEEP : 0, start = u + slide;
        P = leans ? (a, v) => set(a - LEAN * (1 - v) * HIGH / DEEP, v - LEAN * (a - start) * DEEP / HIGH) : set;
        before = top;
        const u0 = start, u1 = start + w, wide = w, [cloth, foil, accent] = colors[b.color % colors.length], kind = kindOf(b);
        const at = v => top + (1 - top) * v, band = (v0, v1, fill, more) => face(u0, u1, at(v0), at(v1), fill, more), inset = (e, v0, v1, fill, more) => face(u0 + wide * e, u1 - wide * e, at(v0), at(v1), fill, more);
        u += w;
        if (i === items.length - 1) s += poly([P(u1, top + .1), set(u1 + .05, top + .25), set(u1 + .07, 1), P(u1, 1)], '#0d0402', 'opacity=".28"');      // 마지막 책의 그림자
        const [dx, dy] = back((u0 + u1) / 2).map(v => v * (1 - IN * .4)), far = ([x, y]) => [x + dx, y + dy], lt = P(u0, top), rt = P(u1, top), rb = P(u1, 1), edge = `stroke="${INK}" stroke-width="${w > .012 ? .9 : .35}" stroke-linejoin="round"`;
        // 옆면, 윗면(종이), 책등
        s += poly([rt, far(rt), far(rb), rb], cloth, edge) + poly([rt, far(rt), far(rb), rb], '#0d0402', 'opacity=".5"');
        s += poly([lt, far(lt), far(rt), rt], '#cdbb93', edge) + (w > .012 ? line([far(lt), lt].map(([x, y], i) => [x + (i ? .8 : .2), y]), cloth, 1.2) : '');
        s += band(0, 1, cloth, edge);
        if (w > .012) {
          const plate = kind === 'royal' ? [.175, .625] : kind === 'label' ? [.13, .6] : null;
          for (const v of kind === 'royal' || kind === 'raised' ? [.03, .13, .67, .84, .96] : kind === 'frame' ? [] : [.05, .08, .92, .95]) s += band(v, v + .012, foil, 'opacity=".8"');
          if (plate) s += inset(.1, ...plate, accent, `stroke="${foil}" stroke-width=".6"`);
          if (kind === 'frame') s += inset(.14, .05, .95, 'none', `stroke="${foil}" stroke-width=".6" stroke-opacity=".8"`);
          if (kind === 'royal' || kind === 'raised') for (const v of kind === 'royal' ? [.09, .7, .87] : [.12, .28, .72, .88]) s += band(v, v + .018, '#fff', 'opacity=".2"') + band(v + .018, v + .04, '#000', 'opacity=".35"');
          // 책등 제목: 원근에 맞춰 눕힌 세로 글씨
          const [v0, v1] = plate ?? (kind === 'raised' ? [.32, .7] : [.16, .84]), mid = (u0 + u1) / 2, [x, y0] = P(mid, at(v0)), [x1, y1] = P(mid, at(v1)), tilt = (x1 - x) / (y1 - y0), [p, q] = P(mid + .005, at(v0)), [o, r] = P(mid - .005, at(v0));
          const name = [...b.title.trim()].slice(0, 12), size = Math.min(wide * DEEP * .62, (y1 - y0) * .94 / name.length / 1.08, 11.5), fall = (y1 - y0) / 2 - name.length * size * .54;
          if (size > 2.6) s += `<text transform="matrix(${n((p - o) / .01 / DEEP)} ${n((r - q) / -.01 / DEEP)} ${n(tilt)} 1 ${n(x + tilt * fall)} ${n(y0 + fall)})" font-size="${n(size)}" text-anchor="middle" fill="${b.color % colors.length === PALE && !plate ? '#6b4a1a' : '#f0d28e'}">${name.map(c => `<tspan x="0" dy="${n(size * 1.08)}">${c === ' ' ? '&#160;' : safe(c)}</tspan>`).join('')}</text>`;
        }
        s += band(0, 1, 'url(#round)');
        if (b.reading) s += face(u0 + wide * .6, u0 + wide * .6 + Math.min(wide * .3, .03), top - .03, top + .13, '#b5352b', w > .012 ? 'stroke="#5e130e" stroke-width=".5"' : '');      // 읽는 중인 책의 책갈피
      }
      // 위 칸막이가 드리운 그늘
      P = front;
      s += face(0, 1, 0, .34, 'url(#shade)');
    });
    return s;
  }

  // 창으로 들어온 햇살 (가로 화면의 바닥)
  const sunArt = () => `<g class="sunpatch">${poly([[545, 519], [609, 519], [634, 702], [548, 702]], 'url(#sun)')}${poly([[622, 519], [687, 519], [736, 702], [650, 702]], 'url(#sun)')}</g>`;
  const defs = `<defs>
    <linearGradient id="round" x2="1" y2="0"><stop offset="0" stop-color="#1a0a04" stop-opacity=".5"/><stop offset=".16" stop-color="#1a0a04" stop-opacity=".12"/><stop offset=".36" stop-color="#ffe2b0" stop-opacity=".26"/><stop offset=".56" stop-color="#1a0a04" stop-opacity=".06"/><stop offset="1" stop-color="#1a0a04" stop-opacity=".55"/></linearGradient>
    <linearGradient id="shade" x2="0" y2="1"><stop offset="0" stop-color="#0d0402" stop-opacity=".7"/><stop offset="1" stop-color="#0d0402" stop-opacity="0"/></linearGradient>
    <linearGradient id="sun" x2="0" y2="1"><stop offset="0" stop-color="#ffe9b4" stop-opacity=".42"/><stop offset="1" stop-color="#ffe9b4" stop-opacity=".06"/></linearGradient></defs>`;

  // 가로와 세로 화면. box: 꼭 보여야 하는 곳, art: 그림 전체가 놓이는 자리, 나머지: 각 물건의 [x, y, 크기]
  const LAYOUT = {
    wide: { src: 'art/room-wide.webp', box: [52, 74, 1066, 640], art: [-130, -170, 1450, 1140], win: [0, 0, 1], chair: [0, 0, 1], case: [0, 0, 1] },
    tall: { src: 'art/room-tall.webp', box: [0, 130, 690, 960], art: [-170, -215, 1020, 1620], win: [-535, 30, 1.42], chair: [14, 466, .8], case: [-208, 349, .8] },
  };
  return { caseArt, sunArt, defs, GLASS, SITTER, LAYOUT, reader: who => `art/reader-${who === 'man' ? 'man' : 'woman'}.webp` };
})();
