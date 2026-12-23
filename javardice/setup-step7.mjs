import fs from 'fs';
import path from 'path';

const files = {
  // --- Atualizar root package.json (build antes do dev) ---
  'package.json': JSON.stringify({
    name: "javardice",
    version: "2.0.0",
    private: true,
    packageManager: "pnpm@9.0.0",
    scripts: {
      dev: "pnpm -r build && pnpm -r --parallel dev",
      build: "pnpm -r build",
      typecheck: "pnpm -r typecheck"
    }
  }, null, 2),

  // --- Atualizar protocol para buildar em dist/ ---
  'packages/protocol/package.json': JSON.stringify({
    name: "@javardice/protocol",
    version: "2.0.0",
    type: "module",
    main: "./dist/index.js",
    types: "./dist/index.d.ts",
    exports: {
      ".": {
        types: "./dist/index.d.ts",
        import: "./dist/index.js"
      }
    },
    scripts: {
      build: "tsc",
      dev: "tsc -w --preserveWatchOutput",
      typecheck: "tsc --noEmit"
    },
    devDependencies: { typescript: "^5.4.0" }
  }, null, 2),

  // --- Atualizar sim para buildar em dist/ ---
  'packages/sim/package.json': JSON.stringify({
    name: "@javardice/sim",
    version: "2.0.0",
    type: "module",
    main: "./dist/index.js",
    types: "./dist/index.d.ts",
    exports: {
      ".": {
        types: "./dist/index.d.ts",
        import: "./dist/index.js"
      }
    },
    scripts: {
      build: "tsc",
      dev: "tsc -w --preserveWatchOutput",
      typecheck: "tsc --noEmit"
    },
    devDependencies: { typescript: "^5.4.0" }
  }, null, 2),

  // ============================================================
  // apps/server/src/rooms.ts
  // ============================================================
  'apps/server/src/rooms.ts': `// ============================================================
// JAVARDICE - Gestao de salas, rondas e maquina de estados
// ============================================================

import type { WebSocket } from 'ws';
import {
  SimState,
  SimPlayer,
  GAMES,
  GAMES_BY_ID,
  initArchetype,
  tickArchetype,
  tickBotAI,
  placementPoints,
  placementCoins,
  computeRoundPlacements,
  awardCoins,
  applySabotage,
  BotPersonality,
} from '@javardice/sim';
import {
  RoomSnapshot,
  S2C,
  RoundResult,
  Podium,
  quantize,
} from '@javardice/protocol';

export type Phase =
  | 'LOBBY'
  | 'ROUND_BRIEFING'
  | 'ROUND_COUNTDOWN'
  | 'ROUND_ACTIVE'
  | 'ROUND_RESULTS'
  | 'FINAL_PODIUM';

export interface ClientConn {
  ws: WebSocket;
  slot: number;
  token: string;
}

export interface Room {
  code: string;
  phase: Phase;
  round: number;
  totalRounds: number;
  hostSlot: number;
  players: SimPlayer[];
  bots: Map<number, BotPersonality>;
  minigameId?: string;
  modifierIds: string[];
  sim?: SimState;
  roundStartedAt: number;
  countdownAt: number;
  phaseStartedAt: number;
  wallet: Record<string, number>;
  clients: Map<string, ClientConn>;
  results?: RoundResult;
  roundHistory: { minigameId: string; placements: { id: string; rank: number; score: number }[] }[];
  createdAt: number;
}

const rooms = new Map<string, Room>();
const MAX_ROOMS = parseInt(process.env.MAX_ROOMS || '8', 10);
const ROUND_COUNTDOWN_MS = 3000;
const ROUND_BRIEFING_MS = 6000;
const ROUND_RESULTS_MS = 5000;

function genCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function makeSimPlayer(
  slot: number,
  name: string,
  isBot: boolean,
  personality: BotPersonality
): SimPlayer {
  const colors = [
    '#e6194B', '#3cb44b', '#4363d8', '#f58231',
    '#911eb4', '#42d4f4', '#f032e6', '#bfef45',
  ];
  const p: any = {
    id: 'p' + slot + '-' + Math.random().toString(36).slice(2, 6),
    name: name.slice(0, 16),
    slot,
    color: colors[slot % colors.length],
    isBot,
    personality,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 0,
    alive: true,
    team: 0,
    score: 0,
    kos: 0,
    deaths: 0,
    holding: null,
    stamina: 100,
    shoveCd: 0,
    dashCd: 0,
    dashRem: 0,
    jumpRem: 0,
    input: { dx: 0, dy: 0, shove: false, dash: false, jump: false },
    coinsSpent: 0,
    sabotageCount: 0,
    steals: 0,
    __totalScore: 0,
    __totalKos: 0,
    __totalDeaths: 0,
  };
  return p as SimPlayer;
}

export function createRoom(
  hostName: string,
  ws: WebSocket
): { code: string; slot: number; token: string } | { error: string } {
  if (rooms.size >= MAX_ROOMS) return { error: 'MAX_ROOMS' };
  let code: string;
  do {
    code = genCode();
  } while (rooms.has(code));

  const room: Room = {
    code,
    phase: 'LOBBY',
    round: 0,
    totalRounds: 5,
    hostSlot: 0,
    players: [],
    bots: new Map(),
    modifierIds: [],
    roundStartedAt: 0,
    countdownAt: 0,
    phaseStartedAt: Date.now(),
    wallet: {},
    clients: new Map(),
    roundHistory: [],
    createdAt: Date.now(),
  };

  const player = makeSimPlayer(0, hostName, false, 'calculista');
  room.players.push(player);
  room.wallet[player.id] = 0;
  const token = Math.random().toString(36).slice(2, 14);
  room.clients.set(player.id, { ws, slot: 0, token });
  rooms.set(code, room);
  return { code, slot: 0, token };
}

export function joinRoom(
  code: string,
  name: string,
  ws: WebSocket,
  token?: string
): { slot: number; token: string } | { error: string } {
  const room = rooms.get(code);
  if (!room) return { error: 'NO_ROOM' };

  if (token) {
    for (const [pid, c] of room.clients) {
      if (c.token === token) {
        c.ws = ws;
        return { slot: c.slot, token };
      }
    }
  }

  if (room.phase !== 'LOBBY') return { error: 'IN_PROGRESS' };

  const used = new Set(room.players.map(p => p.slot));
  let slot = -1;
  for (let i = 0; i < 8; i++) {
    if (!used.has(i)) {
      slot = i;
      break;
    }
  }
  if (slot < 0) return { error: 'FULL' };

  const player = makeSimPlayer(slot, name, false, 'calculista');
  room.players.push(player);
  room.wallet[player.id] = 0;
  const newToken = Math.random().toString(36).slice(2, 14);
  room.clients.set(player.id, { ws, slot, token: newToken });
  return { slot, token: newToken };
}

export function pairPad(
  code: string,
  slot: number,
  ws: WebSocket
): { slot: number; token: string } | { error: string } {
  const room = rooms.get(code.toUpperCase());
  if (!room) return { error: 'NO_ROOM' };
  const player = room.players.find(p => p.slot === slot);
  if (!player) return { error: 'NO_SLOT' };

  const token = 'pad-' + Math.random().toString(36).slice(2, 10);
  room.clients.set('pad-' + slot + '-' + token, { ws, slot, token });
  return { slot, token };
}

export function addBot(
  code: string,
  slot: number,
  personality: BotPersonality = 'calculista'
): boolean {
  const room = rooms.get(code);
  if (!room || room.phase !== 'LOBBY') return false;
  if (slot < 0 || slot > 7) return false;
  if (room.players.find(p => p.slot === slot)) return false;

  const bot = makeSimPlayer(slot, 'Bot ' + slot, true, personality);
  room.players.push(bot);
  room.bots.set(slot, personality);
  room.wallet[bot.id] = 0;
  return true;
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code);
}

export function getAllRoomCodes(): string[] {
  return [...rooms.keys()];
}

export function removeRoom(code: string): void {
  rooms.delete(code);
}

export function roomSnapshot(room: Room): RoomSnapshot {
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    totalRounds: room.totalRounds,
    players: room.players.map(p => ({
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      x: quantize(p.x),
      y: quantize(p.y),
      facing: quantize(p.facing),
      alive: p.alive,
      team: p.team,
      score: Math.round(p.score),
      holding: p.holding,
      stamina: p.stamina,
      dashCd: p.dashCd,
      shoveCd: p.shoveCd,
      isBot: p.isBot,
    })),
    bots: [...room.bots.entries()].map(([slot, pers]) => ({
      slot,
      personality: pers,
    })),
    minigameId: room.minigameId,
    modifierIds: room.modifierIds,
    roundStartedAt: room.roundStartedAt,
    countdownRemainMs:
      room.phase === 'ROUND_COUNTDOWN'
        ? Math.max(0, room.countdownAt - Date.now())
        : undefined,
    hostSlot: room.hostSlot,
    coins: { ...room.wallet },
    currentSuddenDeath: room.minigameId === 'sudden_death',
  };
}

export function broadcastRoomState(
  room: Room,
  send: (ws: WebSocket, msg: S2C) => void
): void {
  const snap = roomSnapshot(room);
  const msg: S2C = { t: 'ROOM_STATE', code: room.code, state: snap };
  for (const c of room.clients.values()) send(c.ws, msg);
}

export function startNextRound(
  room: Room,
  send: (ws: WebSocket, msg: S2C) => void
): void {
  room.round++;
  if (room.round > room.totalRounds) {
    room.phase = 'FINAL_PODIUM';
    room.phaseStartedAt = Date.now();
    sendPodium(room, send);
    return;
  }

  const count = room.players.length;
  const candidates = GAMES.filter(g => g.minP <= count && g.maxP >= count);
  const pool = candidates.length ? candidates : GAMES;
  const pick = pool[Math.floor(Math.random() * pool.length)];

  room.minigameId = pick.id;
  room.modifierIds = [];
  if (Math.random() < 0.6) {
    const mods = ['low_gravity', 'super_knockback', 'ice_floor', 'turbo_speed', 'bouncy_rim'];
    room.modifierIds = [mods[Math.floor(Math.random() * mods.length)]];
  }

  room.phase = 'ROUND_BRIEFING';
  room.phaseStartedAt = Date.now();
  broadcastRoomState(room, send);
}

export function tickRoom(
  room: Room,
  dtMs: number,
  send: (ws: WebSocket, msg: S2C) => void
): void {
  const now = Date.now();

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
      const def = GAMES_BY_ID[room.minigameId!];
      const state: SimState = {
        tick: 0,
        elapsedMs: 0,
        durationMs: def.dur * 1000,
        players: room.players,
        objects: [],
        events: [],
        arena: { type: 'circle', radius: 10, safeRadius: 10 },
        phase: 'active',
        config: def.cfg,
      };

      for (const p of state.players) {
        p.score = 0;
        p.kos = 0;
        p.deaths = 0;
        p.alive = true;
        p.holding = null;
        p.vx = 0;
        p.vy = 0;
        p.dashCd = 0;
        p.shoveCd = 0;
        p.dashRem = 0;
        p.stun = 0;
        p.input = { dx: 0, dy: 0, shove: false, dash: false, jump: false };
      }

      initArchetype(state, def);
      room.sim = state;
      room.phase = 'ROUND_ACTIVE';
      room.roundStartedAt = now;
      room.phaseStartedAt = now;
      broadcastRoomState(room, send);
    }
    return;
  }

  if (room.phase === 'ROUND_ACTIVE' && room.sim) {
    const def = GAMES_BY_ID[room.minigameId!];
    const state = room.sim;

    state.tick++;
    state.elapsedMs += dtMs;
    state.events = [];

    tickBotAI(state, def, state.events);
    tickArchetype(state, dtMs, def, state.events);

    const snapMsg: S2C = {
      t: 'SNAPSHOT',
      tick: state.tick,
      elapsedMs: state.elapsedMs,
      players: state.players.map(p => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        color: p.color,
        x: quantize(p.x),
        y: quantize(p.y),
        facing: quantize(p.facing),
        alive: p.alive,
        team: p.team,
        score: Math.round(p.score),
        holding: p.holding,
        stamina: p.stamina,
        dashCd: p.dashCd,
        shoveCd: p.shoveCd,
        isBot: p.isBot,
      })),
      objects: state.objects.map(o => ({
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
        safeQuadrant: state.arena.safeQuadrant,
      },
    };

    for (const c of room.clients.values()) send(c.ws, snapMsg);

    if (state.events.length) {
      const evMsg: S2C = { t: 'EVENT_BATCH', events: state.events };
      for (const c of room.clients.values()) send(c.ws, evMsg);
    }

    if (state.phase === 'ended') endRound(room, send);
    return;
  }

  if (room.phase === 'ROUND_RESULTS') {
    if (now - room.phaseStartedAt >= ROUND_RESULTS_MS) {
      startNextRound(room, send);
    }
  }
}

function endRound(
  room: Room,
  send: (ws: WebSocket, msg: S2C) => void
): void {
  const def = GAMES_BY_ID[room.minigameId!];
  const state = room.sim!;
  const placements = computeRoundPlacements(state);

  const results: RoundResult = {
    minigameId: def.id,
    placements: placements.map(p => {
      const pl = state.players.find(x => x.id === p.id)!;
      return {
        id: p.id,
        name: pl.name,
        rank: p.rank,
        score: Math.round(p.score),
        kos: pl.kos,
      };
    }),
    coinsAwarded: [],
  };

  const isFinal = room.round === room.totalRounds;
  const mult = isFinal ? 2 : 1;

  for (const pl of results.placements) {
    const player = room.players.find(p => p.id === pl.id)! as any;
    player.__totalScore = (player.__totalScore || 0) + placementPoints(pl.rank) * mult;
    player.__totalKos = (player.__totalKos || 0) + pl.kos;
    player.__totalDeaths = (player.__totalDeaths || 0) + (player.deaths || 0);

    const coins = placementCoins(pl.rank);
    awardCoins(room.wallet, pl.id, coins);
    results.coinsAwarded.push({ id: pl.id, name: player.name, amount: coins });
  }

  const generalSorted = [...room.players].sort(
    (a, b) => ((a as any).__totalScore || 0) - ((b as any).__totalScore || 0)
  );
  const loser = generalSorted[0];
  const top2 = results.placements.slice(0, 2).map(p => p.id);
  if (loser && top2.includes(loser.id)) {
    (loser as any).__totalScore = ((loser as any).__totalScore || 0) + 25;
    results.comebackBonus = { id: loser.id, name: loser.name, amount: 25 };
  }

  room.results = results;
  room.roundHistory.push({ minigameId: def.id, placements });
  room.phase = 'ROUND_RESULTS';
  room.phaseStartedAt = Date.now();

  broadcastRoomState(room, send);
  const msg: S2C = { t: 'ROUND_RESULTS', results };
  for (const c of room.clients.values()) send(c.ws, msg);
}

function sendPodium(
  room: Room,
  send: (ws: WebSocket, msg: S2C) => void
): void {
  const sorted = [...room.players].sort(
    (a, b) => ((b as any).__totalScore || 0) - ((a as any).__totalScore || 0)
  );
  const king = sorted[0] as any;

  const byKos = [...room.players].sort(
    (a, b) => ((b as any).__totalKos || 0) - ((a as any).__totalKos || 0)
  )[0] as any;
  const byDeaths = [...room.players].sort(
    (a, b) => ((b as any).__totalDeaths || 0) - ((a as any).__totalDeaths || 0)
  )[0] as any;

  const podium: Podium = {
    king: {
      id: king.id,
      name: king.name,
      score: Math.round(king.__totalScore || 0),
    },
    awards: [
      {
        label: 'Mestre da Frigideira',
        id: byKos.id,
        name: byKos.name,
        value: byKos.__totalKos || 0,
      },
      {
        label: 'Saco de Pancada',
        id: byDeaths.id,
        name: byDeaths.name,
        value: byDeaths.__totalDeaths || 0,
      },
    ],
  };

  const msg: S2C = { t: 'PODIUM', podium };
  for (const c of room.clients.values()) send(c.ws, msg);
  broadcastRoomState(room, send);
}

export function applyInput(
  room: Room,
  slot: number,
  dx: number,
  dy: number,
  shove: boolean,
  dash: boolean,
  jump: boolean
): void {
  const player = room.players.find(p => p.slot === slot);
  if (!player || !player.alive) return;
  player.input.dx = dx;
  player.input.dy = dy;
  player.input.shove = player.input.shove || shove;
  player.input.dash = player.input.dash || dash;
  player.input.jump = player.input.jump || jump;
}

export function trySabotage(
  room: Room,
  slot: number,
  sabotageId: string,
  targetId?: string
): boolean {
  const player = room.players.find(p => p.slot === slot);
  if (!player || !room.sim) return false;
  return applySabotage(
    room.sim,
    room.wallet,
    player.id,
    sabotageId,
    targetId,
    room.sim.events
  );
}
`,

  // ============================================================
  // apps/server/src/index.ts
  // ============================================================
  'apps/server/src/index.ts': `// ============================================================
// JAVARDICE - Servidor HTTP + WebSocket
// ============================================================

import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { decodeMessage, isC2S, sanitizeName, S2C } from '@javardice/protocol';
import * as Rooms from './rooms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '3000', 10);
const TICK_HZ = parseInt(process.env.TICK_HZ || '20', 10);
const TICK_MS = 1000 / TICK_HZ;

const clientDist = path.resolve(__dirname, '../../client/dist');

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: Rooms.getAllRoomCodes().length }));
    return;
  }

  let filePath = path.join(
    clientDist,
    req.url === '/' ? 'index.html' : req.url!.split('?')[0]
  );
  if (!fs.existsSync(filePath)) filePath = path.join(clientDist, 'index.html');

  if (fs.existsSync(filePath)) {
    const ext = path.extname(filePath);
    const mime: Record<string, string> = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.json': 'application/json',
    };
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('not found');
  }
});

const wss = new WebSocketServer({ server, path: '/ws' });
const connections = new Map<
  WebSocket,
  { roomCode?: string; slot?: number; token?: string }
>();

function send(ws: WebSocket, msg: S2C): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

wss.on('connection', (ws: WebSocket) => {
  connections.set(ws, {});

  ws.on('message', (raw) => {
    const msg = decodeMessage(raw.toString());
    if (!isC2S(msg)) return;

    const conn = connections.get(ws)!;

    switch (msg.t) {
      case 'CREATE_ROOM': {
        const r = Rooms.createRoom(sanitizeName(msg.name), ws);
        if ('error' in r) {
          send(ws, {
            t: 'ERROR_NOTICE',
            code: r.error,
            msg: 'Nao foi possivel criar sala',
          });
          return;
        }
        conn.roomCode = r.code;
        conn.slot = r.slot;
        conn.token = r.token;
        const room = Rooms.getRoom(r.code)!;
        send(ws, { t: 'PAD_PAIRED', slot: r.slot, sessionToken: r.token });
        Rooms.broadcastRoomState(room, send);
        break;
      }

      case 'JOIN_ROOM': {
        const code = msg.roomCode.toUpperCase();
        const r = Rooms.joinRoom(
          code,
          sanitizeName(msg.name),
          ws,
          msg.sessionToken
        );
        if ('error' in r) {
          send(ws, {
            t: 'ERROR_NOTICE',
            code: r.error,
            msg: 'Entrada falhou',
          });
          return;
        }
        conn.roomCode = code;
        conn.slot = r.slot;
        conn.token = r.token;
        const room = Rooms.getRoom(code)!;
        send(ws, { t: 'PAD_PAIRED', slot: r.slot, sessionToken: r.token });
        Rooms.broadcastRoomState(room, send);
        break;
      }

      case 'PAIR_PAD': {
        const code = msg.roomCode.toUpperCase();
        const r = Rooms.pairPad(code, msg.slot, ws);
        if ('error' in r) {
          send(ws, {
            t: 'ERROR_NOTICE',
            code: r.error,
            msg: 'Nao foi possivel emparelhar pad',
          });
          return;
        }
        conn.roomCode = code;
        conn.slot = r.slot;
        conn.token = r.token;
        send(ws, { t: 'PAD_PAIRED', slot: r.slot, sessionToken: r.token });
        Rooms.broadcastRoomState(Rooms.getRoom(code)!, send);
        break;
      }

      case 'ADD_BOT': {
        if (!conn.roomCode) return;
        Rooms.addBot(
          conn.roomCode,
          msg.slot,
          (msg.personality || 'calculista') as any
        );
        Rooms.broadcastRoomState(Rooms.getRoom(conn.roomCode)!, send);
        break;
      }

      case 'START_ROUND': {
        if (!conn.roomCode) return;
        const room = Rooms.getRoom(conn.roomCode)!;
        if (conn.slot !== room.hostSlot) return;
        Rooms.startNextRound(room, send);
        break;
      }

      case 'SET_CONFIG': {
        if (!conn.roomCode) return;
        const room = Rooms.getRoom(conn.roomCode)!;
        if (conn.slot !== room.hostSlot) return;
        if (msg.rounds) {
          room.totalRounds = Math.max(1, Math.min(9, msg.rounds));
        }
        Rooms.broadcastRoomState(room, send);
        break;
      }

      case 'INPUT_FRAME': {
        if (!conn.roomCode || conn.slot === undefined) return;
        Rooms.applyInput(
          Rooms.getRoom(conn.roomCode)!,
          conn.slot,
          msg.dx,
          msg.dy,
          msg.shove,
          msg.dash,
          msg.jump
        );
        break;
      }

      case 'TRIGGER_SABOTAGE': {
        if (!conn.roomCode || conn.slot === undefined) return;
        Rooms.trySabotage(
          Rooms.getRoom(conn.roomCode)!,
          conn.slot,
          msg.sabotageId,
          msg.targetId
        );
        break;
      }

      case 'PING': {
        send(ws, { t: 'PONG', ts: msg.ts, serverTs: Date.now() });
        break;
      }
    }
  });

  ws.on('close', () => {
    connections.delete(ws);
  });
});

setInterval(() => {
  for (const code of Rooms.getAllRoomCodes()) {
    const room = Rooms.getRoom(code)!;
    Rooms.tickRoom(room, TICK_MS, send);
  }
}, TICK_MS);

server.listen(PORT, () => {
  console.log('[javardice] listening on :' + PORT + ', tick=' + TICK_HZ + 'Hz');
});

process.on('SIGTERM', () => {
  console.log('[javardice] SIGTERM, shutting down');
  server.close(() => process.exit(0));
});
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}

console.log('\\nPasso 7: ficheiros atualizados/criados.');