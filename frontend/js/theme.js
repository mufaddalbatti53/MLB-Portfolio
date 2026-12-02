const THEME_IDS = ['paper', 'dusk', 'dark'];

export function initTheme() {
  if (!THEME_IDS.includes(document.documentElement.dataset.theme)) {
    document.documentElement.dataset.theme = 'paper';
  }
  window.MLBTheme?.sync();
}
