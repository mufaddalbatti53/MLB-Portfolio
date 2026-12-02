import { getProjects } from './api.js';
import { bindCaseStudyDialog, openCaseStudy, openCaseStudyFromHash } from './ui.js?v=folio-1';
const byId = id => document.getElementById(id);
const modes = window.MLBTheme.modes;
const tabs = ['overview', '?focus=backend', '?focus=now'];
const technologies = {
  'Java 21': 'Java 21 models the projects, messages, and contact receipts behind my portfolio API.',
  'Spring Boot': 'Controllers handle HTTP requests, services check the rules, and repositories handle storage.',
  'MongoDB': 'Document schemas keep case studies, contact receipts, and their changing status together.',
  'JavaScript': 'Small browser modules handle project search, form validation, and keyboard shortcuts.'
};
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
function read(key, fallback) {
  try {return JSON.parse(localStorage.getItem('mlb-studio-' + key)) ?? fallback;} catch {return fallback;}
}
function save(key, value) {
  try {localStorage.setItem('mlb-studio-' + key, JSON.stringify(value)); return true;} catch {return false;}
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
choices('stack', Object.keys(technologies), key => {byId('stackNote').textContent = technologies[key];});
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
const apiViews = {
  overview:{name:'Mufaddal Battiwala', role:'Full-stack developer', location:'Kolkata, India'},
  '?focus=backend':{runtime:'Java 21', framework:'Spring Boot', storage:'MongoDB'},
  '?focus=now':{studying:'B.Tech CSE', building:'Full-stack prototypes', open_to:'Full-stack roles'}
};
let query, output;
function run(showTime) {
  output = JSON.stringify(apiViews[query], null, 2);
  byId('json').textContent = output;
  byId('runStatus').textContent = showTime ? 'Ran at ' + ist.format(new Date()) : 'Ready';
}
const ist = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
choices('queries', tabs, key => {query=key; run(false);});
byId('run').addEventListener('click', () => run(true));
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
    const glyph=el('span',p.featured ? '✳' : '↗','glyph'); glyph.setAttribute('aria-hidden','true');
    const copy=el('span');copy.append(el('span',p.title,'title'),el('span',p.summary,'desc'));
    row.append(glyph,copy,el('span','↗','arrow'));list.append(row);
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
    const options = ['All', ...(projects.some(project => project.featured) ? ['Featured'] : []),
      ...new Set(projects.flatMap(project => project.technologies || []))];
    const previous = category;
    byId('filters').replaceChildren();
    filter = choices('filters', options, value => { category = value; renderProjects(); });
    if (options.includes(previous)) filter(previous);
    status.textContent = records.length ? '' : 'No projects have been published yet.';
    results();
    if (location.hash.startsWith('#project-')) openCaseStudyFromHash();
  } catch {
    if (request !== projectRequest) return;
    status.textContent = 'The project feed is unavailable. Please try again.';
    byId('retry-projects').hidden = false;
  }
}
byId('retry-projects').addEventListener('click', refreshProjects);
bindCaseStudyDialog();
byId('filterText').addEventListener('input',renderProjects);
byId('resetSearch').addEventListener('click',()=>{byId('filterText').value='';filter('All');byId('filterText').focus();});
const sections=['About','Projects','Experience','Expertise','Contact'];
const commands=()=>[
  ...sections.map(name=>({label:'Go to '+name,act:()=>{location.hash=name.toLowerCase();document.querySelector('#'+name.toLowerCase()).scrollIntoView();}})),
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
const saved=read('guestbook',[]);
const notes=Array.isArray(saved)?saved.filter(n=>n&&typeof n.name==='string'&&typeof n.note==='string'&&Number.isFinite(n.at)&&Number.isFinite(new Date(n.at).getTime())).slice(0,50):[];
function renderNotes(){
  const list=byId('notes');list.replaceChildren();
  for(const n of notes){
    const item=el('li');item.append(el('strong',n.name),el('small',new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(n.at)),el('p',n.note));list.append(item);
  }
}
function trimRequired(form){
  for(const input of form.querySelectorAll('[required]')){
    input.value=input.value.trim();
    if(!input.reportValidity())return false;
  }
  return true;
}
renderNotes();
byId('guest').addEventListener('submit',e=>{
  e.preventDefault();const form=e.currentTarget;if(!trimRequired(form))return;
  notes.unshift({name:form.elements.namedItem('name').value,note:form.elements.note.value,at:Date.now()});
  notes.splice(50);const kept=save('guestbook',notes);renderNotes();form.reset();
  byId('guestStatus').textContent=kept?'Note added to this browser.':'Note added for this visit.';
});
function tick(){const now=new Date();byId('clock').dateTime=now.toISOString();byId('clock').textContent=ist.format(now);}
tick();setInterval(tick,1000);


refreshProjects();
window.addEventListener('portfolio-refresh', refreshProjects);
