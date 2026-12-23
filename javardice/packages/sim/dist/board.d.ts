export type BoardTileType = 'normal' | 'coin' | 'coin_loss' | 'minigame' | 'trap' | 'item' | 'warp' | 'duel' | 'boss';
export interface BoardTile {
    index: number;
    type: BoardTileType;
    isStar: boolean;
}
export interface BoardState {
    size: number;
    tiles: BoardTile[];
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
export interface MoveResult {
    from: number;
    to: number;
    roll: number;
    passedStarTile?: number;
    tileType: BoardTileType;
    isStar: boolean;
}
export interface TileResolution {
    message: string;
    coinsDelta: number;
    starsDelta: number;
    triggerMinigame: boolean;
    triggerDuel: boolean;
    triggerBoss: boolean;
    warpTo?: number;
}
export declare const STAR_COST = 20;
export declare function generateBoard(turnOrder: string[], totalTurns?: number): BoardState;
export declare function rollDice(): number;
export declare function movePlayer(board: BoardState, playerId: string, roll: number): MoveResult;
export declare function tryBuyStar(board: BoardState, tileIndex: number, coins: number): boolean;
export declare function resolveTile(board: BoardState, playerId: string, playerCoins: number, passedStarTile?: number): TileResolution;
export declare function advanceTurn(board: BoardState): {
    roundComplete: boolean;
    gameOver: boolean;
};
export declare function currentPlayerId(board: BoardState): string | undefined;
