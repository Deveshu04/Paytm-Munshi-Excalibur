'use strict';
/**
 * One small adapter for three model providers. Munshi works with whichever
 * key is in .env. With no key it runs in demo mode (see agent.js).
 */

const PROVIDERS = {
  anthropic: { keyVar: 'ANTHROPIC_API_KEY', modelVar: 'ANTHROPIC_MODEL', defaultModel: 'claude-sonnet-5-5', label: 'Anthropic' },
  openai: { keyVar: 'OPENAI_API_KEY', modelVar: 'OPENAI_MODEL', defaultModel: 'gpt-4o-mini', label: 'OpenAI' },
  gemini: { keyVar: 'GEMINI_API_KEY', modelVar: 'GEMINI_MODEL', defaultModel: 'gemini-2.5-flash', label: 'Google Gemini' },
};

function config() {
  const forced = (process.env.LLM_PROVIDER || '').trim().toLowerCase();
  let name = null;
  if (forced && PROVIDERS[forced] && process.env[PROVIDERS[forced].keyVar]) name = forced;
  if (!name) name = Object.keys(PROVIDERS).find((p) => (process.env[PROVIDERS[p].keyVar] || '').trim());
  if (!name) return { mode: 'demo', provider: null, model: null, label: 'Demo mode' };
  const p = PROVIDERS[name];
  return {
    mode: 'live',
    provider: name,
    model: (process.env[p.modelVar] || '').trim() || p.defaultModel,
    label: p.label,
    key: process.env[p.keyVar].trim(),
  };
}

async function post(url, headers, body, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      const msg = data?.error?.message || data?.error?.status || data?.raw || `HTTP ${res.status}`;
      const err = new Error(`${res.status}: ${String(msg).slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('The model took longer than 30 seconds to answer.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * complete({ system, messages: [{role:'user'|'assistant', content}], json, maxTokens })
 * Returns the model's text.
 */
async function complete({ system, messages, json = false, maxTokens = 700 }) {
  const cfg = config();
  if (cfg.mode !== 'live') throw new Error('No API key configured.');

  if (cfg.provider === 'anthropic') {
    const data = await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01' },
      { model: cfg.model, max_tokens: maxTokens, system, messages }
    );
    return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  }

  if (cfg.provider === 'openai') {
    const body = {
      model: cfg.model,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, ...messages],
    };
    if (json) body.response_format = { type: 'json_object' };
    const data = await post('https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${cfg.key}` }, body);
    return data.choices?.[0]?.message?.content || '';
  }

  if (cfg.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: maxTokens, ...(json ? { responseMimeType: 'application/json' } : {}) },
    };
    const data = await post(url, { 'x-goog-api-key': cfg.key }, body);
    return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  }

  throw new Error(`Unknown provider ${cfg.provider}`);
}

function publicStatus() {
  const { key, ...rest } = config();
  return rest;
}

module.exports = { complete, config, publicStatus };
