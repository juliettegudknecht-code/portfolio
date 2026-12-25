(() => {
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const mobile = matchMedia('(max-width: 1199px)');
  const controls = [$('#musicBtn'), $('#a11yFab')];
  function dock() {
    if (mobile.matches) {
      $('.header-right').before(...controls);
      $('footer .footer-inner').append($('#toTop'));
    } else {
      document.body.append(...controls, $('#toTop'));
    }
  }
  dock();
  mobile.addEventListener('change', dock);

  const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'');
  const inputs = [$('#query'), $('#topic'), $('#kind')];
  const records = all('.library .pub').map(article => {
    const title = article.querySelector('.pub-title');
    const authors = article.querySelector('.authors').textContent;
    const url = title.href || location.origin + location.pathname + '#' + article.id;
    const citation = title.textContent + ' — ' + authors + '. ' + url;
    const copy = article.querySelector('button');
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(citation);
        copy.textContent = 'Copied!';
        setTimeout(() => copy.textContent='Copy citation',1800);
      } catch { window.prompt('Copy this citation', citation); }
    });
    return {article,text:normalize(citation+' '+article.dataset.topic+' '+article.dataset.kind)};
  });
  function filter() {
    const [q,topic,kind] = inputs.map(el=>el.value);
    const words = normalize(q).trim().split(/\s+/);
    let count=0;
    for (const {article,text} of records) {
      article.hidden = !!((topic && article.dataset.topic!==topic) || (kind && article.dataset.kind!==kind) || !words.every(w=>text.includes(w)));
      if (!article.hidden) count++;
    }
    $('#matches').textContent = count ? count+' of '+records.length+' works' : 'No matches. Try another search.';
  }
  function clear() { inputs.forEach(el=>el.value=''); filter(); }
  inputs.forEach(el=>el.addEventListener('input',filter));
  $('#clearSearch').onclick=()=>{clear();inputs[0].focus()};
  $('.library-tools').hidden=false;
  filter();
  function deepLink() {
    const entry = document.getElementById(location.hash.slice(1));
    if (entry?.matches('.library .pub')) {
      if (entry.hidden) clear();
      entry.scrollIntoView({block:'start'});
    }
  }
  window.addEventListener('hashchange',deepLink);
  window.addEventListener('load',deepLink);
})();
