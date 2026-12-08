export const playgroundDefaults = {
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

export const sections = [
  {title:'Introduction', fields:[
    ['availability','Availability', '.available'],
    ['intro','Introduction paragraph','.intro .summary'],
    ['resumeUrl','Résumé link','.connect','href']
  ]},
  {title:'Portrait card', fields:[
    ['portraitUrl','Portrait image','#picture img','src'],
    ['portraitAlt','Portrait description','#picture img','alt'],
    ['photoNote','Handwritten note','.margin-note'],
    ['flipNote','Back of the card','#backNote p']
  ]},
  {title:'Learning update', fields:[
    ['learning','Learning paragraph','.learning-note p'],
    ['learningPhotoUrl','Casual photo','.learning-photo','src'],
    ['learningPhotoAlt','Casual photo description','.learning-photo','alt']
  ]},
  {title:'API playground', fields:[
    ['overviewJson','Overview response','overview','json'],
    ['backendJson','Backend response','?focus=backend','json'],
    ['nowJson','Learning response','?focus=now','json']
  ]},
  {title:'Contact', fields:[['contactIntro','Invitation to write','.contactGrid > div:first-child > p']]}
];

export const defaultStack = [
  {label:'Java 21', description:'Java 21 and Spring Boot for the API behind this site. MERN for the WGS Payment Tracker. React and FastAPI for CompliScan.'},
  {label:'Spring Boot', description:'Spring Boot runs the API behind this portfolio.'},
  {label:'MongoDB', description:'MongoDB stores the case studies and private notes for this site.'},
  {label:'React', description:'I used React for CompliScan and the WGS Payment Tracker.'},
  {label:'Node.js', description:'Node and Express run the API for the WGS Payment Tracker.'},
  {label:'JavaScript', description:'I used JavaScript for the forms and validation in WGS Order Processing.'}
];

export function readDefaults(root) {
  const fields = {};
  for (const section of sections) {
    for (const [key,,selector,attribute] of section.fields) {
      if (attribute === 'json') {
        fields[key] = JSON.stringify(playgroundDefaults[selector],null,2);
        continue;
      }
      const node = root.querySelector(selector);
      fields[key] = attribute ? node.getAttribute(attribute) : node.textContent;
    }
  }
  const skills = Array.from(root.querySelectorAll('#expertise dl > div'), row => ({
    label:row.querySelector('dt').textContent, description:row.querySelector('dd').textContent
  }));
  return {fields, skills, stack:defaultStack};
}

let defaults;
export let activeStack = defaultStack;
export let activePlayground = {...playgroundDefaults};
export function applyHomepage(content) {
  if (!document.querySelector('.intro .summary')) return;
  defaults ||= readDefaults(document);
  for (const section of sections) {
    for (const [key,,selector,attribute] of section.fields) {
      if (attribute === 'json') {
        try { activePlayground[selector] = JSON.parse(content?.fields?.[key] || defaults.fields[key]); }
        catch { activePlayground[selector] = playgroundDefaults[selector]; }
        continue;
      }
      const node = document.querySelector(selector);
      let value = content?.fields?.[key] || defaults.fields[key];
      if (key.endsWith('Url') && value !== defaults.fields[key]) {
        try { if (new URL(value).protocol !== 'https:') value = defaults.fields[key]; }
        catch { value = defaults.fields[key]; }
      }
      if (attribute) {
        if (node.getAttribute(attribute) !== value) node.setAttribute(attribute,value);
      } else if (key === 'photoNote') {
        node.dataset.noteText = value;
        const note = document.createElement('span');
        note.textContent = value;
        node.replaceChildren(note);
      } else if (key === 'intro') {
        const phrases = /\b(full-stack apps|real clients)\b/gi;
        const used = new Set();
        node.replaceChildren(...value.split(phrases).map((part, index) => {
          const phrase = part.toLowerCase();
          if (index % 2 === 0 || used.has(phrase)) return part;
          used.add(phrase);
          const mark = document.createElement('mark');
          mark.textContent = part;
          return mark;
        }));
      } else node.textContent = value;
    }
  }
  const skills = content?.skills?.length ? content.skills : defaults.skills;
  document.querySelector('#expertise dl').replaceChildren(...skills.map(entry => {
    const row = document.createElement('div');
    const title = document.createElement('dt');
    const detail = document.createElement('dd');
    title.textContent = entry.label;
    detail.textContent = entry.description;
    row.append(title,detail);
    return row;
  }));
  activeStack = content?.stack?.length ? content.stack : defaultStack;
  document.dispatchEvent(new Event('portfolio-homepage'));
}
