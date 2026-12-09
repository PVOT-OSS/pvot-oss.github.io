/* Try Pvot: tap an app on the home page and it opens inside a phone, the way it does on Android.
   Apps with screenshots show them full screen (swipe, or tap the sides). Calculator and Clock are
   small working rebuilds of the real apps. Everything is a demo; the real apps are on Google Play.
   Without JavaScript, or with a modifier key held, the icons are plain links to each app's page. */
(function () {
  var src = document.getElementById('try-data');
  if (!src) return;
  var DATA = JSON.parse(src.textContent);
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Icon names in this file are written as ms(...) calls so scripts/fonts.sh can find them.
  // Names chosen at run time are listed here for it: ms('alarm') ms('public') ms('hourglass_empty') ms('timer')
  // ms('bedtime') ms('add') ms('play_arrow') ms('pause') ms('flag') ms('refresh') ms('light_mode') ms('dark_mode')
  function ms(n, extra) { return '<span class="ms' + (extra ? ' ' + extra : '') + '" aria-hidden="true">' + n + '</span>'; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  // ---- /try/: a whole phone on the page, launcher first ----------------------------------------
  function deviceMode(dev) {
    var screen = dev.querySelector('.tp-screen');
    var launcher = screen.querySelector('.tl');
    var win = screen.querySelector('.tp-win');
    var app = win.querySelector('.tp-app');
    var splash = win.querySelector('.tp-splash');
    var folder = screen.querySelector('.tl-folder');
    var bar = document.querySelector('.try-bar');
    var idle = bar.querySelector('.try-idle'), active = bar.querySelector('.try-active');
    var playBtn = bar.querySelector('.tp-play'), moreBtn = bar.querySelector('.tp-more');
    var playMark = document.querySelector('.play-mark');
    var cur = null;

    // The launcher's own clock and date.
    var tTime = launcher.querySelector('.tl-time'), tDate = launcher.querySelector('.tl-date'), tBar = launcher.querySelector('.tp-clock');
    function clock() {
      var n = new Date(), hm = n.getHours() + ':' + String(n.getMinutes()).padStart(2, '0');
      tTime.textContent = hm; tBar.textContent = hm;
      tDate.textContent = n.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    }
    clock(); setInterval(clock, 10000);

    function originFrom(icon) {
      var s = screen.getBoundingClientRect(), r = icon.getBoundingClientRect();
      return (r.left + r.width / 2 - s.left) + 'px ' + (r.top + r.height / 2 - s.top) + 'px';
    }

    function open(slug, from) {
      var d = DATA[slug];
      if (!d) return false;
      if (cur) close(true);
      closeFolder();
      cur = { from: from, cleanup: null };
      var icon = from.querySelector('.app-icon');
      splash.innerHTML = icon ? icon.outerHTML : '';
      splash.classList.remove('gone');
      app.innerHTML = ''; app.className = 'tp-app';
      cur.cleanup = d.demo && DEMOS[d.demo] ? DEMOS[d.demo](app) : shots(app, d);

      // On a phone, bring the whole demo phone into view before the app grows out of its icon.
      var b = dev.getBoundingClientRect();
      if (b.top < 76 || b.bottom > innerHeight) window.scrollBy({ top: b.top - 80, behavior: reduce ? 'auto' : 'smooth' });
      win.style.transformOrigin = originFrom(icon || from);
      win.hidden = false;
      win.getBoundingClientRect();
      screen.classList.add('app-on');
      setTimeout(function () { splash.classList.add('gone'); }, reduce ? 0 : 520);

      bar.querySelector('.try-name b').textContent = d.t;
      bar.querySelector('.tp-tag').textContent = d.demo ? 'Demo' : 'Screenshots';
      playBtn.innerHTML = (playMark ? playMark.outerHTML : '') + 'Get it on Google Play';
      playBtn.href = d.p; playBtn.hidden = !d.p;
      moreBtn.href = d.u;
      idle.hidden = true; active.hidden = false;
      var focusable = app.querySelector('button, [tabindex="0"]');
      if (focusable) focusable.focus({ preventScroll: true });
      return true;
    }

    function close(instant) {
      if (!cur) return;
      var c = cur; cur = null;
      if (c.cleanup) c.cleanup();
      screen.classList.remove('app-on');
      idle.hidden = false; active.hidden = true;
      var done = function () { if (!cur) { win.hidden = true; app.innerHTML = ''; } };
      if (instant || reduce) done(); else setTimeout(done, 380);
      if (!instant) c.from.focus({ preventScroll: true });
    }

    function openFolder() { folder.hidden = false; folder.getBoundingClientRect(); folder.classList.add('on'); var b = folder.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
    function closeFolder() { if (folder.hidden) return; folder.classList.remove('on'); setTimeout(function () { folder.hidden = true; }, reduce ? 0 : 250); }

    screen.querySelector('.tp-home').addEventListener('click', function () { if (cur) close(); else closeFolder(); });
    bar.querySelector('.try-home').addEventListener('click', function () { close(); });
    screen.querySelector('.tl-folder-btn').addEventListener('click', openFolder);
    folder.addEventListener('click', function (e) {
      if (e.target === folder) { closeFolder(); return; }
      var b = e.target.closest('[data-soon]');
      if (!b) return;
      var note = folder.querySelector('.tl-note');
      note.textContent = b.getAttribute('data-soon') + ' is being built in the open. It is not on Google Play yet.';
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (cur) { e.preventDefault(); close(); } else if (!folder.hidden) { e.preventDefault(); closeFolder(); screen.querySelector('.tl-folder-btn').focus(); }
    });
    // Swipe up from the bottom edge goes home, as on the phone.
    var y0 = null;
    screen.addEventListener('pointerdown', function (e) { var s = screen.getBoundingClientRect(); y0 = e.clientY > s.bottom - 40 ? e.clientY : null; });
    screen.addEventListener('pointerup', function (e) { if (y0 != null && y0 - e.clientY > 40) { if (cur) close(); else closeFolder(); } y0 = null; });

    dev.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-try]');
      if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (open(a.getAttribute('data-try'), a)) e.preventDefault();
    });
  }

  var device = document.querySelector('.tp-device');
  if (device) deviceMode(device); else overlayMode();

  function overlayMode() {
  // ---- Home page: the app opens in a phone over the page -----------------------------------
  var root = el('div', 'tp');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.hidden = true;
  root.innerHTML =
    '<div class="tp-scrim"></div>' +
    '<div class="tp-stage">' +
    '  <div class="tp-phone"><div class="tp-screen">' +
    '    <div class="tp-app"></div>' +
    '    <div class="tp-splash"></div>' +
    '    <button class="tp-home" type="button" aria-label="Back to the home screen"><i></i></button>' +
    '  </div></div>' +
    '  <div class="tp-bar">' +
    '    <div class="tp-name"><b></b><span class="tp-tag">Demo</span></div>' +
    '    <div class="tp-actions">' +
    '      <a class="btn btn-solid tp-play" target="_blank" rel="noopener"></a>' +
    '      <a class="btn btn-line tp-more">Details</a>' +
    '      <button class="tp-x" type="button" aria-label="Close">' + ms('close') + '</button>' +
    '    </div>' +
    '  </div>' +
    '</div>';
  document.body.appendChild(root);
  var phone = root.querySelector('.tp-phone');
  var app = root.querySelector('.tp-app');
  var splash = root.querySelector('.tp-splash');
  var playBtn = root.querySelector('.tp-play');
  var moreBtn = root.querySelector('.tp-more');
  var playMark = document.querySelector('.play-mark');

  var cur = null; // { slug, from (icon link), cleanup }

  function rectTransform(from) {
    var a = from.getBoundingClientRect(), b = phone.getBoundingClientRect();
    var s = Math.max(a.width / b.width, 0.08);
    var dx = (a.left + a.width / 2) - (b.left + b.width / 2);
    var dy = (a.top + a.height / 2) - (b.top + b.height / 2);
    return 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')';
  }

  function open(slug, from) {
    var d = DATA[slug];
    if (!d) return false;
    if (cur) close(true);
    cur = { slug: slug, from: from, cleanup: null };

    root.setAttribute('aria-label', d.t + ', demo');
    root.querySelector('.tp-name b').textContent = d.t;
    playBtn.innerHTML = (playMark ? playMark.outerHTML : '') + 'Get it on Google Play';
    playBtn.href = d.p;
    playBtn.hidden = !d.p;
    moreBtn.href = d.u;

    var icon = from && from.querySelector('.app-icon');
    splash.innerHTML = icon ? icon.outerHTML : '';
    splash.classList.remove('gone');
    app.innerHTML = '';
    app.className = 'tp-app';

    // Screenshots set the screen's shape, so they fill it edge to edge; rebuilt apps use a modern phone's.
    root.querySelector('.tp-tag').textContent = d.demo ? 'Demo' : 'Screenshots';
    if (d.demo && DEMOS[d.demo]) { phone.style.removeProperty('--ar'); cur.cleanup = DEMOS[d.demo](app); }
    else { phone.style.setProperty('--ar', d.s[0].w + ' / ' + d.s[0].h); cur.cleanup = shots(app, d); }

    root.hidden = false;
    document.documentElement.classList.add('tp-open');
    if (!reduce && from) {
      phone.style.transition = 'none';
      phone.style.transform = rectTransform(from);
      phone.style.opacity = '0';
      phone.getBoundingClientRect();
      phone.style.transition = '';
      phone.style.transform = '';
      phone.style.opacity = '';
    }
    requestAnimationFrame(function () { root.classList.add('on'); });
    setTimeout(function () { splash.classList.add('gone'); }, reduce ? 0 : 520);
    root.querySelector('.tp-x').focus({ preventScroll: true });
    return true;
  }

  function close(instant) {
    if (!cur) return;
    var c = cur; cur = null;
    if (c.cleanup) c.cleanup();
    root.classList.remove('on');
    var done = function () {
      root.hidden = true;
      phone.style.transform = ''; phone.style.opacity = '';
      app.innerHTML = '';
      document.documentElement.classList.remove('tp-open');
    };
    if (instant || reduce || !c.from) { done(); }
    else {
      phone.style.transform = rectTransform(c.from);
      phone.style.opacity = '0';
      setTimeout(done, 380);
    }
    if (c.from && !instant) c.from.focus({ preventScroll: true });
  }

  root.querySelector('.tp-scrim').addEventListener('click', function () { close(); });
  root.querySelector('.tp-x').addEventListener('click', function () { close(); });
  root.querySelector('.tp-home').addEventListener('click', function () { close(); });
  document.addEventListener('keydown', function (e) {
    if (!cur) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') { // keep focus inside the dialog
      var f = Array.prototype.filter.call(root.querySelectorAll('button, a[href], [tabindex="0"]'), function (x) { return !x.hidden && x.offsetParent; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-try]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (open(a.getAttribute('data-try'), a)) e.preventDefault();
  });

  }

  // ---- Screenshots: full screen, swipe or tap the sides -------------------------------------
  function shots(host, d) {
    host.classList.add('tp-shots-app');
    var rail = el('div', 'tp-shots');
    rail.tabIndex = 0;
    rail.setAttribute('aria-label', d.t + ' screens. Swipe, tap the sides, or use the arrow keys.');
    var dots = el('div', 'tp-dots');
    d.s.forEach(function (s, i) {
      var img = el('img');
      img.src = s.f; img.width = s.w; img.height = s.h;
      img.alt = d.t + ', screen ' + (i + 1) + ' of ' + d.s.length;
      img.decoding = 'async';
      if (i > 1) img.loading = 'lazy';
      rail.appendChild(img);
      dots.appendChild(el('i'));
    });
    host.appendChild(rail);
    if (d.s.length > 1) host.appendChild(dots);
    var idx = 0;
    var mark = function () { Array.prototype.forEach.call(dots.children, function (x, i) { x.classList.toggle('on', i === idx); }); };
    var go = function (i) { idx = Math.max(0, Math.min(d.s.length - 1, i)); rail.scrollTo({ left: idx * rail.clientWidth, behavior: reduce ? 'auto' : 'smooth' }); mark(); };
    rail.addEventListener('scroll', function () { var i = Math.round(rail.scrollLeft / rail.clientWidth); if (i !== idx) { idx = i; mark(); } }, { passive: true });
    rail.addEventListener('click', function (e) { var r = rail.getBoundingClientRect(); go(idx + (e.clientX - r.left < r.width * 0.35 ? -1 : 1)); });
    rail.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); } });
    mark();
    return null;
  }

  // ---- Shared bits for the rebuilt apps -----------------------------------------------------
  function statusBar() {
    var b = el('div', 'tp-status', '<span class="tp-clock"></span><span>' + ms('signal_wifi_4_bar') + ms('battery_full') + '</span>');
    var t = b.querySelector('.tp-clock');
    var tick = function () { var n = new Date(); t.textContent = n.getHours() + ':' + String(n.getMinutes()).padStart(2, '0'); };
    tick();
    var id = setInterval(tick, 10000);
    return { node: b, stop: function () { clearInterval(id); } };
  }
  function ampm(d, tz) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz }).toLowerCase();
  }

  var DEMOS = {};

  // ---- Calculator --------------------------------------------------------------------------
  DEMOS.calculator = function (host) {
    var sb = statusBar();
    host.classList.add('cx');
    host.appendChild(sb.node);
    host.insertAdjacentHTML('beforeend',
      '<div class="cx-top"><span class="cx-mode">DEG</span>' + ms('more_vert') + '</div>' +
      '<div class="cx-disp" aria-live="polite"><div class="cx-expr"></div><div class="cx-res"></div></div>' +
      '<div class="cx-grab"></div>' +
      '<div class="cx-sci"></div>' +
      '<div class="cx-keys"></div>');
    var exprEl = host.querySelector('.cx-expr'), resEl = host.querySelector('.cx-res');
    var modeEl = host.querySelector('.cx-mode');
    var sci = host.querySelector('.cx-sci'), keys = host.querySelector('.cx-keys');
    var deg = true, inv = false, expr = '', justEq = false;

    var SCI = [['√', '√('], ['π', 'π'], ['^', '^'], ['!', '!'], ['DEG', 'deg'], ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['INV', 'inv'], ['e', 'e'], ['ln', 'ln('], ['log', 'log(']];
    var KEYS = [['AC', 'ac', 'l'], ['( )', 'par', 'l'], ['%', '%', 'l'], ['÷', '÷', 'o'], ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'o'], ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'o'], ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'o'], ['0', '0'], ['.', '.'], ['⌫', 'bs'], ['=', '=', 'o']];
    SCI.forEach(function (k) { var b = el('button', 'cx-s', k[0]); b.type = 'button'; b.dataset.k = k[1]; sci.appendChild(b); });
    KEYS.forEach(function (k) {
      var b = el('button', 'cx-k' + (k[2] ? ' ' + k[2] : ''), k[1] === 'bs' ? ms('backspace') : k[0]);
      b.type = 'button'; b.dataset.k = k[1];
      b.setAttribute('aria-label', { ac: 'Clear', par: 'Brackets', bs: 'Delete', '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '+': 'Plus', '=': 'Equals' }[k[1]] || k[0]);
      keys.appendChild(b);
    });

    // A small parser, so nothing is passed to eval(). Unclosed brackets close at the end.
    function evaluate(s) {
      var t = [], i = 0, m;
      while (i < s.length) {
        var c = s[i];
        if ((m = /^\d*\.?\d+|^\d+\./.exec(s.slice(i)))) { t.push({ n: parseFloat(m[0]) }); i += m[0].length; continue; }
        if ((m = /^(asin|acos|atan|sin|cos|tan|ln|log)/.exec(s.slice(i)))) { t.push({ f: m[0] }); i += m[0].length; continue; }
        t.push({ o: c }); i++;
      }
      var p = 0;
      var peek = function () { return t[p]; };
      var isO = function (o) { return t[p] && t[p].o === o; };
      var startsPrimary = function () { var k = t[p]; return k && (k.n != null || k.f || k.o === '(' || k.o === 'π' || k.o === 'e' || k.o === '√'); };
      var rad = function (x) { return deg ? x * Math.PI / 180 : x; };
      var unrad = function (x) { return deg ? x * 180 / Math.PI : x; };
      var fact = function (n) { if (n < 0 || n !== Math.floor(n) || n > 170) return NaN; var r = 1; for (var j = 2; j <= n; j++) r *= j; return r; };
      function expr() { var v = term(); while (isO('+') || isO('−')) { var o = t[p++].o; var r = term(); v = o === '+' ? v + r : v - r; } return v; }
      function term() {
        var v = power();
        for (;;) {
          if (isO('×')) { p++; v *= power(); }
          else if (isO('÷')) { p++; v /= power(); }
          else if (startsPrimary()) { v *= power(); }
          else return v;
        }
      }
      function power() { var b = unary(); if (isO('^')) { p++; return Math.pow(b, power()); } return b; }
      function unary() { if (isO('−')) { p++; return -unary(); } if (isO('+')) { p++; return unary(); } return postfix(); }
      function postfix() { var v = primary(); for (;;) { if (isO('!')) { p++; v = fact(v); } else if (isO('%')) { p++; v /= 100; } else return v; } }
      function group() { var v = expr(); if (isO(')')) p++; return v; }
      function primary() {
        var k = peek();
        if (!k) throw 0;
        if (k.n != null) { p++; return k.n; }
        if (k.o === 'π') { p++; return Math.PI; }
        if (k.o === 'e') { p++; return Math.E; }
        if (k.o === '√') { p++; if (isO('(')) { p++; return Math.sqrt(group()); } return Math.sqrt(postfix()); }
        if (k.o === '(') { p++; return group(); }
        if (k.f) {
          p++; if (isO('(')) p++;
          var x = group();
          switch (k.f) {
            case 'sin': return Math.sin(rad(x)); case 'cos': return Math.cos(rad(x)); case 'tan': return Math.tan(rad(x));
            case 'asin': return unrad(Math.asin(x)); case 'acos': return unrad(Math.acos(x)); case 'atan': return unrad(Math.atan(x));
            case 'ln': return Math.log(x); case 'log': return Math.log10(x);
          }
        }
        throw 0;
      }
      var v = expr();
      if (p < t.length) throw 0;
      return v;
    }
    function fmt(v) {
      if (!isFinite(v)) return 'Error';
      if (Math.abs(v) < 1e-12) v = 0;
      var r = parseFloat(v.toPrecision(15));
      var s = Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-9 && r !== 0) ? r.toExponential(9).replace(/\.?0+e/, 'e') : String(r);
      return s.replace('-', '−');
    }
    function show() {
      exprEl.textContent = expr || '0';
      exprEl.style.fontSize = expr.length > 12 ? (expr.length > 20 ? '26px' : '34px') : '';
      var r = '';
      if (expr && /[^\d.]/.test(expr.replace(/^−/, ''))) { try { r = fmt(evaluate(expr)); } catch (e) { r = ''; } }
      resEl.textContent = r;
    }
    function press(k) {
      var last = expr.slice(-1);
      var endsValue = /[\dπe)!%.]/.test(last);
      if (justEq && /^[\d.]$|^(√\(|π|e|sin\(|cos\(|tan\(|ln\(|log\(|asin\(|acos\(|atan\()$/.test(k)) expr = '';
      justEq = false;
      if (k === 'ac') expr = '';
      else if (k === 'bs') expr = expr.replace(/(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|ln\(|log\(|√\(|.)$/, '');
      else if (k === 'par') {
        var open = (expr.match(/\(/g) || []).length, shut = (expr.match(/\)/g) || []).length;
        expr += open > shut && endsValue ? ')' : '(';
      }
      else if (k === '=') {
        try { var v = fmt(evaluate(expr)); if (v !== 'Error') { expr = v; justEq = true; } else resEl.textContent = 'Error'; } catch (e) { resEl.textContent = 'Error'; return; }
        exprEl.textContent = expr; resEl.textContent = ''; return;
      }
      else if (k === 'deg') { deg = !deg; modeEl.textContent = deg ? 'DEG' : 'RAD'; sci.querySelector('[data-k="deg"]').textContent = deg ? 'RAD' : 'DEG'; }
      else if (k === 'inv') {
        inv = !inv;
        ['sin', 'cos', 'tan'].forEach(function (f) { var b = sci.querySelector('[data-k="' + f + '("],[data-k="a' + f + '("]'); b.dataset.k = (inv ? 'a' : '') + f + '('; b.innerHTML = f + (inv ? '<sup>−1</sup>' : ''); });
        sci.querySelector('[data-k="inv"]').classList.toggle('on', inv);
      }
      else if (/^[+×÷^]$/.test(k)) { if (!expr) return; expr = /[+−×÷^]$/.test(expr) ? expr.slice(0, -1) + k : expr + k; }
      else if (k === '−') { expr = /[+−]$/.test(expr) ? expr.slice(0, -1) + k : expr + k; }
      else if (k === '.') { var seg = expr.split(/[^\d.]/).pop(); if (seg.indexOf('.') < 0) expr += seg ? '.' : '0.'; }
      else expr += k;
      show();
    }
    host.addEventListener('click', function (e) { var b = e.target.closest('button[data-k]'); if (b) press(b.dataset.k); });
    var onKey = function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var map = { '*': '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: 'bs', Delete: 'ac', '.': '.', '^': '^', '%': '%', '!': '!', '(': '(', ')': ')' };
      var k = /^\d$/.test(e.key) ? e.key : map[e.key];
      if (!k) return;
      e.preventDefault();
      if (k === '(' || k === ')') { expr += k; show(); } else press(k);
    };
    document.addEventListener('keydown', onKey);
    show();
    return function () { sb.stop(); document.removeEventListener('keydown', onKey); };
  };

  // ---- Clock -------------------------------------------------------------------------------
  DEMOS.clock = function (host) {
    var sb = statusBar();
    host.classList.add('ck');
    host.appendChild(sb.node);
    var body = el('div', 'ck-body');
    var nav = el('nav', 'ck-nav');
    nav.setAttribute('aria-label', 'Clock tabs');
    host.appendChild(body);
    host.appendChild(nav);

    var TABS = [
      { id: 'alarm', icon: 'alarm', name: 'Alarm', act: 'New alarm', actIcon: 'add' },
      { id: 'clock', icon: 'public', name: 'Clock', act: 'Add city', actIcon: 'public' },
      { id: 'timer', icon: 'hourglass_empty', name: 'Timer', act: 'New timer', actIcon: 'add' },
      { id: 'stopwatch', icon: 'timer', name: 'Stopwatch', act: 'Start', actIcon: 'play_arrow' },
      { id: 'bedtime', icon: 'bedtime', name: 'Bedtime', act: 'Bedtime', actIcon: 'bedtime' }
    ];
    var CITIES = [['New York', 'America/New_York'], ['London', 'Europe/London'], ['Tokyo', 'Asia/Tokyo'], ['Berlin', 'Europe/Berlin'], ['São Paulo', 'America/Sao_Paulo'], ['Sydney', 'Australia/Sydney'], ['Dubai', 'Asia/Dubai'], ['Singapore', 'Asia/Singapore']];
    var state = {
      tab: 'clock',
      cities: 3,
      alarms: [{ h: 7, m: 0, days: 'Weekdays', on: true }, { h: 9, m: 0, days: 'Sat', on: true }, { h: 6, m: 30, days: 'Sun', on: false }],
      timers: [{ total: 300, left: 292, run: true }, { total: 600, left: 473, run: true }],
      sw: { run: false, start: 0, acc: 0, laps: [] }
    };
    var timerId = null, last = Date.now();

    function offsetMin(tz, now) {
      var a = new Date(now.toLocaleString('en-US', { timeZone: tz })), b = new Date(now.toLocaleString('en-US'));
      return Math.round((a - b) / 60000);
    }
    function diffText(min) {
      if (min === 0) return 'Same time';
      var h = Math.floor(Math.abs(min) / 60), m = Math.abs(min) % 60;
      return (h ? h + ' hr' : '') + (h && m ? ' ' : '') + (m ? m + ' min' : '') + (min > 0 ? ' ahead' : ' behind');
    }
    function mmss(s) { s = Math.max(0, Math.ceil(s)); var m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); }
    function swText(ms_) {
      var cs = Math.floor(ms_ / 10) % 100, s = Math.floor(ms_ / 1000) % 60, m = Math.floor(ms_ / 60000);
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '<small>.' + String(cs).padStart(2, '0') + '</small>';
    }
    function swNow() { var w = state.sw; return w.acc + (w.run ? Date.now() - w.start : 0); }
    function nextAlarm() {
      var on = state.alarms.filter(function (a) { return a.on; });
      if (!on.length) return '';
      var a = on[0];
      return ms('alarm') + ' ' + a.days + ', ' + ampm(new Date(2000, 0, 1, a.h, a.m));
    }
    function head(title) { return '<div class="ck-head"><h3>' + title + '</h3>' + ms('settings') + '</div>'; }

    function render() {
      var now = new Date(), h = '';
      if (state.tab === 'clock') {
        h += head('Clock');
        h += '<div class="ck-big"><div class="ck-time">' + ampm(now) + '</div><div class="ck-date">' +
          now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^(\w+)/, '$1,') + '</div>' +
          '<div class="ck-next">' + nextAlarm() + '</div></div>';
        h += '<div class="ck-card">';
        CITIES.slice(0, state.cities).forEach(function (c) {
          var hr = parseInt(now.toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: c[1] }), 10) % 24;
          h += '<div class="ck-row"><div><b>' + c[0] + '</b><small>' + diffText(offsetMin(c[1], now)) + '</small></div>' +
            '<span class="ck-rt">' + ms(hr >= 6 && hr < 18 ? 'light_mode' : 'dark_mode') + ampm(now, c[1]) + '</span></div>';
        });
        h += '</div>';
      } else if (state.tab === 'alarm') {
        h += head('Alarm') + '<div class="ck-list">';
        state.alarms.forEach(function (a, i) {
          h += '<div class="ck-card ck-alarm' + (a.on ? '' : ' off') + '"><div><div class="ck-atime">' + ampm(new Date(2000, 0, 1, a.h, a.m)) + '</div><small>' + a.days + '</small></div>' +
            '<button type="button" class="ck-sw' + (a.on ? ' on' : '') + '" role="switch" aria-checked="' + a.on + '" aria-label="Alarm ' + (i + 1) + '" data-alarm="' + i + '"><i></i></button></div>';
        });
        h += '</div>';
      } else if (state.tab === 'timer') {
        h += head('Timer') + '<div class="ck-list">';
        if (!state.timers.length) h += '<p class="ck-empty">No timers. Tap New timer.</p>';
        state.timers.forEach(function (t, i) {
          h += '<div class="ck-card ck-timer"><small>Timer</small><div class="ck-ttime" data-t="' + i + '">' + mmss(t.left) + '</div>' +
            '<div class="ck-prog"><i style="width:' + (100 - t.left / t.total * 100) + '%" data-p="' + i + '"></i></div>' +
            '<div class="ck-tbtns"><button type="button" class="ck-chip" data-add="' + i + '">Add 1 min</button>' +
            '<button type="button" class="ck-round" data-pause="' + i + '" aria-label="' + (t.run ? 'Pause' : 'Resume') + '">' + ms(t.run ? 'pause' : 'play_arrow') + '</button>' +
            '<button type="button" class="ck-round" data-del="' + i + '" aria-label="Delete">' + ms('delete') + '</button></div></div>';
        });
        h += '</div>';
      } else if (state.tab === 'stopwatch') {
        h += head('Stopwatch') + '<div class="ck-sw-big"><div class="ck-swt">' + swText(swNow()) + '</div>' +
          '<div class="ck-tbtns center"><button type="button" class="ck-round lg" data-sw="lap" aria-label="' + (state.sw.run ? 'Lap' : 'Reset') + '">' + ms(state.sw.run ? 'flag' : 'refresh') + '</button></div></div>';
        if (state.sw.laps.length) {
          h += '<div class="ck-card ck-laps">';
          state.sw.laps.slice().reverse().forEach(function (l, i) { h += '<div class="ck-row"><span>Lap ' + (state.sw.laps.length - i) + '</span><span>' + swText(l) + '</span></div>'; });
          h += '</div>';
        }
      } else {
        h += head('Bedtime') + '<div class="ck-card ck-bed"><div class="ck-row"><div><b>' + ms('bedtime') + ' Bedtime</b><small>Every night</small></div><span class="ck-rt">11:00 pm</span></div>' +
          '<div class="ck-row"><div><b>' + ms('light_mode') + ' Wake up</b><small>Weekdays</small></div><span class="ck-rt">7:00 am</span></div></div>' +
          '<p class="ck-empty">8 hours of sleep. Your phone goes quiet at bedtime.</p>';
      }
      body.innerHTML = h;

      var n = '';
      TABS.forEach(function (t) {
        var on = t.id === state.tab;
        var label = on ? (t.id === 'stopwatch' ? (state.sw.run ? 'Pause' : 'Start') : t.act) : t.name;
        var icon = on ? (t.id === 'stopwatch' ? (state.sw.run ? 'pause' : 'play_arrow') : t.actIcon) : t.icon;
        n += '<button type="button" class="ck-tab' + (on ? ' on' : '') + '" data-tab="' + t.id + '"' + (on ? ' aria-current="page"' : '') + ' aria-label="' + label + '">' + ms(icon) + (on ? '<span>' + label + '</span>' : '') + '</button>';
      });
      nav.innerHTML = n;
    }

    // Live parts update in place, so taps are not lost to re-rendering.
    function tick() {
      var now = Date.now(), dt = (now - last) / 1000; last = now;
      var changed = false;
      state.timers.forEach(function (t) { if (t.run && t.left > 0) { t.left = Math.max(0, t.left - dt); if (t.left === 0) { t.run = false; changed = true; } } });
      if (state.tab === 'timer') {
        state.timers.forEach(function (t, i) {
          var a = body.querySelector('[data-t="' + i + '"]'), p = body.querySelector('[data-p="' + i + '"]');
          if (a) a.textContent = mmss(t.left);
          if (p) p.style.width = (100 - t.left / t.total * 100) + '%';
        });
        if (changed) render();
      } else if (state.tab === 'stopwatch') {
        var s = body.querySelector('.ck-swt'); if (s) s.innerHTML = swText(swNow());
      } else if (state.tab === 'clock' && new Date().getSeconds() === 0) {
        render();
      }
      timerId = requestAnimationFrame(tick);
    }

    host.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var d = b.dataset;
      if (d.tab) {
        if (d.tab !== state.tab) { state.tab = d.tab; }
        else if (d.tab === 'clock') { state.cities = state.cities >= CITIES.length ? 3 : state.cities + 1; }
        else if (d.tab === 'timer') { state.timers.push({ total: 300, left: 300, run: true }); }
        else if (d.tab === 'alarm') { state.alarms.push({ h: 8, m: 15, days: 'Tomorrow', on: true }); }
        else if (d.tab === 'stopwatch') {
          var w = state.sw;
          if (w.run) { w.acc += Date.now() - w.start; w.run = false; } else { w.start = Date.now(); w.run = true; }
        }
        render();
        var f = nav.querySelector('[data-tab="' + d.tab + '"]'); if (f) f.focus({ preventScroll: true });
        return;
      }
      if (d.alarm) { var a = state.alarms[+d.alarm]; a.on = !a.on; }
      if (d.add) { var t = state.timers[+d.add]; t.left += 60; t.total += 60; }
      if (d.pause) { var t2 = state.timers[+d.pause]; if (t2.left > 0) t2.run = !t2.run; }
      if (d.del) { state.timers.splice(+d.del, 1); }
      if (d.sw) { var w2 = state.sw; if (w2.run) w2.laps.push(swNow()); else { w2.acc = 0; w2.laps = []; } }
      render();
    });

    render();
    timerId = requestAnimationFrame(tick);
    return function () { sb.stop(); cancelAnimationFrame(timerId); };
  };
})();
