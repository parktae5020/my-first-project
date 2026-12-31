// 나무, 가죽, 천, 종이 무늬. 화면을 그릴 때마다 계산하면 느려서, 처음에 한 번만 그림으로 만들어 둔다.
(() => {
  const svg = (w, h, filter) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><filter id="f" x="0" y="0" width="100%" height="100%">${filter}</filter><rect width="${w}" height="${h}" filter="url(#f)"/></svg>`;
  const noise = (freq, octaves, seed) => `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>`;
  const wood = '<feColorMatrix values="0 0 0 0 .07 0 0 0 0 .03 0 0 0 0 .01 0 0 0 1.1 -.42"/>';
  const bumpy = depth => `<feDiffuseLighting surfaceScale="${depth}" lighting-color="#fff"><feDistantLight azimuth="225" elevation="50"/></feDiffuseLighting>`;

  // [이름, 너비, 높이, 필터, 올록볼록 세기(0이면 그대로)]
  const list = [
    ['--grain', 900, 300, noise('.004 .11', 4, 11) + wood, 0],
    ['--grain-v', 300, 900, noise('.11 .004', 4, 11) + wood, 0],
    ['--leather', 360, 360, noise('.15', 3, 4).replace('fractalNoise', 'turbulence') + bumpy(3), .5],
    ['--patina', 400, 600, noise('.009 .006', 4, 21) + '<feColorMatrix values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1"/>', .75],
    ['--paper-tex', 200, 200, noise('.5', 2, 9) + bumpy(.7), .5],
  ];

  const publish = (name, canvas) => canvas.toBlob(blob => {
    if (blob) document.documentElement.style.setProperty(name, `url("${URL.createObjectURL(blob)}")`);
  });
  const sheet = (w, h) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    return [canvas, canvas.getContext('2d')];
  };
  // 밝고 어두운 정도를 투명한 흰색과 검은색으로 바꿔, 어떤 색 위에도 얹을 수 있게 한다
  function emboss(ctx, w, h, power) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i];
    const mean = sum / (d.length / 4);
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i] - mean) * power;
      d[i] = d[i + 1] = d[i + 2] = v > 0 ? 255 : 0;
      d[i + 3] = Math.min(150, Math.abs(v) * (v > 0 ? .7 : 1.2));
    }
    ctx.putImageData(img, 0, 0);
  }

  for (const [name, w, h, filter, power] of list) {
    const img = new Image();
    img.onload = () => {
      try {
        const [canvas, ctx] = sheet(w, h);
        ctx.drawImage(img, 0, 0);
        if (power) emboss(ctx, w, h, power);
        publish(name, canvas);
      } catch { /* 무늬 없이도 쓸 수 있다 */ }
    };
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svg(w, h, filter));
  }

  // 금박 장식. 무늬 하나를 그려 두고 책마다 다시 쓴다
  const gold = '<defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset=".35" stop-color="#d3a24a"/><stop offset=".55" stop-color="#fbe5a4"/><stop offset=".8" stop-color="#b8842f"/><stop offset="1" stop-color="#f1d58c"/></linearGradient></defs>';
  const art = body => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 100 100">${gold}<g fill="none" stroke="#1a0d05" stroke-opacity=".55" stroke-width="2.6" stroke-linecap="round" transform="translate(.9 1.2)">${body}</g><g fill="none" stroke="url(#g)" stroke-width="2.6" stroke-linecap="round">${body}</g></svg>`;
  const spin = (count, body) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${i * 360 / count} 50 50)">${body}</g>`).join('');
  const leaf = 'M50 46C40 36 41 22 50 10C59 22 60 36 50 46z';
  const scroll = '<path d="M8 92V30C8 14 20 8 30 14C38 19 34 31 26 28C21 26 23 20 27 21M8 92"/><path d="M8 30C8 60 20 66 30 60M8 8H70C86 8 92 20 86 30C81 38 69 34 72 26C74 21 80 23 79 27M8 8V92"/><path d="M14 14C34 20 44 34 46 46C34 44 20 34 14 14z"/><path d="M22 22L40 40M46 46C58 46 66 40 66 32M46 46C46 58 40 66 32 66"/><circle cx="52" cy="52" r="2.6"/>';
  const ornaments = {
    '--fleuron': spin(4, `<path d="${leaf}"/><path d="M50 40V22"/><path d="M58 42C66 40 70 34 67 28C64 25 60 28 62 32"/>`) + '<circle cx="50" cy="50" r="4"/>',
    '--medal': spin(8, '<path d="M50 40C43 32 44 24 50 16C56 24 57 32 50 40z"/><path d="M50 12V5M56 14C62 13 65 8 62 4"/>') + '<circle cx="50" cy="50" r="8"/><circle cx="50" cy="50" r="3"/><circle cx="50" cy="50" r="38" stroke-width="1.2"/>',
    '--corner-tl': scroll, '--corner-tr': `<g transform="translate(100 0) scale(-1 1)">${scroll}</g>`,
    '--corner-bl': `<g transform="translate(0 100) scale(1 -1)">${scroll}</g>`, '--corner-br': `<g transform="rotate(180 50 50)">${scroll}</g>`,
  };
  for (const [name, body] of Object.entries(ornaments)) {
    const img = new Image();
    img.onload = () => { const [canvas, ctx] = sheet(240, 240); ctx.drawImage(img, 0, 0); publish(name, canvas); };
    img.src = 'data:image/svg+xml,' + encodeURIComponent(art(body));
  }

  // 천: 가로실과 세로실을 엇갈려 짠 무늬
  const [canvas, ctx] = sheet(120, 120);
  const rnd = () => Math.random(), rows = Array.from({ length: 60 }, rnd), cols = Array.from({ length: 60 }, rnd);
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
    const over = (x + y) % 2, v = over ? .05 + cols[x] * .13 : -.08 - rows[y] * .16;
    ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v + rnd() * .05})` : `rgba(0,0,0,${-v + rnd() * .06})`;
    ctx.fillRect(x * 2, y * 2, 2, 2);
  }
  publish('--linen', canvas);
})();
