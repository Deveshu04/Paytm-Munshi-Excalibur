'use strict';
/**
 * The Munshi credit-ladder engine: eligibility, risk, drawings, daily
 * repayment sweeps, pauses, promotion and graduation. Plain functions over
 * the merchant objects created in data.js.
 */
const { addDays, makeRng, WEEKDAY_FACTOR, festivalLift } = require('./data');

const RULES = {
  // Paytm's regular merchant loan needs about ₹500 a day of repayment capacity.
  barCapacity: 500,
  // Share of average daily QR sales we treat as available for repayment.
  capacityShare: 0.25,
  // Share of each day's settlement swept towards an open drawing.
  sweepShare: 0.2,
  // Flat fee per drawing, shown to the merchant in rupees.
  feeRate: 0.015,
  cycleDays: 30,
  pauseDays: 2,
  maxPausesPerCycle: 1,
  limits: [0, 5000, 10000, 15000],
  stageNames: ['Coaching', 'Starter', 'Builder', 'Ready', 'Graduated'],
  unlock: { coachingDays: 14, activeDays: 22, minRisk: 45 },
  graduate: { onTimeCycles: 3 },
};

const rupee = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

function today(m) {
  return m.history[m.history.length - 1].date;
}

function window(m, days, offset = 0) {
  const end = m.history.length - offset;
  return m.history.slice(Math.max(0, end - days), end);
}

function avg(arr) {
  return arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0;
}

function avgDaily(m, days = 30) {
  return avg(window(m, days).map((d) => d.qr));
}

function capacity(m) {
  return Math.round(avgDaily(m, 30) * RULES.capacityShare);
}

function trend(m) {
  const recent = avg(window(m, 14).map((d) => d.qr));
  const prior = avg(window(m, 14, 14).map((d) => d.qr));
  return prior ? recent / prior - 1 : 0;
}

function volatility(m) {
  const xs = window(m, 30).map((d) => d.qr);
  const mean = avg(xs);
  if (!mean) return 1;
  const sd = Math.sqrt(avg(xs.map((x) => (x - mean) ** 2)));
  return sd / mean;
}

function activeDays(m, days = 30) {
  return window(m, days).filter((d) => d.qr > 0).length;
}

function openDrawings(m) {
  return m.drawings.filter((d) => d.status === 'open' || d.status === 'overdue');
}

function outstanding(m) {
  return openDrawings(m).reduce((s, d) => s + (d.amount + d.fee - d.repaid), 0);
}

function closedCycles(m) {
  return m.drawings.filter((d) => d.status === 'repaid');
}

function onTimeCycles(m) {
  return closedCycles(m).filter((d) => d.onTime).length;
}

function onTimeRate(m) {
  const c = closedCycles(m);
  return c.length ? c.filter((d) => d.onTime).length / c.length : null;
}

// Each stage has a ceiling; the line itself is sized to what daily sales
// can repay within one cycle, so a drawing never outgrows the shop.
function sizedLimit(m) {
  return Math.floor((avgDaily(m, 30) * RULES.sweepShare * RULES.cycleDays * 0.85) / 500) * 500;
}

function limit(m) {
  if (m.graduated || m.stage < 1) return 0;
  return Math.max(1000, Math.min(RULES.limits[Math.min(m.stage, 3)], sizedLimit(m)));
}

function hasOverdue(m) {
  return m.drawings.some((d) => d.status === 'overdue');
}

function available(m) {
  if (m.graduated || m.stage < 1 || hasOverdue(m)) return 0;
  return Math.max(0, limit(m) - outstanding(m));
}

function missedSweeps(m, days = 7) {
  if (!openDrawings(m).length) return 0;
  return window(m, days).filter((d) => d.qr === 0).length;
}

function isPaused(m) {
  return !!(m.pause.until && m.pause.until > today(m));
}

function riskScore(m) {
  const act = activeDays(m) / 30;
  const cv = Math.min(volatility(m), 1);
  const t = Math.max(-0.5, Math.min(0.5, trend(m)));
  const otr = onTimeRate(m);
  let score = 30 + 25 * act + 15 * (1 - cv) + 30 * t + (otr === null ? 12 : 22 * otr);
  score -= 6 * missedSweeps(m);
  if (hasOverdue(m)) score -= 15;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function riskBand(score) {
  if (score >= 70) return 'Low risk';
  if (score >= 50) return 'Medium risk';
  return 'High risk';
}

function earlyWarnings(m) {
  const w = [];
  const t = trend(m);
  if (t <= -0.2) w.push(`Sales down ${Math.round(-t * 100)}% on the previous fortnight`);
  const missed = missedSweeps(m);
  if (missed >= 2) w.push(`${missed} days with no sales in the last week while credit is open`);
  if (hasOverdue(m)) w.push('A drawing is past its due date');
  return w;
}

function coachingDays(m) {
  return Math.round((new Date(today(m)) - new Date(m.coachingSince)) / 86400000);
}

function readyToGraduate(m) {
  return (
    !m.graduated &&
    m.stage >= 3 &&
    onTimeCycles(m) >= RULES.graduate.onTimeCycles &&
    capacity(m) >= RULES.barCapacity &&
    !hasOverdue(m) &&
    earlyWarnings(m).length === 0
  );
}

function checklist(m) {
  const cap = capacity(m);
  const act = activeDays(m);
  const ot = onTimeCycles(m);
  return [
    { id: 'coaching', label: 'Two weeks with Munshi', met: coachingDays(m) >= RULES.unlock.coachingDays, detail: `${Math.min(coachingDays(m), 999)} days so far` },
    { id: 'steady', label: 'Sales on 22 of the last 30 days', met: act >= RULES.unlock.activeDays, detail: `${act} of 30 days` },
    { id: 'cycles', label: 'Three starter cycles repaid on time', met: ot >= RULES.graduate.onTimeCycles, detail: `${ot} of 3 done` },
    {
      id: 'capacity',
      label: `QR sales of about ${rupee(RULES.barCapacity / RULES.capacityShare)} a day`,
      met: cap >= RULES.barCapacity,
      detail: `${rupee(avgDaily(m))} a day now`,
      progress: Math.min(1, cap / RULES.barCapacity),
    },
  ];
}

function nextStepText(m) {
  if (m.graduated) return 'Graduated to Paytm’s regular merchant loan.';
  if (hasOverdue(m)) return 'Clear the overdue amount to use credit again.';
  if (m.stage === 0) return `Keep selling on QR. A ${rupee(RULES.limits[1])} starter line opens after two steady weeks.`;
  if (m.stage < 3) return `Repay this cycle on time to unlock a limit of up to ${rupee(RULES.limits[m.stage + 1])}.`;
  if (readyToGraduate(m)) return 'Ready for Paytm’s regular loan. The lender reviews it next.';
  const cap = capacity(m);
  if (cap < RULES.barCapacity) return `Raise QR sales to about ${rupee(RULES.barCapacity / RULES.capacityShare)} a day to qualify for the regular loan.`;
  return 'Complete three on-time cycles to qualify for the regular loan.';
}

function addLog(m, actor, text, date = today(m)) {
  m.log.push({ date, actor, text });
  if (m.log.length > 200) m.log.splice(0, m.log.length - 200);
}

function quote(m, amount) {
  const fee = Math.round(amount * RULES.feeRate);
  const daily = Math.max(1, Math.round(avgDaily(m, 30) * RULES.sweepShare));
  const days = Math.ceil((amount + fee) / daily);
  return { amount, fee, total: amount + fee, dailyRepayment: daily, estimatedDays: days, dueInDays: RULES.cycleDays };
}

function draw(m, { amount, supplierId }) {
  amount = Math.round(Number(amount));
  if (!Number.isFinite(amount) || amount < 100) throw new Error('Enter an amount of at least ₹100.');
  if (m.graduated) throw new Error('This merchant has graduated to the regular loan.');
  if (m.stage < 1) throw new Error('The starter line is not open yet.');
  if (hasOverdue(m)) throw new Error('Clear the overdue amount before using credit again.');
  const avail = available(m);
  if (amount > avail) throw new Error(`Only ${rupee(avail)} is available right now.`);
  const supplier = m.suppliers.find((s) => s.id === supplierId);
  if (!supplier) throw new Error('Choose one of this shop’s suppliers.');
  const q = quote(m, amount);
  const d = {
    id: `${m.id}-d${++m.seq}`,
    amount,
    fee: q.fee,
    supplier,
    drawnOn: today(m),
    due: addDays(today(m), RULES.cycleDays),
    repaid: 0,
    status: 'open',
    onTime: null,
    closedOn: null,
    stageAtDraw: m.stage,
  };
  m.drawings.push(d);
  m.pause.usedThisCycle = 0;
  addLog(m, 'Merchant', `Paid ${rupee(amount)} to ${supplier.name} from the credit line. Fee ${rupee(q.fee)}.`);
  return d;
}

function pause(m) {
  if (!openDrawings(m).length) throw new Error('There is nothing to repay, so there is nothing to pause.');
  if (isPaused(m)) throw new Error('Repayments are already paused.');
  if (m.pause.usedThisCycle >= RULES.maxPausesPerCycle) throw new Error('The pause for this cycle has already been used.');
  m.pause.until = addDays(today(m), RULES.pauseDays + 1);
  m.pause.usedThisCycle += 1;
  for (const d of openDrawings(m)) d.due = addDays(d.due, RULES.pauseDays);
  addLog(m, 'Collect agent', `Repayments paused for ${RULES.pauseDays} days at the merchant’s request. Due date moved; no extra charge.`);
  return { until: m.pause.until };
}

function graduate(m) {
  if (!readyToGraduate(m)) throw new Error('This merchant does not meet the graduation rules yet.');
  m.graduated = true;
  m.stage = 4;
  addLog(m, 'Graduate agent', 'Handed to the lender’s regular merchant-loan journey with a 90-day record.');
}

/** Simulate one more day of sales, sweeps and agent decisions. */
function advanceDay(m, { autoDraw = true } = {}) {
  const date = addDays(today(m), 1);
  const rng = makeRng(hashCode(m.id + date));
  const dow = new Date(date + 'T00:00:00Z').getUTCDay();

  if (!m.graduated) m.qrBoost = Math.min(0.3, m.qrBoost + 0.002);
  if (m.struggling) m.trendFactor = Math.min(1, m.trendFactor + 0.004);

  let qr = m.baseline * WEEKDAY_FACTOR[dow] * festivalLift(date) * (0.82 + rng() * 0.36) * (1 + m.qrBoost) * m.trendFactor;
  if (rng() < (m.trendFactor < 0.8 ? 0.15 : 0.035)) qr = 0;
  qr = Math.round(qr / 10) * 10;

  const day = { date, qr, sweep: 0 };
  m.history.push(day);
  if (m.history.length > 180) m.history.shift();

  if (!isPaused(m)) {
    let pool = Math.round(qr * RULES.sweepShare);
    for (const d of openDrawings(m).sort((a, b) => (a.drawnOn < b.drawnOn ? -1 : 1))) {
      if (pool <= 0) break;
      const take = Math.min(pool, d.amount + d.fee - d.repaid);
      d.repaid += take;
      day.sweep += take;
      pool -= take;
      if (d.repaid >= d.amount + d.fee) {
        d.status = 'repaid';
        d.closedOn = date;
        d.onTime = date <= d.due;
        addLog(m, 'Collect agent', `Cycle closed: ${rupee(d.amount + d.fee)} repaid ${d.onTime ? 'on time' : 'late'} from daily sales.`, date);
        promote(m, d);
      }
    }
  } else if (m.pause.until === addDays(date, 1)) {
    addLog(m, 'Collect agent', 'Pause ends tomorrow. Repayments restart from the next settlement.', date);
  }

  for (const d of openDrawings(m)) {
    if (d.status === 'open' && date > d.due) {
      d.status = 'overdue';
      addLog(m, 'Collect agent', `Drawing of ${rupee(d.amount)} is past due. New drawings are frozen; Munshi will call with a repayment plan.`, date);
    }
  }

  if (!m.graduated && m.stage === 0) {
    const ok = coachingDays(m) >= RULES.unlock.coachingDays && activeDays(m) >= RULES.unlock.activeDays && riskScore(m) >= RULES.unlock.minRisk;
    if (ok) {
      m.stage = 1;
      addLog(m, 'Underwrite agent', `Unlocked a ${rupee(limit(m))} starter line, sized to 30 days of cash flow.`, date);
    }
  }

  // Early warning: log once when it first appears.
  const warn = earlyWarnings(m);
  if (warn.length && !m._warned) {
    addLog(m, 'Collect agent', `Early warning: ${warn[0]}. Munshi offered a ${RULES.pauseDays}-day pause.`, date);
    m._warned = true;
  } else if (!warn.length) {
    m._warned = false;
  }

  if (readyToGraduate(m) && !m._readyLogged) {
    addLog(m, 'Graduate agent', 'Ready for the regular loan: three on-time cycles and QR sales above the bar.', date);
    m._readyLogged = true;
  }

  // Other shops in the programme use their lines now and then.
  if (autoDraw && m.stage >= 1 && !m.graduated && !hasOverdue(m) && available(m) >= 2000 && rng() < 0.12) {
    const amt = Math.floor((available(m) * (0.4 + rng() * 0.5)) / 500) * 500;
    if (amt >= 1000) draw(m, { amount: amt, supplierId: m.suppliers[Math.floor(rng() * m.suppliers.length)]?.id });
  }
}

function promote(m, closed) {
  if (!closed.onTime || m.graduated) return;
  if (m.stage >= 1 && m.stage < 3) {
    const atStage = m.drawings.filter((d) => d.status === 'repaid' && d.onTime && d.stageAtDraw === m.stage).length;
    if (atStage >= 1) {
      m.stage += 1;
      addLog(m, 'Underwrite agent', `Moved to the ${RULES.stageNames[m.stage]} step after an on-time cycle. Limit now ${rupee(limit(m))}.`, closed.closedOn);
    }
  }
}

function hashCode(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

function summary(m) {
  const score = riskScore(m);
  const t = today(m);
  return {
    id: m.id,
    shop: m.shop,
    owner: m.owner,
    city: m.city,
    category: m.category,
    lang: m.lang,
    stage: m.stage,
    stageName: RULES.stageNames[m.stage],
    graduated: m.graduated,
    todaySales: m.history[m.history.length - 1].qr,
    avgDaily: Math.round(avgDaily(m)),
    capacity: capacity(m),
    trend: Math.round(trend(m) * 100),
    riskScore: score,
    riskBand: riskBand(score),
    limit: limit(m),
    available: available(m),
    outstanding: outstanding(m),
    paused: isPaused(m),
    overdue: hasOverdue(m),
    warnings: earlyWarnings(m),
    ready: readyToGraduate(m),
    today: t,
  };
}

function detail(m) {
  const open = openDrawings(m)[0] || null;
  return {
    ...summary(m),
    daysOnPaytm: m.daysOnPaytm,
    coachingSince: m.coachingSince,
    coachingDays: coachingDays(m),
    suppliers: m.suppliers,
    history: m.history.slice(-90),
    drawings: m.drawings.slice().reverse(),
    openDrawing: open && { ...open, remaining: open.amount + open.fee - open.repaid },
    pauseUntil: isPaused(m) ? m.pause.until : null,
    canPause: !!openDrawings(m).length && !isPaused(m) && m.pause.usedThisCycle < RULES.maxPausesPerCycle,
    checklist: checklist(m),
    nextStep: nextStepText(m),
    onTimeCycles: onTimeCycles(m),
    onTimeRate: onTimeRate(m),
    volatility: Math.round(volatility(m) * 100),
    activeDays: activeDays(m),
    expectedDailySweep: Math.round(avgDaily(m) * RULES.sweepShare),
    log: m.log.slice(-40).reverse(),
    rules: {
      barCapacity: RULES.barCapacity,
      barDailySales: RULES.barCapacity / RULES.capacityShare,
      feeRate: RULES.feeRate,
      cycleDays: RULES.cycleDays,
      pauseDays: RULES.pauseDays,
      limits: RULES.limits,
      stageNames: RULES.stageNames,
    },
  };
}

function portfolio(merchants) {
  const active = merchants.filter((m) => !m.graduated);
  const closed = merchants.flatMap((m) => closedCycles(m));
  const feed = merchants
    .flatMap((m) => m.log.slice(-15).map((e) => ({ ...e, merchantId: m.id, shop: m.shop })))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 30);
  return {
    today: today(merchants[0]),
    inProgramme: active.length,
    withCredit: active.filter((m) => m.stage >= 1).length,
    bookOutstanding: merchants.reduce((s, m) => s + outstanding(m), 0),
    bookLimit: active.reduce((s, m) => s + limit(m), 0),
    onTimeRate: closed.length ? closed.filter((d) => d.onTime).length / closed.length : null,
    closedCycles: closed.length,
    earlyWarnings: merchants.filter((m) => earlyWarnings(m).length).length,
    ready: merchants.filter((m) => readyToGraduate(m)).length,
    graduated: merchants.filter((m) => m.graduated).length,
    stageCounts: [0, 1, 2, 3, 4].map((s) => merchants.filter((m) => m.stage === s).length),
    feed,
  };
}

module.exports = {
  RULES,
  rupee,
  summary,
  detail,
  portfolio,
  draw,
  pause,
  graduate,
  quote,
  advanceDay,
  readyToGraduate,
  earlyWarnings,
};
