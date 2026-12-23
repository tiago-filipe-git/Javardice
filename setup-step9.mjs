import fs from 'fs';
import path from 'path';

const files = {
  'apps/client/src/render.ts': `import * as THREE from 'three';
import { PlayerSnap, ObjectSnap, ArenaSnap } from '@javardice/protocol';

export class Renderer {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  playerMeshes = new Map<string, THREE.Mesh>();
  objectMeshes = new Map<string, THREE.Mesh>();
  arenaDisk: THREE.Mesh | null = null;
  safeRing: THREE.Mesh | null = null;
  container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a12);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 200);
    this.camera.position.set(0, 18, 18);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    this.scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(8, 15, 6);
    this.scene.add(dir);

    // Base do chão
    const baseGeo = new THREE.CylinderGeometry(1, 1, 0.2, 48);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x22222e });
    this.arenaDisk = new THREE.Mesh(baseGeo, baseMat);
    this.arenaDisk.position.y = -0.15;
    this.scene.add(this.arenaDisk);

    // Anel da zona segura (aviso de queda)
    const ringGeo = new THREE.RingGeometry(0.96, 1.0, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2244,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.safeRing = new THREE.Mesh(ringGeo, ringMat);
    this.safeRing.rotation.x = -Math.PI / 2;
    this.safeRing.position.y = 0.05;
    this.scene.add(this.safeRing);

    window.addEventListener('resize', () => {
      const cw = this.container.clientWidth || window.innerWidth;
      const ch = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(cw, ch);
    });
  }

  syncArena(a: ArenaSnap) {
    if (this.arenaDisk) {
      const r = a.type === 'line' ? 14 : a.type === 'rect' ? 16 : Math.max(1, a.radius);
      this.arenaDisk.scale.set(r, 1, r);
    }
    if (this.safeRing) {
      if (a.type === 'circle' && a.safeRadius > 0) {
        this.safeRing.visible = true;
        this.safeRing.scale.set(a.safeRadius, a.safeRadius, 1);
      } else if (a.type === 'line' && a.safeRadius > 0) {
        this.safeRing.visible = true;
        this.safeRing.scale.set(a.safeRadius, 6, 1);
      } else {
        this.safeRing.visible = false;
      }
    }
  }

  syncPlayers(players: PlayerSnap[]) {
    const seen = new Set<string>();

    for (const p of players) {
      seen.add(p.id);
      let m = this.playerMeshes.get(p.id);

      if (!m) {
        const geo = new THREE.CylinderGeometry(0.55, 0.55, 1.3, 16);
        const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color) });
        m = new THREE.Mesh(geo, mat);
        this.scene.add(m);
        this.playerMeshes.set(p.id, m);
      }

      m.position.set(p.x, 0.65, p.y);
      (m.material as THREE.MeshStandardMaterial).color.set(p.color);
      m.visible = p.alive;
      // rodar ligeiramente para mostrar facing
      m.rotation.y = -p.facing;
    }

    for (const [id, m] of this.playerMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(m);
        (m.geometry as any)?.dispose?.();
        (m.material as any)?.dispose?.();
        this.playerMeshes.delete(id);
      }
    }
  }

  syncObjects(objects: ObjectSnap[]) {
    const seen = new Set<string>();

    for (const o of objects) {
      seen.add(o.id);
      let m = this.objectMeshes.get(o.id);

      if (!m) {
        let geo: THREE.BufferGeometry;
        let color = 0x888888;

        if (o.kind === 'coin') {
          geo = new THREE.SphereGeometry(0.5, 10, 10);
          color = 0xffcc00;
        } else if (o.kind === 'carry') {
          geo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
          color = 0xffd700;
        } else if (o.kind === 'warning') {
          geo = new THREE.RingGeometry(0.5, 1.9, 24);
          color = 0xff3333;
        } else if (o.kind === 'hazard') {
          geo = new THREE.SphereGeometry(0.85, 12, 12);
          color = 0xff1111;
        } else if (o.kind === 'trap') {
          geo = new THREE.ConeGeometry(0.5, 0.8, 8);
          color = 0xffaa00;
        } else {
          geo = new THREE.BoxGeometry(1, 1, 1);
        }

        const mat = new THREE.MeshStandardMaterial({
          color,
          emissive: o.kind === 'warning' ? 0x550000 : 0x000000,
        });

        m = new THREE.Mesh(geo, mat);
        if (o.kind === 'warning') {
          m.rotation.x = -Math.PI / 2;
        }
        this.scene.add(m);
        this.objectMeshes.set(o.id, m);
      }

      const y = o.kind === 'warning' ? 0.06 : 0.6;
      m.position.set(o.x, y, o.y);
      m.visible = o.alive;
    }

    for (const [id, m] of this.objectMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(m);
        (m.geometry as any)?.dispose?.();
        (m.material as any)?.dispose?.();
        this.objectMeshes.delete(id);
      }
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
`,

  'apps/client/src/main.ts': `import { Net } from './net.js';
import { Renderer } from './render.js';
import QRCode from 'qrcode';
import { S2C, RoomSnapshot, PlayerSnap } from '@javardice/protocol';

const net = new Net();
const canvasBox = document.getElementById('canvas')!;
canvasBox.innerHTML = '';
const renderer = new Renderer(canvasBox);

let currentRoom: RoomSnapshot | null = null;
let localSlot = 0;
const keys = new Set<string>();
let prevVec = { dx: 0, dy: 0 };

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
  if (msg.t === 'PAD_PAIRED') {
    localSlot = msg.slot;
    net.slot = msg.slot;
    net.token = msg.sessionToken;
  }

  if (msg.t === 'ERROR_NOTICE') {
    flashAnnounce('Erro: ' + msg.msg, 2500);
  }

  if (msg.t === 'ROOM_STATE') {
    currentRoom = msg.state;
    net.roomCode = msg.code;
    updateUI(msg.state);
  }

  if (msg.t === 'SNAPSHOT') {
    renderer.syncArena(msg.arena);
    renderer.syncPlayers(msg.players as any);
    renderer.syncObjects(msg.objects as any);

    const me = msg.players.find(p => p.slot === localSlot);
    el('hud-left').textContent = me
      ? me.name + ' | ' + Math.round(me.score) + ' pts | ' + (me.alive ? 'Vivo' : 'KO')
      : '-';
    el('hud-right').textContent =
      'Ronda ' + (currentRoom?.round || 0) + '/' + (currentRoom?.totalRounds || 0) +
      ' | ' + Math.round((msg.elapsedMs || 0) / 1000) + 's';
    updateBoard(msg.players as any);
  }

  if (msg.t === 'EVENT_BATCH') {
    for (const ev of msg.events) {
      if (ev.type === 'announce' && ev.text) flashAnnounce(ev.text);
    }
  }

  if (msg.t === 'ROUND_RESULTS') {
    const top = msg.results.placements[0];
    flashAnnounce('Vencedor: ' + top.name, 3000);
  }

  if (msg.t === 'PODIUM') {
    flashAnnounce('Rei da Javardice: ' + msg.podium.king.name, 8000);
  }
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
      if (p) {
        s.textContent = p.name.slice(0, 3);
        s.style.background = p.color;
        s.title = p.name;
      }
      slots.appendChild(s);
    }

    const padUrl = location.origin + '/pad.html?room=' + room.code;
    el('padUrl').textContent = padUrl;

    QRCode.toDataURL(padUrl).then(url => {
      const img = new Image();
      img.src = url;
      img.style.width = '140px';
      img.style.height = '140px';
      el('qrBox').innerHTML = '';
      el('qrBox').appendChild(img);
    });
    return;
  }

  el('lobby').classList.add('hidden');
  el('panel').classList.add('hidden');
  el('board').classList.remove('hidden');

  if (room.phase === 'ROUND_BRIEFING') {
    flashAnnounce('Briefing: ' + (room.minigameId || ''), 2500);
  }
  if (room.phase === 'ROUND_COUNTDOWN') {
    flashAnnounce('3... 2... 1... VAI!', 3000);
  }
}

function updateBoard(players: PlayerSnap[]) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const board = el('board');
  board.innerHTML = '<strong>Classificacao</strong>' + sorted.map(p =>
    '<div class="row"><span><span style="color:' + p.color + '">●</span> ' +
    p.name + '</span><span>' + Math.round(p.score) + '</span></div>'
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
      const personalities = ['brutamontes', 'rato', 'calculista', 'kamikaze', 'trapalhao'];
      net.send({
        t: 'ADD_BOT',
        slot: i,
        personality: personalities[Math.floor(Math.random() * personalities.length)],
      });
      return;
    }
  }
};

el('startBtn').onclick = () => {
  net.send({ t: 'START_ROUND' });
};

// --- Controlos de teclado ---
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);

  if (k === 'j') sendInput(0, 0, true, false, false);
  if (k === 'k') sendInput(0, 0, false, true, false);
  if (k === 'l') sendInput(0, 0, false, false, true);
  if (k === 'b') net.send({ t: 'TRIGGER_SABOTAGE', sabotageId: 'sab_banana' });
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

function sendInput(dx: number, dy: number, shove: boolean, dash: boolean, jump: boolean) {
  net.send({ t: 'INPUT_FRAME', dx, dy, shove, dash, jump });
}

setInterval(() => {
  let dx = 0;
  let dy = 0;

  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;

  if (dx !== 0 || dy !== 0 || prevVec.dx !== 0 || prevVec.dy !== 0) {
    sendInput(dx, dy, false, false, false);
    prevVec = { dx, dy };
  }
}, 50);

function loop() {
  renderer.render();
  requestAnimationFrame(loop);
}
loop();
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.resolve(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('OK', rel);
}

console.log('\\nPasso 9: render 3D + input criados.');