/**
 * @file 5-Role Contextual Voice, Headpat Rotation, Night-Hour Attenuation & Scheduler (CommonJS).
 * Adapted to CommonJS (.cjs) from AEmbers/gemineko-hive (commit 119ed751,
 * src/cdp/host-voice-runtime.mjs:9-1306) under the MIT License (Copyright (c) 2026 AEmbers).
 * Note: Uses `.textContent` exclusively (never innerText) and keeps `playbackRate === 1.0` on all voice tracks.
 */

const {
  VOICE_LINES_72,
  VOICE_KEYWORD_RULES,
  VOICE_FESTIVAL_DATES,
  STARTUP_RELAY_VOICES,
} = require('./voice-catalog-data.cjs');

const GLOBAL_PASSIVE_COOLDOWN_MS = 90_000;
const KEYWORD_GROUP_COOLDOWN_MS = 600_000;
const HYDRATE_INTERVAL_MS = 7_200_000;
const LONG_THINKING_MS = 60_000;
const VOICE_AUDIO_IDS = Object.freeze(Object.keys(VOICE_LINES_72));

function isLateNightHour(nowDate = new Date()) {
  const h = nowDate instanceof Date ? nowDate.getHours() : new Date(nowDate).getHours();
  return h >= 23 || h < 5;
}

function matchKeywordRule(text = '', rules = []) {
  const s = String(text || '').trim();
  if (!s) return null;
  const low = s.toLowerCase();
  for (const rule of rules) {
    if (!rule || !Array.isArray(rule.patterns)) continue;
    if (rule.patterns.some((pat) => pat && low.includes(String(pat).toLowerCase()))) {
      return rule;
    }
  }
  return null;
}

function resolveTimeFestivalVoiceId(nowDate = new Date(), birthdayMmDd = '', festivalDates = {}) {
  const yyyy = String(nowDate.getFullYear());
  const mm = String(nowDate.getMonth() + 1).padStart(2, '0');
  const dd = String(nowDate.getDate()).padStart(2, '0');
  const mmdd = `${mm}-${dd}`;
  if (birthdayMmDd && birthdayMmDd === mmdd) return 'fest-birthday';
  const lunarMap = festivalDates?.lunarByYear?.[yyyy] || {};
  if (lunarMap[mmdd]) return lunarMap[mmdd];
  const solarMap = festivalDates?.solar || {};
  if (solarMap[mmdd]) return solarMap[mmdd];
  const day = nowDate.getDay();
  const hour = nowDate.getHours();
  const minute = nowDate.getMinutes();
  if (day === 5 && (hour > 17 || (hour === 17 && minute >= 30))) return 'time-friday';
  if (day === 1 && hour >= 8 && hour < 12) return 'time-monday';
  return '';
}

function resolveVoicePackMode(cfg = {}) {
  const pack = cfg?.activeWidgetPacks?.['voice-pack'];
  const rawId = String(pack?.id || cfg?.widgetSlots?.['voice-pack'] || '').trim().toLowerCase();
  let renderer = 'full-cast';
  if (rawId === 'native') {
    renderer = 'native';
  } else if (pack && typeof pack.renderer === 'string' && pack.renderer) {
    renderer = pack.renderer;
  } else if (rawId === 'official-vp-interactive-only') {
    renderer = 'interactive-only';
  } else if (rawId === 'official-vp-subtitle-only') {
    renderer = 'subtitle-only';
  }
  const rawUrl = typeof pack?.options?.audioBaseUrl === 'string' ? pack.options.audioBaseUrl.trim() : '';
  const audioBaseUrl = /^https:\/\/[^@\s]{3,212}$/i.test(rawUrl) ? rawUrl.replace(/\/+$/, '') : '';
  const rawScale = Number(pack?.options?.volumeScale);
  const volumeScale = Number.isFinite(rawScale) ? Math.max(0.1, Math.min(1.5, rawScale)) : 1;
  return { renderer, audioBaseUrl, volumeScale };
}

function createVoiceScheduler({
  linesMap = {},
  nowFn = () => Date.now(),
  isSwarmVisibleFn = () => false,
} = {}) {
  let lastPassiveAt = -Infinity;
  const keywordLastAt = new Map();

  function evaluate({
    cfg = {},
    triggerKind = 'event',
    role = 'neon',
    voiceId = '',
    groupKey = '',
    isEnglish = false,
    bypassCooldown = false,
    nowMs = nowFn(),
    nowDate = new Date(nowMs),
  } = {}) {
    if (cfg?.enabled === false || cfg?.focusMode === true) {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'focus-or-disabled' };
    }
    const vp = resolveVoicePackMode(cfg);
    if (vp.renderer === 'native') {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'voice-pack-native' };
    }
    if (triggerKind === 'swarm' && !isSwarmVisibleFn()) {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'swarm-hidden' };
    }

    const isPassive = triggerKind === 'event' || triggerKind === 'time' || triggerKind === 'swarm';
    if (vp.renderer === 'interactive-only' && isPassive) {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'voice-pack-interactive-only' };
    }
    if (isPassive && !bypassCooldown && nowMs - lastPassiveAt < GLOBAL_PASSIVE_COOLDOWN_MS) {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'global-cooldown' };
    }

    if (triggerKind === 'keyword' && groupKey) {
      const prevKwAt = keywordLastAt.get(groupKey) ?? -Infinity;
      if (!bypassCooldown && nowMs - prevKwAt < KEYWORD_GROUP_COOLDOWN_MS) {
        return { allow: false, playAudio: false, showSubtitle: false, reason: 'keyword-cooldown' };
      }
    }

    const entry = linesMap[voiceId];
    if (!entry) {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'missing-line' };
    }
    const safeRole = entry.roles?.[role] ? role : 'neon';
    const lineObj = entry.roles?.[safeRole] || entry.roles?.neon;
    if (!lineObj) {
      return { allow: false, playAudio: false, showSubtitle: false, reason: 'missing-role-line' };
    }

    if (isPassive && !bypassCooldown) lastPassiveAt = nowMs;
    if (triggerKind === 'keyword' && groupKey && !bypassCooldown) keywordLastAt.set(groupKey, nowMs);

    const voiceCfg = cfg.voice || {};
    const masterSoundOn = cfg.easterEggs?.soundEnabled !== false && voiceCfg.enabled !== false;
    let categoryOn = true;
    if (triggerKind === 'easterEgg') categoryOn = voiceCfg.easterEggs !== false;
    else if (triggerKind === 'event') categoryOn = voiceCfg.events !== false;
    else if (triggerKind === 'time' || triggerKind === 'achievement') categoryOn = voiceCfg.timeAndAchievements !== false;
    else if (triggerKind === 'swarm') categoryOn = voiceCfg.swarm !== false;
    else if (triggerKind === 'startup') categoryOn = voiceCfg.startup !== false;

    const rawVol = Number.isFinite(Number(voiceCfg.volume)) ? Math.max(0, Math.min(1, Number(voiceCfg.volume))) : 0.85;
    const nightFactor = isLateNightHour(nowDate) ? 0.45 : 1;
    const effectiveVolume = Number(Math.max(0, Math.min(1, rawVol * nightFactor * vp.volumeScale)).toFixed(2));
    const playAudio = vp.renderer === 'subtitle-only' ? false : Boolean(masterSoundOn && categoryOn && effectiveVolume > 0);
    const subtitle = isEnglish ? (lineObj.en || lineObj.zh) : lineObj.zh;
    const audioPath = vp.audioBaseUrl
      ? `${vp.audioBaseUrl}/${safeRole}/${encodeURIComponent(voiceId)}.mp3`
      : `/hive-audio/voices/${safeRole}/${encodeURIComponent(voiceId)}.mp3`;

    return {
      allow: true,
      playAudio,
      showSubtitle: true,
      volume: effectiveVolume,
      role: safeRole,
      voiceId,
      subtitle,
      audioPath,
      reason: playAudio ? 'ok' : (vp.renderer === 'subtitle-only' ? 'voice-pack-subtitle-only' : 'muted-subtitle-only'),
    };
  }

  function reset() {
    lastPassiveAt = -Infinity;
    keywordLastAt.clear();
  }

  return { evaluate, reset };
}

const HEADPAT_LINES = Object.freeze({
  neon: [
    { zh: '喵呜~ 呼噜噜……', en: 'Mew~ purrrr...' },
    { zh: '嗯喵~ 好舒服喵~', en: 'Mmm-meow~ that feels so cozy~' },
    { zh: '喵~ 再摸一下嘛~', en: 'Meow~ one more headpat please~' },
  ],
  hydrogen: [
    { zh: '喵哇~ 好舒服呀！', en: 'Myaa~ that feels amazing!' },
    { zh: '呼噜噜~ 元气满格喵！', en: 'Purrrr~ energy bar 100% full, meow!' },
    { zh: '呜喵~ 耳朵都要揉软啦！', en: 'Nyaa~ my ears are melting!' },
  ],
  carbon: [
    { zh: '唔喵……哼，就摸一下。', en: 'Mrr-nya... hmph, just one pat.' },
    { zh: '呼噜……别、别太得意了喵。', en: "Purr... d-don't get carried away, meow." },
    { zh: '喵呜……仅限三秒钟。', en: 'Mew... three seconds max.' },
  ],
  claude: [
    { zh: '……别把蝴蝶结弄歪了。', en: "...Don't mess up my ribbon." },
    { zh: '嗯……真拿你没办法。', en: "Mm... I really can't with you." },
    { zh: '好啦，就允许摸一下。', en: 'Alright, just one gentle pat.' },
  ],
  gpt: [
    { zh: '咳，龙角可别乱揉~', en: 'Ahem, easy on the dragon horns~' },
    { zh: '唔嗯……勉强准你摸一下~', en: "Mmm... I'll allow one pat~" },
    { zh: '哼，看你这么诚恳，准了~', en: "Hmph, since you're so earnest, granted~" },
  ],
});

function pickHeadpatVariant(role = 'neon', lastByRole = null, rng = Math.random) {
  const safeRole = HEADPAT_LINES[role] ? role : 'neon';
  const count = HEADPAT_LINES[safeRole].length;
  const prev = lastByRole && typeof lastByRole === 'object' ? Number(lastByRole[safeRole] || 0) : 0;
  const candidates = [];
  for (let i = 1; i <= count; i += 1) {
    if (i !== prev) candidates.push(i);
  }
  const pool = candidates.length > 0 ? candidates : [1];
  const r = typeof rng === 'function' ? rng() : Math.random();
  const safeR = Number.isFinite(r) ? Math.max(0, Math.min(0.999999, r)) : 0;
  const picked = pool[Math.floor(safeR * pool.length)] || 1;
  if (lastByRole && typeof lastByRole === 'object') {
    lastByRole[safeRole] = picked;
  }
  return picked;
}

function resolveHeadpatPlayback(cfg = {}, opts = {}) {
  const safeRole = HEADPAT_LINES[opts.role] ? opts.role : 'neon';
  const list = HEADPAT_LINES[safeRole];
  const rawVariant = Number(opts.variant);
  const variant = Number.isFinite(rawVariant) && rawVariant >= 1 && rawVariant <= list.length ? Math.round(rawVariant) : 1;
  const lineObj = list[variant - 1] || list[0];
  const subtitle = opts.isEnglish ? (lineObj.en || lineObj.zh) : lineObj.zh;
  const audioPath = `/hive-audio/headpat/${safeRole}-${variant}.mp3`;

  if (cfg?.enabled === false || cfg?.focusMode === true) {
    return { allow: false, shouldPlayAudio: false, volume: 0, role: safeRole, variant, subtitle, audioPath, reason: 'focus-or-disabled' };
  }
  if (opts.isSpinosaurusActive) {
    return { allow: false, shouldPlayAudio: false, volume: 0, role: safeRole, variant, subtitle, audioPath, reason: 'spinosaurus-active' };
  }
  if (opts.isParadeBurst) {
    return { allow: false, shouldPlayAudio: false, volume: 0, role: safeRole, variant, subtitle, audioPath, reason: 'parade-burst' };
  }

  const vp = resolveVoicePackMode(cfg);
  if (vp.renderer === 'native') {
    return { allow: true, shouldPlayAudio: false, volume: 0, role: safeRole, variant, subtitle, audioPath, reason: 'voice-pack-native' };
  }

  const voiceCfg = cfg?.voice || {};
  const masterSoundOn = cfg?.easterEggs?.soundEnabled !== false && voiceCfg.enabled !== false;
  const rawVol = Number.isFinite(Number(voiceCfg.volume)) ? Math.max(0, Math.min(1, Number(voiceCfg.volume))) : 0.85;
  const nightFactor = isLateNightHour(opts.nowDate || new Date()) ? 0.45 : 1;
  const volume = Number(Math.max(0, Math.min(1, rawVol * nightFactor * vp.volumeScale)).toFixed(2));
  const shouldPlayAudio = vp.renderer === 'subtitle-only' ? false : Boolean(masterSoundOn && volume > 0);
  const reason = shouldPlayAudio
    ? 'ok'
    : (vp.renderer === 'subtitle-only' ? 'voice-pack-subtitle-only' : 'muted-subtitle-only');

  return { allow: true, shouldPlayAudio, volume, role: safeRole, variant, subtitle, audioPath, reason };
}

function makeAllRoleLine(zh, en) {
  return {
    roles: {
      neon: { zh, en },
      hydrogen: { zh, en },
      carbon: { zh, en },
      claude: { zh, en },
      gpt: { zh, en },
    },
  };
}

function pickVoiceVariant(prefix, count = 3, lastVariantByPrefix = null, rng = Math.random) {
  const safeCount = Math.max(1, Math.round(Number(count) || 3));
  const prev = lastVariantByPrefix && typeof lastVariantByPrefix === 'object' ? Number(lastVariantByPrefix[prefix] || 0) : 0;
  const candidates = [];
  for (let i = 1; i <= safeCount; i += 1) {
    if (i !== prev) candidates.push(i);
  }
  const pool = candidates.length > 0 ? candidates : [1];
  const r = typeof rng === 'function' ? rng() : Math.random();
  const safeR = Number.isFinite(r) ? Math.max(0, Math.min(0.999999, r)) : 0;
  const picked = pool[Math.floor(safeR * pool.length)] || 1;
  if (lastVariantByPrefix && typeof lastVariantByPrefix === 'object') {
    lastVariantByPrefix[prefix] = picked;
  }
  return `${prefix}-${picked}`;
}

const DEFAULT_VOICE_CATALOG = Object.freeze({
  lines: VOICE_LINES_72,
  keywordRules: VOICE_KEYWORD_RULES,
  festivalDates: VOICE_FESTIVAL_DATES,
});

function buildHostVoiceRuntimeSnippet() {
  return `  function createAgyVoiceRuntime(ctx, audioHelpers) {
    const GLOBAL_PASSIVE_COOLDOWN_MS = ${GLOBAL_PASSIVE_COOLDOWN_MS};
    const KEYWORD_GROUP_COOLDOWN_MS = ${KEYWORD_GROUP_COOLDOWN_MS};
    const HYDRATE_INTERVAL_MS = ${HYDRATE_INTERVAL_MS};
    const LONG_THINKING_MS = ${LONG_THINKING_MS};
    const isLateNightHour = ${isLateNightHour.toString()};
    const matchKeywordRule = ${matchKeywordRule.toString()};
    const resolveTimeFestivalVoiceId = ${resolveTimeFestivalVoiceId.toString()};
    const resolveVoicePackMode = ${resolveVoicePackMode.toString()};
    const HEADPAT_LINES = ${JSON.stringify(HEADPAT_LINES)};
    const pickHeadpatVariant = ${pickHeadpatVariant.toString()};
    const pickVoiceVariant = ${pickVoiceVariant.toString()};
    const resolveHeadpatPlayback = ${resolveHeadpatPlayback.toString()};
    const DEFAULT_CATALOG = ${JSON.stringify(DEFAULT_VOICE_CATALOG)};

    const mediaOrigin = String(ctx?.mediaOrigin || '');
    const mediaToken = String(ctx?.mediaToken || '');
    let cfg = ctx?.config && typeof ctx.config === 'object' ? ctx.config : {};
    audioHelpers?.syncConfig?.(cfg);

    let stopped = false;
    let activeRole = String(cfg.voice?.lastRole || 'neon');
    let lastPassiveAt = -Infinity;
    let speechToken = 0;
    let currentAudio = null;
    let currentPoolHandle = null;
    let currentDuckToken = null;
    let currentUntrack = null;
    let finishTimer = null;
    let lastHydrateAt = 0;
    let thinkingStartedAt = 0;
    let longThinkFiredForTurn = false;
    let lastDailyTimeTag = '';
    const lastHeadpatVariantByRole = {};
    const lastVoiceVariantByPrefix = {};
    const keywordCooldowns = new Map();

    function tokenUrl(relPath) {
      if (!mediaOrigin) return '';
      const clean = String(relPath || '').replace(/^\\/+/, '');
      const sep = clean.indexOf('?') >= 0 ? '&' : '?';
      return mediaOrigin + '/' + clean + (mediaToken ? sep + 'token=' + encodeURIComponent(mediaToken) : '');
    }

    function releaseAudioResources() {
      if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
      if (typeof currentUntrack === 'function') {
        try { currentUntrack(); } catch {}
        currentUntrack = null;
      }
      if (currentPoolHandle) {
        try { audioHelpers?.pool?.release?.(currentPoolHandle); } catch {}
        currentPoolHandle = null;
      }
      if (currentDuckToken) {
        try { audioHelpers?.endVoiceDuck?.(currentDuckToken); } catch {}
        currentDuckToken = null;
      }
    }

    function stopCurrentAudio() {
      speechToken += 1;
      if (currentAudio) {
        try { currentAudio.pause(); currentAudio.currentTime = 0; } catch {}
        currentAudio = null;
      }
      releaseAudioResources();
    }

    function playUrlWithPool({ audioUrl, voiceKey, volume, role, subtitle, relPath = '' }) {
      if (subtitle && typeof ctx?.showBubble === 'function') {
        try { ctx.showBubble(subtitle, 3800, { role }); } catch {}
      }
      if (!audioUrl || !audioHelpers?.isTrackEnabled?.('voice') || document.hidden || volume <= 0) {
        return;
      }
      const myToken = ++speechToken;
      const poolHandle = { kind: 'voice', key: voiceKey, token: myToken };
      if (!audioHelpers.pool.acquire(voiceKey, poolHandle)) return;

      stopCurrentAudio();
      speechToken = myToken;
      currentPoolHandle = poolHandle;
      currentDuckToken = audioHelpers.beginVoiceDuck('voice-' + myToken);
      const clampedVol = Math.max(0, Math.min(1, Number(volume) || 0.75));
      let triedCdp = false;
      let handledFailure = false;

      const onDone = () => {
        if (myToken !== speechToken) return;
        currentAudio = null;
        releaseAudioResources();
      };

      const startAudioSrc = (srcUrl) => {
        try {
          if (currentUntrack) { try { currentUntrack(); } catch {} currentUntrack = null; }
          const audio = new Audio(srcUrl);
          audio.playbackRate = 1;
          audio.volume = clampedVol;
          currentUntrack = audioHelpers.registerVoiceAudio(audio);
          currentAudio = audio;
          let failedThisAudio = false;
          const handleFailure = () => {
            if (myToken !== speechToken || failedThisAudio) return;
            failedThisAudio = true;
            if (!triedCdp && relPath && typeof ctx?.requestAudioAsset === 'function') {
              triedCdp = true;
              clearTimeout(finishTimer);
              ctx.requestAudioAsset(relPath, (blobUrl) => {
                if (myToken !== speechToken || stopped) return;
                if (blobUrl && blobUrl !== srcUrl) {
                  startAudioSrc(blobUrl);
                  return;
                }
                onDone();
                if (!handledFailure) {
                  handledFailure = true;
                  ctx?.playAudioFallback?.(relPath, clampedVol);
                }
              });
              return;
            }
            onDone();
            if (!handledFailure && relPath) {
              handledFailure = true;
              ctx?.playAudioFallback?.(relPath, clampedVol);
            }
          };
          audio.addEventListener('ended', onDone, { once: true });
          audio.addEventListener('pause', onDone, { once: true });
          audio.addEventListener('error', handleFailure, { once: true });
          clearTimeout(finishTimer);
          finishTimer = setTimeout(onDone, 10000);
          audio.play().catch(handleFailure);
        } catch {
          onDone();
          if (!handledFailure && relPath) {
            handledFailure = true;
            ctx?.playAudioFallback?.(relPath, clampedVol);
          }
        }
      };

      startAudioSrc(audioUrl);
    }

    function playHeadpat(role = activeRole, opts = {}) {
      if (stopped) return null;
      const safeRole = HEADPAT_LINES[role] ? role : 'neon';
      const variant = pickHeadpatVariant(safeRole, lastHeadpatVariantByRole);
      const decision = resolveHeadpatPlayback(cfg, {
        role: safeRole,
        variant,
        nowDate: new Date(),
        isEnglish: Boolean(opts.isEnglish),
        isSpinosaurusActive: Boolean(opts.isSpinosaurusActive),
        isParadeBurst: Boolean(opts.isParadeBurst),
      });
      if (!decision.allow) return decision;

      const relPath = 'headpat/' + safeRole + '-' + variant + '.mp3';
      const audioUrl = decision.shouldPlayAudio
        ? tokenUrl('hive-audio/' + relPath)
        : '';
      playUrlWithPool({
        audioUrl,
        voiceKey: 'headpat:' + safeRole,
        volume: decision.volume,
        role: safeRole,
        subtitle: decision.subtitle,
        relPath: decision.shouldPlayAudio ? relPath : '',
      });
      return decision;
    }

    function playVoice({ triggerKind = 'event', role = activeRole, voiceId = '', groupKey = '', bypassCooldown = false, isEnglish = false } = {}) {
      if (stopped || cfg.enabled === false || cfg.focusMode === true) return null;
      const vp = resolveVoicePackMode(cfg);
      if (vp.renderer === 'native') return null;

      const now = Date.now();
      const isPassive = triggerKind === 'event' || triggerKind === 'time' || triggerKind === 'swarm';
      if (vp.renderer === 'interactive-only' && isPassive) return null;
      if (isPassive && !bypassCooldown && now - lastPassiveAt < GLOBAL_PASSIVE_COOLDOWN_MS) return null;
      if (triggerKind === 'keyword' && groupKey) {
        const prev = keywordCooldowns.get(groupKey) ?? -Infinity;
        if (!bypassCooldown && now - prev < KEYWORD_GROUP_COOLDOWN_MS) return null;
      }

      const entry = DEFAULT_CATALOG.lines[voiceId];
      if (!entry) return null;
      const safeRole = entry.roles?.[role] ? role : 'neon';
      const lineObj = entry.roles?.[safeRole] || entry.roles?.neon;
      if (!lineObj) return null;

      if (isPassive && !bypassCooldown) lastPassiveAt = now;
      if (triggerKind === 'keyword' && groupKey) keywordCooldowns.set(groupKey, now);

      const vCfg = cfg.voice || {};
      const masterOn = cfg.easterEggs?.soundEnabled !== false && vCfg.enabled !== false;
      const rawVol = Number.isFinite(Number(vCfg.volume)) ? Math.max(0, Math.min(1, Number(vCfg.volume))) : 0.75;
      const vol = Number(Math.max(0, Math.min(1, rawVol * (isLateNightHour(new Date(now)) ? 0.45 : 1) * vp.volumeScale)).toFixed(2));
      const shouldPlayAudio = vp.renderer === 'subtitle-only' ? false : Boolean(masterOn && vol > 0);
      const subtitle = isEnglish ? (lineObj.en || lineObj.zh) : lineObj.zh;
      const relPath = 'voices/' + safeRole + '/' + encodeURIComponent(voiceId) + '.mp3';
      const localUrl = tokenUrl('hive-audio/' + relPath);
      const remoteUrl = vp.audioBaseUrl ? (vp.audioBaseUrl + '/' + safeRole + '/' + encodeURIComponent(voiceId) + '.mp3') : '';

      playUrlWithPool({
        audioUrl: shouldPlayAudio ? (remoteUrl || localUrl) : '',
        voiceKey: 'voice:' + voiceId,
        volume: vol,
        role: safeRole,
        subtitle,
        relPath: shouldPlayAudio ? relPath : '',
      });
      return { role: safeRole, voiceId, subtitle, shouldPlayAudio, volume: vol };
    }

    function playKeywordCheck(text, role = activeRole) {
      if (stopped || !text) return null;
      const rule = matchKeywordRule(text, DEFAULT_CATALOG.keywordRules);
      if (!rule) return null;
      return playVoice({ triggerKind: 'keyword', role, voiceId: rule.id, groupKey: rule.groupKey });
    }

    function checkTimeAndFestival(nowDate = new Date(), role = activeRole) {
      if (stopped) return null;
      const nowMs = nowDate.getTime();
      const dayKey = nowDate.toISOString().slice(0, 10);
      const festOrDay = resolveTimeFestivalVoiceId(nowDate, cfg.voice?.birthday || '', DEFAULT_CATALOG.festivalDates);
      if (festOrDay && lastDailyTimeTag !== dayKey + ':' + festOrDay) {
        lastDailyTimeTag = dayKey + ':' + festOrDay;
        return playVoice({ triggerKind: 'time', role, voiceId: festOrDay });
      }
      if (isLateNightHour(nowDate) && lastDailyTimeTag !== dayKey + ':night') {
        lastDailyTimeTag = dayKey + ':night';
        return playVoice({ triggerKind: 'time', role, voiceId: 'time-late-night' });
      }
      if (!lastHydrateAt) lastHydrateAt = nowMs;
      if (nowMs - lastHydrateAt >= HYDRATE_INTERVAL_MS) {
        lastHydrateAt = nowMs;
        return playVoice({ triggerKind: 'time', role, voiceId: 'time-hydrate' });
      }
      return null;
    }

    function checkActivityTransition(prevAct, nextAct, effectiveRole = activeRole) {
      if (stopped || !nextAct) return null;
      const now = Date.now();
      const prevRole = prevAct?.role || 'neon';
      const nextRole = effectiveRole || nextAct?.role || 'neon';
      activeRole = nextRole;

      if (prevAct && prevAct.role && nextAct.role && prevAct.role !== nextAct.role) {
        const outId = pickVoiceVariant('switch-in', 3, lastVoiceVariantByPrefix);
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: outId });
      }
      if (nextAct.quotaState === 'low' && prevAct?.quotaState !== 'low') {
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('quota-low', 3, lastVoiceVariantByPrefix) });
      }
      if (nextAct.quotaState === 'reset' && prevAct?.quotaState !== 'reset') {
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('quota-reset', 3, lastVoiceVariantByPrefix) });
      }
      if (Number(nextAct.contextPct || 0) >= 85 && Number(prevAct?.contextPct || 0) < 85) {
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('context-high', 3, lastVoiceVariantByPrefix) });
      }
      if (nextAct.hasError && !prevAct?.hasError) {
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('tool-error', 3, lastVoiceVariantByPrefix) });
      }
      if (nextAct.active && nextAct.action === 'asking' && prevAct?.action !== 'asking') {
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('ask-question', 3, lastVoiceVariantByPrefix) });
      }
      if (nextAct.active && nextAct.action === 'thinking') {
        if (!thinkingStartedAt) thinkingStartedAt = now;
        if (!longThinkFiredForTurn && now - thinkingStartedAt >= LONG_THINKING_MS) {
          longThinkFiredForTurn = true;
          return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('long-thinking', 3, lastVoiceVariantByPrefix) });
        }
      } else {
        thinkingStartedAt = 0;
        longThinkFiredForTurn = false;
      }
      if (prevAct?.active && !nextAct.active) {
        return playVoice({ triggerKind: 'event', role: nextRole, voiceId: pickVoiceVariant('task-done', 3, lastVoiceVariantByPrefix) });
      }
      return null;
    }

    function updateConfig(nextCfg) {
      cfg = nextCfg && typeof nextCfg === 'object' ? nextCfg : {};
      if (cfg.voice?.lastRole) activeRole = String(cfg.voice.lastRole);
      audioHelpers?.syncConfig?.(cfg);
    }

    function destroy() {
      stopped = true;
      stopCurrentAudio();
      keywordCooldowns.clear();
    }

    return {
      playHeadpat,
      playVoice,
      playKeywordCheck,
      checkTimeAndFestival,
      checkActivityTransition,
      getCatalogCount: () => Object.keys(DEFAULT_CATALOG.lines || {}).length,
      updateConfig,
      stopCurrentAudio,
      destroy,
    };
  }`;
}

module.exports = {
  GLOBAL_PASSIVE_COOLDOWN_MS,
  KEYWORD_GROUP_COOLDOWN_MS,
  HYDRATE_INTERVAL_MS,
  LONG_THINKING_MS,
  VOICE_AUDIO_IDS,
  STARTUP_RELAY_VOICES,
  VOICE_FESTIVAL_DATES,
  isLateNightHour,
  matchKeywordRule,
  resolveTimeFestivalVoiceId,
  resolveVoicePackMode,
  createVoiceScheduler,
  HEADPAT_LINES,
  pickHeadpatVariant,
  pickVoiceVariant,
  resolveHeadpatPlayback,
  DEFAULT_VOICE_CATALOG,
  buildHostVoiceRuntimeSnippet,
};
