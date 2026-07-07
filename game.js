// 미세먼지 막아랏! - Game Engine Logic

// --- GAME CONFIGURATION ---
const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 800;
const INITIAL_SCORE = 30; // Starts at 30 points to avoid immediate game over
const VICTORY_THRESHOLD = 100;
const NORMAL_LUNG_THRESHOLD = 50;

// --- STATE MANAGEMENT ---
let gameState = 'LOBBY'; // LOBBY, PLAYING, GAMEOVER, VICTORY
let soundEnabled = true;
let score = INITIAL_SCORE;
let timeLimit = 60; // Default 60 seconds
let timeRemaining = timeLimit;

// Stats tracking for result screen
let stats = {
  dustBlocked: 0,
  oxygenCollected: 0
};

// Nose Hair Player Config
let avatarConfig = {
  name: '슈퍼코털',
  type: 'coteol',
  color: '#1e293b'
};

// Intervals and Animation IDs
let timerInterval = null;
let spawnIntervals = [];
let gameLoopId = null;

// Entities
let player = null;
let dusts = [];
let oxygens = [];
let particles = [];
let screenFlash = 0; // Screen flash opacity for hit/miss feedback

// --- DOM ELEMENTS ---
const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const victoryScreen = document.getElementById('victory-screen');

const startBtn = document.getElementById('start-game-btn');
const retryBtnOver = document.getElementById('retry-btn-over');
const retryBtnWin = document.getElementById('retry-btn-win');
const soundToggleBtn = document.getElementById('sound-toggle-btn');
const soundOnIcon = document.getElementById('sound-on-icon');
const soundOffIcon = document.getElementById('sound-off-icon');

// HUD elements
const hudName = document.getElementById('hud-name');
const scoreText = document.getElementById('score-text');
const timerText = document.getElementById('timer-text');
const hpBarInner = document.getElementById('hp-bar-inner');

// Game Over stats
const resultOverScore = document.getElementById('result-over-score');
const resultOverDustCount = document.getElementById('result-over-dust-count');
const resultOverOxygenCount = document.getElementById('result-over-oxygen-count');

// Victory stats
const victoryHeadline = document.getElementById('victory-headline');
const victorySubline = document.getElementById('victory-subline');
const victoryLungIcon = document.getElementById('victory-lung-icon');
const resultWinScore = document.getElementById('result-win-score');
const resultWinDustCount = document.getElementById('result-win-dust-count');
const resultWinOxygenCount = document.getElementById('result-win-oxygen-count');

// Canvases
const previewCanvas = document.getElementById('preview-canvas');
const previewCtx = previewCanvas.getContext('2d');
const gameCanvas = document.getElementById('game-canvas');
const ctx = gameCanvas.getContext('2d');

gameCanvas.width = CANVAS_WIDTH;
gameCanvas.height = CANVAS_HEIGHT;

// --- DYNAMIC AUDIO SYNTHESIZER ---
let audioCtx = null;
let bgmInterval = null;
let bgmIndex = 0;
// Warm minor-pentatonic notes representing a nose cavity mood (F minor pentatonic)
const bgmNotes = [174.61, 207.65, 233.08, 261.63, 311.13]; // F3, Ab3, Bb3, C4, Eb4

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

// Generate synthesizer sound effects
function playSound(type) {
  if (!soundEnabled) return;
  initAudio();
  
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  
  const now = audioCtx.currentTime;
  
  switch(type) {
    case 'block_yellow':
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now); // A4
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
      break;
      
    case 'block_red':
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.08); // A5
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
      break;
      
    case 'collect_oxygen':
      osc.type = 'sine';
      // Rising arpeggio
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.06); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.12); // G5
      osc.frequency.setValueAtTime(1046.50, now + 0.18); // C6
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
      break;
      
    case 'miss':
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.linearRampToValueAtTime(60, now + 0.25);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
      break;
      
    case 'gameover':
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(40, now + 0.8);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.start(now);
      osc.stop(now + 0.8);
      break;
      
    case 'victory_healthy':
      // Bright major happy fanfare
      const notesH = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
      notesH.forEach((freq, idx) => {
        const itemOsc = audioCtx.createOscillator();
        const itemGain = audioCtx.createGain();
        itemOsc.type = 'sine';
        itemOsc.connect(itemGain);
        itemGain.connect(audioCtx.destination);
        itemOsc.frequency.setValueAtTime(freq, now + idx * 0.08);
        itemGain.gain.setValueAtTime(0.08, now + idx * 0.08);
        itemGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.2);
        itemOsc.start(now + idx * 0.08);
        itemOsc.stop(now + idx * 0.08 + 0.25);
      });
      break;

    case 'victory_normal':
      // Moderate pleasant tone
      const notesN = [261.63, 329.63, 392.00, 523.25];
      notesN.forEach((freq, idx) => {
        const itemOsc = audioCtx.createOscillator();
        const itemGain = audioCtx.createGain();
        itemOsc.type = 'triangle';
        itemOsc.connect(itemGain);
        itemGain.connect(audioCtx.destination);
        itemOsc.frequency.setValueAtTime(freq, now + idx * 0.1);
        itemGain.gain.setValueAtTime(0.06, now + idx * 0.1);
        itemGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.25);
        itemOsc.start(now + idx * 0.1);
        itemOsc.stop(now + idx * 0.1 + 0.3);
      });
      break;
  }
}

// Organic plucks for background music loop
function startBgm() {
  stopBgm();
  if (!soundEnabled) return;
  initAudio();
  
  bgmInterval = setInterval(() => {
    if (gameState !== 'PLAYING') return;
    const now = audioCtx.currentTime;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.type = 'triangle';
    const note = bgmNotes[bgmIndex];
    osc.frequency.setValueAtTime(note, now);
    
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    
    osc.start(now);
    osc.stop(now + 0.5);
    
    bgmIndex = (bgmIndex + 1) % bgmNotes.length;
  }, 450); // Speed/tempo of plucks
}

function stopBgm() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
}

// --- AVATAR PROCEDURAL DRAWING ---
function drawNoseHair(context, cx, cy, height, config) {
  context.save();
  
  // Custom shadow/glow based on hair style
  context.shadowColor = config.color;
  context.shadowBlur = 8;
  context.strokeStyle = config.color;
  context.fillStyle = config.color;
  
  const thickness = 18;
  const halfH = height / 2;
  const topY = cy - halfH;
  const bottomY = cy + halfH;
  
  switch(config.type) {
    case 'coteol':
      // Straight, neat classic nose hair
      context.lineWidth = thickness;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(cx, topY);
      context.lineTo(cx, bottomY);
      context.stroke();
      
      // Draw root bulb
      context.beginPath();
      context.arc(cx, bottomY, thickness * 0.8, 0, Math.PI * 2);
      context.fill();
      break;
      
    case 'kuteol':
      // Wavy/curly nose hair using sine wave
      context.lineWidth = thickness + 2;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(cx, topY);
      
      const segments = 16;
      for (let i = 0; i <= segments; i++) {
        const py = topY + (height * (i / segments));
        const px = cx + Math.sin(i * 1.2) * 12;
        context.lineTo(px, py);
      }
      context.stroke();
      
      // Root bulb
      context.beginPath();
      context.arc(cx, bottomY, thickness * 0.9, 0, Math.PI * 2);
      context.fill();
      break;
      
    case 'kyoteol':
      // Shiny star/sparkly nose hair
      context.lineWidth = thickness - 2;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(cx, topY);
      context.lineTo(cx, bottomY);
      context.stroke();
      
      // Golden star decorations
      context.shadowColor = '#eab308';
      context.shadowBlur = 15;
      context.fillStyle = '#facc15';
      drawStarShape(context, cx, topY - 10, 8, 4);
      drawStarShape(context, cx, cy, 6, 3);
      drawStarShape(context, cx, bottomY, 8, 4);
      break;
      
    case 'gongteo':
      // Digital/glitchy blocky segmented nose hair
      context.lineWidth = thickness;
      context.setLineDash([8, 6]);
      context.beginPath();
      context.moveTo(cx, topY);
      context.lineTo(cx, bottomY);
      context.stroke();
      context.setLineDash([]); // Reset
      
      // Glitch block highlight
      context.fillStyle = '#38bdf8';
      context.fillRect(cx - thickness/2 - 4, cy - 15, thickness + 8, 10);
      break;
      
    case 'gongteo2':
      // Laser dual line nose hair
      context.lineWidth = 4;
      context.strokeStyle = '#db2777';
      context.shadowColor = '#f472b6';
      context.shadowBlur = 12;
      
      // Left line
      context.beginPath();
      context.moveTo(cx - 8, topY);
      context.lineTo(cx - 8, bottomY);
      context.stroke();
      
      // Right line
      context.beginPath();
      context.moveTo(cx + 8, topY);
      context.lineTo(cx + 8, bottomY);
      context.stroke();
      
      // Core glowing bulb
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(cx, cy, 6, 0, Math.PI * 2);
      context.fill();
      break;
  }
  
  context.restore();
}

// Star Drawing Helper
function drawStarShape(ctxStar, sx, sy, r1, r2) {
  let rot = Math.PI / 2 * 3;
  let x = sx;
  let y = sy;
  let step = Math.PI / 5;
  
  ctxStar.beginPath();
  ctxStar.moveTo(sx, sy - r1);
  for (let i = 0; i < 5; i++) {
    x = sx + Math.cos(rot) * r1;
    y = sy + Math.sin(rot) * r1;
    ctxStar.lineTo(x, y);
    rot += step;
    
    x = sx + Math.cos(rot) * r2;
    y = sy + Math.sin(rot) * r2;
    ctxStar.lineTo(x, y);
    rot += step;
  }
  ctxStar.lineTo(sx, sy - r1);
  ctxStar.closePath();
  ctxStar.fill();
}

function updatePreview() {
  previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  
  // Draw preview background
  previewCtx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  previewCtx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
  
  // Draw inside the nose skin indicator at the top
  previewCtx.fillStyle = '#6b1828';
  previewCtx.beginPath();
  previewCtx.arc(previewCanvas.width / 2, 0, 80, 0, Math.PI);
  previewCtx.fill();
  
  // Draw nose hair hanging down
  drawNoseHair(previewCtx, previewCanvas.width / 2, previewCanvas.height / 2 + 10, 130, avatarConfig);
}

// --- ENTITY CLASSES ---

class NoseHairPlayer {
  constructor() {
    this.x = 450; // Positioned towards the right to give reaction time
    this.y = CANVAS_HEIGHT / 2;
    this.targetY = this.y;
    this.baseHeight = 120;
    this.height = this.baseHeight;
    this.thickness = 18;
    this.speed = 15;
  }

  update() {
    // Smooth interpolation to target Y coordinate
    const dy = this.targetY - this.y;
    if (Math.abs(dy) > 1) {
      this.y += dy * 0.28;
    }
    
    // Boundary Clamping
    const limit = this.height / 2 + 20;
    if (this.y < limit) this.y = limit;
    if (this.y > CANVAS_HEIGHT - limit) this.y = CANVAS_HEIGHT - limit;
  }

  draw() {
    drawNoseHair(ctx, this.x, this.y, this.height, avatarConfig);
  }

  extend(amount) {
    this.height += amount;
    // Cap maximum height to 220px to keep game balanced
    if (this.height > 220) {
      this.height = 220;
    }
  }

  resetLength() {
    this.height = this.baseHeight;
  }
}

class FineDust {
  constructor(type) {
    this.type = type; // 'yellow' or 'red'
    this.radius = type === 'yellow' ? 14 + Math.random() * 4 : 11 + Math.random() * 3;
    this.x = -this.radius; // Spawn from left edge
    this.y = this.radius + Math.random() * (CANVAS_HEIGHT - this.radius * 2);
    
    // Red dust is faster
    const baseSpeed = type === 'yellow' ? 3.5 : 5.0;
    this.vx = baseSpeed + Math.random() * 2.0;
    this.vy = (Math.random() - 0.5) * 1.5; // Slight drift
    
    this.active = true;
    this.angle = Math.random() * Math.PI;
    this.pulseSpeed = 0.05 + Math.random() * 0.05;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.angle += this.pulseSpeed;
    
    // Boundary bounce vertically
    if (this.y - this.radius < 0 || this.y + this.radius > CANVAS_HEIGHT) {
      this.vy = -this.vy;
    }
    
    // Check if escaped right screen edge
    if (this.x - this.radius > CANVAS_WIDTH) {
      this.active = false;
      const penalty = this.type === 'yellow' ? 2 : 5;
      decreaseScore(penalty);
      playSound('miss');
    }
  }

  draw() {
    ctx.save();
    
    const color = this.type === 'yellow' ? '#facc15' : '#ef4444';
    const glow = this.type === 'yellow' ? 'rgba(250, 204, 21, 0.4)' : 'rgba(239, 68, 68, 0.4)';
    
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = color;
    
    // Draw dusty fuzzy circle using spikes
    const segments = 8;
    const wobble = Math.sin(this.angle * 3) * 3;
    
    ctx.beginPath();
    for (let i = 0; i < segments; i++) {
      const alpha = (i / segments) * Math.PI * 2;
      const dist = this.radius + ((i % 2 === 0) ? (4 + wobble) : 0);
      const px = this.x + Math.cos(alpha) * dist;
      const py = this.y + Math.sin(alpha) * dist;
      
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    
    // Inner nucleus
    ctx.fillStyle = this.type === 'yellow' ? '#ca8a04' : '#b91c1c';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * 0.6, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
  }
}

class Oxygen {
  constructor() {
    this.size = 24;
    this.x = -this.size; // Spawn from left
    this.y = this.size + Math.random() * (CANVAS_HEIGHT - this.size * 2);
    this.vx = 3.0 + Math.random() * 1.5;
    this.vy = Math.sin(this.x * 0.05) * 2; // Wavy path
    this.active = true;
    this.rotation = Math.random() * Math.PI;
    this.rotateSpeed = 0.02 + Math.random() * 0.03;
  }

  update() {
    this.x += this.vx;
    this.rotation += this.rotateSpeed;
    
    // Sine wave float movement
    this.y += Math.sin(this.x * 0.015) * 1.5;
    
    // Boundary check
    if (this.y < this.size) this.y = this.size;
    if (this.y > CANVAS_HEIGHT - this.size) this.y = CANVAS_HEIGHT - this.size;
    
    if (this.x - this.size > CANVAS_WIDTH) {
      this.active = false; // No penalty for missing oxygen
    }
  }

  draw() {
    ctx.save();
    
    // Draw glowing square oxygen molecule
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    
    ctx.beginPath();
    ctx.rect(-this.size / 2, -this.size / 2, this.size, this.size);
    ctx.fill();
    ctx.stroke();
    
    // Inner core
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-this.size / 4, -this.size / 4, this.size / 2, this.size / 2);
    
    ctx.restore();
  }
}

class DustParticle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.radius = 2 + Math.random() * 3;
    this.vx = (Math.random() - 0.5) * 5;
    this.vy = (Math.random() - 0.5) * 5;
    this.alpha = 1.0;
    this.decay = 0.02 + Math.random() * 0.03;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.alpha -= this.decay;
  }

  draw() {
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function createExplosion(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    particles.push(new DustParticle(x, y, color));
  }
}

// --- GAME STATE ACTIONS ---

function increaseScore(amount) {
  score += amount;
  updateHud();
}

function decreaseScore(amount) {
  score -= amount;
  if (score < 0) score = 0;
  
  // Visual flash screen red on penalty
  screenFlash = 0.4;
  updateHud();
  
  if (score === 0) {
    endGame(false); // Game Over on 0 points
  }
}

function updateHud() {
  scoreText.innerText = score;
  
  // HP Bar scales from 0 to 100+ score
  const displayPercent = Math.min((score / VICTORY_THRESHOLD) * 100, 100);
  hpBarInner.style.width = `${displayPercent}%`;
  
  // HUD Color transition based on score
  if (score >= VICTORY_THRESHOLD) {
    hpBarInner.style.background = 'linear-gradient(90deg, #38bdf8 0%, #06b6d4 100%)';
  } else if (score >= NORMAL_LUNG_THRESHOLD) {
    hpBarInner.style.background = 'linear-gradient(90deg, #f472b6 0%, #db2777 100%)';
  } else {
    hpBarInner.style.background = 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)';
  }

  // Timer string formatting
  const mins = Math.floor(timeRemaining / 60).toString().padStart(2, '0');
  const secs = (timeRemaining % 60).toString().padStart(2, '0');
  timerText.innerText = `${mins}:${secs}`;
}

function checkCollisions() {
  const px = player.x;
  const py = player.y;
  const pHeight = player.height;
  const pHalfH = pHeight / 2;
  const pThick = player.thickness;
  
  // Bound check box for nose hair player
  const playerTop = py - pHalfH;
  const playerBottom = py + pHalfH;
  const playerLeft = px - pThick/2;
  const playerRight = px + pThick/2;

  // 1. Dust vs Nose Hair
  for (let i = dusts.length - 1; i >= 0; i--) {
    const d = dusts[i];
    if (d.active) {
      // Circle vs Box collision (approximate with X axis boundary crossing)
      const closestX = Math.max(playerLeft, Math.min(d.x, playerRight));
      const closestY = Math.max(playerTop, Math.min(d.y, playerBottom));
      
      const dx = d.x - closestX;
      const dy = d.y - closestY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < d.radius) {
        // Blocked!
        d.active = false;
        stats.dustBlocked++;
        
        const reward = d.type === 'yellow' ? 2 : 5;
        increaseScore(reward);
        
        const color = d.type === 'yellow' ? '#facc15' : '#ef4444';
        playSound(d.type === 'yellow' ? 'block_yellow' : 'block_red');
        createExplosion(d.x, d.y, color, 12);
        dusts.splice(i, 1);
      }
    }
  }

  // 2. Oxygen vs Nose Hair
  for (let i = oxygens.length - 1; i >= 0; i--) {
    const o = oxygens[i];
    if (o.active) {
      const closestX = Math.max(playerLeft, Math.min(o.x, playerRight));
      const closestY = Math.max(playerTop, Math.min(o.y, playerBottom));
      
      const dx = o.x - closestX;
      const dy = o.y - closestY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < o.size / 2) {
        // Collected!
        o.active = false;
        stats.oxygenCollected++;
        player.extend(15); // Make nose hair longer
        playSound('collect_oxygen');
        createExplosion(o.x, o.y, '#38bdf8', 8);
        oxygens.splice(i, 1);
      }
    }
  }
}

// Spawning triggers
function startSpawning() {
  spawnIntervals.forEach(clearInterval);
  spawnIntervals = [];

  // Spawn Yellow fine dust (faster as time limit is shorter)
  const yellowTimer = setInterval(() => {
    if (gameState === 'PLAYING') {
      dusts.push(new FineDust('yellow'));
    }
  }, 1200);
  spawnIntervals.push(yellowTimer);

  // Spawn Red fine dust (faster/harder)
  const redTimer = setInterval(() => {
    if (gameState === 'PLAYING') {
      dusts.push(new FineDust('red'));
    }
  }, 2200);
  spawnIntervals.push(redTimer);

  // Spawn Oxygen molecules (helpful)
  const oxygenTimer = setInterval(() => {
    if (gameState === 'PLAYING') {
      oxygens.push(new Oxygen());
    }
  }, 3200);
  spawnIntervals.push(oxygenTimer);
}

function startGame() {
  initAudio();
  gameState = 'PLAYING';
  score = INITIAL_SCORE;
  timeRemaining = timeLimit;
  
  stats.dustBlocked = 0;
  stats.oxygenCollected = 0;
  
  dusts = [];
  oxygens = [];
  particles = [];
  screenFlash = 0;
  
  player = new NoseHairPlayer();
  hudName.innerText = avatarConfig.name;
  
  // Transition screens
  lobbyScreen.classList.remove('active');
  gameOverScreen.classList.remove('active');
  victoryScreen.classList.remove('active');
  gameScreen.classList.add('active');
  
  updateHud();
  startSpawning();
  startBgm();
  
  // Seconds timer interval
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (gameState === 'PLAYING') {
      timeRemaining--;
      updateHud();
      if (timeRemaining <= 0) {
        endGame(true); // Victory determination when time is up
      }
    }
  }, 1000);
  
  if (gameLoopId) cancelAnimationFrame(gameLoopId);
  gameLoopId = requestAnimationFrame(gameLoop);
}

function endGame(reachedTime) {
  stopBgm();
  if (timerInterval) clearInterval(timerInterval);
  spawnIntervals.forEach(clearInterval);
  
  if (reachedTime) {
    // Time expired: check score
    gameState = 'VICTORY';
    
    if (score >= VICTORY_THRESHOLD) {
      // 100+ points: Healthy Lung
      victoryLungIcon.innerText = '🫁✨💖';
      victoryHeadline.innerText = '폐가 건강한 모습';
      victorySubline.innerText = '아주 훌륭합니다! 깨끗하고 건강한 산소로 가득 찬 폐를 완성했습니다!';
      playSound('victory_healthy');
    } else if (score <= NORMAL_LUNG_THRESHOLD) {
      // 50- points: Normal Lung
      victoryLungIcon.innerText = '🫁⚠️💨';
      victoryHeadline.innerText = '폐가 보통인 모습';
      victorySubline.innerText = '보통 수준의 호흡 상태입니다. 미세먼지가 조금 유입되었습니다.';
      playSound('victory_normal');
    } else {
      // 51-99 points: Fairly healthy lung
      victoryLungIcon.innerText = '🫁👍😊';
      victoryHeadline.innerText = '폐가 비교적 깨끗한 모습';
      victorySubline.innerText = '대체로 맑은 호흡기관을 유지했습니다. 조금 더 노력해서 100점을 채워보세요!';
      playSound('victory_normal');
    }
    
    resultWinScore.innerText = `${score} 점`;
    resultWinDustCount.innerText = `${stats.dustBlocked} 개`;
    resultWinOxygenCount.innerText = `${stats.oxygenCollected} 개`;
    
    victoryScreen.classList.add('active');
  } else {
    // Score reached 0: Nose Rot Game Over
    gameState = 'GAMEOVER';
    playSound('gameover');
    
    resultOverScore.innerText = `${score} 점`;
    resultOverDustCount.innerText = `${stats.dustBlocked} 개`;
    resultOverOxygenCount.innerText = `${stats.oxygenCollected} 개`;
    
    gameOverScreen.classList.add('active');
  }
}

// --- MAIN GRAPHICS LOOP ---
function gameLoop() {
  if (gameState !== 'PLAYING') return;

  // Clear Canvas
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Draw organic pink cells in background
  drawNoseCavityBackground();

  // Update & Draw player
  player.update();
  player.draw();

  // Update & Draw dusts
  for (let i = dusts.length - 1; i >= 0; i--) {
    dusts[i].update();
    if (dusts[i].active) {
      dusts[i].draw();
    } else {
      dusts.splice(i, 1);
    }
  }

  // Update & Draw oxygens
  for (let i = oxygens.length - 1; i >= 0; i--) {
    oxygens[i].update();
    if (oxygens[i].active) {
      oxygens[i].draw();
    } else {
      oxygens.splice(i, 1);
    }
  }

  // Update & Draw particles
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    if (particles[i].alpha > 0) {
      particles[i].draw();
    } else {
      particles.splice(i, 1);
    }
  }

  // Collision handling
  checkCollisions();

  // Draw flash effect when hit/damaged
  if (screenFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(239, 68, 68, ${screenFlash})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();
    screenFlash -= 0.02;
  }

  gameLoopId = requestAnimationFrame(gameLoop);
}

// Draws floating tissues/blood cells inside nose cavity procedurally
let noseCavityCells = [];
function drawNoseCavityBackground() {
  if (noseCavityCells.length === 0) {
    for (let i = 0; i < 7; i++) {
      noseCavityCells.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        radius: 25 + Math.random() * 40,
        vx: -(0.2 + Math.random() * 0.3), // Drifts leftwards
        pulse: Math.random() * 10
      });
    }
  }

  noseCavityCells.forEach(cell => {
    cell.x += cell.vx;
    cell.pulse += 0.012;
    
    // Wrap around screen edge
    if (cell.x + cell.radius < 0) {
      cell.x = CANVAS_WIDTH + cell.radius;
      cell.y = Math.random() * CANVAS_HEIGHT;
    }

    const currentRadius = cell.radius + Math.sin(cell.pulse) * 3;

    ctx.save();
    // Soft transparent organic pink bubbles
    ctx.fillStyle = 'rgba(244, 114, 182, 0.04)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cell.x, cell.y, currentRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

// --- CONTROLS AND EVENT LISTENERS ---

// Map touch/mouse Y to game canvas coordinate system
function handlePointerY(clientY) {
  if (gameState !== 'PLAYING') return;
  const rect = gameCanvas.getBoundingClientRect();
  const scaleY = CANVAS_HEIGHT / rect.height;
  player.targetY = (clientY - rect.top) * scaleY;
}

// Mouse movement listeners
window.addEventListener('mousemove', (e) => {
  if (gameState === 'PLAYING') {
    handlePointerY(e.clientY);
  }
});

// Touch listeners (mobile/tablet)
window.addEventListener('touchmove', (e) => {
  if (gameState === 'PLAYING' && e.touches.length > 0) {
    handlePointerY(e.touches[0].clientY);
    e.preventDefault();
  }
}, { passive: false });

window.addEventListener('touchstart', (e) => {
  if (gameState === 'PLAYING' && e.touches.length > 0) {
    handlePointerY(e.touches[0].clientY);
    initAudio();
  }
}, { passive: true });

// Keyboard controls
const activeKeys = {};
window.addEventListener('keydown', (e) => {
  activeKeys[e.code] = true;
  initAudio();
});

window.addEventListener('keyup', (e) => {
  activeKeys[e.code] = false;
});

// Update keyboard movement frame loops
setInterval(() => {
  if (gameState === 'PLAYING' && player) {
    const moveAmount = 14;
    if (activeKeys['KeyW'] || activeKeys['ArrowUp']) {
      player.targetY = player.y - moveAmount;
    }
    if (activeKeys['KeyS'] || activeKeys['ArrowDown']) {
      player.targetY = player.y + moveAmount;
    }
  }
}, 16);

// Lobby Customization UI hooks
document.getElementById('player-name').addEventListener('input', (e) => {
  avatarConfig.name = e.target.value.trim() || '슈퍼코털';
});

// Type picking
document.querySelectorAll('#type-picker .select-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('#type-picker .select-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    avatarConfig.type = e.target.dataset.value;
    updatePreview();
  });
});

// Color picking
document.querySelectorAll('.color-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    avatarConfig.color = e.target.dataset.color;
    updatePreview();
  });
});

// Time limit selection
document.querySelectorAll('#time-picker .select-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('#time-picker .select-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    timeLimit = parseInt(e.target.dataset.value);
  });
});

// Start & retry handlers
startBtn.addEventListener('click', () => {
  startGame();
});

retryBtnOver.addEventListener('click', () => {
  startGame();
});

retryBtnWin.addEventListener('click', () => {
  gameState = 'LOBBY';
  lobbyScreen.classList.add('active');
  gameOverScreen.classList.remove('active');
  victoryScreen.classList.remove('active');
  gameScreen.classList.remove('active');
  updatePreview();
});

// Sound Toggle Control
soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) {
    soundOnIcon.classList.remove('hidden');
    soundOffIcon.classList.add('hidden');
    if (gameState === 'PLAYING') {
      startBgm();
    }
  } else {
    soundOnIcon.classList.add('hidden');
    soundOffIcon.classList.remove('hidden');
    stopBgm();
  }
});

// Initialize Preview
updatePreview();
