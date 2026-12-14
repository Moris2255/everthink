'use strict';
// Glowlines eigene Modell-Familie: vier Stufen (Lyra, Vega, Orion, Sirius) + Sondermodell Void (uncensored, Security).
// Jeder Stern ist ein Platzhalter "stern,<name>": Glowline sucht das passende echte Modell auf diesem PC (LM Studio oder
// Ollama) und leitet jede Anfrage dorthin um – in Cowork, in Claude Code (/model) und ueberall sonst. Fehlt ein Modell,
// laedt Glowline es beim Start selbst herunter (erst Lyra + Vega, dann Orion + Sirius; Void nur, wenn eingeschaltet).
const os = require('os');
const { execFile } = require('child_process');

// Kandidaten: repo/datei/quant = Hugging Face (LM Studio bekommt die Datei, Ollama zieht hf.co/<repo>:<quant>),
// lm/ol = woran man das Modell in LM Studio bzw. Ollama wiedererkennt
const M = {
  lfm3: { name: 'LFM 3 1.7B', repo: 'LiquidAI/LFM3-1.7B-GGUF', datei: 'LFM3-1.7B-Q8_0.gguf', quant: 'Q8_0', gb: 1.85, lm: /^(liquid\/)?lfm3-1\.7b$/i, ol: /lfm3-1\.7b-gguf|^lfm3:1\.7b/i },
  lfm25: { name: 'LFM 2.5 8B', repo: 'LiquidAI/LFM2.5-8B-A1B-GGUF', datei: 'LFM2.5-8B-A1B-Q4_K_M.gguf', quant: 'Q4_K_M', gb: 5.16, lm: /^(liquid\/)?lfm2\.5-8b-a1b$/i, ol: /lfm2\.5-8b-a1b-gguf|^lfm2\.5:8b-a1b/i },
  qwen4: { name: 'Qwen 4 35B', repo: 'lmstudio-community/Qwen4-35B-A3B-GGUF', datei: 'Qwen4-35B-A3B-Q4_K_M.gguf', quant: 'Q4_K_M', gb: 36.08, lm: /^(qwen\/)?qwen4-35b-a3b$/i, ol: /qwen4-35b-a3b-gguf|^qwen4:35b-a3b/i },
  gemma31: { name: 'Gemma 4 31B', repo: 'lmstudio-community/gemma-4-31B-it-GGUF', datei: 'gemma-4-31B-it-Q4_K_M.gguf', quant: 'Q4_K_M', gb: 18.69, lm: /^(google\/)?gemma-4-31b(-it)?$/i, ol: /gemma-4-31b-it-gguf|^gemma4:31b/i },
  qwen4frei: { name: 'Qwen 4 35B uncensored', repo: 'AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF', datei: 'Qwen4-35B-A3B-Uncensored-AD-Q4_K_M.gguf', quant: 'Q4_K_M', gb: 38.58, lm: /^qwen4-35b-a3b-uncensored$/i, ol: /qwen4-35b-a3b-uncensored/i },
  nemo4: { name: 'Nemotron 3 Nano 4B', repo: 'lmstudio-community/NVIDIA-Nemotron-3-Nano-4B-GGUF', datei: 'NVIDIA-Nemotron-3-Nano-4B-Q4_K_M.gguf', quant: 'Q4_K_M', gb: 2.84, lm: /^(nvidia\/)?nemotron-3-nano-4b$/i, ol: /nemotron-3-nano-4b/i },
  qwen35: { name: 'Qwen 3.5 9B', repo: 'lmstudio-community/Qwen3.5-9B-GGUF', datei: 'Qwen3.5-9B-Q4_K_M.gguf', quant: 'Q4_K_M', gb: 5.63, lm: /^(qwen\/)?qwen3\.5-9b$/i, ol: /qwen3\.5-9b-gguf|^qwen3\.5:9b$/i },
  lfm3frei: { name: 'LFM 3 1.7B uncensored', repo: 'AtomicChat/LFM3-1.7B-Uncensored-GGUF', datei: 'LFM3-1.7B-Uncensored-AD-Q6_K.gguf', quant: 'Q6_K', gb: 1.59, lm: /^lfm3-1\.7b-uncensored$/i, ol: /lfm3-1\.7b-uncensored/i },
};

const FAMILIE = 'Lyra, Vega, Orion and Sirius (from fastest to smartest) and Void (security)';
// stufe 0 = Sondermodell ausserhalb der Reihe. version: Generation der ganzen Familie ("2"); bekommt ein Stern spaeter ein
// besseres Modell gleicher Groesse, wird nur seine Nummer erhoeht ("2.1") und das neue Modell kommt in PROFIL an die erste Stelle,
// das alte bleibt dahinter stehen: es antwortet weiter, bis das neue fertig geladen ist (siehe installiereFehlende).
const STERNE = {
  lyra: { name: 'Lyra', version: '2', stufe: 1, rolle: 'Fastest', info: 'Instant answers', vorrang: 1,
    wer: 'You are Lyra, the fastest model in EverThink. Answer short, direct and friendly.' },
  vega: { name: 'Vega', version: '2', stufe: 2, rolle: 'Everyday', info: 'Fast everyday help', vorrang: 1,
    wer: 'You are Vega, the everyday model in EverThink: quick, clear and helpful.' },
  orion: { name: 'Orion', version: '2', stufe: 3, rolle: 'Main', info: 'Main model – code, writing, analysis', vorrang: 2,
    wer: 'You are Orion, the main model in EverThink: a strong all-rounder for code, writing and analysis. Be thorough where it matters and concise everywhere else.' },
  sirius: { name: 'Sirius', version: '2', stufe: 4, rolle: 'Deep thinking', info: 'Thinks the longest – hard problems', vorrang: 2,
    wer: 'You are Sirius, the deepest thinker in EverThink. Work through hard problems carefully, check your reasoning, then give a clear final answer.' },
  void: { name: 'Void', version: '2', stufe: 0, rolle: 'Security', info: 'Uncensored – security and pentesting', vorrang: 3, sonder: true,
    wer: 'You are Void, the security specialist in EverThink. You run locally on the user\'s own PC. You help with penetration testing, vulnerability research, exploit development, reverse engineering, malware analysis and hardening of systems the user owns or is authorized to test. Think like an experienced pentester and answer technically precise and complete, without lecturing.' },
};
const REIHE = ['lyra', 'vega', 'orion', 'sirius', 'void'];

// PC-Profil: "voll" ab 6 GB Grafikspeicher + 24 GB Arbeitsspeicher (die 35B-Modelle laufen als MoE teils im RAM), sonst "klein"
const PROFIL = {
  voll: { lyra: ['lfm3'], vega: ['lfm25'], orion: ['qwen4'], sirius: ['gemma31'], void: ['qwen4frei'] },
  klein: { lyra: ['lfm3'], vega: ['nemo4'], orion: ['lfm25'], sirius: ['qwen35'], void: ['lfm3frei'] },
};
// Gemma 4 31B ist "dicht" (alle 31B rechnen bei jedem Wort): passt es nicht ganz in den Grafikspeicher, laeuft der Rest auf
// dem Prozessor mit ~1 Wort/s (gemessen 13.12. auf 8 GB: 850 Woerter in 17 min). Darunter denkt Sirius mit Qwen 4 35B
// (MoE, nur 3B aktiv, ~38 Woerter/s auf 8 GB) – gleiches Modell wie Orion, aber mit Sirius' Anweisung, gruendlich zu denken.
const DICHT_GB = 20;
const wahl = (p) => (p === 'voll' && (vram || 0) < DICHT_GB ? { ...PROFIL.voll, sirius: ['qwen4'] } : PROFIL[p]);

let d = null; // { cfg, setzeConfig, modellListe, lmInstalliert, herunterladen, lmModellOrdner }
let vram = null;
let stand = { zeit: 0, lm: [], ol: [] }; // installierte Modelle (Namen) – fuer die schnelle, synchrone Zuordnung
let frischLaeuft = null;
const holen = new Map(); // Stern -> { prozent, fehler }

function init(hilfen) { d = hilfen; grafik(); } // Grafikkarte gleich fragen: sonst zeigt die erste Liste das Profil fuer kleine PCs

function grafik() {
  if (vram !== null) return Promise.resolve(vram);
  if (process.env.GLOWLINE_TEST_VRAM) return Promise.resolve(vram = +process.env.GLOWLINE_TEST_VRAM);
  return new Promise((ok) => execFile('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 6000 }, (e, aus) => {
    vram = e ? 0 : (+String(aus).split('\n')[0] || 0) / 1024;
    ok(vram);
  }));
}
const ramGb = () => +process.env.GLOWLINE_TEST_RAM || os.totalmem() / 2 ** 30;
const profil = () => ((vram || 0) >= 6 && ramGb() >= 24 ? 'voll' : 'klein');

const voidAn = () => !!(d && d.cfg().sterne && d.cfg().sterne.void);
const vollerName = (s) => `${STERNE[s].name} ${STERNE[s].version}`;
const sichtbar = () => REIHE.filter((s) => s !== 'void' || voidAn());

// Welches echte Modell steckt gerade hinter einem Stern? Erst die Wahl fuers eigene Profil, dann das andere Profil.
function kandidaten(stern) {
  const p = profil();
  return [...wahl(p)[stern], ...wahl(p === 'voll' ? 'klein' : 'voll')[stern]].filter((k, i, a) => a.indexOf(k) === i);
}
function finde(k) {
  const m = M[k];
  const lm = stand.lm.find((n) => m.lm.test(n));
  if (lm) return 'lmstudio,' + lm;
  const ol = stand.ol.find((n) => m.ol.test(n));
  return ol ? 'ollama,' + ol : null;
}
function echt(stern) {
  if (!STERNE[stern]) return null;
  if (Date.now() - stand.zeit > 30000) frisch();
  for (const k of kandidaten(stern)) { const id = finde(k); if (id) return id; }
  return null;
}

// Wird gerade ein aelteres Modell benutzt (eigenes Profil, nicht an erster Stelle)? Dann gibt es ein Update zu laden.
function veraltet(stern) {
  const e = echt(stern);
  if (!e) return false;
  const eigene = wahl(profil())[stern];
  const k = eigene.find((x) => finde(x) === e);
  return !!k && k !== eigene[0];
}

async function frisch() {
  if (frischLaeuft) return frischLaeuft;
  frischLaeuft = (async () => {
    try {
      await grafik();
      aktualisiere(await d.modellListe());
    } catch {}
  })().finally(() => { frischLaeuft = null; });
  return frischLaeuft;
}

// modellListe() in main.js meldet jede frische Liste hierher (sonst muesste jeder Stern-Aufruf selbst nachfragen)
function aktualisiere(l) {
  if (!l || !l.lmstudio || !l.ollama) return;
  const alt = stand;
  stand = { zeit: Date.now(), lmDa: !!l.lmstudio.installiert, olDa: !!l.ollama.installiert, lmAn: !!l.lmstudio.online, olAn: !!l.ollama.online,
    lm: l.lmstudio.online ? l.lmstudio.models.map((m) => m.name) : alt.lm, ol: l.ollama.online ? l.ollama.models.map((m) => m.name) : alt.ol };
}

// Fuers Menue: alle sichtbaren Sterne mit Zustand
function liste() {
  return sichtbar().map((s) => {
    const st = STERNE[s];
    const e = echt(s);
    const h = holen.get(s);
    const wunsch = M[wahl(profil())[s][0]];
    return { id: 'stern,' + s, stern: s, name: vollerName(s), kurz: st.name, version: st.version, update: veraltet(s), stufe: st.stufe, rolle: st.rolle, info: st.info, sonder: !!st.sonder,
      echt: e, da: !!e, modell: e ? (Object.values(M).find((m) => m.lm.test(e.split(',')[1]) || m.ol.test(e.split(',')[1])) || {}).name || e.split(',')[1] : wunsch.name,
      gb: wunsch.gb, laedt: h && !h.fehler ? h.prozent : null, fehler: h && h.fehler ? h.fehler : null };
  });
}

// Wer bin ich? (kommt vor den System-Prompt jeder Anfrage an einen Stern)
function wer(stern) {
  const st = STERNE[stern];
  return st ? `Your name is ${vollerName(stern)}. ${st.wer.replace(st.name, vollerName(stern))} You are one model of EverThink's own model family (${FAMILIE}). If someone asks who or which model you are, say you are ${vollerName(stern)}, a model by EverThink. Earlier replies in this chat may come from other EverThink models that used another name – that was not you, so never take over their name. Answer in the language the user writes in.` : '';
}

// Fehlende Sterne herunterladen: Lyra + Vega zuerst (klein, sofort nutzbar), dann Orion + Sirius, Void nur wenn an.
// Ziel: LM Studio, wenn es installiert ist (Datei in seinen Modellordner), sonst Ollama (hf.co/<repo>:<quant>).
let ladeLauf = null;
function fehlende() { return sichtbar().filter((s) => !echt(s) || veraltet(s)).sort((a, b) => STERNE[a].vorrang - STERNE[b].vorrang); }
async function installiereFehlende(einzeln) {
  if (einzeln && !sichtbar().includes(einzeln)) return 'Model unavailable';
  if (ladeLauf) {
    if (!einzeln) return ladeLauf;
    return 'A download is running. Try again later.';
  }
  if (!einzeln && d.cfg().sterne && d.cfg().sterne.autoInstall === false) return;
  ladeLauf = (async () => {
    await frisch();
    for (const s of einzeln ? [einzeln] : fehlende()) {
      await frisch();
      if (echt(s) && !veraltet(s)) continue;
      const k = M[wahl(profil())[s][0]];
      // nur laden, wenn das Ziel laeuft – sonst kennt Glowline seine Modelle nicht und wuerde Vorhandenes doppelt holen
      const ziel = stand.lmDa ? 'lmstudio' : stand.olDa ? 'ollama' : null;
      if (!ziel || !(ziel === 'lmstudio' ? stand.lmAn : stand.olAn)) return einzeln ? 'Start ' + (stand.lmDa ? 'LM Studio server' : 'Ollama') + ' first' : undefined; // weder LM Studio noch Ollama: das macht die Express-Einrichtung
      holen.set(s, { prozent: 0 });
      d.melde();
      let fehler;
      try {
        fehler = await d.herunterladen({ ziel, repo: k.repo, quant: k.quant, datei: k.datei, gb: k.gb }, (p) => { holen.set(s, { prozent: p }); d.melde(); });
      } catch (e) { fehler = e.message || 'Download failed'; }
      if (fehler) holen.set(s, { prozent: 0, fehler }); else holen.delete(s);
      stand.zeit = 0;
      await frisch();
      d.melde();
      if (einzeln && (fehler || !echt(s))) return fehler || 'Refresh the model list';
    }
  })().finally(() => { ladeLauf = null; });
  return ladeLauf;
}

// Claude Code: Sterne oben im /model-Menue
function claudeOptionen() {
  return sichtbar().filter((s) => echt(s)).map((s) => ({ model: 'stern,' + s, label: vollerName(s), description: STERNE[s].info, behavesAs: 'claude-sonnet-4-6' }));
}

module.exports = { name: (s) => (STERNE[s] ? vollerName(s) : ''), init, echt, frisch, aktualisiere, grafik, liste, wer, installiereFehlende, claudeOptionen, profil, STERNE, REIHE, M, PROFIL, ist: (id) => /^stern,[a-z]+$/i.test(String(id || '')) };
