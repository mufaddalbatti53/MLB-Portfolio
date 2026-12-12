import { initTheme } from './theme.js?v=folio-1';
import { homepageEditor } from './admin-homepage.js?v=workspace-3';
import { assetPicker } from './asset-picker.js';
import { workspaceNavigation, confirmWorkspace } from './workspace-navigation.js';
import {
  createAdminItem,
  createExperience,
  currentUser,
  deleteAdminItem,
  deleteExperience,
  getAdminExperiences,
  getAdminList,
  getDashboard,
  getProfile,
  login,
  logout,
  patchAdminItem,
  putAdminItem,
  retryNotification,
  sendInboxReply,
  saveProfile,
  updateExperience
} from './admin-api.js';

const byId = (id) => document.getElementById(id);

function element(name, className = '', text = '') {
  const node = document.createElement(name);
  if (className) node.className = className;
  node.textContent = String(text);
  return node;
}

function status(message) {
  byId('admin-status').textContent = message;
}

function loginStatus(message) {
  byId('login-status').textContent = message;
}

const tabs = ['dashboard', 'homepage', 'projects', 'experiences', 'blog', 'messages', 'feedback', 'profile'];
const titles = {
  dashboard: 'My overview',
  homepage: 'My homepage',
  projects: 'My projects',
  experiences: 'My experience',
  blog: 'My articles',
  messages: 'My inbox',
  feedback: 'Site feedback',
  profile: 'My profile'
};
const resourceNames = {
  projects: 'project',
  experiences: 'experience',
  blog: 'article',
  messages: 'message',
  feedback: 'feedback entry'
};

let activeTab = 'dashboard';
let currentPage = 0;
let tabRequest = 0;
let loadedSignature = '';
let updateCheckPending = false;
let editorSubmitController = null;

const setNavigationSession = workspaceNavigation(next=>switchTab(next));
function setAuthenticated(value) {
  setNavigationSession(value);
  byId('login-panel').hidden = value;
  byId('dashboard-panel').hidden = !value;
  if (!value) {
    collectionPreferences.clear();
    tabRequest += 1;
    byId('admin-editor-panel').hidden = true;
    byId('admin-collection').replaceChildren();
    byId('admin-collection').removeAttribute('aria-busy');
  }
}

function button(label, action, variant = '') {
  const control = element('button', variant, label);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

function publicationChanged() {
  try { localStorage.setItem('mlb-publication', String(Date.now())); } catch { }
}

function publicLink(label, href) {
  const link = element('a', 'admin-link', label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function replyOptions(item) {
  const {email, subject} = item;
  const details = element('details', 'desk-more');
  details.append(element('summary', '', 'Reply by email'));

  const replySubject = 'Re: ' + (subject || 'Portfolio enquiry').replace(/[\r\n]+/g, ' ');
  const gmail = new URL('https://mail.google.com/mail/');
  gmail.search = new URLSearchParams({view:'cm', fs:'1', to:email, su:replySubject}).toString();
  const app = element('a', 'admin-link', 'Open my email app');
  app.href = 'mailto:' + email.split('@').map(encodeURIComponent).join('@') + '?subject=' + encodeURIComponent(replySubject);

  const recipient = element('span', '', email);
  const to = element('p', '', 'To: ');
  to.append(recipient);
  const feedback = element('small');
  feedback.setAttribute('role', 'status');
  const copy = button('Copy address', async () => {
    try {
      await navigator.clipboard.writeText(email);
      feedback.textContent = 'Address copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(recipient);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = 'Address selected. Use Copy to copy it.';
    }
  });
  const options = element('div');
  options.append(publicLink('Compose in Gmail', gmail.href), app, copy);
  const composer = element('form', 'inbox-reply');
  const label = element('label', '', 'My reply');
  const body = element('textarea');
  body.required = true;
  body.maxLength = 5000;
  body.rows = 4;
  label.append(body);
  const submit = element('button', 'button button--primary', 'Send reply');
  submit.type = 'submit';
  const result = element('p');
  result.setAttribute('role','status');
  const history = element('div','reply-history');
  const records = new Map((item.replies || []).map(reply => [reply.key, reply]));
  let key = crypto.randomUUID();
  let sending = false;
  function renderHistory() {
    history.replaceChildren();
    for (const reply of records.values()) {
      const entry = element('section');
      const time = new Date(reply.acceptedAt || reply.createdAt).toLocaleString();
      entry.append(element('strong','',reply.acceptedAt ? 'Sent · ' + time : 'Sending unconfirmed · ' + time),
        element('p','',reply.text));
      if (!reply.acceptedAt) entry.append(button('Retry this reply', () => deliver(reply.key,reply.text)));
      history.append(entry);
    }
  }
  async function deliver(requestKey, text) {
    if (sending) return;
    sending = true;
    submit.disabled = true;
    body.readOnly = true;
    result.textContent = 'Sending reply…';
    try {
      const reply = await sendInboxReply(item.id, requestKey, text);
      records.set(reply.key,reply);
      item.replies = [...records.values()];
      renderHistory();
      if (requestKey === key) {
        body.value = '';
        key = crypto.randomUUID();
      }
      result.textContent = 'Reply accepted by Resend.';
    } catch (error) {
      result.textContent = error.message;
    } finally {
      sending = false;
      submit.disabled = false;
      body.readOnly = false;
    }
  }
  body.addEventListener('input', () => { key = crypto.randomUUID(); });
  composer.addEventListener('submit', event => {
    event.preventDefault();
    const text = body.value.trim();
    if (text) deliver(key,text);
    else { result.textContent = 'Write a reply first.'; body.focus(); }
  });
  renderHistory();
  composer.append(label,submit,result);
  details.append(to, history, composer, options, feedback);
  return details;
}

function pillCard(title, description, detail = '') {
  const card = element('article', 'admin-card');
  card.append(element('h3', '', title), element('p', '', description));
  if (detail) card.append(element('small', '', detail));
  return card;
}

function toolbar(actionTitle, handler) {
  const bar = element('div', 'admin-toolbar');
  bar.append(element('span', '', `Page ${currentPage + 1}`));
  if (handler) bar.append(button(actionTitle, handler, 'button button--primary'));
  byId('admin-collection').append(bar);
}

function experiencePayload(item, overrides = {}) {
  return {
    role: item.role,
    company: item.company,
    employmentType: item.employmentType,
    workMode: item.workMode,
    location: item.location,
    startDate: item.startDate,
    endDate: item.current ? null : item.endDate,
    current: Boolean(item.current),
    summary: item.summary,
    highlights: Array.isArray(item.highlights) ? item.highlights : [],
    technologies: Array.isArray(item.technologies) ? item.technologies : [],
    sortOrder: Number(item.sortOrder ?? 0),
    published: Boolean(item.published),
    ...overrides
  };
}

async function listResponse(type) {
  if (type === 'experiences') return getAdminExperiences(currentPage);
  return getAdminList(type, currentPage);
}

async function deleteItem(type, id) {
  if (type === 'experiences') return deleteExperience(id);
  return deleteAdminItem(type, id);
}

async function toggleExperience(item) {
  await updateExperience(item.id, experiencePayload(item, { published: !item.published }));
}

async function loadList(type, request) {
  const result = await listResponse(type);
  if (request !== tabRequest) return;
  const cache = Array.isArray(result.content) ? result.content : [];
  const totalPages = Number(result.totalPages || 0);
  loadedSignature = JSON.stringify(result);

  if (type === 'projects') toolbar('Add project', () => showEditor('projects'));
  else if (type === 'experiences') toolbar('Add experience', () => showEditor('experiences'));
  else if (type === 'blog') toolbar('Add article', () => showEditor('blog'));
  else toolbar('', null);

  const items = element('div', 'admin-items');
  const rows = [];
  if (!cache.length) {
    const empty = {projects:['No projects yet','My case studies will appear here when I add one.'],
      experiences:['No experience entries yet','I can add my first role above.'],
      blog:['No articles yet','My drafts and published articles will appear here.'],
      messages:['My inbox is empty','Notes visitors leave on my portfolio will appear here.'],
      feedback:['No feedback yet','Visitor ratings and comments will appear here.']};
    items.append(pillCard(...empty[type]));
  }

  for (const item of cache) {
    const heading = item.title || item.role || item.subject || (type === 'feedback' ? `Rating ${item.rating} / 5` : 'Guestbook note');
    const description = item.summary || item.excerpt || item.message || item.comment || '';
    let detail = '';

    if (type === 'projects') {
      detail = [item.slug,'Order '+item.sortOrder,item.featured?'Featured':''].filter(Boolean).join(' · ');
    } else if (type === 'experiences') {
      detail = `${item.company} • ${item.employmentType} • ${item.startDate} → ${item.current ? 'Present' : item.endDate} • ${item.published ? 'Published' : 'Draft'}`;
    } else if (type === 'blog') {
      detail = item.slug;
    } else if (type === 'messages') {
      detail = `${item.name} · ${item.email} · ${item.inboxStatus} · Mail ${item.notificationStatus}`;
    } else {
      detail = `${item.category} · ${new Date(item.createdAt).toLocaleDateString()}`;
    }

    const card = pillCard(heading, description, detail);
    if (['projects','blog','experiences'].includes(type)) {
      const badge=element('span','record-state',item.published?'Published':'Draft');
      badge.dataset.live=String(Boolean(item.published));
      card.prepend(badge);
    }
    if (type === 'projects' && item.imageUrl && isHttpsUrl(item.imageUrl, true)) {
      const image = element('img','desk-project-image');
      image.src = item.imageUrl; image.alt = item.imageAlt || ''; image.loading = 'lazy';
      card.prepend(image);
    }
    if (type === 'messages' && item.createdAt) {
      card.append(element('small','',new Date(item.createdAt).toLocaleString()));
    }
    if (type === 'messages' && item.referenceId) {
      card.append(element('small', '', 'Receipt ' + item.referenceId));
    }
    const actions = element('div', 'admin-card__actions');

    if (type === 'projects') {
      actions.append(
        button('Edit', () => showEditor('projects', item)),
        button(item.published ? 'Unpublish' : 'Publish', () => mutate(type, item.id, { published: !item.published })),
        button(item.featured ? 'Unfeature' : 'Feature', () => mutate(type, item.id, { featured: !item.featured })),
        button('Move earlier', () => mutate(type, item.id, { sortOrder: Math.max(0, item.sortOrder - 10) })),
        button('Move later', () => mutate(type, item.id, { sortOrder: item.sortOrder + 10 }))
      );
    } else if (type === 'experiences') {
      actions.append(
        button('Edit', () => showEditor('experiences', item)),
        button(item.published ? 'Unpublish' : 'Publish', async () => {
          try {
            await toggleExperience(item);
            publicationChanged();
            status('Changes saved.');
            await switchTab(type, false);
          } catch (error) {
            status(error.message);
          }
        })
      );
    } else if (type === 'blog') {
      actions.append(
        button('Edit', () => showEditor('blog', item)),
        button(item.published ? 'Unpublish' : 'Publish', () => mutate(type, item.id, { published: !item.published }))
      );
    } else if (type === 'messages') {
      for (const state of ['UNREAD','READ', 'ARCHIVED', 'SPAM'].filter(state => state !== item.inboxStatus)) {
        actions.append(button(state[0] + state.slice(1).toLowerCase(), () => mutate(type, item.id, { inboxStatus: state })));
      }
      if (item.notificationStatus === 'FAILED') {
        actions.append(button('Retry email', async () => {
          try {
            await retryNotification(item.id);
            status('Email notification queued.');
            await switchTab(type);
          } catch (error) {
            status(error.message);
          }
        }));
      }
    }

    if (type === 'projects' && item.published && /^[a-z0-9-]+$/.test(item.slug)) {
      actions.append(publicLink('View case study ↗', './#project-' + item.slug));
    }
    if (type === 'blog' && isHttpsUrl(item.articleUrl, true)) {
      actions.append(publicLink('Read article ↗', item.articleUrl));
    }
    if (type === 'messages' && /^[^\s@?&#,;<>]+@[^\s@?&#,;<>]+\.[^\s@?&#,;<>]+$/.test(item.email || '')) {
      actions.append(replyOptions(item));
    }
    actions.append(button('Delete', async () => {
      const name = resourceNames[type] || 'item';
      if (!await confirmWorkspace('Delete this '+name+'?', heading+' will be permanently removed.', 'Delete')) return;
      try {
        await deleteItem(type, item.id);
        if (['projects','experiences','blog'].includes(type)) publicationChanged();
        status('Deleted successfully.');
        await switchTab(type);
      } catch (error) {
        status(error.message);
      }
    }));

    const primary = actions.firstElementChild;
    if (primary) primary.classList.add('primary-action');
    const secondary = Array.from(actions.children).filter(control =>
      ['Delete','Feature','Unfeature','Move earlier','Move later','Spam'].includes(control.textContent));
    if (secondary.length) {
      const more = element('details','desk-more');
      const list = element('div');
      more.append(element('summary','','More actions'),list);
      list.append(...secondary);
      actions.append(more);
    }
    card.append(actions);
    rows.push({ card, item, text: [heading, description, detail, item.referenceId, ...(item.technologies || [])].join(' ').toLowerCase() });
    items.append(card);
  }

  if (rows.length) addCollectionFilters(type, rows);
  byId('admin-collection').append(items);

  if (totalPages > 1) {
    const pager = element('div', 'admin-pagination');
    if (currentPage > 0) {
      pager.append(button('Previous page', async () => {
        currentPage -= 1;
        await switchTab(type, false);
      }));
    }
    if (currentPage + 1 < totalPages) {
      pager.append(button('Next page', async () => {
        currentPage += 1;
        await switchTab(type, false);
      }));
    }
    byId('admin-collection').append(pager);
  }
}

const collectionPreferences = new Map();
function addCollectionFilters(type, rows) {
  const bar = element('div', 'admin-filters');
  const searchLabel = element('label', '', 'Search this page');
  const search = element('input');
  search.type = 'search';
  searchLabel.append(search);
  const filterLabel = element('label', '', type === 'feedback' ? 'Rating' : 'Status');
  const select = element('select');
  const options = type === 'messages' ? ['UNREAD','READ','ARCHIVED','SPAM']
    : type === 'feedback' ? ['5','4','3','2','1']
    : type === 'projects' ? ['Published','Draft','Featured'] : ['Published','Draft'];
  for (const value of ['All', ...options]) select.append(new Option(value, value));
  filterLabel.append(select);
  const count = element('p', 'admin-count');
  count.setAttribute('role', 'status');
  const previous = collectionPreferences.get(type);
  search.value = previous?.term || '';
  select.value = previous?.state || 'All';
  function apply() {
    const term = search.value.trim().toLowerCase();
    const state = select.value;
    let visible = 0;
    for (const {card, item, text} of rows) {
      const matches = state === 'All' || (type === 'feedback' ? String(item.rating) === state
        : type === 'messages' ? item.inboxStatus === state
        : state === 'Featured' ? item.featured : Boolean(item.published) === (state === 'Published'));
      card.hidden = !(matches && text.includes(term));
      if (!card.hidden) visible++;
    }
    count.textContent = visible ? visible + ' of ' + rows.length + ' on this page' : 'No matches. Change the search or filter.';
    collectionPreferences.set(type, {term: search.value, state});
  }
  search.addEventListener('input', apply);
  select.addEventListener('change', apply);
  apply();
  bar.append(searchLabel, filterLabel, count);
  byId('admin-collection').append(bar);
}

async function mutate(type, id, patch) {
  try {
    await patchAdminItem(type, id, patch);
    if (type !== 'messages') publicationChanged();
    status('Changes saved.');
    await switchTab(type, false);
  } catch (error) {
    status(error.message);
  }
}

const specs = {
  projects: [
    ['slug', 'text', true],
    ['title', 'text', true],
    ['summary', 'textarea', true],
    ['description', 'textarea', false],
    ['problemStatement', 'textarea', false],
    ['architectureOverview', 'textarea', false],
    ['architectureFlow', 'lines', false],
    ['keyMetrics', 'lines', false],
    ['technologies', 'csv', true],
    ['githubUrl', 'url', false],
    ['liveUrl', 'url', false],
    ['imageUrl', 'url', false],
    ['imageAlt', 'text', false],
    ['sortOrder', 'number', true],
    ['published', 'checkbox', false],
    ['featured', 'checkbox', false]
  ],
  experiences: [
    ['role', 'text', true],
    ['company', 'text', true],
    ['employmentType', 'text', true],
    ['workMode', 'text', true],
    ['location', 'text', true],
    ['startDate', 'date', true],
    ['endDate', 'date', false],
    ['current', 'checkbox', false],
    ['summary', 'textarea', true],
    ['highlights', 'lines', true],
    ['technologies', 'csv', true],
    ['sortOrder', 'number', true],
    ['published', 'checkbox', false]
  ],
  blog: [
    ['slug', 'text', true],
    ['title', 'text', true],
    ['excerpt', 'textarea', true],
    ['articleUrl', 'url', true],
    ['tags', 'csv', true],
    ['coverImageUrl', 'url', false],
    ['coverImageAlt', 'text', false],
    ['published', 'checkbox', false]
  ]
};

const limits = {
  projects: {
    slug: 100,
    title: 120,
    summary: 300,
    description: 5000,
    problemStatement: 1000,
    architectureOverview: 2000,
    imageAlt: 180
  },
  experiences: {
    role: 120,
    company: 120,
    employmentType: 80,
    workMode: 80,
    location: 120,
    summary: 1500
  },
  blog: {
    slug: 100,
    title: 150,
    excerpt: 400,
    coverImageAlt: 180
  },
  profile: {
    fullName: 100,
    brand: 20,
    tagline: 180,
    publicEmail: 254,
    phone: 30,
    location: 120,
    instagramHandle: 40
  }
};

function field(type, name, kind, required, value) {
  const label = element('label', kind === 'checkbox' ? 'admin-check' : '');
  const labels = {slug:'Page address',fullName:'My name',brand:'Brand name',tagline:'My headline',
    publicEmail:'Public email address',phone:'Phone number',location:'Location',websiteUrl:'Website link',
    githubUrl:'GitHub link',linkedinUrl:'LinkedIn link',instagramHandle:'Instagram username',
    problemStatement:'Problem I worked on',architectureOverview:'How I built it',architectureFlow:'How it works',
    keyMetrics:'Outcomes and recognition',technologies:'Technologies',liveUrl:'Live project link',imageUrl:'Screenshot link',
    imageAlt:'Screenshot description',coverImageUrl:'Cover image link',coverImageAlt:'Cover image description',
    articleUrl:'Article link',employmentType:'Employment type',workMode:'Working arrangement',sortOrder:'Display order',
    current:'I currently work here',highlights:'My contributions',published:'Published on my portfolio',featured:'Featured project'};
  const pretty = labels[name] || name.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
  const usesTextarea = kind === 'textarea' || kind === 'lines';
  const control = element(usesTextarea ? 'textarea' : 'input');
  control.name = name;
  if(kind === 'csv') control.placeholder = 'Separate entries with commas';
  if(kind === 'url') control.placeholder = 'https://';
  if(name === 'slug') control.placeholder = 'my-project-name';

  if (!usesTextarea) {
    control.type = kind === 'checkbox' ? 'checkbox' : kind === 'csv' ? 'text' : kind;
  }

  if (kind === 'checkbox') {
    control.checked = Boolean(value);
  } else if (kind === 'csv') {
    control.value = Array.isArray(value) ? value.join(', ') : '';
  } else if (kind === 'lines') {
    control.value = Array.isArray(value) ? value.join('\n') : '';
    control.rows = name === 'architectureFlow' || name === 'highlights' ? 7 : 5;
  } else {
    control.value = value ?? '';
  }

  if (required && kind !== 'checkbox') control.required = true;
  if (name === 'sortOrder') {
    control.min = '0';
    control.max = '100000';
  }
  if (name === 'slug') control.pattern = '[a-z0-9]+(?:-[a-z0-9]+)*';
  if (limits[type]?.[name]) control.maxLength = limits[type][name];

  const caption=element('span','',pretty);
  if(required && kind!=='checkbox'){
    const star=element('span','required-mark',' *');
    star.setAttribute('aria-hidden','true');
    caption.append(star);
  }
  label.append(caption, control);
  if (name === 'architectureFlow') {
    label.append(element('small', 'admin-field-hint', 'One step per line. Maximum 8 steps, 160 characters each.'));
  } else if (name === 'keyMetrics') {
    label.append(element('small', 'admin-field-hint', 'One metric per line. Maximum 4 metrics, 120 characters each.'));
  } else if (name === 'highlights') {
    label.append(element('small', 'admin-field-hint', 'One contribution per line. Maximum 8 items, 300 characters each.'));
  } else if (name === 'technologies' && type === 'experiences') {
    label.append(element('small', 'admin-field-hint', 'Comma-separated. Maximum 15 technologies, 60 characters each.'));
  }
  return label;
}

function parseLineList(input) {
  return input.value
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function validateProject(values) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) return 'Use a lowercase hyphenated slug.';
  if (values.architectureFlow.length > 8) return 'Architecture flow supports up to 8 steps.';
  if (values.architectureFlow.some((step) => step.length > 160)) return 'Each architecture flow step must be 160 characters or fewer.';
  if (values.keyMetrics.length > 4) return 'Key metrics supports up to 4 badges.';
  if (values.keyMetrics.some((metric) => metric.length > 120)) return 'Each key metric must be 120 characters or fewer.';
  if (values.technologies.length > 15) return 'Technologies supports up to 15 items.';
  if (values.technologies.some((technology) => technology.length > 60)) return 'Each technology must be 60 characters or fewer.';
  for (const key of ['githubUrl', 'liveUrl', 'imageUrl']) {
    if (!isHttpsUrl(values[key])) return `${key} must use HTTPS.`;
  }
  return '';
}

function isHttpsUrl(value, required = false) {
  if (!value) return !required;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash && !url.port;
  } catch {
    return false;
  }
}

function validateBlog(values) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) return 'Use a lowercase hyphenated slug.';
  if (values.tags.length > 12) return 'Tags supports up to 12 items.';
  if (values.tags.some((tag) => tag.length > 50)) return 'Each tag must be 50 characters or fewer.';
  if (!isHttpsUrl(values.articleUrl, true)) return 'Article URL must use HTTPS.';
  if (!isHttpsUrl(values.coverImageUrl)) return 'Cover image URL must use HTTPS.';
  return '';
}

function validateExperience(values) {
  if (values.current && values.endDate) return 'Current experience must not have an end date.';
  if (!values.current && !values.endDate) return 'End date is required for past experience.';
  if (values.endDate && values.startDate && values.endDate < values.startDate) return 'End date cannot precede start date.';
  if (values.highlights.length > 8) return 'Highlights supports up to 8 items.';
  if (values.highlights.some((highlight) => highlight.length > 300)) return 'Each highlight must be 300 characters or fewer.';
  if (values.technologies.length > 15) return 'Technologies supports up to 15 items.';
  if (values.technologies.some((technology) => technology.length > 60)) return 'Each technology must be 60 characters or fewer.';
  return '';
}

function editorTitle(type, editing) {
  const label = type === 'projects' ? 'project' : type === 'experiences' ? 'experience' : 'article';
  return `${editing ? 'Edit' : 'Create'} ${label}`;
}

function editorHelp(type) {
  if (type === 'projects') return 'Publishing adds these details to my public case study.';
  if (type === 'experiences') return 'Published roles appear in my experience section and search results.';
  return 'Published articles appear in my writing section.';
}

function formValues(type, form) {
  const values = {};
  for (const [name, kind] of specs[type]) {
    const input = form.elements.namedItem(name);
    values[name] = kind === 'checkbox'
      ? input.checked
      : kind === 'number'
        ? Number(input.value)
        : kind === 'csv'
          ? input.value.split(',').map((value) => value.trim()).filter(Boolean)
          : kind === 'lines'
            ? parseLineList(input)
            : input.value;
  }
  if (type === 'experiences' && values.current) values.endDate = null;
  return values;
}

function showEditor(type, item = null) {
  const panel = byId('admin-editor-panel');
  const form = byId('admin-editor');
  byId('admin-editor-title').textContent = editorTitle(type, Boolean(item));
  byId('admin-editor-help').textContent = editorHelp(type);

  delete form.dataset.dirty;
  form.replaceChildren();
  form.className = 'admin-editor';
  const groups = type === 'projects'
    ? [['Case study',['slug','title','summary','description','problemStatement','architectureOverview','architectureFlow','keyMetrics']],
       ['Technology and links',['technologies','githubUrl','liveUrl']],['Screenshot',['imageUrl','imageAlt']],
       ['Publication',['sortOrder','published','featured']]]
    : type === 'experiences'
      ? [['Role',['role','company','employmentType','workMode','location','startDate','endDate','current']],
         ['Contributions',['summary','highlights','technologies']],['Publication',['sortOrder','published']]]
      : [['Article',['slug','title','excerpt','articleUrl','tags']],['Cover and publication',['coverImageUrl','coverImageAlt','published']]];
  for (const [title,names] of groups) {
    const fieldset = element('fieldset','desk-editor-group');
    fieldset.append(element('legend','',title));
    for (const name of names) {
      const [,kind,required] = specs[type].find(spec=>spec[0]===name);
      const label = field(type,name,kind,required,item?.[name] ?? (name==='sortOrder'?10:undefined));
      fieldset.append(label);
      if(name==='imageUrl'||name==='coverImageUrl') fieldset.append(assetPicker(label.querySelector('input')));
    }
    form.append(fieldset);
  }

  const actions = element('div', 'admin-editor-actions');
  const state=element('span','save-state',item?'Saved record':'New record');
  state.setAttribute('role','status');
  form.oninput=()=>{state.textContent='Unsaved changes';};
  actions.append(state);
  const save = element('button', 'button button--primary', 'Save changes');
  save.type = 'submit';
  actions.append(save, button('Cancel', async () => {
    if (form.dataset.dirty && !await confirmWorkspace('Discard my changes?', 'My last saved version will stay on my portfolio.', 'Discard changes')) return;
    delete form.dataset.dirty;
    panel.hidden = true;
    byId('admin-collection').hidden=false;
    byId('admin-section-title').focus();
  }));
  form.append(actions);
  panel.hidden = false;
  byId('admin-collection').hidden=true;

  editorSubmitController?.abort();
  editorSubmitController = new AbortController();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(type, form);

    const validationError = type === 'projects'
      ? validateProject(values)
      : type === 'experiences'
        ? validateExperience(values)
        : type === 'blog'
          ? validateBlog(values)
          : '';
    if (validationError) {
      state.textContent=validationError;
      status(validationError);
      return;
    }

    if (type === 'blog') values.publishedAt = item?.publishedAt || new Date().toISOString();

    save.disabled = true;
    save.textContent = 'Saving…';
    try {
      if (type === 'experiences') {
        if (item) await updateExperience(item.id, values);
        else await createExperience(values);
      } else if (item) {
        await putAdminItem(type, item.id, values);
      } else {
        await createAdminItem(type, values);
      }
      publicationChanged();
      delete form.dataset.dirty;
      panel.hidden = true;
      status('Changes saved to my portfolio.');
      await switchTab(type, false);
    } catch (error) {
      state.textContent=error.message;
      status(error.message);
    } finally {
      save.disabled = false;
      save.textContent = 'Save changes';
    }
  }, { signal: editorSubmitController.signal });

  byId('admin-editor-title').focus();
  window.scrollTo(0,0);
}

async function renderDashboard(request) {
  const overview = await getDashboard();
  if (request !== tabRequest) return;
  loadedSignature = JSON.stringify(overview);
  const grid = element('div', 'admin-stats');
  for (const [key, label] of Object.entries({
    totalProjects: 'Total projects',
    publishedBlogs: 'Published articles',
    unreadMessages: 'Unread messages',
    activeRateLimitBlocks: 'Active rate limits'
  })) {
    const destination = {totalProjects:'projects', publishedBlogs:'blog', unreadMessages:'messages'}[key];
    const stat = destination ? button('', () => {
      const filter = key==='unreadMessages' ? 'UNREAD' : key==='publishedBlogs' ? 'Published' : 'All';
      collectionPreferences.set(destination,{term:'',state:filter});
      switchTab(destination);
    }, 'admin-stat') : element('article', 'admin-stat');
    stat.append(element('strong', '', String(overview[key] ?? 0)), element('span', '', label));
    grid.append(stat);
  }
  const shortcuts = element('div', 'admin-shortcuts');
  for (const [type, label] of [['projects','New project'], ['experiences','Add experience'], ['blog','Draft article']]) {
    shortcuts.append(button(label, async () => {
      await switchTab(type);
      if (activeTab === type && !byId('dashboard-panel').hidden) showEditor(type);
    }, 'button button--secondary'));
  }
  const collection = byId('admin-collection');
  const cover = element('section','desk-cover');
  const photo = element('img');
  photo.src = './assets/mufaddal-by-the-fountain.webp'; photo.alt = '';
  const coverText = element('div');
  coverText.append(element('h2','','My homepage'),element('p','','Introduction, portrait, résumé, skills and learning update.'),
    button('Edit homepage',()=>switchTab('homepage'),'button button--primary'));
  cover.append(photo,coverText);
  const layout = element('div','desk-overview-grid');
  const side = element('div','desk-side');
  const inbox = element('section','desk-inbox');
  const inboxHeading = element('div','desk-section-head');
  inboxHeading.append(element('h2','','Guestbook'),button('Open inbox',()=>switchTab('messages'),'desk-action'));
  inbox.append(inboxHeading);
  side.append(cover,inbox);
  collection.append(grid,shortcuts,layout);
  const library = element('section','desk-library');
  const header = element('div','desk-section-head');
  header.append(element('h2','','My project library'),button('Manage projects',()=>switchTab('projects'),'desk-action'));
  library.append(header); layout.append(library,side);
  getAdminList('messages',0).then(page=>{
    if(request!==tabRequest)return;
    for(const message of (page.content||[]).slice(0,3)){
      const row=element('div','desk-inbox-row');
      row.append(element('strong','',message.subject||'Guestbook note'),element('small','',message.name||'Visitor'));
      inbox.append(row);
    }
    if(!page.content?.length)inbox.append(element('p','','My inbox is empty.'));
  }).catch(()=>{if(request===tabRequest)inbox.append(element('p','','Open the inbox to retry loading messages.'));});
  try {
    const result = await getAdminList('projects',0);
    if(request!==tabRequest) return;
    const previews = element('div','desk-previews');
    for(const project of (result.content || []).slice(0,4)){
      const tile = button('',async()=>{await switchTab('projects');if(activeTab==='projects')showEditor('projects',project);},'desk-tile');
      if(project.imageUrl && isHttpsUrl(project.imageUrl,true)){
        const image=element('img');image.src=project.imageUrl;image.alt='';tile.append(image);
      }
      tile.append(element('strong','',project.title),element('small','',project.published?'Published':'Draft'));
      previews.append(tile);
    }
    library.append(previews.childElementCount ? previews : element('p','','My published projects and drafts will appear here.'));
  } catch { if(request===tabRequest) library.append(element('p','','Project previews could not be loaded.')); }
}

async function renderProfile(request) {
  const profile = await getProfile();
  if (request !== tabRequest) return;
  const form = element('form', 'admin-editor');
  const fields = [
    'fullName',
    'brand',
    'tagline',
    'publicEmail',
    'phone',
    'location',
    'websiteUrl',
    'githubUrl',
    'linkedinUrl',
    'instagramHandle'
  ];

  for (const [legend,keys] of [['Identity',fields.slice(0,3)],['Contact and links',fields.slice(3)]]) {
    const group=element('fieldset','profile-group');
    group.append(element('legend','',legend));
    for (const key of keys) group.append(field('profile',key,
      key.endsWith('Url') ? 'url' : key==='publicEmail' ? 'email' : 'text',
      ['fullName','publicEmail','location'].includes(key),profile[key]));
    form.append(group);
  }

  const education = element('fieldset', 'admin-education');
  education.append(element('legend', '', 'Education'));
  const entries = element('div');
  const keys = ['qualification','institution','location','score'];
  const add = button('Add education', () => {addRow({});form.dispatchEvent(new Event('input',{bubbles:true}));}, 'button button--secondary');
  function addRow(entry) {
    const row = element('div', 'education-row');
    for (const key of keys) {
      const label = element('label', '', key[0].toUpperCase() + key.slice(1));
      const input = element('input');
      input.dataset.education = key;
      input.value = entry[key] || '';
      label.append(input);
      row.append(label);
    }
    row.append(button('Remove entry', () => { row.remove(); add.disabled = false;form.dispatchEvent(new Event('input',{bubbles:true})); }, 'button button--secondary'));
    entries.append(row);
    add.disabled = entries.children.length >= 12;
  }
  (profile.education || []).forEach(addRow);
  education.append(entries, add);
  form.append(education);

  const submit = element('button', 'button button--primary', 'Save my profile');
  submit.type = 'submit';
  const actions=element('div','admin-editor-actions');
  const state=element('span','save-state','My saved profile');
  state.setAttribute('role','status');
  form.oninput=()=>{state.textContent='Unsaved changes';};
  actions.append(state,submit);form.append(actions);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = {};
    fields.forEach((key) => { body[key] = form.elements.namedItem(key).value; });
    try {
      body.education = Array.from(entries.children, row => Object.fromEntries(
        Array.from(row.querySelectorAll('input'), input => [input.dataset.education, input.value.trim()])
      )).filter(entry => Object.values(entry).some(Boolean));
      for (const key of ['websiteUrl', 'githubUrl', 'linkedinUrl']) {
        if (!isHttpsUrl(body[key])) throw new Error(`${key} must use HTTPS`);
      }
      submit.disabled = true;
      submit.textContent='Saving…';
      await saveProfile(body);
      delete form.dataset.dirty;
      publicationChanged();
      state.textContent='Saved';
      status('My profile is saved.');
    } catch (error) {
      state.textContent=error.message;
      status(error.message);
    } finally { submit.disabled = false; submit.textContent='Save my profile'; }
  });
  byId('admin-collection').append(form);
}

async function switchTab(next, resetPage = true) {
  if (!tabs.includes(next)) return;
  const dirty = document.querySelector('#dashboard-panel form[data-dirty="true"]');
  if (dirty && !await confirmWorkspace('Discard my changes?', 'Leaving this section will discard my unsaved edits.', 'Discard changes')) return;
  if (dirty) delete dirty.dataset.dirty;
  if(next !== activeTab) status('');
  const request = ++tabRequest;
  byId('admin-updates').hidden = true;
  loadedSignature = '';
  activeTab = next;
  history.replaceState(null,'','#'+next);
  if (resetPage) window.scrollTo(0,0);
  byId('admin-collection').hidden=false;
  if (resetPage) currentPage = 0;

  document.querySelectorAll('[data-tab]').forEach((control) => {
    control.setAttribute('aria-current', control.dataset.tab === activeTab ? 'page' : 'false');
  });
  byId('admin-section-title').textContent = titles[activeTab];
  byId('admin-editor-panel').hidden = true;
  byId('admin-collection').replaceChildren();
  byId('admin-collection').setAttribute('aria-busy', 'true');

  try {
    if (activeTab === 'dashboard') await renderDashboard(request);
    else if (activeTab === 'homepage') await homepageEditor(()=>request===tabRequest,publicationChanged);
    else if (activeTab === 'profile') await renderProfile(request);
    else await loadList(activeTab, request);
    if (request === tabRequest) byId('admin-sync').textContent = 'Updated ' + new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  } catch (error) {
    if (request !== tabRequest) return;
    byId('admin-sync').textContent = 'Refresh failed';
    if (error.status === 401 || error.status === 403) {
      setAuthenticated(false);
      loginStatus('Session expired. Sign in again.');
      return;
    }
    status(error.message);
    byId('admin-collection').replaceChildren(pillCard('Data unavailable', 'Try refreshing the dashboard.'));
  } finally {
    if (request === tabRequest) byId('admin-collection').removeAttribute('aria-busy');
  }
}

async function checkUpdates() {
  if (document.hidden || updateCheckPending || !loadedSignature || byId('dashboard-panel').hidden
      || !byId('admin-editor-panel').hidden || ['profile','homepage'].includes(activeTab) || !byId('admin-updates').hidden) return;
  const request = tabRequest;
  updateCheckPending = true;
  try {
    const latest = activeTab === 'dashboard' ? await getDashboard() : await listResponse(activeTab);
    if (request === tabRequest && JSON.stringify(latest) !== loadedSignature) byId('admin-updates').hidden = false;
  } catch (error) {
    if (request === tabRequest && (error.status === 401 || error.status === 403)) {
      setAuthenticated(false);
      loginStatus('Session expired. Sign in again.');
    }
  } finally { updateCheckPending = false; }
}

async function start() {
  window.addEventListener('beforeunload', event => {
    if(document.querySelector('#dashboard-panel form[data-dirty="true"]')) {event.preventDefault();event.returnValue='';}
  });
  byId('dashboard-panel').addEventListener('input',event=>{
    const form=event.target.closest('form.admin-editor');
    if(form) form.dataset.dirty='true';
  });
  window.setInterval(checkUpdates, 60000);
  document.addEventListener('visibilitychange', checkUpdates);
  byId('admin-updates').addEventListener('click', () => switchTab(activeTab, false));
  initTheme();

  byId('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    loginStatus('Signing in…');
    const form = event.currentTarget;
    const data = new FormData(form);
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await login(String(data.get('username')), String(data.get('password')));
      form.reset();
      setAuthenticated(true);
      loginStatus('');
      const section = location.hash.slice(1);
      await switchTab(tabs.includes(section) ? section : 'dashboard');
    } catch (error) {
      loginStatus(error.status === 429
        ? 'Too many attempts. Try again later.'
        : 'Unable to sign in. Check credentials and connection.');
    } finally {
      submit.disabled = false;
    }
  });

  byId('back-to-list').addEventListener('click',()=>switchTab(activeTab,false));
  byId('admin-logout').addEventListener('click', async () => {
    const dirty = document.querySelector('#dashboard-panel form[data-dirty="true"]');
    if(dirty && !await confirmWorkspace('Sign out without saving?', 'My unsaved edits will be discarded.', 'Sign out')) return;
    if(dirty) delete dirty.dataset.dirty;
    try {
      await logout();
      setAuthenticated(false);
      loginStatus('Signed out.');
    } catch {
      setAuthenticated(false);
      loginStatus('Sign-out could not be confirmed. Close this browser tab and revoke the session if necessary.');
    }
  });

  byId('admin-refresh').addEventListener('click', () => switchTab(activeTab, false));

  try {
    await currentUser();
    setAuthenticated(true);
    const requested=location.hash.slice(1);
    await switchTab(tabs.includes(requested)?requested:'dashboard');
  } catch {
    setAuthenticated(false);
  }
}

start();
