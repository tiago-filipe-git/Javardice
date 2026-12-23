import fs from 'fs';
import path from 'path';

const files = {
  'packages/sim/src/types.ts': `// ============================================================
// JAVARDICE - Tipos base da simulacao
// ============================================================

export type BotPersonality = 'brutamontes' | 'rato' | 'calculista' | 'kamikaze' | 'trapalhao';

export interface SimPlayer {
  id: string;
  name: string;
  slot: number;
  color: string;
  isBot: boolean;
  personality: BotPersonality;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  alive: boolean;
  team: number;
  score: number;
  kos: number;
  deaths: number;
  holding: string | null;
  stamina: number;
  shoveCd: number;
  dashCd: number;
  dashRem: number;
  jumpRem: number;
  stun?: number;
  input: { dx: number; dy: number; shove: boolean; dash: boolean; jump: boolean };
  coinsSpent: number;
  sabotageCount: number;
  steals: number;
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
  data: any;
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
}

export interface SimEvent {
  type: string;
  playerId?: string;
  targetId?: string;
  value?: number;
  text?: string;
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
  BASE_SPEED: 6.0,
  DASH_SPEED: 14.0,
  DASH_DURATION_MS: 220,
  DASH_COOLDOWN_MS: 1200,
  SHOVE_COOLDOWN_MS: 800,
  SHOVE_RANGE: 1.9,
  SHOVE_FORCE: 8.0,
  JUMP_DURATION_MS: 450,
  FRICTION: 0.86,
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
  sab_banana: 'Casca de Banana',
  sab_raio_lider: 'Raio no Lider',
  sab_nevoeiro: 'Fumo de Estudio',
  sab_imposto: 'Imposto do Rei',
  sab_troca: 'Troca Maluca',
  sab_bomba_extra: 'Pavio Curto',
};
`,

  'packages/sim/src/physics.ts': `// ============================================================
// JAVARDICE - Fisica partilhada (movimento, colisoes, limites)
// ============================================================

import { SimPlayer, SimState, CONST, SimEvent } from './types.js';

export function integratePlayer(p: SimPlayer, dtMs: number, speedMul: number): void {
  if (!p.alive) return;
  const dt = dtMs / 1000;

  if (p.stun && p.stun > 0) {
    p.stun -= dtMs;
    p.vx *= 0.6;
    p.vy *= 0.6;
  } else if (p.dashRem > 0) {
    p.dashRem -= dtMs;
  } else {
    const spd = CONST.BASE_SPEED * speedMul;
    const len = Math.hypot(p.input.dx, p.input.dy) || 1;
    if (len > 0.1) {
      const ndx = p.input.dx / len;
      const ndy = p.input.dy / len;
      p.vx += ndx * spd * 8 * dt;
      p.vy += ndy * spd * 8 * dt;
      p.facing = Math.atan2(ndy, ndx);
    }
  }

  p.vx *= CONST.FRICTION;
  p.vy *= CONST.FRICTION;

  const maxV = CONST.DASH_SPEED;
  const v = Math.hypot(p.vx, p.vy);
  if (v > maxV) {
    p.vx = (p.vx / v) * maxV;
    p.vy = (p.vy / v) * maxV;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (p.shoveCd > 0) p.shoveCd -= dtMs;
  if (p.dashCd > 0) p.dashCd -= dtMs;
  if (p.jumpRem > 0) p.jumpRem -= dtMs;
}

export function applyDash(p: SimPlayer): void {
  if (p.dashCd > 0 || !p.alive) return;
  const len = Math.hypot(p.input.dx, p.input.dy) || 1;
  const ndx = p.input.dx / len;
  const ndy = p.input.dy / len;
  p.vx = ndx * CONST.DASH_SPEED;
  p.vy = ndy * CONST.DASH_SPEED;
  p.dashRem = CONST.DASH_DURATION_MS;
  p.dashCd = CONST.DASH_COOLDOWN_MS;
}

export function applyShove(state: SimState, from: SimPlayer, events: SimEvent[]): void {
  if (from.shoveCd > 0 || !from.alive) return;
  from.shoveCd = CONST.SHOVE_COOLDOWN_MS;
  const fx = Math.cos(from.facing);
  const fy = Math.sin(from.facing);
  let hit = false;

  for (const t of state.players) {
    if (t === from || !t.alive) continue;
    const dx = t.x - from.x;
    const dy = t.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d > CONST.SHOVE_RANGE) continue;

    const dot = (dx * fx + dy * fy) / (d || 1);
    if (dot < 0.35) continue;

    const force = CONST.SHOVE_FORCE;
    t.vx += (dx / (d || 1)) * force;
    t.vy += (dy / (d || 1)) * force;
    hit = true;

    events.push({ type: 'shove', playerId: from.id, targetId: t.id });
    if (t.holding) dropHeld(state, t, events);
  }

  if (hit) events.push({ type: 'shove_land', playerId: from.id });
}

export function dropHeld(state: SimState, p: SimPlayer, events: SimEvent[]): void {
  if (!p.holding) return;
  const obj = state.objects.find(o => o.id === p.holding);
  if (!obj) {
    p.holding = null;
    return;
  }
  obj.x = p.x;
  obj.y = p.y;
  obj.vx = p.vx * 0.5;
  obj.vy = p.vy * 0.5;
  p.holding = null;
  events.push({ type: 'drop', playerId: p.id, targetId: obj.id });
}

export function resolveCollisions(state: SimState): void {
  const ps = state.players.filter(p => p.alive);
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CONST.PLAYER_RADIUS * 2;

      if (d < min && d > 0.001) {
        const push = (min - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;

        const rvx = a.vx - b.vx;
        const rvy = a.vy - b.vy;
        const rvn = rvx * nx + rvy * ny;
        if (rvn > 0) {
          a.vx -= rvn * nx * 0.5;
          a.vy -= rvn * ny * 0.5;
          b.vx += rvn * nx * 0.5;
          b.vy += rvn * ny * 0.5;
        }
      }
    }
  }
}

export function clampToArena(state: SimState, events: SimEvent[]): void {
  const { arena } = state;
  for (const p of state.players) {
    if (!p.alive) continue;

    if (arena.type === 'circle') {
      const d = Math.hypot(p.x, p.y);
      if (d > arena.safeRadius) {
        p.alive = false;
        p.deaths++;
        events.push({ type: 'ko', playerId: p.id, text: 'caiu' });
        continue;
      }
      if (d > arena.radius * 0.95) {
        const nx = p.x / d;
        const ny = p.y / d;
        p.x = nx * arena.radius * 0.95;
        p.y = ny * arena.radius * 0.95;
        p.vx = 0;
        p.vy = 0;
      }
    } else if (arena.type === 'line') {
      const hw = arena.halfWidth || 1.5;
      if (Math.abs(p.y) > hw) {
        p.alive = false;
        p.deaths++;
        events.push({ type: 'ko', playerId: p.id, text: 'caiu' });
      }
    } else if (arena.type === 'quadrants') {
      const w = arena.w || 12;
      const h = arena.h || 12;
      if (Math.abs(p.x) > w / 2 || Math.abs(p.y) > h / 2) {
        p.alive = false;
        p.deaths++;
        events.push({ type: 'ko', playerId: p.id, text: 'caiu' });
      }
    } else if (arena.type === 'rect') {
      const w = arena.w || 16;
      const h = arena.h || 10;
      if (Math.abs(p.x) > w / 2) p.x = Math.sign(p.x) * w / 2;
      if (Math.abs(p.y) > h / 2) p.y = Math.sign(p.y) * h / 2;
    }
  }
}
`,

  'packages/sim/src/index.ts': `export * from './types.js';
export * from './physics.js';
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}

console.log('\\nPasso 3: 3 ficheiros criados.');