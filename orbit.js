// Orbit: ein Modus pro Agent-Tab. Ist der Agent mit seiner Arbeit fertig, schaut ein GETRENNTER Pruefer (frischer Kontext,
// hat nichts davon geschrieben) auf das Ergebnis: Aufgabe + Bildschirm + geaenderte Dateien. Reicht es noch nicht, bekommt
// der Agent die Kritik als naechste Nachricht und arbeitet weiter – Runde fuer Runde.
// Schluss: Pruefer zufrieden (done + mind. 8/10 oder 9+), zwei Runden ohne echten Fortschritt (Plateau) oder Rundenlimit.
// Danach ist der Modus wieder aus – Orbit ist nie Standard.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const MAX_RUNDEN = 8; // versteckt: so viele Runden hoechstens
const PLATEAU = 2; // so viele Runden ohne bessere Note hintereinander = fertig

const SYSTEM = `You are Orbit, a strict reviewer inside EverThink. Another AI agent works on a task in a loop and you check its result after every round. You did NOT write this work and you do not have to be nice.
Judge the CURRENT result against the task: does it really work, is it complete, is the quality high? Think like a demanding user who will open it – code, design, gameplay, texts, polish, whatever the task is about.
Judge ONLY what the user actually asked for. Never ask for extras the task does not mention: no zip archives, READMEs, directory listings, reports, tests or docs unless the task asks for them. A missing extra is never a problem and never lowers the score.
Compare with the earlier rounds: did it really get better, or did it only change?
Answer with ONLY one JSON object and nothing else:
{"score": <0-10, 10 = nothing meaningful left to improve>, "done": <true if a demanding user would be happy now and more rounds would only polish tiny details>, "problems": ["short concrete problem", "... at most 5"], "next": "concrete instructions for the next round, most important first, at most 120 words"}`;

// Cowork: eine Antwort statt Agent-Arbeit
const SYSTEM_CHAT = `You are Orbit, a strict reviewer inside EverThink. Another AI wrote an answer to the user's message; you check it. You did NOT write it and you do not have to be nice.
Judge the answer ONLY against what the user asked: is it correct, complete, clear and genuinely helpful? Check facts, logic, code and whether it really answers the question. Never ask for extras the user did not want, and do not ask for a longer answer when a short one fits.
Compare with earlier rounds: did it really get better, or did it only change?
Answer with ONLY one JSON object and nothing else:
{"score": <0-10, 10 = nothing meaningful left to improve>, "done": <true if the user would be happy with it now>, "problems": ["short concrete problem", "... at most 5"], "next": "concrete instructions for the rewrite, most important first, at most 100 words"}`;

const TEXT = /\.(html?|css|s[ac]ss|js|mjs|cjs|jsx|ts|tsx|vue|svelte|json|md|txt|py|rs|go|java|kt|cs|cpp|cc|c|h|hpp|lua|gd|rb|php|sh|ps1|bat|toml|ya?ml|xml|svg|sql|ini|cfg)$/i;
const WEG = new Set(['node_modules', '.git', 'dist', 'dist-link', 'build-out', '.venv', 'venv', '__pycache__', '.next', '.cache', 'target', 'bin', 'obj', '.godot']);

// Dateien, die seit "seit" geaendert wurden (neueste zuerst), mit Inhalt – das Ergebnis, das der Pruefer sehen soll
function geaenderteDateien(ordner, seit, { max = 8, proDatei = 6000, gesamt = 24000 } = {}) {
  if (!ordner || !fs.existsSync(ordner)) return [];
  const treffer = [];
  let gesehen = 0;
  const lauf = (dir, tiefe) => {
    if (tiefe > 4 || gesehen > 3000) return;
    let e;
    try { e = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const x of e) {
      if (++gesehen > 3000) return;
      const p = path.join(dir, x.name);
      if (x.isDirectory()) { if (!WEG.has(x.name) && !x.name.startsWith('.')) lauf(p, tiefe + 1); continue; }
      if (!TEXT.test(x.name)) continue;
      try { const s = fs.statSync(p); if (s.mtimeMs >= seit && s.size < 2e6) treffer.push({ p, zeit: s.mtimeMs, groesse: s.size }); } catch {}
    }
  };
  lauf(ordner, 0);
  treffer.sort((a, b) => b.zeit - a.zeit);
  const aus = [];
  let summe = 0;
  for (const t of treffer.slice(0, max)) {
    if (summe >= gesamt) { aus.push({ name: path.relative(ordner, t.p), text: null }); continue; }
    let text = '';
    try { text = fs.readFileSync(t.p, 'utf8'); } catch { continue; }
    const platz = Math.min(proDatei, gesamt - summe);
    if (text.length > platz) text = text.slice(0, Math.floor(platz * 0.7)) + '\n… (' + (text.length - platz) + ' characters cut) …\n' + text.slice(-Math.floor(platz * 0.3));
    summe += text.length;
    aus.push({ name: path.relative(ordner, t.p), text });
  }
  if (treffer.length > max) aus.push({ name: `… and ${treffer.length - max} more changed files`, text: null });
  return aus;
}

function gitStat(ordner) {
  return new Promise((ok) => {
    if (!ordner || !fs.existsSync(path.join(ordner, '.git'))) return ok('');
    execFile('git', ['diff', '--stat', 'HEAD'], { cwd: ordner, windowsHide: true, timeout: 8000, maxBuffer: 1e6 }, (err, out) => ok(err ? '' : String(out).slice(-3000)));
  });
}

// Fuer kleine Cloud-Kontingente Anfang und Ende behalten, statt den ganzen Verlauf erneut zu senden.
function kurz(text, limit) {
  const s = String(text || '');
  if (s.length <= limit) return s;
  const n = Math.floor((limit - 3) / 2);
  return s.slice(0, n) + '\n…\n' + s.slice(-n);
}

// Was der Pruefer zurueckgibt: das erste JSON-Objekt im Text (manche Modelle schreiben doch etwas drumherum)
function leseUrteil(text) {
  const s = String(text || '').replace(/^[\s\S]*<\/think>/, '');
  const m = /\{[\s\S]*\}/.exec(s);
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[0]); } catch {
    try { j = JSON.parse(m[0].replace(/,\s*([}\]])/g, '$1')); } catch { return null; }
  }
  if (!j || !/^(?:[0-9](?:\.\d+)?|10(?:\.0+)?)$/.test(String(j.score).trim()) || !['number', 'string'].includes(typeof j.score)) return null;
  const score = Math.round(Number(j.score));
  const problems = (Array.isArray(j.problems) ? j.problems : []).map((p) => String(p).trim().slice(0, 300)).filter(Boolean).slice(0, 5);
  return { score, done: j.done === true || j.done === 'true', problems, next: String(j.next || '').trim().slice(0, 1200) };
}

// Getippte Eingabe eines Tabs zu Zeilen machen (Enter = Nachricht abgeschickt). Eingefuegter Text kommt als Bracketed Paste.
function eingabeZerlegen(s, d) {
  const fertig = [];
  const roh = String(d).replace(/\x1b\[[IO]/g, '').replace(/\x1b\[<[\d;]+[mM]/g, '');
  for (let i = 0; i < roh.length; i++) {
    if (roh.startsWith('\x1b[200~', i)) { s.paste = true; i += 5; continue; }
    if (roh.startsWith('\x1b[201~', i)) { s.paste = false; i += 5; continue; }
    const c = roh[i];
    if (c === '\x1b') { const m = /^\x1b(\[[\d;?]*[ -\/]*[@-~]|O.|.)/.exec(roh.slice(i)); i += m ? m[0].length - 1 : 0; continue; }
    if (c === '\r' || c === '\n') { if (s.paste) s.puffer += '\n'; else { fertig.push(s.puffer); s.puffer = ''; } continue; }
    if (c === '\x7f' || c === '\b') { s.puffer = s.puffer.slice(0, -1); continue; }
    if (c === '\x15' || c === '\x03') { s.puffer = ''; continue; } // Strg+U / Strg+C
    if (c >= ' ') s.puffer += c;
  }
  if (s.puffer.length > 20000) s.puffer = s.puffer.slice(-20000);
  return fertig;
}

// deps: lesen(tab, n) -> Bildschirmtext, zustellen(tab, text) -> bool, ordner(tab) -> cwd, pruefen({ tab, system, text, signal }) -> { text, modell },
//       melden(staende), test
function erstellen(deps) {
  const RUHE_MS = deps.test ? 700 : 6000; // so lange ruhig, bis "fertig" gilt (Claude Code macht gern kurze Pausen)
  const tabs = new Map();

  const oeffentlich = (o) => ({ an: o.an, phase: o.phase, runde: o.runde, max: MAX_RUNDEN, score: o.score, best: o.best, text: o.text || '', aufgabe: !!o.aufgabe, pruefer: o.prueferName || '' });
  const melde = () => { const z = {}; for (const [tab, o] of tabs) z[tab] = oeffentlich(o); try { deps.melden && deps.melden(z); } catch {} };

  function setzen(tab, an) {
    if (!/^t\d+$/.test(String(tab))) return null;
    const alt = tabs.get(tab);
    if (alt && alt.ac) alt.ac.abort();
    if (!an) {
      if (alt) { alt.an = false; if (alt.phase !== 'fertig') { alt.phase = 'aus'; alt.text = ''; } }
      melde();
      return alt ? oeffentlich(alt) : null;
    }
    const o = { an: true, phase: 'bereit', runde: 0, score: null, best: -1, flach: 0, verlauf: [], aufgabe: '', start: Date.now() - 2000,
      sahArbeit: false, ruhigSeit: 0, eingabe: { puffer: '', paste: false }, selbstBis: 0, letzteEingabe: 0, text: '', prueferName: '' };
    tabs.set(tab, o);
    melde();
    return oeffentlich(o);
  }

  // jede Eingabe in den Tab (main: pty:write). Die erste abgeschickte Nachricht ist die Aufgabe, spaetere ergaenzen sie.
  function eingabe(tab, d) {
    const o = tabs.get(tab);
    if (!o || !o.an || typeof d !== 'string') return;
    // Esc oder Strg+C, waehrend der Agent arbeitet oder Orbit prueft = der Nutzer stoppt die Aufgabe -> Orbit hoert mit auf
    // (Orbit selbst schickt nie ein einzelnes Esc: es fuegt ein (\x1b[200~…) und drueckt Enter)
    if ((d === '\x1b' || d === '\x03') && (o.phase === 'arbeitet' || o.phase === 'prueft')) { gestoppt(o); return; }
    if (Date.now() < o.selbstBis) return; // das hat Orbit selbst geschickt
    const zeilen = eingabeZerlegen(o.eingabe, d);
    // Bei einer neuen Eingabe kein veraltetes Urteil in die laufende Eingabe einfuegen.
    if (o.phase === 'prueft' && (o.eingabe.puffer.trim() || zeilen.some((z) => z.trim()))) {
      gestoppt(o);
      return;
    }
    if (/[^\x1b]/.test(d.replace(/\x1b\[[IO]/g, '').replace(/\x1b\[<[\d;]+[mM]/g, ''))) o.letzteEingabe = Date.now();
    for (const z of zeilen) {
      const t = z.trim();
      if (!t || t.startsWith('/')) continue;
      o.aufgabe = o.aufgabe ? (o.aufgabe + '\n\nThe user added later: ' + t).slice(-8000) : t.slice(0, 8000);
      if (o.phase === 'bereit') { o.phase = 'arbeitet'; o.runde = 1; o.text = ''; melde(); }
    }
  }

  // alle 500 ms aus main: Zustand des Agents (frage | arbeitet | ruhe)
  function takt(tab, z) {
    const o = tabs.get(tab);
    if (!o || !o.an || o.phase === 'prueft') return;
    const j = Date.now();
    if (z.art === 'arbeitet') {
      o.ruhigSeit = 0;
      if (!o.sahArbeit) { o.sahArbeit = true; if (o.phase === 'bereit') { o.phase = 'arbeitet'; o.runde = 1; } melde(); }
      return;
    }
    if (z.art !== 'ruhe' || !o.sahArbeit) { o.ruhigSeit = 0; return; }
    if (!o.ruhigSeit) o.ruhigSeit = j;
    if (j - o.ruhigSeit < RUHE_MS || j - o.letzteEingabe < RUHE_MS || o.eingabe.puffer.trim()) return; // jemand tippt gerade
    pruefe(tab, o).catch(() => {});
  }

  async function pruefe(tab, o) {
    o.phase = 'prueft'; o.sahArbeit = false; o.ruhigSeit = 0; o.text = '';
    const ac = new AbortController();
    o.ac = ac;
    melde();
    try {
      const ordner = deps.ordner(tab);
      // Zum API-Pruefer nur begrenzte Ausschnitte je Quelle, damit die Aufgabe sichtbar bleibt.
      const klein = deps.sparsam?.();
      const [schirm, dateien, stat] = await Promise.all([
        Promise.resolve(deps.lesen(tab, 120)).catch(() => ''),
        Promise.resolve().then(() => geaenderteDateien(ordner, o.start, klein ? { proDatei: 2400, gesamt: 5200 } : {})),
        gitStat(ordner),
      ]);
      if (ac.signal.aborted || tabs.get(tab) !== o || !o.an) return;
      // Agent ist an einem API-Fehler haengengeblieben (Limit, Anfrage zu gross …): keine Runde werten und nichts nachschicken –
      // jede weitere Runde scheitert genauso und kostet nur Pruefer-Anfragen
      if (agentGestoppt(schirm)) { gestoppt(o); return; }
      const fehler = agentFehler(schirm);
      if (fehler) { o.an = false; o.phase = 'fehler'; o.text = 'Orbit paused: ' + fehler; melde(); return; }
      const teile = [
        'TASK (what the user asked for):\n' + (kurz(o.aufgabe, klein ? 2500 : 8000) || '(not captured – work out the task from the screen below)'),
        `ROUND ${o.runde} of at most ${MAX_RUNDEN}.`,
        o.verlauf.length ? 'YOUR EARLIER ROUNDS:\n' + kurz(o.verlauf.map((v) => `round ${v.runde}: ${v.score}/10 – ${v.problems.join('; ') || 'no problems listed'}`).join('\n'), 800) : '',
        'AGENT SCREEN (last lines of its terminal):\n```\n' + String(schirm || '').slice(klein ? -2400 : -9000) + '\n```',
        stat ? 'GIT DIFF STAT:\n```\n' + kurz(stat, klein ? 600 : 3000) + '\n```' : '',
        dateien.length ? 'FILES CHANGED SINCE ORBIT STARTED:\n' + dateien.map((d) => d.text == null ? '### ' + d.name : `### ${d.name}\n\`\`\`\n${d.text}\n\`\`\``).join('\n\n') : 'FILES CHANGED SINCE ORBIT STARTED: none found in the working folder.',
      ].filter(Boolean);
      // Eine einzige Pruefung pro Runde. Bei kaputtem JSON nie den kompletten Auftrag nochmals abrechnen.
      let r = await deps.pruefen({ tab, system: SYSTEM, text: klein ? kurz(teile.join('\n\n'), 12000) : teile.join('\n\n'), signal: ac.signal });
      let u = leseUrteil(r && r.text);
      // lokaler Pruefer kostet nichts: bei kaputtem JSON einmal nachfragen (API-Pruefer nie – das waere der ganze Auftrag doppelt)
      if (!u && !klein && !ac.signal.aborted) {
        const r2 = await deps.pruefen({ tab, system: SYSTEM, text: teile.join('\n\n') + '\n\nAnswer with ONLY the JSON object.', signal: ac.signal });
        u = leseUrteil(r2 && r2.text);
      }
      if (ac.signal.aborted || tabs.get(tab) !== o || !o.an) return;
      if (!u) throw new Error('The reviewer gave no usable verdict');
      o.prueferName = (r && r.modell) || '';
      urteil(tab, o, u);
    } catch (e) {
      if (ac.signal.aborted || tabs.get(tab) !== o) return;
      o.an = false; o.phase = 'fehler'; o.text = 'Orbit stopped: ' + String((e && e.message) || e).slice(0, 160);
      melde();
    } finally { if (o.ac === ac) o.ac = null; }
  }

  function gestoppt(o) {
    if (o.ac) o.ac.abort();
    o.an = false; o.phase = 'fertig'; o.text = 'Orbit stopped – you stopped the task';
    melde();
  }

  function urteil(tab, o, u) {
    o.score = u.score;
    o.verlauf.push({ runde: o.runde, score: u.score, problems: u.problems });
    if (u.score > o.best) { o.best = u.score; o.flach = 0; } else o.flach++;
    const ende = (text) => { o.an = false; o.phase = 'fertig'; o.text = text; melde(); };
    const nach = o.runde === 1 ? 'after 1 round' : `after ${o.runde} rounds`;
    if ((u.done && u.score >= 8) || u.score >= 9) return ende(`Done · ${u.score}/10 ${nach}`);
    if (o.flach >= PLATEAU) return ende(`Done · no more progress (${o.best}/10 ${nach})`);
    if (o.runde >= MAX_RUNDEN) return ende(`Done · round limit (${o.best}/10)`);
    o.runde++;
    const nachricht = `Orbit · round ${o.runde}: a separate reviewer checked your result – ${u.score}/10. Improve it and keep everything that already works.`
      + (u.problems.length ? '\nProblems:\n' + u.problems.map((p) => '- ' + p).join('\n') : '')
      + (u.next ? '\nNext: ' + u.next : '');
    o.phase = 'arbeitet'; o.ruhigSeit = 0; o.sahArbeit = false;
    o.selbstBis = Date.now() + 2500;
    o.eingabe = { puffer: '', paste: false };
    melde();
    Promise.resolve(deps.zustellen(tab, nachricht)).then((ok) => {
      if (ok === false && tabs.get(tab) === o) { o.an = false; o.phase = 'fehler'; o.text = 'Orbit stopped: the agent tab is closed'; melde(); }
    }).catch(() => {});
  }

  function weg(tab) { const o = tabs.get(tab); if (o && o.ac) o.ac.abort(); if (tabs.delete(tab)) melde(); }
  const stand = () => { const z = {}; for (const [tab, o] of tabs) z[tab] = oeffentlich(o); return z; };
  const aktiv = (tab) => !!(tabs.get(tab) || {}).an;
  return { setzen, eingabe, takt, weg, stand, aktiv, _tabs: tabs };
}

// Letzte Zeilen des Agent-Bildschirms: endete sein Zug mit einem API-Fehler? -> kurzer Grund, sonst ''
function agentFehler(schirm) {
  const zeilen = String(schirm || '').split(/\r?\n/).map((z) => z.trim()).filter(Boolean).slice(-14);
  for (let i = zeilen.length - 1; i >= 0; i--) {
    const m = /^(?:[●⏺•]\s*)?(API Error:?.*|Request too large.*|.*(?:EverThink|Glowline) cloud chain.*)$/i.exec(zeilen[i]);
    if (m) {
      const t = m[1];
      if (/too large/i.test(t)) return 'the conversation is too large for the model – run /compact, then switch Orbit on again';
      if (/cloud chain|limit|429|402|subscription/i.test(t)) return 'every model is at its limit right now – switch Orbit on again when one is free';
      return 'the agent hit an error (' + t.replace(/^API Error:?\s*/i, '').slice(0, 80) + ')';
    }
    // eine echte Antwort nach dem Fehler (Agent arbeitet wieder): kein Fehler
    if (/^[●⏺]\s/.test(zeilen[i]) && !/error/i.test(zeilen[i])) return '';
  }
  return '';
}

// Wurde der letzte Zug des Agents vom Nutzer abgebrochen? (Claude Code: "⎿  Interrupted · What should Claude do instead?")
function agentGestoppt(schirm) {
  const zeilen = String(schirm || '').split(/\r?\n/).map((z) => z.trim()).filter(Boolean).slice(-10);
  for (let i = zeilen.length - 1; i >= 0; i--) {
    if (/^(?:⎿\s*)?Interrupted\b|\[Request interrupted by user/i.test(zeilen[i])) return true;
    if (/^[●⏺]\s/.test(zeilen[i])) return false; // danach kam wieder eine Antwort
  }
  return false;
}

module.exports = { kurz, agentGestoppt, erstellen, leseUrteil, eingabeZerlegen, geaenderteDateien, MAX_RUNDEN, SYSTEM, SYSTEM_CHAT, agentFehler };
