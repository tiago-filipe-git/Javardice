// ============================================================
// JAVARDICE — Protocolo WebSocket v3
// Contrato partilhado entre servidor, cliente e pad mobile.
// ============================================================
// ─── Codecs & helpers ────────────────────────────────────────
const VALID_C2S = new Set([
    'CREATE_ROOM', 'JOIN_ROOM', 'PAIR_PAD', 'ADD_LOCAL_PLAYER', 'REMOVE_PLAYER',
    'UPDATE_PROFILE', 'INPUT_FRAME', 'READY_TOGGLE', 'SET_CONFIG', 'START_ROUND',
    'ROLL_DICE', 'RETURN_TO_LOBBY', 'TRIGGER_SABOTAGE', 'EMOTE', 'PLACE_BET',
    'ADD_BOT', 'PING',
]);
export function quantize(n, step = 0.01) {
    return Math.round(n / step) * step;
}
export function encodeSnapshot(snap) {
    return JSON.stringify(snap);
}
export function decodeMessage(raw) {
    try {
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
export function isC2S(msg) {
    return Boolean(msg && typeof msg.t === 'string' && VALID_C2S.has(msg.t));
}
export function sanitizeName(n) {
    const cleaned = String(n ?? 'Jogador')
        .trim()
        .slice(0, 16)
        .replace(/[^\w\sÀ-ÿ-]/g, '');
    return cleaned || 'Jogador';
}
