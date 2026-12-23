import fs from 'fs';
import path from 'path';

const files = {
  'apps/client/vite.config.ts': `import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://localhost:3000', ws: true } },
  },
  build: { outDir: 'dist' },
});
`,

  'apps/client/index.html': `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="UTF-8" />
<title>JAVARDICE</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #0a0a12; color: #f5f5f5; font-family: system-ui, sans-serif; overflow: hidden; }
  #app { position: fixed; inset: 0; display: flex; flex-direction: column; }
  #canvas { flex: 1; display: flex; align-items: center; justify-content: center; font-size: 14px; opacity: 0.6; }
  #hud { position: absolute; top: 8px; left: 8px; right: 8px; display: flex; justify-content: space-between; pointer-events: none; }
  #hud > div { background: rgba(0,0,0,0.5); padding: 6px 10px; border-radius: 6px; font-size: 13px; }
  .btn { background: #e6194B; color: white; border: none; padding: 10px 18px; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 15px; }
  .panel { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: rgba(10,10,18,0.92); z-index: 10; }
  .panel h1 { font-size: 42px; letter-spacing: 3px; color: #e6194B; }
  .panel input { padding: 10px; border-radius: 6px; border: 1px solid #444; background: #1a1a2e; color: white; font-size: 15px; }
  .slot { display: inline-flex; width: 44px; height: 44px; border-radius: 50%; background: #333; align-items: center; justify-content: center; font-weight: bold; font-size: 12px; }
  #board { position: absolute; top: 50px; right: 8px; background: rgba(0,0,0,0.7); padding: 8px; border-radius: 6px; font-size: 12px; min-width: 180px; }
  #board .row { display: flex; justify-content: space-between; padding: 2px 0; }
  #announce { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%); background: rgba(0,0,0,0.85); padding: 14px 24px; border-radius: 10px; font-size: 22px; font-weight: bold; pointer-events: none; z-index: 100; text-align: center; opacity: 0; transition: opacity 0.3s; }
  .hidden { display: none !important; }
</style>
</head>
<body>
<div id="app">
  <div id="canvas">A aguardar inicio da ronda...</div>
  <div id="hud"><div id="hud-left">-</div><div id="hud-right">-</div></div>
  <div id="board" class="hidden"></div>
  <div id="announce"></div>
  <div id="panel" class="panel">
    <h1>JAVARDICE</h1>
    <input id="nameInput" placeholder="O teu nome" maxlength="16" value="Jogador" />
    <button class="btn" id="createBtn">Criar Sala</button>
    <input id="joinCode" placeholder="Codigo da sala" maxlength="5" />
    <button class="btn" id="joinBtn">Entrar</button>
  </div>
  <div id="lobby" class="panel hidden">
    <h1>Sala <span id="lobbyCode"></span></h1>
    <div id="slots" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:400px"></div>
    <div style="display:flex;gap:8px;margin-top:12px">
      <button class="btn" id="addBotBtn">Adicionar Bot</button>
      <button class="btn" id="startBtn">Iniciar Ronda</button>
    </div>
    <div id="qrBox" style="margin-top:12px;background:white;padding:8px;border-radius:8px"></div>
    <div style="font-size:12px;opacity:0.7"><span id="padUrl"></span></div>
  </div>
</div>
<script type="module" src="/src/main.ts"></script>
</body>
</html>
`,

  'apps/client/src/net.ts': `import { C2S, S2C, decodeMessage, encodeSnapshot } from '@javardice/protocol';

export class Net {
  ws: WebSocket | null = null;
  slot = 0;
  token = '';
  handlers: ((msg: S2C) => void)[] = [];

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.ws = new WebSocket(proto + '//' + location.host + '/ws');
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (e) => {
        const msg = decodeMessage(e.data);
        if (msg) this.handlers.forEach(h => h(msg));
      };
    });
  }

  on(h: (msg: S2C) => void) { this.handlers.push(h); }

  send(msg: C2S) {
    if (this.ws?.readyState === 1) this.ws.send(encodeSnapshot(msg));
  }
}
`,

  'apps/client/src/main.ts': `import { Net } from './net.js';
import QRCode from 'qrcode';
import { S2C, RoomSnapshot, PlayerSnap } from '@javardice/protocol';

const net = new Net();
let currentRoom: RoomSnapshot | null = null;
let localSlot = 0;
const el = (id: string) => document.getElementById(id)!;

el('createBtn').onclick = async () => {
  await net.connect();
  net.send({ t: 'CREATE_ROOM', name: el('nameInput').value || 'Jogador' } as any);
};

el('joinBtn').onclick = async () => {
  await net.connect();
  net.send({
    t: 'JOIN_ROOM',
    roomCode: el('joinCode').value.toUpperCase(),
    name: el('nameInput').value || 'Jogador',
  } as any);
};

net.on((msg: S2C) => {
  if (msg.t === 'PAD_PAIRED') { localSlot = msg.slot; }
  if (msg.t === 'ROOM_STATE') { currentRoom = msg.state; updateUI(msg.state); }
  if (msg.t === 'SNAPSHOT') {
    const me = msg.players.find(p => p.slot === localSlot);
    el('hud-left').textContent = me ? me.name + ' - ' + Math.round(me.score) + ' pts' : '-';
    el('hud-right').textContent = 'Ronda ' + (currentRoom?.round || 0) + '/' + (currentRoom?.totalRounds || 0);
    updateBoard(msg.players as any);
  }
  if (msg.t === 'EVENT_BATCH') {
    for (const ev of msg.events) if (ev.type === 'announce' && ev.text) flashAnnounce(ev.text);
  }
  if (msg.t === 'ROUND_RESULTS') flashAnnounce('Vencedor: ' + msg.results.placements[0].name, 3000);
  if (msg.t === 'PODIUM') flashAnnounce('Rei da Javardice: ' + msg.podium.king.name, 8000);
});

function updateUI(room: RoomSnapshot) {
  if (room.phase === 'LOBBY') {
    el('panel').classList.add('hidden');
    el('lobby').classList.remove('hidden');
    el('lobbyCode').textContent = room.code;
    const slots = el('slots');
    slots.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const p = room.players.find(x => x.slot === i);
      const s = document.createElement('div');
      s.className = 'slot';
      if (p) { s.textContent = p.name.slice(0, 3); s.style.background = p.color; }
      slots.appendChild(s);
    }
    const padUrl = location.origin + '/pad.html?room=' + room.code;
    el('padUrl').textContent = padUrl;
    QRCode.toDataURL(padUrl).then(url => {
      const img = new Image(); img.src = url; img.style.width = '140px'; img.style.height = '140px';
      el('qrBox').innerHTML = ''; el('qrBox').appendChild(img);
    });
    return;
  }
  el('lobby').classList.add('hidden');
  el('panel').classList.add('hidden');
  el('board').classList.remove('hidden');
  if (room.phase === 'ROUND_BRIEFING') flashAnnounce('Briefing: ' + (room.minigameId || ''), 2500);
  if (room.phase === 'ROUND_COUNTDOWN') flashAnnounce('3... 2... 1... VAI!', 3000);
  if (room.phase === 'ROUND_ACTIVE') el('canvas').textContent = 'Ronda ativa';
}

function updateBoard(players: PlayerSnap[]) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  el('board').innerHTML = '<strong>Classificacao</strong>' + sorted.map(p =>
    '<div class="row"><span><span style="color:' + p.color + '">*</span> ' + p.name + '</span><span>' + Math.round(p.score) + '</span></div>'
  ).join('');
}

let announceTimer: any = null;
function flashAnnounce(text: string, dur = 2000) {
  const div = el('announce');
  div.textContent = text;
  div.style.opacity = '1';
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { div.style.opacity = '0'; }, dur);
}

el('addBotBtn').onclick = () => {
  if (!currentRoom) return;
  const used = new Set(currentRoom.players.map(p => p.slot));
  for (let i = 0; i < 8; i++) {
    if (!used.has(i)) {
      const p = ['brutamontes', 'rato', 'calculista', 'kamikaze', 'trapalhao'];
      net.send({ t: 'ADD_BOT', slot: i, personality: p[Math.floor(Math.random() * 5)] });
      return;
    }
  }
};

el('startBtn').onclick = () => net.send({ t: 'START_ROUND' });
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}
console.log('Passo 8 criado.');