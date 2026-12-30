// ==================== 聚落英文小遊戲（國小程度 · 每棟房子獨立題庫） ====================
let p5Instance = null;

const ROOM_ENGLISH_BANKS = {
  colors: [
    { hint: '天空的顏色', question: 'What color is the sky on a sunny day?', options: ['Blue', 'Black', 'Brown'], answer: 0 },
    { hint: '草地的顏色', question: 'Grass is usually ____.', options: ['red', 'green', 'pink'], answer: 1 },
    { hint: '蘋果常見顏色', question: 'A red ____ is sweet.', options: ['apple', 'book', 'chair'], answer: 0 }
  ],
  food: [
    { hint: '水果單字', question: 'I like to eat a yellow ____.', options: ['banana', 'dog', 'pen'], answer: 0 },
    { hint: '早餐飲品', question: 'Drink some ____ in the morning.', options: ['milk', 'shoe', 'desk'], answer: 0 },
    { hint: '點心單字', question: 'Happy birthday! Let us eat ____.', options: ['cake', ' ruler', 'rain'], answer: 0 }
  ],
  numbers: [
    { hint: '數字接龍', question: 'One, two, three, ____.', options: ['four', 'five', 'ten'], answer: 0 },
    { hint: '基本算術', question: 'Five plus two is ____.', options: ['six', 'seven', 'nine'], answer: 1 },
    { hint: '數字拼字', question: 'How do you spell 10?', options: ['Two', 'Ten', 'Six'], answer: 1 }
  ],
  animals: [
    { hint: '寵物單字', question: 'A ____ says "Meow".', options: ['dog', 'cat', 'bird'], answer: 1 },
    { hint: '會飛的動物', question: 'A ____ can fly in the sky.', options: ['fish', 'bird', 'pig'], answer: 1 },
    { hint: '農場動物', question: 'A ____ gives us milk.', options: ['cow', 'lion', 'duck'], answer: 0 }
  ],
  weather: [
    { hint: '天氣單字', question: 'Take an umbrella. It is ____.', options: ['rainy', 'sunny', 'hot'], answer: 0 },
    { hint: '晴天單字', question: 'It is ____ today. Let us wear sunglasses.', options: ['snowy', 'sunny', 'cold'], answer: 1 },
    { hint: '溫度感受', question: 'Ice cream is ____.', options: ['cold', 'tall', 'long'], answer: 0 }
  ],
  daily: [
    { hint: '打招呼', question: 'Good ____! Time to wake up.', options: ['morning', 'night', 'bye'], answer: 0 },
    { hint: '文具單字', question: 'I write with a ____.', options: ['pencil', 'apple', 'bus'], answer: 0 },
    { hint: '道別用語', question: 'See you ____!', options: ['tomorrow', 'yesterday', 'red'], answer: 0 }
  ]
};

window.startEnglishGame = function startEnglishGame(containerEl, roomInfo = {}) {
  if (!containerEl) return;
  if (p5Instance) {
    p5Instance.remove();
    p5Instance = null;
  }
  containerEl.innerHTML = '';

  const roomName = roomInfo.roomName || '霧影密室館';
  const topic = roomInfo.topic || 'daily';
  const questions = (ROOM_ENGLISH_BANKS[topic] || ROOM_ENGLISH_BANKS.daily).slice();

  p5Instance = new p5((p) => {
    let stage = 0; // 0, 1, 2 為三題英文關卡；3 為通關可走到右側出口
    let score = 0;
    let feedback = '點選選項或按鍵盤 1 / 2 / 3 作答，答對 3 題就開門！';
    let feedbackColor = '#bae6fd';
    let playerX = 95;
    const playerY = 420;
    let exitUnlocked = false;
    let finished = false;
    let shakeTimer = 0;

    const locksX = [260, 490, 720];

    function submitAnswer(idx) {
      if (exitUnlocked || finished) return;
      const q = questions[stage];
      if (!q) return;

      if (idx === q.answer) {
        score += 100;
        stage += 1;
        feedbackColor = '#34d399';
        if (stage >= questions.length) {
          exitUnlocked = true;
          feedback = 'Great job! 按 → 或 D 走到最右側綠色出口返回聚落！';
        } else {
          playerX = locksX[stage - 1] + 45;
          feedback = 'Nice! 答對了 (+100 分)，繼續下一題！';
        }
      } else {
        score = Math.max(0, score - 20);
        shakeTimer = 14;
        feedbackColor = '#f87171';
        feedback = 'Try again! 再看一次提示 (-20 分)';
      }
    }

    p.setup = function setup() {
      const w = Math.max(320, Math.min(window.innerWidth - 24, 980));
      const h = Math.max(360, Math.min(window.innerHeight - 24, 560));
      const canvas = p.createCanvas(w, h);
      canvas.parent(containerEl);
    };

    p.windowResized = function windowResized() {
      const w = Math.max(320, Math.min(window.innerWidth - 24, 980));
      const h = Math.max(360, Math.min(window.innerHeight - 24, 560));
      p.resizeCanvas(w, h);
    };

    p.draw = function draw() {
      const sx = p.width / 980;
      const sy = p.height / 560;
      p.push();
      p.scale(sx, sy);

      if (shakeTimer > 0) {
        p.translate(p.random(-5, 5), p.random(-3, 3));
        shakeTimer -= 1;
      }

      p.background(12, 19, 28);
      p.noStroke();
      p.fill(26, 36, 48);
      p.rect(0, 360, 980, 200);

      // 頂部關卡列
      p.fill(15, 23, 42);
      p.rect(20, 16, 940, 62, 12);
      p.fill(103, 232, 249);
      p.textSize(19);
      p.textAlign(p.LEFT, p.CENTER);
      p.text(`${roomName}｜英文小遊戲（${topic.toUpperCase()}）｜進度：${Math.min(stage, 3)}/3｜得分：${score}`, 38, 47);

      // 右側出口
      p.fill(exitUnlocked ? '#10b981' : '#475569');
      p.rect(892, 280, 66, 130, 8);
      p.fill(255);
      p.textSize(16);
      p.textAlign(p.CENTER, p.CENTER);
      p.text(exitUnlocked ? 'EXIT\nOPEN' : 'LOCKED', 925, 345);

      // 三道關卡柱
      for (let i = 0; i < 3; i++) {
        const lx = locksX[i];
        const solved = i < stage;
        const active = i === stage && !exitUnlocked;
        p.fill(solved ? '#059669' : active ? '#f59e0b' : '#334155');
        p.rect(lx - 26, 320, 52, 90, 10);
        p.fill(255);
        p.textSize(13);
        p.text(solved ? 'OK' : `Q${i + 1}`, lx, 302);
      }

      // 主角移動與通關判定
      if (!finished) {
        let moveDir = 0;
        if (p.keyIsDown(p.RIGHT_ARROW) || p.keyIsDown(68)) moveDir += 1;
        if (p.keyIsDown(p.LEFT_ARROW) || p.keyIsDown(65)) moveDir -= 1;
        playerX = p.constrain(playerX + moveDir * 4.8, 40, 932);

        if (exitUnlocked && playerX >= 875) {
          finished = true;
          feedback = '通關成功！正在返回聚落...';
          setTimeout(() => {
            if (typeof window.onEnglishComplete === 'function') {
              window.onEnglishComplete(true, score);
            }
          }, 350);
        }
      }

      // 主角
      p.fill(56, 189, 248);
      p.circle(playerX, playerY - 46, 28);
      p.rect(playerX - 13, playerY - 30, 26, 40, 6);

      // 題目卡片
      p.fill(15, 23, 42, 245);
      p.rect(20, 92, 940, 174, 12);
      p.textAlign(p.LEFT, p.TOP);

      if (!exitUnlocked) {
        const q = questions[stage];
        p.fill(251, 191, 36);
        p.textSize(16);
        p.text(`提示：${q.hint}`, 38, 106);

        p.fill(248, 250, 252);
        p.textSize(21);
        p.text(q.question, 38, 134);

        for (let i = 0; i < 3; i++) {
          const bx = 38 + i * 305;
          const by = 188;
          const mx = p.mouseX / sx;
          const my = p.mouseY / sy;
          const hover = mx >= bx && mx <= bx + 285 && my >= by && my <= by + 60;
          p.fill(hover ? '#0369a1' : '#1e293b');
          p.stroke(hover ? '#7dd3fc' : '#38bdf8');
          p.rect(bx, by, 285, 60, 10);
          p.noStroke();
          p.fill(240, 249, 255);
          p.textAlign(p.CENTER, p.CENTER);
          p.textSize(18);
          p.text(`${i + 1}. ${q.options[i].trim()}`, bx + 142, by + 30);
        }
      } else {
        p.fill(52, 211, 153);
        p.textSize(22);
        p.text('三題英文挑戰全過！按 → 或 D 走到最右側綠色出口返回聚落！', 38, 158);
      }

      p.fill(feedbackColor);
      p.textAlign(p.CENTER, p.CENTER);
      p.textSize(16);
      p.text(feedback, 490, 528);

      p.pop();
    };

    p.mousePressed = function mousePressed() {
      if (exitUnlocked || finished) return;
      const sx = p.width / 980;
      const sy = p.height / 560;
      const mx = p.mouseX / sx;
      const my = p.mouseY / sy;

      for (let i = 0; i < 3; i++) {
        const bx = 38 + i * 305;
        const by = 188;
        if (mx >= bx && mx <= bx + 285 && my >= by && my <= by + 60) {
          submitAnswer(i);
        }
      }
    };

    p.keyPressed = function keyPressed() {
      if (p.key === '1') submitAnswer(0);
      if (p.key === '2') submitAnswer(1);
      if (p.key === '3') submitAnswer(2);
    };
  });
};

window.stopEnglishGame = function stopEnglishGame() {
  if (p5Instance) {
    p5Instance.remove();
    p5Instance = null;
  }
};