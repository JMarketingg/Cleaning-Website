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
      // Request mode: the customer picked several times. Clear date/time so the owner types the ONE that was agreed.
      if (/one of the times/i.test(data.date || '') || /;/.test(data.time || '')) {
        form.elements.date.value = ''; form.elements.time.value = '';
        var hint = document.createElement('p'); hint.className = 'bk-hint';
        hint.style.cssText = 'background:#FFF4E8;border:1.5px solid #D9822B;border-radius:12px;padding:10px 12px;font-weight:700;';
        hint.textContent = 'Customer\'s times: ' + (data.time || '') + '. Type the ONE time you agreed with them below (date like "Thu, Dec 10, 2026", time like "2:00 PM").';
        form.elements.date.closest('label').before(hint);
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
