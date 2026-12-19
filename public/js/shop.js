// Shop counter: the merchant's AI Soundbox and Munshi's ledger.
import { api, rupee, fmtDate, el, toast } from './util.js';
import { salesChart } from './chart.js';

const SPEECH_LANG = { hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN', ta: 'ta-IN', bn: 'bn-IN', te: 'te-IN', gu: 'gu-IN' };
const LANG_LABEL = { hi: 'हिन्दी Hindi', en: 'English', mr: 'मराठी Marathi', ta: 'தமிழ் Tamil', bn: 'বাংলা Bengali', te: 'తెలుగు Telugu', gu: 'ગુજરાતી Gujarati' };

const CHIPS = {
  hi: ['आज का हिसाब बताओ', 'सप्लायर को ₹2,000 भेजो', 'बड़ा लोन कैसे मिलेगा?', 'इस हफ़्ते धंधा मंदा है'],
  mr: ['आजचा हिशोब सांगा', 'सप्लायरला ₹2,000 पाठवा', 'मोठं कर्ज कसं मिळेल?', 'या आठवड्यात धंदा मंद आहे'],
  en: ['How were sales today?', 'Pay my supplier ₹2,000', 'How do I get a bigger loan?', 'Business is slow this week'],
  ta: ['இன்றைய கணக்கு சொல்லுங்கள்', 'சப்ளையருக்கு ₹2,000 அனுப்புங்கள்', 'பெரிய கடன் எப்படி கிடைக்கும்?', 'இந்த வாரம் வியாபாரம் மந்தம்'],
  bn: ['আজকের হিসাব বলো', 'সাপ্লায়ারকে ₹2,000 পাঠাও', 'বড় লোন কীভাবে পাব?', 'এই সপ্তাহে ব্যবসা মন্দা'],
  te: ['ఈ రోజు లెక్క చెప్పండి', 'సప్లయర్‌కు ₹2,000 పంపండి', 'పెద్ద లోన్ ఎలా వస్తుంది?', 'ఈ వారం వ్యాపారం మందంగా ఉంది'],
  gu: ['આજનો હિસાબ કહો', 'સપ્લાયરને ₹2,000 મોકલો', 'મોટી લોન કેવી રીતે મળે?', 'આ અઠવાડિયે ધંધો મંદો છે'],
};

// Fixed confirmations shown after a payment or pause, so they never wait on the model.
const CONFIRM = {
  sent: {
    en: () => 'I have sent the request to your Paytm app. Approve it there with your UPI PIN.',
    hi: () => 'आपके Paytm ऐप पर अनुरोध भेज दिया है। वहाँ UPI PIN से मंज़ूरी दीजिए।',
    mr: () => 'तुमच्या Paytm ॲपवर विनंती पाठवली आहे. तिथे UPI PIN ने मंजुरी द्या.',
    ta: () => 'உங்கள் Paytm ஆப்பிற்கு கோரிக்கை அனுப்பியுள்ளேன். அங்கே UPI PIN மூலம் அனுமதி தாருங்கள்.',
    bn: () => 'আপনার Paytm অ্যাপে অনুরোধ পাঠিয়েছি। সেখানে UPI PIN দিয়ে অনুমোদন করুন।',
    te: () => 'మీ Paytm యాప్‌కు అభ్యర్థన పంపాను. అక్కడ UPI PINతో ఆమోదించండి.',
    gu: () => 'તમારી Paytm ઍપ પર વિનંતી મોકલી છે. ત્યાં UPI PIN થી મંજૂરી આપો.',
  },
  paid: {
    en: (s, a, f, d) => `Paid ${a} to ${s}. Fee ${f}. About ${d} a day will come back from your sales.`,
    hi: (s, a, f, d) => `${s} को ${a} भेज दिए। फ़ीस ${f}। रोज़ की बिक्री से लगभग ${d} कटेंगे।`,
    mr: (s, a, f, d) => `${s} यांना ${a} पाठवले. फी ${f}. रोजच्या विक्रीतून दररोज सुमारे ${d} कापले जातील.`,
    ta: (s, a, f, d) => `${s}-க்கு ${a} அனுப்பப்பட்டது. கட்டணம் ${f}. தினசரி விற்பனையிலிருந்து நாளொன்றுக்கு சுமார் ${d} பிடிக்கப்படும்.`,
    bn: (s, a, f, d) => `${s}-কে ${a} পাঠানো হয়েছে। ফি ${f}। রোজকার বিক্রি থেকে দিনে প্রায় ${d} কাটা হবে।`,
    te: (s, a, f, d) => `${s}కు ${a} పంపాము. ఫీజు ${f}. రోజువారీ అమ్మకాల నుండి రోజుకు సుమారు ${d} కట్ అవుతుంది.`,
    gu: (s, a, f, d) => `${s}ને ${a} મોકલી દીધા. ફી ${f}. રોજના વેચાણમાંથી દરરોજ આશરે ${d} કપાશે.`,
  },
  paused: {
    en: (r) => `Repayments are paused for 2 days and restart on ${r}. No extra charge.`,
    hi: (r) => `2 दिन के लिए कटौती रुकी है, ${r} से फिर शुरू होगी। कोई अतिरिक्त चार्ज नहीं।`,
    mr: (r) => `2 दिवसांसाठी कपात थांबवली आहे, ${r} पासून पुन्हा सुरू होईल. कोणतेही अतिरिक्त शुल्क नाही.`,
    ta: (r) => `2 நாட்களுக்கு பிடித்தம் நிறுத்தப்பட்டது, ${r} முதல் மீண்டும் தொடங்கும். கூடுதல் கட்டணம் இல்லை.`,
    bn: (r) => `২ দিনের জন্য কাটা বন্ধ রাখা হয়েছে, ${r} থেকে আবার শুরু হবে। কোনো বাড়তি চার্জ নেই।`,
    te: (r) => `2 రోజుల పాటు కోత ఆపాము, ${r} నుండి మళ్లీ మొదలవుతుంది. అదనపు ఛార్జీ లేదు.`,
    gu: (r) => `2 દિવસ માટે કપાત બંધ છે, ${r}થી ફરી શરૂ થશે. કોઈ વધારાનો ચાર્જ નથી.`,
  },
};
const confirmText = (kind, ...args) => (CONFIRM[kind][state.lang] || CONFIRM[kind].en)(...args);

const state = {
  merchantId: null,
  lang: 'hi',
  merchant: null,
  history: [],
  speak: false,
  listening: false,
  busy: false,
  status: null,
};

const $ = (id) => document.getElementById(id);

export async function initShop(status) {
  state.status = status;
  state.speak = localStorage.getItem('munshi.speak') !== '0';
  $('speakToggle').checked = state.speak;

  const langSel = $('langSelect');
  for (const code of Object.keys(status.languages)) langSel.append(el('option', { value: code }, LANG_LABEL[code] || status.languages[code].name));

  const list = await api('/merchants');
  const sel = $('merchantSelect');
  for (const m of list) sel.append(el('option', { value: m.id }, `${m.shop}, ${m.city}`));

  const saved = localStorage.getItem('munshi.merchant');
  state.merchantId = list.find((m) => m.id === saved) ? saved : list[0].id;
  sel.value = state.merchantId;

  sel.addEventListener('change', () => selectMerchant(sel.value, { resetLang: true }));
  langSel.addEventListener('change', () => {
    state.lang = langSel.value;
    renderChips();
    startConversation();
  });
  $('speakToggle').addEventListener('change', (e) => {
    state.speak = e.target.checked;
    localStorage.setItem('munshi.speak', state.speak ? '1' : '0');
    if (!state.speak) stopSpeaking();
  });
  $('composer').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('msgInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    sendMessage(text);
  });
  $('payBtn').addEventListener('click', () => openPay());
  $('pauseBtn').addEventListener('click', () => openPause());
  setupPayDialog();
  setupPauseDialog();
  setupMic();
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.merchant && !document.getElementById('view-shop').hidden) salesChart($('salesChart'), state.merchant.history, { bar: state.merchant.rules.barDailySales });
    }, 150);
  });

  await selectMerchant(state.merchantId, { resetLang: true });
}

export async function refreshShop({ newDay = false } = {}) {
  if (!state.merchantId) return;
  await loadMerchant();
  if (newDay) {
    addMessage('system', `New day: ${fmtDate(state.merchant.today)}`);
    await postBriefing();
  }
}

async function selectMerchant(id, { resetLang } = {}) {
  state.merchantId = id;
  localStorage.setItem('munshi.merchant', id);
  await loadMerchant();
  if (resetLang) {
    state.lang = state.merchant.lang in state.status.languages ? state.merchant.lang : 'hi';
    $('langSelect').value = state.lang;
  }
  renderChips();
  startConversation();
}

async function loadMerchant() {
  state.merchant = await api(`/merchants/${state.merchantId}`);
  renderLedger();
}

function startConversation() {
  state.history = [];
  $('thread').innerHTML = '';
  stopSpeaking();
  addMessage('system', `${state.merchant.shop}, ${fmtDate(state.merchant.today)}`);
  postBriefing();
}

async function postBriefing() {
  const pending = addTyping();
  try {
    const r = await api(`/merchants/${state.merchantId}/briefing`, { lang: state.lang });
    pending.remove();
    if (r.warning) addMessage('warn', r.warning);
    addMessage('munshi', r.text, { meta: 'Evening summary' });
    state.history.push({ role: 'assistant', content: r.text });
    speak(r.text);
  } catch (e) {
    pending.remove();
    addMessage('warn', e.message);
  }
}

async function sendMessage(text) {
  if (state.busy) return;
  state.busy = true;
  addMessage('me', text);
  const pending = addTyping();
  try {
    const r = await api(`/merchants/${state.merchantId}/chat`, { message: text, lang: state.lang, history: state.history });
    pending.remove();
    state.history.push({ role: 'user', content: text }, { role: 'assistant', content: r.reply });
    if (r.warning) addMessage('warn', r.warning);
    addMessage('munshi', r.reply, { action: r.action });
    speak(r.reply);
    handleAction(r.action, true);
  } catch (e) {
    pending.remove();
    addMessage('warn', e.message);
  } finally {
    state.busy = false;
  }
}

function handleAction(action, auto) {
  if (!action || action.type === 'none') return;
  if (action.type === 'show_eligibility') {
    const p = $('checklistPanel');
    p.scrollIntoView({ behavior: 'smooth', block: 'center' });
    p.classList.remove('flash');
    void p.offsetWidth;
    p.classList.add('flash');
  }
  if (!auto) {
    if (action.type === 'draw') openPay(action);
    if (action.type === 'pause') openPause();
  }
}

/* ---------- Thread ---------- */

function addMessage(kind, text, { meta, action } = {}) {
  const li = el('li', { class: `msg msg-${kind}` }, text);
  if (meta) li.append(el('span', { class: 'msg-meta' }, meta));
  if (kind === 'munshi') li.append(el('button', { class: 'msg-play', type: 'button', 'aria-label': 'Play this reply aloud', title: 'Play aloud', onclick: () => speak(text, { force: true }) }, '🔊'));
  if (action && action.type === 'draw') {
    li.append(el('div', { class: 'msg-action' }, el('button', { class: 'btn btn-primary', type: 'button', onclick: () => openPay(action) }, `Pay ${rupee(action.amount)} from credit line`)));
  }
  if (action && action.type === 'pause') {
    li.append(el('div', { class: 'msg-action' }, el('button', { class: 'btn btn-primary', type: 'button', onclick: () => openPause() }, 'Pause for 2 days')));
  }
  $('thread').append(li);
  li.scrollIntoView({ block: 'end', behavior: 'smooth' });
  return li;
}

function addTyping() {
  $('sbDot')?.classList.add('thinking');
  const li = el('li', { class: 'msg msg-munshi', 'aria-label': 'Munshi is thinking' }, el('span', { class: 'typing' }, el('i'), el('i'), el('i')));
  $('thread').append(li);
  li.scrollIntoView({ block: 'end' });
  return {
    remove: () => {
      li.remove();
      $('sbDot')?.classList.remove('thinking');
    },
  };
}

function renderChips() {
  const chips = $('chips');
  chips.innerHTML = '';
  for (const c of CHIPS[state.lang] || CHIPS.en) chips.append(el('button', { class: 'chip', type: 'button', onclick: () => sendMessage(c) }, c));
}

/* ---------- Voice ---------- */

// Munshi's voice: the server's speech model when it has one (all 7 languages),
// otherwise the browser's own voice for the language, if the browser has one.
let audio = null;
let speakSeq = 0;
const noVoiceWarned = new Set();

function stopSpeaking() {
  speakSeq++;
  if (audio) {
    audio.pause();
    audio = null;
  }
  window.speechSynthesis?.cancel();
}

async function speak(text, { force = false } = {}) {
  if ((!state.speak && !force) || !text) return;
  stopSpeaking();
  const seq = speakSeq;
  const lang = state.lang;
  if (state.status?.tts === 'openai') {
    try {
      const res = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
      const blob = await res.blob();
      if (seq !== speakSeq) return;
      const url = URL.createObjectURL(blob);
      audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      return;
    } catch (e) {
      if (seq !== speakSeq) return;
      // Browsers block sound until the page has been clicked; the 🔊 button plays it later.
      if (e.name === 'NotAllowedError') return;
      console.warn('Server voice failed, using the browser voice:', e.message);
    }
  }
  browserSpeak(text, lang);
}

function browserSpeak(text, lang) {
  if (!window.speechSynthesis) return;
  const code = SPEECH_LANG[lang] || 'hi-IN';
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang === code) || voices.find((v) => v.lang.replace('_', '-').startsWith(code.slice(0, 2)));
  if (!voice && voices.length) {
    if (!noVoiceWarned.has(lang)) toast(`This browser has no ${LANG_LABEL[lang] || lang} voice. Add an OpenAI key for spoken replies.`);
    noVoiceWarned.add(lang);
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = code;
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}

function setupMic() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $('micBtn');
  if (!Rec) {
    btn.hidden = true;
    return;
  }
  let rec = null;
  btn.addEventListener('click', () => {
    if (state.listening) {
      rec?.stop();
      return;
    }
    rec = new Rec();
    rec.lang = SPEECH_LANG[state.lang] || 'hi-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const input = $('msgInput');
    rec.onstart = () => {
      state.listening = true;
      btn.classList.add('listening');
      btn.setAttribute('aria-label', 'Stop listening');
      input.placeholder = 'Listening…';
    };
    rec.onresult = (e) => {
      const r = Array.from(e.results).map((x) => x[0].transcript).join(' ');
      input.value = r;
      if (e.results[e.results.length - 1].isFinal) {
        rec.stop();
        const text = input.value.trim();
        input.value = '';
        if (text) sendMessage(text);
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed') toast('Allow microphone access to talk to Munshi.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Voice input stopped: ' + e.error);
    };
    rec.onend = () => {
      state.listening = false;
      btn.classList.remove('listening');
      btn.setAttribute('aria-label', 'Speak to Munshi');
      input.placeholder = 'Ask Munshi…';
    };
    rec.start();
  });
}

/* ---------- Ledger ---------- */

function renderLedger() {
  const m = state.merchant;
  $('sbToday').textContent = rupee(m.todaySales);
  $('sbShop').textContent = `Munshi, for ${m.owner}`;
  $('nextStep').textContent = m.nextStep;

  const ladder = $('ladder');
  ladder.innerHTML = '';
  const caps = ['Free coaching', 'Up to ₹5,000', 'Up to ₹10,000', 'Up to ₹15,000', '~₹2 lakh loan'];
  const pct = Math.min(m.stage, 4) / 4;
  ladder.append(el('span', { class: 'ladder-fill', style: { width: `${pct * 80}%` }, 'aria-hidden': 'true' }));
  m.rules.stageNames.forEach((name, i) => {
    const cls = i < m.stage ? 'rung done' : i === m.stage ? 'rung current' : 'rung';
    ladder.append(
      el(
        'li',
        { class: cls, 'aria-current': i === m.stage ? 'step' : null },
        el('span', { class: 'rung-dot' }, i < m.stage ? '✓' : String(i + 1)),
        el('span', { class: 'rung-name' }, name),
        el('span', { class: 'rung-cap' }, caps[i])
      )
    );
  });

  const fig = $('figures');
  fig.innerHTML = '';
  const od = m.openDrawing;
  const items = [
    ['Available to spend', rupee(m.available), m.limit ? `of a ${rupee(m.limit)} limit` : m.graduated ? 'Moved to regular loan' : 'Opens after coaching'],
    ['Outstanding', rupee(m.outstanding), od ? `incl. ${rupee(od.fee)} fee` : 'Nothing to repay'],
    ['Repays from sales', m.outstanding ? `${rupee(m.expectedDailySweep)}/day` : '—', m.pauseUntil ? `Paused, restarts ${fmtDate(m.pauseUntil)}` : 'About 20% of QR sales'],
    ['Due by', od ? fmtDate(od.due) : '—', od ? (m.overdue ? 'Past due' : `${od.supplier.name}`) : `${m.rules.cycleDays}-day cycles`],
  ];
  for (const [dt, dd, small] of items) fig.append(el('div', {}, el('dt', {}, dt), el('dd', {}, dd, el('small', {}, small))));

  $('creditNote').textContent = m.overdue ? 'New payments are paused until the overdue amount is cleared.' : `Fee ${Math.round(m.rules.feeRate * 1000) / 10}% per payment, always shown in rupees first.`;
  $('payBtn').disabled = !(m.available >= 100);
  $('pauseBtn').disabled = !m.canPause;
  $('pauseBtn').textContent = m.pauseUntil ? `Paused, restarts ${fmtDate(m.pauseUntil)}` : 'Pause repayments';

  salesChart($('salesChart'), m.history, { bar: m.rules.barDailySales });
  $('salesNote').textContent = `${m.trend >= 0 ? 'Up' : 'Down'} ${Math.abs(m.trend)}% on the previous fortnight`;

  const cl = $('checklist');
  cl.innerHTML = '';
  for (const c of m.checklist) {
    cl.append(
      el(
        'li',
        { class: c.met ? 'check met' : 'check' },
        el('span', { class: 'check-mark', 'aria-label': c.met ? 'Done' : 'Not yet' }, '✓'),
        el(
          'div',
          {},
          el('div', { class: 'check-label' }, c.label),
          el('div', { class: 'check-detail' }, c.detail),
          c.progress !== undefined && !c.met ? el('div', { class: 'check-bar' }, el('span', { style: { width: `${Math.round(c.progress * 100)}%` } })) : null
        )
      )
    );
  }

  const act = $('activity');
  act.innerHTML = '';
  for (const e of m.log.slice(0, 14)) act.append(el('li', {}, el('span', { class: 'when' }, fmtDate(e.date)), el('span', {}, el('span', { class: 'who' }, e.actor + ': '), e.text)));
}

/* ---------- Pay a supplier ---------- */

function setupPayDialog() {
  const dlg = $('payDialog');
  const amount = $('payAmount');
  amount.addEventListener('input', renderQuote);
  $('payCancel').addEventListener('click', () => dlg.close());
  $('payForm').addEventListener('submit', (e) => {
    e.preventDefault();
    $('payError').textContent = '';
    const a = Math.round(Number(amount.value) || 0);
    if (a < 100) {
      $('payError').textContent = 'Enter an amount of at least ₹100.';
      return;
    }
    const supplierId = $('paySupplier').value;
    dlg.close();
    openApproval({ amount: a, supplierId });
  });
  setupApproval();
}

// The UPI PIN is entered on the merchant's phone, in the Paytm for Business app (simulated here).
let approval = null;
function openApproval(req) {
  const m = state.merchant;
  const supplier = m.suppliers.find((s) => s.id === req.supplierId);
  approval = { ...req, pin: '' };
  $('approveTo').textContent = supplier ? supplier.name : '';
  $('approveAmt').textContent = rupee(req.amount);
  const fee = Math.round(req.amount * m.rules.feeRate);
  $('approveSub').textContent = `Fee ${rupee(fee)} · from your Munshi credit line, repaid from QR sales`;
  $('approveError').textContent = '';
  renderPin();
  const sent = confirmText('sent');
  addMessage('munshi', sent, { meta: 'Sent to Paytm app' });
  speak(sent);
  $('approveDialog').showModal();
}

function renderPin() {
  [...$('pinDots').children].forEach((d, i) => d.classList.toggle('on', i < approval.pin.length));
  $('approveBtn').disabled = approval.pin.length < 4;
}

function setupApproval() {
  const pad = $('keypad');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']) {
    const b = el('button', { type: 'button', 'data-key': k, 'aria-label': k === '⌫' ? 'Delete' : k }, k);
    if (!k) b.style.visibility = 'hidden';
    b.addEventListener('click', () => {
      if (!approval) return;
      if (k === '⌫') approval.pin = approval.pin.slice(0, -1);
      else if (approval.pin.length < 4) approval.pin += k;
      renderPin();
    });
    pad.append(b);
  }
  $('approveDecline').addEventListener('click', () => {
    $('approveDialog').close();
    approval = null;
  });
  $('approveBtn').addEventListener('click', async () => {
    const err = $('approveError');
    err.textContent = '';
    $('approveBtn').disabled = true;
    try {
      const r = await api(`/merchants/${state.merchantId}/draw`, { amount: approval.amount, supplierId: approval.supplierId, pin: approval.pin });
      $('approveDialog').close();
      approval = null;
      state.merchant = r.merchant;
      renderLedger();
      const msg = confirmText('paid', r.drawing.supplier.name, rupee(r.drawing.amount), rupee(r.drawing.fee), rupee(r.merchant.expectedDailySweep));
      addMessage('munshi', msg, { meta: 'Payment done' });
      state.history.push({ role: 'assistant', content: msg });
      speak(msg);
      toast(`Paid ${rupee(r.drawing.amount)} to ${r.drawing.supplier.name}`);
    } catch (e2) {
      err.textContent = e2.message;
      if (approval) renderPin();
    }
  });
}

function openPay(prefill = {}) {
  const m = state.merchant;
  if (!(m.available >= 100)) {
    toast(m.stage < 1 ? 'The starter line isn’t open yet.' : 'No credit available right now.');
    return;
  }
  const sel = $('paySupplier');
  sel.innerHTML = '';
  for (const s of m.suppliers) sel.append(el('option', { value: s.id }, s.name));
  if (prefill.supplierId) sel.value = prefill.supplierId;
  const amount = $('payAmount');
  amount.max = m.available;
  amount.value = Math.min(prefill.amount || Math.min(2000, m.available), m.available);
  $('payAvail').textContent = `${rupee(m.available)} available`;
  $('payError').textContent = '';
  renderQuote();
  $('payDialog').showModal();
}

function renderQuote() {
  const m = state.merchant;
  const a = Math.round(Number($('payAmount').value) || 0);
  const q = $('payQuote');
  q.innerHTML = '';
  if (a < 100) return;
  const fee = Math.round(a * m.rules.feeRate);
  const daily = Math.max(1, Math.round(m.avgDaily * 0.2));
  const days = Math.ceil((a + fee) / daily);
  q.append(
    el('div', { class: 'quote-row' }, el('span', {}, 'Supplier receives'), el('b', {}, rupee(a))),
    el('div', { class: 'quote-row' }, el('span', {}, 'Fee'), el('b', {}, rupee(fee))),
    el('div', { class: 'quote-row quote-total' }, el('span', {}, 'You repay in total'), el('b', {}, rupee(a + fee))),
    el('div', { class: 'note' }, `About ${rupee(daily)} a day from your QR sales, roughly ${days} days. Due within ${m.rules.cycleDays} days.`)
  );
  $('paySubmit').textContent = `Send ${rupee(a)} to Paytm app`;
  $('paySubmit').disabled = a > m.available;
  $('payError').textContent = a > m.available ? `Only ${rupee(m.available)} is available.` : '';
}

/* ---------- Pause ---------- */

function setupPauseDialog() {
  const dlg = $('pauseDialog');
  $('pauseCancel').addEventListener('click', () => dlg.close());
  dlg.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('pauseError').textContent = '';
    try {
      const r = await api(`/merchants/${state.merchantId}/pause`, {});
      dlg.close();
      state.merchant = r.merchant;
      renderLedger();
      const msg = confirmText('paused', fmtDate(r.merchant.pauseUntil));
      addMessage('munshi', msg);
      state.history.push({ role: 'assistant', content: msg });
      speak(msg);
      toast('Repayments paused for 2 days');
    } catch (e2) {
      $('pauseError').textContent = e2.message;
    }
  });
}

function openPause() {
  if (!state.merchant.canPause) {
    toast(state.merchant.pauseUntil ? 'Repayments are already paused.' : 'There’s nothing to pause right now.');
    return;
  }
  $('pauseError').textContent = '';
  $('pauseDialog').showModal();
}
