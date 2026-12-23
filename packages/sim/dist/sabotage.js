// ============================================================
// JAVARDICE - Economia de moedas, sabotagens e pontuacao
// ============================================================
import { SABOTAGE_COSTS } from './types.js';
export function awardCoins(wallet, playerId, amount) {
    wallet[playerId] = Math.max(0, (wallet[playerId] || 0) + amount);
}
export function canAfford(wallet, playerId, sabotageId) {
    return (wallet[playerId] || 0) >= (SABOTAGE_COSTS[sabotageId] ?? 999);
}
export function applySabotage(state, wallet, casterId, sabotageId, targetId, events) {
    if (!canAfford(wallet, casterId, sabotageId))
        return false;
    const caster = state.players.find(p => p.id === casterId);
    if (!caster)
        return false;
    const rivals = state.players.filter(p => p.id !== casterId && p.alive);
    const leader = rivals.length
        ? rivals.reduce((a, b) => (b.score > a.score ? b : a), rivals[0])
        : caster;
    switch (sabotageId) {
        case 'sab_banana': {
            wallet[casterId] -= SABOTAGE_COSTS[sabotageId];
            caster.coinsSpent += SABOTAGE_COSTS[sabotageId];
            caster.sabotageCount++;
            const angle = caster.facing + Math.PI;
            const bx = caster.x + Math.cos(angle) * 1.6;
            const by = caster.y + Math.sin(angle) * 1.6;
            state.objects.push({
                id: 'trap' + Math.random().toString(36).slice(2, 8),
                kind: 'trap',
                x: bx,
                y: by,
                vx: 0,
                vy: 0,
                r: 0.75,
                alive: true,
                ttl: 14000,
                data: { trap: 'banana', owner: casterId },
            });
            events.push({ type: 'sabotage', playerId: casterId, x: bx, y: by, text: `${caster.name} lançou uma casca!` });
            return true;
        }
        case 'sab_raio_lider': {
            if (!leader)
                return false;
            wallet[casterId] -= SABOTAGE_COSTS[sabotageId];
            caster.coinsSpent += SABOTAGE_COSTS[sabotageId];
            caster.sabotageCount++;
            leader.stun = Math.max(leader.stun, 1500);
            leader.jumpVz = 4.5;
            leader.lastHitBy = casterId;
            leader.lastHitAt = state.elapsedMs;
            events.push({
                type: 'sabotage',
                playerId: casterId,
                targetId: leader.id,
                x: leader.x,
                y: leader.y,
                color: '#ffee00',
                text: `⚡ Raio em ${leader.name}!`,
            });
            return true;
        }
        case 'sab_nevoeiro': {
            const target = targetId
                ? state.players.find(p => p.id === targetId && p.alive)
                : leader;
            if (!target)
                return false;
            wallet[casterId] -= SABOTAGE_COSTS[sabotageId];
            caster.coinsSpent += SABOTAGE_COSTS[sabotageId];
            caster.sabotageCount++;
            target.foggedUntil = state.elapsedMs + 5000;
            events.push({
                type: 'sabotage',
                playerId: casterId,
                targetId: target.id,
                x: target.x,
                y: target.y,
                text: `💨 Fumo de estúdio em ${target.name}!`,
            });
            return true;
        }
        case 'sab_imposto': {
            if (!leader || leader === caster)
                return false;
            wallet[casterId] -= SABOTAGE_COSTS[sabotageId];
            caster.coinsSpent += SABOTAGE_COSTS[sabotageId];
            caster.sabotageCount++;
            const steal = Math.max(5, Math.floor(Math.max(0, leader.score) * 0.2));
            leader.score = Math.max(0, leader.score - steal);
            caster.score += steal;
            caster.steals++;
            events.push({
                type: 'sabotage',
                playerId: casterId,
                targetId: leader.id,
                value: steal,
                x: leader.x,
                y: leader.y,
                text: `👑 Imposto do Rei! ${caster.name} sacou ${steal} pts a ${leader.name}!`,
            });
            return true;
        }
        case 'sab_troca': {
            const target = targetId
                ? state.players.find(p => p.id === targetId && p.alive)
                : rivals[Math.floor(Math.random() * rivals.length)];
            if (!target || target === caster)
                return false;
            wallet[casterId] -= SABOTAGE_COSTS[sabotageId];
            caster.coinsSpent += SABOTAGE_COSTS[sabotageId];
            caster.sabotageCount++;
            const ax = caster.x;
            const ay = caster.y;
            caster.x = target.x;
            caster.y = target.y;
            target.x = ax;
            target.y = ay;
            events.push({
                type: 'sabotage',
                playerId: casterId,
                targetId: target.id,
                x: caster.x,
                y: caster.y,
                text: `🔄 Troca Maluca entre ${caster.name} e ${target.name}!`,
            });
            return true;
        }
        case 'sab_bomba_extra': {
            wallet[casterId] -= SABOTAGE_COSTS[sabotageId];
            caster.coinsSpent += SABOTAGE_COSTS[sabotageId];
            caster.sabotageCount++;
            const obj = state.objects.find(o => o.data && o.data.bomb);
            if (obj) {
                obj.data.timer = Math.max(1.2, (obj.data.timer || 10) - 3);
                events.push({ type: 'sabotage', playerId: casterId, text: '💣 Pavio Curto! Bomba acelerada!' });
            }
            else {
                // Fora do modo bomba: reduz brevemente a zona segura ou gera perigo extra
                state.objects.push({
                    id: 'haz' + Math.random().toString(36).slice(2, 8),
                    kind: 'warning',
                    x: leader.x,
                    y: leader.y,
                    vx: 0,
                    vy: 0,
                    r: 2.2,
                    alive: true,
                    ttl: 900,
                    data: { warn: true },
                });
                events.push({ type: 'sabotage', playerId: casterId, x: leader.x, y: leader.y, text: `💣 Meteoro em ${leader.name}!` });
            }
            return true;
        }
    }
    return false;
}
export function computeRoundPlacements(state) {
    const sorted = [...state.players].sort((a, b) => {
        if (b.score !== a.score)
            return b.score - a.score;
        if (a.alive !== b.alive)
            return a.alive ? -1 : 1;
        return b.kos - a.kos;
    });
    return sorted.map((p, i) => ({ id: p.id, rank: i + 1, score: p.score }));
}
export function placementPoints(rank) {
    const table = [100, 70, 50, 35, 25, 15, 10, 5];
    return table[rank - 1] ?? 0;
}
export function placementCoins(rank) {
    const table = [30, 20, 10, 7, 5, 3, 2, 1];
    return table[rank - 1] ?? 0;
}
