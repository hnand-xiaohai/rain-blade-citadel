/**
 * 《雨夜兵城》程序化分层音效合成器 (WebAudio Layered SFX)
 * 实现技术方案 v2 第 13/15/17 节要求：
 * 1. 命中音拆成「低频肉感层 + 高频金属脆响层」+ ±5%随机音高
 * 2. 连击五声音阶逐级上行（宫商角徵羽）
 * 3. 同帧最多播 4 个音效上限保护，蓄力/受击动态压低背景雨夜氛围音
 */
(function (global) {
  'use strict';

  const PENTATONIC = [1.0, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.bgmGain = null;
      this.noiseBuf = null;
      this.enabled = true;
      this.frameSoundCount = 0;
      this.comboStep = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._initShortNoiseBuffer();
      this._startRainAmbience();
    }

    _initShortNoiseBuffer() {
      if (!this.ctx) return;
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }

    triggerHaptic(pattern) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(pattern);
        }
        if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
          const pads = navigator.getGamepads();
          const dur = Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : (pattern || 12);
          const strong = dur >= 22 ? 0.55 : 0.22;
          for (const pad of pads) {
            if (pad && pad.vibrationActuator && pad.vibrationActuator.playEffect) {
              pad.vibrationActuator.playEffect('dual-rumble', {
                duration: Math.min(80, dur),
                strongMagnitude: strong,
                weakMagnitude: strong * 0.7
              });
              break;
            }
          }
        }
      } catch (_) {}
    }

    resetFrameBudget() {
      this.frameSoundCount = 0;
    }

    _canPlay() {
      if (!this.enabled) return false;
      this.init();
      if (!this.ctx || this.frameSoundCount >= 4) return false;
      this.frameSoundCount++;
      return true;
    }

    // 雨夜低频风声环境底噪（用于测试蓄力留白与受击闷半拍）
    _startRainAmbience() {
      if (!this.ctx) return;
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 650;
      filter.Q.value = 0.7;

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.06;

      noise.connect(filter);
      filter.connect(this.bgmGain);
      this.bgmGain.connect(this.ctx.destination);
      noise.start();
    }

    duckAmbience(ratio, recoverSec) {
      if (!this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(0.06 * ratio, now, 0.02);
      this.bgmGain.gain.setTargetAtTime(0.06, now + 0.08, recoverSec || 0.25);
    }

    // 兵器差异化空挥音：剑锐风 / 拳闷风 / 枪尖啸 / 锤重呼啸
    playWhiff(weaponId) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const jitter = 0.94 + Math.random() * 0.12;

      const profiles = {
        sword:  { type: 'triangle', f0: 460, f1: 155, dur: 0.075, vol: 0.07, noiseFreq: 1600, noiseVol: 0.05 },
        fist:   { type: 'sine',     f0: 230, f1: 88,  dur: 0.055, vol: 0.08, noiseFreq: 680,  noiseVol: 0.04 },
        spear:  { type: 'sawtooth', f0: 660, f1: 250, dur: 0.068, vol: 0.05, noiseFreq: 2300, noiseVol: 0.06 },
        hammer: { type: 'triangle', f0: 145, f1: 48,  dur: 0.145, vol: 0.14, noiseFreq: 380,  noiseVol: 0.09 }
      };
      const cfg = profiles[weaponId] || profiles.sword;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = cfg.type;
      osc.frequency.setValueAtTime(cfg.f0 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(cfg.f1 * jitter, now + cfg.dur);
      gain.gain.setValueAtTime(cfg.vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur + 0.005);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + cfg.dur + 0.01);

      if (this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(cfg.noiseFreq * jitter, now);
        flt.Q.value = weaponId === 'spear' ? 2.2 : 1.1;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(cfg.noiseVol, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
        src.connect(flt).connect(ng).connect(this.ctx.destination);
        src.start(now);
        src.stop(now + cfg.dur + 0.01);
      }
    }

    // 专属弹反金铁交鸣（非谐波双高频金属共鸣 + 低频震击 + 压低雨声）
    playParryClang() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const jitter = 0.97 + Math.random() * 0.06;

      [1480, 2310, 3190].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.92 * jitter, now + 0.22);
        gain.gain.setValueAtTime(i === 0 ? 0.18 : 0.11 / i, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
      });

      const sub = this.ctx.createOscillator();
      const subG = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(165, now);
      sub.frequency.exponentialRampToValueAtTime(46, now + 0.14);
      subG.gain.setValueAtTime(0.28, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      sub.connect(subG).connect(this.ctx.destination);
      sub.start(now);
      sub.stop(now + 0.16);

      this.duckAmbience(0.2, 0.38);
      this.triggerHaptic([18, 22, 26]);
    }

    // 敌招进入完美闪避/弹反窗口的拔刀高频提示钉子
    playTelegraphGlint() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1880, now);
      osc.frequency.exponentialRampToValueAtTime(2640, now + 0.05);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    // 湿石板轻脚步 / 落地闷声
    playFootstep(isLand) {
      if (!this._canPlay() || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = isLand ? 420 : 580;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isLand ? 0.075 : 0.032, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isLand ? 0.07 : 0.035));
      src.connect(flt).connect(g).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + (isLand ? 0.075 : 0.04));
    }

    // 核心分层命中音：低频肉感 + 高频脆响 + 连击五声音阶
    playHit(kind, comboCount) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const jitter = 0.95 + Math.random() * 0.1;
      const scaleMul = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.floor((comboCount || 0) / 3))];

      // 1. 低频肉感层 (Body Thud)
      const lowOsc = this.ctx.createOscillator();
      const lowGain = this.ctx.createGain();
      lowOsc.type = 'sine';
      const baseLow = kind === 'finisher' ? 150 : kind === 'slam' ? 130 : 175;
      const durLow = kind === 'finisher' ? 0.22 : kind === 'slam' ? 0.16 : 0.09;
      lowOsc.frequency.setValueAtTime(baseLow * jitter, now);
      lowOsc.frequency.exponentialRampToValueAtTime(42, now + durLow);
      lowGain.gain.setValueAtTime(kind === 'finisher' ? 0.36 : 0.24, now);
      lowGain.gain.exponentialRampToValueAtTime(0.001, now + durLow);
      lowOsc.connect(lowGain).connect(this.ctx.destination);
      lowOsc.start(now);
      lowOsc.stop(now + durLow + 0.01);

      // 2. 高频脆响层 (Crisp Blade / Bone Snap + 五声音阶上行)
      const hiOsc = this.ctx.createOscillator();
      const hiGain = this.ctx.createGain();
      hiOsc.type = kind === 'punch_light' ? 'square' : 'sawtooth';
      const baseHi = kind === 'punch_light' ? 520 : kind === 'slam' ? 420 : 780;
      const durHi = kind === 'finisher' ? 0.18 : 0.075;
      hiOsc.frequency.setValueAtTime(baseHi * scaleMul * jitter, now);
      hiOsc.frequency.exponentialRampToValueAtTime(240 * scaleMul, now + durHi);
      hiGain.gain.setValueAtTime(kind === 'finisher' ? 0.16 : 0.09, now);
      hiGain.gain.exponentialRampToValueAtTime(0.001, now + durHi);
      hiOsc.connect(hiGain).connect(this.ctx.destination);
      hiOsc.start(now);
      hiOsc.stop(now + durHi + 0.01);

      if (kind === 'finisher') {
        this.duckAmbience(0.2, 0.35);
        this.triggerHaptic(18);
      } else if (kind === 'slam' || kind === 'slash_heavy') {
        this.triggerHaptic(12);
      } else {
        this.triggerHaptic(7);
      }
    }

    playShieldClang() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.setValueAtTime(190, now + 0.03);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    playPerfectDodge() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      [880, 1320].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.03);
        gain.gain.setValueAtTime(0.16, now + idx * 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now + idx * 0.03);
        osc.stop(now + 0.3);
      });
      this.duckAmbience(0.25, 0.4);
      this.triggerHaptic([14, 20, 18]);
    }

    playCopperChime() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(1760, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  global.SoundFX = new SoundEngine();
})(window);
