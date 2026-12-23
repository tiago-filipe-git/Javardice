// ============================================================
// JAVARDICE - Motor do Tabuleiro Party (20 casas, 3 estrelas)
// ============================================================

export type BoardTileType =
  | 'normal'
  | 'coin'
  | 'coin_loss'
  | 'minigame'
  | 'trap'
  | 'item'
  | 'warp'
  | 'duel'
  | 'boss';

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

export const STAR_COST = 20;

export function generateBoard(turnOrder: string[], totalTurns = 5): BoardState {
  const size = 20;
  const tiles: BoardTile[] = [];
  for (let i = 0; i < size; i++) {
    tiles.push({ index: i, type: 'normal', isStar: false });
  }

  const layout: [BoardTileType, number[]][] = [
    ['coin', [2, 7, 12, 17]],
    ['coin_loss', [4, 9, 14, 19]],
    ['minigame', [5, 15]],
    ['trap', [6, 16]],
    ['item', [1, 11]],
    ['warp', [3, 13]],
    ['duel', [8, 18]],
    ['boss', [10]],
  ];
  for (const [type, idxs] of layout) {
    for (const i of idxs) tiles[i].type = type;
  }

  const starTiles: number[] = [];
  const starCandidates = [0, 2, 7, 12, 17].filter(i => i < size);
  // Seed initial 3 star positions spaced nicely around the board
  for (const c of [4, 11, 17]) {
    if (c < size && !starTiles.includes(c)) {
      starTiles.push(c);
      tiles[c].isStar = true;
    }
  }
  while (starTiles.length < 3) {
    const i = starCandidates[Math.floor(Math.random() * starCandidates.length)];
    if (!starTiles.includes(i)) {
      starTiles.push(i);
      tiles[i].isStar = true;
    }
  }

  const positions: Record<string, number> = {};
  for (const id of turnOrder) positions[id] = 0;

  return {
    size,
    tiles,
    positions,
    starTiles,
    turnOrder: [...turnOrder],
    currentTurnIdx: 0,
    turnNumber: 1,
    totalTurns,
    finished: false,
  };
}

export function rollDice(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export function movePlayer(board: BoardState, playerId: string, roll: number): MoveResult {
  const from = board.positions[playerId] ?? 0;
  let passedStarTile: number | undefined;
  for (let step = 1; step <= roll; step++) {
    const idx = (from + step) % board.size;
    if (board.tiles[idx]?.isStar && passedStarTile === undefined) {
      passedStarTile = idx;
    }
  }
  const to = (from + roll) % board.size;
  board.positions[playerId] = to;
  const tile = board.tiles[to];
  board.lastRoll = roll;
  board.lastFrom = from;
  board.lastTo = to;
  board.lastPlayerId = playerId;
  board.lastWarpTo = undefined;
  return { from, to, roll, passedStarTile, tileType: tile.type, isStar: tile.isStar };
}

function respawnStar(board: BoardState, oldIndex: number): void {
  const tile = board.tiles[oldIndex];
  if (tile) tile.isStar = false;
  board.starTiles = board.starTiles.filter(i => i !== oldIndex);

  const candidates = board.tiles
    .map(t => t.index)
    .filter(i => i !== oldIndex && !board.starTiles.includes(i));
  if (candidates.length > 0) {
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    board.tiles[pick].isStar = true;
    board.starTiles.push(pick);
  }
}

export function tryBuyStar(board: BoardState, tileIndex: number, coins: number): boolean {
  const tile = board.tiles[tileIndex];
  if (!tile || !tile.isStar || coins < STAR_COST) return false;
  respawnStar(board, tileIndex);
  return true;
}

export function resolveTile(
  board: BoardState,
  playerId: string,
  playerCoins: number,
  passedStarTile?: number
): TileResolution {
  const pos = board.positions[playerId] ?? 0;
  const tile = board.tiles[pos];

  // Se passou ou calhou numa estrela e tem moedas suficientes, compra automaticamente!
  if (passedStarTile !== undefined && tryBuyStar(board, passedStarTile, playerCoins)) {
    return {
      message: `⭐ ESTRELA COMPRADA! (-${STAR_COST} moedas)`,
      coinsDelta: -STAR_COST,
      starsDelta: 1,
      triggerMinigame: false,
      triggerDuel: false,
      triggerBoss: false,
    };
  }

  if (tile.isStar && playerCoins < STAR_COST) {
    return {
      message: `⭐ Estrela à vista! Faltam ${STAR_COST - playerCoins} moedas.`,
      coinsDelta: 0,
      starsDelta: 0,
      triggerMinigame: false,
      triggerDuel: false,
      triggerBoss: false,
    };
  }

  switch (tile.type) {
    case 'coin':
      return {
        message: '💰 Tesouro da Taberna! +12 moedas',
        coinsDelta: 12,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: false,
      };
    case 'coin_loss':
      return {
        message: '💸 Imposto da Corte! -6 moedas',
        coinsDelta: -6,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: false,
      };
    case 'trap':
      return {
        message: '🪤 Armadilha do Bobo! -8 moedas',
        coinsDelta: -8,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: false,
      };
    case 'item':
      return {
        message: '🎁 Bónus do Balcão! +15 moedas',
        coinsDelta: 15,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: false,
      };
    case 'warp': {
      let dest = Math.floor(Math.random() * board.size);
      if (dest === pos) dest = (dest + 5) % board.size;
      board.positions[playerId] = dest;
      board.lastWarpTo = dest;
      return {
        message: `🌀 Portal Arcano! Teleportado para a casa ${dest + 1}`,
        coinsDelta: 3,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: false,
        warpTo: dest,
      };
    }
    case 'minigame':
      return {
        message: '🎮 CASA DE MINIJOGO! Toda a corte vai jogar!',
        coinsDelta: 0,
        starsDelta: 0,
        triggerMinigame: true,
        triggerDuel: false,
        triggerBoss: false,
      };
    case 'duel':
      return {
        message: '⚔️ DUELO RELÂMPAGO!',
        coinsDelta: 0,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: true,
        triggerBoss: false,
      };
    case 'boss':
      return {
        message: '👹 DESAFIO DO OGRE!',
        coinsDelta: 0,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: true,
      };
    default:
      return {
        message: '🍺 Casa tranquila. +3 moedas de consola.',
        coinsDelta: 3,
        starsDelta: 0,
        triggerMinigame: false,
        triggerDuel: false,
        triggerBoss: false,
      };
  }
}

export function advanceTurn(board: BoardState): { roundComplete: boolean; gameOver: boolean } {
  if (board.turnOrder.length === 0) {
    board.finished = true;
    return { roundComplete: false, gameOver: true };
  }
  board.currentTurnIdx++;
  let roundComplete = false;
  if (board.currentTurnIdx >= board.turnOrder.length) {
    board.currentTurnIdx = 0;
    roundComplete = true;
    board.turnNumber++;
  }
  if (board.turnNumber > board.totalTurns) {
    board.finished = true;
    return { roundComplete, gameOver: true };
  }
  return { roundComplete, gameOver: false };
}

export function currentPlayerId(board: BoardState): string | undefined {
  return board.turnOrder[board.currentTurnIdx];
}
