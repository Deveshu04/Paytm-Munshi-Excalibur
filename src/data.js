'use strict';
/**
 * Synthetic merchant data for the Munshi prototype.
 * Every number here is invented for the demo. A real build would read
 * settlement history from Paytm's merchant payments systems.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 90;

// Small seeded random number generator, so every reset gives the same demo.
function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function addDays(iso, n) {
  return isoDate(new Date(new Date(iso + 'T00:00:00Z').getTime() + n * DAY_MS));
}

// Sunday = 0. Small shops sell more at weekends.
const WEEKDAY_FACTOR = [1.18, 0.9, 0.93, 0.95, 0.97, 1.05, 1.14];

// Diwali 2026 falls on 8 November; sales rise in the run-up.
const FESTIVALS = [{ date: '2026-11-08', before: 6, lift: 0.55 }];

function festivalLift(iso) {
  for (const f of FESTIVALS) {
    const diff = (new Date(f.date) - new Date(iso)) / DAY_MS;
    if (diff >= 0 && diff <= f.before) return 1 + f.lift * (1 - diff / (f.before + 1));
  }
  return 1;
}

const SUPPLIERS = {
  'Tea stall': [
    { id: 's-tea-1', name: 'Wagh Bakri distributor' },
    { id: 's-tea-2', name: 'Sanchi milk agent' },
    { id: 's-tea-3', name: 'Shree Ganesh biscuits wholesale' },
  ],
  'Vegetable vendor': [
    { id: 's-veg-1', name: 'Dubagga mandi arhtiya' },
    { id: 's-veg-2', name: 'Rafiq onion wholesale' },
  ],
  Kirana: [
    { id: 's-kir-1', name: 'HUL distributor' },
    { id: 's-kir-2', name: 'Fortune oil stockist' },
    { id: 's-kir-3', name: 'Siyaganj dry fruits wholesale' },
  ],
  'Mobile repair': [
    { id: 's-mob-1', name: 'Sitabuldi spares wholesale' },
    { id: 's-mob-2', name: 'Display panel supplier' },
  ],
  'Tiffin centre': [
    { id: 's-tif-1', name: 'Rice and dal wholesale' },
    { id: 's-tif-2', name: 'LPG distributor' },
  ],
  Tailor: [
    { id: 's-tai-1', name: 'Hathibari cloth merchant' },
    { id: 's-tai-2', name: 'Thread and buttons wholesale' },
  ],
  'Pan shop': [
    { id: 's-pan-1', name: 'Betel leaf wholesale' },
    { id: 's-pan-2', name: 'Cold drinks distributor' },
  ],
  'Fruit seller': [
    { id: 's-fru-1', name: 'Fruit market commission agent' },
    { id: 's-fru-2', name: 'Banana ripening chamber' },
  ],
  Bakery: [
    { id: 's-bak-1', name: 'Flour mill' },
    { id: 's-bak-2', name: 'Sugar and ghee wholesale' },
  ],
  Stationery: [
    { id: 's-sta-1', name: 'Notebook wholesale' },
    { id: 's-sta-2', name: 'Pens distributor' },
  ],
  'Flower seller': [{ id: 's-flo-1', name: 'Koyambedu flower market agent' }],
  Dairy: [
    { id: 's-dai-1', name: 'Parag milk depot' },
    { id: 's-dai-2', name: 'Paneer supplier' },
  ],
};

/**
 * Merchant definitions. `stage` is where each one sits on the credit ladder
 * at the start of the demo; `cycles` is how many starter cycles they have
 * already repaid on time.
 */
const MERCHANTS = [
  { id: 'm01', shop: 'Sharma Chai Point', owner: 'Ramesh Sharma', city: 'Indore', category: 'Tea stall', lang: 'hi', baseline: 1150, stage: 2, cycles: 1, openDraw: 5500, daysOnPaytm: 640, coachingDaysAgo: 48 },
  { id: 'm02', shop: 'Lakshmi Sabzi Bhandar', owner: 'Lakshmi Devi', city: 'Lucknow', category: 'Vegetable vendor', lang: 'hi', baseline: 920, stage: 1, cycles: 0, openDraw: 3500, daysOnPaytm: 410, coachingDaysAgo: 24 },
  { id: 'm03', shop: 'Patel Kirana', owner: 'Jignesh Patel', city: 'Indore', category: 'Kirana', lang: 'hi', baseline: 2050, stage: 3, cycles: 3, openDraw: 0, daysOnPaytm: 1210, coachingDaysAgo: 88, boost: 0.06 },
  { id: 'm04', shop: 'Ganesh Mobile Repair', owner: 'Ganesh Pawar', city: 'Nagpur', category: 'Mobile repair', lang: 'mr', baseline: 780, stage: 0, cycles: 0, openDraw: 0, daysOnPaytm: 150, coachingDaysAgo: 6 },
  { id: 'm05', shop: 'Anbu Tiffin Centre', owner: 'Anbu Selvam', city: 'Madurai', category: 'Tiffin centre', lang: 'ta', baseline: 1320, stage: 1, cycles: 0, openDraw: 4000, daysOnPaytm: 520, coachingDaysAgo: 21 },
  { id: 'm06', shop: 'Rupa Tailors', owner: 'Rupa Biswas', city: 'Siliguri', category: 'Tailor', lang: 'bn', baseline: 690, stage: 0, cycles: 0, openDraw: 0, daysOnPaytm: 330, coachingDaysAgo: 11 },
  { id: 'm07', shop: 'Kumar Pan Shop', owner: 'Suresh Kumar', city: 'Patna', category: 'Pan shop', lang: 'hi', baseline: 980, stage: 2, cycles: 1, openDraw: 7000, daysOnPaytm: 760, coachingDaysAgo: 52, struggling: true },
  { id: 'm08', shop: 'Sai Fruits', owner: 'Venkat Rao', city: 'Vijayawada', category: 'Fruit seller', lang: 'te', baseline: 1240, stage: 1, cycles: 0, openDraw: 0, daysOnPaytm: 290, coachingDaysAgo: 19 },
  { id: 'm09', shop: 'Noor Bakery', owner: 'Noor Jahan', city: 'Bhopal', category: 'Bakery', lang: 'hi', baseline: 1620, stage: 3, cycles: 2, openDraw: 9000, daysOnPaytm: 980, coachingDaysAgo: 71 },
  { id: 'm10', shop: 'Joshi Stationery', owner: 'Meena Joshi', city: 'Pune', category: 'Stationery', lang: 'mr', baseline: 1010, stage: 2, cycles: 1, openDraw: 0, daysOnPaytm: 450, coachingDaysAgo: 40 },
  { id: 'm11', shop: 'Balaji Flowers', owner: 'Balaji R', city: 'Chennai', category: 'Flower seller', lang: 'ta', baseline: 610, stage: 0, cycles: 0, openDraw: 0, daysOnPaytm: 95, coachingDaysAgo: 9 },
  { id: 'm12', shop: 'Gupta Dairy', owner: 'Anil Gupta', city: 'Kanpur', category: 'Dairy', lang: 'hi', baseline: 1880, stage: 2, cycles: 1, openDraw: 7000, daysOnPaytm: 1340, coachingDaysAgo: 45, boost: 0.04 },
];

function generateHistory(def, rng, today) {
  const history = [];
  const start = addDays(today, -(HISTORY_DAYS - 1));
  for (let i = 0; i < HISTORY_DAYS; i++) {
    const date = addDays(start, i);
    const dow = new Date(date + 'T00:00:00Z').getUTCDay();
    let qr = def.baseline * WEEKDAY_FACTOR[dow] * festivalLift(date) * (0.82 + rng() * 0.36);
    // Coached merchants move more of their sales to QR over time.
    const coachedFor = i - (HISTORY_DAYS - def.coachingDaysAgo);
    if (coachedFor > 0) qr *= 1 + Math.min(0.18, coachedFor * 0.0025) + (def.boost || 0);
    // A struggling shop: sales slide over the last two weeks.
    if (def.struggling && i >= HISTORY_DAYS - 14) qr *= 0.62;
    if (rng() < (def.struggling && i >= HISTORY_DAYS - 7 ? 0.3 : 0.035)) qr = 0;
    history.push({ date, qr: Math.round(qr / 10) * 10, sweep: 0 });
  }
  return history;
}

function seedMerchant(def, today) {
  const rng = makeRng(parseInt(def.id.slice(1), 10) * 7919);
  const history = generateHistory(def, rng, today);
  const suppliers = SUPPLIERS[def.category] || [];
  const m = {
    id: def.id,
    shop: def.shop,
    owner: def.owner,
    city: def.city,
    category: def.category,
    lang: def.lang,
    daysOnPaytm: def.daysOnPaytm,
    baseline: def.baseline,
    suppliers,
    coachingSince: addDays(today, -def.coachingDaysAgo),
    stage: def.stage,
    graduated: false,
    qrBoost: def.boost || 0,
    trendFactor: def.struggling ? 0.62 : 1,
    struggling: !!def.struggling,
    history,
    drawings: [],
    pause: { until: null, usedThisCycle: 0 },
    log: [],
    seq: 0,
  };

  const limits = [0, 5000, 10000, 15000];
  for (let c = 0; c < def.cycles; c++) {
    const drawnOn = addDays(today, -(def.coachingDaysAgo - 16 - c * 26));
    const stageAtTime = Math.min(3, 1 + c);
    const amount = Math.round((Math.min(limits[stageAtTime], def.baseline * 5) * (0.6 + rng() * 0.3)) / 500) * 500;
    const fee = Math.round(amount * 0.015);
    const payoff = addDays(drawnOn, 20 + Math.floor(rng() * 6));
    const repaidOn = payoff > today ? today : payoff;
    m.drawings.push({
      id: `${def.id}-d${++m.seq}`,
      amount,
      fee,
      supplier: suppliers[c % suppliers.length] || { id: 'other', name: 'Supplier' },
      drawnOn,
      due: addDays(drawnOn, 30),
      repaid: amount + fee,
      status: 'repaid',
      onTime: true,
      closedOn: repaidOn,
      stageAtDraw: stageAtTime,
    });
  }

  // One open drawing, with sweeps already taken on recent days.
  if (def.openDraw > 0) {
    const daysAgo = def.struggling ? 24 : 4 + Math.floor(rng() * 8);
    const drawnOn = addDays(today, -daysAgo);
    const fee = Math.round(def.openDraw * 0.015);
    const d = {
      id: `${def.id}-d${++m.seq}`,
      amount: def.openDraw,
      fee,
      supplier: suppliers[0] || { id: 'other', name: 'Supplier' },
      drawnOn,
      due: addDays(drawnOn, 30),
      repaid: 0,
      status: 'open',
      onTime: null,
      closedOn: null,
      stageAtDraw: def.stage,
    };
    for (const day of history) {
      if (day.date > drawnOn) {
        const sweep = Math.min(d.amount + d.fee - d.repaid, Math.round(day.qr * 0.2));
        day.sweep = sweep;
        d.repaid += sweep;
      }
    }
    if (d.repaid >= d.amount + d.fee) {
      d.repaid = d.amount + d.fee;
      d.status = 'repaid';
      d.onTime = true;
      d.closedOn = today;
    }
    m.drawings.push(d);
  }

  m.log.push({ date: m.coachingSince, actor: 'Munshi', text: `Started evening coaching for ${def.shop}.` });
  if (def.stage >= 1) m.log.push({ date: addDays(m.coachingSince, 15), actor: 'Underwrite agent', text: 'Unlocked a starter line, sized to 30 days of cash flow.' });
  for (const d of m.drawings) {
    m.log.push({ date: d.drawnOn, actor: 'Merchant', text: `Paid ₹${d.amount.toLocaleString('en-IN')} to ${d.supplier.name} from the credit line. Fee ₹${d.fee.toLocaleString('en-IN')}.` });
    if (d.status === 'repaid') m.log.push({ date: d.closedOn, actor: 'Collect agent', text: `Cycle closed: ₹${(d.amount + d.fee).toLocaleString('en-IN')} repaid on time from daily sales.` });
  }
  if (def.struggling) m.log.push({ date: addDays(today, -2), actor: 'Collect agent', text: 'Sales down sharply this week. Early warning raised.' });
  m.log.sort((a, b) => (a.date < b.date ? -1 : 1));
  return m;
}

function seedAll(today = isoDate(new Date())) {
  // Use yesterday as the last full day of sales.
  const last = addDays(today, -1);
  return MERCHANTS.map((def) => seedMerchant(def, last));
}

module.exports = { seedAll, addDays, isoDate, makeRng, WEEKDAY_FACTOR, festivalLift };
