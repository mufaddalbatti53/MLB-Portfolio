import { getProject } from './api.js';

const create = (tag, className = '', text = '') => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== '') el.textContent = String(text);
  return el;
};

const append = (parent, ...children) => {
  parent.append(...children);
  return parent;
};

function validatedUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function externalLink(url, text, className = '') {
  const target = validatedUrl(url);
  if (!target) return null;
  const anchor = create('a', className, text);
  anchor.href = target;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

export function projectScreenshot(project) {
  const url = validatedUrl(project.imageUrl);
  if (!url) return null;
  const image = create('img', 'work-preview');
  const assetBase = 'https://mufaddalbatti53.github.io/MLB-Portfolio/assets/work/';
  image.src = url.startsWith(assetBase) ? './assets/work/' + url.slice(assetBase.length) : url;
  image.alt = project.imageAlt || project.title + ' screenshot';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('error', () => image.remove(), {once:true});
  return image;
}

export function renderSkeletons(container, count) {
  container.replaceChildren();
  for (let i = 0; i < count; i += 1) {
    const card = create('div', 'skeleton-card');
    card.setAttribute('aria-hidden', 'true');
    append(card,
      create('div', 'skeleton-block skeleton-card__image'),
      create('div', 'skeleton-block skeleton-card__line'),
      create('div', 'skeleton-block skeleton-card__line skeleton-card__line--short'));
    container.append(card);
  }
  container.setAttribute('aria-busy', 'true');
}

export function renderEmpty(container, heading, detail, glyph = '{}') {
  const panel = create('div', 'empty-state');
  append(panel,
    create('span', 'empty-state__icon', glyph),
    create('h3', '', heading),
    create('p', '', detail));
  container.replaceChildren(panel);
  container.removeAttribute('aria-busy');
}

function tagsRow(values) {
  const row = create('div', 'tags');
  (Array.isArray(values) ? values : []).slice(0, 15).forEach((value) => {
    row.append(create('span', 'tag', value));
  });
  return row;
}

function parseDate(value) {
  if (typeof value !== 'string') return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthLabel(value) {
  const date = parseDate(value);
  return date
    ? new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)
    : '';
}

function workModeLabel(value) {
  if (typeof value !== 'string') return '';
  const match = value.match(/\(([^)]+)\)/);
  return match ? match[1] : value;
}

export function renderExperiences(container, experiences) {
  if (!Array.isArray(experiences) || experiences.length === 0) {
    renderEmpty(container, 'Experience details coming soon',
      'There are no published experience entries yet.', '↗');
    return;
  }

  const timeline = create('div', 'experience-timeline');
  experiences.forEach((experience) => {
    const card = create('article', 'experience-card');
    const marker = create('span', 'experience-card__marker');
    marker.setAttribute('aria-hidden', 'true');

    const header = create('div', 'experience-card__header');
    const heading = create('div');
    append(heading,
      create('h3', '', experience.role || 'Role'),
      create('span', 'experience-company', experience.company || 'Company'));
    header.append(heading);

    const meta = create('div', 'experience-meta');
    const start = monthLabel(experience.startDate);
    const end = experience.current ? 'Present' : monthLabel(experience.endDate);
    const period = [start,end].filter(Boolean).join(' to ').replace(/^(\w+) (\d{4}) to (\w+) \2$/, '$1 to $3 $2');
    const mode = experience.workMode?.startsWith('Remote') ? 'Remote' : workModeLabel(experience.workMode);
    meta.textContent = [period, mode || experience.location].filter(Boolean).join(' · ');
    card.append(marker, header, meta);
    if (experience.summary) card.append(create('p', 'experience-summary', experience.summary));

    const highlights = Array.isArray(experience.highlights)
      ? experience.highlights.filter((value) => typeof value === 'string' && value.trim()).slice(0, 8)
      : [];
    let reflection;
    if (highlights.length) {
      const studio = experience.company === 'Web Graphics Studio';
      const list = create(studio ? 'div' : 'ul', 'experience-highlights');
      const gallery = create('div', 'internship-products');
      const products = studio ? [
        ['Nazafat','https://nazafat.webgraphicsstudio.in/','nazafat','Nazafat community application selection page'],
        ['WGS Order Processing','https://oder.webgraphicsstudio.in/','orders','Order processing workflow from production to billing',['HTML','CSS','JavaScript']],
        ['WGS Payment Tracker','https://payment.webgraphicsstudio.in/','payment','WGS Payment Tracker welcome screen',['MongoDB','Express','React','Node.js']]
      ] : [];
      for (const value of highlights) {
        if (products.length && (value.startsWith('Before this internship I mostly built clones.') || value === 'Building for clients taught me to listen before I started coding.')) {
          reflection = create('p', 'internship-reflection');
          reflection.dataset.noteText = value;
          reflection.append(create('span', '', value));
          continue;
        }
        const item = create(studio ? 'p' : 'li');
        const product = products.find(([name]) => value.includes(name));
        if (product) {
          const [name, url, file, alt, technologies] = product;
          const link = externalLink(url, '', 'internship-product');
          const img = create('img', 'work-preview');
          img.src = './assets/work/' + file + '.webp';
          img.alt = alt;
          img.loading = 'lazy';
          link.append(img, create('strong','',name), create('span','',value));
          if (technologies) link.append(tagsRow(technologies));
          gallery.append(link);
          continue;
        }
        item.textContent = value;
        list.append(item);
      }
      // TODO(mufaddal): Nazafat stack/role.
      // TODO(mufaddal): Tracker purpose/role.
      if (gallery.childElementCount) card.append(gallery);
      if (list.childElementCount) card.append(list);
    }

    if (experience.company !== 'Web Graphics Studio') card.append(tagsRow(experience.technologies));
    if (reflection) card.append(reflection);
    timeline.append(card);
  });

  container.replaceChildren(timeline);
  container.removeAttribute('aria-busy');
}

let caseStudyListenersBound = false;
let caseStudyTrigger = null;

function caseStudyHash(slug) {
  return `#project-${slug}`;
}

function projectSlugFromHash() {
  const match = location.hash.match(/^#project-([a-z0-9]+(?:-[a-z0-9]+)*)$/);
  return match ? match[1] : null;
}

function caseStudySection(title, text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const section = create('section', 'case-study-section');
  append(section, create('h3', '', title), create('p', '', text));
  return section;
}

function architectureFlow(values) {
  const steps = Array.isArray(values) ? values.filter((value) => typeof value === 'string' && value.trim()).slice(0, 8) : [];
  if (!steps.length) return null;

  const section = create('section', 'case-study-section');
  section.append(create('h3', '', 'How it works'));
  const list = create('ol', 'architecture-flow');
  steps.forEach((step, index) => {
    const item = create('li', 'architecture-flow__step');
    const marker = create('span', 'architecture-flow__marker', String(index + 1).padStart(2, '0'));
    marker.setAttribute('aria-hidden', 'true');
    item.append(marker, create('span', 'architecture-flow__text', step));
    list.append(item);
  });
  section.append(list);
  return section;
}

export const shortlistRecognition = 'Shortlisted in the internal hackathon for SIH 2026';

function metricGrid(values) {
  const metrics = Array.isArray(values) ? values.filter((value) => typeof value === 'string' && value.trim()).slice(0, 4) : [];
  if (!metrics.length) return null;

  const section = create('section', 'case-study-section');
  section.append(create('h3', '', 'What the workflow does'));
  const grid = create('div', 'case-study-metrics');
  metrics.forEach((metric) => grid.append(create('span', 'case-study-metric', metric)));
  section.append(grid);
  return section;
}

function renderCaseStudy(project) {
  const content = document.getElementById('case-study-content');
  const title = document.getElementById('case-study-title');
  if (!content || !title) return;

  title.textContent = project.title || 'Project case study';
  content.replaceChildren();

  const intro = create('div', 'case-study-intro');
  intro.append(create('p', 'case-study-kicker', 'Case study'));
  const metrics = Array.isArray(project.keyMetrics) ? project.keyMetrics : [];
  if (metrics.includes(shortlistRecognition)) {
    intro.append(create('strong', 'recognition', shortlistRecognition));
  }
  intro.append(create('p', 'case-study-summary', project.summary || 'Project overview'));
  const image = projectScreenshot(project);
  if (image) intro.append(image);
  content.append(intro);

  const problem = caseStudySection('The problem', project.problemStatement || project.description);
  if (problem) content.append(problem);

  const architecture = caseStudySection('Approach', project.architectureOverview || project.description);
  if (architecture) content.append(architecture);

  if (['mlb-full-stack-portfolio','complisca-prototype'].includes(project.slug)) {
    // TODO(mufaddal): Confirm difficulty drafts.
    const challenge = caseStudySection('What was hard', project.description);
    if (challenge) content.append(challenge);
  }
  const flow = architectureFlow(project.architectureFlow);
  if (flow) content.append(flow);

  const workflow = metricGrid(metrics.filter(metric => metric !== shortlistRecognition));
  if (workflow) content.append(workflow);

  const stack = Array.isArray(project.technologies) && project.technologies.length
    ? append(create('section', 'case-study-section'), create('h3', '', 'Tech Stack'), tagsRow(project.technologies))
    : null;
  if (stack) content.append(stack);

  const actions = create('div', 'case-study-actions');
  const live = externalLink(project.liveUrl, 'Open Live Demo ↗', 'button button--primary');
  const github = externalLink(project.githubUrl, 'View GitHub ↗', 'button button--secondary');
  if (live) actions.append(live);
  if (github) actions.append(github);
  if (actions.childElementCount) content.append(actions);
}

export function openCaseStudy(project, updateHash = true, trigger = null) {
  const dialog = document.getElementById('project-case-study');
  if (!dialog) return;
  caseStudyTrigger = trigger || document.activeElement;
  renderCaseStudy(project);
  if (updateHash && location.hash !== caseStudyHash(project.slug)) {
    history.pushState(null, '', caseStudyHash(project.slug));
  }
  if (!dialog.open) dialog.showModal();
}

export async function openCaseStudyFromHash() {
  const dialog = document.getElementById('project-case-study');
  const slug = projectSlugFromHash();
  if (!slug) {
    if (dialog?.open) dialog.close();
    return;
  }
  try {
    const project = await getProject(slug);
    if (projectSlugFromHash() === slug) openCaseStudy(project, false);
  } catch { if (dialog?.open && projectSlugFromHash() === slug) dialog.close(); }
}

export function bindCaseStudyDialog() {
  if (caseStudyListenersBound) return;
  const dialog = document.getElementById('project-case-study');
  if (!dialog) return;
  caseStudyListenersBound = true;

  document.querySelectorAll('[data-close-case-study]').forEach((button) => {
    button.addEventListener('click', () => dialog.close());
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (projectSlugFromHash()) {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    }
    if (caseStudyTrigger?.isConnected) caseStudyTrigger.focus();
    caseStudyTrigger = null;
  });
  window.addEventListener('hashchange', openCaseStudyFromHash);
}

export function renderBlogPosts(container, posts) {
  if (!Array.isArray(posts) || posts.length === 0) {
    renderEmpty(container, 'Articles are on their way',
      'There are no published articles yet.', '✎');
    return;
  }

  const fragment = document.createDocumentFragment();
  posts.forEach((post) => {
    const card = create('article', 'blog-card');
    const date = post.publishedAt ? new Date(post.publishedAt) : null;
    const dateText = date && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
      : 'Article';
    append(card,
      create('div', 'workspace-card-label', 'docs / article'),
      create('span', 'blog-card__date', dateText),
      create('h3', '', post.title || 'Untitled article'),
      create('p', '', post.excerpt || ''),
      tagsRow(post.tags));
    const link = externalLink(post.articleUrl, 'Read article ↗', 'blog-card__link');
    if (link) card.append(link);
    fragment.append(card);
  });

  container.replaceChildren(fragment);
  container.removeAttribute('aria-busy');
}

export function initCookieConsent(onChange) {
  const banner = document.getElementById('cookie-banner');
  if (!banner) return;

  let existing = null;
  try {
    existing = localStorage.getItem('mlb-analytics-consent');
  } catch {
    existing = null;
  }

  if (existing === 'accepted' || existing === 'rejected') {
    onChange(existing === 'accepted');
    return;
  }

  banner.hidden = false;
  for (const button of banner.querySelectorAll('[data-consent]')) {
    button.addEventListener('click', () => {
      const accepted = button.dataset.consent === 'accepted';
      try {
        localStorage.setItem('mlb-analytics-consent', accepted ? 'accepted' : 'rejected');
      } catch {
      }
      banner.hidden = true;
      onChange(accepted);
    });
  }
}
