// ============================================================
// JAVARDICE - Servidor HTTP + WebSocket (pronto para Render)
// ============================================================
import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { decodeMessage, isC2S, sanitizeName } from '@javardice/protocol';
import * as Rooms from './rooms.js';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '3000', 10);
const TICK_HZ = Math.max(10, Math.min(60, parseInt(process.env.TICK_HZ || '20', 10)));
const TICK_MS = 1000 / TICK_HZ;
const STARTED_AT = Date.now();
const clientDist = path.resolve(__dirname, '../../client/dist');
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
    '.woff2': 'font/woff2',
    '.wasm': 'application/wasm',
};
const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({
            ok: true,
            rooms: Rooms.getAllRoomCodes().length,
            players: Rooms.getTotalConnectedPlayers(),
            uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
        }));
        return;
    }
    // Protecao contra path traversal
    const rel = path.normalize(urlPath === '/' ? 'index.html' : urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
    let filePath = path.join(clientDist, rel);
    if (!filePath.startsWith(clientDist)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
    }
    // Suporta /pad ou /pad.html diretamente
    if (urlPath === '/pad' && fs.existsSync(path.join(clientDist, 'pad.html'))) {
        filePath = path.join(clientDist, 'pad.html');
    }
    // SPA fallback apenas para rotas sem extensao
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (!path.extname(rel)) {
            filePath = path.join(clientDist, 'index.html');
        }
        else {
            res.writeHead(404);
            res.end('not found');
            return;
        }
    }
    if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        const isAsset = filePath.includes(`${path.sep}assets${path.sep}`);
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
        });
        fs.createReadStream(filePath).pipe(res);
    }
    else {
        res.writeHead(404);
        res.end('not found');
    }
});
const wss = new WebSocketServer({ server, path: '/ws' });
const connections = new Map();
function send(ws, msg) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
    }
}
function ownsSlot(conn, slot) {
    return conn.slots.has(slot);
}
wss.on('connection', (ws) => {
    connections.set(ws, { slots: new Set() });
    ws.on('message', (raw) => {
        try {
            const msg = decodeMessage(raw.toString());
            if (!isC2S(msg))
                return;
            const conn = connections.get(ws);
            if (!conn)
                return;
            switch (msg.t) {
                case 'CREATE_ROOM': {
                    const r = Rooms.createRoom(sanitizeName(msg.name), ws, msg.hat, msg.color, msg.mode);
                    if ('error' in r) {
                        send(ws, { t: 'ERROR_NOTICE', code: r.error, msg: 'Não foi possível criar sala.' });
                        return;
                    }
                    conn.roomCode = r.code;
                    conn.slot = r.slot;
                    conn.token = r.token;
                    conn.slots = new Set([r.slot]);
                    const room = Rooms.getRoom(r.code);
                    send(ws, { t: 'PAD_PAIRED', slot: r.slot, sessionToken: r.token, playerId: r.playerId });
                    Rooms.broadcastRoomState(room, send);
                    break;
                }
                case 'JOIN_ROOM': {
                    const code = String(msg.roomCode || '').toUpperCase().trim();
                    const r = Rooms.joinRoom(code, sanitizeName(msg.name), ws, msg.sessionToken, msg.hat, msg.color);
                    if ('error' in r) {
                        const labels = {
                            NO_ROOM: 'Sala não encontrada.',
                            IN_PROGRESS: 'O jogo já começou.',
                            FULL: 'A sala está cheia (máx. 8).',
                        };
                        send(ws, { t: 'ERROR_NOTICE', code: r.error, msg: labels[r.error] || 'Entrada falhou.' });
                        return;
                    }
                    conn.roomCode = code;
                    conn.slot = r.slot;
                    conn.token = r.token;
                    conn.slots = new Set([r.slot]);
                    const room = Rooms.getRoom(code);
                    send(ws, { t: 'PAD_PAIRED', slot: r.slot, sessionToken: r.token, playerId: r.playerId });
                    Rooms.broadcastRoomState(room, send);
                    break;
                }
                case 'PAIR_PAD': {
                    const code = String(msg.roomCode || '').toUpperCase().trim();
                    const r = Rooms.pairPad(code, msg.slot, ws, msg.name ? sanitizeName(msg.name) : undefined, msg.hat, msg.color);
                    if ('error' in r) {
                        send(ws, { t: 'ERROR_NOTICE', code: r.error, msg: 'Não foi possível ligar o comando.' });
                        return;
                    }
                    conn.roomCode = code;
                    conn.slot = r.slot;
                    conn.token = r.token;
                    conn.slots = new Set([r.slot]);
                    send(ws, { t: 'PAD_PAIRED', slot: r.slot, sessionToken: r.token, playerId: r.playerId });
                    Rooms.broadcastRoomState(Rooms.getRoom(code), send);
                    break;
                }
                case 'ADD_LOCAL_PLAYER': {
                    if (!conn.roomCode || !conn.token)
                        return;
                    const r = Rooms.addLocalPlayer(conn.roomCode, conn.token, msg.name ? sanitizeName(msg.name) : undefined, msg.hat, msg.color);
                    if ('error' in r) {
                        send(ws, { t: 'ERROR_NOTICE', code: r.error, msg: 'Não foi possível adicionar jogador local.' });
                        return;
                    }
                    conn.slots.add(r.slot);
                    send(ws, { t: 'LOCAL_PLAYER_ADDED', slot: r.slot, playerId: r.playerId, name: r.name });
                    Rooms.broadcastRoomState(Rooms.getRoom(conn.roomCode), send);
                    break;
                }
                case 'REMOVE_PLAYER': {
                    if (!conn.roomCode)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room || !ownsSlot(conn, room.hostSlot))
                        return;
                    if (Rooms.removePlayer(conn.roomCode, msg.slot)) {
                        Rooms.broadcastRoomState(room, send);
                    }
                    break;
                }
                case 'UPDATE_PROFILE': {
                    if (!conn.roomCode || conn.slot === undefined)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room)
                        return;
                    const targetSlot = msg.slot !== undefined && ownsSlot(conn, msg.slot) ? msg.slot : conn.slot;
                    Rooms.updateProfile(room, targetSlot, msg.name ? sanitizeName(msg.name) : undefined, msg.hat, msg.color);
                    Rooms.broadcastRoomState(room, send);
                    break;
                }
                case 'ADD_BOT': {
                    if (!conn.roomCode)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room)
                        return;
                    Rooms.addBot(conn.roomCode, msg.slot, msg.personality);
                    Rooms.broadcastRoomState(room, send);
                    break;
                }
                case 'START_ROUND': {
                    if (!conn.roomCode)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room || !ownsSlot(conn, room.hostSlot))
                        return;
                    if (room.phase === 'LOBBY') {
                        Rooms.startGame(room, send);
                    }
                    else if (room.phase === 'ROUND_RESULTS') {
                        Rooms.startNextMinigame(room, send);
                    }
                    break;
                }
                case 'ROLL_DICE': {
                    if (!conn.roomCode)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room)
                        return;
                    // Se esta ligacao tem varios slots locais, deixa qualquer um que seja o ativo rolar
                    const activeId = room.board?.turnOrder[room.board.currentTurnIdx];
                    const active = room.players.find(p => p.id === activeId);
                    const reqSlot = active && ownsSlot(conn, active.slot) ? active.slot : conn.slot;
                    Rooms.triggerBoardRoll(room, reqSlot, send);
                    break;
                }
                case 'RETURN_TO_LOBBY': {
                    if (!conn.roomCode)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room || !ownsSlot(conn, room.hostSlot))
                        return;
                    Rooms.returnToLobby(room, send);
                    break;
                }
                case 'SET_CONFIG': {
                    if (!conn.roomCode)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room || !ownsSlot(conn, room.hostSlot))
                        return;
                    if (msg.rounds !== undefined) {
                        room.totalRounds = Math.max(1, Math.min(9, Math.round(msg.rounds)));
                    }
                    if (msg.boardTurns !== undefined) {
                        room.boardTurns = Math.max(2, Math.min(10, Math.round(msg.boardTurns)));
                    }
                    if (msg.mode === 'quick' || msg.mode === 'board') {
                        room.mode = msg.mode;
                    }
                    if (msg.playlist === 'random' || msg.playlist === 'curated') {
                        room.playlist = msg.playlist;
                    }
                    Rooms.broadcastRoomState(room, send);
                    break;
                }
                case 'INPUT_FRAME': {
                    if (!conn.roomCode || conn.slot === undefined)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room)
                        return;
                    const targetSlot = msg.slot !== undefined && ownsSlot(conn, msg.slot) ? msg.slot : conn.slot;
                    Rooms.applyInput(room, targetSlot, msg.dx, msg.dy, msg.shove, msg.dash, msg.jump);
                    break;
                }
                case 'TRIGGER_SABOTAGE': {
                    if (!conn.roomCode || conn.slot === undefined)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room)
                        return;
                    const targetSlot = msg.slot !== undefined && ownsSlot(conn, msg.slot) ? msg.slot : conn.slot;
                    Rooms.trySabotage(room, targetSlot, msg.sabotageId, msg.targetId);
                    break;
                }
                case 'EMOTE': {
                    if (!conn.roomCode || conn.slot === undefined)
                        return;
                    const room = Rooms.getRoom(conn.roomCode);
                    if (!room)
                        return;
                    const targetSlot = msg.slot !== undefined && ownsSlot(conn, msg.slot) ? msg.slot : conn.slot;
                    const p = room.players.find(x => x.slot === targetSlot);
                    if (!p)
                        return;
                    const emoji = String(msg.emoji || '🔥').slice(0, 4);
                    Rooms.broadcast(room, { t: 'EMOTE', playerId: p.id, slot: p.slot, name: p.name, emoji }, send);
                    break;
                }
                case 'PING': {
                    send(ws, { t: 'PONG', ts: msg.ts, serverTs: Date.now() });
                    break;
                }
            }
        }
        catch (err) {
            console.error('[javardice] message error:', err);
        }
    });
    ws.on('close', () => {
        const conn = connections.get(ws);
        if (conn?.roomCode && conn.token) {
            Rooms.handleDisconnect(conn.roomCode, conn.token);
            const room = Rooms.getRoom(conn.roomCode);
            if (room)
                Rooms.broadcastRoomState(room, send);
        }
        connections.delete(ws);
    });
});
setInterval(() => {
    for (const code of Rooms.getAllRoomCodes()) {
        const room = Rooms.getRoom(code);
        if (room)
            Rooms.tickRoom(room, TICK_MS, send);
    }
}, TICK_MS);
server.listen(PORT, '0.0.0.0', () => {
    console.log(`[javardice] listening on :${PORT}, tick=${TICK_HZ}Hz, dist=${clientDist}`);
});
process.on('SIGTERM', () => {
    console.log('[javardice] SIGTERM, shutting down');
    server.close(() => process.exit(0));
});
