// Galleria di foto sferiche: anteprime, poi la foto a pieno schermo da trascinare. Nessuna libreria.
(() => {
  const FOTO = window.FOTO_SFERICHE;           // [{ id, anteprima, vista: [gradi, gradi] }]
  const $ = (id) => document.getElementById(id);
  const sfera = $('sfera'), tela = $('tela'), stato = $('stato'), aiuto = $('aiuto');
  const RAD = Math.PI / 180, calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dito = matchMedia('(pointer: coarse)').matches;

  // ---- le anteprime
  FOTO.forEach((f, i) => {
    const b = document.createElement('button'), im = document.createElement('img');
    b.type = 'button'; b.dataset.testid = 'anteprima'; b.setAttribute('aria-label', `Apri la foto sferica ${i + 1} di ${FOTO.length}`);
    im.src = f.anteprima; im.alt = ''; im.loading = i < 6 ? 'eager' : 'lazy'; im.width = 640; im.height = 480;
    b.append(im); b.addEventListener('click', () => apri(i, b)); $('griglia').append(b);
  });

  // ---- il disegno: per ogni punto dello schermo, il raggio nello spazio e il suo colore nella foto
  let gl, u = {}, trama = null, largoMax = 0;
  function prepara() {
    if (gl) return true;
    gl = tela.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    const V = `#version 300 es
      in vec2 p; out vec2 s; void main(){ s = p; gl_Position = vec4(p, 0., 1.); }`;
    const F = `#version 300 es
      precision highp float; in vec2 s; out vec4 c; uniform sampler2D t; uniform vec2 m; uniform vec4 g;
      void main(){
        vec3 d = normalize(vec3(s.x * m.x, -s.y * m.y, 1.));
        d = vec3(d.x, d.y * g.y - d.z * g.x, d.y * g.x + d.z * g.y);      // su e giu'
        d = vec3(d.x * g.w + d.z * g.z, d.y, d.z * g.w - d.x * g.z);      // attorno
        vec2 q = vec2(atan(d.x, d.z) / 6.283185307 + .5, asin(clamp(d.y, -1., 1.)) / 3.141592654 + .5);
        vec2 a = dFdx(q), b = dFdy(q); a.x -= round(a.x); b.x -= round(b.x);
        c = textureGrad(t, q, a, b);
      }`;
    const pr = gl.createProgram();
    for (const [tipo, testo] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]]) {
      const x = gl.createShader(tipo); gl.shaderSource(x, testo); gl.compileShader(x); gl.attachShader(pr, x);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['m', 'g']) u[n] = gl.getUniformLocation(pr, n);
    largoMax = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    return true;
  }
  function carica(im) {
    const nuova = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, nuova);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    if (trama) gl.deleteTexture(trama);
    trama = nuova; ridisegna();
  }
  function vuota() { if (trama) { gl.deleteTexture(trama); trama = null; } }

  // ---- dove si guarda. campo = apertura (gradi) del lato lungo dello schermo
  const CAMPO = [28, 115];
  let giro = 0, alzo = 0, campo = 90, vg = 0, va = 0, chiesto = 0;
  const lungo = () => Math.max(tela.clientWidth, tela.clientHeight) || 1;
  const perPixel = () => 2 * Math.tan(campo * RAD / 2) / lungo() / RAD;     // gradi per pixel al centro
  function ridisegna() { if (!chiesto) chiesto = requestAnimationFrame(quadro); }
  function quadro() {
    chiesto = 0;
    if (sfera.hidden || !gl) return;
    if (vg || va) {
      giro += vg; alzo += va; vg *= .93; va *= .93;
      if (Math.hypot(vg, va) < .01) vg = va = 0; else ridisegna();
    }
    giro = ((giro + 180) % 360 + 360) % 360 - 180; alzo = Math.max(-90, Math.min(90, alzo));
    const d = Math.min(devicePixelRatio || 1, 2.5), w = Math.round(tela.clientWidth * d), h = Math.round(tela.clientHeight * d);
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    gl.viewport(0, 0, w, h);
    if (!trama) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
    const k = Math.tan(campo * RAD / 2) / Math.max(w, h);
    gl.uniform2f(u.m, k * w, k * h);
    gl.uniform4f(u.g, Math.sin(alzo * RAD), Math.cos(alzo * RAD), Math.sin(giro * RAD), Math.cos(giro * RAD));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    sfera.dataset.vista = `${giro.toFixed(1)} ${alzo.toFixed(1)} ${campo.toFixed(1)}`;
  }
  function zoom(fattore) {
    campo = Math.max(CAMPO[0], Math.min(CAMPO[1], campo * fattore)); ridisegna();
    if (campo < 60) nitida();
  }

  // ---- dita e mouse
  const punti = new Map(), slancio = { g: 0, a: 0 }; let primaDist = 0, tocco = 0, fermo = null;
  tela.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    try { tela.setPointerCapture(e.pointerId); } catch { /* il puntatore e' gia' andato via */ }
    punti.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); vg = va = slancio.g = slancio.a = 0; primaDist = 0;
    fermo = punti.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    tela.classList.add('preso'); aiuto.classList.add('via');
  });
  tela.addEventListener('pointermove', (e) => {
    const p = punti.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(1, e.timeStamp - p.t);
    Object.assign(p, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (punti.size === 1) {
      const k = perPixel(), g = -dx * k / Math.max(.35, Math.cos(alzo * RAD)), a = dy * k, q = 16 / dt;
      giro += g; alzo += a;
      slancio.g = slancio.g * .5 + g * q * .5; slancio.a = slancio.a * .5 + a * q * .5;    // gradi per quadro, per quando si lascia
    } else if (punti.size === 2) {
      const [a, b] = [...punti.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (primaDist) zoom(primaDist / dist);
      primaDist = dist; const k = perPixel(); giro -= dx * k / 2; alzo += dy * k / 2;
    }
    ridisegna();
  });
  function lascia(e) {
    const p = punti.get(e.pointerId); if (!p) return;
    punti.delete(e.pointerId); primaDist = 0;
    if (punti.size) return;
    tela.classList.remove('preso');
    if (e.type === 'pointerup' && !calmo && e.timeStamp - p.t < 60) { vg = slancio.g; va = slancio.a; }
    slancio.g = slancio.a = 0;
    if (e.type === 'pointerup' && fermo && Math.hypot(e.clientX - fermo.x, e.clientY - fermo.y) < 8 && e.timeStamp - fermo.t < 300) {
      if (e.timeStamp - tocco < 350) { zoom(campo > 60 ? .5 : 90 / campo); tocco = 0; } else tocco = e.timeStamp;   // doppio tocco
    }
    ridisegna();
  }
  tela.addEventListener('pointerup', lascia); tela.addEventListener('pointercancel', lascia);
  tela.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * (e.deltaMode ? .05 : .0012))); }, { passive: false });
  for (const n of ['gesturestart', 'gesturechange']) sfera.addEventListener(n, (e) => e.preventDefault());
  addEventListener('resize', ridisegna);

  // ---- le foto grandi: file accanto alla pagina, o dentro la pagina stessa
  const copie = {};
  function prendi(id, misura) {
    if (window.FOTO_PRENDI) return window.FOTO_PRENDI(id, misura);      // la pagina cifrata: le apre lei
    const dentro = $(`foto-${id}-${misura}`);
    if (dentro) return Promise.resolve(dentro.textContent.trim());
    return copie[id + misura] ??= new Promise((si, no) => {
      const s = document.createElement('script'); s.src = `foto/${id}-${misura}.js`;
      window.FOTO_ARRIVATA ??= {};
      s.onload = () => { si(window.FOTO_ARRIVATA[id + misura]); delete window.FOTO_ARRIVATA[id + misura]; delete copie[id + misura]; s.remove(); };
      s.onerror = () => { delete copie[id + misura]; s.remove(); no(new Error('foto non trovata')); };
      document.head.append(s);
    });
  }
  async function immagine(id, misura) {
    const im = new Image(); im.src = await prendi(id, misura); await im.decode(); if (im.src.startsWith('blob:')) URL.revokeObjectURL(im.src); return im;
  }
  let quale = -1, volta = 0, eNitida = false, daDove = null;
  async function mostra(i) {
    quale = (i + FOTO.length) % FOTO.length; const f = FOTO[quale], questa = ++volta;
    [giro, alzo] = f.vista; campo = 90; vg = va = 0; eNitida = false; vuota(); ridisegna();
    $('conta').textContent = `${quale + 1} di ${FOTO.length}`; stato.textContent = 'Carico la foto…';
    segna(segno(f), true);
    try {
      const im = await immagine(f.id, 'm'); if (questa !== volta) return;
      carica(im); stato.textContent = ''; sfera.dataset.pronta = f.id;
      nitida();
    } catch { if (questa === volta) stato.textContent = 'Questa foto non si apre'; }
  }
  async function nitida() {                     // la versione piu' grande, quando serve e se lo schermo la regge
    if (eNitida || !window.FOTO_GRANDI || largoMax < window.FOTO_GRANDI) return;
    eNitida = true; const questa = volta;
    try { const im = await immagine(FOTO[quale].id, 'g'); if (questa === volta && !sfera.hidden) { carica(im); sfera.dataset.nitida = FOTO[quale].id; } } catch { /* resta quella che c'e' */ }
  }

  // ---- aprire, chiudere, tasto indietro del telefono
  const CHIAVE = window.FOTO_CHIAVE, segno = (f) => (CHIAVE ? `#${CHIAVE}.${f.id}` : `#${f.id}`);   // la chiave resta nell'indirizzo
  function segna(dove, cambia) { try { history[cambia ? 'replaceState' : 'pushState']({ sfera: true }, '', dove); } catch { /* pagina senza cronologia */ } }
  function apri(i, bottone) {
    daDove = bottone || null; sfera.hidden = false; document.body.style.overflow = 'hidden';
    if (!prepara()) { stato.textContent = 'Questo browser non mostra le foto sferiche'; return; }
    segna(segno(FOTO[i])); aiuto.textContent = dito ? 'Trascina la foto con un dito' : 'Trascina la foto con il mouse'; aiuto.classList.remove('via');   // resta finche' non la si tocca
    tela.focus({ preventScroll: true }); mostra(i);
    if (dito) schermoIntero(true);
  }
  function spegni() {
    if (sfera.hidden) return;
    volta++; sfera.hidden = true; document.body.style.overflow = ''; punti.clear(); if (gl) vuota();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (daDove) daDove.focus({ preventScroll: true });
  }
  function chiudi() { let torna = false; try { torna = !!history.state?.sfera; } catch { /* niente */ } spegni(); if (torna) history.back(); }
  addEventListener('popstate', () => { if (!FOTO.some((f) => segno(f) === location.hash)) spegni(); });
  function schermoIntero(solo) {
    if (document.fullscreenElement) { if (!solo) document.exitFullscreen(); return; }
    sfera.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {});
  }
  if (!document.fullscreenEnabled) $('intero').hidden = true;     // l'iPhone non lo permette: la foto riempie gia' la finestra
  $('intero').onclick = () => schermoIntero(false);
  $('chiudi').onclick = chiudi; $('prima').onclick = () => mostra(quale - 1); $('dopo').onclick = () => mostra(quale + 1);
  addEventListener('keydown', (e) => {
    if (sfera.hidden) return;
    const passo = campo / 12, k = e.key;
    if (k === 'Escape') chiudi();
    else if (k === 'ArrowLeft') giro -= passo; else if (k === 'ArrowRight') giro += passo;
    else if (k === 'ArrowUp') alzo += passo; else if (k === 'ArrowDown') alzo -= passo;
    else if (k === '+' || k === '=') zoom(.85); else if (k === '-') zoom(1 / .85);
    else if (k === 'PageUp') mostra(quale - 1); else if (k === 'PageDown') mostra(quale + 1);
    else return;
    if (k !== 'Escape') { e.preventDefault(); ridisegna(); }
  });
  tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; trama = null; stato.textContent = 'Riapri la foto'; });

  const subito = FOTO.findIndex((f) => segno(f) === location.hash);
  if (subito >= 0) { try { history.replaceState(null, '', location.pathname + location.search + (CHIAVE ? `#${CHIAVE}` : '')); } catch { /* niente */ } apri(subito); }
})();
