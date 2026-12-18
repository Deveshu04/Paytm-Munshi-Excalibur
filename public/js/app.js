// App shell: routing between the two views, AI status and simulation controls.
import { api, fmtLongDate, toast } from './util.js';
import { initShop, refreshShop } from './shop.js';
import { initLender, refreshLender, closeDrawer } from './lender.js';

const $ = (id) => document.getElementById(id);
let view = null;
let shopReady = false;

async function boot() {
  let status;
  try {
    status = await api('/status');
  } catch (e) {
    $('aiStatus').textContent = 'Server not reachable';
    return;
  }
  const s = $('aiStatus');
  if (status.mode === 'live') {
    s.textContent = `Live AI: ${status.label}`;
    s.title = `Model: ${status.model}`;
    s.classList.add('live');
  } else {
    s.textContent = 'Demo mode';
    s.title = 'No API key found. Munshi uses scripted replies. Add a key to .env and restart for live AI.';
    s.classList.add('demo');
  }

  initLender();
  window.addEventListener('hashchange', route);

  document.querySelectorAll('[data-advance]').forEach((b) =>
    b.addEventListener('click', async () => {
      const days = Number(b.dataset.advance);
      b.disabled = true;
      try {
        const r = await api('/simulate/advance', { days, focusId: localStorage.getItem('munshi.merchant') });
        setDate(r.today);
        toast(days === 1 ? 'Moved to the next day' : `Moved ${days} days ahead`);
        await refreshCurrent(true);
      } catch (e) {
        toast(e.message);
      } finally {
        b.disabled = false;
      }
    })
  );

  $('resetBtn').addEventListener('click', async () => {
    await api('/reset', {});
    toast('Demo data reset');
    await refreshCurrent(true);
    const list = await api('/merchants');
    setDate(list[0].today);
  });

  const list = await api('/merchants');
  setDate(list[0].today);
  route(status);

  async function route() {
    const next = location.hash === '#/lender' ? 'lender' : 'shop';
    document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-current', t.dataset.view === next ? 'page' : 'false'));
    $('view-shop').hidden = next !== 'shop';
    $('view-lender').hidden = next !== 'lender';
    view = next;
    if (next !== 'lender' && !document.getElementById('drawer').hidden) closeDrawer();
    if (next === 'shop') {
      if (!shopReady) {
        await initShop(status);
        shopReady = true;
      } else await refreshShop();
    } else {
      await refreshLender();
    }
  }
}

async function refreshCurrent(newDay = false) {
  if (view === 'lender') await refreshLender();
  else await refreshShop({ newDay });
}

function setDate(iso) {
  $('simDate').textContent = fmtLongDate(iso);
}

boot();
