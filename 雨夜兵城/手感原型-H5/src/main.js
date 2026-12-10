/**
 * 《雨夜兵城》正式版主控制器 v1.0
 * 串联 6 大核心界面（雨夜门灯主界面、兵器库13兵强化、武学谱、连携录、旧物志、极简志怪演出、结算抖音高光分享）
 * 与 FixedTicker 60帧+Alpha插值战斗循环
 */
(function () {
  'use strict';

  const { FEEL_CONFIG, ALL_13_WEAPONS, WEAPONS, LINK_SKILLS, MARTIAL_TALENTS, RELIC_LORE, STORY_SCRIPT } = window.GameData;
  const Save = window.SaveSystem;
  const canvas = document.getElementById('gameCanvas');
  const world = new window.CombatWorld();
  const renderer = new window.GameRenderer(canvas, world);

  // ==========================================
  // 0. 手感调参文件（Tune 面板）
  // 所有模块共享同一个 FEEL_CONFIG 对象，改它的字段即刻生效，无需重启。
  // 读不到文件就用代码里的默认值，游戏照常启动。
  // ==========================================
  const TUNING_MAP = {
    'player.runSpeed': 'runMaxSpeed',
    'player.jumpVelocity': 'jumpVelocity',
    'player.gravity': 'gravity',
    'player.dodgeDistance': 'dodgeDistance',
    'combat.hitstopMul': 'hitstopMul',
    'combat.shakeMul': 'shakeMul',
    'combat.lungeBonus': 'lungeBonus',
    'combat.inputBufferFrames': 'inputBufferFrames',
    'combat.perfectDodgeWindow': 'perfectDodgeWindow',
    'enemy.maxMeleeTokens': 'maxMeleeTokens'
  };

  window.__OHMYGAME_TUNING__ = {
    set(id, value) {
      const key = TUNING_MAP[id];
      if (key && typeof value === 'number' && Number.isFinite(value)) FEEL_CONFIG[key] = value;
    }
  };

  fetch('tuning.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((file) => {
      if (!file || !Array.isArray(file.values)) return;
      for (const item of file.values) window.__OHMYGAME_TUNING__.set(item.id, item.value);
    })
    .catch(() => {});

  // ==========================================
  // 1. 固定 60 帧步长模拟 + Alpha 渲染插值循环
  // ==========================================
  const STEP = 1 / 60;
  let accumulator = 0;
  let lastTime = performance.now();

  function frameLoop(now) {
    const rawDt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    const effScale = world.getEffectiveTimeScale();
    accumulator += rawDt * effScale;

    while (accumulator >= STEP) {
      accumulator -= STEP;
      world.tick();
    }

    const alpha = effScale > 0 ? accumulator / STEP : 1;
    renderer.render(alpha);
    syncBattleUi();

    requestAnimationFrame(frameLoop);
  }

  // ==========================================
  // 2. 界面切换与雨夜门灯主界面逻辑
  // ==========================================
  const homeOverlay = document.getElementById('homeOverlay');
  const touchControlsEl = document.getElementById('touch-controls');
  const btnInGameHome = document.getElementById('btnInGameHome');
  const btnGoHome = document.getElementById('btnGoHome');
  const btnModeChapter = document.getElementById('btnModeChapter');
  const btnModeSandbox = document.getElementById('btnModeSandbox');
  const debugPanel = document.getElementById('debugPanel');

  let selectedDifficulty = 'normal';

  function refreshHomeStats() {
    document.getElementById('lblCoins').textContent = Save.data.coins;
    document.getElementById('lblShards').textContent = Save.data.shards;
    document.getElementById('lblHubCoins').textContent = Save.data.coins;
    document.getElementById('lblHubShards').textContent = Save.data.shards;

    const unclaimed = Save.getUnclaimedCount();
    document.getElementById('badgeLinks').classList.toggle('hidden', unclaimed <= 0);

    const btnSide = document.getElementById('btnSidebarGift');
    if (Save.data.sidebarClaimed) {
      btnSide.textContent = '✓ 今日侧边栏复访礼已领';
      btnSide.disabled = true;
      btnSide.style.opacity = '0.55';
    }
  }

  function showHomeScreen() {
    world.enterHome();
    homeOverlay.classList.remove('hidden');
    touchControlsEl.classList.add('hidden');
    btnInGameHome.classList.add('hidden');
    btnGoHome.classList.add('active');
    btnModeChapter.classList.remove('active');
    btnModeSandbox.classList.remove('active');
    refreshHomeStats();
  }

  function launchChapterRun() {
    homeOverlay.classList.add('hidden');
    touchControlsEl.classList.remove('hidden');
    btnInGameHome.classList.remove('hidden');
    btnGoHome.classList.remove('active');
    btnModeChapter.classList.add('active');
    btnModeSandbox.classList.remove('active');

    const loanChecked = document.getElementById('chkLoanWeapon').checked;
    const subPool = ['fist', 'spear', 'hammer'];
    const bonusSub = loanChecked ? subPool[Math.floor(Math.random() * subPool.length)] : null;

    world.startMode('chapter', { difficulty: selectedDifficulty, bonusSubWeapon: bonusSub });

    // 极简志怪引子：仅在人生第 1 局首次出战时播放 1 次，复刷零弹窗直奔战斗！
    if (!Save.data.prologueSeen) {
      Save.data.prologueSeen = true;
      Save.save();
      playStorySequence(STORY_SCRIPT.prologue, null);
    }
  }

  function launchSandbox() {
    homeOverlay.classList.add('hidden');
    touchControlsEl.classList.remove('hidden');
    btnInGameHome.classList.remove('hidden');
    btnGoHome.classList.remove('active');
    btnModeChapter.classList.remove('active');
    btnModeSandbox.classList.add('active');
    debugPanel.classList.remove('hidden');
    fitStage();
    world.startMode('sandbox');
  }

  btnGoHome.addEventListener('click', showHomeScreen);
  btnInGameHome.addEventListener('click', showHomeScreen);
  btnModeChapter.addEventListener('click', launchChapterRun);
  btnModeSandbox.addEventListener('click', launchSandbox);
  document.getElementById('btnStartBattle').addEventListener('click', () => {
    window.SoundFX.init();
    launchChapterRun();
  });

  document.getElementById('btnDiffNormal').addEventListener('click', (e) => {
    selectedDifficulty = 'normal';
    e.target.classList.add('active');
    document.getElementById('btnDiffNightmare').classList.remove('active');
  });
  document.getElementById('btnDiffNightmare').addEventListener('click', (e) => {
    selectedDifficulty = 'nightmare';
    e.target.classList.add('active');
    document.getElementById('btnDiffNormal').classList.remove('active');
  });

  document.getElementById('btnSidebarGift').addEventListener('click', () => {
    if (Save.claimSidebarReward()) {
      refreshHomeStats();
    }
  });

  // ==========================================
  // 3. 局外四大系统抽屉（兵器库13兵 / 武学谱 / 连携录 / 旧物志）
  // ==========================================
  const modalHub = document.getElementById('modalHub');
  const hubTitle = document.getElementById('hubTitle');
  const hubBody = document.getElementById('hubBody');
  let currentHubTab = 'armory';

  document.querySelectorAll('[data-hub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentHubTab = btn.getAttribute('data-hub');
      renderHubModal();
      modalHub.classList.remove('hidden');
    });
  });

  document.getElementById('btnCloseHub').addEventListener('click', () => {
    modalHub.classList.add('hidden');
    refreshHomeStats();
  });

  function renderHubModal() {
    refreshHomeStats();
    hubBody.innerHTML = '';

    if (currentHubTab === 'armory') {
      hubTitle.textContent = '雨夜兵城 · 十三般兵器库';
      const grid = document.createElement('div');
      grid.className = 'armory-grid';
      ALL_13_WEAPONS.forEach((w) => {
        const cell = document.createElement('div');
        cell.className = 'wpn-cell' + (w.playable ? '' : ' locked');
        if (w.playable) {
          const lv = Save.data.weaponLevels[w.id] || 1;
          const bonusPct = (lv - 1) * 6;
          const cost = Save.getWeaponUpgradeCost(w.id);
          const btnHtml = cost
            ? `<button class="btn accent sm" data-up-wpn="${w.id}">强化 (${cost.coins}钱+${cost.shards}片)</button>`
            : `<span class="lv-tag">★ 已满级 (+54%)</span>`;
          cell.innerHTML = `
            <img src="${w.icon}" alt="${w.name}" />
            <h4>${w.name}</h4>
            <div class="lv-tag">Lv.${lv} (伤害 +${bonusPct}%)</div>
            <p>${w.lore}</p>
            ${btnHtml}
          `;
        } else {
          cell.innerHTML = `
            <img src="${w.icon}" alt="${w.name}" />
            <h4>${w.name} · 未现世</h4>
            <div class="lv-tag">第 ${w.unlockChap} 章解锁</div>
            <p>${w.lore}</p>
          `;
        }
        grid.appendChild(cell);
      });
      hubBody.appendChild(grid);

      hubBody.querySelectorAll('[data-up-wpn]').forEach((b) => {
        b.addEventListener('click', () => {
          const res = Save.upgradeWeapon(b.getAttribute('data-up-wpn'));
          if (res.ok) window.SoundFX.playCopperChime();
          renderHubModal();
        });
      });
    } else if (currentHubTab === 'talents') {
      hubTitle.textContent = '武学谱 · 护身永久修行';
      const list = document.createElement('div');
      list.className = 'list-grid';
      MARTIAL_TALENTS.forEach((t) => {
        const lv = Save.data.talents[t.id] || 0;
        const cost = lv < t.maxLv ? t.costs[lv] : null;
        const card = document.createElement('div');
        card.className = 'info-card';
        card.innerHTML = `
          <div>
            <h4>${t.name} <small>(Lv.${lv}/${t.maxLv})</small></h4>
            <p>${t.desc}</p>
          </div>
          ${cost !== null
            ? `<button class="btn accent" data-up-tal="${t.id}">修炼 (${cost}铜钱)</button>`
            : `<span style="color:#7ce38b;font-weight:bold;">已圆满</span>`}
        `;
        list.appendChild(card);
      });
      hubBody.appendChild(list);

      hubBody.querySelectorAll('[data-up-tal]').forEach((b) => {
        b.addEventListener('click', () => {
          const res = Save.upgradeTalent(b.getAttribute('data-up-tal'));
          if (res.ok) window.SoundFX.playCopperChime();
          renderHubModal();
        });
      });
    } else if (currentHubTab === 'links') {
      hubTitle.textContent = '连携录 · 实战点亮招式领赏';
      const list = document.createElement('div');
      list.className = 'list-grid';
      Object.values(LINK_SKILLS).forEach((lk) => {
        const unlocked = !!Save.data.unlockedLinks[lk.key];
        const claimed = !!Save.data.claimedLinks[lk.key];
        const card = document.createElement('div');
        card.className = 'info-card';
        let actHtml = `<small>实战打出该连携解锁</small>`;
        if (unlocked && !claimed) {
          actHtml = `<button class="btn ad-btn" data-claim-link="${lk.key}">领 150钱+2片</button>`;
        } else if (claimed) {
          actHtml = `<span style="color:#7ce38b;font-size:12px;">✓ 已领赏</span>`;
        }
        card.innerHTML = `
          <div>
            <h4>${lk.name} <small>[${lk.key.replace('sword', '剑').replace('fist', '拳').replace('spear', '枪').replace('hammer', '锤')}]</small></h4>
            <p>${lk.desc}</p>
          </div>
          ${actHtml}
        `;
        list.appendChild(card);
      });
      hubBody.appendChild(list);

      hubBody.querySelectorAll('[data-claim-link]').forEach((b) => {
        b.addEventListener('click', () => {
          if (Save.claimLinkReward(b.getAttribute('data-claim-link'))) {
            window.SoundFX.playCopperChime();
            renderHubModal();
          }
        });
      });
    } else if (currentHubTab === 'relics') {
      hubTitle.textContent = '旧物志 · 后林志怪信物与剧情回看';
      const replayRow = document.createElement('div');
      replayRow.style.marginBottom = '12px';
      replayRow.innerHTML = `
        <button id="btnReplayPrologue" class="btn sm">回看开场引子《门边留灯》</button>
        <button id="btnReplayEpilogue" class="btn sm" style="margin-left:8px;">回看终幕《歪掉的第三道铜丝》</button>
      `;
      hubBody.appendChild(replayRow);

      const list = document.createElement('div');
      list.className = 'list-grid';
      RELIC_LORE.forEach((r) => {
        const has = !!Save.data.unlockedRelics[r.id];
        const card = document.createElement('div');
        card.className = 'info-card';
        card.innerHTML = `
          <div>
            <h4>${has ? '✦ ' + r.name : '？？？ · 未拾得旧物'}</h4>
            <small>${r.source}</small>
            <p style="margin-top:6px;">${has ? r.story : '在后林深处击败妖影或挑战更高难度后拾回此物记忆……'}</p>
          </div>
        `;
        list.appendChild(card);
      });
      hubBody.appendChild(list);

      document.getElementById('btnReplayPrologue').addEventListener('click', () => {
        modalHub.classList.add('hidden');
        playStorySequence(STORY_SCRIPT.prologue, null);
      });
      document.getElementById('btnReplayEpilogue').addEventListener('click', () => {
        modalHub.classList.add('hidden');
        playStorySequence(STORY_SCRIPT.epilogue, null);
      });
    }
  }

  // ==========================================
  // 4. 极简志怪微演出播放器
  // ==========================================
  const modalStory = document.getElementById('modalStory');
  const storyTag = document.getElementById('storyTag');
  const storyText = document.getElementById('storyText');
  let activeStorySteps = [];
  let activeStoryIdx = 0;
  let onStoryDoneCallback = null;

  function playStorySequence(steps, onDone) {
    activeStorySteps = steps;
    activeStoryIdx = 0;
    onStoryDoneCallback = onDone;
    world.storyOverlayActive = true;
    modalStory.classList.remove('hidden');
    renderStoryStep();
  }

  function renderStoryStep() {
    const s = activeStorySteps[activeStoryIdx];
    storyTag.textContent = s.title || s.speaker || '雨夜志怪';
    storyText.textContent = s.line;
  }

  function finishStorySequence() {
    modalStory.classList.add('hidden');
    world.storyOverlayActive = false;
    if (onStoryDoneCallback) {
      const cb = onStoryDoneCallback;
      onStoryDoneCallback = null;
      cb();
    }
  }

  document.getElementById('btnStoryNext').addEventListener('click', () => {
    activeStoryIdx++;
    if (activeStoryIdx >= activeStorySteps.length) finishStorySequence();
    else renderStoryStep();
  });
  document.getElementById('btnStorySkip').addEventListener('click', finishStorySequence);

  // ==========================================
  // 5. 键盘与触屏输入控制
  // ==========================================
  const KEY_MAP = {
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyS: 'down', ArrowDown: 'down',
    KeyW: 'up', ArrowUp: 'up',
    KeyJ: 'attack',
    KeyK: 'jump', Space: 'jump',
    KeyL: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge',
    KeyU: 'switch', KeyE: 'switch',
    KeyI: 'parry'
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      debugPanel.classList.toggle('hidden');
      fitStage();
      return;
    }
    const action = KEY_MAP[e.code];
    if (!action || world.mode === 'home') return;
    e.preventDefault();
    touchControlsEl.classList.add('kb-dim');
    window.SoundFX.init();
    if (!e.repeat) world.input.press(action);
  });

  window.addEventListener('keyup', (e) => {
    const action = KEY_MAP[e.code];
    if (action) world.input.release(action);
  });

  // 鼠标右键 / 触屏长按：招架
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;
    e.preventDefault();
    window.SoundFX.init();
    world.input.press('parry');
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.button === 2) world.input.release('parry');
  });

  function bindTouchButton(id, key) {
    const btn = document.getElementById(id);
    const down = (ev) => {
      ev.preventDefault();
      touchControlsEl.classList.remove('kb-dim');
      window.SoundFX.init();
      world.input.press(key);
    };
    const up = (ev) => {
      ev.preventDefault();
      world.input.release(key);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  }
  bindTouchButton('tBtnAttack', 'attack');
  bindTouchButton('tBtnJump', 'jump');
  bindTouchButton('tBtnDodge', 'dodge');
  bindTouchButton('tBtnParry', 'parry');
  bindTouchButton('tBtnSwitch', 'switch');

  const stickZone = document.getElementById('stick-zone');
  const stickKnob = document.getElementById('stick-knob');
  let stickPointerId = null;

  stickZone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchControlsEl.classList.remove('kb-dim');
    window.SoundFX.init();
    stickPointerId = e.pointerId;
    stickZone.setPointerCapture(e.pointerId);
    updateStick(e);
  });
  stickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickPointerId) updateStick(e);
  });
  function resetStick(e) {
    if (e.pointerId !== stickPointerId) return;
    stickPointerId = null;
    stickKnob.style.transform = 'translate(0px, 0px)';
    world.input.release('left');
    world.input.release('right');
    world.input.release('up');
    world.input.release('down');
  }
  stickZone.addEventListener('pointerup', resetStick);
  stickZone.addEventListener('pointercancel', resetStick);

  function updateStick(e) {
    const rect = stickZone.getBoundingClientRect();
    const scaleX = rect.width / 124 || 1;
    const scaleY = rect.height / 124 || 1;
    const dx = Math.max(-36, Math.min(36, (e.clientX - (rect.left + rect.width / 2)) / scaleX));
    const dy = Math.max(-36, Math.min(36, (e.clientY - (rect.top + rect.height / 2)) / scaleY));
    stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    world.input.held.left = dx < -11;
    world.input.held.right = dx > 11;
    world.input.held.up = dy < -18;
    world.input.held.down = dy > 18;
  }

  // ==========================================
  // 5.5 舞台 1280x720 等比自适应缩放（解决手机横屏/矮视口 UI 裁切）
  // ==========================================
  const stageWrapEl = document.getElementById('stage-wrap');
  const stageEl = document.getElementById('stage');

  function fitStage() {
    if (!stageWrapEl || !stageEl) return;
    const cs = getComputedStyle(stageWrapEl);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const debugW = debugPanel && !debugPanel.classList.contains('hidden') ? debugPanel.offsetWidth + 10 : 0;
    const availW = Math.max(100, stageWrapEl.clientWidth - padX - debugW);
    const availH = Math.max(100, stageWrapEl.clientHeight - padY);
    const scale = Math.min(availW / 1280, availH / 720);
    stageEl.style.transform = `scale(${scale})`;
    stageEl.style.margin = `${-(720 * (1 - scale)) / 2}px ${-(1280 * (1 - scale)) / 2}px`;
  }

  window.addEventListener('resize', fitStage);
  window.addEventListener('orientationchange', () => setTimeout(fitStage, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);
  fitStage();

  // ==========================================
  // 6. 局内三选一、复活与抖音高光结算面板同步
  // ==========================================
  const modalDraft = document.getElementById('modalDraft');
  const draftTitle = document.getElementById('draftTitle');
  const draftCards = document.getElementById('draftCards');
  const btnAdRefresh = document.getElementById('btnAdRefresh');
  const modalDead = document.getElementById('modalDead');
  const modalVictory = document.getElementById('modalVictory');
  const tBtnSwitch = document.getElementById('tBtnSwitch');
  const imgBtnMainWeapon = document.getElementById('imgBtnMainWeapon');
  const imgBtnSubWeapon = document.getElementById('imgBtnSubWeapon');

  let renderedDraftRef = null;
  let renderedVictory = false;
  let lastMainWId = null;
  let lastSubWId = null;
  // 脏检查缓存：只有状态真的变了才碰 DOM，战斗常态帧 0 次 DOM 读写
  const uiMemo = {
    home: null, draftShown: null, deadShown: null, victoryShown: null,
    linkGlow: null, subOpacity: null
  };

  function syncBattleUi() {
    if (world.mode === 'home') {
      if (uiMemo.home !== true) {
        uiMemo.home = true;
        modalDraft.classList.add('hidden');
        modalDead.classList.add('hidden');
        modalVictory.classList.add('hidden');
        uiMemo.draftShown = uiMemo.deadShown = uiMemo.victoryShown = false;
      }
      return;
    }
    uiMemo.home = false;

    const p = world.player;
    const mId = world.activeWeaponId;
    const sId = world.secondaryWeaponId;
    if (mId !== lastMainWId && window.WEAPON_SPRITE_META[mId]) {
      imgBtnMainWeapon.src = window.WEAPON_SPRITE_META[mId].src;
      lastMainWId = mId;
    }
    if (sId !== lastSubWId) {
      const op = sId ? '1' : '0.35';
      if (uiMemo.subOpacity !== op) { tBtnSwitch.style.opacity = op; uiMemo.subOpacity = op; }
      if (sId && window.WEAPON_SPRITE_META[sId]) imgBtnSubWeapon.src = window.WEAPON_SPRITE_META[sId].src;
      lastSubWId = sId;
    }

    const linkReady = !!(p.weapons[1] && p.lastHitLandedTimer > 0 && p.linkCooldowns[1 - p.activeSlot] <= 0);
    if (uiMemo.linkGlow !== linkReady) {
      uiMemo.linkGlow = linkReady;
      tBtnSwitch.classList.toggle('link-glow', linkReady);
    }

    // 三选一
    if (world.draftState) {
      if (uiMemo.draftShown !== true) { modalDraft.classList.remove('hidden'); uiMemo.draftShown = true; }
      if (renderedDraftRef !== world.draftState.options) {
        renderedDraftRef = world.draftState.options;
        draftTitle.textContent = world.draftState.title;
        btnAdRefresh.style.display = world.draftState.type === 'perk' ? 'inline-block' : 'none';
        draftCards.innerHTML = '';
        world.draftState.options.forEach((opt) => {
          const card = document.createElement('div');
          card.className = 'draft-card';
          const iconHtml = window.WEAPON_SPRITE_META[opt.id]
            ? `<img class="card-wpn-icon" src="${window.WEAPON_SPRITE_META[opt.id].src}" alt="${opt.name}" />`
            : '';
          card.innerHTML = `${iconHtml}<div class="tag">${opt.tag || '核心强化'}</div><h4>${opt.name}</h4><p>${opt.desc}</p>`;
          card.addEventListener('click', () => {
            renderedDraftRef = null;
            world.selectDraftOption(opt);
          });
          draftCards.appendChild(card);
        });
      }
    } else {
      if (uiMemo.draftShown !== false) { modalDraft.classList.add('hidden'); uiMemo.draftShown = false; }
      renderedDraftRef = null;
    }

    const deadNow = !!world.deadState;
    if (uiMemo.deadShown !== deadNow) {
      uiMemo.deadShown = deadNow;
      modalDead.classList.toggle('hidden', !deadNow);
    }

    // 通关/保底结算（首通先播 20 秒歪铜丝温情终幕，复刷直接出结算页！）
    if (world.victoryState && !world.storyOverlayActive) {
      if (!world.settlementReward.isDefeat && !Save.data.epilogueSeen) {
        Save.data.epilogueSeen = true;
        Save.save();
        playStorySequence(STORY_SCRIPT.epilogue, () => {});
        return;
      }

      if (uiMemo.victoryShown !== true) { modalVictory.classList.remove('hidden'); uiMemo.victoryShown = true; }
      if (!renderedVictory) {
        renderedVictory = true;
        const rw = world.settlementReward;
        document.getElementById('settleHeading').textContent = rw.isDefeat
          ? '收剑返村 · 保底收益结算'
          : '第一章通关 · 歪掉的第三道铜丝';

        const sec = Math.round(world.runTimerFrames / 60);
        document.getElementById('victoryStats').innerHTML = `
          <div class="stat-cell"><span>本局耗时</span><b>${Math.floor(sec / 60)}分${sec % 60}秒</b></div>
          <div class="stat-cell"><span>最高连斩</span><b>${world.maxCombo} 连</b></div>
          <div class="stat-cell"><span>换兵连携</span><b>${world.linkTriggers} 次</b></div>
          <div class="stat-cell"><span>完美闪避</span><b>${world.perfectDodges} 次</b></div>
        `;

        // 伤害构成占比条
        const dMain = world.dmgStats.main;
        const dSub = world.dmgStats.sub;
        const dLink = world.dmgStats.link;
        const dTotal = Math.max(1, dMain + dSub + dLink);
        const pMain = Math.round((dMain / dTotal) * 100);
        const pSub = Math.round((dSub / dTotal) * 100);
        const pLink = Math.max(0, 100 - pMain - pSub);
        document.getElementById('dmgBreakdown').innerHTML = `
          <div class="dmg-row"><div class="dmg-row-head"><span>主手·单手剑</span><b>${pMain}%</b></div><div class="dmg-track"><div class="dmg-fill" style="width:${pMain}%"></div></div></div>
          <div class="dmg-row"><div class="dmg-row-head"><span>副手兵器</span><b>${pSub}%</b></div><div class="dmg-track"><div class="dmg-fill" style="width:${pSub}%;background:#9ccfd8"></div></div></div>
          <div class="dmg-row"><div class="dmg-row-head"><span>换兵连携技</span><b>${pLink}%</b></div><div class="dmg-track"><div class="dmg-fill" style="width:${pLink}%;background:#eb6f92"></div></div></div>
        `;

        document.getElementById('lblHighlightText').textContent = world.bestHighlight;
        document.getElementById('lblRewardPreview').textContent =
          `本局收获：铜钱 +${rw.coins} · 兵器碎片 +${rw.shards}` +
          (world.newRelicsThisRun.length ? ` · 新旧物【${world.newRelicsThisRun.join('、')}】` : '');
      }
    } else {
      if (uiMemo.victoryShown !== false) { modalVictory.classList.add('hidden'); uiMemo.victoryShown = false; }
      renderedVictory = false;
    }
  }

  btnAdRefresh.addEventListener('click', () => {
    world.refreshDraftByAd();
    renderedDraftRef = null;
  });
  document.getElementById('btnAdRevive').addEventListener('click', () => world.revivePlayer());
  document.getElementById('btnGiveUpSettle').addEventListener('click', () => world.giveUpToSettlement());

  document.getElementById('btnShareDouyin').addEventListener('click', (e) => {
    Save.data.coins += 100;
    Save.save();
    e.target.textContent = '✓ 已模拟发布抖音视频 (+100铜钱已到账)';
    e.target.disabled = true;
    window.SoundFX.playCopperChime();
  });

  function resetShareBtn() {
    const b = document.getElementById('btnShareDouyin');
    b.textContent = '一键发抖音挂载小游戏 · 领 100 铜钱';
    b.disabled = false;
  }

  document.getElementById('btnClaimSingle').addEventListener('click', () => {
    const rw = world.settlementReward;
    if (!rw.settled) {
      rw.settled = true;
      Save.addSettlementReward(rw.coins, rw.shards);
    }
    resetShareBtn();
    showHomeScreen();
  });

  document.getElementById('btnAdDouble').addEventListener('click', () => {
    const rw = world.settlementReward;
    if (!rw.settled) {
      rw.settled = true;
      Save.addSettlementReward(rw.coins * 2, rw.shards * 2);
      window.SoundFX.playCopperChime();
    }
    resetShareBtn();
    showHomeScreen();
  });

  // ==========================================
  // 7. 调试面板绑定
  // ==========================================
  document.getElementById('btnToggleDebug').addEventListener('click', () => { debugPanel.classList.toggle('hidden'); fitStage(); });
  document.getElementById('btnCloseDebug').addEventListener('click', () => { debugPanel.classList.add('hidden'); fitStage(); });
  document.getElementById('chkQuickAssist').addEventListener('change', e => { FEEL_CONFIG.assistCombo = e.target.checked; });
  document.getElementById('chkQuickHitbox').addEventListener('change', e => { FEEL_CONFIG.showHitboxes = e.target.checked; });
  document.getElementById('chkGodMode').addEventListener('change', e => { FEEL_CONFIG.godMode = e.target.checked; });
  document.getElementById('chkShowPerf').addEventListener('change', e => { FEEL_CONFIG.showPerf = e.target.checked; });

  document.querySelectorAll('[data-spawn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.getAttribute('data-spawn');
      const offset = (Math.random() > 0.3 ? 1 : -1) * (3.5 + Math.random() * 3.5);
      world.spawnEnemy(type, world.player.x + offset);
    });
  });
  document.getElementById('btnSpawnBoss').addEventListener('click', () => world.spawnBoss());
  document.getElementById('btnClearEnemies').addEventListener('click', () => { world.enemies = []; world.decoys = []; world.hazards = []; world.boss = null; });
  document.getElementById('selSubWeapon').addEventListener('change', e => world.setSecondaryWeapon(e.target.value));

  function bindRange(id, labelId, fmt, onChange) {
    const el = document.getElementById(id);
    const lb = document.getElementById(labelId);
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      lb.textContent = fmt(v);
      onChange(v);
    });
  }
  bindRange('rngHitstop', 'valHitstop', v => `${v.toFixed(1)}x`, v => { FEEL_CONFIG.hitstopMul = v; });
  bindRange('rngShake', 'valShake', v => `${v.toFixed(1)}x`, v => { FEEL_CONFIG.shakeMul = v; });
  bindRange('rngLunge', 'valLunge', v => `${v.toFixed(1)}x`, v => { FEEL_CONFIG.lungeBonus = v; });
  bindRange('rngTimeScale', 'valTimeScale', v => `${v.toFixed(2)}x`, v => { FEEL_CONFIG.timeScale = v; });

  document.getElementById('btnExportJson').addEventListener('click', () => {
    const payload = JSON.stringify({ FEEL_CONFIG, WEAPONS }, null, 2);
    if (navigator.clipboard) navigator.clipboard.writeText(payload);
    world.pushToast('已复制当前完整 JSON 配置到剪贴板！', '#7CE38B');
  });

  // 默认启动进入「雨夜门灯」主界面！
  showHomeScreen();
  requestAnimationFrame(frameLoop);

  // 仅测试用的确定性桥：正常玩法不依赖它
  globalThis.__OHMYGAME_PLAYTEST__ = {
    snapshot() {
      return {
        drawMs: renderer._drawMs !== undefined ? Math.round(renderer._drawMs * 100) / 100 : null,
        drawMsMax: renderer._drawMsMax !== undefined ? Math.round(renderer._drawMsMax * 100) / 100 : null,
        renderCount: renderer._renderCount | 0,
        mode: world.mode,
        roomIndex: world.roomIndex,
        elapsedFrames: world.runTimerFrames,
        hp: world.player.hp,
        enemies: world.enemies.length,
        combo: world.combo,
        x: Math.round(world.player.x * 100) / 100,
        state: world.player.state,
        stateFrame: world.player.stateFrame | 0,
        moveKey: world.player.currentMoveKey,
        moveName: world.player.currentMove ? world.player.currentMove.name : null,
        // 只读取渲染器实际挑中的原画帧，用来核对换皮是否切对图
        heroSprite: (() => {
          try {
            return renderer._selectPlanAHeroSprite(world.player, world.activeWeaponId).key;
          } catch (err) { return null; }
        })(),
        activeWeapon: world.activeWeaponId,
        activeSlot: world.player.activeSlot,
        weapons: world.player.weapons.slice(),
        vy: Math.round(world.player.vy * 100) / 100,
        onGround: world.player.onGround,
        landCushionFrames: world.player.landCushionFrames | 0,
        facing: world.player.facing,
        parryCd: world.player.parryCooldown,
        delayArmed: world.player.delayFinisherArmed,
        difficulty: world.difficulty,
        tuning: Object.fromEntries(Object.entries(TUNING_MAP).map(([id, key]) => [id, FEEL_CONFIG[key]])),
        enemyDetail: world.enemies.map(e => ({
          type: e.typeId, state: e.state, x: Math.round(e.x * 100) / 100,
          flanking: !!e.flanking, counterRush: !!e.counterRush, readHits: e.readHits | 0
        })),
        bossState: world.boss ? world.boss.state : null,
        bossMallet: world.boss ? { armor: world.boss.malletArmor, broken: world.boss.malletBroken, paralyze: world.boss.paralyzeFrames } : null
      };
    },
    // 同步跑 N 次绘制，返回真实平均耗时（绕过 rAF 节流）
    reset() { showHomeScreen(); },
    // 压测：满场敌人 + Boss + 残影，测最坏帧
    stress() {
      world.enemies = [];
      world.decoys = [];
      for (let i = 0; i < 15; i++) {
        const types = ['dagger_thief', 'iron_shield', 'straw_spear', 'fire_kite', 'chain_hound', 'crimson_swordsman'];
        world.spawnEnemy(types[i % types.length], 4 + i * 0.9);
      }
      world.spawnBoss();
      world.player.flashFrames = 3;
      for (const e of world.enemies) e.flashFrames = 2;
      return { enemies: world.enemies.length, boss: !!world.boss };
    },
    // 测量单帧绘制耗时（连续 k 帧，取真实平均）
    perf(k) {
      const n = k || 120;
      renderer._drawMs = undefined;
      renderer._drawMsMax = 0;
      const t0 = performance.now();
      for (let i = 0; i < n; i++) renderer.render(0);
      const total = performance.now() - t0;
      return {
        avgMs: Math.round((total / n) * 100) / 100,
        peakMs: Math.round(renderer._drawMsMax * 100) / 100,
        frames: n,
        enemies: world.enemies.length,
        boss: !!world.boss
      };
    },
    step(ms) {
      const n = Math.floor(ms / (1000 / 60));
      for (let i = 0; i < n; i++) { world.tick(); renderer.render(0); }
      return n;
    }
  };
})();
