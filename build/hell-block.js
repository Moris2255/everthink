// Baut renderer/hell.css – das helle Erscheinungsbild (Settings → System → Appearance → Light).
// Liest renderer/style.css und renderer/modern.css und schreibt zu JEDER Regel mit einer festen Farbe eine
// Zwillings-Regel unter html.hell, in der die Farbe umgerechnet ist:
//   · Flächen und Grautöne: Helligkeit gespiegelt (Seite #0e0e0e → fast weiß, Text hell → fast schwarz), Farbton bleibt
//   · weiß-durchsichtige Schleier (Hover-Tönungen) → schwarz-durchsichtig
//   · Schatten bleiben dunkel, nur schwächer · schwarze Abdunkel-Flächen bleiben, nur halb so stark
//   · kräftige Farben (Gelb, Grün, Rot …) bleiben, als Schrift/Linie etwas dunkler, damit sie auf Weiß lesbar sind
// Jeder Zwilling ist um genau eine Klasse spezifischer als sein Original – die Reihenfolge untereinander bleibt so
// wie im dunklen Design. Handarbeit danach: build/hell/*.css (wird ans Ende gehängt).
// Aufruf: node build/hell-block.js   (nach build/modern-block.js)
const fs = require('fs');
const path = require('path');
const WURZEL = path.join(__dirname, '..');

function regeln(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const aus = [];
  let i = 0;
  const lies = (bis, rahmen) => {
    while (i < bis) {
      const auf = css.indexOf('{', i);
      if (auf < 0 || auf >= bis) return;
      const kopf = css.slice(i, auf).trim();
      let tiefe = 1, j = auf + 1;
      while (j < css.length && tiefe) { if (css[j] === '{') tiefe++; else if (css[j] === '}') tiefe--; j++; }
      const innen = css.slice(auf + 1, j - 1);
      if (/^@(media|supports)/.test(kopf)) { i = auf + 1; lies(j - 1, kopf); i = j; continue; }
      if (!kopf.startsWith('@')) aus.push({ rahmen, sel: kopf, decl: innen });
      i = j;
    }
  };
  lies(css.length, null);
  return aus;
}
const teile = (s, trenner) => {
  const r = []; let t = 0, start = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '(') t++; else if (c === ')') t--;
    else if (c === trenner && !t) { r.push(s.slice(start, k)); start = k + 1; }
  }
  r.push(s.slice(start));
  return r.map((x) => x.trim()).filter(Boolean);
};

// ---- Farben lesen und schreiben ----
const hex2 = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
function liesFarbe(s) {
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    let a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  return null;
}
const schreibFarbe = ({ r, g, b, a }) => '#' + hex2(r) + hex2(g) + hex2(b) + (a >= 0.999 ? '' : hex2(a * 255));
function zuHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h / 6, s, l };
}
function ausHsl({ h, s, l }) {
  if (!s) return { r: l * 255, g: l * 255, b: l * 255 };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return { r: f(h + 1 / 3) * 255, g: f(h) * 255, b: f(h - 1 / 3) * 255 };
}

// art: 'schrift' (Text, Linien, Ränder), 'flaeche' (Hintergründe, Variablen), 'schatten'
function hell(c, art) {
  const { h, s, l } = zuHsl(c);
  const weiss = l > 0.94 && s < 0.3, schwarz = l < 0.03;
  if (art === 'schatten') {
    if (l < 0.25) return { r: 0, g: 0, b: 0, a: Math.min(c.a, 1) * 0.35 };
    if (weiss) return { r: 0, g: 0, b: 0, a: c.a * 0.8 }; // weißer Lichtring → dunkler Ring
    return c; // farbiges Leuchten bleibt
  }
  if (c.a < 0.999 && weiss) return { r: 0, g: 0, b: 0, a: c.a * 0.9 }; // weiße Schleier → dunkle Schleier
  if (c.a < 0.999 && schwarz) return { r: 0, g: 0, b: 0, a: c.a * 0.5 }; // Abdunkeln bleibt, schwächer
  const neutral = s < 0.25 || l < 0.3 || l > 0.8;
  if (neutral) {
    const nl = Math.max(0, Math.min(1, 1.02 - l));
    return { ...ausHsl({ h, s: nl > 0.85 ? s * 0.6 : s, l: nl }), a: c.a };
  }
  if (art === 'schrift' && l > 0.5) return { ...ausHsl({ h, s, l: Math.max(0.32, l - 0.18) }), a: c.a };
  return c;
}

const FARB = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;
const SCHRIFT_EIG = /^(color|caret-color|fill|stroke|border.*|outline.*|text-decoration.*|column-rule.*|-webkit-text-fill-color|accent-color)$/;
const SCHATTEN_EIG = /^(box-shadow|text-shadow|filter|-webkit-filter)$/;
const FARB_EIG = /^(color|caret-color|fill|stroke|border.*|outline.*|text-decoration.*|column-rule.*|-webkit-text-fill-color|accent-color|background.*|box-shadow|text-shadow|filter|-webkit-filter|scrollbar-color|--.*)$/;
function wandle(name, wert) {
  // Bilder (url(...), data:svg) nicht anfassen – Masken-SVGs sind nur Form, keine Farbe
  if (/url\(/.test(wert)) return null;
  let geaendert = false;
  const art = SCHATTEN_EIG.test(name) ? 'schatten' : SCHRIFT_EIG.test(name) ? 'schrift' : 'flaeche';
  const neu = wert.replace(FARB, (f) => {
    const c = liesFarbe(f);
    if (!c) return f;
    // Schatten mit Farbe in box-shadow: dunkle Schatten schwächer, „Füll-Schatten“ (Regler) wie Fläche
    const a2 = art === 'schatten' && /\b\d{3,}px\b/.test(wert) ? 'flaeche' : art;
    const n = schreibFarbe(hell(c, a2));
    if (n.toLowerCase() !== schreibFarbe(c).toLowerCase()) geaendert = true;
    return n;
  });
  return geaendert ? neu : null;
}

// Selektor-Zwilling: genau eine Klasse spezifischer
function zwilling(sel) {
  if (/html\.modern/.test(sel)) return sel.replace(/html\.modern/g, 'html.modern.hell');
  if (/^:root\b/.test(sel)) return sel.replace(/^:root/, ':root.hell');
  if (/^html\b/.test(sel)) return sel.replace(/^html/, 'html.hell');
  return '.hell ' + sel;
}

let aus = '', n = 0;
for (const datei of ['renderer/style.css', 'renderer/modern.css']) {
  aus += `\n/* ---------- aus ${datei} ---------- */\n`;
  for (const r of regeln(fs.readFileSync(path.join(WURZEL, datei), 'utf8'))) {
    if (/^(from|to|\d+%)/.test(r.sel)) continue;
    if (/ampel/.test(r.sel)) continue; // Fenster-Punkte (rot/gelb/grün mit dunklen Zeichen) bleiben wie sie sind
    // Kräftig farbige Fläche (z. B. gelber Knopf mit dunkler Schrift): die Schrift darauf bleibt wie sie ist
    const bunt = teile(r.decl, ';').some((d) => /^\s*background(-color)?\s*:/i.test(d) && (d.match(FARB) || []).some((f) => {
      const c = liesFarbe(f); if (!c || c.a < 0.6) return false; const { s, l } = zuHsl(c); return s >= 0.25 && l >= 0.3 && l <= 0.8;
    }));
    const neu = [];
    for (const d of teile(r.decl, ';')) {
      const k = d.indexOf(':');
      if (k < 0) continue;
      const name = d.slice(0, k).trim().toLowerCase();
      if (!FARB_EIG.test(name)) continue;
      if (bunt && /^(color|fill|stroke)$/.test(name)) continue;
      let wert = d.slice(k + 1).trim();
      const wichtig = /!important\s*$/.test(wert);
      wert = wert.replace(/\s*!important\s*$/, '');
      const w = wandle(name, wert);
      if (w) neu.push(`${name}: ${w}${wichtig ? ' !important' : ''}`);
    }
    if (!neu.length) continue;
    const regel = `${teile(r.sel, ',').map(zwilling).join(', ')} { ${neu.join('; ')}; }`;
    aus += r.rahmen ? `${r.rahmen} { ${regel} }\n` : regel + '\n';
    n++;
  }
}

const handOrdner = path.join(__dirname, 'hell');
const hand = fs.existsSync(handOrdner) ? fs.readdirSync(handOrdner).filter((d) => d.endsWith('.css')).sort()
  .map((d) => `/* ---------- Handarbeit ${d} ---------- */\n` + fs.readFileSync(path.join(handOrdner, d), 'utf8').trim() + '\n').join('\n') : '';

const kopf = `/* ========== Erscheinungsbild "Light" ==========
   Erzeugt von build/hell-block.js – NICHT von Hand ändern. ${n} Regeln aus style.css + modern.css umgerechnet.
   Handarbeit: build/hell/*.css */
:root.hell { color-scheme: light; }
`;
fs.writeFileSync(path.join(WURZEL, 'renderer/hell.css'), kopf + aus + '\n' + hand);
console.log(`hell.css: ${n} Regeln umgerechnet`);
module.exports = { hell, liesFarbe, schreibFarbe };
