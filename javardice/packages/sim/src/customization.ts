// ============================================================
// JAVARDICE - Customizacao de personagens (8 chapeus, 8 cores)
// ============================================================

export interface HatDef {
  id: string;
  name: string;
  icon: string;
}

export const HATS: HatDef[] = [
  { id: 'none', name: 'Careca', icon: '😎' },
  { id: 'cone', name: 'Cone', icon: '🚧' },
  { id: 'crown', name: 'Coroa', icon: '👑' },
  { id: 'jester', name: 'Bobo', icon: '🃏' },
  { id: 'knight', name: 'Elmo', icon: '⚔️' },
  { id: 'wizard', name: 'Mago', icon: '🧙' },
  { id: 'chef', name: 'Chef', icon: '👨‍🍳' },
  { id: 'tophat', name: 'Cartola', icon: '🎩' },
];

export const COLORS: string[] = [
  '#e6194B',
  '#3cb44b',
  '#4363d8',
  '#f58231',
  '#911eb4',
  '#42d4f4',
  '#f032e6',
  '#bfef45',
];

export function sanitizeHat(id: unknown): string {
  const s = String(id ?? 'none');
  return HATS.some(h => h.id === s) ? s : 'none';
}

export function sanitizeColor(c: unknown, slot = 0): string {
  const s = String(c ?? '');
  return /^#[0-9A-Fa-f]{6}$/.test(s) ? s : COLORS[Math.abs(slot) % COLORS.length];
}
