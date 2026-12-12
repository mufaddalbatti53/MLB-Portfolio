const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
const {checkInteriorThemes} = require('./interior_themes.cjs');

const origin = 'https://portfolio.test';
const root = path.resolve(__dirname, '../frontend');
const receipt = 'b6f87567-73c3-48ba-b112-7344b949ea37';
const project = {
  id: 'p1', featured: true, published: true, sortOrder: 10,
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
  let homepage = {revision:0,content:{fields:{},skills:[],stack:[]}};
  async function openAdminTab(page,tab) {
    const menu=page.getByRole('button',{name:'Menu',exact:true});
    if(await menu.isVisible()) {
      await menu.click();
      await page.locator('#workspace-drawer[open]').waitFor();
    }
    await page.locator('[data-tab="'+tab+'"]').click();
  }
  let loggedIn = false;
  let published = true;
  let profile = {fullName:'Mufaddal Battiwala', brand:'MLB.', education:[],
    phone:'+91 907933526', githubUrl:'https://github.com/mufaddalbatti53',
    linkedinUrl:'https://www.linkedin.com/in/mufaddal-tech/', instagramHandle:'mlb1606',
    websiteUrl:'https://mufaddalbatti53.github.io/MLB-Portfolio/'};
  const messages = [], feedback = [], sendKeys = [];
  const errors = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/v1/')) {
      const endpoint = url.pathname.slice('/api/v1'.length);
      const method = route.request().method();
      if (endpoint === '/admin/projects/p1' && method === 'PATCH') {
        published = route.request().postDataJSON().published;
        return route.fulfill({json:{}});
      }
      if (endpoint === '/contact' && method === 'POST') messages.push({...route.request().postDataJSON(),id:'m1',replies:[]});
      if (endpoint.startsWith('/admin/messages/m1/replies/') && method === 'PUT') {
        const key = endpoint.split('/').pop();
        const {text} = route.request().postDataJSON();
        sendKeys.push(key);
        if (sendKeys.length === 1) return route.fulfill({status:502,json:{detail:'Please retry this reply.'}});
        const reply = {key,text,createdAt:new Date().toISOString(),acceptedAt:new Date().toISOString()};
        messages[0].replies.push(reply);
        return route.fulfill({json:reply});
      }
      if (endpoint === '/feedback' && method === 'POST') feedback.push(route.request().postDataJSON());
      if (endpoint === '/admin/profile' && method === 'PUT') profile = route.request().postDataJSON();
      if (endpoint === '/admin/homepage' && method === 'PUT') {
        homepage={revision:homepage.revision+1,content:route.request().postDataJSON().content};
        profile.homepage=homepage.content;
      }
      const replies = {
        '/admin/homepage':homepage,
        '/profile': profile, '/admin/profile': profile, '/projects': published ? [project] : [], '/projects/portfolio': project,
        '/experiences': [], '/blog': [], '/contact': { referenceId: receipt },
        '/auth/me': {}, '/auth/login': { token: 'local-browser-test-session-token' },
        '/admin/dashboard': { totalProjects: 1 }, '/admin/projects': { content: [{...project, published}], totalPages: 1 },
        '/feedback': {}, '/admin/messages': {content:messages, totalPages:1}, '/admin/feedback': {content:feedback, totalPages:1}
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
  const checkThemes = async () => {
    if (width === 390 && reducedMotion === 'reduce') await checkInteriorThemes(page);
  };
  const open = async (url, animated) => {
    await page.goto(origin + '/' + url);
    const node = page.locator(animated).first();
    await node.waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const animation = await node.evaluate(el => getComputedStyle(el).animationName);
    assert.equal(animation, reducedMotion === 'reduce' ? 'none' : 'portfolio-rise', url);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), url + ' overflow');
    await checkThemes();
  };

  try {
    await page.goto(origin + '/');
    await page.locator('.project').waitFor();
    assert.ok(await page.locator('.paperPic img').evaluate(img => img.complete && img.naturalWidth > 0));
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'paper');
    for (const mode of ['dusk','dark','paper']) {
      await page.locator('[data-mode="' + mode + '"]').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), mode);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    await page.evaluate(() => document.fonts.ready);
    const inkShifts = await page.evaluate(async () => {
      const paint = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      await paint();
      const scores = [];
      const observer = new PerformanceObserver(list => scores.push(...list.getEntries().map(entry => entry.value)));
      observer.observe({type:'layout-shift'});
      for (const mode of ['dusk','dark','paper']) {
        window.MLBTheme.apply(mode);
        await paint();
      }
      scores.push(...observer.takeRecords().map(entry => entry.value));
      observer.disconnect();
      return scores;
    });
    assert.deepEqual(inkShifts,[],'theme switch moved the handwritten note');
    const navigation = page.locator('nav[aria-label="Portfolio"] a');
    const names = ['About','Internship','Projects','Skills','College','Say hi'];
    assert.deepEqual(await navigation.allTextContents(), names);
    const internshipLink = navigation.getByText('Internship',{exact:true});
    await internshipLink.click();
    await page.waitForFunction(()=>document.querySelector('nav [aria-current="location"]')?.hash==='#experience');
    await page.locator('#expertise').evaluate(section=>section.scrollIntoView({behavior:'instant'}));
    await page.waitForFunction(()=>document.querySelector('nav [aria-current="location"]')?.hash==='#expertise');
    assert.ok(await internshipLink.evaluate(link=>link.matches(':hover')), 'pointer remains on the clicked link');
    assert.ok(await navigation.evaluateAll(links=>{
      const nav=links[0].closest('nav');
      const ink=getComputedStyle(nav).color;
      const marker=getComputedStyle(nav,'::after').backgroundColor;
      return ink!==marker && links.every(link=>{
        const style=getComputedStyle(link);
        return style.textDecorationLine==='none' && style.color===(link.hasAttribute('aria-current')?marker:ink);
      });
    }), 'only the current section is accented and the moving marker is the only underline');
    const anchors = await navigation.evaluateAll(links => links.map(link => link.hash));
    for (const anchor of [...anchors, ...anchors.slice(0,-1).reverse()]) {
      await page.locator(anchor).evaluate(section => section.scrollIntoView({behavior:'instant', block:'start'}));
      await page.waitForFunction(hash => {
        const nav = document.querySelector('nav[aria-label="Portfolio"]');
        const active = nav.querySelector('[aria-current="location"]');
        if (active?.hash !== hash) return false;
        const marker = getComputedStyle(nav,'::after');
        const offset = new DOMMatrixReadOnly(marker.transform);
        const box = active.getBoundingClientRect(), parent = nav.getBoundingClientRect();
        return Math.abs(parent.left + offset.m41 - box.left) < 1 &&
          Math.abs(parent.top + offset.m42 - box.bottom) < 1 &&
          Math.abs(parseFloat(marker.width) - box.width) < 1;
      },anchor);
    }
    for (const y of [1100,600]) {
      await page.evaluate(top => window.scrollTo({top,behavior:'instant'}),y);
      assert.ok(await page.evaluate(()=>Math.abs(document.querySelector('body > header').getBoundingClientRect().top)<1 && scrollY>0));
    }
    for (const [name,id] of [['Internship','experience'],['Skills','expertise']]) {
      await navigation.getByText(name,{exact:true}).click();
      await page.waitForFunction(id=>{
        const gap=document.getElementById(id).getBoundingClientRect().top-document.querySelector('body > header').getBoundingClientRect().bottom;
        return gap>=0 && gap<=14 && document.querySelector('nav a[aria-current="location"]')?.hash==='#'+id;
      },id);
    }
    await page.locator('.skip').focus();
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#about');
    for (const name of names) {
      const link = navigation.getByText(name, {exact:true});
      await link.click();
      const hash = await link.getAttribute('href');
      assert.equal(new URL(page.url()).hash, hash);
      assert.equal(await page.locator(hash).count(), 1);
      await page.keyboard.press('Control+k');
      await page.locator('#commands').getByText('Go to '+name, {exact:true}).click();
      assert.equal(new URL(page.url()).hash, hash);
    }
    await page.waitForFunction(() => document.querySelector('nav [aria-current="location"]')?.hash === '#contact');
    for (const target of await page.locator('a[href^="#"]').evaluateAll(nodes=>nodes.map(n=>n.hash))) {
      assert.equal(await page.locator(target).count(), 1, target);
    }
    assert.deepEqual(await page.locator('#stack button').allTextContents(), ['Java 21','Spring Boot','MongoDB','React','Node.js','JavaScript']);
    await page.locator('#stack').getByText('MongoDB').click();
    assert.match(await page.locator('#stackNote').innerText(), /MongoDB stores/);
    await page.locator('#flip').click();
    assert.match(await page.locator('#backNote').innerText(), /Sunel, Rajasthan.*East Topsia, Kolkata/s);
    await page.locator('#queries').getByText('?focus=backend').click();
    await page.locator('#run').click();
    assert.equal(JSON.parse(await page.locator('#json').innerText()).framework, 'Spring Boot');
    assert.equal(await page.locator('#runStatus').textContent(), 'Run 1 complete');
    await page.locator('#run').press('Enter');
    assert.equal(await page.locator('#runStatus').textContent(), 'Run 2 complete');
    await page.locator('#queries').getByText('?focus=now').click();
    assert.ok(await page.locator('#copy').isDisabled());
    assert.equal(await page.locator('#queryPath').textContent(), '/mufaddal?focus=now');
    await page.locator('#run').click();
    await page.locator('#copy').click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied.replace(/\r\n/g,'\n'), await page.locator('#json').textContent());
    const learning = JSON.parse(await page.locator('#json').innerText()).currentlyLearning;
    assert.equal(learning.language, 'Java');
    const learningNote = await page.locator('#college .learning-note').innerText();
    assert.ok(learningNote.includes(learning.course) && learningNote.includes(learning.provider));
    await page.locator('#filters').getByText('Featured').click();
    assert.equal(await page.locator('#filterText').isVisible(), false);
    await page.getByText('Filter by tech', {exact:true}).press('Enter');
    await page.locator('#filters').getByRole('button', {name:'Java', exact:true}).click();
    await page.locator('.project').click();
    assert.match(await page.locator('#case-study-content').innerText(), /Approach/);
    assert.match(page.url(), /#project-portfolio$/);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await page.locator('#cmdQuery').fill('theme to dark');
    await page.keyboard.press('Enter');
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dusk');
    assert.equal(await page.locator('#contact form').count(), 1);
    if (width === 390) {
      await page.setViewportSize({width:320,height:850});
      await page.locator('.social [data-profile-website]').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'full contact links fit at 320px');
      await page.setViewportSize({width,height:850});
    }
    assert.equal(await page.locator('[name=keepCopy]').isChecked(), false);
    const savedKey = 'mlb-studio-guestbook';
    const prior = {name:'Earlier visitor', note:'A browser-only note', at:1700000000000};
    await page.evaluate(([key, entry]) => localStorage.setItem(key, JSON.stringify([entry])), [savedKey, prior]);
    await page.reload();
    await page.locator('.guestbook summary').click();
    assert.match(await page.locator('#notes').innerText(), /A browser-only note/);
    await page.locator('#feedbackOpen').click();
    await page.locator('#feedback-form [value="4"]').check();
    await page.locator('#feedback-form textarea').fill('Feedback from test visitor');
    await page.locator('#feedback-form [type=submit]').click();
    await page.getByText('Thank you. Your feedback was received.').waitFor();
    await page.keyboard.press('Escape');
    const contact = page.locator('#contact-form');
    await contact.locator('[type=submit]').click();
    assert.equal(await contact.locator('[name=name]').getAttribute('aria-invalid'), 'true');
    const testSubject = width > 600 ? 'Work enquiry' : '';
    for (const [name, value] of Object.entries({name:'Test visitor', email:'visitor+portfolio@example.test',subject:testSubject,message:'Test contact message'})) {
      await contact.locator('[name=' + name + ']').fill(value);
    }
    await contact.locator('[name=privacyAccepted]').check();
    const keepCopy = reducedMotion === 'reduce';
    if (keepCopy) await contact.locator('[name=keepCopy]').check();
    await page.route('**/api/v1/contact', route => route.fulfill({status:429,json:{}}), {times:1});
    await contact.locator('[type=submit]').click();
    await page.locator('#form-status').getByText(/Too many messages/).waitFor();
    assert.equal(await contact.locator('[name=message]').inputValue(), 'Test contact message');
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), savedKey), [prior]);
    await contact.locator('[type=submit]').click();
    await page.waitForURL('**/thank-you.html?reference=*');
    assert.equal(messages.length, 1);
    assert.equal(messages[0].subject, testSubject || 'Guestbook note');
    assert.equal('keepCopy' in messages[0], false);
    const copies = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), savedKey);
    assert.equal(copies.length, keepCopy ? 2 : 1);
    assert.deepEqual(copies.at(-1), prior);
    if (keepCopy) {
      assert.deepEqual(Object.keys(copies[0]).sort(), ['at','name','note']);
      assert.equal(copies[0].note, messages[0].message);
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
    await page.getByRole('button',{name:'Show',exact:true}).click();
    assert.equal(await page.locator('#admin-pass').getAttribute('type'),'text');
    await page.getByRole('button',{name:'Hide',exact:true}).click();
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.locator('.admin-stats').waitFor();
    await checkThemes();
    await page.keyboard.press('Control+k');
    await page.getByLabel('Search workspace').fill('inbox');
    await page.getByLabel('Search workspace').press('Enter');
    await page.locator('#admin-section-title').getByText('My inbox',{exact:true}).waitFor();
    await openAdminTab(page,'dashboard');
    await page.getByRole('button',{name:'Edit homepage'}).click();
    const homeForm=page.locator('.desk-homepage');
    await homeForm.getByLabel('Availability').fill('Available for internships');
    await homeForm.getByText('Technology stack',{exact:true}).click();
    await homeForm.getByRole('button',{name:'Add entry'}).last().click();
    const entry=homeForm.locator('details[open] .desk-entry').last();
    await entry.getByLabel('Title',{exact:true}).fill('Design');
    await entry.getByLabel('Description',{exact:true}).fill('Prototyping an interface.');
    await homeForm.getByRole('button',{name:'Publish homepage'}).click();
    await homeForm.getByText('Homepage published.').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'admin fits the viewport');
    await openAdminTab(page,'projects');
    await page.getByLabel('Search this page').fill('nonexistent');
    assert.equal(await page.locator('.admin-card:visible').count(),0);
    await page.getByLabel('Search this page').fill('');
    const visitor = await context.newPage();
    await visitor.goto(origin + '/');
    await visitor.locator('.project').waitFor();
    await visitor.locator('.available').getByText('Available for internships').waitFor();
    await visitor.getByRole('button',{name:'Design',exact:true}).click();
    await visitor.locator('#stackNote').getByText('Prototyping an interface.').waitFor();
    await page.bringToFront();
    await page.getByRole('button', {name:'Unpublish',exact:true}).click();
    await visitor.bringToFront();
    await visitor.getByText('My project shelf is empty for now. Check back soon.').waitFor();
    await page.bringToFront();
    await page.getByRole('button', {name:'Publish',exact:true}).click();
    await visitor.bringToFront();
    await visitor.locator('.project').waitFor();
    await page.bringToFront();
    await openAdminTab(page,'profile');
    await page.locator('[name="fullName"]').fill('Portfolio Editor');
    await page.locator('[name="publicEmail"]').fill('editor@example.test');
    await page.locator('[name="location"]').fill('Kolkata');
    await page.getByRole('button', {name:'Add education'}).click();
    await page.locator('[data-education="qualification"]').fill('Computer Science');
    await page.getByRole('button', {name:'Save my profile'}).click();
    await page.getByText('My profile is saved.', {exact:true}).waitFor();
    await visitor.bringToFront();
    await visitor.locator('#owner-name').getByText('Portfolio Editor').waitFor();
    await visitor.locator('#education-list').getByText('Computer Science').waitFor();
    await visitor.close();
    for (const [tab, text] of [['messages',testSubject || 'Guestbook note'],['feedback','Feedback from test visitor']]) {
      await openAdminTab(page,tab);
      await page.locator('.admin-card').getByText(text, {exact:true}).waitFor();
      if (tab === 'messages') {
        const reply = page.locator('.admin-card details').filter({has:page.getByText('Reply by email',{exact:true})});
        await reply.locator('summary').press('Enter');
        const recipient = messages[0].email;
        const subject = 'Re: ' + messages[0].subject;
        const draft = 'Thanks for your question about my work.';
        const editor = reply.getByRole('textbox', {name:'My reply'});
        const send = reply.getByRole('button', {name:'Send reply'});
        await editor.fill(draft);
        await send.click();
        await send.waitFor({state:'visible'});
        await page.waitForFunction(()=>!document.querySelector('.inbox-reply button').disabled);
        assert.equal(await editor.inputValue(), draft);
        await send.click();
        await reply.getByText('Reply accepted by Resend.').waitFor();
        assert.equal(await editor.inputValue(), '');
        assert.equal(sendKeys.length, 2);
        assert.equal(sendKeys[0], sendKeys[1]);
        await reply.getByText(draft,{exact:true}).waitFor();
        const gmail = new URL(await reply.getByRole('link',{name:'Compose in Gmail'}).getAttribute('href'));
        assert.equal(gmail.origin,'https://mail.google.com');
        assert.equal(gmail.searchParams.get('to'),recipient);
        assert.equal(gmail.searchParams.get('su'),subject);
        const app = await reply.getByRole('link',{name:'Open my email app'}).getAttribute('href');
        assert.equal(app,'mailto:visitor%2Bportfolio@example.test?subject=' + encodeURIComponent(subject));
        await context.route('https://mail.google.com/mail/**',route=>route.fulfill({contentType:'text/html',body:'Test compose window'}),{times:1});
        const [compose] = await Promise.all([
          page.waitForEvent('popup'), reply.getByRole('link',{name:'Compose in Gmail'}).click()
        ]);
        await compose.waitForURL(gmail.href);
        await compose.close();
        await reply.getByRole('button',{name:'Copy address'}).click();
        await reply.getByRole('status').getByText('Address copied.').waitFor();
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),recipient);
      }
    }
    await openAdminTab(page,'projects');
    await page.getByRole('button', { name: 'Add project' }).click();
    await page.locator('#admin-editor-panel:not([hidden])').waitFor();
    await checkThemes();
    assert.match(await page.locator('#admin-editor-help').innerText(), /public case study/);
    await page.locator('#admin-editor [name=title]').fill('My unpublished project');
    await page.getByRole('button',{name:'Back to collection'}).click();
    const confirmation=page.locator('#workspace-confirm[open]');
    await confirmation.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal(await page.locator('#admin-editor [name=title]').inputValue(),'My unpublished project');
    await page.getByRole('button',{name:'Back to collection'}).click();
    await confirmation.getByRole('button',{name:'Discard changes'}).click();
    await page.getByRole('button',{name:'Add project'}).waitFor();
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
