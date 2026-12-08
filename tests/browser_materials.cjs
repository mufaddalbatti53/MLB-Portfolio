const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');

const site = process.env.PORTFOLIO_TEST_URL || 'http://127.0.0.1:5500/';
const fixture = process.env.PORTFOLIO_TEST_DATA && JSON.parse(fs.readFileSync(process.env.PORTFOLIO_TEST_DATA));
const backgrounds = {paper:'#FAF6EC', dusk:'#1A1613', dark:'#1D3A2E'};
const selectors = [
  'body > header', 'nav a', '.themes', '.connect', 'main section:not([hidden])',
  'main h1', 'main h2', 'main h3', '.intro', '.summary', '.actions', '.polaroid', '#backNote',
  '.margin-note', '.inspector', '#json', '.experience-card', '.internship-product', '.internship-reflection',
  '.filters', '.project', '.project-preview', '.project .title', '#expertise dl > div',
  '.learning-note', '.learning-photo', '.contact-form', '.field-error', 'footer',
  'dialog[open]', 'dialog[open] input', 'dialog[open] button', '#feed-status'
].join(',');

async function measure(page, state) {
  let baseline;
  for (const [mode, background] of Object.entries(backgrounds)) {
    await page.evaluate(mode => window.MLBTheme.apply(mode),mode);
    await page.evaluate(() => document.fonts.ready);
    const data = await page.evaluate(selector => {
      const bounds = [...document.querySelectorAll(selector)].filter(node=>node.getClientRects().length).map(node => {
        const r=node.getBoundingClientRect();
        return [node.id || node.className || node.tagName,r.x+scrollX,r.y+scrollY,r.width,r.height];
      });
      const style = getComputedStyle(document.documentElement);
      return { bounds, background:style.getPropertyValue('--bg').trim(), themeColor:document.querySelector('meta[name="theme-color"]').content,
        overflow:document.documentElement.scrollWidth-innerWidth };
    },selectors);
    const sheet = {paper:'light',dusk:'dark',dark:'green'}[mode];
    if (await page.locator('link[href$="portfolio-'+sheet+'.css"]').count()) assert.equal(data.background,background);
    assert.equal(data.themeColor,data.background);
    assert.ok(data.overflow <= 0, state+' overflow');
    if (baseline) {
      assert.equal(data.bounds.length,baseline.length);
      data.bounds.forEach((row,i) => assert.deepEqual(row,baseline[i],mode+' '+state+' '+row[0]));
    }
    baseline = data.bounds;
  }
}

async function verify(browser,width) {
  const context = await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',colorScheme:'dark'});
  try {
    await context.addInitScript(()=>localStorage.setItem('mlb-analytics-consent','rejected'));
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    if (fixture) await page.route('**/api/v1/**',route=>{
      const key = new URL(route.request().url()).pathname.split('/').pop();
      return route.fulfill({json:fixture[key] || []});
    });
    let release;
    const gate = new Promise(resolve=>{ release=resolve; });
    const hold = async route=>{ await gate; return route.fallback(); };
    await page.route('**/api/v1/projects?*',hold);
    await page.goto(site,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.MLBTheme && document.querySelector('#json')?.textContent);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dusk');
    await page.locator('.internship-product').first().waitFor();
    await page.locator('#feed-status').waitFor();
    await measure(page,'loading');
    release();
    await page.locator('.project').first().waitFor();
    await page.unroute('**/api/v1/projects?*',hold);
    const initialCount = await page.locator('.project').count();
    assert.equal(await page.locator('.find').isVisible(),initialCount>=8);
    assert.deepEqual(await page.locator('.summary mark').allTextContents(),['full-stack apps','real clients']);
    const noteRoles = await page.locator('.internship-product').evaluateAll(nodes=>nodes.map(n=>[...n.querySelectorAll('.tag')].map(t=>t.textContent)));
    assert.deepEqual(noteRoles,[[],['HTML','CSS','JavaScript'],['MongoDB','Express','React','Node.js']]);
    assert.ok(await page.locator('#copy').isDisabled());
    await page.locator('#run').press('Enter');
    const json = await page.locator('#json').textContent();
    JSON.parse(json);
    await measure(page,'portrait');
    await page.locator('#flip').click();
    assert.ok(await page.locator('#backNote').isVisible());
    await measure(page,'flip back');
    await page.keyboard.press('Control+k');
    await page.locator('#palette[open]').waitFor();
    await measure(page,'command palette');
    await page.keyboard.press('Escape');
    await page.locator('#feedbackOpen').click();
    await page.locator('#site-feedback[open]').waitFor();
    await measure(page,'feedback');
    await page.keyboard.press('Escape');
    await page.locator('#contact-form [type=submit]').click();
    await page.locator('#privacyAccepted-error').waitFor();
    assert.ok(await page.locator('#name-error').innerText());
    await measure(page,'form errors');
    assert.equal(await page.locator('#json').textContent(),json);
    const positions = await page.locator('.project .title').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));
    assert.equal(new Set(positions).size,1);
    const [first, second] = await page.locator('#college h2,.learning-note').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));
    assert.equal(first,second);
    const tech = page.getByText('Filter by tech',{exact:true});
    await tech.press('Enter');
    await page.locator('.tech-options button').first().press('Enter');
    await page.locator('#filters').getByText('All',{exact:true}).click();
    const records = Array.from({length:8},(_,i)=>({slug:'fixture-'+i,title:'Fixture '+i,technologies:[],featured:false}));
    await page.route('**/api/v1/projects?*',route=>route.fulfill({json:records}));
    await page.evaluate(()=>window.dispatchEvent(new Event('portfolio-refresh')));
    await page.locator('#filterText').fill('Fixture 7');
    assert.equal(await page.locator('.project').count(),1);
    await page.locator('#filterText').fill('unmatched');
    await page.locator('#resetSearch').click();
    assert.equal(await page.locator('.project').count(),8);
    console.log(width+'px: equal geometry in all three themes across six states, filters and alignment passed.');
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome'});
  try { for (const width of [360,768,1440]) await verify(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
