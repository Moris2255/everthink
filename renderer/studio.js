'use strict';
// Studio: Bilder, Video, Upscaling und Stimme im Hauptbereich (wie Chat, kein eigenes Fenster).
// Laeuft nach app.js und workspace.js und nutzt deren Hilfen ($, elem, hinweis, MODI, ersterCode, ...).

const BEREICHE = {
  bild: { name: 'Images', knopf: 'Generate', leer: 'Describe an image and press Generate.' },
  video: { name: 'Video', knopf: 'Generate video', leer: 'Describe a short scene – or start from an image.' },
  upscale: { name: 'Upscale', knopf: 'Upscale', leer: 'Drop an image or a video here, or pick one – images get 4× bigger, videos about 2× sharper.' },
  stimme: { name: 'Voice', knopf: 'Speak', leer: 'Type a text. Add a short voice sample to clone a voice.' },
  film: { name: 'Film', knopf: '', leer: '' }, // eigene Ansicht: renderer/film.js
};
const FORMATE = {
  bild: [['1:1', 1024, 1024], ['16:9', 1344, 768], ['9:16', 768, 1344], ['4:3', 1152, 864], ['3:4', 864, 1152]],
  video: [['16:9', 1280, 704], ['9:16', 704, 1280], ['1:1', 960, 960], ['Fast 16:9', 832, 480]],
};
// Advanced-Modus: Werte, die die einfachen Einstellungen sonst fuer dieses System festlegen (leer = Standard)
const PROFI = {
  bild: [
    { k: 'breite', name: 'Width', min: 256, max: 2048, step: 16, std: (f) => FORMATE.bild[f.format][1] },
    { k: 'hoehe', name: 'Height', min: 256, max: 2048, step: 16, std: (f) => FORMATE.bild[f.format][2] },
    { k: 'schritte', name: 'Steps', min: 1, max: 50, step: 1, std: (f, m) => (m.id === 'flux2-klein' ? 4 : 8) },
    { k: 'cfg', name: 'Guidance (CFG)', min: 1, max: 20, step: 0.5, std: () => 1 },
    { k: 'shift', name: 'Shift', min: 0.5, max: 20, step: 0.5, std: () => 3, nur: 'z-image' },
  ],
  video: [
    { k: 'breite', name: 'Width', min: 256, max: 1920, step: 32, std: (f) => FORMATE.video[f.format][1] },
    { k: 'hoehe', name: 'Height', min: 256, max: 1920, step: 32, std: (f) => FORMATE.video[f.format][2] },
    { k: 'sekunden', name: 'Length (s)', min: 1, max: 10, step: 1, std: (f) => f.sekunden },
    { k: 'fps', name: 'Frames per second', min: 8, max: 30, step: 1, std: () => 24 },
    { k: 'schritte', name: 'Steps', min: 1, max: 60, step: 1, std: () => 20 },
    { k: 'cfg', name: 'Guidance (CFG)', min: 1, max: 20, step: 0.5, std: () => 5 },
    { k: 'shift', name: 'Shift', min: 0.5, max: 20, step: 0.5, std: () => 8 },
  ],
  upscale: [
    { k: 'megapixel', name: 'Video size per frame (MP)', min: 0.5, max: 8, step: 0.1, std: () => 3.7 },
  ],
};
const profiFelder = (b, m) => (PROFI[b] || []).filter((x) => !x.nur || x.nur === m.id);
function profiBereich(box, b, f, m) {
  if (!profiFelder(b, m).length || m.wolke) return;
  const an = !!cfg.studioProfi;
  if (box.children.length > 1) box.appendChild(elem('div', 'm-trenner'));
  sSchalter(box, 'Advanced mode', 'Use at your own risk', an, (x) => { cfg.studioProfi = x; window.api.setConfig({ studioProfi: x }); zeichneStudio(); }, 's-profi');
  if (!an) return;
  box.appendChild(elem('div', 's-profi-info', 'The simple settings are tuned for your PC. Changing these can make results worse or much slower, or run out of graphics memory. Leave a field empty for the default.'));
  f.profi = f.profi || {};
  const raster = elem('div', 's-profi-felder');
  for (const d of profiFelder(b, m)) {
    const i = elem('input');
    i.type = 'number'; i.min = d.min; i.max = d.max; i.step = d.step;
    i.placeholder = String(d.std(f, m));
    i.value = f.profi[d.k] ?? '';
    i.dataset.k = 'profi-' + d.k;
    i.addEventListener('input', () => { f.profi[d.k] = i.value; });
    const z = elem('label', 's-feld');
    z.append(elem('span', null, d.name), i);
    raster.appendChild(z);
  }
  box.appendChild(raster);
}

const SPRACHEN = [['de', 'German'], ['en', 'English'], ['fr', 'French'], ['es', 'Spanish'], ['it', 'Italian'], ['nl', 'Dutch'], ['pl', 'Polish'], ['pt', 'Portuguese'], ['tr', 'Turkish'], ['ru', 'Russian'], ['ja', 'Japanese'], ['zh', 'Chinese']];

const studioZustand = {
  bereich: 'bild', st: null, galerie: [], auswahl: null,
  felder: {
    bild: { modell: '', prompt: '', format: 1, seed: '', bild: null }, // 1 = 16:9
    video: { modell: '', prompt: '', negativ: '', format: 0, sekunden: 5, bild: null, ton: true },
    upscale: { bild: null },
    stimme: { prompt: '', sprache: 'de', probe: null, erlaubt: false, ausdruck: 0.5 },
  },
  auftraege: new Map(), // vorgang -> letzter Stand
  laden: new Map(), // modell/einrichten -> Fortschritt
  verbessern: null, nr: 0,
};
const sz = studioZustand;
const dateiUrl = (f) => 'glowline://datei/?f=' + encodeURIComponent(f);
const artVon = (f) => (/\.(mp4|webm)$/i.test(f) ? 'video' : /\.(wav|mp3|flac)$/i.test(f) ? 'audio' : 'bild');

// ---------- Ansicht ----------
const tabsBox = $('#studio-tabs');
for (const [id, b] of Object.entries(BEREICHE)) {
  const k = elem('button', null, b.name);
  k.dataset.bereich = id;
  k.addEventListener('click', () => zeigeStudio(id));
  tabsBox.appendChild(k);
}
$('#studio-ordner').addEventListener('click', () => window.api.studioZeigen(null));
$('#studio-einst').addEventListener('click', (e) => { e.stopPropagation(); $('#einst-chip').click(); });

async function zeigeStudio(bereich) {
  ansicht = 'studio';
  document.body.dataset.ansicht = ansicht;
  if (bereich) sz.bereich = bereich;
  el.classList.add('versteckt');
  $('#chat').classList.add('versteckt');
  $('#artex').classList.add('versteckt');
  $('#apps').classList.add('versteckt');
  $('#studio').classList.remove('versteckt');
  umschalterZeigen('studio');
  zeichneStudio();
  zeichneLeiste();
  await ladeStudio(true);
}
window.zeigeStudio = zeigeStudio;

// beimOeffnen: die Wand wird zuerst mit der alten Liste gezeichnet – was inzwischen woanders entstanden ist
// (z. B. ein Bild aus Cowork), soll beim Reinkommen nicht als „neu“ aufploppen, nur Ergebnisse waehrend man zusieht
async function ladeStudio(beimOeffnen) {
  const [st, gal] = await Promise.all([window.api.studio().catch(() => null), window.api.studioGalerie().catch(() => [])]);
  sz.st = st;
  sz.galerie = gal;
  if (beimOeffnen) wandBereich = null;
  if (ansicht === 'studio') zeichneStudio();
}

function titel() {
  $('#titel-text').innerHTML = '';
  $('#titel-text').append(elem('b', null, 'Studio'), '  ·  ' + BEREICHE[sz.bereich].name);
}

function zeichneStudio() {
  if (ansicht !== 'studio') return;
  titel();
  // Film nur auf dem PC (braucht die eigene Grafikkarte)
  if (sz.bereich === 'film' && sz.st && sz.st.fern) sz.bereich = 'bild';
  for (const b of tabsBox.children) { b.classList.toggle('an', b.dataset.bereich === sz.bereich); b.classList.toggle('versteckt', b.dataset.bereich === 'film' && !!(sz.st && sz.st.fern)); }
  const st = sz.st;
  // Bilder, Video, Upscale, Stimme: Galerie-Wand mit runder Eingabe; Film, Einrichten und Laden: zwei Spalten wie bisher
  const wand = !!st && !!st.eingerichtet && sz.bereich !== 'film';
  $('#studio').classList.toggle('wand', wand);
  if (wand) { zeichneWand(); return; }
  $('#studio').classList.remove('leer');
  zeichneGross();
  const links = $('#studio-links'), rechts = $('#studio-rechts');
  // Fokus und Cursor im Textfeld behalten, wenn waehrend des Tippens neu gezeichnet wird
  const a = document.activeElement;
  const merk = a && links.contains(a) && a.dataset.k ? { k: a.dataset.k, s: a.selectionStart, e: a.selectionEnd, top: a.scrollTop } : null;
  const scroll = links.scrollTop;
  links.innerHTML = '';
  rechts.innerHTML = '';
  $('#studio-haupt').classList.toggle('einrichtung', !st || !st.eingerichtet);
  if (!st) { links.append(elem('div', 's-leer', 'Loading…')); return; }
  if (!st.eingerichtet) { zeichneStudioEinrichtung(rechts); return; }
  zeichneFilm(links, rechts);
  links.scrollTop = scroll;
  if (merk) {
    const n = links.querySelector(`[data-k="${merk.k}"]`);
    if (n) { n.focus(); try { n.setSelectionRange(merk.s, merk.e); } catch {} n.scrollTop = merk.top; }
  }
}
const laufZeile = (l) => [l.schritt ? 'Step ' + l.schritt : '', dauer(Date.now() - (l.start || Date.now()))].filter(Boolean).join(' · ');

// Zwei Klicks: erst "Yes, cancel" (rot), dann ausfuehren. Gilt 4 s und uebersteht Neuzeichnen (Zustand in sz.sicher).
function sicherKnopf(text, schluessel, aktion) {
  const b = elem('button', 'm-knopf', text);
  const offen = () => !!sz.sicher && sz.sicher.k === schluessel && Date.now() - sz.sicher.zeit < 4000;
  const zurueck = (ms) => setTimeout(() => { if (b.isConnected && !b.disabled && !offen()) { b.classList.remove('sicher'); b.textContent = text; } }, ms);
  const frage = 'Yes, ' + text.toLowerCase();
  if (offen()) { b.classList.add('sicher'); b.textContent = frage; zurueck(4100 - (Date.now() - sz.sicher.zeit)); }
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!offen()) { sz.sicher = { k: schluessel, zeit: Date.now() }; b.classList.add('sicher'); b.textContent = frage; zurueck(4100); return; }
    sz.sicher = null;
    aktion(b);
  });
  return b;
}
const abbrechenMit = (vorgang) => (b) => { b.disabled = true; b.classList.remove('sicher'); b.textContent = 'Cancelling…'; window.api.studioAbbrechen(vorgang); };

// ---------- Einrichten (einmalig) ----------
function zeichneStudioEinrichtung(box) {
  const k = elem('div', 's-einrichten');
  if (sz.st.fern) {
    k.append(elem('b', null, 'Studio on your PC'),
      elem('p', null, sz.st.offline ? 'Your PC is not reachable right now – turn it on (or wake it up under Link) and open EverThink there.'
        : 'The Studio is not set up on ' + (sz.st.pc || 'your PC') + ' yet. Open EverThink there → Studio → “Set up Studio”. Images and videos are then made on the PC’s graphics card and land here.'));
    const nochmal = elem('button', 's-los', 'Check again');
    nochmal.addEventListener('click', async () => { sz.st = await window.api.studio(); zeichneStudio(); });
    k.appendChild(nochmal);
    box.appendChild(k);
    return;
  }
  k.append(elem('b', null, 'EverThink Studio'),
    elem('p', null, 'Create images, videos, sharper upscales and voices on your own graphics card – private and free. '
      + 'The one-time setup downloads the engine (about 5 GB) into EverThink. Nothing else to install.'));
  const l = sz.laden.get('einrichten');
  if (l && !l.fertig) {
    const b = elem('div', 's-balken');
    const i = elem('i');
    i.style.width = (l.prozent || 0) + '%';
    b.appendChild(i);
    k.append(b, elem('small', null, `Step ${(l.schritt || 0) + 1} of ${l.schritte || 5}: ${l.titel || 'Starting'}${l.text ? ' – ' + l.text : ''}`));
    const ab = sicherKnopf('Cancel', 'abbruch:einrichten', abbrechenMit('einrichten'));
    k.appendChild(ab);
  } else {
    if (l && l.fehler) k.appendChild(elem('small', 's-fehler', l.fehler === 'cancelled' ? 'Setup cancelled.' : 'Setup failed: ' + l.fehler));
    const los = elem('button', 's-los', l && l.fehler ? 'Try again' : 'Set up Studio');
    los.addEventListener('click', () => { sz.laden.set('einrichten', { prozent: 0 }); window.api.studioEinrichten(); zeichneStudio(); });
    k.appendChild(los);
    k.appendChild(elem('small', null, 'Needs an NVIDIA graphics card (8 GB or more recommended) and about 25–50 GB free space for the models you pick. Stored in ' + String(sz.st.ordner || '').replace(/^C:\\Users\\[^\\]+/i, '~') + '.'));
  }
  box.appendChild(k);
}

// ---------- Eingaben ----------
function modelleFuer(bereich) { return Object.values(sz.st.modelle).filter((m) => m.art === bereich); }
function aktivesModell(bereich) {
  const liste = modelleFuer(bereich);
  const gew = liste.find((m) => m.id === sz.felder[bereich].modell) || liste.find((m) => m.da && m.id === (cfg.studioStandard || {})[bereich]);
  // ohne Wahl: lieber ein lokales (kostenloses) Modell als ein Cloud-Modell
  return gew || liste.find((m) => m.da && !m.wolke) || liste.find((m) => m.da) || liste[0];
}

function feld(label, inhalt) {
  // nur einfache Eingaben in ein <label>: ein Klick daneben loest sonst den ersten Knopf darin aus (z. B. Format 1:1, Remove)
  const f = elem(inhalt.matches('input, select, textarea') ? 'label' : 'div', 's-feld');
  f.append(elem('span', null, label), inhalt);
  return f;
}

// Aufs Handy: QR-Code fuer eine fertige Datei (gilt eine Stunde, nur im Heimnetz)
function handyKnopf(datei, titel, cls) {
  const k = elem('button', cls || 'm-knopf', 'Send to phone');
  k.title = 'Show a QR code – scan it with your phone (same Wi-Fi)';
  k.addEventListener('click', async () => {
    k.disabled = true;
    try { handyFenster(await window.api.handyTeilen(datei, titel)); } catch (e) { hinweis(fehlerText(e)); }
    k.disabled = false;
  });
  return k;
}
function handyFenster(r) {
  const alt = $('#handy-fenster');
  if (alt) alt.remove();
  const hg = elem('div', 'h-hinter');
  hg.id = 'handy-fenster';
  const box = elem('div', 'h-box');
  const qr = elem('div', 'h-qr');
  qr.innerHTML = r.svg; // von qrcode-generator im Hauptprozess erzeugt, nur Rechtecke
  const url = elem('code', null, r.url);
  const bis = new Date(r.bis).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const zu = () => { hg.remove(); document.removeEventListener('keydown', taste); };
  const taste = (e) => { if (e.key === 'Escape') zu(); };
  const leiste = elem('div', 's-aktionen');
  const kopieren = elem('button', 'm-knopf', 'Copy link');
  kopieren.addEventListener('click', () => { navigator.clipboard.writeText(r.url).then(() => hinweis('Link copied')).catch(() => {}); });
  const stopp = elem('button', 'm-knopf', 'Stop sharing');
  stopp.addEventListener('click', () => { window.api.handyStopp(r.schluessel); hinweis('Sharing stopped'); zu(); });
  const fertig = elem('button', 's-los', 'Done');
  fertig.addEventListener('click', zu);
  leiste.append(kopieren, stopp);
  box.append(elem('b', null, 'Scan with your phone'), qr, url,
    elem('small', null, `Your phone must be in the same Wi-Fi as this PC. The link works until ${bis}. If Windows asks about the firewall, allow private networks.`), leiste, fertig);
  hg.appendChild(box);
  hg.addEventListener('click', (e) => { if (e.target === hg) zu(); });
  document.addEventListener('keydown', taste);
  document.body.appendChild(hg);
}

function besserGrund(f) {
  if (studioRechnet()) return 'Wait for the current job to finish';
  if (!f.prompt.trim()) return 'Type your idea first';
  if (!chatModell()) return 'Choose a chat model first';
  return '';
}
function zeichneKnopfStudio() {
  const k = $('#studio-los');
  if (!k || sz.bereich === 'film') return;
  const b = sz.bereich, f = sz.felder[b], m = aktivesModell(b);
  let grund = '';
  if (!m || !m.da) grund = m && m.wolke ? 'Add your Higgsfield API key first (Models → Accounts)' : 'Download the model first';
  else if ((b === 'bild' || b === 'video' || b === 'stimme') && !f.prompt.trim()) grund = b === 'stimme' ? 'Type a text first' : 'Write a prompt first';
  else if (b === 'upscale' && !f.bild) grund = 'Pick an image or video first';
  else if (b === 'stimme' && f.probe && !f.erlaubt) grund = 'Confirm the voice permission first';
  const verbessern = $('#studio-reihe .s-besser');
  if (verbessern) {
    const warum = besserGrund(f);
    verbessern.disabled = !!sz.verbessern || !!warum;
    verbessern.title = warum || 'Use your chat model to improve the prompt';
    const hinweis = $('#studio-hilfe');
    hinweis.textContent = f.promptFehler || (warum && f.prompt.trim() ? warum : '');
    if (f.prompt.trim() && !chatModell() && !studioRechnet()) {
      const wahl = elem('button', 'kreis klein text', 'Choose a chat model');
      wahl.addEventListener('click', modellFenster);
      hinweis.replaceChildren(wahl);
    }
    hinweis.classList.toggle('versteckt', !hinweis.textContent);
  } else $('#studio-hilfe').classList.add('versteckt');
  k.disabled = !!grund;
  k.title = grund || (k.dataset.text || 'Start') + (m && m.wolke ? ' (paid)' : '') + (b === 'upscale' ? '' : ' (Enter)');
  const n = $('#studio-nacht');
  if (n) { n.disabled = !!grund; n.title = grund || 'Collect jobs and let the Studio make them at night, one after another'; }
}

// ---------- Starten ----------
function baueAuftrag() {
  const b = sz.bereich, f = sz.felder[b], m = aktivesModell(b);
  zeichneKnopfStudio();
  if ($('#studio-los') && $('#studio-los').disabled) { hinweis($('#studio-los').title); return null; }
  const id = String(Date.now()) + (++sz.nr);
  const a = { id, modell: m.id };
  if (b === 'bild') { const [, w, h] = FORMATE.bild[f.format]; Object.assign(a, { prompt: f.prompt.trim(), breite: w, hoehe: h, seed: f.seed }); if (m.referenz && f.bild) a.bildDatei = f.bild; }
  if (b === 'video') {
    const [name, w, h] = FORMATE.video[f.format];
    Object.assign(a, { prompt: f.prompt.trim(), negativ: f.negativ.trim(), breite: w, hoehe: h, sekunden: f.sekunden, bildDatei: f.bild });
    // Cloud: Seitenverhaeltnis + Aufloesung statt Pixel ("Fast 16:9" = 480p)
    if (m.wolke) Object.assign(a, { seitenverhaeltnis: name.replace('Fast ', ''), aufloesung: name.startsWith('Fast') ? '480p' : '720p', ton: f.ton !== false });
  }
  if (b === 'upscale') a.bildDatei = f.bild;
  if (b === 'stimme') Object.assign(a, { prompt: f.prompt.trim(), sprache: f.sprache, bildDatei: f.probe, ausdruck: f.ausdruck });
  // Advanced-Modus: eigene Werte ueberschreiben die einfachen (die Grenzen prueft der Hauptprozess nochmal)
  if (cfg.studioProfi && !m.wolke && f.profi) {
    for (const d of profiFelder(b, m)) {
      const v = f.profi[d.k];
      if (v !== '' && v != null && Number.isFinite(+v)) a[d.k] = Math.min(d.max, Math.max(d.min, +v));
    }
  }
  return { a, b, m, id };
}
function starte() {
  const x = baueAuftrag();
  if (!x) return;
  const { a, b, m, id } = x;
  sz.auftraege.set('auftrag:ui' + id, { vorgang: 'auftrag:ui' + id, art: b, modell: m.id, prompt: a.prompt || '', text: m.wolke ? 'Sending to Higgsfield…' : 'Waiting…', start: Date.now(), wolke: !!m.wolke });
  sz.auswahl = { vorgang: 'auftrag:ui' + id }; // nur fuer laufenderAuftrag(), die Grossansicht bleibt zu
  // Eingabe leeren (wie im Chat) – der Prompt bleibt am Ergebnis ("Use prompt" in der Grossansicht)
  if (b !== 'upscale') sz.felder[b].prompt = '';
  window.api.studioAuftrag(a);
  zeichneStudio();
  $('#studio-wand').scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- Prompt verbessern (mit dem Chat-Modell) ----------
// nur Auftraege auf der eigenen Grafikkarte zaehlen (Cloud-Videos laufen bei Higgsfield)
const studioRechnet = () => [...sz.auftraege.values()].some((a) => !a.fertig && !a.wolke);
function verbessere(modus, f) {
  if (besserGrund(f)) return zeichneKnopfStudio();
  f.promptFehler = '';
  const model = chatModell();
  const id = 'studio' + ++sz.nr;
  sz.verbessern = { id, f, modus, text: '' };
  window.api.chat({ id, model, system: MODI[modus].system, nachrichten: [{ role: 'user', content: f.prompt.trim() }] });
  zeichneStudio();
}
window.api.onChat((p) => {
  const v = sz.verbessern;
  if (!v || p.id !== v.id) return;
  if (p.text != null) v.text = p.text;
  if (!p.fertig) return;
  sz.verbessern = null;
  if (p.fehler) v.f.promptFehler = p.fehler === 'stopped' ? 'Stopped' : fehlerText(p.fehler);
  else {
    const bloecke = [...v.text.matchAll(/```[^\n`]*\n?([\s\S]*?)```/g)].map((m) => m[1].trim());
    const neu = ersterCode(v.text) || v.text.trim();
    if (neu) v.f.prompt = neu;
    if (v.modus === 'video' && bloecke[1]) v.f.negativ = bloecke[1];
    hinweis('Prompt improved – edit it if you like');
  }
  zeichneStudio();
});

// ---------- Vorschau + Galerie ----------
function laufenderAuftrag() {
  if (sz.auswahl && sz.auswahl.vorgang) return sz.auftraege.get(sz.auswahl.vorgang) || null;
  return null;
}

function medienElem(datei, gross) {
  const a = artVon(datei);
  if (a === 'video') { const v = elem('video'); v.src = dateiUrl(datei); v.loop = true; v.muted = !gross; v.playsInline = true; if (gross) { v.controls = true; v.autoplay = true; } else v.preload = 'metadata'; return v; }
  if (a === 'audio') {
    if (!gross) return elem('div', 's-audio-mini', '♪');
    const box = elem('div', 's-audio');
    const au = elem('audio'); au.controls = true; au.src = dateiUrl(datei);
    box.append(elem('div', 's-welle', '♪'), au);
    return box;
  }
  const i = elem('img'); i.src = dateiUrl(datei); i.loading = 'lazy'; return i;
}

// ---------- Galerie-Wand (Bilder, Video, Upscale, Stimme) ----------
// Alle Ergebnisse des Bereichs als Wand, unten die runde Eingabe (wie Cowork), darueber das Dock mit den Bereichen.
// Klick auf ein Ergebnis oeffnet die Grossansicht (sz.auswahl = { datei }).
const WAND = {
  bild: { titel: 'What do you want to create?', platz: 'Describe an image…', unter: 'Images are saved to your Studio folder' },
  video: { titel: 'What should move?', platz: 'Describe a short scene…', unter: 'Videos are saved to your Studio folder' },
  upscale: { titel: 'Make something sharper', platz: 'Drop an image or video, or pick one with +', unter: 'Images get 4× bigger, videos about 2× sharper' },
  stimme: { titel: 'Who should speak?', platz: 'Type what the voice should say…', unter: 'Only clone voices you are allowed to use' },
};
const DOCK = {
  bild: { i: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>', info: 'Pictures from a prompt' },
  video: { i: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3z"/>', info: 'Short clips, from text or an image' },
  upscale: { i: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>', info: 'Make images and videos sharper' },
  stimme: { i: '<path d="M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4"/>', info: 'Text to speech, clone a voice' },
  film: { i: '<rect x="2" y="2" width="20" height="20" rx="2.5"/><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5"/>', info: 'Scenes to a whole film' },
};
const SVG = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  hoch: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  regler: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  funken: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  ordner: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  weg: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  zu: '<path d="M18 6 6 18M6 6l12 12"/>',
  links: '<path d="m15 18-6-6 6-6"/>',
  rechts: '<path d="m9 18 6-6-6-6"/>',
  datei: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  mond: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  stimme: '<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/>',
};
const svgVon = (d, cls) => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24">${d}</svg>`;

// Prompts der eigenen Ergebnisse merken (fuer "Use prompt" in der Grossansicht)
const PROMPTS_SPEICHER = 'glowline.studio.prompts';
let studioPrompts = {};
try { studioPrompts = JSON.parse(localStorage.getItem(PROMPTS_SPEICHER) || '{}') || {}; } catch {}
function merkePrompt(dateien, prompt) {
  if (!prompt || !Array.isArray(dateien)) return;
  for (const d of dateien) studioPrompts[d] = prompt;
  const k = Object.keys(studioPrompts);
  if (k.length > 400) for (const x of k.slice(0, k.length - 400)) delete studioPrompts[x];
  try { localStorage.setItem(PROMPTS_SPEICHER, JSON.stringify(studioPrompts)); } catch {}
}

// welche Datei gehoert zu welchem Bereich (Unterordner bild/video/upscale/stimme, sonst nach Endung)
function wandListe(b = sz.bereich) {
  const art = { bild: 'bild', video: 'video', upscale: 'bild', stimme: 'audio' }[b];
  const unter = /[\\/](bild|video|upscale|stimme)[\\/]/;
  return sz.galerie.filter((g) => { const m = unter.exec(g.datei); return m ? m[1] === b : artVon(g.datei) === art; }).map((g) => g.datei);
}
const laufende = (b = sz.bereich) => [...sz.auftraege.values()].filter((a) => a.art === b && !a.fertig);
// Datei-Anhang je Bereich: Referenzbild, Startbild, Quelle fuers Upscaling, Stimmprobe
const ANHANG = { bild: ['bild', 'bild'], video: ['bild', 'bild'], upscale: ['bild', 'bildvideo'], stimme: ['probe', 'audio'] };

function zeichneWand() {
  const b = sz.bereich, f = sz.felder[b], m = aktivesModell(b), w = WAND[b];
  const offen = [...document.querySelectorAll('#studio-reihe .s-menue:not(.versteckt)')].map((x) => x.dataset.m);
  zeichneDock();
  zeichneRaster();
  const t = $('#studio-text');
  const wert = b === 'upscale' ? '' : f.prompt;
  if (t.value !== wert) t.value = wert;
  t.placeholder = w.platz;
  t.readOnly = b === 'upscale';
  textGroesse();
  $('#studio-leer-titel').textContent = w.titel;
  sZeichneAnhang();
  zeichneReihe(offen);
  const fehlt = m && !m.da;
  $('#studio-unter').textContent = !m ? '' : fehlt ? (m.wolke ? 'Add your Higgsfield API key for ' + m.name + ' (model menu → Add key)' : sz.st.fern ? m.name + ' is not on your PC yet – download it there' : m.name + ' is not downloaded yet – open the model menu to get it')
    : m.wolke ? 'Runs on Higgsfield’s servers and is paid from your Higgsfield balance (per second of video). Cancel is free only while the job is still queued.'
    : sz.st.fern ? 'Runs on the graphics card of ' + (sz.st.pc || 'your PC') + ' · the result is saved on this laptop' : 'Runs on your GPU · ' + w.unter;
  $('#studio-unter').classList.toggle('wichtig', !!(m && (m.wolke || fehlt)));
  const leer = !wandListe().length && !laufende().length;
  $('#studio').classList.toggle('leer', leer);
  if (!sz.st.fern) { const n = $('#studio-nacht-platz'); n.replaceChildren(); nachtBereich(n); }
  zeichneGross();
  zeichneKnopfStudio();
}

function zeichneDock() {
  const d = $('#studio-dock');
  d.replaceChildren();
  for (const [id, x] of Object.entries(DOCK)) {
    if (id === 'film' && sz.st && sz.st.fern) continue;
    const k = elem('button', id === sz.bereich ? 'an' : '');
    k.dataset.bereich = id;
    k.title = x.info;
    k.innerHTML = svgVon(x.i);
    k.append(elem('span', null, BEREICHE[id].name));
    k.addEventListener('click', () => { if (id !== sz.bereich) zeigeStudio(id); });
    d.appendChild(k);
  }
}

// ----- Wand: Kacheln wiederverwenden, damit Bilder nicht flackern und Videos nicht neu laden -----
let wandBereich = null;
function zeichneRaster() {
  const r = $('#studio-raster');
  const alt = new Map([...r.children].map((k) => [k.dataset.key, k]));
  const neuerBereich = wandBereich !== sz.bereich;
  wandBereich = sz.bereich;
  const liste = [];
  for (const a of laufende()) {
    const k = alt.get('v:' + a.vorgang) || laufKachel(a);
    laufSetzen(k, a);
    liste.push(k);
  }
  for (const d of wandListe()) liste.push(alt.get(d) || wandKachel(d, !neuerBereich && alt.size > 0));
  const gleich = liste.length === r.children.length && liste.every((k, i) => r.children[i] === k);
  if (!gleich) r.replaceChildren(...liste);
}
function wandKachel(datei, neu) {
  const k = elem('button', 's-wk' + (neu ? ' neu' : ''));
  k.dataset.key = datei;
  k.title = datei.split(/[\\/]/).pop();
  const a = artVon(datei);
  if (a === 'audio') {
    k.classList.add('ton');
    k.innerHTML = svgVon(DOCK.stimme.i);
    k.append(elem('small', null, k.title));
  } else {
    const med = medienElem(datei, false);
    k.appendChild(med);
    if (a === 'video') {
      k.classList.add('film');
      k.addEventListener('mouseenter', () => { med.play().catch(() => {}); });
      k.addEventListener('mouseleave', () => { med.pause(); });
    }
  }
  k.addEventListener('click', () => { sz.auswahl = { datei }; zeichneGross(); });
  return k;
}
const RING = 2 * Math.PI * 16;
function laufKachel(a) {
  const k = elem('div', 's-wk lauf s-lauf neu');
  k.dataset.key = 'v:' + a.vorgang;
  k.dataset.v = a.vorgang;
  k.innerHTML = `<svg class="s-ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16"/><circle class="voll" cx="20" cy="20" r="16" stroke-dasharray="${RING}" stroke-dashoffset="${RING}" transform="rotate(-90 20 20)"/></svg>`;
  k.append(elem('small'), elem('p', null, (a.vonAgent ? 'From a coding agent: ' : '') + (a.prompt || '')));
  k.appendChild(sicherKnopf('Cancel', 'abbruch:' + a.vorgang, abbrechenMit(a.vorgang)));
  return k;
}
function laufSetzen(k, a) {
  const p = Math.max(0, Math.min(100, a.prozent || 0));
  k.querySelector('.voll').style.strokeDashoffset = RING * (1 - p / 100);
  k.querySelector('small').textContent = a.wartet ? 'Waiting for the GPU…' : p ? p + ' %' : (a.text || 'Starting…');
  k.title = [a.text, laufZeile(a)].filter(Boolean).join(' · ');
}
// laufende Auftraege ohne Neuzeichnen aktualisieren
function aktualisiereLauf() {
  if (!$('#studio').classList.contains('wand')) return;
  const kacheln = new Map([...document.querySelectorAll('#studio-raster .s-wk.lauf')].map((t) => [t.dataset.v, t]));
  for (const a of laufende()) {
    const t = kacheln.get(a.vorgang);
    if (!t) return zeichneStudio(); // neuer Auftrag: Kachel fehlt noch
    laufSetzen(t, a);
  }
}

// ----- Eingabe -----
const studioText = $('#studio-text');
function textGroesse() { studioText.style.height = 'auto'; studioText.style.height = Math.min(200, studioText.scrollHeight) + 'px'; }
studioText.addEventListener('input', () => { const f = sz.felder[sz.bereich]; if (sz.bereich !== 'upscale') f.prompt = studioText.value; f.promptFehler = ''; textGroesse(); zeichneKnopfStudio(); });
studioText.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); starte(); } });
// Dateien in die Eingabe oder auf die Wand ziehen
for (const z of [$('#studio-eingabe'), $('#studio-wand')]) {
  z.addEventListener('dragover', (e) => { if (!$('#studio').classList.contains('wand')) return; e.preventDefault(); $('#studio-karte').classList.add('ziehen'); });
  z.addEventListener('dragleave', () => $('#studio-karte').classList.remove('ziehen'));
  z.addEventListener('drop', (e) => {
    $('#studio-karte').classList.remove('ziehen');
    if (!$('#studio').classList.contains('wand')) return;
    e.preventDefault();
    const d = e.dataTransfer.files[0];
    const p = d && window.api.pfadVon(d);
    if (p) anhangSetzen(p, true);
  });
}
function anhangSetzen(p, gezogen) {
  const b = sz.bereich, [schl, art] = ANHANG[b];
  if (b === 'bild' && !aktivesModell('bild').referenz) { hinweis('This model can’t use a reference image – pick FLUX.2 klein'); return; }
  const ok = art === 'audio' ? /\.(wav|mp3|flac|ogg|m4a)$/i.test(p) : art === 'bildvideo' ? /\.(png|jpe?g|webp|mp4|webm)$/i.test(p) : /\.(png|jpe?g|webp)$/i.test(p);
  if (!ok) { hinweis(art === 'audio' ? 'Please drop an audio file' : art === 'bildvideo' ? 'Please drop an image or a video' : 'Please drop an image'); return; }
  if (gezogen) window.api.studioFreigeben(p);
  sz.felder[b][schl] = p;
  zeichneStudio();
}
async function sAnhangWaehlen() {
  const p = await window.api.studioWaehle(ANHANG[sz.bereich][1]);
  if (p) anhangSetzen(p);
}
function sZeichneAnhang() {
  const box = $('#studio-anhang'), b = sz.bereich, f = sz.felder[b], [schl, art] = ANHANG[b];
  const wert = f[schl] && (b !== 'bild' || aktivesModell('bild').referenz) ? f[schl] : null;
  if (box.dataset.f === (wert || '') + b) return; // unveraendert: Video/Audio nicht neu starten
  box.dataset.f = (wert || '') + b;
  box.replaceChildren();
  box.classList.toggle('versteckt', !wert);
  if (!wert) return;
  const d = elem('div', 's-datei voll' + (art === 'audio' ? ' ton' : ''));
  if (art === 'audio') { const a = elem('audio'); a.controls = true; a.src = dateiUrl(wert); d.appendChild(a); }
  else if (/\.(mp4|webm)$/i.test(wert)) { const v = elem('video'); v.src = dateiUrl(wert); v.muted = true; v.loop = true; v.autoplay = true; d.appendChild(v); }
  else { const i = elem('img'); i.src = dateiUrl(wert); d.appendChild(i); }
  const x = elem('button', 's-datei-weg', '✕');
  x.title = 'Remove';
  x.addEventListener('click', () => { f[schl] = null; zeichneStudio(); });
  d.appendChild(x);
  const name = { bild: 'Reference image', video: 'Start image', upscale: 'To upscale', stimme: 'Voice sample' }[b];
  const t = elem('div', 's-datei-text');
  t.append(elem('b', null, name), elem('small', null, wert.split(/[\\/]/).pop()));
  if (b === 'stimme') {
    const c = elem('label', 's-erlaubt');
    const cb = elem('input'); cb.type = 'checkbox'; cb.checked = f.erlaubt;
    cb.addEventListener('change', () => { f.erlaubt = cb.checked; zeichneKnopfStudio(); });
    c.append(cb, elem('span', null, 'This is my voice, or I have permission to use it.'));
    t.appendChild(c);
  }
  box.append(d, t);
}

// ----- Reihe in der Eingabe: + · Modell · Optionen · Einstellungen … Improve · Mikro · Senden -----
function sMenue(reihe, key, knopf, fuelle, offen, cls) {
  const w = elem('div', 's-mw');
  const mn = elem('div', 'menue s-menue versteckt' + (cls ? ' ' + cls : ''));
  mn.dataset.m = key;
  fuelle(mn);
  knopf.addEventListener('mousedown', (e) => e.stopPropagation());
  knopf.addEventListener('click', () => {
    const zu = !mn.classList.contains('versteckt');
    for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
    if (!zu) { mn.style.animation = ''; mn.classList.remove('versteckt'); }
  });
  if (offen.includes(key)) { mn.style.animation = 'none'; mn.classList.remove('versteckt'); }
  w.append(knopf, mn);
  reihe.appendChild(w);
  return mn;
}
function sZeile(mn, titel, info, an, tun, ikon) {
  const z = elem('button', an ? 'aktuell' : '');
  if (ikon) z.innerHTML = svgVon(ikon);
  const t = elem('span');
  t.append(elem('b', null, titel));
  if (info) t.append(elem('small', null, info));
  z.append(t);
  if (an) z.insertAdjacentHTML('beforeend', `<svg class="mm-haken" viewBox="0 0 24 24">${HAKEN}</svg>`);
  z.addEventListener('click', () => { mn.classList.add('versteckt'); tun(); });
  mn.appendChild(z);
  return z;
}
function sSchalter(mn, titel, info, an, tun, cls) {
  const z = elem('div', 'mm-schalter' + (cls ? ' ' + cls : ''));
  const t = elem('span');
  t.append(elem('b', null, titel));
  if (info) t.append(elem('small', null, info));
  const sw = elem('label', 'schalter'), cb = elem('input');
  cb.type = 'checkbox'; cb.checked = an;
  sw.append(cb, elem('span'));
  cb.addEventListener('change', () => tun(cb.checked));
  z.addEventListener('click', (e) => { if (!sw.contains(e.target)) cb.click(); });
  z.append(t, sw);
  mn.appendChild(z);
  return z;
}
function pille(text, titel) {
  const k = elem('button', 'kreis klein text');
  k.append(elem('span', null, text));
  k.insertAdjacentHTML('beforeend', PFEIL_AB);
  if (titel) k.title = titel;
  return k;
}
const rund = (d, titel, cls) => { const k = elem('button', 'kreis klein' + (cls ? ' ' + cls : '')); k.innerHTML = svgVon(d); k.title = titel; k.setAttribute('aria-label', titel); return k; };

function zeichneReihe(offen) {
  const r = $('#studio-reihe'), b = sz.bereich, f = sz.felder[b], m = aktivesModell(b);
  r.replaceChildren();
  // + : Datei dazu, Nacht-Warteschlange
  sMenue(r, 'plus', rund(SVG.plus, 'Add a file, night queue …'), (mn) => {
    if (b === 'bild' && m.referenz) sZeile(mn, 'Reference image', 'Use a character, person or object as a template', false, sAnhangWaehlen, SVG.datei);
    if (b === 'video') sZeile(mn, 'Start image', 'Animate an image from your PC', false, sAnhangWaehlen, SVG.datei);
    if (b === 'stimme') sZeile(mn, 'Voice sample', 'Clone a voice from 5–15 s of audio', false, sAnhangWaehlen, SVG.stimme);
    if (b === 'upscale') sZeile(mn, 'Choose a file…', 'An image or a video from your PC', false, sAnhangWaehlen, SVG.datei);
    // eigene Bilder/Videos direkt nehmen (Startbild, Upscale)
    if (b === 'video' || b === 'upscale') {
      const eigene = sz.galerie.map((g) => g.datei).filter((d) => !/[\\/]upscale[\\/]/.test(d) && (artVon(d) === 'bild' || (b === 'upscale' && artVon(d) === 'video'))).slice(0, 8);
      if (eigene.length) {
        mn.appendChild(elem('div', 'mm-kopf', 'From your Studio'));
        const g = elem('div', 's-zuletzt');
        for (const d of eigene) {
          const k = elem('button');
          k.title = d.split(/[\\/]/).pop();
          k.appendChild(medienElem(d, false));
          k.addEventListener('click', () => { mn.classList.add('versteckt'); f.bild = d; zeichneStudio(); });
          g.appendChild(k);
        }
        mn.appendChild(g);
      }
    }
    if (!m.wolke && !sz.st.fern) {
      if (mn.children.length) mn.appendChild(elem('div', 'm-trenner'));
      sZeile(mn, 'Add to night queue', 'Collect jobs – the Studio makes them at night', false, zurNacht, SVG.mond).id = 'studio-nacht';
    }
  }, offen);
  // Modell
  const liste = modelleFuer(b);
  sMenue(r, 'modell', pille(m.name.replace(/ Multilingual$/, '') + (m.wolke ? ' · paid' : ''), 'Pick a model'), (mn) => {
    mn.appendChild(elem('div', 'mm-kopf', 'Model'));
    for (const x of liste) mn.appendChild(sModellZeile(x, x.id === m.id, mn));
  }, offen, 'breit');
  // Optionen des Bereichs
  if (b === 'bild' || b === 'video') {
    const [n] = FORMATE[b][f.format];
    sMenue(r, 'format', pille(n, 'Format'), (mn) => {
      mn.appendChild(elem('div', 'mm-kopf', 'Format'));
      FORMATE[b].forEach(([fn, w, h], i) => sZeile(mn, fn, `${w} × ${h}`, i === f.format, () => { f.format = i; zeichneStudio(); }));
    }, offen, 'flach');
  }
  if (b === 'video') {
    const [min, max] = m.sekunden || [1, 5];
    f.sekunden = Math.min(max, Math.max(min, f.sekunden));
    sMenue(r, 'laenge', pille(f.sekunden + ' s', 'Length'), (mn) => {
      mn.appendChild(elem('div', 'mm-kopf', 'Length'));
      for (let s = min; s <= max; s++) sZeile(mn, s + ' s', '', s === f.sekunden, () => { f.sekunden = s; zeichneStudio(); });
    }, offen, 'flach');
  }
  if (b === 'stimme') {
    sMenue(r, 'stimme', pille(f.probe ? 'Cloned voice' : 'Default voice', 'Voice'), (mn) => {
      mn.appendChild(elem('div', 'mm-kopf', 'Voice'));
      sZeile(mn, 'Default voice', 'The model’s own voice', !f.probe, () => { f.probe = null; zeichneStudio(); });
      sZeile(mn, 'Clone from a file…', '5–15 s of clear speech', !!f.probe, sAnhangWaehlen);
    }, offen, 'flach');
    sMenue(r, 'sprache', pille((SPRACHEN.find(([c]) => c === f.sprache) || [, 'German'])[1], 'Language'), (mn) => {
      mn.appendChild(elem('div', 'mm-kopf', 'Language'));
      for (const [c, n] of SPRACHEN) sZeile(mn, n, '', c === f.sprache, () => { f.sprache = c; zeichneStudio(); });
    }, offen, 'flach lang');
  }
  // Einstellungen: Seed, Avoid, Ton, Ausdruck, Advanced
  const einst = (mn) => {
    mn.appendChild(elem('div', 'mm-kopf', 'Settings'));
    if (b === 'bild') {
      const z = elem('label', 'mm-schalter');
      const t = elem('span'); t.append(elem('b', null, 'Seed'), elem('small', null, 'Same seed + prompt = same image'));
      const s = elem('input', 's-seed');
      s.value = f.seed; s.placeholder = 'random'; s.inputMode = 'numeric'; s.dataset.k = 'seed';
      s.addEventListener('input', () => { f.seed = s.value.replace(/\D/g, ''); if (s.value !== f.seed) s.value = f.seed; });
      z.append(t, s);
      mn.appendChild(z);
    }
    if (b === 'video' && m.wolke) sSchalter(mn, 'With sound', 'The cloud model makes sound too', f.ton !== false, (an) => { f.ton = an; });
    if (b === 'video' && !m.wolke) {
      const z = elem('label', 'mm-block');
      const n = elem('textarea');
      n.rows = 2; n.dataset.k = 'negativ'; n.value = f.negativ; n.placeholder = 'blurry, low quality, static, distorted…'; n.spellcheck = false;
      n.addEventListener('input', () => { f.negativ = n.value; });
      z.append(elem('b', null, 'Avoid'), n);
      mn.appendChild(z);
    }
    if (b === 'stimme') {
      const z = elem('div', 'mm-block');
      const kopf = elem('div', 'mm-zeile');
      const w = elem('small', null, f.ausdruck.toFixed(2));
      kopf.append(elem('b', null, 'Expressiveness'), w);
      const rg = elem('input');
      rg.type = 'range'; rg.min = 0.25; rg.max = 1.5; rg.step = 0.05; rg.value = f.ausdruck;
      rg.addEventListener('input', () => { f.ausdruck = +rg.value; w.textContent = (+rg.value).toFixed(2); });
      z.append(kopf, rg);
      mn.appendChild(z);
    }
    profiBereich(mn, b, f, m);
  };
  const hatEinst = b === 'bild' || b === 'video' || b === 'stimme' || (profiFelder(b, m).length && !m.wolke);
  if (hatEinst) sMenue(r, 'einst', rund(SVG.regler, 'Settings'), einst, offen, 'breit');
  r.appendChild(elem('div', 'platz'));
  // Prompt verbessern (mit dem Chat-Modell)
  if (b !== 'upscale') {
    const v = elem('button', 'kreis klein text s-besser');
    v.innerHTML = svgVon(SVG.funken);
    v.append(elem('span', null, sz.verbessern ? 'Improving…' : b === 'stimme' ? 'Write script' : 'Improve'));
    v.addEventListener('click', () => verbessere(b, f));
    r.appendChild(v);
    if (typeof micKnopf === 'function') r.appendChild(micKnopf('studio', 'kreis klein'));
  }
  const los = rund(SVG.hoch, BEREICHE[b].knopf + (m.wolke ? ' (paid)' : ''), 'haupt');
  los.id = 'studio-los';
  los.dataset.text = BEREICHE[b].knopf;
  los.addEventListener('click', starte);
  r.appendChild(los);
}

// Modell-Zeile im Menue: Name + Info, rechts Haken, Download/Fortschritt oder "Add key"
function sModellZeile(m, gewaehlt, mn) {
  const z = elem('div', 's-modell' + (gewaehlt ? ' aktuell' : '') + (m.da ? ' da' : ''));
  z.dataset.m = m.id;
  z.tabIndex = 0;
  const t = elem('span');
  t.append(elem('b', null, m.name), elem('small', null, `${m.info} · ${m.lizenz}`));
  z.appendChild(t);
  const l = sz.laden.get('modell:' + m.id);
  if (m.da) { if (gewaehlt) z.insertAdjacentHTML('beforeend', `<svg class="mm-haken" viewBox="0 0 24 24">${HAKEN}</svg>`); }
  else if (m.wolke) {
    const d = elem('button', 'm-knopf', 'Add key');
    d.title = 'Paste your Higgsfield API key under Models → Accounts';
    d.addEventListener('click', (e) => { e.stopPropagation(); mn.classList.add('versteckt'); oeffneBib('konten'); });
    z.appendChild(d);
  } else if (sz.st.fern) z.appendChild(elem('span', 's-m-status', 'download on your PC'));
  else if (l && !l.fertig) {
    const s = elem('div', 's-m-laden');
    const bal = elem('div', 's-balken klein');
    const i = elem('i');
    i.style.width = (l.prozent || 0) + '%';
    bal.appendChild(i);
    s.append(bal, elem('small', null, l.prozent != null ? l.prozent + '%' : (l.text || 'Installing…').slice(0, 40)));
    s.appendChild(sicherKnopf('Cancel', 'abbruch:modell:' + m.id, abbrechenMit('modell:' + m.id)));
    z.appendChild(s);
  } else {
    const d = elem('button', 'm-knopf', m.art === 'stimme' ? 'Install (~4 GB)' : m.teilweise ? 'Resume ' + gb(Math.max(0, m.fehltGroesse - m.teilweise)) : 'Download ' + gb(m.fehltGroesse || m.groesse));
    d.addEventListener('click', (e) => { e.stopPropagation(); sz.laden.set('modell:' + m.id, { prozent: 0 }); window.api.studioModell(m.id); zeichneStudio(); });
    z.appendChild(d);
    if (l && l.fehler && l.fehler !== 'cancelled') t.appendChild(elem('small', 's-fehler', l.fehler));
  }
  z.addEventListener('click', () => { mn.classList.add('versteckt'); sz.felder[sz.bereich].modell = m.id; zeichneStudio(); });
  return z;
}

// ----- Grossansicht -----
function zeichneGross() {
  const g = $('#studio-gross');
  const datei = $('#studio').classList.contains('wand') && sz.auswahl && sz.auswahl.datei;
  if (!datei) { if (!g.classList.contains('versteckt')) { g.classList.add('versteckt'); g.replaceChildren(); g.dataset.f = ''; } return; }
  if (g.dataset.f === datei && !g.classList.contains('versteckt')) return;
  g.dataset.f = datei;
  g.replaceChildren();
  const liste = wandListe();
  const blaettern = (schritt) => {
    const i = liste.indexOf(datei);
    if (liste.length < 2 || i < 0) return;
    sz.auswahl = { datei: liste[(i + schritt + liste.length) % liste.length] };
    zeichneGross();
  };
  const zu = rund(SVG.zu, 'Close (Esc)', 's-g-zu');
  zu.addEventListener('click', grossZu);
  g.appendChild(zu);
  if (liste.length > 1) {
    const l = rund(SVG.links, 'Previous (←)', 's-g-pf links'), r = rund(SVG.rechts, 'Next (→)', 's-g-pf rechts');
    l.addEventListener('click', () => blaettern(-1));
    r.addEventListener('click', () => blaettern(1));
    g.append(l, r);
  }
  const buehne = elem('div', 's-g-buehne');
  buehne.appendChild(medienElem(datei, true));
  const prompt = studioPrompts[datei];
  const info = elem('div', 's-g-info', prompt || datei.split(/[\\/]/).pop());
  info.title = prompt || datei;
  const leiste = elem('div', 's-aktionen s-g-aktionen');
  const knopf = (t, fn) => { const x = elem('button', 'kreis text', t); x.addEventListener('click', fn); leiste.appendChild(x); return x; };
  const a = artVon(datei);
  const schonGross = /[\\/]upscale[\\/]/.test(datei);
  if (a === 'bild') knopf('Animate', () => { sz.felder.video.bild = datei; sz.auswahl = null; zeigeStudio('video'); });
  // ein schon vergroessertes Bild nochmal x4 waere riesig (z. B. 21504 × 12288)
  if ((a === 'bild' || a === 'video') && !schonGross) knopf('Upscale', () => { sz.felder.upscale.bild = datei; sz.auswahl = null; zeigeStudio('upscale'); });
  if (a === 'bild' || a === 'video') leiste.appendChild(handyKnopf(datei, null, 'kreis text'));
  if (prompt && sz.bereich !== 'upscale') knopf('Use prompt', () => { sz.felder[sz.bereich].prompt = prompt; grossZu(); zeichneStudio(); studioText.focus(); });
  const ordner = rund(SVG.ordner, 'Show in folder', '');
  ordner.classList.remove('klein');
  ordner.addEventListener('click', () => window.api.studioZeigen(datei));
  // Loeschen ohne Rueckfrage: die Datei ist sofort weg, 8 s lang laesst sie sich mit "Undo" zurueckholen
  const weg = rund(SVG.weg, 'Delete', 's-g-weg');
  weg.classList.remove('klein');
  weg.addEventListener('click', async () => {
    if (!(await window.api.studioWegwerfen(datei).catch(() => false))) { hinweis('Could not delete this file'); return; }
    grossZu();
    ladeStudio();
    hinweis('Deleted', 8000, { text: 'Undo', tun: async () => {
      if (!(await window.api.studioZurueck(datei).catch(() => false))) { hinweis('Too late – it is in the recycle bin now'); return; }
      ladeStudio();
    } });
  });
  leiste.append(ordner, weg);
  buehne.append(info, leiste);
  g.appendChild(buehne);
  g.classList.remove('versteckt');
}
function grossZu() { sz.auswahl = null; zeichneGross(); }
$('#studio-gross').addEventListener('click', (e) => { if (e.target.id === 'studio-gross' || e.target.classList.contains('s-g-buehne')) grossZu(); });
document.addEventListener('keydown', (e) => {
  if (ansicht !== 'studio' || $('#studio-gross').classList.contains('versteckt')) return;
  if (e.key === 'Escape') grossZu();
  else if (e.key === 'ArrowLeft') { const k = document.querySelector('#studio-gross .s-g-pf.links'); if (k) k.click(); }
  else if (e.key === 'ArrowRight') { const k = document.querySelector('#studio-gross .s-g-pf.rechts'); if (k) k.click(); }
  else return;
  e.preventDefault();
  e.stopPropagation();
}, true);

// ---------- Ereignisse aus dem Hauptprozess ----------
let studioZeichnen = 0;
window.api.onStudio((p) => {
  // Szenen eines Films zeigt der Film-Bereich selbst (renderer/film.js)
  if (p.vonFilm) { filmStudioEreignis(p); return; }
  if (p.vorgang === 'einrichten' || p.vorgang.startsWith('modell:')) {
    sz.laden.set(p.vorgang, { ...(sz.laden.get(p.vorgang) || {}), ...p });
    if (p.fertig) {
      if (p.fehler && p.fehler !== 'cancelled') hinweis(fehlerText(p.fehler));
      else if (!p.fehler) hinweis(p.vorgang === 'einrichten' ? 'Studio is ready' : 'Model ready');
      ladeStudio();
    }
  } else if (p.vorgang.startsWith('auftrag:')) {
    const alt = sz.auftraege.get(p.vorgang) || { start: Date.now() };
    const neu = { ...alt, ...p };
    if (!p.wartet) neu.wartet = false;
    if (alt.wartet && !p.wartet) neu.start = Date.now();
    sz.auftraege.set(p.vorgang, neu);
    if (!alt.vorgang && !p.wolke) { const v = document.querySelector('.s-besser'); if (v) { v.disabled = true; v.title = 'Available when the current job is done'; } }
    if (p.vonAgent && !alt.vorgang) {
      if (ansicht !== 'studio') hinweis('A coding agent started a Studio job');
      // Auftrag eines Agenten zeigen, wenn gerade nichts Eigenes laeuft
      const l = laufenderAuftrag();
      if (!l || l.fertig) { sz.auswahl = { vorgang: p.vorgang }; if (p.art && BEREICHE[p.art]) sz.bereich = p.art; if (ansicht === 'studio') zeichneStudio(); }
    }
    if (p.fertig) {
      if (p.dateien) merkePrompt(p.dateien, neu.prompt);
      if (p.vonChat) { ladeStudio(); return; }
      if (p.fehler && p.fehler !== 'cancelled') hinweis(fehlerText(p.fehler));
      else if (!p.fehler && ansicht !== 'studio') hinweis('Studio: ' + (BEREICHE[p.art === 'bild' && /upscale/.test(p.modell || '') ? 'upscale' : p.art] || { name: 'Job' }).name + ' ready');
      ladeStudio();
      return;
    }
  }
  // nicht bei jedem Schritt alles neu zeichnen
  if (ansicht !== 'studio' || Date.now() - studioZeichnen < 250) return;
  studioZeichnen = Date.now();
  if (p.vorgang.startsWith('auftrag:')) aktualisiereLauf();
  else if (p.vorgang.startsWith('modell:') && ladeFortschritt(p.vorgang.slice(7))) return;
  else zeichneStudio();
});
function ladeFortschritt(id) {
  const karte = document.querySelector(`#studio .s-modell[data-m="${id}"]`);
  if (!karte) return true; // Modell ist in diesem Bereich nicht zu sehen: nichts neu zeichnen
  const s = karte.querySelector('.s-m-laden');
  const l = sz.laden.get('modell:' + id);
  if (!s || !l) return false;
  s.querySelector('.s-balken i').style.width = (l.prozent || 0) + '%';
  s.querySelector('small').textContent = l.prozent != null ? l.prozent + '%' : (l.text || 'Installing…').slice(0, 40);
  return true;
}
// Laufzeit im Fortschritt aktuell halten
setInterval(() => { if (ansicht === 'studio' && laufende().length) aktualisiereLauf(); }, 1000);

// ---------- Nacht-Warteschlange ----------
let nachtStand = null;
const NACHT_START = ['20:00', '21:00', '22:00', '23:00', '00:00', '01:00', '02:00'];
const NACHT_ENDE = ['03:00', '04:00', '05:00', '06:00', '07:00', '08:00'];
async function zurNacht() {
  const x = baueAuftrag();
  if (!x) return;
  try {
    nachtStand = await window.api.nachtDazu(x.a);
    const n = nachtStand.liste.filter((e) => e.status === 'wartet').length;
    hinweis(`Added to the night queue (${n}) – starts at ${nachtStand.start}`);
  } catch (e) { hinweis(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
  zeichneNacht();
}
function nachtBereich(box) {
  const n = elem('div', 's-nacht');
  n.id = 's-nacht';
  box.appendChild(n);
  if (nachtStand) zeichneNacht();
  else window.api.nachtStand().then((s) => { nachtStand = s; zeichneNacht(); }).catch(() => {});
}
function zeichneNacht() {
  const box = $('#s-nacht');
  if (!box || !nachtStand) return;
  box.replaceChildren();
  const s = nachtStand;
  if (!s.liste.length) return;
  const wartet = s.liste.filter((e) => e.status === 'wartet').length;
  const kopf = elem('div', 's-nacht-kopf');
  kopf.appendChild(elem('b', null, 'Night queue'));
  kopf.appendChild(elem('small', null, s.laeuft ? 'running…' : wartet ? `${wartet} waiting` : 'all done'));
  box.appendChild(kopf);
  const zeit = elem('div', 's-nacht-zeit');
  const wahl = (werte, jetzt, an) => {
    const w = elem('select');
    for (const v of werte.includes(jetzt) ? werte : [jetzt, ...werte]) { const o = elem('option', null, v); o.value = v; w.appendChild(o); }
    w.value = jetzt;
    w.addEventListener('change', async () => { nachtStand = await an(w.value); zeichneNacht(); });
    return w;
  };
  zeit.append(elem('span', null, 'From'), wahl(NACHT_START, s.start, (v) => window.api.nachtZeiten(v, s.ende)),
    elem('span', null, 'until'), wahl(NACHT_ENDE, s.ende, (v) => window.api.nachtZeiten(s.start, v)));
  box.appendChild(zeit);
  for (const e of s.liste) {
    const z = elem('div', 's-nacht-z ' + e.status);
    const sym = { wartet: '○', laeuft: '◐', fertig: '✓', fehler: '!' }[e.status] || '○';
    const t = elem('div', 's-nacht-text');
    t.append(elem('b', null, `${sym} ${e.name}`), elem('small', null, (e.prompt || '').slice(0, 90) + (e.fehler ? ' – ' + fehlerText(e.fehler) : '')));
    z.appendChild(t);
    if (e.status === 'fertig' && e.dateien && e.dateien[0]) {
      const ansehen = elem('button', 'm-knopf', 'Show');
      ansehen.addEventListener('click', () => window.api.studioZeigen(e.dateien[0]));
      z.appendChild(ansehen);
    }
    const x = elem('button', 's-nacht-weg', '✕');
    x.title = e.status === 'laeuft' ? 'Cancel and remove' : 'Remove';
    x.addEventListener('click', async () => { nachtStand = await window.api.nachtWeg(e.nr); zeichneNacht(); });
    z.appendChild(x);
    box.appendChild(z);
  }
  const fuss = elem('div', 's-nacht-fuss');
  if (s.laeuft || s.sofort) {
    const stopp = elem('button', 'm-knopf', 'Stop');
    stopp.title = 'Stops the queue – the current job goes back in the queue';
    stopp.addEventListener('click', async () => { nachtStand = await window.api.nachtStopp(); zeichneNacht(); });
    fuss.appendChild(stopp);
  } else if (wartet) {
    const jetzt = elem('button', 'm-knopf', 'Start now');
    jetzt.title = 'Don’t wait for the night';
    jetzt.addEventListener('click', async () => { nachtStand = await window.api.nachtJetzt(); zeichneNacht(); });
    fuss.appendChild(jetzt);
  }
  if (s.liste.some((e) => e.status === 'fertig' || e.status === 'fehler')) {
    const weg = elem('button', 'm-knopf', 'Clear done');
    weg.addEventListener('click', async () => { nachtStand = await window.api.nachtAufraeumen(); zeichneNacht(); });
    fuss.appendChild(weg);
  }
  box.appendChild(fuss);
  if (wartet && !s.laeuft) box.appendChild(elem('small', 's-nacht-info', 'Leave EverThink open (or in the tray) and the PC on – the jobs start at ' + s.start + ' and stop at ' + s.ende + '.'));
}
window.api.onNacht((s) => { nachtStand = s; zeichneNacht(); });
