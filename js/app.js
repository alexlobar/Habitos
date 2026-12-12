/* ============================================================
   app.js — Arranque y orquestación: conecta los eventos del
   usuario con el store, reparte puntos, programa recordatorios
   y exporta datos. Es el único módulo que conoce a los demás.
   ============================================================ */
(function () {
  'use strict';

  const U = HT.utils;
  const S = HT.store;
  const St = HT.stats;
  const UI = HT.ui;

  let today = U.todayKey();
  let currentDate = today;                       // el día que se está viendo
  let viewPeriod = U.startOfMonth(new Date());   // mes o año del calendario
  let calScale = 'month';
  let weekAnchor = today;                        // cualquier día de la semana mostrada
  let habitId = null;                            // hábito abierto en la ficha
  let habitMonth = U.startOfMonth(new Date());
  let noteQuery = '';                            // filtro del buscador de Notas
  let noteEditing = null;                        // nota antigua abierta para editar
  let weightRange = 30;                          // días de la gráfica de peso (0 = todo)

  /* ── Repintado coalescido ─────────────────────────────────
     Un solo clic puede disparar varios eventos del store
     (log + puntos + logro). Se acumulan y se pinta una vez por
     frame, y solo la parte afectada. ───────────────────────── */

  const dirty = {
    all: false, header: false, progress: false, week: false,
    extras: false, habit: false, notes: false, cards: {},
    economy: false     // misiones y días en blanco por recalcular
  };
  let frame = null;

  function scheduleFlush() {
    if (frame !== null) return;
    frame = requestAnimationFrame(flush);
  }

  function flush() {
    frame = null;

    // Antes de pintar: cobrar o devolver puede cambiar la EXP, y así la
    // cabecera sale ya con la cifra buena.
    if (dirty.economy) {
      dirty.economy = false;
      syncEconomy();
    }

    if (dirty.all) {
      renderAll();
    } else {
      Object.keys(dirty.cards).forEach(function (id) { UI.updateCard(id, currentDate); });
      if (dirty.header) UI.renderHeader(currentDate, today);
      if (dirty.extras) UI.renderDayExtras(currentDate);
      // Semana, progreso y ficha son caros: solo se recalculan si están a la vista.
      if (dirty.week) renderWeekIfOpen();
      if (dirty.progress && !UI.els.views.progress.hidden) UI.renderProgress(currentDate);
      if (dirty.habit) renderHabitIfOpen();
      if (dirty.notes) renderNotesIfOpen();
    }

    dirty.all = false;
    dirty.header = false;
    dirty.progress = false;
    dirty.week = false;
    dirty.extras = false;
    dirty.habit = false;
    dirty.notes = false;
    dirty.cards = {};
  }

  function renderAll() {
    applyDayLock();                       // antes de las tarjetas: las pinta cerradas o no
    UI.renderHeader(currentDate, today);
    UI.renderHabitList(currentDate);
    UI.renderDayExtras(currentDate);
    UI.renderSettings();
    renderWeekIfOpen();
    if (!UI.els.views.progress.hidden) UI.renderProgress(currentDate);
    renderHabitIfOpen();
    renderNotesIfOpen();
    renderPlanIfOpen();
  }

  /** Los 7 días de la semana que contiene `weekAnchor`. */
  function weekDates() {
    const first = U.startOfWeek(U.fromKey(weekAnchor), S.getSettings().weekStart);
    const out = [];
    for (let i = 0; i < 7; i++) out.push(U.toKey(U.addDays(first, i)));
    return out;
  }

  /**
   * Histórico entero: la rejilla de la semana más lo que depende del periodo
   * —cumplimiento, calendario y evolución—, que se mudó aquí desde Progreso.
   */
  function renderWeekIfOpen() {
    if (UI.els.views.week.hidden) return;
    UI.renderWeek(weekDates(), today);
    UI.renderHistory(currentDate, viewPeriod, calScale);
    UI.renderWeight(today, weightRange);
  }

  function renderHabitIfOpen() {
    if (UI.els.views.habit.hidden || !habitId) return;

    const habit = S.getHabit(habitId);
    if (!habit) { closeHabit(); return; }        // lo han borrado desde el modal
    if (UI.isHiddenHabit(habit)) { closeHabit(); return; }   // se acaba de ocultar
    UI.renderHabitView(habit, habitMonth, today);
  }

  function onStoreEvent(event, payload) {
    // Cualquier cambio en los registros puede cumplir (o descumplir) una
    // misión o rellenar un día en blanco. Los de la EXP no: los provoca el
    // propio recálculo, y escucharlos lo haría girar en círculo.
    if (event.indexOf('game:') !== 0 && event !== 'error' && event !== 'outdated') {
      dirty.economy = true;
    }

    switch (event) {
      case 'log:change':
        dirty.cards[payload.habitId] = true;
        dirty.header = true;
        dirty.progress = true;
        dirty.week = true;
        dirty.extras = true;
        dirty.habit = true;
        // La etiqueta de cada nota dice cómo fue ese día, así que marcar
        // un hábito también la cambia.
        dirty.notes = true;
        break;
      case 'note:change':
        dirty.extras = true;
        dirty.progress = true;
        dirty.notes = true;
        break;
      case 'freenote:change':
        // Solo cambia la lista de Notas, y mientras se escribe ni eso.
        dirty.notes = true;
        break;
      case 'game:log':
        // Una línea nueva en el registro: solo cambia el Sistema.
        dirty.progress = true;
        break;
      case 'task:change':
        // Tareas sueltas (2.14.0): solo su tarjeta, que pinta renderDayExtras.
        dirty.extras = true;
        break;
      case 'punish:change':
        // Misión de castigo nueva o cerrada (2.11.0): la barra la pinta
        // paintPunish(); aquí solo la tarjeta del Sistema.
        dirty.progress = true;
        break;
      case 'game:points':
      case 'game:achievement':
      case 'game:streak':
        dirty.header = true;
        dirty.progress = true;
        break;
      case 'error':
        UI.toast('No se pudieron guardar los cambios. ¿Sin espacio en el navegador?',
                 { type: 'error', icon: '⚠️' });
        break;
      case 'outdated':
        // Otra ventana ya tiene una versión más nueva: esta ha dejado de
        // guardar para no pisarla, así que se recarga para ponerse al día.
        UI.toast('Hay una versión más nueva abierta. Actualizando…', { icon: '🔄' });
        setTimeout(function () { window.location.reload(); }, 1500);
        return;
      default:
        // habit:*, settings, freeze y reemplazos tocan demasiadas cosas.
        dirty.all = true;
    }
    scheduleFlush();
  }

  /* ── XP, niveles y logros ─────────────────────────────────
     La XP se otorga y se retira de forma simétrica: si desmarcas
     un hábito o borras un registro, la pierdes. Así el total nunca
     se infla repitiendo una acción, y volver a abrir una pantalla
     no paga nada porque no cambia ningún estado. ───────────── */

  /**
   * Único punto por el que entra XP en la app. Que todo pase por aquí es
   * lo que permite detectar la subida de nivel una sola vez, sin depender
   * de quién reparta ni de qué pantalla esté abierta.
   */
  function grantXp(amount, why) {
    const delta = Math.floor(Number(amount) || 0);
    if (!delta) return false;

    const before = S.getGame().points;
    S.addPoints(delta);
    const after = S.getGame().points;

    // Registro del Sistema (2.10.0): lo que de verdad ha cambiado (sumar a 0
    // puede dar menos de lo pedido) y por qué. `why` = { k, n, h?, d? }.
    if (after !== before) {
      S.addLog(Object.assign({ k: 'plan', n: 'Ajuste de EXP' }, why || {}, { xp: after - before }));
    }

    // Si se baja de nivel (2.21.0), los ascensos de por encima ya no son
    // reales: salen del registro, y los rangos que ya no se tienen, también.
    if (St.levelFromXp(after) < St.levelFromXp(before)) trimHistory();

    if (!St.leveledUp(before, after)) return false;
    onLevelUp(St.levelInfo(after));
    return true;
  }

  /** El registro de ascensos y el de rangos, fieles al nivel y rango actuales. */
  function trimHistory() {
    const info = St.levelInfo(S.getGame().points);
    S.trimLevelLog(info.level);
    const validos = St.RANKS.filter(function (r) { return r.from <= info.rank.from; }).map(function (r) { return r.id; });
    S.trimRankLog(validos);
  }

  /** " (10 nov)" si el día no es hoy: en el registro, para saber a qué día fue. */
  function dayTag(dateKey) {
    return dateKey === today ? '' : ' (' + U.formatShort(U.fromKey(dateKey)) + ')';
  }

  /* La presentación va aparte de la detección: cambiar la celebración no
     toca la regla de cuándo se ha subido de nivel.
     Para conectar una recompensa nueva basta con llamar a grantXp() con el
     valor de la tabla, como hacen las misiones con St.XP.mission. */
  function onLevelUp(info) {
    // Primero se apunta y luego se celebra: la celebración es efímera y el
    // registro no, así que una excepción pintando la ventana no puede
    // llevarse por delante la fecha del ascenso.
    S.recordLevelUp(info.level, today);
    S.addLog({ k: 'level', xp: 0, n: 'Subida al nivel ' + info.level });
    // Desde la 2.19.0 el rango nuevo no llega con el nivel: llega su prueba
    // (syncRankTrial). Esto solo apunta un rango que ya se ve.
    if (info.rank.from === info.level) {
      S.addLog({ k: 'rank', xp: 0, n: 'Nuevo rango ' + info.rank.letter + ' · ' + info.rank.name });
    }
    UI.showLevelUp(info.level, info.rank.name, info.rank);
  }

  function withScoring(habit, dateKey, mutate) {
    const beforeDone = St.isComplete(habit, S.getLog(habit.id, dateKey));
    const beforePerfect = St.dayStats(dateKey).perfect;
    // El bonus del día ya no es fijo: depende de cuántos hábitos lleves, así
    // que se mide entero antes y después y se paga solo la diferencia.
    const beforeBonus = St.dayBonus(dateKey);
    const beforeBuff = St.dayBuffXp(dateKey);      // estados alterados (2.15.0)

    mutate();

    const afterDone = St.isComplete(habit, S.getLog(habit.id, dateKey));
    const afterPerfect = St.dayStats(dateKey).perfect;
    const afterBonus = St.dayBonus(dateKey);
    const afterBuff = St.dayBuffXp(dateKey);

    // Cada hábito paga lo suyo ese día (2.7.0): desmarcar devuelve lo mismo.
    // Hábito y bono van por separado para que el registro diga qué fue cada cosa.
    // Dormido (2.21.0): un día de ausencia se puede apuntar, pero no da EXP.
    const cuenta = St.isActiveOn(habit, dateKey);
    const habitDelta = cuenta && afterDone !== beforeDone ? (afterDone ? 1 : -1) * St.habitXp(habit, dateKey) : 0;
    const bonusDelta = afterBonus - beforeBonus;
    const buffDelta = afterBuff - beforeBuff;
    const delta = habitDelta + bonusDelta + buffDelta;
    if (habitDelta) {
      grantXp(habitDelta, { k: 'habit', h: habit.id, d: dateKey,
        n: (habitDelta > 0 ? 'Cumplido: ' : 'Desmarcado: ') + habit.name + dayTag(dateKey) });
    }
    if (bonusDelta) {
      grantXp(bonusDelta, { k: 'bonus', d: dateKey,
        n: (bonusDelta < 0 ? 'Bono retirado' : afterPerfect ? 'Bono de día perfecto' : 'Bono de día bueno') +
           dayTag(dateKey) });
    }
    if (buffDelta) {
      grantXp(buffDelta, { k: 'buff', d: dateKey,
        n: 'Estados: ' + St.buffsOf(dateKey).map(function (b) { return b.name; }).join(', ') +
           ' (' + (St.buffPct(dateKey) > 0 ? '+' : '−') + Math.abs(St.buffPct(dateKey)) + ' %)' + dayTag(dateKey) });
    }

    const effects = S.getSettings().effects;

    if (afterDone && !beforeDone && cuenta) {
      UI.pulse(habit.id);
      if (effects) UI.buzz(25);
      // El sonido de subir de nivel con cada hábito cumplido (2.13.1).
      UI.playFile('nivel', 'sndHabit');
      // La hora a la que se cumple (2.14.0): solo lo de hoy, que es cuando
      // la hora de marcar es la de hacerlo. Corregir un día pasado no la toca.
      if (dateKey === today) {
        const ahora = new Date();
        S.setDoneTime(habit.id, dateKey, ahora.getHours() * 60 + ahora.getMinutes());
      }
      // La EXP ganada vuela a la chapa (2.9.2). Lleva los bonos del día si
      // este hábito los ha cambiado, que es lo que de verdad ha sumado.
      if (effects && S.getSettings().xpFly && delta > 0) UI.floatXp(habit.id, delta);

      const streak = St.currentStreak(habit, today);
      if (streak >= 3) {
        UI.toast('¡' + streak + ' días seguidos con ' + habit.name + '!',
                 { type: 'success', icon: '⛓️' });
      }
    }

    // Desmarcado: la hora ya no vale.
    if (beforeDone && !afterDone) S.setDoneTime(habit.id, dateKey, null);

    // Día perfecto (2.9.3): ventana del Sistema "Misión diaria completada".
    // Sin efectos, el aviso de siempre (lo decide la UI).
    if (afterPerfect && !beforePerfect) UI.showPerfectDay(dateKey, today);

    syncProgressState();
  }

  /* ── Tareas sueltas (2.14.0) ──────────────────────────────
     Cosas de una vez: +10 EXP al hacerlas, como mucho 5 al día (la sexta se
     marca igual, pero no suma). Desmarcar o borrar una hecha devuelve lo que
     pagó, como al desmarcar un hábito. No cuentan para rachas ni HP/MP. ─── */

  function findTask(id) {
    return S.getTasks().filter(function (k) { return k.id === id; })[0] || null;
  }

  function toggleTask(id) {
    const k = findTask(id);
    if (!k) return;
    if (!k.done) {
      const cobradas = S.getTasks().filter(function (x) { return x.done === today && x.xp > 0; }).length;
      const xp = cobradas < S.TASK_DAY_CAP ? S.TASK_XP : 0;
      S.setTaskDone(id, today, xp);
      UI.playFile('nivel', 'sndHabit');
      if (S.getSettings().effects) UI.buzz(25);
      if (xp) grantXp(xp, { k: 'task', d: today, n: 'Tarea: ' + k.text });
      else UI.toast('Hecha. Hoy ya has cobrado ' + S.TASK_DAY_CAP + ' tareas: esta no suma EXP.', { icon: '✓' });
    } else {
      if (k.xp) grantXp(-k.xp, { k: 'task', d: k.done, n: 'Tarea desmarcada: ' + k.text });
      S.setTaskDone(id, null, 0);
    }
  }

  function removeTask(id) {
    const k = findTask(id);
    if (!k) return;
    if (k.xp) grantXp(-k.xp, { k: 'task', d: k.done, n: 'Tarea borrada: ' + k.text });
    S.deleteTask(id);
  }

  /**
   * XP por aguantar sin caer. Se calcula sobre la MEJOR racha histórica, que
   * nunca baja, y se lleva la cuenta de lo ya cobrado: así una recaída no
   * retira XP ganada y ningún hito se puede cobrar dos veces. Se dispara al
   * arrancar y tras cada acción, así que un hito que se cumple solo con el
   * paso de los días también se paga.
   */
  function syncAvoidXp() {
    const debido = S.getHabits(true)
      .filter(St.isAvoid)
      .reduce(function (sum, h) {
        return sum + St.avoidXpFor(St.bestStreak(h, today));
      }, 0);

    // Tabla de hitos nueva (2.7.0): lo cobrado con la vieja se baja una vez
    // a lo que daría la nueva por las mismas rachas. No se quita EXP: solo
    // se rehace la cuenta, para que los hitos que vengan se paguen.
    if (S.getGame().avoidXpRebase) {
      S.rebaseAvoidXp(Math.min(S.getGame().avoidXpPaid, debido));
    }

    const pagado = S.getGame().avoidXpPaid;
    if (debido <= pagado) return;

    // Qué hábitos acaban de llegar a un hito, para el aviso y el registro.
    const hoy = S.getHabits().filter(St.isAvoid).map(function (h) {
      return { h: h, hito: St.avoidMilestoneAt(St.currentStreak(h, today)) };
    }).filter(function (x) { return x.hito; });

    // Se apunta antes de pagar: si algo fallase, se cobra de menos y no de más.
    S.setAvoidXpPaid(debido);
    grantXp(debido - pagado, hoy.length === 1
      ? { k: 'avoid', h: hoy[0].h.id, n: hoy[0].hito.name + ': ' + hoy[0].h.name }
      : { k: 'avoid', n: hoy.length
          ? 'Hitos: ' + hoy.map(function (x) { return x.h.name; }).join(', ')
          : 'Hitos de hábitos a evitar' });

    // La EXP se cobra igual, pero con los de evitar ocultos el aviso no
    // dice el nombre: sería justo lo que se quiere esconder.
    // Ventana del Sistema por hito (2.15.0); sin efectos, el aviso de siempre.
    hoy.forEach(function (x) {
      if (UI.isHiddenHabit(x.h)) return;
      UI.showAvoidMilestone(x.h, x.hito);
    });
  }

  /** Actualiza el récord de racha y desbloquea los logros nuevos. */
  function syncProgressState() {
    // Mismo criterio que topStreak(): los malos hábitos no entran en el
    // récord general, van en su propio bloque.
    const best = S.getHabits().reduce(function (max, h) {
      return St.isAvoid(h) ? max : Math.max(max, St.bestStreak(h, today));
    }, 0);
    S.setBestStreak(best);

    syncAvoidXp();
    syncGoals();
    syncAttrRanks();
    syncPunish();                         // fallos de hoy en hábitos a evitar (2.11.0)
    syncRivals();                         // tú contra ti (2.16.0)
    syncResurrect();                      // resurrección de racha (2.17.0)
    syncThreats();                        // rango de amenaza (2.18.0)
    syncShadows();                        // ejército de sombras (2.18.0)
    syncRankTrial();                      // prueba de ascenso (2.19.0)
    syncOaths();                          // juramentos (2.21.0)
    syncEvolve();                         // evolución de misión (2.21.0)
    syncRecord();                         // récords de racha en la crónica (2.21.0)
    syncHpHit();                          // daño en el HP (2.23.0)

    St.earnedAchievements(today).forEach(function (id) {
      if (S.unlockAchievement(id)) {
        const ach = St.achievementById(id);
        S.addLog({ k: 'achievement', xp: 0, n: 'Logro: ' + ach.icon + ' ' + ach.name });
        UI.toast('Logro desbloqueado: ' + ach.name, { type: 'achievement', icon: ach.icon });
      }
    });
  }

  /* ── Resurrección de racha (2.17.0) ───────────────────────
     Si ayer se rompió una racha ◈ de 14 días o más, el Sistema ofrece una
     misión: 3 días perfectos seguidos desde hoy. Cumplida, el día en que se
     rompió queda salvado (como con un comodín, sin gastarlo) y la racha
     vuelve entera, con los 3 días nuevos encima. Si un día de la misión no
     es perfecto, se pierde. Si el día roto se arregla por otro lado (un
     comodín), la misión ya no hace falta y se retira sin más. ─────────── */
  function syncResurrect() {
    const s = S.getSettings();
    const ayer = U.addDaysKey(today, -1);
    let r = S.getGame().resurrect;

    if (s.resurrect && (!r || (r.status !== 'active' && r.day !== ayer))) {
      const perdidos = St.streakBrokenOn(ayer);
      if (perdidos >= St.RESURRECT_FROM) {
        S.setResurrect({ day: ayer, lost: perdidos, from: today, status: 'active' });
        S.addLog({ k: 'achievement', xp: 0, d: ayer, n: 'Racha ◈ de ' + perdidos + ' días perdida: misión de resurrección' });
        UI.showResurrectOffer(perdidos);
        return;
      }
    }

    r = S.getGame().resurrect;
    if (!r || r.status !== 'active') return;
    if (!St.streakBrokenOn(r.day)) {           // ya no está rota: nada que resucitar
      S.setResurrect(Object.assign({}, r, { status: 'cancelled' }));
      return;
    }
    const p = St.resurrectProgress(r, today);
    if (p.failed) {
      S.setResurrect(Object.assign({}, r, { status: 'failed' }));
      S.addLog({ k: 'achievement', xp: 0, n: 'Misión de resurrección fallida' });
      UI.showResurrectFailed(r.lost);
    } else if (p.done >= p.need) {
      S.resurrectDay(r.day);
      S.setResurrect(Object.assign({}, r, { status: 'done' }));
      S.addLog({ k: 'achievement', xp: 0, d: r.day, n: 'Resurrección: la racha ◈ vuelve (' + St.dayStreak(today) + ' días)' });
      S.addChronicle('resurrect', 'Resurrección: la racha ◈ vuelve con ' + St.dayStreak(today) + ' días', today);
      UI.showResurrected(St.dayStreak(today));
    }
  }

  /* ── Reajuste de la ausencia (2.19.0, una sola vez) ───────
     Hasta la 2.18 una ausencia solo pausaba los hábitos elegidos: los de
     evitar se seguían cumpliendo solos y, con pocos hábitos, los días
     salían perfectos. Desde la 2.19 congela todo. Al actualizar, lo que
     dieron los días de la ausencia en curso (o recién acabada) con la regla
     vieja —hábitos, bonos y estados— y los hitos de evitar que ya no se
     sostienen se restan una vez, con una ventana que lo explica. Puede
     bajar de nivel. ─────────────────────────────────────────────────── */
  function runAbsenceFix() {
    if (!S.getGame().absenceFixPending) return null;
    S.clearAbsenceFix();
    const reciente = U.addDaysKey(today, -7);
    const trip = S.getTrips().filter(function (t) { return t.from <= today && t.to >= reciente; }).pop();
    const dias = [];
    if (trip) for (let k = trip.from; k <= trip.to && k <= today; k = U.addDaysKey(k, 1)) dias.push(k);

    const diaXp = function () {
      return dias.reduce(function (s, k) { return s + St.earnedOn(k) + St.dayBonus(k) + St.dayBuffXp(k); }, 0);
    };
    S.setAbsenceFreeze(false);
    const antes = diaXp();
    S.setAbsenceFreeze(true);
    const despues = diaXp();

    // Hitos de evitar: lo cobrado contra lo que se sostiene con la regla nueva.
    const debido = S.getHabits(true).filter(St.isAvoid).reduce(function (s, h) {
      return s + St.avoidXpFor(St.bestStreak(h, today));
    }, 0);
    const pagado = S.getGame().avoidXpPaid;
    const hitos = Math.max(0, pagado - debido);
    if (hitos) S.rebaseAvoidXp(debido);

    const total = Math.max(0, antes - despues) + hitos;
    if (!total) return null;
    const nivelAntes = St.levelInfo(S.getGame().points).level;
    grantXp(-total, { k: 'penalty', n: 'Reajuste de ausencia: ' + dias.length + ' días congelados' });
    return { xp: Math.min(total, total), dias: dias.length, habitos: Math.max(0, antes - despues), hitos: hitos,
             nivelAntes: nivelAntes, nivel: St.levelInfo(S.getGame().points).level };
  }

  /* ── Prueba de ascenso (2.19.0) ───────────────────────────
     El rango que se ve es el validado (game.rankEarned). Si el nivel da uno
     más alto, empieza su prueba: días perfectos en 7 días con hábitos. Si
     se supera, asciendes (y si el nivel daba aún más, la siguiente prueba
     empieza al día siguiente). Si no, otra prueba al día siguiente. ─── */
  function migrateRank() {
    if (S.getGame().rankEarned !== null) return null;
    const info = St.levelInfo(S.getGame().points);        // con rankEarned null, el del nivel
    const porNivel = info.rankByLevel;
    const anterior = St.RANKS[St.RANKS.indexOf(porNivel) - 1];
    const cuando = S.getLevelLog().filter(function (e) { return e.level === porNivel.from; })[0];
    // Rango alcanzado hace menos de 30 días: vuelve al anterior hasta la prueba.
    if (anterior && cuando && U.daysBetween(cuando.date, today) < 30) {
      S.setRankEarned(anterior.id);
      return { held: porNivel, back: anterior };
    }
    S.setRankEarned(porNivel.id);
    return null;
  }

  function syncRankTrial() {
    if (S.getGame().rankEarned === null) return;
    const info = St.levelInfo(S.getGame().points);
    const t = S.getGame().rankTrial;
    const objetivo = info.rankByLevel.from > info.rank.from ? St.nextRank(info.rank) : null;

    if (!objetivo) {                                   // nada que validar (o el nivel bajó)
      if (t) S.setRankTrial(null);
      return;
    }
    if (!t || t.rank !== objetivo.id) {
      S.setRankTrial({ rank: objetivo.id, from: today, tries: 1 });
      S.addLog({ k: 'rank', xp: 0, n: 'Prueba de ascenso a ' + objetivo.letter + ': ' + St.trialNeed(objetivo.id) + ' días perfectos en 7' });
      UI.showTrialStart(objetivo, St.trialNeed(objetivo.id));
      return;
    }
    const p = St.trialProgress(t, today);
    if (p.status === 'pass') {
      S.setRankEarned(objetivo.id);
      S.setRankTrial(null);
      S.addLog({ k: 'rank', xp: 0, n: 'Ascenso confirmado: rango ' + objetivo.letter + ' · ' + objetivo.name });
      S.addRankLog(objetivo.id, today);
      S.addChronicle('rank', 'Ascenso al rango ' + objetivo.letter + ' · ' + objetivo.name + ' (prueba superada)', today);
      UI.showTrialPassed(objetivo);
      if (S.getSettings().rankAccent) UI.syncAccent(false);
      // Si el nivel ya da otro más, su prueba empieza mañana.
      const otra = St.levelInfo(S.getGame().points);
      if (otra.rankByLevel.from > otra.rank.from) {
        const sig = St.nextRank(otra.rank);
        S.setRankTrial({ rank: sig.id, from: U.addDaysKey(today, 1), tries: 1 });
      }
    } else if (p.status === 'fail') {
      S.setRankTrial({ rank: t.rank, from: U.addDaysKey(today, 1), tries: t.tries + 1 });
      S.addLog({ k: 'rank', xp: 0, n: 'Prueba de ascenso a ' + objetivo.letter + ' fallida (intento ' + t.tries + ')' });
      UI.showTrialFailed(objetivo, p.need);
    }
  }

  /* ── 2.21.0: historial real, juramentos, evolución, crónica ──
     Al actualizar: el registro de ascensos sin los niveles que ya no tienes,
     el historial de rangos con la fecha real de cada uno (los anteriores a
     la prueba, por la fecha en que se llegó a su nivel) y la crónica
     rellenada con lo que ya había (rangos y sombras). ────────────────── */
  function migrateHistory() {
    trimHistory();
    const g = S.getGame();
    if (g.rankLog === null) {
      const info = St.levelInfo(g.points);
      const log = S.getLevelLog();
      const lista = [];
      St.RANKS.forEach(function (r) {
        if (!r.from || r.from > info.rank.from) return;
        const e = log.filter(function (x) { return x.level === r.from; })[0];
        if (e) lista.push({ rank: r.id, date: e.date });
      });
      S.setRankLog(lista);
    }
    if (S.getGame().chronicle === null) {
      const c = [];
      S.getGame().rankLog.forEach(function (e) {
        const r = St.rankById(e.rank);
        if (r) c.push({ d: e.date, k: 'rank', t: 'Ascenso al rango ' + r.letter + ' · ' + r.name });
      });
      const sombras = S.getGame().shadows;
      S.getHabits(true).forEach(function (h) {
        if (sombras[h.id]) c.push({ d: sombras[h.id].at, k: 'shadow', t: 'Extracción de sombra: ' + h.name });
      });
      S.setChronicle(c);
    }
  }

  /* Juramentos: se cumplen o se rompen solos al mirarlos (tras cada acción y
     al cambiar de día). Cumplido: su EXP. Roto: la mitad en contra, con la
     dificultad de hoy, y la estatua. */
  function syncOaths() {
    S.getOaths().filter(function (o) { return o.status === 'active'; }).forEach(function (o) {
      const h = S.getHabit(o.h);
      if (!h) return;
      const p = St.oathProgress(o, today);
      if (p.done) {
        const xp = St.oathXp(o.days);
        S.setOathStatus(o.id, 'done', xp);
        grantXp(xp, { k: 'achievement', h: h.id, n: 'Juramento cumplido: ' + o.days + ' días · ' + h.name });
        S.addChronicle('oath', 'Juramento cumplido: ' + o.days + ' días · ' + h.name, today);
        UI.showOathResult(h, o, true, xp);
      } else if (p.broken) {
        const pts = S.getGame().points;
        const xp = Math.min(St.penaltyFor(Math.round(St.oathXp(o.days) / 2)), pts);
        S.setOathStatus(o.id, 'broken', xp);
        if (xp) grantXp(-xp, { k: 'penalty', h: h.id, n: 'Juramento roto: ' + o.days + ' días · ' + h.name });
        S.addChronicle('oath', 'Juramento roto: ' + o.days + ' días · ' + h.name + ' (' + p.count + ' cumplidos)', today);
        UI.showOathResult(h, o, false, xp);
      }
    });
  }

  function swearOath(habitId, days) {
    const h = S.getHabit(habitId);
    if (!h) return;
    const xp = St.oathXp(days);
    const pen = St.penaltyFor(Math.round(xp / 2));
    const que = St.isAvoid(h) ? 'sin caer en ' + h.name : 'cumpliendo ' + h.name;
    UI.sysConfirm({ title: 'Juramento', yes: 'Lo juro', danger: false,
      text: days + ' días ' + que + ', desde hoy (los días que no toca o de ausencia no cuentan). Cumplido: +' + xp +
            ' EXP. Roto: −' + pen + ' EXP y la estatua. ¿Lo juras?' }, function () {
      if (!S.addOath(habitId, days)) {
        UI.toast('No se puede: como mucho 3 juramentos a la vez y uno por hábito.', { type: 'error', icon: '⚠️' });
        return;
      }
      S.addLog({ k: 'achievement', xp: 0, h: h.id, n: 'Juramento: ' + days + ' días · ' + h.name });
      S.addChronicle('oath', 'Juramento sellado: ' + days + ' días ' + que, today);
      UI.showOathSworn(h, days, xp, pen);
    });
  }

  /* Evolución de misión: un hábito que llega a 60 días de racha (rango S)
     puede subir de dificultad desde mañana: más EXP por cumplirlo. Se ofrece
     una vez por cada 60 días de racha y solo si no está ya en la más alta.
     La meta (páginas, minutos) no cambia: se aplicaría también a los días
     pasados y borraría la propia racha. */
  const EVOLVE_EVERY = 60;
  function syncEvolve() {
    if (!UI.motionOk() || document.hidden) return;
    const visto = S.getGame().evolveSeen;
    const candidato = S.getHabits().filter(function (h) {
      if (St.isAvoid(h)) return false;
      const racha = St.currentStreak(h, today);
      const tramo = Math.floor(racha / EVOLVE_EVERY) * EVOLVE_EVERY;
      return tramo >= EVOLVE_EVERY && (visto[h.id] || 0) < tramo && St.habitXp(h, U.addDaysKey(today, 1)) < 50;
    })[0];
    if (!candidato) return;
    const tramo = Math.floor(St.currentStreak(candidato, today) / EVOLVE_EVERY) * EVOLVE_EVERY;
    S.setEvolveSeen(candidato.id, tramo);
    const actual = St.habitXp(candidato, U.addDaysKey(today, 1));
    const sig = [10, 20, 25, 40, 50].filter(function (x) { return x > actual; })[0];
    UI.sysConfirm({ title: 'La misión puede evolucionar', yes: 'Evolucionar', danger: false,
      text: candidato.icon + ' ' + candidato.name + ' lleva ' + tramo + ' días de racha: ya la dominas. ¿Subirla de ' +
            St.tierName(actual) + ' (+' + actual + ') a ' + St.tierName(sig) + ' (+' + sig + ' EXP al día) desde mañana?' }, function () {
      S.setHabitXp(candidato.id, sig);
      S.addLog({ k: 'achievement', xp: 0, h: candidato.id, n: 'Evolución: ' + candidato.name + ' +' + actual + ' → +' + sig + ' EXP' });
      S.addChronicle('evolve', 'La misión evolucionó: ' + candidato.name + ' (+' + actual + ' → +' + sig + ' EXP)', today);
      UI.showEvolved(candidato, actual, sig);
    });
  }

  /* Daño en el HP (2.23.0): se compara el HP de hoy con el de la última vez;
     si ha bajado (has caído en algo), la barra tiembla y sale el «−25 HP». */
  let lastHp = null;
  let lastHpDay = null;
  function syncHpHit() {
    const d = St.dayStats(today);
    const hp = d.avoidTotal ? Math.round((d.avoidTotal - Math.min(d.slips, d.avoidTotal)) / d.avoidTotal * 100) : null;
    if (lastHpDay === today && lastHp !== null && hp !== null && hp < lastHp) UI.hpDamage(lastHp - hp);
    lastHp = hp;
    lastHpDay = today;
  }

  /* Récords de racha ◈ en la crónica: 7, 14, 30, 60, 100, 150, 200 y 365 días. */
  const RECORDS = [7, 14, 30, 60, 100, 150, 200, 365];
  function syncRecord() {
    const r = St.dayStreak(today);
    if (RECORDS.indexOf(r) < 0) return;
    const ya = (S.getGame().chronicle || []).some(function (e) { return e.k === 'record' && e.d === today; });
    if (!ya) S.addChronicle('record', 'Racha ◈ de ' + r + ' días', today);
  }

  /* ── Rango de amenaza (2.18.0) ────────────────────────────
     Se guarda la última letra de cada hábito a evitar. Si baja (te gana
     menos), «Enemigo debilitado». Si sube, se apunta sin ventana. La
     primera vez de cada hábito, solo se apunta. Con el hábito oculto
     (Privacidad) se apunta igual, sin ventana. ──────────────────────── */
  const THREAT_ORDER = 'EDCBAS';
  function syncThreats() {
    if (!S.getSettings().threat) return;
    const visto = S.getGame().threat;
    const nuevo = {};
    S.getHabits().filter(St.isAvoid).forEach(function (h) {
      const t = St.threatOf(h, today);
      if (!t || visto[h.id] === t.letter) return;
      nuevo[h.id] = t.letter;
      const antes = visto[h.id];
      if (antes && THREAT_ORDER.indexOf(t.letter) < THREAT_ORDER.indexOf(antes)) {
        S.addLog({ k: 'achievement', xp: 0, h: h.id, n: 'Enemigo debilitado: ' + h.name + ' ' + antes + ' → ' + t.letter });
        S.addChronicle('threat', 'Enemigo debilitado: ' + h.name + ' (' + antes + ' → ' + t.letter + ')', today);
        if (!UI.isHiddenHabit(h)) UI.showThreatDown(h, antes, t);
      }
    });
    if (Object.keys(nuevo).length) S.setThreat(nuevo);
  }

  /* ── Ejército de sombras (2.18.0) ─────────────────────────
     30 días de racha (o 30 sin que un enemigo te gane): extracción. Si la
     racha se rompe —se mira el último día cerrado, así un fallo de hoy que
     deshaces no la tumba—, la sombra cae; se levanta otra vez al volver a
     7 días. ─────────────────────────────────────────────────────────── */
  /** ¿El último día ya cerrado en que tocaba este hábito quedó sin cumplir? */
  function lastClosedMissed(h, desde) {
    for (let i = 0, k = desde; i < 14 && k >= h.createdAt; i++, k = U.addDaysKey(k, -1)) {
      if (S.isFrozen(k) || !St.isActiveOn(h, k)) continue;
      return !St.isComplete(h, S.getLog(h.id, k));
    }
    return false;
  }

  function syncShadows() {
    if (!S.getSettings().shadows) return;
    const ayer = U.addDaysKey(today, -1);
    const sombras = S.getGame().shadows;
    const nuevas = [];
    S.getHabits().forEach(function (h) {
      const sh = sombras[h.id];
      const racha = St.currentStreak(h, today);
      if (!sh) {
        if (racha < St.SHADOW_FROM) return;
        S.setShadow(h.id, { name: '', at: today, fallen: false });
        S.addLog({ k: 'achievement', xp: 0, h: h.id, n: 'Extracción de sombra: ' + h.name });
        S.addChronicle('shadow', 'Extracción de sombra: ' + h.name + ' (30 días)', today);
        if (!UI.isHiddenHabit(h)) nuevas.push(h);
        return;
      }
      if (!sh.fallen && racha < St.SHADOW_RISE && lastClosedMissed(h, ayer)) {
        S.setShadow(h.id, { fallen: true });
        S.addLog({ k: 'achievement', xp: 0, h: h.id, n: 'Sombra caída: ' + (sh.name || h.name) });
        if (!UI.isHiddenHabit(h)) UI.toast('La sombra de ' + h.name + ' ha caído. Se levantará con 7 días de racha.', { icon: '☾' });
      } else if (sh.fallen && racha >= St.SHADOW_RISE) {
        S.setShadow(h.id, { fallen: false });
        S.addLog({ k: 'achievement', xp: 0, h: h.id, n: 'La sombra se levanta: ' + (sh.name || h.name) });
        if (!UI.isHiddenHabit(h)) UI.showShadowRise(h, sh.name);
      }
    });
    // Varias a la vez (p. ej. al actualizar con rachas largas): una sola ventana.
    if (nuevas.length === 1) UI.showShadowExtract(nuevas[0]);
    else if (nuevas.length > 1) UI.showShadowExtractMany(nuevas);
  }

  /* ── Rivales (2.16.0) ─────────────────────────────────────
     Superar a uno de tus rivales (tú hace 30 días, 3, 6 o 9 meses) se
     celebra una vez por semana y rival. Si se superan varios a la vez, una
     sola ventana con el más lejano. La primera vez que se mira (al
     actualizar) se apunta sin celebrar: ya ibas por delante. ─────────── */
  function syncRivals() {
    if (!S.getSettings().rivals) return;
    const semana = S.weekKeyOf(today);
    const visto = S.getGame().rivalWeek;
    const primeraVez = !Object.keys(visto).length;
    const nuevos = St.rivals(today).filter(function (r) {
      return r.ok && r.past > 0 && r.now > r.past && visto[r.days] !== semana;
    });
    if (!nuevos.length) return;
    const marca = {};
    nuevos.forEach(function (r) { marca[r.days] = semana; });
    S.setRivalWeek(marca);
    if (primeraVez) return;
    const r = nuevos[nuevos.length - 1];
    S.addLog({ k: 'achievement', xp: 0, n: 'Rival superado: ' + r.name.toLowerCase() + ' (' + r.now + ' contra ' + r.past + ' EXP en 7 días)' });
    UI.showRivalBeaten(r, nuevos.length);
  }

  /* ── Atributos que suben de rango (2.10.5) ────────────────
     Se guarda la mejor letra de cada atributo. Cuando uno la supera, ventana
     del Sistema y línea en el registro. Si baja, no pasa nada: solo se
     anuncia lo que nunca se había alcanzado. La primera vez (al actualizar)
     se apuntan las letras de entonces sin anunciar nada. ─────────────── */

  function syncAttrRanks() {
    const mejor = S.getGame().attrBest;
    const primeraVez = !Object.keys(mejor).length;
    const nuevo = Object.assign({}, mejor);
    const subidas = [];

    St.attributes(today).forEach(function (a) {
      const letra = St.attrGrade(a.value);
      const antes = mejor[a.code];
      if (!antes || St.GRADE_ORDER.indexOf(letra) > St.GRADE_ORDER.indexOf(antes)) {
        nuevo[a.code] = letra;
        if (antes && !primeraVez) subidas.push({ attr: a, from: antes, to: letra });
      }
    });

    if (!subidas.length && !primeraVez &&
        Object.keys(nuevo).length === Object.keys(mejor).length) return;
    S.setAttrBest(nuevo);

    subidas.forEach(function (s) {
      S.addLog({ k: 'attr', xp: 0, n: 'Atributo ' + s.attr.code + ' (' + s.attr.name + ') sube al rango ' + s.to });
      UI.showAttrRank(s.attr, s.from, s.to);
    });
  }

  /* ── Objetivos a largo plazo (2.8.0) ──────────────────────
     Se celebran una vez, el día en que se alcanzan. Si luego dejan de
     estarlo (desmarcas un día), se olvida la celebración y, al volver a
     alcanzarlos, se celebra de nuevo. No dan EXP. ─────────────────────── */

  function syncGoals() {
    S.getGoals().forEach(function (g) {
      const p = St.goalProgress(g, today);
      if (!p) return;

      if (p.status === 'done' && !g.doneAt) {
        S.setGoalDone(g.id, today);
        S.addLog({ k: 'goal', xp: 0, h: p.habit.id,
                   n: 'Objetivo cumplido: ' + p.habit.name + ', ' +
                      new Intl.NumberFormat('es-ES').format(g.amount) + ' ' + St.goalUnit(p.habit, g.amount) });
        dirty.progress = true;
        dirty.habit = true;
        if (UI.isHiddenHabit(p.habit)) return;
        // Ventana del Sistema (2.15.0); sin efectos, el aviso de siempre.
        UI.showGoalDone(p.habit, g, St.goalUnit(p.habit, g.amount));
      } else if (p.status !== 'done' && g.doneAt) {
        S.setGoalDone(g.id, null);
        dirty.progress = true;
        dirty.habit = true;
      }
    });
  }

  function onGoalSubmit(e) {
    e.preventDefault();
    const data = UI.readGoalForm();
    if (!data) return;

    const editing = UI.els.goalForm.dataset.editing;
    const r = editing ? S.updateGoal(editing, data) : S.addGoal(data);
    if (!r) {
      UI.toast('No se pudo guardar el objetivo' +
               (editing ? '.' : ': como mucho ' + S.MAX_GOALS + ' a la vez.'), { type: 'error', icon: '⚠️' });
      return;
    }
    UI.closeGoalModal();
    UI.toast(editing ? 'Objetivo actualizado.' : 'Objetivo creado.', { type: 'success', icon: '🏁' });
    syncProgressState();
  }

  function deleteGoal(id) {
    const g = S.getGoal(id);
    if (!g) return;
    UI.sysConfirm({ title: 'Eliminar objetivo', yes: 'Eliminar',
                    text: 'Se eliminará este objetivo. Tus registros no se tocan.' }, function () {
      const snap = S.deleteGoal(id);
      UI.closeGoalModal();
      UI.toast('Objetivo eliminado.', {
        icon: '🗑️',
        action: { label: 'Deshacer', onClick: function () { S.restoreGoal(snap); syncProgressState(); } }
      });
    });
  }

  /* ── Temporizador (2.8.0) ─────────────────────────────────
     Uno a la vez. Se guarda la hora de inicio y no un contador: así sigue
     contando bien aunque el móvil congele la app o se recargue la página.
     Vive en su propia clave, fuera del almacén: es de este dispositivo, no
     un dato tuyo. Lo apuntado al terminar sí va al almacén. ─────────────── */

  const TIMER_KEY = 'habitTracker.timer';
  // Más de esto en marcha suele ser un temporizador olvidado: se pregunta
  // antes de apuntarlo.
  const TIMER_SUSPECT_MS = 3 * 3600 * 1000;

  let timer = null;          // { habitId, date, startedAt (ms) | null si en pausa, accMs, reached }
  let timerInterval = null;
  let wakeLock = null;

  function loadTimer() {
    timer = null;
    try {
      const t = JSON.parse(localStorage.getItem(TIMER_KEY));
      if (t && typeof t.habitId === 'string' && U.isValidKey(t.date) && S.getHabit(t.habitId)) {
        timer = {
          habitId: t.habitId,
          date: t.date,
          startedAt: typeof t.startedAt === 'number' && isFinite(t.startedAt) ? t.startedAt : null,
          accMs: Math.max(0, Number(t.accMs) || 0),
          reached: t.reached === true
        };
      }
    } catch (e) { timer = null; }
  }

  function saveTimer() {
    try {
      if (timer) localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
      else localStorage.removeItem(TIMER_KEY);
    } catch (e) { /* sin almacenamiento: sigue en memoria */ }
  }

  function timerElapsed() {
    return timer ? timer.accMs + (timer.startedAt ? Math.max(0, Date.now() - timer.startedAt) : 0) : 0;
  }

  function timerGoalMs(habit) {
    return Math.round(St.timerGoalMinutes(habit) * 60000);
  }

  /** Repinta la barra, arranca o para el tic y pide (o suelta) la pantalla. */
  function paintTimer() {
    const habit = timer && S.getHabit(timer.habitId);
    if (timer && !habit) { timer = null; saveTimer(); }

    if (!timer) {
      if (timerInterval !== null) { clearInterval(timerInterval); timerInterval = null; }
      releaseWake();
      UI.renderTimer(null, currentDate);
      return;
    }

    const corre = timer.startedAt !== null;
    if (corre && timerInterval === null) timerInterval = setInterval(tickTimer, 1000);
    if (!corre && timerInterval !== null) { clearInterval(timerInterval); timerInterval = null; }
    if (corre) requestWake(); else releaseWake();

    UI.renderTimer({
      habit: habit, elapsed: timerElapsed(), goal: timerGoalMs(habit),
      running: corre, reached: timer.reached
    }, currentDate);
  }

  function tickTimer() {
    if (!timer) return;
    const habit = S.getHabit(timer.habitId);
    if (!habit) { clearTimer(); return; }

    const meta = timerGoalMs(habit);
    if (meta && !timer.reached && timerElapsed() >= meta) {
      timer.reached = true;
      saveTimer();
      onTimerGoal(habit);
      if (!timer) return;          // un check se cierra solo al llegar
    }
    paintTimer();
  }

  /** Llega al tiempo: un check se marca y se cierra; uno de cantidad sigue. */
  function onTimerGoal(habit) {
    if (S.getSettings().effects) { chime(); UI.buzz([200, 100, 200]); }

    if (habit.type === 'check') {
      const fecha = timer.date;
      clearTimer();
      if (!St.isComplete(habit, S.getLog(habit.id, fecha))) {
        withScoring(habit, fecha, function () { S.setLog(habit.id, fecha, true); });
      }
      UI.toast('¡Tiempo! ' + habit.name + ' hecho.', { type: 'success', icon: '⏱️' });
      return;
    }
    UI.toast('Meta del día alcanzada en ' + habit.name + '. Sigue si quieres o pulsa Terminar.',
             { type: 'success', icon: '⏱️', duration: 6000 });
  }

  function onTimerButton(habit) {
    if (timer && timer.habitId === habit.id) {
      if (timer.startedAt === null) toggleTimerPause();
      return;
    }
    if (timer) {
      const otro = S.getHabit(timer.habitId);
      UI.toast('Ya hay un temporizador en marcha' + (otro ? ' con ' + otro.name : '') +
               '. Termínalo o descártalo antes.', { icon: '⏱️' });
      return;
    }
    if (habit.type === 'check' && St.isComplete(habit, S.getLog(habit.id, today))) {
      UI.toast(habit.name + ' ya está hecho hoy.', { icon: '✓' });
      return;
    }
    timer = { habitId: habit.id, date: today, startedAt: Date.now(), accMs: 0, reached: false };
    saveTimer();
    paintTimer();
  }

  function toggleTimerPause() {
    if (!timer) return;
    if (timer.startedAt === null) {
      timer.startedAt = Date.now();
    } else {
      timer.accMs = timerElapsed();
      timer.startedAt = null;
    }
    saveTimer();
    paintTimer();
  }

  function clearTimer() {
    timer = null;
    saveTimer();
    paintTimer();
  }

  /** Terminar: en cantidad suma lo cronometrado; en un check, avisa si faltaba. */
  function finishTimer() {
    if (!timer) return;
    const habit = S.getHabit(timer.habitId);
    if (!habit) { clearTimer(); return; }

    const ms = timerElapsed();
    const fecha = timer.date;

    if (habit.type === 'check') {
      const falta = Math.ceil((timerGoalMs(habit) - ms) / 60000);
      clearTimer();
      if (St.isComplete(habit, S.getLog(habit.id, fecha))) return;
      UI.toast('Faltaba' + (falta === 1 ? ' 1 minuto' : 'n ' + falta + ' minutos') + ': no se ha marcado.', {
        icon: '⏱️',
        action: {
          label: 'Marcar igual',
          onClick: function () {
            if (!St.isComplete(habit, S.getLog(habit.id, fecha))) {
              withScoring(habit, fecha, function () { S.setLog(habit.id, fecha, true); });
            }
          }
        }
      });
      return;
    }

    const factor = St.timeUnitFactor(habit) || 1;
    const minutos = ms / 60000;
    // En minutos, a minuto entero; en horas, con dos decimales; en segundos, enteros.
    const cantidad = factor === 1 ? Math.round(minutos)
                   : factor > 1 ? Math.round(minutos / factor * 100) / 100
                   : Math.round(minutos / factor);

    if (cantidad <= 0) {
      clearTimer();
      UI.toast('Menos de un minuto: no se apunta nada.', { icon: '⏱️' });
      return;
    }
    const apuntar = function () {
      clearTimer();
      withScoring(habit, fecha, function () { S.addQuantity(habit.id, fecha, cantidad); });
      UI.toast('+' + cantidad + ' ' + habit.target.unit + ' en ' + habit.name +
               (fecha !== today ? ' (el día que lo empezaste)' : '') + '.', { type: 'success', icon: '⏱️' });
    };
    if (ms > TIMER_SUSPECT_MS) {
      UI.sysConfirm({ title: 'Temporizador olvidado', yes: 'Apuntar', danger: false,
        text: 'El temporizador lleva ' + Math.round(minutos / 60 * 10) / 10 + ' horas en marcha. ¿Apuntar ' +
              cantidad + ' ' + habit.target.unit + ' en ' + habit.name + '?' }, apuntar);
      return;
    }
    apuntar();
  }

  function cancelTimer() {
    if (!timer) return;
    const min = Math.floor(timerElapsed() / 60000);
    if (min < 1) { clearTimer(); return; }
    UI.sysConfirm({ title: 'Descartar temporizador', yes: 'Descartar',
      text: 'Se descartarán ' + (min === 1 ? '1 minuto' : min + ' minutos') + ' sin apuntarlos.' }, clearTimer);
  }

  /* Pantalla encendida mientras corre: con ella apagada, el móvil congela la
     app y el aviso de "¡Tiempo!" llegaría al volver, no a su hora. El tiempo
     se cuenta bien igualmente. */
  function requestWake() {
    if (wakeLock || document.hidden || !navigator.wakeLock) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      wakeLock = lock;
      lock.addEventListener('release', function () { wakeLock = null; });
      // Si el temporizador se paró mientras se concedía, se suelta ya.
      if (!timer || timer.startedAt === null) releaseWake();
    }).catch(function () { /* sin permiso o sin batería: da igual */ });
  }

  function releaseWake() {
    if (!wakeLock) return;
    const lock = wakeLock;
    wakeLock = null;
    lock.release().catch(function () { /* ya suelto */ });
  }

  /** Dos notas suaves. Sin archivos de sonido: lo genera el navegador. */
  function chime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      [[0, 660], [0.35, 880]].forEach(function (n) {
        const t0 = ctx.currentTime + n[0];
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = n[1];
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 1.3);
      });
      setTimeout(function () { ctx.close(); }, 2000);
    } catch (e) { /* sin audio: queda la vibración y el aviso */ }
  }

  /* ── Misiones y días en blanco ────────────────────────────
     Los dos funcionan como los hitos de evitar: lo que toca se calcula a
     partir de los registros y se apunta en un libro lo ya cobrado o
     restado. Se paga solo la diferencia, en los dos sentidos, así que nada
     se cobra dos veces y deshacer devuelve lo justo. Se recalcula al
     arrancar, al cambiar de día y tras cualquier cambio en los datos. ── */

  function syncEconomy() {
    syncMissionXp();
    syncBlankDays();
    // Después de los días en blanco: un día que ya restó por eso no resta
    // otra vez por la racha.
    syncStreakPenalty();
  }

  function syncMissionXp() {
    S.getMissionWeeks().forEach(function (wk) {
      const r = St.missionXp(wk, today);
      const pagado = S.getMissionPaid(wk);
      if (r.xp === pagado) return;

      S.setMissionPaid(wk, r.xp);
      const semana = 'semana del ' + U.formatShort(U.fromKey(wk));
      grantXp(r.xp - pagado, { k: 'mission',
        n: r.xp < pagado ? 'Misión que dejó de cumplirse (' + semana + ')'
         : r.all ? 'Las tres misiones (' + semana + ')' : 'Misión cumplida (' + semana + ')' });

      if (r.xp > pagado) {
        UI.toast(r.all ? '¡Las tres misiones cumplidas! +' + (r.xp - pagado) + ' EXP'
                       : 'Misión cumplida: +' + (r.xp - pagado) + ' EXP',
                 { type: 'achievement', icon: '🎯' });
      } else {
        UI.toast('Una misión ha dejado de cumplirse: −' + (pagado - r.xp) + ' EXP', { icon: '🎯' });
      }
    });
  }

  /* ── Penalización por perder la racha ◈ (2.10.6) ──────────
     Automática (si está activada): cada día ya cerrado en que se rompió una
     racha de 3 días o más resta 25 EXP, sin bajar nunca del inicio del nivel.
     Funciona como los días en blanco: se apunta lo restado y, si el día se
     arregla (lo marcas después o lo salvas con un comodín), se devuelve.
     Un día que ya restó por quedar en blanco no resta otra vez por la racha.
     Manual: el botón del Sistema resta 25 cuando tú decidas, con confirmación. */

  // Hasta dónde mira atrás: con la app sin abrir un mes, se revisa ese mes.
  const STREAK_SCAN_DAYS = 31;

  /** Lo que se puede quitar sin bajar del inicio del nivel. */
  function restarSinBajar(cuanto) {
    const pts = S.getGame().points;
    const suelo = St.xpForLevel(St.levelFromXp(pts));
    return Math.max(0, Math.min(cuanto, pts - suelo));
  }

  function syncStreakPenalty() {
    // Devoluciones: el día ya no rompe la racha.
    const libro = S.getStreakPenalties();
    Object.keys(libro).forEach(function (k) {
      if (St.streakBrokenOn(k) >= St.XP.streakLossFrom) return;
      const n = libro[k];
      S.clearStreakPenalty(k);
      if (n) {
        grantXp(n, { k: 'refund', d: k, n: 'Racha recuperada: día ' + U.formatShort(U.fromKey(k)) + ' arreglado' });
        UI.toast('Racha recuperada: +' + n + ' EXP devueltos.', { type: 'success', icon: '◈' });
      }
    });

    if (!S.getSettings().streakPenalty) return;
    const limite = U.addDaysKey(today, -STREAK_SCAN_DAYS);
    const desde = S.getGame().streakPenaltyFrom > limite ? S.getGame().streakPenaltyFrom : limite;

    // Hoy no: hasta medianoche la racha sigue viva.
    for (let k = desde; k < today; k = U.addDaysKey(k, 1)) {
      if (k in S.getStreakPenalties() || k in S.getPenalties()) continue;
      const perdida = St.streakBrokenOn(k);
      if (perdida < St.XP.streakLossFrom) continue;

      const n = restarSinBajar(St.penaltyFor(St.XP.streakLoss));
      S.setStreakPenalty(k, n);
      const texto = 'Racha ◈ de ' + perdida + ' días perdida el ' + U.formatShort(U.fromKey(k));
      if (n) grantXp(-n, { k: 'penalty', d: k, n: texto });
      else S.addLog({ k: 'penalty', xp: 0, d: k, n: texto + ' (sin EXP que quitar en este nivel)' });
      UI.showStreakPenalty(n, perdida, k, false);
    }
  }

  /** El botón del Sistema: −25 EXP a mano, tras confirmarlo. */
  function manualStreakPenalty() {
    const n = restarSinBajar(St.penaltyFor(St.XP.streakLoss));
    if (!n) {
      UI.toast('No queda EXP que quitar sin bajar de nivel.', { icon: '◈' });
      return;
    }
    UI.sysConfirm({ title: 'Penalización por racha', yes: '−' + n + ' EXP',
      text: 'Se restarán ' + n + ' EXP por haber perdido la racha. Nunca te baja de nivel. ' +
            'No se puede deshacer.' }, function () {
      const m = restarSinBajar(St.penaltyFor(St.XP.streakLoss));
      if (!m) return;
      grantXp(-m, { k: 'penalty', n: 'Penalización manual por perder la racha' });
      UI.showStreakPenalty(m, 0, today, true);
    });
  }

  /* ── Misión de castigo (2.11.0) ───────────────────────────
     Al fallar ese día tantos hábitos a evitar como diga Ajustes (2 de
     entrada), salta un castigo físico al azar de tu lista con cuenta atrás.
     Cada hábito más que falles ese día lanza otro, multiplicado (×2, ×3…).
     Cumplido a tiempo, nada; si caduca, resta EXP y puede bajar de nivel.
     Si quitas el fallo que lo lanzó, la misión se cancela sin coste.
     Se guarda la hora de caducidad, así que con la app cerrada sigue
     contando y, si caducó, se cobra al volver. ─────────────────────────── */

  let punishTimer = null;

  /** Crea el día de castigos. El primero de todos (al actualizar) empieza
      contando los fallos que ya hubiera, para no castigar lo de antes. */
  function ensurePunishDay() {
    if (S.getPunishDay(today)) return;
    const primeraVez = !Object.keys(S.getState().punish).length;
    S.startPunishDay(today, primeraVez ? St.avoidSlipCount(today) : 0);
  }

  /** "40 sentadillas" → { n: 40, what: 'sentadillas' }. */
  function parseCastigo(txt) {
    const m = /^(\d+)\s+(.+)$/.exec(String(txt).trim());
    return m ? { n: Number(m[1]), what: m[2] } : { n: 0, what: String(txt).trim() };
  }

  function syncPunish() {
    const s = S.getSettings();
    if (!s.punishOn) { paintPunish(); return; }
    const dia = S.getPunishDay(today) || S.startPunishDay(today, 0);
    const fallados = Math.max(0, St.avoidSlipCount(today) - dia.base);
    const tocan = Math.max(0, fallados - s.punishFrom + 1);
    // El castigo mayor va aparte: no cuenta entre los normales (2.13.0).
    const vivas = dia.list.filter(function (m) { return !m.major && m.status !== 'cancelled'; });

    if (tocan > vivas.length) {
      for (let k = vivas.length + 1; k <= tocan; k++) {
        const c = parseCastigo(s.punishList[Math.floor(Math.random() * s.punishList.length)]);
        const ahora = Date.now();
        const m = S.addPunish(today, {
          id: U.uid('p'), at: ahora, task: c.what + (c.n ? '' : (k > 1 ? ' (×' + k + ')' : '')),
          reps: c.n * k, deadline: ahora + s.punishMins * 60000, status: 'active', xp: 0
        });
        if (!m) continue;
        S.addLog({ k: 'punish', xp: 0, n: 'Misión de castigo: ' + UI.punishLabel(m) + ' en ' + s.punishMins + ' min' });
        UI.showPunish(m, k, punishXpOf(s));
        if (s.effects) UI.buzz([200, 100, 200, 100, 400]);
      }
    } else if (tocan < vivas.length) {
      // Se ha quitado un fallo: se cancelan las últimas que sigan en marcha.
      let sobran = vivas.length - tocan;
      vivas.slice().reverse().forEach(function (m) {
        if (sobran <= 0 || m.status !== 'active') return;
        S.setPunishStatus(today, m.id, 'cancelled');
        sobran--;
        UI.toast('Misión de castigo cancelada: ya no cuenta ese fallo.', { icon: '↩' });
      });
    }
    syncMajorPunish(s, dia);
    paintPunish();
  }

  /* Castigo mayor (2.13.0): HP a cero —has caído hoy en todos tus hábitos a
     evitar— lanza, una vez al día, toda tu lista de castigos de golpe, con
     el doble de tiempo (30 min como mínimo) y el doble de EXP en juego. Si
     deshaces un fallo y el HP vuelve a subir, se cancela sin coste. Lo que
     ya estaba fallado al activar los castigos (la base) no lo dispara. */
  function majorXp(s) { return St.penaltyFor(s.punishXp * 2); }
  /** Lo que cuesta un castigo normal con la dificultad de hoy (2.21.0). */
  function punishXpOf(s) { return St.penaltyFor(s.punishXp); }

  function syncMajorPunish(s, dia) {
    const d = St.dayStats(today);
    const hpCero = s.punishMajor && d.avoidTotal > 0 && d.slips >= d.avoidTotal && d.slips > dia.base;
    const mayores = dia.list.filter(function (m) { return m.major && m.status !== 'cancelled'; });

    if (hpCero && !mayores.length) {
      const items = s.punishList.slice();
      const mins = Math.max(30, s.punishMins * 2);
      const ahora = Date.now();
      const m = S.addPunish(today, {
        id: U.uid('p'), at: ahora, task: items.join(' + '), reps: 0, major: true,
        deadline: ahora + mins * 60000, status: 'active', xp: 0
      });
      if (!m) return;
      S.addLog({ k: 'punish', xp: 0, n: 'HP agotado · castigo mayor en ' + mins + ' min: ' + items.join(', ') });
      UI.showPunishMajor(m, majorXp(s), items);
      if (s.effects) UI.buzz([400, 120, 400, 120, 700]);
    } else if (!hpCero) {
      mayores.forEach(function (m) {
        if (m.status !== 'active') return;
        S.setPunishStatus(today, m.id, 'cancelled');
        UI.toast('Castigo mayor cancelado: el HP ya no está a cero.', { icon: '↩' });
      });
    }
  }

  /** Caduca lo que haya pasado de hora y pinta la barra; el tic, solo si hay. */
  function paintPunish() {
    const ahora = Date.now();
    S.getActivePunish().forEach(function (x) {
      if (x.m.deadline > ahora) return;
      // Puede bajar de nivel, pero no de 0 EXP. El mayor cuesta el doble (2.13.0).
      const coste = x.m.major ? majorXp(S.getSettings()) : punishXpOf(S.getSettings());
      const n = Math.min(coste, S.getGame().points);
      S.setPunishStatus(x.dateKey, x.m.id, 'failed', n);
      expiredNow[x.dateKey] = true;       // su estatua ya sale ahora (2.15.0)
      if (n) grantXp(-n, { k: 'penalty', d: x.dateKey, n: 'Castigo no cumplido: ' + UI.punishLabel(x.m) });
      else S.addLog({ k: 'penalty', xp: 0, d: x.dateKey, n: 'Castigo no cumplido: ' + UI.punishLabel(x.m) });
      UI.showPunishResult(x.m, false, n);
    });
    const activas = S.getActivePunish();
    UI.renderPunishBar(activas, ahora);
    if (activas.length && punishTimer === null) punishTimer = setInterval(paintPunish, 1000);
    if (!activas.length && punishTimer !== null) { clearInterval(punishTimer); punishTimer = null; }
  }

  /** «Cumplida»: la que antes caduca, tras confirmarlo. */
  function completePunish() {
    const x = S.getActivePunish()[0];
    if (!x) return;
    UI.sysConfirm({ title: 'Verificación del Sistema', yes: 'Sí, cumplido', danger: false,
      text: '¿Has hecho ' + UI.punishLabel(x.m) + '? El Sistema confía en ti.' }, function () {
      const y = S.getActivePunish().filter(function (z) { return z.m.id === x.m.id; })[0];
      if (!y) return;                     // caducó mientras confirmabas
      S.setPunishStatus(y.dateKey, y.m.id, 'done', 0);
      S.addLog({ k: 'punish', xp: 0, d: y.dateKey, n: 'Castigo cumplido: ' + UI.punishLabel(y.m) });
      UI.showPunishResult(y.m, true, 0);
      paintPunish();
    });
  }

  // Cuántos días hacia atrás se revisan como mucho: si la app pasa meses
  // sin abrirse, no hace falta recorrer años enteros.
  const BLANK_SCAN_DAYS = 400;

  function syncBlankDays() {
    let devuelto = 0;
    let restado = 0;
    const nuevos = [];

    // Primero las devoluciones: un día penalizado que ya tiene algo apuntado.
    // Se devuelven aunque la penalización esté apagada: es EXP tuya.
    const libro = S.getPenalties();
    Object.keys(libro).forEach(function (k) {
      if (St.isBlankDay(k)) return;
      const n = libro[k];
      S.clearPenalty(k);
      if (n) {
        grantXp(n, { k: 'refund', d: k, n: 'Penalización anulada: día ' + U.formatShort(U.fromKey(k)) + ' rellenado' });
        devuelto += n;
      }
    });

    if (S.getSettings().blankPenalty) {
      const limite = U.addDaysKey(today, -BLANK_SCAN_DAYS);
      const desde = S.getGame().penaltyFrom > limite ? S.getGame().penaltyFrom : limite;

      // Hoy no: hasta medianoche todavía estás a tiempo.
      for (let k = desde; k < today; k = U.addDaysKey(k, 1)) {
        if (k in S.getPenalties() || !St.isBlankDay(k)) continue;

        // Nunca por debajo del inicio del nivel en que estás.
        const pts = S.getGame().points;
        const suelo = St.xpForLevel(St.levelFromXp(pts));
        const n = Math.max(0, Math.min(St.penaltyFor(St.XP.blankDay), pts - suelo));

        S.setPenalty(k, n);
        const quePaso = 'Penalización: día ' + U.formatShort(U.fromKey(k)) + ' en blanco';
        if (n) grantXp(-n, { k: 'penalty', d: k, n: quePaso });
        else S.addLog({ k: 'penalty', xp: 0, d: k, n: quePaso + ' (sin EXP que quitar en este nivel)' });
        restado += n;
        nuevos.push(k);
      }
    }

    // Con efectos, ventanas del Sistema (2.9.4): roja al penalizar y otra al
    // anularla. Sin efectos, los avisos de siempre.
    // Para rellenarlo hay que poder tocarlo: se abre ya desbloqueado.
    const irAlDia = function () { goToDate(nuevos[nuevos.length - 1], true); UI.setView('today'); };
    if (UI.motionOk()) {
      if (nuevos.length) UI.showPenalty(restado, nuevos, irAlDia);
      if (devuelto) UI.showRefund(devuelto);
      return;
    }

    if (nuevos.length) {
      const ayer = U.addDaysKey(today, -1);
      const cuando = nuevos.length === 1
        ? (nuevos[0] === ayer ? 'Ayer quedó' : 'El ' + U.formatShort(U.fromKey(nuevos[0])) + ' quedó') + ' en blanco'
        : nuevos.length + ' días en blanco';
      UI.toast(cuando + (restado ? ': −' + restado + ' EXP.' : ' (sin EXP que quitar en este nivel).') +
               (nuevos.length === 1 ? ' Si lo rellenas' : ' Si los rellenas') + ', se devuelven.', {
        icon: '⬜',
        duration: 9000,
        action: { label: 'Ir al día', onClick: irAlDia }
      });
    }
    if (devuelto) {
      UI.toast('Día rellenado: +' + devuelto + ' EXP devueltos.', { type: 'success', icon: '↩' });
    }
  }

  /* ── Estados alterados (2.15.0) ───────────────────────────
     Se fijan una vez al día, al abrir la app o al pasar la medianoche, con lo
     que pasó ayer. Con el interruptor apagado se fija el día sin estados. Un
     día que no se abrió la app no tiene estados. ───────────────────────── */
  function lockBuffs() {
    if (S.getDayBuff(today)) return;
    const b = S.getSettings().buffsOn ? St.computeBuffs(today) : { ids: [], pct: 0 };
    // La dificultad de hoy se fija aquí (2.21.0): cambiarla vale desde mañana.
    S.setDayBuff(today, b.ids, b.pct, S.getSettings().difficulty);
    if (b.ids.length) {
      S.addLog({ k: 'buff', xp: 0, d: today, n: 'Estados de hoy: ' + St.buffsOf(today).map(function (x) {
        return x.name + ' (' + (x.pct > 0 ? '+' : '−') + Math.abs(x.pct) + ' %)';
      }).join(', ') });
    }
  }

  /* ── Racha en peligro (2.15.0) ────────────────────────────
     Desde las 20:00, si la racha ◈ sigue viva pero hoy aún no llegas al
     listón, una ventana ámbar lo avisa. Una vez al día (se apunta en tus
     datos, así no se repite en otra ventana), al abrir, al volver a la app o
     con ella abierta (se mira cada minuto). ─────────────────────────────── */
  const WARN_HOUR = 20;
  function checkStreakWarn() {
    const s = S.getSettings();
    if (!s.streakWarn || document.hidden || new Date().getHours() < WARN_HOUR) return;
    if (S.getGame().warnSeen === today) return;
    const dias = St.dayStreak(today);
    if (!dias || St.streakValue(today) !== 'miss') return;
    const faltan = St.streakGoalFor(today) - St.dayStats(today).done;
    if (faltan <= 0) return;
    S.setWarnSeen(today);
    UI.showStreakWarn(dias, faltan);
  }

  /* La estatua al arrancar (2.15.0): el primer arranque del día, si ayer
     caducó un castigo, la estatua y lo que costó. Si caducó justo ahora, al
     abrir, ya la enseñó paintPunish(): no se repite. */
  const expiredNow = {};
  function maybeYesterdayStatue() {
    const ayer = U.addDaysKey(today, -1);
    if (expiredNow[ayer]) return;
    const dia = S.getPunishDay(ayer);
    const fallados = dia ? dia.list.filter(function (m) { return m.status === 'failed'; }) : [];
    if (!fallados.length) return;
    UI.showPunishYesterday(fallados);
  }

  /* ── Misiones diarias (2.9.4) ─────────────────────────────
     La primera vez que se abre la app cada día, la ventana del Sistema con
     lo que queda por hacer hoy. Una vez por día y dispositivo (se apunta
     aparte, no en tus datos), solo con efectos y si queda algo. ────────── */

  const DAILY_KEY = 'habitTracker.dailySeen';

  function maybeDailyMissions() {
    if (!UI.motionOk() || document.hidden) return;
    let visto = null;
    try { visto = localStorage.getItem(DAILY_KEY); } catch (e) { return; }
    if (visto === today) return;
    try { localStorage.setItem(DAILY_KEY, today); } catch (e) { /* da igual */ }
    // Primero cómo fue ayer (2.10.4) y después lo de hoy: las ventanas del
    // Sistema se ponen en cola y salen una detrás de otra.
    maybeYesterdayStatue();               // la estatua si ayer caducó un castigo (2.15.0)
    UI.showDayResult(U.addDaysKey(today, -1), today);
    UI.showDailyMissions(today);
  }

  /* ── Días pasados cerrados (2.10.0) ───────────────────────
     En Hoy, un día anterior se abre para mirarlo, no para cambiarlo, como
     una semana ya planificada. Se puede desbloquear para corregir algo, y
     vuelve a cerrarse en cuanto cambias de día. Las ventanas que piden
     rellenar un día (la penalización) lo abren ya desbloqueado. ───────── */

  let unlockedDay = null;

  /* Ayer sigue abierto todo hoy (2.10.2): mucha gente apunta por la mañana
     lo de anoche. Se cierra solo a medianoche, al pasar a anteayer. */
  function isGraceDay() {
    return currentDate === U.addDaysKey(today, -1);
  }

  function isDayLocked() {
    return currentDate < today && !isGraceDay() && unlockedDay !== currentDate;
  }

  function applyDayLock() {
    UI.setDayLock(currentDate >= today ? 'none'
                : isGraceDay() ? 'grace'
                : isDayLocked() ? 'locked' : 'open');
  }

  /** Si el día está cerrado, lo dice y devuelve true: quien llama no sigue. */
  function blockedByLock() {
    if (!isDayLocked()) return false;
    UI.toast('Día cerrado: solo lectura.', {
      icon: '🔒',
      action: { label: 'Desbloquear', onClick: unlockDay }
    });
    return true;
  }

  function unlockDay() {
    if (currentDate >= today || isGraceDay()) return;
    unlockedDay = currentDate;
    dirty.all = true;
    scheduleFlush();
  }

  function lockDay() {
    unlockedDay = null;
    dirty.all = true;
    scheduleFlush();
  }

  /* ── Navegación entre días ────────────────────────────────── */

  function goToDate(key, unlock) {
    if (key > today) return;      // no se registra en el futuro
    currentDate = key;
    // Cambiar de día vuelve a cerrar el que se hubiera abierto.
    unlockedDay = unlock === true && key < today ? key : null;
    UI.toggleDayPicker(false);
    dirty.all = true;
    scheduleFlush();
  }

  function stepDay(delta) {
    goToDate(U.addDaysKey(currentDate, delta));
  }

  /* ── Selector de día ──────────────────────────────────────── */

  let pickerMonth = U.startOfMonth(new Date());

  function openPickerAt(dateKey) {
    pickerMonth = U.startOfMonth(U.fromKey(dateKey));
    UI.renderDayPicker(pickerMonth, currentDate, today);
  }

  function stepPickerMonth(delta) {
    pickerMonth = new Date(pickerMonth.getFullYear(), pickerMonth.getMonth() + delta, 1);
    UI.renderDayPicker(pickerMonth, currentDate, today);
  }

  /* ── Acciones sobre las tarjetas ──────────────────────────── */

  function onHabitListClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const card = btn.closest('.habit-card');
    if (!card) return;

    const habit = S.getHabit(card.dataset.id);
    if (!habit) return;

    const action = btn.dataset.action;

    if (action === 'detail') { openHabit(habit.id); return; }
    if (blockedByLock()) return;
    if (action === 'timer') { onTimerButton(habit); return; }

    // Una franja de un hábito a evitar apunta un fallo, no un logro: va por
    // el mismo camino que el ✗, fuera de withScoring.
    if (action === 'slot' && St.isAvoid(habit)) {
      S.toggleSlot(habit.id, currentDate, btn.dataset.slot);
      syncProgressState();
      return;
    }

    // Con ratón o dedo, el paso ya lo ha dado onStepperPointerDown. Aquí solo
    // debe entrar el teclado, que activa el botón con un click de detail 0.
    if (action === 'plus' || action === 'minus') {
      if (e.detail !== 0) return;
      applyStep(btn);
      return;
    }

    withScoring(habit, currentDate, function () {
      if (action === 'check') S.toggleCheck(habit.id, currentDate);
      else if (action === 'slot') S.toggleSlot(habit.id, currentDate, btn.dataset.slot);
    });
  }

  /* ── Pulsación mantenida en + y − ─────────────────────────
     Un toque suma un paso. Mantener pulsado repite, con un margen previo
     para no disparar la repetición en un toque normal.
     Se usan eventos de puntero, que cubren ratón y táctil por un solo
     camino; el teclado sigue llegando por 'click', que no genera
     pointerdown. ──────────────────────────────────────────── */

  const HOLD_DELAY = 500;   // margen antes de empezar a repetir
  const HOLD_RATE = 100;    // un paso cada 100 ms mientras se aguanta

  let holdTimer = null;
  let holdInterval = null;
  let holdButton = null;

  /** Corta la repetición y deja los temporizadores a cero. */
  function stopHold() {
    if (holdTimer !== null) { clearTimeout(holdTimer); holdTimer = null; }
    if (holdInterval !== null) { clearInterval(holdInterval); holdInterval = null; }
    if (holdButton) {
      holdButton.classList.remove('is-holding', 'is-repeating');
      holdButton = null;
    }
  }

  /**
   * Aplica un paso del stepper. Devuelve false cuando ya no tiene sentido
   * seguir: el hábito ha desaparecido o restar ya no baja de 0.
   */
  function applyStep(btn) {
    const card = btn.closest('.habit-card');
    const habit = card && S.getHabit(card.dataset.id);
    if (!habit) return false;

    const suma = btn.dataset.action === 'plus';
    const actual = Number(S.getLog(habit.id, currentDate)) || 0;
    if (!suma && !actual) return false;          // restar de 0 no hace nada

    // En un hábito a evitar, "+" apunta un fallo. No pasa por withScoring:
    // su XP va por hitos de racha, y restarle 10 por caer se comería XP que
    // nunca se le dio.
    if (St.isAvoid(habit)) {
      const antes = St.currentStreak(habit, today);
      S.addQuantity(habit.id, currentDate, suma ? 1 : -1);

      if (suma && antes > 1 && !St.failsOf(actual)) {
        UI.toast('Anotado. Llevabas ' + antes + ' días sin caer: eso no se borra.',
                 { icon: '💧' });
      }
      syncProgressState();
      return true;
    }

    if (habit.type !== 'quantity') return false;

    withScoring(habit, currentDate, function () {
      S.addQuantity(habit.id, currentDate, suma ? habit.target.step : -habit.target.step);
    });
    return true;
  }

  function onStepperPointerDown(e) {
    if (e.button) return;                       // solo el botón principal

    const btn = e.target.closest('[data-action="plus"], [data-action="minus"]');
    if (!btn) return;

    stopHold();
    // El aviso lo da el clic que llega después (onHabitListClick).
    if (isDayLocked()) return;

    // El paso inmediato: mantener pulsado es un atajo, no un requisito.
    if (!applyStep(btn)) return;

    holdButton = btn;
    btn.classList.add('is-holding');

    // Capturar el puntero evita que un dedo que se mueve un milímetro
    // corte la repetición.
    if (btn.setPointerCapture) {
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* da igual */ }
    }

    holdTimer = setTimeout(function () {
      holdTimer = null;
      btn.classList.add('is-repeating');

      holdInterval = setInterval(function () {
        // Si la tarjeta se ha repintado entera, este nodo ya no existe.
        if (!btn.isConnected || !applyStep(btn)) stopHold();
      }, HOLD_RATE);
    }, HOLD_DELAY);
  }

  /** Valor escrito a mano: sustituye el total del día, no lo suma. */
  function applyAmount(input) {
    if (isDayLocked()) return;            // campo de solo lectura: no debería llegar
    const card = input.closest('.habit-card');
    const habit = card && S.getHabit(card.dataset.id);
    if (!habit) return;

    const value = Number(input.value);
    if (input.value !== '' && (!isFinite(value) || value < 0)) {
      UI.toast('Escribe un número válido.', { type: 'error', icon: '⚠️' });
      input.value = Number(S.getLog(habit.id, currentDate)) || '';
      return;
    }

    // Un hábito a evitar con máximo no pasa por withScoring: no paga EXP por
    // día, sino por hitos de racha. Si pasara, pasarse del límite le
    // restaría 25 de EXP que nunca se le dieron.
    if (St.isCapped(habit)) {
      const antes = St.isComplete(habit, S.getLog(habit.id, currentDate));
      const racha = St.currentStreak(habit, today);

      S.setLog(habit.id, currentDate, input.value === '' ? null : value);

      const despues = St.isComplete(habit, S.getLog(habit.id, currentDate));
      if (antes && !despues) {
        UI.toast('Te has pasado de ' + habit.target.amount + ' ' + habit.target.unit +
                 (racha > 1 ? '. Llevabas ' + racha + ' días sin pasarte: eso no se borra.' : '.'),
                 { icon: '💧' });
      }
      syncProgressState();
      return;
    }

    withScoring(habit, currentDate, function () {
      S.setLog(habit.id, currentDate, input.value === '' ? null : value);
    });
  }

  /* ── Ficha de un hábito ───────────────────────────────────── */

  function openHabit(id) {
    habitId = id;
    habitMonth = U.startOfMonth(U.fromKey(currentDate));
    UI.setView('habit');
    renderHabitIfOpen();
    window.scrollTo(0, 0);
    // Análisis del hábito (2.10.6): la primera vez que se abre hoy.
    const h = S.getHabit(id);
    if (h) UI.analyzeHabit(h, today);
  }

  function closeHabit() {
    habitId = null;
    UI.setView('today');
  }

  function toggleArchive() {
    const habit = S.getHabit(habitId);
    if (!habit) return;

    const wasArchived = habit.archived;
    S.setArchived(habit.id, !wasArchived);

    if (wasArchived) {
      UI.toast('"' + habit.name + '" vuelve a estar activo.', { type: 'success', icon: '↩' });
      renderHabitIfOpen();
    } else {
      UI.toast('"' + habit.name + '" archivado. Su histórico se conserva.', { icon: '🗄️' });
      closeHabit();
    }
  }

  /**
   * Pausa un hábito con el motivo elegido. No se pregunta a confirmar: es
   * reversible de un toque y sin pérdida, al revés que archivar o borrar.
   */
  function onPauseSubmit(e) {
    e.preventDefault();

    const data = UI.readPauseForm();
    const habit = S.getHabit(data.habitId);
    if (!habit) { UI.closePauseModal(); return; }

    const pausa = S.pauseHabit(habit.id, data.reason, data.note);
    UI.closePauseModal();

    if (!pausa) {
      UI.toast('Ese hábito ya estaba en pausa.', { type: 'error', icon: '⚠️' });
      return;
    }

    UI.toast('"' + habit.name + '" en pausa · ' + UI.pauseLabel(pausa) +
             '. Tu racha se queda como está.', { icon: '⏸' });
  }

  function resumeHabit(id) {
    const habit = S.getHabit(id);
    if (!habit) return;

    const pausa = S.pauseInfo(habit);
    if (!pausa) return;

    const dias = U.daysBetween(pausa.from, today);
    S.resumeHabit(id);

    UI.toast('"' + habit.name + '" vuelve' +
             (dias > 0 ? ' tras ' + dias + (dias === 1 ? ' día' : ' días') + ' en pausa' : '') + '.',
             { type: 'success', icon: '▶' });
  }

  /* ── Plan de la semana ────────────────────────────────────
     Se planifica cualquier día: la semana en curso desde hoy, o la que
     viene. Al confirmar, la semana se bloquea hasta el domingo. Planificar
     no da EXP: es una herramienta, no un hábito. ───────────────────── */

  // Vista a la que vuelve "Volver" de Plan: la que estaba abierta al entrar.
  let planBack = 'week';

  /** Abre Plan. Sin semana indicada, el domingo ofrece ya la que viene. */
  function showPlan(offset) {
    const abierta = Object.keys(UI.els.views).filter(function (k) {
      return !UI.els.views[k].hidden;
    })[0];
    if (abierta && abierta !== 'plan') planBack = abierta;

    const o = offset === undefined ? (U.fromKey(today).getDay() === 0 ? 1 : 0) : offset;
    UI.setPlanOffset(o);
    UI.resetPlanDraft();
    UI.setView('plan');
    UI.renderPlanView();
    window.scrollTo(0, 0);
  }

  function renderPlanIfOpen() {
    if (UI.els.views.plan.hidden) return;
    UI.renderPlanView();
  }

  /**
   * Cambiar qué toca hoy —un plan, una ausencia que empieza hoy— puede
   * dejar el día perfecto o quitarle el bonus. Se mide entero antes y
   * después y se paga la diferencia, igual que en withScoring(). Los días
   * pasados no cambian y los futuros aún no tienen bonus.
   */
  function withTodayBonus(mutate) {
    const antes = St.dayBonus(today);
    const result = mutate();
    const delta = St.dayBonus(today) - antes;
    if (delta) {
      grantXp(delta, { k: 'plan',
        n: delta > 0 ? 'Bono de hoy (cambio de plan o ausencia)' : 'Bono de hoy retirado (cambio de plan o ausencia)' });
    }
    syncProgressState();
    return result;
  }

  /** El único desbloqueo de una semana confirmada (2.7.0). */
  function unlockPlan() {
    const wk = UI.readPlan().weekKey;
    if (S.wasWeekUnlocked(wk)) return;
    UI.sysConfirm({ title: 'Desbloquear semana', yes: 'Desbloquear', danger: false,
      text: 'Solo puedes desbloquear esta semana una vez. Los días que ya han pasado se quedan como ' +
            'estaban. Al volver a confirmar, quedará bloqueada hasta el domingo.' }, function () {
      if (!S.unlockWeekPlan(wk)) {
        UI.toast('Esta semana no se puede desbloquear.', { type: 'error', icon: '⚠️' });
        return;
      }
      UI.resetPlanDraft();
      UI.renderPlanView();
      UI.toast('Semana desbloqueada. Cambia lo que necesites y vuelve a confirmar.', { icon: '🔓' });
    });
  }

  function acceptMissions() {
    const data = UI.readMissions();
    if (!data.list.length) {
      UI.toast('Elige al menos una misión, o pulsa "Sugerir".', { type: 'error', icon: '🎯' });
      return;
    }
    UI.sysConfirm({ title: 'Aceptar misiones', yes: 'Aceptar', danger: false,
      text: 'Una vez aceptadas, las misiones no se cambian hasta el domingo.' }, function () {
      const ok = S.acceptMissions(data.weekKey, data.list);
      if (!ok) {
        UI.toast('Esa semana ya tiene misiones.', { type: 'error', icon: '⚠️' });
        return;
      }
      UI.renderPlanView();
      UI.toast(ok.length === 1 ? 'Misión aceptada.' : ok.length + ' misiones aceptadas. ¡A por ellas!',
               { type: 'success', icon: '🎯' });
    });
  }

  function confirmPlan() {
    const data = UI.readPlan();
    const snapshot = withTodayBonus(function () {
      return S.confirmWeekPlan(data.weekKey, data.draft);
    });
    if (!snapshot) {
      UI.toast('Esa semana ya está planificada.', { type: 'error', icon: '⚠️' });
      return;
    }

    UI.resetPlanDraft();
    // Planificada la semana en curso, el resumen de la pasada ya cumplió.
    if (data.weekKey === S.planWeeks()[0]) {
      S.dismissWeekSummary(data.weekKey);
      UI.els.weekRecap.hidden = true;
    }

    UI.toast('Semana planificada y bloqueada hasta el domingo.', {
      icon: '🔒',
      action: {
        label: 'Deshacer',
        onClick: function () {
          withTodayBonus(function () { return S.undoWeekPlan(snapshot); });
          UI.toast('Plan deshecho: la semana vuelve a estar abierta.', { icon: '↩' });
        }
      }
    });
  }

  /* ── Ausencias programadas ────────────────────────────────── */

  const ABSENCE_ERRORS = {
    fechas: 'Elige las dos fechas.',
    pasado: 'Una ausencia no puede empezar antes de hoy.',
    orden: 'La fecha final va antes que la inicial.',
    larga: 'Como mucho 180 días. Para algo más largo, pausa o archiva el hábito.',
    vacia: 'Marca al menos un hábito (los que ya están en pausa no cuentan).'
  };

  function onAbsenceSubmit(e) {
    e.preventDefault();

    const data = UI.readAbsenceForm();
    const res = withTodayBonus(function () { return S.addAbsence(data); });
    if (res.error) {
      UI.toast(ABSENCE_ERRORS[res.error] || 'No se pudo programar.', { type: 'error', icon: '⚠️' });
      return;
    }

    UI.closeAbsenceModal();
    UI.toast('Ausencia programada: ' + res.count + (res.count === 1 ? ' hábito' : ' hábitos') +
             ' en pausa del ' + U.formatShort(U.fromKey(data.from)) + ' al ' +
             U.formatShort(U.fromKey(data.to)) + '.', { type: 'success', icon: '✈️' });
  }

  function cancelAbsence(id) {
    const a = S.getAbsences().filter(function (x) { return x.id === id; })[0];
    if (!a) return;

    const enCurso = a.from <= today;
    UI.sysConfirm({
      title: enCurso ? 'Terminar ausencia' : 'Cancelar ausencia',
      yes: enCurso ? 'Terminar hoy' : 'Cancelar ausencia',
      danger: false,
      text: enCurso
        ? 'Desde hoy tus hábitos vuelven a contar; los días ya pasados siguen sin contar.'
        : 'Esos días volverán a contar con normalidad.'
    }, function () {
      withTodayBonus(function () { return S.cancelAbsence(id); });
      UI.toast(enCurso ? 'Ausencia terminada: desde hoy todo vuelve a contar.' : 'Ausencia cancelada.',
               { icon: '↩' });
    });
  }

  /* ── Anotar un día ────────────────────────────────────────
     El motivo es gratis; salvar el día del todo sigue costando
     comodín. El almacén cobra o devuelve, aquí solo se cuenta. ──── */

  function onDaySubmit(e) {
    e.preventDefault();

    const data = UI.readDayForm();
    if (!data.dateKey) { UI.closeDayModal(); return; }

    if (!data.reason && !data.skip) {
      UI.toast('Elige un motivo, o marca que el día no cuente.', { type: 'error', icon: '⚠️' });
      return;
    }

    const antes = S.getDayMark(data.dateKey);
    const eraSkip = !!(antes && antes.skip);
    const mark = S.setDayMark(data.dateKey, data.reason, data.note, data.skip);
    UI.closeDayModal();
    syncProgressState();

    if (!mark) return;

    // Si se pidió salvar el día y no había comodín, hay que decirlo: el
    // motivo se ha guardado igual, pero el día sigue contando.
    if (data.skip && !mark.skip) {
      UI.toast('Motivo guardado. Sin comodines, así que el día sigue contando.',
               { type: 'error', icon: '⚠️' });
      return;
    }

    if (mark.skip && !eraSkip) {
      UI.toast('Día salvado: no romperá tus rachas.', { type: 'success', icon: '🧊' });
      return;
    }
    if (!mark.skip && eraSkip) {
      UI.toast('Recuperas el comodín. El día vuelve a contar.');
      return;
    }
    UI.toast('Anotado: ' + UI.dayMarkLabel(mark) + '.', { icon: '✎' });
  }

  function clearDayMark() {
    const key = UI.els.dayForm.dataset.day;
    if (!key) return;

    const era = S.getDayMark(key);
    S.clearDayMark(key);
    UI.closeDayModal();
    syncProgressState();
    UI.toast(era && era.skip ? 'Quitado. Recuperas el comodín.' : 'Nota del día quitada.');
  }

  /**
   * Si ayer quedó a medias y no dijiste por qué, se ofrece una vez al
   * arrancar. Una vez: insistir con esto sería exactamente la clase de
   * recordatorio que quitamos en la 1.6.8.
   */
  function checkYesterdayMark() {
    const ayer = U.addDaysKey(today, -1);
    if (S.getDayMark(ayer)) return;
    // Quedó en blanco y ya lo ha dicho el aviso de la penalización.
    if (ayer in S.getPenalties()) return;

    const day = St.dayStats(ayer);
    if (!day.total || day.done >= St.streakGoalFor(ayer, day.total)) return;

    UI.toast('Ayer quedó a medias. ¿Qué pasó?', {
      icon: '✎',
      action: { label: 'Anotar', onClick: function () { UI.openDayModal(ayer); } }
    });
  }

  /* ── Modal de hábito ──────────────────────────────────────── */

  function onFormSubmit(e) {
    e.preventDefault();
    const data = UI.readForm();
    if (!data) return;

    const editingId = UI.els.habitForm.dataset.editing;

    if (editingId) {
      const previous = S.getHabit(editingId);
      // Mismo criterio que el almacén para borrar el histórico: cambia el
      // tipo, o un hábito a evitar pasa de contar fallos a tener un máximo.
      const modo = function (h) { return h.type === 'avoid' && h.target ? 'avoid-cap' : h.type; };
      const reinicia = previous && modo(previous) !== modo(data);

      S.updateHabit(editingId, data);

      // La dificultad va aparte: vale desde mañana, no desde hoy.
      const actualizado = S.getHabit(editingId);
      const manana = U.addDaysKey(today, 1);
      const cambiaXp = data.xpValue && actualizado && !St.isAvoid(actualizado) &&
                       St.habitXp(actualizado, manana) !== data.xpValue;
      if (cambiaXp) S.setHabitXp(editingId, data.xpValue);

      UI.toast(
        reinicia
          ? 'Hábito actualizado. Su histórico se ha reiniciado porque ahora se mide distinto.'
          : cambiaXp
            ? 'Hábito actualizado. Desde mañana da ' + data.xpValue + ' EXP (' + St.tierName(data.xpValue) + ').'
            : 'Hábito actualizado.',
        { type: 'success', icon: '✓' }
      );
    } else {
      // Un hábito nuevo no tiene días pasados que devolver: su dificultad
      // vale desde hoy mismo.
      if (data.xpValue) data.xp = [{ from: today, xp: data.xpValue }];
      const nuevo = S.addHabit(data);
      // «Nueva misión registrada» (2.12.0), o el aviso de siempre si está apagada.
      if (nuevo && S.getSettings().newHabitWin) UI.showNewHabit(nuevo);
      else UI.toast('Hábito creado.', { type: 'success', icon: '✓' });
    }

    UI.closeModal();
    syncProgressState();
  }

  /** Borrado con red: pide confirmación y deja 7 segundos para deshacerlo. */
  function confirmDelete(id) {
    const habit = S.getHabit(id);
    if (!habit) return;

    UI.sysConfirm({ title: 'Eliminar hábito', yes: 'Eliminar',
      text: 'Se eliminará «' + habit.name + '» y todo su histórico. Tendrás 7 segundos para deshacerlo.' }, function () {
      const snapshot = S.deleteHabit(id);
      UI.closeModal();
      if (habitId === id) closeHabit();

      UI.toast('"' + habit.name + '" eliminado.', {
        icon: '🗑️',
        action: {
          label: 'Deshacer',
          onClick: function () {
            if (S.restoreHabit(snapshot)) {
              UI.toast('Hábito restaurado con su histórico.', { type: 'success', icon: '↩' });
            }
          }
        }
      });
    });
  }

  /** Atrapa el foco dentro del modal mientras está abierto. */
  function onModalKeydown(e) {
    if (e.key === 'Escape') { UI.closeModal(); return; }
    if (e.key !== 'Tab') return;

    const focusables = U.$$(
      'button:not([hidden]):not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])',
      UI.els.habitModal
    ).filter(function (n) { return n.offsetParent !== null; });

    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ── Recordatorios: retirados en la 1.6.8 ─────────────────
     Una página web solo puede avisar mientras está abierta, así que el
     recordatorio de las 8:00 no llegaba nunca si la app estaba cerrada —
     que es justo cuando haría falta. Era una promesa que no se podía
     cumplir, y se ha quitado entera: interruptor, hora por hábito y los
     timers que lo programaban.

     Los campos `settings.notificationsEnabled` y `habit.reminder` siguen
     saneándose en el almacén, vacíos y sin uso: quitarlos obligaría a una
     migración y no gana nada. Si algún día hay un service worker que pueda
     avisar de verdad, el hueco está. ───────────────────────────────── */

  /* ── Exportación e importación ────────────────────────────── */

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportJson() {
    download('habitos-' + today + '.json',
             JSON.stringify(S.getState(), null, 2),
             'application/json');
    S.markExported();
    UI.renderSettings();
    UI.toast('Copia descargada: habitos-' + today + '.json, en tu carpeta de descargas.',
             { type: 'success', icon: '↓' });
  }

  /**
   * Guardar copia (2.6.0): abre el menú de compartir del sistema para
   * mandarla a Drive, WhatsApp, el correo… Donde no se puede compartir
   * un archivo (casi todo el escritorio), se descarga como siempre.
   *
   * Chrome solo deja compartir ciertos tipos de archivo, y .json no está
   * entre ellos: si no lo acepta, va como .txt con el mismo contenido.
   * Importar acepta los dos.
   *
   * La copia solo cuenta como hecha si llegas a compartirla: cancelar el
   * menú no apaga el aviso.
   *
   * 2.6.1: se comparte SOLO el archivo. Con un texto al lado, varias apps de
   * Android (Drive, entre otras) se quedaban con el texto y tiraban el
   * archivo: el menú salía, pero la copia no llegaba. Y solo en pantallas
   * táctiles: en Windows el menú de compartir no tiene "guardar", así que
   * en el ordenador se descarga, que es lo que se espera ahí.
   */
  /*
   * 2.8.1: siempre como .txt. Antes se probaba primero .json, y Chrome para
   * Android dice que sí en canShare() pero luego lo rechaza al compartir con
   * NotAllowedError: su lista de tipos permitidos solo se mira en ese
   * momento, y .json no está en ella (.txt sí, en todas partes).
   */
  function shareBackup(reintento) {
    const tactil = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const puede = tactil && navigator.share && navigator.canShare && typeof File === 'function';
    if (!puede) { exportJson(); return; }

    // Sin un toque reciente el navegador no abre el menú. Pasa si se llama
    // desde fuera de un clic, o si el anterior intento ya gastó ese toque:
    // se pide uno nuevo en vez de fallar.
    if (navigator.userActivation && !navigator.userActivation.isActive) {
      if (reintento === true) exportJson(); else askShareAgain();
      return;
    }

    const json = JSON.stringify(S.getState());
    const file = new File([json], 'habitos-' + today + '.txt', { type: 'text/plain' });

    let vale = false;
    try { vale = navigator.canShare({ files: [file] }); } catch (e) { vale = false; }
    if (!vale) { exportJson(); return; }

    navigator.share({ files: [file] })
      .then(function () {
        S.markExported();
        UI.renderSettings();
        UI.toast('Copia enviada: ' + file.name + '.', { type: 'success', icon: '💾' });
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;     // cerraste el menú: no pasa nada
        console.warn('No se pudo compartir la copia:', err);
        // Un NotAllowedError a la primera suele ser el toque caducado: se
        // ofrece otro intento. A la segunda, se descarga diciendo por qué.
        if (err && err.name === 'NotAllowedError' && reintento !== true) {
          askShareAgain();
          return;
        }
        UI.toast('No se pudo abrir el menú de compartir (' + ((err && err.name) || 'error') +
                 '). Se descarga en su lugar.', { type: 'error', icon: '⚠️', duration: 9000 });
        exportJson();
      });
  }

  function askShareAgain() {
    UI.toast('El móvil pide tocar otra vez para abrir el menú de compartir.', {
      icon: '💾',
      duration: 9000,
      action: { label: 'Compartir', onClick: function () { shareBackup(true); } }
    });
  }

  /**
   * Aviso de copia. Los datos viven solo en este navegador: si nunca exportas
   * y se borran, no hay de dónde recuperarlos. Se avisa una vez al arrancar.
   */
  function checkBackupReminder() {
    const dias = S.getSettings().backupDays;
    if (!dias) return;

    const last = S.getGame().lastExport;
    if (last && U.daysBetween(last, today) < dias) return;

    UI.toast(last
      ? 'Llevas ' + U.daysBetween(last, today) + ' días sin guardar una copia.'
      : 'Aún no has guardado ninguna copia de tus datos.', {
      icon: '💾',
      action: { label: 'Guardar copia', onClick: shareBackup }
    });
  }

  /** Reinicia la progresión dejando los hábitos y su histórico intactos. */
  function resetProgressOnly() {
    UI.sysConfirm({ title: 'Reiniciar progresión', yes: 'Reiniciar',
      text: 'Se pondrán a cero la EXP, el nivel, el rango y los logros. Tus hábitos y todo su ' +
            'histórico se conservan.' }, function () {
      S.resetProgress();
      S.addLog({ k: 'reset', xp: 0, n: 'Progresión reiniciada: EXP, nivel y logros a cero' });
      UI.syncAccent(true);
      UI.toast('Progresión reiniciada. Tus hábitos siguen intactos.', { type: 'success', icon: '↺' });
    });
  }

  function csvCell(value) {
    const s = String(value === null || value === undefined ? '' : value);
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv() {
    const rows = [];

    S.getHabits(true).forEach(function (habit) {
      const logs = S.getHabitLogs(habit.id);

      Object.keys(logs).sort().forEach(function (dateKey) {
        const value = logs[dateKey];
        let shown;
        let goal;

        if (habit.type === 'check') {
          shown = 'sí';
          goal = '';
        } else if (habit.type === 'quantity') {
          shown = value + ' ' + habit.target.unit;
          goal = habit.target.amount + ' ' + habit.target.unit;
        } else if (St.isCapped(habit)) {
          shown = value + ' ' + habit.target.unit;
          goal = 'máximo ' + habit.target.amount + ' ' + habit.target.unit;
        } else if (habit.type === 'avoid' && !habit.slots) {
          // Un hábito a evitar sin franjas guarda un número de fallos, no un
          // objeto: aquí se colaba en la rama de franjas y rompía la exportación.
          const fallos = St.failsOf(value);
          shown = fallos + (fallos === 1 ? ' fallo' : ' fallos');
          goal = 'máximo ' + St.limitOf(habit);
        } else {
          shown = Object.keys(value).map(function (s) { return St.SLOT_LABELS[s]; }).join(' + ');
          goal = (habit.slots || []).map(function (s) { return St.SLOT_LABELS[s]; }).join(' + ');
        }

        rows.push([
          dateKey, habit.name, habit.type, shown, goal,
          St.isComplete(habit, value) ? 'sí' : 'no'
        ]);
      });
    });

    // El peso va en el mismo archivo, como una fila más por día: así una
    // hoja de cálculo puede cruzarlo con los hábitos sin juntar dos ficheros.
    const pesos = S.getWeights();
    Object.keys(pesos).forEach(function (dateKey) {
      rows.push([dateKey, 'Peso', 'peso', pesos[dateKey] + ' kg', '', '']);
    });

    rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    rows.unshift(['fecha', 'habito', 'tipo', 'valor', 'meta', 'completado']);

    const csv = rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');

    // BOM + separador ';': así Excel en español abre el archivo con los
    // acentos correctos y cada campo en su columna.
    download('habitos-' + today + '.csv', '﻿' + csv, 'text/csv;charset=utf-8');
    UI.toast('Datos exportados en CSV.', { type: 'success', icon: '↓' });
  }

  function importJson() {
    const input = document.createElement('input');
    input.type = 'file';
    // .txt también: es como sale la copia compartida desde el móvil.
    input.accept = 'application/json,.json,text/plain,.txt';

    input.addEventListener('change', function () {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function () {
        let parsed;
        try {
          parsed = JSON.parse(reader.result);
        } catch (err) {
          UI.toast('El archivo no es un JSON válido.', { type: 'error', icon: '⚠️' });
          return;
        }

        if (!parsed || !Array.isArray(parsed.habits)) {
          UI.toast('El archivo no parece una copia de Hábitos.', { type: 'error', icon: '⚠️' });
          return;
        }

        UI.sysConfirm({ title: 'Importar copia', yes: 'Reemplazar',
          text: 'Esto reemplazará todos tus datos actuales por los de la copia.' }, function () {
          S.replaceState(parsed);
          UI.syncAccent(true);
          closeHabit();
          UI.toast('Datos importados.', { type: 'success', icon: '↑' });
        });
      };
      reader.onerror = function () {
        UI.toast('No se pudo leer el archivo.', { type: 'error', icon: '⚠️' });
      };
      reader.readAsText(file);
    });

    // Firefox exige que el input esté en el documento para abrir el diálogo.
    input.style.display = 'none';
    document.body.appendChild(input);
    input.click();
  }

  function resetAll() {
    UI.sysConfirm({ title: 'Borrar todo', yes: 'Borrar todo',
      text: 'Se borrarán todos tus hábitos y su histórico. Esta acción no se puede deshacer.' }, function () {
      S.reset();
      UI.syncAccent(true);
      currentDate = today;
      closeHabit();
      UI.toast('Todo restablecido.');
    });
  }

  /* ── Cambio de día ────────────────────────────────────────
     La app puede quedarse abierta toda la noche o el portátil
     suspenderse: se comprueba por temporizador y al volver a
     la pestaña. ──────────────────────────────────────────── */

  function refreshDate() {
    const key = U.todayKey();
    if (key === today) return;

    const wasOnToday = currentDate === today;
    today = key;
    if (wasOnToday) currentDate = key;   // si mirabas otro día, ahí te quedas

    weekAnchor = key;
    viewPeriod = U.startOfMonth(U.fromKey(key));
    S.ensureLogStart();          // el 1 de enero de 2027 empieza el registro
    ensurePunishDay();           // día nuevo de castigos (2.11.0)
    paintPunish();               // lo de ayer que haya caducado, antes de fijar los estados
    lockBuffs();                 // estados alterados del día nuevo (2.15.0)
    syncResurrect();             // ¿ayer se rompió una racha larga? (2.17.0)
    syncThreats();               // la amenaza cambia al cerrarse un día (2.18.0)
    syncShadows();
    syncRankTrial();             // la prueba de ascenso avanza o caduca (2.19.0)
    syncOaths();                 // un juramento se cumple o se rompe al cerrar el día
    dirty.all = true;
    dirty.economy = true;        // ayer acaba de cerrarse, y quizá una semana
    scheduleFlush();
    // Día nuevo con la app abierta (o al volver a ella): misiones del día.
    setTimeout(maybeDailyMissions, 400);
  }

  function scheduleMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    setTimeout(function () {
      refreshDate();
      scheduleMidnight();
    }, next - now);
  }

  /* ── Enlazado de eventos ──────────────────────────────────── */

  function showProgress() {
    UI.setView('progress');
    UI.renderProgress(currentDate);
  }

  function showWeek() {
    UI.setView('week');
    renderWeekIfOpen();
  }

  function showNotes() {
    saveOpenNote();                      // por si se salió a mitad de una nota libre vacía
    noteEditing = null;                  // se entra siempre leyendo, no a medio editar
    UI.setView('notes');
    renderNotesIfOpen();
  }

  function renderNotesIfOpen() {
    if (UI.els.views.notes.hidden) return;
    // Con una nota antigua abierta no se repinta la lista por su cuenta:
    // guardar dispara un repintado, y reconstruir la lista te quitaría el
    // cursor a mitad de frase. Peor aún, al pulsar ✓ el campo pierde el foco
    // y se guarda justo antes del clic; si el repintado llega en medio, el
    // botón ya no existe y el clic se pierde. Solo repinta toggleNoteEdit().
    if (noteEditing) return;
    UI.renderNotes(currentDate, noteQuery, noteEditing);
  }

  /**
   * Guarda lo que haya abierto en Notas, sea una nota de un día o una libre
   * ('free:<id>'). Una nota libre que se cierra vacía se descarta: crearla
   * y arrepentirse no debe dejar una tarjeta "Sin título" en la lista.
   */
  function saveOpenNote() {
    if (!noteEditing) return;

    if (noteEditing.indexOf('free:') !== 0) {
      const campo = UI.els.notesList.querySelector('.note-entry__input');
      if (campo) S.setNote(campo.dataset.note, campo.value);
      return;
    }

    const id = noteEditing.slice(5);
    const titulo = UI.els.freeNotesList.querySelector('.free-note__title-input');
    const texto = UI.els.freeNotesList.querySelector('.free-note__input');
    if (titulo && texto) S.updateFreeNote(id, { title: titulo.value, text: texto.value });

    const nota = S.getFreeNote(id);
    if (nota && !nota.title && !nota.text.trim()) S.deleteFreeNote(id);
  }

  /** Abre una nota para editarla, o la cierra si ya estaba abierta. */
  function toggleNoteEdit(key) {
    noteEditing = noteEditing === key ? null : key;
    UI.renderNotes(currentDate, noteQuery, noteEditing);

    if (!noteEditing) return;

    // En una nota libre sin título se empieza por el título; si ya lo
    // tiene, por el texto, que es lo que se viene a cambiar.
    let campo = UI.els.notesList.querySelector('.note-entry__input');
    if (noteEditing.indexOf('free:') === 0) {
      const t = UI.els.freeNotesList.querySelector('.free-note__title-input');
      campo = t && !t.value ? t : UI.els.freeNotesList.querySelector('.free-note__input');
    }
    if (campo) {
      campo.focus();
      const fin = campo.value.length;
      campo.setSelectionRange(fin, fin);   // el cursor al final, para seguir escribiendo
    }
  }

  function stepWeek(delta) {
    weekAnchor = U.addDaysKey(weekAnchor, delta * 7);
    renderWeekIfOpen();
  }

  function stepPeriod(delta) {
    viewPeriod = calScale === 'year'
      ? new Date(viewPeriod.getFullYear() + delta, 0, 1)
      : new Date(viewPeriod.getFullYear(), viewPeriod.getMonth() + delta, 1);
    renderWeekIfOpen();
  }

  /** Cualquier celda del calendario lleva a ese día en la vista Hoy. */
  function onCalendarClick(e) {
    const cell = e.target.closest('[data-date]');
    if (!cell || cell.disabled) return;
    goToDate(cell.dataset.date);
    UI.setView('today');
    window.scrollTo(0, 0);
  }

  function bind() {
    const els = UI.els;
    const byId = function (id) { return document.getElementById(id); };

    // Navegación de secciones
    els.navItems.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.view === 'progress') showProgress();
        else if (btn.dataset.view === 'week') showWeek();
        else if (btn.dataset.view === 'notes') showNotes();
        else UI.setView(btn.dataset.view);
      });
    });
    // La chapa abre primero la ventana de estado (2.10.3), y desde ella el Sistema.
    els.levelBadge.addEventListener('click', function () { UI.openStatus(today); });
    els.btnStatusShare.addEventListener('click', function () { UI.shareStatusCard(today); });
    els.btnStatusOpen.addEventListener('click', function () {
      UI.closeStatus();
      showProgress();
      window.scrollTo(0, 0);
    });
    els.statusWin.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) UI.closeStatus();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && UI.isStatusOpen()) UI.closeStatus();
    });
    els.setBootSplash.addEventListener('click', function () {
      S.setSettings({ bootSplash: !S.getSettings().bootSplash });
    });

    // La racha se explica sola al tocarla: un número suelto en la cabecera
    // invita a preguntar qué cuenta, y ahí no cabe la respuesta.
    els.streakChip.addEventListener('click', function () {
      UI.toast(UI.streakMessage(today), { icon: '◈' });
    });
    els.activityChip.addEventListener('click', function () {
      UI.toast(UI.streakMessage(today), { icon: '◈' });
    });

    // El aviso de nivel se quita al tocarlo o con Escape; no hay que esperar.
    // Un toque completa lo que se esté escribiendo; otro, la cierra (2.10.1).
    els.levelUp.addEventListener('click', UI.tapSysWindow);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !els.levelUp.hidden) UI.hideLevelUp();
    });

    // Semana
    byId('prevWeek').addEventListener('click', function () { stepWeek(-1); });
    byId('nextWeek').addEventListener('click', function () { stepWeek(1); });
    els.btnThisWeek.addEventListener('click', function () {
      weekAnchor = today;
      renderWeekIfOpen();
    });
    els.weekGrid.addEventListener('click', onCalendarClick);

    // Navegación de días
    els.prevDay.addEventListener('click', function () { stepDay(-1); });
    els.nextDay.addEventListener('click', function () { stepDay(1); });
    els.btnToday.addEventListener('click', function () { goToDate(today); });

    // Selector de día
    els.btnPickDay.addEventListener('click', function () {
      // Se abre siempre por el mes del día que estés mirando, no por donde
      // lo dejaste la última vez.
      if (UI.toggleDayPicker()) openPickerAt(currentDate);
    });
    byId('dpPrev').addEventListener('click', function () { stepPickerMonth(-1); });
    byId('dpNext').addEventListener('click', function () { stepPickerMonth(1); });
    els.dpToday.addEventListener('click', function () {
      UI.toggleDayPicker(false);
      goToDate(today);
    });
    els.dpGrid.addEventListener('click', function (e) {
      const cell = e.target.closest('[data-date]');
      if (!cell || cell.disabled) return;
      UI.toggleDayPicker(false);
      goToDate(cell.dataset.date);
      window.scrollTo(0, 0);
    });

    // Cerrarlo: con Escape o pulsando fuera. Un desplegable que solo se
    // cierra con su propio botón se queda enganchado.
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !UI.isDayPickerOpen()) return;
      UI.toggleDayPicker(false);
      els.btnPickDay.focus();
    });
    document.addEventListener('pointerdown', function (e) {
      if (!UI.isDayPickerOpen()) return;
      if (e.target.closest('#dayPicker') || e.target.closest('#btnPickDay')) return;
      UI.toggleDayPicker(false);
    });

    // Tarjetas (delegación: un listener para toda la lista)
    els.habitList.addEventListener('click', onHabitListClick);

    // Mantener pulsado en + y −. La suelta se escucha en window y no en el
    // botón: así un puntero que se levanta fuera también para el intervalo.
    els.habitList.addEventListener('pointerdown', onStepperPointerDown);
    window.addEventListener('pointerup', stopHold);
    window.addEventListener('pointercancel', stopHold);
    // Redes de seguridad: cambiar de pestaña o de ventana no debe dejar un
    // setInterval sumando de fondo.
    window.addEventListener('blur', stopHold);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopHold();
    });

    // El valor manual se guarda solo mientras escribes: no depende de que
    // pulses Enter ni de que salgas del campo.
    const commitAmount = U.debounce(applyAmount, 500);
    els.habitList.addEventListener('input', function (e) {
      if (e.target.dataset.action === 'amount') commitAmount(e.target);
    });
    els.habitList.addEventListener('change', function (e) {
      if (e.target.dataset.action === 'amount') applyAmount(e.target);
    });
    els.habitList.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.dataset.action === 'amount') e.target.blur();
    });

    // Extras del día
    els.btnFreeze.addEventListener('click', function () {
      if (blockedByLock()) return;
      UI.openDayModal(currentDate);
    });

    // Día pasado cerrado o abierto (2.10.0).
    els.btnDayLock.addEventListener('click', function () {
      if (isDayLocked()) unlockDay(); else lockDay();
    });

    els.dayReasons.addEventListener('change', UI.syncDayNote);
    els.dayForm.addEventListener('submit', onDaySubmit);
    els.btnClearDay.addEventListener('click', clearDayMark);
    els.dayModal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) UI.closeDayModal();
    });
    els.dayModal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') UI.closeDayModal();
    });
    // Ánimo del día: tocar la cara elegida otra vez la quita.
    els.moodPicker.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-mood]');
      if (!btn) return;
      if (blockedByLock()) return;
      const v = Number(btn.dataset.mood);
      S.setMood(currentDate, S.getMood(currentDate) === v ? null : v);
    });

    const saveNote = U.debounce(function () { S.setNote(currentDate, els.dayNote.value); }, 400);
    els.dayNote.addEventListener('input', function () { UI.growField(els.dayNote); saveNote(); });
    els.dayNote.addEventListener('blur', function () { S.setNote(currentDate, els.dayNote.value); });

    // Peso. Mientras escribes solo se guarda si el número ya es válido: si
    // no, escribir "7" camino de "72" borraría el peso que hubiera.
    const saveWeight = function (avisar) {
      const raw = els.weightInput.value.trim();
      if (raw === '') { S.setWeight(currentDate, null); return; }

      const n = Number(raw.replace(',', '.'));
      if (!isFinite(n) || n < 20 || n > 400) {
        if (avisar) {
          UI.toast('Escribe el peso en kg, entre 20 y 400.', { type: 'error', icon: '⚠️' });
          const previo = S.getWeight(currentDate);
          els.weightInput.value = previo === null ? '' : previo;
        }
        return;
      }
      S.setWeight(currentDate, n);
    };
    const saveWeightSoon = U.debounce(function () { saveWeight(false); }, 600);
    els.weightInput.addEventListener('input', saveWeightSoon);
    els.weightInput.addEventListener('change', function () {
      saveWeightSoon.cancel();
      saveWeight(true);
    });
    els.weightInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') e.target.blur();
    });

    // Peso de un mes (2.7.5): se guarda como el día 1 de ese mes. Al elegir
    // el mes se dice qué hay ya en él, para no pisar nada sin saberlo.
    const mesElegido = function () {
      const v = els.weightMonthInput.value;
      return /^\d{4}-\d{2}$/.test(v) && v <= today.slice(0, 7) ? v : null;
    };
    const pistaMes = function () {
      const mes = mesElegido();
      if (!mes) {
        els.weightMonthHint.textContent = 'Elige un mes que ya haya pasado o el actual.';
        return;
      }
      const dia1 = S.getWeight(mes + '-01');
      const pesadas = Object.keys(S.getWeights()).filter(function (k) { return k.slice(0, 7) === mes; }).length;
      els.weightMonthKg.value = dia1 === null ? '' : String(dia1);
      els.weightMonthHint.textContent = dia1 !== null
        ? 'El día 1 ya tiene ' + String(dia1).replace('.', ',') + ' kg: si guardas, se sustituye.'
        : pesadas
          ? 'Ese mes ya tiene ' + pesadas + (pesadas === 1 ? ' pesada' : ' pesadas') + '. Esta se añade el día 1.'
          : 'Para los meses en que no te pesaste a diario. Se guarda como el día 1 de ese mes.';
    };
    els.weightMonthInput.addEventListener('change', pistaMes);
    els.btnWeightMonth.addEventListener('click', function () {
      const mes = mesElegido();
      if (!mes) { pistaMes(); return; }
      const raw = els.weightMonthKg.value.trim();
      const n = Number(raw.replace(',', '.'));
      if (!raw || !isFinite(n) || n < 20 || n > 400) {
        UI.toast('Escribe el peso en kg, entre 20 y 400.', { type: 'error', icon: '⚠️' });
        return;
      }
      const guardado = S.setWeight(mes + '-01', n);
      UI.toast('Guardado: ' + String(guardado).replace('.', ',') + ' kg el 1 de ' +
               U.formatMonth(U.fromKey(mes + '-01')).toLowerCase() + '.', { type: 'success', icon: '⚖️' });
      els.weightMonthKg.value = '';
      pistaMes();
    });

    UI.els.weightCard.addEventListener('change', function (e) {
      if (e.target.name !== 'weightRange') return;
      weightRange = Number(e.target.value) || 0;
      renderWeekIfOpen();
    });

    // Notas. El campo de arriba escribe siempre en hoy, se esté mirando el
    // día que se esté mirando: un diario se escribe en presente.
    const saveToday = U.debounce(function () { S.setNote(today, els.notesToday.value); }, 400);
    els.notesToday.addEventListener('input', function () { UI.growField(els.notesToday); saveToday(); });
    els.notesToday.addEventListener('blur', function () { S.setNote(today, els.notesToday.value); });

    els.notesSearch.addEventListener('input', U.debounce(function () {
      noteQuery = els.notesSearch.value;
      saveOpenNote();
      noteEditing = null;                // buscar cierra la edición: la lista cambia
      renderNotesIfOpen();
    }, 200));

    els.notesList.addEventListener('click', function (e) {
      const editar = e.target.closest('[data-edit]');
      if (editar) {
        // Si había otra abierta, se guarda antes de cambiar.
        saveOpenNote();
        toggleNoteEdit(editar.dataset.edit);
        return;
      }

      const btn = e.target.closest('[data-day]');
      if (!btn) return;
      goToDate(btn.dataset.day);
      UI.setView('today');
    });

    // Editar una nota antigua: se guarda mientras escribes y al salir del
    // campo. Vaciarla del todo la borra, igual que en el resto de la app.
    const saveOldNote = U.debounce(function (campo) {
      S.setNote(campo.dataset.note, campo.value);
    }, 400);
    els.notesList.addEventListener('input', function (e) {
      if (!e.target.classList.contains('note-entry__input')) return;
      UI.growField(e.target);
      saveOldNote(e.target);
    });
    els.notesList.addEventListener('focusout', function (e) {
      if (!e.target.classList.contains('note-entry__input')) return;
      saveOldNote.cancel();
      S.setNote(e.target.dataset.note, e.target.value);
    });
    els.notesList.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !e.target.classList.contains('note-entry__input')) return;
      S.setNote(e.target.dataset.note, e.target.value);
      toggleNoteEdit(e.target.dataset.note);
    });

    // Notas libres. Mismo trato que las del día: se guardan mientras
    // escribes y al salir del campo, y ✓ o Escape las cierran.
    els.btnAddFreeNote.addEventListener('click', function () {
      saveOpenNote();
      const nota = S.addFreeNote();
      if (!nota) {
        UI.toast('Has llegado al máximo de notas libres. Borra alguna para crear otra.',
                 { type: 'error', icon: '⚠️' });
        return;
      }
      // Una búsqueda activa podría esconder la nota recién creada.
      if (noteQuery) { noteQuery = ''; els.notesSearch.value = ''; }
      noteEditing = null;
      toggleNoteEdit('free:' + nota.id);
    });

    const saveFreeSoon = U.debounce(function (campo) {
      const patch = campo.classList.contains('free-note__title-input')
        ? { title: campo.value } : { text: campo.value };
      S.updateFreeNote(campo.dataset.free, patch);
    }, 400);

    // Los campos guardan un instante después de dejar de escribir. Recargar o
    // salir de la app justo entonces perdía lo último tecleado: al esconderse
    // o cerrarse, se guarda ya lo que estuviera esperando y se escribe.
    const fieldSaves = [commitAmount, saveNote, saveWeightSoon, saveToday, saveOldNote, saveFreeSoon];
    function flushFields() {
      fieldSaves.forEach(function (f) { f.flush(); });
      S.flush();
    }
    window.addEventListener('pagehide', flushFields);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushFields();
    });

    els.freeNotesList.addEventListener('click', function (e) {
      const editar = e.target.closest('[data-free-edit]');
      if (editar) {
        saveFreeSoon.cancel();
        saveOpenNote();
        toggleNoteEdit('free:' + editar.dataset.freeEdit);
        return;
      }

      const borrar = e.target.closest('[data-free-delete]');
      if (!borrar) return;
      saveFreeSoon.cancel();
      const nota = S.getFreeNote(borrar.dataset.freeDelete);
      noteEditing = null;
      S.deleteFreeNote(borrar.dataset.freeDelete);
      UI.renderNotes(currentDate, noteQuery, null);
      if (nota && (nota.title || nota.text.trim())) {
        UI.toast('Nota eliminada.', {
          icon: '🗑️',
          action: { label: 'Deshacer', onClick: function () { S.restoreFreeNote(nota); } }
        });
      }
    });
    els.freeNotesList.addEventListener('input', function (e) {
      if (!e.target.dataset.free) return;
      if (e.target.tagName === 'TEXTAREA') UI.growField(e.target);
      saveFreeSoon(e.target);
    });
    els.freeNotesList.addEventListener('focusout', function (e) {
      if (!e.target.dataset.free) return;
      saveFreeSoon.cancel();
      const patch = e.target.tagName === 'TEXTAREA' ? { text: e.target.value } : { title: e.target.value };
      S.updateFreeNote(e.target.dataset.free, patch);
    });
    els.freeNotesList.addEventListener('keydown', function (e) {
      if (!e.target.dataset.free) return;
      // Enter en el título pasa al texto, como en cualquier editor de notas.
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const texto = els.freeNotesList.querySelector('.free-note__input');
        if (texto) texto.focus();
        return;
      }
      if (e.key !== 'Escape') return;
      saveFreeSoon.cancel();
      const id = e.target.dataset.free;
      saveOpenNote();
      toggleNoteEdit('free:' + id);
    });

    // Plan de la semana
    els.btnPlanWeek.addEventListener('click', function () { showPlan(); });
    els.btnBackFromPlan.addEventListener('click', function () {
      if (planBack === 'week') showWeek();
      else if (planBack === 'notes') showNotes();
      else UI.setView(planBack === 'habit' ? 'today' : planBack);
      window.scrollTo(0, 0);
    });
    els.btnRecapPlan.addEventListener('click', function () { showPlan(0); });
    els.planNote.addEventListener('click', function () { showPlan(Number(els.planNote.dataset.week) || 0); });
    els.btnRecapClose.addEventListener('click', function () {
      S.dismissWeekSummary(els.weekRecap.dataset.week || S.weekKeyOf(today));
      els.weekRecap.hidden = true;
      UI.renderDayExtras(currentDate);      // ahora puede tocar el aviso de "sin planificar"
    });
    U.$$('input[name="planWeek"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        UI.setPlanOffset(Number(radio.value));
        UI.renderPlanView();
      });
    });
    els.planList.addEventListener('click', function (e) {
      const btn = e.target.closest('.plan-day');
      if (!btn || btn.disabled) return;
      UI.togglePlanDay(btn.closest('.plan-row').dataset.id, Number(btn.dataset.dow));
    });
    els.btnPlanReset.addEventListener('click', UI.resetPlanWeek);
    els.btnPlanConfirm.addEventListener('click', confirmPlan);
    els.btnPlanUnlock.addEventListener('click', unlockPlan);

    // Recompensas del Sistema: la dificultad de cada hábito, desde mañana.
    els.rewardList.addEventListener('change', function (e) {
      const id = e.target.dataset.reward;
      if (!id) return;
      const v = Number(e.target.value);
      const h = S.getHabit(id);
      if (!h || !S.setHabitXp(id, v)) return;
      const manana = St.habitXp(S.getHabit(id), U.addDaysKey(today, 1));
      UI.toast(manana === St.habitXp(h, today)
        ? h.name + ' sigue dando ' + manana + ' EXP.'
        : 'Desde mañana, ' + h.name + ' da ' + manana + ' EXP (' + St.tierName(manana) + ').',
        { icon: '⚖️' });
    });

    // Misiones
    els.missionSlots.addEventListener('change', function (e) {
      const tipo = e.target.dataset.missionType;
      if (tipo !== undefined) { UI.setMissionSlot(Number(tipo), e.target.value); return; }
      const meta = e.target.dataset.missionTarget;
      if (meta !== undefined) UI.setMissionTarget(Number(meta), e.target.value);
    });
    els.missionSlots.addEventListener('input', function (e) {
      const meta = e.target.dataset.missionTarget;
      // Mientras escribes solo se guarda si ya es un número: "" camino de "3" no.
      if (meta !== undefined && e.target.value !== '') UI.setMissionTarget(Number(meta), e.target.value);
    });
    els.btnMissionSuggest.addEventListener('click', UI.suggestMissionDraft);
    els.btnMissionAccept.addEventListener('click', acceptMissions);
    els.missionNote.addEventListener('click', function () { showPlan(0); });
    els.missionCard.addEventListener('click', function () { showPlan(0); });

    // Ausencias
    els.btnAddAbsence.addEventListener('click', UI.openAbsenceModal);
    els.absenceForm.addEventListener('submit', onAbsenceSubmit);
    els.absenceFrom.addEventListener('change', function () {
      // El final nunca antes del principio: se arrastra con él.
      if (els.absenceTo.value < els.absenceFrom.value) els.absenceTo.value = els.absenceFrom.value;
      els.absenceTo.min = els.absenceFrom.value;
      UI.syncAbsenceLength();
    });
    els.absenceTo.addEventListener('change', UI.syncAbsenceLength);
    els.absenceModal.addEventListener('click', function (e) {
      const todos = e.target.closest('[data-absence-all]');
      if (todos) { UI.setAbsenceAll(todos.dataset.absenceAll === '1'); return; }
      if (e.target.closest('[data-close]')) UI.closeAbsenceModal();
    });
    els.absenceModal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') UI.closeAbsenceModal();
    });
    els.absenceList.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-absence-cancel]');
      if (btn) cancelAbsence(btn.dataset.absenceCancel);
    });

    // Peso objetivo. Vacío lo quita; fuera de rango se avisa y no se toca.
    els.weightGoalInput.addEventListener('change', function () {
      const raw = els.weightGoalInput.value.trim();
      if (raw === '') { S.setSettings({ weightGoal: null }); return; }

      const n = Number(raw.replace(',', '.'));
      if (!isFinite(n) || n < 20 || n > 400) {
        UI.toast('Escribe el objetivo en kg, entre 20 y 400.', { type: 'error', icon: '⚠️' });
        const previo = S.getSettings().weightGoal;
        els.weightGoalInput.value = previo === null ? '' : previo;
        return;
      }
      S.setSettings({ weightGoal: n });
    });
    els.weightGoalInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') e.target.blur();
    });

    els.btnBackFromProgress.addEventListener('click', function () { UI.setView('today'); });

    // Alta de hábitos
    byId('btnAddHabit').addEventListener('click', function () { UI.openModal(null); });
    els.emptyToday.addEventListener('click', function (e) {
      if (e.target.closest('[data-action="add-habit"]')) UI.openModal(null);
    });

    // Modal
    els.habitForm.addEventListener('submit', onFormSubmit);
    els.habitForm.addEventListener('change', function (e) {
      if (e.target.name === 'type' || e.target.name === 'entry' ||
          e.target.name === 'avoidMode') UI.syncTypeFields();
    });

    // Selector de emojis
    els.btnEmoji.addEventListener('click', function () { UI.toggleEmojiPicker(); });
    els.emojiPicker.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-emoji]');
      if (!btn) return;
      els.habitForm.elements.namedItem('icon').value = btn.dataset.emoji;
      UI.markSelectedEmoji(btn.dataset.emoji);
    });
    document.getElementById('fIcon').addEventListener('input', function (e) {
      UI.markSelectedEmoji(e.target.value.trim());
    });
    els.btnDeleteHabit.addEventListener('click', function () {
      confirmDelete(els.habitForm.dataset.editing);
    });
    els.habitModal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) UI.closeModal();
    });
    els.habitModal.addEventListener('keydown', onModalKeydown);

    // Objetivos a largo plazo (2.8.0)
    els.btnAddGoal.addEventListener('click', function () { UI.openGoalModal(null); });
    els.btnAddHabitGoal.addEventListener('click', function () { UI.openGoalModal(null, habitId); });
    [els.goalList, els.goalPastList, els.hGoalList].forEach(function (list) {
      list.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-goal-edit]');
        if (btn) UI.openGoalModal(S.getGoal(btn.dataset.goalEdit));
      });
    });
    els.goalForm.addEventListener('submit', onGoalSubmit);
    els.goalForm.addEventListener('input', UI.syncGoalForm);
    els.goalForm.addEventListener('change', UI.syncGoalForm);
    els.goalForm.addEventListener('click', function (e) {
      const b = e.target.closest('[data-goal-range]');
      if (b) UI.setGoalRange(b.dataset.goalRange);
    });
    els.btnDeleteGoal.addEventListener('click', function () {
      deleteGoal(els.goalForm.dataset.editing);
    });
    els.goalModal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) UI.closeGoalModal();
    });
    els.goalModal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') UI.closeGoalModal();
    });

    // Registro del Sistema (2.10.0)
    U.$$('input[name="logFilter"]').forEach(function (r) {
      r.addEventListener('change', function () { if (r.checked) UI.setLogFilter(r.value); });
    });
    els.btnSysLogMore.addEventListener('click', UI.moreSysLog);

    // Temporizador (2.8.0)
    els.btnTimerPause.addEventListener('click', toggleTimerPause);
    els.btnTimerFinish.addEventListener('click', finishTimer);
    els.btnTimerCancel.addEventListener('click', cancelTimer);
    // Arrancado o parado en otra ventana: se trae aquí.
    window.addEventListener('storage', function (e) {
      if (e.key !== TIMER_KEY) return;
      loadTimer();
      paintTimer();
    });
    // Al volver a la app, el reloj se pone al día al momento (y si llegó
    // a la meta con la pantalla apagada, se avisa ahora).
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { releaseWake(); return; }
      if (timer) tickTimer();
    });

    // Calendario general
    byId('prevPeriod').addEventListener('click', function () { stepPeriod(-1); });
    byId('nextPeriod').addEventListener('click', function () { stepPeriod(1); });
    els.heatmap.addEventListener('click', onCalendarClick);
    els.yearGrid.addEventListener('click', onCalendarClick);

    U.$$('input[name="calScale"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        calScale = radio.value;
        viewPeriod = calScale === 'year'
          ? new Date(viewPeriod.getFullYear(), 0, 1)
          : U.startOfMonth(U.fromKey(currentDate));
        renderWeekIfOpen();
      });
    });

    // Abrir la ficha desde la lista de rachas
    els.streakList.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-id]');
      if (btn) openHabit(btn.dataset.id);
    });

    // Ficha del hábito
    byId('btnBackFromHabit').addEventListener('click', closeHabit);
    byId('btnEditFromHabit').addEventListener('click', function () {
      const habit = S.getHabit(habitId);
      if (habit) UI.openModal(habit);
    });
    els.btnArchiveHabit.addEventListener('click', toggleArchive);
    els.btnPauseHabit.addEventListener('click', function () {
      const habit = S.getHabit(habitId);
      if (habit) UI.openPauseModal(habit);
    });
    els.btnResumeHabit.addEventListener('click', function () { resumeHabit(habitId); });

    els.pauseReasons.addEventListener('change', UI.syncPauseNote);
    els.pauseForm.addEventListener('submit', onPauseSubmit);
    els.pauseModal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) UI.closePauseModal();
    });
    els.pauseModal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') UI.closePauseModal();
    });

    els.pausedNote.addEventListener('click', function () {
      if (els.pausedNote.dataset.go === 'plan') showPlan();
      else UI.setView('settings');
    });
    byId('btnDeleteFromHabit').addEventListener('click', function () { confirmDelete(habitId); });
    els.habitHeatmap.addEventListener('click', onCalendarClick);

    byId('hPrevMonth').addEventListener('click', function () {
      habitMonth = new Date(habitMonth.getFullYear(), habitMonth.getMonth() - 1, 1);
      renderHabitIfOpen();
    });
    byId('hNextMonth').addEventListener('click', function () {
      habitMonth = new Date(habitMonth.getFullYear(), habitMonth.getMonth() + 1, 1);
      renderHabitIfOpen();
    });

    // Ajustes
    els.setStreakGoal.addEventListener('change', function () {
      S.setSettings({ streakGoal: els.setStreakGoal.value });
    });
    els.setAccent.addEventListener('input', function () {
      UI.applyAccent(els.setAccent.value);
    });
    els.setAccent.addEventListener('change', function () {
      S.setSettings({ accent: els.setAccent.value });
    });
    els.btnResetAccent.addEventListener('click', function () {
      S.setSettings({ accent: U.DEFAULT_ACCENT });
      UI.applyAccent(U.DEFAULT_ACCENT);
      UI.toast('Color predeterminado restaurado.', { type: 'success', icon: '✓' });
    });
    els.setEffects.addEventListener('click', function () {
      S.setSettings({ effects: !S.getSettings().effects });
    });
    els.setSysSound.addEventListener('click', function () {
      S.setSettings({ sysSound: !S.getSettings().sysSound });
      // Al encenderlo suena el del Sistema (2.11.2): así se comprueba al momento.
      if (S.getSettings().sysSound) UI.playFile('sistema');
    });
    els.setBlankPenalty.addEventListener('click', function () {
      const on = !S.getSettings().blankPenalty;
      S.setSettings({ blankPenalty: on });
      UI.toast(on ? 'Los días en blanco restan EXP a partir de hoy.'
                  : 'Los días en blanco ya no restan EXP. Lo ya restado se devuelve si rellenas el día.',
               { icon: on ? '⬜' : '✓' });
    });

    // Los ajustes de apariencia se aplican ya, sin esperar al repintado:
    // un cambio de aspecto que tarda en verse parece que no ha funcionado.
    els.setControls.addEventListener('change', function () {
      UI.applyControls(els.setControls.value);
      S.setSettings({ controls: els.setControls.value });
    });
    els.setTheme.addEventListener('change', function () {
      UI.applyTheme(els.setTheme.value);
      S.setSettings({ theme: els.setTheme.value });
      // El acento se aclara sobre oscuro y se oscurece sobre claro.
      UI.syncAccent(true);
    });
    els.setFontSize.addEventListener('change', function () {
      UI.applyFontSize(els.setFontSize.value);
      S.setSettings({ fontSize: els.setFontSize.value });
    });
    els.setBackup.addEventListener('change', function () {
      S.setSettings({ backupDays: Number(els.setBackup.value) });
    });

    const toggle = function (node, key) {
      node.addEventListener('click', function () {
        const patch = {};
        patch[key] = node.getAttribute('aria-checked') !== 'true';
        S.setSettings(patch);
      });
    };
    toggle(els.setHideDone, 'hideDone');
    toggle(els.setDayBar, 'showDayBar');
    // Estilo del Sistema (2.10.4)
    toggle(els.setSysTheme, 'sysTheme');
    toggle(els.setSysBg, 'sysBg');
    toggle(els.setSysScan, 'sysScan');
    // Penalización por racha (2.10.6), en el Sistema.
    toggle(els.setStreakPenalty, 'streakPenalty');
    els.btnStreakPenalty.addEventListener('click', manualStreakPenalty);
    toggle(els.setRankAccent, 'rankAccent');
    // Detalles del Sistema (2.12.0).
    toggle(els.setHabitRank, 'habitRank');
    toggle(els.setXpFly, 'xpFly');
    toggle(els.setCountUp, 'countUp');
    toggle(els.setManaDust, 'manaDust');
    toggle(els.setNewHabitWin, 'newHabitWin');
    // 2.13.0: HP/MP, castigo mayor y cada sonido por separado.
    toggle(els.setHpMp, 'hpMp');
    toggle(els.setPunishMajor, 'punishMajor');
    toggle(els.setSndWake, 'sndWake');
    toggle(els.setSndWindows, 'sndWindows');
    toggle(els.setSndStatus, 'sndStatus');
    toggle(els.setSndLevel, 'sndLevel');
    toggle(els.setSndHabit, 'sndHabit');
    toggle(els.setSndPunish, 'sndPunish');
    // 2.14.0: cabecera que se encoge, rejilla mini y tareas sueltas.
    toggle(els.setShrinkHeader, 'shrinkHeader');
    toggle(els.setMiniGrid, 'miniGrid');
    toggle(els.setShowTasks, 'showTasks');
    // 2.15.0: aviso de racha, HUD, estados y tema de acento por pestañas.
    toggle(els.setStreakWarn, 'streakWarn');
    toggle(els.setShowHud, 'showHud');
    toggle(els.setBuffsOn, 'buffsOn');
    // 2.16.0: zona de penalización, aura y rivales.
    toggle(els.setPunishZone, 'punishZone');
    toggle(els.setAura, 'aura');
    toggle(els.setRivals, 'rivals');
    toggle(els.setResurrect, 'resurrect');
    toggle(els.setThreat, 'threat');
    // Formato del Sistema (2.22.0).
    toggle(els.setQuestView, 'questView');
    toggle(els.setRarity, 'rarity');           // rareza de misión (2.23.0)
    toggle(els.setPortal, 'portal');           // apertura de portal (2.23.0)
    // Nombre de jugador (2.23.0): se guarda al salir del campo o con Intro.
    els.setPlayerName.addEventListener('change', function () {
      S.setSettings({ playerName: els.setPlayerName.value });
      UI.toast(S.getSettings().playerName ? 'El Sistema te llamará ' + S.getSettings().playerName + '.' : 'El Sistema te llamará «jugador».', { icon: '◈' });
    });
    toggle(els.setSysIcons, 'sysIcons');
    toggle(els.setSysFont, 'sysFont');
    toggle(els.setMaterialize, 'materialize');
    // Juramentos (2.21.0), desde la ficha del hábito.
    els.oathCard.addEventListener('click', function (e) {
      const b = e.target.closest('[data-oath-days]');
      if (b && habitId) swearOath(habitId, Number(b.dataset.oathDays));
    });
    // Dificultad del Sistema (2.21.0): una vez por semana, y vale desde mañana.
    els.setDifficulty.addEventListener('change', function () {
      const nueva = els.setDifficulty.value;
      const semana = S.weekKeyOf(today);
      if (S.getGame().modeWeek === semana) {
        els.setDifficulty.value = S.getSettings().difficulty;
        UI.toast('La dificultad solo se puede cambiar una vez por semana.', { type: 'error', icon: '⚠️' });
        return;
      }
      S.setSettings({ difficulty: nueva });
      S.setModeWeek(semana);
      UI.toast('Dificultad: ' + St.MODES[nueva].name + '. Vale desde mañana.', { icon: '☠' });
    });
    // Bandeja del Sistema (2.20.0): tocar una la vuelve a abrir; los filtros
    // y vaciarla. Al abrir la bandeja, los avisos pequeños pasan a leídos.
    els.inboxList.addEventListener('click', function (e) {
      const b = e.target.closest('[data-inbox-t]');
      if (b) UI.replayInbox(b.dataset.inboxT);
    });
    els.inboxFilter.addEventListener('click', function (e) {
      const b = e.target.closest('[data-inbox-filter]');
      if (b) UI.setInboxFilter(b.dataset.inboxFilter);
    });
    els.inboxCard.addEventListener('toggle', function () {
      if (!els.inboxCard.open) return;
      UI.markInboxRead();
      UI.renderInbox();
    });
    els.btnInboxClear.addEventListener('click', function () {
      UI.sysConfirm({ title: 'Vaciar la bandeja', yes: 'Vaciar',
        text: 'Se borran las ventanas guardadas. Tus datos y tu EXP no cambian.' }, UI.clearInbox);
    });
    UI.syncInboxDot();
    // Ventanas del Sistema a la carta (2.19.0): ▶ la enseña, el interruptor la apaga.
    els.winList.addEventListener('click', function (e) {
      const demo = e.target.closest('[data-win-demo]');
      const sw = e.target.closest('[data-win-toggle]');
      if (demo) UI.demoWindow(demo.dataset.winDemo);
      if (sw) {
        const id = sw.dataset.winToggle;
        const off = S.getSettings().winOff.slice();
        const i = off.indexOf(id);
        if (i >= 0) off.splice(i, 1); else off.push(id);
        S.setSettings({ winOff: off });
      }
    });
    toggle(els.setShadows, 'shadows');
    // Ejército de sombras: ponerle nombre a una (✎ en la ventana de estado).
    els.stShadows.addEventListener('click', function (e) {
      const b = e.target.closest('[data-shadow-rename]');
      if (b) UI.renameShadow(b.dataset.shadowRename);
    });
    els.stShadows.addEventListener('keydown', function (e) {
      const inp = e.target.closest('.shadow__input');
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); inp.dataset.cancel = '1'; inp.blur(); }
    });
    els.stShadows.addEventListener('focusout', function (e) {
      const inp = e.target.closest('.shadow__input');
      if (!inp) return;
      if (inp.dataset.cancel !== '1') S.setShadow(inp.dataset.id, { name: inp.value });
      UI.renderShadows(today);
    });
    // Guía del Sistema (2.17.0): desde el Sistema, la ventana de estado y Ajustes.
    U.$$('[data-open-guide]').forEach(function (b) {
      b.addEventListener('click', function () {
        UI.closeStatus();
        UI.setView('guide');
        UI.renderGuide(today);
        window.scrollTo(0, 0);
      });
    });
    els.btnBackFromGuide.addEventListener('click', function () { UI.setView('progress'); UI.renderProgress(currentDate); });
    els.btnPzDone.addEventListener('click', completePunish);
    els.btnPzMin.addEventListener('click', function () { UI.closePenaltyZone(); });
    els.penaltyZone.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); UI.closePenaltyZone(); }
    });
    // Tocar la barra roja (fuera de «Cumplida») vuelve a abrir la zona.
    els.punishBar.addEventListener('click', function (e) {
      if (!e.target.closest('#btnPunishDone')) UI.openPenaltyZone();
    });
    els.setAccentTheme.addEventListener('change', function () {
      S.setSettings({ accentTheme: els.setAccentTheme.value });
      UI.syncAccent(true);
    });
    els.themeTabs.addEventListener('click', function (e) {
      const b = e.target.closest('[data-theme-tab]');
      if (!b) return;
      const tab = b.dataset.themeTab;
      const lista = S.getSettings().themeTabs.slice();
      const i = lista.indexOf(tab);
      if (i >= 0) lista.splice(i, 1); else lista.push(tab);
      S.setSettings({ themeTabs: lista });
      UI.syncAccent(true);
    });
    els.taskForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (S.addTask(els.taskInput.value)) els.taskInput.value = '';
    });
    els.taskList.addEventListener('click', function (e) {
      const check = e.target.closest('[data-task-check]');
      const del = e.target.closest('[data-task-del]');
      if (check) toggleTask(check.dataset.taskCheck);
      else if (del) removeTask(del.dataset.taskDel);
    });
    // La cabecera encogida: tocarla sube arriba del todo.
    els.miniLevel.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: UI.motionOk() ? 'smooth' : 'auto' });
    });
    // ▶ escucha cada sonido aunque esté apagado, para elegir con el oído.
    els.sndList.addEventListener('click', function (e) {
      const b = e.target.closest('[data-snd-test]');
      if (b) UI.playFile(b.dataset.sndTest, null, true);
    });
    els.setAppBadge.addEventListener('click', function () {
      S.setSettings({ appBadge: !S.getSettings().appBadge });
      UI.syncAppBadge(today);
    });

    // Ajustes plegados (2.12.0): la chincheta fija un apartado arriba y
    // abierto. El toque no debe abrir ni cerrar el apartado, y un apartado
    // fijado no se pliega.
    els.views.settings.addEventListener('click', function (e) {
      const pin = e.target.closest('[data-pin]');
      if (pin) {
        e.preventDefault();
        e.stopPropagation();
        const fijados = S.getSettings().pinnedFolds.slice();
        const i = fijados.indexOf(pin.dataset.pin);
        if (i >= 0) fijados.splice(i, 1); else fijados.push(pin.dataset.pin);
        S.setSettings({ pinnedFolds: fijados });
        UI.renderSettingsFolds(S.getSettings());       // ya, sin esperar al repintado
        pin.focus();
        if (i < 0) pin.closest('details').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      const cabeza = e.target.closest('details.fold--set.is-pinned > summary');
      if (cabeza) e.preventDefault();
    });
    // Misión de castigo (2.11.0): interruptor en el Sistema, reglas en Ajustes.
    els.setPunishOn.addEventListener('click', function () {
      const on = !S.getSettings().punishOn;
      els.setPunishOn.setAttribute('aria-checked', on ? 'true' : 'false');
      if (on) {
        // Lo ya fallado hoy no cuenta: empieza a vigilar desde ahora.
        S.setPunishBase(today, St.avoidSlipCount(today));
      } else {
        S.getActivePunish().forEach(function (x) { S.setPunishStatus(x.dateKey, x.m.id, 'cancelled'); });
      }
      S.setSettings({ punishOn: on });
      paintPunish();
      UI.toast(on ? 'Misión de castigo activada: cuenta desde ahora.' : 'Misión de castigo desactivada.',
               { icon: on ? '⚠' : '◈' });
    });
    els.btnPunishDone.addEventListener('click', completePunish);
    els.setPunishFrom.addEventListener('change', function () {
      S.setSettings({ punishFrom: Number(els.setPunishFrom.value) });
    });
    els.setPunishMins.addEventListener('change', function () {
      S.setSettings({ punishMins: Number(els.setPunishMins.value) });
    });
    els.setPunishXp.addEventListener('change', function () {
      S.setSettings({ punishXp: Number(els.setPunishXp.value) });
    });
    els.setPunishList.addEventListener('change', function () {
      const lineas = els.setPunishList.value.split('\n')
        .map(function (l) { return l.trim(); }).filter(Boolean);
      S.setSettings({ punishList: lineas.length ? lineas : S.PUNISH_LIST.slice() });
      UI.toast('Lista de castigos guardada (' + (lineas.length || S.PUNISH_LIST.length) + ').', { icon: '✓' });
    });
    els.setSplashSecs.addEventListener('change', function () {
      S.setSettings({ splashSecs: Number(els.setSplashSecs.value) });
    });
    // Confirmación del Sistema: botones, fondo y teclado.
    els.sysConfirm.addEventListener('click', function (e) {
      const b = e.target.closest('[data-confirm]');
      if (b) UI.answerConfirm(b.dataset.confirm === 'yes');
    });
    document.addEventListener('keydown', function (e) {
      if (!UI.isConfirmOpen()) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); UI.answerConfirm(false); }
    }, true);
    toggle(els.setShowXp, 'showXp');
    toggle(els.setShowFreeze, 'showFreeze');
    toggle(els.setShowNotes, 'showNotes');
    toggle(els.setShowWeight, 'showWeight');
    toggle(els.setHideWeight, 'hideWeight');
    toggle(els.setHideAvoid, 'hideAvoid');
    toggle(els.setHideNotes, 'hideNotes');

    els.btnResetProgress.addEventListener('click', resetProgressOnly);

    els.archiveList.addEventListener('click', function (e) {
      const abrir = e.target.closest('[data-open]');
      if (abrir) { openHabit(abrir.dataset.open); return; }

      const reanudar = e.target.closest('[data-resume]');
      if (reanudar) { resumeHabit(reanudar.dataset.resume); return; }

      const btn = e.target.closest('[data-restore]');
      if (!btn) return;
      const habit = S.getHabit(btn.dataset.restore);
      S.setArchived(btn.dataset.restore, false);
      if (habit) UI.toast('"' + habit.name + '" restaurado.', { type: 'success', icon: '↩' });
    });

    els.btnBackupNow.addEventListener('click', shareBackup);
    byId('btnExportJson').addEventListener('click', exportJson);
    byId('btnExportCsv').addEventListener('click', exportCsv);
    byId('btnImport').addEventListener('click', importJson);
    byId('btnReset').addEventListener('click', resetAll);

    // Cambio de día tras suspender el equipo o dejar la pestaña de fondo
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      refreshDate();
      paintPunish();             // un castigo pudo caducar mientras no mirabas
      // Si la app llevaba abierta de fondo desde ayer, las misiones del día.
      setTimeout(maybeDailyMissions, 400);
    });
    window.addEventListener('focus', refreshDate);

    // La gráfica se dibuja al ancho real, así que hay que rehacerla al redimensionar
    window.addEventListener('resize', U.debounce(function () {
      if (!UI.els.views.week.hidden) renderWeekIfOpen();
    }, 200));
  }

  /* ── Arranque ─────────────────────────────────────────────── */

  /**
   * En file:// el origen es "null" y pedir el manifest da un error de CORS que
   * asusta sin ser nada. Se enlaza solo cuando sirve de algo.
   */
  function linkManifest() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = 'manifest.json';
    document.head.appendChild(link);
  }

  /* ── Instalar desde la propia app ─────────────────────────
     Chrome para Android (hasta la 157) comprueba por DOMINIO si una app ya
     está instalada. Con varias apps en alexlobar.github.io, la primera que
     instalas bloquea el menú ⋮ → "Instalar app" para las demás.
     Hábitos fue la primera, así que hoy no le afecta; esto la cubre si un
     día se instala en otro orden (otro móvil, o reinstalando).
     El aviso `beforeinstallprompt` sí mira la carpeta: se guarda y se
     ofrece con un botón propio, que solo aparece cuando hay algo que
     instalar. Tiene que escucharse antes de enlazar el manifest. ───── */

  let installPrompt = null;

  function listenInstall() {
    window.addEventListener('beforeinstallprompt', function (ev) {
      ev.preventDefault();               // sin la mini-barra de Chrome: botón propio
      installPrompt = ev;
      UI.els.installRow.hidden = false;
    });

    UI.els.btnInstall.addEventListener('click', function () {
      if (!installPrompt) return;
      const ev = installPrompt;
      installPrompt = null;              // cada aviso solo se puede usar una vez
      UI.els.installRow.hidden = true;
      ev.prompt();
      if (ev.userChoice) ev.userChoice.catch(function () { /* cancelado */ });
    });

    window.addEventListener('appinstalled', function () {
      installPrompt = null;
      UI.els.installRow.hidden = true;
      UI.toast('App instalada. Ya la tienes en la pantalla de inicio.', { type: 'success', icon: '📲' });
      // Instalada, Chrome ya suele conceder la protección que antes negó.
      requestPersist();
    });
  }

  /* ── Datos protegidos ─────────────────────────────────────
     Sin esto el almacenamiento es "best-effort": el navegador puede
     borrarlo si le falta espacio y, en Safari, tras siete días sin abrir
     la web. persist() lo marca como persistente. Chrome lo concede sin
     preguntar si la app está instalada o se usa a menudo; Firefox pregunta
     una vez y recuerda la respuesta. No amplía el límite de 5 MB: protege
     lo que ya hay. Se pide en cada arranque mientras no esté concedido,
     porque las condiciones de Chrome cambian con el uso. ────────────── */
  function requestPersist() {
    if (!navigator.storage || !navigator.storage.persist) return;

    navigator.storage.persisted()
      .then(function (yes) { return yes || navigator.storage.persist(); })
      .catch(function () { /* sin permiso para preguntar: se queda como esté */ })
      .then(function () { UI.renderPersist(); });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    // Un service worker necesita origen seguro: abierto con file:// no aplica.
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;

    // Si ya había un service worker al cargar, el relevo puede pillar la
    // página a medias: el anterior sirve de su caché lo que ya ha pedido y
    // el nuevo borra esa caché, así que lo que falte se baja de la red ya
    // actualizado. Resultado: index.html de una versión y .js de otra, y la
    // app pintada sin manejadores. Recargar una vez al cambiar de dueño
    // deja el conjunto coherente.
    if (navigator.serviceWorker.controller) {
      let recargando = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (recargando) return;      // el evento puede llegar más de una vez
        recargando = true;
        window.location.reload();
      });
    }

    navigator.serviceWorker.register('sw.js').catch(function (err) {
      console.warn('Service worker no registrado:', err);
    });
  }

  /**
   * Si el arranque falla, una pantalla muerta parece pérdida de datos. Mejor
   * decir qué ha pasado, dejar claro que el almacén no se ha tocado y dar el
   * error listo para copiar.
   */
  function showStartupError(err) {
    // Que la pantalla de arranque no tape el error.
    const splash = document.getElementById('bootSplash');
    if (splash) splash.remove();
    const main = document.getElementById('main') || document.body;
    main.textContent = '';

    const box = document.createElement('div');
    box.className = 'fatal';

    const title = document.createElement('h1');
    title.className = 'fatal__title';
    title.textContent = 'La app no ha podido arrancar';

    const text = document.createElement('p');
    text.className = 'fatal__text';
    text.textContent = 'Tus hábitos siguen guardados: este fallo ocurre antes de ' +
                       'escribir nada. No borres los datos del navegador.';

    const pre = document.createElement('pre');
    pre.className = 'fatal__detail';
    pre.textContent = (err && (err.stack || err.message)) || String(err);

    box.appendChild(title);
    box.appendChild(text);
    box.appendChild(pre);
    main.appendChild(box);
  }

  /**
   * Avisa si el navegador ha mezclado versiones: un index.html de una y unos
   * .js de otra. Pasa al actualizar, porque el service worker sirve de su
   * caché lo que ya tiene y pide a la red lo que le falta, y el resultado
   * puede ser mitad y mitad.
   *
   * Antes eso dejaba la app pintada y muerta, sin decir nada. Ahora lo dice,
   * y con el arranque tolerante de UI.init() además sigue funcionando.
   */
  function checkBuildMatch() {
    const html = document.documentElement.dataset.build || null;
    const faltan = UI.getMissingIds();

    if (html === U.version && !faltan.length) return;

    console.error('Versiones descuadradas · index.html:', html, '· js:', U.version,
                  '· elementos que faltan:', faltan);

    UI.toast('El navegador ha mezclado versiones (' + (html || 'desconocida') +
             ' y ' + U.version + '). Recarga forzando: Ctrl + Mayús + R.',
             { type: 'error', icon: '⚠️', duration: 12000 });
  }

  function boot() {
    UI.init();
    S.load();
    S.subscribe(onStoreEvent);

    // El registro de ascensos nace aquí, no en el almacén: quien ya tenía
    // nivel antes de la 1.6.3 empieza a contar desde él, y así la primera
    // subida no rellena de golpe fechas que nunca se guardaron.
    const nivel = St.levelInfo(S.getGame().points).level;
    S.initLevelLogFrom(nivel);

    // Si el nivel que da la EXP va por delante del registro —la curva se
    // abarató en la 2.5.0 y la misma EXP vale más niveles—, los que faltan
    // se apuntan con fecha de hoy, una sola vez y sin una celebración por
    // cada uno. En un arranque normal no hay nada que apuntar.
    const saltados = S.recordLevelUp(nivel, today);

    UI.syncAccent(true);                  // el del rango o el elegido (2.10.4)
    renderAll();
    bind();
    loadTimer();
    if (timer) tickTimer();

    // El registro del Sistema arranca el 1 de enero de 2027 (2.10.1): el
    // primer día que toque, antes de cobrar nada, se apunta la EXP de partida.
    S.ensureLogStart();
    ensurePunishDay();                    // antes de contar fallos (2.11.0)
    // 2.19.0, una sola vez: reajuste de la ausencia y revisión del rango.
    const reajuste = runAbsenceFix();
    const rangoRetenido = migrateRank();
    migrateHistory();                     // 2.21.0: ascensos y rangos fieles a la realidad
    if (reajuste || rangoRetenido) UI.showSystemFix(reajuste, rangoRetenido);
    syncProgressState();
    syncEconomy();
    lockBuffs();                          // tras caducar castigos: Fatiga los mira (2.15.0)
    scheduleMidnight();
    // Racha en peligro (2.15.0): cada minuto con la app abierta y al volver a ella.
    setInterval(checkStreakWarn, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) checkStreakWarn(); });
    listenInstall();                     // antes del manifest: si no, el aviso puede perderse
    linkManifest();
    registerServiceWorker();
    requestPersist();

    const err = S.getLastError();
    if (err && err.type === 'corrupt') {
      UI.toast('Había datos dañados: se empezó de cero y se guardó una copia del original.',
               { type: 'error', icon: '⚠️' });
    } else if (err && err.type === 'unavailable') {
      UI.toast('El navegador bloquea el almacenamiento: los cambios no se guardarán.',
               { type: 'error', icon: '⚠️' });
    } else if (err && err.type === 'outdated') {
      UI.toast('Tus datos son de una versión más nueva de la app. Esta no guardará ' +
               'nada hasta que la cierres del todo y la vuelvas a abrir.',
               { type: 'error', icon: '⚠️', duration: 12000 });
    } else {
      // Solo si no hay ya un aviso más urgente en pantalla.
      checkBackupReminder();
    }

    if (saltados.length) {
      UI.toast('Curva de niveles nueva: tu EXP vale más y subes al nivel ' + nivel +
               ' (+' + saltados.length + '). Quedan apuntados en tus ascensos.',
               { type: 'achievement', icon: '⬆️', duration: 9000 });
    }

    checkYesterdayMark();

    // El último, porque es el que hay que ver aunque haya salido otro.
    checkBuildMatch();

    // Abriendo desde un atajo del icono se va directo a lo pedido, sin
    // pantalla de arranque ni ventana de misiones del día por delante.
    let atajo = false;
    try { atajo = !!new URLSearchParams(location.search).get('go'); } catch (e) { atajo = false; }

    // Pantalla de arranque (2.10.3); las misiones del día, cuando se quite.
    UI.runBootSplash(S.getSettings().bootSplash && !atajo, function () {
      if (atajo) return;
      setTimeout(function () {
        // Primero las novedades de la versión (2.10.6), después el resultado
        // de ayer y las misiones de hoy: las ventanas esperan su turno.
        UI.showUpdateNotes();
        maybeDailyMissions();
        checkStreakWarn();                // a la cola, tras las misiones del día
      }, 300);
    });

    openShortcut();
  }

  /* ── Atajos del icono (2.6.0) ─────────────────────────────
     Mantener pulsado el icono de la app instalada ofrece los atajos del
     manifest. Cada uno abre index.html?go=… y aquí se lleva a su sitio.
     Con lo que apunta oculto en Privacidad, se queda en Hoy sin más. ── */
  function openShortcut() {
    let go = null;
    try { go = new URLSearchParams(location.search).get('go'); } catch (e) { return; }
    if (!go) return;

    // Que recargar no repita el atajo.
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* da igual */ }

    const s = S.getSettings();
    if (go === 'plan') { showPlan(); return; }

    if (go === 'nota' && !s.hideNotes) {
      showNotes();
      focusSoon(UI.els.notesToday);
      return;
    }

    UI.setView('today');
    if (go === 'peso' && s.showWeight && !s.hideWeight) {
      focusSoon(UI.els.weightInput);
    } else if (go === 'fallo' && !s.hideAvoid) {
      // La primera tarjeta de un hábito a evitar que toque hoy.
      const card = U.$$('.habit-card', UI.els.habitList).filter(function (c) {
        const h = S.getHabit(c.dataset.id);
        return h && St.isAvoid(h);
      })[0];
      // Salto directo y no suave: el suave depende de que la pantalla se
      // esté pintando, y al abrir desde el icono a veces aún no.
      if (card) setTimeout(function () { card.scrollIntoView({ block: 'center' }); }, 150);
    }
  }

  function focusSoon(node) {
    setTimeout(function () {
      node.scrollIntoView({ block: 'center' });
      try { node.focus({ preventScroll: true }); } catch (e) { node.focus(); }
    }, 150);
  }

  function start() {
    try {
      boot();
    } catch (err) {
      console.error('Fallo al arrancar:', err);
      showStartupError(err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
