// ============================================================
// JAVARDICE - Tipos base da simulacao
// ============================================================

import type { ModifierEffects } from './modifiers.js';

export type BotPersonality = 'brutamontes' | 'rato' | 'calculista' | 'kamikaze' | 'trapalhao';

export interface SimPlayer {
  id: string;
  name: string;
  slot: number;
  color: string;
  hat: string;
  isBot: boolean;
  personality: BotPersonality;
  x: number;
  y: number;
  vx: number;
  vy: number;
  jumpZ: number;
  jumpVz: number;
  facing: number;
  alive: boolean;
  team: number;
  score: number;
  kos: number;
  deaths: number;
  holding: string | null;
  stamina: number;
  shoveCd: number;
  shoveAnimMs: number;
  dashCd: number;
  dashRem: number;
  jumpRem: number;
  stun: number;
  foggedUntil: number;
  lastHitBy: string | null;
  lastHitAt: number;
  isBoss: boolean;
  connected: boolean;
  input: { dx: number; dy: number; shove: boolean; dash: boolean; jump: boolean };
  coinsSpent: number;
  sabotageCount: number;
  steals: number;
  stars: number;
  totalScore: number;
  totalKos: number;
  totalDeaths: number;
}

export type SimObjectKind =
  | 'carry'
  | 'projectile'
  | 'hazard'
  | 'coin'
  | 'goal'
  | 'warning'
  | 'trap'
  | 'boost'
  | 'target';

export interface SimObject {
  id: string;
  kind: SimObjectKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alive: boolean;
  ttl: number;
  data: Record<string, any>;
}

export type ArchetypeId =
  | 'ARCH_RING_DROP'
  | 'ARCH_KING_OBJECT'
  | 'ARCH_QUIZ_FLOOR'
  | 'ARCH_GAUNTLET_TRACK'
  | 'ARCH_HAZARD_STORM'
  | 'ARCH_LOOT_ARENA'
  | 'ARCH_TEAM_CLASH'
  | 'ARCH_MICRO_DUEL';

export interface Arena {
  type: 'circle' | 'line' | 'rect' | 'quadrants';
  radius: number;
  safeRadius: number;
  halfWidth?: number;
  w?: number;
  h?: number;
  safeQuadrant?: number;
  quizWarn?: boolean;
}

export interface SimEvent {
  type: string;
  playerId?: string;
  targetId?: string;
  value?: number;
  text?: string;
  x?: number;
  y?: number;
  color?: string;
}

export interface SimState {
  tick: number;
  elapsedMs: number;
  durationMs: number;
  players: SimPlayer[];
  objects: SimObject[];
  arena: Arena;
  phase: 'active' | 'ended';
  events: SimEvent[];
  config: Record<string, any>;
  modifiers: ModifierEffects;
  internal: Record<string, any>;
}

export interface MinigameDef {
  id: string;
  arch: ArchetypeId;
  dur: number;
  minP: number;
  maxP: number;
  cfg: Record<string, any>;
  brief: { title: string; rules: string[] };
  tags: ('ffa' | 'team' | 'duel' | 'quiz' | 'loot' | 'boss')[];
}

// --- RNG deterministico (mulberry32) ---
export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Constantes globais ---
export const CONST = {
  PLAYER_RADIUS: 0.55,
  BASE_SPEED: 6.4,
  DASH_SPEED: 15.0,
  DASH_DURATION_MS: 220,
  DASH_COOLDOWN_MS: 1100,
  SHOVE_COOLDOWN_MS: 700,
  SHOVE_ANIM_MS: 240,
  SHOVE_RANGE: 2.05,
  SHOVE_FORCE: 9.2,
  JUMP_VELOCITY: 7.5,
  GRAVITY: 22.0,
  JUMP_DURATION_MS: 600,
  FRICTION: 0.86,
  KO_ATTRIBUTION_MS: 4500,
  COINS_PER_KO: 10,
  COINS_PER_STEAL: 15,
  COINS_PER_BOUNTY: 25,
  COINS_PER_ROUND_1ST: 30,
  COINS_PER_ROUND_2ND: 20,
  COINS_PER_ROUND_3RD: 10,
};

export const SABOTAGE_COSTS: Record<string, number> = {
  sab_banana: 15,
  sab_raio_lider: 35,
  sab_nevoeiro: 20,
  sab_imposto: 25,
  sab_troca: 45,
  sab_bomba_extra: 40,
};

export const SABOTAGE_LABELS: Record<string, string> = {
  sab_banana: '🍌 Casca',
  sab_raio_lider: '⚡ Raio',
  sab_nevoeiro: '💨 Fumo',
  sab_imposto: '👑 Imposto',
  sab_troca: '🔄 Troca',
  sab_bomba_extra: '💣 Pavio',
};
