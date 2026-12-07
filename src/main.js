// Star Catcher — Phaser 3 예제 게임
// 조작: ← → 방향키 또는 마우스/터치로 바구니 이동
// 별(노랑)을 받으면 +10점, 폭탄(빨강)에 맞으면 목숨 -1

const WIDTH = 480;
const HEIGHT = 720;

class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  create() {
    // 외부 이미지 없이 도형으로 텍스처를 생성 (GitHub Pages에 파일 하나 없이도 동작)
    const g = this.make.graphics({ add: false });

    // 바구니
    g.fillStyle(0x4fd1c5).fillRoundedRect(0, 0, 90, 22, 8);
    g.generateTexture('player', 90, 22); g.clear();

    // 별
    g.fillStyle(0xffd43b);
    g.fillPoints(starPoints(16, 16, 5, 15, 7), true);
    g.generateTexture('star', 32, 32); g.clear();

    // 폭탄
    g.fillStyle(0xff5c5c).fillCircle(14, 14, 13);
    g.fillStyle(0xffffff, 0.6).fillCircle(9, 9, 4);
    g.generateTexture('bomb', 28, 28); g.clear();

    // 배경 반짝이
    g.fillStyle(0xffffff).fillCircle(2, 2, 2);
    g.generateTexture('dot', 4, 4); g.clear();

    // 이펙트용 파티클 (부드러운 원)
    g.fillStyle(0xffffff, 0.35).fillCircle(8, 8, 8);
    g.fillStyle(0xffffff, 1).fillCircle(8, 8, 4);
    g.generateTexture('spark', 16, 16); g.clear();

    // 충격파 링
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
    this.add.text(WIDTH / 2, HEIGHT / 2 - 80, 'STAR CATCHER', {
      fontSize: '44px', fontStyle: 'bold', color: '#ffd43b',
    }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2, '별은 받고, 폭탄은 피하세요', {
      fontSize: '20px', color: '#e2e8f0',
    }).setOrigin(0.5);
    const start = this.add.text(WIDTH / 2, HEIGHT / 2 + 80, '클릭 또는 SPACE로 시작', {
      fontSize: '22px', color: '#4fd1c5',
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
    this.spawnDelay = 900;

    this.player = this.physics.add.image(WIDTH / 2, HEIGHT - 50, 'player')
      .setImmovable(true)
      .setCollideWorldBounds(true);
    this.player.body.allowGravity = false;

    this.items = this.physics.add.group();
    this.physics.add.overlap(this.player, this.items, this.catchItem, null, this);

    // ---- 이펙트 이미터 (필요할 때 explode로 터뜨림) ----
    this.starFx = this.add.particles(0, 0, 'spark', {
      emitting: false,
      speed: { min: 120, max: 320 },
      angle: { min: 200, max: 340 },   // 위쪽으로 튀어오름
      gravityY: 600,
      lifespan: { min: 350, max: 650 },
      scale: { start: 0.9, end: 0 },
      tint: [0xffd43b, 0xfff3b0, 0xffffff],
      blendMode: 'ADD',
    });
    this.bombFx = this.add.particles(0, 0, 'spark', {
      emitting: false,
      speed: { min: 150, max: 480 },
      lifespan: { min: 300, max: 800 },
      scale: { start: 1.6, end: 0 },
      tint: [0xff5c5c, 0xff9f43, 0xffd43b],
      blendMode: 'ADD',
    });
    this.dustFx = this.add.particles(0, 0, 'spark', {
      emitting: false,
      speed: { min: 30, max: 90 },
      angle: { min: 220, max: 320 },
      lifespan: 300,
      scale: { start: 0.5, end: 0 },
      alpha: { start: 0.5, end: 0 },
    });

    this.cursors = this.input.keyboard.createCursorKeys();
    this.input.on('pointermove', (p) => { if (p.isDown || p.pointerType === 'mouse') this.targetX = p.x; });
    this.input.on('pointerdown', (p) => { this.targetX = p.x; });

    this.scoreText = this.add.text(16, 16, '점수: 0', { fontSize: '22px', color: '#fff' });
    this.livesText = this.add.text(WIDTH - 16, 16, '♥♥♥', { fontSize: '22px', color: '#ff5c5c' }).setOrigin(1, 0);

    this.scheduleSpawn();
  }

  scheduleSpawn() {
    this.time.delayedCall(this.spawnDelay, () => {
      this.spawnItem();
      this.spawnDelay = Math.max(350, this.spawnDelay - 10); // 점점 빨라짐
      this.scheduleSpawn();
    });
  }

  spawnItem() {
    const isBomb = Math.random() < 0.3;
    const x = Phaser.Math.Between(20, WIDTH - 20);
    const item = this.items.create(x, -20, isBomb ? 'bomb' : 'star');
    item.isBomb = isBomb;
    item.setVelocityY(Phaser.Math.Between(160, 260) + this.score * 0.8);
    item.setAngularVelocity(Phaser.Math.Between(-120, 120));
  }

  catchItem(player, item) {
    const { x, y } = item;
    item.destroy();
    if (item.isBomb) {
      this.lives -= 1;
      this.livesText.setText('♥'.repeat(Math.max(0, this.lives)));
      this.bombImpact(x, y);
      if (this.lives <= 0) {
        this.physics.pause();
        this.time.delayedCall(700, () => this.scene.start('GameOver', { score: this.score }));
      }
    } else {
      this.score += 10;
      this.scoreText.setText('점수: ' + this.score);
      this.starImpact(x, y);
    }
  }

  // 별 획득: 반짝이 파티클 + 링 + 점수 팝업 + 바구니 스쿼시
  starImpact(x, y) {
    this.starFx.explode(14, x, y);
    this.shockwave(x, y, 0xffd43b, 1.2);
    this.popupText(x, y - 10, '+10', '#ffd43b');
    this.player.setScale(1);
    this.tweens.add({ targets: this.player, scaleX: 1.2, scaleY: 0.7, duration: 70, yoyo: true });
    this.tweens.add({ targets: this.scoreText, scale: 1.3, duration: 80, yoyo: true });
  }

  // 폭탄 피격: 폭발 파티클 + 큰 링 + 화면 흔들림/플래시 + 히트스톱 + 바구니 깜빡임
  bombImpact(x, y) {
    this.bombFx.explode(36, x, y);
    this.shockwave(x, y, 0xff5c5c, 2.5);
    this.popupText(x, y - 10, '-1 ♥', '#ff5c5c');
    this.cameras.main.shake(250, 0.015);
    this.cameras.main.flash(150, 255, 60, 60);

    // 히트스톱: 잠깐 시간을 거의 멈춰 타격감을 줌
    this.physics.world.timeScale = 8; // arcade에서는 값이 클수록 느려짐
    this.time.delayedCall(60, () => { this.physics.world.timeScale = 1; });

    this.player.setTint(0xff5c5c);
    this.tweens.add({
      targets: this.player, alpha: 0.2, duration: 80, yoyo: true, repeat: 3,
      onComplete: () => { this.player.clearTint(); this.player.setAlpha(1); },
    });
    this.tweens.add({ targets: this.livesText, scale: 1.5, duration: 100, yoyo: true });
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
      fontSize: '24px', fontStyle: 'bold', color, stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5);
    this.tweens.add({
      targets: t, y: y - 60, alpha: 0, duration: 700, ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  update() {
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

    // 화면 밖으로 떨어진 아이템 정리
    // 바닥에 닿으면 먼지 이펙트 후 제거
    this.items.getChildren().slice().forEach((it) => {
      if (it.y > HEIGHT - 8) {
        this.dustFx.explode(it.isBomb ? 10 : 5, it.x, HEIGHT - 4);
        it.destroy();
      }
    });
  }
}

class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }

  create({ score }) {
    addBackground(this);
    const best = Math.max(score, Number(localStorage.getItem('starcatcher-best') || 0));
    localStorage.setItem('starcatcher-best', best);

    this.add.text(WIDTH / 2, HEIGHT / 2 - 90, 'GAME OVER', {
      fontSize: '48px', fontStyle: 'bold', color: '#ff5c5c',
    }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2 - 10, `점수: ${score}\n최고: ${best}`, {
      fontSize: '26px', color: '#fff', align: 'center',
    }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2 + 90, '클릭 또는 SPACE로 다시 시작', {
      fontSize: '20px', color: '#4fd1c5',
    }).setOrigin(0.5);

    const go = () => this.scene.start('Game');
    this.time.delayedCall(400, () => {
      this.input.once('pointerdown', go);
      this.input.keyboard.once('keydown-SPACE', go);
    });
  }
}

// ---- helpers ----
function starPoints(cx, cy, spikes, outer, inner) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / spikes) * i - Math.PI / 2;
    pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

function addBackground(scene) {
  for (let i = 0; i < 60; i++) {
    scene.add.image(Phaser.Math.Between(0, WIDTH), Phaser.Math.Between(0, HEIGHT), 'dot')
      .setAlpha(Phaser.Math.FloatBetween(0.15, 0.6))
      .setScale(Phaser.Math.FloatBetween(0.3, 1));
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
