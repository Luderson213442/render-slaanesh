/* Slaanesh v3 · takes de cinema com profundidade real.
   - cenário e ilustração: WebGL com mapa de profundidade (o que está perto anda mais que o que está longe);
   - personagem: recorte com os OLHOS travados no ponto de força (nunca desliza), só cresce em volta deles;
   - render(t) é determinístico; window.pronto(t) carrega o que o quadro precisa. */
const W = 1920, H = 1080, X = window.DADOS, TK = X.takes, EL = X.elenco, DUR = X.dur;
const el = id => document.getElementById(id), cl = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
function bez(x1, y1, x2, y2) { return x => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; if (3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t < x) lo = t; else hi = t; }
  return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t; }; }
const SUAVE = bez(.36, .22, .42, .96), OUT = bez(.05, .8, .1, 1), PUSHIN = bez(.5, 0, .2, 1);

/* ---------- imagens com profundidade ---------- */
const DB = {}, espera = {};
window.D = d => { const a = new Image(), b = new Image(); a.src = d.j; b.src = d.d;
  Promise.all([a.decode(), b.decode()]).then(() => { DB[d.id] = { a, b, foco: d.foco, luz: d.luz, uso: 0 }; (espera[d.id]?.ok || (() => 0))(); }); };
function quer(id) { if (DB[id]) return Promise.resolve(); if (espera[id]) return espera[id].p;
  const e = {}; e.p = new Promise(ok => { e.ok = ok; }); espera[id] = e;
  const s = document.createElement('script'); s.src = 'img/' + id + '.js'; s.onerror = () => { DB[id] = null; e.ok(); }; document.head.appendChild(s); return e.p; }
const PI = {};
function querP(n) { const f = 'rec/' + n + '.png'; if (PI[n]) return PI[n].p; const im = new Image(); im.src = f; PI[n] = { im, p: im.decode().catch(() => 0) }; return PI[n].p; }

/* ---------- WebGL: paralaxe com oclusão ---------- */
const cv = el('bg'), gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false });
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;varying vec2 v;uniform sampler2D a,b;uniform vec2 c,o;uniform float z,k,luz,sat;
vec2 f(float d){float e=d-.42;return c+(v-.5)/(z*(1.+k*e))-o*e;}
void main(){float d=1.,h=0.;vec2 q=f(0.);const float S=1./20.;
 for(int i=0;i<21;i++){q=f(d);h=texture2D(b,q).r;if(h>=d)break;d-=S;}
 float lo=d,hi=min(d+S,1.);for(int i=0;i<4;i++){float m=(lo+hi)*.5;if(texture2D(b,f(m)).r>=m)lo=m;else hi=m;}
 q=clamp(f(lo),vec2(.001),vec2(.999));vec3 r=texture2D(a,q).rgb*luz;float g=dot(r,vec3(.3,.59,.11));
 r=mix(vec3(g),r,sat);r=r/(1.+max(r-.92,0.)*.6);gl_FragColor=vec4(r,1.);}`;
function sh(t, s) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; }
const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
const U = n => gl.getUniformLocation(pr, n), uc = U('c'), uo = U('o'), uz = U('z'), uk = U('k'), ul = U('luz'), us = U('sat'); gl.uniform1i(U('a'), 0); gl.uniform1i(U('b'), 1);
let uso = 0;
function tex(im) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); return t; }
function liga(id) { const d = DB[id]; if (!d) return null; d.uso = ++uso;
  if (!d.ta) { d.ta = tex(d.a); d.tb = tex(d.b); const v = Object.values(DB).filter(x => x && x.ta).sort((p, q) => p.uso - q.uso);
    while (v.length > 10) { const x = v.shift(); gl.deleteTexture(x.ta); gl.deleteTexture(x.tb); x.ta = x.tb = null; } }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, d.tb); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, d.ta); return d; }
/* cx,cy = centro do quadro na imagem · z = zoom · ox,oy = deslocamento da câmera · k = dolly (perto cresce mais) */
function cena(id, cx, cy, z, ox, oy, k, blur) { const d = liga(id); if (!d) return;   /* ainda carregando: segura o último quadro, nunca mostra fundo vazio */
  const m = Math.min(.5, .5 / z + .004 + Math.min(.035, (1 - 1 / z) * .3));   /* folga para a paralaxe não esticar a borda */ gl.uniform2f(uc, cl(cx, m, 1 - m), cl(cy, m, 1 - m)); gl.uniform2f(uo, ox, oy); gl.uniform1f(uz, z); gl.uniform1f(uk, k);
  gl.uniform1f(ul, d.luz); gl.uniform1f(us, 1.06); gl.drawArrays(gl.TRIANGLES, 0, 3);
  const f = blur ? `blur(${blur}px)` : 'none'; if (cv._f !== f) { cv.style.filter = f; cv.style.transform = blur ? 'scale(1.025)' : 'none'; cv._f = f; } }

/* ---------- tamanhos de plano (regra do canal) ---------- */
const SY = { MS: .29, MCU: .32, CU: .345, MLS: .24 }, BLUR = { MLS: 2, MS: 2.6, MCU: 4, CU: 5.5 };
function corteV(e, t) { const o = e.olho[1], c = e.cint; return { MS: c + .015, MCU: o + .62 * (c - o), CU: o + .42 * (c - o), MLS: e.coxa || 1 }[t]; }
function altura(e, t, sy, asp) { let h = (H + 24 - sy * H) / (Math.min(corteV(e, t), 1) - e.olho[1]);
  if (h * asp > W * .92 && t !== 'CU') h = W * .92 / asp;
  if (t !== 'CU') h = Math.min(h, (sy * H - 26) / Math.max(.02, e.olho[1] - (e.topo || 0)));
  return Math.max(h, (H - sy * H + 4) / (1 - e.olho[1])); }                 // a borda de baixo do recorte nunca aparece
const pers = el('pers'); let persAt = '';
/* movimentos de câmera: [x0,x1, y0,y1, zoom0,zoom1, dolly0,dolly1] */
const MV = [[-.020, .020, 0, 0, 1.07, 1.10, 0, .04], [.020, -.020, 0, 0, 1.07, 1.10, 0, .04], [0, 0, .004, -.008, 1.05, 1.15, 0, .14],
  [-.010, .012, .010, -.008, 1.14, 1.07, .10, 0], [.014, -.010, -.008, .008, 1.06, 1.13, 0, .10], [-.018, .010, .006, 0, 1.12, 1.08, .08, 0]];

let iA = -1;
function acha(t) { if (iA >= 0 && TK[iA] && t >= TK[iA].t0 && t < TK[iA].t1) return iA; let lo = 0, hi = TK.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (TK[m].t0 <= t) lo = m; else hi = m - 1; } return iA = lo; }
const precisa = k => [quer(k.im)].concat(k.p ? [querP(k.p)] : []);
window.pronto = t => Promise.all(precisa(TK[acha(t)]));

function render(t) {
  t = cl(t, 0, DUR - .001); const i = acha(t), k = TK[i], u = cl((t - k.t0) / (k.t1 - k.t0), 0, 1), e = SUAVE(u), m = MV[k.mv], dur = k.t1 - k.t0;
  const f = cl(dur / 4, .45, 1.25);                                        // take curto anda menos: mesma velocidade em todos
  for (let j = 0; j < 4; j++) if (TK[i + j]) precisa(TK[i + j]);
  const cap = X.caps.find(c => t >= c.t0 && t < c.t1 + .12);
  if (k.k === 'pe') {
    const E = EL[k.p], P = PI[k.p], im = P && P.im; const dir = k.mv % 2 ? 1 : -1, abre = k.mv === 5 && k.tam !== 'CU';
    const push = abre ? lerp(1 + .05 * f, 1, e) : lerp(1, 1 + (k.tam === 'CU' ? .075 : .055) * f, e);
    cena(k.im, k.sx < .5 ? .54 : k.sx > .5 ? .46 : .5, .5, (k.tam === 'CU' ? 1.28 : k.tam === 'MCU' ? 1.18 : 1.1) * (1 + (push - 1) * .3), lerp(-.013, .013, e) * dir * f, 0, (push - 1) * .5, BLUR[k.tam] + (cap ? 3 : 0));
    if (E && im && im.naturalWidth) { if (persAt !== k.p) { pers.src = im.src; persAt = k.p; }
      const nw = im.naturalWidth, nh = im.naturalHeight, sy = SY[k.tam], s = altura(E, k.tam, sy, nw / nh) * push / nh;
      let x = k.sx * W - E.olho[0] * nw * s; const y = Math.max(sy * H - E.olho[1] * nh * s, H - nh * s + 2);
      if (E.cola) { const w0 = nw * s / push * Math.min(1, push), l = E.cola < 0 ? E.olho[0] * w0 - 6 : W - (1 - E.olho[0]) * w0 + 6; x = l - E.olho[0] * nw * s;   // asa que sai do quadro: a borda fica fora da tela
        if (E.cola < 0 ? x > 0 : x + nw * s < W) x = E.cola < 0 ? 0 : W - nw * s; }
      pers.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(5)})`; pers.style.opacity = 1; } else pers.style.opacity = 0;
  } else {
    pers.style.opacity = 0; const d = DB[k.im] || { foco: [.5, .5] }, z = k.rep ? [1, 1.42, 1.22, 1.6][k.rep % 4] : 1, w = k.rep ? 1 : .25;
    cena(k.im, lerp(.5, (k.fo || d.foco)[0], w), k.fo ? lerp(.5, k.fo[1], k.rep ? 1 : .4) : k.rep ? Math.min(d.foco[1], .54) : .455, lerp(m[4], m[5], e) * z, lerp(m[0], m[1], e) * f, lerp(m[2], m[3], e) * f, lerp(m[6], m[7], e) * f, cap ? 6 : 0);
  }
  poeira(t); capitulo(cap, t); cta(t);
}
/* ---------- poeira dourada/rosa em 2 distâncias ---------- */
const po = el('po').getContext('2d'), PT = []; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 54; i++) PT.push({ x: rnd() * W, y: rnd() * H, r: .9 + rnd() * rnd() * 4.2, v: 6 + rnd() * 14, f: rnd() * 6.28, c: rnd() < .4 ? '255,170,225' : '255,216,150' });
function poeira(t) { po.clearRect(0, 0, W, H);
  for (const p of PT) { po.fillStyle = `rgba(${p.c},${(.24 + .2 * Math.sin(t * 1.2 + p.f)).toFixed(3)})`; po.beginPath();
    po.arc((p.x + Math.sin(t * .35 + p.f) * 28 + t * p.r * 2.2) % W, (p.y - t * p.v % H + H) % H, p.r, 0, 6.28); po.fill(); } }
/* ---------- cartão de capítulo: placa 100 % opaca ---------- */
const cp = el('cap'), cn = el('capn'), ct = el('capt'), cb = el('capl');
function capitulo(c, t) { if (!c) { cp.style.display = 'none'; return; } cp.style.display = 'block'; if (cp._n !== c.n) { cn.textContent = 'CAPÍTULO ' + c.n; ct.textContent = c.nome; cp._n = c.n; }
  const a = t - c.t0, b = c.t1 + .12 - t, q = OUT(a / .55), s = cl(b / .22, 0, 1);
  cp.style.transform = `translate(-50%,-50%) translateY(${(1 - q) * 900 - (1 - s) * (1 - s) * 900}px) rotate(${(1 - q) * -5}deg) scale(${1 + a * .012})`;
  cb.style.transform = `scaleX(${OUT((a - .3) / .7)})`; }
/* ---------- CTA: lower third "pílula branca" aprovado (mesmas curvas do Khorne) ---------- */
const EZL = { lin: x => x, out: bez(.0001, 0, 0, 1), in: bez(1, 0, .9999, 1), o50: bez(.5, 0, 0, 1) };
function K(f, k) { if (f <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (f <= k[i][0]) { const p = k[i - 1]; return p[1] + (k[i][1] - p[1]) * EZL[k[i][2] || 'lin']((f - p[0]) / (k[i][0] - p[0])); } return k[k.length - 1][1]; }
function B(f, f0, f1, v0, v1, amp, fr, dec) { if (f <= f0) return v0; if (f <= f1) return v0 + (v1 - v0) * (f - f0) / (f1 - f0); const s = (f - f1) / 30; return v1 + (v1 - v0) / ((f1 - f0) / 30) * (amp / 1000) * Math.sin(fr * s * 2 * Math.PI) / Math.exp(dec * s); }
const RING = (f, f0) => f < f0 ? 0 : 24 * Math.sin((f - f0) / 30 * 2 * Math.PI * 4.5) * Math.exp(-(f - f0) / 30 * 2.4);
const NOME = 'Crônicas do Abismo', lt = el('lt'), q = s => lt.querySelector(s), av = q('.ltav'), nm = q('.ltnm'), bt = q('.ltbt'), bl = q('.ltbl'), fx = q('.ltfx'), rg = q('.regua'), cur = el('ltcur');
const SP = [...Array(12)].map(() => fx.appendChild(Object.assign(document.createElement('i'), { className: 'ltsp' })));
function cta(t) { const [a, b] = X.cta, on = t >= a && t < b; lt.style.display = cur.style.display = on ? 'block' : 'none'; if (!on) return;
  const L = 130, T0 = 830, f = (t - a) * 30, fe = Math.max(110, (b - a) * 30); nm.style.width = rg.offsetWidth + 'px';
  lt.style.transform = `translateY(${K(f, [[0, 40], [10, 0, 'o50']])}px) scale(${B(f, 0, 3, 0, 1, 30, 2, 7) * K(f, [[fe - 12, 1], [fe, 0, 'in']])})`;
  av.style.transform = `scale(${B(f, 4, 7, 0, 1, 50, 2, 6)})`;
  nm.textContent = NOME.slice(0, Math.floor(cl((f - 10) / 22, 0, 1) * NOME.length)) + (f < 36 && Math.floor(f / 6) % 2 === 0 ? '|' : '');
  const ok = f >= 62; bt.classList.toggle('ok', ok); bt.textContent = ok ? 'INSCRITO ✓' : 'INSCREVER'; bt.style.transform = `scale(${K(f, [[61, 1], [63, .88], [68, 1, 'o50']])})`;
  const bx = L + bt.offsetLeft + bt.offsetWidth / 2; fx.style.left = bt.offsetLeft + bt.offsetWidth / 2 + 'px';
  cur.style.opacity = K(f, [[34, 0], [38, 1]]);
  cur.style.transform = `translate(${K(f, [[34, 1500], [56, bx - 6, 'o50'], [84, bx - 6], [104, 1700, 'in']])}px,${K(f, [[34, 1040], [56, T0 + 68, 'o50'], [84, T0 + 68], [104, 1070, 'in']])}px) scale(${K(f, [[59, 1], [61, .6], [65, 1]])})`;
  SP.forEach((s, k) => { const g = k / 12 * 6.283, u = cl((f - 62) / 18, 0, 1); s.style.opacity = f >= 62 && u < 1 ? 1 - u : 0; s.style.transform = `translate(${Math.cos(g) * 180 * EZL.out(u)}px,${Math.sin(g) * 110 * EZL.out(u)}px) scale(${1 - u * .6})`; });
  bl.style.transform = `scale(${B(f, 80, 83, 0, 1, 50, 2, 5)}) rotate(${RING(f, 82)}deg)`; }
window.SFX = (() => { const [a, b] = X.cta, fe = Math.max(110, (b - a) * 30); return [[0, 'pop', .7], [60, 'click', .9], [80, 'pop', .7], [fe - 14, 'whoosh_out', .55]].map(([f, n, v]) => ({ t: a + f / 30, src: 'assets/cta/' + n + '.wav', v })); })();
window.render = render; window.TK = TK; window.DUR = DUR;

/* ---------- controles ---------- */
const au = new Audio('voz.wav'); let T = +(new URLSearchParams(location.search).get('t') || 0), toca = false, tAnt = 0;
const mm = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
X.caps.forEach(c => { const d = document.createElement('i'); d.style.left = c.t0 / DUR * 100 + '%'; d.title = c.n + ' ' + c.nome; el('bar').appendChild(d); });
{ const d = document.createElement('i'); d.className = 'cta'; d.style.left = X.cta[0] / DUR * 100 + '%'; el('bar').appendChild(d); }
const pp = () => { toca = !toca; if (toca) { au.currentTime = T; au.play(); } else au.pause(); el('bp').textContent = toca ? '❚❚' : '▶'; };
/* tela cheia: entra no 1º play; botão ⛶, tecla F ou duplo clique no vídeo entram e saem; a barra some sozinha enquanto toca */
let jaCheia = false; const cheia = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => 0);
const toca1 = () => { if (!toca && !jaCheia) { jaCheia = true; if (!document.fullscreenElement) cheia(); } pp(); };
let some = 0; const mostra = () => { document.body.classList.remove('limpo'); clearTimeout(some); some = setTimeout(() => toca && document.body.classList.add('limpo'), 2200); };
['mousemove', 'keydown', 'click'].forEach(n => addEventListener(n, mostra));
el('bt').onclick = cheia; let clq = 0; el('palco').onclick = () => { clearTimeout(clq); clq = setTimeout(toca1, 230); }; el('palco').ondblclick = () => { clearTimeout(clq); jaCheia = true; cheia(); };
el('bp').onclick = toca1; el('bar').onclick = e => { const r = el('bar').getBoundingClientRect(); T = cl((e.clientX - r.left) / r.width, 0, 1) * DUR; tAnt = T; au.currentTime = T; };
addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); toca1(); } if (e.code === 'KeyF') { jaCheia = true; cheia(); } const d = { ArrowRight: 5, ArrowLeft: -5 }[e.code]; if (d) { T = cl(T + d, 0, DUR - 1); tAnt = T; au.currentTime = T; } });
function ajusta() { const r = document.body.classList.contains('render'), s = r ? 1 : Math.min(innerWidth / W, innerHeight / H); el('palco').style.transform = `translate(${r ? 0 : (innerWidth - W * s) / 2}px,${r ? 0 : (innerHeight - H * s) / 2}px) scale(${s})`; }
if (location.search.includes('render')) document.body.classList.add('render'); addEventListener('resize', ajusta); ajusta();
function laco() { if (toca) T = au.currentTime; if (toca && T > tAnt && T - tAnt < .5) window.SFX.forEach(s => { if (s.t > tAnt && s.t <= T) { const a = new Audio(s.src); a.volume = s.v; a.play().catch(() => 0); } }); tAnt = T;
  render(T); el('prog').style.width = T / DUR * 100 + '%'; el('tm').textContent = mm(T) + ' / ' + mm(DUR); requestAnimationFrame(laco); }
if (!document.body.classList.contains('render')) requestAnimationFrame(laco);
