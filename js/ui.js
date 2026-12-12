/* ============================================================
   ui.js — Todo el DOM vive aquí: render, modal, toasts, efectos.
   Lee del store y de stats, pero nunca escribe: las acciones
   del usuario se delegan a app.js mediante eventos.
   ============================================================ */
window.HT = window.HT || {};

HT.ui = (function () {
  'use strict';

  const U = HT.utils;
  const S = HT.store;
  const St = HT.stats;
  const $ = U.$;
  const el = U.createEl;

  const els = {};
  const cardIndex = {};     // habitId → nodo <li>, para repintar solo lo que cambia
  let lastFocused = null;
  let missingIds = [];      // ids que no estaban en el HTML al arrancar
  let timerHabitId = null;  // hábito con el temporizador en marcha (2.8.0)
  let dayLocked = false;    // el día que se mira es pasado y está cerrado (2.10.0)

  const SVG_NS = 'http://www.w3.org/2000/svg';

  /**
   * Un glifo por tipo de hábito, con silueta distinta para que se reconozca
   * de un vistazo: diana = meta por cantidad, reloj = franjas, check = diario.
   */
  const TYPE_ICON = {
    check: {
      label: 'Check diario',
      shapes: [['circle', { cx: 12, cy: 12, r: 8.6 }], ['path', { d: 'M8.2 12.4l2.7 2.7 5-5.2' }]]
    },
    quantity: {
      label: 'Objetivo por cantidad',
      shapes: [['circle', { cx: 12, cy: 12, r: 8.6 }], ['circle', { cx: 12, cy: 12, r: 3.2 }]]
    },
    schedule: {
      label: 'Por franjas del día',
      shapes: [['circle', { cx: 12, cy: 12, r: 8.6 }], ['path', { d: 'M12 7.6V12l3.2 2' }]]
    },
    avoid: {
      label: 'Hábito que quieres dejar',
      shapes: [['circle', { cx: 12, cy: 12, r: 8.6 }], ['path', { d: 'M6.6 17.4L17.4 6.6' }]]
    }
  };

  function typeBadge(habit, className) {
    const spec = TYPE_ICON[habit.type];
    const svg = svgEl('svg', { class: className, viewBox: '0 0 24 24', role: 'img' });

    const title = svgEl('title');
    title.textContent = spec.label;
    svg.appendChild(title);

    spec.shapes.forEach(function (shape) { svg.appendChild(svgEl(shape[0], shape[1])); });
    return svg;
  }

  // La ficha de un hábito no tiene botón propio en la barra: mientras se
  // mira, "Hoy" sigue siendo la sección activa.
  // Progreso ya no tiene botón en la barra: se entra por la chapa del rango.
  // Como ningún `data-view` vale 'progress', no se marca nada, igual que
  // pasa con la ficha de un hábito.
  // Plan tampoco desde la 2.3.0: se entra por "Planificar" de Histórico, y
  // mientras se mira sigue marcada esa sección.
  const NAV_OF_VIEW = {
    today: 'today', week: 'week', notes: 'notes',
    progress: 'progress', habit: 'today', plan: 'week', settings: 'settings', guide: 'progress'
  };

  // Iconos sugeridos. Se guardan como array y no como una cadena para
  // partir: emojis como 🏋️ ocupan dos unidades y Array.from los rompería.
  const EMOJI_GROUPS = [
    { name: 'Cuerpo', items: ['🏃', '🚴', '🏋️', '🧘', '🤸', '🏊', '⚽', '🥊', '🚶', '💪', '🩺', '💊', '🦷', '😴'] },
    { name: 'Comida', items: ['💧', '🥗', '🥦', '🍎', '🥑', '🍳', '🫖', '☕', '🧃', '🍽️'] },
    { name: 'Mente', items: ['📖', '📚', '✍️', '🧠', '🎓', '📝', '🗒️', '🧩', '💡', '🔬', '🗣️', '🎧'] },
    { name: 'Trabajo', items: ['🎯', '💼', '💻', '📊', '⏱️', '📅', '✅', '🗂️', '📈', '🧾'] },
    { name: 'Crear', items: ['🎨', '🎸', '🎹', '📷', '🎬', '✏️', '🧵', '🪴', '🔨'] },
    { name: 'Casa', items: ['🧹', '🧺', '🛒', '🐕', '🐈', '🗑️', '🔧', '💳'] },
    { name: 'Ánimo', items: ['☀️', '🌙', '🙏', '❤️', '🤝', '📞', '💌', '🎉', '🌱', '✨'] },
    { name: 'Dejar', items: ['🚭', '🍺', '🍬', '📵', '🛑'] }
  ];

  function init() {
    [
      'streakChip', 'streakNum', 'activityChip', 'activityNum',
      'levelBadge', 'levelRing', 'levelNum', 'levelRankLetter', 'pointsValue',
      'todayTime', 'todayMeta', 'todayLabel',
      'doneCount', 'totalCount', 'dayProgress', 'dayProgressFill',
      'prevDay', 'nextDay', 'btnToday',
      'btnPickDay', 'dayPicker', 'dpPrev', 'dpNext', 'dpLabel', 'dpGrid', 'dpToday',
      'habitList', 'emptyToday', 'dayActions', 'btnFreeze', 'freezeLabel', 'freezeHint',
      'freezeIcon', 'dayNote',
      'dayModal', 'dayForm', 'dayModalTitle', 'dayIntro', 'dayReasons', 'dayNoteField',
      'dayReasonNote', 'daySkip', 'daySkipRow', 'daySkipHint', 'btnClearDay',
      'streakHabits', 'streakHabitsHint', 'streakActivity',
      'setStreakGoal', 'streakGoalHint',
      'weightEntryCard', 'weightInput', 'weightHint', 'setShowWeight',
      'weightCard', 'weightStats', 'weightChart', 'weightLegend', 'weightEmpty',
      'pausedNote', 'pausedNoteText',
      'pauseModal', 'pauseForm', 'pauseReasons', 'pauseNoteField', 'pauseNote', 'pauseIntro',
      'pauseModalTitle', 'pauseBanner', 'pauseBannerTitle', 'pauseBannerMeta', 'pauseBannerIcon',
      'btnPauseHabit', 'btnResumeHabit',
      'statWeek', 'statMonth', 'statStreak', 'statBest',
      'levelPanel', 'lvNumber', 'lvRank', 'lvRankLetter', 'lvBar', 'lvFill', 'lvXp', 'lvRemaining',
      'lvGhost', 'lvAhead', 'statWeekGhost', 'statWeekAhead', 'statMonthGhost', 'statMonthAhead',
      'attrList', 'statQuests', 'statTrophies',
      'ascents', 'ascentsCount', 'ascentsList', 'ascentsNote',
      'levelUp', 'levelUpLevel', 'levelUpRank', 'levelUpHint', 'levelUpTitle', 'levelUpList',
      'setSysSound', 'dayGrade', 'setBootSplash', 'bootSplash', 'bootSplashText', 'bootSplashGreet',
      'statusWin', 'statusTitle', 'stLevel', 'stRank', 'stRankLetter', 'stRankName', 'stFill', 'stXp',
      'stStats', 'stAttrs', 'btnStatusOpen',
      'setSysTheme', 'setSysBg', 'setRankAccent', 'setSplashSecs', 'accentHint', 'bootSplashStatus',
      'sysConfirm', 'sysConfirmTitle', 'sysConfirmText', 'btnSysConfirmNo', 'btnSysConfirmYes',
      'levelUpBar', 'levelUpBarFill', 'setSysScan', 'sysScan', 'btnStatusShare',
      'streakPenCard', 'streakPenCount', 'setStreakPenalty', 'streakPenInfo', 'btnStreakPenalty',
      'habitGrade', 'habitAnalysis', 'stDays',
      'levelUpImg', 'statueFlash', 'punishBar',
      // Detalles del Sistema (2.12.0).
      'setHabitRank', 'setXpFly', 'setCountUp', 'setManaDust', 'setAppBadge', 'appBadgeHint', 'setNewHabitWin',
      // 2.13.0: HP/MP, castigo mayor y sonidos uno por uno.
      'hpmpHead', 'stHpMp', 'setHpMp', 'setPunishMajor', 'sndList',
      // 2.14.0: tareas sueltas, cabecera que se encoge, rejilla mini y hora.
      'taskCard', 'taskForm', 'taskInput', 'taskList', 'taskFoot', 'taskCount',
      'setShrinkHeader', 'setMiniGrid', 'setShowTasks', 'miniLevel',
      'hTimeCard', 'hTimeText', 'hTimeBars',
      // 2.15.0: HUD, estados, aviso de racha y tema de acento por pestañas.
      'hud', 'hudLine', 'hudBuffs', 'hudXp', 'hudXpFill', 'stBuffs',
      'setStreakWarn', 'setShowHud', 'setBuffsOn', 'setAccentTheme', 'themeTabs',
      // 2.16.0: zona de penalización, aura, rivales y enemigos derrotados.
      'penaltyZone', 'pzTitle', 'pzTime', 'pzTask', 'pzList', 'pzHint', 'pzMore', 'pzSand', 'btnPzMin', 'btnPzDone',
      'levelAura', 'stRivals', 'hEnemies', 'setPunishZone', 'setAura', 'setRivals',
      // 2.17.0: guía del Sistema y resurrección.
      'guideList', 'btnBackFromGuide', 'resurrectNote', 'resurrectNoteText', 'setResurrect',
      // 2.18.0: rango de amenaza y ejército de sombras.
      'stShadows', 'setThreat', 'setShadows',
      // 2.19.0: ventanas a la carta, prueba de ascenso y panel de amenazas.
      'winList', 'trialNote', 'trialNoteText', 'stTrial', 'threatCard', 'threatList', 'threatCount',
      // 2.20.0: bandeja del Sistema.
      'inboxCard', 'inboxCount', 'inboxFilter', 'inboxList', 'inboxEmpty', 'btnInboxClear', 'inboxDot',
      // 2.21.0: juramentos, crónica y dificultad.
      'oathCard', 'oathActive', 'oathChoose', 'oathHistory', 'oathNotes', 'chronCard', 'chronCount', 'chronList', 'setDifficulty', 'difficultyHint',
      // 2.22.0: formato del Sistema.
      'questHead', 'questProgress', 'questWarn', 'setQuestView', 'setSysIcons', 'setSysFont', 'setMaterialize',
      // 2.23.0: nombre de jugador, rareza de misión y portal.
      'setPlayerName', 'setRarity', 'setPortal',
      'setSndWake', 'setSndWindows', 'setSndStatus', 'setSndLevel', 'setSndHabit', 'setSndPunish', 'punishTag', 'punishTask', 'punishTime', 'btnPunishDone',
      'setPunishOn', 'punishHint', 'setPunishFrom', 'setPunishMins', 'setPunishXp', 'setPunishList', 'dayLock', 'dayLockIcon', 'dayLockTitle', 'dayLockHint', 'btnDayLock',
      'sysLogCard', 'sysLogCount', 'sysLogTotals', 'sysLogSources', 'sysLogList', 'sysLogEmpty', 'btnSysLogMore',
      'heatmap', 'yearScroll', 'yearGrid', 'monthLabel', 'streakList', 'achievementGrid',
      'avoidCard', 'avoidList', 'achCard', 'achCount',
      'statWeekBar', 'statMonthBar',
      'chart', 'chartTitle', 'chartReadout', 'chartTable', 'chartEmpty', 'chartData',
      'calendarEmpty', 'calendarEmptyText', 'heatmapLegend',
      'weekGrid', 'weekLabel', 'weekSummary', 'weekTotals', 'emptyWeek', 'btnThisWeek',
      'hChartCard', 'habitChart', 'hChartReadout',
      'emojiPicker', 'btnEmoji',
      'habitIcon', 'habitTitle', 'habitMeta', 'hStreak', 'hBest', 'hRate', 'hTotal',
      'hSumsCard', 'hSumWeek', 'hSumMonth', 'hSumTotal', 'hSumAvg', 'hSumBest',
      'hSumDays', 'hSumsNote', 'hSumTotalLabel', 'hSumBestLabel', 'hSumDaysLabel', 'hChartTitle',
      'habitHeatmap', 'hMonthLabel', 'btnArchiveHabit',
      'habitModal', 'habitForm', 'modalTitle', 'btnDeleteHabit',
      'setAccent', 'btnResetAccent', 'setEffects',
      'setControls', 'allHabitsCount', 'setTheme', 'setFontSize', 'setBackup',
      'backupStatus', 'backupIcon', 'backupTitle', 'backupHint', 'btnBackupNow',
      'setHideDone', 'setDayBar', 'setShowXp', 'setShowFreeze', 'setShowNotes',
      'setHideWeight', 'setHideAvoid', 'setHideNotes',
      'btnResetProgress', 'noteCard', 'btnBackFromProgress',
      'notesToday', 'notesTodayLabel', 'notesSearch', 'notesList', 'notesCount',
      'emptyNotes', 'emptyNotesTitle', 'emptyNotesText',
      'archivedCard', 'archiveList', 'toastStack', 'confetti',
      'buildCache', 'buildQuota', 'buildPersist', 'buildHint', 'installRow', 'btnInstall',
      'quantityFields', 'stepField', 'entryFields', 'slotFields', 'avoidHint',
      'fCategory', 'limitField', 'fLimit', 'avoidModeFields', 'capHint', 'fTargetLabel',
      'fName', 'fNameError',
      'weekRecap', 'recapRange', 'btnRecapClose', 'recapStats', 'recapLines', 'btnRecapPlan',
      'btnPlanWeek', 'btnBackFromPlan', 'planRange', 'planStatus', 'planLock', 'planHint',
      'planList', 'planEmpty', 'planActions', 'btnPlanConfirm', 'btnPlanReset',
      'planNote', 'planNoteText', 'pausedNoteIcon',
      'btnAddAbsence', 'absenceList', 'absenceModal', 'absenceForm', 'absenceFrom', 'absenceTo',
      'absenceLength', 'absenceReasons', 'absenceNote', 'absenceHabits',
      'weightLegendGoal', 'weightGoalInput', 'weightGoalText',
      'btnAddFreeNote', 'freeNotesList', 'freeNotesHint',
      'missionCard', 'missionCount', 'missionList', 'missionFoot', 'missionNote',
      'missionPlanCard', 'missionLock', 'missionPlanHint', 'missionPlanList', 'missionEditor',
      'missionSlots', 'btnMissionAccept', 'btnMissionSuggest', 'setBlankPenalty',
      'planUnlockRow', 'btnPlanUnlock', 'planUnlockHint', 'lvForecast',
      'rewardsCard', 'rewardPerfect', 'rewardList', 'rewardAvoid',
      'forecastTitle', 'forecastIdeal', 'forecastReal', 'xpField', 'fXp',
      'streaksCount', 'avoidCount', 'hSumAvgLabel', 'hAttrList', 'hAttrNote',
      'moodPicker', 'moodCard', 'moodAvg', 'moodLead', 'moodList', 'hMonthCompare',
      'hStreakLabel', 'hBestLabel', 'hRateLabel', 'hTotalLabel',
      'weightMonthInput', 'weightMonthKg', 'btnWeightMonth', 'weightMonthHint',
      'timerField', 'fTimer', 'timeUnitHint',
      'goalsCard', 'goalsCount', 'goalsEmpty', 'goalList', 'goalsPast', 'goalsPastLabel', 'goalPastList',
      'btnAddGoal', 'hGoalCard', 'hGoalList', 'hGoalEmpty', 'btnAddHabitGoal',
      'goalModal', 'goalForm', 'goalModalTitle', 'goalHabit', 'goalAmount', 'goalAmountLabel', 'goalUnit',
      'goalFrom', 'goalTo', 'goalPace', 'goalError', 'btnDeleteGoal',
      'timerBar', 'timerRing', 'timerIcon', 'timerName', 'timerTime', 'timerGoal',
      'btnTimerPause', 'btnTimerFinish', 'btnTimerCancel'
    ].forEach(function (id) { els[id] = document.getElementById(id); });

    // Un id que falte daría un "Cannot read properties of null" veinte líneas
    // más abajo. Antes esto lanzaba, y lanzar aquí mata la app entera: se
    // quedaba pintada pero sin un solo manejador, que es peor que un error
    // —parece que la pantalla no responde y no dice por qué—.
    //
    // Ahora cada hueco se rellena con un nodo suelto que no está en el
    // documento. Lo que dependa de él no se verá, pero todo lo demás sigue
    // funcionando, y la lista de lo que falta se enseña al arrancar.
    missingIds = Object.keys(els).filter(function (id) { return !els[id]; });
    missingIds.forEach(function (id) { els[id] = document.createElement('span'); });

    if (missingIds.length) {
      console.error('Faltan estos elementos en index.html: ' + missingIds.join(', '));
    }

    els.views = {
      today: $('#view-today'),
      week: $('#view-week'),
      progress: $('#view-progress'),
      habit: $('#view-habit'),
      notes: $('#view-notes'),
      plan: $('#view-plan'),
      settings: $('#view-settings'),
      guide: $('#view-guide')                 // guía del Sistema (2.17.0)
    };
    els.navItems = U.$$('.nav__item');

    // Las categorías salen del catálogo, no del HTML: añadir una es tocar
    // HT.utils.CATEGORIES y nada más.
    U.CATEGORIES.forEach(function (cat) {
      els.fCategory.appendChild(el('option', { value: cat.id, text: cat.icon + '  ' + cat.name }));
    });

    // Las cinco caras del ánimo, de St.MOODS.
    St.MOODS.forEach(function (m) {
      els.moodPicker.appendChild(el('button', {
        type: 'button', class: 'mood-btn', 'data-mood': String(m.value),
        'aria-label': m.name, 'aria-pressed': 'false', title: m.name, text: m.icon
      }));
    });

    // Igual con las dificultades: salen de St.XP_TIERS.
    St.XP_TIERS.forEach(function (t) {
      els.fXp.appendChild(el('option', { value: String(t.xp), text: t.name + ' · ' + t.xp + ' EXP' }));
    });

    buildEmojiPicker();
    initFolds();
  }

  /* Los desplegables del Sistema (2.7.1) recuerdan si los dejaste abiertos.
     Es una comodidad de este navegador, no un dato tuyo: va en su propia
     clave, fuera del almacén, y si no se puede leer o escribir no pasa nada. */
  const FOLD_KEY = 'habitTracker.folds';

  function initFolds() {
    let abiertos = {};
    try { abiertos = JSON.parse(localStorage.getItem(FOLD_KEY)) || {}; } catch (e) { abiertos = {}; }

    U.$$('details[data-fold]').forEach(function (d) {
      // Lo que se recuerde manda; si no hay nada, se queda como viene en el
      // HTML (Objetivos nace abierto, el resto plegado).
      if (Object.prototype.hasOwnProperty.call(abiertos, d.dataset.fold)) d.open = !!abiertos[d.dataset.fold];
      d.addEventListener('toggle', function () {
        abiertos[d.dataset.fold] = d.open;
        try { localStorage.setItem(FOLD_KEY, JSON.stringify(abiertos)); } catch (e) { /* da igual */ }
      });
    });
  }

  /* ── Navegación entre vistas ──────────────────────────────── */

  // La app arranca en Hoy sin pasar por setView(): se parte de ahí.
  let viewActual = 'today';

  /** Línea de escaneo cian al cambiar de pantalla (2.10.5). */
  function scanView() {
    if (!S.getSettings().sysScan || !motionOk()) return;
    const n = els.sysScan;
    n.classList.remove('is-on');
    void n.offsetWidth;                     // reinicia la animación
    n.classList.add('is-on');
  }

  let materializeTimer = null;
  function setView(name) {
    // Solo al cambiar de verdad de pantalla, no al repintar la misma.
    const cambia = viewActual !== name;
    if (cambia) scanView();
    viewActual = name;
    Object.keys(els.views).forEach(function (key) {
      const view = els.views[key];
      const active = key === name;
      view.hidden = !active;
      view.classList.toggle('is-active', active);
    });

    const navName = NAV_OF_VIEW[name];
    els.navItems.forEach(function (btn) {
      const active = btn.dataset.view === navName;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    // Materialización (2.22.0): al cambiar de pestaña, las tarjetas se
    // proyectan de arriba abajo, muy deprisa. Solo al cambiar, no al repintar.
    if (cambia && name === 'progress' && accentApplied !== null && els.statusWin.hidden) portalOpen();
    if (cambia && accentApplied !== null && S.getSettings().materialize && motionOk()) {
      const v = els.views[name];
      v.classList.remove('is-materializing');
      void v.offsetWidth;
      v.classList.add('is-materializing');
      clearTimeout(materializeTimer);
      materializeTimer = setTimeout(function () { v.classList.remove('is-materializing'); }, 700);
    }

    // Reiniciar la animación de entrada sin volver a montar la vista.
    const view = els.views[name];
    view.style.animation = 'none';
    void view.offsetWidth;
    view.style.animation = '';

    // Un campo oculto mide scrollHeight 0, así que si su contenido cambió
    // mientras la vista no se veía, se habría quedado del alto mínimo. Aquí
    // ya está visible y se puede medir de verdad.
    U.$$('.note-grow', view).forEach(growField);

    // Tema de acento por pestañas (2.15.0): cada pestaña con el suyo. Antes
    // del primer pintado del acento (al arrancar) aún no hay datos que leer.
    if (accentApplied !== null) syncAccent(false);
  }

  /* ── Cabecera ─────────────────────────────────────────────── */

  /* ── Números y anillo vivos (2.9.3) ───────────────────────
     Solo con Efectos activados y sin "reducir movimiento"; si no, el valor
     se pone tal cual, como siempre. La primera vez tampoco se anima: al
     abrir la app no hay "antes" del que venir. ─────────────────────── */

  function motionOk() {
    return S.getSettings().effects && !prefersReducedMotion();
  }

  /** Cambia un número pequeño con un giro, hacia arriba si sube. */
  function rollText(node, value) {
    const nuevo = String(value);
    const antes = node.textContent;
    if (antes === nuevo) return;
    node.textContent = nuevo;
    if (!motionOk() || antes === '' || antes === '—' || isNaN(Number(antes))) return;
    const clase = Number(nuevo) > Number(antes) ? 'is-roll-up' : 'is-roll-down';
    node.classList.remove('is-roll-up', 'is-roll-down');
    void node.offsetWidth;                  // reinicia la animación
    node.classList.add(clase);
  }

  /** Cuenta de un número al siguiente, como un marcador. */
  function countTo(node, value) {
    const desde = Number(node.dataset.val);
    node.dataset.val = String(value);
    if (node._tween) { cancelAnimationFrame(node._tween); node._tween = null; }
    if (!motionOk() || !S.getSettings().countUp || !isFinite(desde) || node.dataset.val === '' ||
        desde === value || Math.abs(value - desde) > 100000) {
      node.textContent = fmtNum.format(value);
      return;
    }
    const t0 = performance.now();
    const dur = 650;
    const paso = function (now) {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);      // frena al final
      node.textContent = fmtNum.format(Math.round(desde + (value - desde) * e));
      node._tween = k < 1 ? requestAnimationFrame(paso) : null;
    };
    node._tween = requestAnimationFrame(paso);
    // Con la pestaña de fondo no hay fotogramas: que quede bien igualmente.
    setTimeout(function () { if (node.dataset.val === String(value)) node.textContent = fmtNum.format(value); }, dur + 200);
  }

  /**
   * Cifras que suben contando (2.12.0): pone `text` en `node` y, con efectos
   * y el ajuste encendido, hace subir desde 0 todos los números que lleve
   * («60 / 450 EXP», «−25 EXP», «20 FLEXIONES»). Empieza a los `delay` ms.
   * Al terminar (o si se corta) queda el texto exacto.
   */
  function countText(node, text, delay) {
    const final = String(text);
    if (node._count) { cancelAnimationFrame(node._count); node._count = null; }
    clearTimeout(node._countEnd);
    node.textContent = final;
    if (!motionOk() || !S.getSettings().countUp) return;
    const partes = final.split(/(\d[\d.]*)/);
    // Solo enteros con puntos de millar («1.240»): una versión («v2.11.1») o
    // una hora no se cuentan.
    const raros = partes.some(function (p, i) { return i % 2 && !/^\d{1,3}(\.\d{3})*$/.test(p) && !/^\d+$/.test(p); });
    if (raros) return;
    const nums = partes.map(function (p, i) { return i % 2 ? Number(p.replace(/\./g, '')) : 0; });
    if (!nums.some(function (n) { return n > 0; })) return;

    const dur = 700;
    const espera = delay || 0;
    const pintar = function (k) {
      node.textContent = partes.map(function (p, i) {
        return i % 2 ? fmtNum.format(Math.round(nums[i] * k)) : p;
      }).join('');
    };
    pintar(0);
    let t0 = null;
    const paso = function (now) {
      if (t0 === null) t0 = now + espera;
      const k = now < t0 ? 0 : Math.min(1, (now - t0) / dur);
      pintar(1 - Math.pow(1 - k, 3));                   // frena al final
      node._count = k < 1 ? requestAnimationFrame(paso) : null;
    };
    node._count = requestAnimationFrame(paso);
    // Con la pestaña de fondo no hay fotogramas: que acabe bien igualmente.
    node._countEnd = setTimeout(function () { stopCount(node, final); }, espera + dur + 300);
  }

  /** Corta la cuenta y deja el texto final. */
  function stopCount(node, text) {
    if (node._count) { cancelAnimationFrame(node._count); node._count = null; }
    clearTimeout(node._countEnd);
    node.textContent = text;
  }

  /**
   * El anillo de nivel de la chapa. Se llena despacio con un destello al
   * ganar EXP; al subir de nivel termina de llenarse, se vacía y se vuelve
   * a llenar hasta lo que llevas del nivel nuevo.
   */
  let ringLast = null;
  let ringTimer = null;

  function paintRing(info) {
    const ring = els.levelRing;
    const antes = ringLast;
    ringLast = { level: info.level, pct: info.pct, xp: info.xp };

    if (!antes || !motionOk()) {
      clearTimeout(ringTimer);
      ring.classList.add('is-instant');
      ring.style.setProperty('--ring-pct', info.pct);
      void ring.offsetWidth;
      ring.classList.remove('is-instant');
      return;
    }
    if (antes.level === info.level && antes.pct === info.pct && antes.xp === info.xp) return;

    clearTimeout(ringTimer);
    if (info.level > antes.level) {
      ring.style.setProperty('--ring-pct', 100);
      ringTimer = setTimeout(function () {
        ring.classList.add('is-instant');
        ring.style.setProperty('--ring-pct', 0);
        void ring.offsetWidth;
        ring.classList.remove('is-instant');
        ring.style.setProperty('--ring-pct', ringLast.pct);
      }, 750);
    } else {
      ring.style.setProperty('--ring-pct', info.pct);
    }

    if (info.xp > antes.xp) {
      ring.classList.remove('is-charging');
      void ring.offsetWidth;
      ring.classList.add('is-charging');
    }
  }

  function renderHeader(dateKey, todayKey) {
    const date = U.fromKey(dateKey);
    const day = St.dayStats(dateKey);
    const info = St.levelInfo(S.getGame().points);
    const isToday = dateKey === todayKey;

    // Arriba el día de la semana; debajo la fecha, y "Hoy" solo cuando lo es
    // —si no, un "sábado" a secas no dice si estás mirando este o el pasado—.
    els.todayTime.textContent = U.weekdayLong(date);
    els.todayTime.setAttribute('datetime', dateKey);
    els.todayMeta.textContent = (isToday ? 'Hoy · ' : '') + U.formatShort(date);

    // No se registra en el futuro: no tendría sentido marcar mañana.
    els.nextDay.disabled = isToday;
    els.btnToday.hidden = isToday;

    // El contador del día rueda al cambiar (2.9.3).
    rollText(els.doneCount, day.done);
    els.totalCount.textContent = day.total;

    // Nota del día (2.10.0). Hoy no sale hasta cumplir algo: una E a las
    // ocho de la mañana no dice nada.
    const nota = St.dayGrade(dateKey, day);
    const verNota = !!nota && !(isToday && day.done === 0);
    els.dayGrade.hidden = !verNota;
    if (verNota) {
      rollText(els.dayGrade, nota.letter);
      els.dayGrade.dataset.grade = nota.letter;
      els.dayGrade.title = (isToday ? 'Hoy vas en rango ' : 'Nota del día: ') + nota.letter +
                           ' (' + nota.pct + '% cumplido)';
      els.dayGrade.setAttribute('aria-label', els.dayGrade.title);
    }

    els.dayProgressFill.style.setProperty('--pct', day.pct);
    els.dayProgress.setAttribute('aria-valuenow', day.pct);
    els.dayProgress.setAttribute('aria-valuetext', day.done + ' de ' + day.total + ' hábitos');

    renderStreakChip(todayKey);

    rollText(els.levelNum, info.level);
    els.levelRankLetter.textContent = info.rank.letter;
    // Cabecera encogida (2.14.0): el nivel cabe en una chapita al lado de la barra.
    els.miniLevel.textContent = 'NV ' + info.level;
    els.miniLevel.dataset.rank = info.rank.id;
    els.levelBadge.dataset.rank = info.rank.id;
    countTo(els.pointsValue, info.xp);
    paintRing(info);
    syncAppBadge(todayKey);               // lo que falta hoy, en el icono (2.12.0)
    paintHpMp(els.hpmpHead, day);         // HP y MP del día que miras (2.13.0)
    renderHud(dateKey, todayKey, info);   // barra HUD y EXP del día (2.15.0)
    // Cabecera de la vista «Misión diaria» (2.22.0).
    els.questProgress.textContent = day.total ? day.done + ' / ' + day.total : '—';
    els.questHead.dataset.done = day.total && day.done >= day.total ? 'true' : 'false';
    paintAura(todayKey);                  // aura de la chapa (2.16.0)
    // Con el color del rango, al ascender cambia el de toda la app (2.10.4).
    if (S.getSettings().rankAccent) syncAccent(false);
    els.levelBadge.setAttribute(
      'aria-label',
      'Nivel ' + info.level + ', rango ' + info.rank.name + ', ' + info.xp +
      ' de XP. Faltan ' + info.remaining + ' para el nivel ' + (info.level + 1) +
      '. Abrir el Sistema'
    );
  }

  /**
   * El contador de constancia. Siempre se calcula sobre HOY, aunque estés
   * mirando otro día: la racha es un dato del presente, no del día que
   * tengas abierto en pantalla.
   */
  function renderStreakChip(todayKey) {
    const dias = St.dayStreak(todayKey);
    const riesgo = dias > 0 && St.streakAtRisk(todayKey);

    // La de registro va aparte, junto al calendario, y siempre a la vista:
    // a cero se apaga (data-zero) en vez de desaparecer.
    const registro = St.activityStreak(todayKey);
    els.activityNum.textContent = registro;
    els.activityChip.dataset.zero = registro ? 'false' : 'true';
    els.activityChip.setAttribute('aria-label',
      registro + (registro === 1 ? ' día seguido' : ' días seguidos') + ' registrando');
    els.activityChip.title = streakMessage(todayKey);

    // El rombo está siempre; lo que cambia es su color. A cero no lleva
    // número: un "0" junto al rombo no dice nada que el color no diga ya.
    els.streakNum.hidden = dias === 0;
    els.streakNum.textContent = dias;
    els.streakChip.dataset.state = riesgo ? 'risk' : dias ? 'on' : 'off';
    // Brilla según lo larga que sea (2.10.7): 7, 30 y 100 días (dorado).
    els.streakChip.dataset.tier = dias >= 100 ? '100' : dias >= 30 ? '30' : dias >= 7 ? '7' : '';
    els.streakChip.setAttribute('aria-label', dias
      ? dias + (dias === 1 ? ' día seguido' : ' días seguidos') + ' cumpliendo' +
        (riesgo ? '. Hoy todavía no' : '')
      : 'Sin racha de cumplimiento');
    els.streakChip.title = streakMessage(todayKey);
  }

  /** El mensaje que explica las dos rachas al tocar el contador. */
  function streakMessage(todayKey) {
    const habitos = St.dayStreak(todayKey);
    const actividad = St.activityStreak(todayKey);
    const meta = St.streakGoalFor(todayKey);

    const partes = [];
    partes.push(habitos
      ? habitos + (habitos === 1 ? ' día cumpliendo' : ' días cumpliendo')
      : 'Sin racha de cumplimiento');
    if (actividad) partes.push(actividad + ' registrando');

    const base = partes.join(' · ') + '.';

    if (St.streakAtRisk(todayKey)) {
      return base + ' Hoy te faltan ' + meta + ' ' +
        (meta === 1 ? 'hábito' : 'hábitos') + ' para mantenerla.';
    }
    return habitos
      ? base
      : base + ' Cumple ' + meta + ' ' + (meta === 1 ? 'hábito' : 'hábitos') + ' hoy y empieza.';
  }

  /* ── Nivel y rango ────────────────────────────────────────
     Solo pinta: todas las cuentas vienen de St.levelInfo(), que es quien
     conoce la curva de experiencia. ─────────────────────────── */

  const fmtNum = new Intl.NumberFormat('es-ES');

  /** "1.240 min" se lee mal: en minutos, a partir de una hora, "20 h 40 min". */
  function amountLabel(n, unit) {
    if (/^min(utos)?$/i.test(unit) && n >= 60) {
      const h = Math.floor(n / 60);
      const m = Math.round(n - h * 60);
      return fmtNum.format(h) + ' h' + (m ? ' ' + m + ' min' : '');
    }
    return fmtNum.format(n) + ' ' + unit;
  }

  function renderLevelPanel() {
    const info = St.levelInfo(S.getGame().points);

    setStat(els.lvNumber, String(info.level));
    els.lvRank.textContent = info.rank.name;
    els.lvRankLetter.textContent = info.rank.letter;
    els.levelPanel.dataset.rank = info.rank.id;

    // La cifra tiene que contar lo mismo que la barra. Antes ponía la EXP
    // total contra la del siguiente nivel ("100 / 250") mientras la barra
    // medía el avance dentro del nivel: al entrar en un nivel se leía
    // "100 / 250" con la barra a cero, que parecía una barra rota.
    els.lvXp.textContent = fmtNum.format(info.into) + ' / ' + fmtNum.format(info.needed) + ' EXP';
    els.lvRemaining.textContent = fmtNum.format(info.remaining) +
      ' EXP para subir · ' + fmtNum.format(info.xp) + ' en total';

    els.lvFill.style.setProperty('--pct', info.pct);
    els.lvBar.setAttribute('aria-valuenow', info.pct);

    // Previsión: hasta dónde llegaría la barra cumpliendo lo que falta hoy.
    const pend = St.pendingToday(U.todayKey());
    const previsto = pend.xp
      ? U.clamp(Math.round(((info.into + pend.xp) / info.needed) * 100), info.pct, 100)
      : 0;

    els.lvGhost.hidden = !pend.xp;
    els.lvGhost.style.setProperty('--pct', previsto);

    els.lvAhead.hidden = !pend.xp;
    els.lvAhead.textContent = pend.xp
      ? '+' + fmtNum.format(pend.xp) + ' EXP si cumples ' +
        (pend.habits === 1 ? 'el que falta hoy' : 'los ' + pend.habits + ' que faltan hoy')
      : '';

    els.lvBar.setAttribute(
      'aria-valuetext',
      fmtNum.format(info.into) + ' de ' + fmtNum.format(info.needed) +
      ' EXP del nivel ' + info.level + ' · rango ' + info.rank.letter + ', ' + info.rank.name +
      (pend.xp ? ' · ' + fmtNum.format(pend.xp) + ' EXP disponibles hoy' : '')
    );

    // Una línea con la meta de siempre: el rango más alto, a tu ritmo real
    // si ya hay una semana de historia y, si no, cumpliéndolo todo.
    const f = St.forecastMax(U.todayKey(), info.xp);
    const ritmo = f.real || f.ideal;
    els.lvForecast.hidden = !f.reached && !ritmo;
    els.lvForecast.textContent = f.reached
      ? 'Rango ' + f.rank.letter + ' alcanzado. Lo que queda es seguir subiendo.'
      : ritmo
        ? 'Rango ' + f.rank.letter + ': ' + durationLabel(ritmo.days) +
          (f.real ? ' a tu ritmo' : ' si cumples todo') + ' (' + monthLabel(ritmo.date) + ')'
        : '';
  }

  /* ── Recompensas y previsión (2.7.0) ──────────────────────── */

  const fmtMonth = new Intl.DateTimeFormat('es-ES', { month: 'short', year: 'numeric' });

  function monthLabel(dateKey) {
    return fmtMonth.format(U.fromKey(dateKey)).replace('.', '');
  }

  /** 45 → "1,5 meses"; 560 → "1 año y 6 meses". Redondeo de previsión. */
  function durationLabel(days) {
    if (days < 45) return days + (days === 1 ? ' día' : ' días');
    const meses = Math.round(days / 30.44);
    if (meses < 12) return meses + ' meses';
    const anios = Math.floor(meses / 12);
    const resto = meses % 12;
    return anios + (anios === 1 ? ' año' : ' años') +
      (resto ? ' y ' + resto + (resto === 1 ? ' mes' : ' meses') : '');
  }

  function daysPerWeekLabel(n) {
    return n === 7 ? 'diario' : n + (n === 1 ? ' día/sem' : ' días/sem');
  }

  /**
   * Cada hábito con su dificultad, cambiable ahí mismo. Si hay un cambio
   * esperando a mañana, se dice. Debajo, la previsión hasta el rango más
   * alto, que se rehace con cada cambio.
   */
  function renderRewards() {
    const hoy = U.todayKey();
    const manana = U.addDaysKey(hoy, 1);
    const habits = S.getHabits()
      .filter(function (h) { return !St.isAvoid(h); })
      .sort(byName);

    const frag = document.createDocumentFragment();
    habits.forEach(function (h) {
      const ahora = St.habitXp(h, hoy);
      const luego = St.habitXp(h, manana);

      const li = el('li', { class: 'reward' });
      li.style.setProperty('--habit-color', h.color);

      const main = el('div', { class: 'reward__main' });
      main.appendChild(el('span', { class: 'reward__name', text: h.icon + ' ' + h.name }));
      main.appendChild(el('span', {
        class: 'reward__meta',
        text: daysPerWeekLabel(h.activeDays.length) +
              (luego !== ahora ? ' · hoy ' + ahora + ', desde mañana ' + luego : '')
      }));
      li.appendChild(main);

      const select = el('select', {
        class: 'input input--select reward__select',
        'data-reward': h.id,
        'aria-label': 'EXP de ' + h.name
      });
      St.XP_TIERS.forEach(function (t) {
        const opt = el('option', { value: String(t.xp), text: t.name + ' · ' + t.xp });
        if (t.xp === luego) opt.selected = true;
        select.appendChild(opt);
      });
      li.appendChild(select);
      frag.appendChild(li);
    });
    els.rewardList.textContent = '';
    els.rewardList.appendChild(frag);

    // El día perfecto de hoy, con lo que vale cada hábito hoy.
    const hoyHabits = St.doHabitsFor(hoy);
    const suma = hoyHabits.reduce(function (s, h) { return s + St.habitXp(h, hoy); }, 0);
    // Va en la cabecera plegada: corto, y el detalle en el título.
    const perfecto = suma + Math.round(suma * St.XP.perfectDayPct / 5) * 5;
    els.rewardPerfect.hidden = !suma;
    els.rewardPerfect.textContent = fmtNum.format(perfecto) + ' EXP';
    els.rewardPerfect.title = 'Lo que da hoy un día perfecto';

    els.rewardAvoid.textContent = 'Hábitos a evitar: no dan EXP a diario, sino por aguantar — ' +
      St.AVOID_MILESTONES.map(function (m) { return m.xp + ' a los ' + m.days + ' días'; }).join(', ') +
      ' y, después, ' + St.AVOID_REPEAT.xp + ' más cada ' + St.AVOID_REPEAT.every + ' días sin caer.';

    const f = St.forecastMax(hoy, S.getGame().points);
    els.forecastTitle.textContent = 'Previsión hasta el rango ' + f.rank.letter + ' (nivel ' + f.level + ')';

    if (f.reached) {
      els.forecastIdeal.textContent = 'Ya lo has alcanzado.';
      els.forecastReal.hidden = true;
      return;
    }

    const falta = fmtNum.format(f.remaining) + ' EXP';
    els.forecastIdeal.textContent = f.ideal
      ? 'Si cumples todos tus hábitos: ~' + fmtNum.format(f.ideal.rate) + ' EXP/día → ' +
        durationLabel(f.ideal.days) + ' (' + monthLabel(f.ideal.date) + '). Te faltan ' + falta + '.'
      : 'Sin hábitos que den EXP no hay previsión.';

    els.forecastReal.hidden = false;
    els.forecastReal.textContent = f.real
      ? 'A tu ritmo real (últimos ' + f.realDays + ' días): ~' + fmtNum.format(f.real.rate) +
        ' EXP/día → ' + durationLabel(f.real.days) + ' (' + monthLabel(f.real.date) + ').'
      : 'A tu ritmo real: hace falta al menos una semana de historia para calcularlo.';
  }

  /**
   * Las dos rachas, juntas y con su regla a la vista. Separadas no se
   * entenderían: una mide cumplir y la otra aparecer, y el valor está en
   * verlas al lado para saber cuál de las dos estás fallando.
   */
  function renderStreakPair(dateKey) {
    const hoy = U.todayKey();
    const meta = St.streakGoalFor(hoy);

    setStat(els.streakHabits, String(St.dayStreak(hoy)));
    setStat(els.streakActivity, String(St.activityStreak(hoy)));

    els.streakHabitsHint.textContent = meta
      ? 'Días seguidos con al menos ' + meta + ' ' +
        (meta === 1 ? 'hábito cumplido' : 'hábitos cumplidos') + '.'
      : 'Días seguidos cumpliendo el listón del día.';
  }

  /**
   * Los ascensos, del más reciente al más antiguo. Es lo único de Progreso
   * que mira al pasado en vez de al presente, así que va plegado: se consulta
   * de vez en cuando, no cada día.
   */
  function renderAscents() {
    const log = S.getLevelLog();
    const base = Math.max(0, Number(S.getGame().levelLogFrom) || 0);

    els.ascentsCount.textContent = String(log.length);
    els.ascentsList.textContent = '';

    if (!log.length) {
      els.ascentsList.appendChild(el('li', {
        class: 'ascent ascent--empty',
        text: base > 0
          ? 'Nada apuntado todavía: tu próxima subida será la primera con fecha.'
          : 'Aún no has subido de nivel. El primer ascenso se apuntará aquí.'
      }));
    } else {
      const hoy = U.todayKey();
      const anio = U.fromKey(hoy).getFullYear();
      const frag = document.createDocumentFragment();

      /* Desde la 2.21.0 el rango no sale del nivel: cada nivel lleva el rango
         que de verdad tenías ese día (el último confirmado hasta entonces), y
         cada rango confirmado es su propia línea con su fecha real. */
      const rangos = (S.getGame().rankLog || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      const rangoEn = function (fecha) {
        let r = St.RANKS[0];
        rangos.forEach(function (x) { if (x.date <= fecha) r = St.rankById(x.rank) || r; });
        return r;
      };
      const filas = log.map(function (e) { return { tipo: 'nivel', date: e.date, level: e.level }; })
        .concat(rangos.map(function (x) { return { tipo: 'rango', date: x.date, rank: St.rankById(x.rank) }; })
          .filter(function (x) { return x.rank; }))
        .sort(function (a, b) {
          if (a.date !== b.date) return a.date < b.date ? 1 : -1;
          if (a.tipo !== b.tipo) return a.tipo === 'rango' ? -1 : 1;
          return (b.level || 0) - (a.level || 0);
        });

      filas.forEach(function (entry) {
        const rank = entry.tipo === 'rango' ? entry.rank : rangoEn(entry.date);
        const item = el('li', { class: 'ascent' + (entry.tipo === 'rango' ? ' ascent--rank' : ''), 'data-rank': rank.id });
        item.appendChild(el('span', {
          class: 'ascent__letter', 'aria-hidden': 'true', text: rank.letter
        }));

        const main = el('div', { class: 'ascent__main' });
        if (entry.tipo === 'rango') {
          main.appendChild(el('p', { class: 'ascent__level', text: 'Rango ' + rank.letter + ' confirmado' }));
          main.appendChild(el('p', { class: 'ascent__rank', text: 'Nuevo rango · ' + rank.name }));
        } else {
          main.appendChild(el('p', { class: 'ascent__level', text: 'Nivel ' + entry.level }));
        }
        item.appendChild(main);

        const fecha = U.fromKey(entry.date);
        const dias = U.daysBetween(entry.date, hoy);
        let etiqueta = U.formatShort(fecha);
        // El año solo estorba mientras sea el actual.
        if (fecha.getFullYear() !== anio) etiqueta += ' ' + fecha.getFullYear();
        if (dias === 0) etiqueta = 'Hoy';
        else if (dias === 1) etiqueta = 'Ayer';

        item.appendChild(el('time', {
          class: 'ascent__date',
          datetime: entry.date,
          title: U.formatLong(fecha),
          text: etiqueta
        }));

        frag.appendChild(item);
      });

      els.ascentsList.appendChild(frag);
    }

    // Quien ya tenía nivel antes de que existiera el registro merece saber
    // por qué su historia empieza a medias, en vez de pensar que se ha perdido.
    els.ascentsNote.hidden = base < 1;
    if (base >= 1) {
      els.ascentsNote.textContent = 'El registro arranca en el nivel ' + base +
        ': las subidas anteriores no llegaron a guardarse.';
    }
  }

  /**
   * Los cinco atributos. Los números los calcula St.attributes() a partir
   * de métricas que ya existían; aquí solo se pintan como barras.
   */
  function renderAttributes(dateKey) {
    const frag = document.createDocumentFragment();

    St.attributes(dateKey).forEach(function (attr) {
      const item = el('li', {
        class: 'attr',
        'aria-label': attr.code + ', ' + attr.name + ': ' + attr.value + ' sobre 100. ' + attr.detail
      });

      const head = el('div', { class: 'attr__head', 'aria-hidden': 'true' });
      head.appendChild(el('span', { class: 'attr__code', text: attr.code }));
      // Su rango de letra (2.10.4), como en la ventana de estado.
      const g = attrGrade(attr.value);
      head.appendChild(el('span', { class: 'attr-grade', 'data-grade': g, text: g }));
      head.appendChild(el('span', { class: 'attr__name', text: attr.name }));
      head.appendChild(el('span', { class: 'attr__value', text: String(attr.value) }));
      item.appendChild(head);

      const track = el('div', { class: 'attr__track', 'aria-hidden': 'true' });
      const fill = el('span', { class: 'attr__fill' });
      fill.style.setProperty('--pct', attr.value);
      track.appendChild(fill);
      item.appendChild(track);

      item.appendChild(el('p', { class: 'attr__detail', 'aria-hidden': 'true', text: attr.detail }));
      frag.appendChild(item);
    });

    els.attrList.textContent = '';
    els.attrList.appendChild(frag);
  }

  /**
   * Celebración de subida de nivel. app.js decide CUÁNDO se ha subido;
   * esto decide solo cómo se enseña, así que cambiar la animación no
   * toca la detección.
   */
  let levelUpTimer = null;
  // Ventanas del Sistema esperando turno (2.9.3): un día perfecto suele
  // traer a la vez una subida de nivel, y se enseñan una detrás de otra.
  const sysQueue = [];

  /* ── Texto que se escribe solo (2.10.1) ───────────────────
     Las ventanas del Sistema escriben su título y su frase letra a letra,
     con un cursor ▌ al final, y la cifra grande aparece al terminar el
     título. Cada letra está desde el principio, invisible: así la ventana
     no cambia de tamaño mientras escribe (desde la 2.11.1, en silencio: ya
     no hay «tic» por letra). Tocar mientras escribe lo completa; tocar otra vez,
     cierra. ──────────────────────────────────────────────────────────── */

  const TYPE_SPEED = 35;        // ms por letra: "normal"
  let twTimers = [];
  let twFinish = null;          // completa la ventana de golpe si se toca

  /**
   * Escribe `text` en `node` empezando a los `delay` ms. Devuelve cuánto
   * tarda. Los temporizadores van a `timers` para poder cortarlos.
   */
  function typeText(node, text, delay, timers, sound, speed) {
    const paso = speed || TYPE_SPEED;
    node.textContent = '';
    node.setAttribute('aria-label', text);
    const letras = Array.from(text).map(function (c) {
      const s = el('span', { class: 'tw-ch', 'aria-hidden': 'true' });
      s.textContent = c;
      node.appendChild(s);
      return s;
    });
    letras.forEach(function (s, i) {
      timers.push(setTimeout(function () {
        if (i) letras[i - 1].classList.remove('tw-caret');
        s.classList.add('is-on', 'tw-caret');
      }, delay + i * paso));
    });
    const dura = letras.length * paso;
    if (letras.length) {
      timers.push(setTimeout(function () {
        letras[letras.length - 1].classList.remove('tw-caret');
      }, delay + dura + 1100));
    }
    return dura;
  }

  /** Enseña de golpe lo que quede por escribir en `root`. */
  function revealAll(root) {
    U.$$('.tw-ch', root).forEach(function (s) { s.classList.add('is-on'); s.classList.remove('tw-caret'); });
  }

  function clearTyping() {
    twTimers.forEach(clearTimeout);
    twTimers = [];
    twFinish = null;
  }

  /** Un toque en la ventana: si aún escribe, la completa; si no, la cierra. */
  function tapSysWindow() {
    if (twFinish) { twFinish(); return; }
    hideLevelUp();
  }

  /* La estatua sonriente (2.11.1): aparece sola desde la oscuridad, se
     queda un momento mirándote y se desvanece; entonces llega el aviso.
     Tocar la adelanta. Sin sonido propio: el del Sistema suena con el aviso. */
  let statueBusy = false;

  function showStatue(done, major) {
    const box = els.statueFlash;
    statueBusy = true;
    box.classList.remove('is-open', 'is-leaving');
    // Castigo mayor (2.13.0): más roja, temblando y un poco más larga.
    box.classList.toggle('is-major', !!major);
    box.hidden = false;
    void box.offsetWidth;
    box.classList.add('is-open');
    buzz([60, 40, 260]);
    let hecho = false;
    let tFin = null;
    const fin = function () {
      if (hecho) return;
      hecho = true;
      clearTimeout(tFin);
      box.onclick = null;
      box.classList.add('is-leaving');
      setTimeout(function () {
        box.hidden = true;
        box.classList.remove('is-open', 'is-leaving');
        statueBusy = false;
        done();
      }, 420);
    };
    tFin = setTimeout(fin, major ? 2800 : 2100);
    box.onclick = fin;
  }

  let winActual = null;                   // la ventana abierta, por si pide algo al cerrarse

  function hideLevelUp() {
    clearTyping();
    clearTimeout(levelUpTimer);
    levelUpTimer = null;
    els.levelUp.hidden = true;
    els.levelUp.classList.remove('is-open');
    // Lo que la ventana pida al cerrarse (2.16.0: la zona de penalización).
    const alCerrar = winActual && winActual.onClose;
    winActual = null;
    if (alCerrar) setTimeout(alCerrar, 200);
    if (sysQueue.length) setTimeout(function () { openSysWindow(sysQueue.shift()); }, 280);
  }

  /** El color de un rango (el mismo de la chapa), leído de la tabla CSS. */
  function rankColor(rankId) {
    const probe = document.createElement('span');
    probe.dataset.rank = rankId;
    probe.hidden = true;
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).getPropertyValue('--rank-color').trim();
    probe.remove();
    return /^#[0-9a-f]{6}$/i.test(c) ? c : null;
  }

  /**
   * Abre la ventana del Sistema con lo que diga `w`:
   *   { kind, title, big, chip, chipColor, hint, duration, confetti }.
   * Si ya hay una abierta, espera su turno.
   */
  function openSysWindow(w) {
    // Bandeja del Sistema (2.20.0): toda ventana de verdad se guarda una vez
    // (en cola, o tras la estatua, vuelve a entrar aquí: `_logged` lo evita).
    const apagada = !w.demo && !w.replay && w.id && S.getSettings().winOff.indexOf(w.id) >= 0;
    if (!w.demo && !w.replay && !w._logged) { w._logged = true; inboxAdd(w, apagada); }
    // Ventanas a la carta (2.19.0): una apagada sale como aviso pequeño, y
    // lo que tuviera que pasar al cerrarla (la zona de penalización) pasa igual.
    if (apagada) {
      toast(w.title + ' · ' + w.big + (w.chip ? ' · ' + w.chip : ''), {
        icon: w.kind === 'penalty' || w.kind === 'punish' ? '⚠️' : '◈', duration: 6000 });
      if (w.onClose) setTimeout(w.onClose, 200);
      return;
    }
    if (!els.levelUp.hidden || statueBusy) { sysQueue.push(w); return; }

    // Misión de castigo (2.11.1): primero la estatua sola, a pantalla
    // completa, y luego la ventana.
    if (w.statue && !w.statueShown) {
      w.statueShown = true;
      showStatue(function () { openSysWindow(w); }, w.statue === 'major');
      return;
    }

    winActual = w;
    els.levelUp.dataset.kind = w.kind;
    // La estatua, solo cuando la ventana la pide (misión de castigo, 2.11.0).
    els.levelUpImg.hidden = !w.img;
    // La nota del resultado del día tiñe la cifra grande (2.10.4).
    if (w.grade) els.levelUp.dataset.grade = w.grade; else delete els.levelUp.dataset.grade;
    els.levelUpTitle.textContent = w.title;
    // La etiqueta pequeña de arriba: «Sistema», o lo que pida la ventana (2.15.0).
    const etiqueta = $('.levelup__tag', els.levelUp);
    if (etiqueta) etiqueta.textContent = w.tag || 'Sistema';
    els.levelUpLevel.textContent = w.big;
    els.levelUpRank.textContent = w.chip || '';
    els.levelUpRank.hidden = !w.chip;
    if (w.chipColor) els.levelUp.style.setProperty('--win-rank', w.chipColor);
    else els.levelUp.style.removeProperty('--win-rank');
    els.levelUpHint.textContent = w.hint;

    // Lista de líneas (misiones diarias): [{ icon, text, xp }].
    els.levelUpList.textContent = '';
    (w.list || []).forEach(function (it) {
      const li = el('li', { class: 'levelup__item' });
      li.appendChild(el('span', { class: 'levelup__item-icon', 'aria-hidden': 'true', text: it.icon }));
      li.appendChild(el('span', { class: 'levelup__item-text', text: it.text }));
      if (it.xp) li.appendChild(el('span', { class: 'levelup__item-xp', text: it.xp }));
      els.levelUpList.appendChild(li);
    });
    els.levelUpList.hidden = !(w.list && w.list.length);

    // Barra (atributo que sube, 2.10.5): empieza vacía y se llena al
    // terminar de escribir el título.
    const conBarra = typeof w.bar === 'number';
    els.levelUpBar.hidden = !conBarra;
    els.levelUpBarFill.style.setProperty('--pct', 0);

    // Título, etiqueta y frase se escriben uno tras otro; la cifra grande y
    // la lista aparecen al terminar el título. La ventana dura lo que tarda
    // en escribirse más lo de siempre, para que no le quite tiempo de lectura.
    clearTyping();
    const sonido = S.getSettings().sysSound;
    const panel = els.levelUp;
    // Ascenso de rango (2.10.3): la ventana entra con medio segundo de
    // interferencia y luego empieza a escribir.
    const glitch = w.glitch ? 620 : 0;
    panel.classList.remove('is-glitch');
    if (glitch) {
      void panel.offsetWidth;
      panel.classList.add('is-glitch');
      twTimers.push(setTimeout(function () { panel.classList.remove('is-glitch'); }, glitch + 120));
      if (sonido) sysSound('glitch');
    }
    const t0 = 260 + glitch;                          // tras el fundido (y la interferencia)
    const dTitulo = typeText(els.levelUpTitle, w.title, t0, twTimers, sonido);
    let fin = t0 + dTitulo;
    panel.classList.add('tw-waiting');
    stopCount(els.levelUpLevel, w.big);
    twTimers.push(setTimeout(function () {
      panel.classList.remove('tw-waiting');
      if (conBarra) els.levelUpBarFill.style.setProperty('--pct', w.bar);
      countText(els.levelUpLevel, w.big);            // la cifra grande sube contando (2.12.0)
    }, fin));
    if (w.chip) fin += typeText(els.levelUpRank, w.chip, fin + 120, twTimers, sonido) + 120;
    fin += typeText(els.levelUpHint, w.hint, fin + 120, twTimers, sonido) + 120;
    twTimers.push(setTimeout(function () { twFinish = null; }, fin));
    twFinish = function () {
      const quedan = twTimers;
      twTimers = [];
      twFinish = null;
      quedan.forEach(clearTimeout);
      revealAll(panel);
      panel.classList.remove('tw-waiting', 'is-glitch');
      if (conBarra) els.levelUpBarFill.style.setProperty('--pct', w.bar);
      stopCount(els.levelUpLevel, w.big);
    };

    clearTimeout(levelUpTimer);
    els.levelUp.hidden = false;
    void els.levelUp.offsetWidth;
    els.levelUp.classList.add('is-open');
    levelUpTimer = setTimeout(hideLevelUp, w.duration + fin);

    sysSound(w.soundKind || w.kind);
    if (w.confetti !== false) celebrate(w.confetti);
    buzz(w.kind === 'penalty' ? [120, 80, 120] : [30, 50, 30, 50, 60]);
  }

  /* ── Sonidos del Sistema (2.11.2) ─────────────────────────
     Solo los archivos de sonidos/: ni pitidos sintetizados ni «tic» de letras.
     Suenan con <audio>, que es lo que funciona en el móvil (Web Audio, en la
     2.11.1, se quedaba mudo: en Android solo despierta con ciertos toques y
     en iPhone calla con el modo silencio). Para que no lleguen tarde:
       · se precargan al arrancar, mientras se ve «Toca para despertar»;
       · empiezan donde de verdad suenan, saltando el silencio inicial
         (sistema.mp3 trae 0,43 s). `from` va medido a mano y, si el
         navegador puede, se vuelve a medir al cargar. ─────────────────── */
  const SOUND_FILES = {
    okiro:   { src: 'sonidos/okiro.mp3',        from: 0.055 },   // al despertar la app
    sistema: { src: 'sonidos/sistema.mp3',      from: 0.417 },   // ventanas del Sistema
    // Subida de nivel y hábito cumplido (2.13.2): suena solo la primera mitad
    // de lo que se oye (`cut`), con un desvanecido corto para no cortar en
    // seco. `end` es donde se deja de oír: medido a mano y, si se puede, al cargar.
    nivel:   { src: 'sonidos/subida-nivel.mp3', from: 0, end: 1.2, cut: 0.5 }
  };
  const audioEls = {};
  const cutTimers = {};
  let soundsLoaded = false;

  /** Pico de la señal, para medir con un umbral relativo. */
  function peakOf(d) {
    let pico = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pico) pico = a; }
    return pico;
  }
  /** Segundo en que empieza a oírse: la primera muestra por encima del 5 % del pico, menos 10 ms. */
  function firstAudible(buf) {
    const d = buf.getChannelData(0);
    const umbral = peakOf(d) * 0.05;
    for (let j = 0; j < d.length; j++) {
      if (Math.abs(d[j]) > umbral) return Math.max(0, j / buf.sampleRate - 0.01);
    }
    return 0;
  }
  /** Segundo en que deja de oírse: la última muestra por encima del 5 % del pico. */
  function lastAudible(buf) {
    const d = buf.getChannelData(0);
    const umbral = peakOf(d) * 0.05;
    for (let j = d.length - 1; j >= 0; j--) {
      if (Math.abs(d[j]) > umbral) return j / buf.sampleRate;
    }
    return buf.duration;
  }

  function decodeAudio(ctx, data) {
    // Safari antiguo solo entiende la forma con funciones de vuelta.
    return new Promise(function (ok, ko) {
      const p = ctx.decodeAudioData(data, ok, ko);
      if (p && p.then) p.then(ok, ko);
    });
  }

  /** Mide el silencio inicial sin reproducir nada (no necesita un toque). */
  function measureSilence() {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off || !window.fetch) return;
    let ctx = null;
    try { ctx = new Off(1, 44100, 44100); } catch (e) { return; }
    Object.keys(SOUND_FILES).forEach(function (name) {
      fetch(SOUND_FILES[name].src)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(function (data) { return decodeAudio(ctx, data); })
        .then(function (buf) {
          SOUND_FILES[name].from = firstAudible(buf);
          if (SOUND_FILES[name].cut) SOUND_FILES[name].end = lastAudible(buf);
        })
        .catch(function () { /* se queda la cifra medida a mano */ });
    });
  }

  /**
   * Crea y precarga los tres <audio> una sola vez. Cada archivo se baja
   * entero a memoria (blob): así se puede saltar el silencio del principio.
   * Con el enlace normal, mientras no está descargado del todo el navegador
   * no deja adelantar y empezaba desde 0. Si falla, el enlace normal.
   */
  function loadSounds() {
    if (soundsLoaded) return;
    soundsLoaded = true;
    Object.keys(SOUND_FILES).forEach(function (name) {
      let a = null;
      try { a = new Audio(); a.preload = 'auto'; } catch (e) { return; }
      audioEls[name] = a;
      // Mientras llega la copia en memoria, el enlace normal: así un toque
      // muy temprano (el ▶ de Ajustes) también suena. Se cambia solo si no
      // está sonando, para no cortarlo.
      a.src = SOUND_FILES[name].src;
      a.load();
      if (!window.fetch || !window.URL || !URL.createObjectURL) return;
      fetch(SOUND_FILES[name].src)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
        .then(function (blob) {
          const url = URL.createObjectURL(blob);
          const cambiar = function () { a.src = url; a.load(); };
          if (a.paused) cambiar(); else a.addEventListener('ended', cambiar, { once: true });
        })
        .catch(function () { /* se queda el enlace normal */ });
    });
    measureSilence();
  }

  /**
   * Suena `name` si el sonido general está encendido y, si se da `key`, el
   * de ese sonido en concreto (2.13.0: sndWake, sndWindows…). `force` (el
   * botón ▶ de Ajustes) suena siempre, para escucharlo antes de elegir.
   */
  function playFile(name, key, force) {
    const s = S.getSettings();
    if (!SOUND_FILES[name]) return false;
    if (!force && (!s.sysSound || (key && !s[key]))) return false;
    loadSounds();
    const a = audioEls[name];
    if (!a) return false;
    clearInterval(cutTimers[name]);
    try { a.volume = 1; } catch (e) { /* iPhone: el volumen no se toca */ }
    try { a.pause(); } catch (e) { /* nada */ }
    try { a.currentTime = SOUND_FILES[name].from; } catch (e) { /* aún sin datos: desde el principio */ }
    try {
      const p = a.play();
      if (p && p.catch) p.catch(function () { /* el navegador no deja: silencio */ });
      if (SOUND_FILES[name].cut) cutSound(name, a);
      return true;
    } catch (e) { return false; }
  }
  /**
   * Corta el sonido a su fracción `cut` de lo que se oye. Se mira la posición
   * real (no un temporizador a ciegas, que se desfasa si tarda en arrancar) y
   * los últimos 0,15 s bajan el volumen; donde el volumen no se puede tocar
   * (iPhone), se para sin más.
   */
  function cutSound(name, a) {
    const f = SOUND_FILES[name];
    const corte = f.from + Math.max(0.2, (f.end - f.from) * f.cut);
    const fundido = 0.15;
    cutTimers[name] = setInterval(function () {
      if (a.paused) { clearInterval(cutTimers[name]); return; }
      const t = a.currentTime;
      if (t >= corte) {
        clearInterval(cutTimers[name]);
        try { a.pause(); a.volume = 1; } catch (e) { /* nada */ }
        return;
      }
      if (t >= corte - fundido) {
        try { a.volume = Math.max(0, (corte - t) / fundido); } catch (e) { /* nada */ }
      }
    }, 20);
  }
  /** El sonido de una ventana: el de subir de nivel o el del Sistema. */
  function sysSound(kind) {
    if (kind === 'glitch') return;       // la interferencia del rango ya no suena
    if (kind === 'level') { playFile('nivel', 'sndLevel'); return; }
    // Las ventanas del castigo (y la de «castigo superado») van con el suyo.
    playFile('sistema', kind === 'punish' || kind === 'punishok' ? 'sndPunish' : 'sndWindows');
  }

  /**
   * Misiones diarias (2.9.4): la primera vez que abres la app cada día, los
   * hábitos de hoy que faltan con la EXP de cada uno y lo que hay en juego en
   * total, bono de día perfecto incluido. `pend` viene de St.pendingToday().
   */
  function showDailyMissions(todayKey) {
    const pend = St.pendingToday(todayKey);
    const faltan = St.doHabitsFor(todayKey).filter(function (h) {
      return !isHiddenHabit(h) && !St.isComplete(h, S.getLog(h.id, todayKey));
    });
    if (!faltan.length) return false;

    const MAX = 6;
    const lista = faltan.sort(function (a, b) { return St.habitXp(b, todayKey) - St.habitXp(a, todayKey); })
      .slice(0, MAX)
      .map(function (h) { return { icon: h.icon, text: h.name, xp: '+' + St.habitXp(h, todayKey) }; });
    if (faltan.length > MAX) lista.push({ icon: '…', text: 'y ' + (faltan.length - MAX) + ' más', xp: '' });
    // Los estados del día, arriba de la lista (2.15.0).
    St.buffsOf(todayKey).slice().reverse().forEach(function (b) {
      lista.unshift({ icon: b.icon, text: b.name, xp: pctTxt(b.pct) });
    });

    openSysWindow({
      kind: 'daily',
      // Saludo según la hora (2.15.0). Desde la 2.16.1 sale en el arranque,
      // tras «Sincronizando con el jugador…»; aquí solo si no hubo arranque.
      tag: greetedAtBoot ? 'Sistema' : 'Sistema · ' + greeting(),
      id: 'daily',
      title: 'Misiones diarias',
      big: '+' + fmtNum.format(pend.xp) + ' EXP',
      chip: faltan.length === 1 ? '1 misión disponible' : faltan.length + ' misiones disponibles',
      hint: 'En juego hoy, con el bono de día perfecto. Toca para cerrar.',
      list: lista,
      duration: 7000,
      confetti: false
    });
    return true;
  }

  /** «Buenos días, jugador» de 6 a 14, «Buenas tardes» hasta las 21, si no «Buenas noches». */
  function greeting() {
    const h = new Date().getHours();
    return (h >= 6 && h < 14 ? 'Buenos días' : h >= 14 && h < 21 ? 'Buenas tardes' : 'Buenas noches') + ', ' + playerName();
  }

  /* Racha en peligro (2.15.0): ventana ámbar. */
  function showStreakWarn(dias, faltan) {
    const quedan = 'Faltan ' + faltan + (faltan === 1 ? ' misión' : ' misiones') + ' para mantenerla.';
    if (!motionOk()) {
      toast('Tu racha de ' + dias + (dias === 1 ? ' día' : ' días') + ' se romperá a las 00:00. ' + quedan,
            { icon: '⚠️', duration: 8000 });
      return;
    }
    openSysWindow({
      kind: 'warn',
      id: 'warn',
      title: 'Advertencia',
      big: dias + (dias === 1 ? ' día de racha' : ' días de racha'),
      chip: 'Se romperá a las 00:00',
      hint: quedan,
      duration: 6000,
      confetti: false
    });
  }

  /* Objetivo cumplido (2.15.0): ventana del Sistema en vez del aviso pequeño. */
  function showGoalDone(habit, g, unidad) {
    const cifra = fmtNum.format(g.amount) + ' ' + unidad;
    if (!motionOk()) {
      toast('Objetivo cumplido: ' + habit.name + ', ' + cifra + '.', { type: 'achievement', icon: '🏁', duration: 6000 });
      return;
    }
    openSysWindow({
      kind: 'goal',
      id: 'goal',
      title: 'Objetivo cumplido',
      big: cifra,
      chip: habit.icon + ' ' + habit.name,
      hint: 'Meta alcanzada' + (U.isValidKey(g.to) ? ' antes del ' + U.formatShort(U.fromKey(g.to)) : '') +
            '. Queda en tu registro.',
      duration: 4600
    });
  }

  /* Hito de un hábito a evitar (2.15.0): ventana del Sistema. */
  function showAvoidMilestone(habit, hito) {
    if (!motionOk()) {
      toast(hito.name + ': ' + habit.name, { type: 'achievement', icon: '💧' });
      return;
    }
    openSysWindow({
      kind: 'milestone',
      id: 'milestone',
      title: 'Hito alcanzado',
      big: '+' + fmtNum.format(hito.xp) + ' EXP',
      chip: habit.icon + ' ' + habit.name + ' · ' + hito.days + ' días sin caer',
      hint: hito.name + '. El Sistema reconoce tu resistencia.',
      duration: 4200
    });
  }

  /* La estatua al arrancar (2.15.0): ayer caducó un castigo. */
  function showPunishYesterday(fallados) {
    const xp = fallados.reduce(function (s, m) { return s + (m.xp || 0); }, 0);
    const fatiga = St.buffsOf(U.todayKey()).some(function (b) { return b.id === 'fatiga'; });
    if (!motionOk()) {
      toast('Ayer no cumpliste ' + (fallados.length === 1 ? 'un castigo' : fallados.length + ' castigos') +
            (xp ? ': −' + xp + ' EXP.' : '.'), { icon: '🗿', duration: 7000 });
      return;
    }
    openSysWindow({
      kind: 'punish',
      statue: true,
      img: true,
      id: 'noolvida',
      title: 'El Sistema no olvida',
      big: xp ? '−' + fmtNum.format(xp) + ' EXP' : 'Castigo fallido',
      chip: fallados.length === 1 ? 'Ayer: ' + punishLabel(fallados[0]) : 'Ayer: ' + fallados.length + ' castigos sin cumplir',
      hint: fatiga ? 'Hoy arrastras Fatiga: −10 % de EXP en tus hábitos.' : 'Hoy es otro día. No vuelvas a fallar.',
      duration: 5000,
      confetti: false
    });
  }

  /** Penalización por días en blanco (2.9.4), en una ventana roja. */
  function showPenalty(xp, dias, onGo) {
    openSysWindow({
      kind: 'penalty',
      id: 'blank',
      title: 'Penalización',
      big: xp ? '−' + fmtNum.format(xp) + ' EXP' : 'Sin EXP que quitar',
      chip: dias.length === 1 ? 'Día en blanco · ' + U.formatShort(U.fromKey(dias[0]))
                              : dias.length + ' días en blanco',
      hint: 'Rellena ' + (dias.length === 1 ? 'ese día' : 'esos días') + ' y se anula. Nunca te baja de nivel.',
      duration: 5200,
      confetti: false
    });
    toast(dias.length === 1 ? 'Ir al día en blanco para rellenarlo.' : 'Ir al último día en blanco.', {
      icon: '⬜', duration: 9000, action: { label: 'Ir al día', onClick: onGo }
    });
  }

  /** Rango de letra de un atributo (2.10.4): S desde 90, A desde 75, B desde
      60, C desde 40, D desde 20 y E por debajo. Los colores, los de la nota. */
  function attrGrade(v) {
    return St.attrGrade(v);
  }

  /** Una fila de atributo: código, rango de letra, barra y valor. */
  function attrRow(a, cls) {
    const g = attrGrade(a.value);
    const li = el('li', { class: cls, 'aria-label': a.code + ' ' + a.name + ': ' + a.value + ', rango ' + g });
    li.appendChild(el('span', { class: 'status-win__attr-code', 'aria-hidden': 'true', text: a.code }));
    li.appendChild(el('span', { class: 'attr-grade', 'data-grade': g, 'aria-hidden': 'true', text: g }));
    const track = el('span', { class: 'status-win__attr-track', 'aria-hidden': 'true' });
    const fill = el('span', { class: 'status-win__attr-fill' });
    fill.style.setProperty('--pct', a.value);
    track.appendChild(fill);
    li.appendChild(track);
    li.appendChild(el('span', { class: 'status-win__attr-value', 'aria-hidden': 'true', text: String(a.value) }));
    return li;
  }

  /** "Día 312 con el Sistema" (2.10.7). */
  function daysLabel(n) {
    return n ? 'Día ' + fmtNum.format(n) + ' con el Sistema' : 'Primer día con el Sistema';
  }

  /* ── Ventana de estado (2.10.3) ───────────────────────────
     La abre la chapa de nivel: nivel, rango, EXP del nivel, rachas, nota
     de hoy y los cinco atributos, y un botón al Sistema completo. ──────── */

  /* Llamas de maná (2.12.0 como polvo; llamas desde la 2.13.1): hilos de
     fuego azul que suben por detrás del contenido y ondean, con un resplandor
     abajo. Se crean una vez por contenedor, con retrasos negativos para que
     al abrir ya estén a medio camino. El CSS las esconde si el ajuste o los
     efectos están apagados.
     Desde la 2.13.3, con profundidad: al fondo el doble de llamas, muy
     desenfocadas y tenues; delante, unas pocas líneas finas y nítidas de
     energía que suben más deprisa. */
  function manaDust(box, n) {
    if (!box || $('.mana', box)) return;
    const capa = el('div', { class: 'mana', 'aria-hidden': 'true' });
    const fondo = el('div', { class: 'mana__far' });
    const cerca = el('div', { class: 'mana__near' });
    const azar = function (min, max) { return min + Math.random() * (max - min); };
    for (let i = 0; i < n * 2; i++) {
      const p = el('span');
      p.style.setProperty('--x', azar(0, 100).toFixed(1) + '%');
      p.style.setProperty('--w', Math.round(azar(8, 22)) + 'px');
      p.style.setProperty('--h', Math.round(azar(60, 150)) + 'px');
      p.style.setProperty('--d', azar(4, 7).toFixed(1) + 's');
      p.style.setProperty('--f', azar(0.45, 0.95).toFixed(2) + 's');
      p.style.setProperty('--delay', (-azar(0, 7)).toFixed(1) + 's');
      p.style.setProperty('--dx', Math.round(azar(-15, 15)) + 'px');
      fondo.appendChild(p);
    }
    for (let j = 0; j < Math.round(n / 2); j++) {
      const l = el('span');
      l.style.setProperty('--x', azar(3, 97).toFixed(1) + '%');
      l.style.setProperty('--h', Math.round(azar(35, 95)) + 'px');
      l.style.setProperty('--d', azar(2.6, 4.6).toFixed(1) + 's');
      l.style.setProperty('--f', azar(0.6, 1.2).toFixed(2) + 's');
      l.style.setProperty('--delay', (-azar(0, 5)).toFixed(1) + 's');
      l.style.setProperty('--dx', Math.round(azar(-10, 10)) + 'px');
      cerca.appendChild(l);
    }
    capa.appendChild(fondo);
    capa.appendChild(cerca);
    box.insertBefore(capa, box.firstChild);
  }

  /* ── Tareas sueltas (2.14.0) ──────────────────────────────
     Solo en Hoy: las pendientes (de hoy o arrastradas de otros días, con
     desde cuándo) y las hechas hoy, tachadas al final. ──────────────── */
  function renderTasks(dateKey) {
    const s = S.getSettings();
    const hoy = U.todayKey();
    const ver = s.showTasks && dateKey === hoy;
    els.taskCard.hidden = !ver;
    if (!ver) return;

    const todas = S.getTasks();
    const pendientes = todas.filter(function (k) { return !k.done; });
    const hechas = todas.filter(function (k) { return k.done === hoy; });
    const cobradas = hechas.filter(function (k) { return k.xp > 0; }).length;

    els.taskList.textContent = '';
    pendientes.concat(hechas).forEach(function (k) {
      const li = el('li', { class: 'task' + (k.done ? ' is-done' : ''), 'data-id': k.id });
      const chk = el('button', {
        type: 'button', class: 'check-btn task__check', 'data-task-check': k.id,
        'aria-pressed': k.done ? 'true' : 'false',
        'aria-label': (k.done ? 'Desmarcar: ' : 'Hecha: ') + k.text
      });
      chk.appendChild(checkIcon());
      li.appendChild(chk);
      const txt = el('span', { class: 'task__text' });
      txt.appendChild(el('span', { class: 'task__name', text: k.text }));
      if (!k.done && k.day < hoy) {
        const dias = U.daysBetween(k.day, hoy);
        txt.appendChild(el('span', { class: 'task__since',
          text: dias === 1 ? 'De ayer' : 'Desde el ' + U.formatShort(U.fromKey(k.day)) + ' · ' + dias + ' días' }));
      }
      li.appendChild(txt);
      if (k.done) li.appendChild(el('span', { class: 'task__xp', text: k.xp ? '+' + k.xp : '+0' }));
      li.appendChild(el('button', {
        type: 'button', class: 'task__del', 'data-task-del': k.id,
        'aria-label': 'Borrar la tarea: ' + k.text, title: 'Borrar', text: '✕'
      }));
      els.taskList.appendChild(li);
    });

    els.taskCount.textContent = pendientes.length
      ? pendientes.length + (pendientes.length === 1 ? ' pendiente' : ' pendientes')
      : hechas.length ? 'Todo hecho' : '';
    els.taskFoot.textContent = cobradas >= S.TASK_DAY_CAP
      ? 'Hoy ya has cobrado ' + S.TASK_DAY_CAP + ' tareas: las demás se marcan, pero no suman EXP.'
      : '+' + S.TASK_XP + ' EXP cada una, hasta ' + S.TASK_DAY_CAP + ' al día. Lo que no hagas pasa a mañana.';
  }

  /* ── Formato del Sistema (2.22.0) ─────────────────────────
     Iconos de línea por categoría (el de entreno, una espada), el contador
     «[3/10]» de la vista «Misión diaria», los nombres de la serie en la
     barra de abajo y la materialización al cambiar de pestaña. ──────── */
  const SYS_ICONS = {
    sword:       '<path d="M14.5 3.5h6v6L10 20l-2.5.5.5-2.5z"/><path d="M5.5 14.5l4 4M3.5 20.5l2.5-2.5"/>',
    fisico:      '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
    mental:      '<path d="M12 2.5l7.5 9.5-7.5 9.5L4.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
    aprendizaje: '<path d="M3.5 5h6.5a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3.5z"/><path d="M20.5 5H14a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6.5z"/>',
    evitar:      '<path d="M12 2.5l7.5 3v6c0 4.6-3.2 8.2-7.5 10-4.3-1.8-7.5-5.4-7.5-10v-6z"/><path d="M8.8 15.2l6.4-6.4"/>',
    otro:        '<path d="M12 2.5l2.6 6.9 6.9 2.6-6.9 2.6L12 21.5l-2.6-6.9L2.5 12l6.9-2.6z"/>'
  };

  /** Pone el icono de línea del Sistema en vez del emoji (con el ajuste encendido). */
  function paintSysIcon(node, habit) {
    if (!node || !S.getSettings().sysIcons) return;
    const ent = S.getTrainingHabit && S.getTrainingHabit();
    const key = ent && ent.id === habit.id ? 'sword' : SYS_ICONS[habit.category] ? habit.category : 'otro';
    const rango = $('.habit-rank', node);
    node.textContent = '';
    node.insertAdjacentHTML('afterbegin', '<svg class="sys-icon" viewBox="0 0 24 24" aria-hidden="true">' + SYS_ICONS[key] + '</svg>');
    if (rango) node.appendChild(rango);
    node.classList.add('has-sys-icon');
  }

  /** «[3/10]», «[✓]», «[LIMPIO]»… lo que lleva cada hábito hoy, a lo Sistema. */
  function questCounter(habit, value) {
    if (St.isAvoid(habit)) {
      if (St.isCapped(habit)) return '[' + (Number(value) || 0) + '/' + habit.target.amount + ']';
      return St.isComplete(habit, value) ? '[LIMPIO]' : '[✕ ' + St.failsOf(value) + ']';
    }
    if (habit.type === 'quantity') return '[' + (Number(value) || 0) + '/' + habit.target.amount + ']';
    if (habit.slots && habit.type !== 'check') {
      const hechas = habit.slots.filter(function (s) { return value && value[s] === true; }).length;
      return '[' + hechas + '/' + habit.slots.length + ']';
    }
    return St.isComplete(habit, value) ? '[1/1]' : '[0/1]';
  }

  /* ── Rareza de misión (2.23.0) ────────────────────────────
     El borde de cada tarjeta, del color de su dificultad de hoy, como los
     objetos de un juego. Los de evitar no tienen dificultad: sin rareza. */
  const RARITY = { 10: 'comun', 20: 'pococomun', 25: 'raro', 40: 'epico', 50: 'legendario' };
  const RARITY_NAME = { comun: 'Común', pococomun: 'Poco común', raro: 'Rara', epico: 'Épica', legendario: 'Legendaria' };

  /* ── Daño en el HP (2.23.0) ───────────────────────────────
     Al caer en un hábito a evitar, la barra de HP de la cabecera tiembla y
     destella en rojo, y sale volando «−25 HP» como el daño de un combate. */
  function hpDamage(n) {
    if (!n || !S.getSettings().hpMp || !motionOk()) return;
    const fila = $('.hpmp__row--hp', els.hpmpHead);
    if (!fila || fila.hidden) return;
    fila.classList.remove('is-hit');
    void fila.offsetWidth;
    fila.classList.add('is-hit');
    setTimeout(function () { fila.classList.remove('is-hit'); }, 700);
    const r = fila.getBoundingClientRect();
    const golpe = el('span', { class: 'hp-hit', 'aria-hidden': 'true', text: '−' + n + ' HP' });
    golpe.style.left = Math.round(r.left + r.width * 0.55) + 'px';
    golpe.style.top = Math.round(r.top - 4) + 'px';
    document.body.appendChild(golpe);
    setTimeout(function () { golpe.remove(); }, 1100);
  }

  /* ── Apertura de portal (2.23.0) ──────────────────────────
     Un círculo azul que se abre desde la chapa del nivel y se desvanece
     (0,45 s) al abrir la ventana de estado o el Sistema. */
  function portalOpen() {
    if (!S.getSettings().portal || !motionOk()) return;
    const r = els.levelBadge.getBoundingClientRect();
    const p = el('div', { class: 'portal', 'aria-hidden': 'true' });
    p.style.setProperty('--px', Math.round(r.left + r.width / 2) + 'px');
    p.style.setProperty('--py', Math.round(r.top + r.height / 2) + 'px');
    document.body.appendChild(p);
    setTimeout(function () { p.remove(); }, 600);
  }

  /** «Buenas tardes, Alejandro» o, sin nombre, «… jugador». */
  function playerName() {
    return S.getSettings().playerName || 'jugador';
  }

  /* ── Barra HUD y EXP del día (2.15.0) ─────────────────────
     En Hoy, bajo el título: «NV 3 · RANGO E · ◈ 12 · STR B» (el atributo
     más alto), los estados del día como chapitas y «Hoy: 125 / 340 EXP»
     con su barra: lo ganado hoy (hábitos, bonos, estados y tareas) contra
     lo que darías cumpliéndolo todo. Solo mirando hoy. ─────────────────── */
  function renderHud(dateKey, todayKey, info) {
    renderResurrectNote(dateKey, todayKey);
    renderTrialNote(dateKey, todayKey);        // prueba de ascenso (2.19.0)
    renderOathNotes(dateKey, todayKey);        // juramentos (2.21.0)
    const ver = S.getSettings().showHud && dateKey === todayKey;
    els.hud.hidden = !ver;
    if (!ver) return;

    const attrs = St.attributes(todayKey);
    const top = attrs.reduce(function (a, b) { return b.value > a.value ? b : a; }, attrs[0]);
    const partes = [
      ['NV', String(info.level)],
      // Con una prueba en marcha: «E → D?».
      ['RANGO', info.rank.letter + (info.rankByLevel.from > info.rank.from ? ' → ' + St.nextRank(info.rank).letter + '?' : '')],
      ['◈', String(St.dayStreak(todayKey))]
    ];
    if (top) partes.push([top.code, St.attrGrade(top.value)]);
    els.hudLine.textContent = '';
    partes.forEach(function (p, i) {
      if (i) els.hudLine.appendChild(el('span', { class: 'hud__sep', 'aria-hidden': 'true', text: '·' }));
      const seg = el('span', { class: 'hud__seg' });
      seg.appendChild(el('span', { class: 'hud__key', text: p[0] }));
      seg.appendChild(el('span', { class: 'hud__val', text: p[1] }));
      els.hudLine.appendChild(seg);
    });
    els.hud.dataset.rank = info.rank.id;

    els.hudBuffs.textContent = '';
    St.buffsOf(todayKey).forEach(function (b) {
      els.hudBuffs.appendChild(el('span', {
        class: 'hud__buff', 'data-good': b.good ? 'true' : 'false',
        title: b.name + ' (' + pctTxt(b.pct) + ' EXP hoy): ' + b.why, text: b.icon + ' ' + pctTxt(b.pct)
      }));
    });
    els.hudBuffs.hidden = !els.hudBuffs.firstChild;

    const tareas = S.getTasks().filter(function (k) { return k.done === todayKey; })
      .reduce(function (s, k) { return s + k.xp; }, 0);
    const ganado = Math.max(0, St.earnedOn(todayKey) + St.dayBonus(todayKey) + St.dayBuffXp(todayKey) + tareas);
    const posible = Math.max(ganado, ganado + St.pendingToday(todayKey).xp);
    els.hudXp.textContent = 'Hoy: ' + fmtNum.format(ganado) + ' / ' + fmtNum.format(posible) + ' EXP';
    els.hudXpFill.style.setProperty('--pct', posible ? Math.round(ganado / posible * 100) : 0);
  }

  /** «+5 %» / «−10 %». */
  function pctTxt(p) {
    return (p > 0 ? '+' : '−') + Math.abs(p) + ' %';
  }

  /* Estados alterados (2.15.0) en una lista: icono, nombre, efecto y por qué.
     `vacio` dice que no hay ninguno en vez de esconder la lista. */
  function renderBuffs(box, dateKey, vacio) {
    box.textContent = '';
    const lista = St.buffsOf(dateKey);
    if (!S.getSettings().buffsOn && !lista.length) { box.hidden = true; return; }
    box.hidden = !lista.length && !vacio;
    if (!lista.length) {
      box.appendChild(el('p', { class: 'buffs__none', text: 'Sin estados alterados hoy.' }));
      return;
    }
    lista.forEach(function (b) {
      const li = el('div', { class: 'buff', 'data-good': b.good ? 'true' : 'false' });
      li.appendChild(el('span', { class: 'buff__icon', 'aria-hidden': 'true', text: b.icon }));
      const txt = el('span', { class: 'buff__txt' });
      txt.appendChild(el('span', { class: 'buff__name', text: b.name }));
      txt.appendChild(el('span', { class: 'buff__why', text: b.why + ' Hasta las 00:00.' }));
      li.appendChild(txt);
      li.appendChild(el('span', { class: 'buff__pct', text: pctTxt(b.pct) + ' EXP' }));
      box.appendChild(li);
    });
  }

  /* ── HP y MP del día (2.13.0) ─────────────────────────────
     HP: hábitos a evitar de hoy en los que no has caído (empieza lleno y
     baja con cada uno). MP: hábitos cumplidos (empieza vacío y se llena).
     Sale de datos que ya existen: no toca la EXP ni guarda nada. Mismo
     bloque en la cabecera (fino), la ventana de estado y el arranque. ──── */
  function paintHpMp(box, day, desdeCero) {
    if (!box) return;
    if (!box.firstChild) {
      box.setAttribute('role', 'group');
      ['hp', 'mp'].forEach(function (k) {
        const row = el('div', { class: 'hpmp__row hpmp__row--' + k });
        row.appendChild(el('span', { class: 'hpmp__tag', 'aria-hidden': 'true', text: k.toUpperCase() }));
        const bar = el('span', { class: 'hpmp__bar', 'aria-hidden': 'true' });
        bar.appendChild(el('span', { class: 'hpmp__fill' }));
        row.appendChild(bar);
        row.appendChild(el('span', { class: 'hpmp__val', 'aria-hidden': 'true' }));
        box.appendChild(row);
      });
    }
    // Sobre 100 (2.13.4): HP pierde el mismo porcentaje por cada fallo (con
    // 4 hábitos a evitar, 25 por fallo) y MP gana el suyo por cada cumplido.
    const filas = [
      { k: 'hp', n: Math.max(0, day.avoidTotal - day.slips), de: day.avoidTotal },
      { k: 'mp', n: day.done, de: day.total }
    ];
    filas.forEach(function (f) {
      f.max = f.de ? 100 : 0;
      f.v = f.de ? Math.round((f.n / f.de) * 100) : 0;
    });
    filas.forEach(function (f) {
      const row = $('.hpmp__row--' + f.k, box);
      row.hidden = !f.max;                          // sin hábitos de ese tipo, sin barra
      const pct = f.v;
      const fill = $('.hpmp__fill', row);
      if (desdeCero && motionOk()) {
        // Se llenan al abrir: primero a 0 y, un instante después, a su sitio.
        fill.style.setProperty('--pct', 0);
        setTimeout(function () { fill.style.setProperty('--pct', pct); }, 140);
      } else {
        fill.style.setProperty('--pct', pct);
      }
      $('.hpmp__val', row).textContent = f.v + '/' + f.max;
      if (f.k === 'hp') row.dataset.state = f.v <= 0 ? 'empty' : pct <= 25 ? 'low' : 'ok';
    });
    box.setAttribute('aria-label',
      (day.avoidTotal ? 'Vida (HP) ' + filas[0].v + ' de 100: ' + day.slips + ' de ' + day.avoidTotal +
        ' hábitos a evitar fallados. ' : '') +
      'Maná (MP) ' + filas[1].v + ' de 100: ' + day.done + ' de ' + day.total + ' hábitos cumplidos.');
    // Al pasar el dedo o el ratón, de dónde sale la cifra.
    $('.hpmp__row--hp', box).title = 'HP (vida): ' + day.slips + ' de ' + day.avoidTotal + ' hábitos a evitar fallados hoy';
    $('.hpmp__row--mp', box).title = 'MP (maná): ' + day.done + ' de ' + day.total + ' hábitos cumplidos hoy';
  }

  function openStatus(todayKey) {
    portalOpen();                                           // apertura de portal (2.23.0)
    const info = St.levelInfo(S.getGame().points);
    const day = St.dayStats(todayKey);
    const nota = St.dayGrade(todayKey, day);

    els.stLevel.textContent = String(info.level);
    const modo = St.modeOf(todayKey);
    els.stDays.textContent = (S.getSettings().playerName ? 'Jugador: ' + S.getSettings().playerName + ' · ' : '') +
      daysLabel(St.daysWithSystem(todayKey)) + (modo.pen > 1 ? ' · Modo ' + modo.name : '');
    els.stRank.dataset.rank = info.rank.id;
    els.stRankLetter.textContent = info.rank.letter;
    els.stRankName.textContent = info.rank.name;
    els.stFill.style.setProperty('--pct', info.pct);
    // Sube contando (2.12.0), y el nivel también.
    countText(els.stXp, fmtNum.format(info.into) + ' / ' + fmtNum.format(info.needed) + ' EXP · ' +
      fmtNum.format(info.remaining) + ' para el nivel ' + (info.level + 1), 250);
    countText(els.stLevel, String(info.level), 250);
    paintHpMp(els.stHpMp, day, true);                       // HP y MP (2.13.0)
    const prueba = trialText(todayKey);                     // prueba de ascenso (2.19.0)
    els.stTrial.hidden = !prueba;
    els.stTrial.textContent = prueba ? '⚔ ' + prueba : '';
    renderBuffs(els.stBuffs, todayKey, true);               // estados alterados (2.15.0)
    manaDust($('.status-win__panel', els.statusWin), 16);   // polvo de maná (2.12.0)

    const stats = [
      ['◈', 'Racha', St.dayStreak(todayKey) + ' d'],
      ['✎', 'Registro', St.activityStreak(todayKey) + ' d'],
      ['▣', 'Hoy', day.done + '/' + day.total + (nota && day.done ? ' · ' + nota.letter : '')],
      ['★', 'Logros', S.getGame().achievements.length + '/' + St.ACHIEVEMENTS.length]
    ];
    // Enemigos derrotados (2.16.0): días limpios en hábitos a evitar. Con
    // esos hábitos ocultos (Privacidad), no sale.
    if (!S.getSettings().hideAvoid && S.getHabits(true).some(St.isAvoid)) {
      stats.push(['⚔', 'Enemigos derrotados', fmtNum.format(St.enemiesDefeated(todayKey))]);
    }
    els.stStats.textContent = '';
    stats.forEach(function (s, i) {
      // El quinto ocupa la fila entera.
      const li = el('li', { class: 'status-win__stat' + (i === 4 ? ' status-win__stat--wide' : '') });
      li.appendChild(el('span', { class: 'status-win__stat-icon', 'aria-hidden': 'true', text: s[0] }));
      li.appendChild(el('span', { class: 'status-win__stat-label', text: s[1] }));
      li.appendChild(el('span', { class: 'status-win__stat-value', text: s[2] }));
      els.stStats.appendChild(li);
    });

    els.stAttrs.textContent = '';
    St.attributes(todayKey).forEach(function (a) {
      els.stAttrs.appendChild(attrRow(a, 'status-win__attr'));
    });
    renderRivals(todayKey);                                 // rivales (2.16.0)
    renderShadows(todayKey);                                // ejército de sombras (2.18.0)

    playFile('sistema', 'sndStatus');     // la ventana de estado también suena (2.11.0)
    lastFocused = document.activeElement;
    els.statusWin.hidden = false;
    void els.statusWin.offsetWidth;
    els.statusWin.classList.add('is-open');
    if (motionOk()) typeText(els.statusTitle, 'Estado del jugador', 200, [], S.getSettings().sysSound);
    else els.statusTitle.textContent = 'Estado del jugador';
    els.btnStatusOpen.focus();
  }

  function closeStatus() {
    if (els.statusWin.hidden) return;
    els.statusWin.classList.remove('is-open');
    els.statusWin.hidden = true;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  function isStatusOpen() { return !els.statusWin.hidden; }

  /* ── Pantalla de arranque (2.10.3) ────────────────────────
     Está en el HTML para salir desde el primer fotograma. Si toca, escribe
     "Sincronizando con el jugador…" deprisa, espera un instante y se funde;
     si no, desaparece al momento. Tocarla la quita. `done` se llama al
     terminar (o enseguida, si no sale). ──────────────────────────────── */

  /**
   * El resumen del jugador para la pantalla de arranque (2.10.4): lo mismo
   * que la ventana de estado, en pequeño. `todayKey` es hoy.
   */
  function fillBootStatus(todayKey) {
    const box = els.bootSplashStatus;
    const info = St.levelInfo(S.getGame().points);
    const day = St.dayStats(todayKey);
    box.textContent = '';

    box.appendChild(el('p', { class: 'boot-status__days', text: daysLabel(St.daysWithSystem(todayKey)) }));

    const head = el('div', { class: 'boot-status__head' });
    head.appendChild(el('span', { class: 'boot-status__level', text: 'Nv. ' + info.level }));
    const rango = el('span', { class: 'boot-status__rank', 'data-rank': info.rank.id });
    rango.appendChild(el('strong', { text: info.rank.letter }));
    rango.appendChild(document.createTextNode(' ' + info.rank.name));
    head.appendChild(rango);
    box.appendChild(head);

    const bar = el('div', { class: 'status-win__bar' });
    const fill = el('span', { class: 'status-win__fill' });
    fill.style.setProperty('--pct', info.pct);
    bar.appendChild(fill);
    box.appendChild(bar);
    box.appendChild(el('p', { class: 'boot-status__xp',
      text: fmtNum.format(info.into) + ' / ' + fmtNum.format(info.needed) + ' EXP · ' + fmtNum.format(info.xp) + ' en total' }));
    // HP y MP (2.13.0): se llenan al aparecer.
    const hpmp = el('div', { class: 'hpmp boot-status__hpmp' });
    box.appendChild(hpmp);
    paintHpMp(hpmp, day);

    const stats = el('p', { class: 'boot-status__stats' });
    stats.textContent = '◈ ' + St.dayStreak(todayKey) + ' d · ✎ ' + St.activityStreak(todayKey) + ' d · Hoy ' +
                        day.done + '/' + day.total + ' · Logros ' + S.getGame().achievements.length;
    box.appendChild(stats);

    const attrs = el('ul', { class: 'status-win__attrs boot-status__attrs' });
    St.attributes(todayKey).forEach(function (a) { attrs.appendChild(attrRow(a, 'status-win__attr')); });
    box.appendChild(attrs);
  }

  let greetedAtBoot = false;              // el saludo ya salió en el arranque (2.16.1)

  function runBootSplash(enabled, done) {
    const splash = els.bootSplash;
    const acabar = function () {
      if (!splash.isConnected) { if (done) done(); done = null; return; }
      splash.classList.add('is-leaving');
      setTimeout(function () { splash.remove(); }, 280);
      if (done) { const d = done; done = null; d(); }
    };
    // Los sonidos se preparan ya, mientras se ve la pantalla (2.11.1). Desde
    // la 2.13.0 siempre (son 54 KB): el ▶ de Ajustes suena aunque estén apagados.
    loadSounds();
    if (!enabled || !motionOk()) { splash.remove(); if (done) done(); return; }

    // Con el estado del jugador ya no se va sola a los 4 s del CSS: manda
    // la duración elegida en Ajustes.
    splash.classList.add('is-js');
    fillBootStatus(U.todayKey());
    if (S.getSettings().manaDust) manaDust(splash, 24);     // polvo de maná (2.12.0)

    const timers = [];
    let t = null;

    // La secuencia de siempre: escribe, enseña tu estado y se va sola.
    // `inicio`: cuándo empieza a escribir (con sonido, al ritmo de «Okiro»).
    const arrancar = function (inicio) {
      const t0 = inicio || 120;
      splash.classList.remove('is-waiting');
      const dura1 = typeText(els.bootSplashText, 'Sincronizando con el jugador…', t0, timers, false, 32);
      // El saludo del Sistema (2.16.1), justo debajo y en cuanto termina la
      // primera línea. Ya saludado aquí, la ventana de misiones no repite.
      const saludo = greeting() + '.';
      const dura = dura1 + 180 + typeText(els.bootSplashGreet, saludo, t0 + dura1 + 180, timers, false, 32);
      greetedAtBoot = true;
      timers.push(setTimeout(function () {
        els.bootSplashStatus.hidden = false;
        void els.bootSplashStatus.offsetWidth;
        els.bootSplashStatus.classList.add('is-in');
        // La EXP y el nivel suben contando al aparecer (2.12.0).
        ['.boot-status__xp', '.boot-status__level'].forEach(function (sel) {
          const n = $(sel, els.bootSplashStatus);
          if (n) countText(n, n.textContent, 150);
        });
        const hpmp = $('.boot-status__hpmp', els.bootSplashStatus);
        if (hpmp) paintHpMp(hpmp, St.dayStats(U.todayKey()), true);
      }, t0 + dura + 200));
      const total = Math.max(t0 + dura + 1100, S.getSettings().splashSecs * 1000);
      t = setTimeout(acabar, total);
      splash.addEventListener('click', function () { clearTimeout(t); timers.forEach(clearTimeout); acabar(); }, { once: true });
    };

    // Con sonido (2.11.0): el navegador no deja sonar nada al abrir sin un
    // toque, así que primero se pide: «TOCA PARA DESPERTAR». Al tocar suena
    // «Okiro» y, tras la voz, empieza a escribir. El sonido se lanza dentro
    // del mismo toque (2.11.2): fuera de él, el móvil puede no dejarlo sonar.
    // Ya está precargado desde que salió la pantalla. Si en 15 s no se toca,
    // arranca en silencio. Con el sonido de despertar apagado (2.13.0) no
    // hay nada que esperar: arranca solo.
    if (S.getSettings().sysSound && S.getSettings().sndWake) {
      splash.classList.add('is-waiting');
      els.bootSplashText.textContent = 'Toca para despertar';
      const espera = setTimeout(function () { arrancar(); }, 15000);
      splash.addEventListener('click', function () {
        clearTimeout(espera);
        playFile('okiro', 'sndWake');
        arrancar(350);                    // las letras entran tras la voz
      }, { once: true });
      return;
    }
    arrancar();
  }

  /** Quita la pantalla de arranque si sigue ahí (p. ej. si el arranque falla). */
  function dropBootSplash() {
    if (els.bootSplash && els.bootSplash.isConnected) els.bootSplash.remove();
  }

  /* ── Confirmación al estilo del Sistema (2.10.4) ──────────
     Sustituye a window.confirm, que en el móvil es una ventana gris del
     navegador. sysConfirm({ title, text, yes, danger }, siConfirma).
     Cancelar está enfocado de entrada: lo peligroso no se confirma por
     pulsar Intro sin mirar. ─────────────────────────────────────────── */

  let confirmYes = null;
  let confirmFocus = null;

  function sysConfirm(o, onYes) {
    confirmYes = onYes;
    confirmFocus = document.activeElement;
    els.sysConfirm.dataset.danger = o.danger === false ? 'false' : 'true';
    els.sysConfirmText.textContent = o.text;
    els.btnSysConfirmYes.textContent = o.yes || 'Confirmar';
    const titulo = '⚠ ' + (o.title || 'Confirmar acción');
    els.sysConfirm.hidden = false;
    void els.sysConfirm.offsetWidth;
    els.sysConfirm.classList.add('is-open');
    if (motionOk()) typeText(els.sysConfirmTitle, titulo, 120, [], S.getSettings().sysSound);
    else els.sysConfirmTitle.textContent = titulo;
    els.btnSysConfirmNo.focus();
  }

  /** Cierra la confirmación; `yes` dice si se confirmó. */
  function answerConfirm(yes) {
    if (els.sysConfirm.hidden) return;
    const cb = confirmYes;
    confirmYes = null;
    els.sysConfirm.classList.remove('is-open');
    els.sysConfirm.hidden = true;
    if (confirmFocus && confirmFocus.focus) confirmFocus.focus();
    confirmFocus = null;
    if (yes && cb) cb();
  }

  function isConfirmOpen() { return !els.sysConfirm.hidden; }

  /**
   * Resultado del día anterior (2.10.4): la primera vez que se abre la app
   * cada día, antes de las misiones. Nota, EXP del día (hábitos y bono, menos
   * lo que se restara si quedó en blanco) y cómo fue. Nada si no tocaba nada.
   */
  function showDayResult(dateKey, todayKey) {
    const day = St.dayStats(dateKey);
    const nota = St.dayGrade(dateKey, day);
    if (!nota) return false;
    const multa = S.getPenalties()[dateKey] || 0;
    const xp = St.earnedOn(dateKey) + St.dayBonus(dateKey) - multa;
    const racha = St.dayStreak(todayKey);
    openSysWindow({
      kind: 'result',
      grade: nota.letter,
      id: 'result',
      title: 'Resultado del día',
      big: 'Rango ' + nota.letter,
      chip: (xp >= 0 ? '+' : '−') + fmtNum.format(Math.abs(xp)) + ' EXP',
      hint: (dateKey === U.addDaysKey(todayKey, -1) ? 'Ayer' : U.formatShort(U.fromKey(dateKey))) + ': ' +
            day.done + ' de ' + day.total + ' misiones (' + nota.pct + '%)' +
            (racha ? ' · racha ◈ ' + racha : ' · racha rota') +
            (multa ? ' · penalización −' + multa : ''),
      duration: 3600,
      confetti: false
    });
    return true;
  }

  /* ── Tarjeta de jugador (2.10.5) ──────────────────────────
     Una imagen 1080×1350 (formato vertical de redes) con tu estado al
     estilo del Sistema, dibujada en un canvas. En el móvil se comparte con
     el mismo menú que «Guardar copia»; en el ordenador se descarga. Se hace
     todo en el mismo toque (toDataURL es síncrono): el navegador solo deja
     abrir el menú de compartir justo después de tocar. ────────────────── */

  const GRADE_COLORS = { S: '#fbbf24', A: '#3ddc97', B: '#46dcff', C: '#a78bfa', D: '#fb923c', E: '#94a3b8' };
  const CARD_MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", monospace';
  const CARD_SANS = 'Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  function drawStatusCard(todayKey) {
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d');
    const info = St.levelInfo(S.getGame().points);
    const day = St.dayStats(todayKey);
    const nota = St.dayGrade(todayKey, day);
    const rc = rankColor(info.rank.id) || '#46dcff';
    const cyan = '#46dcff';
    const espaciar = function (px) { if ('letterSpacing' in c) c.letterSpacing = px + 'px'; };

    // Fondo: azul noche, halo y rejilla.
    const fondo = c.createLinearGradient(0, 0, 0, H);
    fondo.addColorStop(0, '#081426');
    fondo.addColorStop(1, '#03070f');
    c.fillStyle = fondo;
    c.fillRect(0, 0, W, H);
    const halo = c.createRadialGradient(W / 2, 120, 40, W / 2, 120, 760);
    halo.addColorStop(0, 'rgba(70,220,255,.20)');
    halo.addColorStop(1, 'rgba(70,220,255,0)');
    c.fillStyle = halo;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(70,220,255,.06)';
    c.lineWidth = 1;
    for (let x = 0; x <= W; x += 48) { c.beginPath(); c.moveTo(x + .5, 0); c.lineTo(x + .5, H); c.stroke(); }
    for (let y = 0; y <= H; y += 48) { c.beginPath(); c.moveTo(0, y + .5); c.lineTo(W, y + .5); c.stroke(); }

    // Panel con filo cian y esquinas marcadas.
    const px = 70, py = 70, pw = W - 140, ph = H - 140;
    c.fillStyle = 'rgba(8,18,34,.88)';
    c.fillRect(px, py, pw, ph);
    c.shadowColor = cyan;
    c.shadowBlur = 30;
    c.strokeStyle = 'rgba(70,220,255,.65)';
    c.lineWidth = 2;
    c.strokeRect(px, py, pw, ph);
    c.shadowBlur = 0;
    c.lineWidth = 6;
    c.strokeStyle = cyan;
    c.beginPath(); c.moveTo(px, py + 50); c.lineTo(px, py); c.lineTo(px + 50, py); c.stroke();
    c.strokeStyle = '#a78bfa';
    c.beginPath(); c.moveTo(px + pw, py + ph - 50); c.lineTo(px + pw, py + ph); c.lineTo(px + pw - 50, py + ph); c.stroke();

    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';

    // Cabecera.
    c.fillStyle = 'rgba(70,220,255,.6)';
    c.font = '600 24px ' + CARD_MONO;
    espaciar(10);
    c.fillText('SISTEMA', W / 2, 150);
    c.fillStyle = cyan;
    c.shadowColor = cyan;
    c.shadowBlur = 24;
    c.font = '700 44px ' + CARD_MONO;
    espaciar(9);
    c.fillText('ESTADO DEL JUGADOR', W / 2, 220);
    c.shadowBlur = 0;
    espaciar(0);
    // Días con el Sistema (2.10.7).
    c.fillStyle = 'rgba(230,241,255,.6)';
    c.font = '500 24px ' + CARD_MONO;
    c.fillText(((S.getSettings().playerName ? 'Jugador: ' + S.getSettings().playerName + ' · ' : '') +
      daysLabel(St.daysWithSystem(todayKey))).toUpperCase(), W / 2, 262);

    // Nivel y rango.
    c.fillStyle = 'rgba(70,220,255,.7)';
    c.font = '600 24px ' + CARD_MONO;
    espaciar(8);
    c.fillText('NIVEL', 370, 300);
    espaciar(0);
    c.fillStyle = '#e6f1ff';
    c.shadowColor = cyan;
    c.shadowBlur = 30;
    c.font = '700 150px ' + CARD_MONO;
    c.fillText(String(info.level), 370, 440);
    c.shadowBlur = 0;

    c.fillStyle = rc + '33';
    c.fillRect(620, 300, 150, 130);
    c.strokeStyle = rc;
    c.lineWidth = 3;
    c.shadowColor = rc;
    c.shadowBlur = 20;
    c.strokeRect(620, 300, 150, 130);
    c.shadowBlur = 0;
    c.fillStyle = rc;
    c.font = '800 ' + (info.rank.letter.length > 2 ? 52 : 80) + 'px ' + CARD_MONO;
    c.fillText(info.rank.letter, 695, 395);
    c.fillStyle = 'rgba(230,241,255,.8)';
    c.font = '500 30px ' + CARD_SANS;
    c.fillText(info.rank.name, 695, 475);

    // Barra de EXP del nivel.
    const bx = 150, by = 520, bw = W - 300, bh = 22;
    c.fillStyle = 'rgba(255,255,255,.08)';
    c.fillRect(bx, by, bw, bh);
    const exp = c.createLinearGradient(bx, 0, bx + bw, 0);
    exp.addColorStop(0, cyan);
    exp.addColorStop(1, rc);
    c.fillStyle = exp;
    c.shadowColor = cyan;
    c.shadowBlur = 16;
    c.fillRect(bx, by, Math.max(4, bw * info.pct / 100), bh);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(230,241,255,.75)';
    c.font = '500 26px ' + CARD_MONO;
    c.fillText(fmtNum.format(info.into) + ' / ' + fmtNum.format(info.needed) + ' EXP  ·  ' +
               fmtNum.format(info.xp) + ' EXP en total', W / 2, 590);

    // Cuatro cifras.
    const cifras = [
      ['RACHA', '◈ ' + St.dayStreak(todayKey) + ' d'],
      ['REGISTRO', '✎ ' + St.activityStreak(todayKey) + ' d'],
      ['HOY', day.done + '/' + day.total + (nota && day.done ? ' · ' + nota.letter : '')],
      ['LOGROS', S.getGame().achievements.length + '/' + St.ACHIEVEMENTS.length]
    ];
    cifras.forEach(function (s, i) {
      const x = 150 + (i % 2) * 400, y = 640 + Math.floor(i / 2) * 120;
      c.fillStyle = 'rgba(70,220,255,.06)';
      c.fillRect(x, y, 380, 100);
      c.strokeStyle = 'rgba(70,220,255,.25)';
      c.lineWidth = 2;
      c.strokeRect(x, y, 380, 100);
      c.textAlign = 'left';
      c.fillStyle = 'rgba(70,220,255,.7)';
      c.font = '600 20px ' + CARD_MONO;
      espaciar(5);
      c.fillText(s[0], x + 24, y + 38);
      espaciar(0);
      c.fillStyle = '#e6f1ff';
      c.font = '700 36px ' + CARD_MONO;
      c.fillText(s[1], x + 24, y + 80);
    });

    // Atributos con su letra.
    St.attributes(todayKey).forEach(function (a, i) {
      const y = 920 + i * 62;
      const g = St.attrGrade(a.value);
      const gc = GRADE_COLORS[g];
      c.textAlign = 'left';
      c.fillStyle = cyan;
      c.font = '700 30px ' + CARD_MONO;
      c.fillText(a.code, 150, y + 30);
      c.strokeStyle = gc;
      c.lineWidth = 2;
      c.strokeRect(250, y, 44, 38);
      c.fillStyle = gc;
      c.font = '800 26px ' + CARD_MONO;
      c.textAlign = 'center';
      c.fillText(g, 272, y + 29);
      c.fillStyle = 'rgba(255,255,255,.08)';
      c.fillRect(320, y + 12, 500, 14);
      const ag = c.createLinearGradient(320, 0, 820, 0);
      ag.addColorStop(0, cyan);
      ag.addColorStop(1, '#a78bfa');
      c.fillStyle = ag;
      c.fillRect(320, y + 12, Math.max(3, 500 * a.value / 100), 14);
      c.textAlign = 'right';
      c.fillStyle = '#e6f1ff';
      c.font = '700 30px ' + CARD_MONO;
      c.fillText(String(a.value), 930, y + 30);
    });

    // Pie.
    c.textAlign = 'center';
    c.fillStyle = 'rgba(230,241,255,.55)';
    c.font = '500 24px ' + CARD_MONO;
    espaciar(3);
    c.fillText(U.formatShort(U.fromKey(todayKey)) + ' ' + todayKey.slice(0, 4) + '  ·  HÁBITOS', W / 2, 1245);
    espaciar(0);
    return cv;
  }

  /** De data URL a Blob sin esperar a nada (toBlob es asíncrono). */
  function dataUrlToBlob(url) {
    const partes = url.split(',');
    const bin = atob(partes[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: 'image/png' });
  }

  function shareStatusCard(todayKey) {
    let blob;
    try { blob = dataUrlToBlob(drawStatusCard(todayKey).toDataURL('image/png')); }
    catch (e) { toast('No se pudo crear la tarjeta.', { type: 'error', icon: '⚠️' }); return; }
    const nombre = 'jugador-' + todayKey + '.png';

    const descargar = function () {
      const url = URL.createObjectURL(blob);
      const a = el('a', { href: url, download: nombre });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('Tarjeta guardada: ' + nombre + ', en tu carpeta de descargas.', { type: 'success', icon: '🪪' });
    };

    const tactil = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (tactil && navigator.share && navigator.canShare && typeof File === 'function') {
      const file = new File([blob], nombre, { type: 'image/png' });
      let vale = false;
      try { vale = navigator.canShare({ files: [file] }); } catch (e) { vale = false; }
      if (vale) {
        navigator.share({ files: [file] }).catch(function (err) {
          if (err && err.name === 'AbortError') return;      // cerró el menú
          descargar();
        });
        return;
      }
    }
    descargar();
  }

  /* ── Análisis del hábito (2.10.6) ─────────────────────────
     Al abrir la ficha de un hábito por primera vez en el día, la línea de
     escaneo la recorre y sale el sello «ANÁLISIS COMPLETADO · RANGO B».
     La letra se queda junto al nombre. Va con el interruptor de la
     transición entre pantallas. La lista de los ya analizados hoy es de
     este dispositivo y va aparte de tus datos. ─────────────────────── */

  const ANALYSIS_KEY = 'habitTracker.analyzed';

  function habitGradeOf(habit, todayKey) {
    const rate = St.habitRate(habit, todayKey, 30);
    if (!rate.total) return null;
    return { letter: St.attrGrade(rate.pct), pct: rate.pct };
  }

  function analyzeHabit(habit, todayKey) {
    const sello = els.habitAnalysis;
    sello.hidden = true;
    sello.classList.remove('is-in', 'is-out');
    const nota = habitGradeOf(habit, todayKey);
    if (!nota || !S.getSettings().sysScan || !motionOk()) return;

    let hechos = {};
    try { hechos = JSON.parse(localStorage.getItem(ANALYSIS_KEY)) || {}; } catch (e) { hechos = {}; }
    if (hechos.d !== todayKey) hechos = { d: todayKey, ids: [] };
    if (hechos.ids.indexOf(habit.id) >= 0) return;
    hechos.ids.push(habit.id);
    try { localStorage.setItem(ANALYSIS_KEY, JSON.stringify(hechos)); } catch (e) { /* da igual */ }

    // La línea de escaneo la lanza el cambio de pantalla; el sello sale
    // cuando ha pasado.
    scanView();
    sello.dataset.grade = nota.letter;
    const texto = 'Análisis completado · Rango ' + nota.letter;
    setTimeout(function () {
      sello.hidden = false;
      void sello.offsetWidth;
      sello.classList.add('is-in');
      typeText(sello, texto, 0, [], S.getSettings().sysSound, 25);
    }, 420);
    setTimeout(function () { sello.classList.add('is-out'); }, 420 + 2600);
    setTimeout(function () { sello.hidden = true; sello.classList.remove('is-in', 'is-out'); }, 420 + 3000);
  }

  /* ── Novedades del Sistema (2.10.6) ───────────────────────
     La primera vez que se abre una versión nueva, una ventana con lo que
     trae. La última vista se apunta en este dispositivo. ─────────────── */

  const SEEN_VERSION_KEY = 'habitTracker.seenVersion';

  // Lo nuevo de cada versión, para la ventana. Solo hace falta la actual.
  const CHANGELOG = {
    '2.23.0': [
      ['◈', 'Tu nombre de jugador: el Sistema te saluda por tu nombre (Estilo del Sistema)'],
      ['♥', 'Daño en el HP: al caer, la barra tiembla y sale volando «−25 HP»'],
      ['◆', 'Rareza de misión: el borde de cada tarjeta, del color de su dificultad'],
      ['◯', 'Apertura de portal al abrir tu estado o el Sistema']
    ],
    '2.22.0': [
      ['▤', 'Vista «Misión diaria»: Hoy como una sola ventana del Sistema (Ajustes → La pantalla Hoy)'],
      ['◈', 'Iconos y fuente del Sistema, cada uno con su interruptor'],
      ['✦', 'Materialización: las tarjetas se proyectan al cambiar de pestaña']
    ],
    '2.21.0': [
      ['📜', 'Juramentos: promete N días de un hábito, con EXP en juego'],
      ['⬆', 'Evolución de misión: a los 60 días de racha, el hábito puede subir de dificultad'],
      ['☠', 'Dificultad del Sistema: Normal, Difícil o Pesadilla'],
      ['📖', 'Crónica del jugador, ascensos fieles a la realidad y hábitos dormidos en las ausencias']
    ],
    '2.20.0': [
      ['✉', 'Bandeja del Sistema: las últimas 30 ventanas, para releerlas cuando quieras']
    ],
    '2.19.0': [
      ['✈', 'Las ausencias congelan todo: nada sube solo (y se reajusta la ausencia en curso)'],
      ['⚔', 'Prueba de ascenso: cada rango nuevo hay que ganárselo con días perfectos'],
      ['▣', 'Ajustes → Ventanas del Sistema: cada una con ▶ y su interruptor'],
      ['☠', 'Panel de amenazas en el Sistema, con tendencia y el día que más te ganan']
    ],
    '2.18.0': [
      ['☾', 'Ejército de sombras: 30 días de racha y el hábito se une a tu ejército'],
      ['☠', 'Rango de amenaza en cada hábito a evitar, de E a S, y «Enemigo debilitado»']
    ],
    '2.17.0': [
      ['?', 'Guía del Sistema: cada mecánica explicada y cómo vas tú en ella'],
      ['✝', 'Resurrección: pierde una racha de 14+ días y recupérala con 3 días perfectos'],
      ['🔥', 'El aura arde más (y en cian) con Disciplina o Concentración']
    ],
    '2.16.1': [
      ['◈', 'El saludo del Sistema sale al arrancar, tras «Sincronizando con el jugador…»']
    ],
    '2.16.0': [
      ['☠', 'Zona de penalización: el desierto rojo con la cuenta atrás tras cada castigo'],
      ['🔥', 'Aura del jugador en la chapa del nivel, según tu racha y tus estados'],
      ['⚔', 'Rivales (tú hace 30 días, 3, 6 y 9 meses) y enemigos derrotados']
    ],
    '2.15.0': [
      ['⚔', 'Estados alterados: lo que hiciste ayer sube o baja la EXP de hoy'],
      ['▤', 'Barra HUD en Hoy con tu EXP del día'],
      ['⚠', 'Aviso de racha en peligro, saludo del Sistema y la estatua si ayer fallaste'],
      ['🎨', 'Temas de color, eligiendo en qué pestañas se aplican']
    ],
    '2.14.0': [
      ['✓', 'Tareas sueltas en Hoy: cosas de una vez, +10 EXP cada una (hasta 5 al día)'],
      ['🕖', 'La ficha de cada hábito dice a qué hora sueles cumplirlo'],
      ['▤', 'La cabecera se encoge al bajar y hay rejilla mini en Hoy (Ajustes → La pantalla Hoy)']
    ],
    '2.13.4': [
      ['♥', 'HP (vida) y MP (maná) sobre 100: HP baja con cada fallo y MP sube con cada hábito cumplido']
    ],
    '2.13.3': [
      ['🔥', 'Llamas de maná con profundidad: más fuego desenfocado al fondo y líneas de energía delante']
    ],
    '2.13.2': [
      ['♪', 'El sonido de subir de nivel y de cumplir un hábito, la mitad de largo'],
      ['🔥', 'Llamas de maná más de fondo: tenues y más lentas']
    ],
    '2.13.1': [
      ['♪', 'Cada hábito cumplido suena como una subida de nivel (Ajustes → Sonidos)'],
      ['🔥', 'Llamas de maná: hilos de fuego azul en tu estado y al arrancar']
    ],
    '2.13.0': [
      ['♥', 'Barras de HP y MP: en la cabecera, en tu estado y al arrancar'],
      ['☠', 'HP a cero: castigo mayor, con toda tu lista y la estatua'],
      ['♪', 'Ajustes → Sonidos: cada uno con su interruptor y ▶ para escucharlo']
    ],
    '2.12.0': [
      ['S', 'Cada hábito tiene su rango, de E a S, según su racha'],
      ['✦', 'La EXP vuela a la chapa con estela y las cifras suben contando'],
      ['·', 'Polvo de maná en la ventana de estado y en el arranque'],
      ['✚', '«Nueva misión registrada» al crear un hábito'],
      ['📌', 'Ajustes: resumen de cada apartado y chincheta para fijarlo arriba']
    ],
    '2.11.2': [
      ['♪', 'Vuelven los sonidos: «Okiro», ventanas y subida de nivel, sin retraso'],
      ['☰', 'Al encender Sonido del Sistema en Ajustes, suena para comprobarlo']
    ],
    '2.11.1': [
      ['☺', 'La estatua aparece sola antes del aviso de castigo'],
      ['♪', 'Sonidos al instante y a la par con las ventanas y el despertar'],
      ['✕', 'Sin «tic» de letras ni pitidos: solo los sonidos de Solo Leveling']
    ],
    '2.11.0': [
      ['⚠', 'Misión de castigo: al fallar hábitos a evitar, un castigo físico con cuenta atrás'],
      ['♪', 'Sonidos del Sistema: «Okiro» al despertar, subida de nivel y ventanas'],
      ['☺', 'La estatua vigila tus castigos'],
      ['☰', 'Ajustes → Misión de castigo: cuándo salta, tiempo, EXP y tu lista de castigos']
    ],
    '2.10.7': [
      ['◈', 'La racha de la cabecera brilla a los 7, 30 y 100 días'],
      ['★', 'Días perfectos (S) con borde dorado en el calendario'],
      ['▲', 'El calendario marca los días en que subiste de nivel o de rango'],
      ['⚡', 'Destello cian al cumplir un hábito'],
      ['✦', 'Días con el Sistema en el arranque, el estado y la tarjeta']
    ],
    '2.10.6': [
      ['◈', 'Penalización por perder la racha: en el Sistema, sola o con un botón'],
      ['▣', 'Análisis del hábito: su rango al abrir la ficha'],
      ['☰', 'Ajustes plegables, apartado por apartado'],
      ['✦', 'Esta ventana: las novedades de cada versión']
    ]
  };

  /** Enseña las novedades si esta versión aún no se había abierto aquí. */
  function showUpdateNotes() {
    let vista = null;
    try { vista = localStorage.getItem(SEEN_VERSION_KEY); } catch (e) { return false; }
    if (vista === U.version) return false;
    try { localStorage.setItem(SEEN_VERSION_KEY, U.version); } catch (e) { /* da igual */ }
    const notas = CHANGELOG[U.version];
    if (!notas) return false;
    if (!motionOk()) {
      toast('Actualizado a la versión ' + U.version + '.', { icon: '✦' });
      return true;
    }
    openSysWindow({
      kind: 'update',
      id: 'update',
      title: 'Actualización del Sistema',
      big: 'v' + U.version,
      chip: notas.length === 1 ? '1 novedad' : notas.length + ' novedades',
      hint: 'Toca para cerrar.',
      list: notas.map(function (n) { return { icon: n[0], text: n[1], xp: '' }; }),
      duration: 8000,
      confetti: false
    });
    return true;
  }

  /* ── Misión de castigo (2.11.0) ───────────────────────────
     La ventana con la estatua al saltar y al no cumplirse, la verde al
     cumplirla, y la barra roja con la cuenta atrás mientras está activa. */

  /** "40 sentadillas" (o el texto tal cual si no lleva cantidad). */
  function punishLabel(m) {
    return (m.reps ? m.reps + ' ' : '') + m.task;
  }

  function clockMs(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function showPunish(m, k, xp) {
    const mins = Math.round((m.deadline - m.at) / 60000);
    if (!motionOk()) {
      toast('Misión de castigo: ' + punishLabel(m) + ' en ' + mins + ' min, o −' + xp + ' EXP.',
            { type: 'error', icon: '⚠️', duration: 9000 });
      openPenaltyZone();
      return;
    }
    openSysWindow({
      kind: 'punish',
      statue: true,                       // la estatua sola, antes (2.11.1)
      img: true,
      id: 'punish',
      title: 'Misión de castigo',
      big: punishLabel(m).toUpperCase(),
      chip: 'Tiempo: ' + mins + ':00' + (k > 1 ? ' · castigo ×' + k : ''),
      hint: 'Si no lo cumples a tiempo: −' + xp + ' EXP. Al terminar, pulsa «Cumplida» en la barra roja.',
      duration: 7000,
      confetti: false,
      onClose: openPenaltyZone            // y luego, la zona de penalización (2.16.0)
    });
  }

  /**
   * Castigo mayor (2.13.0): HP a cero, has caído en todos tus hábitos a
   * evitar. La estatua (más intensa) y toda tu lista de castigos de una vez.
   */
  function showPunishMajor(m, xp, items) {
    const mins = Math.round((m.deadline - m.at) / 60000);
    if (!motionOk()) {
      toast('HP agotado. Castigo mayor: ' + items.join(', ') + ' en ' + mins + ' min, o −' + xp + ' EXP.',
            { type: 'error', icon: '☠', duration: 12000 });
      openPenaltyZone();
      return;
    }
    openSysWindow({
      kind: 'punish',
      statue: 'major',
      img: true,
      id: 'major',
      title: 'HP agotado',
      big: 'CASTIGO MAYOR',
      chip: 'Tiempo: ' + mins + ':00 · −' + xp + ' EXP',
      list: items.map(function (t) { return { icon: '✦', text: t }; }),
      hint: 'Has caído en todos tus hábitos a evitar. Cúmplelo entero antes de que acabe el tiempo y pulsa «Cumplida».',
      duration: 9000,
      confetti: false,
      onClose: openPenaltyZone
    });
  }

  function showPunishResult(m, ok, xp) {
    if (!motionOk()) {
      toast(ok ? 'Castigo superado: ' + punishLabel(m) + '. Sin penalización.'
               : 'Castigo no cumplido: −' + xp + ' EXP.', { type: ok ? 'success' : 'error', icon: ok ? '✓' : '⚠️' });
      return;
    }
    openSysWindow(ok ? {
      kind: 'refund',
      soundKind: 'punishok',              // suena con el de castigo (2.13.0)
      id: 'punishend',
      title: 'Castigo superado',
      big: 'Sin penalización',
      chip: punishLabel(m),
      hint: 'El Sistema reconoce tu esfuerzo.',
      duration: 3200,
      confetti: false
    } : {
      kind: 'punish',
      statue: true,
      img: true,
      id: 'punishend',
      title: 'Castigo no cumplido',
      big: xp ? '−' + fmtNum.format(xp) + ' EXP' : 'Sin EXP que quitar',
      chip: punishLabel(m),
      hint: 'Se acabó el tiempo.',
      duration: 4600,
      confetti: false
    });
  }

  /* ── Aviso en el icono de la app (2.12.0) ─────────────────
     Con la app instalada y si el sistema lo admite (Badging API: Windows,
     macOS, ChromeOS e iPhone; Chrome para Android, de momento, no): los
     hábitos que faltan hoy, o solo un punto si hay un castigo en marcha.
     Solo se toca el icono cuando cambia lo que tiene que enseñar. ──────── */
  let badgeShown = null;

  function syncAppBadge(todayKey) {
    if (!navigator.setAppBadge || !navigator.clearAppBadge) return;
    const s = S.getSettings();
    let quiere = 'none';
    if (s.appBadge) {
      if (S.getActivePunish().length) quiere = 'flag';
      else {
        const d = St.dayStats(todayKey || U.todayKey());
        const faltan = Math.max(0, d.total - d.done);
        if (faltan) quiere = String(faltan);
      }
    }
    if (quiere === badgeShown) return;
    badgeShown = quiere;
    try {
      const p = quiere === 'none' ? navigator.clearAppBadge()
              : quiere === 'flag' ? navigator.setAppBadge()
              : navigator.setAppBadge(Number(quiere));
      if (p && p.catch) p.catch(function () { /* sin permiso o sin instalar: nada */ });
    } catch (e) { /* no lo admite */ }
  }

  /* ── «Nueva misión registrada» (2.12.0) ───────────────────
     Al crear un hábito: su nombre, lo que da de EXP y el atributo al que
     suma, como una misión nueva del Sistema. ─────────────────────────── */
  const ATTR_OF_CATEGORY = {
    fisico: ['VIT', 'Vitalidad'], evitar: ['AGI', 'Agilidad'],
    aprendizaje: ['INT', 'Inteligencia'], mental: ['SEN', 'Concentración']
  };

  function showNewHabit(habit) {
    const avoid = St.isAvoid(habit);
    const hoy = U.todayKey();
    let chip;
    if (avoid) {
      const next = St.nextAvoidMilestone(habit, hoy);
      chip = next ? '+' + next.milestone.xp + ' EXP a los ' + (next.left + St.currentStreak(habit, hoy)) + ' días sin caer'
                  : 'EXP por días sin caer';
    } else {
      chip = '+' + St.habitXp(habit, hoy) + ' EXP al cumplirlo';
    }
    const attr = S.getState().trainingHabitId === habit.id ? ['STR', 'Fuerza'] : ATTR_OF_CATEGORY[habit.category];
    const dias = habit.activeDays.length === 7 ? 'todos los días'
      : habit.activeDays.length + (habit.activeDays.length === 1 ? ' día' : ' días') + ' por semana';
    const hint = (attr ? 'Suma a ' + attr[1] + ' (' + attr[0] + ')' : 'Sin categoría: no suma a ningún atributo') +
                 ' · Toca ' + dias + '.';
    if (!motionOk()) {
      toast('Nueva misión registrada: ' + habit.name + '. ' + chip + '.', { type: 'success', icon: '✦' });
      return;
    }
    openSysWindow({
      kind: 'newhabit',
      id: 'newhabit',
      title: 'Nueva misión registrada',
      big: habit.icon + ' ' + habit.name,
      chip: chip,
      hint: hint,
      duration: 3800,
      confetti: false
    });
  }

  /** La barra roja: la misión que antes caduca, su cuenta atrás y cuántas más hay. */
  function renderPunishBar(activas, now) {
    syncAppBadge();                       // el punto del icono si hay castigo (2.12.0)
    const hay = activas.length > 0;
    els.punishBar.hidden = !hay;
    document.body.classList.toggle('has-punish', hay);
    renderPenaltyZone(activas, now);      // la zona, si está abierta (2.16.0)
    if (!hay) return;
    const m = activas[0].m;
    const queda = m.deadline - now;
    els.punishTag.textContent = (m.major ? 'Castigo mayor' : 'Misión de castigo') +
      (activas.length > 1 ? ' · +' + (activas.length - 1) + ' más' : '');
    els.punishBar.classList.toggle('is-major', !!m.major);
    els.punishTask.textContent = punishLabel(m);
    els.punishTime.textContent = clockMs(queda);
    els.punishBar.dataset.urgent = queda < 120000 ? 'true' : 'false';
  }

  /* ── Zona de penalización (2.16.0) ────────────────────────
     Tras la ventana de un castigo (normal o mayor), la pantalla entera se
     vuelve un desierto rojo con la cuenta atrás en grande, hasta cumplirlo o
     quedarse sin tiempo. Se puede minimizar: queda la barra roja, y tocarla
     (fuera de «Cumplida») la vuelve a abrir. Se cierra sola sin castigos. */
  let pzOpen = false;

  function openPenaltyZone() {
    if (!S.getSettings().punishZone) return;
    const activas = S.getActivePunish();
    if (!activas.length) return;
    if (!els.pzSand.firstChild) {
      for (let i = 0; i < 26; i++) {
        const g = el('span');
        g.style.setProperty('--y', (40 + Math.random() * 58).toFixed(1) + '%');
        g.style.setProperty('--d', (2.5 + Math.random() * 4).toFixed(1) + 's');
        g.style.setProperty('--delay', (-Math.random() * 6).toFixed(1) + 's');
        g.style.setProperty('--s', (1 + Math.random() * 2.2).toFixed(1) + 'px');
        els.pzSand.appendChild(g);
      }
    }
    pzOpen = true;
    els.penaltyZone.hidden = false;
    void els.penaltyZone.offsetWidth;
    els.penaltyZone.classList.add('is-open');
    document.body.classList.add('has-zone');
    renderPenaltyZone(activas, Date.now());
    try { els.btnPzDone.focus({ preventScroll: true }); } catch (e) { /* nada */ }
  }

  function closePenaltyZone() {
    if (!pzOpen) return;
    pzOpen = false;
    els.penaltyZone.classList.remove('is-open');
    document.body.classList.remove('has-zone');
    setTimeout(function () { if (!pzOpen) els.penaltyZone.hidden = true; }, 300);
  }

  function renderPenaltyZone(activas, now) {
    if (!pzOpen) return;
    if (!activas.length) { closePenaltyZone(); return; }
    const m = activas[0].m;
    const queda = m.deadline - now;
    const xp = m.major ? S.getSettings().punishXp * 2 : S.getSettings().punishXp;
    els.penaltyZone.classList.toggle('is-major', !!m.major);
    els.penaltyZone.dataset.urgent = queda < 120000 ? 'true' : 'false';
    els.pzTitle.textContent = m.major ? 'Zona de penalización · Castigo mayor' : 'Zona de penalización';
    els.pzTime.textContent = clockMs(queda);
    const partes = m.major ? m.task.split(' + ') : [];
    els.pzTask.hidden = !!m.major;
    els.pzTask.textContent = m.major ? '' : punishLabel(m).toUpperCase();
    if (els.pzList.childElementCount !== partes.length) {
      els.pzList.textContent = '';
      partes.forEach(function (t) { els.pzList.appendChild(el('li', { text: t })); });
    }
    els.pzList.hidden = !partes.length;
    els.pzMore.textContent = activas.length > 1 ? 'Y ' + (activas.length - 1) + (activas.length === 2 ? ' castigo más' : ' castigos más') + ' después.' : '';
    els.pzHint.textContent = 'Cúmplelo antes de que el tiempo llegue a cero y pulsa «Cumplida». Si no: −' + xp + ' EXP.';
  }

  /* ── Aura del jugador (2.16.0) ────────────────────────────
     La chapa del nivel desprende llamas según tu estado: azul desde 7 días
     de racha ◈, morada desde 30, dorada desde 100; gris y apagada si hoy
     arrastras Fatiga o Herido. Sin racha ni estados malos, nada. */
  /* Desde la 2.17.0 los estados buenos (Disciplina, Concentración) la
     avivan: más brillo y chispas cian. Sin racha de 7, un estado bueno ya
     enciende un aura cian propia. */
  function auraOf(todayKey) {
    if (!S.getSettings().aura) return '';
    const estados = St.buffsOf(todayKey);
    if (estados.some(function (b) { return !b.good; })) return 'weak';
    const r = St.dayStreak(todayKey);
    const tramo = r >= 100 ? 'gold' : r >= 30 ? 'monarch' : r >= 7 ? 'blue' : '';
    return tramo || (estados.some(function (b) { return b.good; }) ? 'cyan' : '');
  }

  function paintAura(todayKey) {
    const a = auraOf(todayKey);
    els.levelBadge.dataset.aura = a;
    els.levelBadge.dataset.auraBoost = a && a !== 'weak' &&
      St.buffsOf(todayKey).some(function (b) { return b.good; }) ? 'on' : 'off';
    if (!a || els.levelAura.firstChild) return;
    for (let i = 0; i < 9; i++) {
      const f = el('span');
      f.style.setProperty('--x', (4 + i * 11.5 + Math.random() * 4).toFixed(1) + '%');
      f.style.setProperty('--h', Math.round(14 + Math.random() * 14) + 'px');
      f.style.setProperty('--d', (1.1 + Math.random() * 0.9).toFixed(2) + 's');
      f.style.setProperty('--delay', (-Math.random() * 2).toFixed(2) + 's');
      els.levelAura.appendChild(f);
    }
  }

  /* ── Rango de amenaza y ejército de sombras (2.18.0) ──────── */

  function showThreatDown(habit, antes, t) {
    if (!motionOk()) {
      toast('Enemigo debilitado: ' + habit.name + ', amenaza ' + antes + ' → ' + t.letter + '.', { type: 'achievement', icon: '☠' });
      return;
    }
    openSysWindow({
      kind: 'threat',
      id: 'threat',
      title: 'Enemigo debilitado',
      big: antes + ' → ' + t.letter,
      chip: habit.icon + ' ' + habit.name,
      hint: 'Ahora te gana el ' + t.pct + ' % de los días. Sigue así hasta dejarlo en E.',
      duration: 4200
    });
  }

  function showShadowExtract(habit) {
    const enemigo = St.isAvoid(habit);
    if (!motionOk()) {
      toast('Extracción de sombra: ' + habit.name + ' se une a tu ejército.', { type: 'achievement', icon: '☾', duration: 7000 });
      return;
    }
    openSysWindow({
      kind: 'shadow',
      glitch: true,
      id: 'shadow',
      title: 'Extracción de sombra',
      big: '¡Levántate!',
      chip: habit.icon + ' ' + habit.name,
      hint: (enemigo ? '30 días sin que te gane: el enemigo vencido' : '30 días de racha: el hábito') +
            ' se une a tu ejército. Ponle nombre en tu ventana de estado.',
      duration: 6500
    });
  }

  function showShadowExtractMany(habits) {
    if (!motionOk()) {
      toast('Extracción de sombras: ' + habits.map(function (h) { return h.name; }).join(', ') + ' se unen a tu ejército.',
            { type: 'achievement', icon: '☾', duration: 8000 });
      return;
    }
    openSysWindow({
      kind: 'shadow',
      glitch: true,
      id: 'shadow',
      title: 'Extracción de sombras',
      big: '¡Levantaos!',
      chip: habits.length + ' sombras se unen a tu ejército',
      list: habits.map(function (h) { return { icon: h.icon, text: h.name, xp: '☾' }; }),
      hint: '30 días de racha cada una. Ponles nombre en tu ventana de estado.',
      duration: 7500
    });
  }

  function showShadowRise(habit, nombre) {
    if (!motionOk()) {
      toast('La sombra ' + (nombre || 'de ' + habit.name) + ' se levanta otra vez.', { type: 'achievement', icon: '☾' });
      return;
    }
    openSysWindow({
      kind: 'shadow',
      id: 'shadow',
      title: 'La sombra se levanta',
      big: nombre || habit.name,
      chip: habit.icon + ' ' + habit.name + ' · 7 días de racha',
      hint: 'Vuelve a tu ejército.',
      duration: 4200
    });
  }

  /** El ejército en la ventana de estado: nombre (✎ para cambiarlo), hábito, grado y si está en pie. */
  function renderShadows(todayKey) {
    const box = els.stShadows;
    box.textContent = '';
    box.hidden = !S.getSettings().shadows;
    if (box.hidden) return;
    const sombras = S.getGame().shadows;
    const lista = S.getHabits(true).filter(function (h) { return sombras[h.id] && !isHiddenHabit(h); });
    const enPie = lista.filter(function (h) { return !sombras[h.id].fallen; }).length;
    box.appendChild(el('p', { class: 'shadows__title',
      text: 'Ejército de sombras · ' + (lista.length ? enPie + ' en pie' + (lista.length > enPie ? ' · ' + (lista.length - enPie) + ' caídas' : '') : 'vacío') }));
    if (!lista.length) {
      box.appendChild(el('p', { class: 'shadows__none', text: 'Llega a 30 días de racha en un hábito (o 30 sin caer en uno a evitar) para extraer tu primera sombra.' }));
      return;
    }
    lista.forEach(function (h) {
      const sh = sombras[h.id];
      const row = el('div', { class: 'shadow', 'data-fallen': sh.fallen ? 'true' : 'false' });
      row.appendChild(el('span', { class: 'shadow__icon', 'aria-hidden': 'true', text: h.icon }));
      const txt = el('span', { class: 'shadow__txt' });
      if (renaming === h.id) {
        txt.appendChild(el('input', { class: 'input shadow__input', type: 'text', maxlength: '24', value: sh.name,
          placeholder: 'Nombre de la sombra', 'data-id': h.id, 'aria-label': 'Nombre de la sombra de ' + h.name }));
      } else {
        txt.appendChild(el('span', { class: 'shadow__name', text: sh.name || 'Sin nombre' }));
      }
      txt.appendChild(el('span', { class: 'shadow__meta', text: h.name + ' · ' + St.shadowGrade(h, todayKey) +
        (sh.fallen ? ' · caída (7 días de racha para levantarla)' : ' · en pie') }));
      row.appendChild(txt);
      if (renaming !== h.id) {
        row.appendChild(el('button', { type: 'button', class: 'shadow__edit', 'data-shadow-rename': h.id,
          'aria-label': 'Poner nombre a la sombra de ' + h.name, title: 'Poner nombre', text: '✎' }));
      }
      box.appendChild(row);
    });
    if (renaming) {
      const inp = $('.shadow__input', box);
      if (inp) { inp.focus(); inp.select(); }
      renaming = null;
    }
  }

  let renaming = null;
  function renameShadow(habitId) {
    renaming = habitId;
    renderShadows(U.todayKey());
  }

  /* ── Prueba de ascenso (2.19.0) ───────────────────────────── */

  function showTrialStart(rank, need) {
    if (!motionOk()) {
      toast('Prueba de ascenso a ' + rank.letter + ': ' + need + ' días perfectos en 7.', { icon: '⚔', duration: 8000 });
      return;
    }
    openSysWindow({
      id: 'trial', kind: 'trial', glitch: true,
      title: 'Prueba de ascenso',
      big: 'Rango ' + rank.letter,
      chip: need + ' días perfectos en 7 días',
      hint: 'Tu nivel ya lo permite, pero el Sistema quiere pruebas. Los días de ausencia o sin nada que hacer no gastan la prueba.',
      duration: 6500, confetti: false
    });
  }

  function showTrialPassed(rank) {
    const color = rankColor(rank.id);
    if (!motionOk()) {
      toast('Ascenso confirmado: rango ' + rank.letter + ' · ' + rank.name, { type: 'achievement', icon: '⬆', duration: 8000 });
      return;
    }
    openSysWindow({
      id: 'trial', kind: 'level', glitch: true,
      title: 'Ascenso confirmado',
      big: 'Rango ' + rank.letter,
      chip: 'Nuevo rango · ' + rank.letter + ' — ' + rank.name,
      chipColor: color,
      hint: 'Prueba superada. Te lo has ganado.',
      duration: 5200,
      confetti: color ? [color, lighten(color, .45), '#ffffff', color] : null
    });
  }

  function showTrialFailed(rank, need) {
    if (!motionOk()) {
      toast('Prueba de ascenso a ' + rank.letter + ' fallida. Mañana empieza otra.', { icon: '⚔' });
      return;
    }
    openSysWindow({
      id: 'trial', kind: 'penalty',
      title: 'Prueba fallida',
      big: 'Rango ' + rank.letter,
      chip: 'No llegaste a ' + need + ' días perfectos',
      hint: 'Mañana empieza otra prueba. El nivel no se pierde.',
      duration: 4600, confetti: false
    });
  }

  /** La línea de Hoy, la de la ventana de estado y la del HUD: cómo va la prueba. */
  function trialText(todayKey) {
    const t = S.getGame().rankTrial;
    if (!t) return '';
    const r = St.rankById(t.rank);
    if (!r) return '';
    if (t.from > todayKey) return 'Prueba de ascenso a ' + r.letter + ': empieza mañana (' + St.trialNeed(t.rank) + ' días perfectos en 7).';
    const p = St.trialProgress(t, todayKey);
    return 'Prueba de ascenso a ' + r.letter + ': ' + p.perfect + ' de ' + p.need + ' días perfectos · quedan ' +
      p.left + (p.left === 1 ? ' día' : ' días') + (t.tries > 1 ? ' · intento ' + t.tries : '');
  }

  function renderTrialNote(dateKey, todayKey) {
    const txt = dateKey === todayKey ? trialText(todayKey) : '';
    els.trialNote.hidden = !txt;
    els.trialNoteText.textContent = txt;
  }

  /* El reajuste de la 2.19.0, explicado una vez: lo que se restó de la
     ausencia y, si toca, que el rango queda pendiente de su prueba. */
  function showSystemFix(reajuste, rango) {
    const partes = [];
    if (reajuste) partes.push(reajuste.dias + ' días de ausencia congelados: −' + fmtNum.format(reajuste.xp) + ' EXP' +
      (reajuste.nivel < reajuste.nivelAntes ? ' (nivel ' + reajuste.nivelAntes + ' → ' + reajuste.nivel + ')' : ''));
    if (rango) partes.push('El rango ' + rango.held.letter + ' queda pendiente de su prueba: vuelves al ' + rango.back.letter);
    if (!motionOk()) { toast('Reajuste del Sistema. ' + partes.join('. ') + '.', { icon: '⚙', duration: 12000 }); return; }
    openSysWindow({
      id: 'fix', kind: 'penalty', glitch: true,
      title: 'Reajuste del Sistema',
      big: reajuste ? '−' + fmtNum.format(reajuste.xp) + ' EXP' : 'Rango en revisión',
      chip: rango ? 'Rango ' + rango.held.letter + ' → prueba de ascenso' : 'Ausencia congelada',
      list: partes.map(function (p) { return { icon: '◈', text: p }; }),
      hint: 'Desde la 2.19 una ausencia congela todo: nada sube solo. ' +
            (reajuste ? 'Se ha quitado lo que dieron esos días (hábitos, bonos, estados e hitos de evitar). ' : '') +
            (rango ? 'Recupera el rango superando su prueba.' : ''),
      duration: 12000, confetti: false
    });
  }

  /* ── Panel de amenazas (2.19.0) ───────────────────────────
     En el Sistema: tus enemigos de más a menos peligroso, con la tendencia
     contra los 30 días anteriores y el día de la semana en que más te ganan
     (últimos 90 días, si caíste al menos dos veces ese día). */
  const DIAS_SEMANA = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  function renderThreatPanel(todayKey) {
    const habits = visibleHabits(S.getHabits().filter(St.isAvoid));
    const filas = habits.map(function (h) {
      const ahora = St.threatOf(h, todayKey);
      const antes = St.threatOf(h, U.addDaysKey(todayKey, -30));
      const porDia = [0, 0, 0, 0, 0, 0, 0];
      for (let i = 1; i <= 90; i++) {
        const k = U.addDaysKey(todayKey, -i);
        if (k < h.createdAt) break;
        if (St.isActiveOn(h, k) && !St.isComplete(h, S.getLog(h.id, k))) porDia[U.fromKey(k).getDay()]++;
      }
      const max = Math.max.apply(null, porDia);
      return { h: h, t: ahora, prev: antes, dia: max >= 2 ? porDia.indexOf(max) : -1, veces: max };
    }).filter(function (x) { return x.t; })
      .sort(function (a, b) { return b.t.pct - a.t.pct; });

    els.threatCard.hidden = !S.getSettings().threat || !filas.length;
    if (els.threatCard.hidden) return;
    els.threatCount.textContent = String(filas.length);
    els.threatList.textContent = '';
    filas.forEach(function (x) {
      const li = el('li', { class: 'threat-row' });
      li.appendChild(el('span', { class: 'threat-badge threat-row__badge', 'data-threat': x.t.letter, text: '☠' + x.t.letter }));
      li.appendChild(el('span', { class: 'threat-row__icon', 'aria-hidden': 'true', text: x.h.icon }));
      const txt = el('span', { class: 'threat-row__txt' });
      txt.appendChild(el('span', { class: 'threat-row__name', text: x.h.name }));
      const dif = x.prev ? x.t.pct - x.prev.pct : null;
      txt.appendChild(el('span', { class: 'threat-row__meta', text: 'Te ganó el ' + x.t.pct + ' % de los últimos ' + x.t.days + ' días' +
        (x.dia >= 0 ? ' · sobre todo los ' + DIAS_SEMANA[x.dia] : '') }));
      li.appendChild(txt);
      li.appendChild(el('span', {
        class: 'threat-row__trend', 'data-trend': dif === null ? 'none' : dif > 0 ? 'up' : dif < 0 ? 'down' : 'same',
        title: dif === null ? 'Sin datos del mes anterior' : 'El mes anterior: ' + x.prev.pct + ' %',
        text: dif === null ? '—' : dif > 0 ? '▲ ' + dif : dif < 0 ? '▼ ' + Math.abs(dif) : '='
      }));
      els.threatList.appendChild(li);
    });
  }

  /* ── Juramentos, evolución y crónica (2.21.0) ─────────────── */

  function oathLine(o, todayKey) {
    const h = S.getHabit(o.h);
    if (!h) return '';
    const p = St.oathProgress(o, todayKey);
    return 'Juramento · ' + h.name + ': ' + p.count + ' de ' + o.days + ' días';
  }

  function renderOathNotes(dateKey, todayKey) {
    els.oathNotes.textContent = '';
    if (dateKey !== todayKey) return;
    S.getOaths().filter(function (o) { return o.status === 'active'; }).forEach(function (o) {
      const h = S.getHabit(o.h);
      if (!h || isHiddenHabit(h)) return;
      const d = el('div', { class: 'resurrect-note oath-note' });
      d.appendChild(el('span', { class: 'resurrect-note__icon', 'aria-hidden': 'true', text: '📜' }));
      d.appendChild(el('span', { text: oathLine(o, todayKey) }));
      els.oathNotes.appendChild(d);
    });
  }

  /** La tarjeta de la ficha: el juramento en curso, jurar uno nuevo y los pasados. */
  function renderHabitOaths(habit, todayKey) {
    const todos = S.getOaths().filter(function (o) { return o.h === habit.id; });
    const activo = todos.filter(function (o) { return o.status === 'active'; })[0];
    const activas = S.getOaths().filter(function (o) { return o.status === 'active'; }).length;
    els.oathCard.hidden = habit.archived;
    els.oathActive.textContent = activo
      ? '📜 En curso: ' + oathLine(activo, todayKey).replace('Juramento · ' + habit.name + ': ', '') +
        ' · cumplido +' + St.oathXp(activo.days) + ' EXP, roto −' + St.penaltyFor(Math.round(St.oathXp(activo.days) / 2)) + ' EXP.'
      : activas >= 3 ? 'Ya tienes 3 juramentos en curso: el máximo.'
      : 'Jura cumplirlo (o no caer, si es a evitar) un número de días. Cumplido, su EXP; roto, la mitad en contra y la estatua.';
    els.oathChoose.hidden = !!activo || activas >= 3;
    U.$$('[data-oath-days]', els.oathChoose).forEach(function (b) {
      b.textContent = b.dataset.oathDays + ' días · +' + St.oathXp(Number(b.dataset.oathDays));
    });
    els.oathHistory.textContent = '';
    todos.filter(function (o) { return o.status !== 'active'; }).slice(0, 8).forEach(function (o) {
      els.oathHistory.appendChild(el('li', { class: 'oath-past', 'data-status': o.status,
        text: (o.status === 'done' ? '✓ Cumplido' : '✕ Roto') + ' · ' + o.days + ' días · ' +
              U.formatShort(U.fromKey(o.from)) + (o.at ? ' → ' + U.formatShort(U.fromKey(o.at)) : '') +
              ' · ' + (o.status === 'done' ? '+' : '−') + o.xp + ' EXP' }));
    });
  }

  function showOathSworn(habit, days, xp, pen) {
    if (!motionOk()) { toast('Juramento sellado: ' + days + ' días · ' + habit.name + '.', { icon: '📜' }); return; }
    openSysWindow({ id: 'oath', kind: 'trial', title: 'Juramento sellado', big: days + ' días',
      chip: habit.icon + ' ' + habit.name, hint: 'Cumplido: +' + xp + ' EXP. Roto: −' + pen + ' EXP. El Sistema vigila.',
      duration: 5000, confetti: false });
  }

  function showOathResult(habit, o, ok, xp) {
    if (!motionOk()) {
      toast((ok ? 'Juramento cumplido: +' : 'Juramento roto: −') + xp + ' EXP · ' + habit.name, { icon: '📜', duration: 8000 });
      return;
    }
    openSysWindow(ok
      ? { id: 'oath', kind: 'goal', title: 'Juramento cumplido', big: '+' + fmtNum.format(xp) + ' EXP',
          chip: habit.icon + ' ' + habit.name + ' · ' + o.days + ' días', hint: 'Palabra cumplida. Queda grabado en tu crónica.', duration: 5200 }
      : { id: 'oath', kind: 'punish', statue: true, img: true, title: 'Juramento roto', big: xp ? '−' + fmtNum.format(xp) + ' EXP' : 'Sin EXP que quitar',
          chip: habit.icon + ' ' + habit.name + ' · ' + o.days + ' días', hint: 'Rompiste tu palabra. El Sistema no olvida.', duration: 5200, confetti: false });
  }

  function showEvolved(habit, antes, despues) {
    if (!motionOk()) { toast('La misión evolucionó: ' + habit.name + ' +' + antes + ' → +' + despues + ' EXP.', { icon: '⬆' }); return; }
    openSysWindow({ id: 'evolve', kind: 'level', glitch: true, title: 'La misión ha evolucionado',
      big: '+' + antes + ' → +' + despues + ' EXP', chip: habit.icon + ' ' + habit.name,
      hint: 'Desde mañana vale más. Lo dominado deja de ser un reto.', duration: 5000 });
  }

  /* La crónica: tus momentos clave, del más nuevo al más viejo. */
  const CHRON_ICON = { rank: '◆', shadow: '☾', resurrect: '✝', threat: '☠', oath: '📜', evolve: '⬆', record: '◈' };
  function renderChronicle() {
    const c = (S.getGame().chronicle || []).slice().reverse();
    els.chronCount.textContent = String(c.length);
    els.chronList.textContent = '';
    if (!c.length) {
      els.chronList.appendChild(el('li', { class: 'chron chron--empty', text: 'Aún no hay momentos clave: rangos confirmados, sombras, resurrecciones, juramentos y récords de racha aparecerán aquí.' }));
      return;
    }
    c.forEach(function (e) {
      const li = el('li', { class: 'chron', 'data-k': e.k });
      li.appendChild(el('span', { class: 'chron__icon', 'aria-hidden': 'true', text: CHRON_ICON[e.k] || '◈' }));
      li.appendChild(el('span', { class: 'chron__text', text: e.t }));
      li.appendChild(el('time', { class: 'chron__date', datetime: e.d, text: U.formatShort(U.fromKey(e.d)) +
        (U.fromKey(e.d).getFullYear() !== new Date().getFullYear() ? ' ' + U.fromKey(e.d).getFullYear() : '') }));
      els.chronList.appendChild(li);
    });
  }

  /* ── Bandeja del Sistema (2.20.0) ─────────────────────────
     Las últimas 30 ventanas, para releerlas. Van aparte de tus datos (una
     clave propia del navegador, como las misiones diarias): no engordan la
     copia de seguridad ni se mezclan entre ventanas. De cada una se guarda
     lo justo para volver a abrirla: tipo, título, cifra, etiqueta, frase y
     hasta 6 líneas de su lista. Las que salieron como aviso pequeño (por
     estar apagadas) cuentan como sin leer hasta que abres la bandeja. */
  const INBOX_KEY = 'habitTracker.inbox';
  const INBOX_MAX = 30;
  let inboxFilter = 'all';

  function inboxRead() {
    try {
      const a = JSON.parse(localStorage.getItem(INBOX_KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function inboxWrite(list) {
    try { localStorage.setItem(INBOX_KEY, JSON.stringify(list.slice(0, INBOX_MAX))); } catch (e) { /* sin sitio: no pasa nada */ }
  }

  function inboxAdd(w, comoAviso) {
    const corto = function (s, n) { return typeof s === 'string' ? s.slice(0, n) : ''; };
    const e = {
      t: Date.now(),
      id: corto(w.id, 20), kind: corto(w.kind, 20), grade: corto(w.grade, 2),
      title: corto(w.title, 60), big: corto(w.big, 60), chip: corto(w.chip, 80), hint: corto(w.hint, 200),
      list: (w.list || []).slice(0, 6).map(function (it) { return { icon: corto(it.icon, 4), text: corto(it.text, 60), xp: corto(it.xp, 12) }; }),
      unread: !!comoAviso
    };
    if (!e.list.length) delete e.list;
    if (!e.unread) delete e.unread;
    const lista = inboxRead();
    lista.unshift(e);
    inboxWrite(lista);
    syncInboxDot(lista);
    if (els.views && !els.views.progress.hidden) renderInbox();
  }

  function syncInboxDot(lista) {
    const n = (lista || inboxRead()).filter(function (e) { return e.unread; }).length;
    els.inboxDot.hidden = !n;
  }

  /** Grupo de una ventana, el mismo de Ajustes → Ventanas del Sistema. */
  function inboxGroup(id) {
    let g = 'avisos';
    WIN_TYPES.forEach(function (grupo, i) {
      grupo.items.forEach(function (x) {
        if (x.id === id) g = i === 3 ? 'castigos' : i === 2 ? 'avisos' : 'progreso';
      });
    });
    return g;
  }

  const INBOX_ICON = { level: '⬆', perfect: '★', daily: '◈', result: '▣', update: '⟳', attr: '◆', newhabit: '✚',
    goal: '🏁', milestone: '💧', rival: '⚔', shadow: '☾', threat: '☠', warn: '⚠', penalty: '⚠', refund: '↩',
    resurrect: '✝', punish: '☠', trial: '⚔' };
  const fmtInbox = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function renderInbox() {
    const todas = inboxRead();
    const lista = todas.filter(function (e) { return inboxFilter === 'all' || inboxGroup(e.id) === inboxFilter; });
    els.inboxCount.textContent = String(todas.length);
    U.$$('[data-inbox-filter]', els.inboxFilter).forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.inboxFilter === inboxFilter ? 'true' : 'false');
    });
    els.inboxList.textContent = '';
    els.inboxEmpty.hidden = lista.length > 0;
    els.btnInboxClear.hidden = !todas.length;
    lista.forEach(function (e) {
      const li = el('li');
      const b = el('button', { type: 'button', class: 'inbox-item' + (e.unread ? ' is-unread' : ''), 'data-inbox-t': String(e.t),
        'data-kind': e.kind, 'aria-label': 'Volver a abrir: ' + e.title + ', ' + e.big });
      b.appendChild(el('span', { class: 'inbox-item__icon', 'aria-hidden': 'true', text: INBOX_ICON[e.kind] || '◈' }));
      const txt = el('span', { class: 'inbox-item__txt' });
      txt.appendChild(el('span', { class: 'inbox-item__title', text: e.title }));
      txt.appendChild(el('span', { class: 'inbox-item__big', text: e.big + (e.chip ? ' · ' + e.chip : '') }));
      b.appendChild(txt);
      b.appendChild(el('span', { class: 'inbox-item__time', text: fmtInbox.format(new Date(e.t)) }));
      li.appendChild(b);
      els.inboxList.appendChild(li);
    });
  }

  /** Vuelve a abrir una ventana guardada, tal cual salió (sin volver a guardarla). */
  function replayInbox(t) {
    const e = inboxRead().filter(function (x) { return String(x.t) === String(t); })[0];
    if (!e) return;
    openSysWindow({ replay: true, id: e.id, kind: e.kind, grade: e.grade || null, title: e.title, big: e.big,
      chip: e.chip, hint: e.hint, list: e.list || [], duration: 6000, confetti: false });
  }

  function setInboxFilter(f) { inboxFilter = f; renderInbox(); }

  /** Al abrir la bandeja, los avisos pequeños pasan a leídos. */
  function markInboxRead() {
    const lista = inboxRead();
    if (!lista.some(function (e) { return e.unread; })) return;
    lista.forEach(function (e) { delete e.unread; });
    inboxWrite(lista);
    syncInboxDot(lista);
  }

  function clearInbox() {
    inboxWrite([]);
    syncInboxDot([]);
    renderInbox();
  }

  /* ── Ventanas del Sistema a la carta (2.19.0) ─────────────
     Cada tipo con su interruptor y un ▶ que la enseña de ejemplo. Apagada,
     sale como aviso pequeño. */
  const WIN_TYPES = [
    { group: 'Al abrir la app', items: [
      { id: 'update', name: 'Actualización del Sistema', desc: 'Las novedades de cada versión, la primera vez.',
        demo: { kind: 'update', title: 'Actualización del Sistema', big: 'v2.19.0', chip: '3 novedades', hint: 'Ejemplo.', list: [{ icon: '◈', text: 'Una novedad' }] } },
      { id: 'noolvida', name: 'El Sistema no olvida', desc: 'La estatua si ayer caducó un castigo.',
        demo: { kind: 'punish', statue: true, img: true, title: 'El Sistema no olvida', big: '−25 EXP', chip: 'Ayer: 20 flexiones', hint: 'Ejemplo.' } },
      { id: 'result', name: 'Resultado del día', desc: 'La nota de ayer y lo que ganaste.',
        demo: { kind: 'result', grade: 'A', title: 'Resultado del día', big: 'Rango A', chip: '+240 EXP', hint: 'Ejemplo.' } },
      { id: 'daily', name: 'Misiones diarias', desc: 'Lo que te falta hoy y la EXP en juego.',
        demo: { kind: 'daily', title: 'Misiones diarias', big: '+340 EXP', chip: '9 misiones disponibles', hint: 'Ejemplo.', list: [{ icon: '🧘', text: 'Meditar', xp: '+25' }] } }
    ] },
    { group: 'Progreso', items: [
      { id: 'level', name: 'Subida de nivel', desc: 'Cada vez que subes de nivel.',
        demo: { kind: 'level', title: 'Subida de nivel', big: 'Nivel 14', chip: '', hint: 'Rango D · Aprendiz' } },
      { id: 'trial', name: 'Prueba de ascenso', desc: 'Empieza, se supera o se falla una prueba de rango.',
        demo: { kind: 'trial', glitch: true, title: 'Prueba de ascenso', big: 'Rango C', chip: '4 días perfectos en 7 días', hint: 'Ejemplo.' } },
      { id: 'perfect', name: 'Misión diaria completada', desc: 'Día perfecto.',
        demo: { kind: 'perfect', title: 'Misión diaria completada', big: '+340 EXP', chip: 'Racha ◈ 12 días', hint: 'Ejemplo.' } },
      { id: 'attr', name: 'Rango de atributo', desc: 'Un atributo sube a una letra nueva.',
        demo: { kind: 'attr', grade: 'B', title: 'Rango de atributo', big: 'AGI · B', chip: 'Agilidad: C → B', hint: 'Ejemplo.', bar: 64 } },
      { id: 'newhabit', name: 'Nueva misión registrada', desc: 'Al crear un hábito.',
        demo: { kind: 'newhabit', title: 'Nueva misión registrada', big: 'Lectura', chip: '+25 EXP al día', hint: 'Ejemplo.' } },
      { id: 'goal', name: 'Objetivo cumplido', desc: 'Llegas a un objetivo con fecha.',
        demo: { kind: 'goal', title: 'Objetivo cumplido', big: '1000 páginas', chip: '📖 Lectura', hint: 'Ejemplo.' } },
      { id: 'milestone', name: 'Hito alcanzado', desc: 'Un hábito a evitar llega a 7, 30, 100 días…',
        demo: { kind: 'milestone', title: 'Hito alcanzado', big: '+50 EXP', chip: '🍔 Gula · 7 días sin caer', hint: 'Ejemplo.' } },
      { id: 'rival', name: 'Rival superado', desc: 'Superas a tu yo de hace 30 días, 3, 6 o 9 meses.',
        demo: { kind: 'rival', title: 'Rival superado', big: 'Tú hace 3 meses', chip: '520 vs 410 EXP · 7 días', hint: 'Ejemplo.' } },
      { id: 'shadow', name: 'Ejército de sombras', desc: 'Extracción de una sombra o una que se levanta.',
        demo: { kind: 'shadow', glitch: true, title: 'Extracción de sombra', big: '¡Levántate!', chip: '🧘 Meditar', hint: 'Ejemplo.' } },
      { id: 'oath', name: 'Juramentos', desc: 'Al jurar, cumplir o romper un juramento.',
        demo: { kind: 'goal', title: 'Juramento cumplido', big: '+150 EXP', chip: '📱 Redes · 21 días', hint: 'Ejemplo.' } },
      { id: 'evolve', name: 'Evolución de misión', desc: 'Un hábito de 60 días sube de dificultad.',
        demo: { kind: 'level', glitch: true, title: 'La misión ha evolucionado', big: '+25 → +40 EXP', chip: '📖 Lectura', hint: 'Ejemplo.' } },
      { id: 'threat', name: 'Enemigo debilitado', desc: 'Baja el rango de amenaza de un hábito a evitar.',
        demo: { kind: 'threat', title: 'Enemigo debilitado', big: 'B → C', chip: '🍔 Gula', hint: 'Ejemplo.' } }
    ] },
    { group: 'Avisos y penalizaciones', items: [
      { id: 'warn', name: 'Advertencia de racha', desc: 'Desde las 20:00, si tu racha ◈ peligra.',
        demo: { kind: 'warn', title: 'Advertencia', big: '12 días de racha', chip: 'Se romperá a las 00:00', hint: 'Ejemplo.' } },
      { id: 'blank', name: 'Día en blanco', desc: 'La penalización y su anulación.',
        demo: { kind: 'penalty', title: 'Penalización', big: '−25 EXP', chip: 'Día en blanco', hint: 'Ejemplo.' } },
      { id: 'streakloss', name: 'Racha perdida', desc: 'Se rompe una racha ◈ de 3 días o más.',
        demo: { kind: 'penalty', title: 'Racha perdida', big: '−25 EXP', chip: 'Racha ◈ de 9 días', hint: 'Ejemplo.' } },
      { id: 'resurrect', name: 'Resurrección', desc: 'La misión de resurrección y su final.',
        demo: { kind: 'resurrect', glitch: true, title: 'Racha perdida', big: '21 días', chip: 'Misión de resurrección: 3 días perfectos', hint: 'Ejemplo.' } }
    ] },
    { group: 'Castigos', items: [
      { id: 'punish', name: 'Misión de castigo', desc: 'Al fallar hábitos a evitar (con la estatua).',
        demo: { kind: 'punish', statue: true, img: true, title: 'Misión de castigo', big: '30 ABDOMINALES', chip: 'Tiempo: 15:00', hint: 'Ejemplo.' } },
      { id: 'major', name: 'Castigo mayor', desc: 'HP a cero.',
        demo: { kind: 'punish', statue: 'major', img: true, title: 'HP agotado', big: 'CASTIGO MAYOR', chip: 'Tiempo: 30:00 · −50 EXP', hint: 'Ejemplo.' } },
      { id: 'punishend', name: 'Final del castigo', desc: 'Castigo superado o no cumplido.',
        demo: { kind: 'refund', title: 'Castigo superado', big: 'Sin penalización', chip: '30 abdominales', hint: 'Ejemplo.' } }
    ] }
  ];

  function renderWinList(s) {
    els.winList.textContent = '';
    WIN_TYPES.forEach(function (g) {
      els.winList.appendChild(el('p', { class: 'win-group', text: g.group }));
      g.items.forEach(function (w) {
        const on = s.winOff.indexOf(w.id) < 0;
        const row = el('div', { class: 'field-row' });
        const txt = el('span', { class: 'field-row__text' });
        txt.appendChild(el('span', { id: 'win-' + w.id, text: w.name }));
        txt.appendChild(el('span', { class: 'field-row__hint', text: w.desc }));
        row.appendChild(txt);
        const ctr = el('span', { class: 'field-row__controls' });
        ctr.appendChild(el('button', { type: 'button', class: 'btn btn--ghost snd-test', 'data-win-demo': w.id,
          'aria-label': 'Ver de ejemplo: ' + w.name, title: 'Ver de ejemplo', text: '▶' }));
        const sw = el('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': on ? 'true' : 'false',
          'aria-labelledby': 'win-' + w.id, 'data-win-toggle': w.id });
        sw.appendChild(el('span', { class: 'switch__thumb' }));
        ctr.appendChild(sw);
        row.appendChild(ctr);
        els.winList.appendChild(row);
      });
    });
  }

  function demoWindow(id) {
    let w = null;
    WIN_TYPES.forEach(function (g) { g.items.forEach(function (x) { if (x.id === id) w = x.demo; }); });
    if (w) openSysWindow(Object.assign({ duration: 4000, confetti: false }, w, { demo: true }));
  }

  /* ── Resurrección de racha (2.17.0) ───────────────────────── */

  /** La línea de Hoy con la misión en curso: «1 de 3 días perfectos». */
  function renderResurrectNote(dateKey, todayKey) {
    const r = S.getGame().resurrect;
    const ver = !!r && r.status === 'active' && dateKey === todayKey && S.getSettings().resurrect;
    els.resurrectNote.hidden = !ver;
    if (!ver) return;
    const p = St.resurrectProgress(r, todayKey);
    const hoy = St.dayStats(todayKey);
    els.resurrectNoteText.textContent = 'Resurrección: ' + p.done + ' de ' + p.need + ' días perfectos · racha de ' +
      r.lost + ' días en juego' + (hoy.total && !hoy.perfect ? ' · hoy te faltan ' + (hoy.total - hoy.done) : '');
  }

  function showResurrectOffer(perdidos) {
    const txt = 'Cumple 3 días perfectos seguidos, empezando hoy, y el Sistema te devolverá la racha.';
    if (!motionOk()) {
      toast('Racha de ' + perdidos + ' días perdida. ' + txt, { icon: '✝', duration: 10000 });
      return;
    }
    openSysWindow({
      kind: 'resurrect',
      glitch: true,
      id: 'resurrect',
      title: 'Racha perdida',
      big: perdidos + ' días',
      chip: 'Misión de resurrección: 3 días perfectos',
      hint: txt + ' Un día que no sea perfecto y se pierde.',
      duration: 7000,
      confetti: false
    });
  }

  function showResurrected(dias) {
    if (!motionOk()) {
      toast('¡Levántate! Tu racha ◈ vuelve: ' + dias + ' días.', { type: 'achievement', icon: '✝', duration: 8000 });
      return;
    }
    openSysWindow({
      kind: 'resurrect',
      glitch: true,
      id: 'resurrect',
      title: '¡Levántate!',
      big: '◈ ' + dias + ' días',
      chip: 'Racha recuperada',
      hint: 'El Sistema salva el día en que cayó. Tu racha sigue viva.',
      duration: 5200
    });
  }

  function showResurrectFailed(perdidos) {
    if (!motionOk()) {
      toast('Misión de resurrección fallida: la racha de ' + perdidos + ' días no vuelve.', { icon: '✝' });
      return;
    }
    openSysWindow({
      kind: 'penalty',
      id: 'resurrect',
      title: 'Resurrección fallida',
      big: 'Racha perdida',
      chip: perdidos + ' días',
      hint: 'No fue un día perfecto. Empieza una racha nueva: el Sistema no espera.',
      duration: 4200,
      confetti: false
    });
  }

  /* ── Guía del Sistema (2.17.0) ────────────────────────────
     Cada mecánica explicada, con una línea de cómo vas tú ahora mismo. Se
     abre desde el Sistema, la ventana de estado y Ajustes. ───────────── */
  function dd(n) { return fmtNum.format(n) + (n === 1 ? ' día' : ' días'); }

  const GUIDE = [
    { icon: '⚡', title: 'EXP y nivel',
      status: function (t) {
        const i = St.levelInfo(S.getGame().points);
        return 'Nivel ' + i.level + ' · ' + fmtNum.format(i.xp) + ' EXP en total · te faltan ' +
               fmtNum.format(i.remaining) + ' para el nivel ' + (i.level + 1) + '.';
      },
      body: [
        'Cada hábito cumplido da su EXP según la dificultad que le pusiste: 10 (muy fácil), 20, 25 (normal), 40 o 50 (muy difícil). Los hábitos a evitar no dan EXP al día: dan hitos (más abajo).',
        'Bonos del día: si cumples el 80 % o más de lo que tocaba, +25 % de lo ganado en hábitos ese día; si lo cumples todo (día perfecto), +50 %. Siempre redondeado a 5.',
        'Desmarcar devuelve exactamente lo que dio, así que la EXP nunca se infla marcando y desmarcando. Solo baja por penalizaciones: día en blanco, racha perdida y castigos no cumplidos.',
        'Cada nivel pide un poco más de EXP que el anterior. La barra de la chapa de arriba es lo que llevas del nivel actual.'
      ] },
    { icon: '◆', title: 'Rangos y prueba de ascenso',
      status: function (t) {
        const i = St.levelInfo(S.getGame().points);
        const prueba = trialText(t);
        if (prueba) return 'Rango ' + i.rank.letter + ' (' + i.rank.name + ') · ' + prueba;
        const sig = St.RANKS.filter(function (r) { return r.from > i.level; })[0];
        return 'Rango ' + i.rank.letter + ' (' + i.rank.name + ')' +
               (sig ? ' · el ' + sig.letter + ' (' + sig.name + ') se desbloquea en el nivel ' + sig.from + '.' : ' · ya no hay rango más alto.');
      },
      body: [
        'Desde la 2.19.0 llegar al nivel de un rango no basta: empieza su prueba de ascenso. Hay que hacer días perfectos dentro de 7 días con hábitos: 3 para el D, 4 para el C, 5 para el B y 6 desde el A. Los días de ausencia o sin nada que hacer no gastan la prueba. Si la superas, «Ascenso confirmado»; si no, otra al día siguiente (el nivel no se pierde). Mientras dura, una línea en Hoy y en la ventana de estado dice cómo vas, y el HUD enseña «E → D?».',
        'Cada 10 niveles subes de rango: E Novato, D Aprendiz, C Combatiente, B Élite, A Maestro, S Soberano, SS Monarca, SS+ Monarca supremo, SSS Leyenda, SSS+ Leyenda eterna y X (nivel 100), Fuera de escala.',
        'Con «Color del rango» (Estilo del Sistema) el color principal de la app sigue a tu rango. Un tema de color (Preferencias) manda sobre él en las pestañas que elijas.',
        'Cada hábito tiene además su propio rango de E a S según su racha (la letra pequeña de su icono): D a los 3 días, C a los 7, B a los 14, A a los 30 y S a los 60.'
      ] },
    { icon: '◈', title: 'Rachas',
      status: function (t) {
        const r = St.dayStreak(t), meta = St.streakGoalFor(t), d = St.dayStats(t);
        const falta = Math.max(0, meta - d.done);
        return '◈ ' + dd(r) + ' cumpliendo · ✎ ' + dd(St.activityStreak(t)) + ' registrando · ' +
               (!d.total ? 'hoy no toca nada.' : falta ? 'hoy te faltan ' + falta + ' para mantener la ◈.' : 'hoy la ◈ ya está a salvo.');
      },
      body: [
        '◈ (el rombo) cuenta los días seguidos en los que llegas al listón: los hábitos mínimos que eliges en Ajustes → La pantalla Hoy (1, 2, 3, un cuarto o la mitad de los del día). Es la racha que importa para el aura, Disciplina y la resurrección.',
        '✎ (el lápiz) cuenta los días seguidos con cualquier registro: un hábito, un fallo apuntado, el peso, una nota o el motivo de un día malo. Premia presentarse.',
        'Los días sin nada que hacer y los salvados con un comodín no cortan ninguna de las dos. Perder una ◈ de 3 días o más resta 25 EXP (se puede apagar), y se devuelve si arreglas el día.',
        'Desde las 20:00, si la ◈ sigue viva y aún no llegas al listón, sale una ventana ámbar de advertencia, una vez al día.'
      ] },
    { icon: '♥', title: 'HP y MP',
      status: function (t) {
        const d = St.dayStats(t);
        const hp = d.avoidTotal ? Math.round((d.avoidTotal - Math.min(d.slips, d.avoidTotal)) / d.avoidTotal * 100) : null;
        const mp = d.total ? Math.round(d.done / d.total * 100) : 0;
        return (hp === null ? 'Sin hábitos a evitar: sin HP' : 'HP ' + hp + '/100') + ' · MP ' + mp + '/100.';
      },
      body: [
        'HP son los puntos de vida: empiezan en 100 cada día y cada hábito a evitar en el que caes quita su parte (con 4 hábitos a evitar, 25 cada uno). Con 25 o menos se pone roja y parpadea.',
        'MP son los puntos de maná: empiezan en 0 y cada hábito cumplido suma su parte, hasta 100.',
        'HP a 0 —caer en todos tus hábitos a evitar el mismo día— lanza el castigo mayor y mañana te deja Herido. MP a 100 es un día perfecto y mañana te da Concentración.'
      ] },
    { icon: '⚔', title: 'Estados alterados',
      status: function (t) {
        const hoy = St.buffsOf(t);
        const man = St.computeBuffs(U.addDaysKey(t, 1)).ids.map(function (id) {
          return St.BUFFS.filter(function (b) { return b.id === id; })[0].name;
        });
        return 'Hoy: ' + (hoy.length ? hoy.map(function (b) { return b.name + ' (' + pctTxt(b.pct) + ')'; }).join(', ') : 'ninguno') +
               ' · si el día acabara ahora, mañana: ' + (man.length ? man.join(', ') : 'ninguno') + '.';
      },
      body: [
        'Lo que pasa hoy deja estados para mañana, que suben o bajan la EXP de tus hábitos ese día: Disciplina +5 % (llegas al listón y la ◈ llega a 7 días o más), Concentración +5 % (día perfecto), Fatiga −10 % (no cumpliste una misión de castigo) y Herido −5 % (HP a 0).',
        'Se suman entre sí y se aplican sobre todo lo ganado en hábitos ese día, como el bono de día perfecto. Se fijan al abrir la app (o a medianoche) y ya no cambian, así desmarcar siempre cuadra. Un día que no abres la app no tiene estados.',
        'Los ves en la barra HUD de Hoy, en la ventana de estado y al principio de las misiones diarias. Se apagan en Estilo del Sistema.'
      ] },
    { icon: '🔥', title: 'Aura del jugador',
      status: function (t) {
        const a = auraOf(t), r = St.dayStreak(t);
        if (!S.getSettings().aura) return 'Apagada en Detalles del Sistema.';
        if (a === 'weak') return 'Gris: hoy arrastras un estado malo.';
        const sig = r < 7 ? [7, 'azul'] : r < 30 ? [30, 'morada'] : r < 100 ? [100, 'dorada'] : null;
        const nombre = { blue: 'Azul', monarch: 'Morada', gold: 'Dorada', cyan: 'Cian (por un estado bueno)' }[a] || 'Apagada';
        return nombre + ' · ◈ ' + dd(r) + (sig ? ' · se vuelve ' + sig[1] + ' en ' + dd(sig[0] - r) + ' más.' : ' · al máximo.');
      },
      body: [
        'La chapa del nivel (arriba a la derecha) desprende llamas según tu racha ◈: azules desde 7 días, moradas desde 30 y doradas desde 100.',
        'Con un estado bueno (Disciplina o Concentración) arde más y suelta chispas cian; sin racha de 7, un estado bueno ya enciende un aura cian. Con Fatiga o Herido se vuelve gris y apagada, aunque tengas racha.',
        'Es discreta a propósito: un brillo alrededor de la chapa y llamas pequeñas por arriba. Necesita los Efectos encendidos.'
      ] },
    { icon: '☠', title: 'Misión de castigo',
      status: function () {
        const s = S.getSettings();
        const a = S.getActivePunish()[0];
        if (a) return 'En marcha: ' + punishLabel(a.m) + ' · quedan ' + clockMs(a.m.deadline - Date.now()) + '.';
        return s.punishOn ? 'Salta al fallar ' + s.punishFrom + (s.punishFrom === 1 ? ' hábito' : ' hábitos') + ' a evitar en el día · ' +
               s.punishMins + ' min · −' + s.punishXp + ' EXP si no.' : 'Apagada.';
      },
      body: [
        'Al apuntar fallos en hábitos a evitar, el Sistema te pone un castigo físico al azar de tu lista (Ajustes → Misión de castigo) con cuenta atrás. Primero sale la estatua, luego la ventana y después la zona de penalización: el desierto rojo con el tiempo en grande.',
        'Al hacerlo, pulsa «Cumplida» (en la zona o en la barra roja) y confírmalo. Si se acaba el tiempo, pierdes su EXP (puede bajarte de nivel, nunca de 0) y mañana arrastras Fatiga; el primer arranque de mañana te lo recuerda con la estatua.',
        'Castigo mayor: si caes en todos tus hábitos a evitar el mismo día (HP a 0), toda tu lista de una vez, con el doble de tiempo y el doble de EXP en juego. Si deshaces un fallo, se cancela sin coste.',
        'La zona se puede minimizar; tocar la barra roja la vuelve a abrir.'
      ] },
    { icon: '✝', title: 'Resurrección de racha',
      status: function (t) {
        const r = S.getGame().resurrect;
        if (!S.getSettings().resurrect) return 'Apagada.';
        if (r && r.status === 'active') {
          const p = St.resurrectProgress(r, t);
          return 'En marcha: ' + p.done + ' de ' + p.need + ' días perfectos para recuperar ' + dd(r.lost) + ' de racha.';
        }
        return 'Sin misión. Se activa si pierdes una racha ◈ de ' + St.RESURRECT_FROM + ' días o más.';
      },
      body: [
        'Si se rompe una racha ◈ de 14 días o más, al día siguiente el Sistema te ofrece una misión: 3 días perfectos seguidos, empezando ese mismo día.',
        'Si la cumples, el día en que cayó queda salvado (como con un comodín, pero sin gastarlo) y la racha vuelve entera, con los 3 días nuevos encima: «¡Levántate!». Si uno de esos días no es perfecto, la misión se pierde.',
        'Los días sin nada que hacer no cuentan ni a favor ni en contra. En Hoy, una línea te dice cómo vas.'
      ] },
    { icon: '✈', title: 'Ausencias',
      status: function (t) {
        const viaje = S.getTrips().filter(function (x) { return x.to >= t; })[0];
        if (!viaje) return 'Sin ausencias en curso ni programadas.';
        return (viaje.from <= t ? 'En curso hasta el ' : 'Programada del ' + U.formatShort(U.fromKey(viaje.from)) + ' al ') +
               U.formatShort(U.fromKey(viaje.to)) + '.';
      },
      body: [
        'Una ausencia (Histórico → Ausencias) congela los días que elijas: el Sistema duerme. Desde la 2.19.0 se pausan todos los hábitos, también los de evitar, que antes se cumplían solos y seguían sumando hitos, enemigos y racha.',
        'Esos días nada suma ni resta: ni EXP, ni bonos, ni estados, ni castigos, ni días en blanco. Las rachas no suben ni se rompen: se quedan donde estaban. Tampoco cuentan para la prueba de ascenso ni para la resurrección.',
        'Desde la 2.21.0 los hábitos siguen «dormidos»: en Hoy salen aparte y puedes apuntarlos para tu histórico, y en los calendarios se ve lo apuntado (borde discontinuo), sin que cuente para nada.'
      ] },
    { icon: '⬜', title: 'Días en blanco y comodines',
      status: function () {
        const g = S.getGame();
        return 'Comodines: ' + g.freezes + ' de ' + S.MAX_FREEZES + ' · recuperas uno cada semana.';
      },
      body: [
        'Un día que tocaba algo y acaba sin ningún registro (ni hábitos, ni nota, ni peso, ni motivo) resta 25 EXP al día siguiente. Nunca te baja de nivel, y se devuelve si rellenas ese día.',
        'Anotar el día (en Hoy) es gratis: dices por qué no salió. Salvarlo cuesta un comodín y hace que no cuente para las rachas. Recuperas un comodín por semana, hasta 4.',
        'Ayer sigue abierto todo hoy para apuntar lo de anoche; los días anteriores se abren con un candado para corregirlos.'
      ] },
    { icon: '🎯', title: 'Misiones semanales',
      status: function (t) {
        const n = S.getMissions(S.weekKeyOf(t)).length;
        return n ? 'Esta semana tienes ' + n + (n === 1 ? ' misión.' : ' misiones.') : 'Esta semana no tienes misiones: se eligen en el Plan.';
      },
      body: [
        'Al planificar la semana puedes aceptar hasta tres misiones (cumplir un hábito N veces, N días perfectos, semana limpia en un hábito a evitar…). Cada una da 50 EXP y las tres, 50 más.',
        'Las de «hacer» se pagan al llegar a la meta; las de «no hacer», al acabar la semana. Si una deja de cumplirse (porque desmarcas algo), su EXP se retira.'
      ] },
    { icon: '💧', title: 'Hitos de hábitos a evitar y enemigos',
      status: function (t) {
        if (S.getSettings().hideAvoid) return 'Ocultos por Privacidad.';
        const peor = S.getHabits().filter(St.isAvoid).map(function (h) { return { h: h, t: St.threatOf(h, t) }; })
          .filter(function (x) { return x.t; }).sort(function (a, b) { return b.t.pct - a.t.pct; })[0];
        return '⚔ Enemigos derrotados: ' + fmtNum.format(St.enemiesDefeated(t)) +
          (peor ? ' · el más peligroso: ' + peor.h.name + ' (amenaza ' + peor.t.letter + ').' : '.');
      },
      body: [
        'Rango de amenaza: cada hábito a evitar lleva arriba a la derecha de su tarjeta una letra de E a S (☠B) según los días de los últimos 30 ya cerrados en que te ganó: S la mitad o más, A desde el 30 %, B desde el 15 %, C desde el 7 %, D si alguna vez y E si ninguna. Cuando baja, ventana «Enemigo debilitado».',
        'Los hábitos a evitar dan EXP por aguantar: 7 días sin caer +50, 30 días +100, 100 días +200 y, desde ahí, +50 cada 30 días. Se cobran sobre tu mejor racha, así que una recaída no te quita lo ganado.',
        'Cada día ya cerrado sin caer (o sin pasarte del máximo) es un enemigo derrotado. El total está en la ventana de estado y el de cada hábito, en su ficha.'
      ] },
    { icon: '📜', title: 'Juramentos',
      status: function (t) {
        const a = S.getOaths().filter(function (o) { return o.status === 'active'; });
        return a.length ? a.map(function (o) { return oathLine(o, t); }).join(' · ') : 'Ningún juramento en curso. Se jura desde la ficha de un hábito.';
      },
      body: [
        'Desde la ficha de un hábito juras cumplirlo (o no caer, si es a evitar) 7, 14, 21, 30 o 60 días seguidos, desde hoy. Los días que no toca o de ausencia no cuentan ni lo rompen.',
        'Cumplido: +50, +100, +150, +250 o +500 EXP y queda en tu crónica. Roto (un día cerrado sin cumplir): la mitad en contra, con la dificultad, y la estatua. Como mucho 3 a la vez y uno por hábito.'
      ] },
    { icon: '⬆', title: 'Evolución de misión',
      status: function (t) {
        const c = S.getHabits().filter(function (h) { return !St.isAvoid(h); })
          .map(function (h) { return { h: h, r: St.currentStreak(h, t) }; }).sort(function (a, b) { return b.r - a.r; })[0];
        return c ? 'Tu racha más larga: ' + c.h.name + ', ' + dd(c.r) + (c.r < 60 ? ' · a ' + dd(60 - c.r) + ' de poder evolucionar.' : '.') : '—';
      },
      body: [
        'Cuando un hábito llega a 60 días de racha (rango S), el Sistema te propone que evolucione: subirle la dificultad desde mañana (Normal +25 → Difícil +40 → Muy difícil +50 EXP). Lo aceptas o no; se vuelve a ofrecer cada 60 días más.',
        'La meta (páginas, minutos) no cambia: cambiarla se aplicaría también a los días pasados y borraría la propia racha. Si quieres más meta, edítala tú en el hábito.'
      ] },
    { icon: '☠', title: 'Dificultad del Sistema',
      status: function (t) {
        const hoy = St.modeOf(t), elegido = St.MODES[S.getSettings().difficulty];
        return 'Hoy: ' + hoy.name + (elegido !== hoy ? ' · desde mañana: ' + elegido.name : '') + '.';
      },
      body: [
        'En Estilo del Sistema eliges cómo de duro es: Normal (como siempre), Difícil (penalizaciones y castigos ×1,5, bonos de día bueno y perfecto ×1,25) o Pesadilla (×2 y ×1,5, sin comodines y la estatua al perder una racha).',
        'Se cambia una vez por semana y vale desde el día siguiente: cada día lleva su dificultad fijada, así desmarcar siempre devuelve lo mismo.'
      ] },
    { icon: '📖', title: 'Crónica del jugador',
      status: function () {
        const c = S.getGame().chronicle || [];
        return c.length ? c.length + ' momentos · el último: ' + c[c.length - 1].t + '.' : 'Vacía todavía.';
      },
      body: [
        'En el Sistema, tu historia: cada rango confirmado (con su fecha real), sombras extraídas, resurrecciones, enemigos debilitados, juramentos, evoluciones y récords de racha (7, 14, 30, 60, 100… días). No se borra como la bandeja: guarda hasta 150 momentos.'
      ] },
    { icon: '☾', title: 'Ejército de sombras',
      status: function (t) {
        if (!S.getSettings().shadows) return 'Apagado en Detalles del Sistema.';
        const sh = S.getGame().shadows;
        const ids = Object.keys(sh);
        if (!ids.length) {
          const cerca = S.getHabits().map(function (h) { return { h: h, r: St.currentStreak(h, t) }; })
            .sort(function (a, b) { return b.r - a.r; })[0];
          return 'Sin sombras todavía' + (cerca && cerca.r ? ' · la más cercana: ' + cerca.h.name + ', a ' + dd(St.SHADOW_FROM - cerca.r) + '.' : '.');
        }
        const caidas = ids.filter(function (id) { return sh[id].fallen; }).length;
        return ids.length + (ids.length === 1 ? ' sombra' : ' sombras') + ' · ' + (ids.length - caidas) + ' en pie' + (caidas ? ' · ' + caidas + ' caídas.' : '.');
      },
      body: [
        'Cuando un hábito llega a 30 días de racha, o llevas 30 días sin caer en uno a evitar (un enemigo vencido), el Sistema extrae su sombra: «EXTRACCIÓN DE SOMBRA · ¡Levántate!». Pasa a tu ejército, en la ventana de estado, donde le pones nombre con ✎.',
        'Su grado sale de la mejor racha del hábito: Soldado, Caballero desde 60 días, Élite desde 100, Comandante desde 180 y Mariscal desde 365.',
        'Si la racha se rompe, la sombra cae (en gris). Se vuelve a levantar cuando ese hábito llega otra vez a 7 días de racha. No dan EXP: son tu historia.'
      ] },
    { icon: '⚔', title: 'Rivales',
      status: function (t) {
        const rs = St.rivals(t).filter(function (r) { return r.ok; });
        if (!rs.length) return 'Aún sin datos: hace falta historia de hace 30 días.';
        const gana = rs.filter(function (r) { return r.now > r.past; }).length;
        return 'Vas por delante de ' + gana + ' de ' + rs.length + ' (tu EXP de 7 días: ' + fmtNum.format(rs[0].now) + ').';
      },
      body: [
        'Tú contra ti: tu EXP de hábitos de los últimos 7 días contra la de los 7 días que acababan hace 30 días, 3, 6 y 9 meses. Están en la ventana de estado.',
        'Superar a uno abre «Rival superado», una vez por semana y rival. Solo cuenta lo que sale de tus registros (hábitos, bonos y estados).'
      ] },
    { icon: '✓', title: 'Tareas sueltas',
      status: function (t) {
        const k = S.getTasks();
        const hechas = k.filter(function (x) { return x.done === t; });
        const xp = hechas.reduce(function (s, x) { return s + x.xp; }, 0);
        return 'Hoy: ' + hechas.length + ' hechas (+' + xp + ' EXP) · ' + k.filter(function (x) { return !x.done; }).length + ' pendientes.';
      },
      body: [
        'Cosas de una vez («Llamar al médico») en la tarjeta de Hoy. Cada una da +10 EXP, solo las 5 primeras del día. Desmarcarla o borrarla devuelve lo que dio.',
        'Lo que no hagas pasa al día siguiente diciendo desde cuándo está. No cuentan para rachas, nota del día ni HP/MP.'
      ] },
    { icon: '◇', title: 'Atributos',
      status: function (t) {
        const a = St.attributes(t).reduce(function (x, y) { return y.value > x.value ? y : x; });
        return 'El más alto: ' + a.code + ' ' + St.attrGrade(a.value) + ' (' + a.value + ' de 100).';
      },
      body: [
        'Cinco atributos de 0 a 100 con letra de E a S: STR Fuerza (tu hábito de entreno), VIT Vitalidad (salud y físico), AGI Agilidad (hábitos a evitar), INT Inteligencia (aprendizaje) y SEN Concentración (desarrollo mental).',
        'Cada hábito vale su constancia de los últimos 30 días por su experiencia (llega al máximo tras unas 12 semanas cumpliéndolo). El atributo es la media de los hábitos de su rama. Si una letra sube por primera vez, ventana del Sistema.'
      ] },
    { icon: '★', title: 'Logros y objetivos',
      status: function (t) {
        const hechos = S.getGoals().filter(function (g) { return g.doneAt; }).length;
        return 'Logros ' + S.getGame().achievements.length + ' de ' + St.ACHIEVEMENTS.length + ' · objetivos cumplidos: ' + hechos + ' de ' + S.getGoals().length + '.';
      },
      body: [
        'Los logros se desbloquean solos (semana impecable, rachas, coleccionista…) y están en el Sistema.',
        'Los objetivos son metas tuyas con fecha en la ficha de un hábito («1000 páginas este año»). Al cumplirlos, ventana «Objetivo cumplido». No dan EXP.'
      ] }
  ];

  function renderGuide(todayKey) {
    els.guideList.textContent = '';
    GUIDE.forEach(function (g) {
      const sec = el('details', { class: 'card guide-sec' });
      const sum = el('summary', { class: 'guide-sec__head' });
      sum.appendChild(el('span', { class: 'guide-sec__icon', 'aria-hidden': 'true', text: g.icon }));
      const txt = el('span', { class: 'guide-sec__txt' });
      txt.appendChild(el('span', { class: 'guide-sec__title', text: g.title }));
      let estado = '';
      try { estado = g.status(todayKey); } catch (e) { estado = ''; }
      if (estado) txt.appendChild(el('span', { class: 'guide-sec__status', text: estado }));
      sum.appendChild(txt);
      sec.appendChild(sum);
      const body = el('div', { class: 'guide-sec__body' });
      g.body.forEach(function (p) { body.appendChild(el('p', { text: p })); });
      sec.appendChild(body);
      els.guideList.appendChild(sec);
    });
  }

  /* ── Rivales (2.16.0) ─────────────────────────────────────
     En la ventana de estado: tu EXP de hábitos en 7 días contra la tuya de
     hace 30 días, 3, 6 y 9 meses. Verde si vas por delante. */
  function renderRivals(todayKey) {
    const box = els.stRivals;
    box.textContent = '';
    box.hidden = !S.getSettings().rivals;
    if (box.hidden) return;
    box.appendChild(el('p', { class: 'rivals__title', text: 'Rivales · EXP de hábitos en 7 días' }));
    St.rivals(todayKey).forEach(function (r) {
      const row = el('div', { class: 'rival', 'data-state': !r.ok ? 'none' : r.now > r.past ? 'win' : r.now === r.past ? 'tie' : 'lose' });
      row.appendChild(el('span', { class: 'rival__name', text: r.name }));
      row.appendChild(el('span', { class: 'rival__val', text: r.ok
        ? fmtNum.format(r.past) + ' → ' + fmtNum.format(r.now) + (r.now > r.past ? ' ▲' : r.now < r.past ? ' ▼' : ' =')
        : 'aún sin datos' }));
      box.appendChild(row);
    });
  }

  /** Rival superado (2.16.0). */
  function showRivalBeaten(r, otros) {
    const txt = fmtNum.format(r.now) + ' vs ' + fmtNum.format(r.past) + ' EXP · 7 días';
    if (!motionOk()) {
      toast('Rival superado: ' + r.name.toLowerCase() + ' (' + txt + ').', { type: 'achievement', icon: '⚔' });
      return;
    }
    openSysWindow({
      kind: 'rival',
      id: 'rival',
      title: 'Rival superado',
      big: r.name,
      chip: txt,
      hint: otros > 1 ? 'Y ' + (otros - 1) + (otros === 2 ? ' rival más' : ' rivales más') + ' esta semana. Sigues subiendo.'
                      : 'El único rival que importa eres tú. Sigues subiendo.',
      duration: 4200
    });
  }

  /* ── Penalización por racha (2.10.6) ──────────────────────── */

  function renderStreakPenalty(todayKey) {
    const s = S.getSettings();
    els.setStreakPenalty.setAttribute('aria-checked', s.streakPenalty ? 'true' : 'false');
    const libro = S.getStreakPenalties();
    const mes = todayKey.slice(0, 7);
    let veces = 0, total = 0;
    Object.keys(libro).forEach(function (k) {
      if (k.slice(0, 7) === mes) { veces++; total += libro[k]; }
    });
    const racha = St.dayStreak(todayKey);
    els.streakPenInfo.textContent = 'Racha ◈ actual: ' + racha + (racha === 1 ? ' día' : ' días') +
      ' · Este mes: ' + (veces ? veces + (veces === 1 ? ' racha perdida, −' : ' rachas perdidas, −') + total + ' EXP'
                               : 'ninguna racha perdida');
    els.streakPenCount.textContent = veces ? '−' + total : '−' + St.XP.streakLoss;

    // El interruptor de la misión de castigo (2.11.0) y cómo está configurada.
    els.setPunishOn.setAttribute('aria-checked', s.punishOn ? 'true' : 'false');
    els.punishHint.textContent = s.punishOn
      ? 'Salta al fallar ' + (s.punishFrom === 1 ? '1 hábito a evitar' : s.punishFrom + ' hábitos a evitar en el día') +
        ' · ' + s.punishMins + ' min para cumplirlo · −' + s.punishXp + ' EXP si no. Se configura en Ajustes.'
      : 'Apagada. Al fallar hábitos a evitar, el Sistema te pondría un castigo con cuenta atrás.';
  }

  /**
   * Ventana de la penalización por racha (2.10.6). `manual`: la ha aplicado
   * el botón. Sin efectos, un aviso.
   */
  function showStreakPenalty(xp, lost, dateKey, manual) {
    const titulo = manual ? 'Penalización aplicada' : 'Racha perdida';
    if (!motionOk()) {
      toast(titulo + (xp ? ': −' + xp + ' EXP.' : ' (sin EXP que quitar en este nivel).'), { icon: '◈' });
      return;
    }
    openSysWindow({
      kind: 'penalty',
      id: 'streakloss',
      // Pesadilla (2.21.0): la estatua también al perder una racha.
      statue: !manual && St.modeIdOf(U.todayKey()) === 'pesadilla',
      title: titulo,
      big: xp ? '−' + fmtNum.format(xp) + ' EXP' : 'Sin EXP que quitar',
      chip: manual ? 'Racha ◈ perdida' : 'Racha ◈ de ' + lost + ' días · ' + U.formatShort(U.fromKey(dateKey)),
      hint: manual ? 'La has aplicado tú. Nunca te baja de nivel.'
                   : 'Si arreglas ese día, se devuelve. Nunca te baja de nivel.',
      duration: 4600,
      confetti: false
    });
  }

  /**
   * Un atributo sube de rango (2.10.5): ventana del Sistema con la letra en
   * su color y la barra llenándose. Sin efectos, un aviso.
   */
  function showAttrRank(attr, from, to) {
    if (!motionOk()) {
      toast(attr.code + ' · ' + attr.name + ' sube al rango ' + to, { type: 'achievement', icon: '⬆' });
      return;
    }
    openSysWindow({
      kind: 'attr',
      grade: to,
      id: 'attr',
      title: 'Rango de atributo',
      big: attr.code + ' · ' + to,
      chip: attr.name + ': ' + from + ' → ' + to,
      hint: 'Valor ' + attr.value + ' de 100. ' + attr.detail,
      bar: attr.value,
      duration: 3800,
      confetti: null
    });
  }

  /** Penalización anulada: el día se ha rellenado y la EXP vuelve. */
  function showRefund(xp) {
    openSysWindow({
      kind: 'refund',
      id: 'blank',
      title: 'Penalización anulada',
      big: '+' + fmtNum.format(xp) + ' EXP',
      chip: '',
      hint: 'Día rellenado: la EXP restada vuelve a ser tuya.',
      duration: 3200,
      confetti: false
    });
  }

  /**
   * Ventana de subida de nivel. Se cierra sola, y también al tocarla o con
   * Escape: un aviso a pantalla completa que no se puede quitar molesta.
   * Sin efectos activados se queda en el aviso de siempre.
   */
  function showLevelUp(level, rankName, rank) {
    const badge = els.levelBadge;
    // El rango nuevo se pone ya en la chapa: así su color (2.9.3) llega con
    // la celebración y no un fotograma después.
    if (rank) badge.dataset.rank = rank.id;
    badge.classList.remove('is-levelup');
    void badge.offsetWidth;                 // reinicia la animación
    badge.classList.add('is-levelup');
    badge.addEventListener('animationend', function () {
      badge.classList.remove('is-levelup');
    }, { once: true });

    if (!S.getSettings().effects || prefersReducedMotion()) {
      toast('Nivel ' + level + ' · rango ' + rankName, { type: 'achievement', icon: '⬆' });
      return;
    }

    // Un rango nuevo solo se anuncia si el nivel es justo su frontera.
    const nuevoRango = !!rank && rank.from === level;
    // Con rango nuevo, el confeti y la etiqueta van en su color (2.9.3).
    const color = nuevoRango ? rankColor(rank.id) : null;

    openSysWindow({
      kind: 'level',
      id: 'level',
      title: 'Subida de nivel',
      big: 'Nivel ' + level,
      chip: nuevoRango ? 'Nuevo rango · ' + rank.letter + ' — ' + rankName : '',
      chipColor: color,
      hint: nuevoRango ? 'Has ascendido de rango' : 'Rango ' + (rank ? rank.letter : '') + ' · ' + rankName,
      duration: nuevoRango ? 4200 : 3200,
      confetti: color ? [color, lighten(color, .45), '#ffffff', color] : null,
      glitch: nuevoRango
    });
  }

  /**
   * Día perfecto (2.9.3): la misma ventana del Sistema, como misión diaria
   * completada, con la EXP que dio el día y la racha. Sin efectos, el aviso
   * de siempre.
   */
  function showPerfectDay(dateKey, todayKey) {
    const xp = St.earnedOn(dateKey) + St.dayBonus(dateKey);
    if (!S.getSettings().effects || prefersReducedMotion()) {
      toast('Día perfecto. Todos los hábitos cumplidos.', { type: 'success', icon: '⭐' });
      return;
    }
    const racha = St.dayStreak(todayKey);
    const esHoy = dateKey === todayKey;
    openSysWindow({
      kind: 'perfect',
      id: 'perfect',
      title: 'Misión diaria completada',
      big: '+' + fmtNum.format(xp) + ' EXP',
      chip: esHoy && racha > 0 ? 'Racha ◈ ' + racha + (racha === 1 ? ' día' : ' días') : '',
      hint: esHoy ? 'Todos los hábitos de hoy cumplidos'
                  : 'Todos los hábitos del ' + U.formatShort(U.fromKey(dateKey)) + ' cumplidos',
      duration: 3400,
      confetti: null
    });
  }

  /* ── Selector de día ──────────────────────────────────────
     Un mes en pequeño colgado de la cabecera. Reutiliza la misma rejilla
     y los mismos niveles de color que el calendario de Progreso, así que
     al elegir un día ya se ve cómo te fue. ──────────────────── */

  function renderDayPicker(monthDate, currentDate, todayKey) {
    const weekStart = S.getSettings().weekStart;
    const frag = document.createDocumentFragment();

    U.weekdayLabels(weekStart).forEach(function (letra) {
      frag.appendChild(el('span', { class: 'dp-dow', 'aria-hidden': 'true', text: letra }));
    });

    U.monthGrid(monthDate.getFullYear(), monthDate.getMonth(), weekStart)
      .forEach(function (key) {
        if (!key) { frag.appendChild(el('span', { class: 'dp-gap', 'aria-hidden': 'true' })); return; }

        const day = St.dayStats(key);
        const futuro = key > todayKey;
        const cell = el('button', {
          type: 'button',
          class: 'dp-day',
          'data-date': key,
          'data-level': String(St.heatLevel(day) || 0),
          'data-today': key === todayKey ? 'true' : null,
          'aria-current': key === currentDate ? 'date' : null,
          'aria-label': dayCellLabel(key, day),
          text: String(U.fromKey(key).getDate())
        });
        // En el futuro no se registra nada, así que tampoco se puede ir.
        if (futuro) cell.disabled = true;
        frag.appendChild(cell);
      });

    els.dpGrid.textContent = '';
    els.dpGrid.appendChild(frag);
    els.dpLabel.textContent = U.formatMonth(monthDate);
  }

  function toggleDayPicker(open) {
    const next = open === undefined ? els.dayPicker.hidden : open;
    els.dayPicker.hidden = !next;
    els.btnPickDay.setAttribute('aria-expanded', next ? 'true' : 'false');
    return next;
  }

  function isDayPickerOpen() {
    return !els.dayPicker.hidden;
  }

  /* ── Tarjetas de hábito ───────────────────────────────────── */

  function checkIcon() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M4 12.5l5.2 5.2L20 7');
    svg.appendChild(path);
    return svg;
  }

  function playIcon() {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('path', { d: 'M8 5.5v13l10.5-6.5z' }));
    return svg;
  }

  /**
   * La tarjeta se monta una vez con toda su estructura y después solo se
   * repinta (paintCard). Secciones, de arriba abajo: cabecera con icono,
   * nombre y controles; barra de progreso y porcentaje.
   */
  function buildCard(habit, dateKey) {
    const avoid = St.isAvoid(habit);
    const cat = U.categoryById(habit.category);

    const li = el('li', {
      class: 'habit-card',
      'data-id': habit.id,
      'data-type': habit.type,
      'data-state': 'pending'
    });
    li.style.setProperty('--habit-color', habit.color);
    // El borde izquierdo lleva el color de la categoría; sin categoría, el
    // del propio hábito, para que nunca quede un canto muerto.
    li.style.setProperty('--cat-color', cat ? cat.color : habit.color);

    /* ── Cabecera ── */
    const head = el('div', { class: 'habit-card__head' });

    // El icono abre la ficha del hábito; desde ahí se edita o se archiva.
    const iconBtn = el('button', {
      type: 'button',
      class: 'habit-card__icon',
      'data-action': 'detail',
      title: 'Ver ' + habit.name,
      'aria-label': 'Ver detalle de ' + habit.name,
      text: habit.icon
    });
    paintSysIcon(iconBtn, habit);             // iconos del Sistema (2.22.0)
    head.appendChild(iconBtn);

    // Contador de la vista «Misión diaria» (2.22.0): «[3/10]». Solo se ve en ella.
    head.appendChild(el('span', { class: 'habit-card__quest', 'aria-hidden': 'true' }));

    // El nombre abre la ficha igual que el icono: un blanco mucho mayor.
    // La categoría no se repite aquí: la dice la cabecera de la sección.
    const title = el('h3', { class: 'habit-card__name' });
    title.appendChild(el('button', {
      type: 'button', class: 'habit-card__link', 'data-action': 'detail', text: habit.name
    }));
    head.appendChild(title);

    /* ── Controles ──
       Van en la cabecera, a la derecha del nombre, donde antes estaba el
       distintivo de estado. Si no caben al lado, el CSS los baja a su
       propia línea en vez de comerle sitio al nombre, que abre la ficha. */
    // Temporizador (2.8.0): en la fila del nombre, para que en el móvil no
    // ocupe una línea propia junto a los − y +. Solo se ve hoy; paintCard decide.
    if (St.hasTimer(habit)) {
      const tb = el('button', {
        type: 'button', class: 'timer-btn', 'data-action': 'timer',
        title: 'Cronometrar', 'aria-label': 'Cronometrar ' + habit.name
      });
      tb.appendChild(playIcon());
      head.appendChild(tb);
    }

    const controls = el('div', { class: 'habit-card__controls' });

    if (habit.type === 'check') {
      const btn = el('button', {
        type: 'button',
        class: 'check-btn',
        'data-action': 'check',
        'aria-pressed': 'false',
        'aria-label': 'Marcar ' + habit.name + ' como hecho'
      });
      btn.appendChild(checkIcon());
      controls.appendChild(btn);
    }

    // Franjas. En 'schedule' marcan lo cumplido; en 'avoid', lo fallado.
    if (habit.slots && (habit.type === 'schedule' || avoid)) {
      const group = el('div', {
        class: 'slots', role: 'group',
        'aria-label': (avoid ? 'Franjas a evitar de ' : 'Franjas de ') + habit.name
      });
      habit.slots.forEach(function (slot) {
        group.appendChild(el('button', {
          type: 'button',
          class: 'slot' + (avoid ? ' slot--avoid' : ''),
          'data-action': 'slot',
          'data-slot': slot,
          'aria-pressed': 'false',
          text: St.SLOT_LABELS[slot]
        }));
      });
      controls.appendChild(group);
    }

    const capped = St.isCapped(habit);

    if ((habit.type === 'quantity' && habit.target.entry === 'manual') || capped) {
      // El campo va con su unidad al lado: antes era una caja con un "0" y
      // no decía qué había que escribir.
      const field = el('div', { class: 'amount-field' });
      field.appendChild(el('input', {
        type: 'number',
        class: 'input habit-card__amount',
        'data-action': 'amount',
        min: '0',
        step: 'any',
        inputmode: 'decimal',
        placeholder: '0',
        'aria-label': capped
          ? habit.name + ': escribe cuánto llevas hoy, máximo ' +
            habit.target.amount + ' ' + habit.target.unit
          : habit.name + ': escribe el total en ' + habit.target.unit
      }));
      field.appendChild(el('span', {
        class: 'amount-field__unit', 'aria-hidden': 'true', text: habit.target.unit
      }));
      controls.appendChild(field);
    }

    // Stepper de cantidad y de fallos: mismo esqueleto, distinto significado.
    // Con franjas no hace falta: son ellas las que cuentan los fallos.
    if ((habit.type === 'quantity' && habit.target.entry !== 'manual') ||
        (avoid && !habit.slots && !capped)) {
      const paso = avoid ? 1 : habit.target.step;
      const unidad = avoid ? 'fallos' : habit.target.unit;

      const stepper = el('div', { class: 'stepper' });
      stepper.appendChild(el('button', {
        type: 'button', class: 'round-btn', 'data-action': 'minus',
        'aria-label': (avoid ? 'Quitar un fallo de ' : 'Restar ' + paso + ' ' + unidad + ' a ') + habit.name,
        text: '−'
      }));
      stepper.appendChild(el('span', { class: 'habit-card__value' }));
      stepper.appendChild(el('button', {
        type: 'button',
        class: 'round-btn ' + (avoid ? 'round-btn--fail' : 'round-btn--add'),
        'data-action': 'plus',
        'aria-label': (avoid ? 'Apuntar un fallo en ' : 'Sumar ' + paso + ' ' + unidad + ' a ') + habit.name,
        text: avoid ? '✗' : '+'
      }));
      controls.appendChild(stepper);
    }

    head.appendChild(controls);
    li.appendChild(head);

    /* ── Barra de progreso ── */
    const track = el('div', { class: 'progress progress--sm habit-card__bar' });
    track.appendChild(el('div', { class: 'progress__fill' }));
    // La EXP que da (2.9.0), a la derecha de la barra: es la única fila que
    // tienen todas las tarjetas con hueco libre. Junto al nombre cortaba
    // "Estiramientos" en el móvil, y con los controles alargaba las de − y +.
    const barRow = el('div', { class: 'habit-card__barrow' });
    barRow.appendChild(track);
    barRow.appendChild(el('span', { class: 'habit-card__xp' }));
    li.appendChild(barRow);
    li.appendChild(el('p', { class: 'habit-card__pct' }));

    // Sin métricas ni mensajes de racha: "Hoy" sirve para marcar hábitos.
    // Rachas, récords, tasas y logros viven todos en Progreso.

    paintCard(li, habit, dateKey);
    return li;
  }

  /* Rango de cada hábito (2.12.0): días de racha (o sin caer) → letra. Usa
     los colores de los rangos del jugador (data-rank en minúscula). */
  const HABIT_RANKS = [[60, 'S'], [30, 'A'], [14, 'B'], [7, 'C'], [3, 'D'], [0, 'E']];

  function habitRankOf(racha) {
    for (let i = 0; i < HABIT_RANKS.length; i++) {
      if (racha >= HABIT_RANKS[i][0]) return { letter: HABIT_RANKS[i][1], id: HABIT_RANKS[i][1].toLowerCase() };
    }
    return { letter: 'E', id: 'e' };
  }

  /** Vuelca el estado del día sobre una tarjeta ya construida. */
  function paintCard(li, habit, dateKey) {
    const value = S.getLog(habit.id, dateKey);
    const avoid = St.isAvoid(habit);
    const state = St.cardState(habit, dateKey);
    const ratio = St.progressOf(habit, value);
    const pct = Math.round(ratio * 100);

    li.dataset.state = state;
    li.classList.toggle('is-done', state === 'done');

    // Brillo según la racha (2.9.3): suave desde 7 días, más intenso desde
    // 30 y dorado desde 100. En los de evitar, días sin caer.
    const racha = St.currentStreak(habit, dateKey);
    li.dataset.streak = racha >= 100 ? '100' : racha >= 30 ? '30' : racha >= 7 ? '7' : '';
    li.style.setProperty('--card-pct', pct);

    // Rango del hábito (2.12.0): una letra en la esquina del icono según su
    // racha. Se oculta con CSS si está apagado en Ajustes.
    const rango = habitRankOf(racha);
    li.dataset.hrank = rango.id;
    const icono = $('.habit-card__icon', li);
    let chapa = $('.habit-rank', li);
    if (!chapa && icono) {
      chapa = el('span', { class: 'habit-rank', 'aria-hidden': 'true' });
      icono.appendChild(chapa);
    }
    if (chapa) {
      chapa.textContent = rango.letter;
      chapa.dataset.rank = rango.id;
      chapa.title = 'Rango ' + rango.letter + ' · ' + racha + (racha === 1 ? ' día' : ' días') +
                    (avoid ? ' sin caer' : ' de racha');
    }
    if (icono) icono.setAttribute('aria-label', 'Ver detalle de ' + habit.name + ', rango ' + rango.letter);

    // Rango de amenaza (2.18.0), arriba a la derecha de los hábitos a evitar.
    const amenaza = avoid && S.getSettings().threat ? St.threatOf(habit, U.todayKey()) : null;
    let ta = $('.threat-badge', li);
    if (amenaza && !ta) { ta = el('span', { class: 'threat-badge' }); li.appendChild(ta); }
    if (ta) {
      ta.hidden = !amenaza;
      if (amenaza) {
        ta.textContent = '☠' + amenaza.letter;
        ta.dataset.threat = amenaza.letter;
        ta.title = 'Amenaza ' + amenaza.letter + ': te ganó el ' + amenaza.pct + ' % de los últimos ' + amenaza.days + ' días';
      }
    }
    if (amenaza) li.dataset.threat = amenaza.letter; else delete li.dataset.threat;

    $('.progress__fill', li).style.setProperty('--pct', pct);
    $('.habit-card__pct', li).textContent = pct + '%';
    const q = $('.habit-card__quest', li);
    if (q) q.textContent = questCounter(habit, value);
    // Rareza de misión (2.23.0): el color de la dificultad de ese día.
    const rareza = avoid ? null : RARITY[St.habitXp(habit, dateKey)];
    if (rareza) { li.dataset.rarity = rareza; li.title = 'Misión ' + RARITY_NAME[rareza].toLowerCase() + ' · +' + St.habitXp(habit, dateKey) + ' EXP'; }
    else { delete li.dataset.rarity; li.removeAttribute('title'); }

    /* ── Valor actual / meta ── */
    const valueNode = $('.habit-card__value', li);
    if (valueNode) {
      const fails = St.failsOf(value);
      const actual = avoid ? fails : (Number(value) || 0);
      const tope = avoid ? St.limitOf(habit) : habit.target.amount;
      const unidad = avoid ? '' : ' ' + habit.target.unit;

      valueNode.textContent = '';
      valueNode.appendChild(el('strong', { text: String(actual) }));
      valueNode.appendChild(document.createTextNode(' / ' + tope + unidad));
      valueNode.setAttribute('aria-label', avoid
        ? fails + ' fallos hoy, límite ' + tope
        : actual + ' de ' + tope + unidad);
    }

    const amountInput = $('.habit-card__amount', li);
    // Nunca se pisa lo que el usuario está escribiendo.
    if (amountInput && document.activeElement !== amountInput) {
      amountInput.value = (Number(value) || 0) || '';
    }
    if (amountInput) amountInput.readOnly = dayLocked;

    const xpNode = $('.habit-card__xp', li);
    if (xpNode) {
      let texto = '';
      let titulo = '';
      if (avoid) {
        // Los de evitar no pagan por día: lo que se puede ganar es el
        // siguiente hito, y depende de seguir sin caer.
        const next = St.nextAvoidMilestone(habit, U.todayKey());
        if (next) {
          texto = '+' + next.milestone.xp + ' en ' + next.left + ' d';
          titulo = next.milestone.name + ': +' + next.milestone.xp + ' EXP si aguantas ' +
                   next.left + (next.left === 1 ? ' día más' : ' días más') + ' sin caer';
        }
        xpNode.removeAttribute('data-xp');
      } else {
        const xp = St.habitXp(habit, dateKey);
        texto = '+' + xp;
        titulo = St.tierName(xp) + ' · ' + xp + ' EXP' + (state === 'done' ? ', ya ganada' : ' al cumplirlo');
        xpNode.dataset.xp = String(xp);
      }
      xpNode.textContent = texto;
      xpNode.title = titulo;
      xpNode.setAttribute('aria-label', titulo);
      xpNode.hidden = !texto;
      xpNode.classList.toggle('is-earned', !avoid && state === 'done');
      xpNode.classList.toggle('habit-card__xp--avoid', avoid);
    }

    const timerBtn = $('.timer-btn', li);
    if (timerBtn) {
      // Solo hoy, y en un check ya hecho no queda nada que cronometrar.
      const corriendo = timerHabitId === habit.id;
      timerBtn.hidden = !corriendo && (dateKey !== U.todayKey() ||
                                       (habit.type === 'check' && state === 'done'));
      timerBtn.classList.toggle('is-running', corriendo);
    }

    if (habit.type === 'check') {
      const btn = $('.check-btn', li);
      const done = state === 'done';
      btn.setAttribute('aria-pressed', done ? 'true' : 'false');
      btn.setAttribute('aria-label', (done ? 'Desmarcar ' : 'Marcar ') + habit.name);
    }

    if (habit.slots && (habit.type === 'schedule' || avoid)) {
      U.$$('.slot', li).forEach(function (btn) {
        const franja = St.SLOT_LABELS[btn.dataset.slot];
        const on = !!(value && value[btn.dataset.slot]);

        // Marcada significa lo contrario en cada tipo: cumplida en un
        // horario, fallada en uno a evitar. Por eso cambia también el color.
        btn.classList.toggle('is-done', on && !avoid);
        btn.classList.toggle('is-failed', on && avoid);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.setAttribute('aria-label', avoid
          ? (on ? 'Quitar el fallo de la ' : 'Apuntar un fallo en la ') + franja.toLowerCase() +
            ' de ' + habit.name
          : franja + ' de ' + habit.name);
      });
    }

  }

  /**
   * Reparte los hábitos del día en secciones por categoría, en el orden del
   * catálogo y con los sin clasificar al final. Una categoría sin hábitos ese
   * día no se dibuja: dejaría una cabecera suelta sobre un hueco.
   */
  /* Alfabético con las reglas del español: así "Ajedrez" va antes que
     "Évitar", la ñ cae entre n y o, y las tildes no mandan un hábito al
     final de la lista. */
  const byName = function (a, b) { return a.name.localeCompare(b.name, 'es'); };

  function groupByCategory(habits) {
    const groups = [];

    U.CATEGORIES.forEach(function (cat) {
      const items = habits.filter(function (h) { return h.category === cat.id; });
      if (items.length) groups.push({ cat: cat, habits: items.sort(byName) });
    });

    const loose = habits.filter(function (h) { return !U.categoryById(h.category); });
    if (loose.length) {
      groups.push({
        cat: { id: '', name: 'Sin categoría', icon: '•', color: '' },
        habits: loose.sort(byName)
      });
    }
    return groups;
  }

  /** Cabecera de sección: icono, nombre y cuántos llevas de esa categoría. */
  function groupHead(group, dateKey, id) {
    const done = group.habits.filter(function (h) {
      return St.isComplete(h, S.getLog(h.id, dateKey));
    }).length;

    const head = el('div', { class: 'cat-group__head' });
    head.appendChild(el('span', { class: 'cat-group__icon', 'aria-hidden': 'true', text: group.cat.icon }));
    head.appendChild(el('h2', { class: 'cat-group__name', id: id, text: group.cat.name }));
    head.appendChild(el('p', {
      class: 'cat-group__count',
      text: done + ' de ' + group.habits.length
    }));
    return head;
  }

  /* ── Pausa ────────────────────────────────────────────────
     Un hábito en pausa desaparece de Hoy, así que lo único que impide
     olvidarse de él es este aviso al final de la lista. ──────────────── */

  function renderPausedNote() {
    // Una ausencia en curso manda: es lo que explica que falte medio Hoy.
    const hoy = U.todayKey();
    const ausencia = S.getAbsences().filter(function (a) { return a.from <= hoy; })[0];

    if (ausencia) {
      const motivo = U.pauseReasonById(ausencia.reason);
      els.pausedNote.hidden = false;
      els.pausedNote.dataset.go = 'plan';
      els.pausedNoteIcon.textContent = motivo ? motivo.icon : '⏸';
      // Desde la 2.19.0 una ausencia congela todos los hábitos.
      els.pausedNoteText.textContent = pauseLabel(ausencia) + ' hasta el ' +
        U.formatShort(U.fromKey(ausencia.to)) + ' · el Sistema duerme: todo en pausa';
      return;
    }

    const pausados = visibleHabits(S.getHabits()).filter(function (h) { return !!S.pauseInfo(h); });

    els.pausedNote.hidden = !pausados.length;
    if (!pausados.length) return;

    els.pausedNote.dataset.go = 'settings';
    els.pausedNoteIcon.textContent = '⏸';
    els.pausedNoteText.textContent = pausados.length === 1
      ? '"' + pausados[0].name + '" está en pausa'
      : pausados.length + ' hábitos en pausa';
  }

  /** Texto de un tramo de pausa: el motivo, con lo escrito a mano si lo hay. */
  function pauseLabel(pause) {
    const motivo = U.pauseReasonById(pause.reason);
    const nombre = motivo ? motivo.name : 'Otro';
    return pause.note ? nombre + ' · ' + pause.note : nombre;
  }

  function openPauseModal(habit) {
    els.pauseForm.dataset.habitId = habit.id;
    els.pauseModalTitle.textContent = 'Pausar ' + habit.name;

    // Lista de motivos, generada del catálogo para que añadir uno sea
    // tocar utils.js y nada más.
    const frag = document.createDocumentFragment();
    U.PAUSE_REASONS.forEach(function (motivo, i) {
      const label = el('label', { class: 'reason' });

      const radio = el('input', {
        type: 'radio', name: 'pauseReason', value: motivo.id, class: 'reason__input'
      });
      radio.checked = i === 0;

      label.appendChild(radio);
      label.appendChild(el('span', { class: 'reason__icon', 'aria-hidden': 'true', text: motivo.icon }));
      label.appendChild(el('span', { class: 'reason__name', text: motivo.name }));
      frag.appendChild(label);
    });

    // La leyenda se conserva: es la etiqueta del grupo de radios.
    const legend = $('legend', els.pauseReasons);
    els.pauseReasons.textContent = '';
    if (legend) els.pauseReasons.appendChild(legend);
    els.pauseReasons.appendChild(frag);

    els.pauseNote.value = '';
    syncPauseNote();

    lastFocused = document.activeElement;
    els.pauseModal.hidden = false;
    document.body.style.overflow = 'hidden';
    const primero = $('.reason__input', els.pauseReasons);
    if (primero) primero.focus();
  }

  function closePauseModal() {
    els.pauseModal.hidden = true;
    document.body.style.overflow = '';
    delete els.pauseForm.dataset.habitId;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  /** El campo de texto solo aparece con "Otro": en los demás no aporta. */
  function syncPauseNote() {
    els.pauseNoteField.hidden = readPauseReason() !== 'otro';
  }

  function readPauseReason() {
    const marcado = $('input[name="pauseReason"]:checked', els.pauseReasons);
    return marcado ? marcado.value : 'otro';
  }

  function readPauseForm() {
    return {
      habitId: els.pauseForm.dataset.habitId || null,
      reason: readPauseReason(),
      note: els.pauseNote.value.trim()
    };
  }

  /* ── Plan de la semana ────────────────────────────────────
     Se planifica la semana en curso —de hoy al domingo, lo pasado se
     queda como estaba— o la siguiente. Al confirmar, la semana queda
     bloqueada hasta que termina. El borrador vive aquí hasta entonces;
     quien escribe en el almacén sigue siendo app.js. ───────────────── */

  const PLAN_ORDER = [1, 2, 3, 4, 5, 6, 0];   // de lunes a domingo, como el resto de la app
  // offset: 0 = esta semana, 1 = la que viene. missions: borrador de las
  // misiones por semana, tres huecos que pueden ir vacíos (null).
  const plan = { offset: 0, draft: {}, missions: {} };

  function sameDayList(a, b) {
    return a.length === b.length && a.every(function (d, i) { return d === b[i]; });
  }

  /** Los que se planifican: los de evitar tocan todos los días por definición. */
  function planHabits() {
    return S.getHabits().filter(function (h) { return !St.isAvoid(h); }).sort(byName);
  }

  function planWeekKey() {
    return S.planWeeks()[plan.offset];
  }

  /** Cambia de semana sin perder lo marcado en la otra. */
  function setPlanOffset(offset) {
    plan.offset = offset ? 1 : 0;
  }

  function getPlanOffset() { return plan.offset; }

  function resetPlanDraft() {
    plan.draft = {};
    plan.missions = {};
  }

  /** La fecha de un día de la semana del plan. */
  function planDateOf(dow) {
    return U.addDaysKey(planWeekKey(), PLAN_ORDER.indexOf(dow));
  }

  /** Días marcados de un hábito en la semana que se ve: el borrador si lo hay. */
  function planDaysOf(habit) {
    const w = plan.draft[planWeekKey()];
    return w && w[habit.id] ? w[habit.id] : S.activeDaysFor(habit, planWeekKey());
  }

  function setPlanDraft(habitId, days) {
    const wk = planWeekKey();
    if (!plan.draft[wk]) plan.draft[wk] = {};
    plan.draft[wk][habitId] = days.slice().sort();
  }

  function renderPlanView() {
    renderPlan();
    renderMissionPlan();
    renderAbsences();
  }

  function renderPlan() {
    const hoy = U.todayKey();
    const wk = planWeekKey();
    const fin = U.addDaysKey(wk, 6);
    const bloqueada = S.isWeekLocked(wk);
    const cuando = S.weekPlannedOn(wk);

    U.$$('input[name="planWeek"]').forEach(function (r) {
      r.checked = Number(r.value) === plan.offset;
    });

    els.planRange.textContent = (plan.offset ? 'La que viene' : 'Esta semana') + ' · ' +
      U.formatShort(U.fromKey(wk)) + ' – ' + U.formatShort(U.fromKey(fin));
    els.planStatus.textContent = bloqueada ? 'Planificada' : 'Sin planificar';
    els.planLock.hidden = !bloqueada;

    // El único desbloqueo de la semana (2.7.0).
    const desbloqueada = S.wasWeekUnlocked(wk);

    let pista;
    if (bloqueada) {
      pista = 'Confirmada el ' + U.formatShort(U.fromKey(cuando)) + '. Queda así hasta el domingo' +
              (desbloqueada ? '.' : ', salvo que la desbloquees.');
    } else if (desbloqueada) {
      pista = 'Desbloqueada: cambia lo que necesites y vuelve a confirmar. Lo que ya pasó se queda ' +
              'como estaba, y esta vez quedará bloqueada hasta el domingo.';
    } else if (plan.offset === 0 && hoy > wk) {
      pista = 'Empiezas hoy: lo que ya pasó se queda como estaba y planificas de hoy al domingo. ' +
              'Al confirmar, la semana queda bloqueada.';
    } else {
      pista = 'Marca qué días toca cada hábito. Sin plan, todo sigue sus días de siempre. ' +
              'Al confirmar, la semana queda bloqueada.';
    }
    els.planHint.textContent = pista;

    const letras = U.weekdayLabels(0);
    const habits = planHabits();
    const frag = document.createDocumentFragment();

    habits.forEach(function (h) {
      const li = el('li', { class: 'plan-row', 'data-id': h.id });
      li.style.setProperty('--habit-color', h.color);

      const head = el('div', { class: 'plan-row__head' });
      head.appendChild(el('span', { class: 'plan-row__icon', 'aria-hidden': 'true', text: h.icon }));
      head.appendChild(el('span', { class: 'plan-row__name', text: h.name }));
      head.appendChild(el('span', { class: 'plan-row__count' }));
      li.appendChild(head);

      const group = el('div', { class: 'plan-days', role: 'group', 'aria-label': 'Días de ' + h.name });
      PLAN_ORDER.forEach(function (dow) {
        const key = planDateOf(dow);
        // Lo que ya pasó no se toca: cambiarlo reescribiría tus rachas.
        const pasado = key < hoy;
        const pausa = S.isPausedOn(h, key);
        const btn = el('button', {
          type: 'button', class: 'plan-day' + (pausa ? ' is-paused' : ''), 'data-dow': String(dow),
          title: pausa ? 'En pausa' : pasado ? 'Ya pasó' : null,
          text: letras[dow]
        });
        btn.disabled = bloqueada || pasado || pausa || h.createdAt > key;
        group.appendChild(btn);
      });
      li.appendChild(group);

      paintPlanRow(li, h);
      frag.appendChild(li);
    });

    els.planList.textContent = '';
    els.planList.appendChild(frag);
    els.planList.hidden = !habits.length;
    els.planList.classList.toggle('is-locked', bloqueada);
    els.planEmpty.hidden = habits.length > 0;
    els.planActions.hidden = bloqueada || !habits.length;

    els.planUnlockRow.hidden = !bloqueada;
    els.btnPlanUnlock.hidden = desbloqueada;
    els.planUnlockHint.textContent = desbloqueada
      ? 'Ya la desbloqueaste una vez: si surge algo más, anota el día, pausa el hábito o programa una ausencia.'
      : '¿Te ha surgido algo que te impide lo planificado? Puedes desbloquearla una vez.';
  }

  /** Vuelca el borrador sobre una fila sin reconstruirla: el foco no se pierde. */
  function paintPlanRow(li, habit) {
    const days = planDaysOf(habit);
    li.classList.toggle('is-changed', !sameDayList(days, habit.activeDays));
    $('.plan-row__count', li).textContent = days.length === 7 ? 'Todos'
      : days.length + (days.length === 1 ? ' día' : ' días');

    U.$$('.plan-day', li).forEach(function (btn) {
      const dow = Number(btn.dataset.dow);
      const on = days.indexOf(dow) >= 0;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', U.weekdayLong(U.fromKey(planDateOf(dow))) + ': ' +
        (on ? 'toca' : 'no toca') + ' ' + habit.name);
    });
  }

  function togglePlanDay(habitId, dow) {
    const habit = S.getHabit(habitId);
    const li = $('.plan-row[data-id="' + habitId + '"]', els.planList);
    if (!habit || !li || S.isWeekLocked(planWeekKey())) return;

    const days = planDaysOf(habit).slice();
    const i = days.indexOf(dow);
    if (i >= 0) days.splice(i, 1);
    else days.push(dow);

    setPlanDraft(habitId, days);
    paintPlanRow(li, habit);
  }

  /** "Como siempre": vuelve a los días de siempre salvo en lo que ya pasó. */
  function resetPlanWeek() {
    const hoy = U.todayKey();
    planHabits().forEach(function (h) {
      const actual = S.activeDaysFor(h, planWeekKey());
      const days = PLAN_ORDER.filter(function (dow) {
        const fuente = planDateOf(dow) < hoy ? actual : h.activeDays;
        return fuente.indexOf(dow) >= 0;
      });
      setPlanDraft(h.id, days);
    });
    renderPlan();
  }

  /** La semana que se ve y su borrador: { weekKey, draft: { hábito → días } }. */
  function readPlan() {
    const wk = planWeekKey();
    return { weekKey: wk, draft: JSON.parse(JSON.stringify(plan.draft[wk] || {})) };
  }

  /* ── Misiones en Plan ─────────────────────────────────────
     Tres huecos con un desplegable y un número. Se eligen para la semana
     que se ve y, una vez aceptadas, quedan fijas hasta el domingo. Igual
     que el plan, el borrador vive aquí y quien escribe es app.js. ───── */

  /** Lo que se puede elegir, sin los hábitos a evitar si están ocultos. */
  function missionChoices() {
    const sinEvitar = S.getSettings().hideAvoid;
    return St.missionOptions().filter(function (o) {
      return !(sinEvitar && (o.type === 'avoid_clean' || o.type === 'cap_avg'));
    });
  }

  function missionDraft() {
    const wk = planWeekKey();
    if (!plan.missions[wk]) plan.missions[wk] = [null, null, null];
    return plan.missions[wk];
  }

  function renderMissionPlan() {
    const wk = planWeekKey();
    const aceptadas = S.getMissions(wk);
    const hoy = U.todayKey();

    els.missionLock.hidden = !aceptadas.length;
    els.missionPlanList.hidden = !aceptadas.length;
    els.missionEditor.hidden = !!aceptadas.length;

    if (aceptadas.length) {
      const desde = aceptadas[0].from;
      els.missionPlanHint.textContent = 'Aceptadas. Cuentan ' +
        (desde > wk ? 'desde el ' + U.formatShort(U.fromKey(desde)) : 'toda la semana') +
        ' hasta el domingo: +' + St.XP.mission + ' EXP cada una y +' + St.XP.missionsAll + ' por las tres.';
      const frag = document.createDocumentFragment();
      aceptadas.forEach(function (m) { frag.appendChild(missionRow(m, wk)); });
      els.missionPlanList.textContent = '';
      els.missionPlanList.appendChild(frag);
      return;
    }

    const quedan = St.missionSpan(wk, hoy).length;
    els.missionPlanHint.textContent = 'Elige hasta tres retos para ' +
      (quedan < 7 ? 'lo que queda de semana (' + quedan + (quedan === 1 ? ' día' : ' días') + ')' : 'la semana') +
      '. +' + St.XP.mission + ' EXP cada una y +' + St.XP.missionsAll +
      ' si cumples las tres. Una vez aceptadas no se cambian hasta el domingo.';

    const opciones = missionChoices();
    const draft = missionDraft();
    const frag = document.createDocumentFragment();

    draft.forEach(function (m, i) {
      const li = el('li', { class: 'mission-slot', 'data-slot': String(i) });

      const select = el('select', {
        class: 'input input--select mission-slot__type',
        'data-mission-type': String(i),
        'aria-label': 'Misión ' + (i + 1)
      });
      select.appendChild(el('option', { value: '', text: '— Sin misión —' }));
      opciones.forEach(function (o) {
        const value = o.type + ':' + (o.habitId || '');
        const opt = el('option', { value: value, text: o.label });
        if (m && m.type === o.type && (m.habitId || '') === (o.habitId || '')) opt.selected = true;
        select.appendChild(opt);
      });
      li.appendChild(select);

      const opcion = m && opciones.filter(function (o) {
        return o.type === m.type && (o.habitId || '') === (m.habitId || '');
      })[0];

      if (opcion && opcion.unit) {
        const row = el('label', { class: 'mission-slot__target' });
        const input = el('input', {
          class: 'input mission-slot__num', type: 'number', inputmode: 'decimal',
          min: m.type === 'avoid_clean' ? '0' : '1',
          max: String(St.missionMax(m.type, wk, hoy)),
          step: m.type === 'cap_avg' ? 'any' : '1',
          'data-mission-target': String(i),
          'aria-label': 'Objetivo de la misión ' + (i + 1)
        });
        input.value = String(m.target);
        row.appendChild(input);
        row.appendChild(el('span', { class: 'mission-slot__unit', text: opcion.unit }));
        li.appendChild(row);
      }

      frag.appendChild(li);
    });

    els.missionSlots.textContent = '';
    els.missionSlots.appendChild(frag);
  }

  /** Elige el tipo de un hueco ('' lo vacía) y le pone el número de partida. */
  function setMissionSlot(i, value) {
    const draft = missionDraft();
    if (!value) { draft[i] = null; renderMissionPlan(); return; }

    const partes = value.split(':');
    const type = partes[0];
    const habitId = partes[1] || null;
    draft[i] = {
      type: type, habitId: habitId,
      target: St.missionDefault(type, habitId, planWeekKey(), U.todayKey())
    };
    renderMissionPlan();
  }

  /** Cambia el número de un hueco, dentro de lo que se puede cumplir. */
  function setMissionTarget(i, raw) {
    const m = missionDraft()[i];
    if (!m) return;
    const n = Number(String(raw).replace(',', '.'));
    if (!isFinite(n)) return;
    const min = m.type === 'avoid_clean' ? 0 : m.type === 'cap_avg' ? 0.1 : 1;
    let v = Math.min(Math.max(n, min), St.missionMax(m.type, planWeekKey(), U.todayKey()));
    v = m.type === 'cap_avg' ? Math.round(v * 10) / 10 : Math.round(v);
    m.target = v;
    const input = $('[data-mission-target="' + i + '"]', els.missionSlots);
    if (input && Number(input.value) !== v) input.value = String(v);
  }

  /** Rellena los tres huecos con lo que propone la semana anterior. */
  function suggestMissionDraft() {
    const wk = planWeekKey();
    const propuestas = St.suggestMissions(wk, U.todayKey(), S.getSettings().hideAvoid);
    plan.missions[wk] = [0, 1, 2].map(function (i) { return propuestas[i] || null; });
    renderMissionPlan();
  }

  /** Las misiones del borrador listas para aceptar: { weekKey, list }. */
  function readMissions() {
    const wk = planWeekKey();
    return { weekKey: wk, list: missionDraft().filter(Boolean).map(function (m) { return Object.assign({}, m); }) };
  }

  /* ── Ausencias ────────────────────────────────────────────── */

  function absenceRange(a) {
    const dias = U.daysBetween(a.from, a.to) + 1;
    return U.formatShort(U.fromKey(a.from)) + ' – ' + U.formatShort(U.fromKey(a.to)) +
           ' · ' + dias + (dias === 1 ? ' día' : ' días');
  }

  function renderAbsences() {
    const hoy = U.todayKey();
    const lista = S.getAbsences();
    const frag = document.createDocumentFragment();

    lista.forEach(function (a) {
      const motivo = U.pauseReasonById(a.reason);
      const enCurso = a.from <= hoy;
      const n = a.habitIds.length;
      const li = el('li', { class: 'absence' + (enCurso ? ' is-active' : '') });

      li.appendChild(el('span', { class: 'absence__icon', 'aria-hidden': 'true', text: motivo ? motivo.icon : '⏸' }));

      const body = el('div', { class: 'absence__body' });
      body.appendChild(el('p', { class: 'absence__title', text: pauseLabel(a) }));
      const faltan = U.daysBetween(hoy, a.from);
      body.appendChild(el('p', {
        class: 'absence__meta',
        text: absenceRange(a) + ' · ' + n + (n === 1 ? ' hábito' : ' hábitos') + ' · ' +
              (enCurso ? 'en curso' : faltan === 1 ? 'empieza mañana' : 'empieza en ' + faltan + ' días')
      }));
      li.appendChild(body);

      li.appendChild(el('button', {
        type: 'button', class: 'btn btn--ghost', 'data-absence-cancel': a.id,
        text: enCurso ? 'Terminar hoy' : 'Cancelar'
      }));
      frag.appendChild(li);
    });

    if (!lista.length) {
      frag.appendChild(el('li', { class: 'absence-empty', text: 'Ninguna programada.' }));
    }

    els.absenceList.textContent = '';
    els.absenceList.appendChild(frag);
  }

  function openAbsenceModal() {
    const hoy = U.todayKey();
    els.absenceFrom.min = hoy;
    els.absenceTo.min = hoy;
    els.absenceFrom.value = hoy;
    els.absenceTo.value = U.addDaysKey(hoy, 6);
    els.absenceNote.value = '';

    const frag = document.createDocumentFragment();
    U.PAUSE_REASONS.forEach(function (motivo) {
      const label = el('label', { class: 'reason' });
      const radio = el('input', {
        type: 'radio', name: 'absenceReason', value: motivo.id, class: 'reason__input'
      });
      radio.checked = motivo.id === 'viaje';
      label.appendChild(radio);
      label.appendChild(el('span', { class: 'reason__icon', 'aria-hidden': 'true', text: motivo.icon }));
      label.appendChild(el('span', { class: 'reason__name', text: motivo.name }));
      frag.appendChild(label);
    });
    const legend = $('legend', els.absenceReasons);
    els.absenceReasons.textContent = '';
    if (legend) els.absenceReasons.appendChild(legend);
    els.absenceReasons.appendChild(frag);

    // Todos marcados de entrada: en un viaje lo normal es parar casi todo,
    // y es más rápido desmarcar los dos que sigues haciendo.
    const lista = document.createDocumentFragment();
    S.getHabits().slice().sort(byName).forEach(function (h) {
      // Uno oculto por privacidad no se enseña, pero sigue marcado: la
      // ausencia lo pausa igual que si estuviera a la vista.
      const li = el('li', { hidden: isHiddenHabit(h) ? '' : null });
      const label = el('label', { class: 'absence-habit' });
      const box = el('input', { type: 'checkbox', value: h.id, class: 'absence-habit__box' });
      box.checked = true;
      label.appendChild(box);
      label.appendChild(el('span', { 'aria-hidden': 'true', text: h.icon }));
      label.appendChild(el('span', { class: 'absence-habit__name', text: h.name }));
      li.appendChild(label);
      lista.appendChild(li);
    });
    els.absenceHabits.textContent = '';
    els.absenceHabits.appendChild(lista);

    syncAbsenceLength();

    lastFocused = document.activeElement;
    els.absenceModal.hidden = false;
    document.body.style.overflow = 'hidden';
    els.absenceFrom.focus();
  }

  function closeAbsenceModal() {
    els.absenceModal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  function setAbsenceAll(on) {
    U.$$('.absence-habit__box', els.absenceHabits).forEach(function (b) { b.checked = on; });
  }

  /** Cuántos días son, dicho al lado de las fechas: evita equivocarse de mes. */
  function syncAbsenceLength() {
    const a = els.absenceFrom.value;
    const b = els.absenceTo.value;
    if (!U.isValidKey(a) || !U.isValidKey(b)) { els.absenceLength.textContent = ''; return; }
    if (b < a) { els.absenceLength.textContent = 'La fecha final va antes que la inicial.'; return; }
    const dias = U.daysBetween(a, b) + 1;
    els.absenceLength.textContent = dias + (dias === 1 ? ' día' : ' días') + ', del ' +
      U.formatLong(U.fromKey(a)) + ' al ' + U.formatLong(U.fromKey(b)) + '.';
  }

  function readAbsenceForm() {
    const motivo = $('input[name="absenceReason"]:checked', els.absenceReasons);
    return {
      from: els.absenceFrom.value,
      to: els.absenceTo.value,
      reason: motivo ? motivo.value : 'otro',
      note: els.absenceNote.value.trim(),
      // Desde la 2.19.0, todos: la ausencia congela el día entero.
      habitIds: S.getHabits().map(function (h) { return h.id; })
    };
  }

  /** El cajón de los cumplidos: plegado, con su cuenta, y abrible. */
  function doneDrawer(hechos, dateKey) {
    const box = el('details', { class: 'done-drawer' });

    const head = el('summary', { class: 'done-drawer__head' });
    head.appendChild(el('span', { class: 'done-drawer__check', 'aria-hidden': 'true', text: '✓' }));
    head.appendChild(el('span', {
      class: 'done-drawer__label',
      text: hechos.length + (hechos.length === 1 ? ' hábito cumplido' : ' hábitos cumplidos')
    }));
    box.appendChild(head);

    const list = el('ul', { class: 'habit-list' });
    hechos.sort(byName).forEach(function (habit) {
      const card = buildCard(habit, dateKey);
      cardIndex[habit.id] = card;
      list.appendChild(card);
    });

    box.appendChild(list);
    return box;
  }

  /** Reconstruye la lista entera. Solo al añadir, editar, borrar o cambiar de día. */
  function renderHabitList(dateKey) {
    const habits = visibleHabits(S.getHabitsForDate(dateKey));
    const frag = document.createDocumentFragment();

    Object.keys(cardIndex).forEach(function (k) { delete cardIndex[k]; });

    // Con "apartar cumplidos" activo, los hechos salen de sus secciones y se
    // juntan al final en un cajón plegado. Siguen ahí para poder desmarcarlos.
    const apartar = S.getSettings().hideDone;
    const hechos = [];
    let orden = 0;

    groupByCategory(habits).forEach(function (group, i) {
      const pendientes = apartar
        ? group.habits.filter(function (h) {
            // Los de evitar nunca se apartan: están "cumplidos" desde las
            // 00:00 y esconderlos sería quitar de en medio justo el botón
            // que hay que poder pulsar si caes.
            if (St.isAvoid(h)) return true;

            const done = St.isComplete(h, S.getLog(h.id, dateKey));
            if (done) hechos.push(h);
            return !done;
          })
        : group.habits;

      if (!pendientes.length) return;

      const titleId = 'catGroup' + i;
      const section = el('section', { class: 'cat-group', 'aria-labelledby': titleId });
      if (group.cat.color) section.style.setProperty('--cat-color', group.cat.color);

      // La cabecera sigue contando el grupo entero: si dijera "0 de 0" al
      // apartar los hechos, parecería que esa categoría no existe hoy.
      section.appendChild(groupHead(group, dateKey, titleId));

      const list = el('ul', { class: 'habit-list' });
      pendientes.forEach(function (habit) {
        const card = buildCard(habit, dateKey);
        card.style.setProperty('--i', Math.min(orden++, 10));   // materialización escalonada (2.22.0)
        cardIndex[habit.id] = card;
        list.appendChild(card);
      });

      section.appendChild(list);
      frag.appendChild(section);
    });

    if (hechos.length) frag.appendChild(doneDrawer(hechos, dateKey));

    // Dormidos (2.21.0): un día de ausencia, los hábitos que tocaban se
    // pueden apuntar igual para tu histórico, pero no cuentan para nada.
    const dormidos = S.isAbsentDay(dateKey)
      ? visibleHabits(S.getHabits().filter(function (h) { return S.isAsleepOn(h, dateKey); })) : [];
    if (dormidos.length) {
      const sec = el('section', { class: 'cat-group cat-group--asleep', 'aria-labelledby': 'catAsleep' });
      const head = el('div', { class: 'cat-group__head' });
      head.appendChild(el('span', { class: 'cat-group__icon', 'aria-hidden': 'true', text: '💤' }));
      head.appendChild(el('h2', { class: 'cat-group__name', id: 'catAsleep', text: 'Dormidos · ausencia' }));
      head.appendChild(el('span', { class: 'cat-group__count', text: 'no cuentan' }));
      sec.appendChild(head);
      sec.appendChild(el('p', { class: 'asleep-hint', text: 'Puedes apuntarlos para tu histórico: no dan EXP ni cuentan para rachas, bonos ni castigos.' }));
      const list = el('ul', { class: 'habit-list' });
      dormidos.forEach(function (habit) {
        const card = buildCard(habit, dateKey);
        card.classList.add('is-asleep');
        cardIndex[habit.id] = card;
        list.appendChild(card);
      });
      sec.appendChild(list);
      frag.appendChild(sec);
    }

    els.habitList.textContent = '';
    els.habitList.appendChild(frag);
    renderPausedNote();

    // Dos vacíos distintos: "aún no tienes hábitos" y "ese día no toca ninguno".
    const hasAny = S.getHabits().length > 0;
    els.habitList.hidden = habits.length === 0 && !dormidos.length;
    els.emptyToday.hidden = habits.length > 0 || dormidos.length > 0;

    if (!habits.length && !dormidos.length) {
      $('.empty-state__title', els.emptyToday).textContent =
        hasAny ? 'Día libre' : 'Sin hábitos todavía';
      $('.empty-state__text', els.emptyToday).textContent = hasAny
        ? 'Ninguno de tus hábitos toca este día. Disfruta del descanso.'
        : 'Crea el primero y empieza tu racha hoy mismo.';
      $('[data-action="add-habit"]', els.emptyToday).hidden = hasAny;
    }
  }

  /** Repinta una sola tarjeta: conserva el foco del teclado intacto. */
  function updateCard(habitId, dateKey) {
    const card = cardIndex[habitId];
    const habit = S.getHabit(habitId);
    if (!card || !habit) return;

    paintCard(card, habit, dateKey);

    // El contador de la sección cuenta esta tarjeta, así que se recalcula
    // aquí mismo en vez de rehacer la lista entera.
    const section = card.closest('.cat-group');
    const counter = section && $('.cat-group__count', section);
    if (!counter) return;

    const cards = U.$$('.habit-card', section);
    const done = cards.filter(function (node) {
      const h = S.getHabit(node.dataset.id);
      return h && St.isComplete(h, S.getLog(h.id, dateKey));
    }).length;
    counter.textContent = done + ' de ' + cards.length;
  }

  function pulse(habitId) {
    const card = cardIndex[habitId];
    if (!card) return;
    const target = $('.check-btn', card) || $('.habit-card__icon', card);
    target.classList.remove('is-popping');
    void target.offsetWidth;
    target.classList.add('is-popping');
    // Destello al cumplir (2.10.7): un barrido cian cruza la tarjeta, como si
    // el Sistema la registrase.
    if (motionOk()) {
      card.classList.remove('is-registered');
      void card.offsetWidth;
      card.classList.add('is-registered');
      setTimeout(function () { card.classList.remove('is-registered'); }, 700);
    }
  }

  /**
   * "+25 EXP" que sale de la tarjeta y vuela hasta la chapa de nivel (2.9.2).
   * Sale de la ficha de EXP si está a la vista; si no, del lado derecho de
   * la tarjeta. Al llegar, la chapa da un pequeño salto. La posición se toma
   * en el momento de marcar: luego la tarjeta puede irse al cajón de
   * cumplidos. Quien llama decide si hay efectos; aquí se respeta además el
   * "reducir movimiento" del sistema.
   */
  function floatXp(habitId, amount) {
    if (!(amount > 0) || prefersReducedMotion()) return;
    const card = cardIndex[habitId];
    const badge = els.levelBadge;
    if (!card || !card.isConnected || typeof card.animate !== 'function') return;

    const chip = $('.habit-card__xp', card);
    const desdeChip = chip && chip.offsetWidth > 0;
    const r = (desdeChip ? chip : card).getBoundingClientRect();
    const sx = desdeChip ? r.left + r.width / 2 : r.right - 48;
    const sy = r.top + r.height / 2;

    const b = badge.getBoundingClientRect();
    if (!b.width) return;                     // sin chapa a la vista, no hay adónde ir
    const dx = (b.left + b.width / 2) - sx;
    const dy = (b.top + b.height / 2) - sy;

    // Del color del rango, como la chapa a la que va (2.9.3).
    const colorRango = getComputedStyle(badge).getPropertyValue('--rank-color').trim();
    const texto = '+' + fmtNum.format(amount) + ' EXP';

    // La cifra y, detrás, dos copias más tenues que la siguen: la estela
    // (2.12.0). Solo la cifra hace latir la chapa al llegar.
    const lanzar = function (estela) {
      const node = el('span', {
        class: 'xp-float' + (estela ? ' xp-float--trail' : ''), 'aria-hidden': 'true', text: texto
      });
      node.style.left = sx + 'px';
      node.style.top = sy + 'px';
      if (colorRango) node.style.setProperty('--float-color', colorRango);
      document.body.appendChild(node);

      const op = estela ? 0.45 / estela : 1;
      let hecho = false;
      const fin = function () {
        if (hecho) return;
        hecho = true;
        node.remove();
        if (estela) return;
        badge.classList.remove('is-bumped');
        void badge.offsetWidth;               // reinicia la animación
        badge.classList.add('is-bumped');
      };

      // Sube un poco, se queda un instante para leerse y vuela a la chapa.
      const anim = node.animate([
        { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 },
        { transform: 'translate(-50%, calc(-50% - 26px)) scale(1.12)', opacity: estela ? 0 : 1, offset: 0.22 },
        { transform: 'translate(-50%, calc(-50% - 26px)) scale(1)', opacity: op, offset: 0.5 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(.45)', opacity: estela ? 0 : 0.15 }
      ], { duration: 1150, delay: estela ? estela * 70 : 0, easing: 'cubic-bezier(.45, 0, .3, 1)', fill: 'backwards' });
      anim.onfinish = fin;
      setTimeout(fin, 1600);                  // por si la pestaña se esconde a mitad
    };
    lanzar(0);
    lanzar(1);
    lanzar(2);
  }

  /**
   * Día pasado en Hoy (2.10.0). `past`: el día es anterior a hoy; `locked`:
   * está cerrado (no se ha desbloqueado). Cerrado, todo se ve pero los
   * campos son de solo lectura y los controles se apagan; app.js frena los
   * toques y lo explica. Hay que llamarlo antes de pintar las tarjetas.
   */
  /* mode: 'none' (hoy) · 'grace' (ayer, abierto hasta medianoche, 2.10.2) ·
     'locked' (cerrado) · 'open' (desbloqueado a mano). */
  const DAY_LOCK_TEXT = {
    grace:  { icon: '🕓', title: 'Ayer sigue abierto',
              hint: 'Puedes apuntar lo que te faltó hasta las 00:00. Después se cierra solo.' },
    locked: { icon: '🔒', title: 'Día cerrado',
              hint: 'Solo lectura. Desbloquéalo si necesitas corregir algo.' },
    open:   { icon: '🔓', title: 'Día desbloqueado',
              hint: 'Los cambios cuentan. Se vuelve a cerrar al cambiar de día.' }
  };

  function setDayLock(mode) {
    const locked = mode === 'locked';
    dayLocked = locked;
    els.dayLock.hidden = mode === 'none';
    if (mode !== 'none') {
      const t = DAY_LOCK_TEXT[mode];
      els.dayLock.dataset.state = mode;
      els.dayLockIcon.textContent = t.icon;
      els.dayLockTitle.textContent = t.title;
      els.dayLockHint.textContent = t.hint;
    }
    // Ayer no tiene nada que abrir ni cerrar: se cierra solo.
    els.btnDayLock.hidden = mode === 'grace' || mode === 'none';
    els.btnDayLock.textContent = locked ? 'Desbloquear' : 'Cerrar';
    els.views.today.dataset.locked = locked ? 'true' : 'false';
    els.dayNote.readOnly = dayLocked;
    els.weightInput.readOnly = dayLocked;
    U.$$('.habit-card__amount', els.habitList).forEach(function (i) { i.readOnly = dayLocked; });
  }

  /* ── Comodín de racha y notas del día ─────────────────────── */

  function renderDayExtras(dateKey) {
    const day = St.dayStats(dateKey);
    const mark = S.getDayMark(dateKey);

    renderTasks(dateKey);

    // Solo tiene sentido ofrecerlo si ese día quedó algo sin cumplir, y si
    // el usuario no lo ha apagado en Ajustes.
    const relevant = S.getSettings().showFreeze && day.total > 0 && (mark || !day.perfect);
    els.dayActions.hidden = !relevant;

    if (relevant) {
      const motivo = mark && mark.reason ? U.dayReasonById(mark.reason) : null;

      // Solo la etiqueta y el icono: textContent sobre el botón entero
      // borraría los dos.
      els.freezeIcon.textContent = motivo ? motivo.icon : mark ? '❄️' : '✎';
      els.freezeLabel.textContent = mark ? 'Editar la nota del día' : 'Anotar el día';
      els.btnFreeze.disabled = false;
      els.btnFreeze.classList.toggle('is-on', !!mark);

      els.freezeHint.textContent = mark
        ? dayMarkSummary(mark)
        : 'Di por qué no salió. Anotarlo es gratis; salvar el día cuesta un comodín.';
    }

    if (document.activeElement !== els.dayNote) {
      els.dayNote.value = S.getNote(dateKey);
      growField(els.dayNote);
    }

    const animo = S.getMood(dateKey);
    U.$$('.mood-btn', els.moodPicker).forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.dataset.mood) === animo ? 'true' : 'false');
    });
    els.moodPicker.dataset.set = animo === null ? 'false' : 'true';

    renderWeightEntry(dateKey);
    renderWeekRecap(dateKey);
    renderPlanNote(dateKey);
    renderMissions(dateKey);
  }

  /* ── Misiones de la semana ────────────────────────────────── */

  /**
   * Una misión como fila: qué pide, cómo va y su barra. Con los hábitos a
   * evitar ocultos, la de uno de ellos sale sin nombre: cuenta igual, pero
   * no dice de qué es.
   */
  function missionRow(m, weekKey) {
    const p = St.missionProgress(m, weekKey, U.todayKey());
    const h = m.habitId ? S.getHabit(m.habitId) : null;
    const oculta = h && isHiddenHabit(h);

    const li = el('li', { class: 'mission', 'data-status': p.status });
    const head = el('div', { class: 'mission__head' });
    head.appendChild(el('span', { class: 'mission__label', text: oculta ? '🔒 Misión privada' : St.missionLabel(m) }));
    head.appendChild(el('span', {
      class: 'mission__state',
      text: p.status === 'done' ? '✓ +' + St.XP.mission
          : p.status === 'failed' ? '✗' : oculta ? '' : p.text
    }));
    li.appendChild(head);

    const track = el('div', { class: 'mission__track', 'aria-hidden': 'true' });
    const fill = el('span', { class: 'mission__fill' });
    fill.style.setProperty('--pct', p.status === 'done' ? 100 : p.pct);
    track.appendChild(fill);
    li.appendChild(track);

    if (!oculta && p.status !== 'active') {
      li.appendChild(el('p', { class: 'mission__detail', text: p.text }));
    }
    li.setAttribute('aria-label', (oculta ? 'Misión privada' : St.missionLabel(m)) + '. ' +
      (p.status === 'done' ? 'Cumplida' : p.status === 'failed' ? 'Fallida' : 'En juego, ' + p.text));
    return li;
  }

  /** La tarjeta de Hoy, con las misiones de la semana del día que se mira. */
  function renderMissions(dateKey) {
    const wk = S.weekKeyOf(dateKey);
    const list = S.getMissions(wk);
    els.missionCard.hidden = !list.length;

    // El aviso para elegirlas: solo hoy, sin resumen ni aviso de plan a la
    // vista (los dos ya llevan a Plan) y si queda semana por delante.
    const hoy = U.todayKey();
    els.missionNote.hidden = !(dateKey === hoy && !list.length && els.weekRecap.hidden &&
      els.planNote.hidden && planHabits().length && U.fromKey(hoy).getDay() !== 0);

    if (!list.length) return;

    const r = St.missionXp(wk, hoy);
    els.missionCount.textContent = r.done + ' / ' + r.total;

    const frag = document.createDocumentFragment();
    list.forEach(function (m) { frag.appendChild(missionRow(m, wk)); });
    els.missionList.textContent = '';
    els.missionList.appendChild(frag);

    els.missionFoot.textContent = r.total === St.MISSIONS_MAX
      ? '+' + St.XP.mission + ' EXP cada una y +' + St.XP.missionsAll + ' por las tres' +
        (r.xp ? ' · llevas +' + r.xp : '') + '.'
      : '+' + St.XP.mission + ' EXP cada una. El extra de +' + St.XP.missionsAll +
        ' es para quien acepta las tres.';
  }

  /* ── Resumen de la semana pasada ──────────────────────────
     Sale en Hoy de lunes a miércoles, hasta que lo cierras. Más tarde ya
     no es "la semana pasada" sino historia, y para eso está Histórico. ── */

  function renderWeekRecap(dateKey) {
    const hoy = U.todayKey();
    const estaSemana = S.weekKeyOf(hoy);
    const dow = U.fromKey(hoy).getDay();

    let r = null;
    if (dateKey === hoy && dow >= 1 && dow <= 3 && S.getGame().weekSummarySeen !== estaSemana) {
      r = St.weekSummary(U.addDaysKey(estaSemana, -7));
      if (!r.rate.total) r = null;               // no tocaba nada: no hay nada que resumir
    }

    els.weekRecap.hidden = !r;
    if (!r) return;

    els.weekRecap.dataset.week = estaSemana;
    els.recapRange.textContent =
      U.formatShort(U.fromKey(r.weekKey)) + ' – ' + U.formatShort(U.fromKey(U.addDaysKey(r.weekKey, 6)));

    const dif = r.prevPct === null ? null : r.rate.pct - r.prevPct;
    const fichas = [
      { valor: r.rate.pct + '%', etiqueta: dif === null ? 'Cumplido'
          : dif === 0 ? 'Igual que la anterior'
          : (dif > 0 ? '+' : '−') + Math.abs(dif) + ' pts sobre la anterior' },
      { valor: r.perfect + ' / ' + r.scheduled, etiqueta: 'Días perfectos' },
      { valor: '◈ ' + St.dayStreak(hoy), etiqueta: 'Racha de hábitos' }
    ];

    const stats = document.createDocumentFragment();
    fichas.forEach(function (f) {
      const li = el('li', { class: 'recap__stat' });
      li.appendChild(el('p', { class: 'recap__value', text: f.valor }));
      li.appendChild(el('p', { class: 'recap__label', text: f.etiqueta }));
      stats.appendChild(li);
    });
    els.recapStats.textContent = '';
    els.recapStats.appendChild(stats);

    const lineas = [];
    if (r.weakest) {
      lineas.push('Lo que más se escapó: ' + r.weakest.habit.icon + ' ' + r.weakest.habit.name +
                  ', ' + r.weakest.done + ' de ' + r.weakest.total + '.');
    }
    r.capped.forEach(function (c) {
      if (isHiddenHabit(c.habit)) return;
      const u = c.habit.target.unit;
      const d = Math.round((c.sum - c.prev) * 10) / 10;
      let txt = c.habit.icon + ' ' + c.habit.name + ': ' + (Math.round(c.sum * 10) / 10) + ' ' + u;
      if (c.prev) txt += d === 0 ? ', lo mismo que la anterior' : ', ' + Math.abs(d) + ' ' + u + (d < 0 ? ' menos' : ' más') + ' que la anterior';
      if (c.over) txt += ' · ' + c.over + (c.over === 1 ? ' día pasado' : ' días pasados') + ' del máximo';
      lineas.push(txt + '.');
    });
    if (r.weight && !S.getSettings().hideWeight) {
      lineas.push('Peso: media de ' + kg(r.weight.avg) +
                  (r.weight.change === null ? '' : ' (' + kgDelta(r.weight.change) + ')') + '.');
    }
    if (!S.getSettings().hideNotes) {
      const animo = St.moodAvg(daysOfWeek(r.weekKey));
      if (animo !== null) {
        const cara = St.moodById(Math.round(animo));
        lineas.push('Ánimo medio: ' + (cara ? cara.icon + ' ' : '') + fmtNum.format(animo) + ' de 5.');
      }
    }
    const mis = St.missionXp(r.weekKey, hoy);
    if (mis.total) {
      lineas.push('🎯 Misiones: ' + mis.done + ' de ' + mis.total + ' cumplidas' +
                  (mis.xp ? ' (+' + mis.xp + ' EXP)' : '') + (mis.all ? '. ¡Las tres!' : '.'));
    }

    const lines = document.createDocumentFragment();
    lineas.forEach(function (t) { lines.appendChild(el('li', { text: t })); });
    els.recapLines.textContent = '';
    els.recapLines.appendChild(lines);
    els.recapLines.hidden = !lineas.length;

    // Si ya planificaste esta semana, el botón lo dice.
    els.btnRecapPlan.textContent = S.isWeekLocked(estaSemana)
      ? 'Ver el plan de esta semana' : 'Planificar esta semana';
  }

  /** Los siete días de la semana que empieza en `weekKey`. */
  function daysOfWeek(weekKey) {
    const out = [];
    for (let i = 0; i < 7; i++) out.push(U.addDaysKey(weekKey, i));
    return out;
  }

  /* ── Ánimo en Histórico (2.7.4) ───────────────────────────── */

  function renderMoodCard(todayKey) {
    const r = St.moodSummary(todayKey, 90);
    els.moodAvg.hidden = r.avg === null;
    if (r.avg !== null) {
      const cara = St.moodById(Math.round(r.avg));
      els.moodAvg.textContent = (cara ? cara.icon + ' ' : '') + fmtNum.format(r.avg);
    }

    if (!r.days) {
      els.moodLead.textContent = 'Apunta cómo ha ido el día con las caras de "Notas del día", en Hoy. ' +
        'Con unos días, aquí verás si tu ánimo va de la mano de tus hábitos.';
      els.moodList.textContent = '';
      els.moodList.hidden = true;
      return;
    }

    let lead = r.days + (r.days === 1 ? ' día' : ' días') + ' con ánimo en los últimos 90.';
    if (r.good.avg !== null && r.rest.avg !== null) {
      const dif = Math.round((r.good.avg - r.rest.avg) * 10) / 10;
      lead += ' Los días que cumples el 80% o más, tu ánimo medio es ' + fmtNum.format(r.good.avg) +
        '; los demás, ' + fmtNum.format(r.rest.avg) + '. ' +
        (Math.abs(dif) < 0.3 ? 'Casi igual: tu ánimo no parece depender de cumplir.'
          : dif > 0 ? 'Cumplir y estar bien van de la mano.'
          : 'Curioso: estás mejor los días que cumples menos.');
    }
    els.moodLead.textContent = lead;

    const frag = document.createDocumentFragment();
    r.rows.slice().reverse().forEach(function (row) {
      const li = el('li', { class: 'mood-line', 'data-empty': row.days ? 'false' : 'true' });
      li.appendChild(el('span', { class: 'mood-line__icon', 'aria-hidden': 'true', text: row.mood.icon }));
      const main = el('div', { class: 'mood-line__main' });
      const head = el('div', { class: 'mood-line__head' });
      head.appendChild(el('span', { class: 'mood-line__name', text: row.mood.name }));
      head.appendChild(el('span', {
        class: 'mood-line__meta',
        text: row.days ? row.days + (row.days === 1 ? ' día' : ' días') + ' · cumpliste el ' + row.pct + '%' : 'sin días'
      }));
      main.appendChild(head);
      const track = el('div', { class: 'mood-line__track', 'aria-hidden': 'true' });
      const fill = el('span', { class: 'mood-line__fill' });
      fill.style.setProperty('--pct', row.pct || 0);
      track.appendChild(fill);
      main.appendChild(track);
      li.appendChild(main);
      li.setAttribute('aria-label', row.mood.name + ': ' + (row.days
        ? row.days + ' días, cumpliste de media el ' + row.pct + '% de tus hábitos' : 'sin días'));
      frag.appendChild(li);
    });
    els.moodList.textContent = '';
    els.moodList.appendChild(frag);
    els.moodList.hidden = false;
  }

  /**
   * Una línea en Hoy cuando la semana está sin planificar; el domingo, si la
   * que viene aún no lo está. Mientras se ve el resumen semanal no sale:
   * el resumen ya tiene su botón para planificar.
   */
  function renderPlanNote(dateKey) {
    const hoy = U.todayKey();
    const semanas = S.planWeeks();
    let texto = null;
    let offset = 0;

    if (dateKey === hoy && els.weekRecap.hidden && planHabits().length) {
      if (U.fromKey(hoy).getDay() === 0 && !S.isWeekLocked(semanas[1])) {
        texto = 'La semana que viene está sin planificar';
        offset = 1;
      } else if (!S.isWeekLocked(semanas[0])) {
        texto = 'Esta semana está sin planificar';
      }
    }

    els.planNote.hidden = !texto;
    if (!texto) return;
    els.planNote.dataset.week = String(offset);
    els.planNoteText.textContent = texto;
  }

  /* ── Peso ─────────────────────────────────────────────────── */

  const fmtKg = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function kg(n) { return fmtKg.format(n) + ' kg'; }

  /** Con signo y menos de verdad: "+0,4 kg", "−0,6 kg". */
  function kgDelta(n) {
    if (n === null) return '—';
    if (n === 0) return 'Igual';
    return (n > 0 ? '+' : '−') + fmtKg.format(Math.abs(n)) + ' kg';
  }

  /** El campo del peso en Hoy, para el día que se esté mirando. */
  function renderWeightEntry(dateKey) {
    const hoyPeso = S.getWeight(dateKey);

    if (document.activeElement !== els.weightInput) {
      els.weightInput.value = hoyPeso === null ? '' : hoyPeso;
    }

    // La pista no repite lo que ya está en el campo: si hay peso, da la media
    // de la semana, que es el dato que importa; si no, el último apuntado.
    if (hoyPeso !== null) {
      const media = St.weightAvg7(dateKey);
      els.weightHint.textContent = 'Media de 7 días: ' + kg(media) + '.';
      return;
    }

    const ultimo = St.weightOnOrBefore(U.addDaysKey(dateKey, -1));
    if (!ultimo) {
      els.weightHint.textContent = 'Opcional. Mejor siempre a la misma hora.';
      return;
    }
    const dias = U.daysBetween(ultimo.date, dateKey);
    els.weightHint.textContent = 'Último: ' + kg(ultimo.kg) + ' · ' +
      (dias === 1 ? 'ayer' : 'hace ' + dias + ' días') + '.';
  }

  /**
   * La tarjeta de Histórico: cuatro cifras y la gráfica. Los cambios no se
   * pintan en verde ni en rojo a propósito: si subir es bueno o malo
   * depende de lo que busques, y la app no lo sabe.
   */
  function renderWeight(todayKey, days) {
    const resumen = St.weightSummary(todayKey, days);
    const vacio = !resumen;
    const meta = St.weightGoal(todayKey);

    renderWeightGoal(meta);

    // Peso de un mes: no se puede apuntar un mes que aún no ha llegado, y
    // de entrada propone el anterior, que es el que se suele querer rellenar.
    const esteMes = todayKey.slice(0, 7);
    els.weightMonthInput.max = esteMes;
    if (!els.weightMonthInput.value) {
      const d = U.fromKey(todayKey);
      els.weightMonthInput.value = U.toKey(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7);
    }

    els.weightEmpty.hidden = !vacio;
    els.weightStats.hidden = vacio;
    els.weightChart.hidden = vacio;
    els.weightLegend.hidden = vacio;
    if (vacio) return;

    const dias = U.daysBetween(resumen.last.date, todayKey);
    const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : 'hace ' + dias + ' días';

    const fichas = [
      { valor: kg(resumen.last.kg), etiqueta: 'Último · ' + cuando },
      { valor: kg(resumen.avg), etiqueta: 'Media de 7 días' },
      { valor: kgDelta(resumen.change7), etiqueta: 'En 7 días',
        nota: resumen.change7 === null ? 'Sin pesadas hace una semana' : null },
      { valor: kgDelta(resumen.change30), etiqueta: 'En 30 días',
        nota: resumen.change30 === null ? 'Sin pesadas hace un mes' : null }
    ];

    const frag = document.createDocumentFragment();
    fichas.forEach(function (f) {
      const li = el('li', { class: 'weight-stat', title: f.nota || null });
      li.appendChild(el('p', { class: 'weight-stat__value', text: f.valor }));
      li.appendChild(el('p', { class: 'weight-stat__label', text: f.etiqueta }));
      frag.appendChild(li);
    });

    if (resumen.min !== null && resumen.min !== resumen.max) {
      frag.appendChild(el('li', {
        class: 'weight-stat weight-stat--range',
        text: 'En el periodo, entre ' + kg(resumen.min) + ' y ' + kg(resumen.max) + '.'
      }));
    }

    els.weightStats.textContent = '';
    els.weightStats.appendChild(frag);

    els.weightLegendGoal.hidden = !drawWeightChart(St.weightSeries(todayKey, days), meta ? meta.goal : null);
  }

  /**
   * El objetivo y el ritmo, en una frase. Neutra a propósito, como el resto
   * de la tarjeta: "a 3 kg" vale igual para quien quiere bajar que subir.
   */
  function renderWeightGoal(meta) {
    if (document.activeElement !== els.weightGoalInput) {
      els.weightGoalInput.value = meta ? meta.goal : '';
    }

    if (!meta) {
      els.weightGoalText.textContent = 'Opcional. Con un objetivo verás cuánto te falta y a qué ritmo vas.';
      return;
    }
    if (meta.status === 'nodata') {
      els.weightGoalText.textContent = 'Apunta tu peso en Hoy para ver cuánto te falta.';
      return;
    }
    if (meta.status === 'arrived') {
      els.weightGoalText.textContent = 'En tu objetivo: la media de 7 días está en ' + kg(meta.current) + '.';
      return;
    }

    const falta = 'A ' + kg(Math.abs(meta.remaining)) + ' del objetivo';
    const ritmo = meta.rate === null ? '' : kgDelta(meta.rate) + ' por semana';
    let txt;

    if (meta.status === 'norate') txt = falta + '. Con dos semanas de pesadas se calcula tu ritmo.';
    else if (meta.status === 'stable') txt = falta + '. Ahora mismo estás estable.';
    else if (meta.status === 'away') txt = falta + ', pero vas en la otra dirección (' + ritmo + ').';
    else if (meta.eta) {
      txt = falta + '. A ' + ritmo + ', unas ' + meta.weeks + (meta.weeks === 1 ? ' semana' : ' semanas') +
            ' (hacia el ' + U.formatShort(U.fromKey(meta.eta)) + ').';
    } else txt = falta + '. A ' + ritmo + ', más de tres años.';

    els.weightGoalText.textContent = txt;
  }

  /**
   * Puntos para cada pesada y una línea para la media de 7 días. La línea
   * es lo que hay que leer; los puntos están para ver cuánto baila el dato
   * de un día a otro y no fiarse de uno suelto.
   */
  function drawWeightChart(series, goal) {
    // El ancho del dibujo es el de la tarjeta, no uno fijo: así una unidad
    // del SVG es un píxel de pantalla y el texto del eje se lee igual en el
    // móvil que en el ordenador. Con un ancho fijo de 600, en el móvil se
    // encogía a la mitad y quedaba ilegible.
    const W = Math.max(280, Math.round(els.weightChart.clientWidth) || 360);
    const H = 180;
    const m = { l: 44, r: 12, t: 12, b: 26 };

    const valores = [];
    series.forEach(function (p) {
      if (p.kg !== null) valores.push(p.kg);
      if (p.avg !== null) valores.push(p.avg);
    });

    let lo = Math.min.apply(null, valores);
    let hi = Math.max.apply(null, valores);

    // El objetivo entra en la escala solo si está cerca: uno a 15 kg
    // aplastaría la gráfica hasta dejarla plana. Lejos, ya lo dice el texto.
    const conMeta = goal !== null && goal !== undefined && goal >= lo - 3 && goal <= hi + 3;
    if (conMeta) {
      lo = Math.min(lo, goal);
      hi = Math.max(hi, goal);
    }
    // Con muy poca variación la gráfica exageraría décimas hasta parecer un
    // precipicio: se fuerza un margen mínimo de dos kilos.
    if (hi - lo < 2) {
      const centro = (hi + lo) / 2;
      lo = centro - 1;
      hi = centro + 1;
    }
    lo = Math.floor(lo * 2) / 2 - 0.5;
    hi = Math.ceil(hi * 2) / 2 + 0.5;

    const n = Math.max(1, series.length - 1);
    const x = function (i) { return m.l + (i / n) * (W - m.l - m.r); };
    const y = function (v) { return m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b); };

    const svg = svgEl('svg', {
      class: 'wchart', viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': 'Evolución del peso en ' + series.length + ' días'
    });

    // Tres líneas de referencia con su valor.
    [lo, (lo + hi) / 2, hi].forEach(function (v) {
      svg.appendChild(svgEl('line', {
        class: 'wchart__grid', x1: m.l, x2: W - m.r, y1: y(v), y2: y(v)
      }));
      const t = svgEl('text', { class: 'wchart__axis', x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' });
      t.textContent = fmtKg.format(v);
      svg.appendChild(t);
    });

    if (conMeta) {
      svg.appendChild(svgEl('line', {
        class: 'wchart__goal', x1: m.l, x2: W - m.r, y1: y(goal), y2: y(goal)
      }));
    }

    // La media: un tramo por cada racha de días con dato, sin inventar el
    // hueco entre dos semanas sin pesarse.
    let d = '';
    let dentro = false;
    series.forEach(function (p, i) {
      if (p.avg === null) { dentro = false; return; }
      d += (dentro ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p.avg).toFixed(1);
      dentro = true;
    });
    if (d) svg.appendChild(svgEl('path', { class: 'wchart__avg', d: d }));

    series.forEach(function (p, i) {
      if (p.kg === null) return;
      const c = svgEl('circle', { class: 'wchart__dot', cx: x(i), cy: y(p.kg), r: 3.2 });
      const t = svgEl('title');
      t.textContent = U.formatShort(U.fromKey(p.key)) + ': ' + kg(p.kg);
      c.appendChild(t);
      svg.appendChild(c);
    });

    // Fechas en los extremos: con eso se lee el periodo sin saturar el eje.
    [0, series.length - 1].forEach(function (i, j) {
      if (!series[i]) return;
      const t = svgEl('text', {
        class: 'wchart__axis', x: x(i), y: H - 6, 'text-anchor': j === 0 ? 'start' : 'end'
      });
      t.textContent = U.formatShort(U.fromKey(series[i].key));
      svg.appendChild(t);
    });

    els.weightChart.textContent = '';
    els.weightChart.appendChild(svg);
    return conMeta;
  }

  /* ── Marcar un día ────────────────────────────────────────── */

  /** El motivo de un día en una línea, con su nota si la lleva. */
  function dayMarkLabel(mark) {
    if (!mark) return '';
    const motivo = mark.reason ? U.dayReasonById(mark.reason) : null;
    const nombre = motivo ? motivo.name : 'Día salvado';
    // Lo escrito a mano es una nota más: con las notas ocultas no sale.
    return mark.note && !S.getSettings().hideNotes ? nombre + ' · ' + mark.note : nombre;
  }

  function dayMarkSummary(mark) {
    return dayMarkLabel(mark) + (mark.skip
      ? ' · no cuenta para las rachas.'
      : ' · el día sigue contando.');
  }

  function openDayModal(dateKey) {
    const mark = S.getDayMark(dateKey);
    const freezes = S.getGame().freezes;

    els.dayForm.dataset.day = dateKey;
    els.dayModalTitle.textContent = 'El ' + U.formatLong(U.fromKey(dateKey));

    const frag = document.createDocumentFragment();
    U.DAY_REASONS.forEach(function (motivo, i) {
      const label = el('label', { class: 'reason' });
      const radio = el('input', {
        type: 'radio', name: 'dayReason', value: motivo.id, class: 'reason__input'
      });
      radio.checked = mark ? mark.reason === motivo.id : i === 0;

      label.appendChild(radio);
      label.appendChild(el('span', { class: 'reason__icon', 'aria-hidden': 'true', text: motivo.icon }));
      label.appendChild(el('span', { class: 'reason__name', text: motivo.name }));
      frag.appendChild(label);
    });

    const legend = $('legend', els.dayReasons);
    els.dayReasons.textContent = '';
    if (legend) els.dayReasons.appendChild(legend);
    els.dayReasons.appendChild(frag);

    // Si venía salvado sin motivo (los días congelados de antes), ninguno
    // queda marcado y el usuario elige uno ahora si quiere.
    if (mark && !mark.reason) {
      U.$$('input[name="dayReason"]', els.dayReasons).forEach(function (r) { r.checked = false; });
    }

    els.dayReasonNote.value = mark ? mark.note : '';
    syncDayNote();

    const yaSalvado = !!(mark && mark.skip);
    // Pesadilla (2.21.0): sin comodines. Lo ya salvado se respeta.
    const pesadilla = St.modeIdOf(U.todayKey()) === 'pesadilla';
    els.daySkip.checked = yaSalvado;
    els.daySkip.disabled = (!yaSalvado && freezes <= 0) || (pesadilla && !yaSalvado);
    els.daySkipHint.textContent = yaSalvado
      ? 'Al quitarlo recuperas el comodín.'
      : pesadilla ? 'Modo Pesadilla: sin comodines.'
      : freezes > 0
        ? 'Te quedan ' + freezes + (freezes === 1 ? ' comodín' : ' comodines') + '.'
        : 'Sin comodines. Recuperas uno cada semana, hasta 4.';

    els.btnClearDay.hidden = !mark;

    lastFocused = document.activeElement;
    els.dayModal.hidden = false;
    document.body.style.overflow = 'hidden';
    const primero = $('.reason__input', els.dayReasons);
    if (primero) primero.focus();
  }

  function closeDayModal() {
    els.dayModal.hidden = true;
    document.body.style.overflow = '';
    delete els.dayForm.dataset.day;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  function syncDayNote() {
    const marcado = $('input[name="dayReason"]:checked', els.dayReasons);
    els.dayNoteField.hidden = !marcado || marcado.value !== 'otro';
  }

  function readDayForm() {
    const marcado = $('input[name="dayReason"]:checked', els.dayReasons);
    return {
      dateKey: els.dayForm.dataset.day || null,
      reason: marcado ? marcado.value : null,
      note: els.dayReasonNote.value.trim(),
      skip: els.daySkip.checked
    };
  }

  /* ── Notas ────────────────────────────────────────────────
     Todo sale de state.notes, que existe desde la primera versión. Lo
     único que pasaba es que solo se veía la del día que estuvieras
     mirando: lo escrito estaba ahí y era invisible. ─────────────────── */

  /**
   * Un campo de texto que crece con lo que se escribe. Se pone la altura a
   * `auto` antes de medir porque scrollHeight nunca encoge por su cuenta:
   * sin eso, al borrar líneas el campo se quedaría grande para siempre.
   */
  function growField(node) {
    node.style.height = 'auto';
    node.style.height = node.scrollHeight + 'px';
  }

  /** Cómo fue ese día, en corto. Es lo que le da contexto a lo escrito. */
  function noteDayTag(dateKey) {
    if (S.isFrozen(dateKey)) return { text: 'Día congelado', state: 'frozen' };

    const day = St.dayStats(dateKey);
    if (!day.total) return null;

    if (day.perfect) return { text: 'Día perfecto · ' + day.done + ' de ' + day.total, state: 'perfect' };
    return { text: day.done + ' de ' + day.total, state: day.pct >= 50 ? 'ok' : 'low' };
  }

  function renderNotes(dateKey, query, editingKey) {
    const hoy = U.todayKey();
    const notes = S.getState().notes;
    const busca = (query || '').trim().toLowerCase();

    // El campo de arriba escribe siempre en HOY, mires el día que mires:
    // es un diario, y lo que se escribe se escribe ahora.
    if (document.activeElement !== els.notesToday) {
      els.notesToday.value = S.getNote(hoy);
      growField(els.notesToday);
    }

    renderFreeNotes(busca, editingKey);

    const claves = Object.keys(notes)
      .filter(function (k) { return !busca || notes[k].toLowerCase().indexOf(busca) >= 0; })
      .sort()
      .reverse();

    const total = Object.keys(notes).length;
    els.notesCount.textContent = busca
      ? claves.length + ' de ' + total
      : total + (total === 1 ? ' nota' : ' notas');

    const frag = document.createDocumentFragment();

    claves.forEach(function (key) {
      /* Antes la entrada entera era un botón que llevaba al día. Ahora hay
         dos acciones, así que cada una tiene el suyo: la fecha lleva al día
         y el lápiz edita aquí mismo. El texto deja de ser pulsable, y con
         eso también se puede seleccionar y copiar. */
      const editando = key === editingKey;
      const largo = U.formatLong(U.fromKey(key));
      const item = el('li', { class: 'note-entry' + (editando ? ' is-editing' : '') });

      const head = el('div', { class: 'note-entry__head' });

      const dias = U.daysBetween(key, hoy);
      const cuando = dias === 0 ? 'Hoy' : dias === 1 ? 'Ayer' : largo;
      head.appendChild(el('button', {
        type: 'button', class: 'note-entry__date', 'data-day': key,
        'aria-label': 'Ir al ' + largo, text: cuando + ' ›'
      }));

      const tag = noteDayTag(key);
      if (tag) {
        head.appendChild(el('span', {
          class: 'note-entry__tag', 'data-state': tag.state, text: tag.text
        }));
      }

      head.appendChild(el('button', {
        type: 'button', class: 'icon-btn note-entry__edit', 'data-edit': key,
        'aria-pressed': editando ? 'true' : 'false',
        'aria-label': (editando ? 'Terminar de editar la nota del ' : 'Editar la nota del ') + largo,
        title: editando ? 'Listo' : 'Editar',
        text: editando ? '✓' : '✎'
      }));

      item.appendChild(head);

      if (editando) {
        const ta = el('textarea', {
          class: 'input input--area note-grow note-entry__input', 'data-note': key,
          rows: '3', 'aria-label': 'Nota del ' + largo
        });
        ta.value = notes[key];
        item.appendChild(ta);
      } else {
        item.appendChild(el('p', { class: 'note-entry__text', text: notes[key] }));
      }

      frag.appendChild(item);
    });

    els.notesList.textContent = '';
    els.notesList.appendChild(frag);

    // El campo de edición se mide ya en el documento: oculto daría altura 0.
    const editor = $('.note-entry__input', els.notesList);
    if (editor) growField(editor);

    // Dos vacíos distintos: no haber escrito nunca, y no encontrar nada.
    els.notesList.hidden = !claves.length;
    els.emptyNotes.hidden = claves.length > 0;

    if (!claves.length) {
      els.emptyNotesTitle.textContent = busca ? 'Sin resultados' : 'Aún no hay notas';
      els.emptyNotesText.textContent = busca
        ? 'Ninguna nota contiene "' + query.trim() + '".'
        : 'Lo que escribas cada día se queda aquí, junto a cómo te fue. ' +
          'Dentro de unos meses es lo que te dirá por qué una racha se rompió.';
    }
  }

  /**
   * Notas libres. Se editan igual que las del día —lápiz, y ✓ para
   * terminar—, con un título opcional. `editingKey` es 'free:<id>' cuando la
   * abierta es una de estas: así las dos listas comparten un solo "qué se
   * está editando" y nunca hay dos editores abiertos a la vez.
   */
  function renderFreeNotes(busca, editingKey) {
    const hoy = U.todayKey();
    const todas = S.getFreeNotes();
    const lista = todas.filter(function (n) {
      return !busca || (n.title + '\n' + n.text).toLowerCase().indexOf(busca) >= 0;
    });

    const frag = document.createDocumentFragment();
    lista.forEach(function (n) {
      const editando = editingKey === 'free:' + n.id;
      const titulo = n.title || 'Sin título';
      const item = el('li', { class: 'note-entry free-note' + (editando ? ' is-editing' : '') });

      const head = el('div', { class: 'note-entry__head' });
      // Mientras se edita, el título ya está en su campo: arriba no se repite.
      head.appendChild(el('span', {
        class: 'free-note__title' + (n.title && !editando ? '' : ' is-empty'),
        text: editando ? 'Editando' : titulo
      }));

      const dia = U.toKey(new Date(n.updated || Date.now()));
      const dias = U.daysBetween(dia, hoy);
      head.appendChild(el('span', {
        class: 'note-entry__tag',
        text: dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : U.formatShort(U.fromKey(dia))
      }));

      head.appendChild(el('button', {
        type: 'button', class: 'icon-btn note-entry__edit', 'data-free-edit': n.id,
        'aria-pressed': editando ? 'true' : 'false',
        'aria-label': (editando ? 'Terminar de editar ' : 'Editar ') + titulo,
        title: editando ? 'Listo' : 'Editar',
        text: editando ? '✓' : '✎'
      }));
      item.appendChild(head);

      if (editando) {
        const t = el('input', {
          type: 'text', class: 'input free-note__title-input', 'data-free': n.id,
          maxlength: '60', placeholder: 'Título (opcional)', 'aria-label': 'Título de la nota'
        });
        t.value = n.title;
        item.appendChild(t);

        const ta = el('textarea', {
          class: 'input input--area note-grow free-note__input', 'data-free': n.id,
          rows: '3', placeholder: 'Escribe…', 'aria-label': 'Texto de la nota'
        });
        ta.value = n.text;
        item.appendChild(ta);

        const foot = el('div', { class: 'free-note__foot' });
        foot.appendChild(el('button', {
          type: 'button', class: 'btn btn--ghost btn--danger', 'data-free-delete': n.id, text: 'Eliminar'
        }));
        item.appendChild(foot);
      } else if (n.text.trim()) {
        item.appendChild(el('p', { class: 'note-entry__text', text: n.text }));
      }

      frag.appendChild(item);
    });

    els.freeNotesList.textContent = '';
    els.freeNotesList.appendChild(frag);
    els.freeNotesList.hidden = !lista.length;

    const editor = $('.free-note__input', els.freeNotesList);
    if (editor) growField(editor);

    els.freeNotesHint.hidden = lista.length > 0;
    els.freeNotesHint.textContent = busca && todas.length
      ? 'Ninguna nota libre contiene "' + busca + '".'
      : 'Objetivos, listas, ideas… lo que no va atado a un día.';
  }

  /* ── Celdas del calendario ────────────────────────────────── */

  /** Una celda pulsable que lleva a ese día. `dateKey` null = hueco. */
  function heatCell(dateKey, level, label, opts) {
    if (!dateKey) return el('div', { class: 'heat heat--empty', 'aria-hidden': 'true' });

    const cell = el('button', {
      type: 'button',
      class: 'heat',
      'data-date': dateKey,
      'data-level': level === null ? '0' : String(level),
      'data-today': opts.isToday ? 'true' : null,
      'data-frozen': opts.frozen ? 'true' : null,
      title: label,
      'aria-label': label
    });
    if (level === null) cell.classList.add('heat--empty');
    if (opts.future) cell.disabled = true;
    // La nota del día en una esquina (2.10.0), solo en el calendario general.
    if (opts.grade) {
      cell.dataset.grade = opts.grade;
      cell.appendChild(el('span', { class: 'heat__grade', 'aria-hidden': 'true', text: opts.grade }));
    }
    return cell;
  }

  function dayCellLabel(dateKey, day) {
    const date = U.formatShort(U.fromKey(dateKey));
    if (!day.total) return date + ': sin hábitos';
    return date + ': ' + day.done + ' de ' + day.total +
           (day.frozen ? ' · día congelado' : '');
  }

  /* ── Vista de progreso ────────────────────────────────────── */

  /**
   * Escribe una cifra contando hasta ella. Solo se anima si el número cambia,
   * para que repintar la vista no vuelva a lanzar la cuenta cada vez.
   */
  function setStat(node, text) {
    if (node.textContent === text) return;

    const target = parseFloat(text);
    const previo = parseFloat(node.textContent);
    const desde = isFinite(previo) ? previo : 0;

    // El valor definitivo se escribe ya: la cuenta es decoración y no puede
    // ser la única vía por la que el número llega a la pantalla. Si el
    // navegador no ejecuta el rAF (pestaña de fondo), el dato sigue ahí.
    node.textContent = text;

    if (prefersReducedMotion() || !isFinite(target) || document.hidden) return;

    const sufijo = text.replace(/^-?[\d.]+/, '');
    const inicio = performance.now();

    function paso(ahora) {
      const t = Math.min(1, (ahora - inicio) / 700);
      const suave = 1 - Math.pow(1 - t, 3);
      node.textContent = Math.round(desde + (target - desde) * suave) + sufijo;
      if (t < 1) requestAnimationFrame(paso);
      else node.textContent = text;
    }
    requestAnimationFrame(paso);
  }

  /**
   * Progreso: quién eres. Nivel, atributos, rachas y logros.
   * El calendario y la gráfica viven en Histórico desde la 1.6.0 — eran
   * series temporales metidas en una pantalla de personaje.
   */
  function renderProgress(dateKey) {
    renderLevelPanel();
    setStat(els.statStreak, String(St.topStreak(dateKey)));
    setStat(els.statBest, String(S.getGame().bestStreak));
    // Misiones = veces que se ha cumplido un hábito. Logros = los ya ganados.
    setStat(els.statQuests, String(St.totalCompletions()));
    setStat(els.statTrophies, S.getGame().achievements.length + '/' + St.ACHIEVEMENTS.length);
    renderAttributes(dateKey);
    renderRewards();
    renderGoals();
    renderStreakPenalty(dateKey);
    renderSysLog();
    renderStreakPair(dateKey);
    renderAscents();

    renderStreakList(dateKey);
    renderThreatPanel(dateKey);                // panel de amenazas (2.19.0)
    renderInbox();                             // bandeja del Sistema (2.20.0)
    renderChronicle();                         // crónica del jugador (2.21.0)
    renderAvoidList(dateKey);
    renderAchievements();
  }

  /**
   * Pinta el tramo gris de una ficha de cumplimiento: dónde quedaría el
   * porcentaje si se cumplieran los `faltan` hábitos que quedan hoy.
   *
   * El día de hoy ya está dentro del total del periodo —lo que falta no
   * engorda el denominador—, así que la cuenta es directa.
   */
  function aheadStat(ghost, hint, rate, faltan) {
    const hay = faltan > 0 && rate.total > 0;
    const pct = hay ? Math.round(((rate.done + faltan) / rate.total) * 100) : 0;

    ghost.hidden = !hay;
    ghost.style.setProperty('--pct', pct);

    hint.hidden = !hay || pct === rate.pct;
    hint.textContent = hay ? 'Hasta ' + pct + '% si cumples hoy' : '';
  }

  /**
   * La parte de Histórico que depende del periodo: cumplimiento de la semana
   * y del mes, calendario y gráfica de evolución.
   */
  function renderHistory(dateKey, period, scale) {
    const weekStart = S.getSettings().weekStart;
    const week = St.weekRate(dateKey, weekStart);
    const month = St.monthRate(dateKey);

    setStat(els.statWeek, week.total ? week.pct + '%' : '—');
    setStat(els.statMonth, month.total ? month.pct + '%' : '—');

    // Las barras muestran el mismo dato que la cifra, no uno nuevo
    els.statWeekBar.style.setProperty('--pct', week.total ? week.pct : 0);
    els.statMonthBar.style.setProperty('--pct', month.total ? month.pct : 0);

    // Previsión: solo tiene sentido mirando el día de hoy. En un periodo
    // pasado no queda nada por cumplir, así que no se pinta nada.
    const pend = dateKey === U.todayKey() ? St.pendingToday(dateKey) : { habits: 0, xp: 0 };
    aheadStat(els.statWeekGhost, els.statWeekAhead, week, pend.habits);
    aheadStat(els.statMonthGhost, els.statMonthAhead, month, pend.habits);

    renderMoodCard(U.todayKey());

    const yearMode = scale === 'year';
    const today = U.todayKey();
    let series;
    let periodLabel;

    if (yearMode) {
      renderYear(period.getFullYear(), weekStart);
      periodLabel = String(period.getFullYear());
      series = St.yearSeries(period.getFullYear(), today);
      els.chartTitle.textContent = 'Evolución mes a mes';
    } else {
      renderMonth(period, weekStart);
      periodLabel = U.formatMonth(period);
      series = St.monthSeries(period.getFullYear(), period.getMonth(), today);
      els.chartTitle.textContent = 'Evolución día a día';
    }

    // Un calendario o una gráfica sin un solo registro no es una rejilla
    // vacía: es un mensaje. Se cambia el bloque entero.
    const vacio = !series.some(function (p) { return p.touched; });

    els.heatmap.hidden = yearMode || vacio;
    els.yearScroll.hidden = !yearMode || vacio;
    els.calendarEmpty.hidden = !vacio;
    els.heatmapLegend.hidden = vacio;
    els.calendarEmptyText.textContent = yearMode
      ? 'Aún no hay datos este año'
      : 'Aún no hay datos este mes';

    els.chart.hidden = vacio;
    els.chartData.hidden = vacio;
    els.chartEmpty.hidden = !vacio;

    if (!vacio) renderChart(series, scale, periodLabel);
    else els.chartReadout.textContent = 'Sin registros en este periodo.';
  }

  /**
   * Días en que se subió de nivel (2.10.7): { fecha → { level, rank } }, con
   * el nivel más alto de ese día y si alguno abrió rango. Sale del registro de
   * ascensos y se rehace solo si ha cambiado.
   */
  let levelDaysCache = { n: -1, map: {} };

  function levelDays() {
    const log = S.getLevelLog();
    if (log.length === levelDaysCache.n) return levelDaysCache.map;
    const map = {};
    log.forEach(function (e) {
      const r = St.rankForLevel(e.level);
      const prev = map[e.date];
      map[e.date] = {
        level: prev ? Math.max(prev.level, e.level) : e.level,
        rank: (prev && prev.rank) || (r && r.from === e.level ? r : null)
      };
    });
    levelDaysCache = { n: log.length, map: map };
    return map;
  }

  /** Una celda de día del calendario general. `dayStats` es caro: se calcula una vez. */
  function dayCell(key, today) {
    if (!key) return heatCell(null);

    const day = St.dayStats(key);
    const nota = key > today || (key === today && !day.done) ? null : St.dayGrade(key, day);
    const subida = levelDays()[key];
    const cell = heatCell(key, St.heatLevel(day),
                    dayCellLabel(key, day) + (nota ? ' · nota ' + nota.letter : '') +
                    (subida ? ' · subiste al nivel ' + subida.level +
                              (subida.rank ? ' (rango ' + subida.rank.letter + ')' : '') : ''), {
      isToday: key === today, frozen: day.frozen, future: key > today,
      grade: nota ? nota.letter : null
    });
    // ▲ en el día en que subiste de nivel; dorado si abriste rango (2.10.7).
    if (subida && cell.tagName === 'BUTTON') {
      cell.dataset.levelup = subida.rank ? 'rank' : 'level';
      cell.appendChild(el('span', { class: 'heat__lvl', 'aria-hidden': 'true', text: '▲' }));
    }
    return cell;
  }

  function renderMonth(monthDate, weekStart) {
    const cells = U.monthGrid(monthDate.getFullYear(), monthDate.getMonth(), weekStart);
    const frag = document.createDocumentFragment();
    const today = U.todayKey();

    U.weekdayLabels(weekStart).forEach(function (label) {
      frag.appendChild(el('div', { class: 'heatmap__dow', 'aria-hidden': 'true', text: label }));
    });

    cells.forEach(function (key) { frag.appendChild(dayCell(key, today)); });

    els.heatmap.textContent = '';
    els.heatmap.appendChild(frag);
    els.monthLabel.textContent = U.formatMonth(monthDate);
  }

  function renderYear(year, weekStart) {
    const frag = document.createDocumentFragment();
    const today = U.todayKey();

    U.yearGrid(year, weekStart).forEach(function (key) {
      frag.appendChild(dayCell(key, today));
    });

    els.yearGrid.textContent = '';
    els.yearGrid.appendChild(frag);
    els.monthLabel.textContent = String(year);
  }

  /* ── Vista de semana ──────────────────────────────────────
     Filas de hábitos por columnas de días: el plan y el
     marcador en la misma rejilla. ─────────────────────────── */

  const CELL_LABEL = {
    done: 'cumplido', pending: 'pendiente', missed: 'sin cumplir',
    frozen: 'día congelado', future: 'aún por llegar', off: 'no toca',
    asleep: 'dormido (ausencia, no cuenta)'
  };

  /** El glifo de cada celda. Lo pinta el CSS desde data-mark. */
  function WEEK_MARK(state, parcial, ratio) {
    // Dormido (2.21.0): lo apuntado se ve (✓ o •); sin apuntar, «z».
    if (state === 'asleep') return ratio >= 1 ? '✓' : parcial ? '•' : 'z';
    if (state === 'done') return '✓';
    if (state === 'frozen') return '❄';
    if (state === 'marked') return '·';
    if (parcial) return '•';
    if (state === 'missed') return '✕';
    return '';                      // pendiente y futuro van en blanco
  }

  /**
   * Lo acumulado de los hábitos por cantidad en la semana mostrada. La
   * rejilla dice si cumpliste; esto dice cuánto, que en los pasos es la
   * pregunta de verdad.
   */
  function renderWeekTotals(dateKeys) {
    const frag = document.createDocumentFragment();
    let alguno = false;

    S.getHabits()
      .filter(function (h) { return h.type === 'quantity'; })
      .forEach(function (habit) {
        const total = St.habitSumOver(habit, dateKeys);
        if (!total) return;
        alguno = true;

        const item = el('li', { class: 'week-total' });
        item.style.setProperty('--habit-color', habit.color);
        item.appendChild(el('span', { 'aria-hidden': 'true', text: habit.icon }));
        item.appendChild(el('strong', { text: fmtNum.format(total) }));
        item.appendChild(el('span', { class: 'week-total__unit', text: habit.target.unit }));
        item.setAttribute('aria-label', habit.name + ': ' + fmtNum.format(total) + ' ' +
                                        habit.target.unit + ' esta semana');
        frag.appendChild(item);
      });

    els.weekTotals.textContent = '';
    els.weekTotals.appendChild(frag);
    els.weekTotals.hidden = !alguno;
  }

  function renderWeek(dateKeys, todayKey) {
    const weekStart = S.getSettings().weekStart;
    const rows = St.weekMatrix(dateKeys, todayKey);
    // Los días que aún no han llegado no cuentan como fallados
    const rate = St.rateOver(dateKeys.filter(function (k) { return k <= todayKey; }));

    els.weekLabel.textContent =
      U.formatShort(U.fromKey(dateKeys[0])) + ' – ' + U.formatShort(U.fromKey(dateKeys[6]));
    els.btnThisWeek.hidden = dateKeys.indexOf(todayKey) >= 0;

    els.weekSummary.textContent = rate.total
      ? rate.done + ' de ' + rate.total + ' cumplidos · ' + rate.pct + '%'
      : 'Nada previsto en esta semana.';

    renderWeekTotals(dateKeys);

    els.emptyWeek.hidden = rows.length > 0;
    els.weekGrid.hidden = rows.length === 0;
    if (!rows.length) { els.weekGrid.textContent = ''; return; }

    const frag = document.createDocumentFragment();

    // Cabecera: inicial del día y número, con hoy destacado
    frag.appendChild(el('div', { class: 'week-grid__corner', 'aria-hidden': 'true' }));
    U.weekdayLabels(weekStart).forEach(function (letter, i) {
      const key = dateKeys[i];
      const head = el('div', {
        class: 'week-grid__head',
        'data-today': key === todayKey ? 'true' : null
      });
      head.appendChild(el('span', { class: 'week-grid__dow', text: letter }));
      head.appendChild(el('span', { class: 'week-grid__num', text: String(U.fromKey(key).getDate()) }));
      frag.appendChild(head);
    });

    rows.forEach(function (row) {
      const name = el('div', { class: 'week-grid__name' });
      name.style.setProperty('--habit-color', row.habit.color);
      name.appendChild(el('span', { class: 'week-grid__icon', 'aria-hidden': 'true', text: row.habit.icon }));
      name.appendChild(el('span', { class: 'week-grid__label', text: row.habit.name }));
      name.appendChild(typeBadge(row.habit, 'week-grid__type'));
      frag.appendChild(name);

      row.cells.forEach(function (cell) {
        const label = row.habit.name + ', ' +
                      U.formatShort(U.fromKey(cell.key)) + ': ' + CELL_LABEL[cell.state];

        if (cell.state === 'off') {
          frag.appendChild(el('div', {
            class: 'week-cell', 'data-state': 'off', 'data-level': '0', 'data-mark': '–',
            title: label, 'aria-label': label, role: 'img'
          }));
          return;
        }

        const detail = cell.level && cell.state !== 'done'
          ? label + ' · ' + Math.round(cell.ratio * 100) + '%'
          : label;

        // A medias = empezado pero sin llegar a la meta. Merece su propio
        // símbolo: con solo el relleno no se distingue de un día en blanco.
        const parcial = cell.state !== 'done' && cell.ratio > 0;

        const btn = el('button', {
          type: 'button',
          class: 'week-cell',
          'data-state': cell.state,
          'data-level': String(cell.level),
          'data-date': cell.key,
          'data-partial': parcial ? 'true' : null,
          'data-mark': WEEK_MARK(cell.state, parcial, cell.ratio),
          title: detail,
          'aria-label': detail
        });
        btn.style.setProperty('--habit-color', row.habit.color);
        if (cell.state === 'future') btn.disabled = true;
        frag.appendChild(btn);
      });
    });

    els.weekGrid.textContent = '';
    els.weekGrid.appendChild(frag);
  }

  /* ── Selector de emojis ───────────────────────────────────── */

  function buildEmojiPicker() {
    const frag = document.createDocumentFragment();

    EMOJI_GROUPS.forEach(function (group) {
      frag.appendChild(el('p', { class: 'emoji-picker__group', text: group.name }));
      const grid = el('div', { class: 'emoji-picker__grid' });

      group.items.forEach(function (emoji) {
        grid.appendChild(el('button', {
          type: 'button', class: 'emoji-picker__item', 'data-emoji': emoji,
          'aria-pressed': 'false', text: emoji
        }));
      });

      frag.appendChild(grid);
    });

    els.emojiPicker.appendChild(frag);
  }

  function markSelectedEmoji(value) {
    U.$$('.emoji-picker__item', els.emojiPicker).forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.emoji === value ? 'true' : 'false');
    });
  }

  function toggleEmojiPicker(open) {
    const next = open === undefined ? els.emojiPicker.hidden : open;
    els.emojiPicker.hidden = !next;
    els.btnEmoji.setAttribute('aria-expanded', next ? 'true' : 'false');
    if (next) markSelectedEmoji(field('icon').value.trim());
  }

  /* ── Gráfica de evolución ─────────────────────────────────
     SVG a tamaño real (no escalado por viewBox): así las
     etiquetas miden lo mismo en el móvil que en el escritorio.
     ──────────────────────────────────────────────────────── */

  const CHART = { h: 190, ml: 28, mr: 6, mt: 10, mb: 22, minW: 280 };

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    return node;
  }

  /** Barra con el extremo superior redondeado y la base a ras del eje. */
  function barPath(x, y, w, base) {
    const r = Math.min(4, w / 2, base - y);
    if (r <= 0) return 'M' + x + ',' + base + 'h' + w + 'v0z';
    return 'M' + x + ',' + base +
           'V' + (y + r) +
           'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + -r +
           'h' + (w - 2 * r) +
           'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + r +
           'V' + base + 'z';
  }

  function renderChart(series, scale, periodLabel) {
    const width = Math.max(els.chart.clientWidth || 0, CHART.minW);
    const plotW = width - CHART.ml - CHART.mr;
    const plotH = CHART.h - CHART.mt - CHART.mb;
    const base = CHART.mt + plotH;

    const rate = St.seriesRate(series);
    const unit = scale === 'year' ? 'mes' : 'día';

    const svg = svgEl('svg', {
      class: 'chart__svg',
      width: width,
      height: CHART.h,
      viewBox: '0 0 ' + width + ' ' + CHART.h,
      role: 'img',
      'aria-label': 'Cumplimiento por ' + unit + ' en ' + periodLabel +
                    '. Media del periodo: ' + rate.pct + '%.'
    });

    // Degradado compartido en coordenadas del lienzo (no de cada barra): así
    // una barra alta llega al extremo claro y una baja se queda en el oscuro,
    // y la altura se lee también en el color.
    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', {
      id: 'chartBarGrad', gradientUnits: 'userSpaceOnUse',
      x1: 0, y1: base, x2: 0, y2: CHART.mt
    });
    grad.appendChild(svgEl('stop', { class: 'chart__stop-a', offset: '0' }));
    grad.appendChild(svgEl('stop', { class: 'chart__stop-b', offset: '1' }));
    defs.appendChild(grad);

    // Degradado del relleno bajo la línea: del color de la serie a nada.
    const area = svgEl('linearGradient', {
      id: 'chartAreaGrad', gradientUnits: 'userSpaceOnUse',
      x1: 0, y1: CHART.mt, x2: 0, y2: base
    });
    area.appendChild(svgEl('stop', { class: 'chart__area-a', offset: '0' }));
    area.appendChild(svgEl('stop', { class: 'chart__area-b', offset: '1' }));
    defs.appendChild(area);

    svg.appendChild(defs);

    // Rejilla y eje Y, deliberadamente tenues
    [0, 25, 50, 75, 100].forEach(function (v) {
      const y = base - (v / 100) * plotH;
      svg.appendChild(svgEl('line', {
        class: 'chart__grid', x1: CHART.ml, y1: y, x2: width - CHART.mr, y2: y
      }));
      if (v % 50 === 0) {
        const label = svgEl('text', {
          class: 'chart__axis', x: CHART.ml - 6, y: y + 3, 'text-anchor': 'end'
        });
        label.textContent = v;
        svg.appendChild(label);
      }
    });

    const slot = plotW / series.length;
    const barW = Math.max(3, Math.min(slot - 2, 30));

    /* Día a día se dibuja como línea: son treinta puntos de una serie
       continua y lo que interesa es la tendencia. Mes a mes siguen siendo
       barras, que con doce valores sueltos se comparan mejor. */
    const asLine = scale !== 'year';

    if (asLine) {
      const px = function (i) { return CHART.ml + i * slot + slot / 2; };
      const py = function (p) { return base - (p.pct / 100) * plotH; };

      // Los días sin datos cortan la línea en vez de inventar un 0: se abre
      // un subtrazo nuevo después de cada hueco.
      let line = '';
      let areaPath = '';
      let open = false;

      series.forEach(function (point, i) {
        if (!point.hasData) {
          if (open) areaPath += 'L' + px(i - 1) + ',' + base + 'Z';
          open = false;
          return;
        }
        const cmd = open ? 'L' : 'M';
        line += cmd + px(i) + ',' + py(point);
        areaPath += open ? 'L' + px(i) + ',' + py(point)
                         : 'M' + px(i) + ',' + base + 'L' + px(i) + ',' + py(point);
        open = true;
      });
      if (open) areaPath += 'L' + px(series.length - 1) + ',' + base + 'Z';

      if (areaPath) svg.appendChild(svgEl('path', { class: 'chart__area', d: areaPath }));
      if (line) svg.appendChild(svgEl('path', { class: 'chart__line', d: line }));

      series.forEach(function (point, i) {
        if (!point.hasData) return;
        svg.appendChild(svgEl('circle', {
          class: 'chart__dot', cx: px(i), cy: py(point), r: 3, 'data-bar': i
        }));
      });
    }

    series.forEach(function (point, i) {
      const x = CHART.ml + i * slot + (slot - barW) / 2;

      if (!asLine) {
        // El carril marca los periodos que contaban; su ausencia marca los que no.
        if (point.hasData) {
          svg.appendChild(svgEl('rect', {
            class: 'chart__track', x: x, y: CHART.mt, width: barW, height: plotH, rx: 2
          }));
        }

        if (point.hasData && point.pct > 0) {
          const y = base - (point.pct / 100) * plotH;
          svg.appendChild(svgEl('path', {
            class: 'chart__bar', d: barPath(x, y, barW, base), 'data-bar': i
          }));
        }
      }

      if (!point.hasData) return;

      // Zona de escucha del ancho del hueco: acertar un punto fino es
      // imposible. Va encima de todo, así que lleva el tooltip nativo.
      const hit = svgEl('rect', {
        class: 'chart__hit', x: CHART.ml + i * slot, y: CHART.mt,
        width: slot, height: plotH, 'data-i': i
      });
      const title = svgEl('title');
      title.textContent = point.full + ': ' + point.pct + '% (' + point.done + ' de ' + point.total + ')';
      hit.appendChild(title);
      svg.appendChild(hit);
    });

    // Eje X: en el mes solo algunas fechas; en el año, los doce meses
    series.forEach(function (point, i) {
      const show = scale === 'year'
        ? true
        : i === 0 || (i + 1) % 5 === 0 || i === series.length - 1;
      if (!show) return;

      const label = svgEl('text', {
        class: 'chart__axis',
        x: CHART.ml + i * slot + slot / 2,
        y: CHART.h - 7,
        'text-anchor': 'middle'
      });
      label.textContent = point.label;
      svg.appendChild(label);
    });

    svg.appendChild(svgEl('line', {
      class: 'chart__baseline', x1: CHART.ml, y1: base, x2: width - CHART.mr, y2: base
    }));

    els.chart.textContent = '';
    els.chart.appendChild(svg);

    const summary = rate.total
      ? 'Media del periodo: ' + rate.pct + '% · ' + rate.done + ' de ' + rate.total + ' cumplidos'
      : 'Todavía no hay datos en este periodo.';
    els.chartReadout.dataset.summary = summary;
    els.chartReadout.textContent = summary;

    svg.addEventListener('pointerover', function (e) { showPoint(svg, e, series); });
    svg.addEventListener('pointerdown', function (e) { showPoint(svg, e, series); });
    svg.addEventListener('pointerleave', function () { clearPoint(svg); });

    renderChartTable(series, scale);
  }

  function clearPoint(svg) {
    U.$$('.is-active', svg).forEach(function (b) {
      b.classList.remove('is-active');
      if (b.tagName === 'circle') b.setAttribute('r', 3);
    });
    els.chartReadout.textContent = els.chartReadout.dataset.summary;
  }

  function showPoint(svg, e, series) {
    const hit = e.target.closest('[data-i]');
    if (!hit) return;

    clearPoint(svg);

    const i = Number(hit.dataset.i);
    const bar = svg.querySelector('[data-bar="' + i + '"]');
    if (bar) {
      bar.classList.add('is-active');
      if (bar.tagName === 'circle') bar.setAttribute('r', 5);
    }

    const point = series[i];
    els.chartReadout.textContent =
      point.full + ': ' + point.pct + '% · ' + point.done + ' de ' + point.total + ' cumplidos';
  }

  function renderChartTable(series, scale) {
    const rows = series.filter(function (p) { return p.hasData; });
    const table = els.chartTable;
    table.textContent = '';

    if (!rows.length) {
      const caption = document.createElement('caption');
      caption.textContent = 'Sin datos en este periodo.';
      table.appendChild(caption);
      return;
    }

    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    [scale === 'year' ? 'Mes' : 'Día', 'Cumplidos', 'Previstos', '%'].forEach(function (text) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = text;
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    table.appendChild(head);

    const body = document.createElement('tbody');
    rows.forEach(function (p) {
      const tr = document.createElement('tr');
      [p.full, p.done, p.total, p.pct + '%'].forEach(function (text, i) {
        const cell = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) cell.scope = 'row';
        cell.textContent = text;
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
    table.appendChild(body);
  }

  /**
   * Una fila de racha. La usan los dos bloques —hábitos normales y los que
   * se quieren dejar— para que el formato no se bifurque en dos sitios.
   * `clean` solo cambia las palabras: "3 días" frente a "3 días limpio".
   */
  const WEEK_DOT_LABEL = { done: 'cumplido', missed: 'sin cumplir', skip: 'no tocaba' };

  /**
   * Los siete últimos días como puntos. Es lo que convierte la lista en algo
   * que se lee de un vistazo: no solo cuántos días llevas, también la forma
   * que ha tenido la semana.
   */
  function weekDots(habit, todayKey) {
    const strip = el('span', { class: 'streak-item__week' });
    const partes = [];

    U.lastNDays(todayKey, 7).forEach(function (key) {
      const outcome = St.dayOutcome(habit, key);
      strip.appendChild(el('i', { class: 'streak-dot', 'data-outcome': outcome }));
      partes.push(U.formatShort(U.fromKey(key)) + ' ' + WEEK_DOT_LABEL[outcome]);
    });

    strip.setAttribute('title', partes.join(' · '));
    return strip;
  }

  function streakRow(row, clean) {
    const dias = function (n) { return n === 1 ? ' día' : ' días'; };
    const actual = row.current + dias(row.current) + (clean ? ' sin caer' : '');

    const item = el('li', { class: 'streak-item' });
    const btn = el('button', {
      type: 'button',
      class: 'streak-item__open' + (clean ? ' streak-item__open--clean' : ''),
      'data-id': row.habit.id,
      'aria-label': 'Ver ' + row.habit.name + ': ' + actual +
                    ', récord ' + row.best + dias(row.best)
    });
    btn.style.setProperty('--habit-color', row.habit.color);

    btn.appendChild(el('span', {
      class: 'streak-item__icon', 'aria-hidden': 'true', text: row.habit.icon
    }));

    const body = el('span', { class: 'streak-item__body' });
    body.appendChild(el('span', { class: 'streak-item__name', text: row.habit.name }));

    const under = el('span', { class: 'streak-item__under', 'aria-hidden': 'true' });
    under.appendChild(weekDots(row.habit, U.todayKey()));

    // Récord, tasa de éxito y fallos de la semana: las métricas que antes
    // llevaba cada tarjeta de "Hoy" viven aquí.
    if (row.best > 0) {
      under.appendChild(el('span', { class: 'streak-item__best', text: '🏆 ' + row.best }));
    }
    if (row.rate && row.rate.total) {
      under.appendChild(el('span', { class: 'streak-item__best', text: '📊 ' + row.rate.pct + '%' }));
    }
    if (clean && row.fails) {
      under.appendChild(el('span', {
        class: 'streak-item__best streak-item__best--bad', text: '❌ ' + row.fails
      }));
    }
    // Lo acumulado en toda su historia: los minutos de Redes, los fallos de
    // Gula… Las rachas dicen cuánto llevas sin caer; esto, cuánto ha sido.
    if (clean && row.total && row.total.total) {
      const t = row.total;
      const texto = t.unit ? amountLabel(t.total, t.unit)
                           : fmtNum.format(t.total) + (t.total === 1 ? ' fallo' : ' fallos');
      under.appendChild(el('span', {
        class: 'streak-item__best streak-item__best--total', text: 'Σ ' + texto,
        title: 'Acumulado desde que empezaste: ' + texto + ' en ' + t.days +
               (t.days === 1 ? ' día' : ' días')
      }));
    }
    body.appendChild(under);
    btn.appendChild(body);

    const now = el('span', {
      class: 'streak-item__now' + (clean ? ' streak-item__now--clean' : ''),
      'aria-hidden': 'true'
    });
    now.appendChild(el('b', { text: String(row.current) }));
    now.appendChild(el('span', { class: 'streak-item__unit', text: dias(row.current).trim() }));
    btn.appendChild(now);

    item.appendChild(btn);
    return item;
  }

  /**
   * Malos hábitos: su propio bloque, con los días limpio. Fuera de los
   * porcentajes y fuera de la lista de rachas normal.
   */
  function renderAvoidList(dateKey) {
    const habits = visibleHabits(S.getHabits().filter(St.isAvoid));

    els.avoidCard.hidden = habits.length === 0;
    els.avoidCount.textContent = String(habits.length);
    if (!habits.length) return;

    const frag = document.createDocumentFragment();

    const weekStart = S.getSettings().weekStart;

    habits
      .map(function (h) {
        return {
          habit: h,
          current: St.currentStreak(h, dateKey),
          best: St.bestStreak(h, dateKey),
          rate: St.habitRate(h, dateKey, 30),
          fails: St.failsThisWeek(h, dateKey, weekStart),
          total: St.avoidTotal(h, dateKey)
        };
      })
      .sort(function (a, b) { return b.current - a.current || b.best - a.best; })
      .forEach(function (row) { frag.appendChild(streakRow(row, true)); });

    els.avoidList.textContent = '';
    els.avoidList.appendChild(frag);
  }

  /**
   * Gráfica de valores del hábito: lo que registraste cada día, no el
   * porcentaje. Comparte motor y clases con la de Progreso, pero su eje Y
   * va en unidades reales y lleva la meta marcada con una línea.
   */
  function renderValueChart(habit, todayKey) {
    // Desde la 2.7.2 vale para cualquier hábito: stats.js dice qué se pinta
    // (cantidad, veces en 7 días, franjas o fallos) y contra qué línea.
    const spec = St.habitChart(habit, todayKey, 30);
    const series = spec.series;
    const meta = spec.meta;
    const unidad = spec.unit;
    // Con un máximo, la línea de guiones es un techo: lo que la supera es lo
    // malo, al revés que con una meta.
    const capped = spec.mode === 'cap';

    const width = Math.max(els.habitChart.clientWidth || 0, CHART.minW);
    const ml = 40;                       // más margen: aquí caben "12.400"
    const plotW = width - ml - CHART.mr;
    const plotH = CHART.h - CHART.mt - CHART.mb;
    const base = CHART.mt + plotH;

    // La escala incluye siempre la meta: si nunca la alcanzas, tiene que
    // verse lo lejos que queda, no quedarse fuera del lienzo.
    const pico = series.reduce(function (m, p) { return Math.max(m, p.value); }, 0);
    const top = Math.max(pico, meta) * 1.1 || 1;

    const svg = svgEl('svg', {
      class: 'chart__svg', width: width, height: CHART.h,
      viewBox: '0 0 ' + width + ' ' + CHART.h, role: 'img',
      'aria-label': 'Valores diarios de ' + habit.name + ' en los últimos 30 días, en ' + unidad
    });

    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', {
      id: 'valueAreaGrad', gradientUnits: 'userSpaceOnUse', x1: 0, y1: CHART.mt, x2: 0, y2: base
    });
    grad.appendChild(svgEl('stop', { class: 'chart__area-a', offset: '0' }));
    grad.appendChild(svgEl('stop', { class: 'chart__area-b', offset: '1' }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    const y = function (v) { return base - (v / top) * plotH; };
    const x = function (i) { return ml + i * (plotW / series.length) + (plotW / series.length) / 2; };

    [0, top / 2, top].forEach(function (v) {
      svg.appendChild(svgEl('line', {
        class: 'chart__grid', x1: ml, y1: y(v), x2: width - CHART.mr, y2: y(v)
      }));
      const label = svgEl('text', { class: 'chart__axis', x: ml - 6, y: y(v) + 3, 'text-anchor': 'end' });
      label.textContent = fmtNum.format(Math.round(v));
      svg.appendChild(label);
    });

    // La meta, de guiones: el listón que hay que pasar.
    svg.appendChild(svgEl('line', {
      class: 'chart__goal', x1: ml, y1: y(meta), x2: width - CHART.mr, y2: y(meta)
    }));

    let linea = '';
    let area = '';
    let abierto = false;

    series.forEach(function (p, i) {
      if (!p.hasData) { if (abierto) area += 'L' + x(i - 1) + ',' + base + 'Z'; abierto = false; return; }
      linea += (abierto ? 'L' : 'M') + x(i) + ',' + y(p.value);
      area += abierto ? 'L' + x(i) + ',' + y(p.value)
                      : 'M' + x(i) + ',' + base + 'L' + x(i) + ',' + y(p.value);
      abierto = true;
    });
    if (abierto) area += 'L' + x(series.length - 1) + ',' + base + 'Z';

    if (area) svg.appendChild(svgEl('path', { class: 'chart__area chart__area--value', d: area }));
    if (linea) svg.appendChild(svgEl('path', { class: 'chart__line', d: linea }));

    const slot = plotW / series.length;
    series.forEach(function (p, i) {
      if (!p.hasData) return;

      const marca = spec.over(p.value)
        ? (capped ? ' chart__dot--over' : ' chart__dot--goal')
        : '';
      svg.appendChild(svgEl('circle', {
        class: 'chart__dot' + marca,
        cx: x(i), cy: y(p.value), r: 3
      }));

      const hit = svgEl('rect', {
        class: 'chart__hit', x: ml + i * slot, y: CHART.mt, width: slot, height: plotH
      });
      const title = svgEl('title');
      title.textContent = p.full + ': ' + fmtNum.format(p.value) +
                          (capped ? ' de máximo ' : ' de ') +
                          fmtNum.format(meta) + ' ' + unidad;
      hit.appendChild(title);
      svg.appendChild(hit);
    });

    series.forEach(function (p, i) {
      if (i !== 0 && (i + 1) % 7 !== 0 && i !== series.length - 1) return;
      const label = svgEl('text', {
        class: 'chart__axis', x: x(i), y: CHART.h - 7, 'text-anchor': 'middle'
      });
      label.textContent = p.label;
      svg.appendChild(label);
    });

    svg.appendChild(svgEl('line', {
      class: 'chart__baseline', x1: ml, y1: base, x2: width - CHART.mr, y2: base
    }));

    els.habitChart.textContent = '';
    els.habitChart.appendChild(svg);

    // Los hábitos sin cantidad se leen distinto: un cero es un dato (un día
    // limpio, una semana sin cumplir) y la frase dice qué es cada punto.
    if (habit.type !== 'quantity' && !St.isCapped(habit)) {
      const vistos = series.filter(function (p) { return p.hasData; });
      const ultimo = vistos.length ? vistos[vistos.length - 1].value : 0;
      const llegan = vistos.filter(function (p) { return spec.over(p.value); }).length;

      if (!vistos.length) {
        els.hChartReadout.textContent = 'Todavía no hay días que mostrar.';
      } else if (habit.type === 'check') {
        els.hChartReadout.textContent = 'Cada punto: veces cumplido en los 7 días hasta ese día. ' +
          'Ahora, ' + ultimo + ' de ' + meta + ' por semana · ' + llegan + ' días llegando a tu ritmo.';
      } else if (habit.type === 'schedule') {
        els.hChartReadout.textContent = 'Franjas cumplidas cada día que tocaba · ' + llegan +
          (llegan === 1 ? ' día completo' : ' días completos') + ' de ' + vistos.length + '.';
      } else {
        const limpios = vistos.filter(function (p) { return p.value === 0; }).length;
        els.hChartReadout.textContent = 'Fallos de cada día · ' + limpios +
          (limpios === 1 ? ' día limpio' : ' días limpios') + ' de ' + vistos.length + ' · ' + llegan +
          ' en crítico (' + meta + (meta === 1 ? ' fallo' : ' fallos') + ' o más).';
      }
      return;
    }

    const conDatos = series.filter(function (p) { return p.hasData && p.value > 0; });

    if (capped) {
      const pasados = conDatos.filter(function (p) { return p.value > meta; }).length;
      els.hChartReadout.textContent = conDatos.length
        ? conDatos.length + ' días con registro · ' + pasados +
          (pasados === 1 ? ' pasado' : ' pasados') + ' del máximo de ' + fmtNum.format(meta) + ' ' + unidad
        : 'Todavía no hay valores registrados.';
      return;
    }

    const sobreMeta = conDatos.filter(function (p) { return p.value >= meta; }).length;
    els.hChartReadout.textContent = conDatos.length
      ? conDatos.length + ' días con registro · ' + sobreMeta + ' por encima de la meta de ' +
        fmtNum.format(meta) + ' ' + unidad
      : 'Todavía no hay valores registrados.';
  }

  function renderStreakList(dateKey) {
    const habits = S.getHabits().filter(function (h) { return !St.isAvoid(h); });
    const frag = document.createDocumentFragment();

    const rows = habits.map(function (h) {
      return {
        habit: h,
        current: St.currentStreak(h, dateKey),
        best: St.bestStreak(h, dateKey),
        rate: St.habitRate(h, dateKey, 30)
      };
    });

    // En la cabecera plegada: cuántos están en racha ahora mismo.
    const enRacha = rows.filter(function (r) { return r.current > 0; }).length;
    els.streaksCount.textContent = enRacha + '/' + habits.length;
    els.streaksCount.title = enRacha + ' de ' + habits.length + ' hábitos en racha';

    // Todo a cero significa que aún no hay historial, no que las rachas valgan 0
    if (!habits.length || !rows.some(function (r) { return r.current || r.best; })) {
      els.streakList.textContent = '';
      els.streakList.appendChild(el('li', {
        class: 'blank blank--row',
        text: habits.length
          ? 'Marca un hábito hoy para empezar tu primera racha.'
          : 'Todavía no hay hábitos que medir.'
      }));
      return;
    }

    rows
      .sort(function (a, b) { return b.current - a.current || b.best - a.best; })
      .forEach(function (row) { frag.appendChild(streakRow(row, false)); });

    els.streakList.textContent = '';
    els.streakList.appendChild(frag);
  }

  function renderAchievements() {
    const unlocked = S.getGame().achievements;
    const frag = document.createDocumentFragment();

    St.ACHIEVEMENTS.forEach(function (ach) {
      const has = unlocked.indexOf(ach.id) >= 0;
      const item = el('li', {
        class: 'ach' + (has ? ' is-unlocked' : ''),
        title: ach.hint,
        'aria-label': ach.name + ': ' + ach.hint + '. ' + (has ? 'Desbloqueado' : 'Bloqueado')
      });
      item.appendChild(el('p', { class: 'ach__icon', 'aria-hidden': 'true', text: ach.icon }));
      item.appendChild(el('p', { class: 'ach__name', text: ach.name }));
      frag.appendChild(item);
    });

    els.achievementGrid.textContent = '';
    els.achievementGrid.appendChild(frag);

    // Plegado por defecto, así que la cuenta va en la cabecera: es lo que
    // se quiere saber sin abrir.
    els.achCount.textContent = unlocked.length + '/' + St.ACHIEVEMENTS.length;
  }

  /* ── Ficha de un hábito ───────────────────────────────────── */

  function habitSummary(habit) {
    const days = habit.activeDays.length === 7
      ? 'todos los días'
      : habit.activeDays.map(U.weekdayName).join(', ');

    let what;
    if (habit.type === 'quantity') what = habit.target.amount + ' ' + habit.target.unit + ' al día';
    else if (habit.type === 'schedule') what = habit.slots.map(function (s) { return St.SLOT_LABELS[s]; }).join(' + ');
    else if (St.isCapped(habit)) what = 'Máximo ' + habit.target.amount + ' ' + habit.target.unit + ' al día';
    else if (habit.type === 'avoid') {
      what = habit.slots
        ? 'A evitar: ' + habit.slots.map(function (s) { return St.SLOT_LABELS[s]; }).join(' + ')
        : 'A evitar · crítico con ' + St.limitOf(habit) + (St.limitOf(habit) === 1 ? ' fallo' : ' fallos');
    }
    else what = 'Check diario';

    // Si esta semana tiene plan propio, se dice: si no, la ficha diría unos
    // días y Hoy enseñaría otros.
    const semana = S.activeDaysFor(habit, U.todayKey());
    const plan = sameDayList(semana, habit.activeDays) ? ''
      : ' · Esta semana: ' + (semana.length ? semana.map(U.weekdayName).join(', ') : 'ninguno');

    return what + ' · ' + days + plan;
  }

  /**
   * Cartel de pausa en la ficha. Dice desde cuándo y por qué: al volver a
   * un hábito parado hace un mes, el motivo es la mitad de la decisión de
   * si retomarlo o dejarlo ir.
   */
  function renderPauseBanner(habit, todayKey) {
    const pausa = S.pauseInfo(habit);
    const ausencia = pausa ? null : S.absenceOf(habit);

    els.pauseBanner.hidden = !pausa && !ausencia;
    els.btnPauseHabit.hidden = !!pausa || habit.archived;
    // Reanudar es para la pausa indefinida; una ausencia se cancela en Plan.
    els.btnResumeHabit.hidden = !pausa;

    if (ausencia) {
      const m = U.pauseReasonById(ausencia.reason);
      const ultimo = U.addDaysKey(ausencia.to, -1);
      els.pauseBannerIcon.textContent = m ? m.icon : '⏸';
      els.pauseBannerTitle.textContent = (ausencia.from <= todayKey ? 'En pausa · ' : 'Ausencia programada · ') +
        pauseLabel(ausencia);
      els.pauseBannerMeta.textContent = 'Del ' + U.formatShort(U.fromKey(ausencia.from)) +
        ' al ' + U.formatShort(U.fromKey(ultimo)) + ' · se gestiona en Plan';
      return;
    }

    if (!pausa) return;

    const dias = U.daysBetween(pausa.from, todayKey);
    const motivo = U.pauseReasonById(pausa.reason);

    els.pauseBannerIcon.textContent = motivo ? motivo.icon : '⏸';
    els.pauseBannerTitle.textContent = 'En pausa · ' + pauseLabel(pausa);
    els.pauseBannerMeta.textContent = 'Desde el ' + U.formatShort(U.fromKey(pausa.from)) +
      (dias > 0 ? ' · ' + dias + (dias === 1 ? ' día' : ' días') : ' · hoy mismo');
  }

  function renderHabitView(habit, monthDate, todayKey) {
    const weekStart = S.getSettings().weekStart;

    els.habitIcon.textContent = habit.icon;
    paintSysIcon(els.habitIcon, habit);
    els.habitTitle.textContent = habit.name;
    els.habitMeta.textContent = habitSummary(habit);
    els.views.habit.style.setProperty('--habit-color', habit.color);

    renderHabitHeadline(habit, todayKey);

    // Su rango (2.10.6): la constancia de los últimos 30 días, con la escala
    // de los atributos. En los de evitar, los días limpios.
    const nota = habitGradeOf(habit, todayKey);
    els.habitGrade.hidden = !nota;
    if (nota) {
      els.habitGrade.textContent = nota.letter;
      els.habitGrade.dataset.grade = nota.letter;
      els.habitGrade.title = 'Rango del hábito: ' + nota.letter + ' (' + nota.pct + '% en 30 días)';
      els.habitGrade.setAttribute('aria-label', els.habitGrade.title);
    }

    renderPauseBanner(habit, todayKey);

    // Solo la etiqueta: el botón lleva un SVG dentro y textContent lo borraría.
    const archiveLabel = habit.archived ? 'Restaurar hábito' : 'Archivar hábito';
    els.btnArchiveHabit.title = archiveLabel;
    els.btnArchiveHabit.setAttribute('aria-label', archiveLabel);
    els.btnArchiveHabit.classList.toggle('is-on', habit.archived);

    renderHabitAttrs(habit, todayKey);
    renderHabitTime(habit);
    renderHabitOaths(habit, todayKey);
    renderHabitGoals(habit);
    renderHabitSums(habit, todayKey, weekStart);
    renderHabitHeatmap(habit, monthDate, weekStart, todayKey);
  }

  /**
   * A qué hora lo cumples (2.14.0): la hora típica (la mediana de las
   * últimas 30 veces, redondeada a 5 minutos) y una barra por hora del día.
   * Solo cuenta lo marcado el mismo día, que es cuando la hora es real; los
   * de evitar no tienen hora de cumplir.
   */
  function renderHabitTime(habit) {
    const veces = Object.keys(S.getDoneTimes(habit.id)).sort().slice(-30)
      .map(function (k) { return S.getDoneTimes(habit.id)[k]; });
    const ver = !St.isAvoid(habit) && veces.length > 0;
    els.hTimeCard.hidden = !ver;
    if (!ver) return;

    const orden = veces.slice().sort(function (a, b) { return a - b; });
    const mitad = Math.floor(orden.length / 2);
    const mediana = orden.length % 2 ? orden[mitad] : Math.round((orden[mitad - 1] + orden[mitad]) / 2);
    const redondo = Math.min(1435, Math.round(mediana / 5) * 5);
    const hora = Math.floor(redondo / 60) + ':' + String(redondo % 60).padStart(2, '0');
    const franja = redondo < 360 ? 'de madrugada' : redondo < 720 ? 'por la mañana'
                 : redondo < 1200 ? 'por la tarde' : 'por la noche';

    els.hTimeText.textContent = veces.length < 3
      ? 'Lo has cumplido ' + veces.length + (veces.length === 1 ? ' vez' : ' veces') +
        ' con hora apuntada, hacia las ' + hora + '. Con unas cuantas más se verá tu costumbre.'
      : 'Sueles cumplirlo hacia las ' + hora + ', ' + franja + ' (últimas ' + veces.length + ' veces).';

    const porHora = new Array(24).fill(0);
    veces.forEach(function (m) { porHora[Math.floor(m / 60)]++; });
    const max = Math.max.apply(null, porHora);
    els.hTimeBars.textContent = '';
    porHora.forEach(function (n, h) {
      const b = el('span', { class: 'htime__bar' + (n === max ? ' is-top' : '') + (n ? '' : ' is-zero') });
      b.style.setProperty('--h', n ? Math.max(8, Math.round(n / max * 100)) : 0);
      b.title = h + ':00 · ' + n + (n === 1 ? ' vez' : ' veces');
      els.hTimeBars.appendChild(b);
    });
    els.hTimeBars.setAttribute('aria-label', 'Veces por hora: ' + porHora.map(function (n, h) {
      return n ? h + ' h, ' + n : null;
    }).filter(Boolean).join('; '));
  }

  /**
   * Las cuatro cifras de arriba de la ficha (2.7.5). En los que se hacen:
   * racha, récord, cumplimiento a 30 días y la EXP que lleva dado. En los de
   * evitar, lo que importa es aguantar: racha y récord sin caer, días
   * limpios a 30 días y cuánto falta para el siguiente hito de EXP.
   */
  function renderHabitHeadline(habit, todayKey) {
    const racha = St.currentStreak(habit, todayKey);
    const mejor = St.bestStreak(habit, todayKey);
    const rate = St.habitRate(habit, todayKey, 30);
    const dias = function (n) { return n + (n === 1 ? ' día' : ' días'); };

    els.hStreak.textContent = racha;
    els.hBest.textContent = mejor;
    els.hRate.textContent = rate.total ? rate.pct + '%' : '—';
    els.hTotal.removeAttribute('title');

    if (!St.isAvoid(habit)) {
      els.hEnemies.hidden = true;
      els.hStreakLabel.textContent = 'Racha actual';
      els.hBestLabel.textContent = 'Récord';
      els.hRateLabel.textContent = 'Últimos 30 días';
      els.hTotalLabel.textContent = 'EXP ganada';
      els.hTotal.textContent = fmtNum.format(St.habitEarnedXp(habit, todayKey));
      els.hTotal.title = 'Lo que te ha dado cumplirlo, sin contar los bonos del día';
      return;
    }

    const capped = St.isCapped(habit);
    // Enemigos derrotados (2.16.0).
    const caidos = St.enemiesOf(habit, todayKey);
    els.hEnemies.hidden = false;
    const amenazaF = S.getSettings().threat ? St.threatOf(habit, todayKey) : null;
    els.hEnemies.textContent = '⚔ ' + fmtNum.format(caidos) + (caidos === 1 ? ' enemigo derrotado' : ' enemigos derrotados') +
      ' · cada día ' + (capped ? 'sin pasarte' : 'sin caer') + ' es uno' +
      (amenazaF ? ' · ☠ amenaza ' + amenazaF.letter + ' (te ganó el ' + amenazaF.pct + ' % de los últimos ' + amenazaF.days + ' días)' : '');
    els.hStreakLabel.textContent = capped ? 'Días sin pasarte' : 'Días sin caer';
    els.hBestLabel.textContent = capped ? 'Récord sin pasarte' : 'Récord sin caer';
    els.hRateLabel.textContent = capped ? 'Días dentro (30 días)' : 'Días limpios (30 días)';

    // Desde la 2.9.0 siempre hay un hito por delante.
    const hito = St.nextAvoidMilestone(habit, todayKey);
    els.hTotal.textContent = dias(hito.left);
    els.hTotalLabel.textContent = 'Para +' + hito.milestone.xp + ' EXP (' + hito.milestone.days + ' días)';
    els.hTotal.title = 'Siguiente hito: ' + hito.milestone.name;
  }

  /**
   * A qué atributos del Sistema suma este hábito y cuánto (2.7.3). La barra
   * es lo que vale el propio hábito; a la derecha, el atributo entero, que
   * en las ramas es la media de todos sus hábitos.
   */
  function renderHabitAttrs(habit, todayKey) {
    const lista = St.habitAttributes(habit, todayKey);
    const frag = document.createDocumentFragment();

    lista.forEach(function (a) {
      const li = el('li', { class: 'hattr' });
      const head = el('div', { class: 'hattr__head' });
      head.appendChild(el('span', { class: 'hattr__code', text: a.code }));
      head.appendChild(el('span', { class: 'hattr__name', text: a.name }));
      head.appendChild(el('span', { class: 'hattr__value', text: 'Atributo ' + a.value }));
      li.appendChild(head);

      const track = el('div', { class: 'hattr__track', 'aria-hidden': 'true' });
      const fill = el('span', { class: 'hattr__fill' });
      fill.style.setProperty('--pct', a.own);
      track.appendChild(fill);
      li.appendChild(track);

      const reparto = a.training
        ? 'El atributo sale solo de este hábito.'
        : a.peers === 1
          ? 'Es el único hábito de su rama: el atributo es él.'
          : 'Es 1 de ' + a.peers + ' hábitos de su rama: el atributo es la media.';
      li.appendChild(el('p', {
        class: 'hattr__detail',
        text: 'Aporta ' + a.own + ' · Constancia ' + a.constancia + '% · Experiencia ' +
              a.exp + ' de ' + a.goal + '. ' + reparto
      }));
      li.setAttribute('aria-label', a.name + ': este hábito aporta ' + a.own + ', el atributo vale ' + a.value);
      frag.appendChild(li);
    });

    els.hAttrList.textContent = '';
    els.hAttrList.appendChild(frag);
    els.hAttrList.hidden = !lista.length;

    if (habit.archived) {
      els.hAttrNote.textContent = 'Archivado: ahora no suma a ningún atributo. Restáuralo para que vuelva a contar.';
    } else if (!lista.length) {
      els.hAttrNote.textContent = 'No suma a ningún atributo. Ponle una categoría para que cuente: ' +
        U.CATEGORIES.map(function (c) { return c.name; }).join(', ') + '.';
    } else {
      els.hAttrNote.textContent = 'Cada hábito vale constancia (30 días) × experiencia: llega al máximo tras ' +
        '12 semanas cumpliéndolo.';
    }
  }

  /**
   * Totales acumulados y gráfica de 30 días. Hasta la 2.7.1 solo salían en
   * los hábitos por cantidad; desde la 2.7.2, en todos, cada uno contando en
   * su unidad: veces, franjas o fallos (renderCountSums).
   */
  function renderHabitSums(habit, todayKey, weekStart) {
    const capped = St.isCapped(habit);
    const conCantidad = habit.type === 'quantity' || capped;
    els.hSumsCard.hidden = false;
    els.hChartCard.hidden = false;

    renderValueChart(habit, todayKey);
    renderMonthCompare(habit, todayKey);

    if (!conCantidad) { renderCountSums(habit, todayKey, weekStart); return; }

    const s = St.habitSums(habit, todayKey, weekStart);
    const u = habit.target.unit;
    const con = function (n) { return fmtNum.format(Math.round(n * 10) / 10) + ' ' + u; };

    els.hSumAvgLabel.textContent = 'Media por día';
    els.hSumWeek.textContent = con(s.week);
    els.hSumMonth.textContent = con(s.month);
    els.hSumAvg.textContent = s.days ? con(s.avg) : '—';

    if (capped) {
      /* Con un máximo diario cambian tres fichas: lo útil no es el total de
         siempre sino compararte con la semana pasada, el "mejor día" sería
         el de más minutos (el peor), y la racha de apuntar importa menos que
         cuántos días te pasaste. */
      els.hSumTotalLabel.textContent = 'Semana pasada';
      els.hSumTotal.textContent = con(s.lastWeek);
      els.hSumBestLabel.textContent = 'Día más alto';
      els.hSumBest.textContent = s.best ? con(s.best) : '—';
      els.hSumDaysLabel.textContent = 'Pasados este mes';
      els.hSumDays.textContent = s.overMonth + (s.overMonth === 1 ? ' día' : ' días');

      els.hSumsNote.textContent = capWeekNote(habit, s);
      return;
    }

    els.hSumTotalLabel.textContent = 'Total histórico';
    els.hSumTotal.textContent = con(s.total);
    els.hSumBestLabel.textContent = 'Mejor día';
    els.hSumBest.textContent = s.best ? con(s.best) : '—';

    // Racha de apuntar, no de cumplir: en los pasos casi nunca llegas a la
    // meta, pero registrar a diario ya es constancia.
    els.hSumDaysLabel.textContent = 'Racha apuntando';
    const apuntando = St.logStreak(habit, todayKey);
    els.hSumDays.textContent = apuntando + (apuntando === 1 ? ' día' : ' días');

    els.hSumsNote.textContent = s.bestDay
      ? 'Tu mejor día fue el ' + U.formatShort(U.fromKey(s.bestDay)) + ', y llevas ' + s.days +
        ' días con registro en total. La media cuenta solo esos días, no los que no apuntaste nada.'
      : 'Todavía no has registrado ningún valor en este hábito.';
  }

  /**
   * Una línea arriba de los totales: este mes contra el anterior a estas
   * alturas, con su color — verde si vas mejor, rojo si peor. En los de
   * evitar, mejor es menos.
   */
  function renderMonthCompare(habit, todayKey) {
    const c = St.monthCompare(habit, todayKey);
    const singular = { veces: 'vez', franjas: 'franja', fallos: 'fallo' };
    const con = function (n) {
      return fmtNum.format(n) + ' ' + (n === 1 && singular[c.unit] ? singular[c.unit] : c.unit);
    };
    const node = els.hMonthCompare;

    if (!c.hasPrev) {
      node.dataset.trend = 'same';
      node.textContent = 'Este mes llevas ' + con(c.cur) + '. El mes pasado aún no existía este hábito, así que no hay con qué comparar.';
      return;
    }

    const dif = Math.round((c.cur - c.prev) * 10) / 10;
    const mejor = c.lessIsBetter ? dif < 0 : dif > 0;
    node.dataset.trend = dif === 0 ? 'same' : mejor ? 'up' : 'down';
    node.textContent = 'Este mes llevas ' + con(c.cur) + '; el mes pasado, hasta el día ' + c.day + ', ' +
      con(c.prev) + '. ' +
      (dif === 0 ? 'Igual.' : (dif > 0 ? '+' : '−') + con(Math.abs(dif)) + (mejor ? ' ▲ vas mejor.' : ' ▼ vas peor.'));
  }

  /**
   * Las mismas seis fichas para un check, unas franjas o un hábito a evitar
   * por fallos. En los que se hacen, cada cifra va contra lo que tocaba
   * ("3 de 5"); en los de evitar, lo que importa es cuánto se cae.
   */
  function renderCountSums(habit, todayKey, weekStart) {
    const c = St.habitCounts(habit, todayKey, weekStart);
    const fmt = function (n) { return fmtNum.format(n); };

    if (St.isAvoid(habit)) {
      const f = function (n) { return fmt(n) + (n === 1 ? ' fallo' : ' fallos'); };
      els.hSumWeek.textContent = f(c.week);
      els.hSumMonth.textContent = f(c.month);
      els.hSumTotalLabel.textContent = 'Total histórico';
      els.hSumTotal.textContent = f(c.total);
      els.hSumAvgLabel.textContent = 'Media por semana';
      els.hSumAvg.textContent = fmt(c.perWeek);
      els.hSumBestLabel.textContent = 'Día con más';
      els.hSumBest.textContent = c.best ? f(c.best) : '—';
      els.hSumDaysLabel.textContent = 'Días con fallo este mes';
      els.hSumDays.textContent = c.daysMonth + (c.daysMonth === 1 ? ' día' : ' días');

      let nota;
      if (!c.total) nota = 'Ningún fallo desde que existe. Sigue así.';
      else {
        const diff = c.week - c.lastWeekSoFar;
        nota = 'Esta semana llevas ' + f(c.week) + '. ' +
          (diff === 0 ? 'Igual que la semana pasada a estas alturas.'
            : f(Math.abs(diff)) + (diff < 0 ? ' menos' : ' más') + ' que la semana pasada a estas alturas.');
      }
      els.hSumsNote.textContent = nota;
      return;
    }

    const franjas = habit.type === 'schedule';
    const unidad = function (n) {
      return fmt(n) + (franjas ? (n === 1 ? ' franja' : ' franjas') : (n === 1 ? ' vez' : ' veces'));
    };
    const deTotal = function (n, plan) { return plan ? fmt(n) + ' de ' + fmt(plan) : unidad(n); };

    els.hSumWeek.textContent = deTotal(c.week, c.weekPlan);
    els.hSumMonth.textContent = deTotal(c.month, c.monthPlan);
    els.hSumTotalLabel.textContent = 'Total histórico';
    els.hSumTotal.textContent = unidad(c.total);
    els.hSumAvgLabel.textContent = 'Media por semana';
    els.hSumAvg.textContent = fmt(c.perWeek);
    els.hSumBestLabel.textContent = 'Mejor semana';
    els.hSumBest.textContent = c.bestWeek ? unidad(c.bestWeek) : '—';
    els.hSumDaysLabel.textContent = 'Semana pasada';
    els.hSumDays.textContent = deTotal(c.lastWeek, c.lastWeekPlan);

    els.hSumsNote.textContent = c.total
      ? (franjas ? 'Cuenta cada franja cumplida. ' : '') +
        '"De" es lo que tocaba en ese periodo según su plan; la media va desde que lo creaste.'
      : 'Todavía no lo has cumplido ninguna vez.';
  }

  /**
   * La tendencia de un hábito con máximo, en una frase. Compara esta semana
   * con la anterior A ESTAS ALTURAS: un martes, dos días contra siete
   * siempre diría que vas mejor.
   */
  function capWeekNote(habit, s) {
    const u = ' ' + habit.target.unit;
    const fmt = function (n) { return fmtNum.format(Math.round(n)); };

    if (!s.days) return 'Todavía no has apuntado nada. Escribe en Hoy cuánto llevas cada día.';

    if (!s.lastWeekSoFar && !s.week) {
      return 'Esta semana todavía no has apuntado nada.';
    }

    const diff = s.week - s.lastWeekSoFar;
    let tendencia;
    if (!s.lastWeekSoFar) tendencia = 'La semana pasada no apuntaste nada a estas alturas, así que aún no hay con qué comparar.';
    else if (Math.abs(diff) < 1) tendencia = 'Igual que la semana pasada a estas alturas.';
    else if (diff < 0) tendencia = fmt(-diff) + u + ' menos que la semana pasada a estas alturas.';
    else tendencia = fmt(diff) + u + ' más que la semana pasada a estas alturas.';

    return 'Esta semana llevas ' + fmt(s.week) + u + '. ' + tendencia +
      ' La media cuenta solo los días que apuntaste algo.';
  }

  function renderHabitHeatmap(habit, monthDate, weekStart, todayKey) {
    const cells = U.monthGrid(monthDate.getFullYear(), monthDate.getMonth(), weekStart);
    const frag = document.createDocumentFragment();

    U.weekdayLabels(weekStart).forEach(function (label) {
      frag.appendChild(el('div', { class: 'heatmap__dow', 'aria-hidden': 'true', text: label }));
    });

    cells.forEach(function (key) {
      if (!key) { frag.appendChild(heatCell(null)); return; }

      let level = St.habitDayLevel(habit, key);
      const date = U.formatShort(U.fromKey(key));
      const value = S.getLog(habit.id, key);
      let label;
      // Dormido (2.21.0): día de ausencia en que tocaba. Se ve lo apuntado.
      const dormido = level === null && S.isAsleepOn(habit, key);
      if (dormido) level = St.levelFromRatio(St.progressOf(habit, value));

      if (dormido) {
        label = date + ': dormido (ausencia, no cuenta) · ' +
          (value === null ? 'sin apuntar' : St.isComplete(habit, value) ? (St.isAvoid(habit) ? 'sin caer' : 'cumplido')
            : habit.type === 'quantity' ? (Number(value) || 0) + ' de ' + habit.target.amount + ' ' + habit.target.unit : 'sin cumplir');
      } else if (level === null) {
        label = date + ': no tocaba';
      } else if (habit.type === 'quantity') {
        // El valor exacto del día, que hasta ahora solo se veía volviendo a
        // ese día en Hoy: "8 de 10 páginas" dice mucho más que "sin cumplir".
        label = date + ': ' + (Number(value) || 0) + ' de ' + habit.target.amount +
                ' ' + habit.target.unit;
      } else if (St.isCapped(habit)) {
        label = date + ': ' + (Number(value) || 0) + ' de máximo ' + habit.target.amount +
                ' ' + habit.target.unit + (St.isComplete(habit, value) ? '' : ' · pasado');
      } else {
        label = date + ': ' + (St.isComplete(habit, value) ? 'cumplido' : 'sin cumplir');
      }

      const celda = heatCell(key, level, label, {
        isToday: key === todayKey, frozen: S.isFrozen(key), future: key > todayKey
      });
      if (dormido) celda.dataset.asleep = 'true';
      frag.appendChild(celda);
    });

    els.habitHeatmap.textContent = '';
    els.habitHeatmap.appendChild(frag);
    els.hMonthLabel.textContent = U.formatMonth(monthDate);
  }

  /* ── Ajustes ──────────────────────────────────────────────── */

  function renderSettings() {
    const s = S.getSettings();
    els.setAccent.value = s.accent;
    els.setStreakGoal.value = s.streakGoal;
    els.streakGoalHint.textContent = 'Hoy tocan ' + St.dayStats(U.todayKey()).total +
      ' hábitos: necesitas ' + St.streakGoalFor(U.todayKey()) + '.';
    els.setControls.value = s.controls;
    els.setTheme.value = s.theme;
    els.setFontSize.value = s.fontSize;
    els.setBackup.value = String(s.backupDays);
    els.setHideDone.setAttribute('aria-checked', s.hideDone ? 'true' : 'false');
    els.setDayBar.setAttribute('aria-checked', s.showDayBar ? 'true' : 'false');
    els.setShowXp.setAttribute('aria-checked', s.showXp ? 'true' : 'false');
    els.setShowFreeze.setAttribute('aria-checked', s.showFreeze ? 'true' : 'false');
    els.setShowNotes.setAttribute('aria-checked', s.showNotes ? 'true' : 'false');
    els.setShowWeight.setAttribute('aria-checked', s.showWeight ? 'true' : 'false');
    els.setShrinkHeader.setAttribute('aria-checked', s.shrinkHeader ? 'true' : 'false');
    els.setMiniGrid.setAttribute('aria-checked', s.miniGrid ? 'true' : 'false');
    els.setShowTasks.setAttribute('aria-checked', s.showTasks ? 'true' : 'false');
    els.setStreakWarn.setAttribute('aria-checked', s.streakWarn ? 'true' : 'false');
    els.setShowHud.setAttribute('aria-checked', s.showHud ? 'true' : 'false');
    els.setBuffsOn.setAttribute('aria-checked', s.buffsOn ? 'true' : 'false');
    els.setPunishZone.setAttribute('aria-checked', s.punishZone ? 'true' : 'false');
    els.setAura.setAttribute('aria-checked', s.aura ? 'true' : 'false');
    els.setRivals.setAttribute('aria-checked', s.rivals ? 'true' : 'false');
    els.setResurrect.setAttribute('aria-checked', s.resurrect ? 'true' : 'false');
    els.setThreat.setAttribute('aria-checked', s.threat ? 'true' : 'false');
    renderWinList(s);                                       // ventanas a la carta (2.19.0)
    els.setDifficulty.value = s.difficulty;                 // dificultad (2.21.0)
    els.setQuestView.setAttribute('aria-checked', s.questView ? 'true' : 'false');   // formato (2.22.0)
    els.setRarity.setAttribute('aria-checked', s.rarity ? 'true' : 'false');      // 2.23.0
    els.setPortal.setAttribute('aria-checked', s.portal ? 'true' : 'false');
    if (document.activeElement !== els.setPlayerName) els.setPlayerName.value = s.playerName;
    els.setSysIcons.setAttribute('aria-checked', s.sysIcons ? 'true' : 'false');
    els.setSysFont.setAttribute('aria-checked', s.sysFont ? 'true' : 'false');
    els.setMaterialize.setAttribute('aria-checked', s.materialize ? 'true' : 'false');
    const hoyModo = St.modeIdOf(U.todayKey());
    els.difficultyHint.textContent = 'Normal: como siempre. Difícil: penalizaciones y castigos ×1,5, bonos del día ×1,25. Pesadilla: ×2 y ×1,5, sin comodines y la estatua al perder rachas. ' +
      (hoyModo !== s.difficulty ? 'Hoy sigue en ' + St.MODES[hoyModo].name + ': el cambio vale desde mañana. ' : '') +
      (S.getGame().modeWeek === S.weekKeyOf(U.todayKey()) ? 'Ya la has cambiado esta semana.' : 'Se puede cambiar una vez por semana.');
    els.setShadows.setAttribute('aria-checked', s.shadows ? 'true' : 'false');
    els.setAccentTheme.value = s.accentTheme;
    U.$$('[data-theme-tab]', els.themeTabs).forEach(function (b) {
      b.setAttribute('aria-pressed', s.themeTabs.indexOf(b.dataset.themeTab) >= 0 ? 'true' : 'false');
    });
    els.themeTabs.classList.toggle('is-off', s.accentTheme === 'none');
    els.setHideWeight.setAttribute('aria-checked', s.hideWeight ? 'true' : 'false');
    els.setHideAvoid.setAttribute('aria-checked', s.hideAvoid ? 'true' : 'false');
    els.setHideNotes.setAttribute('aria-checked', s.hideNotes ? 'true' : 'false');

    applyControls(s.controls);
    applyTheme(s.theme);
    applyFontSize(s.fontSize);
    applyDayLayout(s);

    renderBackupStatus(s);
    els.setEffects.setAttribute('aria-checked', s.effects ? 'true' : 'false');
    els.setSysSound.setAttribute('aria-checked', s.sysSound ? 'true' : 'false');
    els.setBootSplash.setAttribute('aria-checked', s.bootSplash ? 'true' : 'false');
    els.setSplashSecs.value = String(s.splashSecs);
    // Misión de castigo (2.11.0). La lista no se pisa mientras se escribe.
    els.setPunishFrom.value = String(s.punishFrom);
    els.setPunishMins.value = String(s.punishMins);
    els.setPunishXp.value = String(s.punishXp);
    if (document.activeElement !== els.setPunishList) els.setPunishList.value = s.punishList.join('\n');
    els.setSysTheme.setAttribute('aria-checked', s.sysTheme ? 'true' : 'false');
    els.setSysBg.setAttribute('aria-checked', s.sysBg ? 'true' : 'false');
    els.setSysScan.setAttribute('aria-checked', s.sysScan ? 'true' : 'false');
    els.setRankAccent.setAttribute('aria-checked', s.rankAccent ? 'true' : 'false');
    els.accentHint.textContent = s.rankAccent
      ? 'Ahora manda el color de tu rango (Estilo del Sistema). Este se usa al apagarlo.'
      : 'Personaliza el color principal de la aplicación.';
    // Detalles del Sistema (2.12.0).
    els.setHabitRank.setAttribute('aria-checked', s.habitRank ? 'true' : 'false');
    els.setXpFly.setAttribute('aria-checked', s.xpFly ? 'true' : 'false');
    els.setCountUp.setAttribute('aria-checked', s.countUp ? 'true' : 'false');
    els.setManaDust.setAttribute('aria-checked', s.manaDust ? 'true' : 'false');
    els.setAppBadge.setAttribute('aria-checked', s.appBadge ? 'true' : 'false');
    els.setNewHabitWin.setAttribute('aria-checked', s.newHabitWin ? 'true' : 'false');
    // 2.13.0
    els.setHpMp.setAttribute('aria-checked', s.hpMp ? 'true' : 'false');
    els.setPunishMajor.setAttribute('aria-checked', s.punishMajor ? 'true' : 'false');
    SOUND_SWITCHES.forEach(function (x) {
      els[x[1]].setAttribute('aria-checked', s[x[0]] ? 'true' : 'false');
    });
    // Con el general apagado, los de cada sonido se ven apagados (pero se
    // pueden ir dejando listos).
    els.sndList.classList.toggle('is-off', !s.sysSound);
    els.appBadgeHint.textContent = 'Con la app instalada: en el icono, los hábitos que faltan hoy, o un punto si hay un castigo en marcha.' +
      (navigator.setAppBadge ? '' : ' Este navegador no lo admite (Chrome para Android, por ahora, no).');
    applySysStyle(s);
    els.setBlankPenalty.setAttribute('aria-checked', s.blankPenalty ? 'true' : 'false');
    renderArchived();
    renderBuildInfo();
    renderSettingsFolds(s);
  }

  /* ── Ajustes plegados con resumen y chincheta (2.12.0) ─────
     Cada apartado lleva icono, título y una línea con lo elegido, que se
     recalcula en cada pintado: se ve qué hay sin abrirlo. La chincheta 📌
     lo fija arriba y siempre abierto; los fijados van en el orden en que se
     fijaron y se guardan en settings.pinnedFolds (van en la copia). Al
     desfijarlo vuelve a su sitio, plegado. Qué apartados dejaste abiertos
     lo sigue recordando initFolds(). ───────────────────────────────────── */

  const FONT_NAMES = { small: 'letra pequeña', normal: 'letra normal', large: 'letra grande', xlarge: 'letra muy grande' };
  const CONTROL_NAMES = { mini: 'controles muy compactos', compact: 'controles compactos', comfy: 'controles cómodos', roomy: 'controles amplios' };
  const GOAL_NAMES = { '1': '1 hábito', '2': '2 hábitos', '3': '3 hábitos', quarter: 'un cuarto del día', half: 'la mitad del día' };
  const BACKUP_NAMES = { 7: 'aviso semanal', 14: 'aviso cada 2 semanas', 30: 'aviso mensual', 0: 'sin aviso' };
  const DETAIL_NAMES = [['hpMp', 'HP y MP'], ['habitRank', 'rango de hábitos'], ['xpFly', 'EXP que vuela'],
                        ['countUp', 'cifras que cuentan'], ['manaDust', 'llamas de maná'], ['appBadge', 'aviso en el icono'],
                        ['newHabitWin', 'ventana al crear'], ['aura', 'aura'], ['rivals', 'rivales'],
                        ['threat', 'amenaza'], ['shadows', 'sombras'], ['rarity', 'rareza']];
  // Sonidos uno por uno (2.13.0): ajuste, interruptor y nombre en el resumen.
  const SOUND_SWITCHES = [['sndWake', 'setSndWake', 'despertar'], ['sndWindows', 'setSndWindows', 'ventanas'],
                          ['sndStatus', 'setSndStatus', 'estado'], ['sndLevel', 'setSndLevel', 'nivel'],
                          ['sndHabit', 'setSndHabit', 'hábito'], ['sndPunish', 'setSndPunish', 'castigo']];

  /** "a, b y c" */
  function listaY(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1];
  }

  const FOLD_SUMS = {
    'set-prefs': function (s) {
      const tema = ACCENT_THEMES[s.accentTheme];
      return [s.theme === 'light' ? 'Tema claro' : 'Tema oscuro', FONT_NAMES[s.fontSize], CONTROL_NAMES[s.controls],
              s.effects ? 'con efectos' : 'sin efectos']
        .concat(tema ? ['color ' + tema.name + (s.themeTabs.length === S.THEME_TABS.length ? ''
          : ' en ' + (s.themeTabs.length ? s.themeTabs.length + ' pestañas' : 'ninguna pestaña'))] : [])
        .concat(s.blankPenalty ? ['−25 por día en blanco'] : []).join(' · ');
    },
    'set-system': function (s) {
      const on = [];
      if (s.sysTheme) on.push('Sistema total');
      if (s.sysBg) on.push('fondo vivo');
      if (s.sysScan) on.push('transición');
      if (s.rankAccent) on.push('color del rango');
      if (s.difficulty !== 'normal') on.push('modo ' + St.MODES[s.difficulty].name);
      if (s.playerName) on.push('jugador ' + s.playerName);
      if (s.portal) on.push('portal');
      if (s.sysIcons) on.push('iconos');
      if (s.sysFont) on.push('fuente');
      if (s.buffsOn) on.push('estados');
      if (s.streakWarn) on.push('aviso de racha');
      if (s.resurrect) on.push('resurrección');
      on.push(s.bootSplash ? 'arranque de ' + s.splashSecs + ' s' : 'sin arranque');
      return on.join(' · ');
    },
    'set-windows': function (s) {
      const total = WIN_TYPES.reduce(function (n, g) { return n + g.items.length; }, 0);
      const off = s.winOff.length;
      return off ? (total - off) + ' de ' + total + ' encendidas · ' + off + (off === 1 ? ' como aviso pequeño' : ' como avisos pequeños')
                 : 'Las ' + total + ' encendidas';
    },
    'set-sound': function (s) {
      if (!s.sysSound) return 'Apagados';
      const on = SOUND_SWITCHES.filter(function (x) { return s[x[0]]; }).map(function (x) { return x[2]; });
      if (on.length === SOUND_SWITCHES.length) return 'Todos encendidos';
      return on.length ? 'Suenan: ' + listaY(on) : 'Encendido, pero ninguno elegido';
    },
    'set-details': function (s) {
      const off = DETAIL_NAMES.filter(function (d) { return !s[d[0]]; }).map(function (d) { return d[1]; });
      if (!off.length) return 'Los ' + DETAIL_NAMES.length + ' activos';
      if (off.length === DETAIL_NAMES.length) return 'Todos apagados';
      return (DETAIL_NAMES.length - off.length) + ' de ' + DETAIL_NAMES.length + ' activos · sin ' + listaY(off);
    },
    'set-punish': function (s) {
      if (!s.punishOn) return 'Apagada · se enciende en el Sistema';
      return 'Al fallar ' + s.punishFrom + ' · ' + s.punishMins + ' min · −' + s.punishXp + ' EXP · ' +
             s.punishList.length + (s.punishList.length === 1 ? ' castigo' : ' castigos') +
             (s.punishMajor ? ' · castigo mayor' : '') + (s.punishZone ? ' · zona' : '');
    },
    'set-today': function (s) {
      const extras = [];
      if (s.showDayBar) extras.push('barra');
      if (s.showXp) extras.push('EXP');
      if (s.showFreeze) extras.push('comodín');
      if (s.showWeight) extras.push('peso');
      if (s.showNotes) extras.push('notas');
      if (s.showTasks) extras.push('tareas');
      if (s.showHud) extras.push('HUD');
      if (s.questView) extras.push('vista Misión diaria');
      if (s.miniGrid) extras.push('rejilla mini');
      if (s.shrinkHeader) extras.push('cabecera que se encoge');
      return 'Listón: ' + GOAL_NAMES[s.streakGoal] + ' · ' + (s.hideDone ? 'aparta cumplidos' : 'cumplidos en su sitio') +
             (extras.length ? ' · ' + extras.join(', ') : '');
    },
    'set-privacy': function (s) {
      const ocultos = [];
      if (s.hideWeight) ocultos.push('el peso');
      if (s.hideAvoid) ocultos.push('los hábitos a evitar');
      if (s.hideNotes) ocultos.push('las notas');
      return ocultos.length ? 'Oculto: ' + listaY(ocultos) : 'Nada oculto';
    },
    'set-habits': function () {
      const todos = visibleHabits(S.getHabits(true));
      const archivados = todos.filter(function (h) { return h.archived; }).length;
      const activos = todos.length - archivados;
      return activos + ' en Hoy' +
             (archivados ? ' · ' + archivados + (archivados === 1 ? ' archivado' : ' archivados') : ' · ninguno archivado');
    },
    'set-data': function (s) {
      const last = S.getGame().lastExport;
      const dias = last ? U.daysBetween(last, U.todayKey()) : null;
      const copia = !last ? 'Sin ninguna copia'
        : 'Última copia ' + (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : 'hace ' + dias + ' días');
      return copia + ' · ' + BACKUP_NAMES[s.backupDays];
    }
  };

  function renderSettingsFolds(s) {
    U.$$('[data-fold-sum]', els.views.settings).forEach(function (n) {
      const f = FOLD_SUMS[n.dataset.foldSum];
      n.textContent = (f && f(s)) || '—';
    });
    orderSettingsFolds(s.pinnedFolds);
  }

  /** Primero los fijados, en el orden en que se fijaron; luego el resto, en el de serie. */
  function orderSettingsFolds(pinned) {
    const view = els.views.settings;
    const head = $('.view__head', view);
    const folds = U.$$('details.fold--set', view);
    // El orden de serie se apunta la primera vez, cuando aún es el del HTML.
    folds.forEach(function (d, i) { if (!d.dataset.order) d.dataset.order = String(i); });
    const clave = function (d) {
      const i = pinned.indexOf(d.dataset.fold);
      return i >= 0 ? i : 100 + Number(d.dataset.order);
    };
    folds.sort(function (a, b) { return clave(a) - clave(b); });

    let ref = head;
    folds.forEach(function (d) {
      const fijo = pinned.indexOf(d.dataset.fold) >= 0;
      const eraFijo = d.classList.contains('is-pinned');
      d.classList.toggle('is-pinned', fijo);
      if (fijo && !d.open) d.open = true;            // fijado: siempre abierto
      if (!fijo && eraFijo) d.open = false;          // desfijado: vuelve plegado
      const btn = $('.fold__pin', d);
      if (btn) {
        const titulo = $('.fold__title', d).textContent;
        btn.setAttribute('aria-pressed', fijo ? 'true' : 'false');
        btn.setAttribute('aria-label', (fijo ? 'Desfijar: ' : 'Fijar arriba: ') + titulo);
        btn.title = fijo ? 'Desfijar' : 'Fijar arriba';
      }
      if (ref.nextElementSibling !== d) ref.after(d);
      ref = d;
    });
  }

  /**
   * Estado de la copia de seguridad, con su color. "Fuera de plazo" se mide
   * contra el aviso que haya elegido el usuario; con los avisos en "Nunca"
   * se enseña el dato sin regañar, porque ahí no hay plazo que incumplir.
   */
  function renderBackupStatus(s) {
    const last = S.getGame().lastExport;
    const dias = last ? U.daysBetween(last, U.todayKey()) : null;
    const tarde = s.backupDays > 0 && dias !== null && dias >= s.backupDays;

    let estado = 'ok';
    if (!last) estado = 'never';
    else if (tarde) estado = 'late';

    els.backupStatus.dataset.state = estado;

    if (!last) {
      els.backupIcon.textContent = '⚠️';
      els.backupTitle.textContent = 'Sin ninguna copia';
      els.backupHint.textContent = 'Si este navegador pierde sus datos, no hay de dónde recuperarlos.';
      return;
    }

    const cuando = dias === 0 ? 'hoy'
      : dias === 1 ? 'ayer'
      : 'hace ' + dias + ' días';

    els.backupIcon.textContent = tarde ? '⚠️' : '💾';
    // Sin plazo no se puede decir "al día": no hay contra qué compararlo.
    els.backupTitle.textContent = tarde ? 'Copia atrasada'
      : s.backupDays > 0 ? 'Copia al día' : 'Última copia';
    els.backupHint.textContent = 'La última la exportaste ' + cuando +
      ', el ' + U.formatShort(U.fromKey(last)) + '.';
  }

  /** 1234 bytes → "1,2 KB"; por debajo de 10 KB con un decimal. */
  function formatKB(bytes) {
    const kb = bytes / 1024;
    return kb.toLocaleString('es-ES', { maximumFractionDigits: kb < 10 ? 1 : 0 }) + ' KB';
  }

  /** Suma lo que ocupan las respuestas guardadas en una caché. */
  function cacheBytes(name) {
    return caches.open(name).then(function (cache) {
      return cache.keys().then(function (reqs) {
        return Promise.all(reqs.map(function (req) {
          return cache.match(req)
            .then(function (res) { return res ? res.blob() : null; })
            .then(function (b) { return b ? b.size : 0; });
        }));
      });
    }).then(function (sizes) {
      return sizes.reduce(function (a, b) { return a + b; }, 0);
    });
  }

  /**
   * Tus datos frente al tope de localStorage (5 MB). La caché de la app no
   * cuenta: va aparte y su cuota es de gigas. Lo que ocupen otras apps de
   * alexlobar.github.io sí resta, porque el tope es del origen entero.
   */
  function renderQuota(uso) {
    const pct = (uso.mine + uso.others) / uso.max * 100;
    let texto = 'Datos: ' + formatKB(uso.mine) + ' de ' + formatKB(uso.max) + ' máx.';
    if (uso.others >= 1024) texto += ' · otras apps: ' + formatKB(uso.others);
    if (pct >= 1) texto += ' (' + Math.round(pct) + ' %)';

    els.buildQuota.textContent = texto;
    els.buildQuota.dataset.state = pct >= 90 ? 'full' : pct >= 70 ? 'high' : 'ok';
    els.buildQuota.title = 'El navegador guarda hasta 5 MB por sitio. Un día con todos ' +
      'los hábitos, nota y peso ocupa menos de 1 KB.';
  }

  /**
   * ¿Puede el navegador borrar los datos por su cuenta? app.js pide la
   * protección al arrancar; aquí solo se enseña el resultado. Sin la API
   * (navegadores viejos) no se dice nada: no hay nada que el usuario pueda
   * hacer con esa información.
   */
  function renderPersist() {
    const box = els.buildPersist;
    if (!navigator.storage || !navigator.storage.persisted) { box.hidden = true; return; }

    navigator.storage.persisted().then(function (yes) {
      box.hidden = false;
      box.dataset.state = yes ? 'ok' : 'risk';
      box.textContent = yes ? '🔒 Protegidos: el navegador no los borrará'
                            : '⚠️ Sin proteger: el navegador podría borrarlos';
      box.title = yes
        ? 'El navegador los trata como persistentes: no los borra aunque le falte espacio.'
        : 'Si le falta espacio (o, en Safari, tras días sin abrirla) podría borrarlos. ' +
          'Instalar la app y usarla a menudo suele bastar para que los proteja. Exporta copias.';
    }).catch(function () { box.hidden = true; });
  }

  function setBuildHint(text) {
    els.buildHint.textContent = text;
    els.buildHint.hidden = !text;
  }

  /**
   * Una sola línea: la versión que guarda la caché offline, su fecha y lo
   * que ocupa todo (app guardada + tus datos). Solo dice algo más cuando la
   * caché no coincide con el código, que es la causa habitual de "he subido
   * los cambios y el móvil no los ve".
   */
  function renderBuildInfo() {
    const uso = S.storageUse();
    const datos = uso.mine;
    renderQuota(uso);
    renderPersist();
    const linea = function (version, appBytes) {
      return 'v' + version + (version === U.version ? ' · ' + U.buildDate() : '') +
             ' · ' + formatKB(appBytes + datos);
    };

    setBuildHint('');
    els.buildCache.dataset.state = 'plain';
    els.buildCache.title = '';

    // Se comprueba el protocolo y no isSecureContext: file:// cuenta como
    // contexto seguro, pero su CacheStorage no se puede leer.
    if (location.protocol === 'file:' || !window.caches) {
      els.buildCache.textContent = linea(U.version, 0);
      els.buildCache.title = 'Sin caché offline: solo cuentan tus datos';
      return;
    }

    const esperada = 'habitos-v' + U.version;
    els.buildCache.textContent = 'Comprobando…';

    caches.keys().then(function (keys) {
      const mias = keys.filter(function (k) { return k.indexOf('habitos-') === 0; });

      if (!mias.length) {
        els.buildCache.textContent = linea(U.version, 0);
        setBuildHint('Todavía no se ha guardado una copia offline.');
        return null;
      }

      // Si conviven dos (justo al actualizar) se enseña la nueva y se suman ambas.
      const vieja = mias.indexOf(esperada) < 0;
      const nombre = vieja ? mias[mias.length - 1] : esperada;
      return Promise.all(mias.map(cacheBytes)).then(function (sizes) {
        const app = sizes.reduce(function (a, b) { return a + b; }, 0);
        els.buildCache.textContent = linea(nombre.replace('habitos-v', ''), app);
        els.buildCache.title = 'App ' + formatKB(app) + ' + datos ' + formatKB(datos);
        els.buildCache.dataset.state = vieja ? 'stale' : 'ok';
        if (vieja) {
          setBuildHint('La copia offline no coincide con la v' + U.version +
            '. Cierra la app del todo y ábrela otra vez para que se actualice.');
        }
      });
    }).catch(function () {
      els.buildCache.textContent = linea(U.version, 0);
      els.buildCache.title = 'No se pudo leer la caché: solo cuentan tus datos';
    });
  }

  /**
   * Todos los hábitos, activos y archivados, agrupados por categoría y en
   * orden alfabético igual que en Hoy. Es el único sitio desde el que se
   * llega a un hábito archivado sin restaurarlo antes.
   */
  function renderArchived() {
    const todos = visibleHabits(S.getHabits(true));
    const activos = todos.filter(function (h) { return !h.archived; }).length;

    const guardados = todos.length - activos;
    els.allHabitsCount.textContent = todos.length + (todos.length === 1 ? ' hábito' : ' hábitos') +
      (guardados ? ' · ' + guardados + (guardados === 1 ? ' archivado' : ' archivados') : '');

    const frag = document.createDocumentFragment();

    // Cada categoría va plegada: con trece hábitos la tarjeta ocupaba media
    // pantalla de Ajustes. Se despliega la que interese y ya está.
    groupByCategory(todos).forEach(function (group) {
      const wrap = el('li');
      const box = el('details', { class: 'archive-group' });
      if (group.cat.color) box.style.setProperty('--cat-color', group.cat.color);

      const head = el('summary', { class: 'archive-group__head' });
      head.appendChild(el('span', { class: 'archive-group__icon', 'aria-hidden': 'true', text: group.cat.icon }));
      head.appendChild(el('span', { class: 'archive-group__name', text: group.cat.name }));
      head.appendChild(el('span', { class: 'archive-group__count', text: String(group.habits.length) }));
      box.appendChild(head);

      const list = el('ul', { class: 'archive-group__list' });

      group.habits.forEach(function (habit) {
        const item = el('li', { class: 'archive-item' + (habit.archived ? ' is-archived' : '') });

        const open = el('button', {
          type: 'button', class: 'archive-item__open', 'data-open': habit.id,
          'aria-label': 'Ver la ficha de ' + habit.name
        });
        const pausa = S.pauseInfo(habit);

        open.appendChild(el('span', { class: 'archive-item__icon', 'aria-hidden': 'true', text: habit.icon }));
        open.appendChild(el('span', { class: 'archive-item__name', text: habit.name }));
        if (habit.archived) {
          open.appendChild(el('span', { class: 'archive-item__tag', text: 'Archivado' }));
        } else if (pausa) {
          open.appendChild(el('span', {
            class: 'archive-item__tag archive-item__tag--pause', text: pauseLabel(pausa)
          }));
        }
        item.appendChild(open);

        if (habit.archived) {
          item.appendChild(el('button', {
            type: 'button', class: 'btn btn--ghost', 'data-restore': habit.id,
            'aria-label': 'Restaurar ' + habit.name, text: 'Restaurar'
          }));
        } else if (pausa) {
          item.appendChild(el('button', {
            type: 'button', class: 'btn btn--ghost', 'data-resume': habit.id,
            'aria-label': 'Reanudar ' + habit.name, text: 'Reanudar'
          }));
        }
        list.appendChild(item);
      });

      box.appendChild(list);
      wrap.appendChild(box);
      frag.appendChild(wrap);
    });

    els.archiveList.textContent = '';
    els.archiveList.appendChild(frag);
  }

  /* ── Apariencia ───────────────────────────────────────────
     Tres atributos en <html> y el CSS hace el resto. Nada de clases
     repartidas por los componentes. ─────────────────────────── */

  const CONTROLS = ['mini', 'compact', 'comfy', 'roomy'];
  const FONT_SIZES = ['small', 'normal', 'large', 'xlarge'];

  function applyControls(mode) {
    document.documentElement.dataset.controls =
      CONTROLS.indexOf(mode) >= 0 ? mode : 'compact';
  }

  function applyTheme(theme) {
    const claro = theme === 'light';
    document.documentElement.dataset.theme = claro ? 'light' : 'dark';

    // La barra del navegador en el móvil tiene que seguir al tema.
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', claro ? '#f5f6fa' : '#0b0d12');
  }

  function applyFontSize(size) {
    document.documentElement.dataset.font =
      FONT_SIZES.indexOf(size) >= 0 ? size : 'normal';
  }

  /* ── Privacidad ───────────────────────────────────────────
     Tres interruptores de Ajustes que esconden lo sensible en toda la app:
     el peso, los hábitos a evitar y las notas. Solo tocan lo que se pinta;
     rachas, porcentajes y EXP siguen contándolo todo, así que encenderlos
     y apagarlos nunca cambia un número. ───────────────────────────── */

  /** ¿Este hábito no debe verse ahora? Solo los de evitar se pueden ocultar. */
  function isHiddenHabit(habit) {
    return S.getSettings().hideAvoid && St.isAvoid(habit);
  }

  function visibleHabits(habits) {
    return habits.filter(function (h) { return !isHiddenHabit(h); });
  }

  /* ── Cabecera que se encoge (2.14.0) ──────────────────────
     Al bajar en cualquier pantalla queda una franja fina: el nivel, la barra
     del día, el «3/9» y el HP/MP en una línea. Se encoge pasados 90 px y se
     despliega por debajo de 30: con ese margen no tiembla en el límite. Si
     la página es tan corta que encogerla la dejaría sin scroll, no se encoge. */
  let shrunk = false;
  function setShrunk(on) {
    if (on === shrunk) return;
    shrunk = on;
    document.documentElement.dataset.shrunk = on ? 'on' : 'off';
  }
  function onScrollShrink() {
    if (!S.getSettings().shrinkHeader) return;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const sobra = document.documentElement.scrollHeight - window.innerHeight;
    if (!shrunk && y > 90 && sobra > 260 && els.dayPicker.hidden) setShrunk(true);
    else if (shrunk && y < 30) setShrunk(false);
  }
  let shrinkFrame = null;
  window.addEventListener('scroll', function () {
    if (shrinkFrame !== null) return;
    shrinkFrame = requestAnimationFrame(function () { shrinkFrame = null; onScrollShrink(); });
  }, { passive: true });

  /** Qué partes de Hoy se muestran. */
  function applyDayLayout(s) {
    els.dayProgress.hidden = !s.showDayBar;
    els.noteCard.hidden = !s.showNotes || s.hideNotes;
    els.weightEntryCard.hidden = !s.showWeight || s.hideWeight;

    // Las tarjetas de Histórico, Progreso y la barra se esconden por CSS
    // desde estos atributos: no hace falta repasarlas una a una al pintar.
    const root = document.documentElement.dataset;
    root.hideWeight = s.hideWeight ? 'on' : 'off';
    root.hideAvoid = s.hideAvoid ? 'on' : 'off';
    root.hideNotes = s.hideNotes ? 'on' : 'off';
    // La ficha de EXP de las tarjetas (2.9.1), también por CSS.
    root.showXp = s.showXp ? 'on' : 'off';
    // Rejilla mini en Hoy (2.14.0), por CSS.
    root.miniGrid = s.miniGrid ? 'on' : 'off';
    // Cabecera que se encoge (2.14.0): apagada, se despliega al momento.
    if (!s.shrinkHeader) setShrunk(false);
    // Si se ocultan las notas con Notas abierta, se vuelve a Hoy.
    if (s.hideNotes && !els.views.notes.hidden) setView('today');
    // El de congelar además depende de si ese día hay algo que salvar, así
    // que aquí solo se marca la preferencia y renderDayExtras decide.
    document.documentElement.dataset.freeze = s.showFreeze ? 'on' : 'off';
  }

  /* ── Estilo del Sistema (2.10.4) ──────────────────────────
     Modo Sistema total y fondo vivo son atributos en <html> que el CSS
     lee; el color del rango cambia el acento de toda la app. ─────────── */

  let accentApplied = null;

  /* Temas de acento (2.15.0): un color fijo en las pestañas elegidas. En las
     demás manda lo de siempre: el del rango o el de Preferencias. La ficha de
     un hábito va con Hoy y el Plan con Histórico, como en la barra de abajo. */
  const ACCENT_THEMES = {
    hunter:  { name: 'Cazador',   hex: '#38bdf8' },
    monarch: { name: 'Monarca',   hex: '#8b5cf6' },
    crimson: { name: 'Carmesí',   hex: '#ef4444' },
    emerald: { name: 'Esmeralda', hex: '#10b981' },
    gold:    { name: 'Dorado',    hex: '#f59e0b' }
  };
  const TAB_NAMES = { today: 'Hoy', week: 'Histórico', notes: 'Notas', progress: 'Sistema', settings: 'Ajustes' };

  /** El acento que toca: el tema en sus pestañas; si no, el del rango o el elegido. */
  function effectiveAccent() {
    const s = S.getSettings();
    const tema = ACCENT_THEMES[s.accentTheme];
    if (tema && s.themeTabs.indexOf(NAV_OF_VIEW[viewActual] || 'today') >= 0) return tema.hex;
    if (!s.rankAccent) return s.accent;
    return rankColor(St.levelInfo(S.getGame().points).rank.id) || s.accent;
  }

  /** Aplica el acento si ha cambiado (o siempre, con `force`: cambio de tema). */
  function syncAccent(force) {
    const hex = effectiveAccent();
    if (!force && hex === accentApplied) return;
    applyAccent(hex);
  }

  function applySysStyle(s) {
    const root = document.documentElement.dataset;
    // El modo Sistema cambia si el acento se calcula para fondo claro u
    // oscuro: si cambia, el acento se rehace aunque el color sea el mismo.
    const cambiaModo = root.sysTheme !== (s.sysTheme ? 'on' : 'off');
    root.sysTheme = s.sysTheme ? 'on' : 'off';
    root.sysBg = s.sysBg ? 'on' : 'off';
    // El barrido del fondo solo se mueve con Efectos.
    root.fx = s.effects ? 'on' : 'off';
    // Detalles del Sistema (2.12.0) que se resuelven con CSS.
    root.habitRank = s.habitRank ? 'on' : 'off';
    root.mana = s.manaDust ? 'on' : 'off';
    root.hpmp = s.hpMp ? 'on' : 'off';
    // Formato del Sistema (2.22.0).
    root.questView = s.questView ? 'on' : 'off';
    els.questHead.hidden = !s.questView;
    els.questWarn.hidden = !s.questView;
    root.sysFont = s.sysFont ? 'on' : 'off';
    root.materialize = s.materialize ? 'on' : 'off';
    root.rarity = s.rarity ? 'on' : 'off';
    // Con el modo Sistema la app es oscura siempre: la barra del móvil también.
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', s.sysTheme ? '#070d18' : s.theme === 'light' ? '#f5f6fa' : '#0b0d12');
    syncAccent(cambiaModo);
  }

  /** El color elegido en Ajustes deriva el acento y los 4 niveles del heatmap. */
  function applyAccent(hex) {
    const root = document.documentElement.style;
    // Con el modo Sistema total la app es oscura aunque el tema sea claro.
    const claro = document.documentElement.dataset.theme === 'light' &&
                  document.documentElement.dataset.sysTheme !== 'on';
    accentApplied = hex;

    // Texto sobre el acento (botones): blanco, salvo con acentos muy claros
    // como el celeste del rango E o el blanco del X, donde no se leería.
    const c = channels(hex);
    const luz = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    root.setProperty('--on-accent', luz > 0.62 ? '#0b1220' : '#ffffff');

    root.setProperty('--accent', hex);
    root.setProperty('--accent-hover', claro ? darken(hex, 0.14) : lighten(hex, 0.16));
    // Se ajusta para que el acento siga cumpliendo contraste como texto: se
    // aclara sobre fondo oscuro y se oscurece sobre fondo claro.
    root.setProperty('--accent-text', claro ? darken(hex, 0.28) : lighten(hex, 0.42));
    root.setProperty('--accent-soft', rgba(hex, 0.16));
    root.setProperty('--heat-1', rgba(hex, 0.28));
    root.setProperty('--heat-2', rgba(hex, 0.50));
    root.setProperty('--heat-3', rgba(hex, 0.74));
    root.setProperty('--heat-4', hex);
  }

  function channels(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, alpha) {
    return 'rgb(' + channels(hex).join(' ') + ' / ' + alpha + ')';
  }

  /** Mezcla hacia el negro, para el tema claro. */
  function darken(hex, amount) {
    return 'rgb(' + channels(hex).map(function (c) {
      return Math.round(c * (1 - amount));
    }).join(' ') + ')';
  }

  /** Mezcla hacia el blanco para el estado hover. */
  function lighten(hex, amount) {
    const mixed = channels(hex).map(function (c) {
      return Math.round(c + (255 - c) * amount);
    });
    return 'rgb(' + mixed.join(' ') + ')';
  }

  /* ── Objetivos a largo plazo (2.8.0) ──────────────────────── */

  const fmt1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
  const fmtDay = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
  const fmtDayYear = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

  function shortDay(key, conAnio) {
    return (conAnio ? fmtDayYear : fmtDay).format(U.fromKey(key)).replace('.', '');
  }

  /** "1 ene – 31 dic 2027", o con los dos años si no coinciden. */
  function goalRange(goal) {
    const mismo = goal.from.slice(0, 4) === goal.to.slice(0, 4);
    return shortDay(goal.from, !mismo) + ' – ' + shortDay(goal.to, true);
  }

  /** Una cifra con su unidad: "3.000 páginas", "45 días", "20 h 40 min". */
  function goalAmount(habit, n) {
    const kind = St.goalKind(habit);
    if (kind === 'sum') return amountLabel(Math.round(n * 10) / 10, habit.target.unit);
    return fmt1.format(n) + ' ' + St.goalUnit(habit, n);
  }

  /** Lo que hace falta a partir de hoy, en la medida que se entiende. */
  function goalNeedLabel(p) {
    if (p.kind === 'sum') {
      const n = p.need >= 10 ? Math.ceil(p.need) : Math.ceil(p.need * 10) / 10;
      return amountLabel(n, p.habit.target.unit) + ' al día';
    }
    const semana = p.need * 7;
    if (semana >= 6.95) return 'todos los días';
    return fmt1.format(Math.ceil(semana * 10) / 10) + ' días por semana';
  }

  const GOAL_STATUS = {
    done:       'Conseguido',
    failed:     'No se consiguió',
    future:     'Aún no ha empezado',
    early:      'Recién empezado',
    ahead:      'Vas bien',
    close:      'Vas justo',
    behind:     'Vas por detrás',
    impossible: 'Ya no da tiempo'
  };

  function goalDetail(goal, p) {
    const quedan = p.left === 1 ? 'queda 1 día' : 'quedan ' + p.left + ' días';
    switch (p.status) {
      case 'done':
        return goal.doneAt ? 'Lo alcanzaste el ' + shortDay(goal.doneAt, false) + '.' : '¡Meta alcanzada!';
      case 'failed':
        return 'Te quedaste en el ' + p.pct + '%: ' + goalAmount(p.habit, p.value) + '.';
      case 'future':
        return 'Empieza el ' + shortDay(goal.from, false) + '. Pedirá ' + goalNeedLabel(p) + '.';
      case 'impossible':
        return 'Aunque cumplas todos los días que quedan, llegarías a ' +
               goalAmount(p.habit, p.value + p.left) + '.';
      case 'early':
        return 'Hacen falta ' + goalNeedLabel(p) + ' · ' + quedan + '.';
      default:
        return 'Hacen falta ' + goalNeedLabel(p) + ' · ' + quedan +
               ' · a este ritmo acabarías en ' + goalAmount(p.habit, p.projected) + '.';
    }
  }

  /** Una fila de objetivo. Igual en el Sistema y en la ficha del hábito. */
  function goalRow(goal, p) {
    const li = el('li', { class: 'goal', 'data-id': goal.id, 'data-status': p.status });
    li.style.setProperty('--habit-color', p.habit.color);

    const head = el('div', { class: 'goal__head' });
    head.appendChild(el('span', { class: 'goal__icon', 'aria-hidden': 'true', text: p.habit.icon }));
    const main = el('div', { class: 'goal__main' });
    main.appendChild(el('p', { class: 'goal__name', text: p.habit.name + ' · ' + goalAmount(p.habit, goal.amount) }));
    main.appendChild(el('p', { class: 'goal__dates', text: goalRange(goal) }));
    head.appendChild(main);

    const edit = el('button', {
      type: 'button', class: 'icon-btn goal__edit', 'data-goal-edit': goal.id,
      title: 'Editar objetivo', 'aria-label': 'Editar el objetivo de ' + p.habit.name
    });
    const svg = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('path', { d: 'M3.5 20.5l4.3-1 11-11-3.3-3.3-11 11z' }));
    svg.appendChild(svgEl('path', { d: 'M13.2 6.6l3.3 3.3' }));
    edit.appendChild(svg);
    head.appendChild(edit);
    li.appendChild(head);

    // La barra es lo conseguido; la rayita, dónde tocaría ir a estas alturas.
    const track = el('div', {
      class: 'goal__track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100',
      'aria-valuenow': String(p.pct),
      'aria-label': p.pct + '% conseguido, ' + p.timePct + '% del tiempo pasado'
    });
    const fill = el('span', { class: 'goal__fill' });
    fill.style.setProperty('--pct', p.pct);
    track.appendChild(fill);
    if (p.status !== 'done' && p.status !== 'failed' && p.status !== 'future') {
      const mark = el('span', { class: 'goal__mark', 'aria-hidden': 'true' });
      mark.style.setProperty('--pct', p.timePct);
      track.appendChild(mark);
    }
    li.appendChild(track);

    const nums = el('p', { class: 'goal__nums' });
    nums.appendChild(el('strong', { text: goalAmount(p.habit, p.value) }));
    nums.appendChild(document.createTextNode(' de ' + goalAmount(p.habit, goal.amount) + ' · ' + p.pct + '%'));
    li.appendChild(nums);

    const status = el('p', { class: 'goal__status' });
    status.appendChild(el('span', { class: 'goal__chip', text: GOAL_STATUS[p.status] }));
    status.appendChild(document.createTextNode(' ' + goalDetail(goal, p)));
    li.appendChild(status);
    return li;
  }

  /** Los objetivos visibles con su progreso, separados en vivos y terminados. */
  function goalsSplit(filterFn) {
    const hoy = U.todayKey();
    const vivos = [];
    const pasados = [];
    S.getGoals().forEach(function (g) {
      if (filterFn && !filterFn(g)) return;
      const p = St.goalProgress(g, hoy);
      if (!p || isHiddenHabit(p.habit)) return;
      (g.to < hoy ? pasados : vivos).push({ goal: g, p: p });
    });
    vivos.sort(function (a, b) { return a.goal.to < b.goal.to ? -1 : a.goal.to > b.goal.to ? 1 : 0; });
    pasados.sort(function (a, b) { return a.goal.to < b.goal.to ? 1 : -1; });
    return { vivos: vivos, pasados: pasados };
  }

  function renderGoals() {
    const r = goalsSplit(null);

    els.goalList.textContent = '';
    r.vivos.forEach(function (x) { els.goalList.appendChild(goalRow(x.goal, x.p)); });
    els.goalsCount.textContent = String(r.vivos.length);
    els.goalsEmpty.hidden = r.vivos.length > 0;

    els.goalPastList.textContent = '';
    r.pasados.forEach(function (x) { els.goalPastList.appendChild(goalRow(x.goal, x.p)); });
    els.goalsPast.hidden = !r.pasados.length;
    const logrados = r.pasados.filter(function (x) { return x.p.status === 'done'; }).length;
    els.goalsPastLabel.textContent = 'Terminados (' + logrados + ' de ' + r.pasados.length + ' conseguidos)';

    els.btnAddGoal.disabled = S.getGoals().length >= S.MAX_GOALS;
  }

  function renderHabitGoals(habit) {
    const r = goalsSplit(function (g) { return g.habitId === habit.id; });
    const todos = r.vivos.concat(r.pasados);

    els.hGoalList.textContent = '';
    todos.forEach(function (x) { els.hGoalList.appendChild(goalRow(x.goal, x.p)); });
    els.hGoalEmpty.hidden = todos.length > 0;
    els.hGoalEmpty.textContent = 'Sin objetivos. Ponle una meta con fecha, como ' +
      (St.goalKind(habit) === 'sum'
        ? goalAmount(habit, Math.round(habit.target.amount * 300)) + ' este año.'
        : St.goalKind(habit) === 'clean' ? '200 días sin caer este año.' : '150 días este año.');
    els.btnAddHabitGoal.hidden = habit.archived || S.getGoals().length >= S.MAX_GOALS;
  }

  /* ── Registro del Sistema (2.10.0) ────────────────────────── */

  const LOG_KIND = {
    habit:       { tag: 'Hábito',   group: 'habit' },
    bonus:       { tag: 'Bono',     group: 'bonus' },
    plan:        { tag: 'Bono',     group: 'bonus' },
    mission:     { tag: 'Misión',   group: 'mission' },
    avoid:       { tag: 'Hito',     group: 'avoid' },
    penalty:     { tag: 'Penal.',   group: 'penalty' },
    refund:      { tag: 'Anulada',  group: 'penalty' },
    level:       { tag: 'Nivel',    group: null },
    rank:        { tag: 'Rango',    group: null },
    achievement: { tag: 'Logro',    group: null },
    goal:        { tag: 'Objetivo', group: null },
    attr:        { tag: 'Atributo', group: null },
    punish:      { tag: 'Castigo',  group: null },
    task:        { tag: 'Tarea',    group: 'task' },
    buff:        { tag: 'Estado',   group: 'buff' },
    start:       { tag: 'Sistema',  group: null },
    reset:       { tag: 'Sistema',  group: null }
  };
  const LOG_GROUPS = [
    { id: 'habit',   name: 'Hábitos cumplidos' },
    { id: 'bonus',   name: 'Bonos de día bueno y perfecto' },
    { id: 'mission', name: 'Misiones semanales' },
    { id: 'avoid',   name: 'Hitos de hábitos a evitar' },
    { id: 'task',    name: 'Tareas sueltas' },
    { id: 'buff',    name: 'Estados alterados (netos)' },
    { id: 'penalty', name: 'Penalizaciones (netas)' }
  ];
  const LOG_PAGE = 60;
  let logFilter = 'all';
  let logLimit = LOG_PAGE;

  const fmtHour = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

  function signed(n) {
    return (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum.format(Math.abs(n));
  }

  /** Lo que se ve de una línea: con el hábito oculto, sin su nombre. */
  function logText(e) {
    if (e.h) {
      const h = S.getHabit(e.h);
      if (h && isHiddenHabit(h)) return e.k === 'avoid' ? 'Hito de un hábito privado' : 'Hábito privado';
    }
    return e.n;
  }

  function setLogFilter(value) {
    logFilter = value;
    logLimit = LOG_PAGE;
    renderSysLog();
  }

  function moreSysLog() {
    logLimit += 100;
    renderSysLog();
  }

  function renderSysLog() {
    const todo = S.getSysLog();
    const hoy = U.todayKey();

    // Antes del 1 de enero de 2027 solo se dice cuándo empieza (2.10.1).
    const espera = hoy < S.SYSLOG_FROM;
    els.sysLogCard.dataset.waiting = espera ? 'true' : 'false';
    if (espera) {
      els.sysLogCount.textContent = shortDay(S.SYSLOG_FROM, false);
      els.sysLogEmpty.hidden = false;
      els.sysLogEmpty.textContent = 'El registro empieza el ' + shortDay(S.SYSLOG_FROM, true) +
        '. Desde ese día apuntará cada EXP que ganes o pierdas y por qué, además de ' +
        'las subidas de nivel, los logros y los objetivos.';
      els.btnSysLogMore.hidden = true;
      return;
    }
    els.sysLogEmpty.textContent = 'Aún no hay nada en el registro.';
    const desde7 = U.addDaysKey(hoy, -6);
    const desde30 = U.addDaysKey(hoy, -29);
    const diaDe = function (e) { return U.toKey(new Date(e.t)); };

    els.sysLogCount.textContent = String(todo.length);

    // Cuánta EXP ha entrado (neta) hoy, en 7 días y en 30.
    const suma = function (desde) {
      return todo.reduce(function (s, e) { return diaDe(e) >= desde ? s + e.xp : s; }, 0);
    };
    els.sysLogTotals.textContent = '';
    [['Hoy', suma(hoy)], ['7 días', suma(desde7)], ['30 días', suma(desde30)]].forEach(function (x) {
      const li = el('li', { class: 'syslog__total' });
      li.appendChild(el('span', { class: 'syslog__total-value', 'data-sign': x[1] < 0 ? 'neg' : 'pos', text: signed(x[1]) }));
      li.appendChild(el('span', { class: 'syslog__total-label', text: x[0] }));
      els.sysLogTotals.appendChild(li);
    });

    // De dónde sale, en los últimos 30 días.
    const porGrupo = {};
    todo.forEach(function (e) {
      const g = LOG_KIND[e.k] && LOG_KIND[e.k].group;
      if (!g || diaDe(e) < desde30) return;
      porGrupo[g] = (porGrupo[g] || 0) + e.xp;
    });
    const maxAbs = LOG_GROUPS.reduce(function (m, g) { return Math.max(m, Math.abs(porGrupo[g.id] || 0)); }, 0);
    els.sysLogSources.textContent = '';
    LOG_GROUPS.forEach(function (g) {
      const v = porGrupo[g.id] || 0;
      const li = el('li', { class: 'syslog__source', 'data-empty': v ? null : 'true' });
      const head = el('div', { class: 'syslog__source-head' });
      head.appendChild(el('span', { class: 'syslog__source-name', text: g.name }));
      head.appendChild(el('span', { class: 'syslog__source-value', 'data-sign': v < 0 ? 'neg' : 'pos', text: signed(v) }));
      li.appendChild(head);
      const track = el('div', { class: 'syslog__source-track' });
      const fill = el('span', { class: 'syslog__source-fill', 'data-sign': v < 0 ? 'neg' : 'pos' });
      fill.style.setProperty('--pct', maxAbs ? Math.round(Math.abs(v) / maxAbs * 100) : 0);
      track.appendChild(fill);
      li.appendChild(track);
      els.sysLogSources.appendChild(li);
    });

    // La lista, por días, de lo más reciente a lo más antiguo.
    const filtradas = todo.filter(function (e) {
      if (logFilter === 'xp') return e.xp !== 0;
      if (logFilter === 'events') return e.xp === 0 || e.k === 'avoid' || e.k === 'mission';
      return true;
    });
    const vista = filtradas.slice(0, logLimit);

    els.sysLogList.textContent = '';
    let diaActual = null;
    vista.forEach(function (e) {
      const d = diaDe(e);
      if (d !== diaActual) {
        diaActual = d;
        const dia = d === hoy ? 'Hoy · ' + U.formatShort(U.fromKey(d))
                  : d === U.addDaysKey(hoy, -1) ? 'Ayer · ' + U.formatShort(U.fromKey(d))
                  : U.weekdayLong(U.fromKey(d)) + ' · ' + U.formatShort(U.fromKey(d));
        els.sysLogList.appendChild(el('li', { class: 'syslog__day', text: dia }));
      }
      const li = el('li', { class: 'syslog__line', 'data-kind': e.k, 'data-sign': e.xp < 0 ? 'neg' : e.xp > 0 ? 'pos' : 'none' });
      li.appendChild(el('span', { class: 'syslog__time', text: fmtHour.format(new Date(e.t)) }));
      li.appendChild(el('span', { class: 'syslog__xp', text: e.xp ? signed(e.xp) : '·' }));
      li.appendChild(el('span', { class: 'syslog__tag', text: (LOG_KIND[e.k] || { tag: '' }).tag }));
      li.appendChild(el('span', { class: 'syslog__text', text: logText(e) }));
      els.sysLogList.appendChild(li);
    });

    els.sysLogEmpty.hidden = vista.length > 0;
    els.btnSysLogMore.hidden = filtradas.length <= logLimit;
    els.btnSysLogMore.textContent = 'Ver más (' + (filtradas.length - vista.length) + ')';
  }

  /* El formulario de un objetivo. */

  function endOfYearKey(year) { return year + '-12-31'; }

  /** Suma meses sin desbordar: 31 ene + 1 mes = 28 feb, no 3 mar. */
  function addMonthsKey(key, n) {
    const d = U.fromKey(key);
    const ultimo = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
    return U.toKey(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), ultimo)));
  }

  function goalFormHabit() {
    return S.getHabit(els.goalHabit.value);
  }

  function openGoalModal(goal, presetHabitId) {
    const hoy = U.todayKey();
    els.goalForm.reset();
    els.goalError.hidden = true;
    els.goalForm.dataset.editing = goal ? goal.id : '';
    els.goalModalTitle.textContent = goal ? 'Editar objetivo' : 'Nuevo objetivo';
    els.btnDeleteGoal.hidden = !goal;

    // Los hábitos activos y visibles; si el objetivo es de uno archivado,
    // también ese, o el desplegable cambiaría de hábito sin decir nada.
    const lista = S.getHabits(true).filter(function (h) {
      return !isHiddenHabit(h) && (!h.archived || (goal && goal.habitId === h.id));
    }).sort(byName);
    els.goalHabit.textContent = '';
    lista.forEach(function (h) {
      els.goalHabit.appendChild(el('option', { value: h.id, text: h.icon + '  ' + h.name }));
    });

    if (goal) {
      els.goalHabit.value = goal.habitId;
      els.goalAmount.value = String(goal.amount);
      els.goalFrom.value = goal.from;
      els.goalTo.value = goal.to;
    } else {
      if (presetHabitId) els.goalHabit.value = presetHabitId;
      // Hasta fin de año; si queda menos de un mes, hasta el del siguiente.
      const anio = Number(hoy.slice(0, 4));
      const fin = U.daysBetween(hoy, endOfYearKey(anio)) < 30 ? endOfYearKey(anio + 1) : endOfYearKey(anio);
      els.goalFrom.value = hoy;
      els.goalTo.value = fin;
    }

    syncGoalForm();

    lastFocused = document.activeElement;
    els.goalModal.hidden = false;
    document.body.style.overflow = 'hidden';
    (goal ? els.goalAmount : els.goalHabit).focus();
  }

  function closeGoalModal() {
    els.goalModal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  /** Fechas rápidas: este mes, 3 meses, este año, 12 meses. */
  function setGoalRange(kind) {
    const hoy = U.todayKey();
    let from = hoy, to = hoy;
    if (kind === 'month') {
      from = hoy.slice(0, 8) + '01';
      to = U.addDaysKey(addMonthsKey(from, 1), -1);
    } else if (kind === '3m') {
      to = U.addDaysKey(addMonthsKey(hoy, 3), -1);
    } else if (kind === 'year') {
      from = hoy.slice(0, 4) + '-01-01';
      to = endOfYearKey(hoy.slice(0, 4));
    } else if (kind === '12m') {
      to = U.addDaysKey(addMonthsKey(hoy, 12), -1);
    }
    els.goalFrom.value = from;
    els.goalTo.value = to;
    syncGoalForm();
  }

  /**
   * Lo que saldría cumpliendo todo lo que toca en esas fechas, con los días
   * de la semana de siempre (no se pueden saber los planes ni pausas futuros).
   */
  function goalIdeal(habit, from, to) {
    const kind = St.goalKind(habit);
    let dias = 0;
    for (let k = from; k <= to; k = U.addDaysKey(k, 1)) {
      if (kind === 'clean' || habit.activeDays.indexOf(U.fromKey(k).getDay()) >= 0) dias++;
    }
    return kind === 'sum' ? dias * habit.target.amount : dias;
  }

  /** Unidad, etiqueta y la pista de ritmo, según el hábito y las fechas. */
  function syncGoalForm() {
    const habit = goalFormHabit();
    els.goalPace.textContent = '';
    if (!habit) return;

    const kind = St.goalKind(habit);
    const amount = Number(els.goalAmount.value);
    els.goalUnit.textContent = kind === 'sum' ? habit.target.unit : St.goalUnit(habit, 2);
    els.goalAmountLabel.textContent = kind === 'sum' ? 'Meta en total'
      : kind === 'clean' ? 'Días limpios' : 'Días cumplidos';

    const from = els.goalFrom.value;
    const to = els.goalTo.value;
    if (!U.isValidKey(from) || !U.isValidKey(to) || to < from) return;
    const dias = U.daysBetween(from, to) + 1;
    // Un objetivo de más de diez años no tiene sentido y recorrerlo día a día
    // en cada tecla tampoco.
    if (dias > 3660) { els.goalPace.textContent = 'Como mucho, diez años.'; return; }

    const partes = [dias === 1 ? '1 día' : fmtNum.format(dias) + ' días'];
    partes.push('cumpliendo todo lo que toca, ' + goalAmount(habit, goalIdeal(habit, from, to)));

    if (amount > 0) {
      const p = St.goalProgress({ habitId: habit.id, amount: amount, from: from, to: to }, U.todayKey());
      if (p) {
        if (p.value > 0) partes.push('ya llevas ' + goalAmount(habit, p.value));
        if (p.status === 'done') partes.push('ya está conseguido');
        else if (p.status === 'impossible' || (kind !== 'sum' && amount > dias)) partes.push('no cabe en esas fechas');
        else if (p.left) partes.push('pide ' + goalNeedLabel(p));
      }
    }
    els.goalPace.textContent = partes.join(' · ') + '.';
  }

  function readGoalForm() {
    const habit = goalFormHabit();
    const amount = Number(els.goalAmount.value);
    const from = els.goalFrom.value;
    const to = els.goalTo.value;
    let error = '';

    if (!habit) error = 'Elige un hábito.';
    else if (!(amount > 0)) error = 'Escribe a cuánto quieres llegar.';
    else if (!U.isValidKey(from) || !U.isValidKey(to)) error = 'Elige las dos fechas.';
    else if (to < from) error = 'La fecha final va después de la inicial.';
    else if (U.daysBetween(from, to) + 1 > 3660) error = 'Como mucho, diez años.';
    else if (St.goalKind(habit) !== 'sum' && amount > U.daysBetween(from, to) + 1) {
      error = 'Son ' + (U.daysBetween(from, to) + 1) + ' días: no caben ' + fmt1.format(amount) + '.';
    }

    els.goalError.textContent = error;
    els.goalError.hidden = !error;
    if (error) return null;
    return { habitId: habit.id, amount: amount, from: from, to: to };
  }

  /* ── Temporizador (2.8.0) ─────────────────────────────────── */

  /** 75 000 ms → "1:15"; con horas, "1:02:05". */
  function clock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
  }

  /**
   * Pinta la barra del temporizador. `t` = { habit, elapsed, goal, running,
   * reached } en milisegundos, o null para esconderla.
   */
  function renderTimer(t, dateKey) {
    const antes = timerHabitId;
    timerHabitId = t ? t.habit.id : null;

    els.timerBar.hidden = !t;
    document.body.classList.toggle('has-timer', !!t);

    // La tarjeta del que corre (y la del que dejó de correr) cambia su botón.
    if (antes !== timerHabitId) {
      [antes, timerHabitId].forEach(function (id) {
        if (id && cardIndex[id] && dateKey) updateCard(id, dateKey);
      });
    }
    if (!t) return;

    els.timerIcon.textContent = t.habit.icon;
    els.timerName.textContent = t.habit.name;
    els.timerTime.textContent = clock(t.elapsed);
    els.timerGoal.textContent = t.goal ? (t.reached ? '· meta ' : '/ ') + clock(t.goal) : '';
    els.timerRing.style.setProperty('--pct', t.goal ? Math.min(100, Math.round(t.elapsed / t.goal * 100)) : 0);
    els.timerBar.dataset.state = t.running ? 'running' : 'paused';
    els.timerBar.dataset.reached = t.reached ? 'true' : 'false';
    els.btnTimerPause.setAttribute('aria-label', t.running ? 'Pausar' : 'Seguir');
    els.btnTimerPause.title = t.running ? 'Pausar' : 'Seguir';
  }

  /* ── Modal ────────────────────────────────────────────────── */

  /**
   * Acceso explícito a los campos del formulario. `form.name` devolvería
   * el atributo del propio <form> en lugar del input, así que se pide
   * siempre por la colección de controles.
   */
  function field(name) {
    return els.habitForm.elements.namedItem(name);
  }

  function openModal(habit) {
    const form = els.habitForm;
    form.reset();
    els.fNameError.hidden = true;
    els.fName.removeAttribute('aria-invalid');

    els.modalTitle.textContent = habit ? 'Editar hábito' : 'Nuevo hábito';
    els.btnDeleteHabit.hidden = !habit;
    form.dataset.editing = habit ? habit.id : '';
    // La que valdrá mañana: si hay un cambio pendiente, es la que se eligió.
    els.fXp.value = String(habit && !St.isAvoid(habit)
      ? St.habitXp(habit, U.addDaysKey(U.todayKey(), 1)) : St.XP.habit);
    els.fTimer.value = habit && habit.timer ? String(habit.timer) : '';

    if (habit) {
      field('name').value = habit.name;
      field('icon').value = habit.icon;
      field('color').value = habit.color;
      els.fCategory.value = habit.category || '';
      if (habit.type === 'avoid' && !habit.target) els.fLimit.value = St.limitOf(habit);
      U.$$('input[name="type"]', form).forEach(function (r) { r.checked = r.value === habit.type; });
      U.$$('input[name="avoidMode"]', form).forEach(function (r) {
        r.checked = r.value === (St.isCapped(habit) ? 'cap' : 'fails');
      });

      if (habit.type === 'quantity' || St.isCapped(habit)) {
        field('target').value = habit.target.amount;
        field('unit').value = habit.target.unit;
        field('step').value = habit.target.step;
        U.$$('input[name="entry"]', form).forEach(function (r) {
          r.checked = r.value === habit.target.entry;
        });
      }
      U.$$('input[name="slots"]', form).forEach(function (c) {
        c.checked = !!habit.slots && habit.slots.indexOf(c.value) >= 0;
      });
      U.$$('input[name="days"]', form).forEach(function (c) {
        c.checked = habit.activeDays.indexOf(Number(c.value)) >= 0;
      });

    } else {
      U.$$('input[name="days"]', form).forEach(function (c) { c.checked = true; });
    }

    syncTypeFields();
    toggleEmojiPicker(false);
    markSelectedEmoji(field('icon').value.trim());

    lastFocused = document.activeElement;
    els.habitModal.hidden = false;
    document.body.style.overflow = 'hidden';
    els.fName.focus();
  }

  function closeModal() {
    els.habitModal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    lastFocused = null;
  }

  /** Muestra solo los campos del tipo elegido. */
  function syncTypeFields() {
    const checked = els.habitForm.querySelector('input[name="type"]:checked');
    const type = checked ? checked.value : 'check';
    const entry = els.habitForm.querySelector('input[name="entry"]:checked');
    const modo = els.habitForm.querySelector('input[name="avoidMode"]:checked');
    // Un hábito a evitar con máximo al día reutiliza los campos de cantidad.
    const cap = type === 'avoid' && !!modo && modo.value === 'cap';

    els.avoidModeFields.hidden = type !== 'avoid';
    els.xpField.hidden = type === 'avoid';
    els.timerField.hidden = type !== 'check';
    els.timeUnitHint.hidden = type !== 'quantity';
    els.capHint.hidden = !cap;
    els.quantityFields.hidden = type !== 'quantity' && !cap;
    els.entryFields.hidden = type !== 'quantity';
    els.fTargetLabel.textContent = cap ? 'Máximo al día' : 'Meta diaria';
    // Las franjas valen para los dos: cuándo cumplir, o cuándo no caer. Con
    // un máximo de cantidad no tienen sentido.
    els.slotFields.hidden = (type !== 'schedule' && type !== 'avoid') || cap;
    // "Dejar" invierte la lógica: conviene decirlo antes de guardar, no después.
    // El aviso habla del botón ✗, que solo existe contando fallos.
    els.avoidHint.hidden = type !== 'avoid' || cap;
    els.limitField.hidden = type !== 'avoid' || cap;

    // El incremento solo significa algo si se registra con los botones
    els.stepField.hidden = cap || !entry || entry.value !== 'stepper';
  }

  function showFieldError(message) {
    els.fNameError.textContent = message;
    els.fNameError.hidden = false;
  }

  /** Lee el formulario. Devuelve null y marca el error si no es válido. */
  function readForm() {
    const form = els.habitForm;
    const name = field('name').value.trim();

    if (!name) {
      showFieldError('Ponle un nombre al hábito.');
      els.fName.setAttribute('aria-invalid', 'true');
      els.fName.focus();
      return null;
    }

    const type = form.querySelector('input[name="type"]:checked').value;
    const days = U.$$('input[name="days"]:checked', form).map(function (c) { return Number(c.value); });

    if (!days.length) {
      showFieldError('Elige al menos un día de la semana.');
      return null;
    }

    const data = {
      name: name,
      icon: field('icon').value.trim() || '✨',
      color: field('color').value,
      category: els.fCategory.value || null,
      type: type,
      activeDays: days,
      // No se guarda tal cual: app.js decide desde cuándo vale.
      xpValue: type === 'avoid' ? null : Number(els.fXp.value) || St.XP.habit,
      // Vacío o 0 = sin temporizador. El almacén lo recorta a 1–600.
      timer: type === 'check' && Number(els.fTimer.value) > 0 ? Math.round(Number(els.fTimer.value)) : null
    };

    if (type === 'avoid') {
      const modo = form.querySelector('input[name="avoidMode"]:checked');

      if (modo && modo.value === 'cap') {
        data.target = {
          amount: Number(field('target').value) || 1,
          unit: field('unit').value.trim() || 'min',
          step: 1,
          entry: 'manual'
        };
        data.slots = null;
      } else {
        // `target: null` explícito: al editar se mezcla con lo guardado, y
        // sin esto un hábito que pasa a contar fallos conservaría su límite.
        data.target = null;
        data.limit = Number(els.fLimit.value) || 2;
        // Franjas opcionales aquí: sin ninguna marcada se cuentan fallos sueltos.
        const franjas = U.$$('input[name="slots"]:checked', form).map(function (c) { return c.value; });
        data.slots = franjas.length ? franjas : null;
      }
    }

    if (type === 'quantity') {
      const entry = form.querySelector('input[name="entry"]:checked');
      data.target = {
        amount: Number(field('target').value) || 1,
        unit: field('unit').value.trim() || 'ud',
        step: Number(field('step').value) || 1,
        entry: entry ? entry.value : 'stepper'
      };
    }

    if (type === 'schedule') {
      const slots = U.$$('input[name="slots"]:checked', form).map(function (c) { return c.value; });
      if (!slots.length) {
        showFieldError('Elige al menos una franja del día.');
        return null;
      }
      data.slots = slots;
    }

    return data;
  }

  /* ── Toasts ───────────────────────────────────────────────── */

  /** toast('Hecho', { type:'success', icon:'✓', action:{label, onClick} }) */
  function toast(message, opts) {
    const o = opts || {};
    const node = el('div', { class: 'toast' + (o.type ? ' toast--' + o.type : '') });

    if (o.icon) node.appendChild(el('span', { class: 'toast__icon', 'aria-hidden': 'true', text: o.icon }));
    // Con la etiqueta del Sistema delante (2.9.4), como las ventanas grandes.
    const texto = el('span', { class: 'toast__text' });
    const tag = el('span', { class: 'toast__tag', 'aria-hidden': 'true', text: 'Sistema' });
    texto.appendChild(tag);
    texto.appendChild(document.createTextNode(message));
    node.appendChild(texto);
    // La etiqueta también se escribe sola (2.10.1), en silencio.
    if (motionOk()) typeText(tag, 'Sistema', 120, [], S.getSettings().sysSound);

    let life = 3000;

    if (o.action) {
      // La pila ignora el ratón; solo el toast accionable lo recupera.
      node.classList.add('toast--action');
      const btn = el('button', { type: 'button', class: 'toast__action', text: o.action.label });
      btn.addEventListener('click', function () {
        o.action.onClick();
        node.remove();
      });
      node.appendChild(btn);
      life = 7000;      // hace falta tiempo real para leer y decidir
    }

    // Un aviso puede pedir más tiempo si lo que cuenta no se lee de un vistazo.
    if (o.duration > 0) life = o.duration;

    els.toastStack.appendChild(node);

    setTimeout(function () {
      if (!node.isConnected) return;
      node.classList.add('is-leaving');
      node.addEventListener('animationend', function () { node.remove(); }, { once: true });
      setTimeout(function () { node.remove(); }, 400);   // red de seguridad
    }, life);
  }

  /* ── Confeti ──────────────────────────────────────────────
     Canvas en vez de cientos de nodos: se dibuja, se limpia y
     no deja nada en el DOM. ───────────────────────────────── */

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** `palette` (opcional, 2.9.3): los colores del confeti, p. ej. los de un rango nuevo. */
  function celebrate(palette) {
    if (prefersReducedMotion()) return;

    const canvas = els.confetti;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.scale(dpr, dpr);
    canvas.hidden = false;

    // El primer color sale del token: el confeti sigue al acento elegido
    // en lugar de llevar el violeta original escrito a mano.
    const accent = getComputedStyle(document.documentElement)
      .getPropertyValue('--accent').trim() || U.DEFAULT_ACCENT;
    const colors = Array.isArray(palette) && palette.length
      ? palette : [accent, '#3ddc97', '#38bdf8', '#ffb454', '#fb7185'];
    const pieces = [];
    for (let i = 0; i < 90; i++) {
      pieces.push({
        x: w / 2 + (Math.random() - 0.5) * w * 0.5,
        y: h * 0.35 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 9,
        vy: Math.random() * -11 - 3,
        size: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }

    const started = performance.now();

    function frame(now) {
      const elapsed = now - started;
      ctx.clearRect(0, 0, w, h);

      pieces.forEach(function (p) {
        p.vy += 0.32;               // gravedad
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 2600);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });

      if (elapsed < 2600) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        canvas.hidden = true;
      }
    }

    requestAnimationFrame(frame);
  }

  function buzz(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (err) { /* el navegador puede negarse */ }
    }
  }

  return {
    els: els, init: init, setView: setView,
    getMissingIds: function () { return missingIds.slice(); },
    isHiddenHabit: isHiddenHabit,
    renderHeader: renderHeader, renderHabitList: renderHabitList, updateCard: updateCard,
    openGoalModal: openGoalModal, closeGoalModal: closeGoalModal, setGoalRange: setGoalRange,
    syncGoalForm: syncGoalForm, readGoalForm: readGoalForm, renderTimer: renderTimer,
    renderDayExtras: renderDayExtras, pulse: pulse, floatXp: floatXp,
    renderWeek: renderWeek,
    openPauseModal: openPauseModal, closePauseModal: closePauseModal,
    renderPlanView: renderPlanView, setPlanOffset: setPlanOffset, getPlanOffset: getPlanOffset,
    resetPlanDraft: resetPlanDraft,
    togglePlanDay: togglePlanDay, resetPlanWeek: resetPlanWeek, readPlan: readPlan,
    setMissionSlot: setMissionSlot, setMissionTarget: setMissionTarget,
    suggestMissionDraft: suggestMissionDraft, readMissions: readMissions,
    openAbsenceModal: openAbsenceModal, closeAbsenceModal: closeAbsenceModal,
    setAbsenceAll: setAbsenceAll, syncAbsenceLength: syncAbsenceLength,
    readAbsenceForm: readAbsenceForm,
    readPauseForm: readPauseForm, syncPauseNote: syncPauseNote, pauseLabel: pauseLabel,
    openDayModal: openDayModal, closeDayModal: closeDayModal,
    readDayForm: readDayForm, syncDayNote: syncDayNote, dayMarkLabel: dayMarkLabel,
    renderDayPicker: renderDayPicker, toggleDayPicker: toggleDayPicker,
    isDayPickerOpen: isDayPickerOpen,
    renderProgress: renderProgress, renderHistory: renderHistory,
    renderNotes: renderNotes, growField: growField,
    renderWeight: renderWeight, renderWeightEntry: renderWeightEntry,
    streakMessage: streakMessage,
    renderLevelPanel: renderLevelPanel,
    showLevelUp: showLevelUp, hideLevelUp: hideLevelUp, showPerfectDay: showPerfectDay,
    tapSysWindow: tapSysWindow,
    openStatus: openStatus, closeStatus: closeStatus, isStatusOpen: isStatusOpen,
    runBootSplash: runBootSplash, dropBootSplash: dropBootSplash,
    sysConfirm: sysConfirm, answerConfirm: answerConfirm, isConfirmOpen: isConfirmOpen,
    showDayResult: showDayResult, syncAccent: syncAccent, showAttrRank: showAttrRank,
    scanView: scanView, shareStatusCard: shareStatusCard, showStreakPenalty: showStreakPenalty,
    analyzeHabit: analyzeHabit, showUpdateNotes: showUpdateNotes,
    showPunish: showPunish, showPunishResult: showPunishResult, renderPunishBar: renderPunishBar,
    punishLabel: punishLabel, playFile: playFile,
    showNewHabit: showNewHabit, syncAppBadge: syncAppBadge, renderSettingsFolds: renderSettingsFolds,
    showPunishMajor: showPunishMajor,
    showDailyMissions: showDailyMissions, showPenalty: showPenalty, showRefund: showRefund,
    setLogFilter: setLogFilter, moreSysLog: moreSysLog, setDayLock: setDayLock,
    motionOk: motionOk,
    showStreakWarn: showStreakWarn, showGoalDone: showGoalDone, showAvoidMilestone: showAvoidMilestone,
    showPunishYesterday: showPunishYesterday,
    openPenaltyZone: openPenaltyZone, closePenaltyZone: closePenaltyZone, showRivalBeaten: showRivalBeaten,
    renderGuide: renderGuide, showResurrectOffer: showResurrectOffer, showResurrected: showResurrected,
    showResurrectFailed: showResurrectFailed,
    showThreatDown: showThreatDown, showShadowExtract: showShadowExtract, showShadowRise: showShadowRise,
    showShadowExtractMany: showShadowExtractMany,
    renderShadows: renderShadows, renameShadow: renameShadow,
    showTrialStart: showTrialStart, showTrialPassed: showTrialPassed, showTrialFailed: showTrialFailed,
    showSystemFix: showSystemFix, demoWindow: demoWindow,
    renderInbox: renderInbox, replayInbox: replayInbox, setInboxFilter: setInboxFilter,
    showOathSworn: showOathSworn, showOathResult: showOathResult, showEvolved: showEvolved,
    hpDamage: hpDamage,
    markInboxRead: markInboxRead, clearInbox: clearInbox, syncInboxDot: syncInboxDot,
    renderAttributes: renderAttributes, renderHabitView: renderHabitView,
    renderSettings: renderSettings, renderPersist: renderPersist, applyAccent: applyAccent, applyControls: applyControls,
    applyTheme: applyTheme, applyFontSize: applyFontSize,
    openModal: openModal, closeModal: closeModal,
    toggleEmojiPicker: toggleEmojiPicker, markSelectedEmoji: markSelectedEmoji,
    syncTypeFields: syncTypeFields,
    readForm: readForm, toast: toast, celebrate: celebrate, buzz: buzz
  };
})();
