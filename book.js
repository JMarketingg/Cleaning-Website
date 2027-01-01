(function () {
  var PHONE = '+639923095621';

  var form = document.getElementById('booking');
  var steps = Array.prototype.slice.call(form.querySelectorAll('.bk-step'));
  var bar = document.getElementById('bk-bar');
  var count = document.getElementById('bk-count');
  var backBtn = document.getElementById('bk-back');
  var nextBtn = document.getElementById('bk-next');
  var NEXT_TEXT = nextBtn ? nextBtn.textContent : 'Continue';
  var errorBox = document.getElementById('bk-error');
  var current = 0;

  function value(name) {
    var el = form.elements[name];
    if (!el) return '';
    if (el.length !== undefined && el.tagName !== 'SELECT') {
      for (var i = 0; i < el.length; i++) if (el[i].checked) return el[i].value;
      return '';
    }
    return (el.value || '').trim();
  }
  function label(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.dataset.label || el.value : '';
  }

  // Steps that only apply to some answers are skipped.
  // Unit number + building, e.g. "Unit 12B, Joya South Tower, Rockwell".
  function fullAddress() { var u = value('unit'), b = value('building'); return u && b ? 'Unit ' + u.replace(/^unit\s*/i, '') + ', ' + b : b; }
  function isAircon() { return value('service') === 'aircon'; }
  function isSofa() { return value('service') === 'sofa'; }
  function isGrease() { return value('service') === 'greasetrap'; }
  // Services priced per item (aircon units; sofas, mattresses and carpets; grease trap) have their own step.
  function isItems() { return isAircon() || isSofa() || isGrease(); }
  function itemLabel() { return isSofa() ? 'Items' : isGrease() ? 'Grease trap' : 'Aircon'; }
  function applies(step) {
    // Item services skip the place, size and how-often questions.
    if (isItems()) return step.dataset.skipAircon !== 'true' && (!step.dataset.only || step.dataset.only === value('service'));
    var only = step.dataset.only;
    if (!only) return true;
    if (only === 'aircon' || only === 'sofa' || only === 'greasetrap') return false;
    var isOffice = value('place') === 'office';
    return only === 'office' ? isOffice : !isOffice;
  }
  // Aircon: units, prices and a short summary like "1 split, 1 window (1 inverter or over 1.5HP); outdoor unit: On the balcony".
  var AC = { window: 800, split: 1500, bigWindow: 200, bigSplit: 300 }; // inverter: window ₱1,000, split ₱1,800
  function acCounts() { return { w: Number(value('ac_window')) || 0, s: Number(value('ac_split')) || 0, b: Number(value('ac_big')) || 0 }; }
  function acPrice() {
    var c = acCounts();
    var bs = Math.min(c.b, c.s), bw = Math.min(c.b - bs, c.w);
    return c.w * AC.window + c.s * AC.split + bs * AC.bigSplit + bw * AC.bigWindow;
  }
  function acText() {
    var c = acCounts(), bits = [];
    if (c.s) bits.push(c.s + ' split type');
    if (c.w) bits.push(c.w + ' window type');
    return bits.join(', ') + (c.b ? ' (' + c.b + ' inverter or over 1.5HP)' : '') + (c.s ? '; outdoor unit: ' + label('ac_outdoor') : '');
  }

  // Sofa, mattress and carpet (partner prices, owner Nov 25 2026). Minimum ₱2,000 per booking.
  var SOFA = { sf_2: ['2-seater sofa', 1500], sf_3: ['3-seater sofa', 2200], sf_4: ['4-seater sofa', 2900], sf_5: ['5-seater sofa', 3600], sf_6: ['6-seater sofa', 4200],
    ch_dining: ['dining chair', 500], ch_office: ['office chair', 600], ch_accent: ['accent chair', 850], ch_recliner: ['reclining chair', 1200],
    mt_single: ['single mattress', 1000], mt_double: ['double mattress', 1800], mt_queen: ['queen mattress', 2400], mt_king: ['king mattress', 3000],
    cp_small: ['small carpet', 1000], cp_medium: ['medium carpet', 1800], cp_large: ['large carpet', 2800], pet_bed: ['pet bed', 600] };
  var AO_SOFA = { sf_2: 1, sf_3: 1, sf_4: 1, mt_single: 1, mt_double: 1, mt_queen: 1, mt_king: 1 };
  function aoSofaTotal() { var t = 0; Object.keys(AO_SOFA).forEach(function (k) { t += Math.max(0, Math.floor(Number(value('ao_' + k)) || 0)) * SOFA[k][1]; }); return t; }
  var SOFA_MIN = 2000, FLOOR_CARPET_SQFT = 40;
  function sofaSqft() { return Math.max(0, Math.min(5000, Math.round(Number(value('cp_floor_sqft')) || 0))); }
  function sofaSubtotal() {
    var t = 0;
    Object.keys(SOFA).forEach(function (k) { t += (Number(value(k)) || 0) * SOFA[k][1]; });
    return t + sofaSqft() * FLOOR_CARPET_SQFT;
  }
  function sofaPrice() { var t = sofaSubtotal(); return t ? Math.max(SOFA_MIN, t) : 0; }
  function sofaText() {
    var bits = [];
    Object.keys(SOFA).forEach(function (k) { var n = Number(value(k)) || 0; if (n) bits.push(n + ' ' + SOFA[k][0] + (n > 1 ? 's' : '')); });
    if (sofaSqft()) bits.push(sofaSqft() + ' sq ft floor carpet');
    return bits.join(', ');
  }
  // Grease trap (owner, Dec 5 2026): home/condo ₱1,200; restaurant/commercial from ₱2,500 (final price after we check).
  var GREASE = { home: 1200, commercial: 2500 };
  function greasePrice() { return GREASE[value('gt_type')] || 0; }
  function greaseText() { return value('gt_type') === 'commercial' ? 'Restaurant / commercial (starting price, final after we check the trap)' : value('gt_type') ? 'Home or condo' : ''; }
  function itemPrice() { return isSofa() ? sofaPrice() : isGrease() ? greasePrice() : acPrice(); }
  function itemText() { return isSofa() ? sofaText() : isGrease() ? greaseText() : acText(); }

  var validators = {
    sofa: function () { if (!sofaSubtotal()) return 'Pick at least one item to clean.'; },
    greasetrap: function () { if (!value('gt_type')) return 'Pick the type of place.'; },
    area: function () {
      if (!value('area')) return 'Pick your area.';
      if (value('area') === 'other' && !value('area_other')) return 'Pick your city.';
    },
    service: function () { if (!value('service')) return 'Pick a service.'; },
    place: function () { if (!value('place')) return 'Pick the type of place.'; },
    size: function () {
      if (!value('bedrooms')) return 'Pick the floor area.';
      if (!value('bathrooms')) return 'Pick the number of bathrooms.';
    },
    office: function () { if (!value('office_size')) return 'Pick the size of the office.'; },
    frequency: function () { if (!value('frequency')) return 'Pick how often.'; },
    payment: function () { if (!value('payment')) return 'Pick how you want to pay.'; },
    aircon: function () {
      var c = acCounts();
      if (!c.w && !c.s) return 'Pick how many aircon units.';
      if (c.s && !value('ac_outdoor')) return 'Tell us where the outdoor unit is.';
    },
    when: function () {
      if (requestMode()) { var need = reqNeed(); if (need > 0 && isOtherOpen()) return 'Tell us what days and times work for you.'; return need > 0 ? 'Select ' + need + ' more time' + (need > 1 ? 's' : '') + ' to continue.' : ''; }
      var d = value('date');
      if (!d) return 'Pick a date.';
      if (d < form.elements.date.min) return 'We need at least 12 hours\' notice. Please pick a later date.';
      if (!value('time')) return 'Pick an open start time.';
      if (openStarts.indexOf(Number(value('time'))) === -1) return 'That time is taken. Pick another time or date.';
    },
    contact: function () {
      if (!value('name')) return 'Enter your name.';
      var phone = value('phone').replace(/[\s()-]/g, '');
      // Philippine mobile, or an international number with + (expats, OFWs).
      var ph = /^(\+?63|0)9\d{9}$/.test(phone);
      var intl = /^\+(?!63)\d{8,15}$/.test(phone);
      if (!ph && !intl) return 'Enter a mobile number like 0917 123 4567, or an international number starting with +.';
      var email = value('email');
      if (!email) return 'Add your email so we can send your confirmation.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Check your email address.';
      var pref = value('contact_pref');
      if ((pref === 'viber' || pref === 'whatsapp') && !/^\+?\d{10,15}$/.test(value('contact_number').replace(/[\s()-]/g, ''))) return 'Enter your ' + (pref === 'viber' ? 'Viber' : 'WhatsApp') + ' number.';
    },
    details: function () {
      if (!value('unit')) return 'Add your unit or floor number.';
      if (!value('building')) return 'Add your building and street.';
      if (photoBusy) return 'Wait a moment, your photos are still uploading.';
      // Deep cleaning only: ask for photos once; they can choose to send them later.
      if (value('service') === 'postcon' && !photoCount && !photosLater) {
        var pbox = document.getElementById('bk-photo-ask'); if (pbox) pbox.hidden = false;
        return 'Post-construction: please add photos so we can confirm your price, or choose to send them later.';
      }
      if (value('service') === 'deep' && !photoCount && !photosLater) {
        var box = document.getElementById('bk-photo-ask'); if (box) box.hidden = false;
        return 'Please add photos, or choose to send them later.';
      }
    }
  };

  // first=true on page load: don't move focus, so the page doesn't jump down to the form.
  function show(i, first) {
    steps.forEach(function (s, j) { s.hidden = j !== i; });
    current = i;
    var visible = steps.filter(applies);
    var pos = visible.indexOf(steps[i]) + 1;
    count.textContent = 'Step ' + pos + ' of ' + visible.length;
    if (window.thTrack) window.thTrack('quote_step', pos + '. ' + steps[i].getAttribute('data-key'));
    bar.style.width = Math.round((pos / visible.length) * 100) + '%';
    backBtn.hidden = i === 0;
    var last = i === steps.length - 1;
    nextBtn.hidden = last;
    nextBtn.disabled = false; nextBtn.textContent = NEXT_TEXT;
    if (steps[i].dataset.key === 'when') syncWhenMode();
    if (steps[i].dataset.key === 'details') renderTeam();
    errorBox.textContent = '';
    if (last) buildSummary();
    if (!first) saveProgressSoon();
    var heading = steps[i].querySelector('.bk-question');
    if (heading && !first) {
      heading.focus({ preventScroll: true });
      // Keep the top of the form in view when moving between steps.
      var top = form.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.5) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function move(dir) {
    var i = current + dir;
    while (i > 0 && i < steps.length - 1 && !applies(steps[i])) i += dir;
    show(i);
  }

  nextBtn.addEventListener('click', function () {
    var check = validators[steps[current].dataset.key];
    var problem = check && check();
    if (problem) {
      errorBox.textContent = problem;
      try { errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      return;
    }
    if (steps[current].dataset.key === 'contact') sendLead();
    move(1);
  });
  backBtn.addEventListener('click', function () { move(-1); });

  // Choosing an option card moves on by itself, like the reference flow.
  form.addEventListener('change', function (e) {
    var step = steps[current];
    if (e.target.type !== 'radio' || step.dataset.auto !== 'true') return;
    if (e.target.name === 'area' && e.target.value === 'other') {
      syncAreaOther(); form.elements.area_city.focus();
      return;
    }
    // Weekly or every 2 weeks: stay on this step so they can see the prepaid package option.
    if (!validators[step.dataset.key]()) move(1);
  });
  form.elements.area_other.addEventListener('input', function () {
    form.querySelector('input[name="area"][value="other"]').checked = true;
  });

  function formatDate(iso) {
    var parts = iso.split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  // Estimated price per visit, by service and floor area (owner, Dec 12 2026: priced by sqm).
  // The 'bedrooms' field now holds the size tier: studio = up to 30 sqm, 1 = 31-50, 2 = 51-70, 3 = 71-100, 4+ = 101-150.
  // Regular Cleaning (value 'standard': condos, houses, apartments) and Airbnb use standard prices. Move-in/out costs more than deep (empty unit, inside cabinets). Offices are quoted by hand.
  var OFFICE_PRICES = { small: 1500, medium: 2500, large: 3800 };
  var PRICES = {
    // Dec 12 2026 sqm prices. 71+ sqm regular and 51+ sqm deep/move include 2 cleaners.
    // Before: standard 1300/1500/1900/2500/3100, deep 1900/2400/3000/3800/4600, move 2500/3000/3800/4800/5800 (+₱300 for a 2nd cleaner).
    standard: { studio: 1400, '1': 1700, '2': 2200, '3': 2800, '4+': 3400 },
    deep: { studio: 2200, '1': 2800, '2': 3800, '3': 4800, '4+': 6200 },
    move: { studio: 2500, '1': 3200, '2': 4300, '3': 5400, '4+': 7000 },
    // Post-construction (owner, Dec 7 2026; market ₱60–75/sqm). Price includes 2 cleaners.
    postcon: { studio: 3000, '1': 3500, '2': 4500, '3': 6000, '4+': 7500 }
  };
  // Party cleaning (before or after) is priced like a deep clean.
  var PRICE_TABLE = { standard: 'standard', airbnb: 'standard', deep: 'deep', move: 'move', party: 'deep', postcon: 'postcon' };

  // Added for each bathroom after the first.
  var EXTRA_BATHROOM = { '2': 300, '3+': 600 };

  // Discount per visit for regular cleaning: a percent (owner, Dec 9 2026). Not on the travel fee.
  // Prepaid package stays off (owner, Dec 1 2026).
  var DISCOUNTS = {
    weekly: { pct: 10, label: '10% weekly discount' },
    biweekly: { pct: 5, label: '5% every-2-weeks discount' }
  };

  // Travel fee by city (owner, Dec 4 2026). Makati: free. BGC: ₱100 (owner, Dec 7 2026). The cleaner keeps the whole fee.
  var BGC_FEE = 100;
  function travelFee() {
    if (value('area') === 'bgc') return BGC_FEE;
    if (value('area') !== 'other') return 0;
    var s = form.elements.area_city, o = s && s.options[s.selectedIndex];
    return o ? Number(o.getAttribute('data-fee')) || 0 : 0;
  }
  form.addEventListener('change', function (e) {
    if (e.target.name !== 'area_city') return;
    var v = e.target.value;
    form.elements.area_other.value = v === 'other' ? 'Outside Metro Manila' : v;
    var box = document.getElementById('bk-area-other'), note = document.getElementById('bk-far-note');
    if (v === 'other' && !note && box) { note = document.createElement('p'); note.id = 'bk-far-note'; note.className = 'bk-hint'; note.innerHTML = 'We may not reach your area yet. <a href="https://m.me/61595598907795" target="_blank" rel="noopener">Message us</a> first and we\'ll let you know.'; box.after(note); }
    if (note) note.hidden = v !== 'other';
  });

  // Optional add-ons; each checkbox has its own price (data-price). Inside cabinets is already part of move-in/out.
  // Organizing and decluttering is ₱350 per hour per cleaner, minimum 2 hours (owner, Dec 15 2026).
  var ORGANIZE_RATE = 350;
  function addonItems() {
    var moving = value('service') === 'move' || value('service') === 'postcon';
    var items = Array.prototype.slice.call(form.querySelectorAll('input[name="addon"]:checked'))
      .filter(function (el) { return !(moving && el.value === 'cabinets'); })
      .map(function (el) { return { label: el.dataset.label, price: Number(el.dataset.price) || 300 }; });
    if (isItems()) return [];
    var cw = Number(value('curtain_windows')) || 0;
    if (cw) items.push({ label: 'Curtain vacuuming (' + cw + (cw === 1 ? ' window' : ' windows') + ')', price: cw * 300 });
    var h = Number(value('organize_hours')) || 0;
    if (h) items.push({ label: 'Organizing and decluttering (' + h + (h === 1 ? ' hour' : ' hours') + ')', price: h * ORGANIZE_RATE });
    // Aircon as an add-on to a cleaning (owner, Dec 7 2026): same prices as the aircon service.
    var acs = Number(value('addon_ac_split')) || 0, acw = Number(value('addon_ac_window')) || 0;
    if (acs) items.push({ label: 'Aircon cleaning, split type (' + acs + (acs === 1 ? ' unit' : ' units') + ')', price: acs * 1500 });
    if (acw) items.push({ label: 'Aircon cleaning, window type (' + acw + (acw === 1 ? ' unit' : ' units') + ')', price: acw * 800 });
    // Sofa and mattress as add-ons to a cleaning (owner, Dec 8 2026): same per-item prices, no ₱2,000 minimum.
    Object.keys(AO_SOFA).forEach(function (k) { var n = Math.max(0, Math.floor(Number(value('ao_' + k)) || 0)); if (n) items.push({ label: SOFA[k][0].charAt(0).toUpperCase() + SOFA[k][0].slice(1) + ' cleaning' + (n > 1 ? ' x' + n : ''), price: n * SOFA[k][1] }); });
    return items;
  }
  function addons() { return addonItems().map(function (a) { return a.label; }); }
  function addonTotal() { return addonItems().reduce(function (t, a) { return t + a.price; }, 0); }
  function addonText() { return addons().length ? addons().join(', ') + ' (+' + peso(addonTotal()) + ')' : ''; }

  // Promo codes: amount off the first visit only.
  // FIRSTCLEAN ends Dec 15, 2026, 11:59 PM Manila (owner, Dec 1).
  var PROMO_END = { FIRSTCLEAN: Date.parse('2026-12-15T23:59:59+08:00') };
  // WELCOME10 (owner, Dec 9 2026): 10% off the first cleaning, not the transportation fee. Only shared in the 10-day email for now.
  var PROMOS = { FIRSTCLEAN: { off: 200, label: 'FIRSTCLEAN: ₱200 off your first cleaning (until Dec 15)' },
    WELCOME10: { pct: 10, label: 'WELCOME10: 10% off your first cleaning' } };
  function promoEnded(code) { return PROMO_END[code] && Date.now() > PROMO_END[code]; }
  function promo() {
    var code = (form.elements.promo && form.elements.promo.value || '').trim().toUpperCase();
    if (promoEnded(code)) return null;
    return PROMOS[code] ? { code: code, off: PROMOS[code].off || 0, pct: PROMOS[code].pct || 0, label: PROMOS[code].label } : null;
  }

  // Price text like "₱1,500" or "₱1,300 (FIRSTCLEAN: ₱200 off your first cleaning, then ₱1,500 per visit)".
  function estimatedPrice() {
    if (isItems()) { var ip = itemPrice(); return ip ? peso(ip) + ' (' + itemText() + (isSofa() && sofaSubtotal() < SOFA_MIN ? '; minimum booking ' + peso(SOFA_MIN) : '') + ')' : ''; }
    var amount;
    if (value('place') === 'office') {
      // Office prices (owner, Nov 24 2026): small ₱1,500, medium ₱2,500, large ₱3,800.
      amount = OFFICE_PRICES[value('office_size')];
      if (!amount) return '';
      amount += addonTotal(); // add-ons work for offices too (owner, Dec 8 2026)
    } else {
      var table = PRICES[PRICE_TABLE[value('service')]];
      if (!table) return '';
      amount = table[value('bedrooms')];
      if (!amount) return '';
      amount += EXTRA_BATHROOM[value('bathrooms')] || 0;
      amount += addonTotal();
    }
    amount += teamFee();
    var notes = [];
    var perVisit = amount;
    var discount = DISCOUNTS[value('frequency')];
    if (discount) {
      perVisit = amount - Math.round(amount * discount.pct / 100);
      notes.push(discount.label + ', regular ' + peso(amount));
    }
    // Outside Makati: a travel fee on every visit (not discounted).
    if (travelFee()) {
      perVisit += travelFee();
      notes.push(peso(travelFee()) + ' transportation fee');
    }
    var p = promo();
    if (!p) return peso(perVisit) + (notes.length ? ' (' + notes.join('; ') + ')' : '');
    notes.unshift(p.label + ', then ' + peso(perVisit) + ' per visit');
    var off = p.pct ? Math.round((perVisit - (travelFee() || 0)) * p.pct / 100) : p.off;
    return peso(Math.max(0, perVisit - off)) + ' (' + notes.join('; ') + ')';
  }
  function peso(n) { return '₱' + n.toLocaleString('en-PH'); }

  function summaryLines() {
    var isOffice = value('place') === 'office';
    var area = value('area') === 'other' ? value('area_other') : label('area');
    var lines = [
      ['Area', area],
      ['Service', label('service')],
      isItems() ? ['', ''] : ['Place', label('place')],
      isItems() ? [itemLabel(), itemText()] : isOffice ? ['Size', label('office_size')] : ['Size', label('bedrooms') + ', ' + label('bathrooms') + (Number(value('sqm')) ? ', about ' + Number(value('sqm')) + ' sqm' : '')],
      ['How often', isItems() ? 'One time' : label('frequency')],
      requestMode() ? ['Times that work', reqText()] : ['Date', formatDate(value('date'))],
      requestMode() ? ['', ''] : ['Time', label('time')],
      ['Name', value('name')],
      ['Mobile', value('phone')]
    ];
    if (value('building')) lines.push(['Address', fullAddress()]);
    if (value('email')) lines.push(['Email', value('email')]);
    lines.push(['Equipment', label('equipment')]);
    if (addonText()) lines.push(['Add-ons', addonText()]);
    if (teamText()) lines.push(['Team', teamText().replace(/^Cleaners: /, '')]);
    if (allNotes()) lines.push(['Notes', allNotes()]);
    lines.push(['Payment', label('payment')]);
    if (promo()) lines.push(['Promo code', promo().code]);
    return lines;
  }

  function buildSummary() {
    // Estimated price in its own box. The owner confirms the final price before the customer pays the deposit.
    var price = estimatedPrice();
    var cut = price.indexOf(' (');
    document.getElementById('bk-total-amount').textContent = price ? (cut === -1 ? price : price.slice(0, cut)) : 'Quote by message';
    document.getElementById('bk-total-note').textContent = price
      ? (isItems() ? 'about ' + hoursText(durationMinutes()) : (promo() ? 'first cleaning' : 'per visit') + ' · includes up to ' + hoursText(durationMinutes()) + ' of cleaning') + (cut === -1 ? '' : ' · ' + price.slice(cut + 2, -1))
      : "Office prices depend on the space. We'll send your price.";
    var lines = summaryLines();
    var list = document.getElementById('bk-summary');
    list.innerHTML = '';
    lines.filter(function (l) { return l[0]; }).forEach(function (l) {
      var dt = document.createElement('dt');
      dt.textContent = l[0];
      var dd = document.createElement('dd');
      dd.textContent = l[1];
      list.appendChild(dt);
      list.appendChild(dd);
    });
  }

  // Add-ons are for homes; inside cabinets is already part of move-in/out.
  function syncAddons() {
    var box = document.getElementById('bk-addons');
    if (box) { box.hidden = isItems(); box.style.display = box.hidden ? 'none' : ''; }
    var cab = document.getElementById('bk-addon-cab');
    if (cab) cab.hidden = value('service') === 'move' || value('service') === 'postcon';
  }
  function syncSqm() { var w = document.getElementById('bk-sqm-wrap'); if (w) w.hidden = true; } // Dec 12 2026: the size step is now in sqm
  form.addEventListener('change', syncSqm); syncSqm();
  form.addEventListener('change', syncAddons);
  function syncPackage() { var b = document.getElementById('bk-pkg'); if (b) b.hidden = true; } // prepaid package off for now
  form.addEventListener('change', syncPackage);
  syncAddons();

  var submitBtn = document.getElementById('bk-submit');
  var statusBox = document.getElementById('bk-status');
  // Copy of the request for the CRM's Quote Requests list. It never blocks the
  // customer: the emails from /api/quote are the main record.
  var CRM_URL = 'https://tidyhaus-crm.vercel.app/api/quote';
  // Links from our Messenger replies end in ?from=messenger. Read once when the page loads.
  var CHANNEL = new URLSearchParams(window.location.search).get('from') === 'messenger' ? 'messenger' : 'website';
  // Step 2 (contact) saves a lead right away, so we can call back even if the rest isn't finished.
  var leadId = null, leadSent = '';
  function sendLead() {
    var key = value('name') + '|' + value('phone') + '|' + value('email');
    if (leadSent === key || value('website')) return;
    leadSent = key;
    var area = value('area') === 'other' ? value('area_other') : label('area');
    try {
      fetch(CRM_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: 'lead', name: value('name'), phone: value('phone'), email: value('email'), area: area, channel: CHANNEL, ref: sourceRef(), vid: readVid() }) })
        .then(function (r) { return r.json(); }).then(function (d) { if (d && d.id) { leadId = d.id; saveProgressSoon(); } }).catch(function () {});
    } catch (e) {}
    if (window.thTrack) window.thTrack('quote_step', 'lead_saved');
  }
  // After step 2, save each answer as they go, so a customer who stops still leaves what they picked.
  var STEP_NAMES = { aircon: 'aircon details', sofa: 'sofa, mattress and carpet items', greasetrap: 'grease trap', area: 'area', contact: 'contact', service: 'service', place: 'type of place', size: 'size', office: 'office size',
    frequency: 'how often', when: 'date and time', payment: 'payment', details: 'address and details', review: 'review (last step, did not press Send)' };
  function sendProgress(useBeacon) {
    if (!leadId || value('website')) return;
    var visible = steps.filter(applies), pos = visible.indexOf(steps[current]) + 1;
    var isOffice = value('place') === 'office';
    var body = { stage: 'lead', progress: true, lead_id: leadId, phone: value('phone'), name: value('name'),
      last_step: 'step ' + pos + ' of ' + visible.length + ' (' + (STEP_NAMES[steps[current].dataset.key] || steps[current].dataset.key) + ')',
      service: label('service'), place: isItems() ? (itemLabel() + ': ') + itemText() : label('place'),
      bedrooms: isOffice || isItems() ? '' : label('bedrooms'), bathrooms: isOffice || isItems() ? '' : label('bathrooms'), office_size: isOffice ? label('office_size') : '',
      frequency: label('frequency'), date: value('date'), time: label('time'), building: fullAddress(),
      notes: [prefText(), value('payment') ? 'Payment: ' + label('payment') : '', addonText() ? 'Add-ons: ' + addonText() : '', allNotes()].filter(Boolean).join('\n') };
    try { fetch(CRM_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(function () {}); } catch (e) {}
  }
  var progressTimer = null;
  function saveProgressSoon() { clearTimeout(progressTimer); progressTimer = setTimeout(sendProgress, 800); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') sendProgress(); });
  // How they first found us (saved by track.js). Falls back to the page before this one.
  function sourceRef() {
    try { var v = (localStorage.getItem('th_src') || '').split('|'); if (v[1] && Date.now() - v[0] < 30 * 864e5) return v.slice(1).join('|'); } catch (e) {}
    return document.referrer;
  }
  function readVid() { try { return localStorage.getItem('th_vid') || ''; } catch (e) { return ''; } }

  // Tap-to-add notes: picked chips go into the notes sent with the booking.
  var chips = [].slice.call(document.querySelectorAll('#bk-chips .bk-chip'));
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      var ph = document.getElementById('bk-pest-hint');
      if (ph) ph.hidden = !chips.some(function (x) { return /cockroach/i.test(x.textContent) && x.getAttribute('aria-pressed') === 'true'; });
    });
  });
  // How did you hear about us? (one choice; tap again to clear)
  var heard = [].slice.call(document.querySelectorAll('#bk-heard .bk-chip'));
  heard.forEach(function (c) {
    c.addEventListener('click', function () {
      var on = c.getAttribute('aria-pressed') !== 'true';
      heard.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });
  function heardText() { var c = heard.filter(function (x) { return x.getAttribute('aria-pressed') === 'true'; })[0]; return c ? 'Heard about us: ' + c.textContent : ''; }
  // Preferred contact: Email or SMS use what they typed; Viber and WhatsApp ask for that number.
  function syncPref() {
    var pref = value('contact_pref'), box = document.getElementById('bk-pref-num');
    if (!box) return;
    var need = pref === 'viber' || pref === 'whatsapp';
    box.hidden = !need;
    if (need) {
      document.getElementById('bk-pref-num-label').textContent = 'Your ' + (pref === 'viber' ? 'Viber' : 'WhatsApp') + ' number';
      if (!form.elements.contact_number.value) form.elements.contact_number.value = value('phone');
    }
  }
  form.addEventListener('change', function (e) { if (e.target.name === 'contact_pref') syncPref(); });
  // Keep the Viber/WhatsApp number in step with the mobile number until they change it themselves.
  var lastPhone = '';
  form.elements.phone.addEventListener('input', function () {
    var n = form.elements.contact_number;
    if (n && (!n.value || n.value === lastPhone)) n.value = value('phone');
    lastPhone = value('phone');
  });
  // "Somewhere else" shows the city box only when picked.
  function syncAreaOther() { var b = document.getElementById('bk-area-other'); if (b) b.hidden = value('area') !== 'other'; }
  form.addEventListener('change', function (e) { if (e.target.name === 'area') syncAreaOther(); });
  syncAreaOther();
  function prefText() {
    var pref = value('contact_pref');
    if (!pref) return '';
    var names = { email: 'Email', sms: 'SMS', viber: 'Viber', whatsapp: 'WhatsApp' };
    return 'Preferred contact: ' + names[pref] + (pref === 'viber' || pref === 'whatsapp' ? ' (' + value('contact_number') + ')' : '');
  }
  // Add-on descriptions open when the add-on is picked.
  function syncAddonDesc() {
    [].forEach.call(document.querySelectorAll('.bk-addon-desc'), function (p) {
      var k = p.getAttribute('data-for'), el = form.querySelector('input[name="addon"][value="' + k + '"]');
      p.hidden = el ? !el.checked : !(Number(value(k)) > 0);
    });
  }
  form.addEventListener('change', function (e) { if (e.target.name === 'addon' || e.target.name === 'curtain_windows' || e.target.name === 'organize_hours' || e.target.name === 'addon_ac_split' || e.target.name === 'addon_ac_window') syncAddonDesc(); });
  function allNotes() { return [chipNotes(), value('notes')].filter(Boolean).join('. '); }
  function chipNotes() {
    return chips.filter(function (c) { return c.getAttribute('aria-pressed') === 'true'; }).map(function (c) { return c.textContent; }).join(', ');
  }

  // Optional photos (up to 10), shrunk on the phone and uploaded to the CRM with the lead.
  var photoBusy = 0, photoCount = 0, photosLater = false;
  var laterBtn = document.getElementById('bk-photo-later');
  if (laterBtn) laterBtn.addEventListener('click', function () {
    photosLater = true; document.getElementById('bk-photo-ask').hidden = true; errorBox.textContent = ''; move(1);
  });
  var photoInput = document.getElementById('bk-photo-input');
  var photoGrid = document.getElementById('bk-photo-grid');
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1600, w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { reject(new Error('That file is not a photo.')); };
      img.src = url;
    });
  }
  if (photoInput) photoInput.addEventListener('change', function () {
    var files = Array.prototype.slice.call(photoInput.files || []).slice(0, Math.max(0, 10 - photoCount));
    photoInput.value = '';
    files.forEach(function (f) {
      var tile = document.createElement('div');
      tile.innerHTML = '<img alt="Your photo" src="' + URL.createObjectURL(f) + '"><span>Uploading…</span>';
      photoGrid.appendChild(tile); photoBusy++; photoCount++;
      shrink(f).then(function (data) {
        return fetch(CRM_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'photo', lead_id: leadId, phone: value('phone'), image: data }) })
          .then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.ok) throw new Error(d.error || 'Upload failed'); }); });
      }).then(function () { tile.querySelector('span').textContent = '✓'; },
        function (e) { tile.querySelector('span').textContent = 'Failed'; photoCount--; errorBox.textContent = e.message; })
        .then(function () { photoBusy--; });
    });
  });
  function syncPhotoHint() {
    var h = document.getElementById('bk-photo-hint'); if (!h) return;
    if (value('service') === 'postcon') { h.textContent = 'Post-construction: add photos of every room (dust, paint, cement) so we can confirm your price before you pay.'; return; }
    var big = ['deep', 'move'].indexOf(value('service')) !== -1;
    h.textContent = big ? 'Recommended for deep cleaning: add a few photos of the kitchen, bathroom and living room so we can confirm your price.'
      : 'A few photos of the kitchen, bathroom and living room help us confirm your price, especially if your place hasn\'t been cleaned in a while.';
  }
  form.addEventListener('change', syncPhotoHint);
  function sendToCrm() {
    var isOffice = value('place') === 'office';
    var extra = [];
    if (value('email')) extra.push('Email: ' + value('email'));
    if (estimatedPrice()) extra.push('Price: ' + estimatedPrice());
    extra.push('Payment: ' + label('payment'));
    extra.push('Equipment: ' + label('equipment'));
    if (teamText()) extra.push(teamText());
    if (addonText()) extra.push('Add-ons: ' + addonText());
    if (photoCount) extra.push('Photos: ' + photoCount + ' (in the CRM)');
    else if (photosLater) extra.push('Photos: optional, may send later (OK to confirm without)');
    if (promo()) extra.push('Promo: ' + promo().code + (promo().referral ? ' (referral)' : ''));
    if (heardText()) extra.push(heardText());
    if (prefText()) extra.push(prefText());
    if (form.elements.same_cleaner && form.elements.same_cleaner.checked) extra.push('Same cleaner: yes, if possible (returning customer)');
    if (form.elements.package && form.elements.package.checked && !document.getElementById('bk-pkg').hidden) extra.push('Package: 4 visits prepaid (5% off)');
    if (document.getElementById('bk-policy') && document.getElementById('bk-policy').checked) extra.push('Policy: agreed to the cancellation policy (25% deposit, 24-hour notice)');
    var body = {
      name: value('name'),
      phone: value('phone'),
      area: value('area') === 'other' ? value('area_other') : label('area'),
      service: label('service'),
      place: isItems() ? (itemLabel() + ': ') + itemText() : label('place'),
      bedrooms: isOffice || isItems() ? '' : label('bedrooms'),
      bathrooms: isOffice || isItems() ? '' : label('bathrooms'),
      office_size: isOffice ? label('office_size') : '',
      frequency: label('frequency'),
      date: requestMode() ? (picks[0] ? picks[0].d : '') : value('date'),
      time: requestMode() ? reqText() : label('time'),
      building: fullAddress(),
      notes: [allNotes(), requestMode() ? 'Times that work (confirm one): ' + reqText() : ''].concat(extra).filter(Boolean).join('\n'),
      channel: CHANNEL,
      stage: 'hot', lead_id: leadId, email: value('email'), vid: readVid(),
      ref: sourceRef()
    };
    try {
      fetch(CRM_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true })
        .catch(function () {});
    } catch (e) {}
  }

  // Until the email service is set up, Submit opens a pre-filled text message instead.
  var serverReady = false;
  fetch('/api/quote').then(function (r) { return r.json(); })
    .then(function (d) { serverReady = Boolean(d && d.ready); }, function () {});
  function textFallback() {
    var text = 'Hi TidyHaus! I would like a quote.\n' +
      summaryLines().filter(function (l) { return l[0]; }).map(function (l) { return l[0] + ': ' + l[1]; }).join('\n');
    window.location.href = 'https://wa.me/' + PHONE.replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
  }

  // The equipment choice rides along in the notes, so it reaches the owner, the CRM and the cleaner.
  function notesWithEquipment() {
    return ['Equipment: ' + label('equipment'), teamText(), (form.elements.same_cleaner && form.elements.same_cleaner.checked) ? 'Same cleaner: yes, if possible (returning customer)' : '', (form.elements.package && form.elements.package.checked && !document.getElementById('bk-pkg').hidden) ? 'Package: 4 visits prepaid (5% off)' : '', addonText() ? 'Add-ons: ' + addonText() : '', photoCount ? 'Photos: ' + photoCount + ' (in the CRM)' : (photosLater ? 'Photos: optional, may send later (OK to confirm without)' : ''), prefText(), heardText(), allNotes()].filter(Boolean).join('\n');
  }

  var sending = false;
  submitBtn.addEventListener('click', function () {
    if (sending) return;
    var agree = document.getElementById('bk-policy');
    if (agree && !agree.checked) {
      statusBox.className = 'bk-status is-error';
      statusBox.textContent = 'Please tick the box to agree to the cancellation policy.';
      return;
    }
    if (!serverReady) {
      textFallback();
      return;
    }
    var isOffice = value('place') === 'office';
    var payload = {
      area: value('area') === 'other' ? value('area_other') : label('area'),
      service: label('service'),
      place: label('place'),
      size: isItems() ? itemText() : isOffice ? label('office_size') : label('bedrooms') + ', ' + label('bathrooms'),
      frequency: label('frequency'),
      payment: label('payment'),
      promo: promo() ? promo().code : '',
      date: requestMode() ? 'One of the times below' : formatDate(value('date')),
      time: requestMode() ? reqText() : label('time'),
      name: value('name'),
      phone: value('phone'),
      email: value('email'),
      building: fullAddress(),
      notes: (requestMode() ? 'Times that work (confirm one): ' + reqText() + '\n' : '') + notesWithEquipment(),
      price: estimatedPrice(),
      policy: 'Agreed to the cancellation policy (25% deposit, 24-hour notice) on the booking form',
      website: value('website')
    };
    sending = true;
    sendToCrm();
    submitBtn.disabled = true;
    statusBox.className = 'bk-status';
    statusBox.textContent = 'Sending your request…';
    fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return r.ok && d.ok; }); })
      .then(function (ok) {
        if (!ok) throw new Error('failed');
        statusBox.classList.add('is-ok');
        statusBox.textContent = payload.email
          ? 'Thank you! We got your request. We\'ll text or call you soon to confirm one of your times and your final price.'
          : 'Thank you! We got your request. We\'ll text or call you soon to confirm one of your times and your final price.';
        submitBtn.hidden = true;
        backBtn.hidden = true;
        if (window.thTrack) window.thTrack('quote_send', label('service'));
      })
      .catch(function () {
        submitBtn.disabled = false;
        sending = false;
        statusBox.classList.add('is-error');
        statusBox.textContent = "Sorry, we couldn't send your request. Please try again, or text us at " + PHONE + '.';
      });
  });

  // ---- Request mode (owner, Dec 1 2026) ----
  // Areas where we have reliable cleaners get live time slots. Everywhere else, the customer picks
  // 3 to 6 time windows and we confirm one ("Get Estimate"). Empty list = request mode everywhere.
  var COVERED_AREAS = [];
  function requestMode() { return COVERED_AREAS.indexOf(value('area')) === -1; }
  var WINDOWS = [{ s: 480, t: '8-10 AM' }, { s: 660, t: '11 AM-1 PM' }, { s: 840, t: '2-4 PM' }, { s: 1020, t: '5-8 PM' }];
  // Owner, Dec 7 2026: same-day is back. A time window must start at least 3 hours from now (time for a cleaner to get ready and travel).
  var REQ_MIN = 3, REQ_MAX = 6, REQ_LEAD = 3 * 60, REQ_DAYS = 90;
  var picks = []; // { d: 'YYYY-MM-DD', w: index }
  var reqDay = '', reqMonth = null;
  function dayIndex(d) { return Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(nowManila.today + 'T00:00:00Z')) / 864e5); }
  function addDays(d, n) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function winOk(d, w) { var i = dayIndex(d); return i >= 0 && i <= REQ_DAYS && i * 1440 + WINDOWS[w].s >= nowManila.minutes + REQ_LEAD; }
  function dayOk(d) { for (var w = 0; w < WINDOWS.length; w++) if (winOk(d, w)) return true; return false; }
  function picked(d, w) { return picks.some(function (p) { return p.d === d && p.w === w; }); }
  function niceDay(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  function otherTimes() { var o = document.getElementById('bk-req-other-text'); return o && !o.closest('[hidden]') ? o.value.trim() : ''; }
  function isOtherOpen() { var b = document.getElementById('bk-req-other'); return !!(b && !b.hidden); }
  function reqNeed() { return otherTimes().length >= 3 ? 0 : Math.max(0, REQ_MIN - picks.length); }
  function reqText() {
    var o = otherTimes();
    return [picksText(), o ? 'None of the listed times work. Customer says: ' + o : ''].filter(Boolean).join('; ');
  }
  function picksText() {
    return picks.slice().sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.w - b.w; })
      .map(function (p) { return niceDay(p.d) + ', ' + WINDOWS[p.w].t; }).join('; ');
  }
  function firstOkDay() { for (var i = 0; i <= REQ_DAYS; i++) { var d = addDays(nowManila.today, i); if (dayOk(d)) return d; } return nowManila.today; }
  function syncWhenMode() {
    var req = requestMode();
    var live = document.getElementById('bk-live'), box = document.getElementById('bk-req');
    if (live) live.hidden = req; if (box) box.hidden = !req;
    var q = steps[current] && steps[current].querySelector('.bk-question'), h = steps[current] && steps[current].querySelector('.bk-hint');
    if (req) {
      if (q) q.textContent = 'When works for you?';
      if (h) h.textContent = 'Select 3 to 6 times you\'d be available and we\'ll confirm one that works. Same-day is OK with at least 3 hours\' notice.';
      if (!reqMonth) { var f = firstOkDay(); reqMonth = f.slice(0, 7); reqDay = reqDay || f; }
      renderReq();
    } else {
      if (q) q.textContent = 'What time would you prefer for us to come?';
      if (h) h.textContent = 'Pick a date, then an open start time. We need at least 12 hours\' notice. Times that are taken are greyed out.';
    }
  }
  function renderReq() {
    var y = +reqMonth.slice(0, 4), m = +reqMonth.slice(5, 7);
    document.getElementById('bk-req-month').textContent = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    var firstMonth = firstOkDay().slice(0, 7), lastMonth = addDays(nowManila.today, REQ_DAYS).slice(0, 7);
    document.getElementById('bk-req-prev').disabled = reqMonth <= firstMonth;
    document.getElementById('bk-req-next').disabled = reqMonth >= lastMonth;
    var grid = document.getElementById('bk-req-days'); grid.innerHTML = '';
    var start = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (var b = 0; b < start; b++) grid.appendChild(document.createElement('span'));
    for (var n = 1; n <= days; n++) {
      var d = reqMonth + '-' + (n < 10 ? '0' : '') + n;
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bk-req-day'; btn.textContent = n; btn.dataset.d = d;
      btn.disabled = !dayOk(d);
      if (d === reqDay) btn.classList.add('is-on');
      if (picks.some(function (p) { return p.d === d; })) btn.classList.add('has-pick');
      btn.setAttribute('aria-label', niceDay(d));
      grid.appendChild(btn);
    }
    var wins = document.getElementById('bk-req-wins'); wins.innerHTML = '';
    document.getElementById('bk-req-dayname').textContent = reqDay && dayOk(reqDay) ? niceDay(reqDay) : 'Tap a day';
    if (reqDay && dayOk(reqDay)) WINDOWS.forEach(function (w, i) {
      var on = picked(reqDay, i), ok = winOk(reqDay, i);
      var x = document.createElement('button'); x.type = 'button'; x.className = 'bk-req-win'; x.textContent = w.t; x.dataset.w = i;
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
      x.disabled = !ok || (!on && picks.length >= REQ_MAX);
      wins.appendChild(x);
    });
    document.getElementById('bk-req-count').textContent = picks.length + ' of ' + REQ_MAX + ' selected';
    document.getElementById('bk-req-picked').innerHTML = picks.length ? picksText().split('; ').map(function (t) { return '<li>' + t + '</li>'; }).join('') : '';
    if (steps[current] && steps[current].dataset.key === 'when') {
      var need = reqNeed(), otherOpen = isOtherOpen();
      nextBtn.disabled = need > 0;
      if (otherOpen && need > 0) { nextBtn.textContent = 'Tell us what works to continue'; return; }
      nextBtn.textContent = need > 0 ? 'Select ' + need + ' more time' + (need > 1 ? 's' : '') + ' to continue' : NEXT_TEXT;
    }
  }
  (function () {
    var box = document.getElementById('bk-req'); if (!box) return;
    box.addEventListener('input', function (e) { if (e.target.id === 'bk-req-other-text') { errorBox.textContent = ''; renderReq(); saveProgressSoon(); } });
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (t.id === 'bk-req-prev' || t.id === 'bk-req-next') {
        var y = +reqMonth.slice(0, 4), m = +reqMonth.slice(5, 7) + (t.id === 'bk-req-next' ? 1 : -1);
        if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
        reqMonth = y + '-' + (m < 10 ? '0' : '') + m; renderReq(); return;
      }
      if (t.id === 'bk-req-none') {
        var ob = document.getElementById('bk-req-other'); ob.hidden = !ob.hidden;
        t.setAttribute('aria-expanded', ob.hidden ? 'false' : 'true');
        if (!ob.hidden) document.getElementById('bk-req-other-text').focus();
        if (window.thTrack) window.thTrack('quote_step', 'when_none_work');
        renderReq(); return;
      }
      if (t.classList.contains('bk-req-day') && !t.disabled) { reqDay = t.dataset.d; renderReq(); return; }
      if (t.classList.contains('bk-req-win') && !t.disabled) {
        var w = +t.dataset.w;
        if (picked(reqDay, w)) picks = picks.filter(function (p) { return !(p.d === reqDay && p.w === w); });
        else if (picks.length < REQ_MAX) picks.push({ d: reqDay, w: w });
        errorBox.textContent = '';
        renderReq();
      }
    });
  })();

  // How long a clean takes for 1 cleaner, in hours. Rough industry figures; adjust as we learn.
  var HOURS = {
    // Dec 12 2026, from real job times. 2 cleaners take about 0.6x.
    standard: { studio: 2.5, '1': 3, '2': 4, '3': 5, '4+': 6 },
    deep: { studio: 4, '1': 5, '2': 6, '3': 7.5, '4+': 10 },
    postcon: { studio: 5, '1': 6.5, '2': 8, '3': 10, '4+': 13.3 } // solo hours; 2 cleaners ≈ 3, 4, 5, 6, 8 hours
  };
  var EXTRA_BATHROOM_HOURS = { standard: 0.5, deep: 1 };
  var EXTRA_BATHROOMS = { '2': 1, '3+': 2 };
  var OFFICE_HOURS = { small: 3, medium: 5, large: 8 };
  // Manila date and time, for same-day booking (today until noon, start at least 2 hours from now).
  var nowManila = (function () {
    var p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var today = p.year + '-' + p.month + '-' + p.day;
    var tm = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + 1));
    return { today: today, tomorrow: tm.toISOString().slice(0, 10), hour: +p.hour, minutes: +p.hour * 60 + +p.minute };
  })();
  var DAY_START = 8 * 60, DAY_END = 18 * 60, GAP = 60;
  // Bookings need at least 12 hours' notice (owner, Dec 1 2026). Minutes from today's midnight, Manila time.
  var LEAD_MIN = 12 * 60;
  function slotAbs(d, s) { return d === nowManila.today ? s : d === nowManila.tomorrow ? 1440 + s : 1e9; } // Minutes; GAP is the break and travel between jobs.

  // ---- Team size (owner, Dec 4 2026) ----
  // Studio/1BR: 1 or 2 cleaners. 2BR+ (and medium/large offices): up to 3. +₱300 per extra cleaner (owner, Dec 5 2026; may go back to ₱500).
  // Over 6 hours for 1 cleaner: we send 2 at no extra cost. 4+ cleaners: message us (custom quote).
  var TEAM_FEE = 300, TEAM_FACTOR = { 1: 1, 2: 0.6, 3: 0.42 };
  function teamInfo() {
    if (isItems() || !value('service')) return null;
    var solo = soloMinutes();
    var small = value('place') === 'office' ? value('office_size') === 'small' : ['studio', '1'].indexOf(value('bedrooms')) !== -1;
    var post = value('service') === 'postcon';
    // 2 cleaners included (owner, Dec 12 2026): regular 71+ sqm, deep/move/party 51+ sqm.
    var tier = value('bedrooms'), deepish = PRICE_TABLE[value('service')] !== 'standard';
    var bigDeep = deepish ? ['2', '3', '4+'].indexOf(tier) !== -1 : ['3', '4+'].indexOf(tier) !== -1;
    var base = solo > 360 || post || bigDeep ? 2 : 1, max = small && !post && !bigDeep ? 2 : 3;
    if (base > max) max = base;
    if (solo <= 150) max = base; // 2.5 hours or less: an extra cleaner barely saves time
    return { solo: solo, base: base, max: max };
  }
  function teamCount() { var t = teamInfo(); if (!t) return 1; var n = Number(value('team')) || t.base; return Math.min(Math.max(n, t.base), t.max); }
  // Every cleaner after the first is +₱300, even when the job size needs 2 (owner, Dec 4 2026).
  // Post-construction price already includes 2 cleaners: only a 3rd is extra.
  // Dec 12 2026: cleaners the size needs are included in the price; only extra ones are +₱300.
  function teamIncluded() { var t = teamInfo(); return value('service') === 'postcon' ? 2 : t ? t.base : 1; }
  function teamFee() { var t = teamInfo(); return t ? Math.max(teamCount() - teamIncluded(), 0) * TEAM_FEE : 0; }
  function teamMinutes(n) { var t = teamInfo(); if (!t) return 0; return Math.max(90, Math.ceil(t.solo * TEAM_FACTOR[n] / 30) * 30); }
  function teamText() {
    var t = teamInfo(); if (!t) return ''; var n = teamCount();
    if (n === 1) return '';
    return 'Cleaners: ' + n + (teamFee() ? ' (+' + peso(teamFee()) + ', finish faster)' : ' (included for a job this size)');
  }
  function renderTeam() {
    var box = document.getElementById('bk-team'); if (!box) return;
    var t = teamInfo(); if (!t || t.max === t.base && t.base === 1) { box.hidden = true; box.innerHTML = ''; return; }
    var cur = teamCount(), html = '<span>How many cleaners?</span>' +
      (value('service') === 'postcon' ? '<p class="bk-hint" style="margin:4px 0 0;">Post-construction always has at least 2 cleaners, already included in the price.</p>' : t.base === 2 ? '<p class="bk-hint" style="margin:4px 0 0;">This is a bigger job, so it comes with 2 cleaners, already included in the price.</p>' : '') +
      '<div class="bk-options" style="margin-top:8px;">';
    for (var n = t.base; n <= t.max; n++) {
      var fee = Math.max(n - teamIncluded(), 0) * TEAM_FEE;
      html += '<label class="bk-option"><input type="radio" name="team" value="' + n + '"' + (n === cur ? ' checked' : '') + ' data-label="' + n + ' cleaner' + (n > 1 ? 's' : '') + '"><span><em class="bk-txt"><b>' + n + ' cleaner' + (n > 1 ? 's' : '') + '</b> <small class="bk-optional">&nbsp;· about ' + hoursText(teamMinutes(n)) + ' · ' + (fee ? '+' + peso(fee) + (n === t.max ? ', fastest' : ', finish faster') : 'included') + '</small></em></span></label>';
    }
    html += '</div><p class="bk-hint" style="margin-top:6px;">Need 4 or more cleaners? <a href="https://m.me/61595598907795" target="_blank" rel="noopener">Message us</a> for a custom quote.</p>';
    box.innerHTML = html; box.hidden = false;
  }
  form.addEventListener('change', function (e) {
    if (['service', 'sqm', 'place', 'bedrooms', 'bathrooms', 'office_size', 'organize_hours', 'curtain_windows', 'addon_ac_split', 'addon_ac_window', 'addon', 'ao_sf_2', 'ao_sf_3', 'ao_sf_4', 'ao_mt_single', 'ao_mt_double', 'ao_mt_queen', 'ao_mt_king'].indexOf(e.target.name) !== -1) renderTeam();
    if (e.target.name === 'team') { renderTeam(); if (typeof buildSummary === 'function') try { buildSummary(); } catch (_) {} }
  });

  function durationMinutes() { var t = teamInfo(); return t ? teamMinutes(teamCount()) : soloMinutes(); }
  function soloMinutes() {
    if (isAircon()) { var c = acCounts(); return Math.max(60, Math.ceil((c.s * 90 + c.w * 60) / 30) * 30); }
    if (isSofa()) return Math.min(480, Math.max(120, Math.ceil(sofaSubtotal() / 1000) * 60));
    if (isGrease()) return value('gt_type') === 'commercial' ? 180 : 90;
    if (value('place') === 'office') return ((OFFICE_HOURS[value('office_size')] || 4) + addonHours()) * 60;
    // Move-in/out takes about as long as a deep clean.
    var kind = PRICE_TABLE[value('service')] === 'standard' ? 'standard' : 'deep';
    var h = (value('service') === 'postcon' ? HOURS.postcon : HOURS[kind])[value('bedrooms')] || 3;
    h += (EXTRA_BATHROOMS[value('bathrooms')] || 0) * EXTRA_BATHROOM_HOURS[kind];
    return (h + addonHours()) * 60;
  }
  // Extra time for add-ons (homes and offices).
  function addonHours() {
    var h = Number(value('organize_hours')) || 0; // organizing time is on top of the cleaning
    h += (Number(value('curtain_windows')) || 0) * 0.25; // about 15 minutes per window of curtains
    h += (Number(value('addon_ac_split')) || 0) + (Number(value('addon_ac_window')) || 0) * 0.75; // aircon add-on: 1 hr split, 45 min window
    if (form.querySelector('input[name="addon"][value="greasetrap"]:checked')) h += 1.5; // grease trap add-on
    h += Math.ceil(aoSofaTotal() / 1000); // sofa/mattress add-on: about 1 hour per ₱1,000
    return h;
  }
  function clock(m) {
    var h = Math.floor(m / 60), min = m % 60;
    return ((h + 11) % 12 + 1) + ':' + (min < 10 ? '0' : '') + min + (h < 12 ? ' AM' : ' PM');
  }
  function hoursText(m) { var h = m / 60; return h + (h === 1 ? ' hour' : ' hours'); }

  // Show the start times that still fit this clean on the chosen date.
  var openStarts = [];
  var busy = [];
  var availBox = document.getElementById('bk-avail');
  var timesBox = document.getElementById('bk-times');
  function renderTimes() {
    var len = durationMinutes();
    var picked = value('time');
    timesBox.innerHTML = '';
    openStarts = [];
    if (!value('date')) return;
    for (var s = DAY_START; s + len <= DAY_END; s += 60) {
      var tooSoon = slotAbs(value('date'), s) < nowManila.minutes + LEAD_MIN;
      var free = !tooSoon && busy.every(function (b) { return s + len + GAP <= b[0] || s >= b[1] + GAP; });
      if (free) openStarts.push(s);
      var text = clock(s) + ' to ' + clock(s + len);
      var opt = document.createElement('label');
      opt.className = 'bk-option' + (free ? '' : ' is-full');
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = 'time';
      input.value = String(s);
      input.disabled = !free;
      input.checked = free && picked === String(s);
      input.setAttribute('data-label', text + ' (includes up to ' + hoursText(len) + ' of cleaning)');
      var span = document.createElement('span');
      span.textContent = text;
      opt.appendChild(input);
      opt.appendChild(span);
      timesBox.appendChild(opt);
    }
    availBox.textContent = openStarts.length
      ? 'Your price includes up to ' + hoursText(len) + ' of cleaning (1 cleaner). Pick a start time.'
      : 'This date is fully booked. Please pick another date.';
  }
  function checkAvailability() {
    var d = value('date');
    busy = [];
    renderTimes();
    if (!d) { availBox.textContent = ''; return; }
    availBox.textContent = 'Checking open times…';
    fetch('/api/availability?date=' + encodeURIComponent(d) + (isAircon() ? '&service=aircon' : isSofa() ? '&service=sofa' : ''))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (value('date') !== d) return;
        busy = res.busy || [];
        renderTimes();
      }, function () { renderTimes(); });
  }
  // The length of the clean depends on earlier answers, so redraw when they change.
  form.addEventListener('change', function (e) {
    if (['service', 'place', 'bedrooms', 'bathrooms', 'office_size', 'organize_hours', 'curtain_windows', 'addon_ac_split', 'addon_ac_window', 'addon', 'ao_sf_2', 'ao_sf_3', 'ao_sf_4', 'ao_mt_single', 'ao_mt_double', 'ao_mt_queen', 'ao_mt_king', 'ac_window', 'ac_split', 'ac_big'].indexOf(e.target.name) !== -1) renderTimes();
  });
  form.elements.date.addEventListener('change', checkAvailability);
  form.addEventListener('change', function (e) { if (e.target.name === 'service' && value('date')) checkAvailability(); });
  // iPhone Safari can skip the change event and ignores the earliest-date limit, so check on input and blur too.
  var lastDate = '';
  function dateChanged() {
    var d = value('date'); if (d === lastDate) return; lastDate = d;
    if (d && d < form.elements.date.min) { errorBox.textContent = 'We need at least 12 hours\' notice. Please pick a later date.'; busy = []; renderTimes(); availBox.textContent = ''; return; }
    errorBox.textContent = ''; checkAvailability();
  }
  form.elements.date.addEventListener('input', dateChanged);
  form.elements.date.addEventListener('blur', dateChanged);

  form.addEventListener('submit', function (e) { e.preventDefault(); });

  // Promo code box on the review step. Links like /book?promo=FIRSTCLEAN fill it in.
  var promoInput = form.elements.promo;
  var promoMsg = document.getElementById('bk-promo-msg');
  // Referral codes (a customer's code, like SHIORI590) are checked with the server: ₱200 off the first cleaning.
  var promoChecked = {};
  function applyPromo() {
    var typed = promoInput.value.trim();
    var up = typed.toUpperCase();
    if (false) { // referral codes turned off (owner, Dec 6 2026)
      promoChecked[up] = true;
      promoMsg.textContent = 'Checking…';
      fetch('/api/availability?promo=' + encodeURIComponent(up)).then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.ok) PROMOS[up] = { off: d.off, label: d.label, referral: true }; applyPromo(); }, function () { applyPromo(); });
      return;
    }
    promoMsg.textContent = !typed ? '' : promo()
      ? promo().label + '. For first-time customers; we check this when we confirm.'
      : promoEnded(up) ? 'Sorry, this promo ended on Dec 15.' : "That code doesn't work. Check the spelling and try again.";
    buildSummary();
  }
  document.getElementById('bk-promo-apply').addEventListener('click', applyPromo);
  promoInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); applyPromo(); } });
  promoInput.addEventListener('change', applyPromo);
  var linkPromo = new URLSearchParams(window.location.search).get('promo');
  if (linkPromo) { promoInput.value = linkPromo.toUpperCase(); applyPromo(); }

  // Same-day booking: today can be picked until 12 noon (Manila time); otherwise the earliest date is tomorrow.
  // Earliest date: the first day that still has a start time at least 12 hours away.
  form.elements.date.min = nowManila.minutes + LEAD_MIN <= DAY_END - 60 ? nowManila.today : (nowManila.minutes + LEAD_MIN <= 1440 + DAY_END - 60 ? nowManila.tomorrow : (function () { var t = new Date(nowManila.tomorrow + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); })());

  // Links like /book?area=bgc&service=deep start with those answers picked.
  var params = new URLSearchParams(window.location.search);
  // Condo and house cleaning are one service now, "Regular Cleaning" (owner, Dec 28 2026). Old condo links still work.
  if (params.get('service') === 'condo') { params.set('service', 'standard'); params.set('place', 'condo'); }
  ['area', 'service', 'place'].forEach(function (name) {
    var v = params.get(name);
    var input = v && form.querySelector('input[name="' + name + '"][value="' + CSS.escape(v) + '"]');
    if (input) input.checked = true;
  });
  syncAreaOther(); // ?area=other: show the city list too

  // Coming from "Find your area" with a known city skips the area question,
  // and coming from a service page also skips the service question.
  var startArea = params.get('area');
  var knownArea = startArea === 'makati' || startArea === 'bgc';
  // Known area: start at the contact step (never skip it: we need their name, phone and email).
  var contactIdx = steps.findIndex(function (s) { return s.dataset.key === 'contact'; });
  show(knownArea && contactIdx > 0 ? contactIdx : 0, true);
})();
