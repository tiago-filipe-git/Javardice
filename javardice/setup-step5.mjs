import fs from 'fs';
import path from 'path';

const files = {
  'packages/sim/src/registry.ts': `// ============================================================
// JAVARDICE - Catalogo completo dos 32 minijogos
// ============================================================

import { MinigameDef } from './types.js';

export const GAMES: MinigameDef[] = [
  // GRUPO A - ARENA & QUEDA
  { id: 'pan_panic', arch: 'ARCH_RING_DROP', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 12, rings: 3, drop: 10, warn: 2.5, centerBonusAt: 25 },
    brief: { title: 'Panico na Frigideira', rules: ['Aneis caem a cada 10 s', 'Empurra rivais para fora', 'Ultimo de pe ganha'] },
    tags: ['ffa'] },
  { id: 'hex_colmeia', arch: 'ARCH_RING_DROP', dur: 50, minP: 2, maxP: 8,
    cfg: { R: 11, rings: 4, drop: 8, warn: 2 },
    brief: { title: 'Colmeia Podre', rules: ['Hexagonos desabam', 'Favos explosivos limpam vizinhos'] },
    tags: ['ffa'] },
  { id: 'ponte_estreita', arch: 'ARCH_RING_DROP', dur: 45, minP: 2, maxP: 8,
    cfg: { line: true, R: 14, halfWidth: 1.6, rings: 3, drop: 12, warn: 3 },
    brief: { title: 'Ponte Estreita', rules: ['Vento lateral', 'Extremidades desabam', 'Dash atravessa corpos'] },
    tags: ['ffa'] },
  { id: 'torre_gelo_fino', arch: 'ARCH_RING_DROP', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 10, rings: 4, drop: 9, warn: 2.5 },
    brief: { title: 'Gelo a Estalar', rules: ['Fissuras abrem em cadeia', 'Atrito reduzido'] },
    tags: ['ffa'] },

  // GRUPO B - ROUBO, POSSE & BATATA QUENTE
  { id: 'hot_potato', arch: 'ARCH_KING_OBJECT', dur: 60, minP: 2, maxP: 8,
    cfg: { R: 12, bombMode: true, pointsPerSec: 0 },
    brief: { title: 'Batata Quente', rules: ['Bomba passa por empurrao', 'Explode a cada 10 s', 'Sobrevive ate ao fim'] },
    tags: ['ffa'] },
  { id: 'crown_king', arch: 'ARCH_KING_OBJECT', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 10, pointsPerSec: 12, feverAt: 33 },
    brief: { title: 'Rei da Coroa', rules: ['Coroa da pontos/seg', 'Golpes roubam coroa', 'Febre Real nos ultimos 12 s'] },
    tags: ['ffa'] },
  { id: 'galinha_amalditada', arch: 'ARCH_KING_OBJECT', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 11, pointsPerSec: 15 },
    brief: { title: 'Galinha Amaldicoada', rules: ['Galinha foge veloz', 'Cortar angulos e a chave'] },
    tags: ['ffa'] },
  { id: 'saco_do_ze', arch: 'ARCH_KING_OBJECT', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 11, pointsPerSec: 10 },
    brief: { title: 'O Saco do Ze', rules: ['Saco pesa', 'Pancadas fazem cair moedas'] },
    tags: ['ffa'] },

  // GRUPO C - QUIZ, MEMORIA & ALCAPOES
  { id: 'trapdoor_quiz', arch: 'ARCH_QUIZ_FLOOR', dur: 48, minP: 2, maxP: 8,
    cfg: { w: 12, h: 12, swapMs: 4500 },
    brief: { title: 'Chao Falso', rules: ['Simbolo seguro anunciado', 'Restantes caem'] },
    tags: ['quiz'] },
  { id: 'espelho_partido', arch: 'ARCH_QUIZ_FLOOR', dur: 45, minP: 2, maxP: 8,
    cfg: { w: 12, h: 12, swapMs: 3500 },
    brief: { title: 'Espelho do Bobo', rules: ['Memoriza pisos iluminados'] },
    tags: ['quiz'] },
  { id: 'verdade_ou_abismo', arch: 'ARCH_QUIZ_FLOOR', dur: 45, minP: 2, maxP: 8,
    cfg: { w: 10, h: 10, swapMs: 3000 },
    brief: { title: 'Mentira do Apresentador', rules: ['Apresentador mente as vezes', 'Painel diz a verdade'] },
    tags: ['quiz'] },
  { id: 'cores_da_taberna', arch: 'ARCH_QUIZ_FLOOR', dur: 45, minP: 2, maxP: 8,
    cfg: { w: 12, h: 12, swapMs: 4000 },
    brief: { title: 'Cores da Taberna', rules: ['6 cores no mosaico', 'Caneca central define a cor'] },
    tags: ['quiz'] },

  // GRUPO D - CORRIDA, OBSTACULOS & PERCURSO
  { id: 'muralha_javarde', arch: 'ARCH_GAUNTLET_TRACK', dur: 50, minP: 2, maxP: 8,
    cfg: { trackLength: 32, obstacles: 5 },
    brief: { title: 'Muralha Javarde', rules: ['Martelos pendulares', '3 primeiros ao trono pontuam'] },
    tags: ['ffa'] },
  { id: 'escadaria_maluca', arch: 'ARCH_GAUNTLET_TRACK', dur: 45, minP: 2, maxP: 8,
    cfg: { trackLength: 30, obstacles: 6 },
    brief: { title: 'Escadaria Maluca', rules: ['Degraus retrateis', 'Bolas de neve gigantes'] },
    tags: ['ffa'] },
  { id: 'fuga_do_caldeirao', arch: 'ARCH_GAUNTLET_TRACK', dur: 45, minP: 2, maxP: 8,
    cfg: { trackLength: 28, obstacles: 4 },
    brief: { title: 'Fuga do Caldeirao', rules: ['Parede de lava sobe atras'] },
    tags: ['ffa'] },
  { id: 'passadeira_pegajosa', arch: 'ARCH_GAUNTLET_TRACK', dur: 45, minP: 2, maxP: 8,
    cfg: { trackLength: 30, obstacles: 4 },
    brief: { title: 'Mel & Farinha', rules: ['Mel abranda, farinha derrapa'] },
    tags: ['ffa'] },

  // GRUPO E - SOBREVIVENCIA & CHUVA DE CAOS
  { id: 'barrel_dodge', arch: 'ARCH_HAZARD_STORM', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 11, spawnEvery: 700, count: 2, warnMs: 900 },
    brief: { title: 'Chuva de Barris', rules: ['Barris com aviso no chao', 'Empurrar para a rota da KO'] },
    tags: ['ffa'] },
  { id: 'raios_do_mago', arch: 'ARCH_HAZARD_STORM', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 10, spawnEvery: 600, count: 3, warnMs: 800 },
    brief: { title: 'Furia do Mago', rules: ['Circulos arcanos marcam raios'] },
    tags: ['ffa'] },
  { id: 'catapulta_de_queijo', arch: 'ARCH_HAZARD_STORM', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 11, spawnEvery: 800, count: 2, warnMs: 700 },
    brief: { title: 'Chuva de Queijo', rules: ['Rodas gigantes quicam'] },
    tags: ['ffa'] },
  { id: 'laser_da_tocha', arch: 'ARCH_HAZARD_STORM', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 10, spawnEvery: 500, count: 2, warnMs: 600 },
    brief: { title: 'Varredura de Tochas', rules: ['Feixes giram', 'Sentido inverte no fim'] },
    tags: ['ffa'] },

  // GRUPO F - SAQUE, ECONOMIA & SABOTAGEM
  { id: 'gold_rush', arch: 'ARCH_LOOT_ARENA', dur: 40, minP: 2, maxP: 8,
    cfg: { R: 12, spawnEveryMs: 500 },
    brief: { title: 'Recolha de Ouro', rules: ['Chuva de moedas', 'Empurrar faz cair 25%'] },
    tags: ['loot'] },
  { id: 'banquete_envenenado', arch: 'ARCH_LOOT_ARENA', dur: 40, minP: 2, maxP: 8,
    cfg: { R: 11, spawnEveryMs: 550 },
    brief: { title: 'Banquete do Rei', rules: ['Travessas dao pontos', 'Roxas intoxicam'] },
    tags: ['loot'] },
  { id: 'lenha_na_fogueira', arch: 'ARCH_LOOT_ARENA', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 12, spawnEveryMs: 600 },
    brief: { title: 'Lenha na Fogueira', rules: ['Carrega troncos', 'Rivais roubam'] },
    tags: ['loot'] },
  { id: 'cacada_aos_porcos', arch: 'ARCH_LOOT_ARENA', dur: 45, minP: 2, maxP: 8,
    cfg: { R: 12, spawnEveryMs: 700 },
    brief: { title: 'Caca aos Leitoes', rules: ['Leitoes correm em ziguezague'] },
    tags: ['loot'] },

  // GRUPO G - EQUIPAS & ASSIMETRIA
  { id: 'futebol_de_taberna', arch: 'ARCH_TEAM_CLASH', dur: 50, minP: 4, maxP: 8,
    cfg: { mode: 'ball', w: 16, h: 10 },
    brief: { title: 'Futebol de Taberna', rules: ['Bola pesada entre balizas', 'Frigideiras como tacos'] },
    tags: ['team'] },
  { id: 'defende_o_bobo', arch: 'ARCH_TEAM_CLASH', dur: 45, minP: 4, maxP: 8,
    cfg: { mode: 'ball', w: 16, h: 10 },
    brief: { title: 'Escolta ao Bobo', rules: ['Protege o alvo ate ao portal'] },
    tags: ['team'] },
  { id: 'boss_ogre', arch: 'ARCH_TEAM_CLASH', dur: 50, minP: 3, maxP: 8,
    cfg: { mode: 'boss', w: 14, h: 12 },
    brief: { title: 'O Ogre contra Todos', rules: ['1 jogador vira Ogre gigante', 'Pancada de area'] },
    tags: ['team', 'boss'] },
  { id: 'pintura_de_guerra', arch: 'ARCH_TEAM_CLASH', dur: 45, minP: 4, maxP: 8,
    cfg: { mode: 'ball', w: 14, h: 12 },
    brief: { title: 'Tintureiros da Corte', rules: ['Cada golpe pinta o chao'] },
    tags: ['team'] },

  // GRUPO H - DUELOS RELAMPAGO & CAOS PURO
  { id: 'sudden_death', arch: 'ARCH_MICRO_DUEL', dur: 15, minP: 2, maxP: 8,
    cfg: { R: 5, shrinkMs: 4000 },
    brief: { title: 'Duelo Relampago', rules: ['Arena minuscula', 'Super Empurrao ativo'] },
    tags: ['duel'] },
  { id: 'roleta_de_molas', arch: 'ARCH_MICRO_DUEL', dur: 35, minP: 2, maxP: 8,
    cfg: { R: 7, shrinkMs: 6000 },
    brief: { title: 'Campo de Molas', rules: ['Molas disparam', 'Acertar no ar e letal'] },
    tags: ['duel'] },
  { id: 'sumo_de_escudos', arch: 'ARCH_MICRO_DUEL', dur: 35, minP: 2, maxP: 8,
    cfg: { R: 6, shrinkMs: 5000 },
    brief: { title: 'Sumo de Escudos', rules: ['Escudo frontal bloqueia shove'] },
    tags: ['duel'] },
  { id: 'apagao_da_taberna', arch: 'ARCH_MICRO_DUEL', dur: 40, minP: 2, maxP: 8,
    cfg: { R: 8, shrinkMs: 6000 },
    brief: { title: 'Apagao Geral', rules: ['Luzes apagam', 'Tochas iluminam'] },
    tags: ['duel'] },
];

export const GAMES_BY_ID: Record<string, MinigameDef> = Object.fromEntries(
  GAMES.map(g => [g.id, g])
);

export const TOTAL_GAMES = GAMES.length;
`,

  'packages/sim/src/index.ts': `export * from './types.js';
export * from './physics.js';
export * from './archetypes.js';
export * from './registry.js';
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}

console.log('\\nPasso 5: 2 ficheiros criados/atualizados.');