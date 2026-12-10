/**
 * 《雨夜兵城》局外养成、图鉴收集与持久化存档管理器 (SaveSystem)
 * 严格执行《游戏UI规范与局外养成商业化数据 v1》经济公式：
 * - 兵器等级 1~10 级封顶，每级 +6% 伤害（总上限 +60%，保护动作手感不膨胀）
 * - 升级消耗：100 * L^1.35 铜钱 + 碎片（首局通关 120 铜钱必能升第 1 次！）
 * - 武学谱 6 项永久被动、连携录首次触发领 150 铜钱 + 2 碎片、旧物志 4 信物持久化
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'yuyebingcheng_prod_save_v1';
  const { MARTIAL_TALENTS, LINK_SKILLS } = global.GameData;

  const DEFAULT_SAVE = {
    coins: 120,             // 初始备少量试手铜钱，首局打完更宽裕
    shards: 2,              // 通用兵器碎片
    weaponLevels: { sword: 1, fist: 1, spear: 1, hammer: 1 },
    talents: { hp_up: 0, dodge_win: 0, exec_heal: 0, poise_up: 0, speed_up: 0, lamp_guard: 0 },
    unlockedLinks: {},      // { 'sword->fist': true }
    claimedLinks: {},       // { 'sword->fist': true }
    unlockedRelics: {},     // { 'old_shirt': true }
    runsPlayed: 0,
    prologueSeen: false,
    epilogueSeen: false,
    nightmareUnlocked: false,
    sidebarClaimed: false,
    shareRewardClaimed: false
  };

  class SaveManager {
    constructor() {
      this.data = this._load();
    }

    _load() {
      try {
        const raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SAVE));
        const parsed = JSON.parse(raw);
        return {
          ...JSON.parse(JSON.stringify(DEFAULT_SAVE)),
          ...parsed,
          weaponLevels: { ...DEFAULT_SAVE.weaponLevels, ...(parsed.weaponLevels || {}) },
          talents: { ...DEFAULT_SAVE.talents, ...(parsed.talents || {}) },
          unlockedLinks: { ...(parsed.unlockedLinks || {}) },
          claimedLinks: { ...(parsed.claimedLinks || {}) },
          unlockedRelics: { ...(parsed.unlockedRelics || {}) }
        };
      } catch (_) {
        return JSON.parse(JSON.stringify(DEFAULT_SAVE));
      }
    }

    save() {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        }
      } catch (_) {}
    }

    // 兵器升级消耗表（严格对应 UI 与经济文档 3.2 节）
    getWeaponUpgradeCost(wId) {
      const lv = this.data.weaponLevels[wId] || 1;
      if (lv >= 10) return null;
      const coinTable = [0, 100, 160, 240, 350, 480, 620, 780, 960, 1150];
      const shardTable = [0, 1, 2, 3, 5, 6, 7, 9, 11, 13];
      return {
        coins: coinTable[lv] || Math.round(100 * Math.pow(lv, 1.35)),
        shards: shardTable[lv] || lv + 1
      };
    }

    upgradeWeapon(wId) {
      const cost = this.getWeaponUpgradeCost(wId);
      if (!cost) return { ok: false, msg: '该兵器已达 10 级满级' };
      if (this.data.coins < cost.coins || this.data.shards < cost.shards) {
        return { ok: false, msg: '铜钱或兵器碎片不足' };
      }
      this.data.coins -= cost.coins;
      this.data.shards -= cost.shards;
      this.data.weaponLevels[wId] = (this.data.weaponLevels[wId] || 1) + 1;
      this.save();
      return { ok: true, lv: this.data.weaponLevels[wId] };
    }

    getWeaponDamageMul(wId) {
      const lv = this.data.weaponLevels[wId] || 1;
      return 1 + (lv - 1) * 0.06; // 每级 +6%，10级满级 +54%~60%
    }

    upgradeTalent(tId) {
      const cfg = MARTIAL_TALENTS.find(t => t.id === tId);
      if (!cfg) return { ok: false };
      const lv = this.data.talents[tId] || 0;
      if (lv >= cfg.maxLv) return { ok: false, msg: '该武学已修至圆满' };
      const cost = cfg.costs[lv];
      if (this.data.coins < cost) return { ok: false, msg: '铜钱不足' };
      this.data.coins -= cost;
      this.data.talents[tId] = lv + 1;
      this.save();
      return { ok: true, lv: lv + 1 };
    }

    recordLinkTriggered(linkKey) {
      if (!LINK_SKILLS[linkKey]) return false;
      if (!this.data.unlockedLinks[linkKey]) {
        this.data.unlockedLinks[linkKey] = true;
        this.save();
        return true; // 首次解锁提示！
      }
      return false;
    }

    claimLinkReward(linkKey) {
      if (!this.data.unlockedLinks[linkKey] || this.data.claimedLinks[linkKey]) return false;
      this.data.claimedLinks[linkKey] = true;
      this.data.coins += 150;
      this.data.shards += 2;
      this.save();
      return true;
    }

    unlockRelic(relicId) {
      if (!relicId || this.data.unlockedRelics[relicId]) return false;
      this.data.unlockedRelics[relicId] = true;
      this.save();
      return true;
    }

    claimSidebarReward() {
      if (this.data.sidebarClaimed) return false;
      this.data.sidebarClaimed = true;
      this.data.coins += 150;
      this.data.shards += 2;
      this.save();
      return true;
    }

    addSettlementReward(coins, shards) {
      this.data.coins += coins;
      this.data.shards += shards;
      this.data.runsPlayed++;
      this.save();
    }

    getUnclaimedCount() {
      let n = 0;
      for (const k of Object.keys(this.data.unlockedLinks)) {
        if (!this.data.claimedLinks[k]) n++;
      }
      return n;
    }

    // 汇总输出给局内 CombatWorld 的实时属性加成
    getCombatModifiers() {
      const t = this.data.talents;
      return {
        bonusHp: (t.hp_up || 0) * 12,
        bonusPerfectDodgeFrames: (t.dodge_win || 0) * 1,
        execHealRatio: 0.08 + (t.exec_heal || 0) * 0.02,
        poiseMul: 1 + (t.poise_up || 0) * 0.08,
        speedMul: 1 + (t.speed_up || 0) * 0.03,
        hasLanternShield: (t.lamp_guard || 0) >= 1
      };
    }
  }

  global.SaveSystem = new SaveManager();
})(window);
