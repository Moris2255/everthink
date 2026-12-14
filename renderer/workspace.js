'use strict';
// Workspace: Chat + Prompt-Helfer (im Hauptbereich statt des Terminals) und die Konten-Seite im Modellfenster.
// Laeuft nach app.js und nutzt dessen Hilfsfunktionen ($, elem, cfg, liste, ...).

// Symbole fuer die runden Knoepfe (24er-Raster, Strich)
const IKON = {
  kopie: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  merken: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>',
  nochmal: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
  funkeln: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  zu: '<path d="M7 7l10 10M17 7L7 17"/>',
  pfeil: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  stopp: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  rechts: '<path d="M9 6l6 6-6 6"/>',
};
const svgIkon = (n) => `<svg viewBox="0 0 24 24">${IKON[n]}</svg>`;
// runder Knopf: nur Symbol (Titel als Tooltip) oder Symbol + Text
// Wie Cowork antwortet: Knopf links im Eingabefeld (wie der Zugriffs-Knopf in der ChatGPT-App)
const MODI_ANTWORT = [
  { r: '', t: 'Auto', info: 'Best model for each message', i: IKON.funkeln },
  { r: 'schnell', t: 'Fast', info: 'Quick, short answers', i: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>' },
  { r: 'coder', t: 'Code', info: 'Code, files and apps', i: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>' },
  { r: 'denker', t: 'Think', info: 'Thinks longer – slower, more careful', i: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>' },
  { r: 'manuell', t: 'Manual', info: 'You pick the model and effort', i: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>' },
];
// Was Cowork auf dem PC darf (wie "Wie sollen ChatGPT-Aktionen genehmigt werden?"): Knopf zwischen Ordner und Befehlen
const ZUGRIFF = [
  { z: 'voll', t: 'Full access', info: 'Saves and changes files freely', i: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>' },
  { z: 'fragen', t: 'Ask first', info: 'Asks before it saves or changes a file', i: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M12 8v4M12 15.5v.5"/>' },
  { z: 'chat', t: 'Chat only', info: 'Never touches your files – answers here', i: '<path d="M5 5h14v10H9l-4 4z"/>' },
];
// festes Modell gewaehlt = Manual; sonst die Antwort-Art
const modusVon = () => (chat.fest ? MODI_ANTWORT.find((x) => x.r === 'manuell') : MODI_ANTWORT.find((x) => x.r === chat.rolle && x.r !== 'manuell')) || MODI_ANTWORT[0];
// Ueberschrift der leeren Cowork-Seite: jedes Mal eine andere
const LEER_TITEL = ['What are we working on?', 'What’s on your mind?', 'Where should we start?', 'What are we building today?', 'Ready when you are.',
  'What can I help with?', 'Got an idea? Let’s go.', 'What’s the plan today?', 'Let’s make something.', 'What should we figure out?', 'What are we fixing today?', 'Ask me anything.'];
let leerTitel = null, letzterTitel = null;
// offenes Menue = Pfeil am Knopf zeigt nach oben (zu = nach unten); Knopf wird oft neu gezeichnet, darum nach ID
const MENUE_KNOPF = { 'chat-modus-menue': 'chat-modus', 'chat-modell-menue': 'chat-modell', 'chat-effort-menue': 'chat-modell', 'chat-zugriff-menue': 'chat-zugriff', tools: 'cw-werkzeug' };
function pfeileSetzen() {
  // ein Knopf kann zwei Menues haben (Modell-Knopf: Effort-Karte + Modelle) – offen, sobald eines davon offen ist
  const offen = {};
  for (const [menue, knopf] of Object.entries(MENUE_KNOPF)) {
    const m = document.getElementById(menue);
    offen[knopf] = offen[knopf] || (!!m && !m.classList.contains('versteckt'));
  }
  for (const [knopf, an] of Object.entries(offen)) { const k = document.getElementById(knopf); if (k) k.classList.toggle('offen', an); }
}
const pfeilWache = new MutationObserver(pfeileSetzen);
for (const id of Object.keys(MENUE_KNOPF)) { const m = document.getElementById(id); if (m) pfeilWache.observe(m, { attributes: true, attributeFilter: ['class'] }); }
const zugriffVon = () => ZUGRIFF.find((x) => x.z === chat.zugriff) || ZUGRIFF[0];

function kreisKnopf(ikon, text, titel, tun) {
  const b = elem('button', 'kreis klein' + (text ? ' text' : ''));
  b.innerHTML = ikon ? svgIkon(ikon) : '';
  if (text) b.appendChild(elem('span', null, text));
  if (titel) { b.title = titel; if (!text) b.setAttribute('aria-label', titel); }
  if (tun) b.addEventListener('click', tun);
  return b;
}

// ---------------- Modi ----------------
const MODI = {
  auto: { name: 'Auto', platz: 'Ask anything', system: '' },
  chat: { name: 'Chat', platz: 'Message the model…', system: '' },
  video: {
    name: 'Video prompt', platz: 'Describe your video idea, e.g. “a fox running through snow at sunset”…',
    system: `You are a prompt engineer for open video models (Wan 2.x, LTX-Video, HunyuanVideo).
Turn the user's idea into a prompt that these models follow well.
Rules:
- Write the prompt in English, one paragraph, 60-120 words, present tense.
- Order: main subject and look, what happens over the clip (one clear action), camera (shot size, movement), setting, lighting, style and mood.
- Concrete, visual words only. No sound, no on-screen text, no camera brand names, no lists inside the prompt.
- Keep it to ONE shot that fits about 5 seconds.
Answer in exactly this format:
**Prompt**
\`\`\`
<the prompt>
\`\`\`
**Negative prompt**
\`\`\`
<comma separated things to avoid>
\`\`\`
**Tip:** <one short sentence in the user's language, e.g. which length or resolution to use>
If the user asks for changes, reply with the full new version in the same format.`,
  },
  bild: {
    name: 'Image prompt', platz: 'Describe your image idea…',
    system: `You are a prompt engineer for open image models (FLUX, Qwen-Image, SDXL).
Turn the user's idea into a strong image prompt.
Rules:
- English, natural sentences, 40-90 words: subject, details, composition, setting, lighting, style, camera/lens if photographic.
- Put text that should appear in the image in "quotes".
Answer in exactly this format:
**Prompt**
\`\`\`
<the prompt>
\`\`\`
**Negative prompt**
\`\`\`
<things to avoid>
\`\`\`
**Format:** <suggested aspect ratio, e.g. 16:9> – <one short tip in the user's language>
If the user asks for changes, reply with the full new version in the same format.`,
  },
  stimme: {
    name: 'Voice script', platz: 'What should the voice say? Topic, length, mood…',
    system: `You write scripts for text-to-speech and voice cloning.
Rules:
- Write in the language the user writes in, unless they ask for another.
- Short, speakable sentences. Use commas and periods for natural pauses, "..." for a longer pause.
- Write numbers, dates and abbreviations as spoken words. No emojis, no markdown, no stage directions in brackets.
Answer with the script inside one code block and nothing else:
\`\`\`
<script>
\`\`\``,
  },
  coding: {
    name: 'Coding task', platz: 'What should the coding agent build or fix?',
    system: `You turn rough ideas into clear task prompts for coding agents (Claude Code, Codex, OpenCode).
Write the task in the user's language. Structure:
Goal (1-2 sentences), Context (what exists, if known), Requirements (bullets), Done when (testable bullets), Constraints (what not to touch).
Do not invent file names you were not told. Keep it short and precise.
Answer with the task inside one code block and nothing else.`,
  },
};

// Obsidian-Vault verbunden? (fuer "Save to Obsidian")
let gehirnAktiv = null;
function gehirnPruefen() { window.api.gehirnVaults().then((r) => { gehirnAktiv = r.aktiv; }).catch(() => {}); }
gehirnPruefen();
const chat = { modus: 'auto', verlaeufe: {}, laeuft: null, nr: 0, autoModell: '', fest: '', ziel: '', immerDenken: false, ordner: '', rolle: '', aufwand: 'medium' }; // fest = Modell, das man ueber die Leiste gewaehlt hat
const verlauf = () => (chat.verlaeufe[chat.modus] = chat.verlaeufe[chat.modus] || []);
const chatModell = () => cfg.chatModel || cfg.defaultModel || '';
// Auto und Chat koennen Bilder, Videos, Stimme erzeugen und Bilder angehaengt bekommen
const mitMedien = () => chat.modus === 'auto' || chat.modus === 'chat';
// Wie Cowork antwortet (Knopf links im Eingabefeld): '' = Auto, sonst immer diese Rolle. "Always think" = denker.
Object.defineProperty(chat, 'immerDenken', { get: () => chat.rolle === 'denker', set: (v) => { if (v) chat.rolle = 'denker'; else if (chat.rolle === 'denker') chat.rolle = ''; } });
const ROLLE_NAME = { schnell: 'Fast', coder: 'Code', denker: 'Reasoning', sehen: 'Vision' };

// Verlaeufe ueberstehen einen Neustart (nur auf diesem PC, im Glowline-Profil)
const SPEICHER = 'glowline-chats';
// Effort in Cowork: wie lange das Modell nachdenkt (gilt fuer Auto und ein fest gewaehltes Modell)
const AUFWAND = [
  { w: 'aus', n: 'Instant', info: 'No thinking – answers right away' },
  { w: 'low', n: 'Low', info: 'Short thinking – quick answers' },
  { w: 'medium', n: 'Medium', info: 'Balanced speed and depth' },
  { w: 'high', n: 'High', info: 'Thinks carefully before it answers' },
];
const aufwandVon = () => AUFWAND.find((x) => x.w === chat.aufwand) || AUFWAND[2];
function speichereChats() {
  try {
    const kopie = {};
    for (const [k, v] of Object.entries(chat.verlaeufe)) kopie[k] = v.filter((n) => !n.laeuft || n.orbit?.beste).slice(-200).map((n) => {
      if (!n.orbit) return n;
      const { orbit, orbitText, ...antwort } = n;
      return orbit.beste || antwort; // kein laufender Orbit im gespeicherten Verlauf
    });
    localStorage.setItem(SPEICHER, JSON.stringify({ verlaeufe: kopie, modus: chat.modus, fest: chat.fest, ziel: chat.ziel, rolle: chat.rolle, ordner: chat.ordner, zugriff: chat.zugriff, aufwand: chat.aufwand }));
  } catch {}
}
try {
  const g = JSON.parse(localStorage.getItem(SPEICHER) || 'null');
  if (g && g.verlaeufe && typeof g.verlaeufe === 'object') {
    for (const [k, v] of Object.entries(g.verlaeufe)) if (MODI[k] && Array.isArray(v)) chat.verlaeufe[k] = v;
    // eigene Bilder aus dem Verlauf wieder anzeigen duerfen
    for (const v of Object.values(chat.verlaeufe)) for (const n of v) if (n.anhang) window.api.studioFreigeben(n.anhang);
  }
  // Cowork hat nur noch Auto (alte Chat-/Helfer-Verlaeufe bleiben gespeichert)
  if (g && typeof g.fest === 'string') chat.fest = g.fest;
  if (g && typeof g.ziel === 'string') chat.ziel = g.ziel;
  if (g) chat.rolle = typeof g.rolle === 'string' ? g.rolle : g.immerDenken ? 'denker' : '';
  if (g && ZUGRIFF.some((x) => x.z === g.zugriff)) chat.zugriff = g.zugriff;
  // Effort (frueher nur Thinking an/aus im Manual-Modus): aus "Thinking aus" wird einmalig "Instant"
  if (g && AUFWAND.some((x) => x.w === g.aufwand)) chat.aufwand = g.aufwand; else if (g && g.denken === false) chat.aufwand = 'aus';
  if (g && typeof g.ordner === 'string') chat.ordner = g.ordner;
} catch {}

const modiBox = $('#chat-modi');
$('#chat-einst').addEventListener('click', (e) => { e.stopPropagation(); $('#einst-chip').click(); });
$('#chat-ablage-befehle').addEventListener('click', () => { const t = $('#chat-text'); t.value = '/'; t.focus(); befehlWahl = 0; zeigeBefehle(); });
// Modell-Menue direkt am Knopf "Pick a model": Auto, die lokalen Modelle (+ Cloud-Favoriten), Modelle verwalten
const HAKEN = '<path d="M5 12l5 5L20 7"/>';
const PFEIL_AB = '<svg class="pfeil-ab" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
function zeichneModellMenue() {
  const m = $('#chat-modell-menue');
  m.innerHTML = '';
  const zeile = (ikon, text, info, an, tun) => {
    const b = elem('button', an ? 'aktuell' : '');
    if (ikon) b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24">${ikon}</svg>`); else b.appendChild(elem('i', 'mm-platz'));
    b.append(elem('span', null, text));
    if (info) b.append(elem('small', null, info));
    if (an) b.insertAdjacentHTML('beforeend', `<svg class="mm-haken" viewBox="0 0 24 24">${HAKEN}</svg>`); else b.appendChild(elem('i', 'mm-platz')); // Haken-Spalte immer frei: Infos enden buendig
    b.addEventListener('click', () => { m.classList.add('versteckt'); tun(); });
    return m.appendChild(b);
  };
  // kein "Automatic" hier: zurueck zu Auto geht ueber das Antwort-Menue links (Auto/Fast/Code/Think/Manual)
  // nur die Glowline-Sterne (Lyra → Sirius, Void nur wenn eingeschaltet), schlicht: nur Namen, Rolle + echtes Modell im Tooltip;
  // rechts steht nur etwas, solange ein Stern noch laedt oder fehlt. Darunter die eigenen "My models", sonst nichts.
  m.classList.add('nur-namen');
  const sterne = sternModelle();
  if (!sterne.length) { m.appendChild(elem('div', 'm-gruppe', 'Loading models…')); return; }
  for (const x of sterne) {
    const b = zeile(null, x.name, x.laedt != null ? x.laedt + ' %' : x.da ? '' : 'Not installed', chat.fest === x.id, () => waehleModell(x.id));
    b.classList.add('mm-stern');
    if (!x.da) b.classList.add('mm-fehlt');
    b.title = x.da ? `${x.rolle} · ${x.params}` : x.params;
  }
  const meine = meineModelle().filter((x) => !/^stern,/.test(x.id));
  if (meine.length) m.appendChild(elem('div', 'mm-linie'));
  for (const x of meine) zeile(null, x.name || modellAnzeige(x.id), '', chat.fest === x.id, () => waehleModell(x.id)).title = modellAnzeige(x.id);
}
// Menue darunter; passt es unten nicht ins Fenster, darueber. art 'mitte': mittig am Knopf (16 px vom Fensterrand),
// 'links': linke Kante am Knopf (wie das Zugriffs-Menue der ChatGPT-App), nie links aus der Eingabe-Karte heraus
function setzeMenueAmKnopf(m, knopf, art) {
  const u = $('.chat-unten').getBoundingClientRect(), k = knopf.getBoundingClientRect();
  const links = art === 'mitte' ? Math.max(16 - u.left, Math.min(k.left + k.width / 2 - m.offsetWidth / 2 - u.left, window.innerWidth - 16 - m.offsetWidth - u.left))
    : Math.max(0, Math.min(k.left - u.left, u.width - m.offsetWidth));
  m.style.left = Math.round(links) + 'px';
  m.style.right = 'auto';
  const unten = window.innerHeight - k.bottom - 16 >= m.offsetHeight + 8;
  m.style.top = unten ? Math.round(k.bottom - u.top + 8) + 'px' : 'auto';
  m.style.bottom = unten ? 'auto' : Math.round(u.bottom - k.top + 8) + 'px';
  m.style.transformOrigin = unten ? 'top center' : 'bottom center';
}
const setzeModellMenue = () => setzeMenueAmKnopf($('#chat-modell-menue'), $('#chat-modell'), 'mitte');
$('#chat-modell').addEventListener('mousedown', (e) => e.stopPropagation());
// Klick auf den Modell-Knopf: erst die Effort-Karte (wie ChatGPT), das Modell-Menue ist einen Klick weiter (Modellname mit ›)
function zeichneChatEffort() {
  const m = $('#chat-effort-menue');
  const name = $('#chat-modell').firstChild ? $('#chat-modell').firstChild.textContent : 'Automatic';
  m.replaceChildren(effortKarte({ namen: AUFWAND.map((x) => x.n), i: AUFWAND.indexOf(aufwandVon()), modell: name, infos: AUFWAND.map((x) => x.info),
    wahl: (j) => { chat.aufwand = AUFWAND[j].w; speichereChats(); zeichneFest(); }, zuModell: oeffneChatModelle }));
}
$('#chat-modell').addEventListener('click', () => {
  const e = $('#chat-effort-menue'), m = $('#chat-modell-menue');
  const zu = !e.classList.contains('versteckt') || !m.classList.contains('versteckt');
  for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
  if (zu) return;
  zeichneChatEffort();
  e.classList.remove('versteckt');
  setzeMenueAmKnopf(e, $('#chat-modell'), 'mitte');
});
$('#chat-effort-menue').addEventListener('mousedown', (e) => e.stopPropagation());
async function oeffneChatModelle() {
  const m = $('#chat-modell-menue');
  for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
  zeichneModellMenue();
  m.classList.remove('versteckt');
  setzeModellMenue();
  liste = await window.api.models().catch(() => liste);
  if (m.classList.contains('versteckt')) return;
  zeichneModellMenue();
  setzeModellMenue();
}

// Umschalter Cowork | Studio oben in der Mitte: wandert in den Kopf der sichtbaren Ansicht, der Zeiger gleitet mit
function umschalterZeigen(wo) {
  const u = $('#cw-umschalter');
  const kopf = $(wo === 'studio' ? '#studio .chat-kopf' : '#chat .chat-kopf');
  if (u.parentElement !== kopf) kopf.prepend(u);
  const up = $('#kopf-update');
  if (wo === 'studio') { if (up.nextElementSibling !== $('#studio-ordner')) $('#studio-ordner').before(up); } else if (up.nextElementSibling !== $('#chat-einst')) $('#chat-einst').before(up);
  for (const b of u.children) b.classList.toggle('an', b.dataset.ziel === wo);
}
for (const b of $('#cw-umschalter').children) b.addEventListener('click', () => (b.dataset.ziel === 'studio' ? zeigeStudio() : zeigeWorkspace()));

// Ordner fuer Dateien, die Cowork anlegt (sonst der Desktop)
function zeichneOrdner() {
  const o = chat.ordner;
  $('#chat-ordner span').textContent = o ? o.split(/[\\/]/).filter(Boolean).pop() : 'Choose folder';
  $('#chat-ordner').title = o ? 'Cowork saves new files in ' + o + ' – click to change' : 'Where Cowork saves the files it creates (now: Desktop)';
  $('#chat-ordner').classList.toggle('an', !!o);
  $('#chat-ordner-weg').classList.toggle('versteckt', !o);
}
$('#chat-ordner').addEventListener('click', async () => {
  const p = await window.api.pickDir(chat.ordner || undefined);
  if (!p) return;
  chat.ordner = p;
  speichereChats();
  zeichneOrdner();
  hinweis('Cowork saves new files in ' + p);
});
$('#chat-ordner-weg').addEventListener('click', () => { chat.ordner = ''; speichereChats(); zeichneOrdner(); hinweis('Cowork saves new files on the Desktop again'); });

// Plus-Menue: Bild anhaengen, Medien erstellen, Subagents, immer nachdenken – oeffnet direkt ueber dem Knopf
const PLUS = [
  { t: 'Attach image', i: '<path d="M8 12.5l5.5-5.5a2.5 2.5 0 0 1 3.5 3.5l-7 7a4 4 0 0 1-5.7-5.7l6.2-6.2"/>', tun: () => anhangWaehlen() },
  { t: 'Create image', i: '<rect x="4" y="5" width="16" height="14" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="M20 16l-5-5-9 8"/>', befehl: 'image' },
  { t: 'Create video', i: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10l5-3v10l-5-3"/>', befehl: 'video' },
  { t: 'Voice', i: '<path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2"/>', befehl: 'voice' },
  null,
  { t: 'Subagents', i: '<circle cx="9" cy="8" r="3"/><path d="M3 19a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2a5 5 0 0 1 5 4.8"/>', befehl: 'agents' },
  { t: 'Orbit', i: '<circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="8.2" stroke-dasharray="2.6 2.6"/><circle cx="20.2" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    schalter: () => !!chat.orbit, tun: () => { chat.orbit = !chat.orbit; zeichneChat(); $('#chat-text').focus(); } },
];
function zeichnePlus() {
  const m = $('#chat-plus-menue');
  m.innerHTML = '';
  const extra = [];
  if (!$('#chat').classList.contains('leer')) {
    extra.push({ t: chat.ordner ? 'Change folder' : 'Choose folder', i: $('#chat-ordner svg').innerHTML, tun: () => $('#chat-ordner').click() });
    if (chat.ordner) extra.push({ t: 'Use Desktop', i: IKON.zu, tun: () => $('#chat-ordner-weg').click() });
    extra.push({ t: 'Access · ' + zugriffVon().t, i: zugriffVon().i, tun: () => zeigeZugriff($('#chat-plus')) }, null);
  }
  for (const p of [...extra, ...PLUS]) {
    if (!p) { m.appendChild(elem('div', 'm-trenner')); continue; }
    const b = elem('button');
    b.innerHTML = `<svg viewBox="0 0 24 24">${p.i}</svg>`;
    b.append(elem('span', null, p.t));
    if (p.schalter) b.appendChild(elem('i', 'm-haken' + (p.schalter() ? ' an' : ''), p.schalter() ? 'On' : ''));
    b.addEventListener('click', () => {
      m.classList.add('versteckt');
      if (p.befehl) { const t = $('#chat-text'); t.value = '/' + p.befehl + ' '; t.focus(); passeHoeheAn(); zeigeBefehle(); return; }
      p.tun();
    });
    m.appendChild(b);
  }
}
$('#chat-plus').addEventListener('mousedown', (e) => e.stopPropagation()); // sonst schliesst das Dokument das Menue und der Klick oeffnet es wieder
$('#chat-plus').addEventListener('click', () => {
  const m = $('#chat-plus-menue');
  const zu = !m.classList.contains('versteckt');
  for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
  if (zu) return;
  zeichnePlus();
  m.classList.remove('versteckt');
  setzeMenueAmKnopf(m, $('#chat-plus'));
});

function zeichneWahlMenue(m, kopf, liste, istAn, wahl) {
  m.innerHTML = '';
  m.appendChild(elem('div', 'mm-kopf', kopf));
  for (const x of liste) {
    const an = istAn(x);
    const b = elem('button', an ? 'aktuell' : '');
    b.innerHTML = `<svg viewBox="0 0 24 24">${x.i}</svg>`;
    const t = elem('span');
    t.append(elem('b', null, x.t), elem('small', null, x.info));
    b.append(t);
    if (an) b.insertAdjacentHTML('beforeend', `<svg class="mm-haken" viewBox="0 0 24 24">${HAKEN}</svg>`);
    b.addEventListener('click', () => { m.classList.add('versteckt'); wahl(x); speichereChats(); zeichneChat(); });
    m.appendChild(b);
  }
}
function oeffneWahlMenue(m, knopf, zeichne) {
  const zu = !m.classList.contains('versteckt');
  for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
  if (zu) return;
  zeichne();
  m.classList.remove('versteckt');
  setzeMenueAmKnopf(m, knopf, 'mitte');
}
function zeichneZugriff() {
  const z = zugriffVon(), k = $('#chat-zugriff');
  k.innerHTML = `<svg viewBox="0 0 24 24">${z.i}</svg><span>${z.t}</span>${PFEIL_AB}`;
  k.classList.toggle('an', z.z !== 'voll');
}
$('#chat-zugriff').addEventListener('mousedown', (e) => e.stopPropagation());
$('#chat-zugriff').addEventListener('click', () => zeigeZugriff($('#chat-zugriff')));
function zeigeZugriff(anker) {
  oeffneWahlMenue($('#chat-zugriff-menue'), anker, () =>
  zeichneWahlMenue($('#chat-zugriff-menue'), 'What may Cowork do on your PC?', ZUGRIFF, (x) => x === zugriffVon(), (x) => { chat.zugriff = x.z; zeichneZugriff(); }));
}

function zeichneModusMenue() {
  const m = $('#chat-modus-menue');
  zeichneWahlMenue(m, 'How should Cowork answer?', MODI_ANTWORT, (x) => x === modusVon(), (x) => {
    if (x.r !== 'manuell') { chat.rolle = x.r; chat.fest = ''; return; }
    // Manual: ein festes Modell – das eigene erste, sonst das, was Cowork zuletzt genommen hat; fehlt eins, gleich das Modell-Menue
    chat.rolle = '';
    const letzte = [...verlauf()].reverse().find((n) => n.role === 'assistant' && n.modell);
    chat.fest = chat.fest || (meineModelle()[0] || {}).id || (letzte && letzte.modell) || chat.autoModell || '';
    if (!chat.fest) setTimeout(() => $('#chat-modell').click(), 0);
  });
}
function oeffneModusMenue(knopf) {
  const m = $('#chat-modus-menue');
  const zu = !m.classList.contains('versteckt');
  for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
  if (zu) return;
  zeichneModusMenue();
  m.classList.remove('versteckt');
  setzeMenueAmKnopf(m, knopf, 'mitte');
}

// Oben links: Werkzeug wechseln (Cowork, Claude Code, Codex …) – das Menue der Leiste, hier unter dem Knopf
$('#cw-werkzeug').addEventListener('mousedown', (e) => e.stopPropagation());
$('#cw-werkzeug').addEventListener('click', () => {
  const offen = !$('#tools').classList.contains('versteckt');
  $('#tool-chip').click();
  if (offen) return;
  const t = $('#tools'), k = $('#cw-werkzeug').getBoundingClientRect();
  t.style.left = Math.round(Math.max(16, k.left)) + 'px';
  t.style.right = 'auto';
  t.style.bottom = 'auto';
  t.style.top = Math.round(k.bottom + 8) + 'px';
  t.style.transformOrigin = 'top left';
});

function zeigeWorkspace(modus) {
  ansicht = 'chat';
  document.body.dataset.ansicht = ansicht;
  if (modus) chat.modus = modus;
  el.classList.add('versteckt');
  $('#studio').classList.add('versteckt');
  $('#artex').classList.add('versteckt');
  $('#apps').classList.add('versteckt');
  $('#chat').classList.remove('versteckt');
  $('#titel-text').innerHTML = '';
  $('#titel-text').append(elem('b', null, 'Cowork'));
  umschalterZeigen('chat');
  zeichneChat();
  zeichneLeiste();
  $('#chat-text').focus();
}
function zeigeTerminal() {
  if (ansicht === 'terminal') return;
  ansicht = 'terminal';
  document.body.dataset.ansicht = ansicht;
  $('#chat').classList.add('versteckt');
  $('#studio').classList.add('versteckt');
  $('#artex').classList.add('versteckt');
  $('#apps').classList.add('versteckt');
  el.classList.remove('versteckt');
  fitAlle();
  titelZeigen();
  zeichneLeiste();
  term.focus();
}
window.zeigeWorkspace = zeigeWorkspace;

function setzeChatModell(id) {
  chat.immerDenken = false;
  cfg.chatModel = id;
  window.api.setConfig({ chatModel: id });
  // in Cowork ein Modell gewaehlt: alle Nachrichten gehen an dieses Modell, bis man zurueck auf Auto stellt
  if (ansicht === 'chat') {
    chat.fest = id;
    speichereChats();
    zeichneChat();
    hinweis('Cowork now uses ' + modellAnzeige(id) + ' for every message');
  } else if (ansicht === 'studio') zeichneKnopfStudio();
  zeichneLeiste();
}

// Chips in der Eingabe: Auto oder was gerade fest eingestellt ist (Modell, immer nachdenken, Ziel) – mit ✕ zurueck
function zeichneFest() {
  $('#chat-rollen').classList.add('versteckt');
  const box = $('#chat-chips');
  box.innerHTML = '';
  const chip = (ikon, text, titel, tun, weg) => {
    const b = kreisKnopf(ikon, text, titel, tun);
    b.classList.add('klein');
    if (weg) {
      b.classList.add('an');
      b.insertAdjacentHTML('beforeend', svgIkon('zu'));
      b.addEventListener('click', () => { weg(); speichereChats(); zeichneChat(); zeichneLeiste(); });
    }
    box.appendChild(b);
  };
  // links: wie Cowork antwortet (Auto/Fast/Code/Think) – klappt ein Menue auf; dazu das Ziel mit ✕
  const modus = modusVon();
  const fuss = document.querySelector('.chat-fussnote');
  const mk = kreisKnopf(null, null, 'How Cowork answers – ' + modus.info.toLowerCase());
  mk.id = 'chat-modus';
  mk.classList.add('klein', 'text');
  if (modus.r) mk.classList.add('an');
  mk.innerHTML = `<svg viewBox="0 0 24 24">${modus.i}</svg><span>${modus.t}</span>${PFEIL_AB}`;
  mk.addEventListener('mousedown', (e) => e.stopPropagation());
  mk.addEventListener('click', () => oeffneModusMenue(mk));
  box.appendChild(mk);
  if (chat.ziel) chip(null, 'Goal: ' + chat.ziel, 'Every answer stays focused on this goal – click to clear it', null, () => { chat.ziel = ''; });
  // Orbit: die naechste Antwort wird von einem getrennten Pruefer bewertet und so lange verbessert, bis sie sitzt
  if (chat.orbit || chat.orbitLauf) {
    const o = chat.orbitLauf;
    const b = elem('button', 'kreis klein text an cw-orbit' + (o ? ' laeuft' : ''));
    b.innerHTML = ORBIT_SVG;
    b.append(elem('span', null, o ? o.kurz || 'Orbit' : 'Orbit'));
    b.insertAdjacentHTML('beforeend', svgIkon('zu'));
    b.title = o ? 'Orbit is improving this answer – click to stop' : 'Orbit: a separate reviewer checks the next answer and it gets improved until it holds up – click to turn off';
    b.addEventListener('click', () => { if (o) chatStoppen(); chat.orbit = false; speichereChats(); zeichneChat(); });
    box.appendChild(b);
  }
  // rechts: das Modell (fest gewaehlt = hell, sonst das zuletzt von Cowork gewaehlte, leiser) – klappt das Modell-Menue auf
  const letzte = [...verlauf()].reverse().find((n) => n.role === 'assistant' && n.modell);
  const ziel = chat.modus === 'auto' ? chat.fest || (chat.rolle && cfg.autoRollen?.[chat.rolle]) : chatModell();
  const id = ziel || letzte?.modell || chat.autoModell || '';
  const wolken = [...Object.values(cfg.autoRollen || {}), chatModell()].filter(istWolkeId);
  const quelle = (wert) => wert === 'kette,auto' ? 'Cloud chain' : BACKEND_NAME[backendVon(wert)] || 'Cloud';
  const ort = ziel ? (istWolkeId(ziel) ? quelle(ziel) : document.body.classList.contains('link-app') ? 'Paired PC' : 'Local')
    : wolken.length ? [...new Set(wolken.map(quelle))].join(', ') : '';
  if (fuss) fuss.textContent = ziel ? ort + ' · ' + modellAnzeige(ziel)
    : ort ? 'Auto may use cloud providers · ' + ort : 'Auto picks a model for each message';
  const m = $('#chat-modell');
  m.innerHTML = '';
  if (ort && (istWolkeId(ziel) || !ziel)) m.append(elem('span', 'ek-stufe', (ziel || !ort.includes(', ') ? ort : 'Cloud') + ' · '));
  if (chat.fest) m.append(elem('b', null, (meineModelle().find((x) => x.id === chat.fest && x.name) || {}).name || modellAnzeige(chat.fest)));
  else m.append(elem('span', null, id ? modellAnzeige(id) : 'Automatic'));
  m.append(elem('span', 'ek-stufe', aufwandVon().n));
  m.title = (ort ? ort + ' · ' : '') + 'Effort and model – click to change';
  m.insertAdjacentHTML('beforeend', PFEIL_AB);
}

// ---------------- Settings → Cowork: ruhige Liste (Entwurf entwuerfe/settings-a.html, Variante 1) ----------------
// Jede Rolle = eine Zeile mit Symbol, Name, kurzem Satz und dem Modell als Pille; Studio = Bild-Kacheln.
// Lange Modellnamen werden gekuerzt ("gemma-4-12B-coder-fable5-…-uncensored-heretic" -> "Gemma 4 Coder 12B" + Marke Uncensored),
// der volle Name steht im Tooltip. Gewaehlt wird ueber ein Menue direkt am Knopf (#cw-menue).
const CW_IKON = {
  schnell: MODI_ANTWORT[1].i, coder: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>', denker: MODI_ANTWORT[3].i,
  sehen: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  stern: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  schild: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/>',
  leute: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
  krone: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', zu: IKON.zu,
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  bild: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  video: '<rect x="3" y="5" width="13" height="14" rx="3"/><path d="M16 10l5-3v10l-5-3"/>',
  upscale: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.5"/>',
  stimme: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
  studio: '<path d="M14 4l6 6-9 9H5v-6z"/><path d="M11 7l6 6"/>',
};
const cwSvg = (n) => `<svg viewBox="0 0 24 24">${CW_IKON[n]}</svg>`;
const ROLLE_SATZ = { schnell: 'Small talk and quick answers', coder: 'Code and error messages', denker: 'Thinks before it answers', sehen: 'Questions about an image' };

// Modellname kurz: Familie (+ Versionsnummer), hoechstens 2 Woerter (Coder, VL …), Groesse; Ballast (Quant, v1, fable5 …) faellt weg
const KURZ_WEG = /^(instruct|it|chat|hf|gguf|latest|base|qat|gptq|awq|exl2|mlx|i1|ud|f16|bf16|f32|q\d\w*|v\d+(\.\d+)?|a\d+(\.\d+)?b|\d+(\.\d+)?)$/;
function kurzModell(id) {
  if (!id) return { n: '', unz: false };
  const voll = modellAnzeige(id);
  if (/\s/.test(voll) || !/[-_:]/.test(voll)) return { n: voll, unz: /uncensor|abliterat|heretic/i.test(voll) };
  const t = voll.split(/[-_:]+/).filter(Boolean);
  const gross = (w) => (/^(lfm|gpt|glm|vl|oss|moe|qwq|smol)\d*(\.\d+)?$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
  let n = gross(t[0]), i = 1, groesse = '', unz = false;
  const worte = [];
  if (/^\d+(\.\d+)?$/.test(t[1] || '')) { n += ' ' + t[1]; i = 2; }
  for (; i < t.length; i++) {
    const l = t[i].toLowerCase();
    if (/^(abliterated|uncensored|heretic|unc)$/.test(l)) unz = true;
    else if (/^\d+(\.\d+)?[bm]$/.test(l)) { if (!groesse) groesse = l.toUpperCase(); }
    else if (KURZ_WEG.test(l)) continue;
    else if (/^[a-z]{2,}$/.test(l) && worte.length < 2) worte.push(gross(l));
    else if (/^[a-z]\d{1,2}$/.test(l) && worte.length < 2) worte.push(l.toUpperCase());
  }
  return { n: [n, ...worte, groesse].join(' '), unz };
}
const cwMarke = (text, art) => elem('i', 'cw-marke' + (art ? ' ' + art : ''), text);

// Ein Menue fuer die ganze Seite, immer direkt am Knopf (darunter, passt es nicht: darueber)
function cwMenue(knopf, eintraege) {
  let m = $('#cw-menue');
  if (!m) { m = elem('div', 'menue versteckt'); m.id = 'cw-menue'; m.addEventListener('mousedown', (e) => e.stopPropagation()); document.body.appendChild(m); }
  const offen = !m.classList.contains('versteckt') && m._knopf === knopf;
  for (const x of document.querySelectorAll('.menue')) x.classList.add('versteckt');
  for (const k of document.querySelectorAll('.cw-wahl.offen, .cw-kachel.offen')) k.classList.remove('offen');
  if (offen) return;
  m.innerHTML = '';
  for (const e of eintraege) {
    if (e.gruppe) { m.appendChild(elem('div', 'm-gruppe', e.gruppe)); continue; }
    const b = elem('button', e.an ? 'aktuell' : '');
    b.insertAdjacentHTML('beforeend', e.an ? `<svg class="mm-haken" viewBox="0 0 24 24">${HAKEN}</svg>` : e.ikon ? `<svg viewBox="0 0 24 24">${e.ikon}</svg>` : '<i class="mm-platz"></i>');
    b.append(elem('span', null, e.text));
    if (e.unz) b.append(cwMarke('Uncensored'));
    if (e.empf) b.append(cwMarke('Best for your PC', 'empf'));
    if (e.info) b.append(elem('small', null, e.info));
    if (e.titel) b.title = e.titel;
    b.disabled = !!e.aus;
    b.addEventListener('click', () => { m.classList.add('versteckt'); knopf.classList.remove('offen'); e.tun(); });
    m.appendChild(b);
  }
  m._knopf = knopf;
  m.classList.remove('versteckt');
  knopf.classList.add('offen');
  const k = knopf.getBoundingClientRect();
  m.style.left = Math.round(Math.max(16, Math.min(k.left + k.width / 2 - m.offsetWidth / 2, innerWidth - 16 - m.offsetWidth))) + 'px';
  const unten = innerHeight - k.bottom - 16 >= m.offsetHeight + 8;
  m.style.top = Math.round(unten ? k.bottom + 8 : Math.max(16, k.top - 8 - m.offsetHeight)) + 'px';
  m.style.transformOrigin = unten ? 'top center' : 'bottom center';
}
// Pille mit gekuerztem Modellnamen (+ Marke) und Pfeil; "Auto ·" leiser davor
function cwWahl(id, autoText, oeffne) {
  const b = elem('button', 'kreis text an cw-wahl');
  const k = kurzModell(id);
  if (autoText != null) b.append(elem('span', k.n ? 'cw-auto' : 'cw-n', k.n ? 'Auto ·' : 'Auto'));
  if (k.n) b.append(elem('span', 'cw-n', k.n));
  else if (autoText == null) b.append(elem('span', 'cw-n', 'Choose a model'));
  if (k.unz) b.append(cwMarke('Uncensored'));
  b.insertAdjacentHTML('beforeend', PFEIL_AB);
  b.title = id ? modellAnzeige(id) : autoText || '';
  b.addEventListener('mousedown', (e) => e.stopPropagation());
  b.addEventListener('click', () => oeffne(b));
  return b;
}
function cwZeile(ikon, name, satz, rechts) {
  const z = elem('div', 'cw-zeile');
  z.insertAdjacentHTML('beforeend', `<span class="cw-ikon">${cwSvg(ikon)}</span>`);
  const kopf = elem('span', 'cw-kopf');
  kopf.append(typeof name === 'string' ? elem('b', null, name) : name);
  if (satz) kopf.append(elem('small', null, satz));
  z.append(kopf, ...[].concat(rechts || []));
  return z;
}
const cwAbschnitt = (box, titel, extra) => { const t = elem('div', 'cw-abschnitt', titel); if (extra) t.append(elem('small', null, extra)); box.appendChild(t); const l = elem('div', 'cw-liste'); box.appendChild(l); return l; };
// Modelle fuers Menue: lokal (mit GB) und Cloud-Favoriten, wie im Modell-Menue von Cowork
function cwModellEintraege(jetzt, waehle, empfId) {
  const alle = alleModelle().filter((x) => !/^(abo|chatgpt),/.test(x.id) && !/embed/i.test(x.id));
  const lokal = sortiere(alle.filter((x) => istLokal(x)));
  const wolke = sortiere(alle.filter((x) => !istLokal(x) && (fav().includes(x.id) || x.id === jetzt)));
  const raus = [];
  for (const [name, l] of [['On your PC', lokal], ['Cloud', wolke]]) {
    if (!l.length) continue;
    raus.push({ gruppe: name });
    for (const x of l) { const k = kurzModell(x.id); raus.push({ text: k.n, unz: k.unz, empf: x.id === empfId, info: x.size ? gb(x.size) : '', titel: modellAnzeige(x.id), an: x.id === jetzt, tun: () => waehle(x.id) }); }
  }
  if (jetzt && !alle.some((x) => x.id === jetzt)) { const k = kurzModell(jetzt); raus.splice(raus.length ? 1 : 0, 0, { text: k.n, unz: k.unz, an: true, titel: modellAnzeige(jetzt), tun: () => waehle(jetzt) }); }
  return raus;
}

let rollenNr = 0;
async function zeichneAutoRollen(neu) {
  const box = $('#auto-rollen');
  const nr = ++rollenNr;
  const [r, l, emp, st, gal] = await Promise.all([
    window.api.autoRollen(neu).catch(() => null),
    liste ? Promise.resolve(liste) : window.api.models().catch(() => null),
    window.api.autoEmpfehlung().catch(() => null),
    window.api.studio().catch(() => null),
    window.api.studioGalerie().catch(() => []),
  ]);
  if (nr !== rollenNr || !r) return;
  if (l) liste = l;
  box.innerHTML = '';
  // Kopf: Titel, ein Satz, rechts das PC-Profil (volle Werte im Tooltip)
  const kopf = elem('div', 'cw-seitenkopf');
  const t = elem('div');
  t.append(elem('h1', null, 'Cowork'), elem('p', null, 'Which model answers what. Auto lets EverThink decide.'));
  t.title = 'Tip: name a model in your message (e.g. “ask gemma: …”) to use it just for that message.';
  kopf.appendChild(t);
  if (emp && emp.stufe) {
    const pc = elem('span', 'cw-pc rollen-pc');
    pc.innerHTML = cwSvg('chip');
    pc.append(elem('span', null, 'Your PC'), elem('b', null, emp.stufe));
    pc.title = emp.pc + ' → recommended models: ' + emp.stufe;
    kopf.appendChild(pc);
  }
  box.appendChild(kopf);

  sterneZeilenEinst(box);
  const chatListe = cwAbschnitt(box, 'Chat');
  for (const rolle of Object.keys(ROLLE_NAME)) {
    const x = r.rollen[rolle] || { id: '', auto: true };
    const e = emp && emp.rollen[rolle];
    const setze = async (id) => { await window.api.autoSetzen(rolle, id); cfg.autoRollen = { ...cfg.autoRollen, [rolle]: id }; zeichneFest(); hinweis(ROLLE_NAME[rolle] + ': ' + (id ? kurzModell(id).n : 'picked automatically')); zeichneAutoRollen(); };
    const knopf = cwWahl(x.id, x.auto ? 'Auto' : null, (k) => {
      const eintraege = [{ text: 'Auto', info: x.auto && x.id ? 'now ' + kurzModell(x.id).n : 'EverThink picks', an: x.auto, ikon: IKON.funkeln, tun: () => setze('') }];
      // Empfehlung fuer diesen PC, die noch fehlt: hier laden (Ollama-Bibliothek)
      if (e && !e.id) {
        const key = 'bibliothek|' + e.name, laedt = downloads.has(key);
        eintraege.push({ gruppe: 'Best for your PC' }, {
          text: kurzModell(e.name).n, info: laedt ? 'Downloading…' : `Download · ${e.gb} GB`, aus: laedt || !emp.ollama, titel: e.name + ' – downloads with Ollama',
          ikon: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
          tun: () => {
            downloads.set(key, { ziel: 'bibliothek', repo: e.name, quant: '', rolle, status: 'starting…', completed: 0, total: Math.round(e.gb * 2 ** 30) });
            window.api.download({ key, ziel: 'bibliothek', repo: e.name });
            hinweis(`Downloading ${e.name} (${e.gb} GB) for ${ROLLE_NAME[rolle]}`);
            zeichneDownloads(); zeichneAutoRollen();
          },
        });
      }
      cwMenue(k, [...eintraege, ...cwModellEintraege(x.auto ? '' : x.id, setze, e && e.id)]);
    });
    const z = cwZeile(rolle, ROLLE_NAME[rolle], ROLLE_SATZ[rolle], knopf);
    z.dataset.rolle = rolle;
    chatListe.appendChild(z);
  }
  meineModelleZeilen(box);
  subagentenZeilen(box, r.rollen);
  if (st) studioStandardZeilen(box, st, gal || []);
}

// Settings → Cowork → Glowline models: die Sterne mit Zustand (bereit / laedt / fehlt) und dem Schalter fuer Void
function sterneZeilenEinst(box) {
  const l = cwAbschnitt(box, 'EverThink models', '· in Cowork and Claude Code');
  l.classList.add('sterne-liste');
  const stand = (x) => elem('span', 'stern-stand' + (x.da ? ' bereit' : ''), x.laedt != null ? `${x.update ? 'Updating ' : ''}${x.laedt} %` : x.fehler ? 'Retry on next start' : x.da ? 'Ready' : `${zahl(x.gb, 1)} GB`);
  for (const x of (liste && liste.sterne) || []) {
    if (x.stern === 'void') continue;
    const z = cwZeile('stern', x.name, `${x.info} · ${x.modell}`, stand(x));
    z.dataset.stern = x.stern;
    if (x.fehler) z.title = x.fehler;
    l.appendChild(z);
  }
  // Void: Sondermodell ausserhalb der Reihe, erst nach Einschalten sichtbar (und dann geladen)
  const v = ((liste && liste.sterne) || []).find((x) => x.stern === 'void');
  const sw = elem('label', 'schalter'), cb = elem('input');
  cb.type = 'checkbox'; cb.checked = !!(cfg.sterne && cfg.sterne.void);
  sw.append(cb, elem('span'));
  cb.addEventListener('change', async () => {
    cfg.sterne = { ...(cfg.sterne || {}), void: cb.checked };
    await window.api.setConfig({ sterne: cfg.sterne });
    liste = await window.api.models().catch(() => liste);
    zeichneAutoRollen();
  });
  const name = elem('span', 'stern-name');
  name.append(elem('b', null, v ? v.name : 'Void 2'), cwMarke('Uncensored'));
  const rechts = v ? [stand(v), sw] : sw;
  const z = cwZeile('schild', name, v ? `Security and pentesting · ${v.modell}` : 'Security and pentesting, uncensored', rechts);
  z.dataset.stern = 'void';
  l.appendChild(z);
}

// Settings → Cowork → My models: bis zu 5 Modelle mit eigenem Namen; nur die stehen dann im Modell-Menue
const MEINE_MAX = 5;
const meineModelle = () => (Array.isArray(cfg.coworkModelle) ? cfg.coworkModelle : []).filter((x) => x && x.id).slice(0, MEINE_MAX);
function meineModelleZeilen(box) {
  const l = cwAbschnitt(box, 'My models', '· shown in “Pick a model”');
  // jede Aenderung liest die Liste frisch aus cfg (sonst ueberschreibt "Add model" einen eben getippten Namen mit dem alten Stand)
  const jetzt = () => (Array.isArray(cfg.coworkModelle) ? cfg.coworkModelle : []).slice(0, MEINE_MAX).map((x) => ({ ...x }));
  const alle = jetzt();
  const speichern = (neu, zeichneNeu) => { cfg.coworkModelle = neu; window.api.setConfig({ coworkModelle: neu }); zeichneLeiste(); if (zeichneNeu) zeichneAutoRollen(); };
  alle.forEach((x, i) => {
    const name = elem('input', 'cw-name');
    name.type = 'text'; name.placeholder = 'Give it a name'; name.value = x.name || ''; name.maxLength = 24; name.spellcheck = false;
    name.addEventListener('input', () => { const n = jetzt(); if (!n[i]) return; n[i].name = name.value.trim(); speichern(n); });
    // Modell waehlen – und ganz unten im selben Menue: Remove (kein eigener Knopf in der Zeile)
    const knopf = cwWahl(x.id, null, (k) => cwMenue(k, [
      ...cwModellEintraege(x.id, (id) => { const n = jetzt(); if (!n[i]) return; n[i].id = id; speichern(n, true); }),
      { gruppe: ' ' },
      { text: 'Remove from my models', ikon: CW_IKON.zu, tun: () => speichern(jetzt().filter((_, j) => j !== i), true) },
    ]));
    const z = cwZeile('stern', name, null, knopf);
    z.classList.add('meine-zeile');
    l.appendChild(z);
  });
  if (alle.length < MEINE_MAX) {
    const dazu = cwZeile('plus', alle.length ? 'Add model' : 'Add your first model');
    dazu.classList.add('cw-neu', 'meine-dazu');
    dazu.tabIndex = 0;
    dazu.addEventListener('click', () => { const n = jetzt(); if (n.length < MEINE_MAX) speichern([...n, { name: '', id: '' }], true); });
    l.appendChild(dazu);
  }
}

// Subagents: wie viele, welches Modell die Agents nehmen, wer aufteilt und zusammenfuegt
function subagentenZeilen(box, rollen) {
  const sa = cfg.subagenten || {};
  const l = cwAbschnitt(box, 'Subagents');
  const setze = async (patch, text) => {
    cfg.subagenten = { ...(cfg.subagenten || {}), ...patch };
    await window.api.setConfig({ subagenten: cfg.subagenten });
    hinweis(text);
    zeichneAutoRollen();
  };
  const knoepfe = elem('div', 'anzahl-knoepfe');
  for (const k of [1, 2, 3, 4]) {
    const b = elem('button', (sa.anzahl || 2) === k ? 'an' : null, String(k));
    b.dataset.anzahl = k;
    b.addEventListener('click', () => setze({ anzahl: k }, `Subagents: ${k} by default`));
    knoepfe.appendChild(b);
  }
  const anz = cwZeile('leute', 'Agents', 'How many work at once – or say “launch 3 subagents …”', knoepfe);
  anz.title = 'Say “launch 2 subagents and build …” or type /agents 2 …';
  l.appendChild(anz);
  const modellZeile = (ikon, name, satz, schluessel, autoId, autoTitel) => {
    const id = sa[schluessel] || '';
    const k = cwWahl(id || autoId, id ? null : autoTitel, (kn) => cwMenue(kn, [
      { text: 'Auto', info: autoTitel, an: !id, ikon: IKON.funkeln, tun: () => setze({ [schluessel]: '' }, name + ': picked automatically') },
      ...cwModellEintraege(id, (neu) => setze({ [schluessel]: neu }, name + ': ' + kurzModell(neu).n)),
    ]));
    const z = cwZeile(ikon, name, satz, k);
    z.dataset.subagent = schluessel;
    l.appendChild(z);
  };
  const teile = [rollen.coder, rollen.denker].map((x) => (x && x.id ? kurzModell(x.id).n : '')).filter((v, i, a) => v && a.indexOf(v) === i);
  modellZeile('coder', 'Agent model', 'The model every subagent works with', 'modell', '', 'per part' + (teile.length ? ': ' + teile.join(' / ') : ''));
  modellZeile('krone', 'Lead', 'Splits the task and merges the results', 'leiter', rollen.denker && rollen.denker.id || '', 'the Reasoning model');
}

// Studio-Standardmodelle als Bild-Kacheln: Bild/Video/Upscale zeigen die letzte eigene Arbeit, Stimme eine Klangwelle
const STUDIO_ROLLE = { bild: 'Images', video: 'Video', upscale: 'Upscale', stimme: 'Voice' };
function studioAuto(st, art) {
  const bereit = Object.values(st.modelle).filter((m) => m.art === art && m.da && !m.wolke);
  return (art === 'bild' && bereit.find((m) => m.id === 'z-image')) || bereit[0] || null;
}
function cwHintergrund(art, gal) {
  const dateien = gal.map((g) => g.datei);
  const istVideo = (d) => /\.(mp4|webm)$/i.test(d), istBild = (d) => /\.(png|jpe?g|webp)$/i.test(d), istUp = (d) => /[\\/]upscale[\\/]/i.test(d);
  const f = art === 'bild' ? dateien.find((d) => istBild(d) && !istUp(d))
    : art === 'video' ? dateien.find(istVideo)
      : art === 'upscale' ? dateien.find((d) => istUp(d) && istBild(d)) || dateien.filter((d) => istBild(d) && !istUp(d))[1] || dateien.find(istBild) : null;
  if (art === 'stimme' || !f) {
    // Klangwelle statt Foto (passt zu Stimme) – auch Platzhalter, solange es noch keine Bilder gibt
    const w = elem('div', 'cw-welle');
    const hoehen = [18, 34, 52, 70, 44, 86, 60, 96, 72, 48, 80, 58, 90, 40, 66, 28, 50, 76, 36, 22, 44, 62, 30, 16];
    w.innerHTML = hoehen.map((h, i) => `<i style="height:${h}%;animation-delay:${(i * 0.09).toFixed(2)}s"></i>`).join('');
    return w;
  }
  if (istVideo(f)) { const v = elem('video', 'cw-bild'); v.src = 'glowline://datei/?f=' + encodeURIComponent(f) + '#t=1'; v.muted = true; v.preload = 'metadata'; v.playsInline = true; return v; }
  const i = elem('img', 'cw-bild'); i.src = 'glowline://datei/?f=' + encodeURIComponent(f); i.loading = 'lazy'; i.alt = ''; return i;
}
function studioStandardZeilen(box, st, gal) {
  box.appendChild(elem('div', 'cw-abschnitt', 'Studio'));
  const raster = elem('div', 'cw-kacheln');
  box.appendChild(raster);
  const std = cfg.studioStandard || {};
  for (const [art, name] of Object.entries(STUDIO_ROLLE)) {
    const modelle = Object.values(st.modelle).filter((m) => m.art === art);
    if (!modelle.length) continue;
    const auto = studioAuto(st, art);
    const jetzt = modelle.find((m) => m.id === std[art] && m.da);
    const k = elem('div', 'cw-kachel');
    k.dataset.studio = art;
    k.tabIndex = 0;
    k.appendChild(cwHintergrund(art, gal));
    k.insertAdjacentHTML('beforeend', `<span class="cw-ikon">${cwSvg(art)}</span>`);
    const unten = elem('div', 'cw-kachel-text');
    const modellText = !st.eingerichtet ? (st.fern ? 'Set up on your PC' : 'Set up Studio') : (jetzt || auto) ? (jetzt || auto).name : 'Nothing downloaded';
    unten.append(elem('small', null, name + (jetzt || !st.eingerichtet ? '' : ' · Auto')), elem('b', null, modellText));
    k.appendChild(unten);
    k.title = (jetzt || auto || modelle[0]).info || '';
    const oeffneStudio = () => { schliesseBib(); zeigeStudio(art); };
    const setze = async (id) => {
      cfg.studioStandard = { ...(cfg.studioStandard || {}), [art]: id };
      await window.api.setConfig({ studioStandard: cfg.studioStandard });
      if (sz.felder[art] && 'modell' in sz.felder[art]) sz.felder[art].modell = '';
      const m = modelle.find((x) => x.id === id);
      hinweis(name + ': ' + (m ? m.name + (m.wolke ? ' (cloud – costs money per use)' : '') : 'picked automatically'));
      zeichneAutoRollen();
    };
    k.addEventListener('mousedown', (e) => e.stopPropagation());
    k.addEventListener('click', () => {
      if (!st.eingerichtet) return oeffneStudio();
      const fehlen = modelle.filter((m) => !m.da && !m.wolke).length;
      cwMenue(k, [
        { text: 'Auto', info: auto ? auto.name : 'nothing downloaded', an: !jetzt, ikon: IKON.funkeln, tun: () => setze('') },
        { gruppe: 'Models' },
        ...modelle.map((m) => ({ text: m.name, info: m.wolke ? (m.da ? 'Cloud, paid' : 'Needs a key') : m.da ? '' : 'Not downloaded', aus: !m.da, an: jetzt && jetzt.id === m.id, titel: m.info || '', tun: () => setze(m.id) })),
        { gruppe: ' ' },
        { text: fehlen && !st.fern ? `Get more models (${fehlen})` : 'Open in Studio', ikon: CW_IKON.studio, tun: oeffneStudio },
      ]);
    });
    k.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.click(); } });
    raster.appendChild(k);
  }
}

// ---------------- Darstellung ----------------
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// kleines, sicheres Markdown: Codebloecke, `code`, **fett**, Ueberschriften
function markdown(text) {
  // ``` trennt abwechselnd Text und Code; die erste Codezeile ist die Sprache (kommt in den Kopf des Blocks)
  const teile = String(text).split('```');
  return teile.map((t, i) => {
    if (i % 2) {
      const m = /^([^\n`]*)\n?([\s\S]*)$/.exec(t);
      return `<div class="code"><div class="code-kopf"><span>${esc(m[1].trim() || 'code')}</span><button class="kreis klein text code-kopie">${svgIkon('kopie')}<span>Copy</span></button></div><pre>${esc(m[2].replace(/\n$/, ''))}</pre></div>`;
    }
    if (i > 0) t = t.replace(/^\n+/, '');
    if (i < teile.length - 1) t = t.replace(/\n+$/, '');
    // LaTeX-Mathe der Modelle lesbar machen ($x = 12$, $$ … $$, \cdot)
    t = t.replace(/^[ \t]*\$\$[ \t]*$\n?/gm, '').replace(/\$\$([^$]+)\$\$/g, '$1').replace(/\$(\S(?:[^$\n]*\S)?)\$/g, '$1')
      .replace(/\\(cdot|times)\b/g, (_, x) => (x === 'cdot' ? '·' : '×')).replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
      .replace(/\\(left|right)\b/g, '').replace(/\\text\{([^{}]*)\}/g, '$1');
    return esc(t)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
      .replace(/^#{1,4} (.+)$/gm, '<b class="h">$1</b>');
  }).join('');
}
const ersterCode = (text) => {
  const m = /```[^\n`]*\n?([\s\S]*?)```/.exec(text);
  if (m) return m[1].trim();
  const p = /\*\*Prompt\*\*\s*\n([\s\S]*?)(\n\s*\*\*|$)/.exec(text); // kleine Modelle lassen die Codebloecke manchmal weg
  return p ? p[1].trim() : null;
};

function zeichneChat() {
  for (const b of modiBox.children) b.classList.toggle('an', b.dataset.modus === chat.modus);
  const leer = !verlauf().length;
  $('#chat').classList.toggle('leer', leer);
  $('#chat-text').placeholder = chat.fest ? 'Message ' + modellAnzeige(chat.fest) : leer && chat.modus === 'auto' ? 'Ask anything, or create an image, video or voice' : MODI[chat.modus].platz;
  if (ansicht === 'chat') {
    $('#titel-text').innerHTML = '';
    $('#titel-text').append(elem('b', null, 'Cowork'));
  }
  const box = $('#chat-verlauf');
  box.innerHTML = '';
  const v = verlauf();
  if (!v.length) {
    const l = elem('div', 'chat-leer');
    // jede leere Seite bekommt eine neue Ueberschrift (bleibt, bis die Seite wieder leer wird – kein Flackern beim Neuzeichnen)
    if (!leerTitel) { const rest = LEER_TITEL.filter((t) => t !== letzterTitel); leerTitel = letzterTitel = rest[Math.floor(Math.random() * rest.length)]; }
    l.append(elem('h1', null, chat.modus === 'auto' || chat.modus === 'chat' ? leerTitel : MODI[chat.modus].name));
    l.title = 'Cowork picks the right model for every message. Name one (“ask gemma: …”) to use it just once.';
    box.appendChild(l);
  }
  if (v.length) leerTitel = null;
  for (const n of v) if (!n.versteckt) box.appendChild(nachrichtElem(n));
  zeichneKnopf();
  zeichneAnhang();
  zeichneFest(); zeichneZugriff(); pfeileSetzen();
  zeichneOrdner();
  box.scrollTop = box.scrollHeight;
}

// Warten auf die erste Antwort: pro Nachricht zufaellig eine Lade-Animation. Die Nachricht wird beim Streamen oft neu
// gezeichnet – darum merkt sich jede Nachricht ihre Art, und die Animation laeuft ueber die Uhrzeit weiter statt neu zu starten
const LADE_ARTEN = [['welle', 3], ['stern', 0], ['raster', 9], ['ring', 8], ['puls', 1], ['saeulen', 4]];
const ladeArt = new WeakMap();
function ladeElem(n) {
  if (!ladeArt.has(n)) ladeArt.set(n, LADE_ARTEN[Math.floor(Math.random() * LADE_ARTEN.length)]);
  const [art, punkte] = ladeArt.get(n);
  const l = elem('span', 'lade ' + art);
  for (let i = 0; i < punkte; i++) {
    const p = elem('i');
    if (art === 'ring') { p.style.transform = `rotate(${i * 45}deg)`; p.style.opacity = String(0.2 + (i / 8) * 0.8); }
    l.appendChild(p);
  }
  l.style.setProperty('--t', -(Date.now() % 8400) + 'ms'); // 8,4 s = Vielfaches aller Laufzeiten
  l.setAttribute('aria-label', 'Loading');
  return l;
}

function nachrichtElem(n) {
  const z = elem('div', 'nachricht ' + n.role + (n.fehler ? ' fehler' : ''));
  if (n.role === 'user') {
    const blase = elem('div', 'blase');
    blase.textContent = n.content;
    if (n.anhang) { const b = elem('img', 'n-anhang'); b.src = dateiUrl(n.anhang); blase.prepend(b); }
    z.appendChild(blase);
    return z;
  }
  if (n.agenten || n.phase) z.appendChild(agentenElem(n));
  if (n.denken && !n.content) z.append(elem('div', 'denken', 'Thinking… ' + n.denken.slice(-160)));
  else if (n.denken) {
    const d = elem('details', 'denken');
    const sum = elem('summary', null, 'Thought for a moment');
    sum.insertAdjacentHTML('beforeend', svgIkon('rechts'));
    d.append(sum, elem('div', null, n.denken));
    z.appendChild(d);
  }
  const inhalt = elem('div', 'inhalt');
  inhalt.innerHTML = n.fehler ? esc(n.fehler) : markdown(n.content || '');
  if (!n.fehler && !n.content && n.laeuft && !n.medien && !n.datei && !n.denken) inhalt.appendChild(ladeElem(n));
  z.appendChild(inhalt);
  // Notizen aus dem Obsidian-Vault, die mitgeschickt wurden – Klick oeffnet sie in Obsidian
  if (n.notizen && n.notizen.length) {
    const nz = elem('div', 'n-notizen');
    nz.appendChild(elem('span', null, 'From your notes'));
    for (const x of n.notizen) {
      const b = elem('button', null, x.titel);
      b.title = 'Open in Obsidian: ' + x.rel;
      b.addEventListener('click', () => window.api.gehirnOeffnen(x.rel));
      nz.appendChild(b);
    }
    z.appendChild(nz);
  }
  if (n.medien) { z.appendChild(chatMedienElem(n)); return z; }
  if (n.datei) { z.appendChild(chatDateiElem(n)); return z; }
  if (!n.laeuft && n.content) {
    const fuss = elem('div', 'n-fuss');
    const kopie = kreisKnopf('kopie', '', 'Copy', () => {
      window.api.clipWrite(ersterCode(n.content) || n.content); hinweis('Copied');
      kopie.innerHTML = svgIkon('haken'); setTimeout(() => { kopie.innerHTML = svgIkon('kopie'); }, 1500);
    });
    fuss.appendChild(kopie);
    if (gehirnAktiv) {
      const o = kreisKnopf('merken', '', n.obsidian ? 'In Obsidian – open the note' : 'Save to EverThink Brain in Obsidian');
      o.classList.toggle('an', !!n.obsidian);
      o.addEventListener('click', async () => {
        if (n.obsidian) return window.api.gehirnOeffnen(n.obsidian);
        const titel = (/^#{1,3}\s+(.+)$/m.exec(n.content) || [])[1] || n.frage || 'EverThink note';
        const r = await window.api.gehirnSpeichern(titel, n.content, n.modell);
        if (r.fehler) return hinweis(r.fehler);
        n.obsidian = r.rel;
        speichereChats();
        o.classList.add('an');
        o.title = 'In Obsidian – open the note';
        hinweis('Saved to Obsidian: ' + r.rel);
      });
      fuss.appendChild(o);
    }
    if (chat.modus === 'coding' && sitzung && !sitzung.beendet && sitzung.tool !== 'shell') {
      const t = kreisKnopf('rechts', 'Send to ' + WERKZEUG_NAME[sitzung.tool]);
      t.addEventListener('click', () => {
        zeigeTerminal();
        term.paste(ersterCode(n.content) || n.content);
        hinweis('Pasted – press Enter in the terminal to start');
      });
      fuss.appendChild(t);
    }
    // Prompt-Helfer -> direkt im Studio erzeugen
    const ziel = { bild: 'bild', video: 'video', stimme: 'stimme' }[chat.modus];
    if (ziel && ersterCode(n.content)) {
      const t = kreisKnopf('rechts', 'Create in Studio');
      t.addEventListener('click', () => {
        const bloecke = [...n.content.matchAll(/```[^\n`]*\n?([\s\S]*?)```/g)].map((m) => m[1].trim());
        sz.felder[ziel].prompt = ersterCode(n.content);
        if (ziel === 'video' && bloecke[1]) sz.felder.video.negativ = bloecke[1];
        zeigeStudio(ziel);
      });
      fuss.appendChild(t);
    }
    const v = verlauf();
    if (v[v.length - 1] === n && !n.lokal && !chat.laeuft) fuss.appendChild(kreisKnopf('nochmal', '', 'Ask again', () => befehl('/retry')));
    const meta = [n.rolle && ROLLE_NAME[n.rolle], n.modell && modellAnzeige(n.modell)].filter(Boolean).join(' · ');
    if (meta) fuss.appendChild(elem('span', 'n-meta', meta));
    z.appendChild(fuss);
  }
  for (const b of z.querySelectorAll('.code-kopie')) {
    b.addEventListener('click', () => { window.api.clipWrite(b.closest('.code').querySelector('pre').textContent); hinweis('Copied'); });
  }
  // Orbit: kleine Zeile unter der Antwort (pruefen / Runde / Ergebnis)
  if (n.orbitText) {
    const o = elem('div', 'cw-orbit-info' + (n.orbit ? ' laeuft' : ''));
    o.innerHTML = ORBIT_SVG;
    o.append(elem('span', null, n.orbitText));
    z.appendChild(o);
  }
  return z;
}

// Subagents: eine Karte pro Agent (Name, Modell, Stand, Ergebnis zum Aufklappen)
const AGENT_STATUS = { wartet: 'waiting', laeuft: 'working…', fertig: 'done', fehler: 'failed' };
function agentenElem(n) {
  const box = elem('div', 'n-agenten');
  const l = n.agenten || [];
  const phase = { plan: `Splitting the task${n.leiter ? ' · ' + modellAnzeige(n.leiter) : ''}…`, arbeit: `${l.filter((a) => a.status === 'fertig').length} of ${l.length} agents done`, zusammen: 'Merging the results…', fertig: `${l.length} subagents` }[n.phase];
  if (phase) box.appendChild(elem('div', 'agenten-kopf' + (n.laeuft ? ' laeuft' : ''), phase));
  for (const a of l) {
    const k = elem('details', 'agent ' + a.status);
    const s = elem('summary');
    s.append(elem('b', null, `${a.nr} · ${a.name}`), elem('span', 'agent-modell', ROLLE_NAME[a.rolle] + ' · ' + modellAnzeige(a.modell)), elem('span', 'agent-stand', a.fehler || AGENT_STATUS[a.status] || ''));
    k.appendChild(s);
    const auf = elem('div', 'agent-aufgabe');
    auf.append(elem('b', null, 'Task: '), a.aufgabe || '');
    const t = elem('div', 'agent-text');
    t.innerHTML = markdown(a.text || (a.status === 'laeuft' ? '…' : ''));
    k.append(auf, t);
    // waehrend der Arbeit: das Ende des Textes direkt zeigen
    if (a.status === 'laeuft' && a.text) k.appendChild(elem('div', 'agent-live', a.text.slice(-220)));
    k.open = !!agentOffen.get(n.frage + '|' + a.nr);
    k.addEventListener('toggle', () => agentOffen.set(n.frage + '|' + a.nr, k.open));
    box.appendChild(k);
  }
  return box;
}
const agentOffen = new Map();

// Ergebnis eines Studio-Auftrags im Chat: Fortschritt, dann Bild / Video / Ton mit Knoepfen
function chatMedienElem(n) {
  const m = n.medien;
  const box = elem('div', 'n-medien');
  if (m.art === 'film' && m.film) {
    const b = elem('button', 'm-knopf', 'Open in Studio → Film');
    b.addEventListener('click', () => zeigeFilm(m.film));
    box.appendChild(b);
    return box;
  }
  if (m.fehlt) {
    const b = elem('button', 'm-knopf', 'Open Studio');
    b.addEventListener('click', () => zeigeStudio(m.fehlt));
    box.appendChild(b);
    return box;
  }
  const f = m.dateien && m.dateien[0];
  if (f) {
    const art = /\.(png|jpe?g|webp)$/i.test(f) ? 'img' : /\.(mp4|webm)$/i.test(f) ? 'video' : 'audio';
    const e = elem(art);
    if (art !== 'img') { e.controls = true; e.preload = 'metadata'; }
    if (art === 'video') e.loop = true;
    e.src = dateiUrl(f);
    box.appendChild(e);
  } else if (n.laeuft && m.status) {
    const st = elem('div', 'n-status');
    st.appendChild(elem('span', null, m.status + (m.prozent ? ` · ${m.prozent} %` : '')));
    if (m.vorgang) {
      const b = elem('div', 'balken');
      const i = elem('i');
      i.style.width = (m.prozent || 0) + '%';
      b.appendChild(i);
      st.appendChild(b);
    }
    box.appendChild(st);
  }
  if (m.prompt) {
    const d = elem('details');
    d.append(elem('summary', null, (m.art === 'voice' ? 'Text' : 'Prompt') + (m.modell ? ' · ' + m.modell : '')), elem('div', null, m.prompt));
    box.appendChild(d);
  }
  if (f && !n.laeuft) {
    const fuss = elem('div', 'n-fuss');
    const knopf = (text, tun) => fuss.appendChild(kreisKnopf(null, text, null, tun));
    if (m.art === 'image') {
      knopf('Upscale 4×', () => sendeChat({ text: 'Upscale this image', erzwinge: { art: 'upscale', quelle: f } }));
      knopf('Animate', () => sendeChat({ text: 'Animate this image', erzwinge: { art: 'video', quelle: f, bildPrompt: m.prompt || '' } }));
    }
    if (m.art === 'video' && /\.(mp4|webm)$/i.test(f)) knopf('Upscale', () => sendeChat({ text: 'Upscale this video', erzwinge: { art: 'upscale', quelle: f } }));
    knopf('Show in folder', () => window.api.studioZeigen(f));
    box.appendChild(fuss);
  }
  return box;
}

// von Cowork auf dem PC gespeicherte Datei(en): Name, Ort, Oeffnen / Im Ordner zeigen
const ANSEHBAR = /\.(html?|txt|md|json|csv|xml|svg|css|png|jpe?g|webp|gif|log|ini|ya?ml)$/i;
const dateiIkon = () => { const i = elem('span', 'datei-icon svg'); i.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>'; return i; };
function chatDateiElem(n) {
  const d = n.datei;
  const box = elem('div', 'n-datei');
  if (n.laeuft && d.frage) {
    // Permissions "Ask first": Cowork fragt, bevor es eine Datei anlegt oder aendert
    const z = elem('div', 'datei-zeile datei-frage');
    const info = elem('div', 'datei-info');
    info.append(elem('b', null, d.bearbeite ? `Change ${d.bearbeite}?` : 'Create a file?'), elem('small', null, `Cowork wants to ${d.bearbeite ? 'change a file' : 'save a new file'} in ${d.ordner}`));
    z.append(dateiIkon(), info);
    const knopf = (text, ja, klasse) => { const b = elem('button', klasse || null, text); b.addEventListener('click', () => window.api.chatErlaubnis({ id: chat.laeuft, ja })); z.appendChild(b); };
    knopf('Don\'t allow', false);
    knopf('Allow', true, 'haupt');
    box.appendChild(z);
    return box;
  }
  if (n.laeuft) {
    const st = elem('div', 'n-status');
    const stift = elem('span', 'stift');
    stift.innerHTML = '<svg viewBox="0 0 24 24"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/><path d="m15 5 3 3"/></svg>';
    st.append(stift, elem('span', null, (d.status || 'Writing the file…') + (d.ordner ? ' → ' + d.ordner : '')));
    box.appendChild(st);
    return box;
  }
  for (const f of d.dateien || []) {
    const z = elem('div', 'datei-zeile');
    const info = elem('div', 'datei-info');
    info.append(elem('b', null, f.name), elem('small', null, `${d.geaendert ? 'Updated' : 'Saved'} in ${d.ordner} · ${f.groesse < 1024 ? f.groesse + ' B' : Math.round(f.groesse / 1024) + ' KB'}`));
    z.append(dateiIkon(), info);
    const knopf = (text, tun) => { const b = elem('button', null, text); b.addEventListener('click', tun); z.appendChild(b); };
    if (ANSEHBAR.test(f.pfad)) knopf('Open', () => window.api.dateiOeffnen(f.pfad));
    knopf('Show in folder', () => window.api.dateiZeigen(f.pfad));
    box.appendChild(z);
  }
  return box;
}
// zuletzt erstellte Datei: "mach den Vogel schneller" aendert dann genau die
function letzteDatei() {
  const v = verlauf();
  let antworten = 0;
  for (let i = v.length - 1; i >= 0 && antworten < 4; i--) {
    const n = v[i];
    if (n.role !== 'assistant' || n.lokal) continue;
    antworten++;
    if (n.datei && n.datei.dateien && n.datei.dateien.length) return (n.datei.dateien.find((f) => /\.html?$/i.test(f.pfad)) || n.datei.dateien[0]).pfad;
  }
  return null;
}

// Bild anhaengen (zum Hochskalieren oder Animieren): 📎 oder in den Chat ziehen
function zeichneAnhang() {
  const box = $('#chat-anhang');
  box.innerHTML = '';
  box.classList.toggle('versteckt', !chat.anhang || !mitMedien());
  if (!chat.anhang) return;
  const i = elem('img');
  i.src = dateiUrl(chat.anhang);
  const x = elem('button', null, '✕');
  x.title = 'Remove';
  x.addEventListener('click', () => { chat.anhang = null; zeichneAnhang(); });
  box.append(i, x);
}
async function anhangWaehlen() {
  const p = await window.api.studioWaehle('bild');
  if (p) { chat.anhang = p; zeichneAnhang(); $('#chat-text').focus(); }
}
$('#chat').addEventListener('dragover', (e) => { if (mitMedien()) e.preventDefault(); });
$('#chat').addEventListener('drop', (e) => {
  if (!mitMedien()) return;
  e.preventDefault();
  const d = e.dataTransfer.files[0];
  const p = d && window.api.pfadVon(d);
  if (!p || !/\.(png|jpe?g|webp)$/i.test(p)) { hinweis('Please drop an image'); return; }
  window.api.studioFreigeben(p);
  chat.anhang = p;
  zeichneAnhang();
  $('#chat-text').focus();
});

// letztes Bild/Video/Ton im Chat, damit "mach es rot" oder "animiere das" wissen, was gemeint ist
function letztesMedium() {
  const v = verlauf();
  for (let i = v.length - 1; i >= 0; i--) {
    const n = v[i];
    if (n.role === 'user' && n.anhang) return { art: 'image', bild: n.anhang, prompt: '' };
    if (n.medien && n.medien.dateien && n.medien.dateien.length) {
      const f = n.medien.dateien[0];
      return { art: n.medien.art, prompt: n.medien.prompt || '', bild: /\.(png|jpe?g|webp)$/i.test(f) ? f : null, video: /\.(mp4|webm)$/i.test(f) ? f : null };
    }
    if (n.role === 'assistant' && !n.fehler) return null; // dazwischen normal gechattet
  }
  return null;
}
// Auto: ging es eben um ein Bild (angehaengt oder vom Sehen-Modell angeschaut)? Dann bleiben Folgefragen dort
function bildImGespraech(v) {
  const a = [...v].reverse().find((n) => n.role === 'assistant');
  const u = [...v].reverse().find((n) => n.role === 'user');
  if (a && a.rolle === 'sehen' && a.bild) return a.bild;
  if (u && u.anhang && !(a && a.medien)) return u.anhang; // Bild angehaengt, Antwort ging schief oder war Text
  return null;
}
// was das Modell vom Verlauf sieht: erzeugte Medien als kurze Notiz
const fuerModell = (n) => ({
  role: n.role,
  content: n.medien && n.medien.dateien
    ? `[Created ${n.medien.art === 'voice' ? 'a voice recording of the text' : n.medien.art === 'upscale' ? 'a 4× upscale' : 'an ' + n.medien.art + ' with the prompt'}: ${n.medien.prompt || ''}]`
    : n.datei && n.datei.dateien
      ? `[${n.datei.geaendert ? 'Updated' : 'Saved'} ${n.datei.dateien.map((f) => f.name).join(', ')} in ${n.datei.ordner} on the user's computer] ${n.content || ''}`
      : n.content + (n.anhang ? ' [attached an image]' : ''),
});

function zeichneKnopf() {
  const b = $('#chat-los');
  b.innerHTML = svgIkon(chat.laeuft ? 'stopp' : 'pfeil');
  b.title = chat.laeuft ? 'Stop' : 'Send (Enter)';
  b.setAttribute('aria-label', chat.laeuft ? 'Stop' : 'Send');
  b.classList.toggle('stopp', !!chat.laeuft);
}

// ---------------- Befehle (/clear, /think, /image …) ----------------
const BEFEHLE = [
  { n: 'help', info: 'show all commands' },
  { n: 'clear', info: 'start a new chat', alias: ['new'] },
  { n: 'stop', info: 'stop the current answer', alias: ['pause'] },
  { n: 'retry', info: 'ask your last message again' },
  { n: 'copy', info: 'copy the last answer' },
  { n: 'export', info: 'copy the whole chat as text' },
  { n: 'think', arg: 'question', info: 'answer with the reasoning model' },
  { n: 'code', arg: 'question', info: 'answer with the coder model' },
  { n: 'fast', arg: 'question', info: 'answer with the fast model' },
  { n: 'thinking', arg: 'on | off', info: 'always use the reasoning model' },
  { n: 'agents', arg: '[1-4] task', info: 'split a task between subagents that work on it at the same time', alias: ['subagents'] },
  { n: 'image', arg: 'description', info: 'create an image in the Studio' },
  { n: 'video', arg: 'description', info: 'create a video in the Studio' },
  { n: 'voice', arg: 'text', info: 'read a text aloud' },
  { n: 'upscale', info: 'upscale the attached or last image / video' },
  { n: 'file', arg: 'what', info: 'create a file on your PC (Desktop unless you name a folder)' },
  { n: 'goal', arg: 'text | off', info: 'keep every answer focused on a goal' },
  { n: 'model', arg: 'name', info: 'use one model for every message' },
  { n: 'auto', info: 'let Cowork pick the model again' },
  { n: 'models', info: 'open the Cowork model settings' },
];
const befehlFinden = (w) => BEFEHLE.find((b) => b.n === w || (b.alias || []).includes(w));
function lokaleAntwort(text) {
  verlauf().push({ role: 'assistant', content: text, lokal: true });
  speichereChats();
  zeichneChat();
}
function eingabeLeeren() {
  $('#chat-text').value = '';
  passeHoeheAn();
  zeigeBefehle();
}
// true = erledigt (nichts weiter senden)
function befehl(text) {
  const m = /^\/([a-z]+)\s*([\s\S]*)$/i.exec(text.trim());
  const b = m && befehlFinden(m[1].toLowerCase());
  if (!b) { hinweis('Unknown command – type /help'); return true; }
  const rest = m[2].trim();
  const anhang = chat.anhang;
  if ($('#chat-text').value.trim().startsWith('/')) eingabeLeeren(); // Knoepfe (Ask again, Always think) lassen Getipptes stehen
  const senden = (vorgabe) => { chat.anhang = null; zeichneAnhang(); sendeChat({ anhang, ...vorgabe }); };
  const v = verlauf();
  switch (b.n) {
    case 'help':
      lokaleAntwort('**Commands**\n\n' + BEFEHLE.map((x) => `- \`/${x.n}${x.arg ? ' ' + x.arg : ''}\` – ${x.info}`).join('\n'));
      break;
    case 'clear': $('#chat-neu').click(); chat.ziel = ''; speichereChats(); zeichneChat(); break;
    case 'stop': if (chat.laeuft) chatStoppen(); else hinweis('Nothing is running'); break;
    case 'retry': {
      const i = v.map((n) => n.role).lastIndexOf('user');
      if (i < 0 || chat.laeuft) { hinweis(chat.laeuft ? 'Wait for the answer first' : 'Nothing to retry'); break; }
      const alt = v[i];
      v.splice(i);
      sendeChat({ text: alt.content, anhang: alt.anhang || null });
      break;
    }
    case 'copy': {
      const a = [...v].reverse().find((n) => n.role === 'assistant' && n.content && !n.lokal);
      if (a) { window.api.clipWrite(a.content); hinweis('Copied'); } else hinweis('No answer yet');
      break;
    }
    case 'export': {
      const t = v.filter((n) => !n.lokal && n.content).map((n) => (n.role === 'user' ? '## You\n\n' : '## EverThink\n\n') + n.content).join('\n\n');
      if (t) { window.api.clipWrite(t); hinweis('Chat copied'); } else hinweis('The chat is empty');
      break;
    }
    case 'think': case 'code': case 'fast': {
      if (!rest) { hinweis(`Type your question after /${b.n}`); break; }
      senden({ text: rest, rolle: { think: 'denker', code: 'coder', fast: 'schnell' }[b.n], ohneStudio: true });
      break;
    }
    case 'agents': {
      const z = /^([1-4])\b\s*([\s\S]*)$/.exec(rest);
      const aufgabe = z ? z[2].trim() : rest;
      if (!aufgabe) { hinweis('Type the task after /agents, e.g. /agents 2 build a snake game'); break; }
      senden({ text: aufgabe, agenten: z ? +z[1] : (cfg.subagenten || {}).anzahl || 2, ohneStudio: true });
      break;
    }
    case 'thinking': {
      chat.immerDenken = rest ? !/^(off|aus|0|no|nein)$/i.test(rest) : !chat.immerDenken;
      if (chat.immerDenken) chat.fest = '';
      speichereChats(); zeichneChat();
      hinweis(chat.immerDenken ? 'Every message now goes to the reasoning model' : 'Cowork picks the model again');
      break;
    }
    case 'image': case 'video': case 'voice': {
      if (!rest) { hinweis(`Describe what you want after /${b.n}`); break; }
      senden({ text: rest, erzwinge: { art: b.n } });
      break;
    }
    case 'file':
      if (!rest) { hinweis('Say what the file should contain after /file, e.g. /file a jump game as HTML'); break; }
      senden({ text: rest, datei: true });
      break;
    case 'upscale': senden({ text: rest || 'Upscale this', erzwinge: { art: 'upscale', quelle: anhang || undefined } }); break;
    case 'goal':
      if (!rest) { lokaleAntwort(chat.ziel ? 'Current goal: **' + esc(chat.ziel) + '** – type `/goal off` to clear it.' : 'No goal set. Type e.g. `/goal learn Python basics` – every answer then stays focused on it.'); break; }
      chat.ziel = /^(off|aus|clear|none)$/i.test(rest) ? '' : rest.slice(0, 300);
      speichereChats(); zeichneChat();
      hinweis(chat.ziel ? 'Goal set' : 'Goal cleared');
      break;
    case 'model': {
      const id = rest && genanntesModell('use ' + rest);
      if (!id) { hinweis(rest ? 'No model called “' + rest + '” – see /models' : 'Type a model name after /model'); break; }
      setzeChatModell(id);
      break;
    }
    case 'auto': chat.fest = ''; chat.rolle = ''; speichereChats(); zeichneChat(); zeichneLeiste(); hinweis('Cowork picks the model again'); break;
    case 'models': oeffneBib('cowork'); break;
  }
  return true;
}

// Vorschlaege beim Tippen von "/"
let befehlWahl = 0;
function befehlTreffer() {
  const t = $('#chat-text').value;
  const m = chat.modus === 'auto' && /^\/([a-z]*)$/i.exec(t);
  if (!m) return [];
  const w = m[1].toLowerCase();
  return BEFEHLE.filter((b) => b.n.startsWith(w) || (b.alias || []).some((a) => a.startsWith(w)));
}
function zeigeBefehle() {
  const box = $('#chat-befehle');
  const l = befehlTreffer();
  box.classList.toggle('versteckt', !l.length);
  box.innerHTML = '';
  befehlWahl = Math.min(befehlWahl, Math.max(0, l.length - 1));
  l.forEach((b, i) => {
    const z = elem('button', i === befehlWahl ? 'an' : null);
    z.append(elem('b', null, '/' + b.n), elem('i', null, b.arg || ''), elem('span', null, b.info));
    z.addEventListener('mousedown', (e) => { e.preventDefault(); nimmBefehl(b); });
    box.appendChild(z);
  });
}
function nimmBefehl(b) {
  const t = $('#chat-text');
  if (b.arg) { t.value = '/' + b.n + ' '; zeigeBefehle(); t.focus(); return; }
  t.value = '/' + b.n;
  sendeChat();
}

// ---------------- Senden ----------------
// "frag gemma: …", "ask kat-coder …", "mit qwen3-vl …": ein genanntes Modell nur fuer diese Nachricht
function genanntesModell(text) {
  const modelle = alleModelle().filter((m) => !/^(abo|chatgpt),/.test(m.id));
  const re = /\b(?:frag|fragt|ask|mit|with|use|using|nimm|benutze?|via|per)\s+(?:(?:dem|den|das|die|the)\s+)?([a-z][\w.:\/-]{2,})/gi;
  for (const t of String(text).matchAll(re)) {
    const w = t[1].toLowerCase().replace(/[.:]+$/, '');
    // normale Woerter sind keine Modellnamen ("erklaer das mit Code", "mit dem Bild")
    if (w.length < 3 || /^(code|coder|coding|bild|image|images|video|voice|text|python|java|javascript|chat|auto|fast|model|modell|this|that|thinking|reasoning|vision|ki|ai)$/.test(w)) continue;
    const treffer = modelle.filter((m) => {
      const n = (m.id.split('/').pop() + ' ' + modellAnzeige(m.id)).toLowerCase();
      return n.split(/[\s:/]+/).some((teil) => teil.startsWith(w));
    });
    if (treffer.length) return (treffer.find((m) => m.id === cfg.chatModel || m.id === chat.autoModell) || treffer[0]).id;
  }
  return '';
}
function chatStoppen() {
  if (chat.orbitLauf) chat.orbitLauf.abbruch = true;
  if (chat.laeuft) window.api.chatStopp(chat.laeuft);
}
function sendeChat(vorgabe) {
  if (chat.laeuft) { if (!vorgabe) chatStoppen(); return; }
  const text = vorgabe ? vorgabe.text : $('#chat-text').value.trim();
  if (!text) { if (chat.anhang) hinweis('Say what to do with the image, e.g. “upscale it” or “animate it”'); return; }
  // fest gewaehlt (Leiste) oder in der Nachricht genannt ("frag gemma: …") -> dieses Modell, sonst Auto
  if (!vorgabe && chat.modus === 'auto' && /^\/[a-z]/i.test(text) && befehl(text)) return;
  const fest = chat.modus === 'auto' ? chat.fest || (vorgabe && vorgabe.modell) || genanntesModell(text) : '';
  const istAuto = chat.modus === 'auto' && !fest;
  const model = fest || chatModell();
  if (!model && !istAuto) { $('#chat-modell').textContent = 'Choose a model first'; return; }
  const v = verlauf();
  const mitStudio = mitMedien() && !(vorgabe && vorgabe.ohneStudio);
  const vorher = mitStudio ? letztesMedium() : null;
  const anhang = vorgabe ? vorgabe.anhang || null : mitStudio ? chat.anhang : null;
  // Auto: welches Modell hat zuletzt geantwortet (Folgefragen bleiben beim Coder / Denker / beim Bild)
  const voriges = istAuto ? [...v].reverse().find((n) => n.role === 'assistant' && !n.fehler && !n.lokal) : null;
  // Orbit-Runde: Rueckmeldung des Pruefers geht unsichtbar an das Modell, die neue Antwort ersetzt die alte
  const ersetzt = vorgabe && vorgabe.ersetzt;
  if (ersetzt) v.pop(); // orbitWeiter hat geprueft, dass dies noch die letzte Antwort ist
  else v.push({ role: 'user', content: text, anhang });
  const antwort = { role: 'assistant', content: '', denken: '', laeuft: true, modell: istAuto ? '' : model, frage: text.slice(0, 120) };
  if (vorgabe && vorgabe.orbit) { antwort.orbit = vorgabe.orbit; antwort.orbitText = `Orbit · round ${vorgabe.orbit.runde} – improving the answer…`; }
  else if (chat.orbit && !vorgabe) {
    // Orbit gilt fuer genau diese Aufgabe und schaltet sich danach selbst aus
    antwort.orbit = { frage: text, runde: 1, verlauf: [], best: -1, flach: 0 };
    chat.orbit = false; chat.orbitLauf = antwort.orbit; antwort.orbit.kurz = 'Orbit';
  }
  v.push(antwort);
  if (!vorgabe) {
    $('#chat-text').value = '';
    chat.anhang = null;
    passeHoeheAn();
  }
  const id = 'c' + ++chat.nr;
  chat.laeuft = id;
  chat.antwort = antwort;
  neueEingabe.add('chat');
  // Nur die letzte Fassung und eine einzige Kritik mitsenden. Alte Entwuerfe vervielfachen sonst den Kontext.
  const nachrichten = v.filter((n) => n !== antwort && !n.fehler && !n.lokal && !n.versteckt).map(fuerModell);
  if (ersetzt) nachrichten.push(fuerModell(ersetzt), { role: 'user', content: text });
  window.api.chat({
    id, model, system: [(!fest && MODI[chat.modus].system) || cfg.chatSystem || '', chat.ziel ? `The user's goal for this conversation: ${chat.ziel}\nKeep your answers focused on this goal.` : ''].filter(Boolean).join('\n\n'),
    nachrichten, orbitRunde: antwort.orbit?.runde || 0,
    medien: mitStudio, anhang, letztesMedium: vorher, erzwinge: vorgabe && vorgabe.erzwinge,
    letzteDatei: letzteDatei(), datei: !!(vorgabe && vorgabe.datei), ordner: chat.ordner || undefined, zugriff: zugriffVon().z, aufwand: chat.aufwand, gehirn: true,
    agenten: (vorgabe && vorgabe.agenten) || 0,
    auto: istAuto, vorigeRolle: voriges && voriges.rolle, rolle: (vorgabe && vorgabe.rolle) || chat.rolle || undefined, bildFrage: istAuto ? bildImGespraech(v.slice(0, -2)) : null,
  });
  zeichneChat();
}

// Orbit in Cowork: Antwort pruefen lassen, bei Bedarf unsichtbar nachbessern lassen; fertig = nur Frage + beste Antwort bleiben
const ORBIT_CW_RUNDEN = 5;
async function orbitWeiter(a) {
  const o = a.orbit;
  const ende = (text) => {
    // Bei Fehler, Abbruch oder schlechterer Runde die beste bewertete Fassung behalten.
    const v = Object.values(chat.verlaeufe).find((liste) => liste.includes(a));
    const auswahl = o.beste || a;
    auswahl.orbitText = text; delete auswahl.orbit;
    if (v) v[v.indexOf(a)] = auswahl;
    if (chat.orbitLauf === o) chat.orbitLauf = null;
    speichereChats(); zeichneChat();
  };
  if (o.abbruch) return ende('Orbit stopped');
  if (a.fehler || !String(a.content || '').trim()) return ende('Orbit paused: the answer failed – ' + String(a.fehler || 'empty answer').slice(0, 80));
  const aktuell = () => !o.abbruch && chat.orbitLauf === o && verlauf().at(-1) === a;
  if (!aktuell()) return ende('Orbit stopped');
  if (o.vorher === a.content.trim()) return ende('Orbit · answer unchanged');
  const id = 'orbit-c' + ++chat.nr;
  chat.laeuft = id;
  o.kurz = 'Orbit · checking'; a.orbitText = 'Orbit · a separate reviewer is checking this answer…'; zeichneChat();
  const u = await window.api.orbitChat({ id, frage: o.frage, antwort: a.content, runde: o.runde, verlauf: o.verlauf }).catch((e) => ({ fehler: String(e && e.message || e) }));
  if (chat.laeuft === id) chat.laeuft = null;
  if (!aktuell()) return ende('Orbit stopped');
  if (!u || u.fehler) return ende('Orbit stopped: ' + ((u && u.fehler) || 'no reviewer'));
  o.verlauf.push({ runde: o.runde, score: u.score, problems: u.problems });
  if (u.score > o.best || (u.done && u.score >= 8 && u.score === o.best)) {
    const { orbit, orbitText, ...fassung } = a;
    o.beste = fassung; o.best = u.score; o.flach = 0;
  } else o.flach++;
  const nach = o.runde === 1 ? 'after 1 round' : `after ${o.runde} rounds`;
  if ((u.done && u.score >= 8) || u.score >= 9) return ende(`Orbit · ${u.score}/10 ${nach}`);
  if (o.flach >= 2) return ende(`Orbit · no more progress (${o.best}/10 ${nach})`);
  if (o.runde >= ORBIT_CW_RUNDEN) return ende(`Orbit · round limit (${o.best}/10)`);
  o.runde++;
  o.kurz = `Orbit · round ${o.runde}`;
  a.orbitText = `Orbit · round ${o.runde}: reviewer gave ${u.score}/10 – improving…`;
  o.vorher = a.content.trim();
  const text = `A separate reviewer checked your answer – ${u.score}/10.`
    + (u.problems.length ? '\nProblems:\n' + u.problems.map((x) => '- ' + x).join('\n') : '')
    + (u.next ? '\nNext: ' + u.next : '')
    + '\n\nWrite your complete improved answer now. It replaces your previous answer, so give the full answer, not only the changes, and do not mention the reviewer.';
  sendeChat({ text, orbit: o, ersetzt: a, modell: a.modell || undefined, ohneStudio: true });
  if (!chat.laeuft) ende('Orbit stopped: no model available');
}

window.api.onChat((p) => {
  if (p.id !== chat.laeuft || !chat.antwort) return;
  const a = chat.antwort;
  if (p.text != null) a.content = p.text;
  if (p.denken != null) a.denken = p.denken;
  if (p.medien) a.medien = { ...(a.medien || {}), ...p.medien };
  if ('datei' in p) a.datei = p.datei ? { ...(a.datei || {}), ...p.datei } : null;
  if (p.rolle) a.rolle = p.rolle;
  if (p.bild) a.bild = p.bild;
  if (p.notizen) a.notizen = p.notizen;
  if (p.agenten) a.agenten = p.agenten;
  if (p.phase) a.phase = p.phase;
  if (p.leiter) a.leiter = p.leiter;
  if (p.modell) { a.modell = p.modell; chat.autoModell = p.modell; zeichneLeiste(); }
  if (p.fertig) {
    a.laeuft = false;
    if (p.fehler && !(p.fehler === 'stopped' && a.content)) a.fehler = p.fehler === 'stopped' ? 'Stopped.' : p.fehler;
    if (p.fehler === 'stopped' && a.orbit) a.orbit.abbruch = true; // Nutzer hat gestoppt: Orbit schickt nichts mehr nach
    chat.laeuft = null;
    chat.antwort = null;
    speichereChats();
    zeichneChat();
    if (a.orbit) orbitWeiter(a);
    return;
  }
  // waehrend des Streamens nur die letzte Nachricht ersetzen
  const box = $('#chat-verlauf');
  const unten = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  if (box.lastElementChild) box.replaceChild(nachrichtElem(a), box.lastElementChild);
  if (unten) box.scrollTop = box.scrollHeight;
});

// Fortschritt des Studio-Auftrags in die laufende Chat-Antwort
window.api.onStudio((p) => {
  const a = chat.antwort;
  if (!a || !a.medien || !a.medien.vorgang || p.vorgang !== a.medien.vorgang || p.fertig) return;
  if (p.prozent != null) a.medien.prozent = p.prozent;
  if (p.text) a.medien.status = p.text;
  const box = $('#chat-verlauf');
  if (ansicht === 'chat' && box.lastElementChild) box.replaceChild(nachrichtElem(a), box.lastElementChild);
});

function passeHoeheAn() {
  const t = $('#chat-text');
  t.style.height = 'auto';
  t.style.height = Math.min(220, t.scrollHeight) + 'px';
}
$('#chat-text').addEventListener('input', () => { passeHoeheAn(); befehlWahl = 0; zeigeBefehle(); });
$('#chat-text').addEventListener('blur', () => $('#chat-befehle').classList.add('versteckt'));
$('#chat-text').addEventListener('keydown', (e) => {
  const l = befehlTreffer();
  if (l.length && !$('#chat-befehle').classList.contains('versteckt')) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); befehlWahl = (befehlWahl + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length; zeigeBefehle(); return; }
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); nimmBefehl(l[befehlWahl] || l[0]); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('#chat-befehle').classList.add('versteckt'); return; }
  }
  if (e.key === 'Escape' && chat.orbitLauf) { e.preventDefault(); e.stopPropagation(); chatStoppen(); return; }
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendeChat(); }
});
$('#chat-los').addEventListener('click', () => sendeChat());
$('#chat-neu').addEventListener('click', () => {
  if (chat.laeuft) chatStoppen();
  chat.verlaeufe[chat.modus] = [];
  chat.anhang = null;
  speichereChats();
  zeichneChat();
  $('#chat-text').focus();
});

// ---------------- Konten (Tab im Modellfenster) ----------------
const KONTEN = [
  { id: 'anthropic', name: 'Anthropic API', wo: 'Claude Code, OpenCode, Chat', link: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', name: 'OpenAI API', wo: 'Codex, OpenCode, Chat', link: 'https://platform.openai.com/api-keys' },
  { id: 'openrouter', name: 'OpenRouter', wo: 'OpenCode, Qwen Code, Chat – hundreds of models with one key', link: 'https://openrouter.ai/keys' },
  { id: 'gemini', name: 'Google Gemini', wo: 'OpenCode, Qwen Code, Chat', link: 'https://aistudio.google.com/apikey' },
  { id: 'deepseek', name: 'DeepSeek', wo: 'OpenCode, Qwen Code, Chat', link: 'https://platform.deepseek.com/api_keys' },
  { id: 'groq', name: 'Groq', wo: 'OpenCode, Qwen Code, Chat – very fast', link: 'https://console.groq.com/keys' },
  { id: 'mistral', name: 'Mistral', wo: 'OpenCode, Qwen Code, Chat', link: 'https://console.mistral.ai/api-keys' },
  { id: 'xai', name: 'xAI (Grok)', wo: 'OpenCode, Qwen Code, Chat', link: 'https://console.x.ai' },
  { id: 'higgsfield', name: 'Higgsfield', wo: 'Studio → Video: cloud video models (Seedance, Wan 3.0). Paste the whole key (id:secret)', link: 'https://open.higgsfield.ai/api-keys' },
  { id: 'huggingface', name: 'Hugging Face', wo: 'Downloads of gated models (optional)', link: 'https://huggingface.co/settings/tokens' },
];

// Cloud-Kette: Gratis-Cloud-Modelle der Reihe nach – erreicht einer sein Limit, geht dieselbe Anfrage
// (mit dem ganzen Gespraech) an den naechsten. Im Modell-Menue heisst sie „Cloud chain“.
const KETTE_MODI = [['aus', 'Off'], ['cloud-lokal', 'Cloud → local'], ['nur-cloud', 'Only cloud']];
let ketteStand = null; // zuletzt geholter Zustand (das kleine Feld im Modell-Menue zeichnet sofort damit)
let kettePaid = false; // kostenpflichtige Anbieter aufgeklappt
let ketteSchluessel = ''; // Anbieter, bei dem gerade das Schluessel-Feld offen ist
async function ketteSetzen(patch, text) {
  Object.assign(cfg, await window.api.setConfig({ kette: patch }));
  liste = await window.api.models().catch(() => liste);
  if (text) hinweis(text);
  if (bibOffen() && !$('#bib-konten').classList.contains('versteckt')) zeichneKonten();
  if (!$('#modelle').classList.contains('versteckt')) zeichneKetteMini(true);
}
const bezahltAktiv = (k) => !!k?.anbieter?.some((a) => !a.gratis && a.an);
const ketteModusText = (m) => m === 'aus' ? 'Cloud chain off' : 'Cloud chain on – pick “Cloud chain” as the model';
// kurzer Status eines Anbieters: [Text, Klasse, Tooltip]
function ketteStatusVon(a) {
  if (a.sperre) {
    const rest = Math.max(1, Math.round((a.sperre.bis - Date.now()) / 60000));
    return ['⏸ ' + (rest < 60 ? rest + ' min' : Math.round(rest / 60) + ' h'), 'pause', a.sperre.grund];
  }
  if (!a.schluessel) return ['no key', '', a.gratis ? 'Free with an account – add a key' : 'Paid – needs a key'];
  if (!a.an) return ['off', '', 'Switched off'];
  if (!a.modelle.length) return ['no model', 'pause', 'No fitting model found for this key'];
  return ['ready', 'an', 'Uses ' + a.modelle.map((m) => m.replace(/:free$/, '')).join(', ')];
}
// Off / Cloud → local / Only cloud als drei Knoepfe nebeneinander
function ketteModusKnoepfe(modus) {
  const w = elem('div', 'kette-modi');
  for (const [v, n] of KETTE_MODI) {
    const b = elem('button', v === modus ? 'an' : '', n);
    b.dataset.modus = v;
    b.addEventListener('click', (e) => { e.stopPropagation(); if (v !== modus) ketteSetzen({ modus: v, letzterModus: v === 'aus' ? modus : v }, ketteModusText(v)); });
    w.appendChild(b);
  }
  return w;
}
async function zeichneKette(box) {
  const k = await window.api.ketteStatus().catch(() => null);
  if (!k) return;
  ketteStand = k;
  const an = k.modus !== 'aus';
  { const g = elem('div', 'cw-abschnitt', 'Cloud chain'); g.append(elem('small', null, bezahltAktiv(k) ? 'Includes paid providers' : 'Free only')); box.appendChild(g); }
  const kopf = elem('div', 'kette-kopf');
  const t = elem('div', 'k-text');
  const ik = elem('div', 'cw-ikon');
  ik.innerHTML = '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
  const u = elem('small', null, 'Each provider tried receives the conversation.');
  u.title = 'When one provider hits its limit, the next one gets the same request with the whole conversation. Pick “Cloud chain” as the model in any tab.';
  t.append(elem('b', null, 'Provider fallback'), u);
  kopf.append(ik, t, ketteModusKnoepfe(k.modus));
  box.appendChild(kopf);
  if (!an) return;
  const liste2 = elem('div', 'kette-liste');
  const ids = k.anbieter.map((a) => a.id);
  const bezahltAn = k.anbieter.some((a) => !a.gratis && a.an);
  const sichtbar = k.anbieter.filter((a) => a.gratis || a.an || kettePaid || bezahltAn);
  sichtbar.forEach((a, i) => {
    const z = elem('div', 'kette-zeile' + (a.an ? '' : ' aus'));
    z.dataset.anbieter = a.id;
    const schalter = elem('label', 'schalter klein');
    const h = elem('input');
    h.type = 'checkbox';
    h.checked = a.an;
    h.title = a.an ? 'Leave out of the chain' : 'Use in the chain';
    h.addEventListener('change', () => ketteSetzen({ an: { [a.id]: h.checked } }, a.name + (h.checked ? ' is in the cloud chain' : ' left out of the cloud chain')));
    schalter.append(h, elem('span'));
    const name = elem('div', 'k-name');
    name.append(elem('b', null, `${i + 1}. ${a.name}`), elem('small', null, a.gratis ? 'free' : 'paid'));
    const [st, kl, tip] = ketteStatusVon(a);
    const status = elem('span', 'k-pille ' + kl, st);
    status.title = tip;
    const modelle = elem('small', 'k-modelle', a.schluessel && a.modelle.length ? a.modelle.map((m) => m.replace(/:free$/, '').replace(/^[^/]+\//, '')).join(' · ') : '');
    modelle.title = a.modelle.join('\n');
    const aktion = elem('div', 'k-aktion');
    if (!a.schluessel) {
      const b = elem('button', 'm-knopf k-schluessel', 'Add key');
      b.addEventListener('click', () => { ketteSchluessel = ketteSchluessel === a.id ? '' : a.id; zeichneKonten(); });
      aktion.appendChild(b);
    }
    const hoch = elem('button', 'm-knopf k-pfeil', '↑');
    const runter = elem('button', 'm-knopf k-pfeil', '↓');
    hoch.title = 'Earlier in the chain';
    runter.title = 'Later in the chain';
    hoch.disabled = i === 0;
    runter.disabled = i === sichtbar.length - 1;
    // mit dem sichtbaren Nachbarn tauschen (zugeklappte bezahlte Anbieter bleiben, wo sie sind)
    const tausche = (j) => { const r = [...ids]; const x = r.indexOf(a.id), y = r.indexOf(sichtbar[j].id); [r[x], r[y]] = [r[y], r[x]]; ketteSetzen({ reihenfolge: r }); };
    hoch.addEventListener('click', () => tausche(i - 1));
    runter.addEventListener('click', () => tausche(i + 1));
    aktion.append(hoch, runter);
    z.append(schalter, name, modelle, status, aktion);
    liste2.appendChild(z);
    // Schluessel direkt hier eintragen – nicht erst unten bei den API-Keys suchen
    if (ketteSchluessel === a.id && !a.schluessel) {
      const f = elem('div', 'kette-key');
      const eingabe = elem('input');
      eingabe.type = 'password';
      eingabe.placeholder = 'Paste your ' + a.name + ' key…';
      eingabe.spellcheck = false;
      const speichern = elem('button', 'm-knopf', 'Save');
      const fertig = async () => {
        if (!eingabe.value.trim()) return;
        try { await window.api.kontoSetzen(a.id, eingabe.value.trim()); hinweis(a.name + ' key saved'); liste = await window.api.models(); ketteSchluessel = ''; } catch (e) { hinweis(fehlerText(e)); }
        zeichneKonten();
      };
      speichern.addEventListener('click', fertig);
      eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter') fertig(); });
      const l = elem('button', 'k-link', 'Get a key ↗');
      l.addEventListener('click', () => window.api.link(a.link));
      f.append(eingabe, speichern, l);
      liste2.appendChild(f);
      setTimeout(() => eingabe.focus(), 0);
    }
  });
  if (!bezahltAn) {
    const n = k.anbieter.filter((a) => !a.gratis).map((a) => a.name.replace(/ API$/, ''));
    const b = elem('button', 'kette-mehr', kettePaid ? '− Hide paid providers' : '+ Paid providers (' + n.join(', ') + ')');
    b.addEventListener('click', () => { kettePaid = !kettePaid; zeichneKonten(); });
    liste2.appendChild(b);
  }
  if (k.modus === 'cloud-lokal') {
    const z = elem('div', 'kette-zeile kette-lokal');
    const name = elem('div', 'k-name');
    name.append(elem('b', null, 'Then local'), elem('small', null, 'when every cloud provider is at its limit'));
    const sel = elem('select');
    const lokal = liste ? [...liste.ollama.models, ...liste.lmstudio.models] : [];
    for (const [v, n] of [['', 'Auto (your current local model)'], ...lokal.map((m) => [m.id, m.name])]) { const o = elem('option', null, n); o.value = v; sel.appendChild(o); }
    sel.value = lokal.some((m) => m.id === k.lokal) ? k.lokal : '';
    sel.addEventListener('change', () => ketteSetzen({ lokal: sel.value }, 'Cloud chain ends with ' + (sel.value ? sel.value.replace(/^[a-z]+,/, '') : 'your current local model')));
    z.append(elem('span', 'k-lokal-punkt', '⌂'), name, sel);
    liste2.appendChild(z);
  }
  box.appendChild(liste2);
  box.appendChild(elem('div', 'm-fuss kette-hinweis', 'Free tiers may store what you send and use it for training – no passwords or private data. Claude Code only uses OpenRouter and Anthropic in the chain.'));
}

// Oben im Modell-Menue: die Cloud-Kette als eine Zeile wie ein Modell (Klick = benutzen),
// rechts klein die Art (Off / Cloud → local / Only cloud), ⚙ fuer Reihenfolge und Schluessel
async function zeichneKetteMini(neuHolen) {
  const box = $('#m-kette');
  if (!box) return;
  const zeichne = (k) => {
    box.innerHTML = '';
    const modus = (k && k.modus) || (cfg.kette && cfg.kette.modus) || 'aus';
    const drin = modus !== 'aus' && aktuellesModell() === 'kette,auto';
    const z = elem('div', 'mk-zeile' + (drin ? ' aktuell' : '') + (modus === 'aus' ? ' aus' : ''));
    z.title = 'Each provider tried receives the conversation.';
    const text = elem('div', 'mk-text');
    text.appendChild(elem('b', null, bezahltAktiv(k) ? 'Cloud chain · Paid' : 'Cloud chain'));
    const reihe = elem('div', 'mk-reihe');
    const dabei = k ? k.anbieter.filter((a) => a.an) : [];
    if (modus === 'aus') reihe.appendChild(elem('span', 'mk-leise', 'Off · Click to enable'));
    else {
      for (const a of dabei) {
        const [st, kl, tip] = ketteStatusVon(a);
        const c2 = elem('span', 'mk-anbieter ' + kl, a.name.replace(/^Google /, '').replace(/ API$/, '').replace(/ \(Grok\)$/, ''));
        c2.title = a.name + ': ' + st + ' – ' + tip;
        reihe.appendChild(c2);
      }
      if (modus === 'cloud-lokal') reihe.appendChild(elem('span', 'mk-anbieter an', 'local'));
      if (!k) reihe.appendChild(elem('span', 'mk-leise', 'checking…'));
      else if (!dabei.some((a) => a.schluessel)) reihe.appendChild(elem('span', 'mk-leise', 'no keys yet'));
    }
    text.appendChild(reihe);
    const zahn = elem('button', 'mk-mehr', '⚙');
    zahn.title = 'Cloud chain settings – order, keys, local model';
    zahn.addEventListener('click', (e) => { e.stopPropagation(); schliesseMenues(); oeffneBib('konten'); });
    z.append(elem('span', 'mk-ikon', '☁'), text, zahn); // Art (Cloud → local / Only cloud) stellt man in Settings → Accounts ein
    z.addEventListener('click', async () => {
      if (drin) return;
      if (modus === 'aus') {
        const ziel = cfg.kette?.letzterModus === 'nur-cloud' ? 'nur-cloud' : 'cloud-lokal';
        await ketteSetzen({ modus: ziel }, ketteModusText(ziel));
      }
      waehleModell('kette,auto');
    });
    box.appendChild(z);
  };
  zeichne(ketteStand);
  if (neuHolen || !ketteStand) {
    const k = await window.api.ketteStatus().catch(() => null);
    if (k) { ketteStand = k; if (!$('#modelle').classList.contains('versteckt')) zeichne(k); }
  }
}

// Settings → Accounts im Cowork-Look: Abos und API-Schluessel als ruhige Listen. Das Feld fuer den Schluessel
// klappt erst auf, wenn man „Add key“ / „Change“ drueckt – vorher nur Name, wofuer, Stand.
let kontoOffen = '';
async function zeichneKonten() {
  const box = $('#konten-liste');
  const st = await window.api.konten().catch(() => ({}));
  box.innerHTML = '';
  box.classList.add('konten-seite');
  box.appendChild(seitenKopf('Accounts', 'Your logins and API keys – keys stay encrypted on this PC.'));
  await zeichneKette(box);
  const liste = (titel, info) => {
    const k = elem('div', 'cw-abschnitt', titel);
    if (info) k.append(elem('small', null, info));
    box.append(k);
    return box.appendChild(elem('div', 'cw-liste konten-karte'));
  };
  const zeile = (l, buchstabe, name, unter, ...rechts) => {
    const z = elem('div', 'cw-zeile konto');
    const i = elem('div', 'cw-ikon k-buchstabe', buchstabe);
    const t = elem('div', 'cw-kopf k-text');
    t.append(elem('b', null, name), elem('small', null, unter));
    z.append(i, t, ...rechts.filter(Boolean));
    l.appendChild(z);
    return z;
  };
  const abosL = liste('Subscriptions', 'your own login');
  const abos = [
    { id: 'abo', name: 'Claude subscription', wo: 'Claude Code · Pro / Max', b: 'C', tool: 'claude', model: 'abo,sonnet', an: st.abo && st.abo.angemeldet },
    { id: 'chatgpt', name: 'ChatGPT account', wo: 'Codex · Plus / Pro', b: 'G', tool: 'codex', model: 'chatgpt,standard', an: st.chatgpt && st.chatgpt.angemeldet },
  ];
  for (const a of abos) {
    const s = elem('i', 'cw-marke k-status' + (a.an ? ' empf an' : ''), a.an ? 'Connected' : 'Not logged in');
    const b = elem('button', 'kreis text an', a.an ? 'Open ' + WERKZEUG_NAME[a.tool] : 'Log in');
    b.title = a.an ? 'Start ' + WERKZEUG_NAME[a.tool] + ' with this account' : WERKZEUG_NAME[a.tool] + ' will ask you to log in';
    b.addEventListener('click', () => {
      schliesseBib();
      zeigeTerminal();
      starteSitzung({ tool: a.tool, model: a.model });
      if (!a.an) hinweis(`${WERKZEUG_NAME[a.tool]} will ask you to log in`);
    });
    zeile(abosL, a.b, a.name, a.wo, s, b);
  }
  const keysL = liste('API keys', 'pay per use');
  for (const k of KONTEN) {
    const info = st[k.id] || {};
    const offen = kontoOffen === k.id;
    const s = info.gesetzt ? elem('i', 'cw-marke empf k-status an', '••••' + info.ende) : elem('i', 'k-status versteckt');
    const auf = elem('button', 'kreis text an', offen ? 'Cancel' : info.gesetzt ? 'Change' : 'Add key');
    auf.addEventListener('click', () => { kontoOffen = offen ? '' : k.id; zeichneKonten(); });
    const z = zeile(keysL, k.name.replace(/^x/, 'X')[0].toUpperCase(), k.name, k.wo, s, auf);
    z.dataset.konto = k.id;
    if (!offen) continue;
    // aufgeklappt: Feld + Speichern (+ Entfernen) + wo es den Schluessel gibt
    const eingabe = elem('input');
    eingabe.type = 'password';
    eingabe.placeholder = info.gesetzt ? 'Paste a new key' : 'Paste your ' + k.name + ' key';
    eingabe.spellcheck = false;
    const speichern = elem('button', 'kreis text an', 'Save');
    const fertig = async (wert) => {
      try {
        await window.api.kontoSetzen(k.id, wert);
        hinweis(wert ? k.name + ' key saved' : k.name + ' key removed');
        liste = await window.api.models();
      } catch (e) { hinweis(fehlerText(e)); }
      kontoOffen = '';
      zeichneKonten();
    };
    speichern.addEventListener('click', () => { if (eingabe.value.trim()) fertig(eingabe.value); });
    eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter' && eingabe.value.trim()) fertig(eingabe.value); if (e.key === 'Escape') { kontoOffen = ''; zeichneKonten(); } });
    const aktion = elem('div', 'cw-zeile k-aktion');
    aktion.append(eingabe, speichern);
    if (info.gesetzt) {
      const weg = elem('button', 'kreis text an', 'Remove');
      weg.addEventListener('click', () => {
        if (!weg.classList.contains('sicher')) { weg.classList.add('sicher'); weg.textContent = 'Yes, remove'; return; }
        fertig('');
      });
      aktion.appendChild(weg);
    }
    const l = elem('button', 'kreis text an k-hol', 'Get a key');
    l.title = k.link;
    l.addEventListener('click', () => window.api.link(k.link));
    aktion.appendChild(l);
    z.after(aktion);
    setTimeout(() => eingabe.focus(), 0);
  }
  box.appendChild(elem('p', 'konten-fuss', 'Keys are only sent to their provider. Subscriptions stay inside the official tools – EverThink never reads your login.'));
}
