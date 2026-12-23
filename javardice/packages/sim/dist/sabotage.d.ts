import { SimState, SimEvent } from './types.js';
export interface CoinWallet {
    [playerId: string]: number;
}
export declare function awardCoins(wallet: CoinWallet, playerId: string, amount: number): void;
export declare function canAfford(wallet: CoinWallet, playerId: string, sabotageId: string): boolean;
export declare function applySabotage(state: SimState, wallet: CoinWallet, casterId: string, sabotageId: string, targetId: string | undefined, events: SimEvent[]): boolean;
export declare function computeRoundPlacements(state: SimState): {
    id: string;
    rank: number;
    score: number;
}[];
export declare function placementPoints(rank: number): number;
export declare function placementCoins(rank: number): number;
