// ============================================================
// JAVARDICE - IA utilitaria dos bots (5 personalidades)
// ============================================================
import { CONST } from './types.js';
const PROFILES = {
    brutamontes: { aggr: 1.0, patience: 0.2, greed: 0.3, reactMs: 80 },
    rato: { aggr: 0.3, patience: 0.7, greed: 1.0, reactMs: 120 },
    calculista: { aggr: 0.6, patience: 0.9, greed: 0.5, reactMs: 200 },
    kamikaze: { aggr: 1.0, patience: 0.0, greed: 0.2, reactMs: 40 },
    trapalhao: { aggr: 0.5, patience: 0.4, greed: 0.4, reactMs: 350 },
};
export function tickBotAI(state, def, _events) {
    if (state.players.length === 0)
        return;
    const leader = state.players.reduce((a, b) => (b.score > a.score ? b : a), state.players[0]);
    for (const p of state.players) {
        if (!p.isBot || !p.alive)
            continue;
        const prof = PROFILES[p.personality] || PROFILES.calculista;
        const jitterX = (Math.random() - 0.5) * 0.14;
        const jitterY = (Math.random() - 0.5) * 0.14;
        let tx = 0;
        let ty = 0;
        let action = false;
        let jump = false;
        switch (def.arch) {
            case 'ARCH_RING_DROP': {
                const r = Math.hypot(p.x, p.y);
                if (state.arena.type === 'line') {
                    const hw = state.arena.halfWidth || 1.8;
                    if (Math.abs(p.y) > hw * 0.45) {
                        ty = -p.y;
                    }
                    else {
                        const target = state.players.find(x => x.alive && x !== p);
                        if (target) {
                            const d = Math.hypot(target.x - p.x, target.y - p.y);
                            tx = target.x - p.x;
                            ty = target.y - p.y;
                            action = d < CONST.SHOVE_RANGE * 0.95;
                        }
                    }
                }
                else if (r > state.arena.safeRadius * 0.6) {
                    tx = -p.x;
                    ty = -p.y;
                }
                else {
                    const t = state.players.find(x => x.alive && x !== p && (x.id === leader.id || prof.aggr > 0.45));
                    if (t) {
                        const d = Math.hypot(t.x - p.x, t.y - p.y);
                        if (d < 5) {
                            tx = t.x - p.x;
                            ty = t.y - p.y;
                            action = d < CONST.SHOVE_RANGE * 0.95;
                        }
                    }
                }
                break;
            }
            case 'ARCH_KING_OBJECT': {
                const obj = state.objects.find(o => o.kind === 'carry');
                if (obj) {
                    const isBomb = Boolean(obj.data?.bomb);
                    if (isBomb) {
                        if (obj.data.holder === p.id) {
                            const victim = state.players.find(x => x.alive && x !== p);
                            if (victim) {
                                tx = victim.x - p.x;
                                ty = victim.y - p.y;
                                action = Math.hypot(tx, ty) < CONST.SHOVE_RANGE + 0.5;
                            }
                        }
                        else {
                            // Fogir de quem tem a bomba
                            tx = p.x - obj.x;
                            ty = p.y - obj.y;
                        }
                    }
                    else if (obj.data.holder === p.id) {
                        // Fogir dos rivais enquanto segura a coroa
                        const nearest = state.players
                            .filter(x => x.alive && x !== p)
                            .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
                        if (nearest) {
                            tx = (p.x - nearest.x) - p.x * 0.25;
                            ty = (p.y - nearest.y) - p.y * 0.25;
                        }
                    }
                    else {
                        tx = obj.x - p.x;
                        ty = obj.y - p.y;
                        if (obj.data.holder) {
                            const h = state.players.find(x => x.id === obj.data.holder);
                            if (h && Math.hypot(h.x - p.x, h.y - p.y) < CONST.SHOVE_RANGE)
                                action = true;
                        }
                    }
                }
                break;
            }
            case 'ARCH_QUIZ_FLOOR': {
                const sq = state.arena.safeQuadrant ?? 0;
                const w = state.arena.w ?? 14;
                const h = state.arena.h ?? 14;
                const cx = (sq % 2 === 0 ? -w / 4 : w / 4);
                const cy = (sq < 2 ? -h / 4 : h / 4);
                tx = cx - p.x;
                ty = cy - p.y;
                break;
            }
            case 'ARCH_GAUNTLET_TRACK': {
                tx = 1;
                ty = 0;
                for (const o of state.objects) {
                    if (o.kind !== 'hazard' || !o.alive)
                        continue;
                    const d = Math.hypot(o.x - p.x, o.y - p.y);
                    if (d < 2.6) {
                        ty = p.y - o.y >= 0 ? 1 : -1;
                        if (d < 1.9 && Math.random() < 0.25)
                            jump = true;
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
                    const cx = Math.cos(a) * state.arena.radius * 0.65;
                    const cy = Math.sin(a) * state.arena.radius * 0.65;
                    let s = 0;
                    for (const o of state.objects) {
                        if (o.kind !== 'warning' && o.kind !== 'hazard')
                            continue;
                        const d = Math.hypot(o.x - cx, o.y - cy);
                        s += d > 3.2 ? 1 : -3;
                    }
                    if (s > bestScore) {
                        bestScore = s;
                        bestX = cx;
                        bestY = cy;
                    }
                }
                tx = bestX - p.x;
                ty = bestY - p.y;
                for (const o of state.objects) {
                    if (o.kind === 'warning' && o.ttl < 350 && Math.hypot(o.x - p.x, o.y - p.y) < o.r) {
                        jump = true;
                    }
                }
                break;
            }
            case 'ARCH_LOOT_ARENA': {
                let best = null;
                let bestD = 999;
                for (const o of state.objects) {
                    if (!o.alive || o.kind !== 'coin')
                        continue;
                    const d = Math.hypot(o.x - p.x, o.y - p.y) / (o.data?.special ? 1.8 : 1);
                    if (d < bestD) {
                        bestD = d;
                        best = o;
                    }
                }
                if (best) {
                    tx = best.x - p.x;
                    ty = best.y - p.y;
                }
                if (prof.aggr > 0.55) {
                    const t = state.players.find(x => x.alive && x !== p && x.score >= p.score);
                    if (t && Math.hypot(t.x - p.x, t.y - p.y) < CONST.SHOVE_RANGE)
                        action = true;
                }
                break;
            }
            case 'ARCH_TEAM_CLASH': {
                const w = state.arena.w ?? 16;
                const ball = state.objects.find(o => o.data?.ball);
                if (ball) {
                    const aimX = p.team === 0 ? ball.x - 0.8 : ball.x + 0.8;
                    tx = aimX - p.x;
                    ty = ball.y - p.y;
                }
                else {
                    // Boss mode
                    const enemy = state.players.find(x => x.alive && x.team !== p.team);
                    if (p.isBoss && enemy) {
                        tx = enemy.x - p.x;
                        ty = enemy.y - p.y;
                        action = Math.hypot(tx, ty) < 2.8;
                    }
                    else if (enemy) {
                        tx = p.x - enemy.x + (Math.random() - 0.5) * 4;
                        ty = p.y - enemy.y + (Math.random() - 0.5) * 4;
                        if (Math.hypot(p.x, p.y) > w * 0.35) {
                            tx = -p.x;
                            ty = -p.y;
                        }
                    }
                }
                break;
            }
            case 'ARCH_MICRO_DUEL': {
                const r = Math.hypot(p.x, p.y);
                if (r > state.arena.safeRadius * 0.65) {
                    tx = -p.x;
                    ty = -p.y;
                }
                else {
                    const t = state.players.find(x => x.alive && x !== p);
                    if (t) {
                        tx = t.x - p.x;
                        ty = t.y - p.y;
                        action = Math.hypot(tx, ty) < CONST.SHOVE_RANGE * 0.95;
                    }
                }
                break;
            }
        }
        // Desviar ligeiramente de cascas de banana
        for (const o of state.objects) {
            if (o.alive && o.kind === 'trap' && Math.hypot(o.x - p.x, o.y - p.y) < 1.8) {
                tx += (p.x - o.x) * 2.2;
                ty += (p.y - o.y) * 2.2;
                if (Math.random() < 0.1)
                    jump = true;
            }
        }
        const len = Math.hypot(tx, ty) || 1;
        p.input.dx = tx / len + jitterX;
        p.input.dy = ty / len + jitterY;
        if (prof.aggr > 0.55 && p.dashCd <= 0 && Math.random() < 0.025) {
            p.input.dash = true;
        }
        if (jump && p.jumpZ <= 0.02) {
            p.input.jump = true;
        }
        if (action && p.shoveCd <= 0) {
            p.facing = Math.atan2(ty, tx);
            p.input.shove = true;
        }
    }
}
