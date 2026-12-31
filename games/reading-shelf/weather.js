// 창밖 풍경: 계절은 날짜로, 날씨와 낮밤은 Open-Meteo의 현재 날씨로 정한다.
const SEASONS = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
const SKY = {                 // 날씨 이름, 흐린 하늘인지, 비와 눈의 세기
  clear: { name: '맑음' }, cloudy: { name: '구름 조금' }, overcast: { name: '흐림', dull: true }, fog: { name: '안개', dull: true },
  rain: { name: '비', dull: true, rain: .6 }, storm: { name: '천둥번개', dull: true, rain: 1 }, snow: { name: '눈', dull: true, snow: .7 },
};
function skyOf(code) {        // WMO 날씨 번호
  if (code <= 1) return { kind: 'clear' };
  if (code === 2) return { kind: 'cloudy' };
  if (code === 3) return { kind: 'overcast' };
  if (code <= 48) return { kind: 'fog' };
  if (code >= 95) return { kind: 'storm', power: 1 };
  const heavy = [65, 67, 75, 82, 86].includes(code) ? 1 : [51, 56, 61, 66, 71, 77, 80, 85].includes(code) ? .35 : .65;
  return { kind: [71, 73, 75, 77, 85, 86].includes(code) ? 'snow' : 'rain', power: heavy };
}

const Weather = (() => {
  const PLACE = 'reading-place';                    // 약 10km 단위로 뭉뚱그린 위치
  const saved = () => { try { return JSON.parse(localStorage.getItem(PLACE)); } catch { return null; } };
  let now = null, timer = 0, asked = 0;
  let listener = () => {};

  function season(date = new Date()) {
    let i = Math.floor((date.getMonth() + 10) % 12 / 3);        // 3~5월이 0(봄)
    if (saved()?.lat < 0) i = (i + 2) % 4;                      // 남반구는 반대
    return Object.keys(SEASONS)[i];
  }
  function light(date = new Date()) {               // 낮, 해질녘(해 뜰 녘), 밤
    const at = date.getTime(), rise = now?.rise ?? new Date(date).setHours(6, 30, 0, 0), set = now?.set ?? new Date(date).setHours(18, 30, 0, 0);
    const near = 40 * 60000;
    if (Math.abs(at - rise) < near || Math.abs(at - set) < near) return 'dusk';
    return at > rise && at < set ? 'day' : 'night';
  }

  async function refresh() {
    const place = saved(), mine = ++asked;
    clearTimeout(timer);
    if (!place) { now = null; return listener(); }
    timer = setTimeout(() => { if (!document.hidden) refresh(); else timer = 0; }, 20 * 60000);
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code&daily=sunrise,sunset&forecast_days=1&timeformat=unixtime&timezone=auto`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(res.status);
      const { current, daily } = await res.json();
      if (mine !== asked) return;
      now = { ...skyOf(current.weather_code), temp: Math.round(current.temperature_2m), rise: daily.sunrise[0] * 1000, set: daily.sunset[0] * 1000, at: Date.now() };
    } catch {
      if (mine !== asked) return;
      if (now && Date.now() - now.at > 2 * 3600000) now = null;  // 오래된 날씨는 보여 주지 않는다
      clearTimeout(timer);
      timer = setTimeout(refresh, 3 * 60000);
    }
    listener();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !timer && saved()) refresh(); });

  // 위치를 물어보고, 허락하면 기억한다
  function locate() {
    return new Promise((ok, fail) => {
      if (!navigator.geolocation) return fail({ code: 2 });
      navigator.geolocation.getCurrentPosition(p => {
        const round = v => Math.round(v * 10) / 10;
        localStorage.setItem(PLACE, JSON.stringify({ lat: round(p.coords.latitude), lon: round(p.coords.longitude) }));
        refresh().then(ok);
      }, fail, { timeout: 15000, maximumAge: 3600000 });
    });
  }
  async function start(onChange) {
    listener = onChange;
    refresh();
    // 이미 허락한 곳이면 지금 위치로 새로 맞춘다
    if (saved() && (await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null))?.state === 'granted') locate().catch(() => {});
  }
  function forget() { localStorage.removeItem(PLACE); refresh(); }
  return { start, locate, forget, season, light, get now() { return now; }, get placed() { return !!saved(); } };
})();

/* ---------- 풍경 그리기 ---------- */
const Outside = (() => {
  const canvas = document.getElementById('outside'), ctx = canvas.getContext('2d');
  const scenery = document.createElement('canvas');
  const W = 292, H = 342;
  let scale = 1, look = null, bits = [], drops = [], frame = 0, last = 0, playing = false, flash = 0;
  const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // 먼 산(그늘, 볕), 산꼭대기 눈, 숲, 땅(밝은 곳, 그늘), 나무껍질, 잎
  const LAND = {
    spring: { hill: ['#8fa3a6', '#b3c3bb'], cap: .5, wood: ['#5f7f5c', '#7c9c66', '#e9b9c4'], ground: ['#b5cc84', '#8db06a'], bark: ['#5a4036', '#8a6a58'], leaf: ['#f4b9c8', '#fbd9e1', '#e694ab', '#fff0f2'] },
    summer: { hill: ['#6f9094', '#93b0a4'], cap: 0, wood: ['#37624a', '#4b7a4c', '#5f8d52'], ground: ['#8cb965', '#5f934f'], bark: ['#4e392c', '#7d5f49'], leaf: ['#3a7440', '#558f49', '#2d5f38', '#86b55a'] },
    autumn: { hill: ['#93848c', '#bba49a'], cap: .3, wood: ['#8d5a36', '#b5743a', '#5c6a48'], ground: ['#d9b568', '#b98a48'], bark: ['#4a352c', '#7c5c49'], leaf: ['#cf5a30', '#e8963a', '#aa3d2a', '#f2bd52'] },
    winter: { hill: ['#a298b0', '#c3b8c6'], cap: 1, wood: ['#5d6474', '#6f7482', '#545a68'], ground: ['#f4e9e2', '#c9c2d6'], bark: ['#5f4844', '#8f736b'], leaf: [] },
  };
  const AIR = {
    day: [['#8fbbdc', '#c3ddea', '#f7ead0'], ['#8f9aa6', '#b3bbc1', '#d6d5cf']],
    dusk: [['#8a80ae', '#dd8f8a', '#f8bd7e'], ['#6b6880', '#a08a96', '#d0a898']],
    night: [['#141d40', '#28345f', '#4a5684'], ['#1a2030', '#2b3345', '#414a5c']],
  };

  function paint() {
    const { season, light, kind, power } = look, land = LAND[season], sky = SKY[kind], roll = dice(20), snowy = season === 'winter' || kind === 'snow';
    scenery.width = canvas.width; scenery.height = canvas.height;
    const c = scenery.getContext('2d');
    c.scale(scale, scale);
    const fill = (color, draw) => { c.fillStyle = color; c.beginPath(); draw(); c.fill(); };
    const air = c.createLinearGradient(0, 0, 0, H * .72);
    AIR[light][sky.dull ? 1 : 0].forEach((col, i) => air.addColorStop(i / 2, col));
    c.fillStyle = air; c.fillRect(0, 0, W, H);

    if (!sky.dull) {
      if (light === 'night') {
        for (let i = 0; i < 90; i++) fill(`rgba(255,250,230,${.25 + roll() * .7})`, () => c.arc(roll() * W, roll() * H * .6, .4 + roll() * .8, 0, 7));
      }
      const [x, y, r, col] = light === 'day' ? [226, 62, 17, '#fffbe6'] : light === 'dusk' ? [206, 168, 19, '#fff0c4'] : [222, 66, 13, '#fbf3d8'];
      const halo = c.createRadialGradient(x, y, 0, x, y, r * 5);
      halo.addColorStop(0, light === 'night' ? '#fff6d466' : '#fff6d4cc'); halo.addColorStop(1, '#fff6d400');
      c.fillStyle = halo; c.fillRect(0, 0, W, H);
      if (light === 'night') fill(col, () => { c.arc(x, y, r, -2.1, 1.9); c.arc(x - 5, y - 2.5, r * .82, 1.55, -1.75, true); });
      else fill(col, () => c.arc(x, y, r, 0, 7));
    }
    const ink = (width, alpha, draw) => { c.strokeStyle = `rgba(52,34,40,${alpha})`; c.lineWidth = width; c.lineJoin = c.lineCap = 'round'; c.beginPath(); draw(); c.stroke(); };
    // 붓으로 옆으로 문지른 듯한 얼룩
    const dab = (x, y, rx, ry, rgb, a) => { c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(.55, `rgba(${rgb},${a * .75})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
    const cloud = (x, y, s, a) => {
      const [dark, lit] = light === 'night' ? ['32,40,74', '92,104,144'] : light === 'dusk' ? ['148,92,120', '255,206,170'] : sky.dull ? ['138,146,156', '214,217,216'] : ['176,192,210', '255,255,250'];
      for (let i = 0; i < 9; i++) { const px = x + (roll() - .5) * 74 * s, py = y + (roll() - .5) * 11 * s, w = (16 + roll() * 26) * s, h = (3.5 + roll() * 4) * s; dab(px, py, w, h, dark, a); dab(px - 3, py - h * .5, w * .8, h * .55, lit, a * .9); }
    };
    if (kind === 'cloudy' || kind === 'clear') { cloud(64, 66, .9, .42); cloud(206, 44, .8, .38); cloud(150, 124, .7, .3); if (kind === 'cloudy') { cloud(120, 34, 1.4, .6); cloud(246, 92, 1.3, .6); cloud(30, 110, 1.2, .55); } }
    else for (let i = 0; i < 14; i++) cloud(roll() * W, 8 + roll() * 130, 1.7, .42);

    // 먼 산: 볕 드는 쪽과 그늘진 쪽을 나눠 칠하고 꼭대기에 눈을 얹는다
    const peak = (x, y, half, seed) => {
      const r = dice(seed), base = 262, side = d => Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [x + d * half * t + (i % 6 ? (r() - .5) * 7 : 0), y + (base - y) * Math.pow(t, .92) + (i % 6 ? (r() - .5) * 6 : 0)]; });
      const L = side(-1), R = side(1), ridge = [[x, y], [x + 5, y + 20], [x - 3, y + 40], [x + 8, y + 66], [x, base]];
      fill(land.hill[1], () => { L.concat([[x, base]], ridge.slice().reverse()).forEach(([a, b]) => c.lineTo(a, b)); });
      fill(land.hill[0], () => { R.concat([[x, base]], ridge.slice().reverse()).forEach(([a, b]) => c.lineTo(a, b)); });
      for (let i = 0; i < 9; i++) { const t = .2 + r() * .7, d = r() < .5 ? -1 : 1, a = x + d * half * t * .7, b = y + (base - y) * t; ink(1.6, .07, () => { c.moveTo(a, b); c.lineTo(a + d * 9, b + 15); }); }
      if (snowy || land.cap) {
        const deep = (base - y) * (snowy ? .5 : .34 * land.cap + .08), along = (S, t) => { const k = t * 6, i = Math.min(5, Math.floor(k)); return [S[i][0] + (S[i + 1][0] - S[i][0]) * (k - i), S[i][1] + (S[i + 1][1] - S[i][1]) * (k - i)]; }, t = deep / (base - y);
        const l = along(L, t), m = along(R, t * .92);
        fill(light === 'dusk' ? '#f7e3dc' : '#f7f7f8', () => { c.moveTo(x, y); for (let i = 1; i <= 4; i++) c.lineTo(...along(L, t * i / 4)); const n = 7; for (let i = 1; i < n; i++) c.lineTo(l[0] + (m[0] - l[0]) * i / n, l[1] + (m[1] - l[1]) * i / n - (i % 2 ? deep * .32 : -deep * .06)); for (let i = 4; i > 0; i--) c.lineTo(...along(R, t * .92 * i / 4)); });
      }
      ink(.9, .3, () => L.slice().reverse().concat(R.slice(1)).forEach(([a, b]) => c.lineTo(a, b)));
    };
    peak(196, 178, 74, 17); peak(286, 166, 76, 23); peak(14, 176, 70, 29); peak(92, 142, 96, 11); peak(246, 196, 54, 41);
    const haze = c.createLinearGradient(0, 188, 0, 262), warm = light === 'dusk' ? '255,214,180' : light === 'night' ? '90,104,150' : '255,252,240';
    haze.addColorStop(0, `rgba(${warm},0)`); haze.addColorStop(1, `rgba(${warm},.5)`); c.fillStyle = haze; c.fillRect(0, 188, W, 78);

    // 언덕: 밝은 면 위에 그늘을 길게 문지른다
    const [bright, shady] = snowy ? LAND.winter.ground : land.ground, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
    const hill = (base, high, seed, shade) => {
      const r = dice(seed), a = r() * 6, y = x => base - high * (.5 + .5 * Math.sin(x / 62 + a)) - high * .2 * Math.sin(x / 23 + a * 2);
      fill(bright, () => { c.moveTo(0, H); for (let x = 0; x <= W; x += 3) c.lineTo(x, y(x)); c.lineTo(W, H); });
      ink(.9, .16, () => { for (let x = 0; x <= W; x += 3) c.lineTo(x, y(x)); });
      c.save(); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 3) c.lineTo(x, y(x)); c.lineTo(W, H); c.clip();
      for (let i = 0; i < 11; i++) { const x = r() * W; dab(x, y(x) + 6 + r() * 46, 26 + r() * 52, 3 + r() * 5, rgb(shady), shade); }
      c.restore(); return y;
    };
    const mid = hill(262, 14, 12, .45);
    // 건너편 숲
    const tree = (x, y, h, pine, col) => {
      if (pine) {
        const row = i => { const t = i / 3, w = h * (.12 + .2 * t), b = y - h * (1 - .36 * t) + h * .3; return [w, b]; };
        for (const i of [3, 2, 1]) { const [w, b] = row(i), tip = b - h * .46; fill(col, () => { c.moveTo(x, tip); c.lineTo(x + w, b); c.lineTo(x - w, b); }); ink(.5, .3, () => { c.moveTo(x - w, b); c.lineTo(x, tip); c.lineTo(x + w, b); }); if (snowy) fill('#f8f3f2', () => { c.moveTo(x, tip); c.lineTo(x + w * .5, b - h * .2); c.lineTo(x + w * .1, b - h * .24); c.lineTo(x - w * .75, b - h * .04); }); }
      } else { fill(land.bark[0], () => c.rect(x - .7, y - h * .3, 1.4, h * .3)); fill(col, () => { c.ellipse(x, y - h * .58, h * .36, h * .42, 0, 0, 7); }); dab(x - h * .12, y - h * .7, h * .24, h * .2, '255,240,200', .3); ink(.5, .28, () => c.ellipse(x, y - h * .58, h * .36, h * .42, 0, 0, 7)); }
    };
    const woods = Array.from({ length: 54 }, () => { const x = roll() * W; return [x, mid(x) + 2 + roll() * 9, 11 + roll() * 14, season === 'winter' || roll() < .4, land.wood[Math.floor(roll() * 3)]]; }).filter(([x]) => Math.abs(x - 214) > 24 || season === 'summer').sort((a, b) => a[1] - b[1]);
    for (const [x, y, h, pine, col] of woods) tree(x, y, h, pine, pine && season !== 'winter' ? '#4a6a52' : col);
    hill(292, 12, 31, .4);
    // 오두막
    const hx = 198, hy = 284;
    fill('#8a6048', () => c.rect(hx, hy - 17, 32, 18)); fill('#6e4a38', () => c.rect(hx + 20, hy - 17, 12, 18));
    for (let i = 1; i < 4; i++) ink(.5, .3, () => { c.moveTo(hx, hy - 17 + i * 4.4); c.lineTo(hx + 32, hy - 17 + i * 4.4); });
    fill('#7a5644', () => c.rect(hx + 22, hy - 34, 5, 11)); ink(.7, .5, () => c.rect(hx + 22, hy - 34, 5, 11));
    fill(snowy ? '#fbf6f3' : '#6b4236', () => { c.moveTo(hx - 5, hy - 15); c.lineTo(hx + 12, hy - 31); c.lineTo(hx + 24, hy - 31); c.lineTo(hx + 38, hy - 15); });
    ink(.9, .55, () => { c.moveTo(hx - 5, hy - 15); c.lineTo(hx + 12, hy - 31); c.lineTo(hx + 24, hy - 31); c.lineTo(hx + 38, hy - 15); c.closePath(); c.moveTo(hx, hy - 15); c.lineTo(hx, hy + 1); c.lineTo(hx + 32, hy + 1); c.lineTo(hx + 32, hy - 15); });
    const ground = hill(328, 16, 44, .5);
    if (!snowy) for (let i = 0; i < 230; i++) {
      const x = roll() * W, y = ground(x) + 3 + roll() * 40, petal = season === 'autumn' || season === 'spring' && i % 3 === 0;
      if (petal) fill(land.leaf[i % 4], () => c.ellipse(x, y, 1.9, 1, roll() * 3, 0, 7));
      else ink(.8, 0, () => {}), c.strokeStyle = i % 2 ? '#fff6c855' : '#2f55304d', c.beginPath(), c.moveTo(x, y), c.quadraticCurveTo(x + .5, y - 3, x + (roll() - .5) * 4, y - 5), c.stroke();
    }

    // 창가의 큰 나무
    // 가지를 먼저 다 모은 뒤 먹선, 껍질, 볕, 눈 순서로 겹쳐 칠한다
    const tips = [], limbs = [];
    const branch = (x, y, angle, len, thick, depth) => {
      const bend = angle + (roll() - .5) * .3, ex = x + Math.cos(bend) * len, ey = y + Math.sin(bend) * len;
      limbs.push([x, y, x + Math.cos(angle) * len * .5, y + Math.sin(angle) * len * .5, ex, ey, thick]);
      if (depth < 4) tips.push([ex, ey]);
      if (depth) for (const d of [-.42, .4]) branch(ex, ey, bend + d + (roll() - .5) * .3, len * (.7 + roll() * .16), thick * .64, depth - 1);
    };
    branch(48, 346, -1.5, 76, 13, 6);
    c.lineCap = 'round';
    const limb = (color, grow, dx, dy, least = 0) => { c.strokeStyle = color; for (const [x, y, mx, my, ex, ey, w] of limbs) { if (w < least) continue; c.lineWidth = Math.max(.6, grow(w)); c.beginPath(); c.moveTo(x + dx * w, y + dy * w); c.quadraticCurveTo(mx + dx * w, my + dy * w, ex + dx * w * .6, ey + dy * w * .6); c.stroke(); } };
    limb('#38262a', w => w + 1.3, 0, 0); limb(land.bark[0], w => w * .95, 0, 0); limb(land.bark[1], w => w * .34, .2, 0, 2);
    if (snowy) limb('#fbf4f1', w => w * .4, -.12, -.34, 1);
    if (land.leaf.length) {
      const big = season === 'summer' ? 5 : 3, puffs = tips.flatMap(([x, y]) => Array.from({ length: season === 'summer' ? 7 : 5 }, () => [x + (roll() - .5) * 20, y + (roll() - .5) * 18, 2 + roll() * big, roll() * 3, Math.floor(roll() * 4)]));
      const leaf = (x, y, r, turn, color) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, r, r * .7, turn, 0, 7); c.fill(); };
      for (const [x, y, r, turn] of puffs) leaf(x + .3, y + .5, r + .8, turn, season === 'summer' ? '#1f3f2a' : season === 'spring' ? '#a9606f' : '#7a3222');
      for (const [x, y, r, turn, k] of puffs) leaf(x, y, r, turn, land.leaf[k]);
      for (const [x, y, r, turn, k] of puffs) if (k % 2) leaf(x - r * .2, y - r * .25, r * .45, turn, season === 'summer' ? '#a9cc74' : '#fff3da99');
    }
    c.globalAlpha = 1;

    // 시간과 날씨에 따른 빛
    if (light === 'night') { const g = c.createLinearGradient(0, 40, 0, 230); g.addColorStop(0, 'rgba(16,22,54,.12)'); g.addColorStop(1, 'rgba(16,22,54,.6)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (light === 'dusk') { c.fillStyle = 'rgba(150,70,90,.1)'; c.fillRect(0, 0, W, H); }
    if (sky.dull && light === 'day') { c.fillStyle = 'rgba(110,122,134,.26)'; c.fillRect(0, 0, W, H); }
    if (light !== 'day') {
      const g = c.createRadialGradient(hx + 12, hy - 8, 0, hx + 12, hy - 8, 26);
      g.addColorStop(0, '#ffc86a99'); g.addColorStop(1, '#ffc86a00'); c.fillStyle = g; c.fillRect(hx - 20, hy - 40, 66, 66);
    }
    fill(light === 'day' ? '#4c4038' : '#ffd98a', () => { c.rect(hx + 5, hy - 12, 7, 7); c.rect(hx + 19, hy - 12, 7, 7); });
    if (kind === 'fog' || kind === 'snow' || kind === 'rain') {
      const g = c.createLinearGradient(0, 90, 0, H), tone = light === 'night' ? '70,80,100' : '218,224,228', a = kind === 'fog' ? .85 : .3 * (power ?? .6);
      g.addColorStop(0, `rgba(${tone},0)`); g.addColorStop(.55, `rgba(${tone},${a})`); g.addColorStop(1, `rgba(${tone},${a * .55})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  }

  function scatter() {
    const { season, kind, power = 0 } = look, r = Math.random;
    const make = (count, one) => Array.from({ length: count }, one);
    bits = SKY[kind].snow ? make(50 + power * 130, () => ({ x: r() * W, y: r() * H, z: .4 + r(), s: r() * 7 }))
      : SKY[kind].rain ? make(40 + power * 130, () => ({ x: r() * W, y: r() * H, z: .5 + r() * .8 }))
      : season === 'spring' ? make(16, () => ({ x: r() * W, y: r() * H, z: .5 + r() * .7, s: r() * 7 }))
      : season === 'autumn' ? make(12, () => ({ x: r() * W, y: r() * H, z: .6 + r() * .7, s: r() * 7 })) : [];
    drops = SKY[kind].rain ? make(26 + power * 24, () => ({ x: r() * W, y: r() * H, r: .9 + r() * 1.9, v: r() < .22 ? 4 + r() * 14 : 0 })) : [];
  }

  function draw(dt) {
    const { season, light, kind, power = 0 } = look, t = performance.now() / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scenery, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (SKY[kind].snow) {
      ctx.fillStyle = light === 'night' ? '#dfe7f5' : '#fff';
      for (const b of bits) {
        b.y += (16 + b.z * 22) * dt; b.x += Math.sin(t * .8 + b.s) * 7 * dt + 3 * dt;
        if (b.y > H + 4) { b.y = -4; b.x = Math.random() * W; }
        if (b.x > W + 4) b.x = -4;
        ctx.globalAlpha = .45 + b.z * .35; ctx.beginPath(); ctx.arc(b.x, b.y, b.z * 1.7, 0, 7); ctx.fill();
      }
    } else if (SKY[kind].rain) {
      ctx.strokeStyle = light === 'night' ? '#aebbd0' : '#eef4f8';
      for (const b of bits) {
        b.y += (330 + b.z * 190) * dt; b.x -= 26 * dt;
        if (b.y > H) { b.y = -16; b.x = Math.random() * (W + 24); }
        ctx.globalAlpha = .2 + b.z * .22; ctx.lineWidth = b.z * .9;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + 1.2, b.y - 9 - b.z * 7); ctx.stroke();
      }
      for (const d of drops) {        // 유리에 맺힌 물방울
        if (d.v) { d.y += d.v * dt; if (d.y > H + 3) { d.y = -3; d.x = Math.random() * W; } ctx.globalAlpha = .22; ctx.strokeStyle = '#fff'; ctx.lineWidth = d.r * .7; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - 16); ctx.stroke(); }
        ctx.globalAlpha = .5; ctx.fillStyle = '#dfe9ee'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 1.25, 0, 0, 7); ctx.fill();
        ctx.globalAlpha = .9; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(d.x - d.r * .3, d.y - d.r * .4, d.r * .32, 0, 7); ctx.fill();
      }
    } else for (const b of bits) {    // 봄 꽃잎, 가을 낙엽
      b.y += (9 + b.z * 13) * dt; b.x += (8 + Math.sin(t + b.s) * 12) * dt;
      if (b.y > H + 5) { b.y = -5; b.x = Math.random() * W; }
      if (b.x > W + 5) b.x = -5;
      ctx.fillStyle = LAND[season].leaf[Math.floor(b.s) % 3]; ctx.globalAlpha = light === 'night' ? .4 : .95;
      ctx.beginPath(); ctx.ellipse(b.x, b.y, b.z * 3, b.z * 1.7 * Math.abs(Math.sin(t * 1.4 + b.s)) + .4, t * .6 + b.s, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (kind === 'storm') {
      if (!flash && Math.random() < dt / 11) flash = .34;
      if (flash) { ctx.fillStyle = `rgba(235,240,255,${flash})`; ctx.fillRect(0, 0, W, H); flash = Math.max(0, flash - dt * .9); }
    }
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function loop(t) {
    frame = 0;
    if (!playing || !look) return;
    if (t - last >= 30) { draw(Math.min(.06, (t - last) / 1000)); last = t; }      // 1초에 30장이면 충분하다
    if (bits.length && !calm.matches) frame = requestAnimationFrame(loop);
  }
  const run = () => { if (!frame && playing) frame = requestAnimationFrame(loop); };

  return {
    size(width) {
      const next = Math.min(3.6, width / W * Math.min(2, devicePixelRatio || 1) * 1.5);
      if (Math.abs(next - scale) < .01 && canvas.width > 1) return;
      scale = next; canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
      if (look) { paint(); last = 0; run(); }
    },
    show(next) {
      if (JSON.stringify(next) === JSON.stringify(look)) return;
      look = next; paint(); scatter(); last = 0; run();
    },
    play(on) { playing = on; last = 0; if (on) run(); else if (frame) { cancelAnimationFrame(frame); frame = 0; } },
  };
})();
