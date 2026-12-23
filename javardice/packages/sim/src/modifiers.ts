// ============================================================
// JAVARDICE - Modifiers ativos (fisica real + etiquetas PT-PT)
// ============================================================

export interface ModifierEffects {
  speedMul: number;
  friction: number;
  shoveMul: number;
  dashMul: number;
  radiusMul: number;
  jumpMul: number;
  bounceRim: boolean;
}

export const MODIFIER_POOL = [
  'low_gravity',
  'super_knockback',
  'ice_floor',
  'turbo_speed',
  'giant_mode',
  'mini_mode',
  'bouncy_rim',
  'no_dash',
] as const;

export type ModifierId = (typeof MODIFIER_POOL)[number];

export const MODIFIER_LABELS: Record<string, string> = {
  low_gravity: '🌙 Gravidade de Lua',
  super_knockback: '🍳 Frigideira Atómica',
  ice_floor: '🧼 Chão de Sabão',
  turbo_speed: '☕ Cafeína Pura',
  giant_mode: '🗿 Titãs da Corte',
  mini_mode: '🐜 Formigas Furiosas',
  bouncy_rim: '🪃 Borda Elástica',
  no_dash: '🪨 Pernas Pesadas',
};

export function applyModifiers(ids?: string[]): ModifierEffects {
  const m: ModifierEffects = {
    speedMul: 1,
    friction: 0.86,
    shoveMul: 1,
    dashMul: 1,
    radiusMul: 1,
    jumpMul: 1,
    bounceRim: false,
  };
  for (const id of ids || []) {
    switch (id) {
      case 'low_gravity':
        m.speedMul *= 0.9;
        m.friction = Math.min(0.96, m.friction + 0.08);
        m.jumpMul *= 1.45;
        break;
      case 'super_knockback':
        m.shoveMul *= 1.7;
        m.dashMul *= 1.25;
        break;
      case 'ice_floor':
        m.friction = 0.965;
        m.speedMul *= 1.05;
        break;
      case 'turbo_speed':
        m.speedMul *= 1.4;
        break;
      case 'giant_mode':
        m.radiusMul *= 1.38;
        m.shoveMul *= 1.25;
        break;
      case 'mini_mode':
        m.radiusMul *= 0.72;
        m.speedMul *= 1.22;
        break;
      case 'bouncy_rim':
        m.bounceRim = true;
        break;
      case 'no_dash':
        m.dashMul = 0;
        break;
    }
  }
  return m;
}
