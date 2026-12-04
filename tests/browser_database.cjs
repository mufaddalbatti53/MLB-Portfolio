const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const site = 'http://127.0.0.1:5500/';
async function verify() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome'});
  try {
    const context = await browser.newContext({reducedMotion:'reduce'});
    const visitor = await context.newPage();
    await visitor.goto(site);
    await visitor.locator('[data-consent="rejected"]').click();
    const title = 'MLB Full-Stack Portfolio & Custom CMS';
    const project = visitor.getByRole('button', {name:'Read case study: ' + title,exact:true});
    await project.click();
    assert.match(await visitor.locator('#case-study-content').innerText(), /What was hard/);
    await visitor.keyboard.press('Escape');
    const recognition = 'Shortlisted in the internal hackathon for SIH 2026';
    const compliScan = visitor.getByRole('button', {name:'Read case study: CompliScan Prototype',exact:true});
    assert.equal(await compliScan.locator('.recognition').innerText(), recognition);
    await compliScan.click();
    assert.equal(await visitor.locator('.case-study-intro .recognition').innerText(), recognition);
    assert.equal(await visitor.locator('#case-study-content').getByText(recognition,{exact:true}).count(), 1);
    await visitor.keyboard.press('Escape');
    assert.equal(await visitor.locator('#experience-list a').count(), 3);
    assert.match(await visitor.locator('#education-list').innerText(), /2024 to 2028/);
    const note = visitor.locator('#contact-form');
    await note.locator('[name=name]').fill('Integration visitor');
    await note.locator('[name=email]').fill('visitor@example.test');
    await note.locator('[name=message]').fill('Portfolio database round trip');
    await note.locator('[name=privacyAccepted]').check();
    await note.locator('[type=submit]').click();
    await visitor.waitForURL('**/thank-you.html?reference=*');
    const receipt = new URL(visitor.url()).searchParams.get('reference');
    assert.match(receipt, /^[a-f0-9-]{36}$/);
    const owner = await context.newPage();
    await owner.goto(site+'admin.html');
    await owner.getByLabel('Username').fill(process.env.ADMIN_USERNAME);
    await owner.getByLabel('Password').fill(process.env.QA_PASSWORD);
    await owner.getByRole('button', {name:'Sign in',exact:true}).click();
    await owner.locator('.admin-stats').waitFor();
    await owner.locator('[data-tab=messages]').click();
    const message = owner.locator('.admin-card').filter({hasText:receipt});
    assert.match(await message.innerText(), /Portfolio database round trip/);
    await message.getByRole('button',{name:'Archived',exact:true}).click();
    await message.getByText(/ARCHIVED.*Mail/).waitFor();
    await visitor.goto(site);
    await project.waitFor();
    await owner.locator('[data-tab=projects]').click();
    const card = owner.locator('.admin-card').filter({hasText:title});
    await card.getByRole('button',{name:'Unpublish',exact:true}).click();
    await card.getByRole('button',{name:'Publish',exact:true}).waitFor();
    await visitor.bringToFront();
    await project.waitFor({state:'detached'});
    await owner.bringToFront();
    await card.getByRole('button',{name:'Publish',exact:true}).click();
    await card.getByRole('button',{name:'Unpublish',exact:true}).waitFor();
    await visitor.bringToFront();
    await project.waitFor();
    console.log('Guestbook receipt, authenticated inbox, archive and CMS publication verified with MongoDB.');
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });

