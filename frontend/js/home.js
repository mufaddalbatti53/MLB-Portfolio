import { getProjects } from './api.js';
import { bindCaseStudyDialog, openCaseStudy, openCaseStudyFromHash, shortlistRecognition, projectScreenshot } from './ui.js?v=showcase-1';
const byId = id => document.getElementById(id);
const modes = window.MLBTheme.modes;
const tabs = ['overview', '?focus=backend', '?focus=now'];
const technologies = {
  'Java 21': 'Java 21 and Spring Boot for the API behind this site. MERN for the WGS Payment Tracker. React and FastAPI for CompliScan.',
  'Spring Boot': 'Spring Boot runs the API behind this portfolio.',
  'MongoDB': 'MongoDB stores the case studies and private notes for this site.',
  'React': 'I used React for CompliScan and the WGS Payment Tracker.',
  'Node.js': 'Node and Express run the API for the WGS Payment Tracker.',
  'JavaScript': 'I used JavaScript for the forms and validation in WGS Order Processing.'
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
  overview: {
    name: 'Mufaddal Battiwala', college: 'NSEC Kolkata', semester: 5, graduating: 2028,
    currentlyLearning: 'Placement 360 in Java on GeeksforGeeks',
    internship: { company: 'Web Graphics Studio', role: 'Software Developer Intern', from: '2026-01-01', to: '2026-06-30', location: 'Remote' }
  },
  '?focus=backend': {
    runtime: 'Java 21', framework: 'Spring Boot', database: 'MongoDB',
    portfolio: 'GitHub Pages and Render', paymentTracker: 'MongoDB, Express, React and Node'
  },
  '?focus=now': {
    projects: ['MLB Full-Stack Portfolio & Custom CMS', 'CompliScan Prototype', 'WGS Order Processing', 'Luqmanjee Autocentre'],
    currentlyLearning: {
      course: 'Placement 360', provider: 'GeeksforGeeks', language: 'Java', format: 'Self-paced',
      topics: ['Programming', 'Data structures and algorithms', 'Object-oriented programming', 'Low-level design', 'SQL', 'Core CS subjects', 'Aptitude', 'Interview preparation'],
      practice: ['Coding problems', 'Company-tagged questions', 'Mock assessments']
    },
    graduation: 'Around May or June 2028'
  }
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
    const image = projectScreenshot(p);
    const copy=el('span');copy.append(el('span',p.title,'title'));
    if (p.keyMetrics?.includes(shortlistRecognition)) {
      const badge = el('strong', shortlistRecognition, 'recognition');
      badge.id = 'recognition-' + p.slug;
      row.setAttribute('aria-describedby', badge.id);
      copy.append(badge);
    }
    copy.append(el('span',p.summary,'desc'));
    if (image) row.append(image);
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
    const options = ['All', ...(projects.some(project => project.featured) ? ['Featured'] : []),
      ...new Set(projects.flatMap(project => project.technologies || []))];
    const previous = category;
    byId('filters').replaceChildren();
    filter = choices('filters', options, value => { category = value; renderProjects(); });
    if (options.includes(previous)) filter(previous);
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
byId('resetSearch').addEventListener('click',()=>{byId('filterText').value='';filter('All');byId('filterText').focus();});
const navLinks = Array.from(document.querySelectorAll('nav[aria-label="Portfolio"] a'));
const sections = navLinks.map(link => ({link, section: document.querySelector(link.hash)}));
let frame = 0;
function markSection() {
  frame = 0;
  const current = sections.filter(({section}) => section.getBoundingClientRect().top <= innerHeight * 0.3).at(-1) || sections[0];
  sections.forEach(({link}) => {
    if (link === current.link) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function scheduleMark() {
  if (!frame) frame = requestAnimationFrame(markSection);
}
window.addEventListener('scroll', scheduleMark, {passive:true});
window.addEventListener('resize', scheduleMark);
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
