/**
 * 《雨夜兵城》正式版核心战斗引擎 v1.0 (CombatCore)
 * 实装全套定稿设计：
 * - 单手剑4段(斜劈->拧腰平横砍->垫步穿心刺->飞燕旋斩)、拳铠5段(含高鞭腿)、长枪3段、重锤2段
 * - 三种闪避随机触发(压身幻影闪 / 战术前滚翻 / 燕子抄水旋闪)：底层18帧与无敌帧100%恒定，防连重伪随机，完美闪避必出燕子抄水
 * - 接入局外 SaveSystem 养成加成、护心灯免死爆燃、连携录解锁、旧物志4信物掉落、主副连携伤害统计与抖音高光事件记录
 */
(function (global) {
  'use strict';

  const { FEEL_CONFIG, WEAPONS, LINK_SKILLS, ENEMY_TYPES, PERK_POOL, CHAPTER1_SCROLL, CHAPTER1_ROOMS } = global.GameData;
  const DT = 1 / 60;

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  class CappedPool {
    constructor(limit, factory) {
      this.limit = limit;
      this.items = [];
      for (let i = 0; i < limit; i++) {
        const item = factory();
        item.active = false;
        item.age = 0;
        this.items.push(item);
      }
    }
    acquire() {
      let oldest = this.items[0];
      for (let i = 0; i < this.limit; i++) {
        const it = this.items[i];
        if (!it.active) { it.active = true; it.age = 0; return it; }
        if (it.age > oldest.age) oldest = it;
      }
      oldest.age = 0;
      return oldest;
    }
    clear() {
      for (const it of this.items) it.active = false;
    }
  }

  class InputBuffer {
    constructor() {
      this.timers = {};
      this.held = { left: false, right: false, up: false, down: false, attack: false, jump: false };
      this.attackHoldFrames = 0;
    }
    press(key) {
      this.timers[key] = key === 'jump'
        ? (FEEL_CONFIG.jumpBufferFrames || FEEL_CONFIG.inputBufferFrames)
        : FEEL_CONFIG.inputBufferFrames;
      if (key in this.held) this.held[key] = true;
    }
    release(key) {
      if (key in this.held) this.held[key] = false;
    }
    has(key) { return (this.timers[key] || 0) > 0; }
    consume(key) {
      if ((this.timers[key] || 0) > 0) { this.timers[key] = 0; return true; }
      return false;
    }
    tick(freezeDefenseBuffer) {
      for (const k in this.timers) {
        if (this.timers[k] > 0) {
          if (freezeDefenseBuffer && (k === 'dodge' || k === 'parry' || k === 'switch') && this.timers[k] <= 2) {
            continue;
          }
          this.timers[k]--;
        }
      }
      if (this.held.attack) this.attackHoldFrames++;
      else this.attackHoldFrames = 0;
    }
  }

  class HitstopManager {
    constructor() { this.frozen = new Map(); }
    freeze(entity, frames) {
      const scaled = Math.max(0, Math.round(frames * FEEL_CONFIG.hitstopMul));
      if (scaled <= 0) return;
      this.frozen.set(entity, Math.max(this.frozen.get(entity) || 0, scaled));
    }
    isFrozen(entity) { return (this.frozen.get(entity) || 0) > 0; }
    getRemaining(entity) { return this.frozen.get(entity) || 0; }
    tick() {
      for (const [ent, f] of this.frozen.entries()) {
        if (f <= 1) this.frozen.delete(ent);
        else this.frozen.set(ent, f - 1);
      }
    }
  }

  class CombatWorld {
    constructor() {
      this.input = new InputBuffer();
      this.hitstop = new HitstopManager();

      this.particles = new CappedPool(60, () => ({ x: 0, y: 0, vx: 0, vy: 0, size: 4, color: '#111', life: 0, maxLife: 1 }));
      this.popups = new CappedPool(20, () => ({ x: 0, y: 0, vy: 0, text: '', color: '#fff', scale: 1, life: 0, maxLife: 1 }));
      // 一剑可同时扫中场内 15 个敌人，给每处命中和仍在消散的剑光各留位置。
      this.slashes = new CappedPool(32, () => ({ x: 0, y: 0, w: 1, h: 1, facing: 1, color: '#fff', gold: false, crimson: false, fxType: 'diag_down', tag: null, age: 0, life: 0, maxLife: 1 }));
      this.afterimages = new CappedPool(12, () => ({ x: 0, y: 0, facing: 1, spriteKey: 'G_RUN1', life: 0, maxLife: 1, explodeTimer: 0 }));

      this.mode = 'home'; // 'home' | 'chapter' | 'sandbox'
      this.difficulty = 'normal'; // 'normal' | 'nightmare'
      this.roomWidth = 21;
      this.arenaLeft = 1.8;
      this.arenaRight = 19.5;
      this.zoneState = 'explore'; // 'explore' | 'locked'
      this.groundY = 2.95;
      this.platforms = [];
      this.obstacles = [];
      this.enemies = [];
      this.decoys = [];
      this.hazards = [];
      this.boss = null;
      this.toasts = [];
      this.voiceFakeCues = [];

      this.camera = {
        x: 10, prevX: 10, zoom: 1, targetZoom: 1, zoomPulse: 0,
        shakeX: 0, shakeY: 0, shakeMag: 0, shakeFrames: 0,
        trauma: 0, kickX: 0, kickY: 0,
        lookahead: 1.4, dirHoldFrames: 0, lastMoveDir: 1
      };
      this.lastHitPoint = null;
      this.bulletTimeFrames = 0;
      this.slowMoFrames = 0;
      this.paused = false;
      this.storyOverlayActive = false;
      this.frameCount = 0;
      this.runTimerFrames = 0;

      this.combo = 0;
      this.comboTimer = 0;
      this.maxCombo = 0;
      this.totalKills = 0;
      this.linkTriggers = 0;
      this.perfectDodges = 0;
      this.dmgStats = { main: 0, sub: 0, link: 0 };
      this.bestHighlight = '后林提灯破阵 · 刀刀入肉';
      this.newRelicsThisRun = [];
      this.settlementReward = { coins: 0, shards: 0, settled: false };

      this.roomIndex = 0;
      this.waveIndex = 0;
      this.waveDelay = 0;
      this.draftState = null;
      this.victoryState = false;
      this.deadState = false;

      this._initPlayer();
    }

    _initPlayer() {
      const mods = global.SaveSystem ? global.SaveSystem.getCombatModifiers() : {
        bonusHp: 0, bonusPerfectDodgeFrames: 0, execHealRatio: 0.08, poiseMul: 1, speedMul: 1, hasLanternShield: false
      };
      this.mods = mods;
      const maxHp = 100 + mods.bonusHp;

      this.player = {
        x: 3.4, y: this.groundY, prevX: 3.4, prevY: this.groundY,
        vx: 0, vy: 0,
        w: 0.85, h: 1.72,
        facing: 1,
        hp: maxHp, maxHp: maxHp,
        lanternShieldReady: mods.hasLanternShield,
        onGround: true,
        coyoteTimer: 0,
        jumpHoldTimer: 0,
        state: 'idle',
        stateFrame: 0,
        weapons: ['sword', null],
        activeSlot: 0,
        currentMove: null,
        currentMoveKey: null,
        hitTargets: new Set(),
        chargeFrames: 0,
        dodgeDir: 1,
        dodgeStyle: 'phantom', // 'phantom' | 'roll' | 'swallow'
        lastDodgeStyle: '',
        postDodgeTimer: 0,
        invincibleTimer: 0,
        perfectCounterBuff: false,
        lastHitLandedTimer: 0,
        lastMoveWasFinisher: false,
        linkCooldowns: { 0: 0, 1: 0 },
        lastLinkTimer: 0,
        lastLinkSlot: -1,
        flashFrames: 0,
        perks: new Set(),
        parryCooldown: 0,
        parryPerfect: false,
        delayFinisherArmed: false,
        delayFinisherTimer: 0,
        lastMoveKeyUsed: null,
        squashX: 1, squashY: 1, squashVx: 0, squashVy: 0,
        landCushionFrames: 0,
        lungeRemain: 0, lungeFrames: 0,
        footstepTimer: 0
      };
    }

    get activeWeaponId() {
      return this.player.weapons[this.player.activeSlot] || 'sword';
    }

    get secondaryWeaponId() {
      return this.player.weapons[1 - this.player.activeSlot];
    }

    enterHome() {
      this.mode = 'home';
      this.enemies = [];
      this.decoys = [];
      this.hazards = [];
      this.boss = null;
      this.draftState = null;
      this.victoryState = false;
      this.deadState = false;
      this._initPlayer();
    }

    startMode(mode, options = {}) {
      this.mode = mode;
      this.difficulty = options.difficulty || this.difficulty || 'normal';
      this.paused = false;
      this.enemies = [];
      this.decoys = [];
      this.hazards = [];
      this.boss = null;
      this.draftState = null;
      this.victoryState = false;
      this.deadState = false;
      this.particles.clear();
      this.popups.clear();
      this.slashes.clear();
      this.afterimages.clear();
      this.combo = 0;
      this.maxCombo = 0;
      this.totalKills = 0;
      this.linkTriggers = 0;
      this.perfectDodges = 0;
      this.dmgStats = { main: 0, sub: 0, link: 0 };
      this.bestHighlight = '后林初试锋芒 · 斩散群影';
      this.newRelicsThisRun = [];
      this.settlementReward = { coins: 0, shards: 0, settled: false };
      this.runTimerFrames = 0;

      const keepSub = (this.player && this.player.weapons[1]) || 'fist';
      this._initPlayer();

      if (mode === 'sandbox') {
        this.player.weapons = ['sword', keepSub];
        this.roomWidth = 22;
        this.arenaLeft = 1.8;
        this.arenaRight = this.roomWidth - 1.5;
        this.zoneState = 'locked';
        this.platforms = [
          { x: 4.5, y: 2.35, w: 4.2, style: 'wooden_trestle' },
          { x: 13.8, y: 2.35, w: 4.2, style: 'wooden_trestle' }
        ];
        this.obstacles = [{ x: 9.8, w: 1.25, h: 1.0, kind: 'stone_wall' }];
        this.spawnEnemy('dagger_thief', 13.5);
        this.spawnEnemy('iron_shield', 16.8);
        this.pushToast('木桩试炼场：J 四段剑招 / L 闪避 / I 招架弹反 / U 换兵连携');
      } else {
        this.player.weapons = ['sword', options.bonusSubWeapon || null];
        if (options.bonusSubWeapon) {
          this.pushToast(`借名器助阵：开局已携带副兵器【${WEAPONS[options.bonusSubWeapon].name}】！`, '#F6C177');
        }
        this._initChapterScroll();
      }
    }

    _initChapterScroll() {
      const scroll = CHAPTER1_SCROLL;
      this.roomIndex = 0;
      this.roomWidth = scroll.totalWidth;
      this.arenaLeft = 1.8;
      this.arenaRight = this.roomWidth - 1.5;
      this.zoneState = 'explore';
      this.platforms = scroll.zones.flatMap(z => (z.platforms || []).map(p => ({ ...p })));
      this.obstacles = scroll.zones.flatMap(z => (z.obstacles || []).map(o => ({ ...o })));
      this.enemies = [];
      this.decoys = [];
      this.hazards = [];
      this.boss = null;
      this.voiceFakeCues = [];
      this.player.x = 3.2;
      this.player.y = this.groundY;
      this.player.prevX = 3.2;
      this.player.prevY = this.groundY;
      this.player.vx = 0;
      this.player.vy = 0;
      this.camera.x = 10;
      this.camera.prevX = 10;
      this.waveIndex = 0;
      this.waveDelay = 16;
      this.pushToast('提灯入后林！向右奔跑过桥推进，踏入敌阵即触发封锁战 →', '#F6C177');
    }

    loadChapterRoom(idx) {
      this.roomIndex = idx;
      const room = CHAPTER1_ROOMS[idx];
      this.roomWidth = room.width;
      this.platforms = room.platforms.map(p => ({ ...p }));
      this.enemies = [];
      this.decoys = [];
      this.hazards = [];
      this.boss = null;
      this.voiceFakeCues = [];
      this.player.x = 3.2;
      this.player.y = this.groundY;
      this.player.prevX = 3.2;
      this.player.prevY = this.groundY;
      this.player.vx = 0;
      this.player.vy = 0;
      this.waveIndex = 0;
      this.waveDelay = 22;

      this.pushToast(`${room.title} — ${room.subtitle}`);
      if (room.ambientVoice) {
        this.pushToast(`【志怪】${room.ambientVoice}`, '#E8A29B');
      }
      if (room.isBossRoom) {
        this.spawnBoss();
      }
    }

    pushToast(text, color) {
      this.toasts.push({ text, color: color || '#F6C177', life: 210 });
      if (this.toasts.length > 3) this.toasts.shift();
    }

    setSecondaryWeapon(wId) {
      this.player.weapons[1] = wId;
      // 沙盒试炼场下拉切换副兵器时，顺手把当前手持兵器同步切到副槽，立即可见可用
      if (this.mode === 'sandbox') {
        this.player.activeSlot = 1;
        this.player.state = this.player.onGround ? 'idle' : 'jump';
        this.player.currentMove = null;
        this.pushToast(`已切换手持副兵器【${WEAPONS[wId].name}】！按 U/E 可切回单手剑打连携`, '#F6C177');
      } else {
        this.pushToast(`装备副兵器【${WEAPONS[wId].name}】！攻击命中后 0.25 秒内按 U/E 触发连携`, '#F6C177');
      }
    }

    spawnEnemy(typeId, x) {
      if (this.enemies.length >= 15) return null;
      const cfg = ENEMY_TYPES[typeId];
      if (!cfg) return null;
      const hpMul = (this.mode === 'chapter' && this.difficulty === 'nightmare') ? 1.75 : 1.0;
      const maxHp = Math.round(cfg.hp * hpMul);
      const spawnX = clamp(x !== undefined ? x : (this.arenaRight - 3.0), this.arenaLeft + 0.5, this.arenaRight - 0.5);
      const spawnY = cfg.isFlying ? (this.groundY + (cfg.hoverHeight || 2.65)) : this.groundY;
      const e = {
        typeId,
        cfg,
        name: cfg.name,
        x: spawnX, y: spawnY, prevX: spawnX, prevY: spawnY,
        vx: 0, vy: 0,
        w: cfg.w, h: cfg.h,
        facing: -1,
        hp: maxHp, maxHp: maxHp,
        poise: cfg.maxPoise, maxPoise: cfg.maxPoise,
        shieldBrokenTimer: 0,
        state: 'chase',
        stateFrame: 0,
        stunDuration: 0,
        flashFrames: 0,
        hasToken: false,
        hasDealtHit: false,
        attackKind: 'normal',
        bombExploded: false,
        // —— 生态位 AI 的一次性状态 ——
        flankTarget: undefined,
        flanking: false,
        flankCd: 0,
        isFlankLead: false,
        startledTimer: 0,
        burstLeft: 0,
        shieldHits: 0,
        readHits: 0,
        blinkCd: 0,
        repositionCd: 0,
        fastComboLeft: 0,
        counterRush: false,
        backstab: false,
        heavyIai: false,
        leapBack: false
      };
      this.enemies.push(e);
      return e;
    }

    spawnBoss() {
      const hpMul = (this.mode === 'chapter' && this.difficulty === 'nightmare') ? 1.68 : 1.0;
      const maxHp = Math.round(980 * hpMul);
      const bossX = clamp(this.arenaRight - 3.6, this.arenaLeft + 4.0, this.arenaRight - 2.0);
      this.boss = {
        id: 'boss_red_bride',
        name: this.difficulty === 'nightmare' ? '噩梦·红衣女鬼' : '红衣女鬼',
        hp: maxHp, maxHp: maxHp,
        poise: 70, maxPoise: 70,
        phase: 1,
        x: bossX, y: this.groundY, prevX: bossX, prevY: this.groundY,
        vx: 0, vy: 0,
        w: 0.96, h: 1.88,
        facing: -1,
        state: 'idle',
        stateFrame: 0,
        stunDuration: 0,
        umbrellaOpen: true,
        comboHitsTaken: 0,
        lastMove: '',
        flashFrames: 0,
        hasDealtHit: false,
        // 招式参数
        diveTargetX: 10,
        sleeveReach: 6.2,
        shadowStep: 0,
        shadowParryCount: 0,
        arrayBeat: 0,
        ghostTrails: []
      };
    }

    revivePlayer() {
      this.deadState = false;
      this.player.hp = this.player.maxHp;
      this.player.invincibleTimer = 180;
      this.player.state = 'idle';
      this.addShake(6, 12);
      this.pushToast('添油续灯：满血复活 + 3 秒真无敌！', '#F6C177');
    }

    giveUpToSettlement() {
      this.deadState = false;
      const baseCoins = Math.max(25, this.roomIndex * 22 + this.totalKills * 3);
      const baseShards = this.roomIndex >= 3 ? 1 : 0;
      this.settlementReward = { coins: baseCoins, shards: baseShards, isDefeat: true, settled: false };
      this.victoryState = true;
    }

    selectDraftOption(opt) {
      if (!this.draftState) return;
      if (this.draftState.type === 'weapon') {
        this.setSecondaryWeapon(opt.id);
      } else if (this.draftState.type === 'perk') {
        this.player.perks.add(opt.id);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.35));
        this.pushToast(`习得心法【${opt.name}】并回复 35% 生命！`, '#F6C177');
      }
      this.draftState = null;
      if (this.mode === 'chapter') {
        this.pushToast('整备完毕！向右继续奔跑推进下一境 →', '#7CE38B');
      }
    }

    refreshDraftByAd() {
      if (!this.draftState || this.draftState.type !== 'perk') return;
      const shuffled = [...PERK_POOL].filter(p => !this.player.perks.has(p.id)).sort(() => Math.random() - 0.5);
      this.draftState.options = shuffled.slice(0, 3);
      this.pushToast('激励视频完成：已刷新金色心法！', '#9CCFD8');
    }

    getEffectiveTimeScale() {
      if (this.mode === 'home' || this.paused || this.storyOverlayActive || this.draftState || this.victoryState || this.deadState) {
        return 0;
      }
      let scale = FEEL_CONFIG.timeScale;
      if (this.bulletTimeFrames > 0) scale *= FEEL_CONFIG.bulletTimeScale;
      else if (this.slowMoFrames > 0) scale *= 0.35;
      return scale;
    }

    tick() {
      global.SoundFX.resetFrameBudget();
      if (this.mode === 'home' || this.paused || this.storyOverlayActive || this.draftState || this.victoryState || this.deadState) {
        return;
      }

      this.frameCount++;
      this.runTimerFrames++;
      this._snapshotPrevPositions();

      if (this.bulletTimeFrames > 0) this.bulletTimeFrames--;
      if (this.slowMoFrames > 0) this.slowMoFrames--;

      this.input.tick(this.hitstop.isFrozen(this.player));
      this.hitstop.tick();

      if (this.combo > 0) {
        this.comboTimer--;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      if (FEEL_CONFIG.assistCombo) {
        this._runAssistInput();
      }

      if (!this.hitstop.isFrozen(this.player)) {
        this._tickPlayer();
      }

      this._assignEnemyTokens();
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.flashFrames > 0) e.flashFrames--;
        if (!this.hitstop.isFrozen(e)) {
          this._tickEnemy(e);
        }
        if (e.hp <= 0 && e.state !== 'bomb_fly') {
          this._onEnemyKilled(e);
          this.enemies.splice(i, 1);
        } else if (e.state === 'bomb_fly' && e.bombExploded) {
          this._onEnemyKilled(e);
          this.enemies.splice(i, 1);
        }
      }

      this._tickHazards();

      // 学声鬼背后的无影假分身
      for (let i = this.decoys.length - 1; i >= 0; i--) {
        const d = this.decoys[i];
        d.life--;
        if (d.life === 10 && Math.abs(this.player.x - d.x) < 1.15 && Math.abs(this.player.y - d.y) < 1.5) {
          this._damagePlayer(6, d.facing);
        }
        if (d.life <= 0) this.decoys.splice(i, 1);
      }

      if (this.boss) {
        if (this.boss.flashFrames > 0) this.boss.flashFrames--;
        if (!this.hitstop.isFrozen(this.boss)) {
          this._tickBoss(this.boss);
        }
        if (this.boss && this.boss.hp <= 0) {
          this._onBossKilled();
        }
      }

      if (this.mode === 'chapter') {
        this._tickChapterFlow();
      }

      this._tickPoolsAndCamera();
    }

    _snapshotPrevPositions() {
      this.player.prevX = this.player.x;
      this.player.prevY = this.player.y;
      this.camera.prevX = this.camera.x;
      for (const e of this.enemies) { e.prevX = e.x; e.prevY = e.y; }
      if (this.boss) { this.boss.prevX = this.boss.x; this.boss.prevY = this.boss.y; }
    }

    _runAssistInput() {
      const p = this.player;
      if (!this.input.held.attack) return;
      if (this._findExecutableTarget()) {
        this.input.press('attack');
        return;
      }
      if (p.state === 'attack' && p.currentMove) {
        if (p.currentMove.isFinisher && p.lastHitLandedTimer > 0 && p.weapons[1] && p.linkCooldowns[1 - p.activeSlot] <= 0) {
          this.input.press('switch');
          return;
        }
        const cw = p.currentMove.comboWindow;
        if (cw && p.stateFrame >= cw[0] && p.stateFrame <= cw[1]) {
          this.input.press('attack');
        }
      } else if (p.state === 'idle' || p.state === 'run') {
        this.input.press('attack');
      }
    }

    _tickPlayer() {
      const p = this.player;
      if (p.flashFrames > 0) p.flashFrames--;
      if (p.invincibleTimer > 0) p.invincibleTimer--;
      if (p.postDodgeTimer > 0) p.postDodgeTimer--;
      if (p.lastHitLandedTimer > 0) p.lastHitLandedTimer--;
      if (p.lastLinkTimer > 0) p.lastLinkTimer--;
      if (p.linkCooldowns[0] > 0) p.linkCooldowns[0]--;
      if (p.linkCooldowns[1] > 0) p.linkCooldowns[1]--;

      // 停顿变招倒计时：打得越慢，派生的窗口越短，超时就回落普通连段
      if (p.delayFinisherTimer > 0) {
        p.delayFinisherTimer--;
        if (p.delayFinisherTimer <= 0) p.delayFinisherArmed = false;
      }

      if (p.onGround) p.coyoteTimer = FEEL_CONFIG.coyoteFrames;
      else if (p.coyoteTimer > 0) p.coyoteTimer--;

      const moveDir = (this.input.held.right ? 1 : 0) - (this.input.held.left ? 1 : 0);

      if (p.weapons[1] && this.input.has('switch')) {
        const canSwitch = p.state === 'idle' || p.state === 'run' || p.state === 'jump' ||
          (p.state === 'attack' && (p.lastHitLandedTimer > 0 || p.stateFrame >= (p.currentMove.cancelFrom || 8)));
        if (canSwitch) {
          this.input.consume('switch');
          this._performWeaponSwitch(moveDir);
          return;
        }
      }

      if (this.input.has('dodge')) {
        const canDodge = p.state === 'idle' || p.state === 'run' || p.state === 'jump' || p.state === 'charge' ||
          this._canDefenseCancel();
        if (canDodge) {
          this.input.consume('dodge');
          this._startDodge(moveDir);
          return;
        }
      }

      // 独立招架键（I / 鼠标右键）
      if (this.input.has('parry') && p.state !== 'parry' && p.parryCooldown <= 0) {
        const canParry = p.state === 'idle' || p.state === 'run' || p.state === 'charge' ||
          this._canDefenseCancel();
        if (canParry) {
          this.input.consume('parry');
          this._startParry();
          return;
        }
      }
      if (p.parryCooldown > 0) p.parryCooldown--;

      switch (p.state) {
        case 'idle':
        case 'run':
          this._handleGroundMove(moveDir);
          if (this._tryJump()) return;
          if (this._tryStartAttackOrCharge(moveDir)) return;
          break;

        case 'jump':
          this._handleAirMove(moveDir);
          if (p.jumpHoldTimer > 0) {
            p.jumpHoldTimer--;
            if (!this.input.held.jump && p.vy > 0) {
              p.vy *= 0.48;
              p.jumpHoldTimer = 0;
            }
          }
          if (this.input.consume('attack')) {
            if (this.input.held.down) this._startMove('plunge', moveDir);
            else this._startMove('air1', moveDir);
            return;
          }
          break;

        case 'parry':
          this._tickParryState();
          break;

        case 'charge': {
          p.stateFrame++;
          p.chargeFrames++;
          p.vx *= 0.7;
          if (moveDir !== 0) p.facing = moveDir;
          const need1 = p.perks.has('quick_charge') ? 14 : 24;
          const need2 = p.perks.has('quick_charge') ? 29 : 48;
          if (p.chargeFrames === need1 || p.chargeFrames === need2) {
            global.SoundFX.playCopperChime();
            if (p.chargeFrames === need2) global.SoundFX.duckAmbience(0.35, 0.5);
          }
          if (!this.input.held.attack) {
            if (p.chargeFrames >= need2) this._startMove('charge2', moveDir);
            else if (p.chargeFrames >= need1) this._startMove('charge1', moveDir);
            else this._startMove('light1', moveDir);
          }
          break;
        }

        case 'attack':
          this._tickAttackState(moveDir);
          break;

        case 'dodge':
          this._tickDodgeState();
          break;

        case 'execute':
          this._tickExecuteState();
          break;

        case 'hurt':
          p.stateFrame++;
          p.vx *= 0.85;
          if (p.stateFrame >= 15) p.state = p.onGround ? 'idle' : 'jump';
          break;
      }

      this._integratePlayerPhysics();
    }

    _canDefenseCancel() {
      const p = this.player;
      if (p.state !== 'attack' || !p.currentMove) return false;
      const m = p.currentMove;
      // 1) 前摇尚未出刀：随时允许闪避/招架紧急救命
      if (p.stateFrame < m.startup) return true;
      // 2) 已经命中目标：忽略 cancelFrom，顿帧后即可秒取消后摇
      if (p.hitTargets && p.hitTargets.size > 0) return true;
      // 3) 挥空：保留后摇博弈，达到 cancelFrom 后可取消
      return p.stateFrame >= (m.cancelFrom || 6);
    }

    _triggerSquash(sx, sy) {
      const p = this.player;
      p.squashX = sx;
      p.squashY = sy;
      p.squashVx = 0;
      p.squashVy = 0;
    }

    // 落地屈膝缓冲：固定 9 帧（落地冲击越大越短），比 squash 弹簧的 3 帧
    // 回弹更能看清“卸力”这一拍，又不会拖慢手感。
    _landBufferActive() {
      return (this.player.landCushionFrames || 0) > 0;
    }

    _spawnFootSplash(x, y, count, dirX) {
      for (let i = 0; i < count; i++) {
        const pt = this.particles.acquire();
        pt.x = x + (Math.random() - 0.5) * 0.35;
        pt.y = y + 0.05;
        const spread = dirX ? (dirX * (1.8 + Math.random() * 2.8)) : ((Math.random() - 0.5) * 4.2);
        pt.vx = spread;
        pt.vy = 1.6 + Math.random() * 2.6;
        pt.size = 2.2 + Math.random() * 2.4;
        pt.color = 'rgba(210, 220, 224, 0.72)';
        pt.life = 10 + Math.floor(Math.random() * 7);
        pt.maxLife = pt.life;
      }
    }

    _handleGroundMove(moveDir) {
      const p = this.player;
      const wpn = WEAPONS[this.activeWeaponId];
      const maxSpd = FEEL_CONFIG.runMaxSpeed * (wpn.speedMul || 1.0) * this.mods.speedMul;

      if (moveDir !== 0) {
        const turning = (p.vx * moveDir) < 0;
        if (turning && Math.abs(p.vx) > maxSpd * 0.55) {
          this._spawnFootSplash(p.x, p.y, 3, -moveDir);
          this._triggerSquash(1.10, 0.92);
        }
        p.facing = moveDir;
        const frames = turning ? FEEL_CONFIG.runTurnFrames : FEEL_CONFIG.runAccelFrames;
        const step = maxSpd / Math.max(1, frames);
        p.vx = clamp(p.vx + moveDir * step, -maxSpd, maxSpd);
        p.state = 'run';
        if (p.footstepTimer > 0) p.footstepTimer--;
        else if (Math.abs(p.vx) > maxSpd * 0.45) {
          p.footstepTimer = 14;
          global.SoundFX.playFootstep(false);
        }
      } else {
        p.vx *= 0.62;
        if (Math.abs(p.vx) < 0.15) p.vx = 0;
        p.state = 'idle';
        p.footstepTimer = 0;
      }
    }

    _handleAirMove(moveDir) {
      const p = this.player;
      const maxSpd = FEEL_CONFIG.runMaxSpeed * this.mods.speedMul;
      const inApex = Math.abs(p.vy) < (FEEL_CONFIG.apexVyThreshold || 2.2);
      const accelDiv = inApex ? 4.1 : 5.0;
      if (moveDir !== 0) {
        p.facing = moveDir;
        p.vx = clamp(p.vx + moveDir * (maxSpd / accelDiv), -maxSpd, maxSpd);
      } else {
        p.vx *= 0.92;
      }
    }

    _tryJump() {
      const p = this.player;
      if (!this.input.has('jump')) return false;
      if (p.onGround || p.coyoteTimer > 0) {
        this.input.consume('jump');
        if (this.input.held.down && p.y > this.groundY + 0.1) {
          p.y -= 0.18;
          p.onGround = false;
          p.coyoteTimer = 0;
          p.state = 'jump';
          return true;
        }
        p.vy = FEEL_CONFIG.jumpVelocity;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpHoldTimer = FEEL_CONFIG.variableJumpHoldFrames;
        p.state = 'jump';
        this._triggerSquash(0.84, 1.18);
        this._spawnFootSplash(p.x, p.y, 4, 0);
        global.SoundFX.playFootstep(false);
        return true;
      }
      return false;
    }

    _tryStartAttackOrCharge(moveDir) {
      const p = this.player;
      if (!FEEL_CONFIG.assistCombo && this.input.held.attack && this.input.attackHoldFrames >= 10 && p.onGround) {
        this.input.consume('attack');
        p.state = 'charge';
        p.stateFrame = 0;
        p.chargeFrames = 10;
        return true;
      }
      if (this.input.consume('attack')) {
        const execTarget = this._findExecutableTarget();
        if (execTarget) {
          this._startExecute(execTarget);
          return true;
        }

        // —— 方向派生：指哪打哪，不用等打完前 3 段 ——
        const wpn = WEAPONS[this.activeWeaponId];
        // ↑ + J：挑空技（按住上方向）
        if (this.input.held.up && wpn.moves.launcher) {
          this._startMove('launcher', moveDir);
          return true;
        }
        // 跑动中 + J：突进技（有速度才算奔跑）
        if (Math.abs(p.vx) > FEEL_CONFIG.runMaxSpeed * 0.55 && wpn.moves.runAtk) {
          this._startMove('runAtk', moveDir);
          return true;
        }
        // 停顿变招：上一段后松手停了半拍再按 J
        if (p.delayFinisherArmed && p.delayFinisherTimer > 0 && wpn.moves.delayFinisher) {
          p.delayFinisherArmed = false;
          p.delayFinisherTimer = 0;
          this._startMove('delayFinisher', moveDir);
          return true;
        }

        if (p.postDodgeTimer > 0) this._startMove('dashAtk', moveDir);
        else this._startMove('light1', moveDir);
        return true;
      }
      return false;
    }

    _findExecutableTarget() {
      const p = this.player;
      for (const e of this.enemies) {
        const ratio = e.hp / e.maxHp;
        const canExec = e.cfg.isElite ? ratio <= 0.18 : (ratio <= 0.18 && (e.shieldBrokenTimer > 0 || p.perfectCounterBuff));
        if (canExec && Math.abs(e.x - p.x) <= 3.0 && Math.abs(e.y - p.y) <= 1.8) {
          return e;
        }
      }
      return null;
    }

    _startExecute(target) {
      const p = this.player;
      p.state = 'execute';
      p.stateFrame = 0;
      p.execTarget = target;
      p.invincibleTimer = 36;
      p.facing = target.x >= p.x ? 1 : -1;
      p.x = clamp(target.x - p.facing * 0.95, this.arenaLeft, this.arenaRight);
      p.vx = 0; p.vy = 0;
      this.hitstop.freeze(target, 28);
      this.camera.targetZoom = 1.14;
    }

    _tickExecuteState() {
      const p = this.player;
      p.stateFrame++;
      if (p.stateFrame === 14 && p.execTarget && p.execTarget.hp > 0) {
        const t = p.execTarget;
        t.hp = 0;
        const heal = Math.round(p.maxHp * this.mods.execHealRatio);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.hitstop.freeze(p, 10);
        this.slowMoFrames = 16;
        this.addShake(9, 14);
        const swordExecute = this.activeWeaponId === 'sword';
        const cut = this._spawnSlash(p.x + p.facing * 1.1, p.y + 0.95, 3.0, 1.3, p.facing, '#D6453A', true, true, 'iaido_line', swordExecute ? 'sword' : null, swordExecute ? 19 : 11);
        if (swordExecute) {
          cut.bladeX = p.x; cut.bladeY = p.y;
          this._spawnSwordImpact(t);
        }
        this._spawnPopup(t.x, t.y + 1.8, '斩·处决!', '#F6C177', 1.45);
        this._spawnPopup(p.x, p.y + 2.0, `+${heal}`, '#7CE38B', 1.1);
        this.bestHighlight = `一剑处决【${t.name}】· 滴血不沾`;
        global.SoundFX.playHit('finisher', this.combo + 6);
      }
      if (p.stateFrame >= 30) {
        this.camera.targetZoom = 1.0;
        p.state = p.onGround ? 'idle' : 'jump';
      }
    }

    // 三种闪避随机触发（防连续重复伪随机 + 完美闪避固定触发「燕子抄水」）
    _pickRandomDodgeStyle(isPerfect) {
      const p = this.player;
      if (isPerfect) {
        p.lastDodgeStyle = 'swallow';
        return 'swallow'; // 完美闪避必出燕子抄水·背身擦刃慢放！
      }
      const weighted = [
        { id: 'phantom', w: 40 }, // 压身幻影水墨闪 40%
        { id: 'roll',    w: 30 }, // 贴地战术前滚翻 30%
        { id: 'swallow', w: 30 }  // 燕子抄水旋身闪 30%
      ].filter(it => it.id !== p.lastDodgeStyle);

      const totalW = weighted.reduce((s, it) => s + it.w, 0);
      let r = Math.random() * totalW;
      for (const it of weighted) {
        r -= it.w;
        if (r <= 0) {
          p.lastDodgeStyle = it.id;
          return it.id;
        }
      }
      p.lastDodgeStyle = weighted[0].id;
      return weighted[0].id;
    }

    _startDodge(moveDir) {
      const p = this.player;
      if (moveDir !== 0) p.facing = moveDir;
      p.dodgeDir = p.facing;
      p.state = 'dodge';
      p.stateFrame = 0;
      p.currentMove = null;

      const isPerfect = this._checkPerfectDodgeTrigger();
      p.dodgeStyle = this._pickRandomDodgeStyle(isPerfect);

      if (p.perks.has('afterimage')) {
        const img = this.afterimages.acquire();
        img.x = p.x; img.y = p.y; img.facing = p.facing;
        img.spriteKey = p.dodgeStyle === 'swallow' ? 'D06' : 'G_RUN1';
        img.life = 26; img.maxLife = 26; img.explodeTimer = 24;
      }

      if (isPerfect) {
        this.bulletTimeFrames = FEEL_CONFIG.bulletTimeFrames;
        p.invincibleTimer = 28;
        this.perfectDodges++;
        if (this.activeWeaponId === 'sword') p.perfectCounterBuff = true;
        if (p.perks.has('copper_ring')) { p.linkCooldowns[0] = 0; p.linkCooldowns[1] = 0; }
        this._spawnPopup(p.x, p.y + 2.15, '燕子抄水 · 完美闪反!', '#9CCFD8', 1.38);
        this.bestHighlight = '燕子抄水 · 极限擦刃完美闪避反击';
        global.SoundFX.playPerfectDodge();
      } else {
        const labelMap = { phantom: '幻影闪', roll: '前滚翻', swallow: '燕子抄水' };
        this._spawnPopup(p.x, p.y + 1.9, labelMap[p.dodgeStyle], 'rgba(226,234,248,0.65)', 0.85);
        global.SoundFX.playWhiff();
      }
    }

    _checkPerfectDodgeTrigger() {
      const p = this.player;
      const win = FEEL_CONFIG.perfectDodgeWindow + this.mods.bonusPerfectDodgeFrames;
      for (const e of this.enemies) {
        const dist = Math.abs(e.x - p.x);
        if (dist > e.cfg.range + 1.8) continue;
        if (e.state === 'active') return true;
        if (e.state === 'startup' && (e.cfg.startup - e.stateFrame) <= win) return true;
      }
      if (this.boss) {
        const b = this.boss;
        const distB = Math.abs(b.x - p.x);
        if (b.state === 'umbrella_thrust_hit' && distB < 5.0) return true;
        if (b.state === 'umbrella_thrust_warn' && (22 - b.stateFrame) <= win && distB < 6.0) return true;
        if (b.state === 'sleeve_whip_hit' && distB < b.sleeveReach + 0.8) return true;
        if (b.state === 'sleeve_whip_warn' && (26 - b.stateFrame) <= win && distB < b.sleeveReach + 1.0) return true;
        if (b.state === 'sky_dive_hit' && distB < 2.8) return true;
        if (b.state === 'shadow_dance_hit' && distB < 3.4) return true;
        if (b.state === 'shadow_dance_warn' && (20 - b.stateFrame) <= win && distB < 4.2) return true;
      }
      return false;
    }

    // 三种闪避严格共享同一套 18 帧位移与无敌判定！
    _tickDodgeState() {
      const p = this.player;
      p.stateFrame++;
      const spd = (FEEL_CONFIG.dodgeDistance / FEEL_CONFIG.dodgeTotalFrames) * 60;
      p.vx = p.dodgeDir * spd * (1 - p.stateFrame / (FEEL_CONFIG.dodgeTotalFrames * 1.4));

      const ghostStep = p.dodgeStyle === 'phantom' ? 2 : 4;
      if (p.stateFrame % ghostStep === 0) {
        const img = this.afterimages.acquire();
        img.x = p.x; img.y = p.y; img.facing = p.facing;
        img.spriteKey = p.dodgeStyle === 'roll' ? 'D04' : p.dodgeStyle === 'swallow' ? 'D06' : 'G_RUN1';
        img.life = p.dodgeStyle === 'phantom' ? 14 : 9;
        img.maxLife = img.life;
        img.explodeTimer = 0;
      }
      if (p.stateFrame >= FEEL_CONFIG.dodgeTotalFrames) {
        p.vx *= 0.3;
        p.postDodgeTimer = 11;
        p.state = p.onGround ? 'idle' : 'jump';
      }
    }

    _performWeaponSwitch(moveDir) {
      const p = this.player;
      const fromId = this.activeWeaponId;
      const nextSlot = 1 - p.activeSlot;
      const toId = p.weapons[nextSlot];
      if (!toId) return;

      const canLink = p.lastHitLandedTimer > 0 && p.linkCooldowns[nextSlot] <= 0;
      p.activeSlot = nextSlot;

      if (canLink) {
        const key = `${fromId}->${toId}`;
        const linkMove = LINK_SKILLS[key] || WEAPONS[toId].moves.charge1;
        const isPerfect = p.lastMoveWasFinisher || p.perks.has('copper_ring');
        p.linkCooldowns[nextSlot] = 180;
        p.lastHitLandedTimer = 0;
        p.invincibleTimer = Math.max(p.invincibleTimer, 10);
        this.linkTriggers++;

        if (global.SaveSystem && global.SaveSystem.recordLinkTriggered(key)) {
          this.pushToast(`【连携录】首次点亮招式「${linkMove.name}」！返村可领 150 铜钱`, '#7CE38B');
        }

        this._startCustomMove(linkMove, moveDir, { isLink: true, isPerfectLink: isPerfect });
        this._spawnPopup(p.x, p.y + 2.2, (isPerfect ? '★完美连携·' : '连携·') + linkMove.name, '#F6C177', isPerfect ? 1.4 : 1.2);
        if (isPerfect) {
          this.slowMoFrames = 12;
          this.bestHighlight = `完美换兵连携【${linkMove.name}】一击破阵`;
          global.SoundFX.playCopperChime();
        }

        if (p.lastLinkTimer > 0 && p.lastLinkSlot !== nextSlot) {
          p.lastLinkTimer = 0;
          this._triggerDualWeaponBurst();
        } else {
          p.lastLinkTimer = 180;
          p.lastLinkSlot = nextSlot;
        }
      } else {
        p.state = p.onGround ? 'idle' : 'jump';
        this._spawnPopup(p.x, p.y + 1.9, `切换：${WEAPONS[toId].name}`, '#E6EEF8', 0.95);
        global.SoundFX.playWhiff();
      }
    }

    _triggerDualWeaponBurst() {
      const p = this.player;
      this.addShake(9, 14);
      this._spawnPopup(p.x, p.y + 2.65, '✦ 双兵合击 ✦', '#EB6F92', 1.5);
      this._spawnSlash(p.x, p.y + 1.0, 5.5, 2.2, p.facing, '#F6C177', true, false, 'whirl_ring');
      this.dmgStats.link += 32;
      for (const e of this.enemies) {
        if (Math.abs(e.x - p.x) <= 4.5) {
          this._applyDamageToEnemy(e, 32, 45, 'heavy_push', 1.8 * Math.sign(e.x - p.x || p.facing), 32, true);
        }
      }
      if (this.boss && Math.abs(this.boss.x - p.x) <= 5.5) {
        this._applyDamageToBoss(34, true);
      }
    }

    _startMove(moveKey, moveDir) {
      const wpn = WEAPONS[this.activeWeaponId];
      const move = wpn.moves[moveKey] || wpn.moves.light1;
      this._startCustomMove(move, moveDir, { moveKey });
    }

    _startCustomMove(move, moveDir, flags = {}) {
      const p = this.player;
      if (moveDir !== 0) p.facing = moveDir;

      p.lungeRemain = 0;
      p.lungeFrames = 0;
      const snapTarget = this._findNearestTargetInFront(FEEL_CONFIG.lungeSearchRange || 3.4);
      if (snapTarget && move.lunge) {
        if ((snapTarget.x - p.x) * p.facing > 0) {
          const dist = Math.abs(snapTarget.x - p.x) - 1.05;
          if (dist > 0) {
            p.lungeRemain = p.facing * Math.min(dist, move.lunge * FEEL_CONFIG.lungeBonus);
            p.lungeFrames = Math.max(2, Math.min(4, move.startup || 3));
          }
        }
      }

      p.state = 'attack';
      p.stateFrame = 0;
      p.currentMove = move;
      p.currentMoveKey = flags.moveKey || move.id;
      p.isCurrentLink = !!flags.isLink;
      p.isPerfectLink = !!flags.isPerfectLink;
      p.slashSpawned = false;
      p.hitTargets.clear();

      if (move.jumpUp) {
        p.vy = move.jumpUp;
        p.onGround = false;
      }
      if (move.zoom) this.camera.targetZoom = move.zoom;
      global.SoundFX.playWhiff(this.activeWeaponId);
    }

    _findNearestTargetInFront(maxDist) {
      const p = this.player;
      let best = null, bestDist = maxDist;
      for (const e of this.enemies) {
        const dx = (e.x - p.x) * p.facing;
        if (dx >= -0.3 && dx < bestDist && Math.abs(e.y - p.y) < 1.8) {
          bestDist = dx; best = e;
        }
      }
      if (!best && this.boss) {
        const dx = (this.boss.x - p.x) * p.facing;
        if (dx >= -0.5 && dx < bestDist) best = this.boss;
      }
      return best;
    }

    _tickAttackState(moveDir) {
      const p = this.player;
      const m = p.currentMove;
      const speedBoost = (p.perks.has('rapid_flurry') && !m.isFinisher) ? 1.2 : 1.0;
      p.stateFrame += speedBoost;
      const f = Math.floor(p.stateFrame);

      const activeStart = m.startup;
      const activeEnd = m.startup + m.active;
      const total = activeEnd + m.recovery;

      // 平滑前摇吸附：把单帧瞬移分摊到 2~4 帧内缓动贴近
      if (p.lungeFrames > 0 && Math.abs(p.lungeRemain) > 0.001) {
        const take = p.lungeFrames === 1 ? p.lungeRemain : p.lungeRemain * 0.52;
        p.x = clamp(p.x + take, this.arenaLeft, this.arenaRight);
        p.lungeRemain -= take;
        p.lungeFrames--;
      }

      if (m.plungeSpeed && !p.onGround) {
        p.vy = -m.plungeSpeed;
        p.vx = 0;
      } else if (m.dash && f >= activeStart - 1 && f <= activeEnd) {
        p.vx = p.facing * (m.dash / Math.max(1, m.active)) * 60 * 0.48;
      } else {
        p.vx *= p.onGround ? 0.65 : 0.92;
      }

      // 独立分层水墨刀光触发（普通白 / 完美连携暖金 / 照影反击朱红），视觉宽度与前向判定框对齐
      if (!p.slashSpawned && f >= activeStart) {
        p.slashSpawned = true;
        const wpn = WEAPONS[this.activeWeaponId];
        const hb = m.hitbox;
        const atkBox = this.getPlayerAttackBox(m);
        const visW = Math.max(hb.w, (atkBox.right - atkBox.left) * 0.94);
        const visCx = (atkBox.left + atkBox.right) * 0.5;
        const isCrimson = p.perfectCounterBuff;
        const isGold = p.isPerfectLink || m.isFinisher;
        const sword = this.activeWeaponId === 'sword';
        const cut = this._spawnSlash(
          visCx,
          p.y + hb.y,
          visW,
          hb.h * 1.08,
          p.facing,
          isCrimson ? '#D6453A' : isGold ? '#F6C177' : wpn.color,
          isGold,
          isCrimson,
          m.fxType || 'diag_down',
          this.activeWeaponId,
          sword ? 19 : 11
        );
        if (sword) {
          cut.bladeX = p.x; cut.bladeY = p.y;
          p.swordSlashId = cut.spawnId;
        }
      }

      if (f >= activeStart && f < activeEnd) {
        this._checkPlayerAttackHits(m);
      }

      if (m.comboWindow && m.nextCombo && f >= m.comboWindow[0] && f <= m.comboWindow[1]) {
        if (this.input.consume('attack')) {
          // 连段自由回头：反方向 + J => 立刻拧腰砍背后
          const wpn = WEAPONS[this.activeWeaponId];
          const wantBackturn = moveDir !== 0 && moveDir === -p.facing && wpn.moves.backturn;
          if (wantBackturn) {
            p.facing = moveDir;
            this._startMove('backturn', moveDir);
            this._spawnPopup(p.x, p.y + 2.0, '回身斩!', '#9CCFD8', 1.0);
          } else {
            this._startMove(m.nextCombo, moveDir);
          }
          return;
        }
      }

      if (m.plungeSpeed && p.onGround && f < activeEnd) {
        p.stateFrame = activeEnd;
        this.addShake(m.onHit.shake, 10);
      }

      if (f >= total) {
        // 停顿变招装填：一段连招自然收招、玩家没在窗口里接上下一段
        // （接了就会在上面 return），此刻就是「停半拍」的起点。
        // 注意不能写成 f > comboWindow[1]：comboWindow 上界常等于 total，
        // 那样窗口是空集，永远装填不上。
        if (m.nextCombo && p.onGround) {
          p.delayFinisherArmed = true;
          p.delayFinisherTimer = FEEL_CONFIG.delayFinisherWindowMax;
        }
        this.camera.targetZoom = 1.0;
        p.currentMove = null;
        p.state = p.onGround ? 'idle' : 'jump';
      }
    }

    // 独立招架 / 拼刀弹反
    _startParry() {
      const p = this.player;
      p.state = 'parry';
      p.stateFrame = 0;
      p.parryPerfect = false;
      p.currentMove = null;
      p.vx *= 0.3;
      global.SoundFX.playWhiff();
    }

    _tickParryState() {
      const p = this.player;
      p.stateFrame++;
      p.vx *= 0.82;

      // 招架生效帧内，若有敌人砍到，直接判定弹反
      if (p.stateFrame <= FEEL_CONFIG.parryActiveFrames) {
        if (this._tryResolveParry()) return;
      }
      if (p.stateFrame >= FEEL_CONFIG.parryActiveFrames + FEEL_CONFIG.parryCooldown) {
        p.parryCooldown = 0;
        p.state = p.onGround ? 'idle' : 'jump';
      }
    }

    // 检查招架帧内是否有敌人攻击命中，命中则弹反
    _tryResolveParry() {
      const p = this.player;
      const hurt = this.getPlayerHurtbox();
      const padded = { left: hurt.left - 0.6, right: hurt.right + 0.6, bottom: hurt.bottom, top: hurt.top + 0.3 };

      for (const e of this.enemies) {
        if (e.state !== 'active' && !(e.state === 'startup' && e.stateFrame >= e.cfg.startup - 2)) continue;
        const atkLeft = e.facing > 0 ? e.x : e.x - e.cfg.range;
        const atkRight = e.facing > 0 ? e.x + e.cfg.range : e.x;
        const atkBox = { left: atkLeft, right: atkRight, bottom: e.y, top: e.y + e.h * 0.9 };
        if (this._boxesOverlap(atkBox, padded)) {
          this._onParrySuccess(e);
          return true;
        }
      }
      if (this.boss && this._bossThreatensParry(padded)) {
        this._onParrySuccess(null);
        return true;
      }
      return false;
    }

    _bossThreatensParry(padded) {
      const b = this.boss;
      if (!b) return false;
      const dist = Math.abs(b.x - this.player.x);
      if ((b.state === 'umbrella_thrust_hit' || (b.state === 'umbrella_thrust_warn' && b.stateFrame >= 16)) && dist < 5.2) return true;
      if ((b.state === 'sleeve_whip_hit' || (b.state === 'sleeve_whip_warn' && b.stateFrame >= 20)) && dist < b.sleeveReach + 0.8) return true;
      if ((b.state === 'sky_dive_hit' || (b.state === 'sky_dive_warn' && b.stateFrame >= 14)) && dist < 3.0) return true;
      if ((b.state === 'shadow_dance_hit' || (b.state === 'shadow_dance_warn' && b.stateFrame >= 14)) && dist < 3.6) return true;
      return false;
    }

    _tryClash(e, m) {
      const p = this.player;
      // 只在「迎面对撞」时成立：敌正在出招/起手末段，且面朝玩家
      const enemyAttacking = e.state === 'startup'
        ? e.stateFrame >= e.cfg.startup - 4
        : e.state === 'active';
      if (!enemyAttacking) return false;
      if ((e.x - p.x) * p.facing < 0) return false; // 敌在背后，不算拼刀
      const atkBox = this.getPlayerAttackBox(m);
      const reach = Math.max(Math.abs(atkBox.right - p.x), Math.abs(p.x - atkBox.left)) + 0.35;
      if (Math.abs(e.x - p.x) > reach) return false;

      this._onParrySuccess(e);
      return true;
    }

    // 反向拼刀：敌人的刀先落到玩家身上时，若玩家此刻也在迎面对刀，同样算拼刀。
    // 必须挂在 _damagePlayer 里，否则「敌先结算」这一半永远走不到（玩家还在前摇，
    // _resolveHitOnEnemy 根本没执行）。宽限与朝向和 _tryClash 保持一致。
    _tryClashFromDamage(attacker) {
      const p = this.player;
      const e = attacker;
      if (!e || !e.cfg || e.dead) return false;
      if (p.state !== 'attack' || !p.currentMove) return false;
      const m = p.currentMove;
      const f = p.stateFrame;
      const activeEnd = m.startup + m.active;
      if (f < m.startup - 4 || f > activeEnd) return false;   // 起手末段~判定中，才算「刀已经在路上」
      if ((e.x - p.x) * p.facing < 0) return false;
      const atkBox = this.getPlayerAttackBox(m);
      const reach = Math.max(Math.abs(atkBox.right - p.x), Math.abs(p.x - atkBox.left)) + 0.35;
      if (Math.abs(e.x - p.x) > reach) return false;

      this._onParrySuccess(e);
      return true;
    }

    _onParrySuccess(target) {
      const p = this.player;
      p.state = 'parry';
      p.stateFrame = FEEL_CONFIG.parryActiveFrames; // 立刻收招
      p.parryCooldown = FEEL_CONFIG.parryCooldown;
      p.invincibleTimer = Math.max(p.invincibleTimer, 14);
      this.hitstop.freeze(p, 7);
      this.addShake(7, 10, p.facing, 0);
      this.camera.zoomPulse = Math.max(this.camera.zoomPulse, 0.048);
      this.slowMoFrames = 10;
      this.perfectDodges++; // 计入统计里的"极限应对"
      this.bestHighlight = '金铁交鸣 · 一线弹反';
      this._spawnSlash(p.x + p.facing * 0.9, p.y + 1.0, 2.2, 1.2, p.facing, '#FFE49C', true, false, 'diag_down', 'parry');
      this._spawnPopup(p.x, p.y + 2.25, '★ 金铁交鸣 · 弹反!', '#FFE49C', 1.35);
      global.SoundFX.playParryClang();

      if (target) {
        target.state = 'stun';
        target.stateFrame = 0;
        target.stunDuration = FEEL_CONFIG.parryStunFrames;
        target.vx = -target.facing * 3.5;
        target.poise = Math.max(0, target.poise - target.maxPoise * 0.5);
        target.flashFrames = 3;
      }
      if (!target && this.boss) {
        const b = this.boss;
        b.flashFrames = 3;
        b.hasDealtHit = true;
        // 专属爽点1：弹反长水袖抽鞭 => 顺着红袖把她狠狠拽至身前，打出 45 帧大硬直！
        if (b.state === 'sleeve_whip_hit' || b.state === 'sleeve_whip_warn') {
          b.x = clamp(p.x + p.facing * 1.55, 2.2, this.roomWidth - 2.2);
          b.prevX = b.x;
          b.facing = -p.facing;
          b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 45;
          b.umbrellaOpen = false;
          this._spawnPopup(b.x, b.y + 2.35, '★ 扯袖破防!', '#F6C177', 1.42);
        } else if (b.state === 'shadow_dance_hit' || b.state === 'shadow_dance_warn') {
          // 专属爽点2：二阶段幽步三连影舞连续弹反，第 3 下全弹直接震跪地 3 秒！
          b.shadowParryCount++;
          if (b.shadowStep >= 3 && b.shadowParryCount >= 2) {
            b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 180;
            b.umbrellaOpen = false;
            this.addShake(9, 14, p.facing, 0);
            this._spawnPopup(b.x, b.y + 2.45, '★ 三连影舞破防·跪地3秒!', '#F6C177', 1.45);
          } else {
            b.stateFrame = 99; // 立刻切下一段影舞
            this._spawnPopup(b.x, b.y + 2.25, `叮! 影舞连弹 ${b.shadowParryCount}/3`, '#FFE49C', 1.2);
          }
        } else {
          b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 42;
          b.vx = -b.facing * 4.0;
          b.umbrellaOpen = false;
        }
      }
    }

    getPlayerAttackBox(m) {
      const p = this.player;
      const bonus = FEEL_CONFIG.playerHitboxBonus;
      const fwdExtra = FEEL_CONFIG.playerReachForwardBonus || 0;
      const isDirectional = m.hitbox.x >= 0.35;
      const baseW = m.hitbox.w * bonus;
      const w = baseW + fwdExtra;
      const h = m.hitbox.h * (bonus + 0.04);
      // 前向招式把新增判定主要往前延伸到刀锋/拳风处（保留少量身后余量防贴身穿模）
      const forwardShift = isDirectional ? (fwdExtra * 0.5 + (baseW - m.hitbox.w) * 0.35) : 0;
      const cx = p.x + p.facing * (m.hitbox.x + forwardShift);
      const cy = p.y + m.hitbox.y;
      return { left: cx - w / 2, right: cx + w / 2, bottom: cy - h / 2, top: cy + h / 2 };
    }

    getPlayerHurtbox() {
      const p = this.player;
      const s = FEEL_CONFIG.playerHurtboxScale;
      const w = p.w * s, h = p.h * s;
      return { left: p.x - w / 2, right: p.x + w / 2, bottom: p.y + 0.1, top: p.y + 0.1 + h };
    }

    _boxesOverlap(a, b) {
      return a.left <= b.right && a.right >= b.left && a.bottom <= b.top && a.top >= b.bottom;
    }

    _checkPlayerAttackHits(m) {
      const p = this.player;
      const atkBox = this.getPlayerAttackBox(m);
      const h = m.onHit;

      // 清扫假分身
      for (let i = this.decoys.length - 1; i >= 0; i--) {
        const d = this.decoys[i];
        const dBox = { left: d.x - 0.45, right: d.x + 0.45, bottom: d.y, top: d.y + 1.5 };
        if (this._boxesOverlap(atkBox, dBox)) {
          this._spawnPopup(d.x, d.y + 1.5, '识破假影!', '#9CCFD8', 0.9);
          this.decoys.splice(i, 1);
        }
      }

      for (const e of this.enemies) {
        if (p.hitTargets.has(e) || e.hp <= 0) continue;
        const eBox = { left: e.x - e.w / 2, right: e.x + e.w / 2, bottom: e.y, top: e.y + e.h };
        if (!this._boxesOverlap(atkBox, eBox)) continue;
        p.hitTargets.add(e);
        this._resolveHitOnEnemy(e, m, h);
      }

      if (this.boss && !p.hitTargets.has(this.boss) && this.boss.hp > 0) {
        const b = this.boss;
        const bodyBox = { left: b.x - b.w / 2, right: b.x + b.w / 2, bottom: b.y, top: b.y + b.h };
        if (this._boxesOverlap(atkBox, bodyBox)) {
          p.hitTargets.add(b);
          this._resolveHitOnBoss(b, m, h);
        }
      }
    }

    _calcPlayerDamage(baseDmg, basePoise, m, targetX) {
      const p = this.player;
      const wId = this.activeWeaponId;
      const lvMul = global.SaveSystem ? global.SaveSystem.getWeaponDamageMul(wId) : 1.0;
      let dmg = baseDmg * lvMul;
      let poiseDmg = basePoise * this.mods.poiseMul;
      let isCrit = false;

      if (wId === 'fist') {
        const stacks = Math.min(10, Math.floor(this.combo / 10));
        dmg *= (1 + stacks * 0.05);
      } else if (wId === 'spear' && Math.abs(targetX - p.x) >= m.hitbox.w * 0.72) {
        dmg *= 1.3;
        isCrit = true;
        this._spawnPopup(targetX, p.y + 2.0, '枪尖!', '#9CCFD8', 0.95);
      }

      if (p.perfectCounterBuff) {
        dmg *= 2.0;
        poiseDmg += 60;
        p.perfectCounterBuff = false;
        isCrit = true;
      }
      if (p.isPerfectLink) {
        dmg *= 1.25;
        isCrit = true;
      }
      if (p.perks.has('lantern_flare') && Math.abs(targetX - p.x) <= 4.2) {
        dmg *= 1.25;
      }
      return { dmg, poiseDmg, isCrit };
    }

    _recordDamageStat(dmg) {
      if (this.player.isCurrentLink) this.dmgStats.link += dmg;
      else if (this.player.activeSlot === 0) this.dmgStats.main += dmg;
      else this.dmgStats.sub += dmg;
    }

    _resolveHitOnEnemy(e, m, h) {
      const p = this.player;
      let { dmg, poiseDmg, isCrit } = this._calcPlayerDamage(h.damage, h.poise, m, e.x);

      // 命中瞬间：若敌人正在出招且迎面 => 拼刀（比招架键更爽的自动判定）
      if (this._tryClash(e, m)) return;

      const hittingFront = (p.x - e.x) * e.facing > 0;
      // 读招/贪刀计数：正面挨刀才累积，且被弹反震退后清零
      if (hittingFront) {
        if (e.cfg.hasFrontShield && e.shieldBrokenTimer <= 0) e.shieldHits = (e.shieldHits || 0) + 1;
        if (e.cfg.isElite) e.readHits = (e.readHits || 0) + 1;
      }
      if (e.cfg.hasFrontShield && e.shieldBrokenTimer <= 0 && hittingFront && poiseDmg < 25 && !p.isCurrentLink) {
        e.poise -= poiseDmg;
        if (e.poise <= 0) {
          this._breakEnemyShield(e);
        } else {
          const chip = Math.max(1, Math.round(dmg * 0.2));
          e.hp -= chip;
          e.flashFrames = 1;
          this.hitstop.freeze(p, 3);
          this._spawnPopup(e.x, e.y + 1.2, `竹排挡 -${chip}`, '#8FA3C6', 0.85);
          global.SoundFX.playShieldClang();
          return;
        }
      } else if (e.cfg.hasFrontShield && e.shieldBrokenTimer <= 0 && hittingFront && (poiseDmg >= 25 || p.isCurrentLink)) {
        this._breakEnemyShield(e);
      }

      if (e.shieldBrokenTimer > 0) dmg *= 1.3;
      if (e.state === 'knockdown') dmg *= 0.65;

      dmg = Math.round(dmg);
      this._recordDamageStat(dmg);
      this._applyDamageToEnemy(e, dmg, poiseDmg, h.state, h.knockback * p.facing, h.hitstun, isCrit);

      if (!p.onGround && p.vy < 2.5 && !m.plungeSpeed) p.vy = 3.2;
      this._onPlayerLandedHit(m, h, e);
    }

    _breakEnemyShield(e) {
      e.shieldBrokenTimer = 150;
      e.cfg = { ...e.cfg, hasFrontShield: false }; // 破盾后竹排炸碎，本体直接退化为普通竹篱黑影！
      e.poise = 0;
      e.state = 'stun';
      e.stunDuration = 90;
      e.stateFrame = 0;
      this.addShake(6, 10, this.player.facing, 0);
      this.camera.zoomPulse = Math.max(this.camera.zoomPulse, 0.042);
      global.SoundFX.triggerHaptic([16, 20, 22]);
      this._spawnInkBurst(e.x, e.y + 1.0, 14, '#6E7F62', this.player.facing);
      this._spawnPopup(e.x, e.y + e.h + 0.5, '破盾!', '#F6C177', 1.3);
      if (this.player.perks.has('quick_charge')) {
        for (const other of this.enemies) {
          if (other !== e && Math.abs(other.x - e.x) < 2.6) other.hp -= 25;
        }
      }
    }

    _applyDamageToEnemy(e, dmg, poiseDmg, state, kb, hitstun, isCrit) {
      e.hp -= dmg;
      e.flashFrames = state === 'push' ? 1 : 2;
      this._spawnInkBurst(e.x, e.y + 0.9, dmg >= 25 ? 10 : 5, '#131626', Math.sign(kb) || this.player.facing);
      this._spawnPopup(e.x + (Math.random() - 0.5) * 0.4, e.y + e.h + 0.15, `${dmg}${isCrit ? '!' : ''}`, isCrit ? '#F6C177' : '#FFFFFF', isCrit ? 1.25 : 1.0);

      // 机关火鸢专属保龄球机制：被挑空/重击或击杀时，高速弹射砸向怪群引爆！
      if (e.cfg.isFlying && (e.hp <= 0 || state === 'launch' || state === 'heavy_push' || state === 'knockdown' || dmg >= 14)) {
        if (e.state !== 'bomb_fly') {
          e.state = 'bomb_fly';
          e.stateFrame = 0;
          const dir = Math.sign(kb) || this.player.facing || 1;
          e.vx = dir * 11.2;
          e.vy = -4.2;
          this._spawnPopup(e.x, e.y + 1.2, '火鸢失控!', '#F6C177', 1.15);
        }
        return;
      }

      if (e.maxPoise > 0 && e.shieldBrokenTimer <= 0) {
        e.poise -= poiseDmg;
        if (e.poise > 0) return;
        e.shieldBrokenTimer = 100;
        this._spawnPopup(e.x, e.y + e.h + 0.5, '破防!', '#F6C177', 1.2);
      }

      e.stateFrame = 0;
      e.stunDuration = hitstun || 20;
      if (state === 'launch') {
        e.state = 'launch'; e.vy = 11.2; e.vx = kb * 2.5;
      } else if (state === 'air_hold' && e.y > this.groundY + 0.1) {
        e.state = 'launch'; e.vy = 4.2; e.vx = kb * 1.5;
      } else if (state === 'pin_wall') {
        e.state = 'heavy_push'; e.vx = kb * 6.5; e.wantPinWall = true;
      } else if (state === 'stun') {
        e.state = 'stun'; e.vx = kb * 1.5;
      } else if (state === 'knockdown') {
        e.state = 'knockdown'; e.vy = -8; e.vx = kb * 2.5;
      } else if (state === 'pull') {
        e.state = 'hitstun'; e.x = lerp(e.x, this.player.x + this.player.facing * 1.05, 0.75); e.vx = 0;
      } else {
        e.state = state === 'heavy_push' ? 'heavy_push' : 'hitstun';
        e.vx = kb * 5.2;
      }
    }

    _resolveHitOnBoss(b, m, h) {
      const p = this.player;
      let { dmg, poiseDmg, isCrit } = this._calcPlayerDamage(h.damage, h.poise, m, b.x);

      // 开伞架刀期间：轻击被红伞挡下弹开，重锤/蓄力/连携可直接震翻红伞破防！
      if (b.state === 'umbrella_guard') {
        if (poiseDmg >= 25 || p.isCurrentLink || m.isFinisher) {
          b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 55;
          b.umbrellaOpen = false;
          b.comboHitsTaken = 0;
          dmg *= 1.35; isCrit = true;
          this.addShake(7, 12, p.facing, 0);
          this.camera.zoomPulse = Math.max(this.camera.zoomPulse, 0.045);
          this._spawnPopup(b.x, b.y + 2.3, '震翻红伞·破防!', '#F6C177', 1.35);
          global.SoundFX.playParryClang();
        } else {
          const chip = Math.max(1, Math.round(dmg * 0.2));
          b.hp -= chip;
          b.flashFrames = 1;
          this.hitstop.freeze(p, 3);
          this._spawnPopup(b.x, b.y + 2.0, `红伞格挡 -${chip}`, '#E8A29B', 0.9);
          global.SoundFX.playShieldClang();
          return;
        }
      }

      if (b.state === 'stun') { dmg *= 1.3; isCrit = true; }
      dmg = Math.round(dmg);
      this._recordDamageStat(dmg);
      this._applyDamageToBoss(dmg, isCrit, poiseDmg);
      this._onPlayerLandedHit(m, h, b);
    }

    _applyDamageToBoss(dmg, isCrit, poiseDmg = 10) {
      const b = this.boss;
      if (!b) return;
      b.hp -= dmg;
      b.flashFrames = 2;
      this._spawnInkBurst(b.x, b.y + 1.1, 8, '#8E2424', this.player.facing);
      this._spawnPopup(b.x + (Math.random() - 0.5) * 0.5, b.y + 2.2, `${dmg}${isCrit ? '!' : ''}`, isCrit ? '#F6C177' : '#FFFFFF', isCrit ? 1.3 : 1.05);

      if (b.state !== 'stun' && b.state !== 'umbrella_guard') {
        b.comboHitsTaken++;
        b.poise -= poiseDmg;
        if (b.poise <= 0) {
          b.poise = b.maxPoise;
          b.comboHitsTaken = 0;
          b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 55;
          b.umbrellaOpen = false;
          this._spawnPopup(b.x, b.y + 2.4, '破势!', '#F6C177', 1.3);
        } else if (b.comboHitsTaken >= 5 && b.y <= this.groundY + 0.15) {
          // 连吃 5 刀 => “啪”地撑开红伞架刀并轻盈后滑拉开
          b.comboHitsTaken = 0;
          b.state = 'umbrella_guard'; b.stateFrame = 0;
          b.umbrellaOpen = true;
          b.facing = this.player.x >= b.x ? 1 : -1;
          b.vx = -b.facing * 8.5;
          this._spawnPopup(b.x, b.y + 2.2, '开伞架刀', '#E8A29B', 1.1);
          global.SoundFX.playWhiff('sword');
        }
      }
    }

    _onPlayerLandedHit(m, h, victim) {
      const p = this.player;
      p.lastHitLandedTimer = 16;
      p.lastMoveWasFinisher = !!m.isFinisher;

      this.combo++;
      this.comboTimer = p.perks.has('rapid_flurry') ? 150 : 105;
      if (this.combo > this.maxCombo) {
        this.maxCombo = this.combo;
        if (this.maxCombo >= 25) this.bestHighlight = `狂风骤雨 · 达成 ${this.maxCombo} 连斩不绝`;
      }

      if (p.perks.has('rapid_flurry') && this.combo > 0 && this.combo % 15 === 0) {
        this._spawnSlash(p.x, p.y + 0.95, 3.6, 1.6, p.facing, '#9CCFD8', true, false, 'whirl_ring');
        for (const e of this.enemies) if (Math.abs(e.x - p.x) <= 2.6) e.hp -= 22;
      }

      this.hitstop.freeze(p, h.hitstop);
      this.hitstop.freeze(victim, h.hitstop);

      // 记录真实命中接触点（供渲染器绘制精准十字星芒）
      if (victim) {
        this.lastHitPoint = {
          x: lerp(p.x, victim.x, 0.62),
          y: (victim.y || p.y) + (victim.h ? victim.h * 0.55 : 1.0)
        };
        if (this.activeWeaponId === 'sword') this._spawnSwordImpact(victim);
      }

      // 按刀光/招式类型注入方向性震屏
      let dirX = p.facing, dirY = 0;
      if (m.fxType === 'ground_slam' || m.plungeSpeed) { dirX = 0; dirY = 1; }
      else if (m.fxType === 'upward_arc') { dirX = p.facing * 0.4; dirY = -0.9; }
      else if (m.fxType === 'diag_down') { dirX = p.facing * 0.75; dirY = 0.55; }
      this.addShake(h.shake, Math.min(12, h.hitstop + 4), dirX, dirY);

      if (m.isFinisher || p.isPerfectLink) {
        this.camera.zoomPulse = Math.max(this.camera.zoomPulse, m.isFinisher ? 0.042 : 0.032);
      }
      global.SoundFX.playHit(h.sfx, this.combo);
    }

    _integratePlayerPhysics() {
      const p = this.player;
      const prevX = p.x;
      const prevBottom = p.y;
      const prevVy = p.vy;
      p.x += p.vx * DT;
      p.y += p.vy * DT;

      if (!p.onGround) {
        // 三段重力调节：顶点悬停(0.6x) / 下落加重(1.45x) / 空攻软滞空(0.55x)
        let gMul = 1.0;
        if (Math.abs(p.vy) < (FEEL_CONFIG.apexVyThreshold || 2.2)) {
          gMul = FEEL_CONFIG.apexGravityMul || 0.6;
        } else if (p.vy < 0) {
          gMul = FEEL_CONFIG.fallGravityMul || 1.45;
        }
        if (p.state === 'attack' && p.currentMove && !p.currentMove.plungeSpeed && p.stateFrame < (p.currentMove.startup + p.currentMove.active + 2)) {
          gMul *= 0.55;
        }
        p.vy -= FEEL_CONFIG.gravity * gMul * DT;
        const maxFall = FEEL_CONFIG.maxFallSpeed || 18.5;
        if (p.vy < -maxFall && !(p.state === 'attack' && p.currentMove && p.currentMove.plungeSpeed)) {
          p.vy = -maxFall;
        }
      }

      // 实体障碍物水平阻挡（低矮石墙/竹捆/桥墩/石磨：平时挡路，起跳即可踩上或翻越！）
      const halfW = p.w * 0.42;
      for (const obs of (this.obstacles || [])) {
        const obsTop = this.groundY + obs.h;
        if (p.y < obsTop - 0.14) {
          if (p.x + halfW > obs.x && p.x - halfW < obs.x + obs.w) {
            if (prevX <= obs.x) { p.x = obs.x - halfW; p.vx = Math.min(0, p.vx); }
            else if (prevX >= obs.x + obs.w) { p.x = obs.x + obs.w + halfW; p.vx = Math.max(0, p.vx); }
          }
        }
      }

      p.x = clamp(p.x, this.arenaLeft, this.arenaRight);

      let landed = false;
      if (p.vy <= 0) {
        for (const plat of this.platforms) {
          const platTop = this.groundY + plat.y;
          if (p.x >= plat.x - 0.25 && p.x <= plat.x + plat.w + 0.25) {
            if (prevBottom >= platTop - 0.12 && p.y <= platTop + 0.08) {
              p.y = platTop; p.vy = 0; landed = true; break;
            }
          }
        }
        if (!landed) {
          for (const obs of (this.obstacles || [])) {
            const obsTop = this.groundY + obs.h;
            if (p.x >= obs.x - halfW && p.x <= obs.x + obs.w + halfW) {
              if (prevBottom >= obsTop - 0.14 && p.y <= obsTop + 0.1) {
                p.y = obsTop; p.vy = 0; landed = true; break;
              }
            }
          }
        }
      }
      if (!landed && p.y <= this.groundY) {
        p.y = this.groundY; p.vy = 0; landed = true;
      }

      if (landed) {
        const wasAir = !p.onGround;
        p.onGround = true;
        if (wasAir) {
          if (p.state === 'attack' && p.currentMove?.id === 'sword_plunge') {
            this._spawnSlash(p.x, p.y, 0, 0, p.facing, '#C9E1E7', false, false, 'ground_slam', 'swordLanding', 19);
          }
          const impact = clamp(Math.abs(prevVy) / 16, 0.25, 1.0);
          this._triggerSquash(1 + 0.24 * impact, 1 - 0.22 * impact);
          p.landCushionFrames = Math.round(11 - 4 * impact);
          this._spawnFootSplash(p.x, p.y, impact > 0.6 ? 6 : 4, 0);
          global.SoundFX.playFootstep(true);
          if (p.state === 'jump') {
            p.state = 'idle';
            // 落地同帧立即消化跳跃缓冲，实现零延迟连续起跳
            if (this.input.has('jump')) this._tryJump();
          }
        }
      } else {
        let supported = p.y <= this.groundY + 0.02;
        if (!supported) {
          for (const plat of this.platforms) {
            const platTop = this.groundY + plat.y;
            if (Math.abs(p.y - platTop) < 0.06 && p.x >= plat.x - 0.25 && p.x <= plat.x + plat.w + 0.25) {
              supported = true; break;
            }
          }
        }
        if (!supported) {
          for (const obs of (this.obstacles || [])) {
            const obsTop = this.groundY + obs.h;
            if (Math.abs(p.y - obsTop) < 0.06 && p.x >= obs.x - halfW && p.x <= obs.x + obs.w + halfW) {
              supported = true; break;
            }
          }
        }
        if (!supported && p.onGround) {
          p.onGround = false;
          if (p.state === 'idle' || p.state === 'run') p.state = 'jump';
        }
      }
    }

    _assignEnemyTokens() {
      let activeTokens = 0;
      for (const e of this.enemies) {
        if (e.state === 'startup' || e.state === 'active') { e.hasToken = true; activeTokens++; }
        else e.hasToken = false;
      }
      // 难度分层：普通难度克制（至多 maxMeleeTokens 只同时进攻），噩梦全开
      const tokenCap = this.difficulty === 'nightmare'
        ? FEEL_CONFIG.maxMeleeTokensNightmare
        : FEEL_CONFIG.maxMeleeTokens;
      if (activeTokens >= tokenCap) return;
      const sorted = [...this.enemies].sort((a, b) => Math.abs(a.x - this.player.x) - Math.abs(b.x - this.player.x));
      for (const e of sorted) {
        if (activeTokens >= tokenCap) break;
        if (!e.hasToken && e.state === 'chase') { e.hasToken = true; activeTokens++; }
      }
    }

    // —— 五类生态位：包抄 / 阵盾 / 跳台 / 学声 / 读招 ——
    // 只决定「走位与何时出手」，出手后的 startup/active/recovery 仍走下面共用分支。
    _tickEnemyEcology(e, slowMul) {
      const p = this.player;
      const dx = p.x - e.x;
      const dist = Math.abs(dx);
      const cfg = e.cfg;
      // 噩梦难度：协同更快、绕后更积极。普通难度克制。
      const full = this.difficulty === 'nightmare';

      // 1. 短打影贼：群狼包抄。场上≥2只时，排在前面的那只正面压迫，另一只绕后。
      if (e.typeId === 'dagger_thief') {
        const pack = this.enemies.filter(o => o.typeId === 'dagger_thief');
        if (pack.length >= 2) {
          let lead = pack.find(o => o.isFlankLead && !o.flanking);
          if (!lead) {
            lead = pack.reduce((a, b) => (Math.abs(a.x - p.x) <= Math.abs(b.x - p.x) ? a : b));
            lead.isFlankLead = true;
          }
          for (const o of pack) if (o !== lead) o.isFlankLead = false;
        }
        if (!e.flanking && e.flankCd <= 0 && !e.isFlankLead && pack.length >= 2) {
          e.flanking = true;
          e.flankCd = 190;
          e.flankTarget = clamp(p.x - p.facing * 1.65, 2.2, this.roomWidth - 2.2);
        }
        if (e.flankCd > 0) e.flankCd--;
        if (e.flanking) {
          const fd = e.flankTarget - e.x;
          e.facing = p.x >= e.x ? 1 : -1;
          if (Math.abs(fd) > 0.35) {
            e.vx = Math.sign(fd) * cfg.speed * 1.18 * slowMul;
            e.hasToken = false;
            return true;
          }
          e.flanking = false;
          e.flankTarget = undefined;
          e.vx = 0;
        }
        if (e.startledTimer > 0) {
          e.startledTimer--;
          e.vx = -e.facing * cfg.speed * 0.7;
          if (e.startledTimer === 0) e.burstLeft = full ? 2 : 1;
          return true;
        }
        return false;
      }

      // 2. 铁盾刀客：阵地格挡 + 护卫枪客 + 贪刀霸体顶盾反撞
      if (e.typeId === 'iron_shield') {
        if (e.cfg.hasFrontShield) {
          const spear = this.enemies.find(o => o.typeId === 'straw_spear' && o !== e);
          if (spear && dist > 3.2) {
            const guardX = spear.x + Math.sign(p.x - spear.x || -1) * 2.0;
            const gd = guardX - e.x;
            if (Math.abs(gd) > 0.45) {
              e.facing = Math.sign(p.x - e.x || -1);
              e.vx = Math.sign(gd) * cfg.speed * slowMul;
              return true;
            }
          }
          if (e.shieldHits >= (full ? 2 : 3) && dist < 3.1) {
            e.shieldHits = 0;
            e.state = 'startup'; e.stateFrame = Math.max(0, cfg.startup - 12);
            e.hasDealtHit = false;
            e.superArmor = true;
            e.counterRush = true;
            this._spawnPopup(e.x, e.y + e.h + 0.45, '铁盾反撞!', '#F6C177', 1.15);
            return true;
          }
        }
        return false;
      }

      // 3. 蓑衣枪客：保持中远距离控场，玩家贴身则【撤步回马挑枪】反击，不再被动挨打
      if (e.typeId === 'straw_spear') {
        if (e.repositionCd > 0) e.repositionCd--;
        if (dist < 1.9 && e.repositionCd <= 0) {
          e.repositionCd = full ? 55 : 88;
          e.vx = -e.facing * cfg.speed * 2.4;
          e.vy = 4.2;
          if (e.hasToken && Math.random() < 0.65) {
            e.state = 'startup'; e.stateFrame = Math.max(0, cfg.startup - 14);
            e.hasDealtHit = false; e.attackKind = 'thrust';
            this._spawnPopup(e.x, e.y + e.h + 0.35, '撤步挑枪!', '#9CCFD8', 1.0);
          }
          return true;
        }
        return false;
      }

      // 4. 机关火鸢：双行为交替——①高空投延迟雷火弹 / ②周期性低空俯冲掠击（给玩家送挑空保龄球机会！）
      if (e.typeId === 'fire_kite') {
        const targetY = this.groundY + (cfg.hoverHeight || 2.65) + Math.sin(this.frameCount * 0.08 + e.x) * 0.28;
        e.y = lerp(e.y, targetY, 0.14);
        e.vy = 0;
        e.facing = p.x >= e.x ? 1 : -1;
        const desiredX = clamp(p.x + (e.x >= p.x ? 2.6 : -2.6), 2.5, this.roomWidth - 2.5);
        const dxDes = desiredX - e.x;
        if (Math.abs(dxDes) > 0.4) {
          e.vx = Math.sign(dxDes) * cfg.speed * slowMul;
        } else {
          e.vx *= 0.85;
        }
        if (e.blinkCd > 0) e.blinkCd--;
        if (e.hasToken && e.blinkCd <= 0 && dist < cfg.range) {
          e.blinkCd = full ? 72 : 102;
          e.state = 'startup'; e.stateFrame = 0; e.hasDealtHit = false;
          e.attackKind = Math.random() < 0.45 ? 'swoop' : 'bomb';
          if (e.attackKind === 'swoop') {
            this._spawnPopup(e.x, e.y + 0.9, '低空俯冲!', '#F6C177', 1.0);
          }
        }
        return true;
      }

      // 5. 铁链黑犬：贴地高速游击，玩家太近后跳拉距，半空被击触发坠地重创
      if (e.typeId === 'chain_hound') {
        if (dist < (full ? 2.6 : 2.1) && e.state === 'chase') {
          e.vx = -e.facing * cfg.speed * 0.9;
          if (e.repositionCd <= 0) {
            e.repositionCd = full ? 42 : 68;
            e.vy = 7.2;
            e.y += 0.05;
            e.leapBack = true;
          }
        }
        if (e.repositionCd > 0) e.repositionCd--;
        return false;
      }

      // 6. 红穗剑客（精英）：连挨3刀撤步脱身，出招覆盖【快慢三连居合】与【后撤步疾影穿刺】
      if (e.typeId === 'crimson_swordsman') {
        if (e.readHits >= 3 && dist < 3.4) {
          e.readHits = 0;
          const roll = Math.random();
          if (roll < 0.55) {
            e.state = 'startup'; e.stateFrame = 0;
            e.fastComboLeft = 3; e.hasDealtHit = false; e.attackKind = 'tri_slash';
            this._spawnPopup(e.x, e.y + e.h + 0.5, '快慢·三连斩', '#D6453A', 1.12);
          } else {
            const backX = clamp(e.x - e.facing * 2.6, 2.2, this.roomWidth - 2.2);
            this._spawnInkBurst(e.x, e.y + 1.0, 12, '#3A1F22', -e.facing);
            e.x = backX; e.prevX = backX;
            e.facing = Math.sign(p.x - e.x || -1);
            e.state = 'startup'; e.stateFrame = 0;
            e.heavyIai = true; e.hasDealtHit = false; e.attackKind = 'iai_thrust';
            this._spawnPopup(e.x, e.y + e.h + 0.5, '后撤·疾影刺', '#F6C177', 1.15);
          }
          return true;
        }
        return false;
      }

      return false;
    }

    _tickEnemy(e) {
      const p = this.player;
      if (e.shieldBrokenTimer > 0) {
        e.shieldBrokenTimer--;
        if (e.shieldBrokenTimer === 0 && e.maxPoise > 0) e.poise = e.maxPoise;
      }
      const slowMul = (p.perks.has('lantern_flare') && Math.abs(e.x - p.x) <= 4.2) ? 0.8 : 1.0;

      // 生态位 AI 只在追击中接管走位，不打断出招/受击等既有状态机。
      // 注意不能 return：位置积分在函数末尾，提前返回会让 vx 永远不生效（敌人原地不动）。
      const ecologyOwnsMovement = e.state === 'chase' && this._tickEnemyEcology(e, slowMul);

      if (!ecologyOwnsMovement) switch (e.state) {
        case 'chase': {
          const dx = p.x - e.x;
          e.facing = dx >= 0 ? 1 : -1;
          const dist = Math.abs(dx);
          const stopDist = e.hasToken ? e.cfg.range : e.cfg.range + 1.7;
          if (dist > stopDist) {
            e.vx = e.facing * e.cfg.speed * slowMul;
          } else if (!e.hasToken && dist < e.cfg.range + 0.8) {
            e.vx = -e.facing * e.cfg.speed * 0.55;
          } else {
            e.vx = 0;
            if (e.hasToken && Math.abs(p.y - e.y) < 1.9) {
              e.state = 'startup';
              e.stateFrame = 0;
              e.hasDealtHit = false;
              if (e.typeId === 'straw_spear') {
                e.attackKind = Math.random() < 0.48 ? 'sweep' : 'thrust';
              } else if (e.typeId === 'dagger_thief') {
                if (dist > 1.8 && Math.random() < 0.45) {
                  e.attackKind = 'dash_stab';
                  e.fastComboLeft = 1;
                } else {
                  e.attackKind = 'normal';
                  e.fastComboLeft = Math.random() < 0.55 ? 2 : 1;
                }
              } else if (e.typeId === 'iron_shield') {
                e.attackKind = Math.random() < 0.45 ? 'heavy_chop' : 'shield_bash';
              } else if (e.typeId === 'crimson_swordsman') {
                e.attackKind = Math.random() < 0.5 ? 'tri_slash' : 'normal';
                if (e.attackKind === 'tri_slash') e.fastComboLeft = 3;
              } else {
                e.attackKind = 'normal';
              }
            }
          }
          break;
        }
        case 'startup': {
          e.stateFrame++;
          e.vx *= 0.7;
          // 精准对齐完美闪避/弹反窗口进入帧：触发拔刀高频提示音钉子
          const perfectWin = FEEL_CONFIG.perfectDodgeWindow + this.mods.bonusPerfectDodgeFrames;
          const remain = e.cfg.startup - e.stateFrame;
          if (remain === perfectWin && Math.abs(e.x - p.x) <= e.cfg.range + 2.4) {
            global.SoundFX.playTelegraphGlint();
          }
          if (e.stateFrame >= e.cfg.startup) {
            e.state = 'active';
            e.stateFrame = 0;
            if (e.cfg.isFlying) {
              if (e.attackKind === 'swoop') {
                // 低空俯冲掠击：压低高度贴身高速掠过，给玩家送挑空保龄球窗口！
                e.vx = e.facing * 12.5;
                e.vy = -5.8;
                global.SoundFX.playWhiff('spear');
              } else {
                this.hazards.push({
                  kind: 'kite_bomb',
                  x: clamp(p.x + (Math.random() - 0.5) * 0.6, this.arenaLeft + 0.5, this.arenaRight - 0.5),
                  y: e.y - 0.3,
                  vy: -2.0,
                  landed: false,
                  timer: 30,
                  maxTimer: 30,
                  radius: 1.45,
                  damage: e.cfg.damage
                });
              }
            } else if (e.cfg.isLeaper) {
              e.vx = e.facing * e.cfg.leapVx;
              e.vy = e.cfg.leapVy;
              this._spawnSlash(e.x + e.facing * 0.9, e.y + 0.65, 1.8, 0.9, e.facing, '#7CE38B', false, false, 'diag_down');
              global.SoundFX.playWhiff('fist');
            } else {
              // 为所有地面武侠怪补齐出招瞬间专属敌方刀光/枪芒/重劈特效！
              const dashMul = e.attackKind === 'dash_stab' ? 7.8 : (e.cfg.dash ? e.cfg.dash * 4.2 : 0);
              if (dashMul) e.vx = e.facing * dashMul;
              if (e.typeId === 'dagger_thief') {
                this._spawnSlash(e.x + e.facing * 0.95, e.y + 0.85, 1.7, 0.95, e.facing, '#DCE8F5', false, false, e.fastComboLeft === 1 ? 'flat_horiz' : 'diag_down');
                global.SoundFX.playWhiff('sword');
              } else if (e.typeId === 'iron_shield') {
                this._spawnSlash(e.x + e.facing * 1.15, e.y + 0.9, 2.2, 1.25, e.facing, '#F6C177', e.attackKind === 'heavy_chop', false, e.attackKind === 'heavy_chop' ? 'diag_down' : 'fist_heavy');
                global.SoundFX.playWhiff('hammer');
              } else if (e.typeId === 'straw_spear') {
                this._spawnSlash(e.x + e.facing * 1.65, e.attackKind === 'sweep' ? (e.y + 0.35) : (e.y + 0.95), 3.1, 0.85, e.facing, '#9CCFD8', false, false, e.attackKind === 'sweep' ? 'flat_horiz' : 'pierce_cone');
                global.SoundFX.playWhiff('spear');
              } else if (e.typeId === 'crimson_swordsman') {
                this._spawnSlash(e.x + e.facing * 1.45, e.y + 0.95, e.heavyIai ? 3.8 : 2.3, 1.15, e.facing, '#D6453A', e.heavyIai, true, e.heavyIai ? 'iaido_line' : 'diag_down');
                global.SoundFX.playWhiff('sword');
              }
            }
          }
          break;
        }

        case 'active': {
          e.stateFrame++;
          // 顶盾反撞：整段都是霸体推撞，比普攻更快更远
          const isCounterRush = e.counterRush;
          if (!e.hasDealtHit && (!e.cfg.isFlying || e.attackKind === 'swoop')) {
            const reach = isCounterRush ? e.cfg.range + 0.7 : e.cfg.isFlying ? 1.15 : e.cfg.range;
            const atkLeft = e.cfg.isFlying ? (e.x - reach) : (e.facing > 0 ? e.x : e.x - reach);
            const atkRight = e.cfg.isFlying ? (e.x + reach) : (e.facing > 0 ? e.x + reach : e.x);
            const atkTop = e.attackKind === 'sweep' ? (e.y + 0.78) : (e.y + e.h * 0.95);
            const atkBox = { left: atkLeft, right: atkRight, bottom: e.y, top: atkTop };
            if (this._boxesOverlap(atkBox, this.getPlayerHurtbox())) {
              e.hasDealtHit = true;
              const mul = e.backstab ? 1.5 : e.heavyIai ? 1.75 : e.attackKind === 'heavy_chop' ? 1.25 : (e.fastComboLeft === 1 && e.typeId === 'crimson_swordsman') ? 1.4 : 1.0;
              this._damagePlayer(Math.round(e.cfg.damage * mul), e.facing, e);
            }
          }
          if (e.cfg.isFlying && e.attackKind === 'swoop') {
            if (e.y < this.groundY + 1.05) e.vy = Math.max(e.vy, 5.2);
          }
          if (isCounterRush) e.vx = e.facing * 7.0;

          const activeLen = e.heavyIai ? e.cfg.active + 6 : (e.cfg.isFlying && e.attackKind === 'swoop') ? 22 : e.cfg.active;
          if (e.stateFrame >= activeLen) {
            e.state = 'recovery'; e.stateFrame = 0;
            // 铁链黑犬过身折返二连扑：扑空滑过主角身后时 55% 概率立刻掉头再扑！
            if (e.typeId === 'chain_hound' && !e.hasDealtHit && !e.leapBack && Math.random() < 0.55) {
              e.leapBack = true;
              e.facing = p.x >= e.x ? 1 : -1;
              e.state = 'startup'; e.stateFrame = Math.max(0, e.cfg.startup - 14);
              e.hasDealtHit = false;
              this._spawnPopup(e.x, e.y + 1.35, '折返二扑!', '#7CE38B', 0.95);
              break;
            }
            // 快刀二连：打完第一刀立刻接第二刀，不给喘息
            if (e.fastComboLeft > 1) {
              e.fastComboLeft--;
              e.state = 'startup'; e.stateFrame = Math.max(0, e.cfg.startup - 10);
              e.hasDealtHit = false;
            } else {
              e.fastComboLeft = 0;
              // 惊惧后双爪急扑：第二爪砍掉大半前摇，直接贴脸
              if (e.burstLeft > 1) {
                e.burstLeft--;
                e.state = 'startup'; e.stateFrame = Math.max(0, e.cfg.startup - 18);
                e.hasDealtHit = false;
              } else {
                e.burstLeft = 0;
              }
            }
          }
          break;
        }

        case 'recovery':
          e.stateFrame++;
          e.vx *= 0.78;
          if (e.stateFrame >= e.cfg.recovery) {
            // 招式彻底收完：清掉一次性战术标记，回正常追击
            e.counterRush = false; e.backstab = false; e.heavyIai = false;
            e.superArmor = false; e.leapBack = false;
            e.state = 'chase';
          }
          break;

        case 'hitstun':
        case 'heavy_push':
          e.stateFrame++;
          e.vx *= 0.84;
          if (e.x <= 1.95 || e.x >= this.roomWidth - 1.65) {
            if (e.wantPinWall) {
              e.wantPinWall = false;
              e.state = 'pin_wall'; e.stateFrame = 0; e.stunDuration = 65; e.vx = 0;
              const wallDmg = p.perks.has('wall_crusher') ? 26 : 12;
              e.hp -= wallDmg;
              this.addShake(5, 8);
              this._spawnPopup(e.x, e.y + 1.8, `钉墙 -${wallDmg}!`, '#9CCFD8', 1.25);
              break;
            } else if (e.state === 'heavy_push' && Math.abs(e.vx) > 2.2) {
              e.vx = -e.vx * 0.45;
              const wallDmg = p.perks.has('wall_crusher') ? 16 : 6;
              e.hp -= wallDmg;
              this._spawnPopup(e.x, e.y + 1.6, `撞墙 -${wallDmg}`, '#E6EEF8', 0.95);
            }
          }
          if (e.stateFrame >= e.stunDuration) e.state = 'chase';
          break;

        case 'pin_wall':
        case 'stun':
          e.stateFrame++; e.vx = 0;
          if (e.stateFrame >= e.stunDuration) e.state = 'chase';
          break;

        case 'launch':
          e.stateFrame++; e.vx *= 0.94;
          if (e.y <= this.groundY && e.vy <= 0 && e.stateFrame > 4) { e.state = 'knockdown'; e.stateFrame = 0; }
          break;

        case 'knockdown':
          e.stateFrame++; e.vx *= 0.75;
          if (e.stateFrame >= 40) e.state = 'chase';
          break;

        case 'bomb_fly': {
          // 机关火鸢失控弹射保龄球：撞到任意其他怪或落地/撞墙立即大爆炸！
          e.stateFrame++;
          e.vy -= 18 * DT;
          let hitOther = false;
          for (const other of this.enemies) {
            if (other === e || other.hp <= 0) continue;
            if (Math.abs(other.x - e.x) < 1.15 && Math.abs(other.y - e.y) < 1.35) {
              hitOther = true;
              break;
            }
          }
          if (hitOther || e.y <= this.groundY + 0.12 || e.x <= 2.0 || e.x >= this.roomWidth - 1.7 || e.stateFrame >= 36) {
            this._explodeFireKite(e);
          }
          break;
        }
      }

      e.x += e.vx * DT;
      e.y += e.vy * DT;
      if (!e.cfg.isFlying || e.state === 'bomb_fly') {
        if (e.y > this.groundY || e.vy > 0) e.vy -= FEEL_CONFIG.gravity * DT;
        if (e.y <= this.groundY) { e.y = this.groundY; e.vy = 0; }
      }
      if (e.cfg.isLeaper && e.y > this.groundY + 0.2 && e.state === 'hitstun') {
        e.hp -= Math.round(e.cfg.damage * 1.2);
        this._spawnPopup(e.x, e.y + 1.5, '坠地重创!', '#F6C177', 1.25);
        e.state = 'knockdown'; e.vy = -12;
      }
      // 敌军遇障碍物自动轻功跃过，绝不卡死在石墙/竹捆后
      if (!e.cfg.isFlying && e.y <= this.groundY + 0.05 && Math.abs(e.vx) > 0.4) {
        const lookX = e.x + Math.sign(e.vx) * 0.65;
        for (const obs of (this.obstacles || [])) {
          if (lookX >= obs.x - 0.15 && lookX <= obs.x + obs.w + 0.15) {
            e.vy = 10.2;
            break;
          }
        }
      }
      e.x = clamp(e.x, this.arenaLeft + 0.05, this.arenaRight - 0.05);
    }

    _explodeFireKite(kite) {
      if (kite.bombExploded) return;
      kite.bombExploded = true;
      kite.hp = 0;
      this.addShake(8, 12, 0, 1);
      this.camera.zoomPulse = Math.max(this.camera.zoomPulse, 0.04);
      this._spawnInkBurst(kite.x, kite.y + 0.4, 18, '#D6453A', 0);
      this._spawnSlash(kite.x, kite.y + 0.5, 4.6, 2.0, 1, '#F6C177', true, true, 'whirl_ring');
      this._spawnPopup(kite.x, kite.y + 1.6, '霹雳爆燃!', '#F6C177', 1.4);
      global.SoundFX.playHit('finisher', this.combo + 3);
      for (const other of this.enemies) {
        if (other === kite || other.hp <= 0) continue;
        if (Math.abs(other.x - kite.x) <= 2.55) {
          if (other.cfg.hasFrontShield && other.shieldBrokenTimer <= 0) {
            this._breakEnemyShield(other);
          }
          this._applyDamageToEnemy(other, 38, 40, 'heavy_push', 1.4 * Math.sign(other.x - kite.x || 1), 32, true);
        }
      }
      if (this.boss && Math.abs(this.boss.x - kite.x) <= 2.8) {
        this._applyDamageToBoss(38, true);
      }
    }

    _tickHazards() {
      const p = this.player;
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const hz = this.hazards[i];
        if (hz.kind === 'kite_bomb') {
          if (!hz.landed) {
            hz.vy -= 22 * DT;
            hz.y += hz.vy * DT;
            if (hz.y <= this.groundY) { hz.y = this.groundY; hz.vy = 0; hz.landed = true; }
          } else {
            hz.timer--;
            if (hz.timer <= 0) {
              this.addShake(4.5, 8, 0, 1);
              this._spawnInkBurst(hz.x, this.groundY + 0.3, 12, '#D6453A', 0);
              global.SoundFX.playHit('slam', 0);
              if (Math.abs(p.x - hz.x) <= hz.radius && p.y <= this.groundY + 1.35) {
                this._damagePlayer(hz.damage, p.x >= hz.x ? 1 : -1);
              }
              this.hazards.splice(i, 1);
            }
          }
        } else if (hz.kind === 'red_needle') {
          hz.x += hz.vx * DT;
          hz.y += hz.vy * DT;
          hz.life--;
          if (Math.abs(p.x - hz.x) < 0.65 && Math.abs((p.y + 0.9) - hz.y) < 0.95) {
            this._damagePlayer(hz.damage, Math.sign(hz.vx) || -1);
            this.hazards.splice(i, 1);
            continue;
          }
          if (hz.y <= this.groundY || hz.life <= 0) {
            this._spawnInkBurst(hz.x, this.groundY + 0.1, 4, '#C83E32', 0);
            this.hazards.splice(i, 1);
          }
        } else if (hz.kind === 'sleeve_zone') {
          hz.timer--;
          if (hz.timer === 0) {
            this.addShake(5.5, 9, 0, 1);
            this._spawnSlash(hz.x, this.groundY + 0.6, hz.w, 1.5, 1, '#D6453A', false, true, 'ground_slam');
            global.SoundFX.playHit('slash_heavy', 0);
            if (Math.abs(p.x - hz.x) <= hz.w * 0.5 && p.y <= this.groundY + 1.45) {
              this._damagePlayer(hz.damage, p.x >= hz.x ? 1 : -1);
            }
          }
          if (hz.timer <= -10) this.hazards.splice(i, 1);
        }
      }
    }

    _tickBoss(b) {
      const p = this.player;
      b.stateFrame++;
      const dist = Math.abs(p.x - b.x);
      const perfectWin = FEEL_CONFIG.perfectDodgeWindow + this.mods.bonusPerfectDodgeFrames;

      // 维护淡红鬼步残影
      for (let i = b.ghostTrails.length - 1; i >= 0; i--) {
        if (--b.ghostTrails[i].life <= 0) b.ghostTrails.splice(i, 1);
      }
      if ((Math.abs(b.vx) > 5.5 || b.state === 'shadow_dance_warn') && this.frameCount % 3 === 0) {
        b.ghostTrails.push({ x: b.x, y: b.y, facing: b.facing, umbrellaOpen: b.umbrellaOpen, life: 11, maxLife: 11 });
      }

      // 半血转二阶段：怨盛雨暗，解锁幽步三连影舞与满堂红袖阵
      if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
        b.phase = 2; b.maxPoise = 90; b.poise = 90;
        b.state = 'idle'; b.stateFrame = 0; b.vx = 0; b.vy = 0; b.y = this.groundY;
        b.umbrellaOpen = true;
        this.addShake(7, 14, 0, 1);
        this.camera.zoomPulse = 0.05;
        this.pushToast('二阶段·怨盛：地底传来呼喊声“阿禾，下来……”——声音在地板底下，不是她！', '#EB6F92');
        this.voiceFakeCues.push({ x: this.roomWidth * 0.5, y: this.groundY + 3.2, text: '“……声音在地板底下，不是她。”', life: 120 });
      }

      switch (b.state) {
        case 'idle': {
          b.facing = p.x >= b.x ? 1 : -1;
          b.umbrellaOpen = true;
          // 优雅鬼步游斗：出招间隙不再原地罚站，而是贴地轻盈滑步拉扯至 3.8~5.2 身位并拖出淡红残影！
          const desiredDist = b.phase === 2 ? 3.8 : 4.5;
          if (dist < desiredDist - 0.8) {
            b.vx = lerp(b.vx, -b.facing * 5.8, 0.14);
          } else if (dist > desiredDist + 1.2) {
            b.vx = lerp(b.vx, b.facing * 6.4, 0.14);
          } else {
            b.vx *= 0.86;
          }
          const wait = b.phase === 1 ? 32 : 20;
          if (b.stateFrame >= wait) {
            const roll = Math.random();
            if (b.phase === 2 && roll < 0.34 && b.lastMove !== 'shadow_dance') {
              // 二阶段招牌：幽步三连影舞
              b.lastMove = 'shadow_dance';
              b.shadowStep = 1; b.shadowParryCount = 0;
              this._startBossShadowStep(b);
            } else if (b.phase === 2 && roll < 0.56 && b.lastMove !== 'sleeve_array') {
              // 二阶段绝招：满堂红袖阵
              b.lastMove = 'sleeve_array';
              b.state = 'sleeve_array'; b.stateFrame = 0; b.arrayBeat = 0;
              b.umbrellaOpen = true;
              this._spawnPopup(b.x, b.y + 2.4, '满堂红袖阵!', '#D6453A', 1.25);
            } else if (dist >= 3.4 && roll < 0.78 && b.lastMove !== 'sleeve_whip') {
              // 中远距离：长水袖抽鞭（可弹反拽近！）
              b.lastMove = 'sleeve_whip';
              b.state = 'sleeve_whip_warn'; b.stateFrame = 0; b.hasDealtHit = false;
              b.umbrellaOpen = true;
              this._spawnPopup(b.x, b.y + 2.3, '长袖抽鞭', '#E8A29B', 1.05);
            } else if (roll < 0.82 && b.lastMove !== 'umbrella_thrust') {
              // 招牌快刀：鬼步合伞刺
              b.lastMove = 'umbrella_thrust';
              b.state = 'umbrella_thrust_warn'; b.stateFrame = 0; b.hasDealtHit = false;
              b.umbrellaOpen = false;
            } else {
              // 立体走位：撑伞升空 · 落红雨 + 斜坠刺
              b.lastMove = 'sky_rise';
              b.state = 'sky_rise'; b.stateFrame = 0; b.hasDealtHit = false;
              b.umbrellaOpen = true;
              b.vy = 12.8;
              b.vx = -b.facing * 2.5;
            }
          }
          break;
        }

        case 'umbrella_thrust_warn': {
          b.facing = p.x >= b.x ? 1 : -1;
          b.vx *= 0.72;
          if (22 - b.stateFrame === perfectWin) global.SoundFX.playTelegraphGlint();
          if (b.stateFrame >= 22) {
            b.state = 'umbrella_thrust_hit'; b.stateFrame = 0; b.hasDealtHit = false;
            b.vx = b.facing * 24.0;
            this._spawnSlash(b.x + b.facing * 1.8, b.y + 0.95, 3.6, 0.95, b.facing, '#D6453A', false, true, 'pierce_cone');
            global.SoundFX.playWhiff('spear');
          }
          break;
        }
        case 'umbrella_thrust_hit': {
          b.vx *= 0.88;
          if (!b.hasDealtHit && Math.abs(p.x - b.x) < 1.55 && Math.abs(p.y - b.y) < 1.6) {
            b.hasDealtHit = true;
            this._damagePlayer(14, b.facing);
          }
          if (b.stateFrame >= 8) {
            b.vx *= 0.25;
            b.state = 'idle'; b.stateFrame = 0;
          }
          break;
        }

        case 'sleeve_whip_warn': {
          b.facing = p.x >= b.x ? 1 : -1;
          b.vx *= 0.75;
          if (26 - b.stateFrame === perfectWin) global.SoundFX.playTelegraphGlint();
          if (b.stateFrame >= 26) {
            b.state = 'sleeve_whip_hit'; b.stateFrame = 0; b.hasDealtHit = false;
            this._spawnSlash(b.x + b.facing * (b.sleeveReach * 0.5), b.y + 1.0, b.sleeveReach, 0.9, b.facing, '#D6453A', false, true, 'iaido_line');
            global.SoundFX.playWhiff('sword');
          }
          break;
        }
        case 'sleeve_whip_hit': {
          const forward = (p.x - b.x) * b.facing;
          if (!b.hasDealtHit && forward >= -0.2 && forward <= b.sleeveReach && p.y <= b.y + 1.55) {
            b.hasDealtHit = true;
            this._damagePlayer(13, b.facing);
          }
          if (b.stateFrame >= 8) { b.state = 'idle'; b.stateFrame = 0; }
          break;
        }

        case 'sky_rise': {
          b.vy -= 26 * DT;
          if (b.stateFrame === 16 || b.stateFrame === 26 || b.stateFrame === 34) {
            // 落红雨：撒下斜落红纸伞骨针
            const dx = p.x - b.x;
            const dy = (this.groundY + 0.5) - b.y;
            const len = Math.hypot(dx, dy) || 1;
            const spd = 12.5;
            this.hazards.push({
              kind: 'red_needle',
              x: b.x, y: b.y + 0.6,
              vx: (dx / len) * spd + (Math.random() - 0.5) * 1.6,
              vy: (dy / len) * spd,
              damage: 8, life: 70
            });
            global.SoundFX.playWhiff('spear');
          }
          if (b.stateFrame >= 40) {
            b.state = 'sky_dive_warn'; b.stateFrame = 0;
            b.vx = 0; b.vy = 0; b.umbrellaOpen = false;
            b.diveTargetX = clamp(p.x, 2.5, this.roomWidth - 2.5);
            b.facing = b.diveTargetX >= b.x ? 1 : -1;
          }
          break;
        }
        case 'sky_dive_warn': {
          if (18 - b.stateFrame === perfectWin) global.SoundFX.playTelegraphGlint();
          if (b.stateFrame >= 18) {
            b.state = 'sky_dive_hit'; b.stateFrame = 0; b.hasDealtHit = false;
            const dx = b.diveTargetX - b.x;
            const dy = this.groundY - b.y;
            const t = 0.22;
            b.vx = dx / t; b.vy = dy / t;
            global.SoundFX.playWhiff('spear');
          }
          break;
        }
        case 'sky_dive_hit': {
          if (!b.hasDealtHit && Math.abs(p.x - b.x) < 1.5 && Math.abs(p.y - b.y) < 1.6) {
            b.hasDealtHit = true;
            this._damagePlayer(16, b.facing);
          }
          if (b.y <= this.groundY + 0.08 || b.stateFrame >= 24) {
            b.y = this.groundY; b.vx = 0; b.vy = 0;
            this.addShake(6, 10, 0, 1);
            this._spawnSlash(b.x, this.groundY + 0.4, 2.8, 1.1, b.facing, '#D6453A', false, true, 'ground_slam');
            // 伞尖短暂卡地 36 帧送输出窗口
            b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 36;
          }
          break;
        }

        case 'umbrella_guard': {
          b.vx *= 0.84;
          b.facing = p.x >= b.x ? 1 : -1;
          if (b.stateFrame >= 22) { b.state = 'idle'; b.stateFrame = 0; }
          break;
        }

        case 'shadow_dance_warn': {
          const warnLen = b.shadowStep === 3 ? 22 : 18;
          if (warnLen - b.stateFrame === perfectWin) global.SoundFX.playTelegraphGlint();
          if (b.stateFrame >= warnLen) {
            b.state = 'shadow_dance_hit'; b.stateFrame = 0; b.hasDealtHit = false;
            b.vx = b.facing * 18.0;
            this._spawnSlash(b.x + b.facing * 1.4, b.y + 1.0, 2.8, 1.3, b.facing, '#D6453A', b.shadowStep === 3, true, 'diag_down');
            global.SoundFX.playWhiff('sword');
          }
          break;
        }
        case 'shadow_dance_hit': {
          b.vx *= 0.85;
          if (!b.hasDealtHit && Math.abs(p.x - b.x) < 1.75 && Math.abs(p.y - b.y) < 1.6) {
            b.hasDealtHit = true;
            this._damagePlayer(b.shadowStep === 3 ? 18 : 10, b.facing);
          }
          if (b.stateFrame >= 8) {
            if (b.shadowStep < 3) {
              b.shadowStep++;
              this._startBossShadowStep(b);
            } else {
              b.vx = 0;
              b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 42;
            }
          }
          break;
        }

        case 'sleeve_array': {
          b.x = lerp(b.x, this.roomWidth * 0.5, 0.12);
          b.y = lerp(b.y, this.groundY + 3.4, 0.14);
          b.vx = 0; b.vy = 0;
          if (b.stateFrame >= 20 && (b.stateFrame - 20) % 24 === 0 && b.arrayBeat < 4) {
            b.arrayBeat++;
            const zoneX = clamp(p.x + (Math.random() - 0.5) * 1.2, 2.8, this.roomWidth - 2.8);
            this.hazards.push({ kind: 'sleeve_zone', x: zoneX, w: 3.0, timer: 24, maxTimer: 24, damage: 14 });
            global.SoundFX.playTelegraphGlint();
          }
          if (b.stateFrame >= 122) {
            b.y = this.groundY;
            b.state = 'stun'; b.stateFrame = 0; b.stunDuration = 45;
          }
          break;
        }

        case 'stun': {
          b.vx *= 0.8;
          if (b.stateFrame >= (b.stunDuration || 40)) {
            b.state = 'idle'; b.stateFrame = 0; b.umbrellaOpen = true;
          }
          break;
        }
      }

      if (b.state !== 'sleeve_array') {
        b.x = clamp(b.x + b.vx * DT, this.arenaLeft + 0.2, this.arenaRight - 0.2);
        b.y = Math.max(this.groundY, b.y + b.vy * DT);
      }
    }

    _startBossShadowStep(b) {
      const p = this.player;
      const side = b.shadowStep % 2 === 1 ? 1 : -1;
      b.x = clamp(p.x + side * 2.8, this.arenaLeft + 0.6, this.arenaRight - 0.6);
      b.prevX = b.x;
      b.y = this.groundY;
      b.vx = 0; b.vy = 0;
      b.facing = p.x >= b.x ? 1 : -1;
      b.umbrellaOpen = false;
      b.state = 'shadow_dance_warn';
      b.stateFrame = 0;
      b.hasDealtHit = false;
      this._spawnInkBurst(b.x, b.y + 1.0, 10, '#A82626', 0);
    }

    getBossCracks() {
      const span = this.arenaRight - this.arenaLeft;
      return [this.arenaLeft + span * 0.22, this.arenaLeft + span * 0.5, this.arenaLeft + span * 0.78];
    }

    _emitFakeVoiceCue(trueX) {
      if (!this.boss) return;
      const lines = ['“阿禾，过来…我在地板底下…”', '“哥？把我的短褂收了…”', '“救我！往这边跑！”'];
      const fakeX = this.boss.phase === 2 ? clamp(this.roomWidth - trueX, 3.2, this.roomWidth - 3.2) : trueX;
      this.voiceFakeCues.push({
        x: fakeX,
        y: this.groundY + 3.5,
        text: lines[Math.floor(Math.random() * lines.length)],
        life: 65
      });
    }

    _damagePlayer(rawDmg, dir, attacker) {
      const p = this.player;
      if (FEEL_CONFIG.godMode || p.invincibleTimer > 0) return;

      // 招架拦截：所有伤害都走这里，所以在这一处挡住即可（敌招也走同一入口）
      if (p.state === 'parry' && p.stateFrame <= FEEL_CONFIG.parryActiveFrames) {
        this._onParrySuccess(attacker || null);
        return;
      }

      // 反向拼刀：敌刀先到，但玩家也在迎面对刀 => 同样算金铁交鸣。
      // 普通难度克制：只在起手末段~判定中给这层宽限；噩梦全开，整个招式都算。
      if (attacker && this._tryClashFromDamage(attacker)) return;

      if (p.state === 'dodge' && p.stateFrame >= FEEL_CONFIG.dodgeIFrameStart && p.stateFrame <= FEEL_CONFIG.dodgeIFrameEnd) {
        return;
      }

      let dmg = rawDmg;
      const hasSuperArmor = p.state === 'attack' && p.currentMove && p.currentMove.superArmor && p.stateFrame >= 4;
      if (hasSuperArmor) dmg *= 0.35;

      const wasAboveGate = (p.hp / p.maxHp) > FEEL_CONFIG.lowHpThreshold;
      if (!wasAboveGate) dmg *= FEEL_CONFIG.lowHpDamageMul;
      dmg = Math.max(1, Math.round(dmg));

      // 武学【护心灯】致命一击爆燃免死
      if (p.hp - dmg <= 0 && p.lanternShieldReady) {
        p.lanternShieldReady = false;
        p.hp = Math.round(p.maxHp * 0.25);
        p.invincibleTimer = 90;
        this.addShake(9, 14);
        this._spawnSlash(p.x, p.y + 0.9, 5.5, 2.2, p.facing, '#F6C177', true, false, 'whirl_ring');
        this._spawnPopup(p.x, p.y + 2.3, '护心灯爆燃·免死!', '#F6C177', 1.4);
        for (const e of this.enemies) e.vx = Math.sign(e.x - p.x || 1) * 9;
        return;
      }

      if (wasAboveGate && p.hp - dmg <= 0) {
        p.hp = 1;
        this._spawnPopup(p.x, p.y + 2.2, '锁血·死里逃生!', '#EB6F92', 1.25);
      } else {
        p.hp = Math.max(0, p.hp - dmg);
      }

      p.flashFrames = 4;
      p.invincibleTimer = 38;
      this.addShake(6, 10);
      this._spawnPopup(p.x, p.y + 1.8, `-${dmg}`, '#EB6F92', 1.15);
      global.SoundFX.duckAmbience(0.15, 0.35);
      global.SoundFX.playHit('slam', 0);

      if (p.hp <= 0) {
        this.deadState = true;
        return;
      }
      if (!hasSuperArmor) {
        p.state = 'hurt'; p.stateFrame = 0; p.currentMove = null;
        p.vx = (dir || -p.facing) * 4.5;
        this.camera.targetZoom = 1.0;
      }
    }

    _tryDropRelic(relicId) {
      if (!relicId || !global.SaveSystem) return;
      if (global.SaveSystem.unlockRelic(relicId)) {
        const cfg = global.GameData.RELIC_LORE.find(r => r.id === relicId);
        if (cfg) {
          this.newRelicsThisRun.push(cfg.name);
          this.pushToast(`【旧物志】拾得信物「${cfg.name}」！可在主界面翻阅暗线`, '#F6C177');
        }
      }
    }

    _onEnemyKilled(e) {
      this.totalKills++;
      // 同伴被处决 => 周围短打影贼惊惧后跳半步，随后急扑
      for (const o of this.enemies) {
        if (o === e || o.typeId !== 'dagger_thief') continue;
        if (Math.abs(o.x - e.x) < 5.0 && o.state === 'chase') {
          o.startledTimer = 14;
        }
      }
      // 死亡零尸体残留 -> 炸成浓墨碎滴消散！
      this._spawnInkBurst(e.x, e.y + 0.9, 16, '#111524');
      if (e.cfg.isElite) {
        this._tryDropRelic('torn_shoe');
      }
    }

    _onBossKilled() {
      this.totalKills++;
      this._spawnInkBurst(this.boss.x, this.boss.y + 1.2, 26, '#B82E26', 0);
      this.boss = null;
      this.decoys = [];
      this.hazards = [];
      this.slowMoFrames = 26;
      this.addShake(10, 18, 0, 1);
      this.bestHighlight = '红袖斩断 · 见歪铜丝收伞指路';
      this.pushToast('【方案A反转】红袖斩断，她认出鞘口歪掉的第三道铜丝，哑然收伞推过阿禾，断袖指向地底石阶！', '#F6C177');

      if (this.mode === 'chapter') {
        this._tryDropRelic('red_sleeve');
        if (this.difficulty === 'nightmare') this._tryDropRelic('crooked_wire');
        if (global.SaveSystem) {
          global.SaveSystem.data.nightmareUnlocked = true;
          global.SaveSystem.save();
        }
        const isNightmare = this.difficulty === 'nightmare';
        this.settlementReward = {
          coins: isNightmare ? 200 : 120,
          shards: isNightmare ? 4 : 2,
          isDefeat: false,
          settled: false
        };
        this.victoryState = true;
      } else {
        this.pushToast('已斩断水碓木槌妖！', '#F6C177');
      }
    }

    _tickChapterFlow() {
      const zones = CHAPTER1_SCROLL.zones;
      const z = zones[this.roomIndex];
      if (!z) return;

      // 跑图探索态：向右过桥/推进，踏过 triggerX 即落水墨结界开启封锁战
      if (this.zoneState === 'explore') {
        this.arenaLeft = Math.max(1.8, z.startX - 0.5);
        this.arenaRight = this.roomWidth - 1.5;
        if (this.player.x >= z.triggerX) {
          this.zoneState = 'locked';
          this.arenaLeft = z.lockLeft;
          this.arenaRight = z.lockRight;
          this.waveIndex = 0;
          this.waveDelay = 18;
          this.pushToast(`${z.title} — ${z.subtitle}`);
          if (z.ambientVoice) this.pushToast(`【志怪】${z.ambientVoice}`, '#E8A29B');
          if (z.isBossRoom) this.spawnBoss();
        }
        return;
      }

      // 封锁战态：清完当前境全部波次后解除结界，无缝跑图奔赴下一境
      if (z.isBossRoom) return;

      if (this.enemies.length === 0) {
        if (this.waveIndex < z.waves.length) {
          if (this.waveDelay > 0) this.waveDelay--;
          else {
            const wave = z.waves[this.waveIndex++];
            for (const sp of wave) this.spawnEnemy(sp.type, sp.x);
            this.waveDelay = 48;
          }
        } else {
          this.zoneState = 'explore';
          this.arenaRight = this.roomWidth - 1.5;
          global.SoundFX.playCopperChime();

          if (z.dropRelic) this._tryDropRelic(z.dropRelic);
          if (z.autoPerk) {
            const avail = PERK_POOL.filter(pk => !this.player.perks.has(pk.id));
            if (avail.length > 0) {
              const pick = avail[Math.floor(Math.random() * avail.length)];
              this.player.perks.add(pick.id);
              this.pushToast(`灯火拾遗：自动习得【${pick.name}】(${pick.desc})`, '#9CCFD8');
            }
          }
          if (z.draftAfter === 'weapon' && !this.player.weapons[1]) {
            this.draftState = {
              type: 'weapon',
              title: '选择副兵器 · 开启换兵连携',
              options: [
                { id: 'fist',   name: '拳铠', tag: '五段拳脚 · 叠劲升龙', desc: '第4段高鞭腿+蓄力升龙拳；连携【剑落拳起】挑飞空连' },
                { id: 'spear',  name: '长枪', tag: '双手持杆 · 枪尖钉墙', desc: '枪尖1.3倍暴击；连携【引剑出枪】贯穿钉墙' },
                { id: 'hammer', name: '重锤', tag: '双手扛锤 · 霸体碎盾', desc: '出招霸体减伤；连携【断剑开山】范围震晕60帧' }
              ]
            };
          } else if (z.draftAfter === 'perk') {
            const shuffled = [...PERK_POOL].filter(pk => !this.player.perks.has(pk.id)).sort(() => Math.random() - 0.5);
            this.draftState = {
              type: 'perk',
              title: '水碓房前整备 · 金色心法三选一 (+35%回血)',
              options: shuffled.slice(0, 3)
            };
          }

          if (this.roomIndex + 1 < zones.length) {
            this.roomIndex++;
            if (!this.draftState) {
              this.pushToast('✦ 封锁解除！向右继续前行 →', '#7CE38B');
            }
          }
        }
      }
    }

    addShake(mag, frames, dirX = 0, dirY = 0) {
      const m = mag * FEEL_CONFIG.shakeMul;
      if (m <= 0) return;
      const add = Math.min(0.85, Math.sqrt(m) * 0.24);
      this.camera.trauma = clamp(this.camera.trauma + add, 0, 1);
      if (m > this.camera.shakeMag) {
        this.camera.shakeMag = m;
        this.camera.shakeFrames = Math.max(this.camera.shakeFrames, frames || 8);
      }
      if (dirX !== 0 || dirY !== 0) {
        this.camera.kickX = clamp(this.camera.kickX + dirX * m * 1.45, -18, 18);
        this.camera.kickY = clamp(this.camera.kickY + dirY * m * 1.55, -18, 18);
      }
    }

    _spawnInkBurst(x, y, count, color, dirX = 0) {
      for (let i = 0; i < count; i++) {
        const pt = this.particles.acquire();
        pt.x = x + (Math.random() - 0.5) * 0.45;
        pt.y = y + (Math.random() - 0.5) * 0.55;
        let ang, spd;
        if (dirX !== 0 && i < count * 0.72) {
          // 72% 沿攻击前进方向 ±38° 锥形高速喷溅
          const baseAng = dirX > 0 ? 0.12 : Math.PI - 0.12;
          ang = baseAng + (Math.random() - 0.5) * 1.32;
          spd = 4.2 + Math.random() * 9.5;
        } else {
          ang = Math.random() * Math.PI * 2;
          spd = 2.2 + Math.random() * 6.5;
        }
        pt.vx = Math.cos(ang) * spd;
        pt.vy = Math.sin(ang) * spd + 2.6;
        pt.size = 3.2 + Math.random() * 5.8;
        pt.color = color || '#15192B';
        pt.life = 15 + Math.floor(Math.random() * 14);
        pt.maxLife = pt.life;
      }
    }

    _spawnPopup(x, y, text, color, scale) {
      const pop = this.popups.acquire();
      pop.x = x; pop.y = y; pop.vy = 2.4;
      pop.text = text; pop.color = color || '#fff'; pop.scale = scale || 1;
      pop.life = 38; pop.maxLife = 38;
    }

    _spawnSwordImpact(victim) {
      const facing = this.player.facing;
      this._spawnSlash(victim.x - facing * victim.w * 0.35, victim.y + victim.h * 0.55,
        0, 0, facing, '#FFD58C', false, false, null, 'swordImpactB', 16);
    }

    _spawnSlash(x, y, w, h, facing, color, gold, crimson, fxType, tag, life = 11) {
      const s = this.slashes.acquire();
      s.x = x; s.y = y; s.w = w; s.h = h;
      s.facing = facing; s.color = color;
      s.gold = !!gold; s.crimson = !!crimson;
      s.fxType = fxType || 'diag_down';
      // tag 由渲染层选择特效，不参与判定。
      s.tag = tag || null;
      this._slashSeq = (this._slashSeq || 0) + 1;
      s.spawnId = this._slashSeq;
      s.age = 0;
      s.life = life; s.maxLife = life;
      return s;
    }

    _tickPoolsAndCamera() {
      const p = this.player;
      const cam = this.camera;

      // 主角二阶阻尼弹簧挤压拉伸回归 (1, 1)
      p.squashVx = (p.squashVx + (1 - p.squashX) * 0.34) * 0.62;
      p.squashVy = (p.squashVy + (1 - p.squashY) * 0.34) * 0.62;
      p.squashX += p.squashVx;
      p.squashY += p.squashVy;

      if (p.landCushionFrames > 0) p.landCushionFrames--;

      // 镜头水平前瞻防晕：持续朝同方向移动超过 8 帧才缓慢切换前瞻，避免转身拼刀剧烈拉扯
      const moveDir = (this.input.held.right ? 1 : 0) - (this.input.held.left ? 1 : 0);
      if (moveDir !== 0 && moveDir === cam.lastMoveDir) {
        cam.dirHoldFrames++;
      } else if (moveDir !== 0) {
        cam.lastMoveDir = moveDir;
        cam.dirHoldFrames = 1;
      } else {
        cam.dirHoldFrames = 0;
      }
      if (cam.dirHoldFrames >= 8) {
        cam.lookahead = lerp(cam.lookahead, cam.lastMoveDir * 1.55, 0.065);
      } else if (Math.abs(p.vx) < 0.4) {
        cam.lookahead = lerp(cam.lookahead, p.facing * 1.05, 0.03);
      }

      const halfView = 10.0;
      const minCam = this.zoneState === 'locked' ? Math.max(halfView, this.arenaLeft + halfView - 0.8) : halfView;
      const maxCam = this.zoneState === 'locked' ? Math.min(this.roomWidth - halfView, this.arenaRight - halfView + 0.8) : (this.roomWidth - halfView);
      const targetCamX = minCam <= maxCam
        ? clamp(p.x + cam.lookahead, minCam, maxCam)
        : (this.arenaLeft + this.arenaRight) * 0.5;
      cam.x = lerp(cam.x, targetCamX, 0.14);

      cam.zoomPulse *= 0.84;
      if (cam.zoomPulse < 0.001) cam.zoomPulse = 0;
      cam.zoom = lerp(cam.zoom, cam.targetZoom + cam.zoomPulse, 0.22);

      // 创伤值² 震屏 + 方向性 Kick 回弹
      if (cam.trauma > 0 || Math.abs(cam.kickX) > 0.1 || Math.abs(cam.kickY) > 0.1) {
        const amp = cam.trauma * cam.trauma * 16 * FEEL_CONFIG.shakeMul;
        cam.shakeX = (Math.random() * 2 - 1) * amp + cam.kickX;
        cam.shakeY = (Math.random() * 2 - 1) * amp * 0.72 + cam.kickY;
        cam.trauma = Math.max(0, cam.trauma - 0.055);
        cam.kickX *= 0.72;
        cam.kickY *= 0.72;
        if (cam.shakeFrames > 0) cam.shakeFrames--;
        if (cam.trauma === 0) cam.shakeMag = 0;
      } else {
        cam.shakeX = 0; cam.shakeY = 0; cam.shakeMag = 0; cam.kickX = 0; cam.kickY = 0;
      }

      for (const pt of this.particles.items) {
        if (!pt.active) continue;
        pt.age++; pt.x += pt.vx * DT; pt.y += pt.vy * DT; pt.vy -= 22 * DT;
        if (pt.y < this.groundY) { pt.y = this.groundY; pt.vy *= -0.3; pt.vx *= 0.6; }
        if (--pt.life <= 0) pt.active = false;
      }
      for (const pop of this.popups.items) {
        if (!pop.active) continue;
        pop.age++; pop.y += pop.vy * DT; pop.vy *= 0.92;
        if (--pop.life <= 0) pop.active = false;
      }
      for (const s of this.slashes.items) {
        if (!s.active) continue;
        // 突进与下落随剑移动，收招或接下一刀后余光留在原处。
        if (s.spawnId === p.swordSlashId && p.state === 'attack' && p.slashSpawned &&
            p.stateFrame < p.currentMove.startup + p.currentMove.active) {
          s.bladeX = p.x; s.bladeY = p.y;
        }
        s.age++; if (--s.life <= 0) s.active = false;
      }
      for (const img of this.afterimages.items) {
        if (!img.active) continue;
        img.age++;
        if (img.explodeTimer > 0) {
          img.explodeTimer--;
          if (img.explodeTimer === 0) {
            this._spawnSlash(img.x, img.y + 0.9, 2.6, 1.5, img.facing, '#E6EEF8', false, false, 'whirl_ring');
            for (const e of this.enemies) {
              if (Math.abs(e.x - img.x) <= 2.2) this._applyDamageToEnemy(e, 38, 20, 'push', 0.8 * img.facing, 20, true);
            }
          }
        }
        if (--img.life <= 0) img.active = false;
      }
      for (let i = this.toasts.length - 1; i >= 0; i--) if (--this.toasts[i].life <= 0) this.toasts.splice(i, 1);
      for (let i = this.voiceFakeCues.length - 1; i >= 0; i--) if (--this.voiceFakeCues[i].life <= 0) this.voiceFakeCues.splice(i, 1);
    }
  }

  global.CombatWorld = CombatWorld;
})(window);
