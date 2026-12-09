/* ============================================================
   The flip-through edition (Winter 2027 page, edition-winter.html)

   The hero cover opens on hover (CSS); a click on it, or on "Flip
   through the magazine", opens a full-screen reader whose pages turn
   like paper (StPageFlip 2.0.7, MIT, js/vendor/page-flip.browser.js,
   loaded on first use).

   Every page is built from the edition page's own markup, so the
   magazine always matches it:
     cover            the cover art (hard)
     2  letter        <template id="wx-letter">
     3  contents      the sections and stories (each line turns to its page)
     per section      the cover's panel (.wx-part data-art, --sec colour) and
                      the editor's note (<template id="wx-note-<id>">), then
                      one page per story (.wx-story: art, title, dek, byline)
     masthead         editors (fixed below) + every writer in the bylines
     last page        "12.15" / out now
     back cover       (hard)
   Before launch (body[data-upcoming]) stories say "Out December 15";
   after it they link to the story.
   ============================================================ */
(function () {
  'use strict';

  var hits = document.querySelectorAll('[data-wx-flipbook]');
  var book = document.querySelector('[data-wx-book]');
  if (!hits.length) return;

  var LIB = '/js/vendor/page-flip.browser.js?v=2.0.7';
  var RATIO = 3584 / 4800;                  // the printed page: the cover's own proportions
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var UPCOMING = document.body.getAttribute('data-upcoming');
  var EDITION = document.body.getAttribute('data-edition') || 'Winter 2027';
  var EDITORS_IN_CHIEF = 'Yair Ben-Dor and Aidan Schurr';

  var libPromise = null;
  function loadLib() {
    if (window.St && window.St.PageFlip) return Promise.resolve();
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = LIB; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { libPromise = null; reject(new Error('page-flip failed to load')); };
      document.head.appendChild(s);
    });
    return libPromise;
  }
  // warm up as soon as someone shows interest in the magazine
  hits.forEach(function (b) {
    b.addEventListener('pointerenter', function () { loadLib().catch(function () {}); }, { once: true });
    b.addEventListener('focus', function () { loadLib().catch(function () {}); }, { once: true });
    b.addEventListener('click', function (ev) { ev.preventDefault(); open(); });
  });
  if (book) book.addEventListener('click', function (ev) { if (!ev.target.closest('[data-wx-flipbook]')) open(); });

  /* ---------- reading the edition page ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }

  function readEdition() {
    var parts = [].slice.call(document.querySelectorAll('#wx-stories .wx-part'));
    return parts.map(function (pt) {
      var id = pt.getAttribute('data-sec') || '';
      var stories = [];
      for (var e = pt.nextElementSibling; e && !e.classList.contains('wx-part'); e = e.nextElementSibling) {
        if (e.classList.contains('wx-story')) stories.push(readStory(e));
      }
      var tpl = document.getElementById('wx-note-' + id);
      return {
        id: id,
        no: text(pt.querySelector('.wx-part-no')),
        em: text(pt.querySelector('.wx-part-t em')),
        name: text(pt.querySelector('.wx-part-t em')).replace(/^\w/, function (c) { return c.toUpperCase(); }),
        color: pt.style.getPropertyValue('--sec').trim() || '#3b6e8f',
        art: pt.getAttribute('data-art') || '',
        note: tpl ? tpl.innerHTML : '',
        editor: tpl ? text(tpl.content.querySelector('.wx-note-name')) : '',
        stories: stories
      };
    });
  }
  function readStory(card) {
    var h = card.querySelector('h3'), title = '';
    if (h) h.childNodes.forEach(function (n) { if (n.nodeType === 3) title += n.textContent; });
    var img = card.querySelector('.wx-story-img img');
    var src = img ? (img.getAttribute('src') || '') : '';
    var by = card.querySelector('.wx-story-by');
    var fmt = by && by.querySelector('span') ? text(by.querySelector('span')).replace(/^·\s*/, '') : '';
    var name = by ? text(by).replace(fmt, '').replace(/·\s*$/, '').replace(/^By\s+/i, '').trim() : '';
    var link = card.querySelector('a');
    return {
      title: title.trim(),
      t2: text(card.querySelector('.wx-story-t2')),
      kicker: text(card.querySelector('.wx-story-kicker')),
      dek: text(card.querySelector('.wx-story-dek')),
      by: name, format: fmt,
      img: src, img2: src.replace('-800.webp', '-1600.webp'),
      href: link ? link.getAttribute('href') : ''
    };
  }

  /* ---------- the pages ---------- */
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var ARROW = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function folio(n, right) {
    return '<p class="mg-folio" aria-hidden="true"><b>' + n + '</b><span>' + (right || 'The Catalyst &middot; ' + esc(EDITION)) + '</span></p>';
  }
  function page(cls, inner, opts) {
    opts = opts || {};
    // StPageFlip rewrites each page's style attribute as it draws, so the
    // section colour lives on an inner layer
    return '<div class="mg-page ' + cls + '"' + (opts.hard ? ' data-density="hard"' : '') + '><div class="mg-in"' + (opts.color ? ' style="--sec:' + esc(opts.color) + '"' : '') + '>' + inner + '</div></div>';
  }

  function buildPages(ed, big) {
    var pages = [];
    var pick = function (s) { return big ? s.img2 : s.img; };

    // plan the numbers first: contents needs them
    var at = 3;                                   // 0 cover, 1 letter, 2 contents
    ed.forEach(function (sec) { sec.at = at; at += 2; sec.stories.forEach(function (s) { s.at = at++; }); });
    var mastAt = at, endAt = at + 1;

    var coverSrc = big ? '/edition-art/winter/cover-2027-1600.webp?v=4' : '/edition-art/winter/cover-2027-1100.webp?v=4';
    pages.push(page('mg-cover', '<img src="' + coverSrc + '" alt="" decoding="async">', { hard: true }));

    var letter = document.getElementById('wx-letter');
    pages.push(page('mg-letter', '<div class="mg-pad">' + (letter ? letter.innerHTML : '') + '</div>' + folio(2)));

    var toc = '<div class="mg-toc-h"><h2>Contents</h2><span>The future of health is&hellip;</span></div>';
    ed.forEach(function (sec) {
      toc += '<div class="mg-toc-sec" style="--sec:' + esc(sec.color) + '">' +
        '<p class="mg-toc-st"><i></i><b>' + esc(sec.no) + '</b><em>' + esc(sec.em) + '</em></p>' +
        sec.stories.map(function (s) {
          return '<button type="button" class="mg-go" data-go="' + s.at + '"><span class="mg-go-n">' + (s.at + 1) + '</span><span class="mg-go-t">' + esc(s.title) + '<small>' + esc(s.by) + '</small></span></button>';
        }).join('') + '</div>';
    });
    pages.push(page('mg-toc', '<div class="mg-pad">' + toc + '</div>' + folio(3)));

    ed.forEach(function (sec) {
      var list = sec.stories.map(function (s) {
        return '<button type="button" class="mg-go" data-go="' + s.at + '"><span class="mg-go-n">' + (s.at + 1) + '</span><span class="mg-go-t">' + esc(s.title) + '</span></button>';
      }).join('');
      pages.push(page('mg-open',
        '<div class="mg-pad">' +
          (sec.art ? '<figure class="mg-open-art"><img src="' + esc(sec.art) + '" alt="" decoding="async"></figure>' : '') +
          '<p class="mg-open-no">Section ' + esc(sec.no) + '</p>' +
          '<h2 class="mg-open-h">The future of health is <em>' + esc(sec.em) + '</em></h2>' +
          '<div class="mg-open-list">' + list + '</div>' +
        '</div>' + folio(sec.at + 1, esc(sec.name)), { color: sec.color }));
      pages.push(page('mg-note', '<div class="mg-pad">' + sec.note + '</div>' + folio(sec.at + 2, 'A note from the editor'), { color: sec.color }));

      sec.stories.forEach(function (s, i) {
        var b = i % 2 === 1;                      // left pages lead with the art, right pages with the headline
        var out = UPCOMING
          ? '<p class="mg-out">' + LOCK + 'Out ' + esc(UPCOMING) + '</p>'
          : '<p class="mg-out"><a class="mg-read" href="' + esc(s.href || '/edition-winter#stories') + '" data-read>Read the story' + ARROW + '</a></p>';
        var body =
          '<div class="mg-body">' +
            '<p class="mg-kick">' + esc(sec.no) + ' &middot; ' + esc(sec.name) + '</p>' +
            '<h2 class="mg-h">' + esc(s.title) + '</h2>' +
            (s.t2 ? '<p class="mg-t2">' + esc(s.t2) + '</p>' : '') +
            '<span class="mg-rule"></span>' +
            (s.dek ? '<p class="mg-dek">' + esc(s.dek) + '</p>' : '') +
            '<p class="mg-by">By <b>' + esc(s.by) + '</b>' + (s.format ? ' &middot; ' + esc(s.format) : '') + '</p>' +
            out +
          '</div>';
        var art = '<figure class="mg-art"><img src="' + esc(pick(s)) + '" alt="" decoding="async"></figure>';
        pages.push(page('mg-story ' + (b ? 'mg-b' : 'mg-a'),
          (b ? '<span class="mg-ghost" aria-hidden="true">' + esc(sec.no) + '</span>' : '') +
          '<div class="mg-pad">' + art + body + '</div>' + folio(s.at + 1, esc(sec.name)), { color: sec.color }));
      });
    });

    // masthead: the editors, then every writer in the bylines
    var writers = {};
    ed.forEach(function (sec) { sec.stories.forEach(function (s) { s.by.split(/\s+and\s+|,\s*/).forEach(function (n) { n = n.trim(); if (n) writers[n] = 1; }); }); });
    var names = Object.keys(writers).sort(function (a, b) {
      var la = a.split(' ').slice(-1)[0], lb = b.split(' ').slice(-1)[0];
      return la === lb ? a.localeCompare(b) : la.localeCompare(lb);
    });
    pages.push(page('mg-mast',
      '<div class="mg-pad"><h2>Masthead</h2>' +
        '<p class="mg-mast-intro">The Catalyst is Washington, D.C.&rsquo;s student-run science magazine. These are the people who made this edition.</p>' +
        '<div class="mg-mast-g"><h3>Editors-in-Chief</h3><p>' + esc(EDITORS_IN_CHIEF) + '</p></div>' +
        '<div class="mg-mast-g"><h3>Section editors</h3>' + ed.map(function (sec) { return '<p>' + esc(sec.editor) + ' <span>&middot; ' + esc(sec.name) + '</span></p>'; }).join('') + '</div>' +
        '<div class="mg-mast-g"><h3>Writers</h3><div class="mg-mast-cols">' + names.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</div></div>' +
      '</div>' + folio(mastAt + 1)));

    var tiles = ed.map(function (sec) { return '<i style="background:' + esc(sec.color) + '"></i>'; }).join('');
    pages.push(page('mg-end',
      '<div class="mg-pad">' +
        (UPCOMING
          ? '<p class="mg-end-big">12<span>.</span>15</p><p class="mg-end-t">Every story in this edition goes live on ' + esc(UPCOMING) + ' at catalyst-magazine.com. Subscribe, and we&rsquo;ll send it to you the day it&rsquo;s out.</p>' +
            '<div class="mg-end-row"><button type="button" class="mg-btn is-solid" data-subscribe>Subscribe</button><button type="button" class="mg-btn" data-go="0">Back to the cover</button></div>'
          : '<p class="mg-end-big">Out <span>now</span></p><p class="mg-end-t">Every story in this edition is live at catalyst-magazine.com.</p>' +
            '<div class="mg-end-row"><a class="mg-btn is-solid" href="#stories" data-read>Read the edition</a><button type="button" class="mg-btn" data-go="0">Back to the cover</button></div>') +
        '<div class="mg-end-tiles" aria-hidden="true">' + tiles + '</div>' +
      '</div>' + folio(endAt + 1)));

    pages.push(page('mg-back',
      '<div class="mg-pad">' +
        '<img class="mg-back-logo" src="/NewLogoShape-128.webp" alt="" width="128" height="128">' +
        '<p class="mg-back-name">The Catalyst</p>' +
        '<p class="mg-back-tag">STEM in the Nation&rsquo;s Capital</p>' +
        '<div class="mg-back-tiles" aria-hidden="true">' + tiles + '</div>' +
        '<p class="mg-back-foot">catalyst-magazine.com &middot; ' + esc(EDITION) + ' &middot; No. 06</p>' +
      '</div>', { hard: true }));

    return pages;
  }

  /* ---------- the reader ---------- */
  var dlg, stage, bookEl, shadow, atEl, prevBtn, nextBtn, flip = null, current = 0, total = 0, opened = false, layout = null, resizeT = 0;

  function sizes() {
    var W = window.innerWidth, H = window.innerHeight;
    var phone = W < 700;
    var barH = phone ? 56 : 64, footH = phone ? 60 : 56;
    var side = phone ? 10 : 100;
    var aw = W - side * 2, ah = H - barH - footH - (phone ? 8 : 24);
    var landscape = !phone && aw >= 2 * 300 && (aw / 2) / ah > RATIO * 0.62;
    // phones are tall: the page grows taller than print (down to 0.56) and
    // its type grows with it (--fb-k), so the words stay readable
    var r = phone ? Math.max(0.56, Math.min(RATIO, aw / ah)) : RATIO;
    var pw = landscape ? Math.min(ah * r, aw / 2) : Math.min(ah * r, aw);
    pw = Math.max(220, Math.floor(pw));
    var k = 1 + (RATIO / r - 1) * 0.75;
    return { pw: pw, ph: Math.floor(pw / r), landscape: landscape, phone: phone, k: Math.round(k * 100) / 100 };
  }

  function buildDialog() {
    dlg = document.createElement('dialog');
    dlg.className = 'fb';
    dlg.setAttribute('aria-label', 'The Catalyst, ' + EDITION + ': flip through the edition');
    dlg.innerHTML =
      '<div class="fb-bar">' +
        '<p class="fb-name">The Catalyst<span>' + esc(EDITION) + '</span></p>' +
        '<p class="fb-at" aria-live="polite"></p>' +
        '<div class="fb-tools">' +
          '<button type="button" class="fb-btn" data-go="2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg><span class="fb-btn-t">Contents</span></button>' +
          '<button type="button" class="fb-btn fb-x" aria-label="Close the magazine"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
        '</div>' +
      '</div>' +
      '<div class="fb-stage"><div class="fb-shadow" aria-hidden="true"></div><div class="fb-book"></div></div>' +
      '<div class="fb-foot"><p class="fb-hint">Drag a corner to turn the page, or use the arrows</p></div>' +
      '<button type="button" class="fb-nav fb-prev" aria-label="Previous page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button type="button" class="fb-nav fb-next" aria-label="Next page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
    document.body.appendChild(dlg);
    stage = dlg.querySelector('.fb-stage');
    shadow = dlg.querySelector('.fb-shadow');
    atEl = dlg.querySelector('.fb-at');
    prevBtn = dlg.querySelector('.fb-prev');
    nextBtn = dlg.querySelector('.fb-next');

    dlg.querySelector('.fb-x').addEventListener('click', close);
    prevBtn.addEventListener('click', function () { go(-1); });
    nextBtn.addEventListener('click', function () { go(1); });
    dlg.addEventListener('close', onClosed);
    dlg.addEventListener('cancel', function () { /* Esc: let it close */ });
    dlg.addEventListener('keydown', function (ev) {
      if (!flip) return;
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); go(1); }
      else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); go(-1); }
      else if (ev.key === 'Home') { ev.preventDefault(); turnTo(0); }
      else if (ev.key === 'End') { ev.preventDefault(); turnTo(total - 1); }
    });
    // buttons on the pages (contents lines, "Subscribe", "Read the story") and in the bar
    dlg.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-go], [data-subscribe], [data-read]');
      if (!t || !dlg.contains(t)) return;
      if (t.hasAttribute('data-go')) { ev.preventDefault(); turnTo(+t.getAttribute('data-go')); }
      else if (t.hasAttribute('data-subscribe')) {
        ev.preventDefault(); close();
        var sub = document.querySelector('.wx-close [data-wx-subscribe]') || document.querySelector('[data-wx-subscribe]');
        if (sub) setTimeout(function () { sub.click(); }, 60);
      } else if (t.hasAttribute('data-read')) {
        var href = t.getAttribute('href') || '';
        if (href.charAt(0) === '#' || href.indexOf('/edition-winter#') === 0) {
          ev.preventDefault(); close();
          var target = document.getElementById(href.split('#')[1] || 'stories');
          if (target) setTimeout(function () { target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' }); }, 60);
        }
      }
    });
  }

  // StPageFlip's draw loop never stops on its own: run it only while this
  // instance is the live one and the reader is open
  function retire(inst) {
    if (!inst) return;
    try { inst.destroy(); } catch (e) {}
  }
  function gate(inst) {
    var R = inst.getRender && inst.getRender();
    if (!R || !R.render) return;
    var draw = R.render.bind(R);
    R.render = function (t) { if (inst === flip && dlg && dlg.open) draw(t); };
  }

  function mount(startAt) {
    if (flip) { var old = flip; flip = null; retire(old); }
    stage.querySelectorAll('.fb-book').forEach(function (n) { n.remove(); });
    bookEl = document.createElement('div');
    bookEl.className = 'fb-book';
    stage.appendChild(bookEl);

    layout = sizes();
    var pw = layout.pw, ph = layout.ph;
    dlg.classList.toggle('is-phone', layout.phone);
    dlg.style.setProperty('--fb-k', layout.k);
    bookEl.style.width = (layout.landscape ? pw * 2 : pw) + 'px';
    bookEl.style.height = ph + 'px';
    bookEl.style.setProperty('--pw', pw + 'px');
    dlg.style.setProperty('--ph', ph + 'px');

    var big = pw * (window.devicePixelRatio || 1) > 900;
    var html = buildPages(readEdition(), big);
    total = html.length;
    bookEl.innerHTML = html.join('');

    flip = new window.St.PageFlip(bookEl, {
      width: pw, height: ph, size: 'fixed',
      minWidth: Math.floor(pw * 0.75), maxWidth: pw, minHeight: Math.floor(ph * 0.75), maxHeight: ph,
      showCover: true, usePortrait: true, autoSize: false,
      drawShadow: true, maxShadowOpacity: 0.55,
      flippingTime: REDUCED ? 350 : 1100,
      mobileScrollSupport: false, swipeDistance: 24,
      showPageCorners: true, clickEventForward: true,
      startPage: Math.max(0, Math.min(startAt || 0, total - 1)),
      startZIndex: 1
    });
    gate(flip);
    flip.loadFromHTML(bookEl.querySelectorAll('.mg-page'));
    flip.on('flip', function (e) { current = e.data; dlg.classList.add('is-used'); update(); });
    flip.on('changeState', function (e) { if (e.data === 'user_fold' || e.data === 'flipping') dlg.classList.add('is-used'); });
    current = flip.getCurrentPageIndex();
    update();
  }

  function isLandscape() { return flip && flip.getOrientation && flip.getOrientation() === 'landscape'; }

  function update() {
    if (!flip) return;
    var land = isLandscape();
    var front = current === 0, back = current >= total - 1;
    bookEl.classList.toggle('is-front', land && front);
    bookEl.classList.toggle('is-back', land && back && !front);
    var pw = layout.pw;
    var bw = land ? (front || back ? pw : pw * 2) : pw;
    shadow.style.setProperty('--bw', bw + 'px');
    shadow.style.transform = land ? (front ? 'translateX(0)' : back ? 'translateX(0)' : 'none') : 'none';
    prevBtn.disabled = current <= 0;
    nextBtn.disabled = current >= total - 1;
    var label;
    if (front) label = 'Cover';
    else if (back) label = 'Back cover';
    else if (land) { var l = current % 2 === 1 ? current : current - 1; label = 'Pages ' + (l + 1) + '&ndash;' + (l + 2) + ' of ' + total; }
    else label = 'Page ' + (current + 1) + ' of ' + total;
    atEl.innerHTML = label;
  }

  function go(dir) {
    if (!flip) return;
    dlg.classList.add('is-used');
    // slide the book toward the centre as the cover opens (or closes)
    if (isLandscape()) {
      if (dir > 0 && current === 0) bookEl.classList.remove('is-front');
      if (dir < 0 && current >= total - 1) bookEl.classList.remove('is-back');
    }
    if (dir > 0) flip.flipNext('bottom'); else flip.flipPrev('bottom');
  }
  function turnTo(n) {
    if (!flip) return;
    n = Math.max(0, Math.min(n, total - 1));
    if (n === current) return;
    if (isLandscape()) bookEl.classList.remove('is-front', 'is-back');
    if (REDUCED) { flip.turnToPage(n); current = flip.getCurrentPageIndex(); update(); }
    else flip.flip(n, 'top');
  }

  var lastFocus = null;
  function open() {
    loadLib().then(function () {
      if (!dlg) buildDialog();
      lastFocus = document.activeElement;
      document.documentElement.classList.add('fb-open');
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      var first = !opened, s = sizes();
      if (!flip || !layout || s.pw !== layout.pw || s.ph !== layout.ph || s.landscape !== layout.landscape) mount(opened ? current : 0);
      else update();
      opened = true;
      dlg.querySelector('.fb-x').focus({ preventScroll: true });
      // the first time, the cover swings open by itself
      if (first && current === 0 && !REDUCED) setTimeout(function () { if (flip && current === 0 && dlg.open) go(1); }, 750);
    }).catch(function () {
      // the library could not load: send the reader to the contents instead
      var s = document.getElementById('stories');
      if (s) s.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
    });
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  function onClosed() {
    document.documentElement.classList.remove('fb-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  window.addEventListener('resize', function () {
    if (!dlg || !dlg.open) return;
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var s = sizes();
      if (layout && s.pw === layout.pw && s.ph === layout.ph && s.landscape === layout.landscape) return;
      mount(current);
    }, 220);
  });

  // ?flipbook (or #magazine) opens it straight away: handy for sharing
  if (/[?&]flipbook\b/.test(location.search) || location.hash === '#magazine') {
    window.addEventListener('load', function () { setTimeout(open, 300); });
  }
})();
