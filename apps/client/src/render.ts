// ============================================================
// JAVARDICE - Renderizador 3D Completo (Estudio + Tabuleiro + Minijogos)
// Inclui: tochas, banners, plateia, chapeus 3D, frigideira,
// particulas, shake de camara, raycast para rato e dado 3D.
// ============================================================

import * as THREE from 'three';
import type { PlayerSnap, ObjectSnap, ArenaSnap, BoardSnapshot } from '@javardice/protocol';

interface PlayerRig {
  group: THREE.Group;
  body: THREE.Mesh;
  panGroup: THREE.Group;
  hatGroup: THREE.Group;
  crownMesh: THREE.Mesh;
  stunGroup: THREE.Group;
  label: THREE.Sprite;
  emoteSprite: THREE.Sprite;
  emoteUntil: number;
  hatId: string;
  color: string;
  labelText: string;
  isBoss: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const TILE_COLORS: Record<string, number> = {
  normal: 0x3b3d54,
  coin: 0xf4b400,
  coin_loss: 0xd93025,
  minigame: 0x9b51e0,
  trap: 0xe65100,
  item: 0x00acc1,
  warp: 0x00e5ff,
  duel: 0xff1744,
  boss: 0x6a1b9a,
};

const QUAD_COLORS = [0xe6194B, 0xf5c518, 0x3b82f6, 0x22c55e];

export class Renderer {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  container: HTMLElement;

  mode: 'idle' | 'minigame' | 'board' = 'idle';

  // Studio decor
  torchLights: THREE.PointLight[] = [];
  torchFlames: THREE.Mesh[] = [];
  crowdMesh: THREE.InstancedMesh | null = null;
  crowdCount = 48;
  crowdCheer = 0;
  crowdData: { angle: number; radius: number; yBase: number; phase: number }[] = [];

  // Arena groups
  minigameGroup = new THREE.Group();
  boardGroup = new THREE.Group();
  arenaCircle: THREE.Mesh;
  safeRing: THREE.Mesh;
  arenaLine: THREE.Mesh;
  arenaRect: THREE.Mesh;
  quadMeshes: THREE.Mesh[] = [];

  // Board elements
  boardTiles: THREE.Mesh[] = [];
  boardStars: THREE.Mesh[] = [];
  boardDice: THREE.Mesh;
  boardPawns = new Map<string, { group: THREE.Group; curPos: THREE.Vector3; targetPos: THREE.Vector3 }>();
  lastBoardSize = 0;

  // Dynamic entities
  playerRigs = new Map<string, PlayerRig>();
  objectMeshes = new Map<string, THREE.Mesh>();
  particles: Particle[] = [];
  particleGeo = new THREE.SphereGeometry(0.16, 6, 6);

  // Raycast & camera feel
  raycaster = new THREE.Raycaster();
  groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  shakeAmount = 0;
  camTarget = new THREE.Vector3(0, 0, 0);
  camPosTarget = new THREE.Vector3(0, 19, 19);
  time = 0;
  currentArenaType: ArenaSnap['type'] = 'circle';

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d0b1a);
    this.scene.fog = new THREE.FogExp2(0x0d0b1a, 0.014);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 200);
    this.camera.position.set(0, 19, 19);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xffe7c2, 0x1b1530, 0.85);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff1dc, 1.15);
    dir.position.set(10, 22, 12);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 1024;
    dir.shadow.mapSize.height = 1024;
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 55;
    dir.shadow.camera.left = -22;
    dir.shadow.camera.right = 22;
    dir.shadow.camera.top = 22;
    dir.shadow.camera.bottom = -22;
    this.scene.add(dir);

    this.buildStudio();

    // Lava/void pit below arena
    const pit = new THREE.Mesh(
      new THREE.CircleGeometry(65, 48),
      new THREE.MeshBasicMaterial({ color: 0x180a1e })
    );
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = -3.8;
    this.scene.add(pit);

    // Minigame arena meshes
    this.arenaCircle = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.04, 0.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x2c2f45, roughness: 0.75, metalness: 0.15 })
    );
    this.arenaCircle.position.y = -0.3;
    this.arenaCircle.receiveShadow = true;
    this.minigameGroup.add(this.arenaCircle);

    this.safeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.02, 56),
      new THREE.MeshBasicMaterial({ color: 0xff2950, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.safeRing.rotation.x = -Math.PI / 2;
    this.safeRing.position.y = 0.04;
    this.minigameGroup.add(this.safeRing);

    this.arenaLine = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.5, 1),
      new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.85 })
    );
    this.arenaLine.position.y = -0.25;
    this.arenaLine.receiveShadow = true;
    this.arenaLine.visible = false;
    this.minigameGroup.add(this.arenaLine);

    this.arenaRect = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.5, 1),
      new THREE.MeshStandardMaterial({ color: 0x2a5c3f, roughness: 0.8 })
    );
    this.arenaRect.position.y = -0.25;
    this.arenaRect.receiveShadow = true;
    this.arenaRect.visible = false;
    this.minigameGroup.add(this.arenaRect);

    for (let i = 0; i < 4; i++) {
      const qm = new THREE.Mesh(
        new THREE.BoxGeometry(1, 0.6, 1),
        new THREE.MeshStandardMaterial({ color: QUAD_COLORS[i], roughness: 0.55 })
      );
      qm.receiveShadow = true;
      qm.visible = false;
      this.quadMeshes.push(qm);
      this.minigameGroup.add(qm);
    }

    this.scene.add(this.minigameGroup);

    // Board central dice
    this.boardDice = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 2.1, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.25, metalness: 0.1 })
    );
    this.boardDice.position.set(0, 2.8, 0);
    this.boardDice.castShadow = true;
    this.boardGroup.add(this.boardDice);

    // Central pedestal for board
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4.0, 1.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x2b243f, roughness: 0.6, metalness: 0.3 })
    );
    ped.position.set(0, -0.4, 0);
    ped.receiveShadow = true;
    this.boardGroup.add(ped);

    this.boardGroup.visible = false;
    this.scene.add(this.boardGroup);

    window.addEventListener('resize', () => this.onResize());
  }

  private buildStudio(): void {
    // 6 pilares + tochas + banners a volta do estudio
    const pillarGeo = new THREE.CylinderGeometry(0.9, 1.1, 14, 10);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x241e35, roughness: 0.9 });
    const bannerGeo = new THREE.PlaneGeometry(2.6, 5.2);
    const bannerColors = [0xe6194B, 0xf5c518, 0x911eb4, 0xe6194B, 0xf5c518, 0x4363d8];
    const flameGeo = new THREE.ConeGeometry(0.42, 1.1, 8);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa22 });

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const dist = 21;
      const px = Math.cos(a) * dist;
      const pz = Math.sin(a) * dist;

      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 3, pz);
      this.scene.add(pillar);

      const banner = new THREE.Mesh(
        bannerGeo,
        new THREE.MeshStandardMaterial({ color: bannerColors[i], side: THREE.DoubleSide, roughness: 0.8 })
      );
      banner.position.set(Math.cos(a) * (dist - 1.1), 4.5, Math.sin(a) * (dist - 1.1));
      banner.lookAt(0, 4.5, 0);
      this.scene.add(banner);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(px, 10.6, pz);
      this.scene.add(flame);
      this.torchFlames.push(flame);

      if (i % 2 === 0) {
        const light = new THREE.PointLight(0xff8c2b, 28, 36, 1.6);
        light.position.set(px, 10.6, pz);
        this.scene.add(light);
        this.torchLights.push(light);
      }
    }

    // Plateia (instanced spectators)
    const specGeo = new THREE.CapsuleGeometry(0.42, 0.7, 4, 8);
    const specMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    this.crowdMesh = new THREE.InstancedMesh(specGeo, specMat, this.crowdCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < this.crowdCount; i++) {
      const ring = i % 2;
      const angle = (i / this.crowdCount) * Math.PI * 2;
      const radius = 17.5 + ring * 2.2;
      const yBase = 0.2 + ring * 1.4;
      this.crowdData.push({ angle, radius, yBase, phase: Math.random() * Math.PI * 2 });
      dummy.position.set(Math.cos(angle) * radius, yBase, Math.sin(angle) * radius);
      dummy.lookAt(0, yBase, 0);
      dummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, dummy.matrix);
      color.setHSL(Math.random(), 0.65, 0.55);
      this.crowdMesh.setColorAt(i, color);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.crowdMesh);
  }

  onResize(): void {
    const cw = this.container.clientWidth || window.innerWidth;
    const ch = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = cw / ch;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(cw, ch);
  }

  setMode(mode: 'idle' | 'minigame' | 'board'): void {
    this.mode = mode;
    this.minigameGroup.visible = mode !== 'board';
    this.boardGroup.visible = mode === 'board';
    if (mode !== 'minigame') {
      for (const r of this.playerRigs.values()) r.group.visible = false;
      for (const m of this.objectMeshes.values()) m.visible = false;
    }
    if (mode === 'board') {
      this.camPosTarget.set(0, 21, 20);
      this.camTarget.set(0, 0.4, 0);
    }
  }

  screenToGround(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  addShake(amount: number): void {
    this.shakeAmount = Math.min(1.4, this.shakeAmount + amount);
  }

  cheer(): void {
    this.crowdCheer = 1.0;
  }

  burst(x: number, y: number, colorHex: string | number = 0xffcc00, count = 14, upForce = 6): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 180) break;
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, 0.8, y);
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 5.5;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: upForce * (0.5 + Math.random() * 0.8),
        vz: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
      });
    }
  }

  confettiBurst(count = 45): void {
    const cols = [0xe6194B, 0xf5c518, 0x3cb44b, 0x42d4f4, 0xf032e6, 0xffffff];
    for (let i = 0; i < count; i++) {
      const c = cols[i % cols.length];
      this.burst((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, c, 2, 10);
    }
  }

  showEmote(playerId: string, emoji: string): void {
    const rig = this.playerRigs.get(playerId);
    if (!rig) return;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(64, 60, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '64px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    (rig.emoteSprite.material as THREE.SpriteMaterial).map?.dispose();
    (rig.emoteSprite.material as THREE.SpriteMaterial).map = tex;
    (rig.emoteSprite.material as THREE.SpriteMaterial).needsUpdate = true;
    rig.emoteSprite.visible = true;
    rig.emoteUntil = this.time + 2.2;
  }

  private buildHat(hatId: string): THREE.Group {
    const g = new THREE.Group();
    const mat = (c: number, metal = 0.2) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: metal });

    switch (hatId) {
      case 'cone': {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.78, 12), mat(0xff6600));
        m.position.y = 0.35;
        g.add(m);
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.14, 12), mat(0xffffff));
        stripe.position.y = 0.22;
        g.add(stripe);
        break;
      }
      case 'crown': {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.4, 0.28, 12), mat(0xffd700, 0.75));
        base.position.y = 0.14;
        g.add(base);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const pt = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), mat(0xffd700, 0.75));
          pt.position.set(Math.cos(a) * 0.33, 0.36, Math.sin(a) * 0.33);
          g.add(pt);
        }
        break;
      }
      case 'jester': {
        const cols = [0xe6194B, 0xf5c518, 0x3b82f6];
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), mat(cols[i]));
          c.position.set(Math.cos(a) * 0.26, 0.28, Math.sin(a) * 0.26);
          c.rotation.z = -Math.cos(a) * 0.55;
          c.rotation.x = Math.sin(a) * 0.55;
          g.add(c);
          const bell = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), mat(0xffd700, 0.8));
          bell.position.set(Math.cos(a) * 0.44, 0.52, Math.sin(a) * 0.44);
          g.add(bell);
        }
        break;
      }
      case 'knight': {
        const helm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.58, 0.72), mat(0x9aa4b2, 0.8));
        helm.position.y = 0.14;
        g.add(helm);
        const plume = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.58), mat(0xe6194B));
        plume.position.y = 0.55;
        g.add(plume);
        break;
      }
      case 'wizard': {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 16), mat(0x3a1c71));
        brim.position.y = 0.04;
        g.add(brim);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 12), mat(0x5225a3));
        cone.position.y = 0.55;
        cone.rotation.z = 0.12;
        g.add(cone);
        break;
      }
      case 'chef': {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.24, 14), mat(0xffffff));
        band.position.y = 0.12;
        g.add(band);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), mat(0xffffff));
        puff.position.y = 0.42;
        puff.scale.set(1.05, 0.75, 1.05);
        g.add(puff);
        break;
      }
      case 'tophat': {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 16), mat(0x16161c));
        brim.position.y = 0.04;
        g.add(brim);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.75, 14), mat(0x1f1f29));
        top.position.y = 0.42;
        g.add(top);
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.12, 14), mat(0xe6194B));
        rib.position.y = 0.18;
        g.add(rib);
        break;
      }
    }
    return g;
  }

  private makeLabelTexture(text: string, color: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath();
    ctx.roundRect(12, 8, 232, 46, 20);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 14), 128, 32);
    return new THREE.CanvasTexture(canvas);
  }

  private createPlayerRig(p: PlayerSnap): PlayerRig {
    const group = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.5, 0.65, 8, 14),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color), roughness: 0.42, metalness: 0.1 })
    );
    body.position.y = 0.82;
    body.castShadow = true;
    group.add(body);

    // Visor / olhos (mostra claramente a direcao!)
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.2, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x111118, roughness: 0.2 })
    );
    visor.position.set(0.38, 1.05, 0);
    group.add(visor);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
    eyeL.position.set(0.52, 1.06, -0.14);
    const eyeR = eyeL.clone();
    eyeR.position.z = 0.14;
    group.add(eyeL, eyeR);

    // Frigideira!
    const panGroup = new THREE.Group();
    panGroup.position.set(0.18, 0.78, 0.55);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.08, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21 })
    );
    handle.position.set(0.3, 0, 0);
    const pan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.3, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0x333742, metalness: 0.85, roughness: 0.25 })
    );
    pan.position.set(0.75, 0, 0);
    panGroup.add(handle, pan);
    group.add(panGroup);

    // Hat group
    const hatGroup = this.buildHat(p.hat);
    hatGroup.position.y = 1.48;
    group.add(hatGroup);

    // Leader crown floating higher
    const crownMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd700 })
    );
    crownMesh.position.y = 2.65;
    crownMesh.visible = false;
    group.add(crownMesh);

    // Stun ring
    const stunGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13, 0),
        new THREE.MeshBasicMaterial({ color: 0xffff33 })
      );
      star.position.set(Math.cos(a) * 0.65, 1.9, Math.sin(a) * 0.65);
      stunGroup.add(star);
    }
    stunGroup.visible = false;
    group.add(stunGroup);

    // Name tag
    const labelText = p.name;
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.makeLabelTexture(labelText, p.color), transparent: true })
    );
    label.position.y = 2.28;
    label.scale.set(2.4, 0.6, 1);
    group.add(label);

    // Emote sprite
    const emoteSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
    emoteSprite.position.y = 3.1;
    emoteSprite.scale.set(1.4, 1.4, 1);
    emoteSprite.visible = false;
    group.add(emoteSprite);

    this.scene.add(group);
    return {
      group, body, panGroup, hatGroup, crownMesh, stunGroup,
      label, emoteSprite, emoteUntil: 0,
      hatId: p.hat, color: p.color, labelText, isBoss: p.isBoss,
    };
  }

  syncArena(a: ArenaSnap): void {
    this.currentArenaType = a.type;
    this.arenaCircle.visible = a.type === 'circle';
    this.safeRing.visible = a.type === 'circle';
    this.arenaLine.visible = a.type === 'line';
    this.arenaRect.visible = a.type === 'rect';
    this.quadMeshes.forEach(q => { q.visible = a.type === 'quadrants'; });

    if (a.type === 'circle') {
      const r = Math.max(1, a.radius);
      this.arenaCircle.scale.set(r, 1, r);
      this.safeRing.scale.set(Math.max(0.5, a.safeRadius), Math.max(0.5, a.safeRadius), 1);
      const d = Math.max(16, r * 1.55);
      this.camPosTarget.set(0, d, d * 0.95);
      this.camTarget.set(0, 0, 0);
    } else if (a.type === 'line') {
      const hw = a.halfWidth || 1.8;
      this.arenaLine.scale.set(Math.max(8, a.radius * 2), 1, hw * 2);
      this.camPosTarget.set(0, 15, 16);
      this.camTarget.set(0, 0, 0);
    } else if (a.type === 'rect') {
      const w = a.w || 16;
      const h = a.h || 10;
      this.arenaRect.scale.set(w, 1, h);
      const d = Math.max(17, Math.max(w, h) * 0.95);
      this.camPosTarget.set(0, d * 0.85, d * 0.88);
      this.camTarget.set(0, 0, 0);
    } else if (a.type === 'quadrants') {
      const w = a.w || 14;
      const h = a.h || 14;
      const hw = w / 2 - 0.12;
      const hh = h / 2 - 0.12;
      for (let i = 0; i < 4; i++) {
        const qx = i % 2 === 0 ? -w / 4 : w / 4;
        const qz = i < 2 ? -h / 4 : h / 4;
        const safe = i === a.safeQuadrant;
        const qm = this.quadMeshes[i];
        qm.scale.set(hw, 1, hh);
        qm.position.set(qx, safe ? -0.2 : a.quizWarn ? -0.35 : -2.6, qz);
        const mat = qm.material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(safe ? 0x224422 : !a.quizWarn ? 0x220000 : 0x000000);
        mat.emissiveIntensity = safe ? (0.45 + Math.sin(this.time * 9) * 0.25) : 0.2;
      }
      this.camPosTarget.set(0, 18, 16);
      this.camTarget.set(0, 0, 0);
    }
  }

  syncPlayers(players: PlayerSnap[]): void {
    const seen = new Set<string>();
    let leaderId = '';
    let bestScore = -1;
    for (const p of players) {
      if (p.score > bestScore) { bestScore = p.score; leaderId = p.id; }
    }

    for (const p of players) {
      seen.add(p.id);
      let rig = this.playerRigs.get(p.id);
      if (!rig) {
        rig = this.createPlayerRig(p);
        this.playerRigs.set(p.id, rig);
      }

      if (rig.hatId !== p.hat) {
        rig.group.remove(rig.hatGroup);
        rig.hatGroup = this.buildHat(p.hat);
        rig.hatGroup.position.y = 1.48;
        rig.group.add(rig.hatGroup);
        rig.hatId = p.hat;
      }

      if (rig.color !== p.color) {
        (rig.body.material as THREE.MeshStandardMaterial).color.set(p.color);
        rig.color = p.color;
        (rig.label.material as THREE.SpriteMaterial).map?.dispose();
        (rig.label.material as THREE.SpriteMaterial).map = this.makeLabelTexture(p.name, p.color);
      }

      if (rig.labelText !== p.name) {
        rig.labelText = p.name;
        (rig.label.material as THREE.SpriteMaterial).map?.dispose();
        (rig.label.material as THREE.SpriteMaterial).map = this.makeLabelTexture(p.name, p.color);
      }

      const scale = p.isBoss ? 1.52 : 1.0;
      rig.group.scale.setScalar(scale);
      rig.group.position.set(p.x, p.jumpH, p.y);
      rig.group.rotation.y = -p.facing;
      rig.group.visible = p.alive;

      // Frigideira swing animation!
      rig.panGroup.rotation.y = p.shoveActive ? 1.35 : 0;
      rig.panGroup.position.x = p.shoveActive ? 0.55 : 0.18;

      rig.crownMesh.visible = p.alive && p.id === leaderId && bestScore > 0;
      rig.crownMesh.rotation.y = this.time * 3.2;

      rig.stunGroup.visible = p.stun > 0;
      rig.stunGroup.rotation.y = this.time * 7;

      if (rig.emoteSprite.visible && this.time > rig.emoteUntil) {
        rig.emoteSprite.visible = false;
      }
    }

    for (const [id, rig] of this.playerRigs) {
      if (!seen.has(id)) {
        this.scene.remove(rig.group);
        this.playerRigs.delete(id);
      }
    }
  }

  syncObjects(objects: ObjectSnap[]): void {
    const seen = new Set<string>();
    for (const o of objects) {
      seen.add(o.id);
      let m = this.objectMeshes.get(o.id);
      if (!m) {
        let geo: THREE.BufferGeometry;
        let color = 0xaaaaaa;
        let emissive = 0x000000;

        if (o.kind === 'coin') {
          geo = new THREE.CylinderGeometry(o.r * 0.65, o.r * 0.65, 0.18, 14);
          color = o.data?.special ? 0x00ffee : 0xffcc00;
          emissive = o.data?.special ? 0x006666 : 0x553300;
        } else if (o.kind === 'carry') {
          if (o.data?.bomb) {
            geo = new THREE.SphereGeometry(0.68, 16, 16);
            color = 0x1a1a22;
            emissive = 0x990000;
          } else if (o.data?.ball) {
            geo = new THREE.SphereGeometry(0.78, 16, 16);
            color = 0xf8f8ff;
            emissive = 0x222222;
          } else {
            geo = new THREE.OctahedronGeometry(0.65, 0);
            color = 0xffd700;
            emissive = 0x664400;
          }
        } else if (o.kind === 'warning') {
          geo = new THREE.RingGeometry(0.2, o.r || 1.9, 24);
          color = 0xff2244;
          emissive = 0xff0022;
        } else if (o.kind === 'hazard') {
          geo = new THREE.SphereGeometry(o.r || 0.85, 14, 14);
          color = 0xff3300;
          emissive = 0x660000;
        } else if (o.kind === 'trap') {
          geo = new THREE.ConeGeometry(0.55, 0.75, 8);
          color = 0xffe600;
          emissive = 0x332200;
        } else if (o.kind === 'goal') {
          geo = new THREE.BoxGeometry(o.data?.w || 1, 1.8, o.data?.h || 5);
          color = o.data?.team === 0 ? 0x3b82f6 : o.data?.team === 1 ? 0xe6194B : 0x22c55e;
          emissive = color;
        } else {
          geo = new THREE.BoxGeometry(1, 1, 1);
        }

        const mat = new THREE.MeshStandardMaterial({
          color,
          emissive,
          emissiveIntensity: o.kind === 'warning' ? 0.9 : 0.45,
          transparent: o.kind === 'goal' || o.kind === 'warning',
          opacity: o.kind === 'goal' ? 0.35 : o.kind === 'warning' ? 0.78 : 1,
          side: o.kind === 'warning' ? THREE.DoubleSide : THREE.FrontSide,
        });
        m = new THREE.Mesh(geo, mat);
        if (o.kind === 'warning') m.rotation.x = -Math.PI / 2;
        if (o.kind === 'coin') m.rotation.x = Math.PI / 2;
        m.castShadow = o.kind !== 'warning' && o.kind !== 'goal';
        this.scene.add(m);
        this.objectMeshes.set(o.id, m);
      }

      if (o.kind === 'coin') {
        m.position.set(o.x, 0.65 + Math.sin(this.time * 4 + o.x) * 0.15, o.y);
        m.rotation.z = this.time * 3;
      } else if (o.kind === 'warning') {
        m.position.set(o.x, 0.08, o.y);
        const pulse = 0.85 + Math.sin(this.time * 18) * 0.15;
        m.scale.setScalar(pulse);
      } else if (o.kind === 'goal') {
        m.position.set(o.x, 0.9, o.y);
      } else if (o.kind === 'carry' && o.data?.bomb) {
        m.position.set(o.x, 1.15, o.y);
        const urgent = (o.data.timer ?? 10) < 3.5;
        const p = urgent ? 1 + Math.sin(this.time * 24) * 0.25 : 1 + Math.sin(this.time * 6) * 0.08;
        m.scale.setScalar(p);
      } else {
        m.position.set(o.x, o.kind === 'carry' ? 1.1 : 0.7, o.y);
        if (o.kind === 'carry' && !o.data?.ball) m.rotation.y = this.time * 3;
      }
      m.visible = o.alive;
    }

    for (const [id, m] of this.objectMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        this.objectMeshes.delete(id);
      }
    }
  }

  private getTilePos(index: number, size: number): THREE.Vector3 {
    const a = (index / size) * Math.PI * 2 - Math.PI / 2;
    const r = 10.6;
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  }

  syncBoard(board: BoardSnapshot, players: PlayerSnap[], phase: string): void {
    // Rebuild tiles if needed
    if (this.lastBoardSize !== board.size) {
      this.boardTiles.forEach(t => this.boardGroup.remove(t));
      this.boardStars.forEach(s => this.boardGroup.remove(s));
      this.boardTiles = [];
      this.boardStars = [];
      this.lastBoardSize = board.size;

      const tileGeo = new THREE.CylinderGeometry(1.18, 1.32, 0.5, 20);
      const starGeo = new THREE.OctahedronGeometry(0.65, 0);
      const starMat = new THREE.MeshStandardMaterial({
        color: 0xffd700, emissive: 0xaa6600, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.15,
      });

      for (let i = 0; i < board.size; i++) {
        const pos = this.getTilePos(i, board.size);
        const tile = board.tiles[i];
        const mesh = new THREE.Mesh(
          tileGeo,
          new THREE.MeshStandardMaterial({ color: TILE_COLORS[tile.type] ?? 0x3b3d54, roughness: 0.45 })
        );
        mesh.position.set(pos.x, 0, pos.z);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.boardGroup.add(mesh);
        this.boardTiles.push(mesh);

        const star = new THREE.Mesh(starGeo, starMat);
        star.position.set(pos.x, 2.2, pos.z);
        star.visible = tile.isStar;
        this.boardGroup.add(star);
        this.boardStars.push(star);
      }
    }

    // Update star visibility
    for (let i = 0; i < board.size; i++) {
      const tile = board.tiles[i];
      if (this.boardTiles[i]) {
        const mat = this.boardTiles[i].material as THREE.MeshStandardMaterial;
        mat.color.setHex(TILE_COLORS[tile.type] ?? 0x3b3d54);
        mat.emissive.setHex(tile.isStar ? 0x553300 : 0x000000);
        mat.emissiveIntensity = tile.isStar ? 0.5 : 0;
      }
      if (this.boardStars[i]) {
        this.boardStars[i].visible = tile.isStar;
      }
    }

    // Update board dice
    if (phase === 'BOARD_ANIM') {
      this.boardDice.rotation.x += 0.35;
      this.boardDice.rotation.y += 0.42;
      this.boardDice.position.y = 4.2 + Math.sin(this.time * 14) * 0.6;
    } else {
      this.boardDice.position.y = 2.8 + Math.sin(this.time * 2.5) * 0.25;
    }

    // Count players per tile for clean offsets
    const tileBuckets = new Map<number, string[]>();
    for (const p of players) {
      const idx = board.positions[p.id] ?? 0;
      const arr = tileBuckets.get(idx) || [];
      arr.push(p.id);
      tileBuckets.set(idx, arr);
    }

    const seen = new Set<string>();
    const activeId = board.turnOrder[board.currentTurnIdx];

    for (const p of players) {
      seen.add(p.id);
      let pawn = this.boardPawns.get(p.id);
      if (!pawn) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.38, 0.5, 6, 12),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color), roughness: 0.38 })
        );
        body.position.y = 0.65;
        body.castShadow = true;
        g.add(body);
        const hat = this.buildHat(p.hat);
        hat.scale.setScalar(0.75);
        hat.position.y = 1.2;
        g.add(hat);
        const tag = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: this.makeLabelTexture(p.name, p.color), transparent: true })
        );
        tag.position.y = 2.05;
        tag.scale.set(2.0, 0.5, 1);
        g.add(tag);
        const startPos = this.getTilePos(board.positions[p.id] ?? 0, board.size);
        g.position.copy(startPos).setY(0.25);
        this.boardGroup.add(g);
        pawn = { group: g, curPos: g.position.clone(), targetPos: g.position.clone() };
        this.boardPawns.set(p.id, pawn);
      }

      const tileIdx = board.positions[p.id] ?? 0;
      const bucket = tileBuckets.get(tileIdx) || [p.id];
      const rank = bucket.indexOf(p.id);
      const base = this.getTilePos(tileIdx, board.size);
      const offA = (rank / Math.max(1, bucket.length)) * Math.PI * 2;
      const offR = bucket.length > 1 ? 0.55 : 0;
      pawn.targetPos.set(base.x + Math.cos(offA) * offR, 0.25, base.z + Math.sin(offA) * offR);
      const isTurn = p.id === activeId;
      pawn.group.scale.setScalar(isTurn ? 1.22 : 1.0);
    }

    for (const [id, pawn] of this.boardPawns) {
      if (!seen.has(id)) {
        this.boardGroup.remove(pawn.group);
        this.boardPawns.delete(id);
      }
    }
  }

  render(): void {
    const dt = 0.016;
    this.time += dt;

    // Flicker torches
    for (let i = 0; i < this.torchLights.length; i++) {
      this.torchLights[i].intensity = 25 + Math.sin(this.time * 9 + i * 2) * 5;
    }
    for (let i = 0; i < this.torchFlames.length; i++) {
      const s = 0.9 + Math.sin(this.time * 12 + i) * 0.16;
      this.torchFlames[i].scale.set(s, s * 1.15, s);
    }

    // Animate cheering crowd
    if (this.crowdMesh) {
      const dummy = new THREE.Object3D();
      this.crowdCheer = Math.max(0, this.crowdCheer - dt * 1.2);
      for (let i = 0; i < this.crowdCount; i++) {
        const d = this.crowdData[i];
        const hop = Math.abs(Math.sin(this.time * (2.5 + this.crowdCheer * 8) + d.phase)) * (0.18 + this.crowdCheer * 0.9);
        dummy.position.set(Math.cos(d.angle) * d.radius, d.yBase + hop, Math.sin(d.angle) * d.radius);
        dummy.lookAt(0, d.yBase, 0);
        dummy.updateMatrix();
        this.crowdMesh.setMatrixAt(i, dummy.matrix);
      }
      this.crowdMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate board stars & pawns
    if (this.mode === 'board') {
      for (let i = 0; i < this.boardStars.length; i++) {
        const s = this.boardStars[i];
        if (s.visible) {
          s.rotation.y = this.time * 2.4;
          s.position.y = 2.15 + Math.sin(this.time * 3.5 + i) * 0.25;
        }
      }
      if (this.boardDice) this.boardDice.rotation.y += dt * 0.7;
      for (const pawn of this.boardPawns.values()) {
        pawn.curPos.lerp(pawn.targetPos, 0.14);
        pawn.group.position.copy(pawn.curPos);
        const dist = pawn.curPos.distanceTo(pawn.targetPos);
        if (dist > 0.15) {
          pawn.group.position.y += Math.min(2.2, dist * 0.35);
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 16 * dt;
      p.mesh.scale.setScalar(Math.max(0.05, p.life / p.maxLife));
    }

    // Smooth camera orbit (idle) or follow (minigame/board)
    if (this.mode === 'idle') {
      const a = this.time * 0.18;
      this.camera.position.set(Math.sin(a) * 20, 12.5, Math.cos(a) * 20);
      this.camera.lookAt(0, 1, 0);
    } else {
      this.camera.position.lerp(this.camPosTarget, 0.08);
      if (this.shakeAmount > 0.01) {
        this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
        this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount;
        this.shakeAmount *= 0.84;
      }
      this.camera.lookAt(this.camTarget);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
