import { Net } from './net.js';
import type { S2C, RoomSnapshot } from '@javardice/protocol';

const el = (id: string) => document.getElementById(id)!;
const net = new Net();
const params = new URLSearchParams(location.search);

const roomInput = el('roomInput') as HTMLInputElement;
const nameInput = el('nameInput') as HTMLInputElement;
const savedName = localStorage.getItem('javardice_pad_name');
if (savedName) nameInput.value = savedName;
if (params.get('room')) roomInput.value = params.get('room')!.toUpperCase();

let mySlot = 0;
let myColor = '#e6194B';
let room: RoomSnapshot | null = null;
let dx = 0;
let dy = 0;
let stickActiveId: number | null = null;

function buzz(ms = 30): void {
  try { navigator.vibrate?.(ms); } catch { /* noop */ }
}

async function connectPad(): Promise<void> {
  const code = roomInput.value.trim().toUpperCase();
  const name = nameInput.value.trim() || 'Pad';
  if (!code) { el('joinErr').textContent = 'Insere o código da sala!'; return; }
  localStorage.setItem('javardice_pad_name', name);
  el('joinErr').textContent = 'A ligar...';

  try {
    await net.connect();
    const slotParam = params.get('slot');
    net.send({
      t: 'PAIR_PAD',
      roomCode: code,
      slot: slotParam !== null ? parseInt(slotParam, 10) : undefined,
      name,
    });
  } catch {
    el('joinErr').textContent = 'Falha ao ligar ao servidor.';
  }
}

el('connectBtn').onclick = connectPad;

// Se veio de QR com ?room=, liga automaticamente com toque ou deixa facil
if (params.get('room') && params.get('auto') === '1') {
  connectPad();
}

net.on((msg: S2C) => {
  if (msg.t === 'ERROR_NOTICE') {
    el('joinErr').textContent = msg.msg;
    el('statusBanner').textContent = '⚠️ ' + msg.msg;
  }
  if (msg.t === 'PAD_PAIRED') {
    mySlot = msg.slot;
    net.slot = msg.slot;
    net.token = msg.sessionToken;
    net.playerId = msg.playerId;
    el('joinScreen').classList.add('hidden');
    el('padScreen').classList.remove('hidden');
    el('playerBadge').textContent = `P${mySlot + 1}`;
    buzz(60);
  }
  if (msg.t === 'ROOM_STATE') {
    room = msg.state;
    const me = room.players.find(p => p.slot === mySlot);
    if (me) {
      myColor = me.color;
      el('stickKnob').style.background = myColor;
      el('playerBadge').textContent = `P${mySlot + 1} • ${me.name}`;
      el('scoreBadge').textContent = `${me.stars}⭐ ${me.coins}💰`;
    }
    const activeId = room.board?.turnOrder[room.board.currentTurnIdx];
    const active = room.players.find(p => p.id === activeId);
    const myTurn = room.phase === 'BOARD_TURN' && active?.slot === mySlot;
    el('rollBtn').classList.toggle('hidden', !myTurn);
    if (myTurn) { buzz(120); el('statusBanner').textContent = '🎲 É A TUA VEZ!'; }
    else if (room.phase === 'LOBBY') el('statusBanner').textContent = 'No lobby — aguarda início';
    else if (room.phase === 'ROUND_ACTIVE') el('statusBanner').textContent = '🔥 JOGA AGORA!';
    else if (room.phase === 'ROUND_BRIEFING') el('statusBanner').textContent = room.briefing?.title || 'Briefing';
    else el('statusBanner').textContent = room.board?.lastMessage || room.phase;
  }
  if (msg.t === 'SNAPSHOT') {
    const me = msg.players.find(p => p.slot === mySlot);
    if (me) {
      el('scoreBadge').textContent = `${me.score} pts • ${me.coins}💰`;
      if (!me.alive) el('statusBanner').textContent = '💀 KO — aguarda próxima!';
    }
  }
});

// Joystick virtual (multitouch)
const base = el('stickBase');
const knob = el('stickKnob');
const maxR = 52;

function updateStick(clientX: number, clientY: number): void {
  const rect = base.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let vx = clientX - cx;
  let vy = clientY - cy;
  const d = Math.hypot(vx, vy);
  if (d > maxR) { vx = (vx / d) * maxR; vy = (vy / d) * maxR; }
  knob.style.transform = `translate(${vx}px, ${vy}px)`;
  dx = vx / maxR;
  dy = vy / maxR;
}

base.addEventListener('pointerdown', (e) => {
  stickActiveId = e.pointerId;
  base.setPointerCapture(e.pointerId);
  updateStick(e.clientX, e.clientY);
});
base.addEventListener('pointermove', (e) => {
  if (e.pointerId === stickActiveId) updateStick(e.clientX, e.clientY);
});
function releaseStick(e: PointerEvent): void {
  if (e.pointerId !== stickActiveId) return;
  stickActiveId = null;
  dx = 0;
  dy = 0;
  knob.style.transform = 'translate(0px, 0px)';
  net.send({ t: 'INPUT_FRAME', dx: 0, dy: 0, shove: false, dash: false, jump: false });
}
base.addEventListener('pointerup', releaseStick);
base.addEventListener('pointercancel', releaseStick);

// Botões de ação
el('btnShove').addEventListener('pointerdown', () => {
  buzz(40);
  net.send({ t: 'INPUT_FRAME', dx, dy, shove: true, dash: false, jump: false });
});
el('btnDash').addEventListener('pointerdown', () => {
  buzz(35);
  net.send({ t: 'INPUT_FRAME', dx, dy, shove: false, dash: true, jump: false });
});
el('btnJump').addEventListener('pointerdown', () => {
  buzz(25);
  net.send({ t: 'INPUT_FRAME', dx, dy, shove: false, dash: false, jump: true });
});
el('btnSab').addEventListener('pointerdown', () => {
  buzz(55);
  net.send({ t: 'TRIGGER_SABOTAGE', sabotageId: 'sab_banana' });
});
el('rollBtn').onclick = () => {
  buzz(70);
  net.send({ t: 'ROLL_DICE' });
};
document.querySelectorAll('.em').forEach(b => {
  b.addEventListener('pointerdown', () => {
    buzz(15);
    net.send({ t: 'EMOTE', emoji: (b as HTMLElement).dataset.e || '🔥' });
  });
});

setInterval(() => {
  if (net.connected && (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05)) {
    net.send({ t: 'INPUT_FRAME', dx, dy, shove: false, dash: false, jump: false });
  }
}, 50);
