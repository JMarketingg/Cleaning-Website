// Small helpers shared by every page.
(function () {
  // Maps: Google's map is heavy, so it loads just before it scrolls into view,
  // not with the rest of the page. People still see it without tapping anything.
  var maps = document.querySelectorAll('.map-facade iframe[data-src]');
  function loadMap(frame) {
    if (!frame.hasAttribute('data-src')) return;
    frame.src = frame.getAttribute('data-src');
    frame.removeAttribute('data-src');
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { loadMap(e.target); io.unobserve(e.target); } });
    }, { rootMargin: '600px 0px' });
    Array.prototype.forEach.call(maps, function (f) { io.observe(f); });
  } else {
    Array.prototype.forEach.call(maps, loadMap);
  }

  // Smooth scrolling for links to a section on the same page (#checklist, #how, ...).
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a || a.pathname !== location.pathname || !a.hash) return;
    var target = document.getElementById(a.hash.slice(1));
    if (!target) return;
    e.preventDefault();
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', a.hash);
  });

  // Phones: the top bar shows after people scroll past the first screen,
  // and hides again from the bottom booking box down to the end of the page.
  var root = document.documentElement;
  var bookBox = document.getElementById('book-now');
  function update() {
    var reachedBookBox = bookBox && bookBox.getBoundingClientRect().top < window.innerHeight * 0.5;
    root.classList.toggle('show-header', window.scrollY > window.innerHeight * 0.6 && !reachedBookBox);
  }
  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);

  // Photos: tap to see them bigger. Photos in one group get arrows, swipe and a counter.
  // Logos and payment icons are left alone.
  var photos = Array.prototype.filter.call(document.querySelectorAll('img'), function (i) {
    var src = i.getAttribute('src') || '';
    return /^\/?images\/[^?]+\.jpe?g/i.test(src) && !/\/(brands|pay)\//.test(src) && !i.closest('a, button, label');
  });
  if (photos.length && window.HTMLDialogElement) {
    var box, big, cap, count, prev, next, group = [], at = 0, x0 = null;
    var build = function () {
      box = document.createElement('dialog');
      box.className = 'photo-view';
      box.setAttribute('aria-label', 'Photo');
      box.innerHTML = '<button type="button" class="pv-btn pv-close" aria-label="Close photo">&times;</button>' +
        '<button type="button" class="pv-btn pv-prev" aria-label="Previous photo">&#8249;</button>' +
        '<figure><img alt=""><figcaption><span></span><small></small></figcaption></figure>' +
        '<button type="button" class="pv-btn pv-next" aria-label="Next photo">&#8250;</button>';
      document.body.appendChild(box);
      big = box.querySelector('img'); cap = box.querySelector('span'); count = box.querySelector('small');
      prev = box.querySelector('.pv-prev'); next = box.querySelector('.pv-next');
      prev.onclick = function () { show(at - 1); };
      next.onclick = function () { show(at + 1); };
      // The X, or anywhere outside the photo and arrows, closes it.
      box.addEventListener('click', function (e) { if (e.target !== big && !e.target.closest('.pv-prev, .pv-next, figcaption')) box.close(); });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') show(at - 1);
        if (e.key === 'ArrowRight') show(at + 1);
      });
      box.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
      box.addEventListener('touchend', function (e) {
        if (x0 === null) return;
        var d = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(d) > 45) show(at + (d < 0 ? 1 : -1));
      });
      box.addEventListener('close', function () { document.documentElement.classList.remove('pv-open'); });
    };
    var show = function (n) {
      at = (n + group.length) % group.length;
      var i = group[at], f = i.closest('figure'), c = f && f.querySelector('figcaption');
      big.src = i.currentSrc || i.src; big.alt = i.alt;
      cap.textContent = c ? c.textContent : '';
      count.textContent = group.length > 1 ? (at + 1) + ' of ' + group.length : '';
      prev.hidden = next.hidden = group.length < 2;
    };
    photos.forEach(function (i) {
      i.classList.add('photo-zoom');
      i.tabIndex = 0;
      i.setAttribute('role', 'button');
      i.setAttribute('aria-label', 'See bigger photo: ' + i.alt);
      var open = function () {
        if (!box) build();
        var set = i.closest('.svc-photos');
        group = set ? photos.filter(function (p) { return set.contains(p); }) : [i];
        show(group.indexOf(i));
        document.documentElement.classList.add('pv-open');
        box.showModal();
      };
      i.addEventListener('click', open);
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
  }
})();
