import { getProjects } from './api.js';
import { bindCaseStudyDialog, openCaseStudy, openCaseStudyFromHash, shortlistRecognition, projectScreenshot } from './ui.js?v=showcase-1';
const byId = id => document.getElementById(id);
const modes = window.MLBTheme.modes;
const tabs = ['overview', '?focus=backend', '?focus=now'];
import { activePlayground, activeStack } from './homepage-content.js?v=profile-run-1';
let projects = [];
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, action) {
  const node = el('button', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
const setTheme = mode => window.MLBTheme.apply(mode, true);
function choices(id, options, onChoose) {
  const parent = byId(id);
  const select = value => {
    for (const b of parent.children) b.setAttribute('aria-pressed', String(b.textContent === value));
    onChoose(value);
  };
  for (const value of options) parent.append(button(value, () => select(value)));
  select(options[0]);
  return select;
}
function renderStack(entries) {
  const stack = byId('stack');
  const previous = stack.querySelector('[aria-pressed="true"]')?.textContent;
  const descriptions = new Map(entries.map(entry => [entry.label,entry.description]));
  stack.replaceChildren();
  const choose = choices('stack', [...descriptions.keys()], key => {byId('stackNote').textContent = descriptions.get(key);});
  if (descriptions.has(previous)) choose(previous);
}
renderStack(activeStack);
byId('flip').addEventListener('click', () => {
  const back = byId('backNote'), showBack = back.hidden;
  back.hidden = !showBack;
  byId('picture').querySelector('img').hidden = showBack;
  byId('flip').textContent = showBack ? 'Show portrait ↻' : 'Flip card ↻';
  byId('flip').setAttribute('aria-pressed', String(showBack));
  const picture = byId('picture');
  picture.classList.remove('turn');
  void picture.offsetWidth;
  picture.classList.add('turn');
});
let query, output;
let runCount = 0;
function paintJson(output) {
  const fragment = document.createDocumentFragment();
  output.split('\n').forEach((line, index) => {
    if (index) fragment.append('\n');
    const row = el('span', undefined, 'json-line');
    const number = el('span', undefined, 'json-number');
    number.dataset.line = String(index + 1);
    number.setAttribute('aria-hidden', 'true');
    row.append(number);
    let offset = 0;
    for (const token of line.matchAll(/"(?:\\.|[^"\\])*"/g)) {
      row.append(line.slice(offset, token.index));
      offset = token.index + token[0].length;
      const key = line.slice(offset).trimStart().startsWith(':');
      row.append(el('span', token[0], key ? 'json-key' : 'json-string'));
    }
    row.append(line.slice(offset));
    fragment.append(row);
  });
  byId('json').replaceChildren(fragment);
}
function selectQuery(key) {
  query = key;
  output = undefined;
  byId('queryPath').textContent = '/mufaddal' + (key === 'overview' ? '' : key);
  byId('json').textContent = 'Press Run to see the response.';
  byId('json').scrollTop = 0;
  byId('copy').disabled = true;
  byId('runStatus').textContent = '';
}
function run() {
  output = JSON.stringify(activePlayground[query], null, 2);
  paintJson(output);
  byId('json').scrollTop = 0;
  byId('copy').disabled = false;
  runCount += 1;
  byId('runStatus').textContent = 'Run ' + runCount + ' complete';
}
const ist = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
choices('queries', tabs, selectQuery);
document.addEventListener('portfolio-homepage', () => {
  renderStack(activeStack);
});
byId('run').addEventListener('click', run);
byId('copy').addEventListener('click', async () => {
  try {await navigator.clipboard.writeText(output); byId('runStatus').textContent='JSON copied';}
  catch {
    const range=document.createRange(); range.selectNodeContents(byId('json'));
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    byId('runStatus').textContent='JSON selected. Use Copy.';
  }
});
let category='All';
function renderProjects() {
  const term=byId('filterText').value.trim().toLowerCase();
  const found=projects.filter(p=>(category==='All'||(category==='Featured' ? p.featured : (p.technologies || []).includes(category)))&&[p.title,p.summary,...(p.technologies || [])].join(' ').toLowerCase().includes(term));
  const list=byId('projectList');list.replaceChildren();
  for (const p of found) {
    const row=button('',()=>openCaseStudy(p));row.className='project';row.setAttribute('aria-label','Read case study: '+p.title);
    const image = projectScreenshot(p);
    const copy=el('span');copy.append(el('span',p.title,'title'));
    if (p.keyMetrics?.includes(shortlistRecognition)) {
      const badge = el('strong', shortlistRecognition, 'recognition');
      badge.id = 'recognition-' + p.slug;
      row.setAttribute('aria-describedby', badge.id);
      copy.append(badge);
    }
    copy.append(el('span',p.summary,'desc'));
    if (image) {
      const frame = el('span', undefined, 'project-preview');
      frame.append(image);
      row.append(frame);
    }
    copy.className = 'project-copy';
    row.append(copy);list.append(row);
  }
  byId('noProjects').hidden=!!found.length || !projects.length;
}
let filter = () => {};
let projectRequest = 0;
async function refreshProjects() {
  const request = ++projectRequest;
  const status = byId('feed-status');
  byId('retry-projects').hidden = true;
  try {
    const records = await getProjects(24);
    if (request !== projectRequest) return;
    projects = records;
    const search = byId('filterText');
    search.closest('label').hidden = records.length < 8;
    if (records.length < 8) search.value = '';
    const container = byId('filters');
    const expanded = container.querySelector('details')?.open;
    const technologies = [...new Set(records.flatMap(project => project.technologies || []))]
      .filter(name => name !== 'All' && name !== 'Featured');
    container.replaceChildren();
    const addFilter = (parent, name) => parent.append(button(name, () => filter(name)));
    addFilter(container, 'All');
    addFilter(container, 'Featured');
    if (technologies.length) {
      const disclosure = el('details');
      disclosure.open = Boolean(expanded || technologies.includes(category));
      disclosure.append(el('summary', 'Filter by tech'));
      const options = el('div', undefined, 'tech-options');
      technologies.forEach(name => addFilter(options, name));
      disclosure.append(options);
      container.append(disclosure);
    }
    filter = value => {
      category = value;
      container.querySelectorAll('button').forEach(b => {
        b.setAttribute('aria-pressed', String(b.textContent === value));
      });
      renderProjects();
    };
    filter(['All','Featured',...technologies].includes(category) ? category : 'All');
    status.textContent = records.length ? '' : 'My project shelf is empty for now. Check back soon.';
    results();
    if (location.hash.startsWith('#project-')) openCaseStudyFromHash();
  } catch {
    if (request !== projectRequest) return;
    status.textContent = 'My projects didn’t load this time. Try again, or visit my GitHub.';
    const github = document.querySelector('[data-profile-github]');
    if (github && !github.hidden) {
      const link = el('a','my GitHub');
      link.href = github.href;
      status.replaceChildren('My projects didn’t load this time. Try again, or visit ',link,'.');
    }
    byId('retry-projects').hidden = false;
  }
}
byId('retry-projects').addEventListener('click', refreshProjects);
bindCaseStudyDialog();
byId('filterText').addEventListener('input',renderProjects);
byId('resetSearch').addEventListener('click',()=>{byId('filterText').value='';filter('All');(byId('filterText').closest('label').hidden ? byId('filters').querySelector('button') : byId('filterText')).focus();});
const navigation = document.querySelector('nav[aria-label="Portfolio"]');
const navLinks = Array.from(navigation.querySelectorAll('a'));
const sections = navLinks.map(link => ({link, section: document.querySelector(link.hash)}));
const header = document.querySelector('body > header');
function measureHeader() {
  document.documentElement.style.setProperty('--portfolio-header-height', header.offsetHeight + 'px');
  scheduleMark();
}
let frame = 0;
function markSection() {
  frame = 0;
  const threshold = header.offsetHeight + 16;
  const reached = sections.filter(({section}) => section.getBoundingClientRect().top <= threshold);
  const last = reached.at(-1) || sections[0];
  const sameRow = reached.filter(({section}) => Math.abs(section.getBoundingClientRect().top - last.section.getBoundingClientRect().top) < 2);
  const atEnd = scrollY > 0 && Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
  const current = atEnd ? sections.at(-1) : sameRow.find(({link}) => link.hash === location.hash) || sameRow[0] || last;
  sections.forEach(({link}) => {
    if (link === current.link) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  const linkBox = current.link.getBoundingClientRect();
  const navBox = navigation.getBoundingClientRect();
  navigation.style.setProperty('--underline-x', (linkBox.left - navBox.left) + 'px');
  navigation.style.setProperty('--underline-y', (linkBox.bottom - navBox.top) + 'px');
  navigation.style.setProperty('--underline-width', linkBox.width + 'px');
}
function scheduleMark() {
  if (!frame) frame = requestAnimationFrame(markSection);
}
window.addEventListener('scroll', scheduleMark, {passive:true});
window.addEventListener('hashchange', scheduleMark);
window.addEventListener('resize', scheduleMark);
new ResizeObserver(measureHeader).observe(header);
new ResizeObserver(scheduleMark).observe(navigation);
document.fonts.ready.then(scheduleMark);
measureHeader();
new ResizeObserver(scheduleMark).observe(document.querySelector('main'));
markSection();
const commands=()=>[
  ...sections.map(({link}) => ({label:'Go to '+link.textContent,act:()=>link.click()})),
  ...projects.map(p=>({label:p.title,act:()=>openCaseStudy(p)})),
  ...modes.map(({id,label})=>({label:'Switch theme to '+label,act:()=>setTheme(id)}))
];
function results() {
  const list=byId('commands'),term=byId('cmdQuery').value.trim().toLowerCase();list.replaceChildren();
  for (const c of commands().filter(c=>c.label.toLowerCase().includes(term))) list.append(button(c.label,()=>{byId('palette').close();c.act();}));
  if (!list.children.length) list.append(el('p','No matching sections, projects, or themes.'));
}
function openPalette() {
  if(byId('palette').open)return;
  document.querySelector('dialog[open]')?.close();
  byId('cmdQuery').value='';results();byId('palette').showModal();byId('cmdQuery').focus();
}
byId('searchOpen').addEventListener('click',openPalette);
byId('shortcut').textContent=/Mac|iPad|iPhone/.test(navigator.platform)?'⌘ K':'Ctrl K';
byId('cmdQuery').addEventListener('input',results);
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette();}
});
byId('palette').addEventListener('keydown',e=>{
  const buttons=Array.from(byId('commands').querySelectorAll('button'));
  if(!buttons.length)return;
  if(e.key==='Enter'&&e.target===byId('cmdQuery')){e.preventDefault();buttons[0].click();}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const i=buttons.indexOf(document.activeElement);
    const next=e.key==='ArrowDown'?(i+1)%buttons.length:(i<=0?buttons.length-1:i-1);buttons[next].focus();}
});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{
  const box=d.getBoundingClientRect();
  if(e.target===d&&(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom))d.close();
}));
function tick(){const now=new Date();byId('clock').dateTime=now.toISOString();byId('clock').textContent=ist.format(now);}
tick();setInterval(tick,1000);


refreshProjects();
window.addEventListener('portfolio-refresh', refreshProjects);
