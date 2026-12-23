import { Net } from './net.js';
import { Renderer } from './render.js';
import { SoundEngine } from './audio.js';
import { GamepadManager } from './gamepad.js';
import QRCode from 'qrcode';
import { HATS, COLORS, SABOTAGE_COSTS, SABOTAGE_LABELS } from '@javardice/sim';
import type { S2C, RoomSnapshot, PlayerSnap, GameMode } from '@javardice/protocol';

const el = (id: string) => document.getElementById(id)!;
const net = new Net();
const sound = new SoundEngine();
const renderer = new Renderer(el('canvas'));

// Perfil local persistido
let myName = localStorage.getItem('javardice_name') || 'Jogador';
let myHat = localStorage.getItem('javardice_hat') || 'cone';
let myColor = localStorage.getItem('javardice_color') || COLORS[0];
(el('nameInput') as HTMLInputElement).value = myName;

let currentRoom: RoomSnapshot | null = null;
let localSlot = 0;
const localPlayerSlots: number[] = [];
const padToSlot = new Map<number, number>();
let lastCountdownNum = -1;
let myCoins = 0;
let myPlayerId = '';
let lastPlayers: PlayerSnap[] = [];

// Inputs
const keys = new Set<string>();
let prevVec = { dx: 0, dy: 0 };
let mouseDown = false;
let mouseClientX = 0;
let mouseClientY = 0;

const padMgr = new GamepadManager((count, names) => {
  el('padCount').textContent = String(count);
  const hint = el('titlePadHint');
  if (count > 0) {
    hint.textContent = `🎮 ${count} comando(s) detetado(s): ${names[0].slice(0, 32)}`;
    hint.style.color = '#4ade80';
  } else {
    hint.textContent = 'Liga um comando Xbox/PS/USB e carrega num botão para detetar!';
    hint.style.color = '';
  }
});

// Desbloqueia audio no primeiro gesto
['pointerdown', 'keydown'].forEach(ev =>
  window.addEventListener(ev, () => sound.unlock(), { once: true })
);

// Constroi pickers de chapeu e cor
function renderCustomPickers(): void {
  const hp = el('hatPicker');
  hp.innerHTML = '';
  for (const h of HATS) {
    const b = document.createElement('button');
    b.className = 'hat-btn' + (h.id === myHat ? ' active' : '');
    b.textContent = `${h.icon} ${h.name}`;
    b.onclick = () => {
      sound.play('click');
      myHat = h.id;
      localStorage.setItem('javardice_hat', myHat);
      renderCustomPickers();
    };
    hp.appendChild(b);
  }
  const cp = el('colorPicker');
  cp.innerHTML = '';
  for (const c of COLORS) {
    const s = document.createElement('button');
    s.className = 'swatch' + (c === myColor ? ' active' : '');
    s.style.background = c;
    s.title = c;
    s.onclick = () => {
      sound.play('click');
      myColor = c;
      localStorage.setItem('javardice_color', myColor);
      renderCustomPickers();
    };
    cp.appendChild(s);
  }
}
renderCustomPickers();

// Barra de sabotagens
const SAB_IDS = Object.keys(SABOTAGE_COSTS);
function renderSabotageBar(): void {
  const bar = el('sabotage-bar');
  bar.innerHTML = '';
  SAB_IDS.forEach((id, i) => {
    const cost = SABOTAGE_COSTS[id];
    const btn = document.createElement('button');
    btn.className = 'sab-btn';
    btn.disabled = myCoins < cost;
    btn.innerHTML = `<span>[${i + 1}] ${SABOTAGE_LABELS[id]}</span><small>💰 ${cost}</small>`;
    btn.onclick = () => {
      sound.unlock();
      net.send({ t: 'TRIGGER_SABOTAGE', sabotageId: id });
    };
    bar.appendChild(btn);
  });
}

function updateMuteIcon(): void {
  el('muteBtn').textContent = sound.muted ? '🔇' : '🔊';
}
updateMuteIcon();
el('muteBtn').onclick = () => { sound.toggleMute(); updateMuteIcon(); };
el('fsBtn').onclick = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
};
el('padStatusBtn').onclick = () => {
  const pads = padMgr.getConnected();
  flashAnnounce(pads.length ? `🎮 ${pads.length} comando(s) ativo(s)` : 'Liga um comando USB/BT e prime A', 2200);
};

// Criar / Entrar em sala
function saveName(): string {
  myName = (el('nameInput') as HTMLInputElement).value.trim() || 'Jogador';
  localStorage.setItem('javardice_name', myName);
  return myName;
}

async function createRoomWithMode(mode: GameMode): Promise<void> {
  sound.unlock();
  sound.play('click');
  try {
    await net.connect();
    net.send({ t: 'CREATE_ROOM', name: saveName(), hat: myHat, color: myColor, mode });
  } catch {
    flashAnnounce('Erro de ligação ao servidor!', 3000);
  }
}

el('createBoardBtn').onclick = () => createRoomWithMode('board');
el('createQuickBtn').onclick = () => createRoomWithMode('quick');
el('joinBtn').onclick = async () => {
  sound.unlock();
  sound.play('click');
  const code = (el('joinCode') as HTMLInputElement).value.trim().toUpperCase();
  if (!code) { flashAnnounce('Escreve o código da sala!', 2000); return; }
  try {
    await net.connect();
    net.send({ t: 'JOIN_ROOM', roomCode: code, name: saveName(), hat: myHat, color: myColor });
  } catch {
    flashAnnounce('Erro de ligação ao servidor!', 3000);
  }
};

// Lobby actions
el('modeBoardBtn').onclick = () => net.send({ t: 'SET_CONFIG', mode: 'board' });
el('modeQuickBtn').onclick = () => net.send({ t: 'SET_CONFIG', mode: 'quick' });
el('roundsSelect').onchange = () => {
  const val = parseInt((el('roundsSelect') as HTMLSelectElement).value, 10);
  if (currentRoom?.mode === 'board') net.send({ t: 'SET_CONFIG', boardTurns: val });
  else net.send({ t: 'SET_CONFIG', rounds: val });
};
el('addBotBtn').onclick = () => {
  if (!currentRoom) return;
  const used = new Set(currentRoom.players.map(p => p.slot));
  for (let i = 0; i < 8; i++) {
    if (!used.has(i)) {
      const pers = ['brutamontes', 'rato', 'calculista', 'kamikaze', 'trapalhao'];
      net.send({ t: 'ADD_BOT', slot: i, personality: pers[Math.floor(Math.random() * pers.length)] });
      sound.play('click');
      return;
    }
  }
};
el('addLocalBtn').onclick = () => {
  const nextNum = localPlayerSlots.length + 1;
  net.send({
    t: 'ADD_LOCAL_PLAYER',
    name: `P${nextNum}`,
    hat: HATS[nextNum % HATS.length].id,
    color: COLORS[nextNum % COLORS.length],
  });
  sound.play('click');
};
el('startBtn').onclick = () => { sound.play('click'); net.send({ t: 'START_ROUND' }); };
el('rollDiceBtn').onclick = () => { sound.play('dice'); net.send({ t: 'ROLL_DICE' }); };
el('boardMenuBtn').onclick = () => net.send({ t: 'RETURN_TO_LOBBY' });
el('rematchBtn').onclick = () => { sound.play('click'); net.send({ t: 'RETURN_TO_LOBBY' }); };
el('copyPadBtn').onclick = () => {
  const url = el('padUrl').textContent || '';
  navigator.clipboard?.writeText(url).then(() => flashAnnounce('Link copiado!', 1600));
};

// Se abriu com ?room=XXXX preenche automaticamente
const initParams = new URLSearchParams(location.search);
if (initParams.get('room')) {
  (el('joinCode') as HTMLInputElement).value = initParams.get('room')!.toUpperCase();
}

// Rede
net.on((msg: S2C) => {
  switch (msg.t) {
    case 'PAD_PAIRED':
      localSlot = msg.slot;
      net.slot = msg.slot;
      net.token = msg.sessionToken;
      net.playerId = msg.playerId;
      myPlayerId = msg.playerId;
      if (!localPlayerSlots.includes(msg.slot)) localPlayerSlots.unshift(msg.slot);
      break;

    case 'LOCAL_PLAYER_ADDED':
      if (!localPlayerSlots.includes(msg.slot)) localPlayerSlots.push(msg.slot);
      flashAnnounce(`🎮 ${msg.name} ligado localmente (Slot ${msg.slot + 1})!`, 2400);
      break;

    case 'ERROR_NOTICE':
      flashAnnounce('⚠️ ' + msg.msg, 2800);
      break;

    case 'ROOM_STATE':
      handleRoomState(msg.state);
      break;

    case 'SNAPSHOT':
      handleSnapshot(msg);
      break;

    case 'EVENT_BATCH':
      for (const ev of msg.events) {
        if (ev.type === 'announce' && ev.text) {
          flashAnnounce(ev.text, 2200);
          renderer.cheer();
        } else if (ev.type === 'shove_swing') {
          sound.play('shove_swing');
        } else if (ev.type === 'shove') {
          sound.play('shove');
          renderer.addShake(0.32);
          padMgr.rumble(0, 0.5, 110);
          if (ev.x !== undefined && ev.y !== undefined) renderer.burst(ev.x, ev.y, ev.color || 0xffffff, 8, 5);
        } else if (ev.type === 'dash') {
          sound.play('dash');
        } else if (ev.type === 'jump') {
          sound.play('jump');
        } else if (ev.type === 'slip') {
          sound.play('slip');
          if (ev.text) flashAnnounce(ev.text, 1600);
        } else if (ev.type === 'bounce') {
          sound.play('bounce');
        } else if (ev.type === 'coin' || ev.type === 'pickup') {
          sound.play(ev.type === 'coin' ? 'coin' : 'pickup');
          if (ev.x !== undefined && ev.y !== undefined) renderer.burst(ev.x, ev.y, ev.color || 0xffcc00, 10, 6);
          if (ev.text) flashAnnounce(ev.text, 1500);
        } else if (ev.type === 'steal') {
          sound.play('steal');
          if (ev.x !== undefined && ev.y !== undefined) renderer.burst(ev.x, ev.y, 0xffcc00, 12, 7);
        } else if (ev.type === 'sabotage') {
          sound.play('sabotage');
          renderer.addShake(0.25);
          if (ev.x !== undefined && ev.y !== undefined) renderer.burst(ev.x, ev.y, ev.color || 0xc084fc, 16, 7);
          if (ev.text) flashAnnounce(ev.text, 2200);
        } else if (ev.type === 'ko' || ev.type === 'explosion' || ev.type === 'impact') {
          sound.play(ev.type === 'explosion' ? 'explosion' : 'ko');
          renderer.addShake(ev.type === 'explosion' ? 0.9 : 0.45);
          renderer.cheer();
          padMgr.rumble(0, 0.85, 220);
          if (ev.x !== undefined && ev.y !== undefined) renderer.burst(ev.x, ev.y, ev.color || 0xff3333, 22, 8);
          if (ev.text) flashAnnounce(ev.text, 1800);
        } else if (ev.type === 'goal' || ev.type === 'finish') {
          sound.play('goal');
          renderer.confettiBurst(18);
          renderer.cheer();
          if (ev.text) flashAnnounce(ev.text, 2200);
        }
      }
      break;

    case 'EMOTE':
      renderer.showEmote(msg.playerId, msg.emoji);
      break;

    case 'ROUND_RESULTS':
      sound.play('victory');
      renderer.confettiBurst(24);
      break;

    case 'PODIUM':
      sound.play('victory');
      renderer.confettiBurst(60);
      break;
  }
});

net.onClose(() => {
  flashAnnounce('Ligação perdida ao servidor.', 4000);
});

function hideAllPanels(): void {
  ['panel', 'lobby', 'briefing', 'results', 'podium', 'hud', 'leader', 'sabotage-bar', 'controls-hint', 'board-hud', 'bombTimer']
    .forEach(id => el(id).classList.add('hidden'));
}

function handleRoomState(room: RoomSnapshot): void {
  const prevPhase = currentRoom?.phase;
  currentRoom = room;
  net.roomCode = room.code;
  myCoins = room.coins[myPlayerId] || 0;
  hideAllPanels();

  const isHost = localPlayerSlots.includes(room.hostSlot);

  if (room.phase === 'LOBBY') {
    renderer.setMode('idle');
    el('lobby').classList.remove('hidden');
    el('lobbyCode').textContent = room.code;

    el('modeBoardBtn').classList.toggle('active', room.mode === 'board');
    el('modeQuickBtn').classList.toggle('active', room.mode === 'quick');
    (el('modeBoardBtn') as HTMLButtonElement).disabled = !isHost;
    (el('modeQuickBtn') as HTMLButtonElement).disabled = !isHost;
    (el('roundsSelect') as HTMLSelectElement).disabled = !isHost;
    (el('roundsSelect') as HTMLSelectElement).value = String(room.mode === 'board' ? room.boardTurns : room.totalRounds);
    (el('startBtn') as HTMLButtonElement).style.display = isHost ? '' : 'none';
    el('lobbyStatus').textContent = isHost
      ? 'És o anfitrião! Configura o modo, partilha o QR ou adiciona bots.'
      : 'A aguardar que o anfitrião inicie a partida...';

    const slotsEl = el('slots');
    slotsEl.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const p = room.players.find(x => x.slot === i);
      const card = document.createElement('div');
      if (p) {
        const hatObj = HATS.find(h => h.id === p.hat);
        card.className = 'slot-card';
        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;min-width:0">
            <div class="slot-dot" style="background:${p.color}">${hatObj?.icon || '😎'}</div>
            <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              <strong>${p.name}</strong>${p.slot === room.hostSlot ? ' 👑' : ''}
              <div style="font-size:10px;color:var(--muted)">${p.isBot ? `Bot (${p.personality})` : p.connected ? 'Ligado' : 'Offline'}</div>
            </div>
          </div>
          ${isHost && p.slot !== room.hostSlot ? `<button class="btn secondary sm" data-kick="${p.slot}">✕</button>` : ''}
        `;
        const kick = card.querySelector('[data-kick]') as HTMLButtonElement | null;
        if (kick) kick.onclick = () => net.send({ t: 'REMOVE_PLAYER', slot: p.slot });
      } else {
        card.className = 'slot-card empty';
        card.textContent = `Slot ${i + 1} livre`;
      }
      slotsEl.appendChild(card);
    }

    const padUrl = `${location.origin}/pad.html?room=${room.code}`;
    el('padUrl').textContent = padUrl;
    QRCode.toDataURL(padUrl, { margin: 1, width: 156 }).then(url => {
      el('qrBox').innerHTML = `<img src="${url}" width="156" height="156" alt="QR Pad" />`;
    });
    return;
  }

  if (room.phase === 'BOARD_TURN' || room.phase === 'BOARD_ANIM' || room.phase === 'BOARD_RESOLVE') {
    renderer.setMode('board');
    if (room.board) renderer.syncBoard(room.board, room.players, room.phase);
    el('board-hud').classList.remove('hidden');
    el('leader').classList.remove('hidden');
    updateLeaderboard(room.players, true);

    const activeId = room.board?.turnOrder[room.board.currentTurnIdx];
    const active = room.players.find(p => p.id === activeId);
    const canRoll = room.phase === 'BOARD_TURN' && Boolean(active && (localPlayerSlots.includes(active.slot) || isHost));

    el('board-turn-label').textContent =
      `Turno ${room.board?.turnNumber || 1}/${room.board?.totalTurns || 5} — Vez de ${active?.name || '...'}`;
    el('board-msg').textContent = room.board?.lastMessage || 'Prepara o dado!';
    el('rollDiceBtn').classList.toggle('hidden', !canRoll);
    el('boardMenuBtn').classList.toggle('hidden', !isHost);

    if (room.phase === 'BOARD_ANIM' && prevPhase !== 'BOARD_ANIM') sound.play('dice');
    if (room.phase === 'BOARD_RESOLVE' && prevPhase !== 'BOARD_RESOLVE') {
      if (room.board?.lastMessage?.includes('ESTRELA')) {
        sound.play('star');
        renderer.confettiBurst(28);
      } else {
        sound.play('dice_land');
      }
      if (room.board?.lastMessage) flashAnnounce(room.board.lastMessage, 2000);
    }
    return;
  }

  if (room.phase === 'ROUND_BRIEFING') {
    renderer.setMode('idle');
    el('briefing').classList.remove('hidden');
    el('briefTag').textContent = room.mode === 'board'
      ? '🎲 MINIJOGO DO TABULEIRO'
      : `RONDA ${room.round}/${room.totalRounds}${room.round === room.totalRounds ? ' (PONTOS x2!)' : ''}`;
    el('briefTitle').textContent = room.briefing?.title || room.minigameId || 'Minijogo';
    el('briefRules').innerHTML = (room.briefing?.rules || []).map(r => `<li>• ${r}</li>`).join('');
    el('briefMods').innerHTML = room.modifierLabels.map(m => `<span class="badge">${m}</span>`).join('');
    lastCountdownNum = -1;
    return;
  }

  if (room.phase === 'ROUND_COUNTDOWN') {
    renderer.setMode('minigame');
    const sec = Math.max(1, Math.ceil((room.countdownRemainMs || 3000) / 1000));
    if (sec !== lastCountdownNum) {
      lastCountdownNum = sec;
      sound.play('countdown');
      flashAnnounce(`${sec}...`, 900);
    }
    return;
  }

  if (room.phase === 'ROUND_ACTIVE') {
    if (prevPhase !== 'ROUND_ACTIVE') sound.play('go');
    renderer.setMode('minigame');
    el('hud').classList.remove('hidden');
    el('leader').classList.remove('hidden');
    el('sabotage-bar').classList.remove('hidden');
    el('controls-hint').classList.remove('hidden');
    renderSabotageBar();
    return;
  }

  if (room.phase === 'ROUND_RESULTS' && room.results) {
    renderer.setMode('idle');
    el('results').classList.remove('hidden');
    el('resBadge').textContent = room.results.isFinalMultiplier ? 'RONDA FINAL (x2!)' : 'FIM DO MINIJOGO';
    el('resTitle').textContent = room.results.title;
    el('resList').innerHTML = room.results.placements.map(pl => {
      const c = room.results!.coinsAwarded.find(x => x.id === pl.id)?.amount || 0;
      return `<div class="podium-row">
        <span><strong>#${pl.rank}</strong> <span style="color:${pl.color}">●</span> ${pl.name}</span>
        <span>${pl.score} pts • +${pl.pointsAwarded} geral • <span style="color:var(--gold)">+${c}💰</span></span>
      </div>`;
    }).join('');
    el('resComeback').textContent = room.results.comebackBonus
      ? `🔥 BÓNUS DE REVIRAVOLTA: ${room.results.comebackBonus.name} +${room.results.comebackBonus.amount} pts!`
      : '';
    return;
  }

  if (room.phase === 'FINAL_PODIUM' && room.podium) {
    renderer.setMode('idle');
    el('podium').classList.remove('hidden');
    const k = room.podium.king;
    const hatIcon = HATS.find(h => h.id === k.hat)?.icon || '👑';
    el('podKing').textContent = `${hatIcon} ${k.name}`;
    el('podKingStats').textContent = room.podium.mode === 'board'
      ? `${k.stars} ⭐ • ${k.coins} 💰 • ${k.score} pts`
      : `${k.score} pts • ${k.coins} 💰`;
    el('podAwards').innerHTML = room.podium.awards.map(a =>
      `<div class="award-box"><div>${a.emoji} <strong>${a.label}</strong></div><div>${a.name} (${a.value})</div></div>`
    ).join('');
    el('podStandings').innerHTML = room.podium.standings.map((s, i) =>
      `<div class="podium-row"><span>#${i + 1} <span style="color:${s.color}">●</span> ${s.name}</span><span>${room.podium!.mode === 'board' ? `${s.stars}⭐ ` : ''}${s.score} pts • ${s.coins}💰</span></div>`
    ).join('');
    (el('rematchBtn') as HTMLButtonElement).style.display = isHost ? '' : 'none';
  }
}

function handleSnapshot(msg: Extract<S2C, { t: 'SNAPSHOT' }>): void {
  lastPlayers = msg.players;
  renderer.syncArena(msg.arena);
  renderer.syncPlayers(msg.players);
  renderer.syncObjects(msg.objects);

  const me = msg.players.find(p => p.slot === localSlot);
  if (me) {
    myCoins = me.coins;
    el('smoke-overlay').classList.toggle('active', me.fogged && me.alive);
    el('hud-left').innerHTML =
      `<span style="color:${me.color}">●</span> ${me.name} | <strong>${me.score} pts</strong> | 💰 ${me.coins} | ${me.alive ? 'Vivo' : '💀 KO'}`;
    renderSabotageBar();
  } else {
    el('smoke-overlay').classList.remove('active');
  }

  const remain = Math.max(0, Math.ceil((msg.durationMs - msg.elapsedMs) / 1000));
  const modsHtml = (currentRoom?.modifierLabels || []).map(m => `<span class="badge">${m}</span>`).join('');
  el('hud-right').innerHTML = `<span>⏱ ${remain}s</span> ${modsHtml}`;

  const bomb = msg.objects.find(o => o.data?.bomb);
  const bt = el('bombTimer');
  if (bomb && typeof bomb.data?.timer === 'number') {
    bt.classList.remove('hidden');
    bt.textContent = `💣 ${bomb.data.timer.toFixed(1)}s`;
  } else {
    bt.classList.add('hidden');
  }

  updateLeaderboard(msg.players, false);
}

function updateLeaderboard(players: PlayerSnap[], isBoard: boolean): void {
  const sorted = [...players].sort((a, b) => {
    if (isBoard && b.stars !== a.stars) return b.stars - a.stars;
    if (isBoard && b.coins !== a.coins) return b.coins - a.coins;
    return b.score - a.score;
  });
  el('leader').innerHTML = `<strong>${isBoard ? 'Tabuleiro' : 'Classificação'}</strong>` + sorted.map(p => {
    const meCls = p.slot === localSlot ? ' me' : '';
    const stat = isBoard ? `${p.stars}⭐ ${p.coins}💰` : `${p.score}`;
    return `<div class="row${meCls}"><span><span style="color:${p.color}">●</span> ${p.name}</span><span>${stat}</span></div>`;
  }).join('');
}

let announceTimer: any = null;
function flashAnnounce(text: string, dur = 1900): void {
  const div = el('announce');
  div.textContent = text;
  div.classList.add('show');
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => div.classList.remove('show'), dur);
}

// ── Teclado ───────────────────────────────────────────────────
window.addEventListener('keydown', (e) => {
  if ((document.activeElement as HTMLElement)?.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys.add(k);

  if (k === ' ' || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
    e.preventDefault();
  }

  if (currentRoom?.phase === 'BOARD_TURN' && (k === ' ' || k === 'enter')) {
    net.send({ t: 'ROLL_DICE' });
    return;
  }

  if (currentRoom?.phase === 'ROUND_ACTIVE') {
    if (k === 'j' || k === 'z' || k === 'e') net.send({ t: 'INPUT_FRAME', dx: prevVec.dx, dy: prevVec.dy, shove: true, dash: false, jump: false, slot: localSlot });
    if (k === 'k' || k === 'x' || k === 'shift') net.send({ t: 'INPUT_FRAME', dx: prevVec.dx, dy: prevVec.dy, shove: false, dash: true, jump: false, slot: localSlot });
    if (k === 'l' || k === ' ') net.send({ t: 'INPUT_FRAME', dx: prevVec.dx, dy: prevVec.dy, shove: false, dash: false, jump: true, slot: localSlot });
    if (k === 'b') net.send({ t: 'TRIGGER_SABOTAGE', sabotageId: 'sab_banana', slot: localSlot });
    const num = parseInt(k, 10);
    if (num >= 1 && num <= SAB_IDS.length) {
      net.send({ t: 'TRIGGER_SABOTAGE', sabotageId: SAB_IDS[num - 1], slot: localSlot });
    }
    if (k === 'q') net.send({ t: 'EMOTE', emoji: '😂', slot: localSlot });
    if (k === 'f') net.send({ t: 'EMOTE', emoji: '🔥', slot: localSlot });
    if (k === 'r') net.send({ t: 'EMOTE', emoji: '😡', slot: localSlot });
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// ── Rato (click/drag to move + right click to shove) ──────────
const domCanvas = renderer.renderer.domElement;
domCanvas.addEventListener('pointerdown', (e) => {
  if (currentRoom?.phase !== 'ROUND_ACTIVE') return;
  if (e.button === 2) {
    net.send({ t: 'INPUT_FRAME', dx: prevVec.dx, dy: prevVec.dy, shove: true, dash: false, jump: false, slot: localSlot });
    return;
  }
  mouseDown = true;
  mouseClientX = e.clientX;
  mouseClientY = e.clientY;
});
domCanvas.addEventListener('pointermove', (e) => {
  mouseClientX = e.clientX;
  mouseClientY = e.clientY;
});
window.addEventListener('pointerup', () => { mouseDown = false; });
domCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
domCanvas.addEventListener('dblclick', () => {
  if (currentRoom?.phase === 'ROUND_ACTIVE') {
    net.send({ t: 'INPUT_FRAME', dx: prevVec.dx, dy: prevVec.dy, shove: false, dash: true, jump: false, slot: localSlot });
  }
});

// ── Polling de Inputs (Teclado + Rato + Gamepads) ─────────────
setInterval(() => {
  if (!net.connected) return;
  const pads = padMgr.poll();

  // Mapeia comandos para slots locais
  for (const p of pads) {
    if (!padToSlot.has(p.index)) {
      // 1º comando usa o slot local; comandos seguintes usam slots locais adicionados
      const unused = localPlayerSlots.find(s => ![...padToSlot.values()].includes(s));
      if (unused !== undefined) padToSlot.set(p.index, unused);
      else if (localPlayerSlots.length > 0) padToSlot.set(p.index, localPlayerSlots[0]);
    }
    const targetSlot = padToSlot.get(p.index) ?? localSlot;
    if (p.rollOrStart) {
      if (currentRoom?.phase === 'BOARD_TURN') net.send({ t: 'ROLL_DICE' });
      else if (currentRoom?.phase === 'LOBBY') net.send({ t: 'START_ROUND' });
    }
    if (currentRoom?.phase === 'ROUND_ACTIVE') {
      if (Math.abs(p.dx) > 0.05 || Math.abs(p.dy) > 0.05 || p.shove || p.dash || p.jump) {
        net.send({ t: 'INPUT_FRAME', dx: p.dx, dy: p.dy, shove: p.shove, dash: p.dash, jump: p.jump, slot: targetSlot });
      }
      if (p.sabotage) {
        net.send({ t: 'TRIGGER_SABOTAGE', sabotageId: 'sab_banana', slot: targetSlot });
      }
    }
  }

  if (currentRoom?.phase !== 'ROUND_ACTIVE') return;

  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;

  // Rato click-and-drag fallback
  if (dx === 0 && dy === 0 && mouseDown) {
    const world = renderer.screenToGround(mouseClientX, mouseClientY);
    const me = lastPlayers.find(p => p.slot === localSlot);
    if (world && me) {
      const vx = world.x - me.x;
      const vy = world.y - me.y;
      const d = Math.hypot(vx, vy);
      if (d > 0.35) { dx = vx / d; dy = vy / d; }
    }
  }

  if (dx !== 0 || dy !== 0 || prevVec.dx !== 0 || prevVec.dy !== 0) {
    net.send({ t: 'INPUT_FRAME', dx, dy, shove: false, dash: false, jump: false, slot: localSlot });
    prevVec = { dx, dy };
  }
}, 50);

function loop(): void {
  renderer.render();
  requestAnimationFrame(loop);
}
loop();
