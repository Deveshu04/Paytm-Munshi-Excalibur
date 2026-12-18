// Dependency-free SVG bar chart for daily QR sales.
import { rupee, fmtDate, shortRupee } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

/**
 * salesChart(container, history, { bar, height })
 * history: [{ date, qr, sweep }]; bar: the regular-loan line in ₹/day.
 */
export function salesChart(container, history, { bar = 2000, height = 220, compact = false } = {}) {
  container.innerHTML = '';
  // Draw at the container's real width so labels stay a readable size.
  const W = Math.max(320, Math.round(container.clientWidth || 900));
  const H = height;
  const pad = { l: compact ? 44 : 54, r: 12, t: 14, b: compact ? 22 : 28 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const max = Math.max(bar * 1.15, ...history.map((d) => d.qr)) || 1;
  const step = innerW / history.length;
  const bw = Math.max(1.5, step * 0.72);
  const y = (v) => pad.t + innerH - (v / max) * innerH;

  const avg30 = history.slice(-30).reduce((s, d) => s + d.qr, 0) / Math.max(1, Math.min(30, history.length));

  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Daily QR sales for the last ${history.length} days. 30-day average ${rupee(avg30)} a day; the regular-loan bar is ${rupee(bar)} a day.` });

  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (max / ticks) * i;
    const yy = y(v);
    svg.append(svgEl('line', { x1: pad.l, x2: W - pad.r, y1: yy, y2: yy, stroke: '#e6edf5', 'stroke-width': 1 }));
    const t = svgEl('text', { x: pad.l - 8, y: yy + 4, 'text-anchor': 'end', class: 'axis' });
    t.textContent = shortRupee(Math.round(v / 100) * 100);
    svg.append(t);
  }

  // Bars: sales, with the part repaid that day in navy at the bottom.
  history.forEach((d, i) => {
    const x = pad.l + i * step + (step - bw) / 2;
    const g = svgEl('g');
    const title = svgEl('title');
    title.textContent = `${fmtDate(d.date)}: ${rupee(d.qr)} on QR${d.sweep ? `, ${rupee(d.sweep)} repaid` : ''}`;
    g.append(title);
    if (d.qr > 0) {
      g.append(svgEl('rect', { x, y: y(d.qr), width: bw, height: Math.max(1, y(0) - y(d.qr)), rx: Math.min(2, bw / 3), fill: '#9fdcf3' }));
      if (d.sweep > 0) g.append(svgEl('rect', { x, y: y(d.sweep), width: bw, height: Math.max(1, y(0) - y(d.sweep)), fill: '#002e6e' }));
    } else {
      g.append(svgEl('rect', { x, y: y(0) - 2, width: bw, height: 2, fill: '#c7d3e2' }));
    }
    svg.append(g);
  });

  const by = y(bar);
  svg.append(svgEl('line', { x1: pad.l, x2: W - pad.r, y1: by, y2: by, stroke: '#d97706', 'stroke-width': 2, 'stroke-dasharray': '6 5' }));
  const bl = svgEl('text', { x: W - pad.r - 4, y: by - 6, 'text-anchor': 'end', class: 'axis', fill: '#9a4a00', 'font-weight': 600 });
  bl.textContent = `Regular-loan bar ${rupee(bar)}/day`;
  svg.append(bl);

  const ay = y(avg30);
  const x0 = pad.l + Math.max(0, history.length - 30) * step;
  svg.append(svgEl('line', { x1: x0, x2: W - pad.r, y1: ay, y2: ay, stroke: '#002e6e', 'stroke-width': 1.5, opacity: 0.7 }));
  const al = svgEl('text', { x: x0 + 4, y: ay - 6, class: 'axis', fill: '#002e6e', 'font-weight': 600 });
  al.textContent = `30-day avg ${rupee(avg30)}`;
  svg.append(al);

  {
    [0, Math.floor(history.length / 2), history.length - 1].forEach((i) => {
      if (!history[i]) return;
      const t = svgEl('text', { x: pad.l + i * step + step / 2, y: H - 6, 'text-anchor': i === 0 ? 'start' : i === history.length - 1 ? 'end' : 'middle', class: 'axis' });
      t.textContent = fmtDate(history[i].date);
      svg.append(t);
    });
  }

  container.append(svg);
}
