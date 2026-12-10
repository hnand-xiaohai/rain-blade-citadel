/**
 * 《雨夜兵城》正式版原画序列帧与分层水墨刀光渲染器 v4 (Q 版石青水墨定稿)
 * ------------------------------------------------------------------
 * 100% 废除代码几何拼人！全部渲染 2.5 头身 Q 版石青水墨定稿原画 (30 张透明 PNG)：
 * 1. 主角 24 帧，按 美术定稿/Q版水墨序列帧垫图提示词_定稿版.md 的五张图集切出 ——
 *    图集1 待机/疾跑/起跳/前滚翻/贴地滑步，图集2 单手剑四段连招+上挑+居合，
 *    图集3 拳铠/长枪/重锤副兵器，图集5 招架/受击/倒地/起身/喘息。
 * 2. 敌人 6 帧 Q 版妖卒：竹篱小妖、挥刃前扑、跳涧伏地、学声鬼、红布精英、受击折腰。
 * 3. 8 种独立分层水墨刀光特效（45°斜劈月牙 / 水平压扁透视横扫椭圆 / 破空刺芒气锥 / 飞燕满月重环 / 一字居合寒芒等）
 */
(function (global) {
  'use strict';

  const { UNIT, FEEL_CONFIG, WEAPONS } = global.GameData;
  function lerp(a, b, t) { return a + (b - a) * t; }

  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rad = Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
    };
  }

  // 全部统一为 724x724 画布，脚底锚点 (380, 595)
  const SPRITE_KEYS = [
    // —— 2.5 头身 Q 版石青水墨定稿图集（见 美术定稿/Q版水墨序列帧垫图提示词_定稿版.md）——
    // 图集1 基础移动：待机 / 疾跑两拍 / 起跳 / 前滚翻 / 贴地滑步
    'Q1_01', 'Q1_02', 'Q1_03', 'Q1_04', 'Q1_05', 'Q1_06',
    // 图集2 单手剑：斜劈 / 横砍 / 穿心刺 / 飞燕旋斩 / 上挑撩云 / 居合蓄力
    'Q2_01', 'Q2_02', 'Q2_03', 'Q2_04', 'Q2_05', 'Q2_06',
    // 图集3 副兵器：拳铠直拳 / 拳铠回旋踢 / 长枪平刺 / 长枪上撩 / 重锤蓄力 / 重锤砸地
    'Q3_01', 'Q3_02', 'Q3_03', 'Q3_04', 'Q3_05', 'Q3_06',
    // 图集5 招架 / 受击 / 倒地 / 起身 / 喘息
    'Q5_01', 'Q5_02', 'Q5_03', 'Q5_04', 'Q5_05', 'Q5_06',
    // 图集4 Q 版妖卒：竹篱小妖 / 挥刃前扑 / 跳涧伏地 / 学声鬼 / 红布精英 / 受击折腰
    'E6_01', 'E6_02', 'E6_03', 'E6_04', 'E6_05', 'E6_06',
    // —— 104 帧商业精品主角扩展序列帧（存在即自动启用，未生成时无缝回退至 Q1~Q5）——
    'Q_IDLE_01', 'Q_IDLE_02', 'Q_IDLE_03', 'Q_IDLE_04', 'Q_IDLE_05', 'Q_IDLE_06', 'Q_START_01', 'Q_STOP_01',
    'Q_RUN_01', 'Q_RUN_02', 'Q_RUN_03', 'Q_RUN_04', 'Q_RUN_05', 'Q_RUN_06', 'Q_RUN_07', 'Q_RUN_08',
    'Q_JUMP_01', 'Q_JUMP_02', 'Q_JUMP_03', 'Q_JUMP_04', 'Q_JUMP_05', 'Q_JUMP_06', 'Q_JUMP_07', 'Q_JUMP_08',
    'Q_ROLL_01', 'Q_ROLL_02', 'Q_ROLL_03', 'Q_SLIDE_01', 'Q_SLIDE_02', 'Q_SLIDE_03', 'Q_DASH_01', 'Q_DASH_02',
    'Q_PARRY_01', 'Q_PARRY_02', 'Q_PARRY_03', 'Q_HURT_01', 'Q_HURT_02', 'Q_DOWN_01', 'Q_RISE_01', 'Q_RISE_02',
    'Q_SW1_01', 'Q_SW1_02', 'Q_SW1_03', 'Q_SW1_04',
    'Q_SW2_01', 'Q_SW2_02', 'Q_SW2_03', 'Q_SW2_04',
    'Q_SW3_01', 'Q_SW3_02', 'Q_SW3_03', 'Q_SW3_04',
    'Q_SW4_01', 'Q_SW4_02', 'Q_SW4_03', 'Q_SW4_04',
    'Q_SWUP_01', 'Q_SWUP_02', 'Q_SWUP_03', 'Q_SWPL_01', 'Q_SWPL_02', 'Q_IAI_01', 'Q_IAI_02', 'Q_IAI_03',
    'Q_FIST_01', 'Q_FIST_02', 'Q_FIST_03', 'Q_FIST_04', 'Q_FIST_05', 'Q_FIST_06', 'Q_FIST_07', 'Q_FIST_08',
    'Q_FIST_09', 'Q_FIST_10', 'Q_FIST_11', 'Q_FIST_12',
    'Q_SPR_01', 'Q_SPR_02', 'Q_SPR_03', 'Q_SPR_04', 'Q_SPR_05', 'Q_SPR_06', 'Q_SPR_07', 'Q_SPR_08',
    'Q_SPR_09', 'Q_SPR_10', 'Q_SPR_11', 'Q_SPR_12',
    'Q_HAM_01', 'Q_HAM_02', 'Q_HAM_03', 'Q_HAM_04', 'Q_HAM_05', 'Q_HAM_06', 'Q_HAM_07', 'Q_HAM_08'
    // Q_HAM_09..14 / Q_SWAP_01..02 属于 sheet13_hammer2_8f.jpg，图还没生成。
    // 先不登记：加载器会为每个键发一次 404 请求，登记了缺口图只会刷一屏失败请求。
    // 图到位后在这里补回来，并按分镜总表接进 SWORD_MULTI_FRAMES / 换兵连击。
  ];

  // 四把兵器各段招式 4 帧起承转合映射（蓄势 -> 动势 -> 极点挥击 -> 卸力收招）
  const SWORD_MULTI_FRAMES = {
    // 单手旧剑 24 帧
    S04: ['Q_SW1_01', 'Q_SW1_02', 'Q_SW1_03', 'Q_SW1_04'],
    S06: ['Q_SW2_01', 'Q_SW2_02', 'Q_SW2_03', 'Q_SW2_04'],
    S08: ['Q_SW3_01', 'Q_SW3_02', 'Q_SW3_03', 'Q_SW3_04'],
    S10: ['Q_SW4_01', 'Q_SW4_02', 'Q_SW4_03', 'Q_SW4_04'],
    S_LAUNCH: ['Q_SWUP_01', 'Q_SWUP_02', 'Q_SWUP_02', 'Q_SWUP_03'],
    S09: ['Q_SWUP_01', 'Q_SWUP_02', 'Q_SWUP_02', 'Q_SWUP_03'],
    S13: ['Q_SWPL_01', 'Q_SWPL_02', 'Q_SWPL_02', 'Q_SWPL_02'],
    S11: ['Q_IAI_01', 'Q_IAI_02', 'Q_IAI_03', 'Q_IAI_03'],
    // 黑铁拳铠 12 帧
    F01: ['Q_FIST_01', 'Q_FIST_02', 'Q_FIST_03', 'Q_FIST_01'],
    F02: ['Q_FIST_04', 'Q_FIST_05', 'Q_FIST_05', 'Q_FIST_01'],
    F03: ['Q_FIST_06', 'Q_FIST_07', 'Q_FIST_07', 'Q_FIST_08'],
    F04: ['Q_FIST_06', 'Q_FIST_07', 'Q_FIST_07', 'Q_FIST_08'],
    F07: ['Q_FIST_09', 'Q_FIST_10', 'Q_FIST_10', 'Q_FIST_01'],
    F09: ['Q_FIST_11', 'Q_FIST_12', 'Q_FIST_12', 'Q_FIST_08'],
    // 红缨长枪 12 帧
    P01: ['Q_SPR_01', 'Q_SPR_02', 'Q_SPR_03', 'Q_SPR_04'],
    P04: ['Q_SPR_05', 'Q_SPR_06', 'Q_SPR_06', 'Q_SPR_07'],
    P08: ['Q_SPR_08', 'Q_SPR_09', 'Q_SPR_09', 'Q_SPR_10'],
    // 双手重锤 8 帧
    H01: ['Q_HAM_01', 'Q_HAM_02', 'Q_HAM_03', 'Q_HAM_04'],
    H03: ['Q_HAM_02', 'Q_HAM_03', 'Q_HAM_04', 'Q_HAM_05'],
    H04: ['Q_HAM_03', 'Q_HAM_05', 'Q_HAM_06', 'Q_HAM_07'],
    H06: ['Q_HAM_04', 'Q_HAM_05', 'Q_HAM_06', 'Q_HAM_08']
  };

  const WEAPON_ICON_MAP = {
    sword:  './assets/weapons_all/w11.png',
    fist:   './assets/weapons_all/w01.png',
    spear:  './assets/weapons_all/w04.png',
    hammer: './assets/weapons_all/w06.png'
  };

  // 旧版剪影帧 -> 2.5 头身 Q 版定稿帧。
  // 招式表(action-data.js)只管手感数值与判定框，管美术的这层单独一张表：
  // 换皮不必动平衡数据，也不会把 50 多条招式的命中帧/前摇帧改错。
  const MOVE_SPRITE_MAP = {
    // 单手剑：斜劈 / 横砍 / 穿心刺 / 飞燕旋斩 / 上挑撩云
    S03: 'Q2_06', S04: 'Q2_01', S05: 'Q2_06', S06: 'Q2_02',
    S08: 'Q2_03', S09: 'Q2_05', S10: 'Q2_04', S13: 'Q2_01',
    S_LAUNCH: 'Q2_05', S11: 'Q2_06',
    // 拳铠：直拳 / 腾空回旋踢
    F01: 'Q3_01', F02: 'Q3_02', F03: 'Q3_01', F04: 'Q3_01',
    F07: 'Q3_02', F09: 'Q3_02',
    // 长枪：平刺 / 上撩
    P01: 'Q3_03', P04: 'Q3_03', P08: 'Q3_04',
    // 重锤：蓄力 / 砸地
    H01: 'Q3_05', H03: 'Q3_05', H04: 'Q3_06', H06: 'Q3_06',
    // 通用：待机 / 跑 / 跳 / 闪避 / 招架 / 受击
    S01: 'Q1_01', G_IDLE: 'Q1_01', G_JUMP: 'Q1_04',
    G_RUN1: 'Q1_02', G_RUN2: 'Q1_03',
    D04: 'Q1_05', D06: 'Q1_06',
    S_PARRY: 'Q5_01', S_HURT: 'Q5_02'
  };

  // 起手/收招的公用帧：低蹲按鞘的姿态对四把兵器都成立，
  // 省掉「长枪配拳铠起手」这类武器错配。
  const WINDUP_SPRITE = 'Q2_06';
  const WINDUP_SPRITE_AIR = 'Q1_04';
  const IDLE_SPRITE = 'Q1_01';
  const JUMP_SPRITE = 'Q1_04';

  // 前摇按兵器取图：Q3 表里各兵器的蓄势姿态不同，
  // 持重锤却用剑的按鞘蹲姿会像「从剑鞘里抡锤」。
  const WINDUP_BY_WEAPON = { sword: 'Q2_06', fist: 'Q3_01', spear: 'Q3_03', hammer: 'Q3_05' };
  function windupFor(wId, onGround) {
    if (!onGround) return WINDUP_SPRITE_AIR;
    return WINDUP_BY_WEAPON[wId] || WINDUP_SPRITE;
  }

  // 旧键（可能来自招式表）换到 Q 版帧；已经是 Q 版的键原样返回。
  function q(key) {
    return MOVE_SPRITE_MAP[key] || key || IDLE_SPRITE;
  }

  // 加载期一次性「紧致裁切 + 预缩放 + 白闪剪影」离屏烘焙。
  // 724×724 原画有约 60% 透明空白，每帧实时采样 1200 万像素是主要掉帧源；
  // 烘焙后每帧只采样裁切后的内容，且受击闪白走预烘焙图，彻底不碰 ctx.filter。
  const BAKE_TARGET_H = 260; // 实机最大使用高度约 0.36 × 724 ≈ 260px

  // 敌人专属原画的绘制高度 = 身位高 × 此比例。
  // 1.49 沿用旧妖影原画（bamboo 0.31 / leaper 0.27 / ghost 0.31）的实际比例，
  // 换 Q 版帧后三类怪的体型与改动前保持一致。
  const ENEMY_SPRITE_H_RATIO = 1.10;
  const HERO_DRAW_SCALE = 0.255;

  function bakeSprite(img) {
    const sw = img.naturalWidth, sh = img.naturalHeight;
    const tmp = document.createElement('canvas');
    tmp.width = sw; tmp.height = sh;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(img, 0, 0);

    let data;
    try { data = tctx.getImageData(0, 0, sw, sh).data; }
    catch (e) { data = null; } // file:// 下可能被跨域策略拦住，退回整图

    let minX = 0, minY = 0, maxX = sw - 1, maxY = sh - 1;
    if (data) {
      minX = sw; minY = sh; maxX = -1; maxY = -1;
      for (let y = 0; y < sh; y++) {
        const row = y * sw * 4;
        for (let x = 0; x < sw; x++) {
          if (data[row + x * 4 + 3] > 8) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) { minX = 0; minY = 0; maxX = sw - 1; maxY = sh - 1; }
    }
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const bakeScale = Math.min(1, BAKE_TARGET_H / ch);

    const make = (white) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(cw * bakeScale));
      c.height = Math.max(1, Math.round(ch * bakeScale));
      const cx = c.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(tmp, minX, minY, cw, ch, 0, 0, c.width, c.height);
      if (white) {
        cx.globalCompositeOperation = 'source-in';
        cx.fillStyle = '#fff';
        cx.fillRect(0, 0, c.width, c.height);
      }
      return c;
    };

    return { canvas: make(false), white: make(true), cropX: minX, cropY: minY, cropW: cw, cropH: ch, ready: true };
  }

  class SpriteAtlasLoader {
    constructor() {
      this.sprites = {};
      this.weapons = {};
      for (const k of SPRITE_KEYS) {
        this.sprites[k] = { ready: false };
        const img = new Image();
        img.onload = () => { this.sprites[k] = bakeSprite(img); };
        img.src = `./assets/sprites/${k}.png`;
      }
      for (const [k, url] of Object.entries(WEAPON_ICON_MAP)) {
        const img = new Image();
        img.src = url;
        this.weapons[k] = img;
      }
    }
    ready(img) {
      return img && img.complete && img.naturalWidth > 0;
    }
  }

  class GameRenderer {
    constructor(canvas, world) {
      this.canvas = canvas;
      // 不透明画布省掉每帧 alpha 混合。
      // ponytail: 不开 desynchronized —— 实测在 Windows Chromium 上会把 rAF 拖到 1fps
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.world = world;
      this.atlas = new SpriteAtlasLoader();
      this.sparks = [];
      this.lastComboSeen = 0;
      this._hpTrailRatio = 1;
      // 动态朱砂红发带物理拉丝尾迹（固定10点环形复用，零每帧GC分配）
      this._ribbonPts = Array.from({ length: 10 }, () => ({ x: 0, y: 0, init: false }));

      // 渐变/背景只在尺寸或状态变化时重建，局内每帧创建次数为 0
      this._bgCache = null;
      this._homeBgCache = null;
      this._lampGlow = null;
      this._bossLampGlow = null;
      this._threatGradL = null;
      this._threatGradR = null;

      // FPS / 帧耗时监控
      this._fpsFrames = 0;
      this._fpsAcc = 0;
      this._fpsValue = 0;
      this._frameMs = 0;

      this.rainDrops = Array.from({ length: 50 }, () => ({
        x: Math.random() * 1280,
        y: Math.random() * 720,
        len: 16 + Math.random() * 18,
        spd: 10 + Math.random() * 6
      }));
    }

    _getBgGradient(ctx, W, H, kind) {
      const key = `${kind}:${W}x${H}`;
      if (this._bgCache && this._bgCache.key === key) return this._bgCache.grad;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      if (kind === 'nightmare') {
        g.addColorStop(0, '#C5CCD2'); g.addColorStop(0.72, '#B3BBC2'); g.addColorStop(1, '#8E969E');
      } else if (kind === 'lowhp') {
        g.addColorStop(0, '#DFDCD5'); g.addColorStop(0.72, '#D1CDC4'); g.addColorStop(1, '#B8B3A9');
      } else if (kind === 'home') {
        g.addColorStop(0, '#F0EDE5'); g.addColorStop(0.65, '#E4DFD3'); g.addColorStop(1, '#CEC9BE');
      } else {
        g.addColorStop(0, '#F1EEE7'); g.addColorStop(0.68, '#E6E1D6'); g.addColorStop(1, '#CFCBC0');
      }
      this._bgCache = { key, grad: g };
      return g;
    }

    _getLampGlow(ctx, radiusMul) {
      if (this._lampGlow) return this._lampGlow;
      const r = 168 * radiusMul;
      const c = document.createElement('canvas');
      c.width = c.height = Math.ceil(r * 2);
      const cx = c.getContext('2d');
      const g = cx.createRadialGradient(r, r, 8, r, r, r);
      g.addColorStop(0, 'rgba(255, 224, 150, 0.25)');
      g.addColorStop(0.6, 'rgba(255, 210, 125, 0.08)');
      g.addColorStop(1, 'rgba(255, 210, 125, 0)');
      cx.fillStyle = g;
      cx.fillRect(0, 0, c.width, c.height);
      this._lampGlow = c;
      return c;
    }

    _getBossLampGlow(ctx) {
      if (this._bossLampGlow) return this._bossLampGlow;
      const c = document.createElement('canvas');
      c.width = 1280; c.height = 640;
      const cx = c.getContext('2d');
      const g = cx.createRadialGradient(640, 320, 6, 640, 320, 560);
      g.addColorStop(0, 'rgba(255, 214, 128, 0.54)');
      g.addColorStop(0.55, 'rgba(255, 200, 110, 0.14)');
      g.addColorStop(1, 'rgba(255, 200, 110, 0)');
      cx.fillStyle = g;
      cx.fillRect(0, 0, c.width, c.height);
      this._bossLampGlow = c;
      return c;
    }

    render(alpha) {
      const ctx = this.ctx;
      const w = this.world;
      const W = 1280, H = 720;

      if (w.mode === 'home') {
        const t0 = performance.now();
        this._renderHomeDoorwayScene(ctx, W, H);
        this._noteDraw(performance.now() - t0);
        return;
      }

      this._tickPerf();
      const drawStart = performance.now();

      if (w.combo > this.lastComboSeen) {
        const p = w.player;
        const hp = w.lastHitPoint;
        this.sparks.push({
          x: hp ? hp.x : (p.x + p.facing * 1.25),
          y: hp ? hp.y : (p.y + 1.05 + (Math.random() - 0.5) * 0.35),
          life: 9,
          maxLife: 9,
          scale: p.isPerfectLink ? 1.65 : 1.12
        });
      }
      this.lastComboSeen = w.combo;

      ctx.save();
      const hpRatio = w.player.hp / w.player.maxHp;
      const isLowHp = hpRatio <= 0.25 && !w.deadState;
      const isNightmare = w.difficulty === 'nightmare';

      // 1. 中景灰蓝雨雾底色（噩梦偏幽暗 / 残血偏冷灰）
      ctx.fillStyle = this._getBgGradient(ctx, W, H,
        isNightmare ? 'nightmare' : isLowHp ? 'lowhp' : 'normal');
      ctx.fillRect(0, 0, W, H);

      const camX = lerp(w.camera.prevX, w.camera.x, alpha);
      const zoom = w.camera.zoom;
      ctx.translate(W / 2 + w.camera.shakeX, H * 0.58 + w.camera.shakeY);
      ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H * 0.58);

      const viewLeftPx = camX * UNIT - W / 2;
      const toScreenX = (ux) => ux * UNIT - viewLeftPx;
      const toScreenY = (uy) => H - uy * UNIT;
      const groundScreenY = toScreenY(w.groundY);

      this._drawDistantScenery(ctx, w, camX, W, H, groundScreenY, toScreenX, toScreenY);

      const px = lerp(w.player.prevX, w.player.x, alpha);
      const py = lerp(w.player.prevY, w.player.y, alpha);
      this._drawLanternPools(ctx, w, px, py, toScreenX, toScreenY);

      // 前景湿润水墨石面与高台
      ctx.fillStyle = '#4B4D4B';
      ctx.fillRect(-80, groundScreenY, W + 160, H - groundScreenY + 80);
      ctx.fillStyle = '#2A2B29';
      ctx.fillRect(-80, groundScreenY, W + 160, 4);
      ctx.fillStyle = 'rgba(248, 245, 238, 0.32)';
      ctx.fillRect(-80, groundScreenY + 12, W + 160, 3);
      ctx.fillStyle = 'rgba(28, 28, 26, 0.35)';
      ctx.fillRect(-80, groundScreenY + 34, W + 160, H - groundScreenY);

      const leftWallX = toScreenX(1.2);
      const rightWallX = toScreenX(w.roomWidth - 0.9);
      ctx.fillStyle = '#363735';
      ctx.fillRect(leftWallX - 80, 0, 80, groundScreenY);
      ctx.fillRect(rightWallX, 0, 80, groundScreenY);

      // 差异化跳台渲染（按 style 区分竹架/瓦檐/木栈/石阶/断桥梁/水碓房梁）
      for (const plat of w.platforms) {
        const sx = toScreenX(plat.x);
        const pw = plat.w * UNIT;
        if (sx + pw < -80 || sx > W + 80) continue;
        const sy = toScreenY(w.groundY + plat.y);
        const st = plat.style || 'wooden_trestle';
        if (st === 'roof_eave') {
          ctx.fillStyle = '#2B2D32';
          ctx.fillRect(sx - 6, sy, pw + 12, 16);
          ctx.fillStyle = '#505763';
          ctx.fillRect(sx - 8, sy, pw + 16, 4);
        } else if (st === 'stone_ledge') {
          ctx.fillStyle = '#4B5054';
          ctx.fillRect(sx, sy, pw, 18);
          ctx.fillStyle = '#75827C';
          ctx.fillRect(sx, sy, pw, 3.5);
        } else if (st === 'bridge_beam') {
          ctx.fillStyle = '#433224';
          ctx.fillRect(sx, sy, pw, 14);
          ctx.fillStyle = '#C83E32';
          ctx.fillRect(sx, sy + 11, pw, 3);
        } else if (st === 'mill_rafter') {
          ctx.fillStyle = '#28221D';
          ctx.fillRect(sx, sy, pw, 15);
          ctx.fillStyle = '#8F6A3B';
          ctx.fillRect(sx, sy, pw, 3);
        } else {
          // wooden_trestle / bamboo_rack
          ctx.fillStyle = st === 'bamboo_rack' ? '#3F4A3B' : '#3B342B';
          ctx.fillRect(sx, sy, pw, 13);
          ctx.fillStyle = st === 'bamboo_rack' ? '#7E916F' : '#A67C46';
          ctx.fillRect(sx, sy, pw, 2.5);
          // 垂落栈桥木桩
          ctx.fillStyle = 'rgba(34, 30, 26, 0.55)';
          ctx.fillRect(sx + 10, sy + 13, 8, groundScreenY - sy - 13);
          ctx.fillRect(sx + pw - 18, sy + 13, 8, groundScreenY - sy - 13);
        }
      }

      // 差异化实体障碍物（可踩上/跳越：低石墙/竹捆/石桥墩/石磨盘）
      for (const obs of (w.obstacles || [])) {
        const ox = toScreenX(obs.x);
        const ow = obs.w * UNIT;
        if (ox + ow < -60 || ox > W + 60) continue;
        const oh = obs.h * UNIT;
        const oy = groundScreenY - oh;
        if (obs.kind === 'bamboo_pile') {
          ctx.fillStyle = '#46543E';
          ctx.strokeStyle = '#21291D';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(ox, oy, ow, oh, 8); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#A67C46';
          ctx.fillRect(ox + 6, oy + oh * 0.45, ow - 12, 5);
        } else if (obs.kind === 'bridge_post') {
          ctx.fillStyle = '#4A4D52';
          ctx.fillRect(ox + 6, oy + 10, ow - 12, oh - 10);
          ctx.fillStyle = '#6B7078';
          ctx.fillRect(ox, oy, ow, 14);
        } else if (obs.kind === 'millstone') {
          ctx.fillStyle = '#3E4042';
          ctx.beginPath(); ctx.roundRect(ox, oy + 6, ow, oh - 6, 10); ctx.fill();
          ctx.fillStyle = '#6B6E70';
          ctx.fillRect(ox + 4, oy, ow - 8, 10);
        } else {
          // stone_wall
          ctx.fillStyle = '#424648';
          ctx.fillRect(ox, oy, ow, oh);
          ctx.fillStyle = '#687070';
          ctx.fillRect(ox - 3, oy, ow + 6, 8);
        }
      }

      // 封锁战水墨结界柱（仅在第一章锁区战斗时出现）
      if (w.mode === 'chapter' && w.zoneState === 'locked') {
        const pulse = 0.42 + Math.sin(w.frameCount * 0.14) * 0.14;
        [w.arenaLeft - 0.35, w.arenaRight + 0.35].forEach((bx) => {
          const sx = toScreenX(bx);
          if (sx < -60 || sx > W + 60) return;
          ctx.save();
          ctx.globalAlpha = pulse;
          const grad = ctx.createLinearGradient(sx - 18, 0, sx + 18, 0);
          grad.addColorStop(0, 'rgba(20, 22, 30, 0)');
          grad.addColorStop(0.5, 'rgba(180, 48, 42, 0.65)');
          grad.addColorStop(1, 'rgba(20, 22, 30, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(sx - 18, 0, 36, groundScreenY);
          ctx.restore();
        });
      }

      if (w.boss) {
        this._drawBoss(ctx, w.boss, alpha, toScreenX, toScreenY, groundScreenY);
      }

      if (w.hazards && w.hazards.length > 0) {
        this._drawHazards(ctx, w.hazards, toScreenX, toScreenY, groundScreenY);
      }

      // 学声鬼无影假分身（55%半透明且脚下绝无地面影子！）
      for (const d of w.decoys) {
        ctx.save();
        ctx.globalAlpha = 0.50;
        this._drawSpriteCentered(ctx, 'E6_04', toScreenX(d.x) + (Math.random() - 0.5) * 4, toScreenY(d.y), d.facing, 0.30, 0);
        ctx.restore();
      }

      // 闪避原画残影（幻影闪额外拉出朱红发带丝线）
      for (const img of w.afterimages.items) {
        if (!img.active) continue;
        const t = img.life / img.maxLife;
        ctx.save();
        ctx.globalAlpha = t * 0.36;
        this._drawSpriteCentered(ctx, img.spriteKey ? q(img.spriteKey) : 'Q1_02', toScreenX(img.x), toScreenY(img.y), img.facing, HERO_DRAW_SCALE * 0.98, 0);
        if (w.player.dodgeStyle === 'phantom') {
          ctx.strokeStyle = '#D6453A';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(toScreenX(img.x) - img.facing * 45, toScreenY(img.y) - 96);
          ctx.lineTo(toScreenX(img.x) + img.facing * 20, toScreenY(img.y) - 92);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 敌人原画序列帧渲染
      const offscreenThreats = { left: false, right: false };
      for (const e of w.enemies) {
        const ex = lerp(e.prevX, e.x, alpha);
        const ey = lerp(e.prevY, e.y, alpha);
        const sx = toScreenX(ex);
        if ((e.state === 'startup' || e.state === 'active') && (sx < 30 || sx > W - 30)) {
          if (sx < 30) offscreenThreats.left = true;
          else offscreenThreats.right = true;
        }
        this._drawPlanAEnemy(ctx, e, sx, toScreenY(ey), groundScreenY);
      }

      // 主角方案 A 纯正人兵一体原画渲染
      this._drawPlanAProtagonist(ctx, w.player, toScreenX(px), toScreenY(py), alpha);

      // 独立分层水墨刀光层
      this._drawLayeredBladeVFX(ctx, w.slashes.items, toScreenX, toScreenY);
      this._drawHitSparks(ctx, toScreenX, toScreenY);
      this._drawParticles(ctx, w.particles.items, toScreenX, toScreenY);
      this._drawPopups(ctx, w.popups.items, toScreenX, toScreenY);
      this._drawVoiceCues(ctx, w.voiceFakeCues, toScreenX, toScreenY);

      if (FEEL_CONFIG.showHitboxes) {
        this._drawDebugHitboxes(ctx, w, toScreenX, toScreenY);
      }

      this._drawRain(ctx, W, groundScreenY);
      ctx.restore();

      this._drawBattleHUD(ctx, w, W, H, offscreenThreats, isLowHp, toScreenX(px), toScreenY(py));
      this._drawPerfReadout(ctx, W);
      this._noteDraw(performance.now() - drawStart);
    }

    // 单次绘制耗时（不受 rAF 节流影响，是真实的渲染成本）
    _noteDraw(ms) {
      this._drawMs = this._drawMs === undefined ? ms : this._drawMs * 0.85 + ms * 0.15;
      this._drawMsMax = Math.max(this._drawMsMax || 0, ms);
    }

    _tickPerf() {
      this._renderCount = (this._renderCount | 0) + 1;
      const now = performance.now();
      if (this._lastFrameAt) {
        this._fpsFrames++;
        this._fpsAcc += now - this._lastFrameAt;
        this._frameMs = this._frameMs * 0.9 + (now - this._lastFrameAt) * 0.1;
        if (this._fpsAcc >= 500) {
          this._fpsValue = Math.round((this._fpsFrames * 1000) / this._fpsAcc);
          this._fpsFrames = 0;
          this._fpsAcc = 0;
        }
      }
      this._lastFrameAt = now;
    }

    _drawPerfReadout(ctx, W) {
      if (!FEEL_CONFIG.showPerf) return;
      const good = this._drawMs <= 6;
      ctx.save();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(18, 22, 36, 0.55)';
      ctx.fillRect(W - 208, 8, 200, 22);
      ctx.fillStyle = good ? '#7CE38B' : this._drawMs <= 11 ? '#F6C177' : '#EB6F92';
      ctx.fillText(`draw ${this._drawMs.toFixed(2)}ms · peak ${this._drawMsMax.toFixed(1)}ms`, W - 14, 23);
      ctx.restore();
    }

    // 主界面动态背景：写意宣纸淡墨竹影与阿禾家门廊暖灯
    _renderHomeDoorwayScene(ctx, W, H) {
      this.world.frameCount++;
      ctx.fillStyle = this._getBgGradient(ctx, W, H, 'home');
      ctx.fillRect(0, 0, W, H);

      // 远景淡墨山岚
      ctx.fillStyle = 'rgba(116, 122, 120, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, H - 140);
      ctx.quadraticCurveTo(220, H - 390, 480, H - 250);
      ctx.quadraticCurveTo(790, H - 410, W, H - 220);
      ctx.lineTo(W, H - 140);
      ctx.closePath();
      ctx.fill();

      // 远景水墨竹影（稀疏雅致）
      ctx.strokeStyle = 'rgba(48, 62, 66, 0.22)';
      ctx.lineWidth = 7;
      for (let i = 0; i < 8; i++) {
        const bx = i * 165 + 45;
        ctx.beginPath();
        ctx.moveTo(bx, H - 140);
        ctx.quadraticCurveTo(bx + (i % 2 ? 18 : -16), H * 0.42, bx + (i % 2 ? 32 : -24), 12);
        ctx.stroke();
      }

      // 湿润淡墨地面与村舍屋檐水墨剪影
      ctx.fillStyle = '#4B4C4A';
      ctx.fillRect(0, H - 145, W, 145);
      ctx.fillStyle = '#2A2926';
      ctx.fillRect(0, H - 145, W, 3.5);
      ctx.fillStyle = 'rgba(42, 41, 38, 0.78)';
      ctx.fillRect(140, 130, 270, H - 275);
      ctx.beginPath();
      ctx.moveTo(95, 142);
      ctx.lineTo(455, 142);
      ctx.lineTo(415, 92);
      ctx.lineTo(135, 92);
      ctx.closePath();
      ctx.fill();

      // 门边摇曳的暖黄留灯
      const lampX = 400, lampY = H - 156;
      const glow = this._getLampGlow(ctx, 300 / 168);
      const glowR = 150 * (300 / 168);
      ctx.globalAlpha = 0.75 + Math.sin(this.world.frameCount * 0.14) * 0.14;
      ctx.drawImage(glow, lampX - glowR, lampY - glowR, glowR * 2, glowR * 2);
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#2C2A27';
      ctx.fillRect(lampX - 9, lampY - 18, 18, 22);
      ctx.fillStyle = '#F2C166';
      ctx.beginPath();
      ctx.arc(lampX, lampY - 7, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // 门灯下持剑伫立的少年侠客原画立绘
      const breath = Math.sin(this.world.frameCount * 0.06) * 2;
      this._drawSpriteCentered(ctx, 'Q1_01', 495, H - 142 + breath, 1, 0.44, 0);

      this._drawRain(ctx, W, H - 140);
    }

    // 精确对齐绘制原画序列帧（锚点 X=380, Y=595），使用加载期烘焙的裁切/预缩放画布
    _drawSpriteCentered(ctx, key, sx, sy, facing, scale, rotRad, extraStretchX, extraStretchY, white) {
      const sp = this.atlas.sprites[key] || this.atlas.sprites[IDLE_SPRITE];
      if (!sp || !sp.ready) return;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(facing * (extraStretchX || 1), extraStretchY || 1);
      if (rotRad) {
        ctx.translate(0, -68);
        ctx.rotate(rotRad);
        ctx.translate(0, 68);
      }
      ctx.drawImage(
        white ? sp.white : sp.canvas,
        (sp.cropX - 380) * scale,
        (sp.cropY - 595) * scale,
        sp.cropW * scale,
        sp.cropH * scale
      );
      ctx.restore();
    }

    // 从 60 帧扩展序列中选择已加载的帧，未生成时平滑回退到现有 Q1~Q5 帧
    _pickReady(keys, fallback) {
      if (Array.isArray(keys)) {
        const readyList = keys.filter(k => this.atlas.sprites[k] && this.atlas.sprites[k].ready);
        if (readyList.length > 0) return readyList;
      } else if (this.atlas.sprites[keys] && this.atlas.sprites[keys].ready) {
        return keys;
      }
      return fallback;
    }

    // 方案 A 主角「60帧多帧动画 + 黄金关键帧」选择器
    _selectPlanAHeroSprite(p, wId) {
      if (p.state === 'hurt') {
        const k = this._pickReady(p.stateFrame < 6 ? 'Q_HURT_01' : 'Q_HURT_02', 'Q5_02');
        return { key: k, rot: -0.08, sx: 1.0, sy: 1.0 };
      }

      // 招架架刀：双手横持古剑压身前挡
      if (p.state === 'parry') {
        const brace = p.stateFrame <= 8 ? 1.03 : 1.0;
        const k = this._pickReady(p.stateFrame <= 8 ? 'Q_PARRY_01' : 'Q_PARRY_02', 'Q5_01');
        return { key: k, rot: 0, sx: brace, sy: 0.99 };
      }

      // 三种随机闪避各自对应 2 帧高流畅原画
      if (p.state === 'dodge') {
        const f = p.stateFrame;
        if (p.dodgeStyle === 'roll') {
          const rollRot = (f >= 4 && f <= 13) ? ((f - 4) / 9) * 0.65 : 0;
          const k = f < 3 ? this._pickReady('Q_RUN_01', 'Q1_02')
            : f <= 8 ? this._pickReady('Q_ROLL_01', 'Q1_05')
            : f <= 14 ? this._pickReady('Q_ROLL_02', this._pickReady('Q_ROLL_01', 'Q1_05'))
            : this._pickReady('Q_IDLE_01', 'Q1_01');
          return { key: k, rot: rollRot, sx: 1.02, sy: 0.98 };
        }
        if (p.dodgeStyle === 'swallow') {
          const k = f <= 7 ? this._pickReady('Q_SLIDE_01', 'Q1_06')
            : f <= 14 ? this._pickReady('Q_SLIDE_02', this._pickReady('Q_SLIDE_01', 'Q1_06'))
            : this._pickReady('Q_IDLE_01', 'Q1_01');
          return { key: k, rot: 0, sx: 1.02, sy: 0.99 };
        }
        const k = f <= 8 ? this._pickReady('Q_DASH_01', this._pickReady('Q_SLIDE_01', 'Q1_06'))
          : this._pickReady('Q_DASH_02', this._pickReady('Q_SLIDE_01', 'Q1_06'));
        return { key: k, rot: 0.03, sx: 1.08, sy: 0.94 };
      }

      if (p.state === 'charge') {
        const shakeX = p.chargeFrames >= 24 ? (Math.sin(this.world.frameCount * 1.8) * 0.02) : 0;
        const k = wId === 'sword' ? this._pickReady('Q_IAI_01', 'Q2_06')
          : wId === 'hammer' ? this._pickReady('Q_HAM_01', 'Q3_05')
          : wId === 'spear' ? this._pickReady('Q_SPR_01', 'Q3_03')
          : this._pickReady('Q_FIST_01', 'Q3_01');
        return { key: k, rot: 0, sx: 1.0 + shakeX, sy: 0.97 };
      }

      if (p.state === 'execute') {
        return {
          key: p.stateFrame < 12 ? this._pickReady('Q_IAI_01', 'Q2_06') : this._pickReady('Q_SW4_02', 'Q2_04'),
          rot: 0, sx: 1.02, sy: 0.99
        };
      }

      // 攻击招式：若该招式已生成 3 帧起承转合（蓄/劈/收），自动按阶段切帧；否则回退亚帧弹性动势
      if (p.state === 'attack' && p.currentMove) {
        const m = p.currentMove;
        const f = p.stateFrame;
        const seq = SWORD_MULTI_FRAMES[m.strikeSprite];

        if (f < m.startup) {
          const windUp = f / Math.max(1, m.startup);
          const k = seq ? this._pickReady(seq[0], windupFor(wId, p.onGround)) : windupFor(wId, p.onGround);
          return {
            key: k,
            ox: -7 * windUp,
            rot: -0.11 * windUp,
            sx: 1.0 - 0.05 * windUp,
            sy: 1.0 + 0.05 * windUp
          };
        }
        if (f < m.startup + m.active) {
          const justStruck = f < m.startup + 2;
          const activeKey = justStruck ? (seq && seq[1]) : (seq && seq[2]);
          const k = activeKey ? this._pickReady(activeKey, this._pickReady(seq[1], q(m.strikeSprite))) : q(m.strikeSprite);
          const isHeavy = m.fxType === 'spin_fullmoon' || m.fxType === 'ground_slam' || m.fxType === 'pierce_cone';
          return {
            key: k,
            ox: justStruck ? (isHeavy ? 18 : 14) : 9,
            rot: justStruck ? (isHeavy ? 0.14 : 0.10) : 0.05,
            sx: justStruck ? 1.09 : 1.03,
            sy: justStruck ? 0.93 : 0.98
          };
        }
        const rec = (f - m.startup - m.active) / Math.max(1, m.recovery);
        const easeOut = 1 - Math.pow(1 - rec, 2.2);
        const settle = Math.exp(-rec * 3.8) * Math.sin(rec * 13);
        const k = seq ? this._pickReady(seq[3] || seq[2], this._pickReady(seq[2], q(m.strikeSprite))) : q(m.strikeSprite);
        return {
          key: k,
          ox: 8 * (1 - easeOut),
          rot: 0.04 * (1 - easeOut) + settle * 0.035,
          sx: 1.0 + settle * 0.028,
          sy: 1.0 - settle * 0.022
        };
      }

      // 跳跃/滞空 8 帧弧线（起跳 -> 上升 -> 顶点 -> 下落 -> 急坠）
      if (!p.onGround || p.state === 'jump') {
        const vy = p.vy || 0;
        const k = vy > 8 ? this._pickReady('Q_JUMP_01', this._pickReady('Q_JUMP_02', JUMP_SPRITE))
          : vy > 3.5 ? this._pickReady('Q_JUMP_02', JUMP_SPRITE)
          : vy > 0 ? this._pickReady('Q_JUMP_03', this._pickReady('Q_JUMP_02', JUMP_SPRITE))
          : vy > -3 ? this._pickReady('Q_JUMP_04', this._pickReady('Q_JUMP_02', JUMP_SPRITE))
          : vy > -7 ? this._pickReady('Q_JUMP_05', this._pickReady('Q_JUMP_04', JUMP_SPRITE))
          : this._pickReady('Q_JUMP_06', this._pickReady('Q_JUMP_04', JUMP_SPRITE));
        return { key: k, rot: 0, sx: 0.99, sy: 1.01 };
      }

      // 疾跑步态循环：按当前手持兵器同步展示对应武器跑姿（单手剑8帧 / 副兵器专属持械前倾跑姿）
      if (p.state === 'run') {
        if (wId === 'fist') {
          const k = Math.floor(this.world.frameCount / 6) % 2 ? this._pickReady('Q_FIST_04', 'Q3_01') : this._pickReady('Q_FIST_01', 'Q3_01');
          return { key: k, rot: 0.09, sx: 1.02, sy: 0.98 };
        }
        if (wId === 'spear') {
          const k = Math.floor(this.world.frameCount / 6) % 2 ? this._pickReady('Q_SPR_02', 'Q3_03') : this._pickReady('Q_SPR_01', 'Q3_03');
          return { key: k, rot: 0.08, sx: 1.02, sy: 0.98 };
        }
        if (wId === 'hammer') {
          const k = Math.floor(this.world.frameCount / 7) % 2 ? this._pickReady('Q_HAM_02', 'Q3_05') : this._pickReady('Q_HAM_01', 'Q3_05');
          return { key: k, rot: 0.07, sx: 1.01, sy: 0.99 };
        }
        const runFrames = this._pickReady(
          ['Q_RUN_01', 'Q_RUN_02', 'Q_RUN_03', 'Q_RUN_04', 'Q_RUN_05', 'Q_RUN_06', 'Q_RUN_07', 'Q_RUN_08'],
          null
        );
        if (Array.isArray(runFrames) && runFrames.length >= 2) {
          const stepDiv = runFrames.length >= 7 ? 3 : runFrames.length >= 5 ? 4 : 7;
          const idx = Math.floor(this.world.frameCount / stepDiv) % runFrames.length;
          return { key: runFrames[idx], rot: 0, sx: 1.0, sy: 1.0 };
        }
        const idx = Math.floor(this.world.frameCount / 7) % 2;
        return { key: idx ? 'Q1_03' : 'Q1_02', rot: 0, sx: 1.0, sy: 1.0 };
      }

      // 待机呼吸循环：按当前手持兵器同步切换专属持械架势（拳铠/长枪/重锤/单手剑）
      const breathSy = 1.0 + Math.sin(this.world.frameCount * 0.09) * 0.016;
      if (wId === 'fist') {
        return { key: this._pickReady('Q_FIST_01', 'Q3_01'), rot: 0, sx: 1.0, sy: breathSy };
      }
      if (wId === 'spear') {
        return { key: this._pickReady('Q_SPR_01', 'Q3_03'), rot: 0, sx: 1.0, sy: breathSy };
      }
      if (wId === 'hammer') {
        return { key: this._pickReady('Q_HAM_01', 'Q3_05'), rot: 0, sx: 1.0, sy: breathSy };
      }

      const idleFrames = this._pickReady(
        ['Q_IDLE_01', 'Q_IDLE_02', 'Q_IDLE_03', 'Q_IDLE_04', 'Q_IDLE_05', 'Q_IDLE_06'],
        null
      );
      if (Array.isArray(idleFrames) && idleFrames.length >= 2) {
        const idx = Math.floor(this.world.frameCount / 8) % idleFrames.length;
        return { key: idleFrames[idx], rot: 0, sx: 1.0, sy: 1.0 };
      }
      return { key: this._pickReady('Q_IDLE_01', 'Q1_01'), rot: 0, sx: 1.0, sy: breathSy };
    }

    _drawPlanAProtagonist(ctx, p, sx, sy, alpha) {
      if (p.state === 'charge') {
        const need1 = p.perks.has('quick_charge') ? 14 : 24;
        const need2 = p.perks.has('quick_charge') ? 29 : 48;
        const prog = Math.min(1, p.chargeFrames / need2);
        ctx.strokeStyle = p.chargeFrames >= need2 ? '#F6C177' : p.chargeFrames >= need1 ? '#E6EEF8' : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(sx, sy - 56, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        ctx.stroke();
      }

      // 招架架刀铜金轮廓
      if (p.state === 'parry' && p.stateFrame <= 10) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#FFE49C';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 58, 38, 55, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const wId = this.world.activeWeaponId;
      const info = this._selectPlanAHeroSprite(p, wId);
      const finalSx = info.sx * (p.squashX || 1);
      const finalSy = info.sy * (p.squashY || 1);
      const runBounce = p.state === 'run' ? -Math.abs(Math.sin((this.world.frameCount + alpha) * 0.44)) * 3.5 : 0;
      const lungeOx = (info.ox || 0) * p.facing * 0.78;
      const drawX = sx + lungeOx;
      const drawY = sy + runBounce;

      // 动态飘逸朱砂红发带物理拉丝尾迹（挥剑/疾跑/闪避时拉出潇洒 S 型红丝线）
      this._updateAndDrawRibbonTrail(ctx, drawX - p.facing * 10, drawY - 77, p.facing, p.state === 'attack' || p.state === 'dodge');

      // 挥出极点 3 层凌厉瞬移水墨残影（出刀前 5 帧拉出剑客残影感）
      if (p.state === 'attack' && p.currentMove) {
        const f = p.stateFrame;
        if (f >= p.currentMove.startup && f < p.currentMove.startup + 5) {
          ctx.save();
          for (let i = 1; i <= 3; i++) {
            ctx.globalAlpha = 0.24 * (1 - i * 0.28);
            this._drawSpriteCentered(
              ctx, info.key,
              drawX - p.facing * i * 10, drawY - i * 0.9,
              p.facing, HERO_DRAW_SCALE, info.rot * 0.6, finalSx, finalSy,
              false
            );
          }
          ctx.restore();
        }
      }

      ctx.save();
      this._drawSpriteCentered(ctx, info.key, drawX, drawY, p.facing, HERO_DRAW_SCALE, info.rot, finalSx, finalSy, p.flashFrames > 0);
      ctx.restore();
    }

    _updateAndDrawRibbonTrail(ctx, anchorX, anchorY, facing, highEnergy) {
      const pts = this._ribbonPts;
      if (!pts[0].init || Math.abs(pts[0].x - anchorX) > 220) {
        for (let i = 0; i < pts.length; i++) {
          pts[i].x = anchorX - facing * i * 6;
          pts[i].y = anchorY + i * 1.2;
          pts[i].init = true;
        }
      } else {
        pts[0].x = anchorX;
        pts[0].y = anchorY;
        const t = this.world.frameCount * 0.22;
        const driftX = -facing * (highEnergy ? 7.8 : 4.2);
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const cur = pts[i];
          const targetX = prev.x + driftX;
          const waveY = Math.sin(t - i * 0.65) * (highEnergy ? 3.2 : 1.8) + 0.6;
          cur.x += (targetX - cur.x) * 0.56;
          cur.y += (prev.y + waveY - cur.y) * 0.52;
        }
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 主朱砂长发带 + 副暗朱砂发带
      for (let r = 0; r < 2; r++) {
        ctx.strokeStyle = r === 0 ? 'rgba(200, 62, 50, 0.86)' : 'rgba(156, 36, 28, 0.66)';
        ctx.lineWidth = r === 0 ? (highEnergy ? 3.8 : 2.8) : (highEnergy ? 2.4 : 1.8);
        ctx.beginPath();
        const oy = r * 5;
        ctx.moveTo(pts[0].x, pts[0].y + oy);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y + oy + r * Math.sin(i * 0.6) * 2.5);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 方案 A 敌人原画渲染：1张原画配合变换通吃平推/浮空/钉墙/击倒，竹排盾独立挂件！
    _drawPlanAEnemy(ctx, e, sx, sy, groundY) {
      ctx.save();
      // 真实地面墨影（用于和学声鬼无影假分身区分！）
      ctx.fillStyle = 'rgba(12, 15, 26, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sx, groundY + 2, e.w * UNIT * 0.58, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      const hPx = e.h * UNIT;
      const isTelegraph = e.state === 'startup';
      const isHit = e.state === 'hitstun' || e.state === 'heavy_push';
      const isAir = e.state === 'launch';
      const isDown = e.state === 'knockdown';
      const isPinned = e.state === 'pin_wall';

      // 利用引擎变换白嫖 5 种受击姿态！
      let rot = 0, scaleX = 0.31, scaleY = 0.31;
      if (e.cfg.isElite) { scaleX = 0.36; scaleY = 0.36; }

      if (isHit) { rot = -0.26; scaleX *= 0.92; scaleY *= 1.06; }
      else if (isAir) { rot = -0.58; }
      else if (isDown) { rot = -1.35; }
      else if (isPinned) { sx += (Math.random() - 0.5) * 5; rot = -0.18; }
      else if (e.state === 'active') { rot = 0.22; scaleX *= 1.08; }
      else if (e.state === 'chase') {
        const wobble = Math.sin(this.world.frameCount * 0.24 + e.x) * 0.05;
        rot = wobble;
      }

      // 顿帧高频微颤（Hitstop Jitter）：刀刃卡肉期间按受击轴高频震颤
      const freezeRem = this.world.hitstop ? this.world.hitstop.getRemaining(e) : 0;
      if (freezeRem > 0) {
        const jitAmp = Math.min(6.5, 2.2 + freezeRem * 0.75);
        sx += (this.world.frameCount % 2 === 0 ? 1 : -1) * jitAmp;
      }

      // 机关火鸢：纯空中黑漆木鸢（独立矢量水墨绘制，翼下挂冒火星的霹雳弹，失控翻滚带焰尾！）
      if (e.cfg.isFlying) {
        ctx.save();
        ctx.translate(sx, sy - hPx * 0.45);
        const spin = e.state === 'bomb_fly' ? (this.world.frameCount * 0.45) : Math.sin(this.world.frameCount * 0.16 + e.x) * 0.08;
        ctx.rotate(spin);
        ctx.scale(e.facing, 1);
        const flap = Math.sin(this.world.frameCount * 0.25 + e.x) * 7;
        // 黑色竹骨木鸢双翼
        ctx.fillStyle = e.flashFrames > 0 ? '#FFFFFF' : '#251E1C';
        ctx.strokeStyle = '#6A584A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(34, 0);
        ctx.lineTo(-10, -24 - flap);
        ctx.lineTo(-32, -8 - flap * 0.5);
        ctx.lineTo(-16, 4);
        ctx.lineTo(-32, 16 + flap * 0.5);
        ctx.lineTo(-8, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 翼下两枚霹雳雷火弹 + 闪烁火星
        ctx.fillStyle = '#18181A';
        ctx.beginPath(); ctx.arc(4, 14, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(-10, 14, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = (this.world.frameCount % 6 < 3 || e.state === 'bomb_fly') ? '#FF6B4A' : '#F6C177';
        ctx.beginPath(); ctx.arc(7, 8, e.state === 'bomb_fly' ? 6 : 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        // 其余 5 种地面武侠怪：复用 Q 版妖卒原画底模 + 高辨识江湖兵器/斗笠/铁盾/铁链挂件！
        let spriteKey;
        if (e.cfg.isElite) {
          spriteKey = (isTelegraph || e.state === 'active') ? 'E6_02' : 'E6_05';
        } else if (e.cfg.isLeaper) {
          spriteKey = 'E6_03';
        } else if (isHit || isAir) {
          spriteKey = 'E6_06';
        } else if (e.state === 'active' || isTelegraph) {
          spriteKey = 'E6_02';
        } else {
          spriteKey = 'E6_01';
        }

        const sp = this.atlas.sprites[spriteKey] || this.atlas.sprites.E6_01;
        const s = sp && sp.cropH ? (e.h * UNIT * ENEMY_SPRITE_H_RATIO) / sp.cropH : scaleX;
        this._drawSpriteCentered(ctx, spriteKey, sx, sy, e.facing, s, rot, 1, scaleY / scaleX, e.flashFrames > 0);

        // 1) 短打影贼：双短匕寒光
        if (e.typeId === 'dagger_thief') {
          ctx.strokeStyle = '#DCE8F5';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(sx + e.facing * 12, sy - hPx * 0.52);
          ctx.lineTo(sx + e.facing * 32, sy - hPx * 0.42);
          ctx.moveTo(sx - e.facing * 6, sy - hPx * 0.48);
          ctx.lineTo(sx - e.facing * 20, sy - hPx * 0.36);
          ctx.stroke();
        }
        // 3) 蓑衣枪客：竹斗笠 + 超长黑铁红缨枪（扫枪压低贴地、直刺平端亮红光）
        if (e.typeId === 'straw_spear') {
          // 斗笠
          ctx.fillStyle = '#3B362A';
          ctx.strokeStyle = '#1E1B16';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx - 30, sy - hPx * 0.88);
          ctx.lineTo(sx, sy - hPx * 1.08);
          ctx.lineTo(sx + 30, sy - hPx * 0.88);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // 长枪
          const isSweep = e.attackKind === 'sweep' && (isTelegraph || e.state === 'active');
          const yTip = isSweep ? (sy - 12) : (sy - hPx * 0.55);
          const xStart = sx - e.facing * 36;
          const xTip = sx + e.facing * (e.state === 'active' ? 148 : 112);
          ctx.strokeStyle = '#252320';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(xStart, sy - hPx * 0.50); ctx.lineTo(xTip, yTip); ctx.stroke();
          ctx.fillStyle = '#E6EEF8';
          ctx.beginPath();
          ctx.moveTo(xTip, yTip - 4); ctx.lineTo(xTip + e.facing * 18, yTip); ctx.lineTo(xTip, yTip + 4);
          ctx.closePath(); ctx.fill();
          // 红缨
          ctx.fillStyle = '#C83E32';
          ctx.fillRect(xTip - e.facing * 8, yTip + 1, 7, 10);
          if (isSweep && isTelegraph) {
            ctx.strokeStyle = 'rgba(246, 193, 119, 0.72)';
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(sx, sy - 4); ctx.lineTo(sx + e.facing * 165, sy - 4); ctx.stroke();
          }
        }
        // 5) 铁链黑犬：铁项圈 + 拖地断铁链
        if (e.typeId === 'chain_hound') {
          ctx.strokeStyle = '#6E7582';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(sx + e.facing * 12, sy - hPx * 0.55);
          ctx.quadraticCurveTo(sx - e.facing * 14, sy - 10, sx - e.facing * 42, sy - 3);
          ctx.stroke();
          ctx.fillStyle = '#7CE38B';
          ctx.beginPath(); ctx.arc(sx + e.facing * 20, sy - hPx * 0.65, 3, 0, Math.PI * 2); ctx.fill();
        }
        // 6) 红穗剑客：飘动朱红剑穗 + 居合水平红线预警
        if (e.typeId === 'crimson_swordsman') {
          const wave = Math.sin(this.world.frameCount * 0.22) * 6;
          ctx.strokeStyle = '#D6453A';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx - e.facing * 6, sy - hPx * 0.52);
          ctx.quadraticCurveTo(sx - e.facing * 26, sy - hPx * 0.45 + wave, sx - e.facing * 42, sy - hPx * 0.34 - wave);
          ctx.stroke();
          if (e.heavyIai && isTelegraph) {
            ctx.strokeStyle = 'rgba(214, 69, 58, 0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(sx, sy - hPx * 0.55); ctx.lineTo(sx + e.facing * 240, sy - hPx * 0.55); ctx.stroke();
          }
        }
      }

      // 起手攻击完美判定窗口：严格对齐 FEEL_CONFIG.perfectDodgeWindow，绘制高辨识 4 向十字星芒
      if (isTelegraph) {
        const bonusWin = (this.world.mods && this.world.mods.bonusPerfectDodgeFrames) || 0;
        const dodgeWin = FEEL_CONFIG.perfectDodgeWindow + bonusWin;
        const remain = e.cfg.startup - e.stateFrame;
        const inWindow = remain <= dodgeWin;
        const inParryPeak = remain <= FEEL_CONFIG.parryPerfectFrames;
        const gx = sx + e.facing * 14, gy = sy - hPx * 0.82;

        if (inWindow) {
          const pulse = remain >= dodgeWin - 2 ? 1.35 : 1.0;
          const rayLen = (inParryPeak ? 26 : 19) * pulse;
          const rayW = (inParryPeak ? 3.8 : 2.8) * pulse;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.fillStyle = inParryPeak ? '#FF4B3E' : '#F6C177';
          // 水平+垂直锐利菱形十字星芒
          ctx.beginPath();
          ctx.moveTo(-rayLen, 0); ctx.lineTo(0, -rayW); ctx.lineTo(rayLen, 0); ctx.lineTo(0, rayW);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, -rayLen * 0.85); ctx.lineTo(rayW, 0); ctx.lineTo(0, rayLen * 0.85); ctx.lineTo(-rayW, 0);
          ctx.closePath();
          ctx.fill();
          // 极亮白芯
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(0, 0, 4.2 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = '#FFD37A';
          ctx.beginPath();
          ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = inWindow ? '#FF4B3E' : '#FFD37A';
        ctx.font = inWindow ? 'bold 18px sans-serif' : 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', sx, sy - hPx - 18);
      }

      // 独立黑铁大盾组件（铁盾刀客破盾前挂在身前，受击出现裂纹，破盾炸碎消失！）
      if (e.cfg.hasFrontShield && e.shieldBrokenTimer <= 0) {
        const shX = sx + e.facing * 28;
        ctx.fillStyle = '#2B303A';
        ctx.strokeStyle = '#5D6678';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(shX - 9, sy - hPx + 10, 18, hPx - 14, 5);
        ctx.fill();
        ctx.stroke();
        // 铁盾铆钉
        ctx.fillStyle = '#8C96A8';
        ctx.fillRect(shX - 2, sy - hPx * 0.76, 4, 4);
        ctx.fillRect(shX - 2, sy - hPx * 0.50, 4, 4);
        ctx.fillRect(shX - 2, sy - hPx * 0.24, 4, 4);
        if (e.poise < e.maxPoise * 0.65) {
          ctx.strokeStyle = '#F6C177';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(shX - 5, sy - hPx * 0.70);
          ctx.lineTo(shX + 7, sy - hPx * 0.36);
          ctx.stroke();
        }
      }

      // 头顶钉墙/破防/处决「斩」字与精简血条
      const ratio = e.hp / e.maxHp;
      if (e.state === 'stun' || isPinned) {
        ctx.fillStyle = '#F6C177';
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isPinned ? '【钉墙】' : '★破防★', sx, sy - hPx - 15);
      }
      const canExec = e.cfg.isElite ? ratio <= 0.18 : (ratio <= 0.18 && (e.shieldBrokenTimer > 0 || this.world.player.perfectCounterBuff));
      if (canExec) {
        ctx.fillStyle = '#D6453A';
        ctx.font = 'bold 19px serif';
        ctx.textAlign = 'center';
        ctx.fillText('【斩】', sx, sy - hPx - 26);
      }
      if (ratio < 1 || e.cfg.isElite) {
        const bw = e.cfg.isElite ? 72 : 44;
        ctx.fillStyle = 'rgba(18, 22, 36, 0.7)';
        ctx.fillRect(sx - bw / 2, sy - hPx - 10, bw, 4.5);
        ctx.fillStyle = e.cfg.isElite ? '#D6453A' : '#E6EEF8';
        ctx.fillRect(sx - bw / 2, sy - hPx - 10, bw * Math.max(0, ratio), 4.5);
      }

      ctx.restore();
    }

    // 8 种独立分层水墨刀光（彻底区分斜劈、纵深平横砍、垫步穿心刺、360旋风重斩、一字居合！）
    _drawLayeredBladeVFX(ctx, items, toScreenX, toScreenY) {
      for (const s of items) {
        if (!s.active) continue;
        const prog = 1 - s.life / s.maxLife;
        const alpha = (s.life / s.maxLife) * 0.92;
        const sx = toScreenX(s.x);
        const sy = toScreenY(s.y);
        const sw = s.w * UNIT;
        const sh = s.h * UNIT;

        ctx.save();
        ctx.globalAlpha = alpha;
        const mainCol = s.crimson ? '#C83E32' : s.gold ? '#C9963B' : '#232220';
        const edgeCol = s.crimson ? '#F6D6CE' : s.gold ? '#FFF3D1' : '#C83E32';

        if (s.fxType === 'diag_down') {
          // FX01：写意书法飞白斜劈剑弧（浓墨主弧 + 朱砂寒锋 + 干笔拉丝 + 飞溅墨点）
          ctx.translate(sx - s.facing * 22, sy - 4);
          ctx.scale(s.facing, 1);
          const rad = sw * 0.74;
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.arc(0, 0, rad, -1.38, 0.92);
          ctx.arc(-18, -5, rad * 0.76, 0.92, -1.38, true);
          ctx.closePath();
          ctx.fill();
          // 锐利朱砂/赤金内锋
          ctx.strokeStyle = edgeCol;
          ctx.lineWidth = 3.2 * (1 - prog * 0.45);
          ctx.beginPath();
          ctx.arc(3, 1, rad * 0.96, -1.25, 0.86);
          ctx.stroke();
          // 书法飞白枯笔细丝
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(8, 2, rad * 1.07, -1.05, 0.72);
          ctx.stroke();
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.arc(rad * 0.88, rad * 0.56, 3.2 * (1 - prog), 0, Math.PI * 2);
          ctx.arc(rad * 0.68, rad * 0.82, 2.2 * (1 - prog), 0, Math.PI * 2);
          ctx.fill();
        } else if (s.fxType === 'flat_horiz') {
          // FX02：凌厉纵深平横斩（尖尾透视墨弧 + 朱砂剑锋 + 破风细丝）
          ctx.translate(sx - s.facing * 16, sy - 6);
          ctx.scale(s.facing, 1);
          const rx = sw * 0.92;
          const ry = 20 * (1 - prog * 0.42);
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.ellipse(14, 0, rx, ry, -0.05, -1.48, 1.48);
          ctx.ellipse(-14, 0, rx * 0.72, ry * 0.56, -0.05, 1.48, -1.48, true);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = edgeCol;
          ctx.lineWidth = 3 * (1 - prog * 0.4);
          ctx.beginPath();
          ctx.ellipse(18, -1, rx * 0.98, ry * 0.92, -0.05, -1.22, 1.28);
          ctx.stroke();
          ctx.strokeStyle = '#FAF6EE';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-rx * 0.3, 0);
          ctx.lineTo(rx * 1.08, -2);
          ctx.stroke();
        } else if (s.fxType === 'pierce_cone') {
          // FX03：垫步穿心刺 — 极细破空墨枪芒 + 朱砂穿刺核心 + 音爆双气环
          ctx.translate(sx - s.facing * sw * 0.32, sy - 4);
          ctx.scale(s.facing, 1);
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.moveTo(-30, -10 * (1 - prog));
          ctx.lineTo(sw * 1.12, 0);
          ctx.lineTo(-30, 10 * (1 - prog));
          ctx.lineTo(12, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = edgeCol;
          ctx.beginPath();
          ctx.moveTo(-10, -4 * (1 - prog));
          ctx.lineTo(sw * 1.18, 0);
          ctx.lineTo(-10, 4 * (1 - prog));
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = edgeCol;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(24 + prog * 34, 0, 7, 24 * (1 - prog * 0.45), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (s.fxType === 'spin_fullmoon') {
          // FX04：飞燕旋身重斩 — 超宽双层书法满月墨环 + 赤金朱砂双刃锋
          ctx.translate(sx - s.facing * 12, sy - 2);
          ctx.scale(s.facing, 1);
          const rad = sw * 0.84;
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.arc(0, 0, rad, -2.45, 1.22);
          ctx.arc(-18, 4, rad * 0.72, 1.22, -2.45, true);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = edgeCol;
          ctx.lineWidth = 4.2 * (1 - prog * 0.35);
          ctx.beginPath();
          ctx.arc(2, 0, rad * 0.98, -2.25, 1.12);
          ctx.stroke();
          ctx.strokeStyle = '#FAF6EE';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(5, 0, rad * 1.05, -1.9, 0.95);
          ctx.stroke();
        } else if (s.fxType === 'upward_arc') {
          // 反手上挑 / 升龙 / 挑云枪 — 飞白倒弯月剑气
          ctx.translate(sx - s.facing * 14, sy + 8);
          ctx.scale(s.facing, 1);
          const rad = sw * 0.78;
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 1.28, -1.52, true);
          ctx.arc(-16, 6, rad * 0.74, -1.52, 1.28, false);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = edgeCol;
          ctx.lineWidth = 3 * (1 - prog * 0.4);
          ctx.beginPath();
          ctx.arc(3, -1, rad * 0.97, 1.15, -1.42, true);
          ctx.stroke();
        } else if (s.fxType === 'iaido_line') {
          // FX08：按鞘居合 — 横贯全屏的墨+朱砂+极白一字寒芒
          ctx.fillStyle = mainCol;
          ctx.fillRect(sx - sw * 1.15, sy - 4.5 * (1 - prog), sw * 2.3, 9 * (1 - prog) + 1.5);
          ctx.fillStyle = '#C83E32';
          ctx.fillRect(sx - sw * 1.25, sy - 2 * (1 - prog), sw * 2.5, 4 * (1 - prog) + 1);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(sx - sw * 1.35, sy - 1, sw * 2.7, 2);
        } else if (s.fxType === 'whirl_ring') {
          // FX05：八方盘龙扫 / 大摆锤 — 前后360°水平大回环风圈
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 14 * (1 - prog) + 2;
          ctx.beginPath();
          ctx.ellipse(sx, sy, sw * 0.56 * (0.9 + prog * 0.25), 22, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (s.fxType === 'ground_slam') {
          // FX07：重锤开山砸地 — 地面炸裂浓墨碎石冲击浪
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.ellipse(sx, sy + sh * 0.32, Math.min(280, sw * 0.55) * (0.65 + prog * 0.5), 16 * (1 - prog), 0, Math.PI, Math.PI * 2);
          ctx.fill();
        } else {
          // 拳铠破空冲击碗
          ctx.translate(sx, sy);
          ctx.scale(s.facing, 1);
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = s.fxType === 'fist_heavy' ? 11 * (1 - prog) : 6 * (1 - prog);
          ctx.beginPath();
          ctx.arc(-10, 0, sw * 0.55 * (0.75 + prog * 0.4), -0.75, 0.75);
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    _drawDistantScenery(ctx, w, camX, W, H, groundY, toScreenX, toScreenY) {
      ctx.save();
      const parallax = camX * 14;
      const t = w.frameCount;

      // 1. 无限循环淡墨远山层峦（双层视差 0.15x / 0.32x）
      ctx.fillStyle = 'rgba(112, 122, 122, 0.18)';
      for (let k = -1; k <= 2; k++) {
        const ox = k * 900 - ((parallax * 0.16) % 900);
        ctx.beginPath();
        ctx.moveTo(ox, groundY);
        ctx.quadraticCurveTo(ox + 220, groundY - 295, ox + 450, groundY - 135);
        ctx.quadraticCurveTo(ox + 680, groundY - 315, ox + 900, groundY - 105);
        ctx.lineTo(ox + 900, groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(72, 86, 92, 0.16)';
      for (let k = -1; k <= 2; k++) {
        const ox = k * 760 - ((parallax * 0.34) % 760);
        ctx.beginPath();
        ctx.moveTo(ox, groundY);
        ctx.quadraticCurveTo(ox + 200, groundY - 195, ox + 420, groundY - 90);
        ctx.quadraticCurveTo(ox + 600, groundY - 210, ox + 760, groundY);
        ctx.closePath();
        ctx.fill();
      }

      // 2. 六境独立世界地标（按真实世界坐标绘制，跑图无缝过渡！）
      const inView = (uLeft, uRight) => toScreenX(uRight) >= -120 && toScreenX(uLeft) <= W + 120;

      // 第一境（0~25）：村舍残檐 + 暖黄门灯 + 绵延矮竹篱
      if (inView(0, 26)) {
        const vx = toScreenX(2.0);
        ctx.fillStyle = 'rgba(38, 40, 42, 0.65)';
        ctx.fillRect(vx - 80, groundY - 210, 200, 210);
        ctx.beginPath();
        ctx.moveTo(vx - 110, groundY - 205); ctx.lineTo(vx + 150, groundY - 205);
        ctx.lineTo(vx + 110, groundY - 255); ctx.lineTo(vx - 70, groundY - 255);
        ctx.closePath(); ctx.fill();
        // 阿禾家门边暖灯
        ctx.fillStyle = '#F6C177';
        ctx.beginPath(); ctx.arc(vx + 112, groundY - 82, 5.5, 0, Math.PI * 2); ctx.fill();
        // 竹篱剪影
        ctx.strokeStyle = 'rgba(46, 56, 52, 0.42)';
        ctx.lineWidth = 4;
        for (let u = 4; u <= 24; u += 1.4) {
          const fx = toScreenX(u);
          ctx.beginPath(); ctx.moveTo(fx, groundY); ctx.lineTo(fx + 4, groundY - 68); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(toScreenX(4), groundY - 46); ctx.lineTo(toScreenX(24), groundY - 46); ctx.stroke();
      }

      // 第二境（25~50）：晾衣竹坪（高挑晾衣竹竿 + 雨风晃动的男人旧短褂）
      if (inView(25, 50)) {
        const p1 = toScreenX(31.5), p2 = toScreenX(43.5);
        ctx.strokeStyle = 'rgba(54, 62, 54, 0.58)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(p1, groundY); ctx.lineTo(p1, groundY - 220);
        ctx.moveTo(p2, groundY); ctx.lineTo(p2, groundY - 220);
        ctx.moveTo(p1 - 16, groundY - 205); ctx.lineTo(p2 + 16, groundY - 205);
        ctx.stroke();
        // 孤零零的旧短褂
        const sx = toScreenX(37.5);
        const sway = Math.sin(t * 0.08) * 8;
        ctx.fillStyle = 'rgba(72, 82, 92, 0.72)';
        ctx.beginPath();
        ctx.moveTo(sx - 26, groundY - 202);
        ctx.lineTo(sx + 26, groundY - 202);
        ctx.lineTo(sx + 34 + sway, groundY - 122);
        ctx.lineTo(sx - 28 + sway, groundY - 122);
        ctx.closePath(); ctx.fill();
      }

      // 第三境（50~76）：双层栈木台（浓密高耸翠墨竹林）
      if (inView(50, 76)) {
        ctx.strokeStyle = 'rgba(42, 60, 56, 0.34)';
        ctx.lineWidth = 7;
        for (let u = 52; u <= 75; u += 2.6) {
          const bx = toScreenX(u);
          ctx.beginPath();
          ctx.moveTo(bx, groundY);
          ctx.quadraticCurveTo(bx + (u % 2 ? 14 : -14), groundY * 0.45, bx + 20, 10);
          ctx.stroke();
        }
      }

      // 第四境（76~103）：雾涧泥径（低空浓雾 + 两盏石灯笼）
      if (inView(76, 103)) {
        ctx.fillStyle = 'rgba(180, 194, 198, 0.14)';
        ctx.fillRect(toScreenX(76), groundY - 70, 27 * UNIT, 70);
        [83.5, 96.5].forEach((lu) => {
          const lx = toScreenX(lu);
          ctx.fillStyle = '#3A3E42';
          ctx.fillRect(lx - 8, groundY - 68, 16, 68);
          ctx.fillRect(lx - 18, groundY - 88, 36, 12);
          ctx.fillStyle = 'rgba(246, 193, 119, 0.8)';
          ctx.fillRect(lx - 6, groundY - 76, 12, 10);
        });
      }

      // 第五境（103~127）：断桥红布台（拱桥护栏 + 右侧斜枝飘荡的撕裂红布）
      if (inView(103, 127)) {
        ctx.strokeStyle = 'rgba(54, 42, 34, 0.52)';
        ctx.lineWidth = 5;
        for (let u = 105; u <= 125; u += 3.2) {
          const rx = toScreenX(u);
          ctx.beginPath(); ctx.moveTo(rx, groundY); ctx.lineTo(rx, groundY - 56); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(toScreenX(105), groundY - 48); ctx.lineTo(toScreenX(125), groundY - 48); ctx.stroke();
        // 斜枝 + 朱红撕裂红布
        const tx = toScreenX(124.2);
        ctx.strokeStyle = '#2A2522';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(tx + 40, groundY - 260); ctx.quadraticCurveTo(tx - 10, groundY - 190, tx - 56, groundY - 165); ctx.stroke();
        const flutter = Math.sin(t * 0.15) * 10;
        ctx.fillStyle = '#C8342E';
        ctx.beginPath();
        ctx.moveTo(tx - 46, groundY - 168);
        ctx.quadraticCurveTo(tx - 64 + flutter, groundY - 135, tx - 50 - flutter, groundY - 106);
        ctx.lineTo(tx - 38 - flutter * 0.5, groundY - 114);
        ctx.closePath(); ctx.fill();
      }

      // 第六境（127~152）或沙盒 Boss：旧水碓房（深墨木梁 + 缓慢转动残破大水车）
      if (inView(127, 152) || w.boss) {
        const wheelU = w.mode === 'chapter' ? 145.5 : 15.5;
        const wx = toScreenX(wheelU);
        const wy = toScreenY(5.6);
        if (w.mode === 'chapter') {
          ctx.fillStyle = 'rgba(26, 22, 20, 0.45)';
          ctx.fillRect(toScreenX(127), 0, 26 * UNIT, 44);
        }
        ctx.strokeStyle = 'rgba(42, 46, 62, 0.52)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(wx, wy, 142, 0, Math.PI * 1.72);
        ctx.stroke();
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4 + ((w.boss && w.boss.phase === 2) ? t * 0.01 : 0.2);
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + Math.cos(ang) * 142, wy + Math.sin(ang) * 142);
          ctx.stroke();
        }
      }

      // 探索推进提示（非锁区且无弹窗时在屏幕右侧脉动提示“向右前行 →”）
      if (w.mode === 'chapter' && w.zoneState === 'explore' && !w.draftState && !w.victoryState && !w.deadState) {
        const bob = Math.sin(t * 0.14) * 8;
        ctx.save();
        ctx.resetTransform();
        ctx.fillStyle = 'rgba(246, 193, 119, 0.92)';
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('向右前行  ➜', W - 36 + bob, H * 0.44);
        ctx.restore();
      }
      ctx.restore();
    }

    _drawLanternPools(ctx, w, px, py, toScreenX, toScreenY) {
      const radiusMul = w.player.perks.has('lantern_flare') ? 1.45 : (w.difficulty === 'nightmare' ? 0.72 : 1.0);
      const sx = toScreenX(px);
      const sy = toScreenY(py + 0.85);
      const glow = this._getLampGlow(ctx, radiusMul);
      const r = 168 * radiusMul;
      ctx.drawImage(glow, sx - r, sy - r, r * 2, r * 2);

      if (w.boss) {
        const lx = toScreenX(w.arenaRight - 0.8);
        const ly = toScreenY(w.groundY + 0.35);
        const g = this._getBossLampGlow(ctx);
        ctx.drawImage(g, lx - 640, ly - 320, 1280, 640);

        ctx.fillStyle = '#262B45';
        ctx.fillRect(lx - 8, ly - 22, 16, 22);
        ctx.fillStyle = '#FFE08A';
        ctx.fillRect(lx - 5, ly - 18, 10, 13);
      }
    }

    // 绘制投射物与地面危险区（机关火鸢雷火弹 / 红衣女鬼红伞针 / 满堂红袖阵红影线）
    _drawHazards(ctx, hazards, toScreenX, toScreenY, groundY) {
      for (const hz of hazards) {
        const sx = toScreenX(hz.x);
        if (hz.kind === 'kite_bomb') {
          const sy = toScreenY(hz.y);
          const prog = hz.landed ? (1 - hz.timer / hz.maxTimer) : 0;
          const rPx = hz.radius * UNIT;
          ctx.save();
          // 地面爆炸倒计时红圈
          ctx.fillStyle = `rgba(214, 69, 58, ${0.14 + prog * 0.32})`;
          ctx.beginPath(); ctx.ellipse(sx, groundY, rPx * (0.4 + prog * 0.6), 10, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = prog > 0.65 ? '#FF4B3E' : '#F6C177';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(sx, groundY, rPx, 12, 0, 0, Math.PI * 2); ctx.stroke();
          // 铁壳雷火弹本体
          ctx.fillStyle = '#1C1B1E';
          ctx.beginPath(); ctx.arc(sx, sy - 8, 8.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = prog > 0.6 ? '#FFFFFF' : '#FF6B4A';
          ctx.beginPath(); ctx.arc(sx + 2, sy - 14, 4, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (hz.kind === 'red_needle') {
          const sy = toScreenY(hz.y);
          const ang = Math.atan2(-hz.vy, hz.vx);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang);
          ctx.strokeStyle = '#D6453A';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(14, 0); ctx.stroke();
          ctx.fillStyle = '#FFF0E6';
          ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(8, -3.5); ctx.lineTo(8, 3.5); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else if (hz.kind === 'sleeve_zone') {
          const wPx = hz.w * UNIT;
          const prog = Math.min(1, 1 - Math.max(0, hz.timer) / hz.maxTimer);
          ctx.save();
          ctx.fillStyle = hz.timer <= 0 ? 'rgba(214, 69, 58, 0.52)' : `rgba(214, 69, 58, ${0.16 + prog * 0.28})`;
          ctx.fillRect(sx - wPx / 2, groundY - 12, wPx, 14);
          ctx.strokeStyle = '#FF5C4D';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(sx - wPx / 2, groundY - 12, wPx, 14);
          if (hz.timer <= 0) {
            // 抽地瞬间垂落朱红长水袖光柱
            ctx.fillStyle = 'rgba(200, 46, 42, 0.72)';
            ctx.fillRect(sx - wPx * 0.22, groundY - 260, wPx * 0.44, 260);
          }
          ctx.restore();
        }
      }
    }

    // Boss「红衣女鬼」：轻灵高速湿红嫁衣 + 油纸红伞开合 + 动态朱红长水袖 + 淡红鬼步残影
    _drawBoss(ctx, b, alpha, toScreenX, toScreenY, groundY) {
      const bossFreeze = this.world.hitstop ? this.world.hitstop.getRemaining(b) : 0;
      const bossJit = bossFreeze > 0 ? (this.world.frameCount % 2 === 0 ? 1 : -1) * Math.min(7, 2.5 + bossFreeze * 0.7) : 0;
      const bx = toScreenX(lerp(b.prevX, b.x, alpha)) + bossJit;
      const by = toScreenY(lerp(b.prevY, b.y, alpha));
      const flash = b.flashFrames > 0;
      const t = this.world.frameCount;

      // 地板裂缝（方案A：裂缝中渗出黑影，红衣女鬼实则脚踏裂缝拦住黑影）
      for (const cx of this.world.getBossCracks()) {
        const gx = toScreenX(cx);
        ctx.fillStyle = 'rgba(8, 10, 18, 0.78)';
        ctx.beginPath(); ctx.ellipse(gx, groundY + 1, 32, 7, 0, 0, Math.PI * 2); ctx.fill();
      }

      // 鬼步淡红水墨残影
      for (const tr of (b.ghostTrails || [])) {
        const ta = (tr.life / tr.maxLife) * 0.32;
        const tx = toScreenX(tr.x), ty = toScreenY(tr.y);
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.fillStyle = '#C8342E';
        ctx.beginPath();
        ctx.moveTo(tx, ty - 118);
        ctx.lineTo(tx - 24, ty);
        ctx.lineTo(tx + 24, ty);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 地面投影
      ctx.fillStyle = 'rgba(20, 8, 12, 0.42)';
      ctx.beginPath(); ctx.ellipse(bx, groundY + 2, 34, 6, 0, 0, Math.PI * 2); ctx.fill();

      // 长水袖抽鞭预警线 / 实抽红绸
      if (b.state === 'sleeve_whip_warn' || b.state === 'sleeve_whip_hit') {
        const reachPx = b.sleeveReach * UNIT;
        ctx.save();
        if (b.state === 'sleeve_whip_warn') {
          ctx.strokeStyle = 'rgba(214, 69, 58, 0.65)';
          ctx.setLineDash([8, 6]);
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(bx, by - 66); ctx.lineTo(bx + b.facing * reachPx, by - 66); ctx.stroke();
        } else {
          ctx.strokeStyle = '#D63830';
          ctx.lineWidth = 14;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(bx, by - 66);
          ctx.quadraticCurveTo(bx + b.facing * reachPx * 0.5, by - 78, bx + b.facing * reachPx, by - 62);
          ctx.stroke();
          ctx.strokeStyle = '#FFD7CC';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 红衣女鬼主体绘制（与主角保持协调比例，缩至 0.76x 释放战场视野）
      ctx.save();
      ctx.translate(bx, by);
      const isStun = b.state === 'stun';
      const hoverBob = isStun ? 12 : Math.sin(t * 0.12) * 3.0;
      ctx.translate(0, hoverBob);
      ctx.scale(b.facing * 0.76, 0.76);

      const dressCol = flash ? '#FFFFFF' : '#B52424';
      const darkRed = flash ? '#FFFFFF' : '#7A1618';
      const sleeveWave = Math.sin(t * 0.2) * 10;

      // 1) 后飘朱红长水袖
      ctx.fillStyle = darkRed;
      ctx.beginPath();
      ctx.moveTo(-6, -86);
      ctx.quadraticCurveTo(-48, -74 + sleeveWave, -76, -42 - sleeveWave * 0.6);
      ctx.quadraticCurveTo(-44, -44 + sleeveWave * 0.4, -10, -64);
      ctx.closePath();
      ctx.fill();

      // 2) 湿红嫁衣宽摆长裙（轻盈收腰 + 宽摆水墨下沿）
      ctx.fillStyle = dressCol;
      ctx.beginPath();
      ctx.moveTo(-8, -96);
      ctx.lineTo(10, -96);
      ctx.quadraticCurveTo(22, -48, 32, isStun ? -14 : -4);
      ctx.lineTo(-30, isStun ? -14 : -4);
      ctx.quadraticCurveTo(-18, -48, -8, -96);
      ctx.closePath();
      ctx.fill();
      // 金边嫁衣腰带
      ctx.fillStyle = flash ? '#FFFFFF' : '#E6B86A';
      ctx.fillRect(-10, -76, 20, 5);

      // 3) 头部与乌黑长发（半遮苍白侧颜）
      ctx.fillStyle = flash ? '#FFFFFF' : '#EAE4DC';
      ctx.beginPath(); ctx.arc(2, -106, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#15141A';
      ctx.beginPath();
      ctx.arc(-1, -108, 12, Math.PI * 0.75, Math.PI * 2.1);
      ctx.lineTo(-14, -62);
      ctx.lineTo(-22, -74);
      ctx.closePath();
      ctx.fill();

      // 4) 前垂朱红水袖
      ctx.fillStyle = dressCol;
      ctx.beginPath();
      ctx.moveTo(8, -84);
      ctx.quadraticCurveTo(34, -72 - sleeveWave * 0.5, 48, -44 + sleeveWave * 0.4);
      ctx.quadraticCurveTo(26, -50, 6, -66);
      ctx.closePath();
      ctx.fill();

      // 5) 油纸红伞（撑开 / 合拢突刺 / 开伞架刀光弧）
      if (b.umbrellaOpen) {
        ctx.strokeStyle = '#3A2318';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(14, -76); ctx.lineTo(18, -138); ctx.stroke();
        // 伞面
        ctx.fillStyle = flash ? '#FFFFFF' : '#C92B27';
        ctx.strokeStyle = '#F6C177';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-36, -124);
        ctx.quadraticCurveTo(18, -158, 70, -124);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (b.state === 'umbrella_guard') {
          ctx.strokeStyle = '#FFE49C';
          ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.arc(22, -76, 48, -1.1, 1.1); ctx.stroke();
        }
      } else {
        // 合拢成尖锐长伞枪平端向前
        ctx.strokeStyle = '#C92B27';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(-18, -74); ctx.lineTo(68, -74); ctx.stroke();
        ctx.fillStyle = '#FFF0E6';
        ctx.beginPath(); ctx.moveTo(78, -74); ctx.lineTo(64, -79); ctx.lineTo(64, -69); ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      // 完美窗口 4 向十字红光预告（鬼步合伞刺 / 水袖抽鞭 / 斜坠 / 影舞）
      const warnMap = {
        umbrella_thrust_warn: 22,
        sleeve_whip_warn: 26,
        sky_dive_warn: 18,
        shadow_dance_warn: b.shadowStep === 3 ? 22 : 18
      };
      const warnMax = warnMap[b.state];
      if (warnMax) {
        const remain = warnMax - b.stateFrame;
        const dodgeWin = FEEL_CONFIG.perfectDodgeWindow + ((this.world.mods && this.world.mods.bonusPerfectDodgeFrames) || 0);
        if (remain <= dodgeWin) {
          const gx = bx + b.facing * 42, gy = by - 76;
          const pulse = remain >= dodgeWin - 2 ? 1.4 : 1.05;
          const rLen = 30 * pulse, rW = 4.2 * pulse;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.fillStyle = '#FF4B3E';
          ctx.beginPath(); ctx.moveTo(-rLen, 0); ctx.lineTo(0, -rW); ctx.lineTo(rLen, 0); ctx.lineTo(0, rW); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(0, -rLen * 0.85); ctx.lineTo(rW, 0); ctx.lineTo(0, rLen * 0.85); ctx.lineTo(-rW, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(0, 0, 5 * pulse, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      if (isStun) {
        ctx.fillStyle = '#F6C177';
        ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★ 破防破绽 · 倾泻输出 (伤害×1.3) ★', bx, by - 148);
      }
    }

    _drawHitSparks(ctx, toScreenX, toScreenY) {
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        const sx = toScreenX(sp.x);
        const sy = toScreenY(sp.y);
        const r = (14 + (sp.maxLife - sp.life) * 2.2) * sp.scale;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.globalAlpha = sp.life / sp.maxLife;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(2, -2, r, 0);
        ctx.quadraticCurveTo(2, 2, 0, r);
        ctx.quadraticCurveTo(-2, 2, -r, 0);
        ctx.quadraticCurveTo(-2, -2, 0, -r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (--sp.life <= 0) this.sparks.splice(i, 1);
      }
    }

    _drawParticles(ctx, items, toScreenX, toScreenY) {
      for (const pt of items) {
        if (!pt.active) continue;
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(toScreenX(pt.x), toScreenY(pt.y), pt.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    _drawPopups(ctx, items, toScreenX, toScreenY) {
      ctx.textAlign = 'center';
      for (const pop of items) {
        if (!pop.active) continue;
        ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.font = `bold ${Math.round(15 * pop.scale)}px "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, toScreenX(pop.x), toScreenY(pop.y));
      }
      ctx.globalAlpha = 1;
    }

    _drawVoiceCues(ctx, cues, toScreenX, toScreenY) {
      ctx.textAlign = 'center';
      ctx.font = 'italic bold 16px "Microsoft YaHei", serif';
      for (const c of cues) {
        ctx.globalAlpha = Math.min(1, c.life / 30);
        ctx.fillStyle = '#9A2B25';
        ctx.fillText(c.text, toScreenX(c.x), toScreenY(c.y));
      }
      ctx.globalAlpha = 1;
    }

    _drawDebugHitboxes(ctx, w, toScreenX, toScreenY) {
      ctx.save();
      ctx.lineWidth = 2;
      const ph = w.getPlayerHurtbox();
      ctx.strokeStyle = '#4ADE80';
      ctx.strokeRect(toScreenX(ph.left), toScreenY(ph.top), (ph.right - ph.left) * UNIT, (ph.top - ph.bottom) * UNIT);

      if (w.player.state === 'attack' && w.player.currentMove) {
        const ab = w.getPlayerAttackBox(w.player.currentMove);
        ctx.strokeStyle = '#F87171';
        ctx.fillStyle = 'rgba(248, 113, 113, 0.22)';
        const rx = toScreenX(ab.left), ry = toScreenY(ab.top);
        const rw = (ab.right - ab.left) * UNIT, rh = (ab.top - ab.bottom) * UNIT;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }

      ctx.strokeStyle = '#FACC15';
      for (const e of w.enemies) {
        ctx.strokeRect(toScreenX(e.x - e.w / 2), toScreenY(e.y + e.h), e.w * UNIT, e.h * UNIT);
      }
      ctx.restore();
    }

    _drawRain(ctx, W, maxH) {
      ctx.strokeStyle = 'rgba(52, 50, 46, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (const r of this.rainDrops) {
        r.x -= r.spd * 0.35;
        r.y += r.spd;
        if (r.y > maxH) { r.y = -20; r.x = Math.random() * (W + 180); }
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - 5, r.y + r.len);
      }
      ctx.stroke();
    }

    _drawBattleHUD(ctx, w, W, H, threats, isLowHp, heroScreenX, heroScreenY) {
      if (threats.left || threats.right) {
        if (!this._threatGradL) {
          this._threatGradL = ctx.createLinearGradient(0, 0, 90, 0);
          this._threatGradL.addColorStop(0, 'rgba(200, 62, 50, 0.58)');
          this._threatGradL.addColorStop(1, 'rgba(200, 62, 50, 0)');
          this._threatGradR = ctx.createLinearGradient(W, 0, W - 90, 0);
          this._threatGradR.addColorStop(0, 'rgba(200, 62, 50, 0.58)');
          this._threatGradR.addColorStop(1, 'rgba(200, 62, 50, 0)');
        }
        if (threats.left) { ctx.fillStyle = this._threatGradL; ctx.fillRect(0, 80, 90, H - 240); }
        if (threats.right) { ctx.fillStyle = this._threatGradR; ctx.fillRect(W - 90, 80, 90, H - 240); }
      }

      if (w.bulletTimeFrames > 0) {
        ctx.strokeStyle = 'rgba(200, 62, 50, 0.55)';
        ctx.lineWidth = 7;
        ctx.strokeRect(4, 4, W - 8, H - 8);
      }

      const p = w.player;
      const mainId = w.activeWeaponId;
      const subId = w.secondaryWeaponId;
      const mainIcon = this.atlas.weapons[mainId];
      const subIcon = subId ? this.atlas.weapons[subId] : null;

      // ===== 1. 左上角：v2 精致写意水墨血条（带掉血白条延迟缓冲）+ 古铜墨环兵器圆徽 =====
      const hpRatio = Math.max(0, Math.min(1, p.hp / p.maxHp));
      if (this._hpTrailRatio > hpRatio) {
        this._hpTrailRatio = Math.max(hpRatio, this._hpTrailRatio - 0.008);
      } else {
        this._hpTrailRatio = hpRatio;
      }

      const bx = 86, by = 28, bw = 250, bh = 16;
      // 血条底层淡墨扫痕
      ctx.fillStyle = 'rgba(35, 34, 32, 0.14)';
      ctx.beginPath();
      ctx.moveTo(bx - 4, by - 4);
      ctx.lineTo(bx + bw + 24, by - 2);
      ctx.lineTo(bx + bw + 10, by + bh + 6);
      ctx.lineTo(bx - 4, by + bh + 4);
      ctx.closePath();
      ctx.fill();

      // 收尖毛笔墨槽
      ctx.fillStyle = 'rgba(35, 34, 32, 0.84)';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + bw + 12, by - 1);
      ctx.lineTo(bx + bw + 20, by + bh * 0.45);
      ctx.lineTo(bx + bw + 4, by + bh);
      ctx.lineTo(bx, by + bh);
      ctx.closePath();
      ctx.fill();

      // 掉血白条缓冲层
      const innerMax = bw + 2;
      if (this._hpTrailRatio > 0) {
        ctx.fillStyle = '#EFE3CB';
        ctx.fillRect(bx + 3, by + 3, innerMax * this._hpTrailRatio, bh - 6);
      }
      // 朱砂水彩实血条
      if (hpRatio > 0) {
        ctx.fillStyle = isLowHp ? '#B8261B' : '#C83E32';
        ctx.fillRect(bx + 3, by + 3, innerMax * hpRatio, bh - 6);
        ctx.fillStyle = 'rgba(255, 248, 236, 0.28)';
        ctx.fillRect(bx + 3, by + 3, innerMax * hpRatio, 2.5);
      }

      // 赭石内息/连携底条
      const linkReady = subIcon && p.lastHitLandedTimer > 0 && p.linkCooldowns[1 - p.activeSlot] <= 0;
      ctx.fillStyle = 'rgba(35, 34, 32, 0.35)';
      ctx.fillRect(bx + 2, by + bh + 5, 168, 5);
      ctx.fillStyle = linkReady ? '#D99E3C' : '#9C7A54';
      ctx.fillRect(bx + 2, by + bh + 5, linkReady ? 168 : 112, 5);

      ctx.fillStyle = '#232220';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${p.hp}/${p.maxHp}${p.lanternShieldReady ? ' · 护心灯' : ''}`, bx + bw + 26, by + 13);

      // 主兵器古铜墨环圆徽
      const mx = 52, my = 44;
      ctx.fillStyle = '#F5F0E6';
      ctx.beginPath();
      ctx.arc(mx, my, 31, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#232220';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = '#A67C46';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 25.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#C83E32';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(mx, my, 31, -2.4, -0.7);
      ctx.stroke();
      if (this.atlas.ready(mainIcon)) {
        ctx.drawImage(mainIcon, mx - 22, my - 22, 44, 44);
      }

      // 副兵器红绳小坠
      if (subIcon && this.atlas.ready(subIcon)) {
        ctx.strokeStyle = '#C83E32';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(mx, my + 31);
        ctx.lineTo(mx, my + 44);
        ctx.stroke();

        ctx.fillStyle = linkReady ? '#FCEBD0' : '#EFEAE0';
        ctx.beginPath();
        ctx.arc(mx, my + 58, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = linkReady ? '#C83E32' : '#232220';
        ctx.lineWidth = linkReady ? 2.4 : 1.8;
        ctx.stroke();
        ctx.drawImage(subIcon, mx - 12, my + 46, 24, 24);

        ctx.fillStyle = linkReady ? '#C83E32' : '#4E4A44';
        ctx.font = 'bold 12.5px "Microsoft YaHei", sans-serif';
        ctx.fillText(linkReady ? '▶ 按 U/E 触发【换兵连携】!' : `副兵 · ${WEAPONS[subId].name}`, bx + 2, by + bh + 28);
      }

      // ===== 2. 顶部居中：淡墨横扫波次计时条 + Boss 水墨血条 =====
      const sec = Math.floor(w.runTimerFrames / 60);
      const timeStr = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      ctx.fillStyle = 'rgba(35, 34, 32, 0.12)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 78, 12, 156, 28, 14);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#232220';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(timeStr, W / 2, 32);

      if (w.boss) {
        const bossW = 420;
        ctx.fillStyle = 'rgba(35, 34, 32, 0.85)';
        ctx.fillRect(W / 2 - bossW / 2, 46, bossW, 13);
        ctx.fillStyle = w.boss.phase === 2 ? '#C83E32' : '#9C7A54';
        ctx.fillRect(W / 2 - bossW / 2 + 2, 48, (bossW - 4) * Math.max(0, w.boss.hp / w.boss.maxHp), 9);
        ctx.fillStyle = '#232220';
        ctx.font = 'bold 13px "Songti SC", "Microsoft YaHei", serif';
        ctx.fillText(`${w.boss.name} ${w.boss.phase === 2 ? '· 二阶段(诡声乱影)' : ''}`, W / 2, 74);
      }

      // ===== 3. 写意朱砂连斩印记 =====
      if (w.combo >= 2) {
        const cx = Math.min(W - 95, Math.max(120, heroScreenX + p.facing * 95));
        const cy = Math.max(120, heroScreenY - 152);
        const jitter = w.combo >= 30 ? (Math.random() - 0.5) * 4 : 0;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#C83E32';
        ctx.font = `bold ${32 + Math.min(14, Math.floor(w.combo / 10) * 3)}px "KaiTi", "Songti SC", serif`;
        ctx.fillText(`${w.combo}`, cx + jitter, cy + jitter);
        ctx.fillStyle = '#232220';
        ctx.font = 'bold 13px "Songti SC", serif';
        ctx.fillText('连斩', cx + jitter + (w.combo >= 10 ? 40 : 24), cy + jitter - 4);
      }

      // ===== 4. 左上角“不抢操控”细墨提示条 =====
      ctx.textAlign = 'left';
      w.toasts.forEach((t, idx) => {
        ctx.globalAlpha = Math.min(1, t.life / 25);
        const ty = 114 + idx * 30;
        ctx.fillStyle = 'rgba(35, 34, 32, 0.84)';
        ctx.beginPath();
        ctx.roundRect(24, ty, 520, 25, 3);
        ctx.fill();
        ctx.fillStyle = '#C83E32';
        ctx.fillRect(24, ty, 3.5, 25);
        ctx.fillStyle = t.color === '#F6C177' ? '#F2C97D' : '#FAF5EC';
        ctx.font = '12.5px "Microsoft YaHei", sans-serif';
        ctx.fillText(t.text, 35, ty + 17);
      });
      ctx.globalAlpha = 1;
    }
  }

  global.WEAPON_SPRITE_META = {
    sword:  { src: WEAPON_ICON_MAP.sword },
    fist:   { src: WEAPON_ICON_MAP.fist },
    spear:  { src: WEAPON_ICON_MAP.spear },
    hammer: { src: WEAPON_ICON_MAP.hammer }
  };
  global.GameRenderer = GameRenderer;
})(window);
