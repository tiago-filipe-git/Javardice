// ============================================================
// JAVARDICE - 8 Arquetipos partilhados pelos 32 minijogos
// ============================================================
import { CONST, } from './types.js';
import { integratePlayer, applyDash, applyJump, applyShove, resolveCollisions, clampToArena, checkTraps, eliminatePlayer, } from './physics.js';
function spawnObject(state, o) {
    const obj = {
        id: 'o' + Math.random().toString(36).slice(2, 8),
        x: 0, y: 0, vx: 0, vy: 0, r: 0.6, alive: true, ttl: 0, data: {},
        ...o,
    };
    state.objects.push(obj);
    return obj;
}
// ============================================================
// ARCH_RING_DROP - arena circular/linear, aneis caem por fases
// ============================================================
function initRingDrop(state, def) {
    const R = def.cfg.R || 12;
    state.arena = def.cfg.line
        ? { type: 'line', radius: R, safeRadius: R, halfWidth: def.cfg.halfWidth || 2.1 }
        : { type: 'circle', radius: R, safeRadius: R };
    state.internal.baseHalfWidth = state.arena.halfWidth || 2.1;
    state.internal.warnedRing = -1;
    const n = state.players.length;
    state.players.forEach((p, i) => {
        if (state.arena.type === 'line') {
            p.x = -Math.min(9, R * 0.7) + (i / Math.max(1, n - 1)) * Math.min(18, R * 1.4);
            p.y = 0;
        }
        else {
            const a = (i / Math.max(1, n)) * Math.PI * 2;
            p.x = Math.cos(a) * R * 0.6;
            p.y = Math.sin(a) * R * 0.6;
        }
    });
}
function tickRingDrop(state, dt, def, events) {
    const R = def.cfg.R || 12;
    const rings = def.cfg.rings || 3;
    const elapsedSec = state.elapsedMs / 1000;
    const totalDrops = Math.max(1, rings - 1);
    const dropInterval = Math.max(6, (def.dur - 6) / totalDrops);
    const nextDropIdx = Math.min(totalDrops, Math.floor(elapsedSec / dropInterval) + 1);
    const dropAt = nextDropIdx * dropInterval;
    const warnSec = def.cfg.warn || 2.5;
    // Pontos por sobreviver
    for (const p of state.players) {
        if (p.alive)
            p.score += (dt / 1000) * 3;
    }
    if (nextDropIdx <= totalDrops && elapsedSec >= dropAt - warnSec && elapsedSec < dropAt) {
        if (state.internal.warnedRing !== nextDropIdx) {
            state.internal.warnedRing = nextDropIdx;
            events.push({ type: 'announce', text: '⚠️ A borda vai cair!' });
        }
        const targetR = Math.max(3.2, R * Math.pow(0.7, nextDropIdx));
        if (state.arena.type === 'circle') {
            state.arena.safeRadius = Math.max(targetR, state.arena.safeRadius - (dt / 1000) * 1.25);
        }
        else if (state.arena.type === 'line') {
            const targetHW = Math.max(0.95, (state.internal.baseHalfWidth || 2.1) * Math.pow(0.78, nextDropIdx));
            state.arena.halfWidth = Math.max(targetHW, (state.arena.halfWidth || 2.1) - (dt / 1000) * 0.25);
        }
    }
    // Bónus de centro nos últimos segundos
    if (def.cfg.centerBonusAt && elapsedSec >= def.cfg.centerBonusAt) {
        for (const p of state.players) {
            if (p.alive && Math.hypot(p.x, p.y) < 3)
                p.score += (dt / 1000) * 6;
        }
    }
    // Explosao de meteoros extra da sabotagem Pavio Curto
    for (const o of state.objects) {
        if (!o.alive)
            continue;
        if (o.kind === 'warning') {
            o.ttl -= dt;
            if (o.ttl <= 0) {
                o.kind = 'hazard';
                o.ttl = 300;
                for (const p of state.players) {
                    if (p.alive && p.jumpZ < 0.8 && Math.hypot(p.x - o.x, p.y - o.y) < o.r) {
                        eliminatePlayer(state, p, events, 'atingido');
                    }
                }
            }
        }
        else if (o.kind === 'hazard') {
            o.ttl -= dt;
            if (o.ttl <= 0)
                o.alive = false;
        }
    }
    clampToArena(state, events);
}
// ============================================================
// ARCH_KING_OBJECT - objeto transportavel (coroa/bomba/saco)
// ============================================================
function initKingObject(state, def) {
    const R = def.cfg.R || 10;
    state.arena = { type: 'circle', radius: R, safeRadius: R };
    state.players.forEach((p, i) => {
        const a = (i / Math.max(1, state.players.length)) * Math.PI * 2;
        p.x = Math.cos(a) * R * 0.6;
        p.y = Math.sin(a) * R * 0.6;
    });
    const obj = spawnObject(state, {
        kind: 'carry',
        x: 0,
        y: 0,
        r: 0.75,
        data: {
            pointsPerSec: def.cfg.pointsPerSec || 12,
            holder: null,
            timer: 10,
            bomb: Boolean(def.cfg.bombMode),
        },
    });
    state.internal.kingObj = obj;
}
function tickKingObject(state, dt, def, events) {
    const obj = state.internal.kingObj;
    if (!obj)
        return;
    const elapsedSec = state.elapsedMs / 1000;
    if (obj.data.holder) {
        const h = state.players.find(p => p.id === obj.data.holder);
        if (!h || !h.alive) {
            obj.data.holder = null;
        }
        else {
            obj.x = h.x;
            obj.y = h.y;
            h.holding = obj.id;
            const mult = def.cfg.feverAt && elapsedSec > def.cfg.feverAt ? 2 : 1;
            if (obj.data.bomb) {
                // Na batata quente, sobreviver dá pontos; segurar a bomba é perigoso!
                for (const p of state.players) {
                    if (p.alive && p !== h)
                        p.score += (dt / 1000) * 5;
                }
            }
            else {
                h.score += obj.data.pointsPerSec * (dt / 1000) * mult;
            }
        }
    }
    else {
        let closest = null;
        let bestD = 1.9;
        for (const p of state.players) {
            if (!p.alive)
                continue;
            const d = Math.hypot(p.x - obj.x, p.y - obj.y);
            if (d < bestD) {
                bestD = d;
                closest = p;
            }
        }
        if (closest) {
            obj.data.holder = closest.id;
            closest.holding = obj.id;
            events.push({
                type: 'pickup',
                playerId: closest.id,
                targetId: obj.id,
                x: closest.x,
                y: closest.y,
                text: obj.data.bomb ? `💣 ${closest.name} tem a bomba!` : `👑 ${closest.name} agarrou a coroa!`,
            });
        }
    }
    if (def.cfg.bombMode) {
        obj.data.timer = Math.max(0, (obj.data.timer ?? 10) - dt / 1000);
        if (obj.data.timer <= 0) {
            if (obj.data.holder) {
                const h = state.players.find(p => p.id === obj.data.holder);
                if (h) {
                    events.push({ type: 'explosion', x: h.x, y: h.y, text: `💥 ${h.name} EXPLODIU!` });
                    eliminatePlayer(state, h, events, 'explodiu');
                    h.score = Math.max(0, h.score - 10);
                }
            }
            obj.data.holder = null;
            obj.data.timer = 10;
            obj.x = 0;
            obj.y = 0;
        }
    }
    // Empurrões transferem bomba ou derrubam coroa
    for (const p of state.players) {
        if (!p.alive || !p.input.shove)
            continue;
        p.input.shove = false;
        const hit = applyShove(state, p, events);
        if (hit && obj.data.bomb && obj.data.holder === p.id) {
            const target = state.players.find(t => t !== p && t.alive && Math.hypot(t.x - p.x, t.y - p.y) < CONST.SHOVE_RANGE + 0.8);
            if (target) {
                p.holding = null;
                obj.data.holder = target.id;
                target.holding = obj.id;
                events.push({ type: 'pickup', playerId: target.id, x: target.x, y: target.y, text: `Passou para ${target.name}!` });
            }
        }
    }
    // Se nao for bomba, mantém o objeto dentro da arena
    const dObj = Math.hypot(obj.x, obj.y);
    if (dObj > state.arena.radius - 0.8) {
        obj.x = (obj.x / dObj) * (state.arena.radius - 0.8);
        obj.y = (obj.y / dObj) * (state.arena.radius - 0.8);
    }
    clampToArena(state, events);
}
// ============================================================
// ARCH_QUIZ_FLOOR - 4 quadrantes com aviso justo antes da queda
// ============================================================
const QUAD_SYMBOLS = ['🔴 Escudo Vermelho', '🟡 Coroa Dourada', '🔵 Espada Azul', '🟢 Cálice Verde'];
function initQuizFloor(state, def) {
    const w = def.cfg.w || 14;
    const h = def.cfg.h || 14;
    const sq = Math.floor(Math.random() * 4);
    state.arena = { type: 'quadrants', radius: 0, safeRadius: 0, w, h, safeQuadrant: sq, quizWarn: true };
    state.players.forEach((p, i) => {
        const q = i % 4;
        const cx = q % 2 === 0 ? -w / 4 : w / 4;
        const cy = q < 2 ? -h / 4 : h / 4;
        p.x = cx + (Math.random() - 0.5) * 1.6;
        p.y = cy + (Math.random() - 0.5) * 1.6;
    });
    state.internal.quizPhase = 'warn';
    state.internal.quizTimer = 3200;
    state.events.push({ type: 'announce', text: 'Corre para: ' + QUAD_SYMBOLS[sq] });
}
function tickQuizFloor(state, dt, def, events) {
    state.internal.quizTimer -= dt;
    const sq = state.arena.safeQuadrant ?? 0;
    for (const p of state.players) {
        if (p.alive)
            p.score += (dt / 1000) * 4;
    }
    if (state.internal.quizPhase === 'warn' && state.internal.quizTimer <= 0) {
        state.internal.quizPhase = 'drop';
        state.arena.quizWarn = false;
        state.internal.quizTimer = 1100;
        for (const p of state.players) {
            if (!p.alive)
                continue;
            const inX = p.x < 0 ? 0 : 1;
            const inY = p.y < 0 ? 0 : 1;
            const q = inY * 2 + inX;
            if (q !== sq) {
                eliminatePlayer(state, p, events, 'caiu no alçapão');
            }
            else {
                p.score += 18;
            }
        }
    }
    else if (state.internal.quizPhase === 'drop' && state.internal.quizTimer <= 0) {
        const nextSq = Math.floor(Math.random() * 4);
        state.arena.safeQuadrant = nextSq;
        state.arena.quizWarn = true;
        state.internal.quizPhase = 'warn';
        state.internal.quizTimer = Math.max(2200, (def.cfg.swapMs || 4200) - 900);
        events.push({ type: 'announce', text: 'Zona segura: ' + QUAD_SYMBOLS[nextSq], value: nextSq });
    }
    clampToArena(state, events);
}
// ============================================================
// ARCH_GAUNTLET_TRACK - percurso linear com obstaculos e meta
// ============================================================
function initGauntlet(state, def) {
    const w = def.cfg.trackLength || 30;
    state.arena = { type: 'rect', radius: 0, safeRadius: 0, w, h: 7 };
    state.internal.finishCount = 0;
    state.players.forEach((p, i) => {
        p.x = -w / 2 + 2;
        p.y = -2.2 + (i / Math.max(1, state.players.length - 1)) * 4.4;
    });
    const obsCount = def.cfg.obstacles || 5;
    for (let i = 0; i < obsCount; i++) {
        spawnObject(state, {
            kind: 'hazard',
            x: -w / 2 + (i + 1) * (w / (obsCount + 1)),
            y: 0,
            r: 0.95,
            data: { phase: i * 1.1, amp: 2.6, speed: 1.5 + (i % 2) * 0.6, moving: true },
        });
    }
    spawnObject(state, {
        kind: 'goal',
        x: w / 2 - 1.2,
        y: 0,
        r: 1.5,
        data: { w: 1.4, h: 6.5 },
    });
}
function tickGauntlet(state, dt, _def, events) {
    const w = state.arena.w;
    for (const o of state.objects) {
        if (o.kind !== 'hazard' || !o.alive || !o.data.moving)
            continue;
        o.data.phase += (dt / 1000) * o.data.speed;
        o.y = Math.sin(o.data.phase) * o.data.amp;
    }
    for (const p of state.players) {
        if (!p.alive)
            continue;
        // Pontos de progresso para ranking live
        const prog = Math.max(0, Math.round(((p.x + w / 2) / w) * 60));
        if (prog > p.score)
            p.score = prog;
        for (const o of state.objects) {
            if (o.kind !== 'hazard' || !o.alive)
                continue;
            if (p.jumpZ > 1.0)
                continue;
            const d = Math.hypot(p.x - o.x, p.y - o.y);
            if (d < o.r + CONST.PLAYER_RADIUS) {
                const dx = p.x - o.x;
                const dy = p.y - o.y;
                const dd = Math.hypot(dx, dy) || 1;
                p.vx += (dx / dd) * 12;
                p.vy += (dy / dd) * 12;
                p.stun = Math.max(p.stun, 350);
                events.push({ type: 'shove', playerId: p.id, x: p.x, y: p.y });
            }
        }
        if (p.x >= w / 2 - 1.4) {
            state.internal.finishCount = (state.internal.finishCount || 0) + 1;
            const bonus = Math.max(20, 120 - (state.internal.finishCount - 1) * 20);
            p.score = 100 + bonus;
            p.alive = false;
            events.push({ type: 'finish', playerId: p.id, x: p.x, y: p.y, text: `🏁 ${p.name} chegou em ${state.internal.finishCount}º!` });
        }
    }
    const anyRacing = state.players.some(p => p.alive);
    if (!anyRacing)
        state.phase = 'ended';
    clampToArena(state, events);
}
// ============================================================
// ARCH_HAZARD_STORM - chuva de hazards com aviso no chao
// ============================================================
function initHazardStorm(state, def) {
    const R = def.cfg.R || 11;
    state.arena = { type: 'circle', radius: R, safeRadius: R };
    state.players.forEach((p, i) => {
        const a = (i / Math.max(1, state.players.length)) * Math.PI * 2;
        p.x = Math.cos(a) * R * 0.6;
        p.y = Math.sin(a) * R * 0.6;
    });
    state.internal.stormTimer = 300;
}
function tickHazardStorm(state, dt, def, events) {
    const R = state.arena.radius;
    const spawnEvery = Math.max(380, (def.cfg.spawnEvery || 750) - state.elapsedMs / 160);
    state.internal.stormTimer -= dt;
    for (const p of state.players) {
        if (p.alive)
            p.score += (dt / 1000) * 5;
    }
    if (state.internal.stormTimer <= 0) {
        state.internal.stormTimer = spawnEvery;
        const count = def.cfg.count || 2;
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * R * 0.85;
            spawnObject(state, {
                kind: 'warning',
                x: Math.cos(a) * r,
                y: Math.sin(a) * r,
                r: 1.9,
                ttl: def.cfg.warnMs || 950,
                data: { warn: true, maxTtl: def.cfg.warnMs || 950 },
            });
        }
    }
    for (const o of state.objects) {
        if (!o.alive)
            continue;
        if (o.kind === 'warning') {
            o.ttl -= dt;
            if (o.ttl <= 0) {
                o.kind = 'hazard';
                o.ttl = 320;
                events.push({ type: 'impact', x: o.x, y: o.y });
                for (const p of state.players) {
                    if (!p.alive)
                        continue;
                    if (p.jumpZ > 0.85)
                        continue;
                    const d = Math.hypot(p.x - o.x, p.y - o.y);
                    if (d < o.r)
                        eliminatePlayer(state, p, events, 'esmagado');
                }
            }
        }
        else if (o.kind === 'hazard') {
            o.ttl -= dt;
            if (o.ttl <= 0)
                o.alive = false;
        }
    }
    clampToArena(state, events);
}
// ============================================================
// ARCH_LOOT_ARENA - recolha, roubo e chuva de ouro
// ============================================================
function initLootArena(state, def) {
    const R = def.cfg.R || 12;
    state.arena = { type: 'circle', radius: R, safeRadius: R };
    state.players.forEach((p, i) => {
        const a = (i / Math.max(1, state.players.length)) * Math.PI * 2;
        p.x = Math.cos(a) * R * 0.5;
        p.y = Math.sin(a) * R * 0.5;
    });
    state.internal.lootTimer = 0;
    for (let i = 0; i < 10; i++)
        spawnLoot(state);
}
function spawnLoot(state) {
    if (state.objects.filter(o => o.alive && o.kind === 'coin').length >= 22)
        return;
    const R = state.arena.radius;
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * R * 0.85;
    const special = Math.random() < 0.2;
    spawnObject(state, {
        kind: 'coin',
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        r: special ? 0.85 : 0.6,
        data: { value: special ? 5 : 1, special },
    });
}
function tickLootArena(state, dt, def, events) {
    state.internal.lootTimer -= dt;
    if (state.internal.lootTimer <= 0) {
        state.internal.lootTimer = def.cfg.spawnEveryMs || 550;
        spawnLoot(state);
    }
    for (const p of state.players) {
        if (!p.alive)
            continue;
        for (const o of state.objects) {
            if (!o.alive || o.kind !== 'coin')
                continue;
            const d = Math.hypot(p.x - o.x, p.y - o.y);
            if (d < CONST.PLAYER_RADIUS + o.r) {
                p.score += o.data.value * 5;
                o.alive = false;
                events.push({ type: 'coin', playerId: p.id, targetId: o.id, value: o.data.value, x: o.x, y: o.y, color: o.data.special ? '#00ffee' : '#ffcc00' });
            }
        }
    }
    for (const p of state.players) {
        if (!p.alive || !p.input.shove)
            continue;
        p.input.shove = false;
        if (p.shoveCd > 0 || p.stun > 0)
            continue;
        p.shoveCd = CONST.SHOVE_COOLDOWN_MS;
        p.shoveAnimMs = CONST.SHOVE_ANIM_MS;
        events.push({ type: 'shove_swing', playerId: p.id, x: p.x, y: p.y });
        for (const t of state.players) {
            if (t === p || !t.alive)
                continue;
            const dx = t.x - p.x;
            const dy = t.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d < CONST.SHOVE_RANGE + 0.3) {
                const force = CONST.SHOVE_FORCE * (state.modifiers?.shoveMul ?? 1);
                t.vx += (dx / (d || 1)) * force;
                t.vy += (dy / (d || 1)) * force;
                if (t.score > 0) {
                    const steal = Math.max(5, Math.floor(t.score * 0.25));
                    t.score = Math.max(0, t.score - steal);
                    p.score += steal;
                    p.steals++;
                    events.push({ type: 'steal', playerId: p.id, targetId: t.id, value: steal, x: t.x, y: t.y, color: '#ffcc00' });
                }
                else {
                    events.push({ type: 'shove', playerId: p.id, targetId: t.id, x: t.x, y: t.y });
                }
            }
        }
    }
    clampToArena(state, events);
}
// ============================================================
// ARCH_TEAM_CLASH - futebol de taberna ou ogre contra todos
// ============================================================
function initTeamClash(state, def) {
    const w = def.cfg.w || 16;
    const h = def.cfg.h || 10;
    state.arena = { type: 'rect', radius: 0, safeRadius: 0, w, h };
    const n = state.players.length;
    const half = Math.max(1, Math.floor(n / 2));
    state.players.forEach((p, i) => {
        p.team = i < half ? 0 : 1;
        p.x = p.team === 0 ? -w / 2 + 2.5 : w / 2 - 2.5;
        p.y = ((i % half) - (half - 1) / 2) * 2.2;
    });
    if (def.cfg.mode === 'ball') {
        spawnObject(state, { kind: 'carry', x: 0, y: 0, r: 0.78, data: { ball: true } });
        spawnObject(state, { kind: 'goal', x: -w / 2 + 0.5, y: 0, r: 2.0, data: { team: 0, w: 0.8, h: 4.5 } });
        spawnObject(state, { kind: 'goal', x: w / 2 - 0.5, y: 0, r: 2.0, data: { team: 1, w: 0.8, h: 4.5 } });
    }
    if (def.cfg.mode === 'boss') {
        const bossIdx = Math.floor(Math.random() * state.players.length);
        const boss = state.players[bossIdx];
        if (boss) {
            boss.team = 0;
            boss.isBoss = true;
            boss.x = 0;
            boss.y = 0;
            state.players.forEach(p => {
                if (p !== boss) {
                    p.team = 1;
                    p.isBoss = false;
                }
            });
            state.events.push({ type: 'announce', text: `👹 ${boss.name} é o OGRE GIGANTE!` });
        }
    }
}
function tickTeamClash(state, dt, def, events) {
    const w = state.arena.w;
    const h = state.arena.h;
    if (def.cfg.mode === 'ball') {
        const ball = state.objects.find(o => o.data?.ball);
        if (ball) {
            const fr = Math.pow(0.95, dt / 50);
            ball.vx *= fr;
            ball.vy *= fr;
            ball.x += ball.vx * (dt / 1000);
            ball.y += ball.vy * (dt / 1000);
            for (const p of state.players) {
                if (!p.alive)
                    continue;
                const d = Math.hypot(p.x - ball.x, p.y - ball.y);
                if (d < CONST.PLAYER_RADIUS + ball.r) {
                    const dx = ball.x - p.x;
                    const dy = ball.y - p.y;
                    const dd = Math.hypot(dx, dy) || 1;
                    ball.vx += (dx / dd) * 7.5 + p.vx * 0.45;
                    ball.vy += (dy / dd) * 7.5 + p.vy * 0.45;
                }
            }
            if (Math.abs(ball.y) > h / 2 - ball.r) {
                ball.y = Math.sign(ball.y) * (h / 2 - ball.r);
                ball.vy = -ball.vy * 0.85;
            }
            if (Math.abs(ball.x) > w / 2 - ball.r) {
                if (Math.abs(ball.y) < 2.6) {
                    const scoringTeam = ball.x < 0 ? 1 : 0;
                    state.players.filter(p => p.team === scoringTeam).forEach(p => { p.score += 30; });
                    events.push({ type: 'goal', value: scoringTeam, x: ball.x, y: ball.y, text: `⚽ GOLO DA EQUIPA ${scoringTeam === 0 ? 'AZUL' : 'VERMELHA'}!` });
                    ball.x = 0;
                    ball.y = 0;
                    ball.vx = 0;
                    ball.vy = 0;
                }
                else {
                    ball.x = Math.sign(ball.x) * (w / 2 - ball.r);
                    ball.vx = -ball.vx * 0.85;
                }
            }
        }
    }
    else if (def.cfg.mode === 'boss') {
        for (const p of state.players) {
            if (p.alive && !p.isBoss)
                p.score += (dt / 1000) * 5;
        }
    }
    for (const p of state.players) {
        if (!p.alive || !p.input.shove)
            continue;
        p.input.shove = false;
        const hit = applyShove(state, p, events);
        if (hit && p.isBoss && def.cfg.mode === 'boss') {
            p.score += 12;
            for (const t of state.players) {
                if (t !== p && t.alive && Math.hypot(t.x - p.x, t.y - p.y) < 3.2) {
                    t.score = Math.max(0, t.score - 10);
                    events.push({ type: 'boss_hit', playerId: p.id, targetId: t.id, x: t.x, y: t.y });
                }
            }
        }
    }
    clampToArena(state, events);
}
// ============================================================
// ARCH_MICRO_DUEL - duelo relampago com arena a encolher
// ============================================================
function initMicroDuel(state, def) {
    const R = def.cfg.R || 6;
    state.arena = { type: 'circle', radius: R, safeRadius: R };
    state.players.forEach((p, i) => {
        const a = (i / Math.max(1, state.players.length)) * Math.PI * 2;
        p.x = Math.cos(a) * R * 0.65;
        p.y = Math.sin(a) * R * 0.65;
    });
    state.internal.shrinkEvery = def.cfg.shrinkMs || 4000;
    state.internal.shrinkTimer = state.internal.shrinkEvery;
}
function tickMicroDuel(state, dt, _def, events) {
    for (const p of state.players) {
        if (p.alive)
            p.score += (dt / 1000) * 6;
    }
    state.internal.shrinkTimer -= dt;
    if (state.internal.shrinkTimer <= 0) {
        state.internal.shrinkTimer = state.internal.shrinkEvery;
        state.arena.safeRadius = Math.max(1.8, state.arena.safeRadius - 0.85);
        events.push({ type: 'announce', text: '🔥 A arena está a encolher!' });
    }
    clampToArena(state, events);
}
// ============================================================
// Dispatcher publico
// ============================================================
const INIT_MAP = {
    ARCH_RING_DROP: initRingDrop,
    ARCH_KING_OBJECT: initKingObject,
    ARCH_QUIZ_FLOOR: initQuizFloor,
    ARCH_GAUNTLET_TRACK: initGauntlet,
    ARCH_HAZARD_STORM: initHazardStorm,
    ARCH_LOOT_ARENA: initLootArena,
    ARCH_TEAM_CLASH: initTeamClash,
    ARCH_MICRO_DUEL: initMicroDuel,
};
const TICK_MAP = {
    ARCH_RING_DROP: tickRingDrop,
    ARCH_KING_OBJECT: tickKingObject,
    ARCH_QUIZ_FLOOR: tickQuizFloor,
    ARCH_GAUNTLET_TRACK: tickGauntlet,
    ARCH_HAZARD_STORM: tickHazardStorm,
    ARCH_LOOT_ARENA: tickLootArena,
    ARCH_TEAM_CLASH: tickTeamClash,
    ARCH_MICRO_DUEL: tickMicroDuel,
};
export function initArchetype(state, def) {
    INIT_MAP[def.arch]?.(state, def);
}
export function tickArchetype(state, dtMs, def, events) {
    // Limpa objetos mortos para nao acumular memoria
    if (state.objects.length > 60) {
        state.objects = state.objects.filter(o => o.alive);
    }
    for (const p of state.players) {
        if (!p.alive)
            continue;
        integratePlayer(p, dtMs, state);
        if (p.input.jump) {
            applyJump(p, state, events);
            p.input.jump = false;
        }
        if (p.input.dash) {
            applyDash(p, state, events);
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
    checkTraps(state, dtMs, events);
    TICK_MAP[def.arch]?.(state, dtMs, def, events);
    const alive = state.players.filter(p => p.alive).length;
    if (state.players.length > 1 &&
        alive <= 1 &&
        def.arch !== 'ARCH_GAUNTLET_TRACK' &&
        def.arch !== 'ARCH_LOOT_ARENA' &&
        def.arch !== 'ARCH_TEAM_CLASH' &&
        !(def.arch === 'ARCH_KING_OBJECT' && !def.cfg.bombMode)) {
        // Bonus de sobrevivencia ao ultimo vivo
        const winner = state.players.find(p => p.alive);
        if (winner)
            winner.score += 30;
        state.phase = 'ended';
    }
    if (state.elapsedMs >= state.durationMs)
        state.phase = 'ended';
}
