// ============================================================
// JAVARDICE - Gestao de salas, modo Tabuleiro e maquina de estados
// ============================================================
import { GAMES, GAMES_BY_ID, initArchetype, tickArchetype, tickBotAI, placementPoints, placementCoins, computeRoundPlacements, awardCoins, applySabotage, applyModifiers, MODIFIER_POOL, MODIFIER_LABELS, sanitizeHat, sanitizeColor, COLORS, HATS, generateBoard, rollDice, movePlayer, resolveTile, advanceTurn, currentPlayerId, } from '@javardice/sim';
import { quantize, } from '@javardice/protocol';
const rooms = new Map();
const MAX_ROOMS = parseInt(process.env.MAX_ROOMS || '12', 10);
const ROUND_BRIEFING_MS = 4500;
const ROUND_COUNTDOWN_MS = 3000;
const ROUND_RESULTS_MS = 5200;
const BOARD_ANIM_MS = 1800;
const BOARD_RESOLVE_MS = 2600;
const BOARD_HUMAN_AUTOROLL_MS = 25000;
const BOARD_BOT_AUTOROLL_MS = 1200;
const EMPTY_ROOM_TTL_MS = 30000;
const BOT_NAMES = ['Zeze', 'Tó-Zé', 'Marias', 'Bobo', 'Frigideira', 'Ogre', 'Pipas', 'Rato'];
const BOT_PERSONALITIES = ['brutamontes', 'rato', 'calculista', 'kamikaze', 'trapalhao'];
const CURATED_ORDER = [
    'pan_panic', 'crown_king', 'gold_rush', 'barrel_dodge', 'hot_potato',
    'trapdoor_quiz', 'muralha_javarde', 'futebol_de_taberna', 'boss_ogre', 'sudden_death',
];
function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 5; i++)
        s += chars[Math.floor(Math.random() * chars.length)];
    return s;
}
function makeSimPlayer(slot, name, isBot, personality, hat, color) {
    return {
        id: 'p' + slot + '-' + Math.random().toString(36).slice(2, 6),
        name: name.slice(0, 16) || (isBot ? 'Bot ' + slot : 'Jogador'),
        slot,
        color: sanitizeColor(color, slot),
        hat: sanitizeHat(hat ?? (isBot ? HATS[(slot + 1) % HATS.length].id : 'none')),
        isBot,
        personality,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        jumpZ: 0,
        jumpVz: 0,
        facing: 0,
        alive: true,
        team: 0,
        score: 0,
        kos: 0,
        deaths: 0,
        holding: null,
        stamina: 100,
        shoveCd: 0,
        shoveAnimMs: 0,
        dashCd: 0,
        dashRem: 0,
        jumpRem: 0,
        stun: 0,
        foggedUntil: 0,
        lastHitBy: null,
        lastHitAt: -99999,
        isBoss: false,
        connected: true,
        input: { dx: 0, dy: 0, shove: false, dash: false, jump: false },
        coinsSpent: 0,
        sabotageCount: 0,
        steals: 0,
        stars: 0,
        totalScore: 0,
        totalKos: 0,
        totalDeaths: 0,
    };
}
function toPlayerSnap(room, p) {
    const nowElapsed = room.sim?.elapsedMs ?? 0;
    return {
        id: p.id,
        slot: p.slot,
        name: p.name,
        color: p.color,
        hat: p.hat,
        x: quantize(p.x),
        y: quantize(p.y),
        jumpH: quantize(p.jumpZ),
        facing: quantize(p.facing),
        alive: p.alive,
        team: p.team,
        score: Math.round(p.score),
        totalScore: Math.round(p.totalScore),
        coins: Math.round(room.wallet[p.id] || 0),
        stars: p.stars,
        kos: p.kos,
        deaths: p.deaths,
        holding: p.holding,
        stamina: p.stamina,
        dashCd: Math.round(p.dashCd),
        shoveCd: Math.round(p.shoveCd),
        shoveActive: p.shoveAnimMs > 0,
        dashActive: p.dashRem > 0,
        stun: Math.round(p.stun),
        fogged: p.foggedUntil > nowElapsed,
        isBoss: p.isBoss,
        isBot: p.isBot,
        connected: p.isBot ? true : p.connected,
        personality: p.personality,
    };
}
function nextFreeSlot(room) {
    const used = new Set(room.players.map(p => p.slot));
    for (let i = 0; i < 8; i++) {
        if (!used.has(i))
            return i;
    }
    return -1;
}
export function createRoom(hostName, ws, hat, color, mode = 'board') {
    if (rooms.size >= MAX_ROOMS)
        return { error: 'MAX_ROOMS' };
    let code;
    do {
        code = genCode();
    } while (rooms.has(code));
    const room = {
        code,
        mode: mode === 'quick' ? 'quick' : 'board',
        phase: 'LOBBY',
        round: 0,
        totalRounds: 5,
        boardTurns: 5,
        playlist: 'random',
        hostSlot: 0,
        players: [],
        bots: new Map(),
        recentGames: [],
        modifierIds: [],
        roundStartedAt: 0,
        countdownAt: 0,
        phaseStartedAt: Date.now(),
        wallet: {},
        clients: new Map(),
        roundHistory: [],
        createdAt: Date.now(),
        lastEmptyAt: 0,
    };
    const player = makeSimPlayer(0, hostName, false, 'calculista', hat, color ?? COLORS[0]);
    room.players.push(player);
    room.wallet[player.id] = 20;
    const token = Math.random().toString(36).slice(2, 14);
    room.clients.set(token, { ws, slots: new Set([0]), primarySlot: 0, token });
    rooms.set(code, room);
    return { code, slot: 0, token, playerId: player.id };
}
export function joinRoom(code, name, ws, token, hat, color) {
    const room = rooms.get(code);
    if (!room)
        return { error: 'NO_ROOM' };
    room.lastEmptyAt = 0;
    if (token) {
        const existing = room.clients.get(token);
        if (existing) {
            existing.ws = ws;
            const p = room.players.find(x => x.slot === existing.primarySlot);
            if (p) {
                p.connected = true;
                if (hat)
                    p.hat = sanitizeHat(hat);
                if (color)
                    p.color = sanitizeColor(color, p.slot);
                return { slot: p.slot, token, playerId: p.id };
            }
        }
    }
    if (room.phase !== 'LOBBY')
        return { error: 'IN_PROGRESS' };
    const slot = nextFreeSlot(room);
    if (slot < 0)
        return { error: 'FULL' };
    const player = makeSimPlayer(slot, name, false, 'calculista', hat, color ?? COLORS[slot % COLORS.length]);
    room.players.push(player);
    room.wallet[player.id] = 20;
    const newToken = Math.random().toString(36).slice(2, 14);
    room.clients.set(newToken, { ws, slots: new Set([slot]), primarySlot: slot, token: newToken });
    return { slot, token: newToken, playerId: player.id };
}
export function pairPad(code, slot, ws, name, hat, color) {
    const room = rooms.get(code.toUpperCase());
    if (!room)
        return { error: 'NO_ROOM' };
    room.lastEmptyAt = 0;
    if (slot !== undefined && Number.isFinite(slot)) {
        const player = room.players.find(p => p.slot === slot);
        if (player) {
            player.connected = true;
            const token = 'pad-' + Math.random().toString(36).slice(2, 12);
            room.clients.set(token, { ws, slots: new Set([slot]), primarySlot: slot, token });
            return { slot, token, playerId: player.id };
        }
    }
    // Se nao especificou slot (ex: QR geral do lobby), entra como novo jogador!
    if (room.phase !== 'LOBBY')
        return { error: 'IN_PROGRESS' };
    const free = nextFreeSlot(room);
    if (free < 0)
        return { error: 'FULL' };
    const player = makeSimPlayer(free, name || 'Pad ' + (free + 1), false, 'calculista', hat, color ?? COLORS[free % COLORS.length]);
    room.players.push(player);
    room.wallet[player.id] = 20;
    const token = 'pad-' + Math.random().toString(36).slice(2, 12);
    room.clients.set(token, { ws, slots: new Set([free]), primarySlot: free, token });
    return { slot: free, token, playerId: player.id };
}
export function addLocalPlayer(code, ownerToken, name, hat, color) {
    const room = rooms.get(code);
    if (!room)
        return { error: 'NO_ROOM' };
    if (room.phase !== 'LOBBY')
        return { error: 'IN_PROGRESS' };
    const conn = room.clients.get(ownerToken);
    if (!conn)
        return { error: 'NO_CONN' };
    const slot = nextFreeSlot(room);
    if (slot < 0)
        return { error: 'FULL' };
    const pName = name || `Comando ${slot + 1}`;
    const player = makeSimPlayer(slot, pName, false, 'calculista', hat, color ?? COLORS[slot % COLORS.length]);
    room.players.push(player);
    room.wallet[player.id] = 20;
    conn.slots.add(slot);
    return { slot, playerId: player.id, name: player.name };
}
export function removePlayer(code, slot) {
    const room = rooms.get(code);
    if (!room || room.phase !== 'LOBBY' || slot === room.hostSlot)
        return false;
    const idx = room.players.findIndex(p => p.slot === slot);
    if (idx < 0)
        return false;
    const [removed] = room.players.splice(idx, 1);
    room.bots.delete(slot);
    delete room.wallet[removed.id];
    for (const [tk, c] of room.clients) {
        c.slots.delete(slot);
        if (c.slots.size === 0)
            room.clients.delete(tk);
    }
    return true;
}
export function updateProfile(room, slot, name, hat, color) {
    const p = room.players.find(x => x.slot === slot);
    if (!p)
        return;
    if (name)
        p.name = name.slice(0, 16);
    if (hat)
        p.hat = sanitizeHat(hat);
    if (color)
        p.color = sanitizeColor(color, slot);
}
export function addBot(code, slot, personality) {
    const room = rooms.get(code);
    if (!room || room.phase !== 'LOBBY')
        return false;
    const targetSlot = slot !== undefined && slot >= 0 && slot <= 7 && !room.players.some(p => p.slot === slot)
        ? slot
        : nextFreeSlot(room);
    if (targetSlot < 0)
        return false;
    const pers = personality && BOT_PERSONALITIES.includes(personality)
        ? personality
        : BOT_PERSONALITIES[Math.floor(Math.random() * BOT_PERSONALITIES.length)];
    const botName = BOT_NAMES[targetSlot % BOT_NAMES.length] + ' (Bot)';
    const bot = makeSimPlayer(targetSlot, botName, true, pers);
    room.players.push(bot);
    room.bots.set(targetSlot, pers);
    room.wallet[bot.id] = 20;
    return true;
}
export function handleDisconnect(code, token) {
    const room = rooms.get(code);
    if (!room)
        return;
    const conn = room.clients.get(token);
    if (!conn)
        return;
    room.clients.delete(token);
    for (const s of conn.slots) {
        const p = room.players.find(x => x.slot === s);
        if (p) {
            if (room.phase === 'LOBBY' && s !== room.hostSlot) {
                room.players = room.players.filter(x => x.slot !== s);
                delete room.wallet[p.id];
            }
            else {
                p.connected = false;
            }
        }
    }
    // Se o host desconectar no meio do jogo, promove o próximo humano ligado
    if (!room.players.some(p => p.slot === room.hostSlot && p.connected)) {
        const nextHuman = room.players.find(p => !p.isBot && p.connected);
        if (nextHuman)
            room.hostSlot = nextHuman.slot;
    }
    if (room.clients.size === 0) {
        room.lastEmptyAt = Date.now();
    }
}
export function getRoom(code) {
    return rooms.get(code);
}
export function getAllRoomCodes() {
    return [...rooms.keys()];
}
export function getTotalConnectedPlayers() {
    let n = 0;
    for (const r of rooms.values()) {
        n += r.players.filter(p => !p.isBot && p.connected).length;
    }
    return n;
}
export function roomSnapshot(room) {
    const def = room.minigameId ? GAMES_BY_ID[room.minigameId] : undefined;
    return {
        code: room.code,
        mode: room.mode,
        phase: room.phase,
        round: room.round,
        totalRounds: room.mode === 'board' ? room.boardTurns : room.totalRounds,
        boardTurns: room.boardTurns,
        playlist: room.playlist,
        players: [...room.players]
            .sort((a, b) => a.slot - b.slot)
            .map(p => toPlayerSnap(room, p)),
        bots: [...room.bots.entries()].map(([slot, pers]) => ({ slot, personality: pers })),
        minigameId: room.minigameId,
        briefing: def
            ? { id: def.id, title: def.brief.title, rules: def.brief.rules, arch: def.arch, dur: def.dur }
            : undefined,
        modifierIds: room.modifierIds,
        modifierLabels: room.modifierIds.map(id => MODIFIER_LABELS[id] || id),
        roundStartedAt: room.roundStartedAt,
        countdownRemainMs: room.phase === 'ROUND_COUNTDOWN'
            ? Math.max(0, room.countdownAt - Date.now())
            : undefined,
        hostSlot: room.hostSlot,
        coins: { ...room.wallet },
        currentSuddenDeath: room.minigameId === 'sudden_death',
        board: room.board
            ? {
                size: room.board.size,
                tiles: room.board.tiles.map(t => ({ ...t })),
                positions: { ...room.board.positions },
                starTiles: [...room.board.starTiles],
                turnOrder: [...room.board.turnOrder],
                currentTurnIdx: room.board.currentTurnIdx,
                turnNumber: room.board.turnNumber,
                totalTurns: room.board.totalTurns,
                finished: room.board.finished,
                lastRoll: room.board.lastRoll,
                lastFrom: room.board.lastFrom,
                lastTo: room.board.lastTo,
                lastPlayerId: room.board.lastPlayerId,
                lastMessage: room.board.lastMessage,
                lastWarpTo: room.board.lastWarpTo,
            }
            : undefined,
        results: room.results,
        podium: room.podium,
    };
}
export function broadcast(room, msg, send) {
    for (const c of room.clients.values())
        send(c.ws, msg);
}
export function broadcastRoomState(room, send) {
    broadcast(room, { t: 'ROOM_STATE', code: room.code, state: roomSnapshot(room) }, send);
}
function pickMinigame(room, filter) {
    const count = Math.max(2, room.players.length);
    let pool = GAMES.filter(g => g.minP <= count && g.maxP >= count);
    if (filter === 'duel')
        pool = GAMES.filter(g => g.tags.includes('duel'));
    else if (filter === 'boss')
        pool = GAMES.filter(g => g.tags.includes('boss'));
    if (!pool.length)
        pool = GAMES;
    if (room.playlist === 'curated' && !filter) {
        const id = CURATED_ORDER[(room.round - 1) % CURATED_ORDER.length];
        if (GAMES_BY_ID[id])
            return GAMES_BY_ID[id];
    }
    const fresh = pool.filter(g => !room.recentGames.includes(g.id));
    const use = fresh.length ? fresh : pool;
    const pick = use[Math.floor(Math.random() * use.length)];
    room.recentGames.push(pick.id);
    if (room.recentGames.length > 6)
        room.recentGames.shift();
    return pick;
}
export function startGame(room, send) {
    // Garante pelo menos 2 jogadores para ser divertido!
    if (room.players.length < 2) {
        addBot(room.code);
    }
    room.round = 0;
    room.roundHistory = [];
    room.recentGames = [];
    room.results = undefined;
    room.podium = undefined;
    for (const p of room.players) {
        p.totalScore = 0;
        p.totalKos = 0;
        p.totalDeaths = 0;
        p.stars = 0;
        p.score = 0;
        room.wallet[p.id] = 20;
    }
    if (room.mode === 'board') {
        const order = room.players.map(p => p.id).sort(() => Math.random() - 0.5);
        room.board = generateBoard(order, room.boardTurns);
        room.phase = 'BOARD_TURN';
        room.phaseStartedAt = Date.now();
        room.round = 1;
        broadcastRoomState(room, send);
        return;
    }
    startNextMinigame(room, send);
}
export function startNextMinigame(room, send, filter) {
    if (room.mode === 'quick') {
        room.round++;
        if (room.round > room.totalRounds) {
            room.phase = 'FINAL_PODIUM';
            room.phaseStartedAt = Date.now();
            sendPodium(room, send);
            return;
        }
    }
    const pick = pickMinigame(room, filter);
    room.minigameId = pick.id;
    room.modifierIds = [];
    if (Math.random() < 0.72) {
        const m1 = MODIFIER_POOL[Math.floor(Math.random() * MODIFIER_POOL.length)];
        room.modifierIds.push(m1);
        // Rondas finais têm 2 modifiers!
        if ((room.mode === 'quick' && room.round === room.totalRounds) || Math.random() < 0.2) {
            const m2 = MODIFIER_POOL.find(m => m !== m1);
            if (m2)
                room.modifierIds.push(m2);
        }
    }
    room.phase = 'ROUND_BRIEFING';
    room.phaseStartedAt = Date.now();
    broadcastRoomState(room, send);
}
export function triggerBoardRoll(room, requesterSlot, send) {
    if (room.phase !== 'BOARD_TURN' || !room.board)
        return false;
    const activeId = currentPlayerId(room.board);
    const activePlayer = room.players.find(p => p.id === activeId);
    if (!activePlayer)
        return false;
    // Permite o jogador da vez OU o host (caso o jogador esteja desconectado) rolar
    if (requesterSlot !== undefined &&
        requesterSlot !== activePlayer.slot &&
        requesterSlot !== room.hostSlot &&
        !activePlayer.isBot) {
        return false;
    }
    const roll = rollDice();
    const move = movePlayer(room.board, activePlayer.id, roll);
    room.pendingPassedStar = move.passedStarTile;
    room.board.lastMessage = `🎲 ${activePlayer.name} tirou ${roll}!`;
    room.phase = 'BOARD_ANIM';
    room.phaseStartedAt = Date.now();
    broadcastRoomState(room, send);
    return true;
}
export function returnToLobby(room, send) {
    room.phase = 'LOBBY';
    room.sim = undefined;
    room.board = undefined;
    room.results = undefined;
    room.podium = undefined;
    room.round = 0;
    room.minigameId = undefined;
    room.modifierIds = [];
    room.phaseStartedAt = Date.now();
    for (const p of room.players) {
        p.score = 0;
        p.kos = 0;
        p.deaths = 0;
        p.stars = 0;
        p.totalScore = 0;
        p.totalKos = 0;
        p.totalDeaths = 0;
        p.alive = true;
        p.isBoss = false;
        room.wallet[p.id] = 20;
    }
    broadcastRoomState(room, send);
}
export function tickRoom(room, dtMs, send) {
    const now = Date.now();
    if (room.clients.size === 0 && room.lastEmptyAt > 0 && now - room.lastEmptyAt > EMPTY_ROOM_TTL_MS) {
        rooms.delete(room.code);
        return;
    }
    // ── MODO TABULEIRO ─────────────────────────────────────────
    if (room.phase === 'BOARD_TURN' && room.board) {
        const activeId = currentPlayerId(room.board);
        const active = room.players.find(p => p.id === activeId);
        const waitMs = active?.isBot ? BOARD_BOT_AUTOROLL_MS : BOARD_HUMAN_AUTOROLL_MS;
        if (now - room.phaseStartedAt >= waitMs) {
            triggerBoardRoll(room, undefined, send);
        }
        return;
    }
    if (room.phase === 'BOARD_ANIM' && room.board) {
        if (now - room.phaseStartedAt >= BOARD_ANIM_MS) {
            const activeId = currentPlayerId(room.board);
            const active = room.players.find(p => p.id === activeId);
            const coins = room.wallet[activeId] || 0;
            const res = resolveTile(room.board, activeId, coins, room.pendingPassedStar);
            room.pendingPassedStar = undefined;
            if (res.coinsDelta !== 0)
                awardCoins(room.wallet, activeId, res.coinsDelta);
            if (res.starsDelta !== 0)
                active.stars += res.starsDelta;
            room.board.lastMessage = res.message;
            room.pendingTrigger = res.triggerMinigame
                ? 'minigame'
                : res.triggerDuel
                    ? 'duel'
                    : res.triggerBoss
                        ? 'boss'
                        : undefined;
            room.phase = 'BOARD_RESOLVE';
            room.phaseStartedAt = now;
            broadcastRoomState(room, send);
        }
        return;
    }
    if (room.phase === 'BOARD_RESOLVE' && room.board) {
        if (now - room.phaseStartedAt >= BOARD_RESOLVE_MS) {
            if (room.pendingTrigger) {
                const trig = room.pendingTrigger;
                room.pendingTrigger = undefined;
                startNextMinigame(room, send, trig === 'minigame' ? undefined : trig);
                return;
            }
            const { roundComplete, gameOver } = advanceTurn(room.board);
            room.round = Math.min(room.boardTurns, room.board.turnNumber);
            if (gameOver) {
                room.phase = 'FINAL_PODIUM';
                room.phaseStartedAt = now;
                sendPodium(room, send);
                return;
            }
            // No fim de cada ronda completa do tabuleiro, toca um minijogo para todos!
            if (roundComplete) {
                startNextMinigame(room, send);
                return;
            }
            room.phase = 'BOARD_TURN';
            room.phaseStartedAt = now;
            broadcastRoomState(room, send);
        }
        return;
    }
    // ── MINIJOGOS ──────────────────────────────────────────────
    if (room.phase === 'ROUND_BRIEFING') {
        if (now - room.phaseStartedAt >= ROUND_BRIEFING_MS) {
            room.phase = 'ROUND_COUNTDOWN';
            room.phaseStartedAt = now;
            room.countdownAt = now + ROUND_COUNTDOWN_MS;
            broadcastRoomState(room, send);
        }
        return;
    }
    if (room.phase === 'ROUND_COUNTDOWN') {
        if (now >= room.countdownAt) {
            const def = GAMES_BY_ID[room.minigameId];
            const state = {
                tick: 0,
                elapsedMs: 0,
                durationMs: def.dur * 1000,
                players: room.players,
                objects: [],
                events: [],
                arena: { type: 'circle', radius: 10, safeRadius: 10 },
                phase: 'active',
                config: def.cfg,
                modifiers: applyModifiers(room.modifierIds),
                internal: {},
            };
            for (const p of state.players) {
                p.score = 0;
                p.kos = 0;
                p.deaths = 0;
                p.alive = true;
                p.holding = null;
                p.vx = 0;
                p.vy = 0;
                p.jumpZ = 0;
                p.jumpVz = 0;
                p.dashCd = 0;
                p.shoveCd = 0;
                p.shoveAnimMs = 0;
                p.dashRem = 0;
                p.stun = 0;
                p.foggedUntil = 0;
                p.lastHitBy = null;
                p.lastHitAt = -99999;
                p.isBoss = false;
                p.input = { dx: 0, dy: 0, shove: false, dash: false, jump: false };
            }
            initArchetype(state, def);
            room.sim = state;
            room.phase = 'ROUND_ACTIVE';
            room.roundStartedAt = now;
            room.phaseStartedAt = now;
            broadcastRoomState(room, send);
            if (state.events.length) {
                broadcast(room, { t: 'EVENT_BATCH', events: state.events }, send);
            }
        }
        return;
    }
    if (room.phase === 'ROUND_ACTIVE' && room.sim) {
        const def = GAMES_BY_ID[room.minigameId];
        const state = room.sim;
        state.tick++;
        state.elapsedMs += dtMs;
        state.events = [];
        tickBotAI(state, def, state.events);
        tickArchetype(state, dtMs, def, state.events);
        broadcast(room, {
            t: 'SNAPSHOT',
            tick: state.tick,
            elapsedMs: state.elapsedMs,
            durationMs: state.durationMs,
            players: state.players.map(p => toPlayerSnap(room, p)),
            objects: state.objects
                .filter(o => o.alive)
                .map(o => ({
                id: o.id,
                kind: o.kind,
                x: quantize(o.x),
                y: quantize(o.y),
                r: o.r,
                alive: o.alive,
                data: o.data,
            })),
            arena: {
                type: state.arena.type,
                radius: state.arena.radius,
                safeRadius: quantize(state.arena.safeRadius),
                halfWidth: state.arena.halfWidth,
                w: state.arena.w,
                h: state.arena.h,
                safeQuadrant: state.arena.safeQuadrant,
                quizWarn: state.arena.quizWarn,
            },
        }, send);
        if (state.events.length) {
            broadcast(room, { t: 'EVENT_BATCH', events: state.events }, send);
        }
        if (state.phase === 'ended')
            endRound(room, send);
        return;
    }
    if (room.phase === 'ROUND_RESULTS') {
        if (now - room.phaseStartedAt >= ROUND_RESULTS_MS) {
            if (room.mode === 'board' && room.board) {
                if (room.board.finished) {
                    room.phase = 'FINAL_PODIUM';
                    room.phaseStartedAt = now;
                    sendPodium(room, send);
                }
                else {
                    room.phase = 'BOARD_TURN';
                    room.phaseStartedAt = now;
                    broadcastRoomState(room, send);
                }
            }
            else {
                startNextMinigame(room, send);
            }
        }
    }
}
function endRound(room, send) {
    const def = GAMES_BY_ID[room.minigameId];
    const state = room.sim;
    const placements = computeRoundPlacements(state);
    const isFinal = room.mode === 'quick' && room.round === room.totalRounds;
    const mult = isFinal ? 2 : 1;
    const results = {
        minigameId: def.id,
        title: def.brief.title,
        isFinalMultiplier: isFinal,
        placements: placements.map(p => {
            const pl = state.players.find(x => x.id === p.id);
            return {
                id: p.id,
                name: pl.name,
                color: pl.color,
                rank: p.rank,
                score: Math.round(p.score),
                kos: pl.kos,
                pointsAwarded: placementPoints(p.rank) * mult,
            };
        }),
        coinsAwarded: [],
    };
    for (const pl of results.placements) {
        const player = room.players.find(p => p.id === pl.id);
        player.totalScore += pl.pointsAwarded;
        player.totalKos += pl.kos;
        player.totalDeaths += player.deaths;
        const coins = placementCoins(pl.rank);
        awardCoins(room.wallet, pl.id, coins);
        results.coinsAwarded.push({ id: pl.id, name: player.name, amount: coins });
    }
    // Comeback mechanic: ultimo lugar que fique no top 2 ganha +25 pts!
    const generalSorted = [...room.players].sort((a, b) => a.totalScore - b.totalScore);
    const loser = generalSorted[0];
    const top2 = results.placements.slice(0, 2).map(p => p.id);
    if (loser && room.round > 1 && top2.includes(loser.id)) {
        loser.totalScore += 25;
        results.comebackBonus = { id: loser.id, name: loser.name, amount: 25 };
    }
    room.results = results;
    room.roundHistory.push({ minigameId: def.id, placements });
    room.phase = 'ROUND_RESULTS';
    room.phaseStartedAt = Date.now();
    broadcastRoomState(room, send);
    broadcast(room, { t: 'ROUND_RESULTS', results }, send);
}
function sendPodium(room, send) {
    const sorted = [...room.players].sort((a, b) => {
        if (room.mode === 'board') {
            if (b.stars !== a.stars)
                return b.stars - a.stars;
            const ca = room.wallet[a.id] || 0;
            const cb = room.wallet[b.id] || 0;
            if (cb !== ca)
                return cb - ca;
        }
        return b.totalScore - a.totalScore;
    });
    const king = sorted[0];
    const byKos = [...room.players].sort((a, b) => b.totalKos - a.totalKos)[0];
    const byDeaths = [...room.players].sort((a, b) => b.totalDeaths - a.totalDeaths)[0];
    const bySab = [...room.players].sort((a, b) => b.sabotageCount - a.sabotageCount)[0];
    const byCoins = [...room.players].sort((a, b) => (room.wallet[b.id] || 0) - (room.wallet[a.id] || 0))[0];
    const podium = {
        mode: room.mode,
        king: {
            id: king.id,
            name: king.name,
            color: king.color,
            hat: king.hat,
            score: Math.round(king.totalScore),
            stars: king.stars,
            coins: Math.round(room.wallet[king.id] || 0),
        },
        standings: sorted.map(p => ({
            id: p.id,
            name: p.name,
            color: p.color,
            hat: p.hat,
            score: Math.round(p.totalScore),
            stars: p.stars,
            coins: Math.round(room.wallet[p.id] || 0),
            kos: p.totalKos,
            deaths: p.totalDeaths,
        })),
        awards: [
            { label: 'Mestre da Frigideira', emoji: '🍳', id: byKos.id, name: byKos.name, value: byKos.totalKos },
            { label: 'Saco de Pancada', emoji: '🤕', id: byDeaths.id, name: byDeaths.name, value: byDeaths.totalDeaths },
            { label: 'Traiçoeiro-Mor', emoji: '🍌', id: bySab.id, name: bySab.name, value: bySab.sabotageCount },
            { label: 'Tio Patinhas', emoji: '💰', id: byCoins.id, name: byCoins.name, value: Math.round(room.wallet[byCoins.id] || 0) },
        ],
    };
    room.podium = podium;
    broadcast(room, { t: 'PODIUM', podium }, send);
    broadcastRoomState(room, send);
}
export function applyInput(room, slot, dx, dy, shove, dash, jump) {
    const player = room.players.find(p => p.slot === slot);
    if (!player || !player.alive)
        return;
    player.input.dx = Math.max(-1, Math.min(1, Number.isFinite(dx) ? dx : 0));
    player.input.dy = Math.max(-1, Math.min(1, Number.isFinite(dy) ? dy : 0));
    if (shove)
        player.input.shove = true;
    if (dash)
        player.input.dash = true;
    if (jump)
        player.input.jump = true;
}
export function trySabotage(room, slot, sabotageId, targetId) {
    const player = room.players.find(p => p.slot === slot);
    if (!player || !room.sim || room.phase !== 'ROUND_ACTIVE')
        return false;
    return applySabotage(room.sim, room.wallet, player.id, sabotageId, targetId, room.sim.events);
}
