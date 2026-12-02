const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const url = process.env.STUDIO_URL || pathToFileURL(path.resolve(__dirname, '../frontend/studio/index.html')).href;

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 860 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.setDefaultTimeout(7000);
  try {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    assert.ok(await page.locator('.paperPic img').evaluate(img => img.complete && img.naturalWidth > 0));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'paper');
    for (const mode of ['dusk','dark','paper']) {
      await page.locator('[data-mode="' + mode + '"]').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), mode);
    }
    assert.deepEqual(await page.locator('#stack button').allTextContents(), ['Java 21', 'Spring Boot', 'MongoDB', 'JavaScript']);
    await page.locator('#stack').getByText('MongoDB').click();
    assert.match(await page.locator('#stackNote').innerText(), /Document schemas/);
    await page.locator('#flip').click();
    assert.ok(await page.locator('#backNote').isVisible());
    assert.match(await page.locator('#backNote').innerText(), /permanent home is in Sunel, Rajasthan.*currently live in East Topsia, Kolkata/s);
    await page.locator('#flip').click();
    await page.locator('#queries').getByText('?focus=backend').click();
    await page.locator('#run').click();
    assert.equal(JSON.parse(await page.locator('#json').innerText()).framework,'Spring Boot');
    await page.locator('#copy').click();
    await page.waitForFunction(() => /copied|selected/i.test(document.querySelector('#runStatus').textContent));

    assert.deepEqual(await page.locator('#projectList .title').allTextContents(),
      ['MLB Full-Stack Portfolio & Custom CMS', 'CompliScan Prototype', 'WGS Order Processing']);
    await page.locator('#filters').getByText('Systems & Prototypes').click();
    assert.equal(await page.locator('.project').count(),2);
    await page.locator('#filterText').fill('WGS');
    assert.equal(await page.locator('.project').count(),1);
    await page.locator('.project').click();
    assert.equal(await page.locator('#caseTitle').innerText(), 'WGS Order Processing');
    await page.keyboard.press('Escape');
    await page.locator('#filterText').fill('nothing-matches');
    await page.locator('#resetSearch').click();
    assert.equal(await page.locator('.project').count(),3);
    await page.keyboard.press('Control+k');
    await page.locator('#cmdQuery').fill('theme to dusk');
    await page.keyboard.press('Enter');
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dusk');
    await page.locator('#searchOpen').click();
    await page.locator('#cmdQuery').fill('CompliScan');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('#case[open]').isVisible());
    await page.keyboard.press('Escape');

    await page.locator('#feedbackOpen').click();
    await page.locator('#feedbackForm textarea').fill('A studio test');
    await page.locator('#feedbackForm button[type="submit"]').click();
    assert.match(await page.locator('#feedbackStatus').innerText(), /saved/i);
    assert.match(await page.locator('#mailFeedback').getAttribute('href'), /A%20studio%20test/);
    await page.keyboard.press('Escape');
    await page.locator('#guest [name="name"]').fill('Visitor');
    await page.locator('#guest textarea').fill('  ');
    await page.locator('#guest button').click();
    assert.equal(await page.locator('#notes li').count(),0);
    await page.locator('#guest textarea').fill('Thanks for the case studies.');
    await page.locator('#guest button').click();
    await page.reload();
    assert.equal(await page.locator('#notes li').count(),1);
    assert.match(await page.locator('#notes').innerText(), /Thanks for the case studies/);
    const time = await page.locator('#clock').innerText();
    await page.waitForFunction(old => document.querySelector('#clock').textContent !== old, time);
    assert.deepEqual(errors,[]);
    console.log('Studio interactions passed at ' + width + 'px');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  try { for (const width of [1280, 390, 320]) await check(browser,width); }
  finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode=1; });
