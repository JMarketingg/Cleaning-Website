// Shared look for the customer emails: logo header, a details card, sections and the signature.
// The underscore keeps Vercel from treating this file as an API route.
const SIGNATURE = require('./_signature');

const C = { cream: '#F6F2EA', forest: '#344B38', ink: '#26372D', muted: '#4D5C50', beige: '#E6E3D5', white: '#FFFFFF' };
const FONT = 'font-family:Arial,Helvetica,sans-serif;';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Short booking reference the customer can quote when they text or call, e.g. TH-4K7Q2M.
function bookingRef() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return 'TH-' + s;
}

// First name with a capital first letter: "alan" or "ALAN" -> "Alan".
function firstName(n, fallback = 'there') {
  const w = String(n || '').trim().split(/\s+/)[0];
  return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : fallback;
}

function card(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:${C.cream};border-radius:12px;">` +
    rows.filter(([, v]) => v).map(([k, v], i) =>
      `<tr><td style="${FONT}padding:12px 16px;font-size:13px;color:${C.muted};width:38%;vertical-align:top;${i ? `border-top:1px solid ${C.beige};` : ''}">${esc(k)}</td>` +
      `<td style="${FONT}padding:12px 16px;font-size:15px;font-weight:bold;color:${C.ink};vertical-align:top;${i ? `border-top:1px solid ${C.beige};` : ''}">${esc(v)}</td></tr>`).join('') +
    '</table>';
}

function section(title, html) {
  return `<h2 style="${FONT}font-size:17px;color:${C.ink};margin:28px 0 10px;">${esc(title)}</h2>${html}`;
}

function list(items, numbered) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">` +
    items.map((t, i) => `<tr><td style="${FONT}vertical-align:top;padding:4px 10px 4px 0;font-size:15px;font-weight:bold;color:${C.forest};">${numbered ? (i + 1) + '.' : '&#10003;'}</td>` +
      `<td style="${FONT}padding:4px 0;font-size:15px;line-height:1.5;color:${C.ink};">${t}</td></tr>`).join('') + '</table>';
}

function button(href, text) {
  return `<a href="${esc(href)}" style="${FONT}display:inline-block;background:${C.forest};color:${C.white};padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:15px;">${esc(text)}</a>`;
}

// The whole email. badge is the small line above the headline, e.g. "Booking confirmed".
function layout({ preheader, badge, title, intro, body }) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:${C.cream};">
<div style="display:none;max-height:0;overflow:hidden;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${C.white};border-radius:16px;overflow:hidden;">
<tr><td style="padding:22px 28px;border-bottom:1px solid ${C.beige};"><a href="https://tidyhausph.com"><img src="https://tidyhausph.com/images/email-signature-logo.png" width="150" height="56" alt="TidyHaus Home Cleaning" style="display:block;border:0;width:150px;height:56px;"></a></td></tr>
<tr><td style="padding:28px;${FONT}color:${C.ink};">
<p style="${FONT}margin:0 0 6px;font-size:12px;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;color:${C.forest};">${esc(badge)}</p>
<h1 style="${FONT}margin:0 0 12px;font-size:26px;line-height:1.25;color:${C.ink};">${esc(title)}</h1>
<p style="${FONT}margin:0 0 22px;font-size:15px;line-height:1.6;color:${C.muted};">${intro}</p>
${body}
${SIGNATURE}
</td></tr></table>
<p style="${FONT}font-size:12px;color:${C.muted};margin:16px 0 0;">TidyHaus Home Cleaning &middot; Serving Makati &amp; BGC, Metro Manila</p>
</td></tr></table></body></html>`;
}

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

// Reads "Tue, Nov 10, 2026" and "9:00 AM to 1:00 PM (about 4 hours)" into start and end times
// (Manila time, written as UTC like 20261110T010000Z). Returns null if we can't read them.
function cleanTimes(date, time) {
  const d = String(date).match(/([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (\d{4})/);
  const t = String(time).match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*to\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!d || !t || MONTHS[d[1]] == null) return null;
  // Manila is UTC+8 all year (no daylight saving).
  const utc = (h, m, ap) => new Date(Date.UTC(+d[3], MONTHS[d[1]], +d[2], (+h % 12) + (/p/i.test(ap) ? 12 : 0) - 8, +m))
    .toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return { start: utc(t[1], t[2], t[3]), end: utc(t[4], t[5], t[6]) };
}

const CAL_TITLE = 'TidyHaus cleaning';
const CAL_DETAILS = 'Your TidyHaus cleaning. Questions? Text or call +63 992 309 5621.';

// "Add to Google Calendar" link. Returns '' if the date or time can't be read.
function calendarLink(date, time, address) {
  const c = cleanTimes(date, time);
  if (!c) return '';
  const q = new URLSearchParams({ action: 'TEMPLATE', text: CAL_TITLE, dates: `${c.start}/${c.end}`, details: CAL_DETAILS, location: address || '' });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}

// Link to /api/calendar, which returns a calendar file that iPhone (Apple Calendar) and Outlook open.
function icsLink(date, time, address) {
  if (!cleanTimes(date, time)) return '';
  return 'https://tidyhausph.com/api/calendar?' + new URLSearchParams({ date, time, address: address || '' }).toString();
}

// The calendar file itself (.ics).
function icsFile(date, time, address) {
  const c = cleanTimes(date, time);
  if (!c) return '';
  const txt = (v) => String(v).replace(/[\;,]/g, (x) => '\\' + x).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TidyHaus//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${c.start}-${Math.random().toString(36).slice(2)}@tidyhausph.com`, `DTSTAMP:${stamp}`,
    `DTSTART:${c.start}`, `DTEND:${c.end}`, `SUMMARY:${txt(CAL_TITLE)}`, `DESCRIPTION:${txt(CAL_DETAILS)}`,
    `LOCATION:${txt(address || '')}`, 'BEGIN:VALARM', 'TRIGGER:-PT12H', 'ACTION:DISPLAY', `DESCRIPTION:${txt(CAL_TITLE)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

// How to pay. The QR for the method the customer picked comes first; the others are listed below it.
const PAY = {
  gcash: { name: 'GCash', qr: 'th-gcash-q7m2.png', lines: ['Account name: TidyHaus (JI**H M.)', 'Number: 0992 309 5621'] },
  maya: { name: 'Maya', qr: 'th-maya-p3v8.png', lines: ['Account name: Jiyah Monahan', 'Number: 0992 309 5621'] },
  wise: { name: 'Wise', link: 'https://wise.com/pay/me/jiyahalejandrom', lines: ['Wisetag: @jiyahalejandrom', 'Account name: Jiyah Monahan (TidyHaus)', 'Pay in PHP using the Wise app or the link below'] },
  paypal: { name: 'PayPal', link: 'https://www.paypal.me/JiyahMonahan/', lines: ['PayPal: paypal.me/JiyahMonahan', 'Account name: Jiyah Monahan (TidyHaus)', 'Pay in PHP using the PayPal link below'] },
  bank: { name: 'Bank transfer (InstaPay / QR Ph)', qr: 'th-maribank-k4x9.png', lines: ['Bank: MariBank', 'Account name: Jiyah Monahan', 'Scan the QR from any bank or e-wallet app'] }
};
function payKey(method) {
  const m = String(method || '').toLowerCase();
  if (/maya/.test(m)) return 'maya';
  if (/wise/.test(m)) return 'wise';
  if (/paypal/.test(m)) return 'paypal';
  if (/bank|instapay|qr ph/.test(m)) return 'bank';
  return 'gcash';
}
// lead (optional, HTML): replaces "Please pay ₱X before your visit", e.g. for a deposit.
function paymentBlock(method, price, ref, lead) {
  const k = payKey(method), main = PAY[k];
  const P = (t, x) => `<p style="${FONT}margin:0 0 6px;font-size:15px;line-height:1.55;color:${C.ink};${x || ''}">${t}</p>`;
  const o = Object.keys(PAY).filter((x) => x !== k).map((x) => PAY[x].name);
  const others = o.length > 1 ? o.slice(0, -1).join(', ') + ' or ' + o[o.length - 1] : o.join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:${C.cream};border-radius:12px;"><tr><td style="padding:18px 20px;">` +
    P(`${lead || `Please pay <strong>${esc(price)}</strong> on the day, before or after the cleaning`}.`) +
    P(`<strong>${esc(main.name)}</strong>`, 'margin-top:10px;') +
    main.lines.map((l) => P(esc(l), `color:${C.muted};`)).join('') +
    (main.qr ? `<img src="https://tidyhausph.com/images/pay/${main.qr}" width="260" alt="${esc(main.name)} QR code" style="display:block;width:260px;max-width:100%;height:auto;border:0;margin:12px 0;border-radius:10px;">` : '') +
    (main.link ? `<p style="margin:12px 0;">${button(main.link, 'Pay with ' + main.name)}</p>` : '') +
    P(`In the payment note, put ${ref ? `<strong>${esc(ref)}</strong> or ` : ''}your name. No need to send a screenshot: we'll confirm by email once we receive it.`) +
    P(`Prefer ${esc(others)}? Just reply and we'll send those details.`, `font-size:13px;color:${C.muted};margin-top:8px;`) +
    '</td></tr></table>';
}

// Sender name for all emails: "TidyHaus Home Cleaning" (owner, Nov 28 2026; no personal name).
function personalFrom(from) {
  const f = String(from || '');
  const addr = (f.match(/<([^>]+)>/) || [])[1] || f.trim();
  return addr ? `TidyHaus Home Cleaning <${addr}>` : f;
}

module.exports = { personalFrom, firstName, paymentBlock, esc, bookingRef, card, section, list, button, layout, calendarLink, icsLink, icsFile, cleanTimes };
