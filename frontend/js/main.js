import { initSavedNotes, keepNote } from './guestbook.js';
import { ApiError, getBlogPosts, getExperiences, getPublicProfile, sendContact } from './api.js';
import { initCookieConsent, renderBlogPosts, renderEmpty, renderExperiences, renderSkeletons } from './ui.js?v=folio-1';
import { setAnalyticsConsent, trackPageView } from './analytics.js';
import { initTheme } from './theme.js?v=folio-1';
import { initSearch } from './search.js';
import { initFeedback } from './feedback.js';


let profileGeneration = 0;
async function populateProfile() {
  const generation = ++profileGeneration;
  try {
    const owner = await getPublicProfile();
    if (generation !== profileGeneration) return;
    const name = document.getElementById('owner-name');
    const tagline = document.getElementById('owner-tagline');
    if (name && owner.fullName) name.textContent = owner.fullName;
    if (tagline) tagline.textContent = owner.tagline || 'Full-stack developer';
    const brand = document.querySelector('[data-profile-brand]');
    if (brand) brand.textContent = owner.brand || 'MLB.';
    document.querySelectorAll('[data-profile-email]').forEach(link => {
      if (typeof owner.publicEmail === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner.publicEmail)) {
        link.textContent = owner.publicEmail; link.href = `mailto:${owner.publicEmail}`;
      }
    });
    document.querySelectorAll('[data-profile-location]').forEach(node => {
      if (owner.location) node.textContent = owner.location;
    });
    document.querySelectorAll('[data-profile-phone]').forEach(link => {
      link.hidden = true;
      if (typeof owner.phone === 'string' && /^[+0-9 ()-]{7,30}$/.test(owner.phone)) {
        link.hidden = false; link.textContent = owner.phone; link.href = `tel:${owner.phone.replace(/[^+0-9]/g,'')}`;
      }
    });
    const applyHttpsProfileLink = (selector, value) => {
      const links = document.querySelectorAll(selector);
      links.forEach(link => { link.hidden = true; });
      if (typeof value !== 'string') return;
      try {
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.username || url.password) return;
        links.forEach(link => { link.href = url.href; link.hidden = false; });
      } catch {
      }
    };
    applyHttpsProfileLink('[data-profile-github]', owner.githubUrl);
    applyHttpsProfileLink('[data-profile-linkedin]', owner.linkedinUrl);
    applyHttpsProfileLink('[data-profile-website]', owner.websiteUrl);
    const handle = (owner.instagramHandle || '').replace(/^@/,'');
    applyHttpsProfileLink('[data-profile-instagram]', /^[a-z0-9._]{1,30}$/i.test(handle) ? 'https://www.instagram.com/' + handle + '/' : '');
    const education = document.getElementById('education-list');
    if (education && Array.isArray(owner.education)) {
      const fragment = document.createDocumentFragment();
      owner.education.slice(0,12).forEach(entry => {
        const card = document.createElement('article'); card.className='skill-card';
        const heading=document.createElement('h3');heading.textContent=entry.qualification || 'Education';
        const body=document.createElement('p');body.textContent=[entry.institution,entry.location,entry.score].filter(Boolean).join(' · ');
        card.append(heading,body);fragment.append(card);
      }); education.replaceChildren(fragment);
      if (!owner.education.length) education.textContent = 'Education details will appear here.';
    }
  } catch {  }
}

function initNavigation() {
  const toggle = document.getElementById('nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;
  const close = () => { toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); };
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  });
  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', close));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      close();
      toggle.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) close();
  });
}

let sectionGeneration = 0;
async function populateSections() {
  const generation = ++sectionGeneration;
  const experience = document.getElementById('experience-list');
  const blog = document.getElementById('blog-list');
  if (experience) {
    renderSkeletons(experience, 1);
    getExperiences().then((data) => generation === sectionGeneration && renderExperiences(experience, data))
      .catch(() => generation === sectionGeneration && renderEmpty(experience, 'Unable to load experience',
        'The experience feed is temporarily unavailable. Please try again later.', '!'));
  }
  const writingLinks = document.querySelectorAll('[data-writing-link]');
  if (blog || writingLinks.length) {
    getBlogPosts(blog ? 24 : 1).then((posts) => {
      if (generation !== sectionGeneration) return;
      if (!Array.isArray(posts) || !posts.length) {
        if (blog) { blog.replaceChildren(); document.getElementById('blog').hidden = true; }
        writingLinks.forEach(link => { link.hidden = true; });
        return;
      }
      if (blog) {
        renderBlogPosts(blog, posts);
        document.getElementById('blog').hidden = false;
        if (location.hash === '#blog') document.getElementById('blog').scrollIntoView();
      }
      writingLinks.forEach(link => { link.hidden = false; });
    }).catch(() => { /* Writing becomes visible once published articles are available. */ });
  }
}

function initForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const status = document.getElementById('form-status');
  const submit = form.querySelector('[type="submit"]');
  const keys = ['name', 'email', 'subject', 'message', 'privacyAccepted'];
  const errorFor = (key) => document.getElementById(`${key}-error`);
  const showError = (key, message) => {
    const field = form.elements.namedItem(key);
    if (field) field.setAttribute('aria-invalid', message ? 'true' : 'false');
    const output = errorFor(key);
    if (output) output.textContent = message || '';
  };
  const validate = (values) => {
    const errors = {};
    if (!values.name.trim() || values.name.length > 100) errors.name = 'Enter your name (100 characters maximum).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) || values.email.length > 254)
      errors.email = 'Enter a valid email address.';
    if (!values.subject.trim() || values.subject.length > 150) errors.subject = 'Enter a subject (150 characters maximum).';
    if (!values.message.trim() || values.message.length > 5000) errors.message = 'Enter a message (5,000 characters maximum).';
    if (!values.privacyAccepted) errors.privacyAccepted = 'Please accept the privacy policy.';
    return errors;
  };
  const valuesFromForm = () => ({
    name: form.elements.namedItem('name').value,
    email: form.elements.namedItem('email').value.trim(),
    subject: form.elements.namedItem('subject').value.trim() || 'Guestbook note',
    message: form.elements.namedItem('message').value,
    website: form.elements.namedItem('website').value,
    privacyAccepted: form.elements.namedItem('privacyAccepted').checked
  });
  keys.forEach((key) => {
    const field = form.elements.namedItem(key);
    field.addEventListener(key === 'privacyAccepted' ? 'change' : 'input', () => showError(key, ''));
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    status.textContent = '';
    status.className = 'form-status';
    keys.forEach((key) => showError(key, ''));
    const data = valuesFromForm();
    const errors = validate(data);
    if (Object.keys(errors).length) {
      Object.entries(errors).forEach(([key, message]) => showError(key, message));
      status.textContent = 'Please correct the highlighted fields.';
      status.classList.add('form-status--error');
      form.elements.namedItem(Object.keys(errors)[0]).focus();
      return;
    }
    const keepCopy = form.elements.namedItem('keepCopy').checked;
    submit.disabled = true;
    submit.textContent = 'Sending your note…';
    try {
      const response = await sendContact(data);
      const reference = typeof response?.referenceId === 'string' ? response.referenceId : '';
      const url = new URL('./thank-you.html', window.location.href);
      if (reference) url.searchParams.set('reference', reference);
      if (reference && keepCopy) keepNote(data.name.trim(), data.message.trim());
      form.reset();
      location.assign(url.href);
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors) {
        Object.entries(error.fieldErrors).forEach(([key, message]) => {
          if (keys.includes(key)) showError(key, message);
        });
      }
      status.textContent = error.status === 429
        ? 'Too many messages right now. Please try again later.'
        : (error.message || 'Unable to submit your message.');
      status.classList.add('form-status--error');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Send my note ↗';
    }
  });
}

function initReceipt() {
  const receipt = document.getElementById('receipt-reference');
  if (!receipt) return;
  const reference = new URLSearchParams(location.search).get('reference');
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reference || '')) return;
  receipt.textContent = reference;
  receipt.parentElement.hidden = false;
  document.getElementById('receipt-detail').textContent = 'Your message was received. Save this reference for any follow-up.';
  const copy = document.getElementById('copy-reference');
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    const status = document.getElementById('copy-status');
    try {
      await navigator.clipboard.writeText(reference);
      status.textContent = 'Reference copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(receipt);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Reference selected. Use your device’s copy command.';
    }
  });
}

function initLegalContents() {
  const links = [...document.querySelectorAll('.legal-toc ol a[href^="#"]')];
  if (!links.length) return;
  const entries = links.map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
    .filter(entry => entry.section);
  let current;
  let scheduled = false;
  const update = () => {
    scheduled = false;
    const readingLine = Math.max(112, window.innerHeight * .22);
    let active = null;
    for (const entry of entries) {
      const bounds = entry.section.getBoundingClientRect();
      if (bounds.top > readingLine) break;
      if (bounds.bottom > 0) active = entry.link;
    }
    if (active === current) return;
    current?.removeAttribute('aria-current');
    active?.setAttribute('aria-current', 'location');
    current = active;
  };
  const schedule = () => {
    if (!scheduled) requestAnimationFrame(update);
    scheduled = true;
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

function initWorkspaceMotion() {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      target.classList.add('workspace-enter');
      observer.unobserve(target);
    });
  }, { threshold: .12 });
  document.querySelectorAll('.section-head, .contact-intro, .profile-summary__card, .legal-section h2').forEach((element) => observer.observe(element));
}

const base = document.querySelector('base')?.href;
if (base && ['studio', 'studio/index.html'].some(path => location.pathname.replace(/\/$/, '') === new URL(path, base).pathname)) {
  location.replace(base + location.search + location.hash);
}
initTheme();
initWorkspaceMotion();
initLegalContents();
initSearch();
initFeedback();
initNavigation();
populateSections();
populateProfile();
function refreshPublishedContent() {
  populateProfile();
  populateSections();
  window.dispatchEvent(new Event('portfolio-refresh'));
}
window.addEventListener('storage', event => {
  if (event.key === 'mlb-publication' && !document.hidden) refreshPublishedContent();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshPublishedContent();
});
initSavedNotes();
initForm();
initReceipt();
initCookieConsent((accepted) => { setAnalyticsConsent(accepted); trackPageView(); });
const year = document.getElementById('copyright-year');
if (year) year.textContent = String(new Date().getFullYear());
