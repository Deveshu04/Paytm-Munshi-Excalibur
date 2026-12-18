'use strict';
/**
 * Munshi's agents: the merchant-facing voice assistant, the evening
 * summary, and the lender-facing risk memo. Each one uses the configured
 * model and falls back to scripted replies if there is no key or a call fails.
 */
const llm = require('./llm');
const engine = require('./engine');

const LANGS = {
  hi: { name: 'Hindi', script: 'Devanagari' },
  en: { name: 'English (Indian)', script: 'Latin' },
  mr: { name: 'Marathi', script: 'Devanagari' },
  ta: { name: 'Tamil', script: 'Tamil' },
  bn: { name: 'Bengali', script: 'Bengali' },
  te: { name: 'Telugu', script: 'Telugu' },
  gu: { name: 'Gujarati', script: 'Gujarati' },
};

const rupee = engine.rupee;

function context(d) {
  return {
    shop: d.shop,
    owner: d.owner,
    city: d.city,
    business: d.category,
    date: d.today,
    salesToday: d.todaySales,
    averageDailySales30d: d.avgDaily,
    salesTrendVsPreviousFortnightPct: d.trend,
    daysWithSalesLast30: d.activeDays,
    creditStage: d.stageName,
    creditLimit: d.limit,
    availableToSpend: d.available,
    outstanding: d.outstanding,
    openDrawing: d.openDrawing && {
      amount: d.openDrawing.amount,
      fee: d.openDrawing.fee,
      remaining: d.openDrawing.remaining,
      due: d.openDrawing.due,
      supplier: d.openDrawing.supplier.name,
    },
    typicalDailyRepaymentFromSales: d.expectedDailySweep,
    repaidFromSalesToday: d.history.length ? d.history[d.history.length - 1].sweep : 0,
    repaymentsPaused: !!d.pauseUntil,
    canPause: d.canPause,
    pauseLengthDays: d.rules.pauseDays,
    feePerDrawing: `${d.rules.feeRate * 100}% flat, shown in rupees before paying`,
    overdue: d.overdue,
    readyForRegularLoan: d.ready,
    nextStep: d.nextStep,
    whatUnlocksCredit: d.checklist.map((c) => ({ step: c.label, done: c.met, status: c.detail })),
    regularLoanBar: `About ${rupee(d.rules.barDailySales)} a day of QR sales (₹${d.rules.barCapacity} a day of repayment capacity)`,
    suppliers: d.suppliers,
  };
}

function munshiSystem(d, lang) {
  const L = LANGS[lang] || LANGS.hi;
  return `You are Munshi, the AI accountant that lives inside the Paytm AI Soundbox on the counter of ${d.shop}, a small ${d.category.toLowerCase()} in ${d.city} run by ${d.owner}. You speak like a trusted, respectful local munshi: warm, plain and brief.

Rules:
1. Reply in ${L.name}, written in ${L.script} script. Keep shop words people actually use (UPI, QR, Paytm).
2. At most three short sentences. Your reply is read aloud on the Soundbox.
3. Use only the numbers in CONTEXT. Never invent figures. Write amounts as ₹ with Indian digit grouping.
4. Always state the cost of credit in rupees, never as a percentage alone.
5. Credit is optional. Never push the merchant to borrow.
6. You cannot move money. If the merchant asks to pay a supplier using credit and the amount fits availableToSpend, set action.type to "draw" with the amount and the supplier's id; the Soundbox will ask for their UPI PIN. If no amount is given, ask for it and use "none".
7. If the merchant says business is slow or they cannot repay, offer the ${d.rules.pauseDays}-day pause and set action.type to "pause" (only if canPause is true).
8. If they ask what unlocks credit or a bigger loan, explain the next unmet step and set action.type to "show_eligibility".
9. For anything unrelated to the shop's money, answer in one sentence and offer to help with sales or credit.

Respond with JSON only, no other text:
{"reply": "<what Munshi says>", "action": {"type": "none" | "draw" | "pause" | "show_eligibility", "amount": <number or null>, "supplierId": "<supplier id or null>"}}

CONTEXT:
${JSON.stringify(context(d), null, 2)}`;
}

function cleanHistory(history = []) {
  const out = [];
  for (const h of history.slice(-10)) {
    if (!h || !h.content || !['user', 'assistant'].includes(h.role)) continue;
    const content = String(h.content).slice(0, 1200);
    if (out.length && out[out.length - 1].role === h.role) out[out.length - 1].content += '\n' + content;
    else out.push({ role: h.role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

function parseJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('No JSON in reply');
  return JSON.parse(text.slice(start, end + 1));
}

function normaliseAction(a, d) {
  const type = ['draw', 'pause', 'show_eligibility'].includes(a?.type) ? a.type : 'none';
  if (type === 'draw') {
    const amount = Math.round(Number(a.amount));
    if (!amount || amount <= 0) return { type: 'none' };
    // An unknown supplier is left blank so the merchant picks one in the pay dialog.
    const supplier = d.suppliers.find((s) => s.id === a.supplierId);
    return { type, amount, supplierId: supplier ? supplier.id : null };
  }
  if (type === 'pause' && !d.canPause) return { type: 'none' };
  return { type };
}

async function chat(d, { message, lang = 'hi', history = [] }) {
  const cfg = llm.config();
  if (cfg.mode === 'live') {
    try {
      const messages = cleanHistory([...history, { role: 'user', content: message }]);
      const text = await llm.complete({ system: munshiSystem(d, lang), messages, json: true, maxTokens: 400 });
      const parsed = parseJson(text);
      return { reply: String(parsed.reply || '').trim(), action: normaliseAction(parsed.action, d), source: cfg.provider };
    } catch (e) {
      const demo = demoChat(d, message, lang);
      return { ...demo, source: 'demo', warning: `The AI provider returned an error, so Munshi used a scripted reply. ${e.message}` };
    }
  }
  return { ...demoChat(d, message, lang), source: 'demo' };
}

async function briefing(d, lang = 'hi') {
  const cfg = llm.config();
  if (cfg.mode === 'live') {
    try {
      const L = LANGS[lang] || LANGS.hi;
      const system = `You are Munshi, the AI accountant on a Paytm Soundbox. Write tonight's evening summary for the shopkeeper in ${L.name} (${L.script} script). Two or three short spoken sentences: today's QR sales against the 30-day average, one practical tip that would raise their credit (such as taking more payments on QR), and where their credit stands. Use only numbers in CONTEXT, amounts as ₹. No greeting, no sign-off.\n\nCONTEXT:\n${JSON.stringify(context(d), null, 2)}`;
      const text = await llm.complete({ system, messages: [{ role: 'user', content: 'Give me tonight’s summary.' }], maxTokens: 300 });
      return { text: text.trim(), source: cfg.provider };
    } catch (e) {
      return { text: demoBriefing(d, lang), source: 'demo', warning: `The AI provider returned an error, so Munshi used a scripted summary. ${e.message}` };
    }
  }
  return { text: demoBriefing(d, lang), source: 'demo' };
}

async function riskMemo(d) {
  const cfg = llm.config();
  const ctx = {
    ...context(d),
    riskScore: `${d.riskScore} out of 100 (higher means safer)`,
    riskBand: `${d.riskBand} risk`,
    salesVolatilityPct: d.volatility,
    onTimeCycles: d.onTimeCycles,
    onTimeRate: d.onTimeRate,
    earlyWarnings: d.warnings,
    daysOnPaytm: d.daysOnPaytm,
    repaymentCapacityPerDay: d.capacity,
    recentDrawings: d.drawings.slice(0, 5).map((x) => ({ amount: x.amount, status: x.status, onTime: x.onTime, drawnOn: x.drawnOn, due: x.due })),
  };
  if (cfg.mode === 'live') {
    try {
      const system = `You are the Underwrite agent in Paytm Intelligence (Pi), writing for a credit officer at Paytm's partner lender. Using only CONTEXT, write a short risk memo on this merchant's Munshi starter line. Use exactly these headings, each on its own line: Summary, Cash flow, Repayment, Risks, Recommendation. Under 170 words in total. Plain text, no markdown symbols. The recommendation must be one of: raise limit, hold limit, reduce limit, graduate to regular loan, or freeze new drawings, with one line of reasoning.\n\nCONTEXT:\n${JSON.stringify(ctx, null, 2)}`;
      const text = await llm.complete({ system, messages: [{ role: 'user', content: 'Write the memo.' }], maxTokens: 500 });
      return { text: text.trim(), source: cfg.provider };
    } catch (e) {
      return { text: demoMemo(d), source: 'demo', warning: `The AI provider returned an error, so this memo is scripted. ${e.message}` };
    }
  }
  return { text: demoMemo(d), source: 'demo' };
}

/* ---------------- Demo mode: scripted, rule-based replies ---------------- */

function useHindi(lang) {
  return lang === 'hi' || lang === 'mr';
}

function findAmount(text) {
  const m = String(text).replace(/,/g, '').match(/(\d{3,6})/);
  return m ? Number(m[1]) : null;
}

function demoChat(d, message, lang) {
  const t = String(message).toLowerCase();
  const hi = useHindi(lang);
  const amount = findAmount(t);
  const supplier = d.suppliers.find((s) => t.includes(s.name.toLowerCase().split(' ')[0])) || d.suppliers[0];

  const wantsPay = /pay|supplier|bhej|chuka|de do|paise do|भेज|चुका|भुगतान|सप्लायर|दे दो|पाठवा|அனுப்ப|சப்ளையர|পাঠাও|সাপ্লায়ার|పంపండి|సప్లయర్|મોકલો|સપ્લાયર/.test(t);
  const wantsPause = /slow|pause|ruk|mushkil|kam|band|nahi bik|मुश्किल|रोक|कम|मंदा|बंद|मंद|மந்தம்|মন্দা|మందంగా|મંદો/.test(t);
  const wantsCredit = /credit|loan|udhaar|limit|eligib|bada|bigger|लोन|क्रेडिट|उधार|लिमिट|बड़ा|कर्ज|கடன்|লোন|లోన్|લોન/.test(t);
  const wantsSales = /sale|hisaab|hisab|aaj|today|kitna|bikri|बिक्री|हिसाब|आज|कितना|हिशोब|கணக்கு|হিসাব|లెక్క|હિસાબ/.test(t);

  if (wantsPay) {
    if (d.stage < 1 || d.graduated) {
      return { reply: hi ? `अभी क्रेडिट लाइन खुली नहीं है। ${d.nextStep.includes('two steady') ? 'दो हफ़्ते लगातार QR पर बिक्री कीजिए, फिर ₹5,000 की शुरुआती लाइन खुलेगी।' : ''}`.trim() : `Your credit line isn’t open yet. ${d.nextStep}`, action: { type: 'show_eligibility' } };
    }
    if (!amount) {
      return { reply: hi ? `कितने रुपये भेजने हैं? अभी आप ${rupee(d.available)} तक इस्तेमाल कर सकते हैं।` : `How much should I send? You can use up to ${rupee(d.available)} right now.`, action: { type: 'none' } };
    }
    if (amount > d.available) {
      return { reply: hi ? `अभी सिर्फ़ ${rupee(d.available)} उपलब्ध है। क्या इतना भेजूँ?` : `Only ${rupee(d.available)} is available right now. Shall I send that instead?`, action: { type: 'none' } };
    }
    const fee = Math.round(amount * d.rules.feeRate);
    return {
      reply: hi
        ? `${supplier.name} को ${rupee(amount)} भेजने के लिए तैयार हूँ। फ़ीस ${rupee(fee)} है, और रोज़ की बिक्री से लगभग ${rupee(d.expectedDailySweep)} कटेंगे। UPI PIN डालकर पक्का कीजिए।`
        : `Ready to send ${rupee(amount)} to ${supplier.name}. The fee is ${rupee(fee)}, and about ${rupee(d.expectedDailySweep)} a day comes back from your sales. Enter your UPI PIN to confirm.`,
      action: { type: 'draw', amount, supplierId: supplier.id },
    };
  }

  if (wantsPause) {
    if (d.canPause) {
      return {
        reply: hi
          ? `कोई बात नहीं। मैं ${d.rules.pauseDays} दिन के लिए कटौती रोक सकता हूँ, बिना किसी अतिरिक्त चार्ज के। नीचे पक्का कीजिए।`
          : `No problem. I can pause repayments for ${d.rules.pauseDays} days at no extra charge. Confirm below.`,
        action: { type: 'pause' },
      };
    }
    return {
      reply: hi ? 'अभी रोकने के लिए कुछ बकाया नहीं है, या इस चक्र का विराम इस्तेमाल हो चुका है। बिक्री का ध्यान रखिए, मैं साथ हूँ।' : 'There is nothing to pause right now, or this cycle’s pause is already used. I’ll keep an eye on your sales with you.',
      action: { type: 'none' },
    };
  }

  if (wantsCredit) {
    const next = d.checklist.find((c) => !c.met);
    if (d.ready) {
      return { reply: hi ? 'बधाई हो! आप Paytm के बड़े लोन के लिए तैयार हैं। बैंक जल्द ही आपसे संपर्क करेगा।' : 'Congratulations! You’re ready for Paytm’s regular loan. The lender will review it next.', action: { type: 'show_eligibility' } };
    }
    return {
      reply: hi
        ? `आपकी लिमिट ${rupee(d.limit)} है और ${rupee(d.available)} अभी उपलब्ध है। अगला कदम: ${next ? `${next.label} (${next.detail})` : d.nextStep}`
        : `Your limit is ${rupee(d.limit)} and ${rupee(d.available)} is available now. Next step: ${next ? `${next.label} (${next.detail})` : d.nextStep}`,
      action: { type: 'show_eligibility' },
    };
  }

  if (wantsSales) {
    return { reply: demoBriefing(d, lang), action: { type: 'none' } };
  }

  return {
    reply: hi
      ? 'मैं आपका मुनीम हूँ। आज का हिसाब पूछिए, सप्लायर को पैसे भेजिए, या पूछिए कि बड़ा क्रेडिट कैसे मिलेगा।'
      : 'I’m your Munshi. Ask for today’s sales, pay a supplier, or ask what unlocks more credit.',
    action: { type: 'none' },
  };
}

function demoBriefing(d, lang) {
  const hi = useHindi(lang);
  const diff = d.avgDaily ? Math.round((d.todaySales / d.avgDaily - 1) * 100) : 0;
  const cmpHi = diff >= 0 ? `औसत से ${diff}% ज़्यादा` : `औसत से ${-diff}% कम`;
  const cmpEn = diff >= 0 ? `${diff}% above your average` : `${-diff}% below your average`;
  const credit = d.graduated
    ? hi ? 'आप बड़े लोन पर पहुँच चुके हैं।' : 'You have graduated to the regular loan.'
    : d.stage < 1
      ? hi ? 'दो हफ़्ते लगातार QR पर बिक्री से ₹5,000 की शुरुआती लाइन खुलेगी।' : 'Two steady weeks of QR sales will open a ₹5,000 starter line.'
      : hi ? `क्रेडिट में ${rupee(d.available)} उपलब्ध है, बकाया ${rupee(d.outstanding)}।` : `${rupee(d.available)} of credit is available, with ${rupee(d.outstanding)} outstanding.`;
  return hi
    ? `आज QR पर ${rupee(d.todaySales)} की बिक्री हुई, ${cmpHi}। नकद की जगह QR से पैसे लेंगे तो आपकी लिमिट जल्दी बढ़ेगी। ${credit}`
    : `You took ${rupee(d.todaySales)} on QR today, ${cmpEn}. Taking more payments on QR instead of cash raises your limit faster. ${credit}`;
}

function demoMemo(d) {
  let rec;
  if (d.graduated) rec = 'Graduated: already handed to the regular merchant-loan journey.';
  else if (d.ready) rec = 'Graduate to regular loan: three on-time cycles and capacity above ₹500 a day.';
  else if (d.overdue) rec = 'Freeze new drawings: a drawing is past due; agree a repayment plan first.';
  else if (d.warnings.length) rec = 'Hold limit: early warning is active; watch the next seven days of sales.';
  else if (d.stage >= 1 && d.riskScore >= 70) rec = 'Raise limit at the next on-time cycle, per the ladder.';
  else rec = 'Hold limit: keep coaching until the next step is met.';
  return [
    'Summary',
    `${d.shop}, ${d.city} (${d.category.toLowerCase()}), ${d.daysOnPaytm} days on Paytm, ${d.coachingDays} days with Munshi. Stage: ${d.stageName}. Risk score ${d.riskScore} (${d.riskBand.toLowerCase()}).`,
    'Cash flow',
    `Average QR sales ${rupee(d.avgDaily)} a day; ${d.trend >= 0 ? 'up' : 'down'} ${Math.abs(d.trend)}% on the previous fortnight; sales on ${d.activeDays} of 30 days; volatility ${d.volatility}%. Repayment capacity ${rupee(d.capacity)} a day against a ₹500 bar.`,
    'Repayment',
    `${d.onTimeCycles} cycle(s) closed on time. Outstanding ${rupee(d.outstanding)} on a ${rupee(d.limit)} line.${d.pauseUntil ? ' Repayments currently paused.' : ''}`,
    'Risks',
    d.warnings.length ? d.warnings.join('; ') + '.' : 'No early warnings in the last 14 days.',
    'Recommendation',
    rec,
  ].join('\n');
}

module.exports = { chat, briefing, riskMemo, LANGS };
