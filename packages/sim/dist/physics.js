// ============================================================
// JAVARDICE - Fisica partilhada (modifiers, salto, colisoes, KO)
// ============================================================
import { CONST } from './types.js';
export function integratePlayer(p, dtMs, state) {
    if (!p.alive)
        return;
    const dt = dtMs / 1000;
    const sm = state.modifiers?.speedMul ?? 1;
    const fr = state.modifiers?.friction ?? CONST.FRICTION;
    if (p.stun > 0) {
        p.stun = Math.max(0, p.stun - dtMs);
        p.vx *= 0.72;
        p.vy *= 0.72;
    }
    else if (p.dashRem > 0) {
        p.dashRem = Math.max(0, p.dashRem - dtMs);
    }
    else {
        const spd = CONST.BASE_SPEED * sm * (p.isBoss ? 0.88 : 1);
        const rawLen = Math.hypot(p.input.dx, p.input.dy);
        if (rawLen > 0.08) {
            const mag = Math.min(1, rawLen);
            const ndx = p.input.dx / rawLen;
            const ndy = p.input.dy / rawLen;
            p.vx += ndx * spd * mag * 8.5 * dt;
            p.vy += ndy * spd * mag * 8.5 * dt;
            p.facing = Math.atan2(ndy, ndx);
        }
    }
    // Atrito ajustado ao timestep (estavel em qualquer Hz)
    const frStep = Math.pow(fr, dtMs / 50);
    p.vx *= frStep;
    p.vy *= frStep;
    const dm = state.modifiers?.dashMul ?? 1;
    const maxV = CONST.DASH_SPEED * Math.max(1, dm) * (p.isBoss ? 0.95 : 1);
    const v = Math.hypot(p.vx, p.vy);
    if (v > maxV) {
        p.vx = (p.vx / v) * maxV;
        p.vy = (p.vy / v) * maxV;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Fisica vertical (salto)
    if (p.jumpZ > 0 || p.jumpVz > 0) {
        const grav = CONST.GRAVITY / (state.modifiers?.jumpMul ?? 1);
        p.jumpZ += p.jumpVz * dt;
        p.jumpVz -= grav * dt;
        if (p.jumpZ <= 0) {
            p.jumpZ = 0;
            p.jumpVz = 0;
        }
    }
    if (p.shoveCd > 0)
        p.shoveCd = Math.max(0, p.shoveCd - dtMs);
    if (p.shoveAnimMs > 0)
        p.shoveAnimMs = Math.max(0, p.shoveAnimMs - dtMs);
    if (p.dashCd > 0)
        p.dashCd = Math.max(0, p.dashCd - dtMs);
    if (p.jumpRem > 0)
        p.jumpRem = Math.max(0, p.jumpRem - dtMs);
}
export function applyJump(p, state, events) {
    if (!p.alive || p.stun > 0 || p.jumpZ > 0.02)
        return;
    const jm = state.modifiers?.jumpMul ?? 1;
    p.jumpVz = CONST.JUMP_VELOCITY * Math.sqrt(jm);
    p.jumpRem = CONST.JUMP_DURATION_MS;
    events.push({ type: 'jump', playerId: p.id, x: p.x, y: p.y });
}
export function applyDash(p, state, events) {
    if (p.dashCd > 0 || !p.alive || p.stun > 0)
        return;
    const dm = state.modifiers?.dashMul ?? 1;
    if (dm <= 0) {
        events.push({ type: 'announce', text: 'Pernas pesadas! Dash desativado.' });
        p.dashCd = 500;
        return;
    }
    const rawLen = Math.hypot(p.input.dx, p.input.dy);
    const ndx = rawLen > 0.1 ? p.input.dx / rawLen : Math.cos(p.facing);
    const ndy = rawLen > 0.1 ? p.input.dy / rawLen : Math.sin(p.facing);
    p.facing = Math.atan2(ndy, ndx);
    p.vx = ndx * CONST.DASH_SPEED * dm;
    p.vy = ndy * CONST.DASH_SPEED * dm;
    p.dashRem = CONST.DASH_DURATION_MS;
    p.dashCd = CONST.DASH_COOLDOWN_MS;
    events.push({ type: 'dash', playerId: p.id, x: p.x, y: p.y });
}
export function applyShove(state, from, events) {
    if (from.shoveCd > 0 || !from.alive || from.stun > 0)
        return false;
    from.shoveCd = CONST.SHOVE_COOLDOWN_MS;
    from.shoveAnimMs = CONST.SHOVE_ANIM_MS;
    const fx = Math.cos(from.facing);
    const fy = Math.sin(from.facing);
    const range = CONST.SHOVE_RANGE * (from.isBoss ? 1.55 : 1) * Math.max(1, state.modifiers?.radiusMul ?? 1);
    const force = CONST.SHOVE_FORCE * (state.modifiers?.shoveMul ?? 1) * (from.isBoss ? 1.55 : 1);
    let hit = false;
    events.push({ type: 'shove_swing', playerId: from.id, x: from.x, y: from.y });
    for (const t of state.players) {
        if (t === from || !t.alive)
            continue;
        const dx = t.x - from.x;
        const dy = t.y - from.y;
        const d = Math.hypot(dx, dy);
        if (d > range)
            continue;
        const dot = (dx * fx + dy * fy) / (d || 1);
        if (d > 0.7 && dot < 0.25)
            continue;
        const nx = dx / (d || 1);
        const ny = dy / (d || 1);
        t.vx += nx * force;
        t.vy += ny * force;
        t.jumpVz = Math.max(t.jumpVz, 3.2);
        t.lastHitBy = from.id;
        t.lastHitAt = state.elapsedMs;
        hit = true;
        events.push({ type: 'shove', playerId: from.id, targetId: t.id, x: t.x, y: t.y, color: t.color });
        if (t.holding)
            dropHeld(state, t, events);
    }
    if (hit)
        events.push({ type: 'shove_land', playerId: from.id, x: from.x, y: from.y });
    return hit;
}
export function dropHeld(state, p, events) {
    if (!p.holding)
        return;
    const obj = state.objects.find(o => o.id === p.holding);
    if (!obj) {
        p.holding = null;
        return;
    }
    obj.data.holder = null;
    obj.x = p.x + Math.cos(p.facing) * 0.8;
    obj.y = p.y + Math.sin(p.facing) * 0.8;
    obj.vx = p.vx * 0.4;
    obj.vy = p.vy * 0.4;
    p.holding = null;
    events.push({ type: 'drop', playerId: p.id, targetId: obj.id, x: p.x, y: p.y });
}
export function resolveCollisions(state) {
    const rm = state.modifiers?.radiusMul ?? 1;
    const ps = state.players.filter(p => p.alive);
    for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
            const a = ps[i];
            const b = ps[j];
            // Dash ou salto alto permite atravessar parcialmente
            if (Math.abs(a.jumpZ - b.jumpZ) > 0.9)
                continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            const ra = CONST.PLAYER_RADIUS * rm * (a.isBoss ? 1.45 : 1);
            const rb = CONST.PLAYER_RADIUS * rm * (b.isBoss ? 1.45 : 1);
            const min = ra + rb;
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
                    const bounce = 0.65;
                    a.vx -= rvn * nx * bounce;
                    a.vy -= rvn * ny * bounce;
                    b.vx += rvn * nx * bounce;
                    b.vy += rvn * ny * bounce;
                }
            }
        }
    }
}
export function checkTraps(state, dtMs, events) {
    for (const o of state.objects) {
        if (!o.alive || o.kind !== 'trap')
            continue;
        o.ttl -= dtMs;
        if (o.ttl <= 0) {
            o.alive = false;
            continue;
        }
        for (const p of state.players) {
            if (!p.alive || p.jumpZ > 0.6)
                continue;
            const d = Math.hypot(p.x - o.x, p.y - o.y);
            if (d < o.r + CONST.PLAYER_RADIUS) {
                o.alive = false;
                p.stun = Math.max(p.stun, 1100);
                p.vx += (Math.random() - 0.5) * 9;
                p.vy += (Math.random() - 0.5) * 9;
                p.jumpVz = 4.2;
                events.push({ type: 'slip', playerId: p.id, x: p.x, y: p.y, text: p.name + ' escorregou!' });
                break;
            }
        }
    }
}
export function eliminatePlayer(state, p, events, cause = 'caiu') {
    if (!p.alive)
        return;
    p.alive = false;
    p.deaths++;
    let killerId;
    if (p.lastHitBy && state.elapsedMs - p.lastHitAt <= CONST.KO_ATTRIBUTION_MS) {
        const killer = state.players.find(k => k.id === p.lastHitBy);
        if (killer && killer !== p) {
            killer.kos++;
            killer.score += 18;
            killerId = killer.id;
        }
    }
    if (p.holding)
        dropHeld(state, p, events);
    events.push({
        type: 'ko',
        playerId: p.id,
        targetId: killerId,
        x: p.x,
        y: p.y,
        color: p.color,
        text: killerId ? `${p.name} foi despachado!` : `${p.name} ${cause}!`,
    });
}
export function clampToArena(state, events) {
    const { arena } = state;
    const bounce = state.modifiers?.bounceRim ?? false;
    for (const p of state.players) {
        if (!p.alive)
            continue;
        if (arena.type === 'circle') {
            const d = Math.hypot(p.x, p.y);
            if (d > arena.safeRadius) {
                if (bounce && d < arena.safeRadius + 1.2) {
                    const nx = p.x / d;
                    const ny = p.y / d;
                    p.vx = -nx * Math.max(6, Math.abs(p.vx) * 1.25);
                    p.vy = -ny * Math.max(6, Math.abs(p.vy) * 1.25);
                    p.x = nx * (arena.safeRadius - 0.15);
                    p.y = ny * (arena.safeRadius - 0.15);
                    events.push({ type: 'bounce', playerId: p.id, x: p.x, y: p.y });
                }
                else {
                    eliminatePlayer(state, p, events, 'caiu da arena');
                }
            }
        }
        else if (arena.type === 'line') {
            const hw = arena.halfWidth || 1.6;
            const hl = arena.radius || 12;
            if (Math.abs(p.x) > hl) {
                p.x = Math.sign(p.x) * hl;
                p.vx = -p.vx * 0.5;
            }
            if (Math.abs(p.y) > hw) {
                if (bounce && Math.abs(p.y) < hw + 0.9) {
                    p.vy = -Math.sign(p.y) * Math.max(5.5, Math.abs(p.vy) * 1.2);
                    p.y = Math.sign(p.y) * (hw - 0.12);
                    events.push({ type: 'bounce', playerId: p.id, x: p.x, y: p.y });
                }
                else {
                    eliminatePlayer(state, p, events, 'caiu da ponte');
                }
            }
        }
        else if (arena.type === 'quadrants') {
            const w = arena.w || 12;
            const h = arena.h || 12;
            if (Math.abs(p.x) > w / 2 || Math.abs(p.y) > h / 2) {
                eliminatePlayer(state, p, events, 'caiu do alçapão');
            }
        }
        else if (arena.type === 'rect') {
            const w = arena.w || 16;
            const h = arena.h || 10;
            if (Math.abs(p.x) > w / 2 - 0.3) {
                p.x = Math.sign(p.x) * (w / 2 - 0.3);
                p.vx *= -0.4;
            }
            if (Math.abs(p.y) > h / 2 - 0.3) {
                p.y = Math.sign(p.y) * (h / 2 - 0.3);
                p.vy *= -0.4;
            }
        }
    }
}
