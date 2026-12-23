import type { WebSocket } from 'ws';
import { SimState, SimPlayer, BotPersonality, BoardState } from '@javardice/sim';
import { RoomSnapshot, RoomPhase, GameMode, S2C, RoundResult, Podium } from '@javardice/protocol';
export interface ClientConn {
    ws: WebSocket;
    slots: Set<number>;
    primarySlot: number;
    token: string;
}
export interface Room {
    code: string;
    mode: GameMode;
    phase: RoomPhase;
    round: number;
    totalRounds: number;
    boardTurns: number;
    playlist: 'random' | 'curated';
    hostSlot: number;
    players: SimPlayer[];
    bots: Map<number, BotPersonality>;
    minigameId?: string;
    recentGames: string[];
    modifierIds: string[];
    sim?: SimState;
    board?: BoardState;
    pendingPassedStar?: number;
    pendingTrigger?: 'minigame' | 'duel' | 'boss';
    roundStartedAt: number;
    countdownAt: number;
    phaseStartedAt: number;
    wallet: Record<string, number>;
    clients: Map<string, ClientConn>;
    results?: RoundResult;
    podium?: Podium;
    roundHistory: {
        minigameId: string;
        placements: {
            id: string;
            rank: number;
            score: number;
        }[];
    }[];
    createdAt: number;
    lastEmptyAt: number;
}
export declare function createRoom(hostName: string, ws: WebSocket, hat?: string, color?: string, mode?: GameMode): {
    code: string;
    slot: number;
    token: string;
    playerId: string;
} | {
    error: string;
};
export declare function joinRoom(code: string, name: string, ws: WebSocket, token?: string, hat?: string, color?: string): {
    slot: number;
    token: string;
    playerId: string;
} | {
    error: string;
};
export declare function pairPad(code: string, slot: number | undefined, ws: WebSocket, name?: string, hat?: string, color?: string): {
    slot: number;
    token: string;
    playerId: string;
} | {
    error: string;
};
export declare function addLocalPlayer(code: string, ownerToken: string, name?: string, hat?: string, color?: string): {
    slot: number;
    playerId: string;
    name: string;
} | {
    error: string;
};
export declare function removePlayer(code: string, slot: number): boolean;
export declare function updateProfile(room: Room, slot: number, name?: string, hat?: string, color?: string): void;
export declare function addBot(code: string, slot?: number, personality?: BotPersonality): boolean;
export declare function handleDisconnect(code: string, token: string): void;
export declare function getRoom(code: string): Room | undefined;
export declare function getAllRoomCodes(): string[];
export declare function getTotalConnectedPlayers(): number;
export declare function roomSnapshot(room: Room): RoomSnapshot;
export declare function broadcast(room: Room, msg: S2C, send: (ws: WebSocket, msg: S2C) => void): void;
export declare function broadcastRoomState(room: Room, send: (ws: WebSocket, msg: S2C) => void): void;
export declare function startGame(room: Room, send: (ws: WebSocket, msg: S2C) => void): void;
export declare function startNextMinigame(room: Room, send: (ws: WebSocket, msg: S2C) => void, filter?: 'duel' | 'boss'): void;
export declare function triggerBoardRoll(room: Room, requesterSlot: number | undefined, send: (ws: WebSocket, msg: S2C) => void): boolean;
export declare function returnToLobby(room: Room, send: (ws: WebSocket, msg: S2C) => void): void;
export declare function tickRoom(room: Room, dtMs: number, send: (ws: WebSocket, msg: S2C) => void): void;
export declare function applyInput(room: Room, slot: number, dx: number, dy: number, shove: boolean, dash: boolean, jump: boolean): void;
export declare function trySabotage(room: Room, slot: number, sabotageId: string, targetId?: string): boolean;
