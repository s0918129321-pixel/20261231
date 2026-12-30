// ==================== 密室逃脫 p5.js 關卡主程式 ====================
let p5Instance = null;

// 預設題庫（若 ./data/questions.csv 載入失敗會自動使用這組）
const FALLBACK_CLUES = [
  {
    guardian: '守鎖人·銅鐘',
    question: '鐘樓刻著 03:15，指針再順時針轉 90 度是幾點？',
    options: ['06:15', '09:15', '04:00'],
    answer: 0
  },
  {
    guardian: '鍊金師·翠瓶',
    question: '調配解毒劑需將 2 份藍液與 3 份黃液混合，總共幾份？',
    options: ['4 份', '5 份', '6 份'],
    answer: 1
  },
  {
    guardian: '占星者·星盤',
    question: '密室出口密碼是「偶數且大於 20、小於 25」，是哪一個？',
    options: ['21', '23', '24'],
    answer: 2
  }
];

window.startEscapeGame = function startEscapeGame(containerEl) {
  if (p5Instance) {
    p5Instance.remove();
    p5Instance = null;
  }

  p5Instance = new p5((p) => {
    let clues = FALLBACK_CLUES.slice();
    let stage = 0; // 0, 1, 2 為三位守鎖關主；3 為解鎖完成可走往右側出口
    let score = 0;
    let feedback = '請靠近守鎖關主並點擊下方選項解鎖';
    let feedbackColor = '#bae6fd';
    let playerX = 90;
    let playerY = 390;
    let exitUnlocked = false;
    let finished = false;

    const guardiansX = [250, 480, 700];

    function parseCSV(text) {
      const lines = text.trim().split(/\r?\n/).slice(1);
      const parsed = lines.map((line) => {
        const cols = line.split(',');
        if (cols.length < 6) return null;
        return {
          guardian: cols[0].trim(),
          question: cols[1].trim(),
          options: [cols[2].trim(), cols[3].trim(), cols[4].trim()],
          answer: Number(cols[5].trim()) || 0
        };
      }).filter(Boolean);
      return parsed.length >= 3 ? parsed.slice(0, 3) : FALLBACK_CLUES;
    }

    p.setup = function setup() {
      const w = Math.min(window.innerWidth - 24, 980);
      const h = Math.min(window.innerHeight - 24, 560);
      const canvas = p.createCanvas(w, h);
      canvas.parent(containerEl);

      // 讀取外部 CSV 題庫（對齊老師的 data/questions.csv）
      fetch('./data/questions.csv')
        .then((res) => (res.ok ? res.text() : Promise.reject()))
        .then((txt) => { clues = parseCSV(txt); })
        .catch(() => { /* 保留內建題庫 */ });
    };

    p.draw = function draw() {
      const sx = p.width / 980;
      const sy = p.height / 560;
      p.push();
      p.scale(sx, sy);

      // 密室背景與地板
      p.background(12, 19, 28);
      p.noStroke();
      p.fill(26, 36, 48);
      p.rect(0, 330, 980, 230);

      // 頂部解謎資訊列
      p.fill(15, 23, 42);
      p.rect(20, 18, 940, 66, 12);
      p.fill(103, 232, 249);
      p.textSize(20);
      p.textAlign(p.LEFT, p.CENTER);
      p.text(`霧影密室內部｜進度：${Math.min(stage, 3)} / 3 道鎖｜得分：${score}`, 38, 51);

      // 右側逃生出口門
      p.fill(exitUnlocked ? '#10b981' : '#475569');
      p.rect(890, 250, 66, 140, 8);
      p.fill(255);
      p.textSize(16);
      p.textAlign(p.CENTER, p.CENTER);
      p.text(exitUnlocked ? '出口\n開啟' : '封鎖\n中', 923, 320);

      // 繪製三位守鎖關主
      for (let i = 0; i < 3; i++) {
        const gx = guardiansX[i];
        const solved = i < stage;
        const current = i === stage && !exitUnlocked;

        p.fill(solved ? '#059669' : current ? '#f59e0b' : '#334155');
        p.rect(gx - 28, 290, 56, 100, 10);
        p.fill(255);
        p.textSize(13);
        p.text(solved ? '已解鎖' : `關主 ${i + 1}`, gx, 272);
      }

      // 主角移動（鍵盤左右或自動朝目標前進）
      if (!finished) {
        let moveDir = 0;
        if (p.keyIsDown(p.RIGHT_ARROW) || p.keyIsDown(68)) moveDir += 1;
        if (p.keyIsDown(p.LEFT_ARROW) || p.keyIsDown(65)) moveDir -= 1;
        playerX = p.constrain(playerX + moveDir * 4.5, 40, 930);

        // 走到最右側出口且三題皆完成 -> 回到 Three.js 聚落
        if (exitUnlocked && playerX >= 875) {
          finished = true;
          feedback = '逃脫路線已打通，正在返回霧影密室聚落...';
          setTimeout(() => {
            if (typeof window.onEscapeComplete === 'function') {
              window.onEscapeComplete(true, score);
            }
          }, 350);
        }
      }

      // 繪製主角
      p.fill(56, 189, 248);
      p.circle(playerX, playerY - 46, 30);
      p.rect(playerX - 14, playerY - 30, 28, 42, 6);

      // 題目面板與三個選項按鈕
      p.fill(15, 23, 42, 240);
      p.rect(20, 98, 940, 148, 12);
      p.fill(248, 250, 252);
      p.textAlign(p.LEFT, p.TOP);
      p.textSize(18);

      if (!exitUnlocked) {
        const clue = clues[stage];
        p.text(`[${clue.guardian}] ${clue.question}`, 38, 114);

        for (let i = 0; i < 3; i++) {
          const bx = 38 + i * 305;
          const by = 162;
          p.fill(30, 41, 59);
          p.stroke(56, 189, 248);
          p.rect(bx, by, 285, 58, 10);
          p.noStroke();
          p.fill(224, 242, 254);
          p.textAlign(p.CENTER, p.CENTER);
          p.textSize(17);
          p.text(`${i + 1}. ${clue.options[i]}`, bx + 142, by + 29);
        }
      } else {
        p.text('三道機關皆已解除！請按 → 或 D 走到畫面最右側的「出口」逃離密室！', 38, 136);
      }

      // 回饋訊息
      p.fill(feedbackColor);
      p.textAlign(p.CENTER, p.CENTER);
      p.textSize(16);
      p.text(feedback, 490, 520);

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
        const by = 162;
        if (mx >= bx && mx <= bx + 285 && my >= by && my <= by + 58) {
          const clue = clues[stage];
          if (i === clue.answer) {
            score += 100;
            stage += 1;
            feedbackColor = '#34d399';
            if (stage >= 3) {
              exitUnlocked = true;
              feedback = '機關全解！快往最右邊的綠色出口跑去！';
            } else {
              playerX = guardiansX[stage - 1] + 45;
              feedback = `解鎖成功！+100 分，前往下一位守鎖人`;
            }
          } else {
            score = Math.max(0, score - 20);
            feedbackColor = '#f87171';
            feedback = '密碼錯誤（-20 分），再觀察一次線索！';
          }
        }
      }
    };
  });
};

window.stopEscapeGame = function stopEscapeGame() {
  if (p5Instance) {
    p5Instance.remove();
    p5Instance = null;
  }
};