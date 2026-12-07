// Star Catcher — Phaser 3 예제 게임
// 조작: ← → 방향키 또는 마우스/터치로 바구니 이동
//
// 아이템
//  별 +10 / 큰 별 +50 / 폭탄 -1♥ / 하트 +1♥
//  방패: 폭탄 1회 방어 / 자석: 별을 끌어당김 / 시계: 낙하 속도 절반
// 콤보: 별을 연속으로 받으면 배율 증가(5콤보마다 +1, 최대 x5), 별을 놓치거나 폭탄에 맞으면 초기화
// 레벨: 250점마다 레벨업, 낙하 속도·생성 빈도·폭탄 비율 증가

const WIDTH = 480;
const HEIGHT = 720;
const GROUND_Y = 686;   // 배경 이미지의 잔디 높이
const MAX_LIVES = 5;
const LEVEL_SCORE = 250;

const ITEM_WEIGHTS = {
  star: 60, bigstar: 5, bomb: 24, heart: 3, shield: 3, magnet: 3, clock: 2,
};
const GOOD_ITEMS = ['star', 'bigstar'];
const HUD_STYLE = { fontSize: '20px', color: '#ffffff', stroke: '#000000', strokeThickness: 4 };

class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    // 로딩 바
    const bar = this.add.rectangle(WIDTH / 2 - 150, HEIGHT / 2, 0, 12, 0x4fd1c5).setOrigin(0, 0.5);
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, 304, 16).setStrokeStyle(2, 0xffffff);
    this.load.on('progress', (p) => { bar.width = 300 * p; });

    // 이미지 (assets/ 폴더의 SVG, 상대 경로라 GitHub Pages에서도 그대로 동작)
    const svg = (key, w, h) => this.load.svg(key, `assets/${key}.svg`, { width: w, height: h });
    svg('bg', 480, 720);
    svg('player', 100, 44);
    svg('star', 40, 40);
    svg('bigstar', 56, 56);
    svg('bomb', 38, 42);
    svg('heart', 34, 30);
    svg('shield', 34, 38);
    svg('magnet', 36, 36);
    svg('clock', 36, 36);
  }

  create() {
    // 이펙트용 텍스처는 코드로 생성
    const g = this.make.graphics({ add: false });
    g.fillStyle(0xffffff).fillCircle(2, 2, 2);
    g.generateTexture('dot', 4, 4); g.clear();
    g.fillStyle(0xffffff, 0.35).fillCircle(8, 8, 8);
    g.fillStyle(0xffffff, 1).fillCircle(8, 8, 4);
    g.generateTexture('spark', 16, 16); g.clear();
    g.lineStyle(4, 0xffffff, 1).strokeCircle(32, 32, 28);
    g.generateTexture('ring', 64, 64);
    g.destroy();

    this.scene.start('Title');
  }
}

class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    addBackground(this);
    this.add.text(WIDTH / 2, 110, 'STAR CATCHER', {
      fontSize: '46px', fontStyle: 'bold', color: '#ffd43b', stroke: '#5a3a00', strokeThickness: 6,
    }).setOrigin(0.5);
    this.add.text(WIDTH / 2, 160, '떨어지는 별을 바구니로 받으세요', { ...HUD_STYLE, fontSize: '18px' }).setOrigin(0.5);

    const rows = [
      ['star', '별', '+10점'],
      ['bigstar', '큰 별', '+50점 (빠르게 떨어짐)'],
      ['bomb', '폭탄', '목숨 -1'],
      ['heart', '하트', '목숨 +1 (최대 5)'],
      ['shield', '방패', '폭탄 1회 방어'],
      ['magnet', '자석', '6초간 별을 끌어당김'],
      ['clock', '시계', '5초간 낙하 속도 절반'],
    ];
    rows.forEach(([key, name, desc], i) => {
      const y = 225 + i * 50;
      const icon = this.add.image(110, y, key);
      icon.setScale(Math.min(1, 38 / icon.height));
      this.add.text(145, y, name, { ...HUD_STYLE, fontSize: '19px', color: '#ffd43b' }).setOrigin(0, 0.5);
      this.add.text(215, y, desc, { ...HUD_STYLE, fontSize: '17px' }).setOrigin(0, 0.5);
    });
    this.add.text(WIDTH / 2, 585, '별을 연속으로 받으면 콤보 배율 UP!', {
      ...HUD_STYLE, fontSize: '18px', color: '#ff9cf0',
    }).setOrigin(0.5);

    const start = this.add.text(WIDTH / 2, 635, '클릭 또는 SPACE로 시작', {
      ...HUD_STYLE, fontSize: '22px', color: '#4fd1c5',
    }).setOrigin(0.5);
    this.tweens.add({ targets: start, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });

    const go = () => this.scene.start('Game');
    this.input.once('pointerdown', go);
    this.input.keyboard.once('keydown-SPACE', go);
  }
}

class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  create() {
    addBackground(this);
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.combo = 0;
    this.maxCombo = 0;
    this.shield = false;
    this.magnetUntil = 0;
    this.slowUntil = 0;
    this.isOver = false;

    // 슬로우 상태일 때 화면을 푸르게
    this.slowOverlay = this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x4dabf7, 0.14).setOrigin(0).setVisible(false);

    this.player = this.physics.add.image(WIDTH / 2, GROUND_Y - 24, 'player')
      .setImmovable(true)
      .setCollideWorldBounds(true);
    this.player.body.allowGravity = false;
    this.player.body.setSize(92, 22).setOffset(4, 2); // 바구니 윗부분으로 받기

    this.shieldBubble = this.add.image(0, 0, 'ring')
      .setTint(0x66d9ff).setBlendMode('ADD').setScale(2).setAlpha(0.8).setVisible(false);
    this.tweens.add({ targets: this.shieldBubble, scale: 2.2, alpha: 0.5, duration: 500, yoyo: true, repeat: -1 });

    this.items = this.physics.add.group();
    this.physics.add.overlap(this.player, this.items, this.catchItem, null, this);

    this.createEmitters();
    this.createHud();

    this.cursors = this.input.keyboard.createCursorKeys();
    this.input.on('pointermove', (p) => { if (p.isDown || p.pointerType === 'mouse') this.targetX = p.x; });
    this.input.on('pointerdown', (p) => { this.targetX = p.x; });

    this.scheduleSpawn();
  }

  // ---------- 생성 ----------
  createEmitters() {
    const base = { emitting: false, blendMode: 'ADD' };
    this.starFx = this.add.particles(0, 0, 'spark', {
      ...base, speed: { min: 120, max: 320 }, angle: { min: 200, max: 340 }, gravityY: 600,
      lifespan: { min: 350, max: 650 }, scale: { start: 0.9, end: 0 },
      tint: [0xffd43b, 0xfff3b0, 0xffffff],
    });
    this.bigStarFx = this.add.particles(0, 0, 'spark', {
      ...base, speed: { min: 150, max: 420 }, gravityY: 300,
      lifespan: { min: 500, max: 900 }, scale: { start: 1.2, end: 0 },
      tint: [0xff9cf0, 0xe599f7, 0x845ef7, 0xffffff],
    });
    this.bombFx = this.add.particles(0, 0, 'spark', {
      ...base, speed: { min: 150, max: 480 }, lifespan: { min: 300, max: 800 },
      scale: { start: 1.6, end: 0 }, tint: [0xff5c5c, 0xff9f43, 0xffd43b],
    });
    this.powerFx = this.add.particles(0, 0, 'spark', {
      ...base, speed: { min: 80, max: 260 }, lifespan: 600, scale: { start: 1, end: 0 },
    });
    this.confettiFx = this.add.particles(0, 0, 'spark', {
      ...base, speedX: { min: -120, max: 120 }, speedY: { min: 50, max: 250 }, gravityY: 200,
      lifespan: 1400, scale: { start: 0.8, end: 0.2 },
      tint: [0xffd43b, 0x4fd1c5, 0xff9cf0, 0x66d9ff, 0xff8787],
    });
    this.dustFx = this.add.particles(0, 0, 'spark', {
      emitting: false, speed: { min: 30, max: 90 }, angle: { min: 220, max: 320 },
      lifespan: 300, scale: { start: 0.5, end: 0 }, alpha: { start: 0.5, end: 0 },
    });
  }

  createHud() {
    this.scoreText = this.add.text(16, 14, '점수: 0', { ...HUD_STYLE, fontSize: '22px' }).setDepth(10);
    this.levelText = this.add.text(16, 44, 'LEVEL 1', { ...HUD_STYLE, color: '#4fd1c5' }).setDepth(10);
    this.comboText = this.add.text(WIDTH / 2, 130, '', {
      ...HUD_STYLE, fontSize: '28px', fontStyle: 'bold', color: '#ffd43b',
    }).setOrigin(0.5).setAlpha(0).setDepth(10);

    this.heartIcons = [];
    this.drawHearts();

    // 발동 중인 파워업 표시
    this.powerHud = {};
    ['shield', 'magnet', 'clock'].forEach((key) => {
      const icon = this.add.image(0, 0, key).setScale(0.6).setDepth(10).setVisible(false);
      const txt = this.add.text(0, 0, '', { ...HUD_STYLE, fontSize: '15px' }).setOrigin(0, 0.5).setDepth(10).setVisible(false);
      this.powerHud[key] = { icon, txt };
    });
  }

  drawHearts() {
    this.heartIcons.forEach((h) => h.destroy());
    this.heartIcons = [];
    for (let i = 0; i < this.lives; i++) {
      this.heartIcons.push(this.add.image(WIDTH - 24 - i * 30, 28, 'heart').setScale(0.75).setDepth(10));
    }
  }

  // ---------- 스폰 ----------
  scheduleSpawn() {
    const delay = Math.max(300, 900 - (this.level - 1) * 70) * Phaser.Math.FloatBetween(0.7, 1.2);
    this.time.delayedCall(delay, () => {
      if (this.isOver) return;
      this.spawnItem();
      this.scheduleSpawn();
    });
  }

  pickType() {
    const weights = { ...ITEM_WEIGHTS, bomb: ITEM_WEIGHTS.bomb + (this.level - 1) * 4 };
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (const [type, w] of Object.entries(weights)) {
      if ((r -= w) < 0) return type;
    }
    return 'star';
  }

  spawnItem() {
    const type = this.pickType();
    const item = this.items.create(Phaser.Math.Between(30, WIDTH - 30), -30, type);
    item.kind = type;

    const base = 170 + (this.level - 1) * 25;
    let vy = Phaser.Math.Between(base - 30, base + 60) * (type === 'bigstar' ? 1.3 : 1);
    if (this.isSlow()) vy *= 0.5;
    item.setVelocityY(vy);

    if (type === 'star' || type === 'bigstar' || type === 'bomb') {
      item.setAngularVelocity(Phaser.Math.Between(-120, 120));
    } else {
      // 파워업은 반짝이며 커졌다 작아짐
      this.tweens.add({ targets: item, scale: 1.2, duration: 300, yoyo: true, repeat: -1 });
    }
  }

  isSlow() { return this.time.now < this.slowUntil; }
  isMagnet() { return this.time.now < this.magnetUntil; }

  // ---------- 충돌 ----------
  catchItem(player, item) {
    if (this.isOver) return;
    const { x, y, kind: type } = item;
    item.destroy();

    switch (type) {
      case 'star':
        this.addScore(10, x, y);
        this.starImpact(x, y, false);
        break;
      case 'bigstar':
        this.addScore(50, x, y);
        this.starImpact(x, y, true);
        break;
      case 'bomb':
        this.hitBomb(x, y);
        break;
      case 'heart':
        if (this.lives < MAX_LIVES) { this.lives += 1; this.drawHearts(); }
        this.powerImpact(x, y, 0xff6b8a, '+1 ♥');
        break;
      case 'shield':
        this.shield = true;
        this.shieldBubble.setVisible(true);
        this.powerImpact(x, y, 0x66d9ff, '방패!');
        break;
      case 'magnet':
        this.magnetUntil = this.time.now + 6000;
        this.powerImpact(x, y, 0xff8787, '자석!');
        break;
      case 'clock':
        if (!this.isSlow()) {
          this.items.getChildren().forEach((it) => it.setVelocityY(it.body.velocity.y * 0.5));
        }
        this.slowUntil = this.time.now + 5000;
        this.powerImpact(x, y, 0x4dabf7, '슬로우!');
        break;
    }
  }

  addScore(base, x, y) {
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const mult = Math.min(5, 1 + Math.floor(this.combo / 5));
    const pts = base * mult;
    this.score += pts;
    this.scoreText.setText('점수: ' + this.score);
    this.tweens.add({ targets: this.scoreText, scale: 1.25, duration: 80, yoyo: true });
    this.popupText(x, y - 10, mult > 1 ? `+${pts} x${mult}` : `+${pts}`, '#ffd43b');

    if (this.combo >= 3) this.showCombo();

    const newLevel = 1 + Math.floor(this.score / LEVEL_SCORE);
    if (newLevel > this.level) this.levelUp(newLevel);
  }

  showCombo() {
    const mult = Math.min(5, 1 + Math.floor(this.combo / 5));
    this.comboText.setText(`${this.combo} COMBO` + (mult > 1 ? `  x${mult}` : ''));
    this.tweens.killTweensOf(this.comboText);
    this.comboText.setAlpha(1).setScale(1.5);
    this.tweens.add({ targets: this.comboText, scale: 1, duration: 150, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.comboText, alpha: 0, delay: 900, duration: 400 });
  }

  breakCombo() {
    if (this.combo >= 3) this.popupText(WIDTH / 2, 170, '콤보 끊김', '#adb5bd');
    this.combo = 0;
  }

  hitBomb(x, y) {
    if (this.shield) {
      this.shield = false;
      this.shieldBubble.setVisible(false);
      this.powerFx.explode(24, x, y);
      this.shockwave(x, y, 0x66d9ff, 2.5);
      this.popupText(x, y - 10, '방어!', '#66d9ff');
      this.cameras.main.shake(120, 0.006);
      return;
    }
    this.lives -= 1;
    this.drawHearts();
    this.breakCombo();
    this.bombImpact(x, y);
    if (this.lives <= 0) {
      this.isOver = true;
      this.physics.pause();
      this.time.delayedCall(900, () => this.scene.start('GameOver', {
        score: this.score, level: this.level, maxCombo: this.maxCombo,
      }));
    }
  }

  levelUp(newLevel) {
    this.level = newLevel;
    this.levelText.setText('LEVEL ' + newLevel);
    this.tweens.add({ targets: this.levelText, scale: 1.4, duration: 120, yoyo: true });

    const banner = this.add.text(WIDTH / 2, HEIGHT / 2 - 60, `LEVEL ${newLevel}`, {
      ...HUD_STYLE, fontSize: '56px', fontStyle: 'bold', color: '#4fd1c5', strokeThickness: 8,
    }).setOrigin(0.5).setScale(0).setDepth(20);
    this.tweens.add({ targets: banner, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: banner, alpha: 0, y: banner.y - 40, delay: 1000, duration: 400,
      onComplete: () => banner.destroy(),
    });
    for (let i = 0; i < 6; i++) this.confettiFx.explode(8, Phaser.Math.Between(20, WIDTH - 20), -10);
    this.cameras.main.flash(200, 80, 220, 200);
  }

  // ---------- 이펙트 ----------
  starImpact(x, y, big) {
    if (big) {
      this.bigStarFx.explode(30, x, y);
      this.shockwave(x, y, 0xe599f7, 2.2);
      this.cameras.main.shake(100, 0.004);
    } else {
      this.starFx.explode(14, x, y);
      this.shockwave(x, y, 0xffd43b, 1.2);
    }
    this.player.setScale(1);
    this.tweens.add({ targets: this.player, scaleX: 1.2, scaleY: 0.7, duration: 70, yoyo: true });
  }

  powerImpact(x, y, color, label) {
    this.powerFx.setParticleTint(color);
    this.powerFx.explode(20, x, y);
    this.shockwave(x, y, color, 1.8);
    this.popupText(x, y - 10, label, '#' + color.toString(16).padStart(6, '0'));
  }

  bombImpact(x, y) {
    this.bombFx.explode(36, x, y);
    this.shockwave(x, y, 0xff5c5c, 2.5);
    this.popupText(x, y - 10, '-1 ♥', '#ff5c5c');
    this.cameras.main.shake(250, 0.015);
    this.cameras.main.flash(150, 255, 60, 60);

    // 히트스톱 (arcade physics는 timeScale이 클수록 느려짐)
    this.physics.world.timeScale = 8;
    this.time.delayedCall(60, () => { this.physics.world.timeScale = 1; });

    this.player.setTint(0xff5c5c);
    this.tweens.add({
      targets: this.player, alpha: 0.2, duration: 80, yoyo: true, repeat: 3,
      onComplete: () => { this.player.clearTint(); this.player.setAlpha(1); },
    });
  }

  shockwave(x, y, color, size) {
    const ring = this.add.image(x, y, 'ring').setTint(color).setScale(0.2).setBlendMode('ADD');
    this.tweens.add({
      targets: ring, scale: size, alpha: 0, duration: 350, ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  popupText(x, y, msg, color) {
    const t = this.add.text(x, y, msg, {
      ...HUD_STYLE, fontSize: '24px', fontStyle: 'bold', color,
    }).setOrigin(0.5).setDepth(11);
    this.tweens.add({
      targets: t, y: y - 60, alpha: 0, duration: 750, ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  updatePowerHud() {
    const now = this.time.now;
    const active = [];
    if (this.shield) active.push(['shield', 'ON']);
    if (now < this.magnetUntil) active.push(['magnet', Math.ceil((this.magnetUntil - now) / 1000) + 's']);
    if (now < this.slowUntil) active.push(['clock', Math.ceil((this.slowUntil - now) / 1000) + 's']);

    Object.values(this.powerHud).forEach(({ icon, txt }) => { icon.setVisible(false); txt.setVisible(false); });
    active.forEach(([key, label], i) => {
      const { icon, txt } = this.powerHud[key];
      const x = 28 + i * 74;
      icon.setPosition(x, 88).setVisible(true);
      txt.setPosition(x + 16, 88).setText(label).setVisible(true);
    });
  }

  // ---------- 매 프레임 ----------
  update() {
    if (this.isOver) return;

    const speed = 480;
    if (this.cursors.left.isDown) {
      this.player.setVelocityX(-speed); this.targetX = undefined;
    } else if (this.cursors.right.isDown) {
      this.player.setVelocityX(speed); this.targetX = undefined;
    } else if (this.targetX !== undefined) {
      const dx = this.targetX - this.player.x;
      this.player.setVelocityX(Math.abs(dx) < 6 ? 0 : Phaser.Math.Clamp(dx * 10, -speed, speed));
    } else {
      this.player.setVelocityX(0);
    }

    this.shieldBubble.setPosition(this.player.x, this.player.y);
    this.slowOverlay.setVisible(this.isSlow());

    const magnet = this.isMagnet();
    this.items.getChildren().slice().forEach((it) => {
      // 자석: 폭탄을 제외한 아이템을 바구니 쪽으로 끌어당김
      if (magnet && it.kind !== 'bomb' && Math.abs(it.y - this.player.y) < 420) {
        it.setVelocityX(Phaser.Math.Clamp((this.player.x - it.x) * 4, -420, 420));
      } else if (it.body.velocity.x !== 0) {
        it.setVelocityX(0);
      }

      // 바닥에 닿음
      if (it.y > GROUND_Y) {
        this.dustFx.explode(it.kind === 'bomb' ? 10 : 5, it.x, GROUND_Y);
        if (GOOD_ITEMS.includes(it.kind)) this.breakCombo();
        it.destroy();
      }
    });

    this.updatePowerHud();
  }
}

class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }

  create({ score, level, maxCombo }) {
    addBackground(this);
    const best = Math.max(score, Number(localStorage.getItem('starcatcher-best') || 0));
    const isNew = score > 0 && score >= best;
    localStorage.setItem('starcatcher-best', best);

    this.add.text(WIDTH / 2, 190, 'GAME OVER', {
      ...HUD_STYLE, fontSize: '52px', fontStyle: 'bold', color: '#ff5c5c', strokeThickness: 8,
    }).setOrigin(0.5);

    const lines = [
      ['점수', score],
      ['레벨', level],
      ['최대 콤보', maxCombo],
      ['최고 기록', best],
    ];
    lines.forEach(([k, v], i) => {
      const y = 290 + i * 44;
      this.add.text(WIDTH / 2 - 20, y, k, { ...HUD_STYLE, fontSize: '24px', color: '#adb5bd' }).setOrigin(1, 0.5);
      this.add.text(WIDTH / 2 + 20, y, String(v), { ...HUD_STYLE, fontSize: '26px' }).setOrigin(0, 0.5);
    });

    if (isNew) {
      const nb = this.add.text(WIDTH / 2, 480, '★ 신기록! ★', {
        ...HUD_STYLE, fontSize: '28px', color: '#ffd43b',
      }).setOrigin(0.5);
      this.tweens.add({ targets: nb, scale: 1.15, duration: 400, yoyo: true, repeat: -1 });
    }

    this.add.text(WIDTH / 2, 580, '클릭 또는 SPACE로 다시 시작', {
      ...HUD_STYLE, fontSize: '21px', color: '#4fd1c5',
    }).setOrigin(0.5);

    const go = () => this.scene.start('Game');
    this.time.delayedCall(500, () => {
      this.input.once('pointerdown', go);
      this.input.keyboard.once('keydown-SPACE', go);
    });
  }
}

// ---- helpers ----
function addBackground(scene) {
  scene.add.image(0, 0, 'bg').setOrigin(0);
  // 하늘에만 반짝이는 별
  for (let i = 0; i < 45; i++) {
    const s = scene.add.image(Phaser.Math.Between(0, WIDTH), Phaser.Math.Between(0, 480), 'dot')
      .setAlpha(Phaser.Math.FloatBetween(0.2, 0.7))
      .setScale(Phaser.Math.FloatBetween(0.3, 1));
    if (i % 3 === 0) {
      scene.tweens.add({
        targets: s, alpha: 0.05, duration: Phaser.Math.Between(600, 1600),
        yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 1000),
      });
    }
  }
}

window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#0b1020',
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, GameScene, GameOverScene],
});
