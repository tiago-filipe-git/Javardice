// ============================================================
// JAVARDICE - Tipos base da simulacao
// ============================================================
// --- RNG deterministico (mulberry32) ---
export function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
// --- Constantes globais ---
export const CONST = {
    PLAYER_RADIUS: 0.55,
    BASE_SPEED: 6.4,
    DASH_SPEED: 15.0,
    DASH_DURATION_MS: 220,
    DASH_COOLDOWN_MS: 1100,
    SHOVE_COOLDOWN_MS: 700,
    SHOVE_ANIM_MS: 240,
    SHOVE_RANGE: 2.05,
    SHOVE_FORCE: 9.2,
    JUMP_VELOCITY: 7.5,
    GRAVITY: 22.0,
    JUMP_DURATION_MS: 600,
    FRICTION: 0.86,
    KO_ATTRIBUTION_MS: 4500,
    COINS_PER_KO: 10,
    COINS_PER_STEAL: 15,
    COINS_PER_BOUNTY: 25,
    COINS_PER_ROUND_1ST: 30,
    COINS_PER_ROUND_2ND: 20,
    COINS_PER_ROUND_3RD: 10,
};
export const SABOTAGE_COSTS = {
    sab_banana: 15,
    sab_raio_lider: 35,
    sab_nevoeiro: 20,
    sab_imposto: 25,
    sab_troca: 45,
    sab_bomba_extra: 40,
};
export const SABOTAGE_LABELS = {
    sab_banana: '🍌 Casca',
    sab_raio_lider: '⚡ Raio',
    sab_nevoeiro: '💨 Fumo',
    sab_imposto: '👑 Imposto',
    sab_troca: '🔄 Troca',
    sab_bomba_extra: '💣 Pavio',
};
