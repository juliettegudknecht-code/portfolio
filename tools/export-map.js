// Redraws the downloadable map (PDF and PNG) from the live page. Run it after changing any stop:
//   python3 -m http.server 8000   (in another terminal)
//   node tools/export-map.js http://localhost:8000/
// Needs Node with Playwright.
const {chromium} = require('playwright');
const path = require('path');
const out = path.join(__dirname, '..', 'assets', 'Juliette-Gudknecht-Career-Map');
const url = process.argv[2] || 'http://localhost:8000/';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport:{width:1600, height:900}, deviceScaleFactor:2, reducedMotion:'reduce'});
  await page.goto(url);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    document.documentElement.classList.remove('show-intro');
    const map = document.querySelector('.metro-map'), title = document.querySelector('#metroTitle').textContent;
    const lines = [...document.querySelectorAll('.pylon .metro-lines button')].map(b => b.innerHTML).join('</span><span class="k">');
    const key = document.querySelector('.dot-key').outerHTML;
    map.removeAttribute('style');
    // On paper: no paint shop at the end of the Lilac Line, and no "search".
    const at = id => { const b = map.querySelector(`[data-station=${id}]`); return {b, x:parseFloat(b.style.getPropertyValue('--x')) * 15}; };
    const shop = at('design'), last = at('skills').x;
    map.querySelectorAll('circle').forEach(c => { if (Math.abs(c.getAttribute('cx') - shop.x) < 2 && Math.abs(c.getAttribute('cy') - 129) < 2) c.remove(); });
    shop.b.remove();
    map.querySelectorAll('path.line-l').forEach(t => t.setAttribute('d', t.getAttribute('d').replace(/H1140$/, 'H' + last)));
    at('library').b.querySelector('small').textContent = '16 works';
    document.body.innerHTML = '<main><section class="metro" id="poster"><header><h1></h1><p>Juliette Gudknecht, Federal Data Scientist</p></header><div class="metro-frame"></div><footer><div class="pylon"><div class="ks"><span class="k">' + lines + '</span></div>' + key + '</div><a href="https://juliettegud.com/">juliettegud.com</a></footer></section></main>';
    document.querySelector('#poster h1').textContent = title;
    document.querySelector('#poster .metro-frame').append(map);
    const css = document.createElement('style');
    css.textContent = `@page { size:1600px 900px; margin:0; } html, html body { margin:0; padding:0; background:#1c0d1b !important; overflow:hidden; }
      body::before, body::after { display:none !important; }
      #poster { position:relative; width:1600px; height:904px; padding:0 !important; margin:0; background:#1c0d1b; color:#fff; overflow:hidden; }
      #poster header { display:block; position:static; padding:46px 70px 34px; background:#4b2148; border:0; border-bottom:10px solid #f06fae; box-shadow:0 7px 0 #b99be8; }
      #poster h1 { margin:0; max-width:none; color:#fff; font:400 45px/1.1 var(--wide); } #poster header p { margin:12px 0 0; color:#ffc9e1; font:600 23px/1.3 var(--hv); }
      #poster .metro-frame { position:absolute; left:50px; top:246px; width:1500px; height:480px; background:none; overflow:visible; border:0; }
      #poster .metro-map { width:1500px !important; margin:0; transform:none !important; } #poster .metro-station { font-size:17px !important; width:104px; } #poster [data-station=projects] { width:84px; } #poster .metro-station small { font-size:14.5px; }
      #poster footer { position:absolute; left:70px; right:70px; bottom:38px; display:flex; align-items:flex-end; justify-content:space-between; margin:0; padding:0; background:none; border:0; }
      #poster .pylon { position:static; margin:0; padding:0; background:none; border:0; box-shadow:none; max-width:none; width:auto; } #poster .pylon::before, #poster .pylon::after { display:none; }
      #poster .ks { display:flex; gap:34px; } #poster .k { display:flex; align-items:center; gap:10px; color:#fff; font:400 19px/1.3 var(--hv); }
      #poster .dot-key { margin:14px 0 0; font-size:18px; } #poster footer > a { color:#ffc9e1; font:400 27px/1.2 var(--wide); text-decoration:none; }
      #poster .hit { position:absolute; z-index:9; }`;
    document.head.append(css);
    // Each stop in the PDF links to its page on the site.
    const base = map.getBoundingClientRect();
    for (const b of [...map.querySelectorAll('[data-station]')]) {
      const r = b.getBoundingClientRect(), a = document.createElement('a');
      a.className = 'hit'; a.href = 'https://juliettegud.com/#stop-' + b.dataset.station; a.setAttribute('aria-label', b.textContent.trim());
      a.style.cssText = `left:${r.left - base.left}px;top:${r.top - base.top}px;width:${r.width}px;height:${r.height}px`;
      map.append(a);
    }
    document.title = 'Juliette Gudknecht: ' + title;
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({path:out + '.png'});
  await page.emulateMedia({media:'screen'});
  await page.pdf({path:out + '.pdf', width:'1600px', height:'900px', printBackground:true, tagged:true});
  await browser.close();
})();
