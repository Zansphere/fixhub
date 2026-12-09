(function () {
  'use strict';
  var C = window.HELPTAB || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function validMobile(v) { return /^[6-9]\d{9}$/.test(v); }
  function digits(v) {
    var d = String(v).replace(/\D/g, '');
    if (d.length > 10 && d.indexOf('91') === 0) d = d.slice(2);
    return d.slice(0, 10);
  }
  function phoneText(d) { return '+91 ' + d.slice(0, 5) + ' ' + d.slice(5); }
  function mailto(subject, body) {
    return 'mailto:' + (C.contactEmail || '') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  /** POST JSON to an endpoint if configured, else open a pre-filled email. */
  function submit(endpoint, payload, subject, body) {
    if (endpoint) {
      return fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      }).then(function (r) { if (!r.ok) throw new Error('Request failed'); return 'sent'; });
    }
    if (C.contactEmail) {
      window.location.href = mailto(subject, body);
      return Promise.resolve('mail');
    }
    return Promise.reject(new Error('No endpoint'));
  }

  // ---- Year ----
  var y = $('#year');
  if (y) y.textContent = new Date().getFullYear();

  // ---- Mobile menu ----
  var btn = $('.menu-btn');
  var nav = $('#site-nav');
  if (btn && nav) {
    var close = function () { btn.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); };
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('open', open);
    });
    $$('a', nav).forEach(function (a) { a.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { close(); btn.focus(); } });
  }

  // ---- Starting price ----
  var price = Number(C.startingPrice) || 49;
  var rupees = function (n) { return '\u20b9' + n.toLocaleString('en-IN'); };
  $$('[data-price]').forEach(function (el) { el.textContent = rupees(price); });
  $$('[data-price-plus]').forEach(function (el) { el.textContent = rupees(price + Number(el.getAttribute('data-price-plus'))); });

  // ---- App QR codes & download links ----
  $$('[data-app-link]').forEach(function (a) {
    var url = C[a.getAttribute('data-app-link')];
    if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
    else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); a.classList.add('disabled'); a.lastElementChild.innerHTML = '<small>Coming soon on</small>Google Play'; }
  });
  $$('[data-qr]').forEach(function (box) {
    var url = C[box.getAttribute('data-qr')];
    if (!url || typeof window.qrcode !== 'function') { box.innerHTML = '<span class="qr-soon">QR code<br>coming soon</span>'; return; }
    var qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    var n = qr.getModuleCount(), m = 2, size = n + m * 2, d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    box.innerHTML = '<svg role="img" aria-label="' + esc(box.getAttribute('data-qr-label')) + '" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#0a0a0a"/></svg>';
  });

  // ---- Booking links ----
  var phoneHref = C.contactPhone ? 'tel:+91' + C.contactPhone : '';
  if (!C.bookingUrl && C.customerAppUrl) C.bookingUrl = C.customerAppUrl;
  $$('[data-book-link]').forEach(function (a) {
    if (C.bookingUrl) {
      a.href = C.bookingUrl;
      if (/^https?:/.test(C.bookingUrl)) { a.target = '_blank'; a.rel = 'noopener'; }
    } else if (a.hasAttribute('data-book-primary')) {
      a.href = phoneHref || mailto('Book Fan Repair', 'Hi HelpTab, I would like to book Fan Repair.\n\nName:\nAddress (Kolathur 600099):\nPreferred date and time:\n');
      a.textContent = phoneHref ? 'Call to book Fan Repair' : 'Request a booking';
    } else {
      a.href = '#book';
    }
  });

  // ---- Footer links ----
  var em = $('[data-contact-email]');
  if (em) {
    if (C.contactEmail) { em.href = 'mailto:' + C.contactEmail; em.textContent = C.contactEmail; }
    else em.parentElement.hidden = true;
  }
  if (C.contactPhone) {
    var ph = $('[data-contact-phone]');
    ph.href = phoneHref;
    ph.textContent = phoneText(C.contactPhone);
    $('[data-contact-phone-wrap]').hidden = false;
  }
  [['[data-privacy]', C.privacyUrl], ['[data-terms]', C.termsUrl]].forEach(function (p) {
    var el = $(p[0]);
    if (!el) return;
    if (p[1]) el.href = p[1]; else el.parentElement.hidden = true;
  });

  // ---- Pincode check + Notify me (any number of .js-pin-form) ----
  var serviceable = C.serviceablePincodes || ['600099'];
  var localities = C.localities || {};
  var nfCount = 0;

  function renderNotify(msg, pin) {
    var place = localities[pin] ? esc(localities[pin]) + ', ' : '';
    var id = 'n-phone-' + (++nfCount);
    msg.className = 'pin-msg js-pin-msg warn';
    msg.innerHTML =
      '<p class="msg-title">We’re not here yet</p>' +
      '<p>HelpTab isn’t available in ' + place + esc(pin) + ' yet. We’re starting in Kolathur (600099).</p>' +
      '<form class="notify" novalidate>' +
      '<label for="' + id + '">Your mobile number</label>' +
      '<div class="notify-row"><div class="prefix"><span aria-hidden="true">+91</span><input id="' + id + '" inputmode="tel" autocomplete="tel-national" placeholder="98410 23456" /></div>' +
      '<button class="btn btn-primary" type="submit">Notify me when live</button></div>' +
      '<p class="notify-msg" role="status"></p></form>';
    var nf = $('.notify', msg);
    nf.addEventListener('submit', function (e) {
      e.preventDefault();
      var pi = $('input', nf);
      var out = $('.notify-msg', nf);
      var d = digits(pi.value);
      if (!validMobile(d)) {
        pi.setAttribute('aria-invalid', 'true');
        out.className = 'notify-msg err';
        out.textContent = 'Enter a valid 10-digit mobile number.';
        pi.focus();
        return;
      }
      pi.setAttribute('aria-invalid', 'false');
      var b = $('button', nf);
      b.disabled = true;
      submit(C.notifyMeEndpoint, { type: 'notify_me', pincode: pin, phone: d, at: new Date().toISOString() }, 'Notify me: ' + pin, 'Please notify me when HelpTab is live in pincode ' + pin + '.\nMobile: ' + phoneText(d))
        .then(function (how) {
          out.className = 'notify-msg ok';
          out.textContent = how === 'sent'
            ? 'Thanks! In future we will add the service area, and we’ll let you know when ' + pin + ' goes live.'
            : 'Your email app should open with the request ready to send.';
        })
        .catch(function () {
          b.disabled = false;
          out.className = 'notify-msg err';
          out.textContent = 'Couldn’t save that right now. Please try again.';
        });
    });
  }

  $$('.js-pin-form').forEach(function (form) {
    var input = $('.js-pin', form);
    var msg = $('.js-pin-msg', form.parentNode);
    input.addEventListener('input', function () {
      input.value = input.value.replace(/\D/g, '').slice(0, 6);
      input.setAttribute('aria-invalid', 'false');
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pin = input.value.trim();
      if (!/^[1-9]\d{5}$/.test(pin)) {
        input.setAttribute('aria-invalid', 'true');
        msg.className = 'pin-msg js-pin-msg err';
        msg.textContent = 'Enter a valid 6-digit pincode.';
        input.focus();
        return;
      }
      input.setAttribute('aria-invalid', 'false');
      if (serviceable.indexOf(pin) !== -1) {
        msg.className = 'pin-msg js-pin-msg ok';
        msg.innerHTML = '<p class="msg-title">Great, we serve ' + esc(localities[pin] || pin) + '!</p><p>Fan Repair is live, from ' + rupees(price) + '*. <a href="#app">Get the app to book</a></p>';
      } else {
        renderNotify(msg, pin);
      }
    });
  });

  // ---- Header border on scroll + mobile sticky bar ----
  var header = $('.site-header');
  var bar = $('.mobile-bar');
  var hero = $('.hero');
  var appSec = $('#app');
  var onScroll = function () {
    var y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 8);
    if (bar && hero) {
      var pastHero = y > hero.offsetTop + hero.offsetHeight - 120;
      var r = appSec ? appSec.getBoundingClientRect() : null;
      var atApp = r && r.top < window.innerHeight && r.bottom > 0;
      bar.classList.toggle('show', pastHero && !atApp);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---- Reveal on scroll ----
  var reveals = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  // ---- Partner form ----
  var pf = $('#partner-form');
  if (pf) {
    pf.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#p-name').value.trim();
      var phone = digits($('#p-phone').value);
      var area = $('#p-area').value.trim();
      var out = $('.form-msg', pf);
      var bad = null;
      $('#p-name').setAttribute('aria-invalid', String(!name));
      $('#p-phone').setAttribute('aria-invalid', String(!validMobile(phone)));
      if (!name) bad = 'Enter your full name.';
      else if (!validMobile(phone)) bad = 'Enter a valid 10-digit mobile number.';
      if (bad) { out.className = 'form-msg err'; out.textContent = bad; return; }
      var b = $('button', pf);
      b.disabled = true;
      submit(C.partnerEndpoint, { type: 'partner_application', name: name, phone: phone, area: area, at: new Date().toISOString() }, 'Partner application: ' + name, 'Name: ' + name + '\nMobile: ' + phoneText(phone) + '\nArea: ' + area)
        .then(function (how) {
          out.className = 'form-msg ok';
          out.textContent = how === 'sent' ? 'Thanks, ' + name.split(' ')[0] + '! We’ll call you soon.' : 'Your email app should open with the application ready to send.';
          if (how === 'sent') pf.reset();
          b.disabled = false;
        })
        .catch(function () {
          b.disabled = false;
          out.className = 'form-msg err';
          out.textContent = 'Couldn’t send that right now. Please try again.';
        });
    });
  }
})();
