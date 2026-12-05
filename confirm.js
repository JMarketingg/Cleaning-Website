(function () {
  var form = document.getElementById('confirm');
  var errorBox = document.getElementById('cf-error');
  var statusBox = document.getElementById('cf-status');
  var sendBtn = document.getElementById('cf-send');
  var token = '';

  // Fill in the request details carried in the link from the owner's email.
  try {
    token = window.location.hash.slice(1);
    if (token) {
      var b64 = token.split('.')[0];
      var json = decodeURIComponent(escape(atob(b64.replace(/-/g, '+').replace(/_/g, '/'))));
      var data = JSON.parse(json);
      Object.keys(data).forEach(function (k) {
        if (form.elements[k] && data[k]) form.elements[k].value = data[k];
      });
      // Request mode: the customer picked several times. Show each one as a button; tapping it fills date + start time.
      if (/one of the times/i.test(data.date || '') || /;/.test(data.time || '')) {
        form.elements.date.value = ''; form.elements.time.value = '';
        var box = document.createElement('div'); box.className = 'bk-hint';
        box.style.cssText = 'background:#FFF4E8;border:1.5px solid #D9822B;border-radius:12px;padding:10px 12px;font-weight:700;';
        box.appendChild(document.createTextNode('Customer\'s times. Tap the one you\'re booking:'));
        var wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;';
        var now = new Date();
        var btns = [];
        String(data.time || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (w) {
          // e.g. "Tue, Dec 8, 11 AM-1 PM" -> date "Tue, Dec 8, 2026", time "11:00 AM"
          var m = w.match(/^(\w{3}, \w{3} \d{1,2}), (\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*-\s*\d{1,2}(?::\d{2})?\s*(AM|PM)/i);
          if (!m) return;
          var year = now.getFullYear();
          var d = new Date(m[1].slice(5) + ' ' + year);
          if (!isNaN(d) && d < new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)) year++;
          var date = m[1] + ', ' + year;
          var time = m[2] + ':' + (m[3] || '00') + ' ' + (m[4] || m[5]).toUpperCase();
          var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost';
          b.style.cssText = 'padding:8px 12px;font-size:15px;border:1.5px solid #26372D;border-radius:10px;background:#fff;color:#26372D;';
          b.textContent = w;
          b.addEventListener('click', function () {
            form.elements.date.value = date; form.elements.time.value = time;
            btns.forEach(function (o) { o.style.background = '#fff'; o.style.color = '#26372D'; });
            b.style.background = '#26372D'; b.style.color = '#fff';
          });
          btns.push(b); wrap.appendChild(b);
        });
        if (!btns.length) wrap.appendChild(document.createTextNode(data.time || ''));
        box.appendChild(wrap);
        var tip = document.createElement('p'); tip.style.cssText = 'margin:8px 0 0;font-weight:400;font-size:14px;';
        tip.textContent = 'It fills in the start of that window. You can still edit the time (e.g. 11:30 AM).';
        box.appendChild(tip);
        form.elements.date.closest('label').before(box);
        // Cleaners may already have taken this request in the cleaner app and picked a time: use it.
        fetch('/api/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token, peek: true }) })
          .then(function (r) { return r.json(); })
          .then(function (r) {
            var p = r && r.pick; if (!p) return;
            form.elements.date.value = p.date; form.elements.time.value = p.time;
            if (p.price) form.elements.price.value = p.price;
            btns.forEach(function (o) { var on = o.textContent === p.label; o.style.background = on ? '#26372D' : '#fff'; o.style.color = on ? '#fff' : '#26372D'; });
            var ok = document.createElement('p');
            ok.style.cssText = 'margin:10px 0 0;padding:8px 10px;border-radius:10px;background:#E3F1E4;color:#2F7D3A;font-weight:800;';
            ok.textContent = '✅ ' + (p.cleaners || []).join(' + ') + ' took ' + p.date + ', ' + p.time + ' in the cleaner app. They\'ll be on the job once the deposit is paid.';
            box.appendChild(ok);
          }).catch(function () {});
      }
    }
  } catch (e) {
    // A broken link just means the form starts empty.
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var payload = {};
    ['name', 'email', 'phone', 'service', 'size', 'date', 'time', 'address', 'price', 'payment', 'notes']
      .forEach(function (k) { payload[k] = (form.elements[k].value || '').trim(); });
    var missing = ['name', 'email', 'service', 'date', 'time', 'price'].filter(function (k) { return !payload[k]; });
    if (missing.length) {
      errorBox.textContent = 'Please fill in: ' + missing.join(', ') + '.';
      return;
    }
    payload.token = token;
    errorBox.textContent = '';
    sendBtn.disabled = true;
    statusBox.className = 'bk-status';
    statusBox.textContent = 'Sending…';
    fetch('/api/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        sendBtn.disabled = false;
        if (d.ok) {
          statusBox.classList.add('is-ok');
          statusBox.textContent = 'Deposit request sent to ' + payload.email + '. A copy went to your inbox. ' +
            (d.jobCreated ? 'The job is in the CRM as "waiting for deposit". When they pay, open it and tap Deposit paid.' : 'Add the job in the CRM by hand.');
          sendBtn.hidden = true;
        } else {
          statusBox.classList.add('is-error');
          statusBox.textContent = d.error || 'Something went wrong.';
        }
      })
      .catch(function () {
        sendBtn.disabled = false;
        statusBox.classList.add('is-error');
        statusBox.textContent = 'Could not reach the server. Try again.';
      });
  });
})();
