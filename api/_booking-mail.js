// Booking emails that follow the deposit policy (Nov 2026):
//   1. depositRequest: "Pay your deposit to reserve your date" (sent when the owner confirms a request)
//   2. depositReminder: nudge when the deposit isn't paid yet
//   3. confirmed: "You're all set" (sent when the owner marks the deposit paid in the CRM)
// The underscore keeps Vercel from treating this file as an API route.
const mail = require('./_email');

const DEPOSIT_PCT = 25;
const DAY = 24 * 3600 * 1000;
const peso = (n) => '₱' + Math.round(Number(n) || 0).toLocaleString('en-US');

// 25% of the price, rounded UP to the next ₱50. Booking less than 24 hours ahead: the full amount.
function depositFor(price, startIso, now = Date.now()) {
  const p = Math.max(0, Math.round(Number(price) || 0));
  const start = startIso ? Date.parse(startIso) : NaN;
  const full = !Number.isNaN(start) && start - now < DAY;
  const deposit = full ? p : Math.min(p, Math.ceil((p * DEPOSIT_PCT) / 100 / 50) * 50);
  return { price: p, deposit, rest: p - deposit, full };
}

const P = (t) => `<p style="font-family:Arial,Helvetica,sans-serif;margin:0 0 8px;font-size:15px;line-height:1.6;color:#26372D;">${t}</p>`;

// The cancellation policy, written the same way everywhere (emails, website, terms).
const POLICY = [
  `Pay ${DEPOSIT_PCT}% to reserve your date. Booking less than 24 hours ahead? Pay in full.`,
  'Cancel or move your date 24 hours or more before: free.',
  'Cancel less than 24 hours before, or not home: the deposit is not refunded.',
  'If we cancel: full refund.'
];
function policySection() {
  return mail.section('Cancellation policy', mail.list(POLICY.map(mail.esc)));
}


// Notes the customer sees: drop office-only lines (other times they picked, how they found us, contact
// preference, policy, photos, promo, price/payment echoes) and say the equipment line plainly.
function customerNotes(n) {
  const HIDE = /^(times that work|heard about us|preferred contact|policy|photos|promo|price|payment|email|ref|size)\b/i;
  const lines = String(n || '').split(/\n+/).map((l) => l.trim()).filter((l) => l && !HIDE.test(l));
  const crew = Number((lines.join('\n').match(/^cleaners:\s*(\d)/im) || [])[1] || 1);
  // "Cleaners: 2 (+₱300, finish faster)" → "2 cleaners"; equipment line in plain words; one line each, joined with " · ".
  return lines.map((l) => /^cleaners:/i.test(l) ? (crew > 1 ? crew + ' cleaners' : '')
    : /^equipment:/i.test(l) ? (/own equipment|bring/i.test(l) && !/use my/i.test(l) ? (crew > 1 ? 'Your cleaners bring' : 'Your cleaner brings') + ' all equipment and supplies' : 'We\'ll use your equipment and supplies')
    : l.replace(/\s*\(\+?₱[\d,]+[^)]*\)/g, '')).filter(Boolean).join(' · ');
}
const qty = (d) => [
  ['Date', d.date], ['Time', d.time], ['Address', d.address], ['Service', d.service], ['Size', d.size]
];

// "Pay ₱800 now" box with the QR code for the method they picked.
function payBox(d, amount, lead) {
  return mail.paymentBlock(d.payment, peso(amount), d.ref, lead);
}

// Price breakdown, one row per item (owner, Dec 9 2026). Only when the CRM saved line items.
function breakdown(d) {
  const items = d.items || [];
  if (items.length < 2) return '';
  const rows = items.map((x) => [String(x.name) + (Number(x.quantity) > 1 ? ' ×' + Number(x.quantity) : ''), (Number(x.line_total) < 0 ? '−' : '') + peso(Math.abs(Number(x.line_total)))]);
  rows.push(['Total', peso(d.price)]);
  return mail.section('Price breakdown', mail.card(rows));
}
function depositRequest(d) {
  const dep = depositFor(d.price, d.start);
  const first = mail.firstName(d.name);
  const subject = dep.full ? `Pay to book your TidyHaus cleaning on ${d.date}` : `Reserve your date: ${peso(dep.deposit)} deposit for ${d.date}`;
  const html = mail.layout({
    preheader: dep.full ? `Your cleaning is less than 24 hours away, so the full ${peso(dep.price)} is paid to book.` : `Pay ${peso(dep.deposit)} to reserve ${d.date}. The rest is paid on the day, before or after the cleaning.`,
    badge: 'Almost booked',
    title: `Your price is ready, ${first}!`,
    intro: dep.full
      ? `Your cleaning is less than 24 hours away, so the <strong>full amount (${peso(dep.price)})</strong> is paid to book it. <strong>Your date is reserved once we receive it.</strong>`
      : `To reserve your date, please pay a <strong>${DEPOSIT_PCT}% deposit of ${peso(dep.deposit)}</strong>. <strong>Your date is only held once the deposit is paid.</strong> The rest (${peso(dep.rest)}) is paid on the day, before or after the cleaning, by ${REST_METHODS}.`,
    body: mail.card([...qty(d), ['Price', peso(dep.price)], [dep.full ? 'Pay now (full amount)' : `Deposit now (${DEPOSIT_PCT}%)`, peso(dep.deposit)],
      dep.full ? ['', ''] : ['Rest, on the day', peso(dep.rest)], ['Reference', d.ref], ['Notes', customerNotes(d.notes)]]) +
      breakdown(d) +
      mail.section(dep.full ? 'How to pay' : 'How to pay your deposit', payBox(d, dep.deposit,
        dep.full ? `Please pay <strong>${mail.esc(peso(dep.deposit))}</strong> to book` : `Please pay your <strong>${mail.esc(peso(dep.deposit))} deposit within 24 hours</strong> to reserve your date`)) +
      (overtimeLine(d) ? mail.section('If more time is needed', P(overtimeLine(d))) : '') +
      policySection() +
      P('By paying the deposit, you agree to our cancellation policy. Full terms: <a href="https://tidyhausph.com/terms-of-service" style="color:#344B38;font-weight:bold;">tidyhausph.com/terms-of-service</a>') +
      mail.section('Questions?', P('Reply to this email, message us on <a href="viber://chat?number=%2B639923095621" style="color:#344B38;font-weight:bold;">Viber</a>, or text or call us at <a href="tel:+639923095621" style="color:#344B38;font-weight:bold;">+63 992 309 5621</a>.'))
  });
  return { subject, html, dep };
}

function depositReminder(d) {
  const dep = depositFor(d.price, d.start, Date.parse(d.requested_at || '') || Date.now());
  const first = mail.firstName(d.name);
  const html = mail.layout({
    preheader: `Your date isn't reserved yet. Pay ${peso(dep.deposit)} to keep it.`,
    badge: 'Your date is not reserved yet',
    title: `Still want your cleaning on ${d.date}, ${first}?`,
    intro: `We haven't received your ${dep.full ? 'payment' : 'deposit'} yet, so <strong>your date is not reserved</strong>. Please pay <strong>${peso(dep.deposit)}</strong> to keep it. Already paid? No need to send a screenshot. We'll confirm as soon as we receive it.`,
    body: mail.card([...qty(d), [dep.full ? 'Pay now' : 'Deposit', peso(dep.deposit)], ['Reference', d.ref]]) +
      mail.section('How to pay', payBox(d, dep.deposit, `Please pay <strong>${mail.esc(peso(dep.deposit))}</strong> to reserve your date`)) +
      mail.section('Changed your plans?', P('No problem. Just reply and let us know, and we\'ll free up the date.'))
  });
  return { subject: `Your appointment is NOT reserved yet: ${d.date}`, html };
}

// Overtime note. Skipped for per-unit services (aircon, sofa/mattress/carpet).
// How the balance is paid: no cash (owner, Dec 5 2026).
const REST_METHODS = 'GCash, Maya or bank transfer (no cash, please)';

function overtimeLine(d) {
  if (/aircon|sofa|mattress|carpet|upholster/i.test(d.service || '')) return '';
  const h = Number(d.hours) || 0;
  const inc = h ? `Your price includes up to <strong>${h % 1 ? h.toFixed(1) : h} hour${h === 1 ? '' : 's'}</strong> of cleaning, and most cleanings finish within that. ` : 'Most cleanings finish within the included time. ';
  return `${inc}Only if your place needs extra time, it's <strong>₱125 for each extra 30 minutes, per cleaner (₱250 an hour)</strong>, and we'll always ask you first.`;
}


// What we'll clean, per service (owner, Dec 14 2026): an aircon booking no longer shows the house checklist.
// Source: the inclusions on the CRM call sheet (public/calls.html).
function svcKind(d) {
  const s = String(d.service || '');
  if (/aircon/i.test(s)) return 'aircon';
  if (/sofa|mattress|carpet|upholster/i.test(s)) return 'sofa';
  if (/grease/i.test(s)) return 'grease';
  if (/construction/i.test(s)) return 'postcon';
  if (/move/i.test(s)) return 'move';
  if (/airbnb|rental/i.test(s)) return 'airbnb';
  if (/office/i.test(s)) return 'office';
  if (/party/i.test(s)) return 'party';
  if (/deep/i.test(s)) return 'deep';
  return 'regular';
}
const HOUSE = [
  '<strong>Living areas:</strong> dust shelves and surfaces, wipe tables, sweep and mop, tidy up, take out the trash',
  '<strong>Kitchen:</strong> wipe the counters, clean the sink, wipe the outside of appliances, sweep and mop',
  '<strong>Bedrooms:</strong> dust, make beds, wipe mirrors, sweep and mop',
  '<strong>Bathrooms:</strong> clean the toilet, sink and shower, wipe mirrors and counters, sweep and mop'
];
const CLEAN = {
  regular: HOUSE,
  deep: HOUSE.concat([
    '<strong>Deep clean extras:</strong> scrub tiles and grout, clean behind and under furniture, baseboards, doors and light switches',
    'Inside the microwave, dust blinds, spot-clean marks on walls, inside windows and glass we can reach without a ladder'
  ]),
  move: [
    'A full clean of the empty place, floors edge to edge',
    'Inside every cabinet, closet and drawer',
    'Walls, doors and fixtures wiped',
    'Kitchen and bathrooms top to bottom, grout scrubbed',
    'Trash taken out'
  ],
  airbnb: [
    'A full clean between stays',
    'Bathroom and kitchen reset',
    'Linen change from your supply, beds made hotel-style',
    'Restock toilet paper, soap and guest supplies you leave for us',
    'Check for left items or damage, with photos',
    'Trash out and a guest-ready final check'
  ],
  party: HOUSE.concat([
    '<strong>After the party:</strong> collect trash, bottles, cans, plates and cups',
    'Wash leftover dishes, glasses and utensils',
    'Remove spills and wipe sticky chairs, tables and sofas'
  ]),
  office: [
    'Desks and workstations wiped (we don\'t touch papers or computers)',
    'Pantry cleaned',
    'Restrooms cleaned and refilled from your supplies',
    'Meeting rooms and reception',
    'Floors swept or vacuumed and mopped',
    'All bins emptied'
  ],
  aircon: [
    'We test the unit and take photos before we start',
    'Filters washed and dried',
    'Coil and blower (fan) cleaned',
    'Drain pan and drain cleared',
    'Cover and front wiped',
    'Split type: the indoor and outdoor unit are always cleaned together',
    'We test it again after: cooling and no dripping'
  ],
  sofa: [
    'Vacuum, then shampoo and stain treatment',
    'Steam and extraction to lift the dirt',
    'Blower drying, so it dries in about 4 to 8 hours',
    'Old stains may only fade, but we always do our best'
  ],
  grease: [
    'Grease and solids scooped out of the trap',
    'Trap and baffles scraped and scrubbed',
    'Waste bagged and taken out',
    'The area around the trap cleaned'
  ],
  postcon: HOUSE.concat([
    '<strong>After construction:</strong> remove fine dust from surfaces, floors, windows and fixtures',
    'Paint drips and cement marks on floors and glass, as much as can be removed safely'
  ])
};
function cleanTitle(d) { const k = svcKind(d); return k === 'aircon' || k === 'sofa' || k === 'grease' ? "What's included" : "What we'll clean"; }
// A booking can carry its own list (metadata.clean_list), for places the usual list doesn't fit, like a studio.
function cleanList(d) { return (d.clean_list || []).length ? d.clean_list.map((t) => mail.esc(t)) : CLEAN[svcKind(d)] || HOUSE; }
function beforeList(d) {
  const k = svcKind(d), out = [
    "If your building needs a gate pass, work permit or our team's name or ID, please arrange it before the visit. Reply if you need our details.",
    "For safety, give door codes in person or leave them with your building's guard or reception, not by message."
  ];
  if (k === 'aircon') out.push('Please clear the space around the unit and make sure there is a power outlet and water nearby. For a split type, we need safe access to the outdoor unit (balcony or service area).');
  else if (k === 'sofa') out.push('Please clear the items on the sofa, mattress or carpet. It will need about 4 to 8 hours to dry, so plan not to use it right away.');
  else out.push('Put away valuables and anything you don\'t want us to move.');
  return out;
}

function confirmed(d) {
  const paid = Number(d.amount_paid) || 0, rest = Math.max(0, (Number(d.price) || 0) - paid);
  const first = mail.firstName(d.name);
  const cal = mail.calendarLink(d.date, d.time, d.address), ics = mail.icsLink(d.date, d.time, d.address);
  const html = mail.layout({
    preheader: `Confirmed: ${d.service} on ${d.date}, ${d.time}.`,
    badge: 'Booking confirmed',
    title: `You're all set, ${first}!`,
    intro: `${paid > 0 ? `We received your ${rest ? 'deposit' : 'payment'}, so your` : 'Your'} cleaning is <strong>confirmed</strong>${d.ref ? `. Your booking reference is <strong style="white-space:nowrap;">${mail.esc(d.ref)}</strong>` : ''}.`,
    body: mail.card([...qty(d), d.cleaners ? ['Your cleaner' + (d.cleaners.includes(' & ') ? 's' : ''), d.cleaners] : ['', ''], ['Price', peso(d.price)], paid > 0 ? ['Paid', peso(paid)] : ['', ''], rest ? [paid > 0 ? 'Rest, on the day' : 'To pay, on the day', peso(rest)] : ['', ''], ['Payment', d.payment], ['Notes', customerNotes(d.notes)]]) +
      (rest ? mail.section(paid > 0 ? 'Paying the rest' : 'Payment', payBox(d, rest, `Please pay ${paid > 0 ? 'the rest' : 'the total'}, <strong>${mail.esc(peso(rest))}</strong>, on the day (before or after the cleaning) by ${REST_METHODS}`)) : '') +
      (overtimeLine(d) ? mail.section('If more time is needed', P(overtimeLine(d))) : '') +
      (cal ? `<p style="margin:16px 0 0;">${mail.button(cal, 'Google Calendar')}&nbsp; ${mail.button(ics, 'Apple or Outlook calendar')}</p>` : '') +
      mail.section(cleanTitle(d), mail.list(cleanList(d)) + ((d.clean_list || []).length ? '' : P('See the full list at <a href="https://tidyhausph.com/#checklist" style="color:#344B38;font-weight:bold;">tidyhausph.com</a>.'))) +
      mail.section('Before we arrive', mail.list(beforeList(d))) +
      policySection() +
      mail.section('Our promise', P("Before your cleaner leaves, you check the work together. If anything on the checklist was missed, we fix it right then, before you sign off.")) +
      mail.section('Thank you for choosing us', P('Every 10th cleaning is ₱500 off. You can also ask for the same cleaner next time.')) +
      mail.section('Happy with your clean?', P('A quick Google review helps other families in Metro Manila find us. Thank you!') +
        `<p style="margin:10px 0 0;">${mail.button('https://g.page/r/CVupIA7gzCvJEBM/review', 'Leave us a Google review')}</p>`) +
      mail.section('Need to change something?', P('Reply to this email, message us on <a href="viber://chat?number=%2B639923095621" style="color:#344B38;font-weight:bold;">Viber</a>, or text or call us at <a href="tel:+639923095621" style="color:#344B38;font-weight:bold;">+63 992 309 5621</a>.'))
  });
  return { subject: `Confirmed: your TidyHaus cleaning on ${d.date}`, html };
}

// A CRM booking -> the fields the emails use.
function fromBooking(b) {
  const m = b.metadata || {};
  const fmt = (t, o) => new Date(t).toLocaleString('en-US', { timeZone: 'Asia/Manila', ...o });
  const date = b.scheduled_at ? fmt(b.scheduled_at, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const tm = (t) => fmt(t, { hour: 'numeric', minute: '2-digit' });
  const size = (String(b.notes || '').match(/^Size:\s*(.+)$/mi) || [])[1] || '';
  return {
    id: b.id, name: b.customer && b.customer.name, email: b.customer && b.customer.email,
    service: (b.service && b.service.name) || m.service || 'Cleaning', date,
    time: b.scheduled_at ? tm(b.scheduled_at) + (b.scheduled_end ? ' to ' + tm(b.scheduled_end) : '') : '',
    start: b.scheduled_at, hours: b.scheduled_at && b.scheduled_end ? Math.round((Date.parse(b.scheduled_end) - Date.parse(b.scheduled_at)) / 1800000) / 2 : 0, address: b.address_line1, size, price: Number(b.price) || 0, amount_paid: Number(b.amount_paid) || 0,
    items: (Array.isArray(b.items) ? b.items : []).filter((x) => x && x.name && Number(x.line_total)),
    payment: m.payment || '', notes: b.customer_notes || '', ref: /^TH-[A-Z0-9]{6}$/.test(m.ref || '') ? m.ref : '',
    clean_list: Array.isArray(m.clean_list) ? m.clean_list.map(String) : [],
    requested_at: m.deposit_requested_at || null,
    ref_code: (b.customer && b.customer.metadata && b.customer.metadata.ref_code) || '',
    // First names only, e.g. "Maribel & Belladona".
    cleaners: [b.primary, b.second, ...(b.extra || [])].filter((t) => t && t.name).map((t) => String(t.name).trim().replace(/\s+/g, ' ')).join(' & ').replace(/ & (?=.* & )/g, ', ')
  };
}

module.exports = { DEPOSIT_PCT, POLICY, depositFor, policySection, depositRequest, depositReminder, confirmed, fromBooking, peso };
