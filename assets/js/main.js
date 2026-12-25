/* Main interactions: tabs, pencils, timeline, dialogs, scrollspy, music. */
(function () {
  var pencils = document.querySelector('.pencils');
  if (pencils) {
    var pens = Array.prototype.slice.call(pencils.querySelectorAll('.pencil'));
    var skpanels = pens.map(function (p) { return document.getElementById(p.getAttribute('aria-controls')); });
    var pickPen = function (idx, focus) {
      pens.forEach(function (p, i) {
        var on = i === idx;
        p.setAttribute('aria-selected', on ? 'true' : 'false');
        p.tabIndex = on ? 0 : -1;
        if (skpanels[i]) { skpanels[i].hidden = !on; }
      });
      if (focus) { pens[idx].focus(); }
    };
    pens.forEach(function (p, i) {
      p.addEventListener('click', function () { pickPen(i); });
      p.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { n = (i + 1) % pens.length; }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { n = (i - 1 + pens.length) % pens.length; }
        else if (e.key === 'Home') { n = 0; }
        else if (e.key === 'End') { n = pens.length - 1; }
        if (n !== null) { e.preventDefault(); pickPen(n, true); }
      });
    });
    pickPen(0);
  }

  var noMotion = function () {
    return (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      (document.documentElement.getAttribute('data-a11y') || '').indexOf('motion') !== -1;
  };

  var statsBand = document.querySelector('.stats');
  if (statsBand && 'IntersectionObserver' in window) {
    var statParsed = Array.prototype.slice.call(statsBand.querySelectorAll('.stat b')).map(function (el) {
      var m = (el.textContent || '').match(/^([\d,]+)(.*)$/);
      if (!m) { return null; }
      return { el: el, target: parseInt(m[1].replace(/,/g, ''), 10), suffix: m[2] || '', comma: m[1].indexOf(',') !== -1 };
    });
    var statFmt = function (n, comma) { n = Math.round(n); return comma ? n.toLocaleString('en-US') : String(n); };
    var statRan = false;
    var runCounts = function () {
      if (statRan) { return; }
      statRan = true;
      if (noMotion()) { return; }
      var t0 = null, DUR = 1200;
      var tick = function (ts) {
        if (t0 === null) { t0 = ts; }
        var pr = Math.min(1, (ts - t0) / DUR);
        var e = 1 - Math.pow(1 - pr, 3);
        statParsed.forEach(function (s) { if (s) { s.el.textContent = statFmt(s.target * e, s.comma) + s.suffix; } });
        if (pr < 1) { requestAnimationFrame(tick); }
      };
      statParsed.forEach(function (s) { if (s) { s.el.textContent = statFmt(0, false) + s.suffix; } });
      requestAnimationFrame(tick);
    };
    var statObs = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { runCounts(); statObs.disconnect(); }
    }, { threshold: 0.35 });
    statObs.observe(statsBand);
  }

  var tlTrack = document.querySelector('.tl-track');
  if (tlTrack) {
    var tlNodes = Array.prototype.slice.call(tlTrack.querySelectorAll('.tl-node'));
    var tlPanes = tlNodes.map(function (n) { return document.getElementById(n.getAttribute('aria-controls')); });
    var tlScroller = document.querySelector('.tl-scroller');
    var isVis = function (n) { return n.style.display !== 'none'; };
    var pickNode = function (idx, focus, doScroll) {
      tlNodes.forEach(function (n, i) {
        var on = i === idx;
        n.setAttribute('aria-selected', on ? 'true' : 'false');
        n.tabIndex = on ? 0 : -1;
        if (tlPanes[i]) { tlPanes[i].hidden = !on; }
      });
      if (focus) { tlNodes[idx].focus(); }
      if (doScroll && tlScroller) { tlScroller.scrollTo({ left: Math.max(0, tlNodes[idx].offsetLeft - 18), behavior: noMotion() ? 'auto' : 'smooth' }); }
    };
    var stepVisible = function (from, step) {
      var i = from;
      for (var c = 0; c < tlNodes.length; c++) { i = (i + step + tlNodes.length) % tlNodes.length; if (isVis(tlNodes[i])) { return i; } }
      return from;
    };
    tlNodes.forEach(function (n, i) {
      n.addEventListener('click', function () { pickNode(i, false, true); });
      n.addEventListener('keydown', function (e) {
        var m = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { m = stepVisible(i, 1); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { m = stepVisible(i, -1); }
        else if (e.key === 'Home') { m = stepVisible(-1, 1); }
        else if (e.key === 'End') { m = stepVisible(0, -1); }
        if (m !== null) { e.preventDefault(); pickNode(m, true, true); }
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tl-arrow'), function (btn) {
      btn.addEventListener('click', function () {
        var dir = parseInt(btn.getAttribute('data-dir'), 10);
        if (tlScroller) { tlScroller.scrollBy({ left: dir * 350, behavior: noMotion() ? 'auto' : 'smooth' }); }
      });
    });
    var tlFilters = Array.prototype.slice.call(document.querySelectorAll('.tl-filter'));
    var applyFilter = function (cat) {
      tlFilters.forEach(function (f) { var on = f.getAttribute('data-cat') === cat; f.classList.toggle('is-active', on); f.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      var selHidden = true, firstVis = -1;
      tlNodes.forEach(function (n, i) {
        var show = cat === 'all' || (n.getAttribute('data-cat') || '').split(' ').indexOf(cat) !== -1;
        n.style.display = show ? '' : 'none';
        if (show && firstVis < 0) { firstVis = i; }
        if (show && n.getAttribute('aria-selected') === 'true') { selHidden = false; }
      });
      if (selHidden && firstVis >= 0) { pickNode(firstVis, false, false); }
      if (tlScroller) { tlScroller.scrollTo({ left: 0, behavior: noMotion() ? 'auto' : 'smooth' }); }
    };
    tlFilters.forEach(function (f) { f.addEventListener('click', function () { applyFilter(f.getAttribute('data-cat')); }); });
    pickNode(0);
  }


  var toTop = document.getElementById('toTop');
  if (toTop) {
    var syncToTop = function () { toTop.classList.toggle('show', window.scrollY > 520); };
    window.addEventListener('scroll', syncToTop, { passive: true });
    syncToTop();
    toTop.addEventListener('click', function () {
      if (!noMotion()) { toTop.classList.remove('launching'); void toTop.offsetWidth; toTop.classList.add('launching'); }
      window.scrollTo({ top: 0, behavior: noMotion() ? 'auto' : 'smooth' });
    });
    toTop.addEventListener('animationend', function () { toTop.classList.remove('launching'); });
  }

  var fill = document.getElementById('scrollFill');
  if (fill) {
    var ticking = false;
    var updateFill = function () {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      fill.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
    };
    var queueFill = function () {
      if (!ticking) { ticking = true; requestAnimationFrame(updateFill); }
    };
    window.addEventListener('scroll', queueFill, { passive: true });
    window.addEventListener('resize', queueFill, { passive: true });
    updateFill();
  }

  var shotDialog = document.getElementById('shotDialog');
  if (shotDialog) {
    var shotFull = document.getElementById('shotFull');
    var shotFullCap = document.getElementById('shotFullCap');
    Array.prototype.forEach.call(document.querySelectorAll('.shot'), function (btn) {
      btn.addEventListener('click', function () {
        var img = btn.querySelector('img');
        shotFull.src = img.src;
        shotFull.alt = img.alt;
        shotFull.height = img.getAttribute('height');
        shotFullCap.textContent = btn.querySelector('.shot-cap').textContent;
        shotDialog.showModal();
      });
    });
    document.getElementById('shotClose').addEventListener('click', function () { shotDialog.close(); });
    shotDialog.addEventListener('click', function (e) {
      var r = shotDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { shotDialog.close(); }
    });
  }

  var vidDialog = document.getElementById('vidDialog');
  if (vidDialog) {
    var vidWrap = document.getElementById('vidWrap');
    var openVid = function (id, start, title) {
      var frame = document.createElement('iframe');
      frame.className = 'yt-frame';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0' + (start ? '&start=' + start : '');
      frame.title = title;
      frame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
      frame.setAttribute('allowfullscreen', '');
      vidWrap.textContent = '';
      vidWrap.appendChild(frame);
      vidDialog.showModal();
    };
    Array.prototype.forEach.call(document.querySelectorAll('.talk-video .vplay'), function (btn) {
      btn.addEventListener('click', function () {
        var card = btn.closest('.talk-video');
        openVid(card.getAttribute('data-yt'), card.getAttribute('data-start'), btn.getAttribute('aria-label'));
      });
    });
    document.getElementById('vidClose').addEventListener('click', function () { vidDialog.close(); });
    vidDialog.addEventListener('click', function (e) { if (e.target === vidDialog) vidDialog.close(); });
    vidDialog.addEventListener('close', function () { vidWrap.textContent = ''; });
  }

  var printOpened = [];
  window.addEventListener('beforeprint', function () {
    printOpened = [];
    document.querySelectorAll('details:not([open])').forEach(function (d) {
      d.setAttribute('open', ''); printOpened.push(d);
    });
  });
  window.addEventListener('afterprint', function () {
    printOpened.forEach(function (d) { d.removeAttribute('open'); });
    printOpened = [];
  });

  var brandSvg = document.querySelector('.brand svg');
  if (brandSvg) {
    brandSvg.parentNode.addEventListener('click', function () {
      var noMotion = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
        (document.documentElement.getAttribute('data-a11y') || '').indexOf('motion') !== -1;
      if (noMotion) { return; }
      brandSvg.classList.remove('boop');
      void brandSvg.getBoundingClientRect();
      brandSvg.classList.add('boop');
    });
    brandSvg.addEventListener('animationend', function () { brandSvg.classList.remove('boop'); });
  }

  var spyLinks = Array.prototype.slice.call(document.querySelectorAll('nav.site a[href^="#"]'));
  if (spyLinks.length && 'IntersectionObserver' in window) {
    // Sections without their own link light up the link named in data-nav.
    var spyTargets = spyLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean)
      .concat(Array.prototype.slice.call(document.querySelectorAll('main section[data-nav]')));
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          var navId = en.target.getAttribute('data-nav') || en.target.id;
          spyLinks.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + navId); });
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    spyTargets.forEach(function (t) { spy.observe(t); });
  }

  var collectionDialog = document.getElementById('collectionDialog');
  if (collectionDialog) {
    var collectionInfo = {
      'b-child-count': {
        part: 'IDEA Part B', title: 'Child Count',
        description: 'Counts children ages 3 through 21 who receive special education and related services under IDEA Part B. The data support reporting by age, disability category, race and ethnicity, sex, and other characteristics.'
      },
      'b-environments': {
        part: 'IDEA Part B', title: 'Educational Environments',
        description: 'Describes where children with disabilities receive their education and how much time they spend in regular classes or other educational settings.'
      },
      'b-personnel': {
        part: 'IDEA Part B · Collection I led', title: 'Personnel',
        description: 'Counts the teachers, related-services personnel, paraprofessionals, and other staff employed or contracted to serve children with disabilities.'
      },
      'b-exiting': {
        part: 'IDEA Part B', title: 'Exiting',
        description: 'Tracks how students ages 14 through 21 leave special education, including graduation, certificates, reaching the maximum age, dropping out, and other exit categories.'
      },
      'b-discipline': {
        part: 'IDEA Part B · Collection I led', title: 'Discipline',
        description: 'Reports suspensions, expulsions, removals, and interim alternative educational settings involving children with disabilities. The data help show who is removed from instruction and for how long.'
      },
      'b-assessment': {
        part: 'IDEA Part B', title: 'Assessment',
        description: 'Reports participation and performance for students with disabilities in state reading, mathematics, and science assessments, including alternate assessments.'
      },
      'b-disputes': {
        part: 'IDEA Part B', title: 'Dispute Resolution',
        description: 'Counts written state complaints, mediation requests, due process complaints, hearings, and related resolution activity under IDEA Part B.'
      },
      'b-moe-ceis': {
        part: 'IDEA Part B', title: 'MOE Reduction and CEIS',
        description: 'Reports local maintenance-of-effort reductions and coordinated early intervening services, including children who receive those services and later receive special education.'
      },
      'c-child-count': {
        part: 'IDEA Part C', title: 'Child Count',
        description: 'Counts infants and toddlers from birth through age 2 who receive early-intervention services under IDEA Part C.'
      },
      'c-settings': {
        part: 'IDEA Part C', title: 'Settings',
        description: 'Shows the primary settings where infants and toddlers receive early-intervention services, such as the home, a community setting, or a program designed for children with developmental delays or disabilities.'
      },
      'c-exiting': {
        part: 'IDEA Part C', title: 'Exiting',
        description: 'Tracks children leaving IDEA Part C and their status at exit, including transition to Part B services, other programs, or no further services.'
      },
      'c-disputes': {
        part: 'IDEA Part C', title: 'Dispute Resolution',
        description: 'Counts written state complaints, mediation requests, due process complaints, hearings, and related resolution activity under IDEA Part C.'
      }
    };
    var collectionPart = document.getElementById('collectionPart');
    var collectionTitle = document.getElementById('collectionTitle');
    var collectionDescription = document.getElementById('collectionDescription');
    var collectionStatic = document.getElementById('collectionStatic');
    Array.prototype.forEach.call(document.querySelectorAll('.idea-star[data-collection]'), function (star) {
      star.addEventListener('click', function () {
        var key = star.getAttribute('data-collection');
        var info = collectionInfo[key];
        if (!info) return;
        collectionPart.textContent = info.part;
        collectionTitle.textContent = info.title;
        collectionDescription.textContent = info.description;
        var isPartC = key.indexOf('c-') === 0;
        collectionStatic.href = isPartC
          ? 'https://data.ed.gov/dataset/idea-section-618-data-products-static-tables-part-c'
          : 'https://data.ed.gov/dataset/idea-section-618-data-products-static-tables-part-b';
        collectionStatic.textContent = isPartC ? 'View Part C static tables' : 'View Part B static tables';
        collectionDialog.showModal();
      });
    });
    document.getElementById('collectionClose').addEventListener('click', function () { collectionDialog.close(); });
    collectionDialog.addEventListener('click', function (e) {
      var r = collectionDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { collectionDialog.close(); }
    });
  }

var ddDialog = document.getElementById('ddDialog');
  if (ddDialog) {
    document.getElementById('ddOpen').addEventListener('click', function () { ddDialog.showModal(); });
    document.getElementById('ddClose').addEventListener('click', function () { ddDialog.close(); });
    ddDialog.addEventListener('click', function (e) {
      var r = ddDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { ddDialog.close(); }
    });
  }
})();

/* Boston by Stella Lefty, then Never Say Never by Justin Bieber, on repeat. Playback starts only after a visitor clicks. */
(function () {
  var btn = document.getElementById('musicBtn');
  if (!btn) return;
  var SONGS = ['v2ttAph6PhM', '_Z5-P9v3F8w'], song = 0;
  var player = null, ready = false, want = false, fade = null, on = false, check = 0, card = null;

  function show(playing) {
    on = playing;
    btn.classList.toggle('playing', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Pause music' : 'Play music');
  }

  // The card stays invisible unless a computer's browser refuses to start the song.
  // Then the visitor can press play in the YouTube player itself. Phones never show
  // it: the music button just turns off, and another tap tries again.
  var handheld = matchMedia('(pointer: coarse), (max-width: 900px)');
  function ask(open) {
    if (!card) return;
    if (handheld.matches) open = false;
    card.classList.toggle('is-open', open);
    card.inert = !open;
  }

  function makeCard() {
    card = document.createElement('div');
    card.className = 'music-card';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', 'Music player');
    card.innerHTML = '<div class="music-card-top"><p>Tap play for music</p><button type="button" aria-label="Close music player">&times;</button></div><div id="ytm"></div>';
    card.querySelector('button').addEventListener('click', function () {
      want = false;
      ask(false);
      try { player.pauseVideo(); } catch (e) {}
      show(false);
      btn.focus();
    });
    document.body.appendChild(card);
    ask(false);
  }

  function makePlayer() {
    if (player) return;
    makeCard();
    player = new YT.Player('ytm', {
      height: '200',
      width: '240',
      videoId: SONGS[0],
      playerVars: { autoplay: want ? 1 : 0, controls: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: function () { ready = true; if (want) { play(); watch(); } },
        onStateChange: function (e) {
          if (e.data === 1) { clearTimeout(check); want = true; show(true); ask(false); }
          else if (e.data === 0) { song = (song + 1) % SONGS.length; player.loadVideoById(SONGS[song]); }
          else if (e.data === 2 && !fade) { show(false); }
        },
        onError: function () {
          if (want && !song) { song = 1; player.loadVideoById(SONGS[1]); return; } // first song unavailable here
          clearTimeout(check); want = false; ask(false); show(false); }
      }
    });
  }

  function ensurePlayer() {
    if (window.YT && window.YT.Player) { makePlayer(); return; }
    var previousReady = window.onYouTubeIframeAPIReady;
    if (document.getElementById('ytapi')) return;
    window.onYouTubeIframeAPIReady = function () {
      if (previousReady) previousReady();
      makePlayer();
    };
    var script = document.createElement('script');
    script.id = 'ytapi';
    script.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(script);
  }

  function play() {
    try {
      if (fade) { clearInterval(fade); fade = null; }
      player.setVolume(60);
      player.unMute();
      player.playVideo();
    } catch (e) {}
  }

  // Did it start? If not, turn the button off and offer the player.
  function watch(again) {
    clearTimeout(check);
    check = setTimeout(function () {
      var state = -1;
      try { state = player.getPlayerState(); } catch (e) {}
      if (!want || state === 1) return;
      if (state === 3 && !again) { watch(true); return; } // still loading on a slow connection
      show(false);
      if (ready) ask(true); else want = false;
    }, again ? 8000 : ready ? 3500 : 9000);
  }

  // Phones only allow sound in the instant of a tap, so have the player ready before the ticket is punched.
  if (document.documentElement.classList.contains('reel-phone')) ensurePlayer();

  addEventListener('jg:music', function () { if (!on) btn.click(); });
  addEventListener('jg:quiet', function () { if (on) btn.click(); });

  btn.addEventListener('click', function () {
    if (!on) {
      want = true;
      show(true);
      ask(false);
      if (ready) play(); else ensurePlayer();
      watch();
      return;
    }

    want = false;
    clearTimeout(check);
    show(false);
    if (!player || !ready) return;
    var volume = 60;
    if (fade) clearInterval(fade);
    fade = setInterval(function () {
      volume -= 7;
      try {
        if (volume > 0) { player.setVolume(volume); return; }
        player.pauseVideo();
        player.setVolume(60);
      } catch (e) {}
      clearInterval(fade);
      fade = null;
    }, 80);
  });
})();

/* My why: the train is counted once as it comes into view. The visitor asks who is missing to finish the count. */
(function () {
  'use strict';
  var box = document.querySelector('[data-count]');
  if (!box) return;
  var riders = [].slice.call(box.querySelectorAll('.wy-rider')), leds = [].slice.call(box.querySelectorAll('.wy-led'));
  var number = box.querySelector('.wy-num'), beam = box.querySelector('.wy-beam'), ask = box.querySelector('.wy-ask'), done = false;
  function still() { return matchMedia('(prefers-reduced-motion: reduce)').matches || /motion/.test(document.documentElement.getAttribute('data-a11y') || ''); }
  function sign(n) {
    number.textContent = n;
    leds.forEach(function (led, i) { led.classList.toggle('is-on', i < n); led.classList.toggle('is-late', i < n && i > 3); });
  }
  function offer(text, on) { ask.textContent = text; ask.setAttribute('aria-disabled', String(!on)); ask.hidden = false; }
  function first() {
    done = false;
    box.classList.remove('is-found', 'is-lit', 'is-waving', 'is-rolling');
    riders.forEach(function (r) { r.classList.remove('is-seen'); });
    sign(0);
    offer('Who is missing?', false);
    var n = 0;
    function see(i) { if (!riders[i].classList.contains('is-hid')) { riders[i].classList.add('is-seen'); sign(++n); } }
    if (still()) { riders.forEach(function (r, i) { see(i); }); return offer('Who is missing?', true); }
    box.classList.add('is-away');
    box.getBoundingClientRect();
    box.classList.add('is-rolling');
    box.classList.remove('is-away');
    setTimeout(function () {
      var begun = 0, next = 0;
      requestAnimationFrame(function step(now) {
        begun = begun || now;
        var t = Math.min(1, (now - begun) / 2600), x = 12 + 336 * t;
        beam.setAttribute('transform', 'translate(' + x + ')');
        beam.style.opacity = t < 1 ? .28 : 0;
        while (next < 6 && x >= 45.5 + next * 53) see(next++);
        if (t < 1) requestAnimationFrame(step); else offer('Who is missing?', true);
      });
    }, 1400);
  }
  function second() {
    done = true;
    box.classList.add('is-lit');
    offer('Count again', false);
    setTimeout(function () {
      box.classList.add('is-found', 'is-waving');
      sign(5);
      setTimeout(function () { sign(6); offer('Count again', true); }, still() ? 0 : 450);
    }, still() ? 0 : 700);
  }
  ask.addEventListener('click', function () { if (ask.getAttribute('aria-disabled') === 'true') return; if (done) first(); else second(); });
  sign(6);
  if (!('IntersectionObserver' in window)) return;
  var watch = new IntersectionObserver(function (seen) {
    if (!seen[0].isIntersecting || document.documentElement.classList.contains('reel-on')) return;
    watch.disconnect();
    first();
  }, {threshold: .6});
  watch.observe(box);
})();
