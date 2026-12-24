(() => {
  document.documentElement.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIn = t => t * t * t;
  let rs = 7; // stały generator losowy: lód wygląda tak samo przy każdym wejściu
  const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;

  $('#year').textContent = new Date().getFullYear();

  /* ---------- logo: wierny wektor z logo.jpg, wstawiany w kilka miejsc ---------- */
  const logoTpl = $('#logo-svg');
  $$('[data-logo]').forEach(slot => slot.appendChild(logoTpl.content.cloneNode(true)));

  /* ---------- "Gryź lód!": litery w dwóch kopiach (nad i pod wodą) ---------- */
  const bite = $('.bite');
  const biteChars = [];
  {
    const text = bite.dataset.bite;
    const above = $('.bite__above', bite), below = $('.bite__below', bite), rip = $('.bite__ripples', bite);
    [...text].forEach((ch, i) => {
      const pair = [above, below].map(line => {
        const s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i);
        const inner = document.createElement('span'); inner.className = 'ch__in'; inner.textContent = ch === ' ' ? ' ' : ch;
        s.appendChild(inner); line.appendChild(s); return s;
      });
      const r = document.createElement('span'); rip.appendChild(r);
      // trzy krople na literę: kierunek i wysokość lotu stałe, żeby przewijanie w obie strony dawało to samo
      const drops = [-1, 0, 1].map(k => {
        const d = document.createElement('i'); d.className = 'bite__drop'; rip.appendChild(d);
        return { el: d, dx: k * (14 + Math.random() * 14), hgt: 40 + Math.random() * 50, size: 4 + Math.random() * 4 };
      });
      biteChars.push({ els: pair, ripple: r, drops, space: ch === ' ' });
    });
  }
  function placeRipples() {
    biteChars.forEach(c => {
      const x = c.els[0].offsetLeft + c.els[0].offsetWidth / 2;
      c.ripple.style.left = `${x}px`;
      c.drops.forEach(d => { d.el.style.left = `${x}px`; d.el.style.width = d.el.style.height = `${d.size}px`; });
    });
  }
  const sub = $('.under__sub');
  let slammed = false;
  const backOut = t => { const s = 1.6; t -= 1; return t * t * ((s + 1) * t + s) + 1; };

  /* ---------- zaproszenie: podział na słowa ---------- */
  const invite = $('[data-words]');
  const words = [];
  {
    const text = invite.textContent.trim();
    invite.setAttribute('aria-label', text);
    invite.textContent = '';
    text.split(/\s+/).forEach((w, i, arr) => {
      const s = document.createElement('span');
      s.className = 'w'; s.setAttribute('aria-hidden', 'true'); s.textContent = w;
      if (/^[A-ZĄĆĘŁŃÓŚŹŻ.]{3,}$/.test(w)) s.classList.add('w--club');
      invite.appendChild(s);
      if (i < arr.length - 1) invite.appendChild(document.createTextNode(' '));
      words.push(s);
    });
    if (reduce) words.forEach(w => w.classList.add('on'));
  }

  /* =========================================================
     LÓD: tekstura tafli + podział na kry (diagram Woronoja).
     Pęknięcia biegną od przerębla po krawędziach kier,
     potem kry toną: maleją, ciemnieją i obracają się.
     ========================================================= */
  const hero = $('.hero');
  const stage = $('.hero__stage');
  const iceCv = $('#ice');
  const ictx = iceCv.getContext('2d');
  const hole = $('#hole');
  const under = $('.under');
  const hint = $('.hero__hint');
  let W = 0, H = 0, DPR = 1, tex = null, cells = [], edges = [], C = { x: 0, y: 0 }, holeR = 0, maxD = 1;
  let intro = reduce ? 1 : 0, introStart = 0, lastP = -1;

  function makeTexture() {
    const c = document.createElement('canvas');
    c.width = W * DPR; c.height = H * DPR;
    const g = c.getContext('2d');
    g.scale(DPR, DPR);
    // tafla: chłodny gradient
    let gr = g.createLinearGradient(0, 0, W * .3, H);
    gr.addColorStop(0, '#f7fcff'); gr.addColorStop(.45, '#e3f3fb'); gr.addColorStop(1, '#c6e3f3');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // głębsze, zamarznięte smugi
    g.save(); g.filter = 'blur(40px)';
    for (let i = 0; i < 7; i++) {
      g.fillStyle = `rgba(${40 + rnd() * 40}, ${110 + rnd() * 40}, ${160 + rnd() * 40}, ${.06 + rnd() * .08})`;
      g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 120 + rnd() * 260, 40 + rnd() * 120, rnd() * 3, 0, 7); g.fill();
    }
    g.restore();
    // ziarno lodu
    const n = document.createElement('canvas'); n.width = Math.ceil(W / 2); n.height = Math.ceil(H / 2);
    const nc = n.getContext('2d'); const id = nc.createImageData(n.width, n.height);
    for (let i = 0; i < id.data.length; i += 4) { const v = 180 + rnd() * 75; id.data[i] = v; id.data[i + 1] = v + 5; id.data[i + 2] = 255; id.data[i + 3] = rnd() * 40; }
    nc.putImageData(id, 0, 0);
    g.globalAlpha = .5; g.drawImage(n, 0, 0, W, H); g.globalAlpha = 1;
    // rysy po łyżwach i wietrze
    for (let i = 0; i < 55; i++) {
      const x = rnd() * W, y = rnd() * H, a = -.45 + (rnd() - .5) * .5, l = 40 + rnd() * 260;
      g.strokeStyle = rnd() > .5 ? `rgba(255,255,255,${.15 + rnd() * .35})` : `rgba(70,130,170,${.06 + rnd() * .12})`;
      g.lineWidth = rnd() * 1.1 + .2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    // uwięzione pęcherzyki powietrza
    for (let i = 0; i < 35; i++) {
      const r = rnd() * 3.5 + .6;
      g.strokeStyle = `rgba(255,255,255,${.25 + rnd() * .4})`; g.lineWidth = .7;
      g.beginPath(); g.arc(rnd() * W, rnd() * H, r, 0, 7); g.stroke();
    }
    // włoskowate rysy w lodzie, rozchodzące się od przerębla
    for (let i = 0; i < 18; i++) {
      let a = rnd() * Math.PI * 2, r = holeR * (1.1 + rnd() * 3.5);
      let x = C.x + Math.cos(a) * r, y = C.y + Math.sin(a) * r;
      g.strokeStyle = `rgba(255,255,255,${.35 + rnd() * .4})`; g.lineWidth = .6 + rnd() * .6;
      g.beginPath(); g.moveTo(x, y);
      const steps = 3 + Math.floor(rnd() * 5);
      for (let s = 0; s < steps; s++) { a += (rnd() - .5) * .9; const l = 10 + rnd() * 34; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); }
      g.stroke();
    }
    // napis wyryty w lodzie
    const top = C.y + holeR + Math.max(30, H * .045);
    const fs = Math.min(W * .085, H * .11, 130);
    g.font = `900 ${fs}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'top';
    const engrave = (t, y, size) => {
      g.font = `900 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(t, W / 2, y + 2);           // światło na krawędzi rowka
      g.fillStyle = 'rgba(14,52,80,.82)'; g.fillText(t, W / 2, y);                  // rowek
    };
    engrave('WARSZAWSKI KLUB', top, fs);
    engrave('ROGATEGO MORSA', top + fs * .92, fs);
    g.font = `500 ${Math.max(12, fs * .17)}px "Barlow Condensed", sans-serif`;
    g.letterSpacing = `${fs * .04}px`;
    g.fillStyle = 'rgba(14,52,80,.7)';
    g.fillText('MORSOWANIE NA 100% ORAZ NIESAMOWITA ZABAWA ZIMNEM', W / 2, top + fs * 1.95);
    g.letterSpacing = '0px';
    // winieta: krawędzie tafli ciemniejsze
    gr = g.createRadialGradient(W / 2, H * .45, Math.min(W, H) * .3, W / 2, H * .5, Math.max(W, H) * .8);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,80,120,.16)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return c;
  }

  // komórki Woronoja: przycinanie prostokąta półpłaszczyznami
  function clipPoly(poly, px, py, nx, ny) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = (a[0] - px) * nx + (a[1] - py) * ny, db = (b[0] - px) * nx + (b[1] - py) * ny;
      if (da <= 0) out.push(a);
      if ((da < 0) !== (db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  // łamana krawędź: punkty pośrednie przesunięte w poprzek, zależne tylko od końców odcinka,
  // więc obie kry dzielące krawędź dostają ten sam kształt
  const key = p => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
  function jagSeg(a, b) {
    const ka = key(a), kb = key(b), flip = ka > kb;
    const [p, q] = flip ? [b, a] : [a, b];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 18) return [];
    const nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
    const n = len > 160 ? 3 : len > 80 ? 2 : 1, out = [];
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), h = hash(ka + '|' + kb + '|' + i) - .5;
      const off = h * Math.min(len * .08, 12);
      out.push([p[0] + (q[0] - p[0]) * t + nx * off, p[1] + (q[1] - p[1]) * t + ny * off]);
    }
    return flip ? out.reverse() : out;
  }
  function jagged(poly) {
    const out = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; out.push(a, ...jagSeg(a, b)); });
    return out;
  }
  function buildCells() {
    rs = 7;
    const seeds = [];
    const far = Math.hypot(W, H);
    // duże kry tuż przy przerębli (bez drobnych odłamków)
    const ringN = 5 + Math.floor(rnd() * 2);
    for (let i = 0; i < ringN; i++) {
      const a = i / ringN * Math.PI * 2 + rnd() * .45, r = holeR * (1.5 + rnd() * .45);
      seeds.push([C.x + Math.cos(a) * r, C.y + Math.sin(a) * r]);
    }
    // kilka promienistych szczelin i duże kry, jak na prawdziwym stawie
    const spokes = 5 + Math.floor(rnd() * 2);
    for (let s = 0; s < spokes; s++) {
      const base = s / spokes * Math.PI * 2 + (rnd() - .5) * .45;
      let r = holeR * (2.3 + rnd() * .5);
      while (r < far * .8) {
        const a = base + (rnd() - .5) * .16 + Math.sin(r * .01) * .04;
        seeds.push([C.x + Math.cos(a) * r, C.y + Math.sin(a) * r]);
        r *= 1.8 + rnd() * .7;
      }
    }
    // tylko kilka dodatkowych, dużych kier
    const extra = W < 700 ? 2 : 4;
    for (let k = 0, guard = 0; k < extra && guard < 3000; guard++) {
      const x = rnd() * W, y = rnd() * H;
      const d = Math.hypot(x - C.x, y - C.y);
      if (d < holeR * 2.4 || seeds.some(s => Math.hypot(s[0] - x, s[1] - y) < 110 + d * .16)) continue;
      seeds.push([x, y]); k++;
    }
    const rect = [[-2, -2], [W + 2, -2], [W + 2, H + 2], [-2, H + 2]];
    cells = seeds.map((s, i) => {
      let poly = rect;
      seeds.forEach((o, j) => {
        if (i === j) return;
        const mx = (s[0] + o[0]) / 2, my = (s[1] + o[1]) / 2;
        poly = clipPoly(poly, mx, my, o[0] - s[0], o[1] - s[1]);
      });
      poly = jagged(poly);
      // środek ciężkości
      let cx = 0, cy = 0; poly.forEach(p => { cx += p[0]; cy += p[1]; }); cx /= poly.length; cy /= poly.length;
      const d = Math.hypot(cx - C.x, cy - C.y);
      return { poly, cx, cy, d, rot: (rnd() - .5) * 18, jitter: rnd() * .22, dir: Math.atan2(cy - C.y, cx - C.x) };
    }).filter(c => c.poly.length > 2);
    // drugie pęknięcie: kra łamie się mniej więcej w poprzek promienia, połówki toną osobno
    const centroid = poly => { let x = 0, y = 0; poly.forEach(p => { x += p[0]; y += p[1]; }); return [x / poly.length, y / poly.length]; };
    const area = poly => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    cells.forEach(c => {
      c.halves = null;
      if (area(c.poly) < 15000) return;
      const ang = c.dir + Math.PI / 2 + (rnd() - .5) * 1.1;
      const nx = Math.cos(ang + Math.PI / 2), ny = Math.sin(ang + Math.PI / 2);
      const px = c.cx + (rnd() - .5) * 14, py = c.cy + (rnd() - .5) * 14;
      const A = clipPoly(c.poly, px, py, nx, ny), B = clipPoly(c.poly, px, py, -nx, -ny);
      if (A.length < 3 || B.length < 3) return;
      c.split = [[px - Math.cos(ang) * 400, py - Math.sin(ang) * 400], [px + Math.cos(ang) * 400, py + Math.sin(ang) * 400]];
      c.halves = [A, B].map((poly, k) => {
        const [hx, hy] = centroid(poly);
        return { poly, cx: hx, cy: hy, dir: Math.atan2(hy - c.cy, hx - c.cx), rot: (rnd() - .5) * 24, lag: k ? .08 + rnd() * .12 : 0 };
      });
    });
    maxD = Math.max(...cells.map(c => c.d)) || 1;
    // krawędzie do rysowania pęknięć (bez krawędzi ekranu)
    edges = [];
    cells.forEach(c => c.poly.forEach((a, i) => {
      const b = c.poly[(i + 1) % c.poly.length];
      if ((a[0] < 0 && b[0] < 0) || (a[1] < 0 && b[1] < 0) || (a[0] > W && b[0] > W) || (a[1] > H && b[1] > H)) return;
      const da = Math.hypot(a[0] - C.x, a[1] - C.y), db = Math.hypot(b[0] - C.x, b[1] - C.y);
      const ang = Math.atan2((a[1] + b[1]) / 2 - C.y, (a[0] + b[0]) / 2 - C.x);
      const k = 1 + .32 * Math.sin(ang * 3 + 1.7) + .18 * Math.sin(ang * 7 + .4) + (hash(key(a) + key(b)) - .5) * .25;
      // promieniowa czy poprzeczna: kąt krawędzi względem kierunku od przerębla
      const ex = b[0] - a[0], ey = b[1] - a[1], el = Math.hypot(ex, ey) || 1;
      const radial = Math.abs((ex * Math.cos(ang) + ey * Math.sin(ang)) / el) > .6;
      const e = da < db ? { a, b, da: da * k, db: db * k, radial } : { a: b, b: a, da: db * k, db: da * k, radial };
      // drobne odgałęzienia: krótkie, łamane rysy odchodzące od pęknięcia
      e.br = [];
      if (hash(key(a) + 'br') > .9 && el > 70) {
        const t = .25 + hash(key(b) + 'bt') * .5, side = hash(key(a) + key(b) + 's') > .5 ? 1 : -1;
        let bx = e.a[0] + (e.b[0] - e.a[0]) * t, by = e.a[1] + (e.b[1] - e.a[1]) * t;
        let ang = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) + side * (.5 + hash(key(a) + 'ang') * .6);
        const pts = [[bx, by]];
        for (let s = 0; s < 3; s++) { ang += (hash(key(b) + s) - .5) * .7; const l = 6 + hash(key(a) + s) * 14; bx += Math.cos(ang) * l; by += Math.sin(ang) * l; pts.push([bx, by]); }
        e.br = pts; e.bt = t;
      }
      edges.push(e);
    }));
  }

  // krople rozbryzgu: stałe parametry, żeby przewijanie w obie strony dawało ten sam obraz
  const drops = Array.from({ length: 26 }, () => ({ a: rnd() * Math.PI * 2, speed: .4 + rnd() * .9, r: 1.5 + rnd() * 4, delay: rnd() * .25, white: rnd() > .35 }));
  function layoutIce() {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height; DPR = Math.min(devicePixelRatio || 1, W < 700 ? 1.5 : 1.75);
    iceCv.width = W * DPR; iceCv.height = H * DPR;
    const h = hole.getBoundingClientRect();
    C = { x: h.left - r.left + h.width / 2, y: h.top - r.top + h.height / 2 };
    holeR = h.width * .5;
    buildCells();
    tex = makeTexture();
    lastP = -1;
    drawIce(heroP());
  }

  function polyPath(ctx, poly) { ctx.beginPath(); poly.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }

  function drawPiece(ctx, poly, cx, cy, ox, oy, rot, s, tilt, dark, alpha, rim) {
    // bok tafli (grubość lodu) widoczny, gdy kra siada i się przechyla
    const th = (1 - tilt) * 60 + (1 - s) * 10;
    if (th > .8) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx + ox, cy + oy + th);
      ctx.rotate(rot); ctx.scale(s, s * tilt); ctx.translate(-cx, -cy);
      polyPath(ctx, poly);
      ctx.fillStyle = `rgba(${150 - dark * 90 | 0},${205 - dark * 60 | 0},${232 - dark * 30 | 0},.95)`; ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx + ox, cy + oy);
    ctx.rotate(rot);
    ctx.scale(s, s * tilt);
    ctx.translate(-cx, -cy);
    polyPath(ctx, poly);
    ctx.save(); ctx.clip();
    ctx.drawImage(tex, 0, 0, W, H);
    if (dark > 0) { ctx.fillStyle = `rgba(10,111,166,${dark * .55})`; ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = `rgba(255,255,255,${rim})`; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
  }
  let seep = 0; // 0 = sucha rysa, 1 = szczelina pełna wody
  function crackPath(ctx, pts) { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); }
  function crackLine(ctx, a, b, br) {
    const pts = br || [a, b];
    // biały szron naprężeń wokół rysy
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 5;
    crackPath(ctx, pts); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.save(); ctx.translate(0, 1.2); crackPath(ctx, pts); ctx.stroke(); ctx.restore();
    // sama szczelina: najpierw ciemna kreska, potem wsiąka w nią woda i się poszerza
    ctx.strokeStyle = `rgba(${16 - 13 * seep | 0},${62 + 96 * seep | 0},${95 + 128 * seep | 0},${.6 + .3 * seep})`;
    ctx.lineWidth = br ? .9 : 1.2 + seep * 1.8;
    crackPath(ctx, pts); ctx.stroke();
  }

  function drawIce(p) {
    if (!tex) return;
    const ctx = ictx;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    // etap 1: promieniste pęknięcia strzelają gwiazdą od przerębla
    const rRad = holeR * 1.15 + intro * holeR * 1.1 + easeOut(clamp(p / .1)) * maxD * 1.1;
    // etap 2: poprzeczne pęknięcia łączą je w pajęczynę
    const rTan = easeOut(clamp((p - .05) / .13)) * maxD * 1.05;
    // etap 3: kry odrywają się od środka, pękają drugi raz i toną
    const breakP = clamp((p - .15) / .62);

    seep = clamp((p - .1) / .07);
    if (breakP <= 0) {
      ctx.drawImage(tex, 0, 0, W, H);
      edges.forEach(e => {
        const r = e.radial ? rRad : rTan;
        if (e.da > r) return;
        const t = clamp((r - e.da) / Math.max(1, e.db - e.da));
        crackLine(ctx, e.a, [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t]);
        if (e.br.length && t > e.bt) {           // odgałęzienie rośnie, gdy główna rysa je minie
          const k = clamp((t - e.bt) / .3), n = 1 + Math.round((e.br.length - 1) * k);
          crackLine(ctx, null, null, e.br.slice(0, n + 1));
        }
      });
      return;
    }
    // rozbryzg: krople wylatują z przerębla, rosną (lecą ku nam) i opadają
    const sp = clamp(breakP / .45);
    if (sp > 0 && sp < 1) {
      for (const d of drops) {
        const t = clamp((sp - d.delay) / .7);
        if (t <= 0 || t >= 1) continue;
        const dist = holeR * (.4 + d.speed * t * 3.2);
        const x = C.x + Math.cos(d.a) * dist, y = C.y + Math.sin(d.a) * dist + t * t * 60;
        const z = Math.sin(Math.PI * t);                     // wysokość lotu: krople najpierw rosną, potem maleją
        const r = d.r * (.6 + z * 1.6);
        ctx.fillStyle = `rgba(${d.white ? '255,255,255' : '160,220,248'},${.9 * (1 - t)})`;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * (1 + z * .4), d.a, 0, 7); ctx.fill();
      }
    }
    for (const c of cells) {
      const life = clamp((breakP - (c.d / maxD) * .55 - c.jitter) / .45);
      if (life <= .05 || life >= .6) continue;
      const k = (life - .05) / .55;
      ctx.fillStyle = `rgba(255,255,255,${.85 * (1 - k)})`;
      for (let i = 0; i < 4; i++) {
        const a = c.dir + (i - 1.5) * .5, d = 18 + k * (40 + i * 12);
        const x = c.cx + Math.cos(a) * d - Math.cos(c.dir) * 40, y = c.cy + Math.sin(a) * d - Math.sin(c.dir) * 40 + k * k * 30;
        ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x + 3, y + 1); ctx.lineTo(x - 1, y + 3); ctx.closePath(); ctx.fill();
      }
    }
    for (const c of cells) {
      const life = clamp((breakP - (c.d / maxD) * .55 - c.jitter) / .45);
      // jeszcze stoi: tylko szczelina dookoła
      if (life <= 0) { drawPiece(ctx, c.poly, c.cx, c.cy, 0, 0, 0, .995, 1, 0, 1, .9); continue; }
      const settle = clamp(life / .22);
      if (life < .22 || !c.halves) {
        // kra siada i przechyla się, w środku rysuje się drugie pęknięcie
        const e = c.halves ? 0 : easeIn(clamp((life - .22) / .78));
        const s = 1 - settle * .03 - e * .22, push = (6 * settle + 30 * e);
        drawPiece(ctx, c.poly, c.cx, c.cy, Math.cos(c.dir) * push, Math.sin(c.dir) * push + e * e * 40,
          c.rot * e * Math.PI / 180, s, 1 - settle * .04 - e * .12, settle * .12 + e * .42, 1 - easeIn(e) * .85, .9 * (1 - e));
        if (c.halves && settle > .25) {
          const k = clamp((settle - .25) / .75), [sa, sb] = c.split;
          ctx.save(); polyPath(ctx, c.poly); ctx.clip();
          const mx = (sa[0] + sb[0]) / 2, my = (sa[1] + sb[1]) / 2;
          crackLine(ctx, [mx - (mx - sa[0]) * k, my - (my - sa[1]) * k], [mx + (sb[0] - mx) * k, my + (sb[1] - my) * k]);
          ctx.restore();
        }
        continue;
      }
      // dwie połówki toną osobno
      for (const h of c.halves) {
        const e = easeIn(clamp((life - .22 - h.lag) / (.78 - h.lag))) * .45 + easeOut(clamp((life - .22 - h.lag) / (.78 - h.lag))) * .55;
        if (e >= .999) continue;
        const push = 6 + e * 34;
        const ox = Math.cos(c.dir) * push + Math.cos(h.dir) * e * 14, oy = Math.sin(c.dir) * push + Math.sin(h.dir) * e * 14 + e * e * 26;
        drawPiece(ctx, h.poly, h.cx, h.cy, ox, oy, h.rot * e * Math.PI / 180, .97 - e * .18, .95 - e * .28, .12 + e * .45, 1 - easeIn(e) * .85, .9 * (1 - e));
      }
    }
  }

  function heroP() {
    const r = hero.getBoundingClientRect();
    return clamp(-r.top / (r.height - innerHeight));
  }

  // start: delikatne pęknięcia wokół przerębla
  function introLoop(now) {
    if (!introStart) introStart = now;
    intro = easeOut(clamp((now - introStart - 900) / 1600));
    drawIce(shown.hero < 0 ? heroP() : shown.hero);
    if (intro < 1) requestAnimationFrame(introLoop);
  }

  /* ---------- 100%: sylwetka zanurza się od stóp po czubek głowy ---------- */
  const dive = $('.dive');
  const dv = {
    svg: $('.dive__svg'), dry: $('#dv-dry-rect'), wet: $('#dv-wet-path'), water: $('.dive__water'), surface: $('.dive__surface'),
    rings: $('.dive__rings'), bubbles: $('.dive__bubbles'), num: $('.dive__num'), steps: $$('.dive__steps li'),
  };
  const CX = 130, FEET = 545, HEAD = 12;               // współrzędne w viewBox 260 x 560
  // zanurza się dokładnie ten sam mors co w logo — klon wektora, bez rysowania od nowa
  $$('.dive-logo-slot').forEach(slot => {
    const logo = logoTpl.content.firstElementChild.cloneNode(true);
    logo.setAttribute('x', -105); logo.setAttribute('y', 12);
    logo.setAttribute('width', 470); logo.setAttribute('height', 531);
    slot.appendChild(logo);
    if (slot.classList.contains('dive-logo-slot--wet')) {
      const tint = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      tint.setAttribute('x', -320); tint.setAttribute('y', 0);
      tint.setAttribute('width', 900); tint.setAttribute('height', 560);
      tint.setAttribute('fill', 'rgba(3,158,223,.30)');
      slot.appendChild(tint);
    }
  });
  const NS = 'http://www.w3.org/2000/svg';
  const yAt = pctv => FEET - (FEET - HEAD) * pctv / 100;
  dv.rings.innerHTML = [0, 1, 2].map(() => `<ellipse cx="${CX}" cy="${HEAD}" rx="60" ry="9"/>`).join('');
  let diveLevel = 0, diveOn = false, bubbleT = 0;
  function waterPath(y, t) {
    const wy = x => y + Math.sin(x / 26 + t / 380) * 3.2 + Math.sin(x / 11 - t / 520) * 1.2;
    let d = `M-440 ${wy(-440)}`;
    for (let x = -440; x < 700; x += 20) d += `Q${x + 10} ${wy(x + 10)} ${x + 20} ${wy(x + 20)}`;
    return d;
  }
  function drawDive(t) {
    const y = yAt(diveLevel * 100);
    const top = waterPath(y, t);
    dv.surface.setAttribute('d', top);
    dv.water.setAttribute('d', `${top}L700 2400L-440 2400Z`);
    dv.wet.setAttribute('d', `${top}L700 2400L-440 2400Z`);
    dv.dry.setAttribute('height', Math.max(0, y + 2));
    const pctv = Math.round(diveLevel * 100);
    dv.num.textContent = pctv;
    dv.steps.forEach(li => li.classList.toggle('is-on', pctv >= +li.dataset.at));
    const full = pctv >= 100;
    dive.classList.toggle('is-full', full);
    // bąbelki z głowy, gdy jest pod wodą
    if (full && t - bubbleT > 260 && !reduce) {
      bubbleT = t;
      const c = document.createElementNS(NS, 'circle');
      const r = 2 + Math.random() * 4;
      c.setAttribute('cx', CX + (Math.random() - .5) * 44); c.setAttribute('cy', HEAD + 66); c.setAttribute('r', r);
      dv.bubbles.appendChild(c);
      c.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${(Math.random() - .5) * 30}px, -60px)`, opacity: 0 }], { duration: 1400 + Math.random() * 800, easing: 'ease-out' }).onfinish = () => c.remove();
    }
  }
  if (reduce) { diveLevel = 1; drawDive(0); }
  else new IntersectionObserver(([e]) => { diveOn = e.isIntersecting; if (diveOn) requestAnimationFrame(diveLoop); }).observe(dive);
  function diveLoop(t) { drawDive(t); if (diveOn) requestAnimationFrame(diveLoop); }

  /* ---------- przewijanie ---------- */
  const nav = $('#nav');
  const gFill = $('.gauge__fill'), gBubble = $('.gauge__bubble'), gTemp = $('.gauge__temp'), gDepth = $('.gauge__depth');
  const gauge = $('.gauge');
  const fogLines = [];
  const core = $('.core');
  const sections = $$('main section[id]');
  const links = $$('.nav__links a[href^="#"]');
  let lastY = scrollY, queued = false, scrollVel = 0;

  function frame() {
    queued = false;
    const y = scrollY, vh = innerHeight;
    scrollVel = y - lastY;
    const p = heroP();
    const hr = hero.getBoundingClientRect();

    target.hero = p;

    nav.classList.toggle('nav--glass', hr.bottom < 100);

    // termometr: głębokość i temperatura wody
    const max = document.documentElement.scrollHeight - vh;
    const dp = max > 0 ? y / max : 0;
    gFill.style.transform = `scaleY(${dp})`;
    gBubble.style.setProperty('--b', `${Math.max(0, dp * 100 - 4)}%`);
    gTemp.textContent = `${(4 - dp * 3.6).toFixed(1).replace('.', ',')}°C`;
    gDepth.textContent = `${(dp * 6).toFixed(1).replace('.', ',')} m`;

    // szron zarasta termometr, im głębiej
    gauge.style.setProperty('--gf', clamp(dp * 1.15).toFixed(3));

    // zaproszenie: słowa zapalają się
    if (!reduce) {
      const r = invite.getBoundingClientRect();
      const on = Math.round(clamp((vh * .85 - r.top) / (r.height + vh * .3)) * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < on));
    }

    // hasła piszą się palcem po zaparowanej szybie
    fogLines.forEach(l => {
      const r = l.getBoundingClientRect();
      l._target = reduce ? 1 : clamp((vh * .82 - r.top) / (vh * .32));
    });

    // 100%: poziom wody zależy od przewinięcia przypiętej sekcji
    const dr = dive.getBoundingClientRect();
    target.dive = easeOut(clamp(-dr.top / Math.max(1, dr.height - vh) * 1.15));

    // rdzeń lodowy w historii
    const cr = core.getBoundingClientRect();
    core.style.setProperty('--core', clamp((vh * .65 - cr.top) / cr.height).toFixed(3));

    const current = sections.findLast(s => s.getBoundingClientRect().top < vh * .4);
    links.forEach(a => a.classList.toggle('is-active', !!current && a.getAttribute('href') === '#' + current.id));
    lastY = y;
  }
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(frame); } }, { passive: true });

  /* ---------- wygładzanie: animacje płynnie doganiają przewijanie (bez skoków kółka myszy) ---------- */
  const target = { hero: 0, dive: 0 }, shown = { hero: -1, dive: 0 };
  const follow = (cur, to, k) => Math.abs(to - cur) < .0004 ? to : cur + (to - cur) * k;
  function applyHero(p) {
    drawIce(p);
    applyTilt(p);
    const s = clamp((p - .08) / .3);
    hole.style.transform = `translateY(${s * 14}vh) scale(${1 - s * .55})`;
    hole.style.filter = `blur(${s * 6}px) brightness(${1 - s * .5})`;
    hole.style.opacity = 1 - clamp((p - .2) / .2);
    under.style.opacity = easeOut(clamp((p - .34) / .1));
    // litery wypływają po kolei, z odbiciem
    const m = clamp((p - .36) / .4);
    const n = biteChars.length;
    let allUp = true;
    biteChars.forEach((c, i) => {
      const t = clamp((m - i / n * .55) / .45);
      const e = t <= 0 ? 0 : backOut(t);
      if (t < 1) allUp = false;
      c.els.forEach(el => el.style.setProperty('--e', e.toFixed(3)));
      // krąg na wodzie, gdy litera przebija powierzchnię (środek ruchu)
      const k = clamp((t - .25) / .6);
      c.ripple.style.setProperty('--o', c.space ? 0 : (Math.sin(Math.PI * k) * .9).toFixed(3));
      c.ripple.style.setProperty('--s', (.3 + k * 1.6).toFixed(3));
      // krople: wylatują w chwili przebicia powierzchni i spadają z powrotem
      const q = clamp((t - .2) / .5);
      c.drops.forEach(d => {
        const up = Math.sin(Math.PI * q);
        d.el.style.transform = `translate(${d.dx * q}px, ${-d.hgt * up}px)`;
        d.el.style.opacity = c.space || q <= 0 || q >= 1 ? 0 : (1 - q * .6).toFixed(3);
      });
    });
    bite.classList.toggle('is-up', allUp);
    // "albo grubo," z lewej, "albo wcale." z prawej, zderzenie na środku
    const sIn = easeOut(clamp((p - .62) / .22));
    sub.style.setProperty('--s', sIn.toFixed(3));
    if (sIn >= .999 && !slammed) { slammed = true; sub.classList.add('is-slam'); }
    if (sIn < .9 && slammed) { slammed = false; sub.classList.remove('is-slam'); }
    hint.style.visibility = p > .015 ? 'hidden' : '';
  }
  function smoothLoop() {
    if (!reduce) {
      if (shown.hero < .12) applyTilt(Math.max(0, shown.hero));
      const h = follow(shown.hero < 0 ? target.hero : shown.hero, target.hero, .09);
      if (h !== shown.hero) { shown.hero = h; applyHero(h); }
      diveLevel = shown.dive = follow(shown.dive, target.dive, .08);
      fogLines.forEach(l => {
        const cur = l._w ?? 0, to = l._target ?? 0, w = follow(cur, to, .07);
        if (w !== cur) { l._w = w; l.style.setProperty('--w', w.toFixed(4)); }
        if (w > .985) l.classList.add('is-done');
      });
    }
    requestAnimationFrame(smoothLoop);
  }

  /* ---------- krople na szybie pod literami ---------- */
  $$('[data-fog]').forEach(l => {
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const d = document.createElement('span');
      d.className = 'drip';
      d.style.left = `${8 + Math.random() * 84}%`;
      d.style.setProperty('--len', `${30 + Math.random() * 70}px`);
      d.style.setProperty('--dl', `${.2 + Math.random() * 1.6}s`);
      l.appendChild(d);
    }
  });

  /* ---------- pojawianie się ---------- */
  $$('.strike li').forEach((li, i) => li.style.setProperty('--d', `${1.2 + i * .16}s`));
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-in');
    $$('[data-count]', e.target).forEach(countUp);
    io.unobserve(e.target);
  }), { threshold: .35 });
  const revealables = $$('.captive, .strike, .pane, .check, .events, .core__item, .slab, .pond, .fine');
  revealables.forEach(el => reduce ? el.classList.add('is-in') : io.observe(el));

  function countUp(el) {
    const target = +el.dataset.count, fmt = n => n.toLocaleString('pl-PL');
    if (reduce) { el.textContent = fmt(target); return; }
    const t0 = performance.now();
    const tick = t => { const k = clamp((t - t0) / 1400); el.textContent = fmt(Math.round(target * easeOut(k))); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  /* ---------- wydarzenia: dziś / jutro, ukrywanie minionych ---------- */
  const now = new Date();
  const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  $$('.event').forEach(ev => {
    const start = new Date(ev.dataset.start);
    if (start.getTime() + (+ev.dataset.hours || 3) * 3600e3 < now) { ev.remove(); return; }
    const diff = Math.round((day0(start) - day0(now)) / 864e5);
    $('.event__day', ev).textContent = diff === 0 ? 'Dziś' : diff === 1 ? 'Jutro' : start.toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' });
    $('.event__time', ev).textContent = start.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    if (diff === 0) ev.classList.add('event--today');
  });
  if (!$('.event')) $('.events__empty').hidden = false;

  /* ---------- pogoda na Jelonkach (Open-Meteo, bez klucza) ---------- */
  const WMO = {
    0: 'Bezchmurnie', 1: 'Prawie bezchmurnie', 2: 'Częściowe zachmurzenie', 3: 'Pochmurno', 45: 'Mgła', 48: 'Mgła osadzająca szadź',
    51: 'Lekka mżawka', 53: 'Mżawka', 55: 'Gęsta mżawka', 56: 'Marznąca mżawka', 57: 'Marznąca mżawka',
    61: 'Słaby deszcz', 63: 'Deszcz', 65: 'Ulewa', 66: 'Marznący deszcz', 67: 'Marznący deszcz',
    71: 'Słaby śnieg', 73: 'Śnieg', 75: 'Śnieżyca', 77: 'Ziarna śniegu', 80: 'Przelotny deszcz', 81: 'Przelotny deszcz', 82: 'Ulewne przelotne opady',
    85: 'Przelotny śnieg', 86: 'Intensywny przelotny śnieg', 95: 'Burza', 96: 'Burza z gradem', 99: 'Burza z gradem',
  };
  const verdict = t => t <= -10 ? 'Mróz jak trzeba. Gryź lód!'
    : t <= -1 ? 'Idealnie. Przerębel czeka.'
    : t <= 4 ? 'Zimno jak należy. Albo grubo, albo wcale.'
    : t <= 10 ? 'Rześko. Woda i tak jest zimna.'
    : 'Za ciepło. Czekamy na mróz.';
  const deg = v => `${Math.round(v)}°`;
  (async () => {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=52.2389&longitude=20.8936'
      + '&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code'
      + '&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FWarsaw&wind_speed_unit=kmh';
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      const d = await res.json();
      const c = d.current;
      $('#w-temp').textContent = `${deg(c.temperature_2m)}C`;
      $('#w-desc').textContent = WMO[c.weather_code] || 'Warunki zimowe';
      $('#w-feel').textContent = deg(c.apparent_temperature);
      $('#w-wind').textContent = `${Math.round(c.wind_speed_10m)} km/h`;
      $('#w-time').textContent = `aktualizacja ${c.time.slice(11, 16)}`;
      const tm = new Date(now.getTime() + 864e5);
      const key = `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, '0')}-${String(tm.getDate()).padStart(2, '0')}T10:00`;
      const i = d.hourly.time.indexOf(key);
      $('#w-tomorrow').textContent = i >= 0 ? deg(d.hourly.temperature_2m[i]) : '–';
      $('#w-verdict').textContent = verdict(c.temperature_2m);
    } catch {
      $('#w-time').textContent = 'brak danych';
      $('#w-desc').textContent = 'Nie udało się pobrać pogody. Sprawdź za chwilę.';
    }
  })();

  /* ---------- menu mobilne ---------- */
  const toggle = $('.nav__toggle');
  const setMenu = open => {
    nav.classList.toggle('nav--open', open);
    toggle.setAttribute('aria-expanded', open);
    toggle.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => setMenu(!nav.classList.contains('nav--open')));
  $$('.nav__links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* ---------- śnieg: trzy warstwy głębi, reaguje na mysz i przewijanie ---------- */
  const snow = $('#snow'), sctx = snow.getContext('2d');
  let sw, sh, flakes = [], wind = 0, windTarget = 0;
  function sizeFx(cv, ctx) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function makeFlakes() {
    sw = innerWidth; sh = innerHeight;
    const n = Math.round(Math.min(sw * sh / 9000, 170));
    flakes = Array.from({ length: n }, () => {
      const z = Math.random();                       // 0 = daleko, 1 = blisko
      return { x: Math.random() * sw, y: Math.random() * sh, z, r: .6 + z * 2.6, v: .25 + z * 1.1, o: Math.random() * 6.28, a: .25 + z * .6 };
    });
  }
  function snowLoop(t) {
    wind += (windTarget - wind) * .02;
    sctx.clearRect(0, 0, sw, sh);
    sctx.fillStyle = '#3d9fd3';
    for (const f of flakes) {
      f.y += f.v - scrollVel * f.z * .25;            // przy przewijaniu bliskie płatki uciekają szybciej
      f.x += Math.sin(t / 1600 + f.o) * .35 * (.5 + f.z) + wind * (.4 + f.z);
      if (f.y > sh + 6) { f.y = -6; f.x = Math.random() * sw; } else if (f.y < -8) { f.y = sh + 4; f.x = Math.random() * sw; }
      if (f.x > sw + 6) f.x = -6; else if (f.x < -6) f.x = sw + 6;
      sctx.globalAlpha = f.a * .55;
      sctx.beginPath(); sctx.arc(f.x, f.y, f.r, 0, 6.28); sctx.fill();
    }
    sctx.globalAlpha = 1;
    scrollVel *= .9;
    requestAnimationFrame(snowLoop);
  }

  /* ---------- kliknięcie pęka jak lód ---------- */
  const clicks = $('#clicks'), cctx = clicks.getContext('2d');
  let cracks = [], cracking = false;
  function spawnCrack(x, y) {
    const lines = [];
    const rays = 7 + Math.floor(Math.random() * 4);
    for (let i = 0; i < rays; i++) {
      let a = i / rays * Math.PI * 2 + (Math.random() - .5) * .5, px = x, py = y;
      const len = 40 + Math.random() * 90, segs = 5;
      const pts = [[px, py]];
      for (let s = 0; s < segs; s++) { a += (Math.random() - .5) * .5; px += Math.cos(a) * len / segs; py += Math.sin(a) * len / segs; pts.push([px, py]); }
      lines.push(pts);
      if (Math.random() > .4) { // odgałęzienie
        const k = 2 + Math.floor(Math.random() * 2), b = a + (Math.random() > .5 ? .7 : -.7);
        const [bx, by] = pts[k];
        lines.push([[bx, by], [bx + Math.cos(b) * len * .35, by + Math.sin(b) * len * .35]]);
      }
    }
    cracks.push({ x, y, lines, t0: performance.now() });
    if (!cracking) { cracking = true; requestAnimationFrame(crackLoop); }
  }
  function crackLoop(now) {
    cctx.clearRect(0, 0, innerWidth, innerHeight);
    cracks = cracks.filter(c => now - c.t0 < 1900);
    for (const c of cracks) {
      const age = now - c.t0, grow = easeOut(clamp(age / 260)), fade = 1 - clamp((age - 700) / 1200);
      cctx.lineCap = 'round';
      for (const pts of c.lines) {
        const n = Math.max(1, Math.round((pts.length - 1) * grow));
        for (const [col, w, off] of [['255,255,255', 2.2, 1], ['10,111,166', 1, 0]]) {
          cctx.strokeStyle = `rgba(${col},${.8 * fade})`; cctx.lineWidth = w;
          cctx.beginPath(); cctx.moveTo(pts[0][0] + off, pts[0][1] + off);
          for (let i = 1; i <= n; i++) cctx.lineTo(pts[i][0] + off, pts[i][1] + off);
          cctx.stroke();
        }
      }
      const g = cctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 26);
      g.addColorStop(0, `rgba(3,158,223,${.25 * fade})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      cctx.fillStyle = g; cctx.beginPath(); cctx.arc(c.x, c.y, 26, 0, 7); cctx.fill();
    }
    if (cracks.length) requestAnimationFrame(crackLoop); else { cracking = false; cctx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  /* ---------- tafla za kursorem, uderzenie przy starcie ---------- */
  const plane = $('#ice-plane');
  let tilt = { x: 0, y: 0 };
  hero.addEventListener('pointermove', e => {
    if (reduce || e.pointerType === 'touch') return;
    const nx = e.clientX / innerWidth, ny = e.clientY / innerHeight;
    tilt = { x: (ny - .5) * -6, y: (nx - .5) * 8 };
    plane.style.setProperty('--mx', `${nx * 100}%`);
    plane.style.setProperty('--my', `${ny * 100}%`);
    plane.style.setProperty('--mxn', nx.toFixed(3));
  }, { passive: true });
  function applyTilt(p) {
    const k = 1 - clamp(p / .12);                       // przy pękaniu tafla wraca do poziomu
    plane.style.setProperty('--rx', `${tilt.x * k}deg`);
    plane.style.setProperty('--ry', `${tilt.y * k}deg`);
    plane.style.setProperty('--sheen', (1 - clamp(p / .2)).toFixed(3));
  }
  if (!reduce) setTimeout(() => stage.classList.add('is-impact'), 900);   // chwila, gdy mors wpada w przerębel

  /* ---------- oczy morsa patrzą na kursor ---------- */
  if (!reduce) {
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      $$('.hole .logo-eyes, .pond .logo-eyes, .under .logo-eyes, .tryon .logo-eyes').forEach(eyes => {
        const r = eyes.closest('svg').getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * .45);
        const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 400);
        eyes.style.translate = `${(dx / d) * k * 9}px ${(dy / d) * k * 6}px`;   // jednostki rysunku logo
      });
    }, { passive: true });
  }


  /* ---------- Gryź lód: plusk po dotknięciu wody ---------- */
  const splashes = $('.splashes');
  if (splashes && !reduce) {
    stage.addEventListener('pointerdown', e => {
      if (shown.hero < .42) return;
      const r = stage.getBoundingClientRect();
      const el = document.createElement('span');
      el.className = 'splash';
      el.style.left = `${e.clientX - r.left}px`;
      el.style.top = `${e.clientY - r.top}px`;
      el.innerHTML = '<i></i><i></i><i></i>';
      splashes.appendChild(el);
      setTimeout(() => el.remove(), 1100);
      const w = $('.under__walrus');
      if (w) { w.classList.remove('is-splash'); void w.offsetWidth; w.classList.add('is-splash'); }
    });
  }

  /* ---------- Jeńcy: przymierzalnia ocieplaczy ---------- */
  const tryon = $('#tryon');
  if (tryon) {
    const item = $('#tryon-item'), stamp = $('#tryon-stamp'), fin = $('#tryon-final');
    const count = $('#tryon-count'), after = $('#tryon-after'), stageEl = $('.tryon__stage');
    const temp = $('#tryon-temp'), thermoFill = $('#tryon-thermo-fill');
    let rejected = 0;
    $$('.tryon__btn', tryon).forEach(btn => btn.addEventListener('click', () => {
      if (btn.disabled) return;
      btn.disabled = true;
      btn.classList.add('is-rejected');
      rejected++;
      item.textContent = btn.dataset.item;
      stageEl.classList.remove('is-sneeze'); void stageEl.offsetWidth; stageEl.classList.add('is-sneeze');
      stamp.classList.remove('is-on'); void stamp.offsetWidth; stamp.classList.add('is-on');
      count.textContent = `Odrzucone ocieplacze: ${rejected} z 4`;
      const t = 2 - rejected * .5;
      if (temp) temp.textContent = `Woda ${t.toFixed(1).replace('.', ',')}°C`;
      if (thermoFill) thermoFill.style.height = `${18 + t * 16}%`;
      if (rejected === 4) setTimeout(() => { fin.classList.add('is-on'); after.hidden = false; }, 650);
    }));
  }

  /* ---------- pauza pętli poza widokiem ---------- */
  new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-off', !e.isIntersecting)))
    .observe(hero);
  new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-off', !e.isIntersecting)))
    .observe($('#kontakt'));

  /* ---------- start ---------- */
  function boot() {
    placeRipples();
    layoutIce();
    frame();
    if (!reduce) {
      requestAnimationFrame(smoothLoop);
      requestAnimationFrame(introLoop);
      sizeFx(snow, sctx); sizeFx(clicks, cctx); makeFlakes(); requestAnimationFrame(snowLoop);
      addEventListener('pointermove', e => { windTarget = (e.clientX / innerWidth - .5) * 1.6; }, { passive: true });
      addEventListener('click', e => {
        if (e.button !== 0 || e.target.closest('a, button, summary, input, textarea, select, label')) return;
        if (String(getSelection())) return;                  // zaznaczanie tekstu (np. numeru) nie pęka lodu
        spawnCrack(e.clientX, e.clientY);
      });
    }
  }
  let rT;
  addEventListener('resize', () => {
    clearTimeout(rT);
    rT = setTimeout(() => { placeRipples(); layoutIce(); if (!reduce) { sizeFx(snow, sctx); sizeFx(clicks, cctx); makeFlakes(); } frame(); }, 150);
  });
  // napis w lodzie musi mieć właściwy krój, więc czekamy na czcionki
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(boot);
})();
