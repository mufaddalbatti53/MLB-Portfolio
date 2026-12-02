const storageKey = 'mlb-studio-guestbook';
const dateFormat = new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeZone: 'Asia/Kolkata'});

function savedNotes() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey));
    if (!Array.isArray(entries)) return [];
    return entries.filter(entry => entry && typeof entry.name === 'string' && typeof entry.note === 'string'
      && Number.isFinite(entry.at) && Number.isFinite(new Date(entry.at).getTime())).slice(0, 50);
  } catch { return []; }
}

export function keepNote(name, note) {
  try {
    const entries = [{name, note, at: Date.now()}, ...savedNotes()].slice(0, 50);
    localStorage.setItem(storageKey, JSON.stringify(entries));
  } catch { /* A storage restriction must not interrupt delivery of the server receipt. */ }
}

export function initSavedNotes() {
  const panel = document.getElementById('saved-notes');
  if (!panel) return;
  const list = document.getElementById('notes');
  const render = () => {
    const entries = savedNotes();
    list.replaceChildren();
    for (const {name, note, at} of entries) {
      const item = document.createElement('li');
      const author = document.createElement('strong');
      author.textContent = name;
      const date = document.createElement('small');
      date.textContent = dateFormat.format(at);
      const message = document.createElement('p');
      message.textContent = note;
      item.append(author, date, message);
      list.append(item);
    }
    panel.hidden = entries.length === 0;
  };
  render();
  window.addEventListener('pageshow', render);
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) render();
  });
}

