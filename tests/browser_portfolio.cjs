const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');

const origin = 'https://portfolio.test';
const root = path.resolve(__dirname, '../frontend');
const receipt = 'b6f87567-73c3-48ba-b112-7344b949ea37';
const project = {
  slug: 'portfolio', title: 'Portfolio', summary: 'I built my own editor.',
  problemStatement: 'I wanted to publish my work.', architectureOverview: 'I wrote a web API.',
  architectureFlow: ['Browser', 'API', 'Database'], technologies: ['Java']
};
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2' };

async function checkLayout(browser, width, reducedMotion) {
  const context = await browser.newContext({
    viewport: { width, height: 850 }, reducedMotion,
    permissions: ['clipboard-read', 'clipboard-write']
  });
  let loggedIn = false;
  const errors = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/v1/')) {
      const endpoint = url.pathname.slice('/api/v1'.length);
      const replies = {
        '/profile': {}, '/projects': [project], '/projects/portfolio': project,
        '/experiences': [], '/blog': [], '/contact': { referenceId: receipt },
        '/auth/me': {}, '/auth/login': { token: 'local-browser-test-session-token' },
        '/admin/dashboard': { totalProjects: 1 }, '/admin/projects': { content: [], totalPages: 0 }
      };
      const status = endpoint === '/auth/me' && !loggedIn ? 401 : (endpoint in replies ? 200 : 404);
      if (endpoint === '/auth/login') loggedIn = true;
      return route.fulfill({ status, json: replies[endpoint] || {} });
    }
    const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root + path.sep)) return route.abort();
    let body = await fs.readFile(file);
    if (url.pathname === '/404.html') {
      body = Buffer.from(body.toString().replace('href="https://mufaddalbatti53.github.io/MLB-Portfolio/"', 'href="' + origin + '/"'));
    }
    return route.fulfill({ body, contentType: mime[path.extname(file)] || 'application/octet-stream' });
  });
  await context.addInitScript(() => localStorage.setItem('mlb-analytics-consent', 'rejected'));
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror', error => errors.push(error.message));
  const open = async (url, animated) => {
    await page.goto(origin + '/' + url);
    const node = page.locator(animated).first();
    await node.waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const animation = await node.evaluate(el => getComputedStyle(el).animationName);
    assert.equal(animation, reducedMotion === 'reduce' ? 'none' : 'portfolio-rise', url);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), url + ' overflow');
  };

  try {
    await open('', '.hero__copy h1');
    const actualFonts = await page.evaluate(() => Array.from(document.fonts)
      .filter(face => face.status === 'loaded').map(face => face.family.replace(/['"]/g, '')));
    for (const family of ['Anton', 'Bebas Neue', 'Staatliches', 'Playfair', 'Lato']) {
      assert.ok(actualFonts.includes(family), family + ' failed to load');
    }
    if (width === 1280) assert.ok(actualFonts.includes('Oswald'), 'desktop navigation font failed to load');
    assert.equal(await page.locator('#about-title').innerText(), 'About me');
    if (width < 600) {
      const primary = await page.locator('.hero__actions a').first().boundingBox();
      const portrait = await page.locator('.hero-portrait').boundingBox();
      assert.ok(primary.y + primary.height < Math.min(portrait.y, 700), 'mobile project link above fold');
    }
    await page.locator('.case-study-trigger').first().click();
    await page.locator('#project-case-study[open]').waitFor();
    assert.match(await page.locator('#case-study-content').innerText(), /Approach/);
    await page.keyboard.press('Escape');
    if (width < 600) {
      await page.locator('#nav-toggle').click();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#nav-toggle').getAttribute('aria-expanded'), 'false');
    }

    for (const name of ['privacy', 'terms']) {
      await open(name + '.html', '.legal-hero h1');
      const link = page.locator('.legal-toc ol a').nth(3);
      const destination = await link.getAttribute('href');
      await link.click();
      await page.waitForFunction(hash => document.querySelector('.legal-toc a[aria-current="location"]')?.hash === hash, destination);
    }

    await open('404.html', '.status-panel h1');
    await page.locator('.status-panel [data-open-search]').click();
    await page.locator('#site-search[open]').waitFor();
    await page.keyboard.press('Escape');
    await open('thank-you.html', '.status-panel h1');
    assert.equal(await page.locator('#receipt-reference').isVisible(), false);
    await open('thank-you.html?reference=' + receipt, '.status-panel h1');
    await page.locator('#copy-reference').click();
    await page.waitForFunction(() => document.querySelector('#copy-status').textContent === 'Reference copied.');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), receipt);

    await open('admin.html', '.admin-login');
    await page.getByLabel('Username').fill('portfolio-test');
    await page.getByLabel('Password').fill('local-ui-fixture');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.locator('.admin-stats').waitFor();
    await page.locator('[data-tab="projects"]').click();
    await page.getByRole('button', { name: 'Add project' }).click();
    await page.locator('#admin-editor-panel:not([hidden])').waitFor();
    assert.match(await page.locator('#admin-editor-help').innerText(), /public case study/);
    assert.deepEqual(errors, []);
    console.log('PASS: six pages, ' + width + 'px, ' + reducedMotion);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  try {
    for (const width of [1280, 390]) {
      for (const motion of ['no-preference', 'reduce']) await checkLayout(browser, width, motion);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
