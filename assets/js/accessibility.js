/* Accessibility panel: toggles persisted to localStorage. */
(function () {

  var KEYS = ['motion', 'plain', 'large', 'contrast', 'font', 'links', 'captions'];
  var root = document.documentElement;
  var togs = document.querySelectorAll('.a11y-tog');

  function load() {
    try { return JSON.parse(localStorage.getItem('jg_a11y') || '{}') || {}; } catch (e) { return {}; }
  }
  function save(state) {
    try { localStorage.setItem('jg_a11y', JSON.stringify(state)); } catch (e) {}
  }
  function apply(state) {
    // The plain version of About sits behind its button, so open it.
    var story = document.querySelector('.story');
    if (story && state.plain) { story.open = true; }
    var on = KEYS.filter(function (k) { return state[k]; });
    if (on.length) { root.setAttribute('data-a11y', on.join(' ')); }
    else { root.removeAttribute('data-a11y'); }
    togs.forEach(function (t) {
      t.setAttribute('aria-pressed', state[t.getAttribute('data-key')] ? 'true' : 'false');
    });
  }

  var state = load();
  apply(state);

  togs.forEach(function (t) {
    t.addEventListener('click', function () {
      var k = t.getAttribute('data-key');
      state[k] = !state[k];
      save(state);
      apply(state);
    });
  });

  document.getElementById('a11yReset').addEventListener('click', function () {
    state = {};
    try { localStorage.removeItem('jg_a11y'); } catch (e) {}
    apply(state);
  });

  // In plain language a stop shows its short version, with the rest one tap away.
  document.querySelectorAll('.plain-more').forEach(function (b) {
    b.addEventListener('click', function () {
      var open = b.closest('article').querySelector('.station-body').classList.toggle('show-all');
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.textContent = open ? 'Hide the full details' : 'Show the full details';
    });
  });

  var fab = document.getElementById('a11yFab');
  var panel = document.getElementById('a11yPanel');
  fab.addEventListener('click', function () {
    var open = panel.classList.toggle('open');
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  function closePanel(refocus) {
    if (!panel.classList.contains('open')) { return; }
    panel.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
    if (refocus) { fab.focus(); }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closePanel(true); } });
  document.addEventListener('click', function (e) { if (!panel.contains(e.target) && !fab.contains(e.target)) { closePanel(false); } });

  var dialog = document.getElementById('privacyDialog');
  document.getElementById('privacyOpen').addEventListener('click', function () { dialog.showModal(); });
  document.getElementById('privacyClose').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (e) {
    var r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { dialog.close(); }
  });
})();
