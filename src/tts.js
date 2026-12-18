'use strict';
/**
 * Munshi's spoken voice. With OPENAI_API_KEY set, replies are voiced by
 * OpenAI's speech model, which reads all seven languages. Without it, the
 * browser's own voice reads them (see speak() in public/js/shop.js).
 */
const crypto = require('crypto');

const cache = new Map();
const CACHE_SIZE = 60;

function config() {
  const key = (process.env.OPENAI_API_KEY || '').trim();
  if (!key) return null;
  return {
    key,
    model: (process.env.OPENAI_TTS_MODEL || '').trim() || 'gpt-4o-mini-tts',
    voice: (process.env.OPENAI_TTS_VOICE || '').trim() || 'coral',
  };
}

function available() {
  return !!config();
}

async function speech(text, langName) {
  const cfg = config();
  if (!cfg) throw Object.assign(new Error('Spoken replies need OPENAI_API_KEY in .env.'), { status: 404 });

  const id = crypto.createHash('sha256').update([cfg.model, cfg.voice, langName, text].join('\n')).digest('hex');
  if (cache.has(id)) return cache.get(id);

  const body = { model: cfg.model, voice: cfg.voice, input: text, response_format: 'mp3' };
  if (!cfg.model.startsWith('tts-1')) {
    body.instructions = `Speak in ${langName} with a natural Indian accent, like a warm, respectful shop accountant talking to a shopkeeper. Read ₹ amounts as rupees. Calm and clear, not too fast.`;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      let msg = detail;
      try {
        msg = JSON.parse(detail).error.message;
      } catch {}
      throw Object.assign(new Error(`Speech failed (${res.status}): ${String(msg).slice(0, 200)}`), { status: 502 });
    }
    const audio = Buffer.from(await res.arrayBuffer());
    cache.set(id, audio);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
    return audio;
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error('Speech took longer than 20 seconds.'), { status: 504 });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { available, speech };
