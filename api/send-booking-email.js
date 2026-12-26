// Owner-only mail sender. Default: booking confirmation for chat bookings. mode 'raw' / 'status': CRM Email Marketing.
// The owner gets a BCC copy. copy_only:true sends just the owner's copy.
// Protected by REVIEW_CRON_SECRET. Body: { to, subject, preheader, title, intro, rows: [[label, value]], sections: [{title, items}] }
const { layout, card, section, list, esc, personalFrom } = require('./_email');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.REVIEW_CRON_SECRET || req.headers['x-cron-secret'] !== process.env.REVIEW_CRON_SECRET) return res.status(401).json({ error: 'Unauthorized' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const auth = { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' };
  // mode 'raw': CRM Email Marketing sends one finished email. Returns the Resend id.
  if (b.mode === 'raw') {
    if (b.copy_only) { const o = String(process.env.OWNER_EMAIL || ''); b.to = ((o.match(/<([^>]+)>/) || [])[1] || o.split(',')[0]).trim(); b.subject = '[Copy] ' + b.subject; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.to || '') || !b.subject || !b.html) return res.status(400).json({ error: 'to, subject and html are required' });
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: auth,
      body: JSON.stringify({ from: personalFrom(process.env.FROM_EMAIL), to: b.to, reply_to: process.env.OWNER_EMAIL || undefined, subject: b.subject, html: b.html, text: b.text, headers: b.headers,
        // Optional PDF attachments (e.g. a quotation): [{ filename, content: base64 }], max 2.
        attachments: Array.isArray(b.attachments) ? b.attachments.slice(0, 2).filter((x) => x && /\.pdf$/i.test(x.filename || '') && typeof x.content === 'string').map((x) => ({ filename: String(x.filename).slice(0, 80), content: x.content })) : undefined }) });
    const j = await r.json().catch(() => ({}));
    return res.status(r.ok ? 200 : 502).json(r.ok ? { id: j.id } : { error: j.message || ('Resend ' + r.status) });
  }
  // mode 'status': last event (delivered, opened, clicked, bounced, complained) for up to 20 Resend ids.
  if (b.mode === 'status') {
    const statuses = {}, errors = {};
    for (const id of (b.ids || []).slice(0, 20)) {
      const r = await fetch('https://api.resend.com/emails/' + encodeURIComponent(id), { headers: auth });
      const j = await r.json().catch(() => ({}));
      if (r.ok) statuses[id] = j.last_event || null; else errors[id] = r.status + ' ' + String(j.message || j.name || '').slice(0, 120);
    }
    return res.status(200).json({ statuses, errors });
  }
  // mode 'booking': the CRM asks for one of the deposit-policy emails for a booking:
  // kind 'deposit_request' | 'deposit_reminder' | 'confirmed'. The owner gets a BCC copy.
  if (b.mode === 'booking') {
    const bm = require('./_booking-mail');
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!/^[0-9a-f-]{36}$/i.test(String(b.id || ''))) return res.status(400).json({ error: 'Bad booking id' });
    const r0 = await fetch(`${process.env.SUPABASE_URL}/rest/v1/bookings?id=eq.${b.id}&select=id,price,amount_paid,scheduled_at,scheduled_end,extra_technician_ids,address_line1,notes,customer_notes,metadata,customer:customers(name,email,metadata),service:services(name),primary:technicians!bookings_technician_id_fkey(name),second:technicians!bookings_secondary_technician_id_fkey(name)`,
      { headers: { apikey: key, Authorization: `Bearer ${key}`, 'Accept-Profile': 'app' } });
    const [bk] = r0.ok ? await r0.json() : [];
    if (!bk) return res.status(404).json({ error: 'Booking not found' });
    // Price breakdown (owner, Dec 9 2026): line items saved by the CRM form. Separate request so a failure never blocks the email.
    try {
      const r1 = await fetch(`${process.env.SUPABASE_URL}/rest/v1/booking_line_items?booking_id=eq.${b.id}&select=name,quantity,unit_price,line_total,sort_order&order=sort_order.asc`,
        { headers: { apikey: key, Authorization: `Bearer ${key}`, 'Accept-Profile': 'app' } });
      if (r1.ok) bk.items = await r1.json();
    } catch (_) {}
    // Cleaners 3 and up. Separate request so a failure never blocks the email.
    try {
      const ids = (bk.extra_technician_ids || []).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
      const r2 = ids.length ? await fetch(`${process.env.SUPABASE_URL}/rest/v1/technicians?id=in.(${ids.join(',')})&select=name`,
        { headers: { apikey: key, Authorization: `Bearer ${key}`, 'Accept-Profile': 'app' } }) : null;
      if (r2 && r2.ok) bk.extra = await r2.json();
    } catch (_) {}
    const d = bm.fromBooking(bk);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email || '')) return res.status(200).json({ ok: false, error: 'This customer has no email' });
    const m = b.kind === 'confirmed' ? bm.confirmed(d) : b.kind === 'deposit_reminder' ? bm.depositReminder(d) : bm.depositRequest(d);
    const to = b.copy_only ? (((String(process.env.OWNER_EMAIL || '').match(/<([^>]+)>/) || [])[1]) || String(process.env.OWNER_EMAIL || '').split(',')[0]).trim() : d.email;
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: auth,
      body: JSON.stringify({ from: personalFrom(process.env.FROM_EMAIL), to, bcc: (!b.copy_only && process.env.OWNER_EMAIL) ? [process.env.OWNER_EMAIL] : undefined,
        reply_to: process.env.OWNER_EMAIL || undefined, subject: (b.copy_only ? '[Copy] ' : '') + m.subject, html: m.html }) });
    const j = await r.json().catch(() => ({}));
    return res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true, id: j.id, deposit: m.dep || null } : { ok: false, error: j.message || ('Resend ' + r.status) });
  }
  if (b.copy_only) { b.to = process.env.OWNER_EMAIL; b.subject = '[Copy] ' + b.subject; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.to || '')) return res.status(400).json({ error: 'Bad email' });
  const body = card(b.rows || []) + (b.sections || []).map((s) => section(s.title, list((s.items || []).map(esc)))).join('') + (b.outro ? `<p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#26372D;margin:24px 0 0;">${esc(b.outro)}</p>` : '');
  const html = layout({ preheader: b.preheader || '', badge: 'Booking confirmed', title: b.title || 'Your booking is confirmed', intro: esc(b.intro || ''), body });
  const text = [b.intro, ...(b.rows || []).map(([k, v]) => `${k}: ${v}`), ...(b.sections || []).flatMap((s) => ['', s.title, ...(s.items || []).map((i) => '- ' + i)]), '', b.outro || ''].join('\n');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: personalFrom(process.env.FROM_EMAIL), to: b.to, bcc: (!b.copy_only && process.env.OWNER_EMAIL) ? [process.env.OWNER_EMAIL] : undefined, reply_to: process.env.OWNER_EMAIL || undefined, subject: b.subject, html, text })
  });
  const out = await r.text();
  return res.status(r.ok ? 200 : 502).json({ ok: r.ok, resend: out.slice(0, 300) });
};
