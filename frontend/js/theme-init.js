(() => {
  const MODES = [
    { id: 'paper', label: 'Paper', icon: '☀', scheme: 'light', color: '#FAF8F5' },
    { id: 'dusk', label: 'Velvet', icon: '◐', scheme: 'dark', color: '#30232E' },
    { id: 'dark', label: 'Pine', icon: '☾', scheme: 'dark', color: '#132321' }
  ];

  const modeFor = (value) => MODES.find((mode) => mode.id === value) || MODES[0];
  const nextMode = (value) => {
    const index = MODES.findIndex((mode) => mode.id === value);
    return MODES[(index + 1 + MODES.length) % MODES.length];
  };

  const sync = () => {
    const current = modeFor(document.documentElement.dataset.theme);
    const next = nextMode(current.id);
    document.querySelectorAll('[data-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === current.id));
    });
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = current.color;

    document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
      button.dataset.themeCurrent = current.id;
      button.setAttribute('aria-label', `Theme: ${current.label}. Switch to ${next.label}.`);
      button.title = `Theme: ${current.label} · Next: ${next.label}`;
      const icon = button.querySelector('[data-theme-icon]');
      const caption = button.querySelector('[data-theme-caption]');
      if (icon) icon.textContent = current.icon;
      if (caption) caption.textContent = current.label;
    });

  };

  const apply = (value, persist = false) => {
    const current = modeFor(value);
    document.documentElement.dataset.theme = current.id;
    if (persist) {
      try { localStorage.setItem('mlb-theme', current.id); } catch { }
    }
    sync();
  };

  let preference = null;
  try { preference = localStorage.getItem('mlb-theme'); } catch { }
  if (!preference) {
    try { preference = JSON.parse(localStorage.getItem('mlb-studio-theme')); } catch { }
  }
  apply(preference);
  window.addEventListener('storage', event => {
    if (event.key === 'mlb-theme') apply(event.newValue);
  });

  document.addEventListener('click', (event) => {
    const choice = event.target.closest?.('[data-mode]');
    if (choice) { apply(choice.dataset.mode, true); return; }
    const toggle = event.target.closest?.('[data-theme-toggle]');
    if (toggle) {
      apply(nextMode(document.documentElement.dataset.theme).id, true);
      return;
    }

  });

  document.addEventListener('DOMContentLoaded', sync, { once: true });
  window.MLBTheme = { apply, sync, modes: MODES.map(({ id, label }) => ({ id, label })) };
})();
