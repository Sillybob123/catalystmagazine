/* ============================================================
   The flip-through edition (Winter 2027 team mockup,
   edition-winter-mockup.html)

   The hero cover opens on hover (CSS); a click on it, or on "Flip
   through the magazine", opens a full-screen reader whose pages turn
   like paper: each turning sheet is drawn as strips that bend and catch
   the light (paper()); a spread on desktops (spreadTurn), one page at a
   time on phones and narrow windows (pageTurn).

   The pages come from the edition page's own markup (sections, story
   cards, the editors' letter and notes) plus the full text of every
   piece, which lives only here, in
   /edition-art/winter/2027/magazine.json (built from the edition's
   Drive drafts; the edition page itself shows no article text):
     cover            the cover art (hard)
     2  letter        <template id="wx-letter">
     3  contents      the sections and stories (each line turns to its page)
     per section      a spread: the cover's panel (.wx-part data-art,
                      --sec colour) and the editor's note
                      (<template id="wx-note-<id>">), then every story:
                      an opening page (art, headline, dek, byline, the
                      first lines) and as many text pages as it needs
     masthead         editors (fixed below) + every writer in the bylines
     last page        "12.15" / out now
     back cover       (hard)
   Text is set into pages in the browser, at the size the reader is
   open at (two columns on wide screens, one on phones), so it
   re-flows when the window changes size. Section tabs on the book's
   edge and an "In this issue" list jump to any section or story.
   ============================================================ */
(function () {
  'use strict';

  var hits = document.querySelectorAll('[data-wx-flipbook]');
  var book = document.querySelector('[data-wx-book]');
  if (!hits.length) return;

  var DATA = '/edition-art/winter/2027/magazine.json?v=7';
  var RATIO = 3584 / 4800;                  // the printed page: the cover's own proportions
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var UPCOMING = document.body.getAttribute('data-upcoming');
  var EDITION = document.body.getAttribute('data-edition') || 'Winter 2027';
  var EDITORS_IN_CHIEF = ['Yair Ben-Dor', 'Aidan Schurr', 'Lori Preci'];
  var FONTS = ['400 16px "Source Serif Pro"', 'italic 400 16px "Source Serif Pro"', '600 16px "Source Serif Pro"', 'italic 600 16px "Source Serif Pro"',
    '400 16px Poppins', '500 16px Poppins', '600 16px Poppins', '700 16px Poppins', '600 16px Oswald', '400 16px "Mrs Saint Delafield"'];

  var dataPromise = null;
  function loadData() {
    if (!dataPromise) {
      dataPromise = fetch(DATA, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { dataPromise = null; return null; });
    }
    return dataPromise;
  }
  function loadFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var all = Promise.all(FONTS.map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    return Promise.race([all, new Promise(function (r) { setTimeout(r, 2500); })]);
  }
  function warm() { loadData(); }

  /* ---------- paper that bends ----------
     A sheet drawn as upright strips, each turned on its own, so a page curves
     as it turns the way paper does instead of swinging like a board. pose()
     takes the strips as runs of the sheet, [u0, u1] measured from the spine,
     each with an angle (0: lying flat as a right-hand page, -180: turned
     over); the runs can change every frame, so the strips crowd where the
     paper curves. Every strip is placed from the spine (the host's left edge,
     mid-height) with one perspective, centred at cx, and shaded by how it
     faces the light, with a sheen where it catches it.
     o: width, height, faces (most strips), front (node printed on the front),
     back (node printed on the back, or none for plain paper; ghost: the front
     showing faintly through), persp (px), cx (px). */
  function paper(host, o) {
    var W = o.width, H = o.height, N = o.faces, P = o.persp || 2400, CX = o.cx || 0, OV = 2;
    var wrap = document.createElement('div');
    wrap.className = 'pp' + (o.cls ? ' ' + o.cls : '');
    wrap.setAttribute('aria-hidden', 'true');
    function copy(src) {
      var c = src.cloneNode(true);
      c.classList.remove('is-cur', 'is-near', 'is-turn', 'is-under', 'is-l', 'is-r', 'is-ul', 'is-ur', 'is-hid');
      c.removeAttribute('data-k');
      c.removeAttribute('style');
      [c].concat([].slice.call(c.querySelectorAll('[id]'))).forEach(function (m) { m.removeAttribute('id'); });
      c.querySelectorAll('img').forEach(function (im) { im.loading = 'eager'; im.decoding = 'sync'; if (im.decode) im.decode().catch(function () {}); });
      return c;
    }
    function face(src, cls, ghost) {
      var el = document.createElement('div');
      el.className = cls;
      el.style.height = H + 'px';
      var box = null;
      if (src) {
        box = document.createElement('div');
        box.className = 'pp-box' + (ghost ? ' is-ghost' : '');
        box.style.width = W + 'px'; box.style.height = H + 'px';
        box.appendChild(copy(src));
        el.appendChild(box);
      }
      var sh = document.createElement('i');
      sh.className = 'pp-sh';
      el.appendChild(sh);
      return { el: el, box: box, sh: sh };
    }
    var S = [];
    for (var i = 0; i < N; i++) {
      var f = face(o.front, 'pp-f');
      var b = o.back ? face(o.back, 'pp-b') : face(o.ghost ? o.front : null, 'pp-b is-plain', true);
      wrap.appendChild(f.el); wrap.appendChild(b.el);
      S.push({ f: f, b: b, w: -1, on: true });
    }
    host.appendChild(wrap);
    // light from the front and a little to the left; the sheen is where a
    // strip turns the light straight up at the reader
    var LX = -0.35, LZ = 0.937, HX = -0.178, HZ = 0.984, FLAT = Math.pow(HZ, 60);
    function shade(a, back) {
      var r = a * Math.PI / 180, nx = Math.sin(r), nz = Math.cos(r);
      if (back) { nx = -nx; nz = -nz; }
      var v = Math.min(0.62, Math.max(0, (1 - Math.max(0, nx * LX + nz * LZ) / LZ) * 0.7));
      var sp = Math.pow(Math.max(0, nx * HX + nz * HZ), 60) - FLAT;
      return sp > 0 ? v - sp * 0.34 : v;
    }
    var C = function (v) { return v >= 0 ? 'rgba(18,12,4,' + Math.min(0.8, v).toFixed(3) + ')' : 'rgba(255,251,242,' + Math.min(0.5, -v).toFixed(3) + ')'; };
    var px = function (v) { return v.toFixed(2) + 'px'; };
    return {
      el: wrap,
      // R: [{ u0, u1, a, e0, e1 }] from the spine out; e0/e1: extra shade at each end.
      // Returns how far right the sheet reaches on screen (and sets .near, how far left).
      pose: function (R) {
        var n = Math.min(R.length, N), x = 0, z = 0, far = 0, near = 0;
        for (var j = 0; j < N; j++) {
          var s = S[j];
          if (j >= n) { if (s.on) { s.f.el.style.display = s.b.el.style.display = 'none'; s.on = false; } continue; }
          if (!s.on) { s.f.el.style.display = s.b.el.style.display = ''; s.on = true; }
          var r = R[j], w = r.u1 - r.u0, a = r.a;
          if (Math.abs(s.w - w) > 0.04) { s.f.el.style.width = s.b.el.style.width = px(w + OV); s.w = w; }
          if (s.f.box) s.f.box.style.transform = 'translateX(' + px(-r.u0) + ')';
          if (s.b.box) s.b.box.style.transform = o.back ? 'translateX(' + px(r.u1 - W) + ')' : 'translateX(' + px(r.u1) + ') scaleX(-1)';
          var t = 'translateX(' + px(CX) + ') perspective(' + P + 'px) translate3d(' + px(x - CX) + ',0,' + px(z) + ') rotateY(' + a.toFixed(2) + 'deg)';
          s.f.el.style.transform = t;
          s.b.el.style.transform = t + ' translateX(' + px(w / 2) + ') rotateY(180deg) translateX(' + px(-w / 2) + ')';
          // the shade at each end comes from the angle there, the mean of the strips that meet,
          // so it runs on smoothly into the next strip and the curve shows no steps
          var aL = j ? (R[j - 1].a + a) / 2 : a, aR = j + 1 < n ? (a + R[j + 1].a) / 2 : a, e0 = r.e0 || 0, e1 = r.e1 || 0;
          s.f.sh.style.background = 'linear-gradient(90deg,' + C(shade(aL, false) + e0) + ',' + C(shade(aR, false) + e1) + ')';
          s.b.sh.style.background = 'linear-gradient(270deg,' + C(shade(aL, true) + e0) + ',' + C(shade(aR, true) + e1) + ')';
          var rad = a * Math.PI / 180;
          x += w * Math.cos(rad); z -= w * Math.sin(rad);
          var sx = CX + (x - CX) * P / Math.max(1, P - z);
          if (sx > far) far = sx;
          if (sx < near) near = sx;
        }
        this.near = near;
        return far;
      },
      // n equal strips at the angles A
      strips: function (A) {
        var w = W / A.length;
        return this.pose(A.map(function (a, i) { return { u0: i * w, u1: (i + 1) * w, a: a }; }));
      },
      remove: function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    };
  }

  // on arrival the magazine lies open at a story. It closes itself sheet by
  // sheet, the cover coming down last as the magazine settles into place, and
  // then the cover lifts a little, now and then, to say it opens
  (function intro() {
    if (!book) return;
    var sheets = [2, 1, 0].map(function (n) {
      return {
        f: n ? book.querySelector('.wx-leaf-f[data-sheet="' + n + '"]') : book.querySelector('.wx-cover'),
        b: book.querySelector(n ? '.wx-leaf-b[data-sheet="' + n + '"]' : '.wx-cover-b')
      };
    }).filter(function (s) { return s.f && s.b; });
    var P = 'perspective(2400px) rotateY(', BACK = 'deg) translateX(50%) rotateY(180deg) translateX(-50%)';
    var raf = 0, peeks = 0, timer = 0, stopped = false;
    function set(s, a, z) {
      var sh = Math.abs(Math.sin(a * Math.PI / 180)).toFixed(3);
      s.f.style.transform = P + a.toFixed(2) + 'deg)';
      s.b.style.transform = P + a.toFixed(2) + BACK;
      [s.f, s.b].forEach(function (n) { n.style.setProperty('--sh', sh); n.style.zIndex = z; });
    }
    function rest() {
      sheets.forEach(function (s) { [s.f, s.b].forEach(function (n) { n.style.transform = ''; n.style.zIndex = ''; n.style.removeProperty('--sh'); }); });
      book.classList.remove('is-pose', 'is-turning');
    }
    // the cover lifts and settles, up to three times, until someone reaches for it
    function stop() { stopped = true; clearTimeout(timer); book.classList.remove('is-nudge'); }
    function peek() {
      if (stopped) return;
      book.classList.remove('is-nudge');
      void book.offsetWidth;                     // restart the animation
      book.classList.add('is-nudge');
      if (++peeks < 3) timer = setTimeout(peek, 7000);
    }
    book.addEventListener('pointerenter', stop);
    book.addEventListener('pointerdown', stop);
    book.addEventListener('focusin', stop);
    hits.forEach(function (b) { b.addEventListener('click', stop); });
    if (REDUCED || sheets.length < 3) { rest(); return; }

    var ease = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
    // when each sheet comes over (ms), how long it takes, and where it rests in the closed stack:
    // pages 6-7, then 4-5, then 2-3, each held a moment, then the cover
    var plan = [{ s: sheets[0], at: 600, dur: 620, z: 11 }, { s: sheets[1], at: 1420, dur: 620, z: 12 }, { s: sheets[2], at: 2240, dur: 720, z: 13, cover: true }];
    book.classList.add('is-turning');
    plan.forEach(function (p, i) { set(p.s, -180, 13 - i); });
    // each sheet turns as paper: cut into strips that bend (see paper()). Its
    // fore-edge leads as it lifts and trails as it falls; the cover is stiffer.
    function rig(p) {
      var W = book.offsetWidth, H = book.offsetHeight, front = p.s.f.firstElementChild;
      if (p.cover) {
        front = document.createElement('div');
        front.className = 'pp-cover';
        var art = p.s.f.querySelector('img');
        if (art) front.appendChild(art.cloneNode(true));
      }
      var r = paper(book, { width: W, height: H, faces: W > 300 ? 16 : 13, front: front, back: p.s.b.firstElementChild, persp: 2400 });
      r.el.style.zIndex = 20;
      r.el.style.visibility = 'hidden';
      return r;
    }
    function bend(p, k) {
      var a = -180 + 180 * ease(k), B = (p.cover ? 15 : 34) * Math.sin(2 * Math.PI * k), A = [], n = p.n;
      for (var i = 0; i < n; i++) A.push(Math.max(-180, Math.min(0, a + B * Math.pow((i + 0.5) / n, 1.4))));
      return A;
    }
    // the sheets are made, laid out and their pictures decoded before anything moves
    function prepare() {
      plan.forEach(function (p) { p.r = rig(p); p.n = p.r.el.querySelectorAll('.pp-f').length; p.r.strips(bend(p, 0)); });
      var fired = false, fire = function () { if (!fired) { fired = true; setTimeout(run, 150); } };
      Promise.all([].map.call(book.querySelectorAll('.pp img'), function (im) {
        return im.decode ? im.decode().catch(function () {}) : 0;
      })).then(fire);
      setTimeout(fire, 1500);
    }
    function run() {
      var t0 = 0;
      raf = requestAnimationFrame(function tick(now) {
        if (!t0) t0 = now;
        var t = now - t0, busy = false;
        plan.forEach(function (p) {
          var k = (t - p.at) / p.dur;
          if (k <= 0) { busy = true; return; }
          // the magazine moves into its place as the cover comes down
          if (p.cover && !p.started && k > 0.3) { p.started = true; book.classList.remove('is-pose'); }
          if (k >= 1) {
            if (!p.landed) {
              p.landed = true; p.r.remove(); p.s.f.style.visibility = p.s.b.style.visibility = ''; set(p.s, 0, p.z);
              // let the browser see the sheet closed now: otherwise the cover's own
              // transition runs it from open to closed a second time once the intro is over
              getComputedStyle(p.s.f).transform; getComputedStyle(p.s.b).transform;
            }
            return;
          }
          busy = true;
          if (!p.going) { p.going = true; p.r.el.style.visibility = ''; p.s.f.style.visibility = p.s.b.style.visibility = 'hidden'; }
          p.r.strips(bend(p, k));
        });
        if (busy) { raf = requestAnimationFrame(tick); return; }
        rest();
        timer = setTimeout(peek, 1100);
      });
    }
    // start once every picture is in and decoded (a picture that isn't is
    // drawn blank for a moment as its page swings into view)
    function go() {
      var fired = false, fire = function () { if (!fired) { fired = true; prepare(); } };
      Promise.all([].map.call(book.querySelectorAll('img'), function (im) {
        return im.decode ? im.decode().catch(function () {}) : 0;
      })).then(fire);
      setTimeout(fire, 4000);
    }
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  })();
  // warm up as soon as someone shows interest in the magazine
  hits.forEach(function (b) {
    b.addEventListener('pointerenter', warm, { once: true });
    b.addEventListener('focus', warm, { once: true });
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
    var m = src.match(/\/([^\/?]+)-800\.webp/);
    return {
      slug: m ? m[1] : '',
      title: title.trim(),
      t2: text(card.querySelector('.wx-story-t2')),
      kicker: text(card.querySelector('.wx-story-kicker')),
      dek: text(card.querySelector('.wx-story-dek')),
      by: name, format: fmt,
      img: src, img2: src.replace('-800.webp', '-1600.webp'),
      href: link ? link.getAttribute('href') : '',
      cover: card.hasAttribute('data-cover')
    };
  }

  /* ---------- page parts ---------- */
  var ARROW = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var OUT = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';

  function folio(right) {
    return '<p class="mg-folio" aria-hidden="true"><b data-folio></b><span>' + (right || 'The Catalyst &middot; ' + esc(EDITION)) + '</span></p>';
  }
  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  // the section colour lives on an inner layer, so a page's own style
  // attribute stays free
  function page(cls, inner, opts) {
    opts = opts || {};
    var n = el('<div class="mg-page ' + cls + '"' + (opts.hard ? ' data-density="hard"' : '') + '><div class="mg-in"' + (opts.color ? ' style="--sec:' + esc(opts.color) + '"' : '') + '>' + inner + '</div></div>');
    if (opts.key) n.setAttribute('data-k', opts.key);
    return n;
  }

  /* ---------- setting the text ---------- */
  var host = null;              // an off-screen page-sized box, where pages are filled and measured
  function words(node) { var t = node.textContent.trim(); return t ? t.split(/\s+/).length : 0; }
  function fits(col) { return col.scrollHeight <= col.clientHeight + 1; }

  // cut an element after its n-th word, keeping inline markup on both sides
  function cut(node, n) {
    var tw = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), t, count = 0, inWord = false, end = null, start = null;
    outer:
    while ((t = tw.nextNode())) {
      var s = t.data;
      for (var i = 0; i < s.length; i++) {
        var ws = /\s/.test(s.charAt(i));
        if (!ws && !inWord) { inWord = true; count++; if (count === n + 1) { start = { n: t, o: i }; break outer; } }
        else if (ws && inWord) { inWord = false; if (count === n) end = { n: t, o: i }; }
      }
    }
    if (!start) return [node.cloneNode(true), null];
    if (!end) end = start;
    var r = document.createRange();
    r.setStart(node, 0); r.setEnd(end.n, end.o);
    var a = node.cloneNode(false); a.appendChild(r.cloneContents());
    r = document.createRange();
    r.setStart(start.n, start.o); r.setEnd(node, node.childNodes.length);
    var b = node.cloneNode(false); b.appendChild(r.cloneContents());
    a.classList.add('mg-split');
    b.classList.remove('mg-first'); b.classList.add('mg-cont');
    return [a, b];
  }
  // the most words of `node` that fit at the end of `col`
  function most(col, node) {
    var lo = 0, hi = words(node);
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1, part = cut(node, mid)[0];
      col.appendChild(part);
      var ok = fits(col);
      col.removeChild(part);
      if (ok) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  function figure(b, where) {
    var portrait = b.portrait || b.ih > b.iw * 1.05;
    // --r lets the figure take the picture's own width, so the caption lines up under it
    // kind: 'graphic' (a chart or map: its white drops into the paper), 'cutout' (a portrait
    // cut out of its backdrop), 'object' (a cut-out thing, with a soft shadow); tools/retouch.py
    // charts, maps and diagrams open larger on a tap (on a phone their type is small); The
    // Catalyst's own graphics ('big') may also stand taller on the page than a photo
    var zg = b.kind === 'graphic';
    var zoom = zg ? '<span class="mg-zoom" data-zoom aria-hidden="true"></span>' : '';
    var credit = b.credit ? '<span class="mg-fig-c">' + b.credit + '</span>' : '';
    // the credit line also carries "Enlarge" on the left (the picture itself opens too)
    if (zg) credit = '<span class="mg-fig-row"><button type="button" class="mg-zoom-t" data-zoom aria-label="Enlarge this graphic">' + ICON_ZOOM + 'Enlarge</button>' + credit + '</span>';
    return el('<figure class="mg-fig' + (portrait ? ' is-portrait' : '') + (where ? ' is-' + where : '') + (b.kind ? ' is-' + b.kind : '') + (b.big ? ' is-big' : '') + '" style="--r:' + (b.iw / b.ih).toFixed(4) + '">' +
      '<div class="mg-fig-img" style="aspect-ratio:' + b.iw + ' / ' + b.ih + '"><img src="' + esc(b.src) + '?v=1" alt="' + esc(b.alt || '') + '" loading="lazy" decoding="async" width="' + b.iw + '" height="' + b.ih + '">' + zoom + '</div>' +
      // the credit is one small line set flush right under the picture (css puts it first);
      // it follows the caption in the markup so a screen reader hears the caption first
      '<figcaption><span class="mg-fig-t">' + (b.title ? '<b>' + esc(b.title) + '</b> ' : '') + (b.cap || '') + '</span>' +
        credit +
        (b.note ? '<span class="mg-fig-n">' + b.note + '</span>' : '') + '</figcaption>' +
    '</figure>');
  }
  function block(b) {
    if (b.t === 'h') return el('<h3 class="mg-sh">' + b.h + '</h3>');
    // a quote the writer set on its own line reads as a paragraph, like every other
    // story's quotes: no pulled-out display quote in one story only (John, Dec 11)
    if (b.t === 'q') return el('<p>' + b.h + '</p>');
    if (b.t === 'ul') return el('<div class="mg-ul">' + b.h + '</div>');
    if (b.t === 'try') return el('<p class="mg-tryp"><a class="mg-try" href="' + esc(b.href) + '" target="_blank" rel="noopener"><span class="mg-try-k">Try it</span>' + esc(b.label) + OUT + '</a></p>');
    if (b.t === 'fig') return figure(b, 'col');
    return el('<p>' + b.h + '</p>');
  }

  function openerHTML(sec, s, big) {
    return '<div class="mg-pad">' +
        '<figure class="mg-art"><img src="' + esc(big ? s.img2 : s.img) + '" alt="" decoding="async"></figure>' +
        '<div class="mg-head">' +
          '<p class="mg-kick">' + esc(sec.no) + ' &middot; ' + esc(sec.name) + (s.format ? '<span>' + esc(s.format) + '</span>' : '') + '</p>' +
          '<h2 class="mg-h">' + esc(s.title) + '</h2>' +
          (s.t2 ? '<p class="mg-t2">' + esc(s.t2) + '</p>' : '') +
          (s.dek ? '<p class="mg-dek">' + esc(s.dek) + '</p>' : '') +
          '<p class="mg-by"><span class="mg-rule"></span>By <b>' + esc(s.by) + '</b></p>' +
        '</div>' +
        '<div class="mg-cols"></div>' +
      '</div>' + folio(esc(sec.name));
  }
  function textHTML(sec, s) {
    return '<div class="mg-pad">' +
        '<p class="mg-run"><span>' + esc(s.title) + '</span><span>' + esc(sec.no) + ' &middot; ' + esc(sec.name) + '</span></p>' +
        '<div class="mg-top"></div>' +
        '<div class="mg-cols"></div>' +
      '</div>' + folio(esc(sec.name));
  }

  // set one story into pages: its opening page, then text pages
  function setStory(sec, s, art, L, big, fit) {
    var pages = [], cur = null, ci = 0, held = [];
    // a quote the writer set on its own line is set as a paragraph (and breaks across columns like one)
    var queue = art.blocks.map(function (b) { return { b: b.t === 'q' ? { t: 'p', h: b.h } : b }; });
    // the end mark sits after the last paragraph
    for (var q = queue.length - 1; q >= 0; q--) if (queue[q].b.t === 'p') { queue[q].end = true; break; }
    var firstP = true;

    function newPage(opener) {
      var n = page(opener ? 'mg-story' : 'mg-text', opener ? openerHTML(sec, s, big) : textHTML(sec, s),
        { color: sec.color, key: s.slug + ':' + pages.length });
      n.setAttribute('data-story', s.slug);
      if (fit) n.classList.add('mg-fit' + fit);   // copyfitting: see fitStory
      n.style.width = L.pw + 'px'; n.style.height = L.ph + 'px';
      host.appendChild(n);
      var cols = n.querySelector('.mg-cols');
      cols.style.setProperty('--cols', L.cols);
      for (var i = 0; i < L.cols; i++) cols.appendChild(el('<div class="mg-col"></div>'));
      cur = { node: n, cols: [].slice.call(cols.children), top: n.querySelector('.mg-top'), opener: opener, text: false };
      ci = 0;
      pages.push(n);
      if (!opener) placeHeld();
      // an opening page with too little room left for text starts it overleaf
      if (opener && cur.cols[0].clientHeight < L.line * 4) nextCol(true);
    }
    function finish(n) { n.style.width = ''; n.style.height = ''; host.removeChild(n); }
    function nextCol(force) {
      ci++;
      if (force || ci >= cur.cols.length) newPage(false);
    }
    // pictures that did not fit wait for the top of the next page
    function placeHeld() {
      var room = cur.node.querySelector('.mg-pad').clientHeight;
      while (held.length) {
        var f = figure(held[0], 'top');
        cur.top.appendChild(f);
        if (cur.top.offsetHeight > room * 0.68 && cur.top.children.length > 1) { cur.top.removeChild(f); break; }
        held.shift();
      }
    }
    function col() { return cur.cols[ci]; }
    function empty(c) { return !c.firstElementChild; }

    newPage(true);
    var guard = 0;
    while (queue.length && guard++ < 5000) {
      var it = queue.shift(), b = it.b, c = col();
      if (b.t === 'fig') {
        var wide = !(b.portrait || b.ih > b.iw * 1.05) && L.cols > 1;
        // a page that has no text yet takes it at its top; otherwise one-column
        // pages (and portraits) try it in the column, and the rest wait
        if (!cur.opener && !cur.text && ci === 0 && empty(c) && !held.length) {
          held.push(b); placeHeld();          // if it did not fit, it waits for the next page
          continue;
        }
        if (!wide) {
          var fn = figure(b, 'col');
          // a squarish photo in a wide column would leave white on both sides:
          // the text wraps around it instead, as long as the line beside it stays readable
          var cw = c.clientWidth, natural = Math.min(cw, L.ph * 0.42 * (b.iw / b.ih));
          if (!b.chart && cw >= 340 && natural < cw * 0.72) fn.classList.add('is-wrap');
          c.appendChild(fn);
          if (fits(c)) continue;
          c.removeChild(fn);
          fn.classList.remove('is-wrap');
        }
        held.push(b);
        continue;
      }
      var node = it.node || block(b);
      if (!it.node && b.t === 'p') {
        if (firstP) { node.classList.add('mg-first'); firstP = false; }
        if (it.end) endMark(node);
      }
      c.appendChild(node);
      if (fits(c)) { cur.text = true; continue; }
      c.removeChild(node);
      if (b.t === 'p') {
        var total = words(node), n = most(c, node);
        if (total - n < 4) n = total - 4;          // no lonely words at the top of the next column
        if (n >= 5 || (empty(c) && n > 0)) {
          var parts = cut(node, n);
          c.appendChild(parts[0]); cur.text = true;
          if (parts[1]) queue.unshift({ b: b, node: parts[1] });
          nextCol();
          continue;
        }
      }
      // too big for any page: let it clip (but only on a page with nothing above the text;
      // under a picture it simply moves on, or a subhead or lines would be cut off at the foot)
      if (empty(c) && ci === 0 && !cur.opener && !cur.top.firstElementChild) { c.appendChild(node); cur.text = true; nextCol(); continue; }
      // a subhead never ends a column
      var last = c.lastElementChild;
      queue.unshift(it.node ? it : { b: b, node: node });
      if (last && last.classList.contains('mg-sh')) { c.removeChild(last); queue.unshift({ b: { t: 'h' }, node: last }); }
      nextCol();
    }
    // pictures still waiting when the text runs out go into the room left on
    // this page if they fit there, and only then onto a page of their own
    while (held.length) {
      var placed = false;
      for (var j = ci; j < cur.cols.length && !placed; j++) {
        var fl = figure(held[0], 'col');
        cur.cols[j].appendChild(fl);
        if (fits(cur.cols[j])) { placed = true; held.shift(); } else cur.cols[j].removeChild(fl);
      }
      if (!placed) newPage(false);
    }
    // tidy: drop empty columns' pages (a story that ends exactly on a page)
    var lastPage = pages[pages.length - 1];
    if (pages.length > 1 && !lastPage.querySelector('.mg-col > *') && !lastPage.querySelector('.mg-top > *')) { finish(pages.pop()); lastPage = pages[pages.length - 1]; }
    // a last page holding only a few lines (a lone sentence run over) is "sparse"
    if (pages.length > 1 && !lastPage.querySelector('.mg-top > *')) {
      var used = 0, room = 0;
      lastPage.querySelectorAll('.mg-col').forEach(function (cc) {
        room += cc.clientHeight;
        var k = cc.lastElementChild;
        if (k) used += k.getBoundingClientRect().bottom - cc.getBoundingClientRect().top;
      });
      pages.sparse = room > 0 && used < room * 0.34;
    }
    pages.forEach(function (p) { if (p.parentNode === host) finish(p); });
    return pages;
  }

  // copyfitting, the way a print magazine does it: when a story's last page
  // would hold only a few lines, set the whole story a touch tighter so they
  // come back onto the page before; if that can't be done, a touch looser so
  // the last page carries a proper ending
  function fitStory(sec, s, art, L, big) {
    var base = setStory(sec, s, art, L, big, 0);
    if (!base.sparse) return base;
    var n = base.length, k, t;
    for (k = 1; k <= 3; k++) { t = setStory(sec, s, art, L, big, k); if (t.length < n) return t; }
    for (k = 1; k <= 2; k++) { t = setStory(sec, s, art, L, big, -k); if (t.length === n && !t.sparse) return t; }
    return base;
  }

  // the closing square, kept on the line of the story's last word
  function endMark(node) {
    var mark = '<span class="mg-endmark" aria-hidden="true"></span>';
    var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), t, last = null;
    while ((t = w.nextNode())) if (/\S/.test(t.nodeValue)) last = t;
    if (!last) { node.insertAdjacentHTML('beforeend', mark); return; }
    var i = last.nodeValue.replace(/\s+$/, '').search(/\S+$/);
    var tail = i > 0 ? last.splitText(i) : last;
    var span = document.createElement('span');
    span.className = 'mg-endw';
    tail.parentNode.insertBefore(span, tail);
    span.appendChild(tail);
    span.insertAdjacentHTML('beforeend', mark);
  }

  /* ---------- the whole book ---------- */
  function buildPages(ed, data, L, big) {
    var pages = [];
    var stories = data && data.stories ? data.stories : {};
    var add = function (n) { pages.push(n); return n; };
    // A section opens on whichever page the last one ended, left or right, as in print:
    // no page is spent on a lone quote or a house ad to push it to the left (John, Dec 11).

    var coverSrc = big ? '/edition-art/winter/cover-2027-1600.webp?v=4' : '/edition-art/winter/cover-2027-1100.webp?v=4';
    add(page('mg-cover', '<img src="' + coverSrc + '" alt="" decoding="async">', { hard: true, key: 'cover' }));

    var letter = document.getElementById('wx-letter');
    add(page('mg-letter', '<div class="mg-pad">' + (letter ? letter.innerHTML : '') + '</div>' + folio(), { key: 'letter' }));
    var toc = add(page('mg-toc', '<div class="mg-pad"></div>' + folio(), { key: 'contents' }));
    // a phone's page is one screen: its contents run over two
    var toc2 = L.phone ? add(page('mg-toc is-cont', '<div class="mg-pad"></div>' + folio(), { key: 'contents-2' })) : null;

    ed.forEach(function (sec, si) {
      sec.at = pages.length;
      sec.openNode = add(page('mg-open', '', { color: sec.color, key: 'sec:' + sec.id }));
      add(page('mg-note', '<div class="mg-pad">' + sec.note + '</div>' + folio('A note from the editor'), { color: sec.color, key: 'note:' + sec.id }));
      sec.stories.forEach(function (s) {
        s.at = pages.length;
        var art = stories[s.slug];
        if (art && art.blocks && art.blocks.length) fitStory(sec, s, art, L, big).forEach(add);
        else add(page('mg-story mg-solo', openerHTML(sec, s, big).replace('<div class="mg-cols"></div>', '<p class="mg-out">Out ' + esc(UPCOMING || 'now') + '</p>'), { color: sec.color, key: s.slug + ':0' }));
        s.end = pages.length - 1;
      });
      sec.end = pages.length - 1;
    });

    // contents and the section openers, now that every story has a page.
    // The contents: the four sections as the cover's four panels, each under a
    // picture from its pages (the story the cover names, else its first)
    var tocHead = '<div class="mg-toc-h"><h2 class="mg-toc-t">Contents</h2>' +
        '<p class="mg-toc-ed"><span>' + esc(EDITION) + '</span><span>No. 06</span></p>' +
        '<p class="mg-toc-q">The future of health is<span class="mg-toc-blank" aria-hidden="true"></span><small>16 stories &middot; 4 answers</small></p></div>';
    var tocSec = function (sec) {
      var pick = sec.stories.filter(function (s) { return s.cover; })[0] || sec.stories[0];
      return '<div class="mg-toc-sec" style="--sec:' + esc(sec.color) + '">' +
        '<button type="button" class="mg-toc-st" data-go="' + sec.at + '" aria-label="Section ' + esc(sec.no) + ': the future of health is ' + esc(sec.em) + ', page ' + (sec.at + 1) + '">' +
          (pick && pick.img ? '<span class="mg-toc-img"><img src="' + esc(pick.img) + '" alt="" decoding="async"></span>' : '') +
          '<span class="mg-toc-tag"><b>' + esc(sec.no) + '</b><em>' + esc(sec.em) + '</em><span class="mg-go-n">' + (sec.at + 1) + '</span></span>' +
        '</button>' +
        '<div class="mg-toc-list">' + sec.stories.map(function (s) {
          return '<button type="button" class="mg-go" data-go="' + s.at + '"><span class="mg-go-n">' + (s.at + 1) + '</span><span class="mg-go-t">' + esc(s.title) + ' <small>' + esc(s.by) + '</small></span></button>';
        }).join('') + '</div></div>';
    };
    if (toc2) {
      toc.querySelector('.mg-pad').innerHTML = tocHead + '<div class="mg-toc-secs">' + ed.slice(0, 2).map(tocSec).join('') + '</div>';
      toc2.querySelector('.mg-pad').innerHTML = '<p class="mg-toc-more">Contents, continued</p><div class="mg-toc-secs">' + ed.slice(2).map(tocSec).join('') + '</div>';
    } else {
      toc.querySelector('.mg-pad').innerHTML = tocHead + '<div class="mg-toc-secs">' + ed.map(tocSec).join('') + '</div>';
    }
    ed.forEach(function (sec) {
      var list = sec.stories.map(function (s) {
        return '<button type="button" class="mg-go" data-go="' + s.at + '"><span class="mg-go-n">' + (s.at + 1) + '</span><span class="mg-go-t">' + esc(s.title) + '</span></button>';
      }).join('');
      sec.openNode.firstElementChild.innerHTML =
        '<div class="mg-pad">' +
          (sec.art ? '<figure class="mg-open-art"><img src="' + esc(sec.art) + '" alt="" decoding="async"></figure>' : '') +
          '<p class="mg-open-no">Section ' + esc(sec.no) + '</p>' +
          '<h2 class="mg-open-h">The future of health is <em>' + esc(sec.em) + '</em></h2>' +
          '<div class="mg-open-list">' + list + '</div>' +
        '</div>' + folio(esc(sec.name));
    });

    // masthead: the editors, then every writer in the bylines. The back cover has to fall on a
    // left page (odd index), so when the masthead lands on a right page the closing page goes
    var names = writerNames(ed);
    var withEnd = L.phone || pages.length % 2 === 1;
    var mast = add(page('mg-mast', '<div class="mg-pad">' + mastInner(ed, names, !withEnd) + '</div>' + folio(), { key: 'masthead' }));

    var tiles = ed.map(function (sec) { return '<i style="background:' + esc(sec.color) + '"></i>'; }).join('');
    if (withEnd) add(page('mg-end',
      '<div class="mg-pad">' +
        (UPCOMING
          ? '<p class="mg-end-big">12<span>.</span>15</p><p class="mg-end-t">Every story in this edition goes live on ' + esc(UPCOMING) + ' at catalyst-magazine.com. Subscribe, and we&rsquo;ll send it to you the day it&rsquo;s out.</p>' +
            '<div class="mg-end-row"><button type="button" class="mg-btn is-solid" data-subscribe>Subscribe</button><button type="button" class="mg-btn" data-go="0">Back to the cover</button></div>'
          : '<p class="mg-end-big">Out <span>now</span></p><p class="mg-end-t">Every story in this edition is live at catalyst-magazine.com.</p>' +
            '<div class="mg-end-row"><a class="mg-btn is-solid" href="#stories" data-read>Read the edition</a><button type="button" class="mg-btn" data-go="0">Back to the cover</button></div>') +
        '<div class="mg-end-tiles" aria-hidden="true">' + tiles + '</div>' +
      '</div>' + folio(), { key: 'end' }));

    add(page('mg-back',
      '<div class="mg-pad">' +
        '<img class="mg-back-logo" src="/NewLogoShape-128.webp" alt="" width="128" height="128">' +
        '<p class="mg-back-name">The Catalyst</p>' +
        '<p class="mg-back-tag">STEM in the Nation&rsquo;s Capital</p>' +
        '<div class="mg-back-tiles" aria-hidden="true">' + tiles + '</div>' +
        '<p class="mg-back-foot">catalyst-magazine.com &middot; ' + esc(EDITION) + ' &middot; No. 06</p>' +
      '</div>', { hard: true, key: 'back' }));

    // page numbers
    pages.forEach(function (p, i) { var f = p.querySelector('[data-folio]'); if (f) f.textContent = i + 1; });
    if (L.phone) fitFixed(pages, L);
    return { pages: pages, mastAt: pages.indexOf(mast) };
  }
  // phone type is large: a page that is not set as running text (the letter,
  // a note, the contents, the masthead) is brought down a step at a time
  // until it fits its page
  function fitFixed(pages, L) {
    pages.forEach(function (p) {
      if (/\bmg-(story|text|cover|back)\b/.test(p.className)) return;
      var pad = p.querySelector('.mg-pad');
      if (!pad) return;
      p.style.width = L.pw + 'px'; p.style.height = L.ph + 'px';
      host.appendChild(p);
      // the lowest thing set on the page must sit above the pad's bottom margin
      var k = L.k, over = function () {
        var lim = pad.getBoundingClientRect().bottom - parseFloat(getComputedStyle(pad).paddingBottom) + 1, low = 0;
        pad.querySelectorAll('*').forEach(function (n) {
          if (getComputedStyle(n).position === 'absolute') return;   // pinned furniture, not text
          var r = n.getBoundingClientRect(); if (r.height && r.bottom > low) low = r.bottom;
        });
        return low > lim;
      };
      while (k > 0.8 && over()) { k -= 0.04; p.style.setProperty('--k', k.toFixed(2)); }
      host.removeChild(p);
      p.style.width = ''; p.style.height = '';
    });
  }

  function writerNames(ed) {
    var writers = {};
    ed.forEach(function (sec) { sec.stories.forEach(function (s) { s.by.split(/\s+and\s+|,\s*/).forEach(function (n) { n = n.trim(); if (n) writers[n] = 1; }); }); });
    return Object.keys(writers).sort(function (a, b) {
      var la = a.split(' ').slice(-1)[0], lb = b.split(' ').slice(-1)[0];
      return la === lb ? a.localeCompare(b) : la.localeCompare(lb);
    });
  }
  // a masthead set the way magazines set theirs: the nameplate, then a centred
  // column of titles in small capitals over the names, then the colophon
  // `cta`: when the closing page is left out (see buildPages), the masthead carries its Subscribe
  function mastInner(ed, names, cta) {
    return '<div class="mg-mast-top"><img src="/NewLogoShape-128.webp" alt="" width="128" height="128" decoding="async">' +
        '<p class="mg-mast-name">The Catalyst</p><p class="mg-mast-tag">STEM in the Nation&rsquo;s Capital</p></div>' +
      '<div class="mg-mast-g"><h3>Editors-in-Chief</h3>' + EDITORS_IN_CHIEF.map(function (n) { return '<p class="mg-mast-big">' + esc(n) + '</p>'; }).join('') + '</div>' +
      '<div class="mg-mast-g"><h3>Section Editors</h3>' + ed.map(function (sec) {
        return '<p>' + esc(sec.editor) + '<span class="mg-mast-sec" style="--sec:' + esc(sec.color) + '">' + esc(sec.name) + '</span></p>';
      }).join('') + '</div>' +
      '<div class="mg-mast-g"><h3>Writers</h3><p class="mg-mast-run">' + names.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join(' ') + '</p></div>' +
      (cta ? '<div class="mg-mast-cta"><p>' + (UPCOMING ? 'Every story goes live on ' + esc(UPCOMING) + '.' : 'Every story is live now.') + '</p>' +
        '<button type="button" class="mg-btn is-solid" data-subscribe>Subscribe</button></div>' : '') +
      '<p class="mg-mast-note"><i>The Catalyst</i> is Washington, D.C.&rsquo;s student-run science magazine. ' + esc(EDITION) + ', No. 06' +
        (UPCOMING ? ', out ' + esc(UPCOMING) : '') + ', at catalyst-magazine.com. Pictures inside the stories are credited where they appear.</p>';
  }

  /* ---------- the reader ---------- */
  var dlg, stage, bookEl, shadow, atEl, prevBtn, nextBtn, tabsEl, drawer, scrim, loadingEl, dock, fly, foot;
  var flyFor = null, flyT = 0, hoverT = 0, startPage = -1, startKey = '';
  var flip = null, current = 0, total = 0, opened = false, layout = null, resizeT = 0, ED = null, PAGES = [], MAST = 0;

  // the phone's safe areas (notch, home bar), read from css
  function safeInsets() {
    var p = document.createElement('div');
    p.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(p);
    var cs = getComputedStyle(p), r = { t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 };
    p.remove();
    return r;
  }
  function sizes() {
    var W = window.innerWidth, H = window.innerHeight;
    if (phoneMode()) {
      // phones: one page with a margin round it, like a magazine held in the
      // hand, the controls above and below it; type set for a phone.
      // Held sideways, a phone shows "turn it upright" (css) over a page set for upright
      var side = W > H && H < 520;
      if (side) { W = Math.min(430, Math.round(H * 0.6) + 200); H = Math.round(W / 0.56); }
      var inset = safeInsets();
      var top = inset.t + 62, bottom = inset.b + 90, room = Math.max(300, H - top - bottom);
      var ppw = Math.min(W - 28, 560), pph = room;
      // between a tall phone page (0.56) and print
      if (ppw / pph < 0.56) pph = Math.floor(ppw / 0.56);
      if (ppw / pph > RATIO) ppw = Math.floor(pph * RATIO);
      ppw = Math.floor(ppw);
      var pk = Math.max(1.2, Math.min(1.6, 15 / (ppw * 0.027)));
      var pfs = Math.round(Math.max(15, Math.min(17, ppw * 0.0418)) * 10) / 10;
      return { pw: ppw, ph: pph, top: Math.round(top + (room - pph) / 2), band: top, room: room, landscape: false, phone: true, sideways: side, k: Math.round(pk * 100) / 100, cols: 1, fs: pfs, line: pfs * 1.55 };
    }
    var phone = false;
    var barH = phone ? 56 : 64, footH = phone ? 72 : 78;   // the foot holds the section dock
    var side = phone ? 10 : 118;
    var aw = W - side * 2, ah = H - barH - footH - (phone ? 6 : 14);
    var landscape = !phone && aw >= 2 * 300 && (aw / 2) / ah > RATIO * 0.62;
    // phones are tall: the page grows taller than print (down to 0.56) and
    // its type grows with it (--fb-k), so the words stay readable
    var r = phone ? Math.max(0.56, Math.min(RATIO, aw / ah)) : RATIO;
    var pw = landscape ? Math.min(ah * r, aw / 2) : Math.min(ah * r, aw);
    pw = Math.max(220, Math.floor(pw));
    var k = 1 + (RATIO / r - 1) * 0.75;
    // body type: two columns, as in print, on every page bigger than a phone's (John, Dec 11)
    var cols = !phone && pw >= 340 ? 2 : 1;
    var fs = cols === 2 ? Math.max(12, Math.min(14.2, pw * 0.0232)) : (phone ? Math.max(13.2, Math.min(15.4, pw * 0.039)) : Math.max(12.6, Math.min(15.2, pw * 0.0282)));
    fs = Math.round(fs * 10) / 10;
    return { pw: pw, ph: Math.floor(pw / r), landscape: landscape, phone: phone, k: Math.round(k * 100) / 100, cols: cols, fs: fs, line: fs * 1.5 };
  }

  var ICON_LIST = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>';
  var ICON_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>';
  var ICON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  var ICON_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
  var ICON_ZOOM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function buildDialog() {
    dlg = document.createElement('dialog');
    dlg.className = 'fb';
    dlg.setAttribute('aria-label', 'The Catalyst, ' + EDITION + ': flip through the edition');
    dlg.innerHTML =
      '<div class="fb-bar">' +
        '<p class="fb-name">The Catalyst<span>' + esc(EDITION) + '</span></p>' +
        '<p class="fb-at" aria-live="polite"></p>' +
        '<div class="fb-tools">' +
          '<button type="button" class="fb-btn fb-share" aria-label="Share the magazine">' + ICON_SHARE + '<span class="fb-btn-t">Share</span></button>' +
          '<button type="button" class="fb-btn fb-x" aria-label="Close the magazine">' + ICON_X + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="fb-stage"><div class="fb-shadow" aria-hidden="true"></div><div class="fb-book"></div><p class="fb-loading" hidden>Setting the pages&hellip;</p></div>' +
      '<p class="fb-turn" role="status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/></svg>Turn your phone upright to read the magazine</p>' +
      '<p class="fb-how" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>Tap or swipe to turn the page</p>' +
      '<div class="fb-foot"><div class="fb-fly" id="fb-fly" hidden></div><nav class="fb-dock" aria-label="Sections of the issue"></nav></div>' +
      '<p class="fb-toast" role="status" aria-live="polite"></p>' +
      '<button type="button" class="fb-nav fb-prev" aria-label="Previous page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button type="button" class="fb-nav fb-next" aria-label="Next page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>' +
      '<div class="fb-scrim" hidden></div>' +
      '<aside class="fb-drawer" id="fb-drawer" aria-label="In this issue" hidden>' +
        '<div class="fb-drawer-h"><p>In this issue</p><button type="button" class="fb-btn fb-drawer-x" aria-label="Close the list">' + ICON_X + '</button></div>' +
        '<nav class="fb-drawer-list"></nav>' +
      '</aside>' +
      '<div class="fb-zoom" role="dialog" aria-modal="true" aria-label="The graphic, enlarged" hidden>' +
        '<div class="fb-zoom-sc"><img class="fb-zoom-img" alt=""></div>' +
        '<p class="fb-zoom-cap"></p>' +
        '<p class="fb-zoom-how">Tap the graphic to see it larger</p>' +
        '<button type="button" class="fb-btn fb-zoom-x" aria-label="Close the enlarged graphic">' + ICON_X + '</button>' +
      '</div>' +
      '<div class="fb-measure" aria-hidden="true"></div>';
    document.body.appendChild(dlg);
    stage = dlg.querySelector('.fb-stage');
    shadow = dlg.querySelector('.fb-shadow');
    atEl = dlg.querySelector('.fb-at');
    prevBtn = dlg.querySelector('.fb-prev');
    nextBtn = dlg.querySelector('.fb-next');
    drawer = dlg.querySelector('.fb-drawer');
    scrim = dlg.querySelector('.fb-scrim');
    loadingEl = dlg.querySelector('.fb-loading');
    host = dlg.querySelector('.fb-measure');
    foot = dlg.querySelector('.fb-foot');
    dock = dlg.querySelector('.fb-dock');
    fly = dlg.querySelector('.fb-fly');
    wireDock();
    wireZoom();

    dlg.querySelector('.fb-x').addEventListener('click', close);
    dlg.querySelector('.fb-share').addEventListener('click', share);
    dlg.querySelector('.fb-drawer-x').addEventListener('click', function () { toggleDrawer(false); });
    scrim.addEventListener('click', function () { toggleDrawer(false); });
    prevBtn.addEventListener('click', function () { go(-1); });
    nextBtn.addEventListener('click', function () { go(1); });
    dlg.addEventListener('close', onClosed);
    dlg.addEventListener('cancel', function (ev) {
      if (zoomOpen()) { ev.preventDefault(); closeZoom(); }
      else if (!drawer.hidden) { ev.preventDefault(); toggleDrawer(false); }
      else if (!fly.hidden) { ev.preventDefault(); closeFly(true); }
    });
    dlg.addEventListener('keydown', function (ev) {
      if (!flip || !drawer.hidden || zoomOpen()) return;
      if (ev.target && ev.target.closest && ev.target.closest('.fb-drawer, .fb-fly')) return;
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); go(1); }
      else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); go(-1); }
      else if (ev.key === 'Home') { ev.preventDefault(); turnTo(0); }
      else if (ev.key === 'End') { ev.preventDefault(); turnTo(total - 1); }
    });
    // buttons on the pages (contents lines, "Subscribe", "Read the story"), the tabs and the list
    dlg.addEventListener('click', function (ev) {
      // a click anywhere else folds the section menu away
      if (!fly.hidden && !ev.target.closest('.fb-foot')) closeFly();
      var t = ev.target.closest('[data-go], [data-subscribe], [data-read]');
      if (!t || !dlg.contains(t)) return;
      if (t.hasAttribute('data-go')) {
        ev.preventDefault();
        var inDrawer = !!t.closest('.fb-drawer');
        if (inDrawer) toggleDrawer(false);
        if (t.closest('.fb-fly')) closeFly(true);
        turnTo(+t.getAttribute('data-go'));
      } else if (t.hasAttribute('data-subscribe')) {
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

  /* a chart, map or diagram, enlarged: fits the screen; a tap on it shows it larger still, to pan
     around (a phone held upright). A tap beside it, the X or Escape closes it. */
  var zoomEl, zoomBtn;
  function zoomOpen() { return !!(zoomEl && !zoomEl.hidden); }
  function wireZoom() {
    zoomEl = dlg.querySelector('.fb-zoom');
    var img = zoomEl.querySelector('.fb-zoom-img'), cap = zoomEl.querySelector('.fb-zoom-cap'), x = zoomEl.querySelector('.fb-zoom-x');
    dlg.addEventListener('click', function (ev) {
      var t = ev.target.closest && ev.target.closest('[data-zoom]');
      if (!t || !dlg.contains(t) || zoomOpen()) return;
      ev.preventDefault(); ev.stopPropagation();
      var fig = t.closest('.mg-fig'), pic = fig && fig.querySelector('.mg-fig-img img');
      if (!pic) return;
      zoomBtn = t;
      img.src = pic.currentSrc || pic.src;
      img.alt = pic.alt || '';
      var c = fig.querySelector('.mg-fig-t');
      cap.textContent = c ? c.textContent : '';
      zoomEl.classList.remove('is-full');
      zoomEl.hidden = false;
      dlg.classList.add('is-zoom');
      x.focus({ preventScroll: true });
    }, true);
    img.addEventListener('click', function (ev) { ev.stopPropagation(); zoomEl.classList.toggle('is-full'); });
    x.addEventListener('click', function (ev) { ev.stopPropagation(); closeZoom(); });
    zoomEl.addEventListener('click', function (ev) { if (ev.target === zoomEl || ev.target === cap) closeZoom(); });
  }
  function closeZoom() {
    if (!zoomOpen()) return;
    zoomEl.hidden = true;
    dlg.classList.remove('is-zoom');
    if (zoomBtn && zoomBtn.isConnected) zoomBtn.focus({ preventScroll: true });
  }

  /* the "In this issue" list */
  function fillDrawer() {
    var big = '<button type="button" class="fb-dr-x" data-go="0"><span>Cover</span><b>1</b></button>' +
      '<button type="button" class="fb-dr-x" data-go="1"><span>From the editors: <em>Fill in the blank.</em></span><b>2</b></button>' +
      '<button type="button" class="fb-dr-x" data-go="2"><span>Contents</span><b>3</b></button>';
    ED.forEach(function (sec) {
      big += '<div class="fb-dr-sec" style="--sec:' + esc(sec.color) + '">' +
        '<button type="button" class="fb-dr-sh" data-go="' + sec.at + '"><i></i><span><small>Section ' + esc(sec.no) + '</small>The future of health is <em>' + esc(sec.em) + '</em></span><b>' + (sec.at + 1) + '</b></button>' +
        '<button type="button" class="fb-dr-x is-note" data-go="' + (sec.at + 1) + '"><span>A note from ' + esc(sec.editor) + '</span><b>' + (sec.at + 2) + '</b></button>' +
        sec.stories.map(function (s) {
          return '<button type="button" class="fb-dr-st" data-go="' + s.at + '" data-range="' + s.at + '-' + s.end + '">' +
            '<img src="' + esc(s.img) + '" alt="" loading="lazy" decoding="async" width="96" height="54">' +
            '<span><strong>' + esc(s.title) + '</strong><small>' + esc(s.by) + (s.end > s.at ? ' &middot; ' + (s.end - s.at + 1) + ' pages' : '') + '</small></span><b>' + (s.at + 1) + '</b></button>';
        }).join('') +
      '</div>';
    });
    big += '<button type="button" class="fb-dr-x" data-go="' + MAST + '"><span>Masthead</span><b>' + (MAST + 1) + '</b></button>';
    drawer.querySelector('.fb-drawer-list').innerHTML = big;
  }
  function toggleDrawer(on) {
    if (on == null) on = drawer.hidden;
    var btn = dock.querySelector('.fb-dk-now');
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) {
      drawer.hidden = false; scrim.hidden = false;
      requestAnimationFrame(function () { dlg.classList.add('is-drawer'); });
      var here = drawer.querySelector('.is-here') || drawer.querySelector('[data-go]');
      if (here) { here.scrollIntoView({ block: 'center' }); here.focus({ preventScroll: true }); }
    } else {
      dlg.classList.remove('is-drawer');
      setTimeout(function () { if (!dlg.classList.contains('is-drawer')) { drawer.hidden = true; scrim.hidden = true; } }, REDUCED ? 0 : 320);
      if (btn && btn.offsetParent) btn.focus({ preventScroll: true });
    }
  }

  /* ---------- the section dock: always open at the foot of the reader ---------- */
  function shortName(n) { return n.replace(/^(Decided in|Up for)\s+/i, '').replace(/^d/, 'D'); }
  function fillDock() {
    var last = ED[ED.length - 1];
    function seg(a, b, color) {
      if (b < a) return '';
      return '<i style="left:' + (a / total * 100).toFixed(3) + '%;width:' + ((b - a + 1) / total * 100).toFixed(3) + '%' + (color ? ';--sec:' + esc(color) : '') + '"' + (color ? '' : ' class="is-x"') + '></i>';
    }
    var segs = seg(0, ED[0].at - 1, '') + ED.map(function (sec) { return seg(sec.at, sec.end, sec.color); }).join('') + seg(last.end + 1, total - 1, '');
    dock.innerHTML =
      '<div class="fb-dk-row">' +
        '<button type="button" class="fb-dk fb-dk-all" data-fly="all" aria-expanded="false" aria-controls="fb-fly">' + ICON_GRID + '<span>Contents</span></button>' +
        '<span class="fb-dk-sep" aria-hidden="true"></span>' +
        ED.map(function (sec) {
          return '<button type="button" class="fb-dk fb-dk-sec" data-fly="' + esc(sec.id) + '" data-sec="' + esc(sec.id) + '" style="--sec:' + esc(sec.color) + '" aria-expanded="false" aria-controls="fb-fly">' +
            '<i aria-hidden="true"></i><b>' + esc(sec.no) + '</b><span class="fb-dk-full">' + esc(sec.name) + '</span><span class="fb-dk-short">' + esc(shortName(sec.name)) + '</span></button>';
        }).join('') +
        '<button type="button" class="fb-dk fb-dk-now" aria-expanded="false" aria-controls="fb-drawer"><i aria-hidden="true"></i><span class="fb-dk-now-t"><b></b><small></small></span>' + ICON_UP + '</button>' +
      '</div>' +
      '<div class="fb-dk-track" aria-hidden="true"><div class="fb-dk-base">' + segs + '</div><div class="fb-dk-read">' + segs + '</div><u></u><span class="fb-dk-tip"></span></div>';
    flyFor = null;
    closeFly(true);
  }

  function flyHTML(key) {
    if (key === 'all') {
      var front = [['Cover', 0], ['From the editors: <em>Fill in the blank.</em>', 1], ['Contents', 2], ['Masthead', MAST], ['Back cover', total - 1]];
      return '<div class="fb-fly-all">' +
        '<p class="fb-fly-k">In this issue &middot; ' + total + ' pages</p>' +
        '<div class="fb-fly-cols">' + ED.map(function (sec) {
          return '<div class="fb-fly-col" style="--sec:' + esc(sec.color) + '">' +
            '<button type="button" class="fb-fly-ch" data-go="' + sec.at + '"><small>Section ' + esc(sec.no) + '</small><span>' + esc(sec.name) + '</span></button>' +
            sec.stories.map(function (s) {
              return '<button type="button" class="fb-fly-ln" data-go="' + s.at + '" data-range="' + s.at + '-' + s.end + '"><span>' + esc(s.title) + '</span><b>' + (s.at + 1) + '</b></button>';
            }).join('') +
          '</div>';
        }).join('') + '</div>' +
        '<div class="fb-fly-front">' + front.map(function (f) {
          return '<button type="button" data-go="' + f[1] + '"><span>' + f[0] + '</span><b>' + (f[1] + 1) + '</b></button>';
        }).join('') + '</div>' +
      '</div>';
    }
    var sec = null;
    ED.forEach(function (x) { if (x.id === key) sec = x; });
    if (!sec) return '';
    return '<div class="fb-fly-sec" style="--sec:' + esc(sec.color) + '">' +
      '<div class="fb-fly-h">' +
        '<div><p class="fb-fly-k">Section ' + esc(sec.no) + (sec.editor ? ' &middot; edited by ' + esc(sec.editor) : '') + '</p>' +
        '<p class="fb-fly-t">The future of health is <em>' + esc(sec.em) + '</em></p></div>' +
        '<div class="fb-fly-acts">' +
          '<button type="button" class="fb-fly-a" data-go="' + (sec.at + 1) + '">Editor&rsquo;s note</button>' +
          '<button type="button" class="fb-fly-a is-main" data-go="' + sec.at + '">Open the section' + ARROW + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="fb-fly-grid">' + sec.stories.map(function (s) {
        return '<button type="button" class="fb-fly-st" data-go="' + s.at + '" data-range="' + s.at + '-' + s.end + '">' +
          '<span class="fb-fly-img"><img src="' + esc(s.img) + '" alt="" decoding="async" width="320" height="180"></span>' +
          '<strong>' + esc(s.title) + '</strong><small>' + esc(s.by) + '</small>' +
          '<span class="fb-fly-pg">Page ' + (s.at + 1) + '<span class="fb-fly-here">Reading</span></span></button>';
      }).join('') + '</div>' +
    '</div>';
  }
  function openFly(key) {
    clearTimeout(flyT); clearTimeout(hoverT);
    if (flyFor !== key || !fly.firstChild) { fly.innerHTML = flyHTML(key); flyFor = key; markHere(fly); }
    fly.setAttribute('data-for', key);
    fly.setAttribute('aria-label', key === 'all' ? 'In this issue' : 'Stories in this section');
    if (fly.hidden) { fly.hidden = false; void fly.offsetWidth; }
    dlg.classList.add('is-fly');
    dock.querySelectorAll('[data-fly]').forEach(function (b) {
      var on = b.getAttribute('data-fly') === key;
      b.classList.toggle('is-open', on);
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
  }
  function closeFly(now) {
    clearTimeout(flyT); clearTimeout(hoverT);
    if (!fly || fly.hidden) return;
    dlg.classList.remove('is-fly');
    dock.querySelectorAll('[data-fly]').forEach(function (b) { b.classList.remove('is-open'); b.setAttribute('aria-expanded', 'false'); });
    var hide = function () { if (!dlg.classList.contains('is-fly')) fly.hidden = true; };
    if (now || REDUCED) hide(); else flyT = setTimeout(hide, 240);
  }
  function wireDock() {
    var mouse = function (ev) { return ev.pointerType === 'mouse'; };
    dock.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-fly]');
      if (b) {
        var key = b.getAttribute('data-fly');
        var isOpen = !fly.hidden && dlg.classList.contains('is-fly') && flyFor === key;
        // the first press shows the section's stories, the next opens the section
        if (isOpen && key !== 'all') {
          var sec = null; ED.forEach(function (x) { if (x.id === key) sec = x; });
          closeFly(true);
          if (sec) turnTo(sec.at);
        } else if (isOpen) closeFly();
        else openFly(key);
        return;
      }
      if (ev.target.closest('.fb-dk-now')) { closeFly(true); toggleDrawer(); }
    });
    // pointing at a section opens its stories, the way a site menu does
    dock.addEventListener('pointerover', function (ev) {
      if (!mouse(ev)) return;
      var b = ev.target.closest('[data-fly]');
      if (!b) return;
      clearTimeout(hoverT);
      var key = b.getAttribute('data-fly');
      hoverT = setTimeout(function () { openFly(key); }, fly.hidden ? 140 : 40);
    });
    dock.addEventListener('pointerout', function (ev) {
      if (!mouse(ev)) return;
      var b = ev.target.closest('[data-fly]');
      if (b && !(ev.relatedTarget && b.contains(ev.relatedTarget))) clearTimeout(hoverT);
    });
    foot.addEventListener('pointerenter', function (ev) { if (mouse(ev)) clearTimeout(flyT); });
    foot.addEventListener('pointerleave', function (ev) {
      if (!mouse(ev)) return;
      clearTimeout(hoverT);
      if (!fly.hidden) { clearTimeout(flyT); flyT = setTimeout(function () { closeFly(); }, 320); }
    });
    // the progress line: point to see where you would land, click to go there
    dock.addEventListener('pointermove', function (ev) {
      var tr = ev.target.closest('.fb-dk-track');
      if (!tr || !total) return;
      var r = tr.getBoundingClientRect(), x = Math.max(0, Math.min(r.width - 1, ev.clientX - r.left));
      var n = Math.floor(x / r.width * total), tip = tr.querySelector('.fb-dk-tip');
      tip.textContent = 'Page ' + (n + 1) + ' \u00b7 ' + whereIs(n);
      tip.style.left = (x / r.width * 100) + '%';
      tr.classList.add('is-tip');
    });
    dock.addEventListener('pointerleave', function () { var tr = dock.querySelector('.fb-dk-track'); if (tr) tr.classList.remove('is-tip'); });
    dock.addEventListener('pointerdown', function (ev) {
      var tr = ev.target.closest('.fb-dk-track');
      if (!tr || !total) return;
      var r = tr.getBoundingClientRect();
      closeFly(true);
      turnTo(Math.floor(Math.max(0, Math.min(r.width - 1, ev.clientX - r.left)) / r.width * total));
    });
  }
  function whereIs(n) {
    if (n === 0) return 'Cover';
    if (n >= total - 1) return 'Back cover';
    if (n === 1) return 'From the editors';
    if (n === 2 || (PAGES[n] && PAGES[n].getAttribute('data-k') === 'contents-2')) return 'Contents';
    var label = 'Masthead';
    ED.forEach(function (sec) {
      if (n === sec.at) label = sec.name;
      else if (n === sec.at + 1) label = 'A note from ' + sec.editor;
      sec.stories.forEach(function (s) { if (n >= s.at && n <= s.end) label = s.title; });
      if (n >= sec.at && n <= sec.end && label === 'Masthead') label = sec.name;
    });
    return label;
  }
  // marks the story (or page) the reader is on, in a list
  function markHere(root) {
    if (!root || !flip) return;
    var land = isLandscape();
    var lo = current, hi = current;
    if (land && current > 0 && current < total - 1) { lo = current % 2 === 1 ? current : current - 1; hi = lo + 1; }
    root.querySelectorAll('.is-here').forEach(function (n) { n.classList.remove('is-here'); n.removeAttribute('aria-current'); });
    var mark = null;
    root.querySelectorAll('[data-range]').forEach(function (n) {
      var r = n.getAttribute('data-range').split('-');
      if (hi >= +r[0] && lo <= +r[1]) mark = mark || n;
    });
    if (!mark) root.querySelectorAll('[data-go]').forEach(function (n) { var g = +n.getAttribute('data-go'); if (g === lo || g === hi) mark = mark || n; });
    if (mark) { mark.classList.add('is-here'); mark.setAttribute('aria-current', 'page'); }
  }

  /* ---------- sharing: a link that opens the magazine, at this page ---------- */
  var SHARE_BASE = 'https://www.catalyst-magazine.com/magazine';
  function shareURL() {
    var key = here();
    if (!current || !key || key === 'cover') return SHARE_BASE;
    return SHARE_BASE + '?at=' + encodeURIComponent(key);
  }
  var toastT = 0;
  // ms: how long it shows (0: until untoast())
  function toast(msg, ms) {
    var t = dlg.querySelector('.fb-toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastT);
    if (ms !== 0) toastT = setTimeout(function () { t.classList.remove('is-on'); }, ms || 2600);
  }
  function untoast() { clearTimeout(toastT); if (dlg) dlg.querySelector('.fb-toast').classList.remove('is-on'); }
  // a turn waiting on its pictures says so, if it takes a moment
  function waiting(on) { if (on) toast('Loading the pictures\u2026', 0); else untoast(); }
  function share() {
    var url = shareURL();
    var data = { title: 'The Catalyst \u00b7 ' + EDITION, text: 'Flip through the ' + EDITION + ' edition of The Catalyst', url: url };
    var copy = function () {
      var done = function () { toast(current > 0 ? 'Link copied. It opens the magazine at this page.' : 'Link copied. It opens the magazine.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link:', url); });
      else window.prompt('Copy this link:', url);
    };
    // phones and Safari have a share sheet; elsewhere the link is copied
    if (navigator.share && (layout && layout.phone || /Mac|iPhone|iPad/.test(navigator.platform) && navigator.maxTouchPoints > 0)) {
      navigator.share(data).catch(function (e) { if (e && e.name !== 'AbortError') copy(); });
    } else copy();
  }

  /* the section tabs on the book's edge */
  function buildTabs() {
    tabsEl = document.createElement('div');
    tabsEl.className = 'fb-tabs';
    tabsEl.innerHTML = ED.map(function (sec) {
      return '<button type="button" class="fb-tab" style="--sec:' + esc(sec.color) + '" data-go="' + sec.at + '" data-sec="' + esc(sec.id) + '" aria-label="Section ' + esc(sec.no) + ': ' + esc(sec.name) + ', page ' + (sec.at + 1) + '">' +
        '<span class="fb-tab-no">' + esc(sec.no) + '</span><span class="fb-tab-t">' + esc(sec.name) + '</span></button>';
    }).join('');
    bookEl.appendChild(tabsEl);
    // a short book: "Decided in D.C.?" becomes "D.C.?", "Up for Debate?" "Debate?"
    var labels = [].slice.call(tabsEl.querySelectorAll('.fb-tab-t'));
    if (labels.some(function (t) { return t.scrollHeight > t.clientHeight + 1; })) {
      labels.forEach(function (t) { t.textContent = t.textContent.replace(/^(Decided in|Up for)\s+/i, '').replace(/^d/, 'D'); });
    }
  }

  /* ---------- pictures ready before a page turns ----------
     Every picture in the magazine is fetched once the reader is set (the
     nearest pages first), the pictures on the pages either side are decoded
     while you read, and a turn waits (briefly) for the pictures on the pages
     it shows, so a page never comes over blank. */
  var DECODED = typeof WeakSet === 'function' ? new WeakSet() : null;
  function decodeImg(im) {
    if (DECODED && DECODED.has(im)) return Promise.resolve();
    if (im.loading === 'lazy') im.loading = 'eager';
    var d = im.decode ? im.decode() : new Promise(function (res) {
      if (im.complete) res();
      else { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }
    });
    return d.then(function () { if (DECODED) DECODED.add(im); }, function () {});
  }
  // null when the pictures on these pages are ready now; else a promise that
  // settles once they are (or after cap ms)
  function picturesReady(list, cap) {
    var ims = [];
    list.forEach(function (p) { if (p) [].forEach.call(p.querySelectorAll('img'), function (im) { if (!(DECODED && DECODED.has(im))) ims.push(im); }); });
    if (!ims.length) return null;
    var all = Promise.all(ims.map(decodeImg));
    return cap ? Promise.race([all, new Promise(function (r) { setTimeout(r, cap); })]) : all;
  }
  function fetchPictures(list, from) {
    var order = list.map(function (p, i) { return i; }).sort(function (a, b) { return Math.abs(a - from) - Math.abs(b - from); }), k = 0;
    (function step() {
      for (var j = 0; j < 8 && k < order.length; j++, k++) {
        [].forEach.call(list[order[k]].querySelectorAll('img[loading="lazy"]'), function (im) { im.loading = 'eager'; });
      }
      if (k < order.length) setTimeout(step, 150);
    })();
  }

  function retire(inst) {
    if (!inst) return;
    try { inst.destroy(); } catch (e) {}
  }

  // where the reader is, in words that survive re-setting the text
  function here() {
    var p = PAGES[current];
    return p ? (p.getAttribute('data-k') || '') : '';
  }
  function findPage(key, fallback) {
    if (!key) return fallback || 0;
    for (var i = 0; i < PAGES.length; i++) if (PAGES[i].getAttribute('data-k') === key) return i;
    if (key === 'end') return Math.max(0, PAGES.length - 2);
    if (!/:/.test(key)) key += ':0';
    for (var i2 = 0; i2 < PAGES.length; i2++) if (PAGES[i2].getAttribute('data-k') === key) return i2;
    var m = key.match(/^(.*):(\d+)$/);
    if (m) {   // the same story, nearest page
      var best = -1;
      for (var j = 0; j < PAGES.length; j++) {
        var k = PAGES[j].getAttribute('data-k') || '', mm = k.match(/^(.*):(\d+)$/);
        if (mm && mm[1] === m[1] && +mm[2] <= +m[2]) best = j;
      }
      if (best >= 0) return best;
    }
    return fallback || 0;
  }

  function mount(startKey, startAt) {
    if (flip) { var old = flip; flip = null; retire(old); }
    stage.querySelectorAll('.fb-book').forEach(function (n) { n.remove(); });
    bookEl = document.createElement('div');
    bookEl.className = 'fb-book';
    stage.insertBefore(bookEl, loadingEl);

    layout = sizes();
    var pw = layout.pw, ph = layout.ph;
    dlg.classList.toggle('is-phone', layout.phone);
    dlg.classList.toggle('is-one', layout.cols === 1);
    dlg.style.setProperty('--fb-k', layout.k);
    dlg.style.setProperty('--fb-fs', layout.fs + 'px');
    bookEl.style.width = (layout.landscape ? pw * 2 : pw) + 'px';
    bookEl.style.height = ph + 'px';
    bookEl.style.setProperty('--pw', pw + 'px');
    dlg.style.setProperty('--ph', ph + 'px');
    dlg.style.setProperty('--pwpx', pw + 'px');
    if (layout.phone) dlg.style.setProperty('--pt-top', layout.top + 'px');

    var big = pw * (window.devicePixelRatio || 1) > 900;
    ED = readEdition();
    var built = buildPages(ED, DATA_JSON, layout, big);
    PAGES = built.pages; MAST = built.mastAt;
    total = PAGES.length;
    PAGES.forEach(function (p) { bookEl.appendChild(p); });

    var start = startKey ? findPage(startKey, startAt) : (startAt || 0);
    if (layout.landscape) {
      flip = spreadTurn(bookEl, { width: pw, height: ph, startPage: Math.max(0, Math.min(start, total - 1)), reduced: REDUCED, wait: waiting });
      flip.loadFromHTML(PAGES);
      flip.on('flip', function (e) { current = e.data; dlg.classList.add('is-used'); update(); });
    } else {
      // phones, and windows too narrow for a spread: one page at a time
      flip = pageTurn(bookEl, { width: pw, height: ph, startPage: Math.max(0, Math.min(start, total - 1)), reduced: REDUCED, wait: waiting });
      flip.loadFromHTML(PAGES);
      flip.on('changeState', function (e) { if (e.data === 'user_fold') { dlg.classList.add('is-turned'); closeFly(true); } });
      flip.on('flip', function (e) { current = e.data; dlg.classList.add('is-used'); update(); });
    }
    flip.on('changeState', function (e) { if (e.data === 'user_fold') closeFly(); });
    flip.on('changeState', function (e) { if (e.data === 'user_fold' || e.data === 'flipping') dlg.classList.add('is-used'); });
    current = flip.getCurrentPageIndex();
    fetchPictures(PAGES, current);
    buildTabs();
    fillDrawer();
    fillDock();
    update();
  }

  function isLandscape() { return flip && flip.getOrientation && flip.getOrientation() === 'landscape'; }

  function update() {
    if (!flip) return;
    var land = isLandscape();
    var front = current === 0, back = current >= total - 1;
    if (!layout.phone) {
      bookEl.classList.toggle('is-front', land && front);
      bookEl.classList.toggle('is-back', land && back && !front);
      var pw = layout.pw;
      var bw = land ? (front || back ? pw : pw * 2) : pw;
      shadow.style.setProperty('--bw', bw + 'px');
      shadow.style.transform = 'none';
    }
    prevBtn.disabled = current <= 0;
    nextBtn.disabled = current >= total - 1;
    // a button that just went out of use hands the keyboard to the other one
    if (document.activeElement === nextBtn && nextBtn.disabled) prevBtn.focus({ preventScroll: true });
    else if (document.activeElement === prevBtn && prevBtn.disabled) nextBtn.focus({ preventScroll: true });
    var label, lo = current, hi = current;
    if (front) label = 'Cover';
    else if (back) label = 'Back cover';
    else if (land) { lo = current % 2 === 1 ? current : current - 1; hi = lo + 1; label = 'Pages ' + (lo + 1) + '&ndash;' + (hi + 1) + ' of ' + total; }
    else label = 'Page ' + (current + 1) + ' of ' + total;
    atEl.innerHTML = label;

    // which section is open: its tab stands out, the list marks the story
    var secNow = null;
    ED.forEach(function (sec) { if (hi >= sec.at && lo <= sec.end) secNow = secNow || sec; });
    if (tabsEl) {
      tabsEl.classList.toggle('is-hidden', front || back);
      tabsEl.querySelectorAll('.fb-tab').forEach(function (t) {
        var on = secNow && t.getAttribute('data-sec') === secNow.id;
        t.classList.toggle('is-on', !!on);
        if (on) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
      });
    }
    if (drawer) markHere(drawer);
    if (fly && !fly.hidden) markHere(fly);
    if (dock && dock.firstChild) {
      dock.querySelectorAll('.fb-dk-sec').forEach(function (b) {
        var on = secNow && b.getAttribute('data-sec') === secNow.id;
        b.classList.toggle('is-on', !!on);
        if (on) {
          b.setAttribute('aria-current', 'true');
          b.style.setProperty('--p', Math.min(1, (hi - secNow.at + 1) / (secNow.end - secNow.at + 1)).toFixed(3));
        } else b.removeAttribute('aria-current');
      });
      var pos = total > 1 ? (front ? 0 : back ? 100 : (lo + hi + 1) / 2 / total * 100) : 0;
      dock.style.setProperty('--pos', pos.toFixed(2) + '%');
      // phones: one pill that names where you are
      var now = dock.querySelector('.fb-dk-now');
      var story = null;
      if (secNow) secNow.stories.forEach(function (s) { if (hi >= s.at && lo <= s.end) story = story || s; });
      now.style.setProperty('--sec', secNow ? secNow.color : '#c9a14a');
      now.querySelector('b').textContent = secNow ? secNow.no + ' \u00b7 ' + secNow.name : 'The Catalyst';
      now.querySelector('small').textContent = story ? story.title : (secNow ? (lo <= secNow.at + 1 ? (lo === secNow.at ? 'Section opener' : 'A note from ' + secNow.editor) : '') : whereIs(lo));
    }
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
    if (isLandscape()) {
      var lo = current % 2 === 1 ? current : current - 1;
      if (n === lo || n === lo + 1) return;          // already open at that spread
      bookEl.classList.remove('is-front', 'is-back');
    }
    if (REDUCED) { flip.turnToPage(n); current = flip.getCurrentPageIndex(); update(); }
    else flip.flip(n, 'top');
  }

  var DATA_JSON = null;
  function setBusy(on) {
    if (!loadingEl) return;
    loadingEl.hidden = !on;
    dlg.classList.toggle('is-busy', on);
  }
  // set the pages after the loading note has had a frame to show
  function remount(key, at) {
    setBusy(true);
    return new Promise(function (resolve) {
      requestAnimationFrame(function () { setTimeout(function () {
        try { mount(key, at); } finally { setBusy(false); }
        resolve();
      }, 30); });
    });
  }

  var lastFocus = null, byKeys = false;
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') byKeys = true; }, true);
  document.addEventListener('pointerdown', function () { byKeys = false; }, true);
  function open() {
    Promise.resolve().then(function () {
      if (!dlg) buildDialog();
      lastFocus = document.activeElement;
      document.documentElement.classList.add('fb-open');
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      // focus goes in for screen readers; the ring shows only for people using the keyboard
      dlg.querySelector('.fb-x').focus({ preventScroll: true, focusVisible: byKeys });
      var first = !opened, s = sizes();
      var need = !flip || !layout || s.phone !== layout.phone || s.pw !== layout.pw || s.ph !== layout.ph || s.landscape !== layout.landscape || s.cols !== layout.cols;
      opened = true;
      if (!need) { update(); return; }
      setBusy(true);
      return Promise.all([loadData(), loadFonts()]).then(function (r) {
        DATA_JSON = r[0];
        var at = flip ? current : (startPage > 0 ? startPage : 0);
        var k = flip ? here() : startKey;
        startPage = -1; startKey = '';
        return remount(k, at);
      }).then(function () {
        // the first time, the cover swings open by itself
        if (!first || current !== 0 || REDUCED) return;
        // phones: the cover's corner lifts, to show it turns (twice, until it is turned)
        if (layout.phone) {
          [900, 4200].forEach(function (ms) { setTimeout(function () { if (flip && flip.peek && current === 0 && dlg.open && !dlg.classList.contains('is-turned')) flip.peek(); }, ms); });
          return;
        }
        setTimeout(function () { if (flip && current === 0 && dlg.open) go(1); }, 750);
      });
    }).catch(function (e) {
      if (window.console) console.error('flipbook:', e);
      // the reader could not be set: send the reader to the contents instead
      if (dlg && dlg.open) close();
      var s = document.getElementById('stories');
      if (s) s.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
    });
  }
  function close() { if (dlg && dlg.open) { closeZoom(); dlg.classList.remove('is-drawer'); drawer.hidden = true; scrim.hidden = true; closeFly(true); dlg.close(); } }
  function onClosed() {
    document.documentElement.classList.remove('fb-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }


  /* ---------- desktops: the open magazine ----------
     A left and a right page either side of the spine. A page turns as paper
     (see paper()): it lifts from its fore-edge, bows as it rises over the
     spine and settles on the other side, the pages beneath catching its
     shadow. Click a page to turn it; drag it by its edge and it follows the
     pointer; flick it. Near a fore-edge the page lifts a little to say it
     turns. The covers are stiff. */
  function spreadTurn(root, o) {
    var W = o.width, H = o.height, pages = [], cur = 0, ev = {}, T = null, raf = 0, start = null, eatClick = false, dead = false, N = 18;
    root.classList.add('st');
    root.insertAdjacentHTML('beforeend',
      '<div class="st-cast is-l" aria-hidden="true"><i></i></div><div class="st-cast is-r" aria-hidden="true"><i></i></div><div class="st-spine" aria-hidden="true"></div>');
    var castL = root.querySelector('.st-cast.is-l'), castR = root.querySelector('.st-cast.is-r'), spine = root.querySelector('.st-spine');
    function emit(n, d) { (ev[n] || []).forEach(function (f) { f({ data: d }); }); }
    function clamp(n) { return Math.max(0, Math.min(n, pages.length - 1)); }
    // the spread a page is on: its left and right pages (-1: none)
    function spread(n) { var l = n % 2 ? n : n - 1; return { l: l, r: l + 1 < pages.length ? l + 1 : -1 }; }
    function pg(i) { return i >= 0 && i < pages.length ? pages[i] : null; }
    function stiff(i) { var p = pg(i); return !!(p && p.getAttribute('data-density') === 'hard'); }
    var ROLES = ['is-l', 'is-r', 'is-ul', 'is-ur', 'is-hid', 'is-near'];
    function paint() {
      var S = spread(cur);
      pages.forEach(function (p, i) {
        ROLES.forEach(function (c) { p.classList.remove(c); });
        if (i === S.l) p.classList.add('is-l');
        else if (i === S.r) p.classList.add('is-r');
        // the pages close by are laid out (hidden) so their pictures are ready
        else if (Math.abs(i - cur) <= 4) p.classList.add('is-near');
      });
      // the spreads either side: their pictures decoded while you read
      picturesReady([pg(S.l), pg(S.r), pg(S.r + 1), pg(S.r + 2), pg(S.l - 1), pg(S.l - 2)], 0);
    }
    function role(i, c) { var p = pg(i); if (p) { p.classList.remove('is-near'); p.classList.add(c); } }
    function setup(to) {
      var A = spread(cur), B = spread(to);
      if (B.l === A.l) return false;
      var fwd = B.l > A.l, front = fwd ? A.r : B.r, back = fwd ? B.l : A.l;
      if (!pg(front)) return false;
      paint();
      T = { to: to, fwd: fwd, p: fwd ? 0 : 1, hard: stiff(front) || stiff(back) };
      T.rig = paper(spine, { width: W, height: H, faces: N, front: pg(front), back: pg(back), persp: 2600, cls: 'st-rig' });
      // the sheet in the air is drawn by the rig; the page it uncovers waits beneath
      if (fwd) { role(A.r, 'is-hid'); role(B.r, 'is-ur'); } else { role(A.l, 'is-hid'); role(B.l, 'is-ul'); }
      root.classList.add('is-turning');
      draw(T.p);
      return true;
    }
    // p: 0 lying on the right, 1 lying on the left. The fore-edge leads as the
    // sheet lifts and trails as it comes down; a cover hardly bends.
    function draw(p) {
      p = Math.max(0, Math.min(1, p));
      T.p = p;
      var a = -180 * p, amp = (T.hard ? 8 : 38) * Math.sin(2 * Math.PI * p), A = [];
      for (var i = 0; i < N; i++) A.push(Math.max(-180, Math.min(0, a - amp * Math.pow((i + 0.5) / N, 1.5))));
      var far = T.rig.strips(A), near = T.rig.near, lift = Math.sin(Math.PI * p), sw = 24 + W * 0.34 * lift;
      // the pages beneath catch its shadow: the right one while it rises, the left as it comes down
      castR.firstChild.style.transform = 'translateX(' + far.toFixed(1) + 'px) scaleX(' + (sw / 100).toFixed(3) + ')';
      castR.style.opacity = (Math.min(1, lift * 1.6) * Math.min(1, 2.4 * (1 - p))).toFixed(3);
      castL.firstChild.style.transform = 'translateX(' + (W + near - sw).toFixed(1) + 'px) scaleX(' + (sw / 100).toFixed(3) + ')';
      castL.style.opacity = (Math.min(1, lift * 1.6) * Math.min(1, 2.4 * p)).toFixed(3);
    }
    function end(done) {
      var t = T; T = null;
      cancelAnimationFrame(raf); raf = 0;
      t.rig.remove();
      root.classList.remove('is-turning');
      castL.style.opacity = castR.style.opacity = '0';
      if (done) cur = t.to;
      paint();
      if (done) emit('flip', cur);
      emit('changeState', 'read');
    }
    // after: true/false ends the turn (done or not); a function is called instead
    function run(toP, ms, after, both) {
      var p0 = T.p, t0 = 0;
      var ease = function (x) { return both ? (1 - Math.cos(Math.PI * x)) / 2 : 1 - Math.pow(1 - x, 3); };
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function step(now) {
        if (!T || dead) return;
        if (!t0) t0 = now;
        var k = Math.min(1, (now - t0) / ms);
        draw(p0 + (toP - p0) * ease(k));
        if (k < 1) { raf = requestAnimationFrame(step); return; }
        raf = 0;
        if (typeof after === 'function') after(); else end(after);
      });
    }
    // a turn waits for the pictures on the four pages it shows
    var waitFor = -1;
    function animTo(n) {
      if (dead) return;
      n = clamp(n);
      var A = spread(T && T.anim ? T.to : cur), B = spread(n);
      var wait = A.l !== B.l && !o.reduced && picturesReady([pg(A.l), pg(A.r), pg(B.l), pg(B.r)], 3000);
      waitFor = n;
      if (wait) {
        var cue = setTimeout(function () { if (o.wait) o.wait(true); }, 350);
        wait.then(function () { clearTimeout(cue); if (o.wait) o.wait(false); if (waitFor === n) { waitFor = -1; turn(n); } });
        return;
      }
      waitFor = -1;
      turn(n);
    }
    function turn(n) {
      if (dead) return;
      var Bn = spread(n);
      if (T && T.hover && spread(T.to).l === Bn.l) { T.hover = false; T.to = n; }   // the lifted page carries on over
      else if (T) end(!!T.anim);
      if (Bn.l === spread(cur).l) return;
      if (o.reduced) { cur = n; paint(); emit('flip', cur); return; }
      if (!T && !setup(n)) return;
      T.anim = true;
      emit('changeState', 'flipping');
      run(T.fwd ? 1 : 0, Math.round(900 * (T.fwd ? 1 - T.p : T.p) + 60), true, true);
    }
    function next() { var S = spread(cur); if (S.r >= 0 && S.r + 1 < pages.length) animTo(S.r + 1); }
    function prev() { var S = spread(cur); if (S.l >= 0) animTo(S.l - 1); }

    /* the pointer */
    var interactive = function (t) { return t && t.closest && t.closest('a, button, input, [data-go], [data-zoom]'); };
    function rel(e) { var r = root.getBoundingClientRect(); return { x: (e.clientX - r.left) / (r.width / 2) - 1, y: (e.clientY - r.top) / r.height }; }
    // near a fore-edge the page lifts a little
    function hover(e) {
      if (T && !T.hover) return;                    // a turn is under way
      var r = rel(e), S = spread(cur), to = -1;
      if (r.y > 0 && r.y < 1) {
        if (r.x > 0.93 && r.x < 1.01 && S.r >= 0 && S.r + 1 < pages.length) to = S.r + 1;
        else if (r.x < -0.93 && r.x > -1.01 && S.l >= 0) to = S.l - 1;
      }
      if (T) {
        if (to >= 0 && spread(T.to).l === spread(to).l) {
          if (T.hover === 'off') { T.hover = true; run(T.fwd ? 0.055 : 0.945, 220, function () {}, false); }
          return;
        }
        var t = T;
        if (to >= 0) end(false);                      // another page wants lifting
        else { if (t.hover !== 'off') { t.hover = 'off'; run(t.fwd ? 0 : 1, 260, function () { if (T === t) end(false); }, false); } return; }
      }
      if (to < 0 || o.reduced) return;
      if (!setup(to)) return;
      T.hover = true;
      run(T.fwd ? 0.055 : 0.945, 320, function () {}, false);
    }
    function down(e) {
      if (dead || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (T && T.anim) end(true);
      var r = rel(e);
      start = { x0: r.x, cx: e.clientX, cy: e.clientY, t: Date.now(), id: e.pointerId, moved: false, drag: false, track: [] };
    }
    function move(e) {
      if (!start) { if (e.pointerType === 'mouse') hover(e); return; }
      if (e.pointerId !== start.id) return;
      var dx = e.clientX - start.cx, dy = e.clientY - start.cy;
      if (!start.drag) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) { if (Math.abs(dy) > 10) start.moved = true; return; }
        var S = spread(cur), to = start.x0 > 0 && dx < 0 ? S.r + 1 : start.x0 < 0 && dx > 0 ? S.l - 1 : -1;
        if (to < 0 || to >= pages.length || (dx < 0 ? S.r < 0 : S.l < 0)) { start.moved = true; return; }
        if (T && !(T.hover && spread(T.to).l === spread(to).l)) end(false);
        if (T) { T.hover = false; cancelAnimationFrame(raf); raf = 0; }
        else if (!setup(to)) { start.moved = true; return; }
        start.drag = start.moved = true;
        emit('changeState', 'user_fold');
        try { root.setPointerCapture(e.pointerId); } catch (err) {}
      }
      e.preventDefault();
      var x = rel(e).x, p;
      if (T.fwd) p = Math.max(T.p > 0.2 ? 0 : 0.055, (start.x0 - x) / (start.x0 + 1));
      else p = Math.min(T.p < 0.8 ? 1 : 0.945, 1 - (x - start.x0) / (1 - start.x0));
      draw(p);
      start.track.push({ x: e.clientX, t: e.timeStamp || Date.now() });
      if (start.track.length > 6) start.track.shift();
    }
    function up(e) {
      if (!start || e.pointerId !== start.id) return;
      var s = start; start = null;
      if (!s.drag) {
        // a click on a page turns it
        if (s.moved || Date.now() - s.t > 600 || interactive(e.target)) return;
        var r = rel(e);
        if (r.y < 0 || r.y > 1) return;
        emit('changeState', 'user_fold');
        if (r.x > 0) next(); else prev();
        return;
      }
      eatClick = true; setTimeout(function () { eatClick = false; }, 60);
      var v = 0, tr = s.track;
      if (tr.length > 1) { var a = tr[0], b = tr[tr.length - 1]; v = (b.x - a.x) / Math.max(1, b.t - a.t); }
      var done = T.fwd ? T.p : 1 - T.p, flick = T.fwd ? -v : v;
      var go = flick > 0.35 || (done > 0.35 && flick > -0.2);
      var toP = go === T.fwd ? 1 : 0;
      T.anim = go;
      emit('changeState', 'flipping');
      run(toP, Math.max(240, Math.min(820, Math.abs(toP - T.p) * 1000)), go, false);
    }
    function cancel(e) { if (start && e.pointerId === start.id) { start = null; if (T && !T.anim) run(T.fwd ? 0 : 1, 260, false, false); } }
    function leave(e) { if (!start && e.pointerType === 'mouse' && T && T.hover === true) hover({ clientX: -1e5, clientY: -1e5 }); }
    function click(e) { if (eatClick) { e.preventDefault(); e.stopPropagation(); } }
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', cancel);
    root.addEventListener('pointerleave', leave);
    root.addEventListener('click', click, true);

    var api = {
      on: function (n, f) { (ev[n] = ev[n] || []).push(f); return api; },
      loadFromHTML: function (list) {
        pages = list;
        // which side each page lies on: the cover on the right, then spreads
        pages.forEach(function (p, i) {
          p.classList.add(i % 2 ? '--left' : '--right');
          if (p.getAttribute('data-density') === 'hard') p.classList.add('--hard');
        });
        cur = clamp(o.startPage || 0); paint();
      },
      getCurrentPageIndex: function () { return cur; },
      getOrientation: function () { return 'landscape'; },
      flipNext: next,
      flipPrev: prev,
      flip: function (n) { animTo(n); },
      turnToPage: function (n) { if (T) end(false); cur = clamp(n); paint(); emit('flip', cur); },
      destroy: function () {
        dead = true; cancelAnimationFrame(raf);
        if (T) { T.rig.remove(); T = null; }
        root.removeEventListener('pointerdown', down);
        root.removeEventListener('pointermove', move);
        root.removeEventListener('pointerup', up);
        root.removeEventListener('pointercancel', cancel);
        root.removeEventListener('pointerleave', leave);
        root.removeEventListener('click', click, true);
      }
    };
    return api;
  }

  /* ---------- phones: the page turn ----------
     On a phone one page sits on the screen with a margin round it, and it
     turns the way paper does: it rolls up from its edge over a curl that
     follows the finger, the light catching the curve, the back of the sheet
     coming over with the print faintly through it, its shadow falling on
     the page beneath, and it goes all the way over. Tap the right half for
     the next page and the left half for the one before, or drag or flick it.
     It takes the same pages and answers the same calls as the spread on a
     desktop, so the contents, dock, list and share link work unchanged. */
  function phoneMode() {
    var W = window.innerWidth, H = window.innerHeight;
    return W < 700 || (H < 520 && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }
  function pageTurn(root, o) {
    var W = o.width, H = o.height, pages = [], cur = 0, ev = {}, T = null, raf = 0, start = null, eatClick = false, dead = false;
    var R0 = W * 0.15, ARC = 14;
    root.classList.add('pt');
    root.insertAdjacentHTML('beforeend', '<div class="pt-cast" aria-hidden="true"><i></i></div>');
    var cast = root.querySelector('.pt-cast'), castI = cast.firstChild;

    function emit(n, d) { (ev[n] || []).forEach(function (f) { f({ data: d }); }); }
    function clamp(n) { return Math.max(0, Math.min(n, pages.length - 1)); }
    var spare = null, spareT = 0;
    function paint() {
      pages.forEach(function (p, i) {
        var d = i - cur;
        p.classList.toggle('is-cur', d === 0);
        // the pages either side are laid out (hidden) so their pictures are ready
        p.classList.toggle('is-near', d !== 0 && Math.abs(d) <= 2);
      });
      picturesReady([pages[cur], pages[cur + 1], pages[cur - 1], pages[cur + 2]], 0);
      // this page's sheet is made ready while nothing moves, so a turn starts at once
      clearTimeout(spareT);
      if (spare && spare.at !== cur) { spare.rig.remove(); spare = null; }
      if (!spare && cur + 1 < pages.length) spareT = setTimeout(function () {
        if (dead || T || spare || cur + 1 >= pages.length) return;
        var r = sheetOf(pages[cur]);
        r.el.style.visibility = 'hidden';
        spare = { at: cur, rig: r };
      }, 450);
    }
    function sheetOf(page) { return paper(root, { width: W, height: H, faces: ARC + 4, front: page, ghost: true, persp: 1500, cx: W / 2, cls: 'pt-rig' }); }
    /* the sheet rolls over a curl that runs up the page: flat up to s, round
       a roll of radius R, then lying face down back over itself. q: 0 lying
       as the page, 1 turned over to the left. The roll is fullest mid-turn
       and its leading edge moves at an even pace, so it tracks the finger. */
    function draw(q) {
      q = Math.max(0, Math.min(1, q));
      T.q = q;
      var lift = Math.sin(Math.PI * q);
      var R = Math.max(0.6, R0 * lift), L = Math.PI * R;
      var s = Math.max(0, W * (1 - q) - L / 2), e = Math.min(W, s + L), over = Math.max(0, W - e);
      var segs = [], sh0 = Math.max(0, s - over), ao = 0.22 * Math.min(1, lift * 2.4);
      // the flat part; the stretch with the sheet lying over it is in its shade
      if (sh0 > 0.3) segs.push({ u0: 0, u1: sh0, a: 0 });
      if (s - sh0 > 0.3) segs.push({ u0: sh0, u1: s, a: 0, e0: 0, e1: ao });
      // the roll
      if (e - s > 0.3) {
        var k = Math.max(3, Math.round(ARC * (e - s) / L)), w = (e - s) / k;
        for (var i = 0; i < k; i++) {
          var m = s + (i + 0.5) * w;
          segs.push({ u0: s + i * w, u1: s + (i + 1) * w, a: -180 * Math.min(1, (m - s) / L), e0: i ? 0 : ao, e1: 0 });
        }
      }
      // turned over
      if (over > 0.3) segs.push({ u0: e, u1: W, a: -180 });
      var far = T.rig.pose(segs);
      // the page beneath catches the roll's shadow
      var sw = 8 + R * 1.25 + W * 0.05 * lift;
      castI.style.transform = 'translateX(' + far.toFixed(1) + 'px) scaleX(' + (sw / 100).toFixed(3) + ')';
      castI.style.opacity = Math.min(1, lift * 3).toFixed(3);
    }
    function begin(dir) {
      var to = cur + dir;
      if (to < 0 || to >= pages.length) return false;
      return setup(cur, to);
    }
    function setup(from, to) {
      var fwd = to > from;
      var sheet = fwd ? pages[from] : pages[to], under = fwd ? pages[to] : pages[from];
      pages.forEach(function (p) { p.classList.remove('is-turn', 'is-under'); });
      T = { from: from, to: to, fwd: fwd, sheet: sheet, under: under, q: fwd ? 0 : 1 };
      if (fwd && spare && spare.at === from) { T.rig = spare.rig; spare = null; T.rig.el.style.visibility = ''; }
      else T.rig = sheetOf(sheet);
      sheet.classList.add('is-turn');           // hidden: the rig draws it
      under.classList.add('is-under');
      root.classList.add('is-turning');
      draw(T.q);
      return true;
    }
    function end(done) {
      var t = T; T = null;
      cancelAnimationFrame(raf); raf = 0;
      t.rig.remove();
      root.classList.remove('is-turning');
      t.sheet.classList.remove('is-turn'); t.under.classList.remove('is-under');
      if (done) { cur = t.to; paint(); emit('flip', cur); } else paint();
      emit('changeState', 'read');
    }
    // the curl travels to where the page lands
    function run(toQ, ms, done, both) {
      var q0 = T.q, t0 = 0;
      var ease = function (x) { return both ? (1 - Math.cos(Math.PI * x)) / 2 : 1 - Math.pow(1 - x, 3); };
      emit('changeState', 'flipping');
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function step(now) {
        if (!T || dead) return;
        if (!t0) t0 = now;
        var k = Math.min(1, (now - t0) / ms);
        draw(q0 + (toQ - q0) * ease(k));
        if (k < 1) raf = requestAnimationFrame(step); else end(done);
      });
    }
    // a turn waits for the pictures on the two pages it shows
    var waitFor = -1;
    function animTo(n) {
      if (dead) return;
      n = clamp(n);
      var from = T && T.anim ? T.to : cur;
      var wait = n !== from && !o.reduced && picturesReady([pages[from], pages[n]], 3000);
      waitFor = n;
      if (wait) {
        var cue = setTimeout(function () { if (o.wait) o.wait(true); }, 350);
        wait.then(function () { clearTimeout(cue); if (o.wait) o.wait(false); if (waitFor === n) { waitFor = -1; turn(n); } });
        return;
      }
      waitFor = -1;
      turn(n);
    }
    function turn(n) {
      if (dead) return;
      if (T) { if (T.anim) end(true); else end(false); }
      if (n === cur) return;
      if (o.reduced) { cur = n; paint(); emit('flip', cur); return; }
      if (!setup(cur, n)) return;
      T.anim = true;
      run(T.fwd ? 1 : 0, 700, true, true);
    }

    /* fingers */
    var interactive = function (t) { return t && t.closest && t.closest('a, button, input, [data-go], [data-zoom]'); };
    function down(e) {
      if (dead || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (T && T.anim) end(true);
      start = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, moved: false, track: [] };
    }
    function where(e) { var r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function move(e) {
      if (!start || e.pointerId !== start.id) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!T) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 0.8) { if (Math.abs(dy) > 12) start.moved = true; return; }
        if (!begin(dx < 0 ? 1 : -1)) { start.moved = true; return; }
        start.moved = true;
        emit('changeState', 'user_fold');
        try { root.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (T.anim) return;
      e.preventDefault();
      // the edge moves a little faster than the finger, so a thumb's swipe turns the whole page
      var d = dx * 1.8 / (2 * W);
      draw(T.fwd ? -d : 1 - d);
      start.track.push({ x: e.clientX, t: e.timeStamp || Date.now() });
      if (start.track.length > 6) start.track.shift();
    }
    function up(e) {
      if (!start || e.pointerId !== start.id) return;
      var s = start; start = null;
      if (!T) {
        // a tap: the right half turns forward, the left half back
        if (s.moved || Date.now() - s.t > 600 || interactive(e.target)) return;
        var p = where(e);
        if (p.y < -4 || p.y > H + 4) return;
        emit('changeState', 'user_fold');
        animTo(p.x >= W * 0.5 ? cur + 1 : cur - 1);
        return;
      }
      if (T.anim) return;
      eatClick = true; setTimeout(function () { eatClick = false; }, 60);
      var v = 0, tr = s.track;
      if (tr.length > 1) { var a = tr[0], b = tr[tr.length - 1]; v = (b.x - a.x) / Math.max(1, b.t - a.t); }
      var p2 = T.fwd ? T.q : 1 - T.q, flick = T.fwd ? -v : v;
      var go = flick > 0.2 || (p2 > 0.2 && flick > -0.1);   // a short swipe is enough
      var toQ = go === T.fwd ? 1 : 0;
      run(toQ, Math.max(220, Math.min(600, Math.abs(toQ - T.q) * 820)), go, false);
    }
    function cancel(e) { if (start && e.pointerId === start.id) { start = null; if (T && !T.anim) run(T.fwd ? 0 : 1, 260, false, false); } }
    function click(e) { if (eatClick) { e.preventDefault(); e.stopPropagation(); } }
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', cancel);
    root.addEventListener('click', click, true);

    var api = {
      on: function (n, f) { (ev[n] = ev[n] || []).push(f); return api; },
      loadFromHTML: function (list) { pages = list; cur = clamp(o.startPage || 0); paint(); },
      getCurrentPageIndex: function () { return cur; },
      getOrientation: function () { return 'portrait'; },
      flipNext: function () { animTo(cur + 1); },
      flipPrev: function () { animTo(cur - 1); },
      flip: function (n) { animTo(n); },
      turnToPage: function (n) { if (T) end(false); cur = clamp(n); paint(); emit('flip', cur); },
      // the edge lifts and settles: this page turns
      peek: function () {
        if (dead || T || cur >= pages.length - 1 || o.reduced) return;
        if (!setup(cur, cur + 1)) return;
        T.anim = true;
        var t0 = 0;
        raf = requestAnimationFrame(function step(now) {
          if (!T || dead) return;
          if (!t0) t0 = now;
          var k = Math.min(1, (now - t0) / 1500), sn = Math.sin(Math.PI * k);
          draw(0.13 * (k < 0.5 ? sn * sn : sn));   // up briskly, down softly
          if (k < 1) raf = requestAnimationFrame(step); else end(false);
        });
      },
      destroy: function () {
        dead = true; cancelAnimationFrame(raf); clearTimeout(spareT);
        if (T) { T.rig.remove(); T = null; }
        if (spare) { spare.rig.remove(); spare = null; }
        root.removeEventListener('pointerdown', down);
        root.removeEventListener('pointermove', move);
        root.removeEventListener('pointerup', up);
        root.removeEventListener('pointercancel', cancel);
        root.removeEventListener('click', click, true);
      }
    };
    return api;
  }

  window.addEventListener('resize', function () {
    if (!dlg || !dlg.open) return;
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var s = sizes();
      if (layout && layout.phone && s.sideways) return;      // turned sideways: wait for it to come back upright
      if (layout && s.phone === layout.phone && s.pw === layout.pw && s.ph === layout.ph && s.landscape === layout.landscape && s.cols === layout.cols) return;
      // a phone's toolbars coming and going: keep the pages, centre them again
      if (layout && layout.phone && s.phone && s.pw === layout.pw && Math.abs(s.ph - layout.ph) < 120) {
        layout.top = Math.round(s.band + Math.max(0, s.room - layout.ph) / 2);
        dlg.style.setProperty('--pt-top', layout.top + 'px');
        return;
      }
      var k = here();
      remount(k, current);
    }, 260);
  });

  // ?flipbook (or #magazine) opens it straight away: handy for sharing
  // /magazine (the share link, see functions/magazine.js), ?p=N opens at page N
  var pm = location.search.match(/[?&]p=(\d+)/), am = location.search.match(/[?&]at=([^&#]+)/);
  if (pm) startPage = Math.max(0, +pm[1] - 1);
  if (am) { try { startKey = decodeURIComponent(am[1]); } catch (e) { startKey = ''; } }
  if (/[?&]flipbook\b/.test(location.search) || location.hash === '#magazine' || /^\/magazine\/?$/.test(location.pathname) || pm || am) {
    window.addEventListener('load', function () { setTimeout(open, 300); });
  }
})();
