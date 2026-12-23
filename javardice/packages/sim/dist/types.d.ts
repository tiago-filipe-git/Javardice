import type { ModifierEffects } from './modifiers.js';
export type BotPersonality = 'brutamontes' | 'rato' | 'calculista' | 'kamikaze' | 'trapalhao';
export interface SimPlayer {
    id: string;
    name: string;
    slot: number;
    color: string;
    hat: string;
    isBot: boolean;
    personality: BotPersonality;
    x: number;
    y: number;
    vx: number;
    vy: number;
    jumpZ: number;
    jumpVz: number;
    facing: number;
    alive: boolean;
    team: number;
    score: number;
    kos: number;
    deaths: number;
    holding: string | null;
    stamina: number;
    shoveCd: number;
    shoveAnimMs: number;
    dashCd: number;
    dashRem: number;
    jumpRem: number;
    stun: number;
    foggedUntil: number;
    lastHitBy: string | null;
    lastHitAt: number;
    isBoss: boolean;
    connected: boolean;
    input: {
        dx: number;
        dy: number;
        shove: boolean;
        dash: boolean;
        jump: boolean;
    };
    coinsSpent: number;
    sabotageCount: number;
    steals: number;
    stars: number;
    totalScore: number;
    totalKos: number;
    totalDeaths: number;
}
export type SimObjectKind = 'carry' | 'projectile' | 'hazard' | 'coin' | 'goal' | 'warning' | 'trap' | 'boost' | 'target';
export interface SimObject {
    id: string;
    kind: SimObjectKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    alive: boolean;
    ttl: number;
    data: Record<string, any>;
}
export type ArchetypeId = 'ARCH_RING_DROP' | 'ARCH_KING_OBJECT' | 'ARCH_QUIZ_FLOOR' | 'ARCH_GAUNTLET_TRACK' | 'ARCH_HAZARD_STORM' | 'ARCH_LOOT_ARENA' | 'ARCH_TEAM_CLASH' | 'ARCH_MICRO_DUEL';
export interface Arena {
    type: 'circle' | 'line' | 'rect' | 'quadrants';
    radius: number;
    safeRadius: number;
    halfWidth?: number;
    w?: number;
    h?: number;
    safeQuadrant?: number;
    quizWarn?: boolean;
}
export interface SimEvent {
    type: string;
    playerId?: string;
    targetId?: string;
    value?: number;
    text?: string;
    x?: number;
    y?: number;
    color?: string;
}
export interface SimState {
    tick: number;
    elapsedMs: number;
    durationMs: number;
    players: SimPlayer[];
    objects: SimObject[];
    arena: Arena;
    phase: 'active' | 'ended';
    events: SimEvent[];
    config: Record<string, any>;
    modifiers: ModifierEffects;
    internal: Record<string, any>;
}
export interface MinigameDef {
    id: string;
    arch: ArchetypeId;
    dur: number;
    minP: number;
    maxP: number;
    cfg: Record<string, any>;
    brief: {
        title: string;
        rules: string[];
    };
    tags: ('ffa' | 'team' | 'duel' | 'quiz' | 'loot' | 'boss')[];
}
export declare function makeRng(seed: number): () => number;
export declare const CONST: {
    PLAYER_RADIUS: number;
    BASE_SPEED: number;
    DASH_SPEED: number;
    DASH_DURATION_MS: number;
    DASH_COOLDOWN_MS: number;
    SHOVE_COOLDOWN_MS: number;
    SHOVE_ANIM_MS: number;
    SHOVE_RANGE: number;
    SHOVE_FORCE: number;
    JUMP_VELOCITY: number;
    GRAVITY: number;
    JUMP_DURATION_MS: number;
    FRICTION: number;
    KO_ATTRIBUTION_MS: number;
    COINS_PER_KO: number;
    COINS_PER_STEAL: number;
    COINS_PER_BOUNTY: number;
    COINS_PER_ROUND_1ST: number;
    COINS_PER_ROUND_2ND: number;
    COINS_PER_ROUND_3RD: number;
};
export declare const SABOTAGE_COSTS: Record<string, number>;
export declare const SABOTAGE_LABELS: Record<string, string>;
