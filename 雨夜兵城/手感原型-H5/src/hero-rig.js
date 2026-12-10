/**
 * 《雨夜兵城》主角高精度武侠骨骼动画系统 v3 (HeroSkeletalRig)
 * ------------------------------------------------------------------
 * 针对实机反馈彻底重构：
 * 1. 亚帧连续求值 (exactFrame = stateFrame + alpha)：在 60Hz/120Hz/144Hz 下零跳帧、零阻尼吞动作。
 * 2. 360° 武侠旋身翻滚闪避：蹬地压身 -> 空中团身360°前滚翻 + 朱红发带圆弧残影 -> 单膝滑步卸力。
 * 3. 四把兵器拥有完全独立的【待机架势 / 奔跑姿态 / 专属武术招式 + 双手IK握杆】：
 *    - 单手剑：左手剑指、右手斜提剑；迎风斜劈 -> 回身反撩 -> 360°旋身斩 -> 按鞘拔刀居合。
 *    - 拳铠：双拳铠格斗微弹抱架；左刺拳 -> 右崩拳 -> 上勾拳 -> 旋风高鞭腿 -> 双拳破山 & 冲天升龙拳。
 *    - 长枪(双手IK锁杆)：双手分握枪杆前后；滑杆中平直刺(锥形破空枪芒) -> 八方回环横扫 -> 挑云枪。
 *    - 重锤(双手IK锁柄)：双手扛巨锤沉肩架势；仰身千钧砸地(锤头砸入地面停顿) -> 大摆锤旋风抡 -> 跃起空翻重轰。
 * 4. 解析式连续月牙刀光/枪芒/锤风渲染：即使 3 帧极速出剑也能画出饱满平滑的圆弧剑气面。
 */
(function (global) {
  'use strict';

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) {
    const c1 = 1.35, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function lerpPose(A, B, t) {
    const out = {};
    for (const k in A) {
      if (typeof A[k] === 'number') {
        out[k] = lerp(A[k], B[k] !== undefined ? B[k] : A[k], t);
      } else {
        out[k] = t < 0.5 ? A[k] : (B[k] !== undefined ? B[k] : A[k]);
      }
    }
    return out;
  }

  // 2D 双骨骼反向动力学求解器 (用于后手精确握住长枪/重锤握柄！)
  function solveTwoBoneIK(sx, sy, tx, ty, L1, L2, bendDir) {
    const dx = tx - sx;
    const dy = ty - sy;
    const d = clamp(Math.hypot(dx, dy), 4, L1 + L2 - 0.5);
    const baseAng = Math.atan2(dy, dx);
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const angA = Math.acos(cosA);
    const shAng = baseAng + bendDir * angA;
    const ex = sx + Math.cos(shAng) * L1;
    const ey = sy + Math.sin(shAng) * L1;
    const elAng = Math.atan2(ty - ey, tx - ex);
    return { shAng, elAng };
  }

  // 四把兵器完全不同的专属待机架势
  const WEAPON_IDLES = {
    // 单手剑：右手斜垂剑于身前，左手掐剑指负于肩后
    sword: {
      hipX: 0, hipY: -68, torsoLean: 0.10, headTilt: 0.03, bodyRot: 0, spinScaleX: 1,
      fThigh: 1.04, fShin: 1.62, bThigh: 2.04, bShin: 2.22,
      fShoulder: 0.62, fElbow: 0.18, wpnAngle: 0.36, wpnSlide: 0,
      bShoulder: -2.25, bElbow: -1.15, twoHandGrip: 0, sheathed: 0
    },
    // 拳铠：格斗微蹲抱架，双拳铠护在胸颌前
    fist: {
      hipX: 2, hipY: -65, torsoLean: 0.18, headTilt: 0.06, bodyRot: 0, spinScaleX: 1,
      fThigh: 0.96, fShin: 1.64, bThigh: 2.08, bShin: 2.28,
      fShoulder: 0.78, fElbow: -0.78, wpnAngle: 0, wpnSlide: 0,
      bShoulder: 1.05, bElbow: -0.52, twoHandGrip: 0, sheathed: 1
    },
    // 长枪：宽马步双手持枪杆，枪尖斜指前方
    spear: {
      hipX: -2, hipY: -64, torsoLean: 0.14, headTilt: 0.02, bodyRot: 0, spinScaleX: 1,
      fThigh: 0.88, fShin: 1.58, bThigh: 2.14, bShin: 2.28,
      fShoulder: 0.55, fElbow: -0.18, wpnAngle: -0.22, wpnSlide: 0,
      bShoulder: 1.75, bElbow: 0.85, twoHandGrip: -38, sheathed: 1
    },
    // 重锤：沉腰双手握柄，巨锤扛在后肩上，蓄满千钧之力
    hammer: {
      hipX: -5, hipY: -63, torsoLean: -0.08, headTilt: 0.10, bodyRot: 0, spinScaleX: 1,
      fThigh: 0.95, fShin: 1.60, bThigh: 2.08, bShin: 2.25,
      fShoulder: -0.95, fElbow: -2.05, wpnAngle: -2.48, wpnSlide: 0,
      bShoulder: -0.65, bElbow: -1.75, twoHandGrip: -22, sheathed: 1
    }
  };

  // 四兵器专属招式关键帧库（每个招式独立定义起手蓄势 Windup 与发力极点 Strike + 刀光扇区）
  const MOVE_CHOREOGRAPHY = {
    // ================= 单手剑 =================
    sword_light_1: { // 迎风高举大斜劈 (-145° -> +52°)
      windup: {
        hipX: -7, hipY: -67, torsoLean: -0.18, headTilt: 0.08, bodyRot: 0, spinScaleX: 1,
        fThigh: 1.18, fShin: 1.66, bThigh: 1.98, bShin: 2.18,
        fShoulder: -1.65, fElbow: -2.35, wpnAngle: -2.45, wpnSlide: 0,
        bShoulder: 0.45, bElbow: -0.25, twoHandGrip: 0, sheathed: 0
      },
      strike: {
        hipX: 16, hipY: -58, torsoLean: 0.42, headTilt: -0.05, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.68, fShin: 1.50, bThigh: 2.34, bShin: 2.46,
        fShoulder: 0.35, fElbow: 0.48, wpnAngle: 0.88, wpnSlide: 0,
        bShoulder: 2.52, bElbow: 2.85, twoHandGrip: 0, sheathed: 0
      },
      arcType: 'slash', arcFrom: -2.35, arcTo: 0.88, arcRadius: 96, color: '#FFFFFF'
    },

    sword_light_2: { // 压身反手挑撩 (+145° -> -85°)
      windup: {
        hipX: -4, hipY: -56, torsoLean: 0.34, headTilt: 0.10, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.86, fShin: 1.58, bThigh: 2.18, bShin: 2.34,
        fShoulder: 1.95, fElbow: 2.45, wpnAngle: 2.55, wpnSlide: 0,
        bShoulder: 0.55, bElbow: -0.15, twoHandGrip: 0, sheathed: 0
      },
      strike: {
        hipX: 15, hipY: -70, torsoLean: -0.06, headTilt: -0.14, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.78, fShin: 1.54, bThigh: 2.25, bShin: 2.38,
        fShoulder: -0.78, fElbow: -1.12, wpnAngle: -1.42, wpnSlide: 0,
        bShoulder: 2.35, bElbow: 2.75, twoHandGrip: 0, sheathed: 0
      },
      arcType: 'slash', arcFrom: 2.45, arcTo: -1.42, arcRadius: 98, color: '#D8ECFF'
    },

    sword_light_3: { // 360° 飞燕旋身破风重斩 (躯干翻转 spinScaleX: 1 -> -1 -> 1 + 水平大剑环)
      isSpinSlash: true,
      windup: {
        hipX: -14, hipY: -55, torsoLean: -0.24, headTilt: 0.14, bodyRot: 0, spinScaleX: -0.85,
        fThigh: 1.22, fShin: 1.68, bThigh: 2.08, bShin: 2.26,
        fShoulder: -2.25, fElbow: -2.75, wpnAngle: -2.95, wpnSlide: 0,
        bShoulder: 0.35, bElbow: -0.35, twoHandGrip: 0, sheathed: 0
      },
      strike: {
        hipX: 26, hipY: -52, torsoLean: 0.55, headTilt: -0.12, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.56, fShin: 1.46, bThigh: 2.48, bShin: 2.58,
        fShoulder: 0.04, fElbow: 0.06, wpnAngle: 0.10, wpnSlide: 0,
        bShoulder: 2.68, bElbow: 2.95, twoHandGrip: 0, sheathed: 0
      },
      arcType: 'ring_slash', arcRadius: 122, color: '#F6C177'
    },

    sword_iaido: { // 按鞘拔刀居合斩（蓄力突进刺 / 一线斩 / 拳收剑出 / 处决）
      windup: {
        hipX: -12, hipY: -51, torsoLean: 0.44, headTilt: -0.06, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.78, fShin: 1.56, bThigh: 2.26, bShin: 2.42,
        fShoulder: 2.38, fElbow: 1.95, wpnAngle: 2.75, wpnSlide: 0,
        bShoulder: 2.15, bElbow: 1.75, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 28, hipY: -50, torsoLean: 0.58, headTilt: -0.16, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.52, fShin: 1.45, bThigh: 2.52, bShin: 2.62,
        fShoulder: -0.18, fElbow: -0.12, wpnAngle: -0.06, wpnSlide: 0,
        bShoulder: 2.72, bElbow: 2.95, twoHandGrip: 0, sheathed: 0
      },
      arcType: 'iaido_flash', arcRadius: 138, color: '#F6C177'
    },

    // ================= 拳铠（拳脚结合） =================
    fist_1: { // 快左刺拳
      windup: {
        hipX: -2, hipY: -64, torsoLean: 0.14, headTilt: 0.05, bodyRot: 0, spinScaleX: 1,
        fThigh: 1.02, fShin: 1.62, bThigh: 2.04, bShin: 2.22,
        fShoulder: 1.25, fElbow: -0.55, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 1.45, bElbow: -0.35, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 14, hipY: -61, torsoLean: 0.34, headTilt: -0.05, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.76, fShin: 1.52, bThigh: 2.28, bShin: 2.42,
        fShoulder: -0.04, fElbow: -0.02, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 1.35, bElbow: -0.55, twoHandGrip: 0, sheathed: 1
      },
      arcType: 'punch_cone', arcRadius: 68, color: '#E6EEF8'
    },

    fist_2: { // 拧腰后手重直拳
      windup: {
        hipX: -4, hipY: -63, torsoLean: 0.10, headTilt: 0.05, bodyRot: 0, spinScaleX: -0.7,
        fThigh: 1.05, fShin: 1.62, bThigh: 2.06, bShin: 2.24,
        fShoulder: 1.45, fElbow: -0.45, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 2.25, bElbow: 1.15, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 18, hipY: -58, torsoLean: 0.46, headTilt: -0.08, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.68, fShin: 1.50, bThigh: 2.36, bShin: 2.48,
        fShoulder: 1.65, fElbow: 0.55, wpnAngle: 0, wpnSlide: 0,
        bShoulder: -0.05, bElbow: -0.04, twoHandGrip: 0, sheathed: 1
      },
      arcType: 'punch_cone', arcRadius: 76, color: '#F6C177'
    },

    fist_3: { // 贴身弧线上勾拳
      windup: {
        hipX: 0, hipY: -54, torsoLean: 0.40, headTilt: 0.12, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.78, fShin: 1.54, bThigh: 2.18, bShin: 2.36,
        fShoulder: 1.55, fElbow: 0.85, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 1.25, bElbow: -0.45, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 14, hipY: -70, torsoLean: -0.08, headTilt: -0.18, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.76, fShin: 1.52, bThigh: 2.22, bShin: 2.36,
        fShoulder: -0.85, fElbow: -1.35, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 1.85, bElbow: 0.85, twoHandGrip: 0, sheathed: 1
      },
      arcType: 'slash', arcFrom: 1.35, arcTo: -1.35, arcRadius: 68, color: '#F6C177'
    },

    fist_4_kick: { // 武侠高抬旋风鞭腿！(拳脚交替，视觉顿生变化)
      windup: {
        hipX: -4, hipY: -66, torsoLean: -0.16, headTilt: 0.08, bodyRot: 0, spinScaleX: -0.8,
        fThigh: 1.55, fShin: 2.45, bThigh: 1.52, bShin: 1.62,
        fShoulder: 0.95, fElbow: -0.55, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 1.25, bElbow: -0.35, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 12, hipY: -66, torsoLean: -0.34, headTilt: 0.14, bodyRot: 0, spinScaleX: 1,
        fThigh: -0.28, fShin: -0.22, bThigh: 1.58, bShin: 1.64, // 前腿高踢直踹胸腹！
        fShoulder: 2.25, fElbow: 2.55, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 0.55, bElbow: -0.45, twoHandGrip: 0, sheathed: 1
      },
      arcType: 'slash', arcFrom: 1.35, arcTo: -0.35, arcRadius: 78, color: '#E6EEF8'
    },

    fist_5_heavy: { // 双拳合击破山崩拳
      windup: {
        hipX: -10, hipY: -54, torsoLean: 0.18, headTilt: 0.06, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.95, fShin: 1.60, bThigh: 2.15, bShin: 2.32,
        fShoulder: 2.15, fElbow: 0.95, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 2.05, bElbow: 0.85, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 24, hipY: -53, torsoLean: 0.54, headTilt: -0.10, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.56, fShin: 1.46, bThigh: 2.48, bShin: 2.58,
        fShoulder: -0.05, fElbow: -0.02, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 0.05, bElbow: 0.02, twoHandGrip: 0, sheathed: 1
      },
      arcType: 'shock_fist', arcRadius: 96, color: '#F6C177'
    },

    fist_uppercut: { // 冲天螺旋升龙拳
      windup: {
        hipX: -6, hipY: -49, torsoLean: 0.45, headTilt: 0.15, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.72, fShin: 1.52, bThigh: 2.24, bShin: 2.42,
        fShoulder: 1.75, fElbow: 1.10, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 1.95, bElbow: 1.25, twoHandGrip: 0, sheathed: 1
      },
      strike: {
        hipX: 10, hipY: -84, torsoLean: -0.22, headTilt: -0.28, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.35, fShin: 1.85, bThigh: 1.95, bShin: 2.35,
        fShoulder: -1.48, fElbow: -1.52, wpnAngle: 0, wpnSlide: 0,
        bShoulder: 2.25, bElbow: 2.65, twoHandGrip: 0, sheathed: 1
      },
      arcType: 'slash', arcFrom: 1.45, arcTo: -1.55, arcRadius: 88, color: '#F6C177'
    },

    // ================= 长枪（双手IK握杆） =================
    spear_thrust: { // 中平滑杆暴刺（枪身沿轴线向前滑射 34px + 锥形破空枪芒）
      windup: {
        hipX: -12, hipY: -60, torsoLean: 0.08, headTilt: 0.04, bodyRot: 0, spinScaleX: 1,
        fThigh: 1.08, fShin: 1.64, bThigh: 2.06, bShin: 2.22,
        fShoulder: 1.45, fElbow: 0.45, wpnAngle: -0.03, wpnSlide: -18,
        bShoulder: 2.15, bElbow: 1.25, twoHandGrip: -36, sheathed: 1
      },
      strike: {
        hipX: 24, hipY: -54, torsoLean: 0.48, headTilt: -0.10, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.56, fShin: 1.46, bThigh: 2.48, bShin: 2.58,
        fShoulder: 0.02, fElbow: 0.01, wpnAngle: 0.0, wpnSlide: 34,
        bShoulder: 1.25, bElbow: 0.35, twoHandGrip: -44, sheathed: 1
      },
      arcType: 'spear_cone', arcRadius: 155, color: '#9CCFD8'
    },

    spear_sweep: { // 八方盘龙大回环横扫（前后360度旋身舞枪）
      isSpinSlash: true,
      windup: {
        hipX: -8, hipY: -58, torsoLean: -0.18, headTilt: 0.08, bodyRot: 0, spinScaleX: -0.9,
        fThigh: 1.12, fShin: 1.64, bThigh: 2.06, bShin: 2.24,
        fShoulder: 2.55, fElbow: 2.35, wpnAngle: 2.95, wpnSlide: 6,
        bShoulder: 1.95, bElbow: 1.45, twoHandGrip: -36, sheathed: 1
      },
      strike: {
        hipX: 18, hipY: -56, torsoLean: 0.40, headTilt: -0.06, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.66, fShin: 1.48, bThigh: 2.36, bShin: 2.48,
        fShoulder: -0.05, fElbow: -0.04, wpnAngle: -0.06, wpnSlide: 18,
        bShoulder: 1.35, bElbow: 0.45, twoHandGrip: -38, sheathed: 1
      },
      arcType: 'ring_slash', arcRadius: 150, color: '#9CCFD8'
    },

    spear_upward: { // 回马挑云枪（枪尖擦地猛挑苍穹 +72° -> -82°）
      windup: {
        hipX: -6, hipY: -54, torsoLean: 0.38, headTilt: 0.14, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.82, fShin: 1.56, bThigh: 2.20, bShin: 2.36,
        fShoulder: 0.95, fElbow: 0.78, wpnAngle: 1.18, wpnSlide: 8,
        bShoulder: 1.85, bElbow: 1.15, twoHandGrip: -38, sheathed: 1
      },
      strike: {
        hipX: 18, hipY: -68, torsoLean: -0.16, headTilt: -0.22, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.72, fShin: 1.52, bThigh: 2.28, bShin: 2.42,
        fShoulder: -0.82, fElbow: -0.95, wpnAngle: -1.28, wpnSlide: 24,
        bShoulder: 0.65, bElbow: -0.35, twoHandGrip: -40, sheathed: 1
      },
      arcType: 'slash', arcFrom: 1.18, arcTo: -1.28, arcRadius: 148, color: '#9CCFD8'
    },

    // ================= 重锤（双手IK沉重发力） =================
    hammer_overhead: { // 千钧背负仰身 -> 轰砸入地（锤头重重砸进地板 +78°）
      windup: {
        hipX: -15, hipY: -63, torsoLean: -0.44, headTilt: -0.18, bodyRot: 0, spinScaleX: 1,
        fThigh: 1.32, fShin: 1.72, bThigh: 1.94, bShin: 2.15,
        fShoulder: -2.18, fElbow: -2.62, wpnAngle: -2.85, wpnSlide: 0,
        bShoulder: -1.85, bElbow: -2.35, twoHandGrip: -24, sheathed: 1
      },
      strike: {
        hipX: 22, hipY: -47, torsoLean: 0.72, headTilt: 0.24, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.54, fShin: 1.45, bThigh: 2.46, bShin: 2.60,
        fShoulder: 0.68, fElbow: 0.76, wpnAngle: 1.02, wpnSlide: 10,
        bShoulder: 0.85, bElbow: 0.95, twoHandGrip: -24, sheathed: 1
      },
      arcType: 'slash', arcFrom: -2.75, arcTo: 1.02, arcRadius: 120, color: '#EB6F92', heavySlam: true
    },

    hammer_whirl: { // 360° 飓风大摆锤（贴地拖起水平抡圆）
      isSpinSlash: true,
      windup: {
        hipX: -10, hipY: -54, torsoLean: 0.32, headTilt: 0.08, bodyRot: 0, spinScaleX: -0.95,
        fThigh: 0.92, fShin: 1.58, bThigh: 2.15, bShin: 2.32,
        fShoulder: 2.45, fElbow: 2.55, wpnAngle: 2.85, wpnSlide: 6,
        bShoulder: 1.95, bElbow: 1.65, twoHandGrip: -24, sheathed: 1
      },
      strike: {
        hipX: 20, hipY: -52, torsoLean: 0.48, headTilt: -0.06, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.62, fShin: 1.48, bThigh: 2.42, bShin: 2.54,
        fShoulder: 0.08, fElbow: 0.12, wpnAngle: 0.15, wpnSlide: 14,
        bShoulder: 0.45, bElbow: 0.25, twoHandGrip: -24, sheathed: 1
      },
      arcType: 'ring_slash', arcRadius: 132, color: '#EB6F92'
    },

    hammer_flip_slam: { // 蓄力/断剑开山：空中360°抱锤前空翻轰地！
      isFlipSlam: true,
      windup: {
        hipX: -8, hipY: -76, torsoLean: -0.25, headTilt: -0.10, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.45, fShin: 1.85, bThigh: 1.85, bShin: 2.45,
        fShoulder: -2.15, fElbow: -2.55, wpnAngle: -2.75, wpnSlide: 0,
        bShoulder: -1.85, bElbow: -2.25, twoHandGrip: -24, sheathed: 1
      },
      strike: {
        hipX: 24, hipY: -45, torsoLean: 0.76, headTilt: 0.26, bodyRot: Math.PI * 2, spinScaleX: 1,
        fThigh: 0.50, fShin: 1.44, bThigh: 2.50, bShin: 2.62,
        fShoulder: 0.72, fElbow: 0.80, wpnAngle: 1.05, wpnSlide: 12,
        bShoulder: 0.90, bElbow: 0.95, twoHandGrip: -24, sheathed: 1
      },
      arcType: 'slash', arcFrom: -2.85, arcTo: 1.05, arcRadius: 135, color: '#EB6F92', heavySlam: true
    },

    // ================= 空中招式 =================
    air_slash: {
      windup: {
        hipX: 0, hipY: -74, torsoLean: -0.12, headTilt: -0.05, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.38, fShin: 1.82, bThigh: 2.05, bShin: 2.48,
        fShoulder: -1.85, fElbow: -2.35, wpnAngle: -2.45, wpnSlide: 0,
        bShoulder: 2.15, bElbow: 2.55, twoHandGrip: 0, sheathed: 0
      },
      strike: {
        hipX: 10, hipY: -70, torsoLean: 0.36, headTilt: 0.08, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.48, fShin: 1.75, bThigh: 2.25, bShin: 2.55,
        fShoulder: 0.45, fElbow: 0.55, wpnAngle: 0.85, wpnSlide: 10,
        bShoulder: 2.55, bElbow: 2.85, twoHandGrip: 0, sheathed: 0
      },
      arcType: 'slash', arcFrom: -2.35, arcTo: 0.85, arcRadius: 104, color: '#FFFFFF'
    },

    air_plunge: {
      windup: {
        hipX: 0, hipY: -80, torsoLean: -0.20, headTilt: 0.16, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.30, fShin: 1.92, bThigh: 1.95, bShin: 2.50,
        fShoulder: -2.15, fElbow: -2.55, wpnAngle: -2.65, wpnSlide: 0,
        bShoulder: -1.85, bElbow: -2.25, twoHandGrip: -22, sheathed: 0
      },
      strike: {
        hipX: 10, hipY: -50, torsoLean: 0.68, headTilt: 0.24, bodyRot: 0, spinScaleX: 1,
        fThigh: 0.58, fShin: 1.48, bThigh: 2.42, bShin: 2.58,
        fShoulder: 0.92, fElbow: 1.05, wpnAngle: 1.32, wpnSlide: 12,
        bShoulder: 2.45, bElbow: 2.75, twoHandGrip: -22, sheathed: 0
      },
      arcType: 'slash', arcFrom: -2.45, arcTo: 1.32, arcRadius: 118, color: '#F6C177'
    }
  };

  // 弹簧物理发带链
  class RibbonChain {
    constructor(count, segLen, gravity, drag) {
      this.nodes = Array.from({ length: count }, (_, i) => ({ x: -i * segLen, y: 0, vx: 0, vy: 0 }));
      this.segLen = segLen;
      this.gravity = gravity;
      this.drag = drag;
      this.initialized = false;
    }

    update(rootX, rootY, facing, windX, windY) {
      if (!this.initialized) {
        for (let i = 0; i < this.nodes.length; i++) {
          this.nodes[i].x = rootX - facing * i * this.segLen;
          this.nodes[i].y = rootY + i * 2;
        }
        this.initialized = true;
      }
      this.nodes[0].x = rootX;
      this.nodes[0].y = rootY;
      for (let i = 1; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        const prev = this.nodes[i - 1];
        n.vx = (n.vx + windX) * this.drag;
        n.vy = (n.vy + this.gravity + windY) * this.drag;
        n.x += n.vx;
        n.y += n.vy;
        const dx = n.x - prev.x;
        const dy = n.y - prev.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const tx = prev.x + (dx / dist) * this.segLen;
        const ty = prev.y + (dy / dist) * this.segLen;
        n.vx += (tx - n.x) * 0.42;
        n.vy += (ty - n.y) * 0.42;
        n.x = tx;
        n.y = ty;
      }
    }
  }

  class HeroSkeletalRig {
    constructor() {
      this.useSkeletal = true;
      this.blendedPose = { ...WEAPON_IDLES.sword };
      this.hairChain = new RibbonChain(7, 12.0, 0.32, 0.78);
      this.ribbonA = new RibbonChain(9, 10.5, 0.42, 0.81);
      this.ribbonB = new RibbonChain(8, 9.5, 0.52, 0.79);
      this.activeArcs = []; // 解析式平滑月牙剑气/枪芒/锤风特效队列
      this.lastTriggeredMoveInstance = null;
      this.moveInstanceCounter = 0;
      this.lastMoveRef = null;
      this.lastWorldX = null;
      this.lastWorldY = null;
    }

    // 精确将每把兵器的每一个招式映射到独立武术动作
    _getMoveChoreo(move, wId) {
      if (!move) return MOVE_CHOREOGRAPHY.sword_light_1;
      const id = move.id || '';

      if (move.plungeSpeed) return MOVE_CHOREOGRAPHY.air_plunge;

      // 6组专属换兵连携映射
      if (id === 'link_sword_fist') return MOVE_CHOREOGRAPHY.fist_uppercut;
      if (id === 'link_fist_sword') return MOVE_CHOREOGRAPHY.sword_iaido;
      if (id === 'link_sword_spear') return MOVE_CHOREOGRAPHY.spear_thrust;
      if (id === 'link_spear_sword') return MOVE_CHOREOGRAPHY.sword_light_3;
      if (id === 'link_sword_hammer') return MOVE_CHOREOGRAPHY.hammer_flip_slam;
      if (id === 'link_hammer_sword') return MOVE_CHOREOGRAPHY.sword_light_3;

      if (wId === 'fist') {
        if (move.jumpUp) return MOVE_CHOREOGRAPHY.fist_uppercut;
        if (id === 'fist_1' || id === 'fist_air_1') return MOVE_CHOREOGRAPHY.fist_1;
        if (id === 'fist_2' || id === 'fist_air_2') return MOVE_CHOREOGRAPHY.fist_2;
        if (id === 'fist_3') return MOVE_CHOREOGRAPHY.fist_3;
        if (id === 'fist_4') return MOVE_CHOREOGRAPHY.fist_4_kick; // 第4段旋风高鞭腿！
        return MOVE_CHOREOGRAPHY.fist_5_heavy;
      }

      if (wId === 'spear') {
        if (id === 'spear_2') return MOVE_CHOREOGRAPHY.spear_sweep;
        if (id === 'spear_3') return MOVE_CHOREOGRAPHY.spear_upward;
        return MOVE_CHOREOGRAPHY.spear_thrust;
      }

      if (wId === 'hammer') {
        if (id === 'hammer_2') return MOVE_CHOREOGRAPHY.hammer_whirl;
        if (id.includes('charge')) return MOVE_CHOREOGRAPHY.hammer_flip_slam;
        return MOVE_CHOREOGRAPHY.hammer_overhead;
      }

      // 单手剑
      if (id.includes('air_1')) return MOVE_CHOREOGRAPHY.air_slash;
      if (id.includes('air_2')) return MOVE_CHOREOGRAPHY.sword_light_2;
      if (id.includes('charge')) return MOVE_CHOREOGRAPHY.sword_iaido;
      if (id.includes('light_2')) return MOVE_CHOREOGRAPHY.sword_light_2;
      if (id.includes('light_3')) return MOVE_CHOREOGRAPHY.sword_light_3;
      return MOVE_CHOREOGRAPHY.sword_light_1;
    }

    // 亚帧连续姿态求解器 (exactFrame = stateFrame + alpha)
    _evaluatePose(p, wId, exactTick, alpha) {
      const idle = WEAPON_IDLES[wId] || WEAPON_IDLES.sword;
      const ef = p.stateFrame + alpha;

      // 1. 360° 武侠旋身翻滚闪避（彻底解决原滑行僵硬感！）
      if (p.state === 'dodge') {
        const total = 18;
        const prog = clamp(ef / total, 0, 1);
        if (prog < 0.14) {
          // 蹬地急缩身
          const t = prog / 0.14;
          return lerpPose(idle, {
            hipX: 6, hipY: -48, torsoLean: 0.65, headTilt: 0.25, bodyRot: 0.35, spinScaleX: 1,
            fThigh: 0.45, fShin: 1.95, bThigh: 1.65, bShin: 2.65,
            fShoulder: 1.45, fElbow: 2.55, wpnAngle: 2.65, wpnSlide: 0,
            bShoulder: 1.65, bElbow: 2.65, twoHandGrip: idle.twoHandGrip, sheathed: 1
          }, t);
        } else if (prog < 0.76) {
          // 空中团身连续旋转 360°
          const rt = easeInOutCubic((prog - 0.14) / 0.62);
          const rot = 0.35 + rt * (Math.PI * 2 - 0.35);
          const hopY = -Math.sin(rt * Math.PI) * 18;
          return {
            hipX: 4, hipY: -52 + hopY, torsoLean: 0.75, headTilt: 0.38, bodyRot: rot, spinScaleX: 1,
            fThigh: 0.18, fShin: 2.25, bThigh: 0.42, bShin: 2.45,
            fShoulder: 1.25, fElbow: 2.65, wpnAngle: 2.85, wpnSlide: 0,
            bShoulder: 1.45, bElbow: 2.75, twoHandGrip: idle.twoHandGrip, sheathed: 1
          };
        } else {
          // 单膝压低滑步卸力回架势
          const lt = easeOutCubic((prog - 0.76) / 0.24);
          const landPose = {
            hipX: 12, hipY: -47, torsoLean: 0.46, headTilt: -0.14, bodyRot: 0, spinScaleX: 1,
            fThigh: 0.58, fShin: 1.48, bThigh: 2.38, bShin: 2.62,
            fShoulder: 2.35, fElbow: 2.65, wpnAngle: 2.75, wpnSlide: 0,
            bShoulder: 0.45, bElbow: -0.25, twoHandGrip: idle.twoHandGrip, sheathed: idle.sheathed
          };
          return lerpPose(landPose, idle, lt);
        }
      }

      // 2. 蓄力架势（按不同兵器摆出专属蓄力姿态：剑=按鞘居合，拳=扎马收双拳，枪=压低盘龙，锤=双手高举过顶）
      if (p.state === 'charge') {
        const tremble = p.chargeFrames >= 24 ? Math.sin(exactTick * 1.9) * 1.8 : 0;
        let coil = MOVE_CHOREOGRAPHY.sword_iaido.windup;
        if (wId === 'fist') coil = MOVE_CHOREOGRAPHY.fist_5_heavy.windup;
        else if (wId === 'spear') coil = MOVE_CHOREOGRAPHY.spear_thrust.windup;
        else if (wId === 'hammer') coil = MOVE_CHOREOGRAPHY.hammer_overhead.windup;
        return {
          ...coil,
          hipX: coil.hipX + tremble * 0.4,
          hipY: coil.hipY + Math.min(5, p.chargeFrames * 0.08)
        };
      }

      // 3. 处决特写动作
      if (p.state === 'execute') {
        const choreo = wId === 'hammer' ? MOVE_CHOREOGRAPHY.hammer_overhead
          : wId === 'spear' ? MOVE_CHOREOGRAPHY.spear_thrust
          : wId === 'fist' ? MOVE_CHOREOGRAPHY.fist_5_heavy
          : MOVE_CHOREOGRAPHY.sword_iaido;
        if (ef < 12) return lerpPose(idle, choreo.windup, easeOutCubic(ef / 12));
        const st = clamp((ef - 12) / 6, 0, 1);
        return lerpPose(choreo.windup, choreo.strike, easeOutBack(st));
      }

      // 4. 攻击招式（100%满幅度非线性爆发曲线，不经任何迟滞滤波！）
      if (p.state === 'attack' && p.currentMove) {
        const m = p.currentMove;
        const choreo = this._getMoveChoreo(m, wId);
        const sEnd = m.startup;
        const swingSpan = Math.max(4.5, m.active + 2.5); // 保证高速挥砍也有清晰丝滑的4.5~7帧圆弧过渡
        const strikeEnd = sEnd + swingSpan;
        const total = sEnd + m.active + m.recovery;

        if (ef < sEnd) {
          const t = easeOutCubic(clamp(ef / Math.max(1, sEnd), 0, 1));
          return lerpPose(this.blendedPose, choreo.windup, Math.max(0.45, t));
        } else if (ef < strikeEnd) {
          const rawT = clamp((ef - sEnd) / swingSpan, 0, 1);
          const t = choreo.isFlipSlam ? easeInOutCubic(rawT) : easeOutBack(rawT);
          const pose = lerpPose(choreo.windup, choreo.strike, t);
          if (choreo.isSpinSlash) {
            // 360° 旋身斩躯干水平翻转效果
            pose.spinScaleX = Math.cos(rawT * Math.PI * 2);
            if (Math.abs(pose.spinScaleX) < 0.22) pose.spinScaleX = pose.spinScaleX >= 0 ? 0.22 : -0.22;
          }
          return pose;
        } else {
          // 极点定格亮相 -> 柔和回架势（重锤砸地定格更久体现重量感！）
          const recT = clamp((ef - strikeEnd) / Math.max(1, total - strikeEnd), 0, 1);
          const holdRatio = choreo.heavySlam ? 0.45 : 0.25;
          const easeRec = easeInOutCubic(clamp((recT - holdRatio) / (1 - holdRatio), 0, 1));
          const pose = lerpPose({ ...choreo.strike, bodyRot: 0 }, idle, easeRec);
          pose.bodyRot = 0;
          return pose;
        }
      }

      // 5. 受击
      if (p.state === 'hurt') {
        return {
          ...idle,
          hipX: -8, torsoLean: -0.34, headTilt: -0.25,
          fShoulder: -0.45, fElbow: 0.35
        };
      }

      // 6. 腾空跳跃 / 下落（保留当前兵器的双手握持特征）
      if (!p.onGround || p.state === 'jump') {
        const up = p.vy >= 0;
        return {
          ...idle,
          hipX: up ? 2 : 0,
          hipY: up ? -75 : -71,
          torsoLean: up ? 0.20 : 0.28,
          headTilt: up ? -0.10 : 0.14,
          fThigh: up ? 0.34 : 0.72,
          fShin: up ? 1.88 : 1.56,
          bThigh: up ? 2.08 : 1.88,
          bShin: up ? 2.52 : 2.38,
          fShoulder: wId === 'hammer' ? -1.15 : wId === 'spear' ? 0.35 : (up ? -0.35 : -0.75),
          fElbow: wId === 'hammer' ? -2.10 : wId === 'spear' ? -0.25 : (up ? -1.05 : -1.30),
          wpnAngle: wId === 'hammer' ? -2.55 : wId === 'spear' ? -0.35 : (up ? -1.15 : -1.45)
        };
      }

      // 7. 四把兵器各自专属的奔跑姿态（亚帧丝滑步频）
      if (p.state === 'run') {
        const rate = wId === 'hammer' ? 0.28 : wId === 'fist' ? 0.38 : 0.34;
        const cyc = exactTick * rate;
        const s = Math.sin(cyc);
        const c = Math.cos(cyc);
        const bounce = -Math.abs(c) * (wId === 'hammer' ? 3.8 : 5.8);

        const fThigh = 1.48 + s * 0.76;
        const fShin = fThigh + Math.max(0, -c) * 0.88 + 0.20;
        const bThigh = 1.48 - s * 0.76;
        const bShin = bThigh + Math.max(0, c) * 0.88 + 0.20;

        if (wId === 'fist') {
          return {
            ...idle,
            hipX: 5, hipY: -63 + bounce, torsoLean: 0.36, headTilt: -0.10,
            fThigh, fShin, bThigh, bShin,
            fShoulder: 0.95 - s * 0.72, fElbow: -0.58 - s * 0.45,
            bShoulder: 0.95 + s * 0.72, bElbow: -0.58 + s * 0.45
          };
        }
        if (wId === 'spear') {
          // 双手贴腰横提长枪冲锋
          return {
            ...idle,
            hipX: 5, hipY: -62 + bounce, torsoLean: 0.38, headTilt: -0.12,
            fThigh, fShin, bThigh, bShin,
            fShoulder: 0.58 + s * 0.08, fElbow: -0.05, wpnAngle: -0.14 + s * 0.05,
            twoHandGrip: -38
          };
        }
        if (wId === 'hammer') {
          // 双手拖巨锤在身后沉重奔跑
          return {
            ...idle,
            hipX: 6, hipY: -60 + bounce, torsoLean: 0.46, headTilt: -0.14,
            fThigh, fShin, bThigh, bShin,
            fShoulder: 2.25 + s * 0.06, fElbow: 2.48, wpnAngle: 2.75 + s * 0.04,
            twoHandGrip: -24
          };
        }
        // 单手剑：反手斜拖佩剑疾奔，左手随步摆动
        return {
          ...idle,
          hipX: 5, hipY: -63 + bounce, torsoLean: 0.38, headTilt: -0.12,
          fThigh, fShin, bThigh, bShin,
          fShoulder: 2.38 + s * 0.12, fElbow: 2.62 + s * 0.10, wpnAngle: 2.74 + s * 0.07,
          bShoulder: 1.25 + s * 0.78, bElbow: 0.25 + s * 0.65
        };
      }

      // 8. 待机专属呼吸律动（拳铠为轻快格斗弹跳步，其余为沉稳呼吸）
      const breath = wId === 'fist'
        ? -Math.abs(Math.sin(exactTick * 0.14)) * 3.2
        : Math.sin(exactTick * 0.07) * 1.8;
      return {
        ...idle,
        hipY: idle.hipY + breath,
        wpnAngle: idle.wpnAngle + Math.sin(exactTick * 0.07) * 0.025
      };
    }

    // 触发解析式饱满月牙刀光 / 锥形破空枪芒 / 旋风剑环
    _checkAndSpawnWeaponArc(p, wId, sx, sy, facing) {
      if (p.state !== 'attack' || !p.currentMove) {
        this.lastMoveRef = null;
        return;
      }
      if (p.currentMove !== this.lastMoveRef || p.stateFrame <= 1) {
        if (p.stateFrame <= 2 && this.lastMoveRef !== p.currentMove) {
          this.lastMoveRef = p.currentMove;
          this.moveInstanceCounter++;
        }
      }
      const m = p.currentMove;
      if (p.stateFrame >= m.startup - 1 && this.lastTriggeredMoveInstance !== this.moveInstanceCounter) {
        this.lastTriggeredMoveInstance = this.moveInstanceCounter;
        const choreo = this._getMoveChoreo(m, wId);
        this.activeArcs.push({
          type: choreo.arcType || 'slash',
          from: choreo.arcFrom || -2.0,
          to: choreo.arcTo || 0.8,
          radius: choreo.arcRadius || 96,
          color: p.isPerfectLink ? '#F6C177' : (choreo.color || '#FFFFFF'),
          gold: !!(p.isPerfectLink || m.isFinisher),
          x: sx,
          y: sy - 66,
          facing,
          age: 0,
          maxAge: m.isFinisher ? 13 : 9
        });
      }
    }

    draw(ctx, world, sx, sy, facing, p, isGhost, weaponAssets, weaponMetaMap, alpha) {
      const subAlpha = alpha !== undefined ? alpha : 0;
      const exactTick = world.frameCount + subAlpha;
      const wId = world.activeWeaponId;

      const evaluated = this._evaluatePose(p, wId, exactTick, subAlpha);

      // 攻击与翻滚使用 100% 原始曲线幅度，绝不阻尼吞动作！仅在常态切换时平滑过渡
      if (!isGhost) {
        if (p.state === 'attack' || p.state === 'dodge' || p.state === 'execute') {
          this.blendedPose = { ...evaluated };
        } else {
          this.blendedPose = lerpPose(this.blendedPose, evaluated, 0.45);
        }
        this._checkAndSpawnWeaponArc(p, wId, sx, sy, facing);
      }
      const pose = isGhost ? evaluated : this.blendedPose;

      // 整体放大 14%（屏幕身高约 162px），线条和武器细节清晰饱满
      const SCALE = 1.14;
      const thighLen = 30, shinLen = 30, torsoLen = 41, upperArmLen = 22.5, foreArmLen = 21.5;

      const hipX = pose.hipX;
      const hipY = pose.hipY;
      const shX = hipX + Math.sin(pose.torsoLean) * torsoLen;
      const shY = hipY - Math.cos(pose.torsoLean) * torsoLen;
      const headX = shX + Math.sin(pose.torsoLean + pose.headTilt) * 16.5;
      const headY = shY - Math.cos(pose.torsoLean + pose.headTilt) * 16.5;

      // 计算前手腕位置与双手IK后手握杆位置
      const fElbowX = (shX + 2) + Math.cos(pose.fShoulder) * upperArmLen;
      const fElbowY = (shY + 3) + Math.sin(pose.fShoulder) * upperArmLen;
      const fHandX = fElbowX + Math.cos(pose.fElbow) * foreArmLen + Math.cos(pose.wpnAngle) * (pose.wpnSlide || 0) * 0.35;
      const fHandY = fElbowY + Math.sin(pose.fElbow) * foreArmLen + Math.sin(pose.wpnAngle) * (pose.wpnSlide || 0) * 0.35;

      let bShAng = pose.bShoulder;
      let bElAng = pose.bElbow;
      // 双手武器(长枪/重锤)：反向动力学IK将后手精确锁死在枪杆/锤柄后段！
      if (pose.twoHandGrip && pose.twoHandGrip !== 0) {
        const rearGripX = fHandX + Math.cos(pose.wpnAngle) * pose.twoHandGrip;
        const rearGripY = fHandY + Math.sin(pose.wpnAngle) * pose.twoHandGrip;
        const ik = solveTwoBoneIK(shX - 2, shY + 3, rearGripX, rearGripY, upperArmLen, foreArmLen, 1);
        bShAng = ik.shAng;
        bElAng = ik.elAng;
      }

      // 计算发结在屏幕世界中的真实旋转后坐标（支持360°翻滚时发带划出满月红环！）
      const pivotY = hipY - 16;
      const cosR = Math.cos(pose.bodyRot || 0);
      const sinR = Math.sin(pose.bodyRot || 0);
      const localKnotX = (headX - 10) * (pose.spinScaleX || 1);
      const localKnotY = (headY - 7) - pivotY;
      const rotKnotX = localKnotX * cosR - localKnotY * sinR;
      const rotKnotY = pivotY + (localKnotX * sinR + localKnotY * cosR);
      const knotWorldX = sx + facing * rotKnotX * SCALE;
      const knotWorldY = sy + rotKnotY * SCALE;

      if (!isGhost) {
        const dxW = this.lastWorldX !== null ? (sx - this.lastWorldX) : 0;
        const dyW = this.lastWorldY !== null ? (sy - this.lastWorldY) : 0;
        this.lastWorldX = sx;
        this.lastWorldY = sy;
        const breeze = Math.sin(exactTick * 0.12) * 0.45;
        const backPush = -facing * (2.3 + Math.abs(dxW) * 0.24) - dxW * 0.32;
        const upPush = -0.35 - dyW * 0.26 + breeze;
        this.hairChain.update(knotWorldX, knotWorldY, facing, backPush, upPush * 0.8);
        this.ribbonA.update(knotWorldX - facing * 2, knotWorldY + 3, facing, backPush * 1.05, upPush + 0.28);
        this.ribbonB.update(knotWorldX - facing * 2, knotWorldY + 5, facing, backPush * 0.92, upPush + 0.62);
      }

      ctx.save();
      if (!isGhost && p.flashFrames > 0) {
        ctx.filter = 'brightness(6)';
      }

      // 1. 翻滚气流残影环
      if (!isGhost && p.state === 'dodge' && pose.bodyRot > 0.2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(214, 69, 58, 0.38)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(sx, sy - 56, 44, pose.bodyRot - 2.2, pose.bodyRot);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(230, 238, 248, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy - 56, 34, pose.bodyRot - 1.8, pose.bodyRot + 0.3);
        ctx.stroke();
        ctx.restore();
      }

      // 2. 物理飘逸黑马尾与双朱红布带
      this._drawPhysicsHairAndRibbons(ctx, facing);

      // 3. 角色骨骼主体（支持翻滚360°旋转与旋身斩翻转）
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(facing * SCALE, SCALE);
      if (pose.bodyRot) {
        ctx.translate(hipX, pivotY);
        ctx.rotate(pose.bodyRot);
        ctx.translate(-hipX, -pivotY);
      }

      // 后侧手臂（当单手剑掐剑指时伸出双指剑诀）
      this._drawSculptedArm(ctx, shX - 2, shY + 3, bShAng, bElAng, upperArmLen, foreArmLen, wId, true, weaponAssets);

      // 腰间三道铜丝旧剑鞘（居合蓄力时剑入鞘并发出微光）
      if (!isGhost) {
        this._drawScabbard(ctx, hipX - 5, hipY + 2, pose.torsoLean, !!pose.sheathed && wId === 'sword', p.state === 'charge');
      }

      // 后腿与前腿
      this._drawSculptedLeg(ctx, hipX - 3, hipY + 3, pose.bThigh, pose.bShin, thighLen, shinLen, true);
      this._drawSculptedLeg(ctx, hipX + 3, hipY + 2, pose.fThigh, pose.fShin, thighLen, shinLen, false);

      // 躯干短衣（支持360旋身斩水平翻转感）
      ctx.save();
      ctx.translate(hipX, hipY);
      ctx.scale(pose.spinScaleX || 1, 1);
      ctx.translate(-hipX, -hipY);
      this._drawTunicTorso(ctx, hipX, hipY, pose.torsoLean, torsoLen, exactTick, p);
      ctx.restore();

      // 少年侠客精细侧颜头雕
      this._drawHead(ctx, headX, headY, pose.torsoLean + pose.headTilt);

      // 真实武器透明PNG渲染（长枪/重锤在前后手之间穿过，单手剑握于前手）
      if (!isGhost && wId !== 'fist' && !(pose.sheathed && wId === 'sword')) {
        const wpnDrawX = fHandX + Math.cos(pose.wpnAngle) * (pose.wpnSlide || 0) * 0.65;
        const wpnDrawY = fHandY + Math.sin(pose.wpnAngle) * (pose.wpnSlide || 0) * 0.65;
        this._drawHandheldWeapon(ctx, wId, wpnDrawX, wpnDrawY, pose.wpnAngle, weaponAssets, weaponMetaMap);
      }

      // 前侧主手
      this._drawSculptedArm(ctx, shX + 2, shY + 3, pose.fShoulder, pose.fElbow, upperArmLen, foreArmLen, wId, false, weaponAssets);

      ctx.restore();
      ctx.filter = 'none';

      // 4. 最上层绘制饱满解析式月牙刀光 / 破空枪芒 / 旋风剑环
      if (!isGhost) {
        this._drawWeaponArcs(ctx, sx, sy - 64 * SCALE);
      }

      ctx.restore();
    }

    _drawPhysicsHairAndRibbons(ctx, facing) {
      const drawSmoothChain = (pts, outerCol, innerCol, wStart, wEnd) => {
        if (pts.length < 3) return;
        for (let i = 0; i < pts.length - 1; i++) {
          const t = i / (pts.length - 1);
          const w = lerp(wStart, wEnd, t);
          ctx.lineCap = 'round';
          if (outerCol) {
            ctx.strokeStyle = outerCol;
            ctx.lineWidth = w + 2.0;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
            ctx.stroke();
          }
          ctx.strokeStyle = innerCol;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
          ctx.stroke();
        }
      };

      drawSmoothChain(this.ribbonB.nodes, '#181C2E', '#C93E34', 4.2, 2.6);
      drawSmoothChain(this.ribbonA.nodes, '#181C2E', '#D9463B', 4.8, 3.0);

      // 高拱S曲线黑马尾
      const hPts = this.hairChain.nodes.map((n, idx) => ({
        x: n.x,
        y: n.y + (idx === 1 ? -10 : idx === 2 ? -7 : 0)
      }));
      drawSmoothChain(hPts, null, '#1A1F32', 14.5, 2.2);
    }

    _drawHead(ctx, hx, hy, tilt) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(tilt * 0.6);

      ctx.fillStyle = '#C93E34';
      ctx.strokeStyle = '#161A2B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(-11.5, -7, 5.8, 4.2, -0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1D2236';
      ctx.fillRect(-5, 6, 9.5, 10);

      ctx.beginPath();
      ctx.arc(-1, -1, 13.8, 0, Math.PI * 2);
      ctx.fill();

      // 少年俊朗侧颜鼻梁与下巴
      ctx.beginPath();
      ctx.moveTo(10, -4.5);
      ctx.lineTo(14.8, 0.5);
      ctx.lineTo(11.8, 3.5);
      ctx.lineTo(11.6, 7.8);
      ctx.lineTo(4, 10.8);
      ctx.closePath();
      ctx.fill();

      // 飘逸前刘海与鬓角
      ctx.beginPath();
      ctx.moveTo(5, -13.5);
      ctx.quadraticCurveTo(17, -12, 18.5, -0.5);
      ctx.quadraticCurveTo(14, -6, 8.5, -7);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(4, -14.2);
      ctx.quadraticCurveTo(11, -19.5, 13.5, -15.5);
      ctx.quadraticCurveTo(9, -13, 5, -12);
      ctx.closePath();
      ctx.fill();

      // 锐利发光白眼
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(6.5, -1.8);
      ctx.lineTo(11.8, -0.6);
      ctx.lineTo(8.5, 2.2);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawTunicTorso(ctx, hipX, hipY, lean, torsoLen, exactTick, p) {
      ctx.save();
      ctx.translate(hipX, hipY);
      ctx.rotate(lean);
      const flare = (p.state === 'run' || p.state === 'dodge' || p.state === 'attack') ? 5.5 : 1.5;

      // 开衩短打下摆
      ctx.fillStyle = '#798AA8';
      ctx.strokeStyle = '#1A1F33';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-11, -4);
      ctx.lineTo(2, -4);
      ctx.lineTo(-2, 16.5);
      ctx.lineTo(-17.5 - flare, 13.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#899BB9';
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.lineTo(12, -4);
      ctx.lineTo(17.5 + flare * 0.7, 13.5);
      ctx.lineTo(2, 17.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 胸背立体倒梯形剪裁（肩宽腰窄武侠身段）
      ctx.fillStyle = '#899BB9';
      ctx.beginPath();
      ctx.moveTo(-13, -torsoLen);
      ctx.lineTo(13, -torsoLen + 1);
      ctx.lineTo(10.5, -3);
      ctx.lineTo(-10.5, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 深墨内衬与右衽交领襟边
      ctx.fillStyle = '#1D2236';
      ctx.beginPath();
      ctx.moveTo(-3.5, -torsoLen);
      ctx.lineTo(7.5, -torsoLen + 1);
      ctx.lineTo(3, -torsoLen + 13.5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#1A1F33';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-5.5, -torsoLen);
      ctx.lineTo(8, -14);
      ctx.moveTo(8.5, -torsoLen + 1);
      ctx.lineTo(-8, -6);
      ctx.moveTo(5.5, -torsoLen + 2);
      ctx.lineTo(-4, -6);
      ctx.stroke();

      // 宽腰封与动态双腰带
      ctx.fillStyle = '#1C2135';
      ctx.beginPath();
      ctx.roundRect(-11.5, -10.5, 23, 9.5, 2);
      ctx.fill();

      const sashWave = Math.sin(exactTick * 0.24) * 3 + flare;
      ctx.fillStyle = '#181C2E';
      ctx.beginPath();
      ctx.moveTo(1, -3); ctx.lineTo(6, -3);
      ctx.lineTo(2 - sashWave * 0.4, 21.5); ctx.lineTo(-4 - sashWave * 0.4, 19.5);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-3, -3); ctx.lineTo(2, -3);
      ctx.lineTo(-12.5 - sashWave, 15.5); ctx.lineTo(-16.5 - sashWave, 12.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawSculptedLeg(ctx, ox, oy, thighAng, shinAng, l1, l2, isBack) {
      const kx = ox + Math.cos(thighAng) * l1;
      const ky = oy + Math.sin(thighAng) * l1;
      const ax = kx + Math.cos(shinAng) * l2;
      const ay = ky + Math.sin(shinAng) * l2;

      ctx.save();
      const pantCol = isBack ? '#171B2C' : '#20263D';
      const px = -Math.sin(thighAng), py = Math.cos(thighAng);
      ctx.fillStyle = pantCol;
      ctx.strokeStyle = '#121624';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox + px * 8.2, oy + py * 8.2);
      ctx.quadraticCurveTo((ox + kx) * 0.5 + px * 13.5, (oy + ky) * 0.5 + py * 13.5, kx + px * 8.5, ky + py * 8.5);
      ctx.lineTo(kx - px * 7.5, ky - py * 7.5);
      ctx.quadraticCurveTo((ox + kx) * 0.5 - px * 11.5, (oy + ky) * 0.5 - py * 11.5, ox - px * 7.2, oy - py * 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 灰蓝肌肉弧线绑腿
      const sx = -Math.sin(shinAng), sy = Math.cos(shinAng);
      ctx.fillStyle = isBack ? '#6F809E' : '#8798B6';
      ctx.strokeStyle = '#1A1F33';
      ctx.beginPath();
      ctx.moveTo(kx + sx * 6.4, ky + sy * 6.4);
      ctx.quadraticCurveTo((kx + ax) * 0.45 + sx * 6.8, (ky + ay) * 0.45 + sy * 6.8, ax + sx * 4.2, ay + sy * 4.2);
      ctx.lineTo(ax - sx * 4.2, ay - sy * 4.2);
      ctx.quadraticCurveTo((kx + ax) * 0.45 - sx * 5.8, (ky + ay) * 0.45 - sy * 5.8, kx - sx * 6.4, ky - sy * 6.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#2A334F';
      ctx.lineWidth = 1.3;
      for (const f of [0.25, 0.5, 0.75]) {
        const mx = lerp(kx, ax, f), my = lerp(ky, ay, f), w = lerp(6.1, 4.3, f);
        ctx.beginPath();
        ctx.moveTo(mx - sx * w, my - sy * w);
        ctx.lineTo(mx + sx * w, my + sy * w);
        ctx.stroke();
      }

      // 武靴（随小腿角度自然贴合地面或高踢绷直脚背！）
      ctx.save();
      ctx.translate(ax, ay);
      const footRot = shinAng < 0.6 ? shinAng * 0.75 : 0; // 高鞭腿时自动绷直脚背！
      ctx.rotate(footRot);
      ctx.fillStyle = isBack ? '#161A2B' : '#1F253B';
      ctx.strokeStyle = '#111522';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-5.5, -2);
      ctx.lineTo(5.5, -2);
      ctx.quadraticCurveTo(15.5, 1, 16.5, 5.5);
      ctx.lineTo(-6, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#7E90AE';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-5.5, 5.5); ctx.lineTo(16, 5.5); ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawSculptedArm(ctx, sx, sy, shAng, elAng, l1, l2, wId, isBack, weaponAssets) {
      const ex = sx + Math.cos(shAng) * l1;
      const ey = sy + Math.sin(shAng) * l1;
      const hx = ex + Math.cos(elAng) * l2;
      const hy = ey + Math.sin(elAng) * l2;

      ctx.save();
      const armCol = isBack ? '#161A2B' : '#1E2338';

      // 有弧度的小臂肌群轮廓（取代僵硬直线段）
      const epX = -Math.sin(elAng), epY = Math.cos(elAng);
      ctx.fillStyle = armCol;
      ctx.beginPath();
      ctx.moveTo(ex + epX * 4.2, ey + epY * 4.2);
      ctx.quadraticCurveTo((ex + hx) * 0.4 + epX * 4.8, (ey + hy) * 0.4 + epY * 4.8, hx + epX * 3.2, hy + epY * 3.2);
      ctx.lineTo(hx - epX * 3.2, hy - epY * 3.2);
      ctx.quadraticCurveTo((ex + hx) * 0.4 - epX * 4.4, (ey + hy) * 0.4 - epY * 4.4, ex - epX * 4.2, ey - epY * 4.2);
      ctx.closePath();
      ctx.fill();

      // 宽松武侠短袖
      const slvX = lerp(sx, ex, 0.80), slvY = lerp(sy, ey, 0.80);
      const spX = -Math.sin(shAng), spY = Math.cos(shAng);
      ctx.fillStyle = isBack ? '#6E7F9C' : '#899BB9';
      ctx.strokeStyle = '#1A1F33';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx + spX * 6.2, sy + spY * 6.2);
      ctx.lineTo(slvX + spX * 8.8, slvY + spY * 8.8);
      ctx.lineTo(slvX - spX * 8.8, slvY - spY * 8.8);
      ctx.lineTo(sx - spX * 6.2, sy - spY * 6.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 手部：拳铠穿戴精致护手；单手剑副手伸出潇洒二指剑诀！
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(elAng);
      if (wId === 'fist') {
        ctx.fillStyle = isBack ? '#7888A4' : '#9EB0CC';
        ctx.strokeStyle = '#1A1F33';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.roundRect(-11, -6, 8.5, 12, 2.5); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(-3, -8, 14, 16, 4.5); ctx.fill(); ctx.stroke();
        // 指节高光刻线
        ctx.strokeStyle = '#C8D6EE';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(4, -5); ctx.lineTo(8, -5); ctx.stroke();
      } else if (wId === 'sword' && isBack) {
        // 左手剑指造型
        ctx.fillStyle = armCol;
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = armCol;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(2, -1); ctx.lineTo(10, -2.5); ctx.stroke();
      } else {
        ctx.fillStyle = armCol;
        ctx.beginPath();
        ctx.arc(1.2, 0, 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.restore();
    }

    _drawScabbard(ctx, x, y, lean, swordInside, glowing) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32 + lean * 0.35);
      ctx.fillStyle = '#1A1F33';
      ctx.strokeStyle = '#101321';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-44, -3.5, 56, 7);
      ctx.strokeRect(-44, -3.5, 56, 7);

      // 剑在鞘中时（如居合蓄力），露出剑格与剑柄！
      if (swordInside) {
        ctx.fillStyle = '#9AA7BE';
        ctx.fillRect(12, -6.5, 3.5, 13);
        ctx.fillStyle = '#7C6855';
        ctx.fillRect(15.5, -2.8, 15, 5.6);
        if (glowing) {
          ctx.fillStyle = '#FFE299';
          ctx.beginPath();
          ctx.arc(12, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 鞘口三道细铜丝（第三道歪斜）
      ctx.strokeStyle = '#D49B54';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(3, -3.5); ctx.lineTo(3, 3.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6.5, -3.5); ctx.lineTo(6.5, 3.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9.5, -3.5); ctx.lineTo(12, 3.5); ctx.stroke();
      ctx.restore();
    }

    _drawHandheldWeapon(ctx, wId, hx, hy, wpnAngle, weaponAssets, weaponMetaMap) {
      const wMeta = weaponMetaMap[wId];
      const wImg = weaponAssets[wId];
      ctx.save();
      ctx.translate(hx, hy);
      if (wMeta && wImg && wImg.complete && wImg.naturalWidth > 0) {
        ctx.rotate(wpnAngle - wMeta.baseAngle);
        const ws = wMeta.scale;
        ctx.drawImage(wImg, -wMeta.gripX * ws, -wMeta.gripY * ws, 400 * ws, 400 * ws);
      } else {
        // 矢量高精兜底（万一图片尚未解码完成也绝不出现空手挥空气！）
        ctx.rotate(wpnAngle);
        ctx.strokeStyle = '#DCE6F7';
        ctx.lineWidth = wId === 'hammer' ? 5 : 4;
        ctx.beginPath();
        ctx.moveTo(wId === 'spear' ? -45 : -12, 0);
        ctx.lineTo(wId === 'spear' ? 105 : 75, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 解析式饱满刀光/枪芒/拳风特效（彻底告别折线感）
    _drawWeaponArcs(ctx, centerX, centerY) {
      for (let i = this.activeArcs.length - 1; i >= 0; i--) {
        const a = this.activeArcs[i];
        const prog = a.age / a.maxAge;
        const alpha = (1 - prog) * 0.88;

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.scale(a.facing, 1);
        ctx.globalAlpha = alpha;

        if (a.type === 'slash') {
          // 饱满新月形弧面刀光（外弧锋利、内弧错位收尖）
          const curEnd = lerp(a.from, a.to, Math.min(1, prog * 2.4 + 0.35));
          const curStart = lerp(a.from, a.to, Math.max(0, prog * 1.15 - 0.15));
          const anti = curEnd < curStart;
          const R = a.radius;

          ctx.fillStyle = a.color;
          ctx.beginPath();
          ctx.arc(6, 4, R, curStart, curEnd, anti);
          ctx.arc(-10, 4, R * 0.72, curEnd, curStart, !anti);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = a.gold ? '#FFF0C2' : '#FFFFFF';
          ctx.lineWidth = a.gold ? 4.5 : 3.0;
          ctx.beginPath();
          ctx.arc(6, 4, R, curStart, curEnd, anti);
          ctx.stroke();
        } else if (a.type === 'ring_slash') {
          // 360° 旋身斩大剑气环
          const rx = a.radius * (0.85 + prog * 0.32);
          ctx.strokeStyle = a.color;
          ctx.lineWidth = (1 - prog) * 18 + 3;
          ctx.beginPath();
          ctx.ellipse(8, 6, rx, rx * 0.28, -0.08, 0, Math.PI * 2);
          ctx.stroke();
        } else if (a.type === 'iaido_flash') {
          // 拔刀居合一线寒芒
          const w = a.radius * 1.75;
          ctx.fillStyle = a.color;
          ctx.beginPath();
          ctx.moveTo(-55, 6);
          ctx.lineTo(w * 0.5, -7 * (1 - prog));
          ctx.lineTo(w, 2);
          ctx.lineTo(w * 0.5, 11 * (1 - prog));
          ctx.closePath();
          ctx.fill();
        } else if (a.type === 'spear_cone') {
          // 长枪突刺锐利破空枪芒锥 + 螺旋气环
          const len = a.radius * (0.75 + prog * 0.35);
          ctx.fillStyle = a.color;
          ctx.beginPath();
          ctx.moveTo(10, -13 * (1 - prog));
          ctx.lineTo(len, 2);
          ctx.lineTo(10, 17 * (1 - prog));
          ctx.lineTo(32, 2);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(48 + prog * 28, 2, 10, 22 * (1 - prog * 0.5), 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (a.type === 'punch_cone' || a.type === 'shock_fist') {
          // 拳铠破空冲击气浪弧
          const r = a.radius * (0.7 + prog * 0.45);
          ctx.strokeStyle = a.color;
          ctx.lineWidth = a.type === 'shock_fist' ? 12 * (1 - prog) : 7 * (1 - prog);
          ctx.beginPath();
          ctx.arc(16, 4, r, -0.68, 0.68);
          ctx.stroke();
        }

        ctx.restore();
        a.age += 0.85;
        if (a.age >= a.maxAge) this.activeArcs.splice(i, 1);
      }
    }
  }

  global.HeroSkeletalRig = HeroSkeletalRig;
})(window);
