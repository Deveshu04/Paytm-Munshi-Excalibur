// Lender console: the partner lender's view of the starter book, run by Pi agents.
import { api, rupee, shortRupee, fmtDate, el, toast, riskColour, statusBadges } from './util.js';
import { salesChart } from './chart.js';

const $ = (id) => document.getElementById(id);
const STAGES = ['Coaching', 'Starter', 'Builder', 'Ready', 'Graduated'];
let data = null;
let openId = null;
let lastFocus = null;

export function initLender() {
  $('filterSelect').addEventListener('change', renderTable);
  $('drawerClose').addEventListener('click', closeDrawer);
  $('drawerBackdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('drawer').hidden) closeDrawer();
  });
}

export async function refreshLender() {
  data = await api('/portfolio');
  renderKpis();
  renderStages();
  renderTable();
  renderFeed();
  if (openId) openDrawer(openId, { keepFocus: true });
}

function renderKpis() {
  const k = $('kpis');
  k.innerHTML = '';
  const items = [
    ['Merchants in the programme', String(data.inProgramme), `${data.withCredit} with a credit line`],
    ['Starter book outstanding', shortRupee(data.bookOutstanding), `of ${shortRupee(data.bookLimit)} in limits`],
    ['Cycles repaid on time', data.onTimeRate === null ? '—' : `${Math.round(data.onTimeRate * 100)}%`, `${data.closedCycles} cycles closed`],
    ['Early warnings', String(data.earlyWarnings), 'Collect agent is watching'],
    ['Ready for regular loan', String(data.ready), `${data.graduated} graduated so far`],
  ];
  for (const [dt, dd, small] of items) k.append(el('div', {}, el('dt', {}, dt), el('dd', {}, dd, el('small', {}, small))));
}

function renderStages() {
  const bar = $('stagebar');
  bar.innerHTML = '';
  data.stageCounts.forEach((n, i) => {
    if (!n) return;
    bar.append(el('div', { class: `stage-seg stage-${i}`, style: { flexGrow: n }, title: `${STAGES[i]}: ${n}` }, el('b', {}, String(n)), STAGES[i]));
  });
}

function filtered() {
  const f = $('filterSelect').value;
  return data.merchants.filter((m) => {
    if (f === 'attention') return m.overdue || m.warnings.length || m.paused;
    if (f === 'ready') return m.ready;
    if (f === 'credit') return m.outstanding > 0;
    return true;
  });
}

function renderTable() {
  if (!data) return;
  const body = $('mtableBody');
  body.innerHTML = '';
  const rows = filtered();
  if (!rows.length) {
    body.append(el('tr', {}, el('td', { colspan: 6, class: 'empty' }, 'No merchants match this filter.')));
    return;
  }
  for (const m of rows) {
    const tr = el(
      'tr',
      { tabindex: 0, 'aria-label': `Open ${m.shop}`, onclick: () => openDrawer(m.id), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openDrawer(m.id)) },
      el('td', {}, el('div', { class: 'mname' }, m.shop), el('div', { class: 'msub' }, `${m.category}, ${m.city}`)),
      el('td', {}, m.stageName, el('div', { class: 'msub' }, m.limit ? `${rupee(m.limit)} limit` : m.graduated ? 'Regular loan' : 'No line yet')),
      el('td', { class: 'num' }, rupee(m.avgDaily), el('div', { class: 'msub' }, `${m.trend >= 0 ? '+' : ''}${m.trend}% vs prior 2 wks`)),
      el('td', {}, el('div', { class: 'risk' }, el('b', {}, String(m.riskScore)), el('span', { class: 'risk-bar' }, el('span', { style: { width: `${m.riskScore}%`, background: riskColour(m.riskScore) } }))), el('div', { class: 'msub' }, m.riskBand)),
      el('td', { class: 'num' }, rupee(m.outstanding)),
      el('td', {}, el('div', { class: 'badges' }, statusBadges(m).map(([t, c]) => el('span', { class: `badge ${c}` }, t))))
    );
    body.append(tr);
  }
}

function renderFeed() {
  const f = $('feed');
  f.innerHTML = '';
  for (const e of data.feed) {
    f.append(el('li', {}, el('span', { class: 'when' }, fmtDate(e.date)), el('span', {}, el('span', { class: 'who' }, e.actor), el('span', { class: 'shop' }, `, ${e.shop}`), el('br'), e.text)));
  }
}

/* ---------- Drawer ---------- */

async function openDrawer(id, { keepFocus = false } = {}) {
  if (!keepFocus) lastFocus = document.activeElement;
  openId = id;
  const m = await api(`/merchants/${id}`);
  $('drawerTitle').textContent = m.shop;
  $('drawerSub').textContent = `${m.owner}, ${m.category.toLowerCase()} in ${m.city}. ${m.daysOnPaytm} days on Paytm.`;
  const body = $('drawerBody');
  body.innerHTML = '';

  body.append(el('div', { class: 'badges' }, el('span', { class: 'badge b-info' }, m.stageName), statusBadges(m).filter(([t]) => t !== m.stageName).map(([t, c]) => el('span', { class: `badge ${c}` }, t))));

  const facts = el('dl', { class: 'facts' });
  [
    ['Risk score', `${m.riskScore}`, m.riskBand],
    ['Avg QR / day', rupee(m.avgDaily)],
    ['Capacity / day', rupee(m.capacity), `bar ${rupee(m.rules.barCapacity)}`],
    ['Limit', rupee(m.limit)],
    ['Outstanding', rupee(m.outstanding)],
    ['On-time cycles', String(m.onTimeCycles)],
  ].forEach(([dt, dd]) => facts.append(el('div', {}, el('dt', {}, dt), el('dd', {}, dd))));
  body.append(facts);

  const chart = el('div', { class: 'chart' });
  body.append(el('section', {}, el('h3', {}, 'QR sales and repayments'), chart));
  salesChart(chart, m.history, { bar: m.rules.barDailySales, height: 200, compact: true });

  body.append(
    el('section', {}, el('h3', {}, 'Early warnings'), m.warnings.length ? el('ul', { class: 'warnlist' }, m.warnings.map((w) => el('li', {}, w))) : el('p', { class: 'note' }, 'None in the last 14 days.'))
  );

  const memo = el('div', { class: 'memo', 'aria-live': 'polite' }, el('span', { class: 'note' }, 'Ask the Underwrite agent for a memo on this merchant.'));
  const memoBtn = el('button', { class: 'btn btn-navy', type: 'button' }, 'Write risk memo');
  memoBtn.addEventListener('click', async () => {
    memoBtn.disabled = true;
    memo.textContent = 'Writing…';
    try {
      const r = await api(`/merchants/${id}/memo`, {});
      renderMemo(memo, r.text);
      if (r.warning) memo.append(el('p', { class: 'note' }, r.warning));
      else memo.append(el('p', { class: 'note' }, r.source === 'demo' ? 'Scripted memo (demo mode).' : `Written by ${r.source}.`));
    } catch (e) {
      memo.textContent = e.message;
    } finally {
      memoBtn.disabled = false;
    }
  });

  const gradBtn = el('button', { class: 'btn btn-primary', type: 'button', disabled: !m.ready }, m.graduated ? 'Graduated' : 'Graduate to regular loan');
  gradBtn.addEventListener('click', async () => {
    try {
      await api(`/merchants/${id}/graduate`, {});
      toast(`${m.shop} handed to the regular-loan journey`);
      await refreshLender();
    } catch (e) {
      toast(e.message);
    }
  });

  body.append(
    el(
      'section',
      {},
      el('h3', {}, 'Underwrite agent'),
      el('div', { class: 'drawer-actions' }, memoBtn, gradBtn),
      !m.ready && !m.graduated ? el('p', { class: 'note', style: { marginTop: '8px' } }, `Graduation needs 3 on-time cycles and ${rupee(m.rules.barCapacity)} a day of capacity, with no warnings.`) : null,
      el('div', { style: { marginTop: '12px' } }, memo)
    )
  );

  const log = el('ul', { class: 'activity' });
  for (const e of m.log.slice(0, 12)) log.append(el('li', {}, el('span', { class: 'when' }, fmtDate(e.date)), el('span', {}, el('span', { class: 'who' }, e.actor + ': '), e.text)));
  body.append(el('section', {}, el('h3', {}, 'Agent log'), log));

  $('drawerBackdrop').hidden = false;
  $('drawer').hidden = false;
  if (!keepFocus) $('drawerClose').focus();
}

function renderMemo(node, text) {
  node.innerHTML = '';
  const heads = new Set(['summary', 'cash flow', 'repayment', 'risks', 'recommendation']);
  for (const line of text.split('\n')) {
    const clean = line.replace(/^[#*\s]+|[*:\s]+$/g, '');
    if (heads.has(clean.toLowerCase())) node.append(el('span', { class: 'memo-h' }, clean));
    else if (line.trim()) node.append(document.createTextNode(line.replace(/\*\*/g, '') + '\n'));
  }
}

export function closeDrawer() {
  openId = null;
  $('drawer').hidden = true;
  $('drawerBackdrop').hidden = true;
  lastFocus?.focus?.();
}
