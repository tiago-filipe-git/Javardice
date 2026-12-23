import { SimState, MinigameDef, SimEvent } from './types.js';
export declare function initArchetype(state: SimState, def: MinigameDef): void;
export declare function tickArchetype(state: SimState, dtMs: number, def: MinigameDef, events: SimEvent[]): void;
