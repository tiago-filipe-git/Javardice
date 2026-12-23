import fs from 'fs';
import path from 'path';

const files = {
  'packages/sim/src/botAI.ts': `// ============================================================
// JAVARDICE - IA utilitaria dos bots (5 personalidades)
// ============================================================

import { SimState, BotPersonality, SimEvent, CONST, MinigameDef } from './types.js';

interface BotProfile {
  aggr: number;
  patience: number;
  greed: number;
  reactMs: number;
}

const PROFILES: Record<BotPersonality, BotProfile> = {
  brutamontes: { aggr: 1.0, patience: 0.2, greed: 0.3, reactMs: 80 },
  rato:        { aggr: 0.3, patience: 0.7, greed: 1.0, reactMs: 120 },
  calculista:  { aggr: 0.6, patience: 0.9, greed: 0.5, reactMs: 200 },
  kamikaze:    { aggr: 1.0, patience: 0.0, greed: 0.2, reactMs: 40 },
  trapalhao:   { aggr: 0.5, patience: 0.4, greed: 0.4, reactMs: 350 },
};

export function tickBotAI(state: SimState, def: MinigameDef, _events: SimEvent[]): void {
  if (state.players.length === 0) return;

  const leader = state.players.reduce(
    (a, b) => (b.score > a.score ? b : a),
    state.players[0]
  );

  for (const p of state.players) {
    if (!p.isBot || !p.alive) continue;

    const prof = PROFILES[p.personality] || PROFILES.calculista;
    const jitterX = (Math.random() - 0.5) * 0.15;
    const jitterY = (Math.random() - 0.5) * 0.15;

    let tx = 0;
    let ty = 0;
    let action = false;

    switch (def.arch) {
      case 'ARCH_RING_DROP': {
        const r = Math.hypot(p.x, p.y);
        if (r > state.arena.safeRadius * 0.6) {
          tx = -p.x;
          ty = -p.y;
        } else {
          const t = state.players.find(x => x.alive && x !== p && x.id === leader.id);
          if (t && prof.aggr > 0.5) {
            const d = Math.hypot(t.x - p.x, t.y - p.y);
            if (d < 4) {
              tx = t.x - p.x;
              ty = t.y - p.y;
              action = d < CONST.SHOVE_RANGE * 0.9;
            }
          }
        }
        break;
      }

      case 'ARCH_KING_OBJECT': {
        const obj = state.objects.find(o => o.kind === 'carry');
        if (obj) {
          if (prof.greed > 0.5 || !p.holding) {
            tx = obj.x - p.x;
            ty = obj.y - p.y;
          }
          if (obj.data && obj.data.holder && obj.data.holder !== p.id) {
            const h = state.players.find(x => x.id === obj.data.holder);
            if (h && prof.aggr > 0.4) {
              const d = Math.hypot(h.x - p.x, h.y - p.y);
              if (d < 3) {
                tx = h.x - p.x;
                ty = h.y - p.y;
                action = d < CONST.SHOVE_RANGE * 0.9;
              }
            }
          }
        }
        break;
      }

      case 'ARCH_QUIZ_FLOOR': {
        const sq = state.arena.safeQuadrant ?? 0;
        const w = state.arena.w ?? 12;
        const h = state.arena.h ?? 12;
        const cx = (sq < 2 ? -w / 4 : w / 4) + (Math.random() - 0.5) * 1.5;
        const cy = (sq % 2 === 0 ? -h / 4 : h / 4) + (Math.random() - 0.5) * 1.5;
        tx = cx - p.x;
        ty = cy - p.y;
        break;
      }

      case 'ARCH_GAUNTLET_TRACK': {
        tx = 1;
        ty = 0;
        for (const o of state.objects) {
          if (o.kind !== 'hazard' || !o.alive) continue;
          const d = Math.hypot(o.x - p.x, o.y - p.y);
          if (d < 2.5) {
            ty = p.y - o.y >= 0 ? 1 : -1;
            break;
          }
        }
        break;
      }

      case 'ARCH_HAZARD_STORM': {
        let bestX = p.x;
        let bestY = p.y;
        let bestScore = -999;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const cx = Math.cos(a) * state.arena.radius * 0.7;
          const cy = Math.sin(a) * state.arena.radius * 0.7;
          let s = 0;
          for (const o of state.objects) {
            if (o.kind !== 'warning' && o.kind !== 'hazard') continue;
            const d = Math.hypot(o.x - cx, o.y - cy);
            s += d > 3 ? 1 : -2;
          }
          if (s > bestScore) {
            bestScore = s;
            bestX = cx;
            bestY = cy;
          }
        }
        tx = bestX - p.x;
        ty = bestY - p.y;
        break;
      }

      case 'ARCH_LOOT_ARENA': {
        let best: any = null;
        let bestD = 999;
        for (const o of state.objects) {
          if (!o.alive || o.kind !== 'coin') continue;
          const d = Math.hypot(o.x - p.x, o.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = o;
          }
        }
        if (best) {
          tx = best.x - p.x;
          ty = best.y - p.y;
        }
        if (prof.aggr > 0.7) {
          const t = state.players.find(x => x.alive && x !== p && x.score > p.score);
          if (t) {
            const d = Math.hypot(t.x - p.x, t.y - p.y);
            if (d < CONST.SHOVE_RANGE) action = true;
          }
        }
        break;
      }

      case 'ARCH_TEAM_CLASH': {
        const w = state.arena.w ?? 16;
        const enemyGoal = p.team === 0 ? w / 2 : -w / 2;
        tx = enemyGoal - p.x;
        ty = -p.y * 0.3;
        for (const t of state.players) {
          if (!t.alive || t === p || t.team === p.team) continue;
          const d = Math.hypot(t.x - p.x, t.y - p.y);
          if (d < CONST.SHOVE_RANGE && prof.aggr > 0.4) {
            action = true;
            break;
          }
        }
        break;
      }

      case 'ARCH_MICRO_DUEL': {
        tx = -p.x;
        ty = -p.y;
        const t = state.players.find(x => x.alive && x !== p);
        if (t) {
          const d = Math.hypot(t.x - p.x, t.y - p.y);
          if (d < CONST.SHOVE_RANGE && prof.aggr > 0.3) action = true;
        }
        break;
      }
    }

    const len = Math.hypot(tx, ty) || 1;
    p.input.dx = tx / len + jitterX;
    p.input.dy = ty / len + jitterY;

    if (prof.aggr > 0.6 && p.dashCd <= 0 && Math.random() < 0.02) {
      p.input.dash = true;
    }

    if (action && p.shoveCd <= 0) {
      p.facing = Math.atan2(ty, tx);
      p.input.shove = true;
    }
  }
}
`,

  'packages/sim/src/sabotage.ts': `// ============================================================
// JAVARDICE - Economia de moedas, sabotagens e pontuacao
// ============================================================

import { SimState, SimEvent, SABOTAGE_COSTS } from './types.js';

export interface CoinWallet {
  [playerId: string]: number;
}

export function awardCoins(wallet: CoinWallet, playerId: string, amount: number): void {
  wallet[playerId] = (wallet[playerId] || 0) + amount;
}

export function canAfford(wallet: CoinWallet, playerId: string, sabotageId: string): boolean {
  return (wallet[playerId] || 0) >= (SABOTAGE_COSTS[sabotageId] || 999);
}

export function applySabotage(
  state: SimState,
  wallet: CoinWallet,
  casterId: string,
  sabotageId: string,
  targetId: string | undefined,
  events: SimEvent[]
): boolean {
  if (!canAfford(wallet, casterId, sabotageId)) return false;
  wallet[casterId] -= SABOTAGE_COSTS[sabotageId];

  switch (sabotageId) {
    case 'sab_banana': {
      state.objects.push({
        id: 'trap' + Math.random().toString(36).slice(2, 8),
        kind: 'trap',
        x: (Math.random() - 0.5) * state.arena.radius * 2,
        y: (Math.random() - 0.5) * state.arena.radius * 2,
        vx: 0,
        vy: 0,
        r: 0.8,
        alive: true,
        ttl: 12000,
        data: { trap: 'banana' },
      });
      events.push({ type: 'announce', text: 'Casca de banana no chao!' });
      return true;
    }

    case 'sab_raio_lider': {
      const leader = state.players.reduce(
        (a, b) => (b.score > a.score ? b : a),
        state.players[0]
      );
      if (leader) {
        leader.stun = 1200;
        events.push({ type: 'announce', text: 'Raio no lider!', playerId: leader.id });
      }
      return true;
    }

    case 'sab_nevoeiro': {
      events.push({ type: 'announce', text: 'Fumo de estudio em ' + (targetId || '?') });
      return true;
    }

    case 'sab_imposto': {
      const leader = state.players.reduce(
        (a, b) => (b.score > a.score ? b : a),
        state.players[0]
      );
      if (!leader) return false;
      const steal = Math.floor(leader.score * 0.15);
      leader.score -= steal;
      const caster = state.players.find(p => p.id === casterId);
      if (caster) caster.score += steal;
      events.push({ type: 'announce', text: 'Imposto do Rei!', value: steal });
      return true;
    }

    case 'sab_troca': {
      if (!targetId) return false;
      const a = state.players.find(p => p.id === casterId);
      const b = state.players.find(p => p.id === targetId);
      if (!a || !b) return false;
      const ax = a.x;
      const ay = a.y;
      a.x = b.x;
      a.y = b.y;
      b.x = ax;
      b.y = ay;
      events.push({ type: 'announce', text: 'Troca Maluca!' });
      return true;
    }

    case 'sab_bomba_extra': {
      const obj = state.objects.find(o => o.data && o.data.bomb);
      if (obj) obj.data.timer = Math.max(1, (obj.data.timer || 10) - 2);
      events.push({ type: 'announce', text: 'Pavio Curto!' });
      return true;
    }
  }
  return false;
}

export function computeRoundPlacements(
  state: SimState
): { id: string; rank: number; score: number }[] {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  return sorted.map((p, i) => ({ id: p.id, rank: i + 1, score: p.score }));
}

export function placementPoints(rank: number): number {
  const table = [100, 70, 50, 35, 25, 15, 10, 5];
  return table[rank - 1] || 0;
}

export function placementCoins(rank: number): number {
  const table = [30, 20, 10, 5, 3, 2, 1, 0];
  return table[rank - 1] || 0;
}
`,

  'packages/sim/src/index.ts': `export * from './types.js';
export * from './physics.js';
export * from './archetypes.js';
export * from './registry.js';
export * from './botAI.js';
export * from './sabotage.js';
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}

console.log('\\nPasso 6: 3 ficheiros criados/atualizados.');