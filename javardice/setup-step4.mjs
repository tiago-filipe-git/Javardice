import fs from 'fs';
import path from 'path';

const files = {
  'packages/sim/src/archetypes.ts': `// ============================================================
// JAVARDICE - 8 Arquetipos partilhados pelos 32 minijogos
// ============================================================

import {
  SimState, SimPlayer, SimObject, MinigameDef, SimEvent, CONST
} from './types.js';
import {
  integratePlayer, applyDash, applyShove, resolveCollisions, clampToArena
} from './physics.js';

// --- Helpers ---
function spawnObject(state: SimState, o: Partial<SimObject> & { kind: SimObject['kind'] }): SimObject {
  const obj: SimObject = {
    id: 'o' + Math.random().toString(36).slice(2, 8),
    x: 0, y: 0, vx: 0, vy: 0, r: 0.6, alive: true, ttl: 0, data: {},
    ...o,
  };
  state.objects.push(obj);
  return obj;
}

function killPlayer(state: SimState, p: SimPlayer, events: SimEvent[], cause = 'caiu'): void {
  if (!p.alive) return;
  p.alive = false;
  p.deaths++;
  events.push({ type: 'ko', playerId: p.id, text: cause });
  if (p.holding) p.holding = null;
}

// ============================================================
// ARCH_RING_DROP - arena circular/linear, aneis caem
// ============================================================
function initRingDrop(state: SimState, def: MinigameDef): void {
  const R = def.cfg.R || 12;
  state.arena = def.cfg.line
    ? { type: 'line', radius: R, safeRadius: R, halfWidth: def.cfg.halfWidth || 1.6 }
    : { type: 'circle', radius: R, safeRadius: R };
  const n = state.players.length;
  state.players.forEach((p, i) => {
    if (state.arena.type === 'line') {
      p.x = -8 + i * (16 / Math.max(1, n));
      p.y = 0;
    } else {
      const a = (i / Math.max(1, n)) * Math.PI * 2;
      p.x = Math.cos(a) * R * 0.6;
      p.y = Math.sin(a) * R * 0.6;
    }
  });
}

function tickRingDrop(state: SimState, _dt: number, def: MinigameDef, events: SimEvent[]): void {
  const R = def.cfg.R || 12;
  const rings = def.cfg.rings || 3;
  const elapsedSec = state.elapsedMs / 1000;
  const totalDrops = Math.max(1, rings - 1);
  const dropInterval = (def.dur - 5) / totalDrops;
  const ringsDropped = Math.min(totalDrops, Math.floor(elapsedSec / dropInterval));
  const nextDropAt = Math.ceil((elapsedSec + 0.01) / dropInterval) * dropInterval;
  const warnSec = def.cfg.warn || 2.5;
  const targetSafeR = state.arena.type === 'line'
    ? state.arena.halfWidth!
    : R * Math.pow(0.55, ringsDropped);

  if (ringsDropped < totalDrops && elapsedSec >= nextDropAt - warnSec && elapsedSec < nextDropAt) {
    state.arena.safeRadius = Math.max(state.arena.safeRadius * 0.98, targetSafeR);
    if (!(state as any).__warned) {
      events.push({ type: 'announce', text: 'A borda vai cair!' });
      (state as any).__warned = true;
    }
  } else if (ringsDropped < totalDrops && elapsedSec >= nextDropAt) {
    state.arena.safeRadius = targetSafeR;
    (state as any).__warned = false;
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_KING_OBJECT - objeto transportavel (coroa/bomba/saco)
// ============================================================
function initKingObject(state: SimState, def: MinigameDef): void {
  const R = def.cfg.R || 10;
  state.arena = { type: 'circle', radius: R, safeRadius: R };
  state.players.forEach((p, i) => {
    const a = (i / state.players.length) * Math.PI * 2;
    p.x = Math.cos(a) * R * 0.6;
    p.y = Math.sin(a) * R * 0.6;
  });
  const obj = spawnObject(state, {
    kind: 'carry', x: 0, y: 0, r: 0.7,
    data: { pointsPerSec: def.cfg.pointsPerSec || 12, holder: null, timer: 10 },
  });
  (state as any).__kingObj = obj;
  if (def.cfg.bombMode) obj.data.bomb = true;
}

function tickKingObject(state: SimState, dt: number, def: MinigameDef, events: SimEvent[]): void {
  const obj = (state as any).__kingObj as SimObject;
  if (!obj) return;
  const elapsedSec = state.elapsedMs / 1000;

  if (obj.data.holder) {
    const h = state.players.find(p => p.id === obj.data.holder);
    if (!h || !h.alive) {
      obj.data.holder = null;
    } else {
      obj.x = h.x;
      obj.y = h.y;
      h.holding = obj.id;
      const mult = def.cfg.feverAt && elapsedSec > def.cfg.feverAt ? 2 : 1;
      h.score += obj.data.pointsPerSec * (dt / 1000) * mult;
    }
  } else {
    let closest: SimPlayer | null = null;
    let bestD = 2.2;
    for (const p of state.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - obj.x, p.y - obj.y);
      if (d < bestD) { bestD = d; closest = p; }
    }
    if (closest) {
      obj.data.holder = closest.id;
      closest.holding = obj.id;
      events.push({ type: 'pickup', playerId: closest.id, targetId: obj.id });
    }
  }

  if (def.cfg.bombMode) {
    obj.data.timer = (obj.data.timer || 10) - (dt / 1000);
    if (obj.data.timer <= 0) {
      if (obj.data.holder) {
        const h = state.players.find(p => p.id === obj.data.holder);
        if (h) { killPlayer(state, h, events, 'explodiu'); h.score -= 10; }
      }
      obj.data.holder = null;
      obj.data.timer = 10;
      obj.x = 0;
      obj.y = 0;
    }
  }

  for (const p of state.players) {
    if (!p.alive || !p.input.shove) continue;
    if (obj.data.holder && obj.data.holder !== p.id) {
      const h = state.players.find(x => x.id === obj.data.holder);
      if (h) {
        const d = Math.hypot(p.x - h.x, p.y - h.y);
        if (d < CONST.SHOVE_RANGE) {
          applyShove(state, p, events);
          if (Math.random() < 0.8) {
            obj.data.holder = null;
            h.holding = null;
            obj.x = h.x + (Math.random() - 0.5) * 2;
            obj.y = h.y + (Math.random() - 0.5) * 2;
          }
          p.input.shove = false;
        }
      }
    }
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_QUIZ_FLOOR - 4 quadrantes, um seguro
// ============================================================
const QUAD_SYMBOLS = ['Escudo Vermelho', 'Coroa Dourada', 'Espada Azul', 'Calice Verde'];

function initQuizFloor(state: SimState, def: MinigameDef): void {
  const w = def.cfg.w || 12;
  const h = def.cfg.h || 12;
  state.arena = { type: 'quadrants', radius: 0, safeRadius: 0, w, h, safeQuadrant: 0 };
  state.players.forEach((p, i) => {
    const q = i % 4;
    const cx = q < 2 ? -w / 4 : w / 4;
    const cy = q % 2 === 0 ? -h / 4 : h / 4;
    p.x = cx + (Math.random() - 0.5) * 2;
    p.y = cy + (Math.random() - 0.5) * 2;
  });
  state.arena.safeQuadrant = Math.floor(Math.random() * 4);
  (state as any).__quizNextSwap = 5000;
}

function tickQuizFloor(state: SimState, dt: number, def: MinigameDef, events: SimEvent[]): void {
  (state as any).__quizNextSwap -= dt;
  if ((state as any).__quizNextSwap <= 0) {
    state.arena.safeQuadrant = Math.floor(Math.random() * 4);
    (state as any).__quizNextSwap = def.cfg.swapMs || 5000;
    events.push({
      type: 'announce',
      text: 'Zona segura: ' + QUAD_SYMBOLS[state.arena.safeQuadrant!],
      value: state.arena.safeQuadrant,
    });
  }
  const sq = state.arena.safeQuadrant!;
  for (const p of state.players) {
    if (!p.alive) continue;
    const inX = p.x < 0 ? 0 : 1;
    const inY = p.y < 0 ? 0 : 1;
    const q = (inX === 0 && inY === 0) ? 0
            : (inX === 1 && inY === 0) ? 1
            : (inX === 0 && inY === 1) ? 2 : 3;
    if (q !== sq) killPlayer(state, p, events, 'caiu');
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_GAUNTLET_TRACK - percurso linear com obstaculos
// ============================================================
function initGauntlet(state: SimState, def: MinigameDef): void {
  const w = def.cfg.trackLength || 30;
  state.arena = { type: 'rect', radius: 0, safeRadius: 0, w, h: 6 };
  state.players.forEach((p, i) => {
    p.x = -w / 2 + 2;
    p.y = -2 + (i / Math.max(1, state.players.length - 1)) * 4;
  });
  const obsCount = def.cfg.obstacles || 4;
  for (let i = 0; i < obsCount; i++) {
    spawnObject(state, {
      kind: 'hazard',
      x: -w / 2 + (i + 1) * (w / (obsCount + 1)),
      y: 0, r: 0.9,
      data: { phase: Math.random() * Math.PI * 2, amp: 2.5, speed: 1.2 },
    });
  }
}

function tickGauntlet(state: SimState, dt: number, _def: MinigameDef, events: SimEvent[]): void {
  const w = state.arena.w!;
  for (const o of state.objects) {
    if (o.kind !== 'hazard' || !o.alive) continue;
    o.data.phase += (dt / 1000) * o.data.speed;
    o.y = Math.sin(o.data.phase) * o.data.amp;
  }
  for (const p of state.players) {
    if (!p.alive) continue;
    for (const o of state.objects) {
      if (o.kind !== 'hazard' || !o.alive) continue;
      const d = Math.hypot(p.x - o.x, p.y - o.y);
      if (d < o.r + CONST.PLAYER_RADIUS) {
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const dd = Math.hypot(dx, dy) || 1;
        p.vx += (dx / dd) * 10;
        p.vy += (dy / dd) * 10;
      }
    }
  }
  for (const p of state.players) {
    if (!p.alive) continue;
    if (p.x >= w / 2 - 1) {
      p.alive = false;
      p.score += 100;
      events.push({ type: 'finish', playerId: p.id });
    }
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_HAZARD_STORM - chuva de hazards com aviso
// ============================================================
function initHazardStorm(state: SimState, def: MinigameDef): void {
  const R = def.cfg.R || 10;
  state.arena = { type: 'circle', radius: R, safeRadius: R };
  state.players.forEach((p, i) => {
    const a = (i / state.players.length) * Math.PI * 2;
    p.x = Math.cos(a) * R * 0.6;
    p.y = Math.sin(a) * R * 0.6;
  });
  (state as any).__stormTimer = 0;
}

function tickHazardStorm(state: SimState, dt: number, def: MinigameDef, events: SimEvent[]): void {
  const R = state.arena.radius;
  const spawnEvery = def.cfg.spawnEvery || 800;
  (state as any).__stormTimer -= dt;
  if ((state as any).__stormTimer <= 0) {
    (state as any).__stormTimer = spawnEvery;
    const count = def.cfg.count || 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * R * 0.8;
      spawnObject(state, {
        kind: 'warning',
        x: Math.cos(a) * r, y: Math.sin(a) * r, r: 1.8,
        ttl: def.cfg.warnMs || 1000,
        data: { warn: true },
      });
    }
  }
  for (const o of state.objects) {
    if (!o.alive) continue;
    if (o.kind === 'warning') {
      o.ttl -= dt;
      if (o.ttl <= 0) {
        o.kind = 'hazard';
        o.ttl = 300;
        for (const p of state.players) {
          if (!p.alive) continue;
          const d = Math.hypot(p.x - o.x, p.y - o.y);
          if (d < o.r) killPlayer(state, p, events, 'atingido');
        }
      }
    } else if (o.kind === 'hazard') {
      o.ttl -= dt;
      if (o.ttl <= 0) o.alive = false;
    }
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_LOOT_ARENA - recolha, roubo, deposito
// ============================================================
function initLootArena(state: SimState, def: MinigameDef): void {
  const R = def.cfg.R || 12;
  state.arena = { type: 'circle', radius: R, safeRadius: R };
  state.players.forEach((p, i) => {
    const a = (i / state.players.length) * Math.PI * 2;
    p.x = Math.cos(a) * R * 0.5;
    p.y = Math.sin(a) * R * 0.5;
  });
  (state as any).__lootTimer = 0;
  for (let i = 0; i < 8; i++) spawnLoot(state);
}

function spawnLoot(state: SimState): void {
  const R = state.arena.radius;
  const a = Math.random() * Math.PI * 2;
  const r = Math.random() * R * 0.85;
  const special = Math.random() < 0.15;
  spawnObject(state, {
    kind: 'coin',
    x: Math.cos(a) * r, y: Math.sin(a) * r,
    r: special ? 0.9 : 0.6,
    data: { value: special ? 5 : 1, special },
  });
}

function tickLootArena(state: SimState, dt: number, def: MinigameDef, events: SimEvent[]): void {
  (state as any).__lootTimer -= dt;
  if ((state as any).__lootTimer <= 0) {
    (state as any).__lootTimer = def.cfg.spawnEveryMs || 600;
    spawnLoot(state);
  }
  for (const p of state.players) {
    if (!p.alive) continue;
    for (const o of state.objects) {
      if (!o.alive || o.kind !== 'coin') continue;
      const d = Math.hypot(p.x - o.x, p.y - o.y);
      if (d < CONST.PLAYER_RADIUS + o.r) {
        p.score += o.data.value * 5;
        o.alive = false;
        events.push({ type: 'pickup', playerId: p.id, targetId: o.id, value: o.data.value });
      }
    }
  }
  for (const p of state.players) {
    if (!p.alive || !p.input.shove) continue;
    p.input.shove = false;
    if (p.shoveCd > 0) continue;
    p.shoveCd = CONST.SHOVE_COOLDOWN_MS;
    for (const t of state.players) {
      if (t === p || !t.alive) continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < CONST.SHOVE_RANGE && t.score > 0) {
        const steal = Math.floor(t.score * 0.25);
        t.score -= steal;
        p.score += steal;
        t.vx += (dx / (d || 1)) * CONST.SHOVE_FORCE;
        t.vy += (dy / (d || 1)) * CONST.SHOVE_FORCE;
        events.push({ type: 'steal', playerId: p.id, targetId: t.id, value: steal });
      }
    }
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_TEAM_CLASH - equipas (bola ou boss)
// ============================================================
function initTeamClash(state: SimState, def: MinigameDef): void {
  const w = def.cfg.w || 16;
  const h = def.cfg.h || 10;
  state.arena = { type: 'rect', radius: 0, safeRadius: 0, w, h };
  const n = state.players.length;
  const half = Math.floor(n / 2);
  state.players.forEach((p, i) => {
    p.team = i < half ? 0 : 1;
    p.x = p.team === 0 ? -w / 2 + 2 : w / 2 - 2;
    p.y = ((i % Math.max(1, half)) - (half - 1) / 2) * 2;
  });
  if (def.cfg.mode === 'ball') {
    spawnObject(state, { kind: 'carry', x: 0, y: 0, r: 0.7, data: { ball: true } });
  }
  if (def.cfg.mode === 'boss') {
    const boss = state.players.find(p => p.slot === 0);
    if (boss) {
      boss.team = 0;
      state.players.filter(p => p.slot !== 0).forEach(p => p.team = 1);
      (boss as any).__boss = true;
      boss.x = 0;
      boss.y = 0;
    }
  }
}

function tickTeamClash(state: SimState, dt: number, def: MinigameDef, events: SimEvent[]): void {
  const w = state.arena.w!;
  const h = state.arena.h!;
  if (def.cfg.mode === 'ball') {
    const ball = state.objects.find(o => o.data?.ball);
    if (ball) {
      ball.vx *= 0.94;
      ball.vy *= 0.94;
      ball.x += ball.vx * (dt / 1000);
      ball.y += ball.vy * (dt / 1000);
      for (const p of state.players) {
        if (!p.alive) continue;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < CONST.PLAYER_RADIUS + ball.r) {
          const dx = ball.x - p.x;
          const dy = ball.y - p.y;
          const dd = Math.hypot(dx, dy) || 1;
          ball.vx += (dx / dd) * 6;
          ball.vy += (dy / dd) * 6;
        }
      }
      if (Math.abs(ball.x) > w / 2) ball.vx = -ball.vx;
      if (Math.abs(ball.y) > h / 2) ball.vy = -ball.vy;
      if (ball.x < -w / 2 + 1 && Math.abs(ball.y) < 2) {
        state.players.filter(p => p.team === 1).forEach(p => p.score += 20);
        events.push({ type: 'goal', value: 1 });
        ball.x = 0; ball.y = 0; ball.vx = 0; ball.vy = 0;
      }
      if (ball.x > w / 2 - 1 && Math.abs(ball.y) < 2) {
        state.players.filter(p => p.team === 0).forEach(p => p.score += 20);
        events.push({ type: 'goal', value: 0 });
        ball.x = 0; ball.y = 0; ball.vx = 0; ball.vy = 0;
      }
    }
  }
  for (const p of state.players) {
    if (!p.alive || !p.input.shove) continue;
    p.input.shove = false;
    if (p.shoveCd > 0) continue;
    p.shoveCd = CONST.SHOVE_COOLDOWN_MS;
    for (const t of state.players) {
      if (t === p || !t.alive) continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < CONST.SHOVE_RANGE) {
        const force = (p as any).__boss ? 14 : CONST.SHOVE_FORCE;
        t.vx += (dx / (d || 1)) * force;
        t.vy += (dy / (d || 1)) * force;
        if ((p as any).__boss && def.cfg.mode === 'boss') {
          t.score -= 15;
          events.push({ type: 'boss_hit', playerId: p.id, targetId: t.id, value: 15 });
        }
        events.push({ type: 'shove', playerId: p.id, targetId: t.id });
      }
    }
  }
  clampToArena(state, events);
}

// ============================================================
// ARCH_MICRO_DUEL - duelo relampago com arena a encolher
// ============================================================
function initMicroDuel(state: SimState, def: MinigameDef): void {
  const R = def.cfg.R || 5;
  state.arena = { type: 'circle', radius: R, safeRadius: R };
  state.players.forEach((p, i) => {
    const a = (i / state.players.length) * Math.PI * 2;
    p.x = Math.cos(a) * R * 0.7;
    p.y = Math.sin(a) * R * 0.7;
  });
  (state as any).__shrinkEvery = def.cfg.shrinkMs || 4000;
  (state as any).__shrinkTimer = (state as any).__shrinkEvery;
}

function tickMicroDuel(state: SimState, dt: number, _def: MinigameDef, events: SimEvent[]): void {
  (state as any).__shrinkTimer -= dt;
  if ((state as any).__shrinkTimer <= 0) {
    (state as any).__shrinkTimer = (state as any).__shrinkEvery;
    const prev = state.arena.safeRadius;
    state.arena.safeRadius = Math.max(1.5, prev - 0.8);
    events.push({ type: 'announce', text: 'A arena esta a encolher!' });
  }
  clampToArena(state, events);
}

// ============================================================
// Dispatcher publico
// ============================================================
export function initArchetype(state: SimState, def: MinigameDef): void {
  const initFn: Record<string, (s: SimState, d: MinigameDef) => void> = {
    ARCH_RING_DROP: initRingDrop,
    ARCH_KING_OBJECT: initKingObject,
    ARCH_QUIZ_FLOOR: initQuizFloor,
    ARCH_GAUNTLET_TRACK: initGauntlet,
    ARCH_HAZARD_STORM: initHazardStorm,
    ARCH_LOOT_ARENA: initLootArena,
    ARCH_TEAM_CLASH: initTeamClash,
    ARCH_MICRO_DUEL: initMicroDuel,
  };
  initFn[def.arch]?.(state, def);
}

export function tickArchetype(state: SimState, dtMs: number, def: MinigameDef, events: SimEvent[]): void {
  for (const p of state.players) {
    if (!p.alive) continue;
    integratePlayer(p, dtMs, 1);
    if (p.input.dash) {
      applyDash(p);
      p.input.dash = false;
    }
    if (p.input.shove) {
      if (def.arch !== 'ARCH_LOOT_ARENA' && def.arch !== 'ARCH_KING_OBJECT' && def.arch !== 'ARCH_TEAM_CLASH') {
        applyShove(state, p, events);
        p.input.shove = false;
      }
    }
  }
  resolveCollisions(state);

  const tickFn: Record<string, (s: SimState, d: number, df: MinigameDef, e: SimEvent[]) => void> = {
    ARCH_RING_DROP: tickRingDrop,
    ARCH_KING_OBJECT: tickKingObject,
    ARCH_QUIZ_FLOOR: tickQuizFloor,
    ARCH_GAUNTLET_TRACK: tickGauntlet,
    ARCH_HAZARD_STORM: tickHazardStorm,
    ARCH_LOOT_ARENA: tickLootArena,
    ARCH_TEAM_CLASH: tickTeamClash,
    ARCH_MICRO_DUEL: tickMicroDuel,
  };
  tickFn[def.arch]?.(state, dtMs, def, events);

  const alive = state.players.filter(p => p.alive).length;
  if (alive <= 1 && def.arch !== 'ARCH_GAUNTLET_TRACK' && def.arch !== 'ARCH_LOOT_ARENA' && def.arch !== 'ARCH_TEAM_CLASH') {
    state.phase = 'ended';
  }
  if (state.elapsedMs >= state.durationMs) state.phase = 'ended';
}
`,

  'packages/sim/src/index.ts': `export * from './types.js';
export * from './physics.js';
export * from './archetypes.js';
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}

console.log('\\nPasso 4: 2 ficheiros criados/atualizados.');