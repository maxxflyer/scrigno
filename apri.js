// I file di questa cartella sono cifrati (AES-GCM). La chiave sta solo nel link, dopo il «#»: quella parte non parte mai dal browser.
(async () => {
  const $ = (id) => document.getElementById(id);
  const [chiave] = location.hash.slice(1).split('.');
  addEventListener('hashchange', () => { if (location.hash.slice(1).split('.')[0] !== chiave) location.reload(); });
  const ferma = (testo) => { $('sotto').textContent = testo; };
  if (!/^[0-9a-f]{32}$/.test(chiave)) return ferma('Questa pagina si apre solo con il link intero. Chiedi a chi te l’ha mandato di rimandartelo.');
  if (!crypto.subtle) return ferma('Questo browser non può aprire le foto: prova con Chrome o Safari aggiornati.');
  const k = await crypto.subtle.importKey('raw', Uint8Array.from(chiave.match(/../g), (x) => parseInt(x, 16)), 'AES-GCM', false, ['decrypt']);
  async function leggi(nome, avanza) {
    const r = await fetch(nome, nome === 'indice.bin' ? { cache: 'no-cache' } : {}); if (!r.ok) throw new Error('rete');
    let b;
    if (avanza && r.body) {
      const pezzi = [], l = r.body.getReader(); let n = 0;
      for (let p; !(p = await l.read()).done;) { pezzi.push(p.value); avanza(n += p.value.length); }
      b = await new Blob(pezzi).arrayBuffer();
    } else b = await r.arrayBuffer();
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: new TextEncoder().encode(nome) }, k, b.slice(12));
  }
  const foto = (b) => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }));
  try {
    const indice = JSON.parse(new TextDecoder().decode(await leggi('indice.bin')));
    const pronte = await Promise.all(indice.foto.map(async (f) => ({ id: f.id, vista: f.vista, anteprima: foto(await leggi(f.a)) })));
    const dove = Object.fromEntries(indice.foto.map((f) => [f.id, f]));
    window.FOTO_CHIAVE = chiave; window.FOTO_GRANDI = indice.largo; window.FOTO_SFERICHE = pronte;
    window.FOTO_PRENDI = async (id, misura) => foto(await leggi(dove[id][misura]));
    document.title = $('titolo').textContent = indice.titolo; $('sotto').textContent = indice.sotto;
    const giu = $('scarica'), testo = `Scarica tutte le foto (${Math.round((indice.zip?.peso ?? 0) / 1e6)} MB)`;
    if (giu && indice.zip) { giu.textContent = testo; giu.hidden = false; }      // chi ha ancora in memoria la pagina di prima non si blocca
    if (giu) giu.onclick = async () => {              // arriva cifrato, si decifra qui e si salva in chiaro
      giu.disabled = true; giu.textContent = 'Scarico… 0%';
      try {
        const b = await leggi(indice.zip.file, (n) => { giu.textContent = `Scarico… ${Math.min(100, Math.round(100 * n / indice.zip.peso))}%`; });
        const a = document.createElement('a'), dove = URL.createObjectURL(new Blob([b], { type: 'application/zip' }));
        a.href = dove; a.download = `${indice.titolo}.zip`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(dove), 120000);
        giu.textContent = testo;
      } catch { giu.textContent = 'Non riuscito, tocca per riprovare'; }
      giu.disabled = false;
    };
    const s = document.createElement('script'); s.src = 'sfera.js'; document.body.append(s);
  } catch (e) {
    ferma(e?.name === 'OperationError' ? 'La chiave nel link non è quella giusta. Chiedi a chi te l’ha mandato di rimandartelo.' : 'Le foto non si caricano: controlla la connessione e ricarica la pagina.');
  }
})();
