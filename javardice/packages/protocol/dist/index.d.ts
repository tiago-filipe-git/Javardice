export type GameMode = 'quick' | 'board';
export type RoomPhase = 'LOBBY' | 'BOARD_TURN' | 'BOARD_ANIM' | 'BOARD_RESOLVE' | 'ROUND_BRIEFING' | 'ROUND_COUNTDOWN' | 'ROUND_ACTIVE' | 'ROUND_RESULTS' | 'FINAL_PODIUM';
export type C2S = {
    t: 'CREATE_ROOM';
    name: string;
    hat?: string;
    color?: string;
    mode?: GameMode;
} | {
    t: 'JOIN_ROOM';
    roomCode: string;
    name: string;
    sessionToken?: string;
    hat?: string;
    color?: string;
} | {
    t: 'PAIR_PAD';
    roomCode: string;
    slot?: number;
    name?: string;
    hat?: string;
    color?: string;
} | {
    t: 'ADD_LOCAL_PLAYER';
    name?: string;
    hat?: string;
    color?: string;
} | {
    t: 'REMOVE_PLAYER';
    slot: number;
} | {
    t: 'UPDATE_PROFILE';
    name?: string;
    hat?: string;
    color?: string;
    slot?: number;
} | {
    t: 'INPUT_FRAME';
    dx: number;
    dy: number;
    shove: boolean;
    dash: boolean;
    jump: boolean;
    slot?: number;
} | {
    t: 'READY_TOGGLE';
    ready: boolean;
} | {
    t: 'SET_CONFIG';
    rounds?: number;
    playlist?: 'random' | 'curated';
    mode?: GameMode;
    boardTurns?: number;
} | {
    t: 'START_ROUND';
} | {
    t: 'ROLL_DICE';
} | {
    t: 'RETURN_TO_LOBBY';
} | {
    t: 'TRIGGER_SABOTAGE';
    sabotageId: string;
    targetId?: string;
    slot?: number;
} | {
    t: 'EMOTE';
    emoji: string;
    slot?: number;
} | {
    t: 'PLACE_BET';
    pick: string;
    amount: number;
} | {
    t: 'ADD_BOT';
    slot: number;
    personality?: string;
} | {
    t: 'PING';
    ts: number;
};
export type S2C = {
    t: 'ROOM_STATE';
    code: string;
    state: RoomSnapshot;
} | {
    t: 'SNAPSHOT';
    tick: number;
    elapsedMs: number;
    durationMs: number;
    players: PlayerSnap[];
    objects: ObjectSnap[];
    arena: ArenaSnap;
} | {
    t: 'EVENT_BATCH';
    events: SimEvent[];
} | {
    t: 'LEADERBOARD_UPDATE';
    board: LeaderRow[];
} | {
    t: 'ERROR_NOTICE';
    code: string;
    msg: string;
} | {
    t: 'PONG';
    ts: number;
    serverTs: number;
} | {
    t: 'ROUND_RESULTS';
    results: RoundResult;
} | {
    t: 'PODIUM';
    podium: Podium;
} | {
    t: 'PAD_PAIRED';
    slot: number;
    sessionToken: string;
    playerId: string;
} | {
    t: 'LOCAL_PLAYER_ADDED';
    slot: number;
    playerId: string;
    name: string;
} | {
    t: 'EMOTE';
    playerId: string;
    slot: number;
    name: string;
    emoji: string;
};
export interface PlayerSnap {
    id: string;
    slot: number;
    name: string;
    color: string;
    hat: string;
    x: number;
    y: number;
    jumpH: number;
    facing: number;
    alive: boolean;
    team: number;
    score: number;
    totalScore: number;
    coins: number;
    stars: number;
    kos: number;
    deaths: number;
    holding: string | null;
    stamina: number;
    dashCd: number;
    shoveCd: number;
    shoveActive: boolean;
    dashActive: boolean;
    stun: number;
    fogged: boolean;
    isBoss: boolean;
    isBot: boolean;
    connected: boolean;
    personality: string;
}
export interface ObjectSnap {
    id: string;
    kind: string;
    x: number;
    y: number;
    r: number;
    alive: boolean;
    data?: Record<string, any>;
}
export interface ArenaSnap {
    type: 'circle' | 'line' | 'rect' | 'quadrants';
    radius: number;
    safeRadius: number;
    halfWidth?: number;
    w?: number;
    h?: number;
    safeQuadrant?: number;
    quizWarn?: boolean;
}
export type BoardTileType = 'normal' | 'coin' | 'coin_loss' | 'minigame' | 'trap' | 'item' | 'warp' | 'duel' | 'boss';
export interface BoardTileSnap {
    index: number;
    type: BoardTileType;
    isStar: boolean;
}
export interface BoardSnapshot {
    size: number;
    tiles: BoardTileSnap[];
    positions: Record<string, number>;
    starTiles: number[];
    turnOrder: string[];
    currentTurnIdx: number;
    turnNumber: number;
    totalTurns: number;
    finished: boolean;
    lastRoll?: number;
    lastFrom?: number;
    lastTo?: number;
    lastPlayerId?: string;
    lastMessage?: string;
    lastWarpTo?: number;
}
export interface BriefingInfo {
    id: string;
    title: string;
    rules: string[];
    arch: string;
    dur: number;
}
export interface RoomSnapshot {
    code: string;
    mode: GameMode;
    phase: RoomPhase;
    round: number;
    totalRounds: number;
    boardTurns: number;
    playlist: 'random' | 'curated';
    players: PlayerSnap[];
    bots: {
        slot: number;
        personality: string;
    }[];
    minigameId?: string;
    briefing?: BriefingInfo;
    modifierIds: string[];
    modifierLabels: string[];
    roundStartedAt?: number;
    countdownRemainMs?: number;
    hostSlot: number;
    coins: Record<string, number>;
    currentSuddenDeath: boolean;
    board?: BoardSnapshot;
    results?: RoundResult;
    podium?: Podium;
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
export interface LeaderRow {
    id: string;
    name: string;
    score: number;
    coins: number;
    stars: number;
    kos: number;
}
export interface RoundResult {
    minigameId: string;
    title: string;
    placements: {
        id: string;
        name: string;
        color: string;
        rank: number;
        score: number;
        kos: number;
        pointsAwarded: number;
    }[];
    coinsAwarded: {
        id: string;
        name: string;
        amount: number;
    }[];
    comebackBonus?: {
        id: string;
        name: string;
        amount: number;
    };
    isFinalMultiplier?: boolean;
}
export interface Podium {
    mode: GameMode;
    king: {
        id: string;
        name: string;
        color: string;
        hat: string;
        score: number;
        stars: number;
        coins: number;
    };
    standings: {
        id: string;
        name: string;
        color: string;
        hat: string;
        score: number;
        stars: number;
        coins: number;
        kos: number;
        deaths: number;
    }[];
    awards: {
        label: string;
        emoji: string;
        id: string;
        name: string;
        value: number;
    }[];
}
export declare function quantize(n: number, step?: number): number;
export declare function encodeSnapshot(snap: unknown): string;
export declare function decodeMessage(raw: string): any;
export declare function isC2S(msg: any): msg is C2S;
export declare function sanitizeName(n: unknown): string;
