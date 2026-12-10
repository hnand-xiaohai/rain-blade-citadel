/**
 * 《雨夜兵城》正式开发版核心数据表 v1.0 (ActionData, Progression, Relics & Story)
 * 严格对应定稿文档：
 * - 单手剑 4 段连击（迎风斜劈 -> 拧腰平横砍 -> 垫步穿心刺 -> 飞燕旋身斩）+ 按鞘一线居合
 * - 方案 A 原画「黄金关键帧」映射 (windupSprite / strikeSprite) + 独立分层水墨刀光 (fxType)
 * - 13 兵器陈列库、6 项武学天赋、连携录图鉴、旧物志 4 信物与极简志怪演出脚本
 */
(function (global) {
  'use strict';

  const UNIT = 64;

  const FEEL_CONFIG = {
    unit: UNIT,
    inputBufferFrames: 9,
    coyoteFrames: 6,
    jumpBufferFrames: 6,
    variableJumpHoldFrames: 12,
    runMaxSpeed: 6.2,
    runAccelFrames: 4,
    runTurnFrames: 2,
    jumpVelocity: 13.8,
    gravity: 38.0,
    apexVyThreshold: 2.2,      // 顶点悬停判定阈值（|vy| 小于此值减重力）
    apexGravityMul: 0.6,       // 顶点悬停重力倍率
    fallGravityMul: 1.45,      // 下落加重倍率，落地利落不飘
    maxFallSpeed: 18.5,        // 终端下落速度上限
    dodgeTotalFrames: 18,      // 三种随机闪避严格锁死18帧
    dodgeIFrameStart: 2,       // 严格锁死2~12帧无敌
    dodgeIFrameEnd: 12,
    dodgeDistance: 2.6,        // 严格锁死2.6身位
    perfectDodgeWindow: 9,
    bulletTimeScale: 0.3,
    bulletTimeFrames: 30,
    playerHurtboxScale: 0.82,
    playerHitboxBonus: 1.32,
    playerReachForwardBonus: 0.35, // 判定框额外向刀锋前方延伸的身位（匹配Q版原画视觉长度）
    lungeSearchRange: 3.4,         // 自动滑步吸附的索敌距离（身位）
    lowHpThreshold: 0.15,
    lowHpDamageMul: 0.6,
    maxMeleeTokens: 2,
    maxMeleeTokensNightmare: 4,  // 噩梦全开：四只可同时进攻
    hitstopMul: 1.0,
    shakeMul: 1.0,
    lungeBonus: 1.35,
    timeScale: 1.0,
    showHitboxes: false,
    showPerf: true,
    assistCombo: false,
    godMode: false,

    // —— 方向派生 / 拼刀弹反（本次新增）——
    parryWindowFrames: 10,     // 招架键生效帧数
    parryActiveFrames: 14,     // 招架姿态总帧数
    parryCooldown: 24,         // 招架后硬直
    parryPerfectFrames: 6,     // 敌招命中前这么多帧内按招架 = 完美弹反
    parryStunFrames: 55,       // 弹反成功敌人硬直
    parryPoiseMul: 1.8,        // 弹反对韧性的加成
    delayFinisherWindowMin: 12,// 停顿变招：前两段后松手至少这么多帧
    delayFinisherWindowMax: 34,// 停顿变招：最长可停顿帧数，超过就回待机
    backturnWindow: 10,        // 连段回头：起手后这么多帧内按反向键可回身
  };

  // 全 13 般兵器总目录（直接对应 assets/weapons_all/w01..w13.png）
  const ALL_13_WEAPONS = [
    { idx: 1,  id: 'fist',   icon: './assets/weapons_all/w01.png', name: '拳铠',   playable: true,  unlockChap: 1, lore: '生铁铸指，贴身短打。连击愈盛，拳罡愈烈。' },
    { idx: 2,  id: 'dagger', icon: './assets/weapons_all/w02.png', name: '双短刃', playable: false, unlockChap: 2, lore: '第二章《地下的舂米声》解锁 · 暗河影傀遗刃，瞬步背刺。' },
    { idx: 3,  id: 'saber',  icon: './assets/weapons_all/w03.png', name: '长刀',   playable: false, unlockChap: 3, lore: '第三章《红衣不渡河》解锁 · 渡口断浪阔刃，暴击斩雨。' },
    { idx: 4,  id: 'spear',  icon: './assets/weapons_all/w04.png', name: '长枪',   playable: true,  unlockChap: 1, lore: '白蜡长杆配红缨，枪尖一点寒芒，可将妖影死死钉入墙壁。' },
    { idx: 5,  id: 'staff',  icon: './assets/weapons_all/w05.png', name: '铁棍',   playable: false, unlockChap: 2, lore: '第二章《地下的舂米声》解锁 · 熟铜齐眉棍，旋风护体。' },
    { idx: 6,  id: 'hammer', icon: './assets/weapons_all/w06.png', name: '重锤',   playable: true,  unlockChap: 1, lore: '八角玄铁重锤，挥动时霸体减伤，一锤碎盾震晕百鬼。' },
    { idx: 7,  id: 'chain',  icon: './assets/weapons_all/w07.png', name: '链刃',   playable: false, unlockChap: 2, lore: '第二章《地下的舂米声》解锁 · 铸兵窑锁魂链，勾拉远敌。' },
    { idx: 8,  id: 'chakram',icon: './assets/weapons_all/w08.png', name: '战轮',   playable: false, unlockChap: 4, lore: '第四章《雨夜兵城》解锁 · 兵城巡夜双轮，脱手回旋。' },
    { idx: 9,  id: 'shield', icon: './assets/weapons_all/w09.png', name: '刀盾',   playable: false, unlockChap: 3, lore: '第三章《红衣不渡河》解锁 · 沉船旧木盾，弹反破招。' },
    { idx: 10, id: 'xbow',   icon: './assets/weapons_all/w10.png', name: '机关弩', playable: false, unlockChap: 3, lore: '第三章《红衣不渡河》解锁 · 连发机括弩，退步风筝。' },
    { idx: 11, id: 'sword',  icon: './assets/weapons_all/w11.png', name: '单手剑', playable: true,  unlockChap: 1, lore: '山洞醒来时身边唯一的旧剑，鞘口缠着三道铜丝，第三道歪斜。' },
    { idx: 12, id: 'gsword', icon: './assets/weapons_all/w12.png', name: '双手剑', playable: false, unlockChap: 4, lore: '第四章《雨夜兵城》解锁 · 守城巨阙，蓄势裂空。' },
    { idx: 13, id: 'bow',    icon: './assets/weapons_all/w13.png', name: '弓箭',   playable: false, unlockChap: 4, lore: '第四章《雨夜兵城》解锁 · 兵城角楼长弓，曲射箭雨。' }
  ];

  // Demo 四把主力兵器完整招式表（单手剑已定稿升级为 4 段：斜劈 -> 拧腰横砍 -> 垫步直刺 -> 飞燕旋斩）
  const WEAPONS = {
    sword: {
      id: 'sword',
      name: '单手剑',
      tag: '四段纵横刺旋 · 照影闪反',
      icon: './assets/weapons_all/w11.png',
      color: '#E6EEF8',
      speedMul: 1.0,
      idleSprite: 'S01',
      runSprites: ['G_RUN1', 'G_RUN2'],
      moves: {
        light1: {
          id: 'sword_light_1', name: '迎风斜劈',
          startup: 5, active: 3, recovery: 11,
          comboWindow: [7, 19], nextCombo: 'light2', cancelFrom: 7, lunge: 0.55,
          windupSprite: 'S03', strikeSprite: 'S04', fxType: 'diag_down',
          hitbox: { x: 0.85, y: 0.9, w: 1.45, h: 1.15 },
          onHit: { damage: 9, poise: 8, hitstop: 3, hitstun: 17, knockback: 0.3, state: 'push', shake: 0.8, flash: 1, sfx: 'slash_light' }
        },
        light2: {
          id: 'sword_light_2', name: '拧腰平横砍',
          startup: 4, active: 3, recovery: 12,
          comboWindow: [6, 19], nextCombo: 'light3', cancelFrom: 6, lunge: 0.55,
          windupSprite: 'S05', strikeSprite: 'S06', fxType: 'flat_horiz',
          hitbox: { x: 0.9, y: 0.92, w: 1.6, h: 0.95 },
          onHit: { damage: 10, poise: 10, hitstop: 3, hitstun: 17, knockback: 0.32, state: 'push', shake: 1.4, flash: 1, sfx: 'slash_light' }
        },
        light3: {
          id: 'sword_light_3', name: '垫步穿心刺',
          startup: 4, active: 3, recovery: 12,
          comboWindow: [6, 19], nextCombo: 'light4', cancelFrom: 7,
          lunge: 0.65, dash: 0.95, // 垫步追上被前两剑推开的怪！
          windupSprite: 'S05', strikeSprite: 'S08', fxType: 'pierce_cone',
          hitbox: { x: 1.25, y: 0.92, w: 2.0, h: 0.82 },
          onHit: { damage: 12, poise: 12, hitstop: 4, hitstun: 20, knockback: 0.35, state: 'push', shake: 2.2, flash: 1, sfx: 'slash_heavy' }
        },
        light4: {
          id: 'sword_light_4', name: '飞燕旋身重斩', isFinisher: true,
          startup: 8, active: 4, recovery: 21,
          comboWindow: null, nextCombo: null, cancelFrom: 12, lunge: 0.8,
          windupSprite: 'S09', strikeSprite: 'S10', fxType: 'spin_fullmoon',
          hitbox: { x: 1.0, y: 0.95, w: 1.85, h: 1.35 },
          onHit: { damage: 22, poise: 28, hitstop: 6, hitstun: 32, knockback: 1.6, state: 'heavy_push', shake: 5.0, flash: 2, sfx: 'slash_heavy' }
        },
        charge1: {
          id: 'sword_charge_1', name: '居合·突进刺', isFinisher: true,
          startup: 3, active: 6, recovery: 19, cancelFrom: 9,
          dash: 2.9, pierce: true,
          windupSprite: 'S11', strikeSprite: 'S08', fxType: 'pierce_cone',
          hitbox: { x: 1.2, y: 0.9, w: 2.2, h: 1.0 },
          onHit: { damage: 35, poise: 45, hitstop: 7, hitstun: 38, knockback: 1.8, state: 'heavy_push', shake: 6, flash: 2, sfx: 'slash_heavy' }
        },
        charge2: {
          id: 'sword_charge_2', name: '居合·一线斩', isFinisher: true,
          startup: 3, active: 8, recovery: 23, cancelFrom: 11,
          dash: 4.8, pierce: true, zoom: 1.08,
          windupSprite: 'S11', strikeSprite: 'S10', fxType: 'iaido_line',
          hitbox: { x: 1.4, y: 0.95, w: 3.0, h: 1.25 },
          onHit: { damage: 52, poise: 60, hitstop: 9, hitstun: 44, knockback: 1.2, state: 'launch', shake: 8.5, flash: 3, sfx: 'finisher' }
        },
        air1: {
          id: 'sword_air_1', name: '空中挥斩',
          startup: 4, active: 4, recovery: 10,
          comboWindow: [7, 16], nextCombo: 'air2', cancelFrom: 7, airStall: true,
          windupSprite: 'G_JUMP', strikeSprite: 'S13', fxType: 'diag_down',
          hitbox: { x: 0.85, y: 0.9, w: 1.45, h: 1.2 },
          onHit: { damage: 11, poise: 10, hitstop: 3, hitstun: 20, knockback: 0.25, state: 'air_hold', shake: 1, flash: 1, sfx: 'slash_light' }
        },
        air2: {
          id: 'sword_air_2', name: '空中回撩', isFinisher: true,
          startup: 4, active: 4, recovery: 12, cancelFrom: 8,
          windupSprite: 'S09', strikeSprite: 'S13', fxType: 'upward_arc',
          hitbox: { x: 0.9, y: 0.95, w: 1.55, h: 1.3 },
          onHit: { damage: 15, poise: 16, hitstop: 4, hitstun: 24, knockback: 0.6, state: 'push', shake: 2.5, flash: 2, sfx: 'slash_heavy' }
        },
        plunge: {
          id: 'sword_plunge', name: '鹰击下落斩', isFinisher: true,
          startup: 5, active: 18, recovery: 14, cancelFrom: 10, plungeSpeed: 23,
          windupSprite: 'S09', strikeSprite: 'S10', fxType: 'ground_slam',
          hitbox: { x: 0.0, y: 0.55, w: 2.3, h: 1.25 },
          onHit: { damage: 19, poise: 26, hitstop: 5, hitstun: 36, knockback: 0.9, state: 'knockdown', shake: 5.5, flash: 2, sfx: 'slam' }
        },
        dashAtk: {
          id: 'sword_dash_atk', name: '闪身回风斩',
          startup: 4, active: 4, recovery: 12,
          comboWindow: [7, 16], nextCombo: 'light2', cancelFrom: 7, lunge: 0.85,
          windupSprite: 'S05', strikeSprite: 'S06', fxType: 'flat_horiz',
          hitbox: { x: 0.85, y: 0.9, w: 1.6, h: 1.1 },
          onHit: { damage: 15, poise: 18, hitstop: 4, hitstun: 22, knockback: 0.4, state: 'push', shake: 2, flash: 1, sfx: 'slash_light' }
        },

        // —— 方向派生三式 ——
        launcher: { // ↑ + J 撩云挑斩：随时把面前怪挑上天
          id: 'sword_launcher', name: '撩云挑斩',
          startup: 4, active: 4, recovery: 14, cancelFrom: 8, lunge: 0.5,
          windupSprite: 'S09', strikeSprite: 'S_LAUNCH', fxType: 'upward_arc',
          hitbox: { x: 0.9, y: 1.15, w: 1.5, h: 1.75 },
          onHit: { damage: 14, poise: 22, hitstop: 4, hitstun: 40, knockback: 0.2, state: 'launch', shake: 3.4, flash: 2, sfx: 'slash_heavy' }
        },
        runAtk: { // 奔跑中 + J 箭步突刺：借惯性切入怪群
          id: 'sword_run_atk', name: '箭步穿云刺',
          startup: 3, active: 5, recovery: 13, cancelFrom: 7,
          dash: 3.0, lunge: 0.9, pierce: true,
          windupSprite: 'S05', strikeSprite: 'S08', fxType: 'pierce_cone',
          hitbox: { x: 1.15, y: 0.92, w: 2.2, h: 0.95 },
          onHit: { damage: 17, poise: 20, hitstop: 4, hitstun: 26, knockback: 0.5, state: 'push', shake: 2.6, flash: 1, sfx: 'slash_heavy' }
        },
        backturn: { // 连段中按反向 + J 回身反手斩
          id: 'sword_backturn', name: '回身反手斩',
          startup: 3, active: 4, recovery: 12, cancelFrom: 7, lunge: 0.6,
          windupSprite: 'S05', strikeSprite: 'S06', fxType: 'flat_horiz',
          hitbox: { x: 0.85, y: 0.9, w: 1.6, h: 1.15 },
          onHit: { damage: 13, poise: 16, hitstop: 4, hitstun: 22, knockback: 0.45, state: 'push', shake: 2.2, flash: 1, sfx: 'slash_light' }
        },
        delayFinisher: { // J→J→停半拍→J 破甲回旋重斩
          id: 'sword_delay_finisher', name: '破甲回旋斩', isFinisher: true,
          startup: 7, active: 5, recovery: 20, cancelFrom: 12, lunge: 0.85,
          windupSprite: 'S09', strikeSprite: 'S10', fxType: 'spin_fullmoon',
          hitbox: { x: 1.0, y: 0.95, w: 2.15, h: 1.4 },
          onHit: { damage: 26, poise: 42, hitstop: 7, hitstun: 36, knockback: 1.9, state: 'heavy_push', shake: 6.0, flash: 2, sfx: 'slash_heavy' }
        }
      }
    },

    fist: {
      id: 'fist',
      name: '拳铠',
      tag: '五段拳脚连打 · 叠劲升龙',
      icon: './assets/weapons_all/w01.png',
      color: '#F6C177',
      speedMul: 1.06,
      idleSprite: 'F01',
      runSprites: ['F02', 'G_RUN1'],
      moves: {
        light1: {
          id: 'fist_1', name: '疾风左刺拳', startup: 3, active: 2, recovery: 7,
          comboWindow: [4, 12], nextCombo: 'light2', cancelFrom: 5, lunge: 0.45,
          windupSprite: 'F01', strikeSprite: 'F03', fxType: 'fist_shock',
          hitbox: { x: 0.65, y: 0.95, w: 1.1, h: 0.95 },
          onHit: { damage: 5, poise: 6, hitstop: 2, hitstun: 14, knockback: 0.18, state: 'push', shake: 0.5, flash: 1, sfx: 'punch_light' }
        },
        light2: {
          id: 'fist_2', name: '拧腰右崩拳', startup: 3, active: 2, recovery: 7,
          comboWindow: [4, 12], nextCombo: 'light3', cancelFrom: 5, lunge: 0.5,
          windupSprite: 'F01', strikeSprite: 'F04', fxType: 'fist_shock',
          hitbox: { x: 0.7, y: 0.95, w: 1.15, h: 0.95 },
          onHit: { damage: 6, poise: 7, hitstop: 2, hitstun: 15, knockback: 0.2, state: 'push', shake: 0.8, flash: 1, sfx: 'punch_light' }
        },
        light3: {
          id: 'fist_3', name: '贴身上勾拳', startup: 3, active: 2, recovery: 7,
          comboWindow: [4, 12], nextCombo: 'light4', cancelFrom: 5, lunge: 0.48,
          windupSprite: 'F01', strikeSprite: 'F09', fxType: 'upward_arc',
          hitbox: { x: 0.65, y: 1.05, w: 1.1, h: 1.15 },
          onHit: { damage: 6, poise: 8, hitstop: 2, hitstun: 16, knockback: 0.18, state: 'push', shake: 1.0, flash: 1, sfx: 'punch_light' }
        },
        light4: {
          id: 'fist_4', name: '旋风高鞭腿', startup: 3, active: 3, recovery: 8,
          comboWindow: [5, 14], nextCombo: 'light5', cancelFrom: 5, lunge: 0.6,
          windupSprite: 'F02', strikeSprite: 'F07', fxType: 'flat_horiz',
          hitbox: { x: 0.85, y: 1.0, w: 1.4, h: 1.1 },
          onHit: { damage: 7, poise: 10, hitstop: 3, hitstun: 18, knockback: 0.28, state: 'push', shake: 1.6, flash: 1, sfx: 'punch_light' }
        },
        light5: {
          id: 'fist_5', name: '破山重崩拳', isFinisher: true,
          startup: 4, active: 3, recovery: 14, cancelFrom: 7, lunge: 0.75,
          windupSprite: 'F01', strikeSprite: 'F04', fxType: 'fist_heavy',
          hitbox: { x: 0.85, y: 0.95, w: 1.45, h: 1.15 },
          onHit: { damage: 13, poise: 25, hitstop: 5, hitstun: 28, knockback: 1.4, state: 'heavy_push', shake: 4.8, flash: 2, sfx: 'slam' }
        },
        charge1: {
          id: 'fist_charge_1', name: '裂空升龙拳', isFinisher: true,
          startup: 4, active: 6, recovery: 19, cancelFrom: 9, jumpUp: 11.8, lunge: 0.65,
          windupSprite: 'F01', strikeSprite: 'F09', fxType: 'upward_arc',
          hitbox: { x: 0.7, y: 1.25, w: 1.35, h: 1.9 },
          onHit: { damage: 26, poise: 36, hitstop: 6, hitstun: 42, knockback: 0.25, state: 'launch', shake: 5.5, flash: 2, sfx: 'slam' }
        },
        charge2: {
          id: 'fist_charge_2', name: '崩山霸王拳风', isFinisher: true,
          startup: 4, active: 7, recovery: 23, cancelFrom: 10, dash: 1.6, pierce: true, zoom: 1.07,
          windupSprite: 'F01', strikeSprite: 'F04', fxType: 'fist_heavy',
          hitbox: { x: 1.5, y: 0.95, w: 3.1, h: 1.3 },
          onHit: { damage: 42, poise: 55, hitstop: 8, hitstun: 40, knockback: 2.8, state: 'heavy_push', shake: 7.5, flash: 3, sfx: 'finisher' }
        },
        air1: {
          id: 'fist_air_1', name: '空中快拳', startup: 3, active: 2, recovery: 6,
          comboWindow: [4, 11], nextCombo: 'air2', cancelFrom: 5,
          windupSprite: 'F02', strikeSprite: 'F03', fxType: 'fist_shock',
          hitbox: { x: 0.65, y: 0.95, w: 1.15, h: 1.05 },
          onHit: { damage: 6, poise: 6, hitstop: 2, hitstun: 20, knockback: 0.15, state: 'air_hold', shake: 0.8, flash: 1, sfx: 'punch_light' }
        },
        air2: {
          id: 'fist_air_2', name: '空中鞭腿', isFinisher: true,
          startup: 4, active: 3, recovery: 10, cancelFrom: 6,
          windupSprite: 'F02', strikeSprite: 'F07', fxType: 'flat_horiz',
          hitbox: { x: 0.75, y: 0.95, w: 1.35, h: 1.15 },
          onHit: { damage: 12, poise: 18, hitstop: 5, hitstun: 30, knockback: 0.8, state: 'knockdown', shake: 3.5, flash: 2, sfx: 'slam' }
        },
        plunge: {
          id: 'fist_plunge', name: '陨石坠拳', isFinisher: true,
          startup: 4, active: 18, recovery: 12, cancelFrom: 8, plungeSpeed: 24,
          windupSprite: 'F09', strikeSprite: 'F04', fxType: 'ground_slam',
          hitbox: { x: 0.0, y: 0.55, w: 2.1, h: 1.2 },
          onHit: { damage: 19, poise: 30, hitstop: 6, hitstun: 36, knockback: 1.0, state: 'knockdown', shake: 5.5, flash: 2, sfx: 'slam' }
        },
        dashAtk: {
          id: 'fist_dash', name: '闪身破甲肘',
          startup: 3, active: 3, recovery: 12,
          comboWindow: [5, 15], nextCombo: 'light1', cancelFrom: 6, lunge: 0.85,
          windupSprite: 'F02', strikeSprite: 'F04', fxType: 'fist_heavy',
          hitbox: { x: 0.65, y: 0.95, w: 1.2, h: 1.05 },
          onHit: { damage: 11, poise: 35, hitstop: 4, hitstun: 24, knockback: 0.5, state: 'push', shake: 3, flash: 2, sfx: 'slam' }
        },

        launcher: {
          id: 'fist_launcher', name: '瞬发升龙',
          startup: 3, active: 4, recovery: 13, cancelFrom: 7, jumpUp: 10.5, lunge: 0.5,
          windupSprite: 'F01', strikeSprite: 'F09', fxType: 'upward_arc',
          hitbox: { x: 0.7, y: 1.25, w: 1.3, h: 1.75 },
          onHit: { damage: 13, poise: 22, hitstop: 4, hitstun: 40, knockback: 0.2, state: 'launch', shake: 3.6, flash: 2, sfx: 'slam' }
        },
        runAtk: {
          id: 'fist_run_atk', name: '滑身贴山靠',
          startup: 3, active: 4, recovery: 11, cancelFrom: 6, dash: 2.6, lunge: 0.8, pierce: true,
          windupSprite: 'F02', strikeSprite: 'F04', fxType: 'fist_heavy',
          hitbox: { x: 0.75, y: 0.95, w: 1.35, h: 1.0 },
          onHit: { damage: 15, poise: 30, hitstop: 4, hitstun: 26, knockback: 1.2, state: 'heavy_push', shake: 3.4, flash: 2, sfx: 'slam' }
        },
        backturn: {
          id: 'fist_backturn', name: '回身鞭肘',
          startup: 3, active: 3, recovery: 10, cancelFrom: 6, lunge: 0.55,
          windupSprite: 'F02', strikeSprite: 'F07', fxType: 'flat_horiz',
          hitbox: { x: 0.75, y: 1.0, w: 1.25, h: 1.05 },
          onHit: { damage: 10, poise: 16, hitstop: 3, hitstun: 20, knockback: 0.4, state: 'push', shake: 2.0, flash: 1, sfx: 'punch_light' }
        },
        delayFinisher: {
          id: 'fist_delay_finisher', name: '叠劲崩山炮', isFinisher: true,
          startup: 6, active: 4, recovery: 18, cancelFrom: 10, dash: 1.2, lunge: 0.8,
          windupSprite: 'F01', strikeSprite: 'F04', fxType: 'fist_heavy',
          hitbox: { x: 1.0, y: 0.95, w: 2.0, h: 1.25 },
          onHit: { damage: 24, poise: 40, hitstop: 6, hitstun: 34, knockback: 2.4, state: 'heavy_push', shake: 5.6, flash: 2, sfx: 'slam' }
        }
      }
    },

    spear: {
      id: 'spear',
      name: '长枪',
      tag: '双手持杆 · 枪尖钉墙',
      icon: './assets/weapons_all/w04.png',
      color: '#9CCFD8',
      speedMul: 1.0,
      sweetSpot: true,
      idleSprite: 'P01',
      runSprites: ['P01', 'G_RUN1'],
      moves: {
        light1: {
          id: 'spear_1', name: '中平毒龙刺', startup: 7, active: 3, recovery: 14,
          comboWindow: [10, 22], nextCombo: 'light2', cancelFrom: 10, lunge: 0.4,
          windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
          hitbox: { x: 1.45, y: 0.95, w: 2.6, h: 0.8 },
          onHit: { damage: 12, poise: 12, hitstop: 3, hitstun: 20, knockback: 0.55, state: 'push', shake: 1.2, flash: 1, sfx: 'slash_light' }
        },
        light2: {
          id: 'spear_2', name: '八方盘龙扫(打前后)', startup: 8, active: 4, recovery: 15,
          comboWindow: [11, 25], nextCombo: 'light3', cancelFrom: 11,
          windupSprite: 'P01', strikeSprite: 'P08', fxType: 'whirl_ring',
          hitbox: { x: 0.1, y: 0.95, w: 3.9, h: 1.1 },
          onHit: { damage: 14, poise: 16, hitstop: 4, hitstun: 22, knockback: 0.7, state: 'push', shake: 2.2, flash: 1, sfx: 'slash_heavy' }
        },
        light3: {
          id: 'spear_3', name: '回马挑云枪', isFinisher: true,
          startup: 9, active: 4, recovery: 21, cancelFrom: 13, lunge: 0.55,
          windupSprite: 'P04', strikeSprite: 'P08', fxType: 'upward_arc',
          hitbox: { x: 1.4, y: 1.1, w: 2.7, h: 1.45 },
          onHit: { damage: 22, poise: 28, hitstop: 6, hitstun: 36, knockback: 0.55, state: 'launch', shake: 4.8, flash: 2, sfx: 'slash_heavy' }
        },
        charge1: {
          id: 'spear_charge_1', name: '破阵贯刺', isFinisher: true,
          startup: 4, active: 8, recovery: 19, cancelFrom: 12, dash: 2.3, pierce: true,
          windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
          hitbox: { x: 1.65, y: 0.95, w: 3.1, h: 0.95 },
          onHit: { damage: 32, poise: 45, hitstop: 7, hitstun: 36, knockback: 2.0, state: 'heavy_push', shake: 5.5, flash: 2, sfx: 'slash_heavy' }
        },
        charge2: {
          id: 'spear_charge_2', name: '钉魂夺命枪', isFinisher: true,
          startup: 4, active: 10, recovery: 23, cancelFrom: 14, dash: 2.6, pierce: true, zoom: 1.08,
          windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
          hitbox: { x: 1.95, y: 0.95, w: 3.9, h: 1.05 },
          onHit: { damage: 46, poise: 65, hitstop: 9, hitstun: 62, knockback: 4.4, state: 'pin_wall', shake: 8, flash: 3, sfx: 'finisher' }
        },
        air1: {
          id: 'spear_air_1', name: '凌空挑刺', startup: 5, active: 4, recovery: 12, cancelFrom: 9,
          windupSprite: 'G_JUMP', strikeSprite: 'P08', fxType: 'pierce_cone',
          hitbox: { x: 1.25, y: 0.85, w: 2.4, h: 1.1 },
          onHit: { damage: 14, poise: 14, hitstop: 3, hitstun: 22, knockback: 0.4, state: 'air_hold', shake: 1.5, flash: 1, sfx: 'slash_light' }
        },
        plunge: {
          id: 'spear_plunge', name: '贯地枪坠', isFinisher: true,
          startup: 5, active: 18, recovery: 14, cancelFrom: 9, plungeSpeed: 23,
          windupSprite: 'P08', strikeSprite: 'P04', fxType: 'ground_slam',
          hitbox: { x: 0.3, y: 0.55, w: 2.5, h: 1.25 },
          onHit: { damage: 20, poise: 28, hitstop: 5, hitstun: 36, knockback: 1.0, state: 'knockdown', shake: 5, flash: 2, sfx: 'slam' }
        },
        dashAtk: {
          id: 'spear_dash', name: '撤步回风枪',
          startup: 4, active: 3, recovery: 13,
          comboWindow: [7, 17], nextCombo: 'light2', cancelFrom: 8, dash: -0.9,
          windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
          hitbox: { x: 1.35, y: 0.95, w: 2.6, h: 0.9 },
          onHit: { damage: 14, poise: 18, hitstop: 4, hitstun: 22, knockback: 0.7, state: 'push', shake: 2, flash: 1, sfx: 'slash_light' }
        },

        launcher: {
          id: 'spear_launcher', name: '挑云枪',
          startup: 5, active: 5, recovery: 16, cancelFrom: 9, lunge: 0.5,
          windupSprite: 'P04', strikeSprite: 'P08', fxType: 'upward_arc',
          hitbox: { x: 1.3, y: 1.2, w: 2.6, h: 1.85 },
          onHit: { damage: 16, poise: 24, hitstop: 5, hitstun: 44, knockback: 0.2, state: 'launch', shake: 4.0, flash: 2, sfx: 'slash_heavy' }
        },
        runAtk: {
          id: 'spear_run_atk', name: '滑杆冲枪',
          startup: 4, active: 6, recovery: 15, cancelFrom: 9, dash: 2.8, lunge: 0.6, pierce: true,
          windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
          hitbox: { x: 1.6, y: 0.95, w: 3.0, h: 0.9 },
          onHit: { damage: 19, poise: 26, hitstop: 5, hitstun: 30, knockback: 1.4, state: 'push', shake: 3.4, flash: 2, sfx: 'slash_heavy' }
        },
        backturn: {
          id: 'spear_backturn', name: '回马枪尾扫',
          startup: 4, active: 4, recovery: 14, cancelFrom: 8, lunge: 0.4,
          windupSprite: 'P01', strikeSprite: 'P08', fxType: 'whirl_ring',
          hitbox: { x: 0.1, y: 0.95, w: 2.9, h: 1.15 },
          onHit: { damage: 15, poise: 20, hitstop: 4, hitstun: 24, knockback: 0.8, state: 'push', shake: 2.6, flash: 1, sfx: 'slash_heavy' }
        },
        delayFinisher: {
          id: 'spear_delay_finisher', name: '钉魂贯日枪', isFinisher: true,
          startup: 7, active: 6, recovery: 22, cancelFrom: 13, dash: 2.2, pierce: true, zoom: 1.06,
          windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
          hitbox: { x: 1.75, y: 0.95, w: 3.5, h: 1.0 },
          onHit: { damage: 30, poise: 55, hitstop: 7, hitstun: 46, knockback: 3.0, state: 'pin_wall', shake: 6.4, flash: 2, sfx: 'finisher' }
        }
      }
    },

    hammer: {
      id: 'hammer',
      name: '重锤',
      tag: '双手扛锤 · 霸体碎盾',
      icon: './assets/weapons_all/w06.png',
      color: '#EB6F92',
      speedMul: 0.9,
      superArmor: true,
      idleSprite: 'H01',
      runSprites: ['H01', 'G_RUN1'],
      moves: {
        light1: {
          id: 'hammer_1', name: '千钧开山砸', startup: 13, active: 5, recovery: 20,
          comboWindow: [17, 34], nextCombo: 'light2', cancelFrom: 17, lunge: 0.5, superArmor: true,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
          hitbox: { x: 1.05, y: 0.95, w: 2.0, h: 1.45 },
          onHit: { damage: 28, poise: 50, hitstop: 7, hitstun: 34, knockback: 1.6, state: 'heavy_push', shake: 5.5, flash: 2, sfx: 'slam' }
        },
        light2: {
          id: 'hammer_2', name: '飓风大摆锤', isFinisher: true,
          startup: 14, active: 6, recovery: 25, cancelFrom: 20, superArmor: true,
          windupSprite: 'H04', strikeSprite: 'H06', fxType: 'whirl_ring',
          hitbox: { x: 0.0, y: 0.95, w: 3.9, h: 1.45 },
          onHit: { damage: 34, poise: 65, hitstop: 8, hitstun: 38, knockback: 2.0, state: 'heavy_push', shake: 7.0, flash: 2, sfx: 'slam' }
        },
        charge1: {
          id: 'hammer_charge_1', name: '震岳跳砸', isFinisher: true,
          startup: 6, active: 6, recovery: 23, cancelFrom: 13, dash: 1.5, superArmor: true,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
          hitbox: { x: 1.1, y: 0.85, w: 2.9, h: 1.45 },
          onHit: { damage: 50, poise: 85, hitstop: 9, hitstun: 55, knockback: 0.5, state: 'stun', shake: 8.5, flash: 3, sfx: 'finisher' }
        },
        charge2: {
          id: 'hammer_charge_2', name: '开山裂地波', isFinisher: true,
          startup: 6, active: 9, recovery: 27, cancelFrom: 15, superArmor: true, zoom: 1.1,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
          hitbox: { x: 0.0, y: 0.7, w: 14.0, h: 1.35 },
          onHit: { damage: 75, poise: 120, hitstop: 12, hitstun: 60, knockback: 1.8, state: 'knockdown', shake: 11, flash: 3, sfx: 'finisher' }
        },
        air1: {
          id: 'hammer_air', name: '泰山坠锤', isFinisher: true,
          startup: 6, active: 18, recovery: 18, cancelFrom: 11, plungeSpeed: 25, superArmor: true,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
          hitbox: { x: 0.0, y: 0.55, w: 2.9, h: 1.4 },
          onHit: { damage: 30, poise: 60, hitstop: 8, hitstun: 45, knockback: 1.2, state: 'knockdown', shake: 7.5, flash: 2, sfx: 'slam' }
        },
        plunge: {
          id: 'hammer_plunge', name: '泰山坠锤', isFinisher: true,
          startup: 6, active: 18, recovery: 18, cancelFrom: 11, plungeSpeed: 25, superArmor: true,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
          hitbox: { x: 0.0, y: 0.55, w: 2.9, h: 1.4 },
          onHit: { damage: 30, poise: 60, hitstop: 8, hitstun: 45, knockback: 1.2, state: 'knockdown', shake: 7.5, flash: 2, sfx: 'slam' }
        },
        dashAtk: {
          id: 'hammer_dash', name: '借势横抡',
          startup: 7, active: 4, recovery: 16, cancelFrom: 11, lunge: 0.7, superArmor: true,
          windupSprite: 'H01', strikeSprite: 'H06', fxType: 'whirl_ring',
          hitbox: { x: 0.95, y: 0.95, w: 2.0, h: 1.35 },
          onHit: { damage: 22, poise: 45, hitstop: 6, hitstun: 32, knockback: 2.0, state: 'heavy_push', shake: 4.8, flash: 2, sfx: 'slam' }
        },

        launcher: {
          id: 'hammer_launcher', name: '掀地挑砸',
          startup: 6, active: 5, recovery: 18, cancelFrom: 11, lunge: 0.45, superArmor: true,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'upward_arc',
          hitbox: { x: 0.95, y: 1.2, w: 2.1, h: 1.9 },
          onHit: { damage: 20, poise: 40, hitstop: 6, hitstun: 44, knockback: 0.25, state: 'launch', shake: 5.2, flash: 2, sfx: 'slam' }
        },
        runAtk: {
          id: 'hammer_run_atk', name: '借势横扫',
          startup: 5, active: 5, recovery: 17, cancelFrom: 10, dash: 2.0, lunge: 0.7, superArmor: true,
          windupSprite: 'H01', strikeSprite: 'H06', fxType: 'whirl_ring',
          hitbox: { x: 0.1, y: 0.95, w: 2.9, h: 1.35 },
          onHit: { damage: 24, poise: 50, hitstop: 6, hitstun: 34, knockback: 2.2, state: 'heavy_push', shake: 5.2, flash: 2, sfx: 'slam' }
        },
        backturn: {
          id: 'hammer_backturn', name: '回身倒锤',
          startup: 5, active: 4, recovery: 15, cancelFrom: 9, lunge: 0.6, superArmor: true,
          windupSprite: 'H03', strikeSprite: 'H06', fxType: 'whirl_ring',
          hitbox: { x: 0.0, y: 0.95, w: 2.3, h: 1.3 },
          onHit: { damage: 18, poise: 36, hitstop: 5, hitstun: 28, knockback: 1.6, state: 'heavy_push', shake: 4.2, flash: 2, sfx: 'slam' }
        },
        delayFinisher: {
          id: 'hammer_delay_finisher', name: '裂地崩山锤', isFinisher: true,
          startup: 9, active: 6, recovery: 24, cancelFrom: 15, superArmor: true, zoom: 1.08,
          windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
          hitbox: { x: 1.1, y: 0.8, w: 3.4, h: 1.55 },
          onHit: { damage: 42, poise: 80, hitstop: 9, hitstun: 55, knockback: 0.6, state: 'stun', shake: 8.0, flash: 3, sfx: 'finisher' }
        }
      }
    }
  };

  // Demo 6 组换兵连携（同时作为局外【连携录】收集图鉴！）
  const LINK_SKILLS = {
    'sword->fist': {
      id: 'link_sword_fist', key: 'sword->fist', name: '剑落拳起', desc: '收剑贴身三连冲拳接螺旋升龙，将敌打入高空',
      startup: 3, active: 10, recovery: 14, cancelFrom: 13, jumpUp: 10.8, lunge: 0.9,
      windupSprite: 'F01', strikeSprite: 'F09', fxType: 'upward_arc',
      hitbox: { x: 0.8, y: 1.2, w: 1.55, h: 1.95 },
      onHit: { damage: 34, poise: 45, hitstop: 7, hitstun: 44, knockback: 0.25, state: 'launch', shake: 6, flash: 2, sfx: 'finisher' }
    },
    'fist->sword': {
      id: 'link_fist_sword', key: 'fist->sword', name: '拳收剑出', desc: '拔刀居合一闪穿透敌阵至身后，刀光未灭敌已爆墨',
      startup: 2, active: 5, recovery: 13, cancelFrom: 8, dash: 3.4, pierce: true,
      windupSprite: 'S11', strikeSprite: 'S10', fxType: 'iaido_line',
      hitbox: { x: 1.15, y: 0.95, w: 2.5, h: 1.35 },
      onHit: { damage: 33, poise: 40, hitstop: 7, hitstun: 34, knockback: 0.5, state: 'push', shake: 5.5, flash: 2, sfx: 'finisher' }
    },
    'sword->spear': {
      id: 'link_sword_spear', key: 'sword->spear', name: '引剑出枪', desc: '剑挑破防后双手长枪暴刺3.6身位，一路推至墙上钉死',
      startup: 3, active: 6, recovery: 16, cancelFrom: 10, dash: 1.5, pierce: true,
      windupSprite: 'P01', strikeSprite: 'P04', fxType: 'pierce_cone',
      hitbox: { x: 1.85, y: 0.95, w: 3.6, h: 1.0 },
      onHit: { damage: 31, poise: 45, hitstop: 7, hitstun: 40, knockback: 2.8, state: 'pin_wall', shake: 6, flash: 2, sfx: 'finisher' }
    },
    'spear->sword': {
      id: 'link_spear_sword', key: 'spear->sword', name: '回枪落剑', desc: '枪尾回勾将远敌拽至身前，顺势接飞燕旋身斩',
      startup: 3, active: 9, recovery: 14, cancelFrom: 11,
      windupSprite: 'S09', strikeSprite: 'S10', fxType: 'spin_fullmoon',
      hitbox: { x: 1.5, y: 0.95, w: 3.2, h: 1.25 },
      onHit: { damage: 29, poise: 35, hitstop: 6, hitstun: 34, knockback: -1.6, state: 'pull', shake: 5, flash: 2, sfx: 'finisher' }
    },
    'sword->hammer': {
      id: 'link_sword_hammer', key: 'sword->hammer', name: '断剑开山', desc: '腾空双手抡出八角重锤轰砸入地，周围群怪眩晕60帧',
      startup: 5, active: 6, recovery: 20, cancelFrom: 12, dash: 1.2, superArmor: true,
      windupSprite: 'H03', strikeSprite: 'H04', fxType: 'ground_slam',
      hitbox: { x: 0.85, y: 0.85, w: 3.3, h: 1.5 },
      onHit: { damage: 46, poise: 90, hitstop: 9, hitstun: 60, knockback: 0.4, state: 'stun', shake: 8.5, flash: 3, sfx: 'finisher' }
    },
    'hammer->sword': {
      id: 'link_hammer_sword', key: 'hammer->sword', name: '震地拔剑', desc: '借巨锤震地余威旋身拔剑乱斩，破甲追伤',
      startup: 2, active: 11, recovery: 14, cancelFrom: 13, lunge: 0.9,
      windupSprite: 'S05', strikeSprite: 'S06', fxType: 'spin_fullmoon',
      hitbox: { x: 0.95, y: 0.95, w: 2.1, h: 1.35 },
      onHit: { damage: 36, poise: 45, hitstop: 8, hitstun: 36, knockback: 1.2, state: 'heavy_push', shake: 6.5, flash: 3, sfx: 'finisher' }
    }
  };

  // 局外【武学谱】6 项永久天赋配置
  const MARTIAL_TALENTS = [
    { id: 'hp_up',      name: '强身', maxLv: 5, costs: [120, 220, 360, 550, 800], desc: '最大生命每级 +12（满级 +60 HP）' },
    { id: 'dodge_win',  name: '明目', maxLv: 5, costs: [150, 280, 450, 700, 1000], desc: '完美闪避判定窗口每级 +1 帧（更易触发子弹时间）' },
    { id: 'exec_heal',  name: '饮露', maxLv: 5, costs: [120, 220, 360, 550, 800], desc: '处决敌人回血比例每级 +2%（满级回 18% HP）' },
    { id: 'poise_up',   name: '摧坚', maxLv: 5, costs: [150, 260, 420, 650, 950], desc: '破盾与打断精英的破韧效率每级 +8%' },
    { id: 'speed_up',   name: '疾行', maxLv: 5, costs: [100, 180, 300, 460, 700], desc: '基础移动与拉扯速度每级 +3%' },
    { id: 'lamp_guard', name: '护心灯', maxLv: 1, costs: [1200], desc: '每局首次受致命伤时油灯爆燃免死，并震退全屏妖影' }
  ];

  // 局外【旧物志】第一章 4 件志怪信物
  const RELIC_LORE = [
    {
      id: 'old_shirt', name: '未收的旧短褂', source: '首通第二场「晾衣竹坪」掉落',
      story: '竹竿上收走了三件衣裳，独独留着这件男人的粗布短褂。村里老人说，夜里被山鬼借走名字的人，家里总得给他晾着一件旧衣，魂才认得回家的路。'
    },
    {
      id: 'torn_shoe', name: '缺角的旧布鞋', source: '击败断桥精英「红布影」掉落',
      story: '阿禾右脚鞋底缺了一角，雨后泥地里一认便知。奇的是，一路都有一双极窄的湿脚印踩在他的鞋印上——那人步步紧跟，却替他踩散了跟在后头的黑影。'
    },
    {
      id: 'red_sleeve', name: '撕裂的红嫁衣袖', source: '击败 Boss「水碓木槌妖」掉落',
      story: '挂在断桥荆棘上的半截红袖，针脚细密，是村里姑娘出嫁前自己缝的嫁衣料子。袖口沾着水碓房的陈年木屑，却没有半点害人的腥气。'
    },
    {
      id: 'crooked_wire', name: '歪缠的细铜丝', source: '通关「噩梦·雨夜无灯」难度掉落',
      story: '黄铜细丝绕了三匝，第三匝笨拙地歪斜着。修剑铺的少年当年笑着挨了兄长一顿骂，谁也没想到，这一截歪线头成了失忆剑客在这世上唯一的锚。'
    }
  ];

  // 第一章极简演出文案配置
  const STORY_SCRIPT = {
    prologue: [
      { title: '壹 · 洞中醒来', line: '雨水敲在旧剑鞘口。裂口箍着三道细铜丝，第三道缠得有些歪——我忘了自己叫什么，手里只有这把剑。' },
      { title: '贰 · 门边留灯', line: '“后林有东西学他哥的声音把阿禾喊走了……少侠，门边我留着一盏灯，求你把他带回来！”' }
    ],
    epilogue: [
      { speaker: '雨夜归村', line: '村里家家闭户，只有阿禾家后门亮着豆大一点灯苗。母亲什么也没问，只摸了摸儿子的脸，转身进灶房生火。' },
      { speaker: '阿禾', line: '“你这把剑，给我看看……头两圈铜丝是我哥缠的，最后这圈我非要试，手一使劲就缠歪了，他还骂我费铜丝。”' },
      { speaker: '少年', line: '“那天，是谁拿这把剑来修的？”' },
      { speaker: '阿禾', line: '“我去得晚。可我哥肯定记得……而他，正是后林里第一个失踪进水碓房底下的人。” —— 【第一章完】' }
    ]
  };

  // 第一章 6 种全新武侠风小怪配置（雨夜兵城外围执兵影 / 暗门武卒）
  const ENEMY_TYPES = {
    dagger_thief: {
      id: 'dagger_thief', name: '短打影贼',
      hp: 45, maxPoise: 0, speed: 3.0, w: 0.78, h: 1.48,
      startup: 26, active: 4, recovery: 34, range: 1.38, dash: 0.5, damage: 8, color: '#171A2B'
    },
    iron_shield: {
      id: 'iron_shield', name: '铁盾刀客',
      hp: 85, maxPoise: 45, speed: 1.8, w: 1.06, h: 1.72, hasFrontShield: true,
      startup: 30, active: 10, recovery: 38, range: 1.85, dash: 1.7, damage: 12, color: '#1D2236'
    },
    straw_spear: {
      id: 'straw_spear', name: '蓑衣枪客',
      hp: 60, maxPoise: 0, speed: 2.3, w: 0.82, h: 1.78, isSpearman: true,
      startup: 26, active: 6, recovery: 36, range: 3.35, dash: 0.7, damage: 13, color: '#1E2A2F'
    },
    fire_kite: {
      id: 'fire_kite', name: '机关火鸢',
      hp: 42, maxPoise: 0, speed: 2.6, w: 1.25, h: 0.92, isFlying: true, hoverHeight: 2.65,
      startup: 32, active: 6, recovery: 46, range: 5.2, damage: 12, color: '#2B1F1B'
    },
    chain_hound: {
      id: 'chain_hound', name: '铁链黑犬',
      hp: 48, maxPoise: 0, speed: 4.4, w: 1.05, h: 0.96, isLeaper: true, isHound: true,
      startup: 24, active: 12, recovery: 28, range: 4.2, leapVx: 8.2, leapVy: 8.8, damage: 9, color: '#141726'
    },
    crimson_swordsman: {
      id: 'crimson_swordsman', name: '红穗剑客(精英)', isElite: true,
      hp: 360, maxPoise: 65, speed: 4.5, w: 0.94, h: 1.86,
      startup: 20, active: 5, recovery: 32, range: 2.25, dash: 2.1, damage: 15, color: '#241822'
    }
  };

  const PERK_POOL = [
    { id: 'afterimage',    name: '残影留剑', desc: '闪避在原地留墨影，0.4秒后炸出38点伤害', tag: '照影·闪反' },
    { id: 'copper_ring',   name: '剑鞘铜鸣', desc: '完美闪避清零连携冷却，且下次连携暴击×1.6', tag: '照影·闪反' },
    { id: 'rapid_flurry',  name: '疾风骤雨', desc: '轻击出招加速20%，每15连击周身迸发剑气清场', tag: '叠劲·连击' },
    { id: 'quick_charge',  name: '沉肩蓄势', desc: '蓄力所需时间缩短40%，破盾炸出额外冲击波', tag: '破军·重击' },
    { id: 'wall_crusher',  name: '裂墙钉魂', desc: '撞墙与钉墙伤害×2.5，并使敌人易伤', tag: '破军·重击' },
    { id: 'lantern_flare', name: '照破虚妄', desc: '身后油灯光圈扩大45%，光圈内敌人受伤+25%且减速', tag: '灯火·续航' }
  ];

  // 第一章《后林有人喊》连贯长卷大地图（总长 152 身位，6 大独立场景无缝衔接：跑图过桥 + 触发封锁战）
  const CHAPTER1_SCROLL = {
    totalWidth: 152,
    zones: [
      {
        index: 1, id: 'village_fence',
        title: '第一境 · 村后矮篱直道', subtitle: '回望门边暖灯，踏湿石板破竹篱影贼！',
        ambientVoice: '竹林深处传来阿禾的喊声：“哥——你等等我！”',
        startX: 0, endX: 25, triggerX: 7.2, lockLeft: 1.8, lockRight: 23.2,
        platforms: [
          { x: 11.2, y: 2.15, w: 3.6, style: 'bamboo_rack' }
        ],
        obstacles: [
          { x: 17.6, w: 1.25, h: 1.05, kind: 'stone_wall' }
        ],
        waves: [
          [{ type: 'dagger_thief', x: 16.0 }, { type: 'dagger_thief', x: 18.8 }, { type: 'dagger_thief', x: 21.0 }],
          [{ type: 'dagger_thief', x: 4.2 }, { type: 'dagger_thief', x: 15.8 }, { type: 'dagger_thief', x: 18.5 }, { type: 'dagger_thief', x: 21.2 }]
        ]
      },
      {
        index: 2, id: 'drying_yard',
        title: '第二境 · 晾衣竹坪', subtitle: '铁盾刀客拦路！借屋檐高台下落斩，或蓄力破盾绕背！',
        ambientVoice: '竹竿上独留那件男人的旧短褂，在雨风里轻轻晃着。',
        startX: 25, endX: 50, triggerX: 30.0, lockLeft: 26.2, lockRight: 48.2,
        platforms: [
          { x: 31.8, y: 2.2, w: 4.8, style: 'roof_eave' },
          { x: 40.6, y: 3.35, w: 3.8, style: 'roof_eave' }
        ],
        obstacles: [
          { x: 37.8, w: 1.45, h: 1.15, kind: 'bamboo_pile' }
        ],
        waves: [
          [{ type: 'iron_shield', x: 41.2 }, { type: 'dagger_thief', x: 44.0 }, { type: 'dagger_thief', x: 46.2 }],
          [{ type: 'iron_shield', x: 29.0 }, { type: 'iron_shield', x: 43.2 }, { type: 'dagger_thief', x: 45.8 }]
        ],
        dropRelic: 'old_shirt',
        draftAfter: 'weapon'
      },
      {
        index: 3, id: 'double_walkway',
        title: '第三境 · 双层栈木台', subtitle: '跳上错层木栈挑飞【机关火鸢】砸盾兵！跳躲蓑衣枪客扫下盘！',
        ambientVoice: '泥里两行脚印……那个穿红衣的，一路都踩在阿禾脚印后头替他踩散黑影。',
        startX: 50, endX: 76, triggerX: 55.2, lockLeft: 51.5, lockRight: 74.5,
        platforms: [
          { x: 54.0, y: 2.15, w: 4.5, style: 'wooden_trestle' },
          { x: 61.2, y: 3.45, w: 4.4, style: 'wooden_trestle' },
          { x: 67.8, y: 2.15, w: 4.5, style: 'wooden_trestle' }
        ],
        obstacles: [
          { x: 59.5, w: 1.15, h: 0.95, kind: 'bamboo_pile' },
          { x: 66.4, w: 1.15, h: 0.95, kind: 'bamboo_pile' }
        ],
        waves: [
          [{ type: 'straw_spear', x: 66.0 }, { type: 'straw_spear', x: 70.8 }, { type: 'fire_kite', x: 68.0 }],
          [{ type: 'iron_shield', x: 65.2 }, { type: 'straw_spear', x: 71.0 }, { type: 'fire_kite', x: 62.5 }, { type: 'fire_kite', x: 69.5 }]
        ],
        autoPerk: true
      },
      {
        index: 4, id: 'mist_creek',
        title: '第四境 · 雾涧泥径', subtitle: '借界石与石阶立体走位，空中截击【铁链黑犬】触发坠地重创！',
        startX: 76, endX: 103, triggerX: 81.5, lockLeft: 77.5, lockRight: 101.5,
        platforms: [
          { x: 82.0, y: 2.0, w: 3.8, style: 'stone_ledge' },
          { x: 88.2, y: 3.1, w: 4.6, style: 'stone_ledge' },
          { x: 95.0, y: 2.0, w: 3.6, style: 'stone_ledge' }
        ],
        obstacles: [
          { x: 86.2, w: 1.3, h: 1.15, kind: 'stone_wall' },
          { x: 93.4, w: 1.3, h: 1.15, kind: 'stone_wall' }
        ],
        waves: [
          [{ type: 'chain_hound', x: 92.5 }, { type: 'chain_hound', x: 97.5 }, { type: 'straw_spear', x: 99.0 }],
          [{ type: 'chain_hound', x: 80.2 }, { type: 'iron_shield', x: 92.5 }, { type: 'fire_kite', x: 94.5 }, { type: 'dagger_thief', x: 97.2 }, { type: 'chain_hound', x: 99.4 }]
        ]
      },
      {
        index: 5, id: 'broken_bridge',
        title: '第五境 · 断桥红布台 (精英)', subtitle: '斜枝挂红布！与精英【红穗剑客】在断桥石墩间拼快慢刀！',
        ambientVoice: '断桥斜枝挂着半截撕裂的红嫁衣袖，剑客拔刀拦路。',
        startX: 103, endX: 127, triggerX: 108.5, lockLeft: 104.5, lockRight: 125.5,
        platforms: [
          { x: 112.2, y: 2.45, w: 5.2, style: 'bridge_beam' }
        ],
        obstacles: [
          { x: 108.8, w: 1.1, h: 1.0, kind: 'bridge_post' },
          { x: 120.8, w: 1.1, h: 1.0, kind: 'bridge_post' }
        ],
        waves: [
          [{ type: 'crimson_swordsman', x: 119.5 }, { type: 'chain_hound', x: 123.0 }]
        ],
        dropRelic: 'torn_shoe',
        draftAfter: 'perk'
      },
      {
        index: 6, id: 'watermill_boss',
        title: '终境 · 旧水碓房 (红衣女鬼)', subtitle: '推门撞见红衣女鬼横伞挡在阿禾身前！弹反长水袖直接拽近破防！',
        ambientVoice: '快闪：红衣女鬼误当黑衣少年是兵城执兵客——油纸红伞骤合开战！',
        startX: 127, endX: 152, triggerX: 132.5, lockLeft: 129.0, lockRight: 149.8,
        platforms: [
          { x: 131.5, y: 2.5, w: 3.4, style: 'mill_rafter' },
          { x: 143.8, y: 2.5, w: 3.4, style: 'mill_rafter' }
        ],
        obstacles: [
          { x: 139.0, w: 1.4, h: 0.9, kind: 'millstone' }
        ],
        isBossRoom: true,
        waves: []
      }
    ]
  };

  const CHAPTER1_ROOMS = CHAPTER1_SCROLL.zones;

  global.GameData = {
    UNIT,
    FEEL_CONFIG,
    ALL_13_WEAPONS,
    WEAPONS,
    LINK_SKILLS,
    MARTIAL_TALENTS,
    RELIC_LORE,
    STORY_SCRIPT,
    ENEMY_TYPES,
    PERK_POOL,
    CHAPTER1_SCROLL,
    CHAPTER1_ROOMS
  };
})(window);
