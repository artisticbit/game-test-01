// Tower Keeper — 탑 수호 디펜스 (Phaser 3)
// 적은 꼭대기 층으로 들어와 층마다 왼쪽 문까지 걸어간 뒤 아래층으로 내려온다.
// 각 층에 영웅 1명을 배치해 막고, 맨 아래 코어가 부서지면 게임 오버.
// 아트: Kenney "Tiny Dungeon" (CC0) — assets/tiny-dungeon.png

const W = 480, H = 800;
const S = 3;                    // 16px 스프라이트 확대 배율
const TOP = 92, FH = 106;       // 타워 시작 y, 층 높이
const ROWS = 5, CORE_ROW = 4;   // 최대 4개 수비층 + 코어층
const PANEL_Y = TOP + ROWS * FH;
const HERO_X = 100, DOOR_L = 28, DOOR_R = W - 28, CORE_X = 86;
const MAX_GUARD_FLOORS = 4;

const FR = {
  knight: 96, viking: 87, ranger: 112, wizard: 84, priest: 111,
  rat: 123, bat: 120, spider: 122, ghost: 121, slime: 108, cyclops: 109, demon: 110,
  wall: 40, wall2: 57, ground: 48, door: 45, core: 32, sword: 104, chest: 89,
};

const CLASSES = {
  knight: { name: '기사', atk: 8, hp: 150, cd: 0.8, range: 70, melee: true, color: 0xdee2e6, desc: '튼튼한 근접 방어' },
  viking: { name: '바이킹', atk: 16, hp: 120, cd: 1.3, range: 80, melee: true, color: 0xffa94d, desc: '묵직한 근접 일격' },
  ranger: { name: '레인저', atk: 7, hp: 70, cd: 0.55, range: 330, color: 0x8ce99a, desc: '빠른 원거리 사격' },
  wizard: { name: '마법사', atk: 11, hp: 60, cd: 1.4, range: 260, splash: 70, color: 0xb197fc, desc: '범위 마법 공격' },
  priest: { name: '사제', atk: 4, hp: 80, cd: 1.0, range: 220, heal: true, color: 0xffe066, desc: '공격할 때 아군과 코어 치유' },
};

const GRADES = [
  { g: 'S', p: 0.03, mult: 2.3, color: 0xff6bf0 },
  { g: 'A', p: 0.12, mult: 1.7, color: 0x4dabf7 },
  { g: 'B', p: 0.30, mult: 1.3, color: 0x69db7c },
  { g: 'C', p: 1.00, mult: 1.0, color: 0xadb5bd },
];

const ENEMIES = {
  rat:    { name: '쥐',     hp: 14, spd: 42, dmg: 4, from: 1 },
  bat:    { name: '박쥐',   hp: 9,  spd: 72, dmg: 3, from: 2 },
  spider: { name: '거미',   hp: 22, spd: 36, dmg: 5, from: 3 },
  ghost:  { name: '유령',   hp: 18, spd: 52, dmg: 5, from: 4 },
  slime:  { name: '슬라임', hp: 34, spd: 26, dmg: 7, from: 6 },
};

const SUMMON_COST = 20;
const TEXT = { resolution: 2, fontFamily: 'monospace', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 };
const gradeOf = (g) => GRADES.find((x) => x.g === g);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

// ---------------------------------------------------------------------------
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    this.load.spritesheet('td', 'assets/tiny-dungeon.png', { frameWidth: 16, frameHeight: 16 });
  }
  create() {
    // 픽셀 아트 시트만 nearest 필터 (텍스트는 부드럽게 유지)
    this.textures.get('td').setFilter(Phaser.Textures.FilterMode.NEAREST);
    const g = this.make.graphics({ add: false });
    g.fillStyle(0xffffff).fillRect(0, 0, 4, 4);
    g.generateTexture('px', 4, 4); g.clear();
    g.fillStyle(0xffffff).fillRect(0, 2, 8, 4).fillRect(2, 0, 4, 8);
    g.generateTexture('bolt', 8, 8);
    g.destroy();
    this.scene.start('Title');
  }
}

// ---------------------------------------------------------------------------
class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  create() {
    for (let r = 0; r < ROWS; r++) drawRoom(this, r, r === CORE_ROW ? FR.wall2 : FR.wall);
    this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0);

    this.add.text(W / 2, 170, 'TOWER\nKEEPER', { ...TEXT, fontSize: '64px', color: '#ffd43b', align: 'center', strokeThickness: 8 })
      .setOrigin(0.5);
    this.add.text(W / 2, 270, '탑을 오르는 몬스터를 막아라', { ...TEXT, fontSize: '20px' }).setOrigin(0.5);

    ['knight', 'ranger', 'wizard', 'priest', 'viking'].forEach((k, i) => {
      const s = this.add.image(W / 2 + (i - 2) * 72, 380, 'td', FR[k]).setScale(4);
      this.tweens.add({ targets: s, y: 372, duration: 400 + i * 60, yoyo: true, repeat: -1 });
    });
    ['rat', 'bat', 'spider', 'ghost', 'slime'].forEach((k, i) => {
      this.add.image(W / 2 + (i - 2) * 72, 470, 'td', FR[k]).setScale(3).setFlipX(true);
    });

    const rules = [
      '· 층마다 영웅 1명 배치',
      '· 처치하면 골드 → 영웅 레벨업',
      '· 웨이브 클리어하면 💎 → 영웅 소환',
      '· 맨 아래 코어가 부서지면 패배',
    ];
    this.add.text(70, 530, rules.join('\n'), { ...TEXT, fontSize: '17px', lineSpacing: 8, strokeThickness: 3 });

    const best = Number(localStorage.getItem('towerkeeper-best') || 0);
    if (best) this.add.text(W / 2, 670, `최고 기록: 웨이브 ${best}`, { ...TEXT, fontSize: '18px', color: '#8ce99a' }).setOrigin(0.5);

    const start = this.add.text(W / 2, 715, '탭하여 시작', { ...TEXT, fontSize: '26px', color: '#4fd1c5' }).setOrigin(0.5);
    this.tweens.add({ targets: start, alpha: 0.3, duration: 650, yoyo: true, repeat: -1 });
    this.add.text(W / 2, 780, 'Art: Kenney "Tiny Dungeon" (CC0)', { ...TEXT, fontSize: '12px', color: '#adb5bd', strokeThickness: 2 })
      .setOrigin(0.5);

    this.input.once('pointerdown', () => this.scene.start('Game'));
  }
}

// ---------------------------------------------------------------------------
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  create() {
    this.gold = 60;
    this.gems = 40;
    this.wave = 0;
    this.coreLvl = 1;
    this.coreMax = 100;
    this.coreHp = 100;
    this.coreCd = 0;
    this.speed = 1;
    this.inWave = false;
    this.over = false;
    this.heroSeq = 1;
    this.roster = [];
    this.floors = [{ hero: null }, { hero: null }];
    this.enemies = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.roomObjs = [];
    this.modal = null;
    this.tweens.timeScale = 1;
    this.time.timeScale = 1;

    this.fx =this.add.particles(0, 0, 'px', {
      emitting: false, speed: { min: 40, max: 170 }, lifespan: 450, gravityY: 260,
      scale: { start: 1.4, end: 0 },
    }).setDepth(8);

    // 시작 영웅 2명 자동 배치
    const k = this.makeHero('knight', 'C');
    const r = this.makeHero('ranger', 'C');
    this.roster.push(k, r);
    this.floors[1].hero = k; k.floor = 1;
    this.floors[0].hero = r; r.floor = 0;

    this.buildTower();
    this.buildHud();
    this.buildPanel();
    this.refreshUi();
    this.toast('영웅을 누르면 레벨업, 빈 칸(+)을 누르면 배치');
  }

  // ---------- 데이터 ----------
  makeHero(cls, grade) {
    const c = CLASSES[cls], m = gradeOf(grade).mult;
    const hp = Math.ceil(c.hp * m);
    return { id: this.heroSeq++, cls, grade, lvl: 1, atk: Math.ceil(c.atk * m), maxHp: hp, hp, cd: 0, floor: -1 };
  }
  levelCost(h) { return Math.round(30 * Math.pow(1.3, h.lvl - 1)); }
  expandCost() { return [0, 0, 200, 500][this.floors.length] ?? Infinity; }
  coreCost() { return 80 * this.coreLvl; }
  coreAtk() { return 4 + this.coreLvl * 4; }
  rowOf(f) { return CORE_ROW - this.floors.length + f; }          // f === floors.length → 코어층
  footY(f) { return TOP + this.rowOf(f) * FH + FH - 22; }

  // ---------- 타워 ----------
  buildTower() {
    this.roomObjs.forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); });
    this.roomObjs = [];
    const add = (o) => { this.roomObjs.push(o); return o; };

    for (let r = 0; r < ROWS; r++) {
      const isCore = r === CORE_ROW;
      const f = r - (CORE_ROW - this.floors.length);
      const y0 = TOP + r * FH;
      if (!isCore && f < 0) {
        // 아직 짓지 않은 층
        add(this.add.rectangle(0, y0, W, FH - 6, 0x0d0a14).setOrigin(0));
        add(this.add.text(W / 2, y0 + FH / 2 - 3, '🔒 미개방 층', { ...TEXT, fontSize: '16px', color: '#6c6478' }).setOrigin(0.5));
        continue;
      }
      drawRoom(this, r, isCore ? FR.wall2 : FR.wall).forEach(add);
      const label = isCore ? 'CORE' : `${this.floors.length - f}F`;
      add(this.add.text(W / 2, y0 + 4, label, { ...TEXT, fontSize: '13px', color: '#ffe8a3', strokeThickness: 3 }).setOrigin(0.5, 0));
      if (isCore) {
        this.coreSprite = add(this.add.image(CORE_X, y0 + FH - 20, 'td', FR.core).setScale(4).setOrigin(0.5, 1).setDepth(4));
        this.tweens.add({ targets: this.coreSprite, alpha: 0.75, duration: 700, yoyo: true, repeat: -1 });
      } else {
        this.floors[f].ui = this.buildSlot(f, add);
      }
    }
  }

  buildSlot(f, add) {
    const fl = this.floors[f], y = this.footY(f), ui = {};
    if (!fl.hero) {
      ui.plus = add(this.add.rectangle(HERO_X, y - 24, 46, 46, 0xffffff, 0.08).setStrokeStyle(2, 0xffe8a3, 0.7).setDepth(5));
      add(this.add.text(HERO_X, y - 24, '+', { ...TEXT, fontSize: '28px', color: '#ffe8a3' }).setOrigin(0.5).setDepth(5));
      ui.plus.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openRoster(f));
      this.tweens.add({ targets: ui.plus, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
      return ui;
    }
    const h = fl.hero, gc = gradeOf(h.grade).color;
    ui.shadow = add(this.add.ellipse(HERO_X, y, 40, 10, 0x000000, 0.35).setDepth(4));
    ui.sprite = add(this.add.image(HERO_X, y, 'td', FR[h.cls]).setScale(S).setOrigin(0.5, 1).setDepth(5));
    ui.sprite.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openHero(f));
    this.tweens.add({ targets: ui.sprite, y: y - 3, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    ui.badge = add(this.add.text(HERO_X - 26, y - 80, h.grade, { ...TEXT, fontSize: '13px', color: hex(gc), strokeThickness: 3 }).setDepth(6));
    ui.lvl = add(this.add.text(HERO_X + 4, y - 80, 'Lv' + h.lvl, { ...TEXT, fontSize: '12px', strokeThickness: 3 }).setDepth(6));
    ui.hpBg = add(this.add.rectangle(HERO_X - 22, y - 44 - 12, 44, 5, 0x000000).setOrigin(0, 0.5).setDepth(6));
    ui.hpBar = add(this.add.rectangle(HERO_X - 22, y - 44 - 12, 44, 5, 0x51cf66).setOrigin(0, 0.5).setDepth(6));
    this.updateHeroBar(f, ui);
    return ui;
  }

  updateHeroBar(f, ui = this.floors[f].ui) {
    const h = this.floors[f].hero;
    if (!h || !ui || !ui.hpBar) return;
    const r = Math.max(0, h.hp / h.maxHp);
    ui.hpBar.width = 44 * r;
    ui.hpBar.fillColor = r > 0.5 ? 0x51cf66 : r > 0.25 ? 0xfcc419 : 0xff6b6b;
    ui.lvl.setText('Lv' + h.lvl);
  }

  // ---------- HUD / 패널 ----------
  buildHud() {
    this.add.rectangle(0, 0, W, TOP - 4, 0x1c1526).setOrigin(0).setDepth(10);
    this.waveText = this.add.text(14, 10, '', { ...TEXT, fontSize: '20px', color: '#ffd43b' }).setDepth(11);
    this.goldText = this.add.text(14, 40, '', { ...TEXT, fontSize: '18px', color: '#ffe066' }).setDepth(11);
    this.gemText = this.add.text(140, 40, '', { ...TEXT, fontSize: '18px', color: '#74c0fc' }).setDepth(11);
    this.add.text(270, 12, '코어', { ...TEXT, fontSize: '14px' }).setDepth(11);
    this.add.rectangle(270, 36, 196, 14, 0x000000).setOrigin(0, 0.5).setDepth(11);
    this.coreBar = this.add.rectangle(272, 36, 192, 10, 0x4fd1c5).setOrigin(0, 0.5).setDepth(11);
    this.coreText = this.add.text(368, 36, '', { ...TEXT, fontSize: '11px', strokeThickness: 3 }).setOrigin(0.5).setDepth(12);
    this.toastText = this.add.text(W / 2, 72, '', { ...TEXT, fontSize: '14px', color: '#ced4da', strokeThickness: 3 })
      .setOrigin(0.5).setDepth(11);
  }

  buildPanel() {
    this.add.rectangle(0, PANEL_Y, W, H - PANEL_Y, 0x1c1526).setOrigin(0).setDepth(10);
    this.add.rectangle(0, PANEL_Y, W, 3, 0xd9a75b).setOrigin(0).setDepth(10);
    const y1 = PANEL_Y + 44, y2 = PANEL_Y + 118;
    this.btnWave = makeButton(this, 170, y1, 316, 58, '', () => this.startWave(), 0xc92a2a, 22).setDepth(11);
    this.btnSpeed = makeButton(this, 400, y1, 128, 58, '', () => this.toggleSpeed(), 0x495057, 20).setDepth(11);
    this.btnSummon = makeButton(this, 84, y2, 148, 62, '', () => this.summon(), 0x7048e8, 16).setDepth(11);
    this.btnExpand = makeButton(this, 240, y2, 148, 62, '', () => this.expand(), 0x2b8a3e, 16).setDepth(11);
    this.btnCore = makeButton(this, 396, y2, 148, 62, '', () => this.upgradeCore(), 0x1971c2, 16).setDepth(11);
  }

  refreshUi() {
    this.waveText.setText(this.inWave ? `웨이브 ${this.wave}` : `다음: 웨이브 ${this.wave + 1}${(this.wave + 1) % 5 === 0 ? ' 👑' : ''}`);
    this.goldText.setText(`💰 ${this.gold}`);
    this.gemText.setText(`💎 ${this.gems}`);
    const r = Math.max(0, this.coreHp / this.coreMax);
    this.coreBar.width = 192 * r;
    this.coreBar.fillColor = r > 0.5 ? 0x4fd1c5 : r > 0.25 ? 0xfcc419 : 0xff6b6b;
    this.coreText.setText(`${Math.ceil(this.coreHp)} / ${this.coreMax}`);

    this.btnWave.setLabel(this.inWave ? '⚔ 전투 중...' : `⚔ 웨이브 ${this.wave + 1} 시작`).setEnabled(!this.inWave && !this.over);
    this.btnSpeed.setLabel(`⏩ x${this.speed}`);
    this.btnSummon.setLabel(`영웅 소환\n💎 ${SUMMON_COST}`).setEnabled(this.gems >= SUMMON_COST);
    const ec = this.expandCost();
    this.btnExpand.setLabel(ec === Infinity ? '층 확장\n최대' : `층 확장\n💰 ${ec}`)
      .setEnabled(!this.inWave && ec !== Infinity && this.gold >= ec);
    this.btnCore.setLabel(`코어 강화 Lv${this.coreLvl}\n💰 ${this.coreCost()}`).setEnabled(this.gold >= this.coreCost());
  }

  toast(msg) {
    this.toastText.setText(msg).setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 2200, duration: 500 });
  }

  // ---------- 행동 ----------
  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.tweens.timeScale = this.speed;
    this.time.timeScale = this.speed;
    this.refreshUi();
  }

  startWave() {
    if (this.inWave || this.over) return;
    this.closeModal();
    this.wave += 1;
    this.inWave = true;
    const kinds = Object.keys(ENEMIES).filter((k) => ENEMIES[k].from <= this.wave);
    const count = 4 + this.wave * 2;
    this.spawnQueue = Array.from({ length: count }, () => Phaser.Utils.Array.GetRandom(kinds));
    if (this.wave % 5 === 0) this.spawnQueue.push(this.wave % 10 === 0 ? 'demon' : 'cyclops');
    this.spawnTimer = 0.5;
    this.banner(`WAVE ${this.wave}`, '#ff8787');
    this.refreshUi();
  }

  spawnEnemy(kind) {
    const boss = kind === 'cyclops' || kind === 'demon';
    const base = boss ? { name: kind === 'demon' ? '악마 군주' : '외눈 거인', hp: 26, spd: 24, dmg: 18 } : ENEMIES[kind];
    const hp = Math.ceil(base.hp * Math.pow(1.17, this.wave - 1) * (boss ? 10 : 1));
    const y = this.footY(0);
    const sprite = this.add.image(DOOR_R, y, 'td', FR[kind]).setScale(boss ? 4.5 : S).setOrigin(0.5, 1).setFlipX(true).setDepth(6);
    const barBg = this.add.rectangle(0, 0, 34, 4, 0x000000).setOrigin(0, 0.5).setDepth(7);
    const bar = this.add.rectangle(0, 0, 34, 4, 0xff6b6b).setOrigin(0, 0.5).setDepth(7);
    const e = {
      kind, boss, f: 0, x: DOOR_R, hp, maxHp: hp, spd: base.spd, dmg: base.dmg + Math.floor(this.wave / 2),
      gold: boss ? 40 + this.wave * 2 : 3 + Math.floor(this.wave / 2), atkCd: 0, alive: true,
      sprite, barBg, bar, bob: Math.random() * 6,
    };
    sprite.setAlpha(0);
    this.tweens.add({ targets: sprite, alpha: 1, duration: 200 });
    if (boss) { this.banner('BOSS!', '#ff6b6b'); this.cameras.main.shake(300, 0.008); }
    this.enemies.push(e);
  }

  summon() {
    if (this.gems < SUMMON_COST) return this.toast('💎가 부족해요 (웨이브 클리어 보상)');
    this.gems -= SUMMON_COST;
    const n = Math.random();
    const grade = GRADES.find((g) => n < g.p).g;
    const cls = Phaser.Utils.Array.GetRandom(Object.keys(CLASSES));
    const h = this.makeHero(cls, grade);
    this.roster.push(h);
    this.refreshUi();
    this.showSummon(h);
  }

  expand() {
    const c = this.expandCost();
    if (this.inWave || this.gold < c) return;
    this.gold -= c;
    this.floors.unshift({ hero: null });
    this.roster.forEach((h) => { if (h.floor >= 0) h.floor += 1; });
    this.buildTower();
    this.refreshUi();
    this.toast('새 층이 열렸어요! 영웅을 배치하세요');
    this.cameras.main.flash(200, 120, 255, 160);
  }

  upgradeCore() {
    const c = this.coreCost();
    if (this.gold < c) return;
    this.gold -= c;
    this.coreLvl += 1;
    this.coreMax += 20;
    this.coreHp = Math.min(this.coreMax, this.coreHp + 40);
    this.burst(CORE_X, this.footY(this.floors.length) - 30, 0x4fd1c5, 20);
    this.toast(`코어 Lv${this.coreLvl} · 공격력 ${this.coreAtk()}`);
    this.refreshUi();
  }

  deploy(h, f) {
    if (h.hp <= 0) return this.toast('부상당한 영웅은 웨이브가 끝나면 회복돼요');
    this.floors[f].hero = h;
    h.floor = f;
    h.cd = 0.3;
    this.closeModal();
    this.buildTower();
    this.burst(HERO_X, this.footY(f) - 24, gradeOf(h.grade).color, 14);
  }

  undeploy(f) {
    const h = this.floors[f].hero;
    if (!h) return;
    h.floor = -1;
    this.floors[f].hero = null;
    this.closeModal();
    this.buildTower();
  }

  levelUp(f) {
    const h = this.floors[f].hero, c = this.levelCost(h);
    if (this.gold < c) return this.toast('골드가 부족해요');
    this.gold -= c;
    h.lvl += 1;
    h.atk = Math.ceil(h.atk * 1.18);
    h.maxHp = Math.ceil(h.maxHp * 1.12);
    h.hp = h.maxHp;
    this.burst(HERO_X, this.footY(f) - 24, 0xffd43b, 16);
    this.updateHeroBar(f);
    this.refreshUi();
    this.openHero(f);
  }

  // ---------- 전투 ----------
  update(time, delta) {
    if (this.over || !this.inWave) return;
    const dt = Math.min(0.05, delta / 1000) * this.speed;

    // 스폰
    if (this.spawnQueue.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy(this.spawnQueue.shift());
        this.spawnTimer = Math.max(0.55, 1.3 - this.wave * 0.04);
      }
    }

    // 영웅 공격
    this.floors.forEach((fl, f) => {
      const h = fl.hero;
      if (!h || h.hp <= 0) return;
      h.cd -= dt;
      if (h.cd > 0) return;
      const c = CLASSES[h.cls];
      const target = this.enemies
        .filter((e) => e.alive && e.f === f && e.x - HERO_X <= c.range)
        .sort((a, b) => a.x - b.x)[0];
      if (!target) return;
      h.cd = c.cd;
      this.heroAttack(h, f, target);
    });

    // 코어 공격
    this.coreCd -= dt;
    if (this.coreCd <= 0) {
      const cf = this.floors.length;
      const t = this.enemies.filter((e) => e.alive && e.f === cf).sort((a, b) => a.x - b.x)[0];
      if (t) {
        this.coreCd = 0.9;
        this.shoot(CORE_X, this.footY(cf) - 40, t, 0x4fd1c5, this.coreAtk());
      }
    }

    // 적 이동 / 공격
    for (const e of [...this.enemies]) {
      if (!e.alive) continue;
      e.atkCd -= dt;
      const fl = this.floors[e.f];
      let stopX = -Infinity;
      if (fl && fl.hero && fl.hero.hp > 0) stopX = HERO_X + (e.boss ? 44 : 34);
      if (!fl) stopX = CORE_X + 46;

      if (e.x > stopX) {
        e.x = Math.max(stopX, e.x - e.spd * dt);
      } else if (e.atkCd <= 0) {
        e.atkCd = 1;
        this.tweens.add({ targets: e.sprite, x: e.x - 8, duration: 70, yoyo: true });
        if (fl) this.damageHero(e.f, e.dmg);
        else { this.damageCore(e.dmg * 2); this.killEnemy(e, false); continue; }
      }

      // 왼쪽 문 → 아래층
      if (fl && e.x <= DOOR_L) {
        e.f += 1;
        e.x = DOOR_R;
        e.sprite.y = this.footY(e.f);
        e.sprite.setAlpha(0);
        this.tweens.add({ targets: e.sprite, alpha: 1, duration: 180 });
      }

      e.bob += dt * 10;
      e.sprite.x = e.x;
      e.sprite.y = this.footY(e.f) - Math.abs(Math.sin(e.bob)) * 3;
      const w = e.boss ? 50 : 34, by = e.sprite.y - e.sprite.displayHeight - 6;
      e.barBg.setPosition(e.x - w / 2, by).setSize(w, 4);
      e.bar.setPosition(e.x - w / 2, by).setSize(w * Math.max(0, e.hp / e.maxHp), 4);
    }

    if (!this.spawnQueue.length && !this.enemies.length) this.waveClear();
  }

  heroAttack(h, f, target) {
    const c = CLASSES[h.cls], ui = this.floors[f].ui, y = this.footY(f) - 26;
    if (ui && ui.sprite) this.tweens.add({ targets: ui.sprite, scaleX: S * 1.15, duration: 60, yoyo: true });
    if (c.melee) {
      const slash = this.add.image(target.x - 10, y, 'td', FR.sword).setScale(S).setDepth(8).setAngle(-60);
      this.tweens.add({ targets: slash, angle: 60, alpha: 0, duration: 160, onComplete: () => slash.destroy() });
      this.damageEnemy(target, h.atk, c.color);
    } else {
      this.shoot(HERO_X + 16, y, target, c.color, h.atk, c.splash);
    }
    if (c.heal) {
      this.floors.forEach((fl, i) => {
        const o = fl.hero;
        if (o && o.hp > 0) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.05); this.updateHeroBar(i); }
      });
      this.coreHp = Math.min(this.coreMax, this.coreHp + 1);
      this.refreshUi();
    }
  }

  shoot(x, y, target, color, dmg, splash) {
    const b = this.add.image(x, y, 'bolt').setTint(color).setScale(1.5).setDepth(8);
    const tx = target.x, ty = target.sprite.y - 24;
    const dur = Phaser.Math.Distance.Between(x, y, tx, ty) / 0.7;
    this.tweens.add({
      targets: b, x: tx, y: ty, angle: 360, duration: Math.max(80, dur),
      onComplete: () => {
        b.destroy();
        if (splash) {
          this.burst(tx, ty, color, 10);
          this.enemies.filter((e) => e.alive && e.f === target.f && Math.abs(e.x - tx) <= splash)
            .forEach((e) => this.damageEnemy(e, e === target ? dmg : Math.ceil(dmg * 0.6), color));
        } else if (target.alive) {
          this.damageEnemy(target, dmg, color);
        }
      },
    });
  }

  damageEnemy(e, dmg, color) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.sprite.setTintFill(0xffffff);
    this.time.delayedCall(60, () => e.sprite.active && e.sprite.clearTint());
    this.popup(e.x, e.sprite.y - e.sprite.displayHeight - 10, String(dmg), '#ffffff', 14);
    if (e.hp <= 0) this.killEnemy(e, true, color);
  }

  killEnemy(e, reward, color = 0xffffff) {
    e.alive = false;
    this.enemies = this.enemies.filter((x) => x !== e);
    this.burst(e.x, e.sprite.y - 20, e.boss ? 0xff6b6b : color, e.boss ? 40 : 12);
    e.sprite.destroy(); e.bar.destroy(); e.barBg.destroy();
    if (reward) {
      this.gold += e.gold;
      this.popup(e.x, e.sprite.y - 40, `+${e.gold}G`, '#ffe066', 15);
      if (Math.random() < 0.05 || e.boss) {
        const g = e.boss ? 10 : 1;
        this.gems += g;
        this.popup(e.x, e.sprite.y - 60, `+${g}💎`, '#74c0fc', 15);
      }
      if (e.boss) this.cameras.main.shake(300, 0.01);
      this.refreshUi();
    }
  }

  damageHero(f, dmg) {
    const fl = this.floors[f], h = fl.hero;
    if (!h) return;
    h.hp -= dmg;
    const ui = fl.ui;
    if (ui && ui.sprite) {
      ui.sprite.setTintFill(0xff6b6b);
      this.time.delayedCall(80, () => ui.sprite.active && ui.sprite.clearTint());
    }
    this.popup(HERO_X, this.footY(f) - 70, `-${dmg}`, '#ff8787', 14);
    if (h.hp <= 0) {
      h.hp = 0;
      h.floor = -1;
      fl.hero = null;
      this.burst(HERO_X, this.footY(f) - 24, 0xff6b6b, 24);
      this.toast(`${CLASSES[h.cls].name}이(가) 쓰러졌어요! 웨이브가 끝나면 회복돼요`);
      this.buildTower();
    } else {
      this.updateHeroBar(f);
    }
  }

  damageCore(dmg) {
    this.coreHp -= dmg;
    this.cameras.main.shake(200, 0.012);
    this.cameras.main.flash(120, 255, 60, 60);
    if (this.coreSprite) {
      this.coreSprite.setTintFill(0xff6b6b);
      this.time.delayedCall(100, () => this.coreSprite.active && this.coreSprite.clearTint());
    }
    this.refreshUi();
    if (this.coreHp <= 0) this.gameOver();
  }

  waveClear() {
    this.inWave = false;
    const boss = this.wave % 5 === 0;
    const gems = boss ? 20 : 5;
    this.gems += gems;
    this.roster.forEach((h) => { h.hp = h.maxHp; });
    this.buildTower();
    const best = Math.max(this.wave, Number(localStorage.getItem('towerkeeper-best') || 0));
    localStorage.setItem('towerkeeper-best', best);
    this.banner(boss ? 'BOSS CLEAR!' : 'CLEAR!', '#8ce99a');
    this.toast(`웨이브 ${this.wave} 클리어! 💎 +${gems} · 영웅 전원 회복`);
    this.refreshUi();
  }

  gameOver() {
    this.over = true;
    this.inWave = false;
    this.refreshUi();
    const best = Math.max(this.wave - 1, Number(localStorage.getItem('towerkeeper-best') || 0));
    localStorage.setItem('towerkeeper-best', best);
    const m = this.openModal(380, 300, '💥 코어 파괴');
    m.add(this.add.text(W / 2, m.top + 90, `웨이브 ${this.wave}에서 함락\n최고 기록: 웨이브 ${best}`,
      { ...TEXT, fontSize: '20px', align: 'center', lineSpacing: 8 }).setOrigin(0.5));
    m.add(makeButton(this, W / 2, m.top + 220, 220, 60, '다시 하기', () => this.scene.restart(), 0xc92a2a, 22));
    m.shade.removeAllListeners();
  }

  // ---------- 연출 ----------
  burst(x, y, color, n) {
    this.fx.setParticleTint(color);
    this.fx.explode(n, x, y);
  }

  popup(x, y, msg, color, size = 16) {
    const t = this.add.text(x, y, msg, { ...TEXT, fontSize: size + 'px', color, strokeThickness: 3 }).setOrigin(0.5).setDepth(9);
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  banner(msg, color) {
    const t = this.add.text(W / 2, TOP + 2.5 * FH, msg, { ...TEXT, fontSize: '48px', color, strokeThickness: 8 })
      .setOrigin(0.5).setDepth(15).setScale(0);
    this.tweens.add({ targets: t, scale: 1, duration: 250, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 300, onComplete: () => t.destroy() });
  }

  // ---------- 모달 ----------
  openModal(w, h, title) {
    this.closeModal();
    const top = H / 2 - h / 2;
    const c = this.add.container(0, 0).setDepth(30);
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.closeModal());
    const panel = this.add.rectangle(W / 2, H / 2, w, h, 0x2b2238).setStrokeStyle(3, 0xd9a75b).setInteractive();
    const t = this.add.text(W / 2, top + 26, title, { ...TEXT, fontSize: '22px', color: '#ffd43b' }).setOrigin(0.5);
    c.add([shade, panel, t]);
    c.top = top;
    c.shade = shade;
    this.modal = c;
    return c;
  }

  closeModal() {
    if (this.modal) { this.modal.destroy(); this.modal = null; }
  }

  openRoster(f) {
    const list = this.roster.filter((h) => h.floor < 0)
      .sort((a, b) => gradeOf(b.grade).mult - gradeOf(a.grade).mult || b.lvl - a.lvl);
    const rows = Math.max(1, Math.ceil(Math.min(list.length, 12) / 4));
    const m = this.openModal(440, 120 + rows * 130 + (list.length > 12 ? 24 : 0), `${this.floors.length - f}F 에 배치할 영웅`);
    if (!list.length) {
      m.add(this.add.text(W / 2, m.top + 150, '배치할 영웅이 없어요.\n💎로 영웅을 소환하세요!',
        { ...TEXT, fontSize: '18px', align: 'center' }).setOrigin(0.5));
      return;
    }
    list.slice(0, 12).forEach((h, i) => {
      const x = W / 2 - 150 + (i % 4) * 100, y = m.top + 120 + Math.floor(i / 4) * 130;
      const card = heroCard(this, x, y, h);
      card.bg.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.deploy(h, f));
      m.add(card);
    });
    if (list.length > 12) {
      m.add(this.add.text(W / 2, m.top + 120 + rows * 130 - 20, `외 ${list.length - 12}명`, { ...TEXT, fontSize: '13px' }).setOrigin(0.5));
    }
  }

  openHero(f) {
    const h = this.floors[f].hero;
    if (!h) return;
    const c = CLASSES[h.cls], g = gradeOf(h.grade);
    const m = this.openModal(400, 420, `${g.g}등급 ${c.name}`);
    const spr = this.add.image(W / 2, m.top + 120, 'td', FR[h.cls]).setScale(6);
    const ring = this.add.circle(W / 2, m.top + 120, 56, g.color, 0.18).setStrokeStyle(3, g.color);
    m.add([ring, spr]);
    const info = [
      `레벨  ${h.lvl}`,
      `공격  ${h.atk}${c.splash ? ' (범위)' : ''}`,
      `체력  ${Math.ceil(h.hp)} / ${h.maxHp}`,
      `사거리 ${c.range}`,
      c.desc,
    ];
    m.add(this.add.text(W / 2, m.top + 245, info.join('\n'), { ...TEXT, fontSize: '16px', align: 'center', lineSpacing: 6, strokeThickness: 3 })
      .setOrigin(0.5));
    const cost = this.levelCost(h);
    const up = makeButton(this, W / 2 - 90, m.top + 370, 160, 54, `레벨업\n💰 ${cost}`, () => this.levelUp(f), 0x2b8a3e, 16)
      .setEnabled(this.gold >= cost);
    const off = makeButton(this, W / 2 + 90, m.top + 370, 160, 54, '배치 해제', () => this.undeploy(f), 0x868e96, 16)
      .setEnabled(!this.inWave);
    m.add([up, off]);
  }

  showSummon(h) {
    const c = CLASSES[h.cls], g = gradeOf(h.grade);
    const m = this.openModal(360, 360, '영웅 소환!');
    const ring = this.add.circle(W / 2, H / 2 - 30, 10, g.color, 0.3).setStrokeStyle(4, g.color);
    const spr = this.add.image(W / 2, H / 2 - 30, 'td', FR[h.cls]).setScale(0);
    const txt = this.add.text(W / 2, H / 2 + 70, `${g.g}등급 ${c.name}`, { ...TEXT, fontSize: '26px', color: hex(g.color) })
      .setOrigin(0.5).setAlpha(0);
    const sub = this.add.text(W / 2, H / 2 + 104, `공격 ${h.atk} · 체력 ${h.maxHp}`, { ...TEXT, fontSize: '15px' })
      .setOrigin(0.5).setAlpha(0);
    m.add([ring, spr, txt, sub]);
    this.tweens.add({ targets: ring, radius: 64, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: spr, scale: 6, duration: 350, delay: 150, ease: 'Back.easeOut' });
    this.tweens.add({ targets: [txt, sub], alpha: 1, delay: 400, duration: 250 });
    this.time.delayedCall(200, () => this.burst(W / 2, H / 2 - 30, g.color, g.g === 'S' ? 60 : g.g === 'A' ? 36 : 18));
    if (g.g === 'S' || g.g === 'A') this.cameras.main.flash(250, 255, 220, 255);
  }
}

// ---------------------------------------------------------------------------
// 공용 그리기 함수
function drawRoom(scene, r, wallFrame) {
  const y0 = TOP + r * FH;
  const objs = [];
  objs.push(scene.add.tileSprite(0, y0, W, FH - 6, 'td', wallFrame).setOrigin(0).setTileScale(S));
  objs.push(scene.add.rectangle(0, y0, W, FH - 6, 0x000000, 0.28).setOrigin(0));
  objs.push(scene.add.tileSprite(0, y0 + FH - 6 - 20, W, 20, 'td', FR.ground).setOrigin(0).setTileScale(S));
  objs.push(scene.add.image(DOOR_L, y0 + FH - 26, 'td', FR.door).setScale(S).setOrigin(0.5, 1));
  objs.push(scene.add.image(DOOR_R, y0 + FH - 26, 'td', FR.door).setScale(S).setOrigin(0.5, 1).setFlipX(true));
  objs.push(scene.add.rectangle(0, y0 + FH - 6, W, 6, 0x0d0a14).setOrigin(0));
  return objs;
}

function heroCard(scene, x, y, h) {
  const g = gradeOf(h.grade), c = CLASSES[h.cls];
  const card = scene.add.container(x, y);
  card.bg = scene.add.rectangle(0, 0, 92, 120, 0x3b3049).setStrokeStyle(3, g.color);
  const spr = scene.add.image(0, -18, 'td', FR[h.cls]).setScale(S);
  const gr = scene.add.text(-40, -56, h.grade, { ...TEXT, fontSize: '15px', color: hex(g.color), strokeThickness: 3 });
  const nm = scene.add.text(0, 22, `${c.name} Lv${h.lvl}`, { ...TEXT, fontSize: '12px', strokeThickness: 3 }).setOrigin(0.5);
  const st = scene.add.text(0, 42, `공격 ${h.atk}`, { ...TEXT, fontSize: '11px', color: '#ced4da', strokeThickness: 2 }).setOrigin(0.5);
  card.add([card.bg, spr, gr, nm, st]);
  if (h.hp <= 0) {
    spr.setTint(0x555555);
    card.add(scene.add.text(0, -18, '부상', { ...TEXT, fontSize: '14px', color: '#ff8787' }).setOrigin(0.5));
  }
  return card;
}

function makeButton(scene, x, y, w, h, label, onClick, color, size = 18) {
  const c = scene.add.container(x, y);
  const shadow = scene.add.rectangle(0, 4, w, h, 0x000000, 0.4);
  const bg = scene.add.rectangle(0, 0, w, h, color).setStrokeStyle(2, 0xffffff, 0.35);
  const txt = scene.add.text(0, 0, label, { ...TEXT, fontSize: size + 'px', align: 'center', strokeThickness: 3 }).setOrigin(0.5);
  c.add([shadow, bg, txt]);
  c.enabled = true;
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerdown', () => {
    if (!c.enabled) return;
    scene.tweens.add({ targets: c, scale: 0.93, duration: 60, yoyo: true });
    onClick();
  });
  c.setLabel = (s) => { txt.setText(s); return c; };
  c.setEnabled = (b) => { c.enabled = b; c.setAlpha(b ? 1 : 0.45); return c; };
  return c;
}

window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#14101c',
  antialias: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, GameScene],
});
