// Auto-Update: neue Version auf GitHub finden, Installer laden, Pruefsumme (sha256) checken, still installieren.
// cfg.updates: 'fragen' = Manual (Standard): nur der Update-Knopf erscheint, Klick laedt, danach Klick = Neustart |
// 'auto' = im Hintergrund laden, beim Beenden installieren | 'sofort' = laden und neu starten, sobald nichts laeuft | 'aus'
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const API = 'https://api.github.com/repos/Moris2255/everthink/releases/latest';
let d = null; // { version, ordner, link, cfg, sende, ladeDatei, beenden, test }
let st = { neu: null, notizen: '', geladen: 0, gesamt: 0, laedt: false, bereit: false, fehler: null, geprueft: 0 };
let ac = null, asset = null, datei = null, timer = null;

function init(hilfen) {
  d = hilfen;
  aufraeumen();
  if (d.test) return;
  setTimeout(() => automatisch(), 15000); // nicht gleich beim Start, erst wenn alles laeuft
  timer = setInterval(() => automatisch(), 6 * 3600 * 1000);
  setTimeout(blickSchleife, 20000);
  setTimeout(aufraeumen, 90000); // der Installer vom letzten Update ist direkt nach dem Neustart oft noch gesperrt
}

// Bei "Automatic": alle 15 s ein schneller Blick, ob es eine neue Version gibt (Fenster zu/minimiert: alle 2 min).
// Spart Strom und Netz: nur ein HEAD auf github.com/…/releases/latest – 0 Bytes Inhalt, nur die Weiterleitung auf
// .../tag/vX.Y.Z wird gelesen. Das zaehlt nicht gegen das API-Limit (60/h); die API fragen wir erst, wenn der Tag neu ist.
const SEITE = 'https://github.com/Moris2255/everthink/releases/latest';
let blickTag = null, blickApi = 0;
async function blick() {
  if (modus() === 'aus' || st.laedt || st.bereit) return;
  const r = await fetch(SEITE, { method: 'HEAD', redirect: 'manual', headers: { 'user-agent': 'EverThink' }, signal: AbortSignal.timeout(8000) });
  const m = /\/tag\/(v?\d+\.\d+\.\d+)$/.exec(r.headers.get('location') || '');
  if (!m || m[1] === blickTag) return;
  if (!neuer(m[1], d.version)) { blickTag = m[1]; return; }
  // neuer Tag: einmal die API fragen (Installer schon hochgeladen?). Fehlt er noch, hoechstens alle 2 min nachsehen.
  if (Date.now() - blickApi < 120000) return;
  blickApi = Date.now();
  await automatisch();
  if (st.neu === m[1].replace(/^v/, '')) blickTag = m[1];
}
let blickFehler = 0;
async function blickSchleife() {
  try { await blick(); blickFehler = 0; } catch { blickFehler = Math.min(blickFehler + 1, 6); }
  const sichtbar = !d.sichtbar || d.sichtbar();
  // offline/Fehler: langsamer werden (30 s, 60 s … bis 15 min), sobald es klappt wieder 15 s
  const ms = blickFehler ? Math.min(15000 * 2 ** blickFehler, 900000) : sichtbar || modus() === 'sofort' ? 15000 : 120000;
  setTimeout(blickSchleife, ms);
}

// Nach dem Update: schon installierte (gleich alte oder aeltere) Installer und halbe Downloads loeschen,
// damit nicht dauerhaft ~120 MB im Update-Ordner liegen bleiben. Ein neuerer, fertig geladener Installer bleibt.
function aufraeumen() {
  let weg = 0;
  try {
    for (const f of fs.readdirSync(d.ordner)) {
      const m = /^(?:EverThink|Glowline)-(?:Link-)?Setup-(\d+\.\d+\.\d+)\.exe(\.part)?$/.exec(f);
      if (!m || (!m[2] && neuer(m[1], d.version))) continue;
      try { fs.rmSync(path.join(d.ordner, f), { force: true }); weg++; } catch {}
    }
  } catch {}
  return weg;
}

const stand = () => ({ version: d.version, modus: modus(), ...st });
const melde = () => d.sende('update', stand());
const modus = () => (['auto', 'sofort', 'fragen', 'aus'].includes(d.cfg().updates) ? d.cfg().updates : 'fragen');

// 4.5.10 > 4.5.9
function neuer(a, b) {
  const x = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const y = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

async function automatisch() {
  if (modus() === 'aus') return;
  await pruefen().catch(() => {});
  if (st.neu && ['auto', 'sofort'].includes(modus()) && !st.bereit && !st.laedt) await laden().catch(() => {});
  if (st.bereit && modus() === 'sofort') gleichInstallieren();
}

// 'sofort': fertig geladen → neu starten, sobald kein Agent arbeitet, nichts getippt wird und das Studio frei ist
let wartet = null;
function gleichInstallieren() {
  if (wartet) return;
  const versuch = () => {
    wartet = null;
    if (modus() !== 'sofort' || !st.bereit) return;
    if (d.ruhig && !d.ruhig()) { wartet = setTimeout(versuch, 10000); return; }
    if (installieren(true) && !d.test) d.beenden();
  };
  versuch();
}

// Beide Produktnamen akzeptieren, aber nie App und Link verwechseln.
function passt(name, link) {
  const m = /^(?:EverThink|Glowline)-(Link-)?Setup-\d+\.\d+\.\d+\.exe$/.exec(name);
  return !!m && !!m[1] === !!link;
}

async function pruefen() {
  try {
    return await pruefeVersion();
  } catch (e) {
    st.pruefFehler = String(e.message || e);
    melde();
    throw e;
  }
}
async function pruefeVersion() {
  st.fehler = null;
  const url = (d.test && process.env.GLOWLINE_TEST_UPDATE) ? process.env.GLOWLINE_TEST_UPDATE + '/latest' : API;
  const r = await fetch(url, { headers: { 'user-agent': 'EverThink', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('Could not check for updates (HTTP ' + r.status + ')');
  const j = await r.json();
  const tag = String(j.tag_name || '');
  const kandidaten = (j.assets || []).filter((x) => passt(x.name, d.link));
  const a = kandidaten.find((x) => x.name.startsWith('EverThink-')) || kandidaten[0];
  if (!/^v?\d+\.\d+\.\d+$/.test(tag) || (!a && neuer(tag, d.version))) throw new Error('Invalid release or missing installer');
  st.pruefFehler = null;
  st.geprueft = Date.now();
  if (!neuer(tag, d.version)) { st.neu = null; melde(); return stand(); }
  if (!st.neu || st.neu !== tag.replace(/^v/, '')) { st.bereit = false; st.geladen = 0; }
  st.neu = tag.replace(/^v/, '');
  st.notizen = String(j.body || '').slice(0, 1500);
  st.punkte = punkte(j.body);
  st.gesamt = +a.size || 0;
  asset = a;
  melde();
  return stand();
}

// Was hat sich in DIESER Version geaendert? (Settings → System) – Release Notes der installierten Version von GitHub,
// einmal pro Start geholt. Im Selbsttest ohne Test-Server: feste Beispiel-Notizen statt Internet.
let eigene = null;
const BEISPIEL = ['### Settings has a System page', '- Version, updates and what changed', '### Apps show their speed', '- tokens per second for Lastlook & co.'].join('\n');
async function notizen() {
  if (eigene && eigene.punkte.length) return eigene;
  const v = d.version;
  if (d.test && !process.env.GLOWLINE_TEST_UPDATE) return (eigene = { version: v, punkte: punkte(BEISPIEL), link: '' });
  const url = d.test ? process.env.GLOWLINE_TEST_UPDATE + '/tags/v' + v : API.replace(/\/latest$/, '/tags/v' + v);
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'EverThink', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { version: v, punkte: [], fehler: r.status === 404 ? 'No release notes for this version' : 'Could not load (HTTP ' + r.status + ')' };
    const j = await r.json();
    return (eigene = { version: v, punkte: punkte(j.body), link: String(j.html_url || ''), datum: j.published_at || null });
  } catch { return { version: v, punkte: [], fehler: 'Offline – could not load the release notes' }; }
}

// Release Notes kurz: die Abschnitts-Ueberschriften (ohne "Download"), sonst die ersten Stichpunkte – ohne Markdown
// "What's new" aus den Release Notes: je Abschnitt die Ueberschrift + die ersten Punkte darunter (eingerueckt, beginnen mit "  – ").
// Tests/Download-Abschnitte interessieren beim Update nicht.
function punkte(text) {
  const z = String(text || '').split(/\r?\n/);
  const sauber = (x) => x.replace(/\*\*|`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
  const kurz = (x, n) => (x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : x);
  const teile = [];
  let akt = null;
  for (const roh of z) {
    const x = roh.trim();
    if (/^### /.test(x) || (/^## /.test(x) && !/^## (?:EverThink|Glowline) \d/i.test(x))) {
      const t = sauber(x.replace(/^#+ */, ''));
      akt = /^(tests?|downloads?|testing)$/i.test(t) ? null : { t, p: [] };
      if (akt) teile.push(akt);
    } else if (akt && /^- /.test(roh) && !/:\s*$/.test(roh) && akt.p.length < 3) akt.p.push(kurz(sauber(x.replace(/^- */, '')), 150)); // nur Punkte der obersten Ebene
  }
  if (!teile.length) return z.map((x) => x.trim()).filter((x) => /^[-*] /.test(x)).map((x) => kurz(sauber(x.replace(/^[-*] */, '')), 150)).filter(Boolean).slice(0, 8);
  const aus = [];
  for (const t of teile.slice(0, 8)) { aus.push(t.t); for (const p of t.p) aus.push('  – ' + p); }
  return aus.slice(0, 30);
}

async function laden() {
  if (!asset) await pruefen();
  if (!asset || st.laedt) return stand();
  if (st.bereit && datei && fs.existsSync(datei)) return stand();
  ac = new AbortController();
  st.laedt = true; st.fehler = null; st.geladen = 0;
  d.sende('installer', { id: 'update', geladen: 0, gesamt: st.gesamt, laeuft: true });
  melde();
  const ziel = path.join(d.ordner, asset.name);
  let zuletzt = 0;
  try {
    await d.ladeDatei(asset.browser_download_url, ziel, ac, (g, t) => {
      st.geladen = g; if (t) st.gesamt = t;
      if (Date.now() - zuletzt > 500) { zuletzt = Date.now(); d.sende('installer', { id: 'update', geladen: g, gesamt: st.gesamt, laeuft: true }); melde(); }
    });
    // Pruefsumme von GitHub: kaputter oder veraenderter Download wird nicht installiert
    const soll = /^sha256:([0-9a-f]{64})$/i.exec(String(asset.digest || ''));
    if (soll) {
      const ist = await new Promise((ok, f) => { const h = crypto.createHash('sha256'); fs.createReadStream(ziel).on('data', (x) => h.update(x)).on('end', () => ok(h.digest('hex'))).on('error', f); });
      if (ist !== soll[1].toLowerCase()) { fs.rmSync(ziel, { force: true }); throw new Error('The download was damaged – try again'); }
    }
    datei = ziel;
    st.bereit = true;
    // alte Installer im Update-Ordner wegraeumen
    for (const f of fs.readdirSync(d.ordner)) if (f !== asset.name && /^(?:EverThink|Glowline)-(Link-)?Setup-[\d.]+\.exe(\.part)?$/.test(f)) fs.rmSync(path.join(d.ordner, f), { force: true });
  } catch (e) {
    st.fehler = ac.signal.aborted ? null : String((e && e.message) || e).slice(0, 200);
  }
  st.laedt = false; ac = null;
  d.sende('installer', { id: 'update', geladen: st.geladen, gesamt: st.gesamt, laeuft: false });
  melde();
  return stand();
}

function abbrechen() { if (ac) ac.abort(); }

// still installieren; neustart = Glowline danach wieder oeffnen
function installieren(neustart) {
  if (!st.bereit || !datei || !fs.existsSync(datei)) return false;
  // startet Glowline danach neu: vorher merken, wie das Fenster gerade ist (minimiert, im Infobereich, ...)
  if (neustart && d.vorNeustart) d.vorNeustart();
  if (d.test) { console.log('UPDATE WUERDE INSTALLIEREN', path.basename(datei), neustart ? 'mit Neustart' : 'ohne Neustart'); return true; }
  const args = ['/S', '--updated'];
  if (neustart) args.push('--force-run');
  spawn(datei, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  st.bereit = false;
  return true;
}

// Knopf "Update now": falls noetig laden, dann installieren und neu starten
async function jetzt() {
  if (!st.bereit) await laden();
  if (!st.bereit) return stand();
  if (installieren(true) && !d.test) d.beenden();
  return stand();
}

// beim Beenden: fertig geladenes Update noch schnell still installieren (bei Manual nur, wenn der Nutzer es selbst geladen hat)
function beimBeenden() {
  if (['auto', 'sofort', 'fragen'].includes(modus()) && st.bereit) installieren(false);
}

module.exports = { passt, notizen, init, stand, pruefen, laden, abbrechen, jetzt, beimBeenden, neuer, aufraeumen, punkte, automatisch };
