const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..', 'frontend');
const source = fs.readFileSync(path.join(root, 'js/theme-init.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/editorial.css'), 'utf8');
const storage = new Map();
function createController(prefersLight) {
  const callbacks = {};
  const element = { dataset: {}, style: {} };
  const meta = {};
  function button(data) {
    return { dataset: data, attributes: {}, icon: {}, caption: {}, classList: { toggle() {} },
      setAttribute(key, value) { this.attributes[key] = value; },
      querySelector(selector) { return selector === '[data-theme-icon]' ? this.icon : this.caption; },
      closest(selector) { return (selector === '[data-theme-toggle]' && 'themeCurrent' in this.dataset) || (selector === '[data-mode]' && 'mode' in this.dataset) ? this : null; } };
  }
  const toggle = button({ themeCurrent: 'dark' });
  const choices = ['paper', 'dusk', 'dark'].map(mode => button({ mode }));
  const document = { documentElement: element, querySelector() { return meta; },
    querySelectorAll(selector) { return selector === '[data-theme-toggle]' ? [toggle] : choices; },
    addEventListener(event, callback) { callbacks[event] = callback; } };
  vm.runInNewContext(source, { document, window: { addEventListener() {} }, matchMedia: () => ({ matches: !prefersLight }),
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } });
  callbacks.DOMContentLoaded();
  return { element, meta, toggle, choices, click: target => callbacks.click({ target }) };
}
const colors = { paper: '#FAF8F5', dusk: '#30232E', dark: '#132321' };
assert.equal(createController(false).element.dataset.theme, 'dusk');
let controller = createController(true);
for (const mode of ['paper', 'dusk', 'dark', 'paper', 'dusk', 'dark', 'paper']) {
  assert.equal(controller.element.dataset.theme, mode);
  assert.equal(controller.meta.content, colors[mode]);
  assert.equal(controller.toggle.dataset.themeCurrent, mode);
  controller.click(controller.toggle);
}
assert.equal(storage.get('mlb-theme'), 'dusk');
controller = createController(false);
assert.equal(controller.element.dataset.theme, 'dusk');
for (const mode of ['dusk','dark','paper','dusk']) {
  assert.equal(controller.element.dataset.theme, mode);
  assert.equal(controller.toggle.caption.textContent, ({paper:'Light',dusk:'Dark',dark:'Green'})[mode]);
  controller.click(controller.toggle);
}
for (const [mode, color] of Object.entries(colors)) {
  assert.ok(css.includes('html[data-theme="' + mode + '"]'));
  assert.ok(css.includes('--bg:' + color));
}
controller.click(controller.choices[0]);
assert.equal(controller.element.dataset.theme, 'paper');
assert.equal(controller.choices[0].attributes['aria-pressed'], 'true');
for (const page of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.match(html, /theme-init\.js\?v=materials-[12]/);
  if (page === 'admin.html') {
    assert.match(html, /css\/admin\.css\?v=workspace-3/);
    const workspaceCss = fs.readFileSync(path.join(root,'css/admin.css'),'utf8');
    for (const selector of [':root','[data-theme="dusk"]','[data-theme="dark"]']) {
      assert.ok(workspaceCss.includes(selector+'{--bg:'), 'workspace palette '+selector);
    }
  } else {
    assert.match(html, /editorial\.css\?v=folio-1/);
  }
  assert.equal((html.match(/data-theme-toggle/g) || []).length, page === 'index.html' ? 0 : 1);
  assert.equal((html.match(/data-mode=/g) || []).length, page === 'index.html' ? 3 : 0);
}
console.log('PASS: theme cycling, direct selection, persistence, and shared palettes on every page.');
