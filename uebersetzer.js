// Anthropic <-> OpenAI: Claude Code spricht nur das Anthropic-Format (/v1/messages). Damit die Cloud-Kette auch Anbieter
// nehmen kann, die nur OpenAI-Chat verstehen (Groq, Mistral, Gemini, DeepSeek, xAI, OpenAI), uebersetzt Glowline die Anfrage
// nach /v1/chat/completions und den Antwort-Stream zurueck in Anthropic-Ereignisse (Text + Werkzeug-Aufrufe + Zaehler).

// $schema & Co. stoeren manche Anbieter (Gemini, Groq) – nur das Noetige behalten
function schemaPutzen(s) {
  if (Array.isArray(s)) return s.map(schemaPutzen);
  if (!s || typeof s !== 'object') return s;
  const aus = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === '$schema' || k === '$id' || k === '$comment') continue;
    aus[k] = schemaPutzen(v);
  }
  return aus;
}

// Mistral will Werkzeug-IDs mit genau 9 Zeichen (a-z, A-Z, 0-9) – Claude-IDs (toolu_…) darum fest umrechnen, immer gleich
const B62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function neunerId(id) {
  id = String(id || '');
  if (/^[a-zA-Z0-9]{9}$/.test(id)) return id;
  let h = 0xcbf29ce484222325n;
  for (const c of id) h = BigInt.asUintN(64, (h ^ BigInt(c.codePointAt(0))) * 0x100000001b3n);
  let o = '';
  for (let i = 0; i < 9; i++) { o += B62[Number(h % 62n)]; h /= 62n; }
  return o;
}
const textAus = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b && b.type === 'text' ? b.text : '')).filter(Boolean).join('\n') : '');

function anfrage(json, model, backend) {
  const msgs = [], tid = backend === 'mistral' ? neunerId : (x) => x;
  const sys = typeof json.system === 'string' ? json.system : textAus(json.system);
  if (sys) msgs.push({ role: 'system', content: sys });
  for (const m of json.messages || []) {
    if (typeof m.content === 'string') { msgs.push({ role: m.role, content: m.content }); continue; }
    const bl = Array.isArray(m.content) ? m.content : [];
    if (m.role === 'assistant') {
      const text = bl.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const calls = bl.filter((b) => b.type === 'tool_use').map((b) => ({ id: tid(b.id), type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } }));
      const x = { role: 'assistant', content: text || (calls.length ? null : '') };
      if (calls.length) x.tool_calls = calls;
      msgs.push(x);
      continue;
    }
    // user: Werkzeug-Ergebnisse zuerst als eigene "tool"-Nachrichten (muessen direkt auf die Aufrufe folgen), dann Text/Bilder
    for (const b of bl) {
      if (b.type !== 'tool_result') continue;
      let c = typeof b.content === 'string' ? b.content : textAus(b.content);
      if (Array.isArray(b.content) && b.content.some((x) => x && x.type === 'image')) c += (c ? '\n' : '') + '[image omitted]';
      if (b.is_error) c = 'Error: ' + c;
      msgs.push({ role: 'tool', tool_call_id: tid(b.tool_use_id), content: c || '(no output)' });
    }
    const teile = [];
    for (const b of bl) {
      if (b.type === 'text' && b.text) teile.push({ type: 'text', text: b.text });
      else if (b.type === 'image' && b.source) {
        const url = b.source.type === 'base64' ? `data:${b.source.media_type};base64,${b.source.data}` : b.source.url;
        if (url) teile.push({ type: 'image_url', image_url: { url } });
      }
    }
    if (teile.length) msgs.push({ role: 'user', content: teile.every((t) => t.type === 'text') ? teile.map((t) => t.text).join('\n') : teile });
  }
  const aus = { model, messages: msgs, stream: !!json.stream };
  if (json.max_tokens) aus.max_tokens = json.max_tokens;
  if (json.temperature != null) aus.temperature = json.temperature;
  if (json.top_p != null) aus.top_p = json.top_p;
  if (Array.isArray(json.stop_sequences) && json.stop_sequences.length) aus.stop = json.stop_sequences.slice(0, 4);
  const tools = (json.tools || []).filter((t) => t && t.name && t.input_schema)
    .map((t) => ({ type: 'function', function: { name: t.name, description: t.description || '', parameters: schemaPutzen(t.input_schema) } }));
  if (tools.length) {
    aus.tools = tools;
    const tc = json.tool_choice;
    if (tc && tc.type === 'any') aus.tool_choice = 'required';
    else if (tc && tc.type === 'tool') aus.tool_choice = { type: 'function', function: { name: tc.name } };
    else if (tc && tc.type === 'none') aus.tool_choice = 'none';
  }
  if (aus.stream && backend !== 'mistral') aus.stream_options = { include_usage: true };
  return aus;
}

const STOPP = { stop: 'end_turn', length: 'max_tokens', tool_calls: 'tool_use', function_call: 'tool_use', content_filter: 'end_turn' };
const sse = (typ, d) => `event: ${typ}\ndata: ${JSON.stringify({ type: typ, ...d })}\n\n`;

// Stream-Uebersetzer: rein kommen Bytes im OpenAI-SSE-Format, raus Anthropic-SSE als String
function strom(model) {
  const dec = new TextDecoder();
  let rest = '', gestartet = false, block = null, nr = -1, stopp = null, ein = 0, aus = 0, fertig = false;
  const werkzeuge = new Map(); // OpenAI-Index -> unser Block-Index
  const start = () => (gestartet ? '' : (gestartet = true, sse('message_start', { message: { id: 'msg_gl_' + Date.now().toString(36), type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } } })));
  const zu = () => { if (!block) return ''; const s = sse('content_block_stop', { index: block.i }); block = null; return s; };
  const ende = () => {
    if (fertig) return '';
    fertig = true;
    return start() + zu() + sse('message_delta', { delta: { stop_reason: stopp || 'end_turn', stop_sequence: null }, usage: { input_tokens: ein, output_tokens: aus } }) + sse('message_stop', {});
  };
  function stueck(d) {
    let o = start();
    if (d.usage) { ein = d.usage.prompt_tokens || ein; aus = d.usage.completion_tokens || aus; }
    const c = Array.isArray(d.choices) && d.choices[0];
    if (!c) return o;
    const dl = c.delta || c.message || {};
    if (typeof dl.content === 'string' && dl.content) {
      if (!block || block.art !== 'text') { o += zu(); block = { art: 'text', i: ++nr }; o += sse('content_block_start', { index: block.i, content_block: { type: 'text', text: '' } }); }
      o += sse('content_block_delta', { index: block.i, delta: { type: 'text_delta', text: dl.content } });
    }
    for (const [k, tc] of (Array.isArray(dl.tool_calls) ? dl.tool_calls : []).entries()) {
      const idx = Number.isInteger(tc.index) ? tc.index : k;
      if (!werkzeuge.has(idx) || (tc.id && werkzeuge.get(idx).id && werkzeuge.get(idx).id !== tc.id)) {
        o += zu();
        const id = tc.id || 'toolu_gl_' + Date.now().toString(36) + idx;
        block = { art: 'tool', i: ++nr, idx };
        werkzeuge.set(idx, { i: block.i, id });
        o += sse('content_block_start', { index: block.i, content_block: { type: 'tool_use', id, name: (tc.function && tc.function.name) || '', input: {} } });
      } else if (!block || block.art !== 'tool' || block.idx !== idx) {
        o += zu(); block = { art: 'tool', i: werkzeuge.get(idx).i, idx }; // Stuecke abwechselnd: selten, dann einfach weiter
      }
      const a = tc.function && tc.function.arguments;
      if (a) o += sse('content_block_delta', { index: block.i, delta: { type: 'input_json_delta', partial_json: typeof a === 'string' ? a : JSON.stringify(a) } });
    }
    if (c.finish_reason) stopp = STOPP[c.finish_reason] || 'end_turn';
    return o;
  }
  return {
    rein(bytes) {
      rest += dec.decode(bytes, { stream: true });
      let o = '', i;
      while ((i = rest.indexOf('\n')) >= 0) {
        const z = rest.slice(0, i).trim();
        rest = rest.slice(i + 1);
        if (!z.startsWith('data:')) continue;
        const roh = z.slice(5).trim();
        if (roh === '[DONE]') { o += ende(); continue; }
        try { o += stueck(JSON.parse(roh)); } catch {}
      }
      return o;
    },
    schluss() { return ende(); },
  };
}

// Antwort ohne Stream: ganze Nachricht umbauen
function antwort(j, model) {
  const c = (j.choices && j.choices[0]) || {}, m = c.message || {};
  const content = [];
  if (m.content) content.push({ type: 'text', text: m.content });
  for (const tc of m.tool_calls || []) {
    let input = {};
    try { input = JSON.parse((tc.function && tc.function.arguments) || '{}'); } catch {}
    content.push({ type: 'tool_use', id: tc.id || 'toolu_gl_' + Math.random().toString(36).slice(2), name: tc.function && tc.function.name, input });
  }
  const u = j.usage || {};
  return { id: 'msg_gl_' + Date.now().toString(36), type: 'message', role: 'assistant', model, content, stop_reason: STOPP[c.finish_reason] || 'end_turn', stop_sequence: null,
    usage: { input_tokens: u.prompt_tokens || 0, output_tokens: u.completion_tokens || 0 } };
}

module.exports = { anfrage, strom, antwort, neunerId };
