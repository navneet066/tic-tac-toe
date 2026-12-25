/**
 * Tic-Tac-Pop! Themes, Piece Skins & Trophies Catalog
 */

export const THEMES = [
  {
    id: 'citrus',
    name: 'Pop Citrus',
    preview: ['#FFF7EB', '#FF4D6D', '#00B4D8', '#FFB703'],
  },
  {
    id: 'berry',
    name: 'Berry Carnival',
    preview: ['#FFF2F6', '#E11D74', '#2563EB', '#FACC15'],
  },
  {
    id: 'matcha',
    name: 'Matcha Arcade',
    preview: ['#F0FDF4', '#FF6B35', '#059669', '#F59E0B'],
  },
  {
    id: 'ocean',
    name: 'Ocean Fiesta',
    preview: ['#EFF8FF', '#FF595E', '#1982C4', '#8AC926'],
  },
];

export const SKINS = [
  {
    id: 'classic',
    name: 'Classic Pop',
    type: 'svg',
    xLabel: 'X',
    oLabel: 'O',
    preview: '✕ / ○',
  },
  {
    id: 'space',
    name: 'Cosmic',
    type: 'emoji',
    x: '🚀',
    o: '🪐',
    xLabel: 'Rocket',
    oLabel: 'Planet',
    preview: '🚀 / 🪐',
  },
  {
    id: 'foodie',
    name: 'Snack Fight',
    type: 'emoji',
    x: '🍕',
    o: '🍩',
    xLabel: 'Pizza',
    oLabel: 'Donut',
    preview: '🍕 / 🍩',
  },
  {
    id: 'pets',
    name: 'Cute Pets',
    type: 'emoji',
    x: '🐱',
    o: '🐶',
    xLabel: 'Cat',
    oLabel: 'Dog',
    preview: '🐱 / 🐶',
  },
  {
    id: 'elements',
    name: 'Fire & Ice',
    type: 'emoji',
    x: '🔥',
    o: '❄️',
    xLabel: 'Fire',
    oLabel: 'Ice',
    preview: '🔥 / ❄️',
  },
];

export const TROPHIES = [
  {
    id: 'first_win',
    icon: '🎉',
    name: 'First Pop!',
    desc: 'Win your very first match',
  },
  {
    id: 'hot_streak',
    icon: '🔥',
    name: 'On Fire!',
    desc: 'Reach a 3-win streak',
  },
  {
    id: 'infinity_master',
    icon: '♾️',
    name: 'Infinity Mind',
    desc: 'Win a match in Infinity mode',
  },
  {
    id: 'mega_champ',
    icon: '🟦',
    name: 'Mega Tactician',
    desc: 'Win a match on the 4×4 Mega board',
  },
  {
    id: 'speed_demon',
    icon: '⚡',
    name: 'Lightning Thumb',
    desc: 'Win a match in Speed Blitz mode',
  },
  {
    id: 'power_play',
    icon: '💥',
    name: 'Power Player',
    desc: 'Win a match after using a Power-Up',
  },
  {
    id: 'turbo_challenger',
    icon: '🤖',
    name: 'Turbo Rival',
    desc: 'Draw or defeat Turbo (Unbeatable AI)',
  },
  {
    id: 'party_mode',
    icon: '👥',
    name: 'Couch Rivals',
    desc: 'Finish a 2-Player Pass & Play match',
  },
  {
    id: 'online_match',
    icon: '🌐',
    name: 'Global Rival',
    desc: 'Finish an Online Room match with a friend',
  },
];

export function getSkinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

export function renderMarkMarkup(player, skinId) {
  const skin = getSkinById(skinId);
  if (skin.type === 'emoji') {
    const glyph = player === 'X' ? skin.x : skin.o;
    return `<span class="mark-emoji" aria-hidden="true">${glyph}</span>`;
  }

  if (player === 'X') {
    return `
      <svg class="mark-svg mark-x" viewBox="0 0 100 100" aria-hidden="true">
        <line class="stroke-1" x1="22" y1="22" x2="78" y2="78" />
        <line class="stroke-2" x1="78" y1="22" x2="22" y2="78" />
      </svg>`;
  }

  return `
    <svg class="mark-svg mark-o" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="stroke-1" cx="50" cy="50" r="30" />
    </svg>`;
}
