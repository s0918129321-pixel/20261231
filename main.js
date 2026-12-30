// ==================== 螢幕端錯誤捕捉（避免黑屏卻不知道哪行掛掉） ====================
function showErrorOverlay(title, detail) {
  let el = document.getElementById('runtime-error-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'runtime-error-overlay';
    el.style.cssText = [
      'position:fixed',
      'top:14px',
      'right:14px',
      'max-width:460px',
      'z-index:9999',
      'background:rgba(127,29,29,0.95)',
      'color:#fff',
      'border:1px solid #fca5a5',
      'border-radius:12px',
      'padding:14px 16px',
      'font-family:ui-monospace,SFMono-Regular,Menlo,monospace',
      'font-size:12px',
      'line-height:1.5',
      'white-space:pre-wrap',
      'box-shadow:0 12px 30px rgba(0,0,0,0.5)'
    ].join(';');
    document.body.appendChild(el);
  }
  el.textContent = `【${title}】\n${detail}`;
}

window.addEventListener('error', (e) => {
  showErrorOverlay('執行錯誤', `${e.message}\n檔案：${e.filename || '未知'} (第 ${e.lineno || '?'} 行)`);
});

window.addEventListener('unhandledrejection', (e) => {
  showErrorOverlay('非同步載入失敗', String(e.reason));
});

import * as THREE from './lib/three.module.js';

// ==================== 基本場景與世界設定 ====================
const WORLD_HALF = 58;
const sceneContainer = document.getElementById('scene-container');
const gameContainer = document.getElementById('game-container');
const promptBanner = document.getElementById('prompt-banner');
const resultBanner = document.getElementById('result-banner');
const hudStatus = document.getElementById('hud-status');
const exitGameBtn = document.getElementById('exit-game-btn');

if (!sceneContainer) {
  showErrorOverlay('DOM 缺失', '找不到 #scene-container');
  throw new Error('Missing #scene-container');
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2d3e);
scene.fog = new THREE.FogExp2(0x1b2d3e, 0.006);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 300);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
sceneContainer.appendChild(renderer.domElement);

// ==================== 光源配置 ====================
const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.25);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.6);
dirLight.position.set(45, 70, 35);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
const shadowBound = 75;
dirLight.shadow.camera.left = -shadowBound;
dirLight.shadow.camera.right = shadowBound;
dirLight.shadow.camera.top = shadowBound;
dirLight.shadow.camera.bottom = -shadowBound;
scene.add(dirLight);

// ==================== 材質與紋理輔助函式 ====================
function makeSignTexture(text, subText = '', bgColor = '#0f172a', borderColor = '#22d3ee', textColor = '#ecfeff') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 54px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, subText ? 58 : 84);

  if (subText) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 28px "Noto Sans TC", sans-serif';
    ctx.fillText(subText, canvas.width / 2, 118);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ==================== 地面與十字道路 ====================
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(WORLD_HALF * 2 + 12, WORLD_HALF * 2 + 12),
  new THREE.MeshStandardMaterial({ color: 0x3b6e52, roughness: 0.9 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const roadMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(14, WORLD_HALF * 2), roadMat);
roadNS.rotation.x = -Math.PI / 2;
roadNS.position.y = 0.04;
roadNS.receiveShadow = true;
scene.add(roadNS);

const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_HALF * 2, 14), roadMat);
roadEW.rotation.x = -Math.PI / 2;
roadEW.position.y = 0.05;
roadEW.receiveShadow = true;
scene.add(roadEW);

const ringRoad = new THREE.Mesh(new THREE.RingGeometry(28, 35, 48), roadMat);
ringRoad.rotation.x = -Math.PI / 2;
ringRoad.position.y = 0.03;
scene.add(ringRoad);

// ==================== 建築物、門軸與碰撞箱管理 ====================
const colliders = [];
const buildingDoors = []; // 每棟建築都可開門與進入專屬英文小遊戲
const clearedRooms = new Set();

function addCollider(x, z, w, depth) {
  colliders.push({
    minX: x - w / 2,
    maxX: x + w / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2,
  });
}

const fenceMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
for (let i = 0; i < 4; i++) {
  const isZ = i < 2;
  const sign = i % 2 === 0 ? 1 : -1;
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(isZ ? WORLD_HALF * 2 + 4 : 1.5, 3.2, isZ ? 1.5 : WORLD_HALF * 2 + 4),
    fenceMat
  );
  wall.position.set(isZ ? 0 : sign * (WORLD_HALF + 1.5), 1.6, isZ ? sign * (WORLD_HALF + 1.5) : 0);
  scene.add(wall);
}

// 建立一般建築（含正面門框、可轉開的門軸 pivot 與把手）
function createBuilding({ id, name, sub, topic, x, z, w, h, depth, wallColor, roofColor, signBg, signBorder, rotY = 0 }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, depth),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.75 })
  );
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, depth) * 0.76, h * 0.48, 4),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.82 })
  );
  roof.position.y = h + h * 0.24;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(w * 0.85, 11), 3.1),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(name, sub, signBg, signBorder) })
  );
  sign.position.set(0, h * 0.78, depth / 2 + 0.08);
  group.add(sign);

  // 門框
  const doorW = 2.6;
  const doorH = 3.9;
  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.25, doorH, 0.35), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
  frameLeft.position.set(-doorW / 2, doorH / 2, depth / 2 + 0.12);
  group.add(frameLeft);

  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.25, doorH, 0.35), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
  frameRight.position.set(doorW / 2, doorH / 2, depth / 2 + 0.12);
  group.add(frameRight);

  // 可旋轉門軸
  const pivot = new THREE.Group();
  pivot.position.set(-doorW / 2 + 0.12, 0, depth / 2 + 0.15);
  group.add(pivot);

  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(doorW - 0.24, doorH - 0.15, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.65 })
  );
  panel.position.set((doorW - 0.24) / 2, (doorH - 0.15) / 2, 0);
  pivot.add(panel);

  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.3 })
  );
  knob.position.set(doorW - 0.65, 1.85, 0.2);
  pivot.add(knob);

  scene.add(group);

  // 碰撞盒略縮，方便走到門前互動
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  addCollider(x, z, (w * cos + depth * sin) * 0.92, (w * sin + depth * cos) * 0.92);

  // 計算門前世界座標（支援 rotY）
  const localFront = new THREE.Vector3(0, 0, depth / 2 + 2.2);
  localFront.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const doorPos = new THREE.Vector3(x + localFront.x, 0, z + localFront.z);

  buildingDoors.push({
    id,
    name,
    topic,
    pos: doorPos,
    pivot,
    open: false,
    angle: 0,
    maxOpenAngle: -Math.PI * 0.55
  });
}

// 5 棟街區建築（每棟都有獨立英文主題）
createBuilding({
  id: 'archive', name: '鐘樓檔案館', sub: 'COLORS & SHAPES', topic: 'colors',
  x: -24, z: -22, w: 13, h: 12, depth: 12,
  wallColor: 0x64748b, roofColor: 0x334155, signBg: '#111827', signBorder: '#94a3b8'
});
createBuilding({
  id: 'alchemy', name: '煉金藥草屋', sub: 'FRUITS & FOOD', topic: 'food',
  x: 24, z: -22, w: 12, h: 8.5, depth: 11,
  wallColor: 0x4d7c6f, roofColor: 0x166534, signBg: '#052e16', signBorder: '#4ade80'
});
createBuilding({
  id: 'watchtower', name: '燈塔守望室', sub: 'NUMBERS & TIME', topic: 'numbers',
  x: -28, z: 24, w: 11, h: 14, depth: 11,
  wallColor: 0x94a3b8, roofColor: 0xb91c1c, signBg: '#1e293b', signBorder: '#fbbf24'
});
createBuilding({
  id: 'relics', name: '古董密碼鋪', sub: 'ANIMALS', topic: 'animals',
  x: 28, z: 24, w: 13, h: 8, depth: 12,
  wallColor: 0x9a6b43, roofColor: 0x78350f, signBg: '#271a10', signBorder: '#f59e0b'
});
createBuilding({
  id: 'astrology', name: '星象占卜亭', sub: 'WEATHER & SKY', topic: 'weather',
  x: -44, z: 0, w: 10, h: 7.5, depth: 10,
  wallColor: 0x6366f1, roofColor: 0x312e81, signBg: '#0f172a', signBorder: '#a78bfa'
});

// ==================== 主角建築：霧影密室館（第 6 棟，含可旋轉大門） ====================
const escapeHallPos = new THREE.Vector3(0, 0, -25);
const hallGroup = new THREE.Group();
hallGroup.position.copy(escapeHallPos);
scene.add(hallGroup);

const hallW = 18, hallH = 10.5, hallD = 14;
const hallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });

const leftWall = new THREE.Mesh(new THREE.BoxGeometry(6.9, hallH, hallD), hallMat);
leftWall.position.set(-5.55, hallH / 2, 0);
leftWall.castShadow = true;
hallGroup.add(leftWall);

const rightWall = new THREE.Mesh(new THREE.BoxGeometry(6.9, hallH, hallD), hallMat);
rightWall.position.set(5.55, hallH / 2, 0);
rightWall.castShadow = true;
hallGroup.add(rightWall);

const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, 1.4), hallMat);
backWall.position.set(0, hallH / 2, -hallD / 2 + 0.7);
hallGroup.add(backWall);

const lintelWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, hallH - 5.2, 1.4), hallMat);
lintelWall.position.set(0, 5.2 + (hallH - 5.2) / 2, hallD / 2 - 0.7);
hallGroup.add(lintelWall);

const hallRoof = new THREE.Mesh(
  new THREE.ConeGeometry(13.5, 5.5, 4),
  new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.65 })
);
hallRoof.position.y = hallH + 2.75;
hallRoof.rotation.y = Math.PI / 4;
hallGroup.add(hallRoof);

const hallSign = new THREE.Mesh(
  new THREE.PlaneGeometry(13.5, 3.4),
  new THREE.MeshBasicMaterial({ map: makeSignTexture('霧影密室館', 'DAILY ENGLISH', '#042f2e', '#2dd4bf', '#99f6e4') })
);
hallSign.position.set(0, 8.9, hallD / 2 + 0.15);
hallGroup.add(hallSign);

const doorPivot = new THREE.Group();
doorPivot.position.set(-2.0, 0, hallD / 2 - 0.5);
hallGroup.add(doorPivot);

const doorWidth = 4.0;
const doorHeight = 5.1;
const doorMesh = new THREE.Mesh(
  new THREE.BoxGeometry(doorWidth, doorHeight, 0.35),
  new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.2, roughness: 0.6 })
);
doorMesh.position.set(doorWidth / 2, doorHeight / 2, 0);
doorMesh.castShadow = true;
doorPivot.add(doorMesh);

const doorHandle = new THREE.Mesh(
  new THREE.BoxGeometry(0.22, 0.9, 0.8),
  new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.3 })
);
doorHandle.position.set(doorWidth - 0.45, 2.3, 0.35);
doorPivot.add(doorHandle);

addCollider(escapeHallPos.x - 5.55, escapeHallPos.z, 6.9, hallD);
addCollider(escapeHallPos.x + 5.55, escapeHallPos.z, 6.9, hallD);
addCollider(escapeHallPos.x, escapeHallPos.z - hallD / 2 + 0.7, hallW, 1.4);

buildingDoors.push({
  id: 'escape_hall',
  name: '霧影密室館',
  topic: 'daily',
  pos: new THREE.Vector3(escapeHallPos.x, 0, escapeHallPos.z + hallD / 2 + 2.2),
  pivot: doorPivot,
  open: false,
  angle: 0,
  maxOpenAngle: -Math.PI * 0.58
});

// ==================== 樹木與路燈裝飾 ====================
function createTree(x, z) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.65, 3.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x7c4a27 })
  );
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  tree.add(trunk);

  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 6.5, 7),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.82 })
  );
  crown.position.y = 6.0;
  crown.castShadow = true;
  tree.add(crown);

  tree.position.set(x, 0, z);
  scene.add(tree);
  addCollider(x, z, 1.6, 1.6);
}

const treeCoords = [
  [-12, -12], [12, -12], [-14, 14], [14, 14], [-42, -36], [42, -36],
  [-44, 36], [44, 36], [0, 38], [45, 0], [-16, -42], [18, -42],
  [-36, 12], [36, -10], [10, 46], [-12, 46]
];
treeCoords.forEach(([x, z]) => createTree(x, z));

function createLamp(x, z) {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 6.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6 })
  );
  pole.position.set(x, 3.25, z);
  scene.add(pole);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  bulb.position.set(x, 6.6, z);
  scene.add(bulb);
}
[[-8, -10], [8, -10], [-8, 10], [8, 10], [-20, 0], [20, 0]].forEach(([x, z]) => createLamp(x, z));

// ==================== 主角模型（含擺動手腳） ====================
const player = new THREE.Group();
player.position.set(0, 0, 8);
scene.add(player);

const torso = new THREE.Mesh(
  new THREE.BoxGeometry(1.1, 1.4, 0.65),
  new THREE.MeshStandardMaterial({ color: 0x0ea5e9 })
);
torso.position.y = 1.9;
torso.castShadow = true;
player.add(torso);

const head = new THREE.Mesh(
  new THREE.BoxGeometry(0.85, 0.85, 0.85),
  new THREE.MeshStandardMaterial({ color: 0xfde68a })
);
head.position.y = 3.1;
head.castShadow = true;
player.add(head);

function createLimb(w, h, color) {
  const pivot = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, w),
    new THREE.MeshStandardMaterial({ color })
  );
  mesh.position.y = -h / 2;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

const leftArm = createLimb(0.36, 1.15, 0x38bdf8);
leftArm.position.set(-0.76, 2.5, 0);
player.add(leftArm);

const rightArm = createLimb(0.36, 1.15, 0x38bdf8);
rightArm.position.set(0.76, 2.5, 0);
player.add(rightArm);

const leftLeg = createLimb(0.42, 1.2, 0x1e293b);
leftLeg.position.set(-0.3, 1.2, 0);
player.add(leftLeg);

const rightLeg = createLimb(0.42, 1.2, 0x1e293b);
rightLeg.position.set(0.3, 1.2, 0);
player.add(rightLeg);

// ==================== 輸入控制（鍵盤＋手機按鈕） ====================
const input = { forward: false, backward: false, left: false, right: false };
let activeRoom = null;
let inPuzzleGame = false;
let totalScore = 0;
let cooldownUntil = 0;

function updateHud() {
  if (hudStatus) {
    hudStatus.textContent = `狀態：探索中｜已通關：${clearedRooms.size} / ${buildingDoors.length} 棟｜總分：${totalScore}`;
  }
}
updateHud();

window.addEventListener('keydown', (e) => {
  if (inPuzzleGame) return;
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.forward = true;
  if (k === 's' || e.key === 'ArrowDown') input.backward = true;
  if (k === 'a' || e.key === 'ArrowLeft') input.left = true;
  if (k === 'd' || e.key === 'ArrowRight') input.right = true;
  if (k === 'e') handleDoorAction();
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') input.forward = false;
  if (k === 's' || e.key === 'ArrowDown') input.backward = false;
  if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
  if (k === 'd' || e.key === 'ArrowRight') input.right = false;
});

function bindHoldButton(id, keyName) {
  const el = document.getElementById(id);
  if (!el) return;
  const down = (ev) => { ev.preventDefault(); input[keyName] = true; el.classList.add('pressed'); };
  const up = (ev) => { ev.preventDefault(); input[keyName] = false; el.classList.remove('pressed'); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}
bindHoldButton('btn-up', 'forward');
bindHoldButton('btn-down', 'backward');
bindHoldButton('btn-left', 'left');
bindHoldButton('btn-right', 'right');

const doorBtn = document.getElementById('btn-door');
if (doorBtn) {
  doorBtn.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    doorBtn.classList.add('pressed');
    handleDoorAction();
  });
  doorBtn.addEventListener('pointerup', () => doorBtn.classList.remove('pressed'));
}

function getNearestDoor(maxDist = 10.5) {
  let nearest = null;
  let bestDist = maxDist;
  for (const door of buildingDoors) {
    const d = player.position.distanceTo(door.pos);
    if (d < bestDist) {
      bestDist = d;
      nearest = door;
    }
  }
  return { door: nearest, dist: bestDist };
}

function handleDoorAction() {
  if (inPuzzleGame || performance.now() < cooldownUntil) return;
  const { door } = getNearestDoor(10.5);
  if (!door) return;

  if (!door.open) {
    door.open = true;
  } else {
    enterRoomPuzzle(door);
  }
}

function enterRoomPuzzle(door) {
  if (inPuzzleGame || !door) return;
  activeRoom = door;
  inPuzzleGame = true;
  input.forward = input.backward = input.left = input.right = false;
  if (promptBanner) promptBanner.style.display = 'none';
  if (gameContainer) gameContainer.classList.add('active');
  if (exitGameBtn) exitGameBtn.classList.add('active');

  if (typeof window.startEnglishGame === 'function') {
    window.startEnglishGame(gameContainer, {
      roomId: door.id,
      roomName: door.name,
      topic: door.topic
    });
  } else {
    showErrorOverlay('遊戲載入失敗', '找不到 window.startEnglishGame，請確認 game/sketch.js 已正確載入');
  }
}

if (exitGameBtn) {
  exitGameBtn.addEventListener('click', () => finishRoomPuzzle(false, 0));
}

window.onEnglishComplete = function onEnglishComplete(cleared, score) {
  finishRoomPuzzle(cleared, score);
};

function finishRoomPuzzle(cleared, score) {
  const finishedRoom = activeRoom;
  inPuzzleGame = false;
  activeRoom = null;

  if (gameContainer) gameContainer.classList.remove('active');
  if (exitGameBtn) exitGameBtn.classList.remove('active');
  if (typeof window.stopEnglishGame === 'function') {
    window.stopEnglishGame();
  }

  if (finishedRoom) {
    const dir = finishedRoom.pos.clone().sub(new THREE.Vector3(
      finishedRoom.pivot.getWorldPosition(new THREE.Vector3()).x,
      0,
      finishedRoom.pivot.getWorldPosition(new THREE.Vector3()).z
    ));
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    player.position.copy(finishedRoom.pos).addScaledVector(dir, 3.2);
    finishedRoom.open = true;
  }

  cooldownUntil = performance.now() + 1400;

  if (cleared && finishedRoom) {
    clearedRooms.add(finishedRoom.id);
    totalScore += score;
    updateHud();
    if (resultBanner) {
      resultBanner.textContent = `🎉 「${finishedRoom.name}」英文挑戰通關！+${score} 分（已通關 ${clearedRooms.size}/${buildingDoors.length} 棟）`;
      resultBanner.style.display = 'block';
      setTimeout(() => { resultBanner.style.display = 'none'; }, 5000);
    }
  }
}

// ==================== 碰撞檢查與主迴圈 ====================
function collidesAt(nx, nz) {
  const r = 0.9;
  if (Math.abs(nx) > WORLD_HALF - 1.5 || Math.abs(nz) > WORLD_HALF - 1.5) return true;
  for (const box of colliders) {
    if (nx + r > box.minX && nx - r < box.maxX && nz + r > box.minZ && nz - r < box.maxZ) {
      return true;
    }
  }
  return false;
}

const clock = new THREE.Clock();
let walkPhase = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // 所有建築的門都支援平滑轉開
  for (const door of buildingDoors) {
    const target = door.open ? door.maxOpenAngle : 0;
    door.angle += (target - door.angle) * Math.min(1, dt * 6);
    door.pivot.rotation.y = door.angle;
  }

  if (!inPuzzleGame) {
    let mx = 0, mz = 0;
    if (input.forward) mz -= 1;
    if (input.backward) mz += 1;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;

    const moving = mx !== 0 || mz !== 0;
    if (moving) {
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
      const speed = 13.5;
      const nx = player.position.x + mx * speed * dt;
      const nz = player.position.z + mz * speed * dt;

      if (!collidesAt(nx, player.position.z)) player.position.x = nx;
      if (!collidesAt(player.position.x, nz)) player.position.z = nz;

      player.rotation.y = Math.atan2(mx, mz);
      walkPhase += dt * 11;
      const swing = Math.sin(walkPhase) * 0.7;
      leftArm.rotation.x = swing;
      rightArm.rotation.x = -swing;
      leftLeg.rotation.x = -swing;
      rightLeg.rotation.x = swing;
    } else {
      leftArm.rotation.x *= 0.82;
      rightArm.rotation.x *= 0.82;
      leftLeg.rotation.x *= 0.82;
      rightLeg.rotation.x *= 0.82;
    }

    const { door: nearestDoor, dist } = getNearestDoor(10.5);
    if (promptBanner) {
      if (nearestDoor) {
        const mark = clearedRooms.has(nearestDoor.id) ? '（已通關）' : '';
        promptBanner.style.display = 'block';
        promptBanner.textContent = nearestDoor.open
          ? `${nearestDoor.name}${mark}已開門！按 E 或點「開門」進入英文小遊戲`
          : `靠近 ${nearestDoor.name}${mark}：按 E 或點「開門」轉開大門`;
      } else {
        promptBanner.style.display = 'none';
      }
    }

    // 門開且走進門前更近處時自動進入該棟英文小遊戲
    if (nearestDoor && nearestDoor.open && performance.now() > cooldownUntil && dist < 3.0) {
      enterRoomPuzzle(nearestDoor);
    }

    const desiredCamPos = new THREE.Vector3(player.position.x, 11.5, player.position.z + 18);
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 6));
    camera.lookAt(player.position.x, 2.2, player.position.z - 4);
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();