/* Metro map: moves the train, runs the camera, and opens station pop-ups.
   Without JavaScript the section is a plain list of every stop. */
(() => {
  const root = document.getElementById('metro');
  if (!root) return;
  const $ = s => root.querySelector(s);
  const all = s => [...root.querySelectorAll(s)];

  const NAMES = {p:'Plum Line', l:'Lilac Line', k:'Pink Line'};
  const CODE = {p:'PL', l:'LC', k:'PK'};
  const ORDER = ['p','l','k'];
  const DWELL = 4200;
  const CAR = 52, CAR_SCALE = 1.22;

  const scroller = $('.metro-scroll'), map = $('.metro-map'), svg = map.querySelector('svg');
  const train = $('.metro-train'), cars = all('.car'), streak = $('.metro-streak');
  const prev = $('.metro-prev'), next = $('.metro-next'), ride = $('.metro-ride');
  const buttons = all('button.metro-station');
  const viewWidth = svg.viewBox.baseVal.width;

  // Time at the current stop goes up by itself. The first month counts as one, as it does on LinkedIn.
  document.querySelectorAll('[data-since]').forEach(e => {
    const [year, month] = e.dataset.since.split('-').map(Number), now = new Date();
    const total = Math.max(1, (now.getFullYear() - year) * 12 + now.getMonth() + 2 - month);
    const say = (n, word) => n ? n + ' ' + word + (n > 1 ? 's' : '') : '';
    e.textContent = [say(Math.floor(total / 12), 'year'), say(total % 12, 'month')].filter(Boolean).join(', ');
  });

  $('.metro-ui').hidden = false;
  $('.metro-lines').hidden = false;
  const dialog = document.getElementById('stationDialog'), stage = $('.station-stage'), stops = $('.metro-stops');
  const articles = [...stops.children];
  stage.append(...articles);
  // Dots between links are only needed where the links share a row.
  stage.querySelectorAll('.plink').forEach(row => [...row.childNodes].forEach(n => {
    if (n.nodeType !== 3 || !/^\s*·\s*$/.test(n.data)) return;
    const dot = document.createElement('span');
    dot.className = 'plink-dot';
    dot.textContent = n.data;
    n.replaceWith(dot);
  }));
  // Print shows every station as a plain list.
  addEventListener('beforeprint', () => { stops.append(...articles); document.querySelector('.story').open = true; });
  addEventListener('afterprint', () => stage.append(...articles));

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches ||
    (document.documentElement.getAttribute('data-a11y') || '').includes('motion');

  // Each line knows its track and how far along it every station sits.
  const lines = {};
  for (const id of ORDER) {
    const track = document.getElementById('track-' + id);
    const length = track.getTotalLength();
    // Sample the track once; asking the SVG for points on every frame is slow.
    const points = Array.from({length:Math.ceil(length / 2) + 1}, (_, i) => { const p = track.getPointAtLength(Math.min(length, i * 2)); return {x:p.x, y:p.y}; });
    const point = s => {
      const n = Math.max(0, Math.min(length, s)) / 2, i = Math.min(points.length - 2, Math.floor(n)), k = n - i;
      return {x:points[i].x + (points[i + 1].x - points[i].x) * k, y:points[i].y + (points[i + 1].y - points[i].y) * k};
    };
    const stops = buttons.filter(b => b.dataset.lines.includes(id)).map(button => {
      const x = parseFloat(button.style.getPropertyValue('--x')) / 100 * viewWidth;
      let lo = 0, hi = length;               // tracks only ever run left to right
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (track.getPointAtLength(mid).x < x) lo = mid; else hi = mid;
      }
      // The next stop sits past the end of the finished track.
      const end = track.getPointAtLength(length).x;
      return {button, at:x > end ? length + x - end : lo};
    }).sort((a, b) => a.at - b.at);
    lines[id] = {track, length, stops, point};
  }

  // Phones show the same map drawn larger, with a tab for each line above it.
  const phoneQuery = matchMedia('(max-width:760px)'), phone = () => phoneQuery.matches;
  for (const id of ORDER) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.dataset.line = id;
    tab.innerHTML = `<span class="roundel line-${id}" aria-hidden="true">${CODE[id]}</span><span></span>`;
    tab.lastChild.textContent = $(`.metro-lines [data-line=${id}] span + span`).lastChild.textContent.trim();
    tab.addEventListener('click', () => { stopRide(); visit(id, 0); });
    $('.strip-tabs').append(tab);
  }

  let line = 'p', index = lines.p.stops.findIndex(s => s.button.dataset.station === 'hud'), at = lines.p.stops[index].at;
  let frame = 0, timer = 0, riding = false, visible = false;

  // Past either end of the track the train continues in a straight line.
  function place(car, s) {
    const {length, point} = lines[line];
    const on = Math.max(0, Math.min(length, s));
    const p = point(on);
    const a = point(on - 7), b = point(on + 7);  // a wide sample turns the car gently
    const angle = Math.atan2(b.y - a.y, b.x - a.x), extra = s - on;
    car.setAttribute('transform', `translate(${p.x + Math.cos(angle) * extra} ${p.y + Math.sin(angle) * extra}) rotate(${angle * 180 / Math.PI}) scale(${CAR_SCALE})`);
    return p;
  }
  let lights = 0;
  function draw(speed = 0) {
    const {length, stops} = lines[line];
    cars.forEach((car, i) => { if (i !== 1) place(car, at + (i - 1) * CAR); });
    const point = place(cars[1], at);
    const tail = Math.min(190, Math.abs(speed) * 140);
    if (tail < 4) streak.style.visibility = 'hidden';
    else {
      const start = Math.max(0, speed > 0 ? at - tail : at), end = Math.min(length, speed > 0 ? at : at + tail);
      streak.style.visibility = 'visible';
      streak.setAttribute('stroke-dasharray', `0 ${start} ${Math.max(0, end - start)} ${length}`);
    }
    for (const stop of stops) stop.button.classList.toggle('is-passing', speed !== 0 && Math.abs(stop.at - at) < 48);
    // The platform lights flash while a train is coming in, and for a moment after it stops.
    if (speed) { clearTimeout(lights); lights = 0; root.classList.add('is-arriving'); }
    else if (!lights && root.classList.contains('is-arriving')) lights = setTimeout(() => { lights = 0; root.classList.remove('is-arriving'); }, 2800);
    return point;
  }

  /* Camera: scale and slide the map inside its fixed frame to keep a point centred.
     The map is never scrolled by the browser, because phones can ignore or override that. */
  let zoom = 1, moving = false;
  const hint = document.querySelector('.metro-hint');
  const size = {};
  let follow = true;                         // off while a visitor is moving the map themselves
  let camX = 0, camY = 0;                    // how far the map has slid left and up
  const far = () => zoom < .6;
  function zoomed(on) { hint.hidden = on; root.classList.toggle('is-zoomed', on); root.classList.toggle('is-rest', !phone() && zoom < .8); if (root.classList.toggle('is-far', far()) !== wasFar) { wasFar = far(); if (hintText) { hintText(); hug(); } } }
  let wasFar = false, hintText = null;
  function measure() { size.w = map.offsetWidth; size.h = map.offsetHeight; size.cw = scroller.clientWidth; size.ch = scroller.clientHeight; }
  function glide(on) {                       // keep the map on its own layer only while it moves
    if (on) measure();
    moving = on;
    map.style.willChange = on ? 'transform' : '';
    if (!on) put(camX, camY, zoom);
  }
  // Phones can zoom out until the whole map fits across the screen; larger screens show it whole and can go further.
  const whole = () => Math.min(1, scroller.clientWidth / map.offsetWidth), floor = () => phone() ? whole() : Math.min(.6, whole());
  const side = z => Math.max(0, Math.round((scroller.clientWidth - map.offsetWidth * z) / 2));   // centres a map narrower than the screen
  const drop = z => z < 1 ? Math.max(0, (scroller.clientHeight - 14 - map.offsetHeight * z) / 2) : 0;   // keeps a small map centred
  // Where the map rests. Larger screens show all of it with room around it, unless larger or clearer text was chosen.
  const rest = () => phone() || /large|font/.test(document.documentElement.getAttribute('data-a11y') || '') ? 1 : Math.min(2 / 3, whole());
  const MAX = 3.2, near = () => phone() ? 1 : Math.max(rest(), zoom);
  function fitFrame() {
    scroller.style.setProperty('--map-h', map.offsetHeight + 26 + 'px');
    if (!moving) { measure(); put(camX, camY, zoom); }
  }
  function view() {                          // the svg point now at the centre
    const unit = map.offsetWidth / viewWidth * zoom;
    return {x:(camX + scroller.clientWidth / 2 - side(zoom)) / unit, y:zoom < 1 ? svg.viewBox.baseVal.height / 2 : (camY + scroller.clientHeight / 2) / unit, z:zoom};
  }
  // Place the map, never past its own edges. A map that fits is always centred.
  function put(x, y, z) {
    zoom = z;
    camX = Math.max(0, Math.min(size.w * z - size.cw, x));
    camY = z <= 1 ? 0 : Math.max(0, Math.min(size.h * z + 14 - size.ch, y));
    if (!moving) { camX = Math.round(camX); camY = Math.round(camY); }
    const left = side(z) - camX, top = drop(z) - camY;
    map.style.transform = z === 1 ? (left || top ? `translate(${left}px,${top}px)` : '') : `translate(${left}px,${top}px) scale(${z})`;
    zoomed(z > 1);
  }
  function look(x, y, z) {
    const unit = size.w / viewWidth * z;
    put(x * unit - size.cw / 2, y * unit - size.ch / 2, z);
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  let camFrame = 0, coast = 0;
  function zoomTo(x, y, z, time = 500, done) {
    cancelAnimationFrame(camFrame);
    measure();
    if (still()) { look(x, y, z); if (done) done(); return; }
    glide(true);
    const from = view();
    let begun = 0;
    const step = now => {
      begun = begun || now;
      const t = Math.min(1, (now - begun) / time), k = ease(t);
      look(from.x + (x - from.x) * k, from.y + (y - from.y) * k, from.z * Math.pow(z / from.z, k));
      if (t < 1) camFrame = requestAnimationFrame(step); else { glide(false); if (done) done(); }
    };
    camFrame = requestAnimationFrame(step);
  }
  const middle = () => svg.viewBox.baseVal.height / 2;

  // Run the train to a point on its line. close: camera height while travelling.
  function travel(target, {express = false, close = zoom, then, quick = false} = {}) {
    follow = true;
    cancelAnimationFrame(coast);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(camFrame);
    measure();
    const from = at, distance = target - from, start = view();
    const finish = () => { if (then) then(); };
    if (still()) { at = target; const p = draw(); look(p.x, p.y, close); return finish(); }
    glide(true);
    const time = phone() ? (express ? 4600 : Math.max(900, Math.min(2600, 700 + Math.abs(distance) * 2))) : express ? 3400 : Math.abs(distance) < 1 ? 420 : Math.max(700, Math.min(1500, 480 + Math.abs(distance) * 1.6));
    let begun = 0, last = 0;
    const step = now => {
      if (!begun) begun = last = now;
      const t = Math.min(1, (now - begun) / time), was = at;
      at = from + distance * ease(t);
      const p = draw(t < 1 ? (at - was) / Math.max(1, now - last) || (Math.sign(distance) || 1) * .001 : 0);
      const k = Math.min(1, t * 2.2), hold = ease(k);
      if (follow) look(start.x + (p.x - start.x) * hold, start.y + (p.y - start.y) * hold, start.z * Math.pow(close / start.z, ease(t)));
      last = now;
      if (t < 1) frame = requestAnimationFrame(step); else { glide(false); finish(); }
    };
    frame = requestAnimationFrame(step);
  }
  // Console: the same moves as the buttons, typed.
  const log = $('.console-log'), prompt = $('.console input');
  let logged = null;
  function print(text, kind = '') {
    const row = document.createElement('div');
    row.className = kind;
    row.textContent = text;
    log.append(row);
    while (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  const LINE_WORDS = {plum:'p', pl:'p', lilac:'l', lc:'l', pink:'k', pk:'k'};
  function find(word) {
    const w = word.toLowerCase();
    return buttons.find(b => b.dataset.station === w) ||
      (w.length > 1 && buttons.find(b => b.textContent.toLowerCase().includes(w)));
  }
  function run(source) {
    print('>>> ' + source, 'cmd');
    const [, name, raw = ''] = source.trim().match(/^([a-z_]+)\s*(?:\(\s*(.*?)\s*\)|\s+(.*))?$/i) || [];
    const arg = (raw || (source.trim().match(/^[a-z_]+\s+(.*)$/i) || [])[1] || '').replace(/^["']|["']$/g, '');
    const to = (word, options) => {
      const button = word && find(word);
      if (!button) return print(`StationNotFound: "${word}". Try stations()`);
      const l = button.dataset.lines.includes(line) ? line : button.dataset.lines[0];
      go(l, lines[l].stops.findIndex(s => s.button === button), options);
    };
    stopRide();
    switch ((name || '').toLowerCase()) {
      case 'help': return print('open("hud")   ride to a station and open the doors\ngo("unesco")  ride there, doors closed\nride("pink")  board a line at its first stop: plum, lilac or pink\nnext()  prev()  zoom(2)  map()  stations()\npaint()  personalize your train');
      case 'stations': return print(ORDER.map(l => CODE[l] + '  ' + lines[l].stops.map(s => s.button.dataset.station).join(', ')).join('\n'));
      case 'open': return to(arg, {close:near(), then:openDoors});
      case 'go': return to(arg);
      case 'next': return step(1);
      case 'prev': return step(-1);
      case 'paint': return openShop();
      case 'surprise': {
        const others = buttons.filter(b => b !== lines[line].stops[index].button);
        return to(others[Math.floor(Math.random() * others.length)].dataset.station, {close:near(), then:openDoors});
      }
      case 'map': { const p = draw(); return zoomTo(p.x, middle(), rest()); }
      case 'zoom': { const p = draw(), z = parseFloat(arg); return z ? zoomTo(p.x, p.y, clamp(z), 600) : print('zoom(1) to zoom(3.2)'); }
      case 'ride': {
        const l = arg ? LINE_WORDS[arg.toLowerCase()] : line;
        if (!l) return print(`LineNotFound: "${arg}". Try plum, lilac or pink`);
        return go(l, 0, {close:near(), then:openDoors});
      }
      default: return print(`NameError: "${source.trim()}" is not a command. Try help()`);
    }
  }
  // A pick types its own code, one character at a time; the visitor presses Enter.
  const enter = $('.console-enter');
  let typing = 0, picked = false;
  function ready(on) { enter.disabled = !on; enter.classList.toggle('is-ready', on); }
  function type(code, focus) {
    clearTimeout(typing);
    ready(false);
    prompt.value = '';
    const done = () => { if (focus && phone()) { typing = setTimeout(() => $('.console').requestSubmit(), still() ? 0 : 1100); return; } ready(true); if (focus) enter.focus({preventScroll:true}); };
    if (still()) { prompt.value = code; return done(); }
    const key = () => {
      prompt.value = code.slice(0, prompt.value.length + 1);
      if (prompt.value.length < code.length) typing = setTimeout(key, phone() ? 130 + Math.random() * 70 : 80 + Math.random() * 60); else done();
    };
    // On a phone, bring the line being typed into view first.
    if (focus && phone()) { $('.console-enter').scrollIntoView({block:'center', behavior:'smooth'}); typing = setTimeout(key, 550); }
    else typing = setTimeout(key, 120);
  }
  all('.console-picks button').forEach(b => b.addEventListener('click', () => { picked = true; busy = true; type(b.dataset.code, true); }));
  prompt.addEventListener('input', () => { clearTimeout(typing); ready(prompt.value.trim() !== ''); });
  $('.console').addEventListener('submit', e => {
    e.preventDefault();
    const source = prompt.value;
    if (!source.trim()) return;
    prompt.value = '';
    ready(false);
    // Bring the map into view so the train is seen leaving.
    const view = scene(), frameTop = view.getBoundingClientRect().top;
    if (frameTop < 40) view.scrollIntoView({block:'start', behavior:still() ? 'instant' : 'smooth'});
    run(source);
  });

  function label(button, small, big) {
    const a = document.createElement('small'), b = document.createElement('span');
    a.textContent = small + ' ';
    b.textContent = big;
    button.replaceChildren(a, b);
  }
  // A name on two lines leaves its white box too wide, so the box is drawn in to the words.
  function hug() {
    const name = $('.metro-station[aria-current] b'), words = document.createRange();
    name.style.width = '';
    if (far()) return;
    words.selectNodeContents(name);
    const lines = [...words.getClientRects()], scale = name.getBoundingClientRect().width / name.offsetWidth;
    if (new Set(lines.map(r => Math.round(r.top))).size < 2) return;
    const css = getComputedStyle(name), wide = Math.max(...lines.map(r => r.right)) - Math.min(...lines.map(r => r.left));
    name.style.width = Math.ceil(wide / scale + 1 + (css.boxSizing === 'border-box' ? parseFloat(css.paddingLeft) + parseFloat(css.paddingRight) : 0)) + 'px';
  }
  function show() {
    const {stops} = lines[line], current = stops[index].button;
    for (const b of buttons) {
      b.tabIndex = b === current ? 0 : -1;
      if (b === current) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      b.querySelector('b').style.width = '';
    }
    hug();
    for (const article of articles) article.hidden = article.id !== 'stop-' + current.dataset.station;
    dialog.setAttribute('aria-label', current.querySelector('b').textContent + ' station');
    dialog.dataset.line = line;
    root.querySelector('.map-now b').textContent = current.querySelector('b').textContent;
    const rows = stops.slice(index, index + 3).map((s, i) => {
      const row = document.createElement('tr');
      for (const text of [CODE[line], s.button.querySelector('b').textContent, s.button.dataset.year, i ? String(i) : 'BRD']) {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.append(cell);
      }
      return row;
    });
    $('.board tbody').replaceChildren(...rows);
    for (const b of all('.metro-lines button, .strip-tabs button')) b.setAttribute('aria-pressed', String(b.dataset.line === line));
    train.setAttribute('class', 'metro-train line-' + line);
    streak.setAttribute('class', 'metro-streak line-' + line);
    streak.setAttribute('d', lines[line].track.getAttribute('d'));
    if (current !== logged) { print(`train.arrive("${current.dataset.station}")  # ${NAMES[line]}`); logged = current; }
    const onward = index < stops.length - 1 ? 'Next stop' : 'Change to ' + NAMES[following()];
    for (const b of [prev, $('.dlg-prev')]) b.disabled = index === 0;
    next.textContent = onward;
    const name = i => stops[i].button.querySelector('b').textContent;
    label($('.dlg-prev'), 'Previous', index ? name(index - 1) : 'Start of line');
    label($('.dlg-next'), index < stops.length - 1 ? 'Next' : 'Change to', index < stops.length - 1 ? name(index + 1) : NAMES[following()]);
    label($('.dlg-close'), 'Close', 'doors');
  }
  const following = () => ORDER[(ORDER.indexOf(line) + 1) % ORDER.length];

  let busy = false;                          // a visitor is using the map or console, so nothing opens by itself
  let moved = false;                         // a visitor has already sent the train somewhere
  function go(toLine, toIndex, options) {
    moved = true;
    if (toLine !== line) {
      // Change trains here if this station serves the new line; otherwise the
      // new train pulls in from the nearer end of its line.
      const here = lines[line].stops[index].button;
      const {stops, length} = lines[toLine];
      for (const b of buttons) b.classList.remove('is-passing');
      const shared = stops.find(s => s.button === here);
      const target = stops[toIndex].at;
      line = toLine;
      at = shared ? shared.at : target < length / 2 ? -260 : length + 260;
    }
    index = toIndex;
    show();
    travel(lines[line].stops[index].at, options);
  }

  // Where to stop when showing the map: at its title when both fit on the screen, otherwise at the map itself.
  const scene = () => {
    const title = $('.vault'), bar = phone() ? 0 : document.querySelector('header').offsetHeight;
    const fits = scroller.getBoundingClientRect().bottom - title.getBoundingClientRect().top <= innerHeight - bar + 12;
    return fits ? title : phone() ? $('.strip') : $('.metro-frame');
  };
  // Shortcuts below the map bring it into view, then send the train.
  const goTo = button => {
    scene().scrollIntoView({block:'start', behavior:still() ? 'instant' : 'smooth'});
    button.click();
  };

  // Five stops to start with get a star on the map.
  ['hud', 'osep', 'keynote', 'projects', 'library'].forEach(id => {
    const button = buttons.find(s => s.dataset.station === id);
    button.classList.add('is-express');
    const box = svg.viewBox.baseVal, [x, y] = ['--x', '--y'].map(v => parseFloat(button.style.getPropertyValue(v)) / 100);
    const dot = all('.metro-dot').filter(d => Math.abs(d.cx.baseVal.value - x * box.width) < 6 && Math.abs(d.cy.baseVal.value - y * box.height) < 24).sort((a, c) => a.r.baseVal.value - c.r.baseVal.value)[0];
    const cx = dot.cx.baseVal.value, cy = dot.cy.baseVal.value;
    dot.setAttribute('r', 14.5);
    dot.classList.add('is-express');
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    star.setAttribute('class', 'metro-star');
    star.setAttribute('d', 'M' + Array.from({length:10}, (_, i) => { const r = i % 2 ? 4.5 : 10.4, a = Math.PI * i / 5; return (cx + r * Math.sin(a)).toFixed(1) + ' ' + (cy - r * Math.cos(a)).toFixed(1); }).join('L') + 'Z');
    dot.after(star);
  });

  // The same stops as a list, grouped the way the map is.
  for (const id of ORDER) {
    const column = document.createElement('div'), title = document.createElement('h3');
    column.style.setProperty('--line', `var(--${id})`);
    title.innerHTML = `<span class="roundel line-${id}" aria-hidden="true">${CODE[id]}</span><span></span>`;
    title.lastChild.textContent = $(`.metro-lines [data-line=${id}] span + span`).lastChild.textContent.trim();
    column.append(title);
    let group = '', list;
    buttons.filter(b => b.dataset.lines[0] === id).forEach(button => {
      if (button.dataset.group !== group) {
        group = button.dataset.group;
        const name = document.createElement('h4');
        name.textContent = group;
        list = document.createElement('ul');
        column.append(name, list);
      }
      const item = document.createElement('li'), open = document.createElement('button');
      open.type = 'button';
      const name = document.createElement('b'), when = document.createElement('span');
      name.textContent = button.querySelector('b').textContent;
      const note = button.querySelector('small').textContent;
      when.textContent = /\d{4}/.test(note) ? [button.dataset.role, note].filter(Boolean).join(', ') : '';
      open.append(name, when);
      open.addEventListener('click', () => goTo(button));
      item.append(open);
      list.append(item);
    });
    $('.stop-lines').append(column);
  }

  // Initials saved by an earlier version of the ticket are no longer used.
  try { localStorage.removeItem('jg_initials'); } catch (e) { /* storage is off */ }

  // Stops a visitor has opened are punched on the map, like the ticket.
  const visited = new Set(), count = document.createElement('p'), total = buttons.filter(b => b.dataset.station !== 'next').length;
  count.className = 'metro-count';
  $('.metro-hint').after(count);
  function punch() {
    const button = lines[line].stops[index].button, [x, y] = ['--x', '--y'].map(v => parseFloat(button.style.getPropertyValue(v)) / 100);
    if (button.dataset.station === 'next' || visited.has(button)) return;
    visited.add(button);
    button.setAttribute('aria-description', 'Visited');
    const box = svg.viewBox.baseVal;
    const near = all('.metro-dot').filter(d => Math.abs(d.cx.baseVal.value - x * box.width) < 6 && Math.abs(d.cy.baseVal.value - y * box.height) < 24);
    if (near.length) near.sort((a, b) => a.r.baseVal.value - b.r.baseVal.value)[0].classList.add('is-punched');
    count.textContent = visited.size === total ? `All ${total} stops visited` : `${visited.size} of ${total} stops visited`;
  }

  // The phone's Back button closes an open stop instead of leaving the site.
  let openedAt = 0;
  function holdBack() {
    openedAt = scrollY;
    if (location.hash.startsWith('#stop-') || (history.state && history.state.doors)) return;
    if (history.state && history.state.used) history.replaceState({doors:1}, ''); else history.pushState({doors:1}, '');
  }
  addEventListener('popstate', () => {
    if (!dialog.open || /^#(stop|cite)-/.test(location.hash) || (history.state && history.state.doors)) return;
    const top = document.querySelector('#shotDialog[open], #vidDialog[open]');
    if (top) { top.close(); history.pushState({doors:1}, ''); } else dialog.close();
    // Going back can move the page to an earlier link, so put it where it was.
    const stay = () => scrollTo({top:openedAt, behavior:'instant'});
    stay(); requestAnimationFrame(stay); setTimeout(stay, 60);
  });

  // Every stop starts at its sign. Turning scrolling off for a moment stops a flick that is still gliding on a phone.
  let startAt = 0;                                     // or at the part a link names
  function toTop() {
    startAt = 0;
    stage.style.overflow = 'hidden';
    stage.scrollTop = 0;
    void stage.offsetHeight;
    // Two frames, so the glide has really ended before the stop can scroll again.
    requestAnimationFrame(() => requestAnimationFrame(() => { stage.scrollTop = startAt; stage.style.overflow = ''; }));
  }

  let opening = 0;
  function openDoors() {
    if (dialog.open) return;
    clearTimeout(opening);
    if (!shop) punch();
    holdBack();
    dialog.classList.remove('is-opening');
    dialog.showModal();
    toTop();                                           // only works once the stop is showing
    stage.focus({preventScroll:true});
    if (still()) return;
    dialog.classList.add('is-opening');
    opening = setTimeout(() => dialog.classList.remove('is-opening'), 1100);
  }
  // The paint shop opens in the same window as a stop, but it is not a stop on any line.
  let shop = false;
  function openShop() {
    stopRide();
    busy = shop = true;
    dialog.classList.add('is-shop');
    for (const article of articles) article.hidden = article.id !== 'stop-design';
    dialog.setAttribute('aria-label', 'Personalize your train');
    label($('.dlg-close'), 'Back to', 'the map');
    if (dialog.open) toTop(); else openDoors();
  }
  $('.paint-open').addEventListener('click', openShop);
  function closeShop() { shop = false; dialog.classList.remove('is-shop'); show(); }
  // Ride in, zoom to the platform, open the doors.
  const visit = (toLine, toIndex) => go(toLine, toIndex, {close:near(), then:openDoors, quick:true});
  function step(by) {
    stopRide();
    const inside = dialog.open, options = {close:inside ? near() : zoom};
    if (by < 0) { if (index > 0) go(line, index - 1, options); }
    else if (index < lines[line].stops.length - 1) go(line, index + 1, options);
    else go(following(), 0, options);
    if (inside) { punch(); toTop(); stage.focus({preventScroll:true}); }
  }
  // A tap on the map around the stop closes it. The stop's own border does not count.
  const outside = (x, y) => { const r = dialog.getBoundingClientRect(); return x < r.left || x > r.right || y < r.top || y > r.bottom; };
  let pressed = false;
  dialog.addEventListener('pointerdown', e => { pressed = e.target === dialog && outside(e.clientX, e.clientY); });
  dialog.addEventListener('click', e => { if (pressed && e.target === dialog && outside(e.clientX, e.clientY)) dialog.close(); });
  // While a stop is still gliding from a flick, a phone uses the next tap only to stop it, so the buttons
  // answer to the finger itself. The click that may follow is dropped, or it would land on the map behind.
  let finger = null, answered = null;
  dialog.addEventListener('touchstart', e => {
    const t = e.touches[0], button = e.target.closest('.station-nav button:not(:disabled)');
    finger = e.touches.length === 1 && (button || (e.target === dialog && outside(t.clientX, t.clientY))) ? {button, x:t.clientX, y:t.clientY, time:e.timeStamp} : null;
  }, {passive:true});
  dialog.addEventListener('touchcancel', () => { finger = null; });
  dialog.addEventListener('touchend', e => {
    const t = e.changedTouches[0], f = finger;
    finger = null;
    if (!f || Math.hypot(t.clientX - f.x, t.clientY - f.y) > 12 || e.timeStamp - f.time > 700) return;
    if (e.cancelable) e.preventDefault();
    if (f.button) f.button.click(); else dialog.close();
    answered = {x:t.clientX, y:t.clientY, time:e.timeStamp};
  });
  addEventListener('click', e => {
    if (!e.isTrusted || !answered || e.timeStamp - answered.time > 500 || Math.hypot(e.clientX - answered.x, e.clientY - answered.y) > 24) return;
    answered = null;
    e.preventDefault(); e.stopPropagation();
  }, true);
  // A stop short enough to fit has nothing to scroll, so a swipe on it must not move the page behind.
  if ('ResizeObserver' in window) {
    const fit = new ResizeObserver(() => { if (dialog.open) stage.classList.toggle('is-short', stage.scrollHeight <= stage.clientHeight + 1); });
    [stage, ...articles].forEach(part => fit.observe(part));
  }
  dialog.addEventListener('close', () => {
    clearTimeout(opening);
    dialog.classList.remove('is-opening');
    if (history.state && history.state.doors) history.replaceState({used:1}, '');
    // A closed stop leaves the address too, so the next one can use the Back button.
    else if (/^#stop-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    if (shop) { closeShop(); return $('.paint-open').focus({preventScroll:true}); }
    lines[line].stops[index].button.focus({preventScroll:true});
    const p = draw();
    zoomTo(p.x, middle(), rest(), 700);
  });
  $('.dlg-close').addEventListener('click', () => dialog.close());
  $('.dlg-prev').addEventListener('click', () => step(-1));
  $('.dlg-next').addEventListener('click', () => step(1));

  function stopRide(settle) {
    if (riding && settle) { const p = draw(); zoomTo(p.x, middle(), rest(), 700); }
    riding = false;
    clearTimeout(timer);
    ride.textContent = 'Ride this line';
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (still()) return stopRide(true);
      if (visible && !document.hidden) go(line, index + 1, {close:near()});
      if (index >= lines[line].stops.length - 1) timer = setTimeout(() => stopRide(true), DWELL); else schedule();
    }, DWELL);
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    stopRide();
    const to = button.dataset.lines.includes(line) ? line : button.dataset.lines[0];
    if (dragged) return;
    // On the whole map the stops are too small to pick apart, so a tap comes closer first.
    if (phone() && far() && !document.documentElement.classList.contains('uses-keys')) return;
    visit(to, lines[to].stops.findIndex(s => s.button === button));
  }));
  map.addEventListener('keydown', e => {
    const last = lines[line].stops.length - 1;
    const to = {ArrowRight:Math.min(last, index + 1), ArrowLeft:Math.max(0, index - 1), Home:0, End:last}[e.key];
    let toLine = line, toIndex = to;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const rows = ['l','p','k'];            // top to bottom on the map
      toLine = rows[rows.indexOf(line) + (e.key === 'ArrowDown' ? 1 : -1)];
      if (!toLine) return e.preventDefault();
      const x = b => parseFloat(b.style.getPropertyValue('--x'));
      const here = x(lines[line].stops[index].button);
      const gaps = lines[toLine].stops.map(s => Math.abs(x(s.button) - here));
      toIndex = gaps.indexOf(Math.min(...gaps));
    }
    if (toIndex === undefined) return;
    e.preventDefault();
    stopRide();
    go(toLine, toIndex);
    lines[line].stops[index].button.focus({preventScroll:true});
  });
  all('.metro-lines button').forEach(b => b.addEventListener('click', () => { stopRide(); visit(b.dataset.line, 0); }));
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  $('.metro-open').addEventListener('click', () => { stopRide(); visit(line, index); });
  ride.addEventListener('click', () => {
    if (riding) return stopRide(true);
    if (index === lines[line].stops.length - 1) go(line, 0, {close:near()}); else go(line, index + 1, {close:near()});
    startRide();
  });
  function startRide() {
    riding = true;
    ride.textContent = 'Stop the train';
    schedule();
  }

  // Zoom: buttons, ctrl or pinch on a trackpad, two fingers, and drag to pan.
  const clamp = z => Math.max(floor(), Math.min(MAX, z));
  const snap = z => Math.abs(z - 1) < .08 ? 1 : z;     // the buttons stop at the normal size on the way past
  document.querySelectorAll('.map-save a').forEach(a => a.addEventListener('click', () => { busy = true; }));
  all('[data-zoom]').forEach(b => b.addEventListener('pointerdown', () => { busy = true; }));
  all('[data-zoom]').forEach(b => b.addEventListener('click', () => {
    busy = true;
    if (dragged) return;                       // a hold already did the zooming
    stopRide();
    const v = view(), z = {in:phone() && far() ? 1 : snap(clamp(zoom * 1.5)), out:snap(clamp(zoom / 1.5)), all:phone() ? whole() : Math.min(rest(), whole())}[b.dataset.zoom];
    const p = b.dataset.zoom === 'in' && zoom <= 1 ? draw() : v;
    follow = true;
    zoomTo(p.x, p.y, z, 350);
  }));
  function zoomAt(clientX, clientY, z) {
    glide(false); cancelAnimationFrame(camFrame); cancelAnimationFrame(frame); at = lines[line].stops[index].at; draw();
    const box = scroller.getBoundingClientRect(), px = clientX - box.left, py = clientY - box.top;
    measure();
    const mx = (camX + px - side(zoom)) / zoom, my = (camY + py - drop(zoom)) / zoom, to = clamp(z);
    put(mx * to + side(to) - px, my * to - py, to);
  }
  scroller.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) {
      // Sideways always slides the map; up and down only while it is zoomed in and has further to go.
      const across = Math.abs(e.deltaX) > Math.abs(e.deltaY), was = [camX, camY];
      if (!across && zoom <= 1) return;
      halt(); measure();
      follow = false;
      put(camX + (across ? e.deltaX : 0), camY + (across ? 0 : e.deltaY), zoom);
      if (across || was[1] !== camY) e.preventDefault();
      return;
    }
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, zoom * Math.exp(-e.deltaY * .01));
  }, {passive:false});
  let pinch = null;
  scroller.addEventListener('click', e => {
    if (dragged || !phone() || !far() || document.documentElement.classList.contains('uses-keys')) return;
    busy = true;
    stopRide();
    measure();
    const unit = size.w / viewWidth * zoom, box = scroller.getBoundingClientRect();
    follow = true;
    cancelAnimationFrame(frame); at = lines[line].stops[index].at; draw();
    zoomTo((camX + e.clientX - box.left - side(zoom)) / unit, middle(), 1, 450);
  });
  // Once a finger has been held down it drags the map, like the mouse does.
  scroller.addEventListener('touchmove', e => { if (drag && drag.held && e.touches.length === 1 && e.cancelable) e.preventDefault(); }, {passive:false});
  const spread = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  scroller.addEventListener('touchstart', e => { if (e.touches.length === 2) { halt(); drag = null; dragged = true; busy = true; stopRide(); pinch = {d:spread(e.touches), z:zoom}; } }, {passive:true});
  scroller.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const [a, b] = e.touches;
    zoomAt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, pinch.z * spread(e.touches) / pinch.d);
  }, {passive:false});
  scroller.addEventListener('touchend', e => { if (!pinch) return; pinch = null; if (!e.touches.length) setTimeout(() => { dragged = false; }); });
  scroller.addEventListener('touchcancel', () => { pinch = null; });
  scroller.addEventListener('gesturestart', e => e.preventDefault());        // Safari would zoom the whole page
  scroller.addEventListener('scroll', () => { scroller.scrollLeft = scroller.scrollTop = 0; });
  // A keyboard visitor always sees the stop they are on.
  map.addEventListener('focusin', e => {
    if (moving || !document.documentElement.classList.contains('uses-keys')) return;
    const b = e.target.getBoundingClientRect(), box = scroller.getBoundingClientRect();
    if (b.left < box.left || b.right > box.right) { measure(); put(camX + b.left + b.width / 2 - box.left - box.width / 2, camY, zoom); }
  });
  // Hold on the map to zoom in on that spot, drag to move. Hold + or - to keep zooming.
  let drag = null, dragged = false, holdTimer = 0, holdFrame = 0;
  function halt() { clearTimeout(holdTimer); cancelAnimationFrame(coast); if (holdFrame) { cancelAnimationFrame(holdFrame); holdFrame = 0; glide(false); } }
  function holdZoom(px, py, way) {
    stopRide();
    cancelAnimationFrame(frame); cancelAnimationFrame(camFrame);
    at = lines[line].stops[index].at;
    draw();
    glide(true);
    const top = 14, from = map.offsetWidth / viewWidth * zoom;
    const ax = (camX + px - side(zoom)) / from, ay = (camY + py - top - drop(zoom)) / from;
    let last = 0, speed = 0;
    const step = now => {
      const dt = last ? Math.min(40, now - last) : 0;
      last = now;
      speed = Math.min(1, speed + dt / 260);           // ease into the zoom
      const z = clamp(zoom * Math.exp(way * dt * .0011 * speed)), unit = size.w / viewWidth * z;
      look(ax + (size.cw / 2 - px) / unit, ay + (top - py + size.ch / 2) / unit, z);
      if (dt && z === clamp(way > 0 ? 99 : 0)) { holdFrame = 0; glide(false); return; }  // fully zoomed: redraw the text sharply
      holdFrame = requestAnimationFrame(step);
    };
    holdFrame = requestAnimationFrame(step);
  }
  scroller.addEventListener('pointerdown', e => {
    halt();
    dragged = false;
    if (e.pointerType === 'mouse') follow = false;     // a finger may only be scrolling the page past the map
    if (e.button !== 0 || !e.isPrimary) return;
    const mouse = e.pointerType === 'mouse', box = scroller.getBoundingClientRect();
    drag = {x:e.clientX, y:e.clientY, mouse, vx:0, vy:0, px:e.clientX, py:e.clientY, time:e.timeStamp};
    holdTimer = setTimeout(() => { if (!drag) return; dragged = busy = true; drag.held = true; holdZoom(e.clientX - box.left, e.clientY - box.top, 1); }, mouse ? 260 : 340);   // a slow tap still opens the stop
  });
  scroller.addEventListener('dragstart', e => e.preventDefault());
  scroller.addEventListener('contextmenu', e => { if (drag && !drag.mouse) e.preventDefault(); });
  // Slide the map under a finger or the mouse. What the map cannot use scrolls the page instead.
  function slide(dx, dy, touch) {
    const was = camY;
    put(camX - dx, camY - dy, zoom);
    const left = -dy - (camY - was);
    if (touch && Math.abs(left) > .5) scrollBy({top:left, behavior:'instant'});
  }
  addEventListener('pointermove', e => {
    if (!drag || pinch || !e.isPrimary) return;
    if (!drag.moving) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      // A resting finger is never quite still, so it may wander a little before the hold ends.
      if (Math.hypot(dx, dy) < (drag.mouse ? 6 : drag.held ? 16 : 10)) return;
      halt();
      if (!drag.mouse && !drag.held && zoom <= 1 && dy > dx) { drag = null; return; }      // scrolling the page past the map
      if (drag.held || drag.mouse) { cancelAnimationFrame(camFrame); glide(false); }
      else { cancelAnimationFrame(camFrame); if (camFrame) glide(false); }
      measure();
      follow = false;
      busy = true;
      Object.assign(drag, {moving:true, px:e.clientX, py:e.clientY});
      dragged = true;
      scroller.classList.add('is-dragging');
      return;
    }
    const dt = Math.max(1, e.timeStamp - drag.time), dx = e.clientX - drag.px, dy = e.clientY - drag.py;
    drag.vx = drag.vx * .6 + dx / dt * .4;
    drag.vy = drag.vy * .6 + dy / dt * .4;
    Object.assign(drag, {px:e.clientX, py:e.clientY, time:e.timeStamp});
    slide(dx, zoom > 1 || drag.held ? dy : 0, !drag.mouse && zoom > 1);
  });
  function release(e) {
    if (!e.isPrimary) return;
    halt();
    const d = drag;
    drag = null;
    scroller.classList.remove('is-dragging');
    if (!pinch) setTimeout(() => { dragged = false; });            // the click that follows still sees it
    if (!d || !d.moving || still() || e.timeStamp - d.time > 80) return;
    let {vx, vy} = d, last = 0;
    if (zoom <= 1) vy = 0;
    const slow = d.mouse ? 220 : 325;
    const step = now => {
      const dt = last ? Math.min(40, now - last) : 16;
      last = now;
      slide(vx * dt, vy * dt, !d.mouse);
      vx *= Math.exp(-dt / slow); vy *= Math.exp(-dt / slow);
      if (Math.hypot(vx, vy) > .03) coast = requestAnimationFrame(step);
    };
    coast = requestAnimationFrame(step);
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  all('[data-zoom=in], [data-zoom=out]').forEach(b => {
    b.addEventListener('pointerdown', e => {
      halt();
      dragged = false;
      if (e.button) return;
      holdTimer = setTimeout(() => {
        dragged = true;
        const p = draw(), unit = map.offsetWidth / viewWidth * zoom, train = zoom === 1 && b.dataset.zoom === 'in';
        holdZoom(train ? p.x * unit - camX + side(zoom) : scroller.clientWidth / 2, train ? p.y * unit + 14 : scroller.clientHeight / 2, b.dataset.zoom === 'in' ? 1 : -1);
      }, 260);
    });
    b.addEventListener('pointerleave', halt);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });

  // Links straight to a station, including addresses from the earlier layout.
  const MOVED = {work:'hud', 'featured-work':'hud', projects:'osep', education:'education', skills:'skills', publications:'library', honors:'awards', speaking:'keynote'};
  function route() {
    const hash = location.hash.slice(1);
    const id = hash.startsWith('stop-') ? hash.slice(5) : hash.startsWith('cite-') ? 'library' : MOVED[hash];
    const button = buttons.find(b => b.dataset.station === id);
    if (id === 'design') {
      if (!dialog.open) root.querySelector('.metro-frame').scrollIntoView({block:'center', behavior:'instant'});
      return openShop();
    }
    if (!button) return;
    if (shop) closeShop();
    document.documentElement.classList.remove('show-intro');
    stopRide();
    const to = button.dataset.lines[0], i = lines[to].stops.findIndex(s => s.button === button);
    if (dialog.open || hash.startsWith('cite-')) {
      line = to; index = i; at = lines[to].stops[i].at; show(); draw(); if (dialog.open) { punch(); toTop(); } else openDoors();
      return;
    }
    root.querySelector('.metro-frame').scrollIntoView({block:'center', behavior:'instant'});
    visit(to, i);
  }
  addEventListener('hashchange', route);
  // Featured projects open where they are, without the ride, at the part they name.
  document.querySelectorAll('.feature a[href^="#stop-"]').forEach(a => a.addEventListener('click', e => {
    const button = buttons.find(b => '#stop-' + b.dataset.station === a.hash);
    if (!button || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation();
    stopRide();
    line = button.dataset.lines[0]; index = lines[line].stops.findIndex(s => s.button === button); at = lines[line].stops[index].at;
    show(); draw(); openDoors();
    const part = a.dataset.part && [...stage.querySelectorAll('.stop-group')].find(g => g.querySelector('h3').textContent === a.dataset.part && g.getClientRects().length);
    if (part) { part.open = true; stage.scrollTop += part.getBoundingClientRect().top - stage.getBoundingClientRect().top - 12; startAt = stage.scrollTop; }
  }));
  // Choosing the same link twice still opens the station.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    if (dialog.open && !/^#(stop|cite)-/.test(a.hash)) dialog.close();
    if (a.hash === location.hash) setTimeout(route);
  });

  // Outlines show for keyboard visitors only.
  addEventListener('keydown', () => document.documentElement.classList.add('uses-keys'), true);
  addEventListener('pointerdown', () => document.documentElement.classList.remove('uses-keys'), true);

  function toMap(smooth) {
    const place = scene();
    place.scrollIntoView({block:'start', behavior:smooth && !still() ? 'smooth' : 'instant'});
    let touched = false;
    addEventListener('touchstart', () => { touched = true; }, {once:true, passive:true});
    setTimeout(() => { if (!touched && Math.abs(place.getBoundingClientRect().top - parseFloat(getComputedStyle(place).scrollMarginTop)) > 12) place.scrollIntoView({block:'start', behavior:'instant'}); }, 1100);
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href="#metro"]');
    if (!a) return;
    e.preventDefault();
    history.pushState(null, '', '#metro');
    setTimeout(() => toMap(true));                     // after the menu has closed
  });
  if (location.hash === '#metro') addEventListener('load', () => toMap(false));

  // Personalize your train. The choices are kept in this browser only.
  const STOCK = {coat:'white', color:'', pattern:'stripe'}, KEEP = 'metro-train';
  const SHAPES = {
    hearts: x => `M ${x} 9.6 C ${x - 7} 5.4 ${x - 3.6} .2 ${x} 3.2 C ${x + 3.6} .2 ${x + 7} 5.4 ${x} 9.6 Z`,
    stars: x => 'M' + Array.from({length:10}, (_, i) => { const r = i % 2 ? 2 : 4.7, a = Math.PI * i / 5; return (x + r * Math.sin(a)).toFixed(2) + ' ' + (5.4 - r * Math.cos(a)).toFixed(2); }).join('L') + 'Z',
    dots: x => `M${x - 3.6} 5.4a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0-7.2 0Z`
  };
  const model = $('.paint svg'), options = all('[data-set]');
  const choices = key => options.filter(b => b.dataset.set === key).map(b => b.dataset.to);
  let mine = {...STOCK};
  try {
    const kept = JSON.parse(localStorage.getItem(KEEP)) || {};
    for (const key in STOCK) if (choices(key).includes(kept[key])) mine[key] = kept[key];
  } catch (e) { /* storage is off */ }
  [train, model].forEach(t => t.querySelectorAll('.stripe').forEach(stripe => {
    const charm = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    charm.setAttribute('class', 'charm');
    stripe.after(charm);
  }));
  function dress() {
    for (const t of [train, model]) {
      t.dataset.coat = mine.coat;
      t.dataset.pattern = mine.pattern;
      if (mine.color) t.style.setProperty('--train-paint', mine.color); else t.style.removeProperty('--train-paint');
      const shape = SHAPES[mine.pattern];
      t.querySelectorAll('.charm').forEach(c => c.setAttribute('d', shape ? [-12, 0, 12].map(shape).join('') : ''));
    }
    // The fun projects train further down the page wears the same paint.
    const fun = document.getElementById('fun');
    if (fun) {
      fun.dataset.coat = mine.coat;
      fun.dataset.pattern = mine.pattern;
      if (mine.color) fun.style.setProperty('--train-paint', mine.color); else fun.style.removeProperty('--train-paint');
    }
    options.forEach(b => b.setAttribute('aria-pressed', String(mine[b.dataset.set] === b.dataset.to)));
    try { localStorage.setItem(KEEP, JSON.stringify(mine)); } catch (e) { /* storage is off */ }
  }
  options.forEach(b => b.addEventListener('click', () => { mine[b.dataset.set] = b.dataset.to; dress(); }));
  $('.paint-reset').addEventListener('click', () => { mine = {...STOCK}; dress(); });
  $('.paint-lucky').addEventListener('click', () => {
    const before = JSON.stringify(mine);
    do for (const key in STOCK) { const c = choices(key); mine[key] = c[Math.floor(Math.random() * c.length)]; } while (JSON.stringify(mine) === before);
    dress();
  });
  // Close the doors and ride the length of the line in the new colors.
  $('.paint-ride').addEventListener('click', () => {
    dialog.close();
    scene().scrollIntoView({block:'start', behavior:still() ? 'instant' : 'smooth'});
    setTimeout(() => { if (!dialog.open && !moving) go(line, index > lines[line].stops.length / 2 ? 0 : lines[line].stops.length - 1); }, still() ? 0 : 800);
  });
  dress();

  const mapHint = hint.textContent;
  function wording() {
    hint.textContent = !phone() ? mapHint : far() ? 'Tap the map to come closer.' : 'Swipe to move, hold to zoom. Tap a stop to open it.';
    $('[data-zoom=all]').textContent = 'Whole map';
  }
  wording();
  hintText = wording;
  phoneQuery.addEventListener('change', wording);
  fitFrame();
  measure();
  let wasPhone = phone();
  let frameWidth = scroller.clientWidth;
  // Turning a phone or resizing the window keeps the train in view.
  new ResizeObserver(() => {
    fitFrame();
    if (scroller.clientWidth === frameWidth) return;
    frameWidth = scroller.clientWidth;
    measure();
    if (wasPhone !== phone()) {   // a phone turned on its side, or back: start again at the size that suits the screen
      wasPhone = phone();
      cancelAnimationFrame(camFrame);
      glide(false);
      const p = draw(), z = rest();
      look(p.x, z === 1 ? 0 : p.y, z);
      return;
    }
    if (!moving) { const p = draw(); look(p.x, zoom === 1 ? 0 : p.y, phone() && zoom < 1 ? whole() : clamp(zoom)); }
  }).observe(scroller);
  // An accessibility setting can resize the map or turn motion off.
  new MutationObserver(() => {
    if (still()) stopRide();
    if (moving) return;
    zoomed(false);
    zoom = 1;
    fitFrame();
    measure();
    look(draw().x, 0, 1);
  }).observe(document.documentElement, {attributes:true, attributeFilter:['data-a11y']});
  show();
  look(draw().x, 0, 1);
  route();

  // The first command types itself when the console comes into view.
  if ('IntersectionObserver' in window) {
    const hello = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      hello.disconnect();
      if (!picked && !phone() && !prompt.value && document.activeElement !== prompt) type('ride("pink")', false);
    }, {threshold:.6});
    hello.observe($('.console'));
    // Enter works from anywhere while a typed command is waiting on screen.
    addEventListener('keydown', e => {
      const box = $('.console').getBoundingClientRect();
      if (e.key === 'Enter' && document.activeElement === document.body && !enter.disabled && !dialog.open && box.top < innerHeight && box.bottom > 0) enter.click();
    });
  }

  if ('IntersectionObserver' in window) {
    let arrived = false;
    // The opening express run: end to end on the Plum Line, once. It starts from the whole map.
    if (!still() || !phone()) { measure(); look(viewWidth / 2, middle(), phone() ? whole() : rest()); }
    new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      if (!visible || arrived || !entries.some(e => e.intersectionRatio >= .5) || document.documentElement.classList.contains('show-intro')) return;
      arrived = true;
      if (dialog.open || location.hash.startsWith('#stop-') || moved) return;
      // The doors open at HUD once, if the map is still on screen when the train pulls in.
      const arrive = () => setTimeout(() => {
        const box = scroller.getBoundingClientRect(), seen = Math.min(innerHeight, box.bottom) - Math.max(0, box.top);
        if (!moved && !busy && follow && !drag && !document.querySelector('dialog[open], .a11y-panel.open') && seen > box.height * .5) openDoors();
      }, 350);
      if (still()) return arrive();
      const target = lines.p.stops[index].at;
      at = -260;
      draw();
      // Hold on the whole map for a moment, then follow the train in.
      setTimeout(() => {
        if (moved || dialog.open) return;
        if (busy) { at = target; draw(); return; }       // someone is already using the map: no opening ride
        travel(target, {express:true, close:rest(), then:arrive});
      }, 900);
    }, {threshold:[0, .5, .75]}).observe(scroller);
  } else visible = true;
})();
