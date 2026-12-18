// Shared helpers: API calls, formatting, DOM building, toast.

export async function api(path, body) {
  const opts = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
  const res = await fetch('/api' + path, opts);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`The server sent an unexpected reply (HTTP ${res.status}).`);
  }
  if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status}).`);
  return data;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const rupee = (n) => '₹' + inr.format(Math.round(n || 0));

export function shortRupee(n) {
  if (n >= 1e7) return '₹' + (n / 1e7).toFixed(1).replace(/\.0$/, '') + ' cr';
  if (n >= 1e5) return '₹' + (n / 1e5).toFixed(1).replace(/\.0$/, '') + ' lakh';
  return rupee(n);
}

const dShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dLong = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const fmtDate = (iso) => dShort.format(new Date(iso + 'T00:00:00Z'));
export const fmtLongDate = (iso) => dLong.format(new Date(iso + 'T00:00:00Z'));

/** Tiny element builder: el('div', { class: 'x', onclick }, child, 'text') */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

let toastTimer;
export function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

export function riskColour(score) {
  if (score >= 70) return '#0b7a55';
  if (score >= 50) return '#d97706';
  return '#b3261e';
}

export function statusBadges(m) {
  const b = [];
  if (m.graduated) b.push(['Graduated', 'b-navy']);
  if (m.ready) b.push(['Ready to graduate', 'b-info']);
  if (m.overdue) b.push(['Overdue', 'b-risk']);
  else if (m.warnings && m.warnings.length) b.push(['Early warning', 'b-warn']);
  if (m.paused) b.push(['Paused', 'b-warn']);
  if (!b.length) b.push(m.stage === 0 ? ['Coaching', 'b-info'] : ['On track', 'b-ok']);
  return b;
}
