/* ============================================================
   store.js — Persistencia y CRUD. Única capa que habla con
   localStorage. No toca el DOM: notifica cambios por suscripción.
   ============================================================ */
window.HT = window.HT || {};

HT.store = (function () {
  'use strict';

  const U = HT.utils;

  const KEY = 'habitTracker.v1';
  const BACKUP_KEY = 'habitTracker.corrupt-backup';
  const VERSION = 26;
  const SLOTS = ['morning', 'afternoon', 'night'];
  const MAX_NAME = 40;
  /* Las notas ya no se cortan a 500: desde la 1.7.0 tienen sección propia y
     se escribe de verdad en ellas. El tope que queda no está para limitar lo
     que escribas —son unas 4.000 palabras por día— sino para que un pegado
     accidental de medio megabyte no se coma la cuota del navegador y deje sin
     poder guardar a todo lo demás. */
  const MAX_NOTE = 20000;
  const MAX_FREEZES = 4;
  const MAX_LEVEL_LOG = 200;
  const MAX_PAUSES = 40;
  const MAX_WEEK_PLANS = 600;       // unos once años de semanas planificadas
  const MAX_FREE_NOTES = 200;
  const MAX_FREE_TITLE = 60;

  /* Catálogos de las opciones con más de dos valores. Están aquí y no en el
     HTML para que el saneado y el desplegable no puedan discrepar. */
  // 'mini' (Muy compacto) llega en la 2.3.0 para el móvil.
  const CONTROLS = ['mini', 'compact', 'comfy', 'roomy'];
  const FONT_SIZES = ['small', 'normal', 'large', 'xlarge'];
  /* Cuántos hábitos hay que cumplir para que el día sostenga la racha.
     'half' y 'quarter' se calculan sobre los que tocaban ESE día: dos de
     nueve un miércoles y dos de tres un domingo no son el mismo esfuerzo. */
  const STREAK_GOALS = ['1', '2', '3', 'half', 'quarter'];
  // Segundos de la pantalla de arranque (2.10.4).
  const SPLASH_SECS = [2, 4, 6, 8];

  /* Misión de castigo (2.11.0). Cuántos hábitos a evitar fallados en el día
     la lanzan, cuánto dura, cuánto resta si no se cumple y los castigos. */
  const PUNISH_FROM = [1, 2, 3];
  const PUNISH_MINS = [10, 15, 30];
  const PUNISH_XP = [25, 50];
  const PUNISH_LIST = ['20 flexiones', '30 abdominales', '40 sentadillas', '60 segundos de plancha'];
  const PUNISH_STATUS = ['active', 'done', 'failed', 'cancelled'];
  const MAX_PUNISH_DAYS = 120;
  const MAX_FAILS = 99;      // tope de fallos apuntables en un día

  /* Tareas sueltas (2.14.0): cosas de una vez que dan algo de EXP sin ser un
     hábito ni contar para rachas, notas del día o HP/MP. Las que se quedan
     sin hacer pasan al día siguiente; las hechas se guardan 60 días. */
  const TASK_XP = 10;
  const TASK_DAY_CAP = 5;    // tareas al día que pagan EXP (no se puede farmear)
  const MAX_TASKS = 300;
  const MAX_TASK_TEXT = 80;
  const TASK_KEEP_DAYS = 60;

  /* Temas de acento (2.15.0): un color fijo para la app en las pestañas que
     elijas. 'none' deja el de siempre (el del rango o el de Preferencias).
     Los colores viven en ui.js; aquí solo se validan los nombres. */
  const ACCENT_THEMES = ['none', 'hunter', 'monarch', 'crimson', 'emerald', 'gold'];
  const THEME_TABS = ['today', 'week', 'notes', 'progress', 'settings'];
  // Estados alterados (2.15.0): los días fijados que se guardan.
  const MAX_BUFF_DAYS = 90;
  // Rivales (2.16.0): tú hace 30 días, 3 meses, 6 y 9.
  const RIVAL_DAYS = ['30', '90', '180', '270'];
  // 2.21.0: dificultades y duraciones de juramento posibles.
  const DIFFICULTIES = ['normal', 'dificil', 'pesadilla'];
  const OATH_DAYS = [7, 14, 21, 30, 60];

  /* Hora de cumplimiento (2.14.0): minuto del día en que se marcó cumplido,
     por hábito y día. Se guardan los últimos 120 días de cada uno. */
  const MAX_DONE_DAYS = 120;

  /* Misiones semanales (2.6.0). Los tipos y lo que mide cada uno están en
     stats.js; aquí solo se guarda qué eligió el usuario. */
  const MISSION_TYPES = ['habit_count', 'avoid_clean', 'cap_avg', 'perfect_days', 'log_all'];
  const MAX_MISSIONS = 3;
  const MAX_MISSION_WEEKS = 600;
  const MAX_LEDGER = 1000;   // apuntes por día o semana en los libros de EXP

  /* EXP que puede dar un hábito (2.7.0): las cuatro dificultades. 25 es la
     de siempre y la que vale si no se ha elegido otra. Los nombres viven en
     stats.js; aquí solo se valida el número. */
  const XP_TIERS = [10, 20, 25, 40, 50];     // 50 (Muy difícil) desde la 2.7.1
  const DEFAULT_HABIT_XP = 25;
  const MAX_XP_CHANGES = 50;

  /* Temporizador de un check (2.8.0): minutos que hay que aguantar para
     darlo por hecho. Hasta 10 horas, que ya es mucho para un hábito. */
  const MAX_TIMER = 600;

  /* Objetivos a largo plazo (2.8.0): "100 entrenos este año". */
  const MAX_GOALS = 30;
  const MAX_GOAL_AMOUNT = 1e9;

  /* Registro del Sistema (2.10.0): cada cambio de EXP con su motivo, más
     los ascensos, logros y objetivos. Unas 1.500 líneas son ~150 KB y
     cubren de sobra un año; las más viejas se van quitando. */
  const MAX_SYSLOG = 1500;
  // Empieza con el año: antes de esta fecha no se apunta nada (2.10.1).
  const SYSLOG_FROM = '2027-01-01';
  const SYSLOG_KINDS = ['habit', 'bonus', 'avoid', 'mission', 'penalty', 'refund', 'plan',
                        'level', 'rank', 'achievement', 'goal', 'start', 'reset', 'attr', 'punish', 'task', 'buff'];
  // Atributos y letras posibles (2.10.5): para guardar la mejor alcanzada.
  const ATTR_CODES = ['STR', 'VIT', 'AGI', 'INT', 'SEN'];
  const GRADES = 'EDCBAS';

  let state = null;
  let listeners = [];
  let lastError = null;      // lo consulta la UI tras arrancar
  let writable = true;       // false en modo incógnito con cuota bloqueada

  /* ── Estado inicial ───────────────────────────────────────── */

  /**
   * Los hábitos de partida se construyen con el MISMO saneado que los
   * guardados. Antes se armaban a mano aquí, con su propia lista de campos,
   * y eso se rompió en cuanto el esquema creció: `pauses` se añadió en la
   * 1.6.6 al saneado y no a esta función, así que una instalación nueva
   * nacía con hábitos sin ese campo y la app moría al arrancar.
   *
   * Con una sola definición de la forma de un hábito, añadir un campo no
   * puede volver a dejar fuera a los de partida.
   */
  function mkHabit(data, today) {
    return cleanHabit(Object.assign({ createdAt: today }, data));
  }

  /* Los dos hábitos a evitar que se añaden a todo el mundo, no solo a las
     instalaciones nuevas. El límite por defecto es 2: a partir de ahí el
     día se marca como crítico. Se edita desde el propio hábito. */
  const AVOID_SEED = [
    { name: 'Gula', icon: '🍔', color: '#f97316', type: 'avoid', category: 'evitar', limit: 1 },
    { name: 'Lujo', icon: '💸', color: '#eab308', type: 'avoid', category: 'evitar', limit: 1 },
    // Con límite de cantidad: el día está bien mientras no pases de 90 min.
    { name: 'Redes', icon: '📱', color: '#60a5fa', type: 'avoid', category: 'evitar',
      target: { amount: 90, unit: 'min', step: 15, entry: 'manual' } }
  ];

  /* Reparto por nombre de los hábitos que ya existían. Se compara sin
     tildes ni mayúsculas para que "Japonés" y "japones" caigan igual. */
  const CATEGORY_BY_NAME = {
    '10k pasos': 'fisico',
    'estiramientos': 'fisico',
    'entrenar': 'fisico',
    'dormir 7-9 horas': 'fisico',
    'ejercicio': 'fisico',
    'meditar': 'mental',
    'planificar el dia': 'mental',
    'planificar la semana': 'mental',
    'evitar pantallas': 'evitar',
    'pantallas antes de dormir': 'evitar',
    'evitar pantallas antes de dormir': 'evitar',
    'sin pantallas antes de dormir': 'evitar',
    'lectura': 'aprendizaje',
    'leer': 'aprendizaje',
    'japones': 'aprendizaje',
    'ajedrez': 'aprendizaje',
    'gula': 'evitar',
    'lujo': 'evitar'
  };

  function plainName(name) {
    return String(name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .trim();
  }

  function defaultState() {
    const today = U.todayKey();
    const habits = [
      // El total de pasos se escribe a mano (entry: 'manual'): nadie va a
      // pulsar "+" mil veces, el dato lo da el móvil de una pieza.
      mkHabit({ name: '10k pasos', icon: '🚶', color: '#3ddc97', category: 'fisico',
                type: 'quantity',
                target: { amount: 10000, unit: 'pasos', step: 1000, entry: 'manual' } }, today),
      mkHabit({ name: 'Estiramientos', icon: '🤸', color: '#22d3ee', category: 'fisico',
                type: 'check' }, today),
      mkHabit({ name: 'Lectura', icon: '📖', color: '#e879f9', category: 'aprendizaje',
                type: 'quantity', target: { amount: 10, unit: 'páginas', step: 1 } }, today),
      mkHabit({ name: 'Japonés', icon: '🇯🇵', color: '#fb7185', category: 'aprendizaje',
                type: 'check' }, today),
      mkHabit({ name: 'Ajedrez', icon: '♟️', color: '#a78bfa', category: 'aprendizaje',
                type: 'check' }, today),
      mkHabit({ name: 'Meditar', icon: '🧘', color: '#38bdf8', category: 'mental',
                type: 'check' }, today),
      // Una sola franja: sigue siendo una casilla, pero la tarjeta dice
      // "Noche" en lugar de un check mudo.
      mkHabit({ name: 'Planificar el día', icon: '🗒️', color: '#ffb454', category: 'mental',
                type: 'schedule', slots: ['night'] }, today),
      // "Planificar la semana" ya no es un hábito desde la 2.1.0: planificar
      // tiene su propia pestaña, se hace cualquier día y no da EXP.
      // Con franjas: se cumple por la mañana y por la noche, y cada una es
      // un fallo posible, así que el tope crítico sale de ellas (2).
      mkHabit({ name: 'Evitar pantallas', icon: '📵', color: '#94a3b8',
                category: 'evitar', type: 'avoid', slots: ['morning', 'night'] }, today),
      mkHabit({ name: 'Dormir 7-9 horas', icon: '😴', color: '#818cf8', category: 'fisico',
                type: 'check' }, today),
      mkHabit(AVOID_SEED[0], today),
      mkHabit(AVOID_SEED[1], today),
      mkHabit(AVOID_SEED[2], today)
    ];

    const training = mkHabit({ name: 'Entrenar', icon: '💪', color: '#f472b6',
                               category: 'fisico', type: 'check' }, today);
    habits.push(training);

    return {
      version: VERSION,
      settings: {
        // weekStart se queda en el estado porque medio código lo lee, pero
        // desde la 1.6.5 ya no es una opción: la semana empieza en lunes.
        weekStart: 1, accent: U.DEFAULT_ACCENT, notificationsEnabled: false,
        effects: true, controls: 'compact',
        theme: 'dark', fontSize: 'normal',
        hideDone: true, backupDays: 14,
        streakGoal: '2',
        showDayBar: true, showNotes: true, showFreeze: true, showWeight: true, showXp: true,
        sysSound: false, bootSplash: true, splashSecs: 4,
        sysTheme: true, sysBg: true, rankAccent: true, sysScan: true,
        streakPenalty: true,
        punishOn: true, punishFrom: 2, punishMins: 15, punishXp: 25, punishList: PUNISH_LIST.slice(),
        // Detalles del Sistema (2.12.0) y apartados fijados de Ajustes.
        habitRank: true, xpFly: true, countUp: true, manaDust: true, appBadge: true, newHabitWin: true,
        // 2.13.0: barras de HP/MP, castigo mayor y cada sonido por separado.
        hpMp: true, punishMajor: true,
        sndWake: true, sndWindows: true, sndStatus: true, sndLevel: true, sndHabit: true, sndPunish: true,
        pinnedFolds: [],
        // 2.14.0: cabecera que se encoge, rejilla mini y tareas sueltas en Hoy.
        shrinkHeader: true, miniGrid: false, showTasks: true,
        // 2.15.0: tema de acento y en qué pestañas, aviso de racha, HUD y estados.
        accentTheme: 'none', themeTabs: THEME_TABS.slice(),
        streakWarn: true, showHud: true, buffsOn: true,
        // 2.16.0: zona de penalización, aura del jugador y rivales.
        punishZone: true, aura: true, rivals: true,
        // 2.17.0: resurrección de racha.
        resurrect: true,
        // 2.18.0: rango de amenaza de los hábitos a evitar y ejército de sombras.
        threat: true, shadows: true,
        // 2.19.0: ventanas del Sistema apagadas (ids).
        winOff: [],
        // 2.21.0: dificultad del Sistema (normal | dificil | pesadilla).
        difficulty: 'normal',
        // 2.22.0: formato del Sistema. Todo apagado salvo la materialización.
        questView: false, sysIcons: false, sysFont: false, materialize: true,
        // 2.23.0: tu nombre de jugador, rareza de misión y apertura de portal.
        playerName: '', rarity: true, portal: true,
        hideWeight: false, hideAvoid: false, hideNotes: false,
        blankPenalty: true,
        weightGoal: null
      },
      habits: habits,
      logs: {},
      notes: {},
      frozen: {},
      weights: {},
      moods: {},
      freeNotes: [],
      plannedWeeks: {},
      planUnlocks: {},
      missions: {},
      goals: {},
      sysLog: {},
      punish: {},
      tasks: {},
      doneTimes: {},
      // El hábito que mide el atributo Fuerza en Progreso.
      trainingHabitId: training.id,
      game: {
        // Arranca a 0 a propósito: el logro "Coleccionista" premia crear
        // hábitos, y los de partida los regala la app, no los creas tú.
        points: 0, achievements: [], bestStreak: 0, habitsCreated: 0,
        avoidXpPaid: 0, lastExport: null, weekSummarySeen: null, levelLog: [], levelLogFrom: 0,
        freezes: 1, freezeWeek: U.toKey(U.startOfWeek(U.fromKey(today), 1)),
        missionPaid: {}, penalties: {}, penaltyFrom: today, attrBest: {},
        streakPenalties: {}, streakPenaltyFrom: today,
        dayBuffs: {}, warnSeen: null, rivalWeek: {}, resurrect: null, threat: {}, shadows: {},
        rankEarned: 'e', rankTrial: null, absenceFixPending: false,
        rankLog: [], oaths: {}, chronicle: [], evolveSeen: {}, modeWeek: null
      }
    };
  }

  /* ── Saneado ──────────────────────────────────────────────
     Los datos vienen de localStorage: son entrada externa y
     pueden estar corruptos o editados a mano. Todo lo que no
     encaje se descarta en lugar de romper la app. ─────────── */

  const HEX = /^#[0-9a-fA-F]{6}$/;

  function cleanName(value, fallback) {
    const name = typeof value === 'string' ? value.trim().slice(0, MAX_NAME) : '';
    return name || fallback;
  }

  function cleanHabit(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const name = cleanName(raw.name, '');
    if (!name) return null;

    const type = ['check', 'quantity', 'schedule', 'avoid'].indexOf(raw.type) >= 0 ? raw.type : 'check';

    /* Un hábito a evitar puede medirse de dos formas:
         · contando fallos (sin `target`): un fallo y el día está tocado;
         · con un límite diario de cantidad (con `target`): "no pasar de 90 min
           de redes". Ahí apuntas cuánto llevas, y solo pasarse es fallar.
       El segundo modo reutiliza `target` porque es el mismo dato que una
       meta de cantidad, solo que leído como techo en vez de como suelo. */
    const capped = type === 'avoid' && !!raw.target && typeof raw.target === 'object' &&
                   Number(raw.target.amount) > 0;

    let target = null;
    if (type === 'quantity' || capped) {
      const t = raw.target || {};
      const amount = Number(t.amount);
      const step = Number(t.step);
      target = {
        amount: isFinite(amount) && amount > 0 ? amount : 1,
        unit: typeof t.unit === 'string' && t.unit.trim() ? t.unit.trim().slice(0, 10) : 'ud',
        step: isFinite(step) && step > 0 ? step : 1,
        // Ausente en los datos anteriores: los hábitos que ya existían
        // siguen con sus botones + y −. Un límite se escribe siempre a mano:
        // el dato sale del móvil de una pieza, nadie va a pulsar "+" 90 veces.
        entry: capped || t.entry === 'manual' ? 'manual' : 'stepper'
      };
    }

    let slots = null;
    if (type === 'schedule') {
      slots = Array.isArray(raw.slots) ? raw.slots.filter(function (s) { return SLOTS.indexOf(s) >= 0; }) : [];
      if (!slots.length) slots = SLOTS.slice();
      slots.sort(function (a, b) { return SLOTS.indexOf(a) - SLOTS.indexOf(b); });
    } else if (type === 'avoid' && !capped && Array.isArray(raw.slots)) {
      // En un hábito a evitar las franjas son opcionales. Sin ellas se
      // cuentan fallos sueltos; con ellas, cada franja es un fallo posible.
      slots = raw.slots.filter(function (s) { return SLOTS.indexOf(s) >= 0; });
      slots.sort(function (a, b) { return SLOTS.indexOf(a) - SLOTS.indexOf(b); });
      if (!slots.length) slots = null;
    }

    let days = Array.isArray(raw.activeDays)
      ? raw.activeDays.map(Number).filter(function (d) { return d >= 0 && d <= 6; })
      : [];
    days = days.filter(function (d, i) { return days.indexOf(d) === i; }).sort();
    if (!days.length) days = [0, 1, 2, 3, 4, 5, 6];

    const rem = raw.reminder || {};

    // Tope de fallos del día. Solo significa algo en 'avoid' contado por
    // fallos: con límite de cantidad, el techo ya es el `target`.
    let limit = null;
    if (type === 'avoid' && !capped) {
      const n = Math.floor(Number(raw.limit));
      limit = isFinite(n) && n > 0 ? Math.min(n, MAX_FAILS) : 2;
    }

    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('h'),
      name: name,
      category: U.categoryById(raw.category) ? raw.category : null,
      limit: limit,
      // No se parte por code point: emojis como 🏔️ son dos unidades y
      // separarlas los degrada al glifo de texto.
      icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim().slice(0, 8) : '✨',
      color: HEX.test(raw.color) ? raw.color : U.DEFAULT_ACCENT,
      type: type,
      target: target,
      slots: slots,
      activeDays: days,
      reminder: {
        enabled: rem.enabled === true,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(rem.time) ? rem.time : '08:00'
      },
      createdAt: U.isValidKey(raw.createdAt) ? raw.createdAt : U.todayKey(),
      archived: raw.archived === true,
      pauses: cleanPauses(raw.pauses),
      // Días distintos para semanas concretas. null si no hay ninguna: es lo
      // que permite a activeDaysFor() saltarse la cuenta en el caso normal.
      weekPlan: cleanWeekPlan(raw.weekPlan),
      // EXP que da al cumplirlo (2.7.0). Los de evitar no la usan: pagan por
      // hitos. null = la de siempre (25).
      xp: type === 'avoid' ? null : cleanXpHistory(raw.xp),
      // Minutos del temporizador (v18). Solo en los check: en uno de
      // cantidad con minutos el temporizador ya sabe cuánto sumar.
      timer: type === 'check' ? cleanTimer(raw.timer) : null
    };
  }

  /** Minutos enteros de 1 a MAX_TIMER, o null si no tiene temporizador. */
  function cleanTimer(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Math.floor(Number(raw));
    return isFinite(n) && n >= 1 ? Math.min(n, MAX_TIMER) : null;
  }

  /**
   * Lo que da un hábito, con la fecha desde la que vale cada cambio:
   * [{ from, xp }], de la más antigua a la más reciente. Se guarda la
   * historia y no solo el valor para que desmarcar un día pasado devuelva
   * justo lo que dio ese día. Un cambio igual al valor anterior no aporta
   * nada y se descarta; si al final no queda ninguno, null.
   */
  function cleanXpHistory(raw) {
    if (!Array.isArray(raw)) return null;

    const porFecha = {};
    raw.forEach(function (e) {
      if (!e || !U.isValidKey(e.from) || XP_TIERS.indexOf(Number(e.xp)) < 0) return;
      porFecha[e.from] = Number(e.xp);
    });

    let previo = DEFAULT_HABIT_XP;
    const out = [];
    Object.keys(porFecha).sort().forEach(function (k) {
      if (porFecha[k] === previo) return;
      out.push({ from: k, xp: porFecha[k] });
      previo = porFecha[k];
    });
    return out.length ? out.slice(-MAX_XP_CHANGES) : null;
  }

  /** Lista de días de la semana (0 = domingo) sin repetidos y ordenada. */
  function cleanDays(raw) {
    if (!Array.isArray(raw)) return null;
    const days = raw.map(Number).filter(function (d) { return d >= 0 && d <= 6 && d === Math.floor(d); });
    return days.filter(function (d, i) { return days.indexOf(d) === i; }).sort();
  }

  /** El lunes de la semana de una fecha: la clave con la que se guarda un plan. */
  function weekKeyOf(dateKey) {
    return U.toKey(U.startOfWeek(U.fromKey(dateKey), 1));
  }

  /**
   * Plan por semanas: { lunes → días }. Solo valen claves que sean lunes, y
   * un plan vacío es válido —"esta semana no toca"—, así que no se descarta.
   * No se recorta por antigüedad salvo un tope muy alto: borrar el plan de
   * una semana pasada cambiaría qué días tocaban, y con ello sus rachas.
   */
  function cleanWeekPlan(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

    const keys = Object.keys(raw)
      .filter(function (k) { return U.isValidKey(k) && U.fromKey(k).getDay() === 1; })
      .sort()
      .slice(-MAX_WEEK_PLANS);

    const out = {};
    keys.forEach(function (k) {
      const days = cleanDays(raw[k]);
      if (days) out[k] = days;
    });
    return Object.keys(out).length ? out : null;
  }

  /**
   * Tramos de pausa. Cada uno es [from, to): `from` incluido, `to` excluido
   * —el día en que se reanudó— y `to: null` mientras siga en pausa.
   *
   * Se guardan los tramos pasados y no un simple "está en pausa" porque si
   * al reanudar se borrara el rastro, aquellos días volverían a contar como
   * fallados y la racha se rompería semanas después, sola.
   */
  function cleanPauses(raw) {
    if (!Array.isArray(raw)) return [];

    const out = [];

    raw.forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      if (!U.isValidKey(p.from)) return;

      const to = U.isValidKey(p.to) ? p.to : null;
      if (to !== null && to <= p.from) return;      // tramo vacío: no pasó nada

      const reason = U.pauseReasonById(p.reason) ? p.reason : 'otro';

      const entry = {
        from: p.from,
        to: to,
        reason: reason,
        note: cleanName(p.note, '').slice(0, 80)
      };
      // Los tramos de una ausencia programada llevan su id, que es lo que
      // los agrupa entre hábitos para listarla o cancelarla de una vez.
      if (typeof p.trip === 'string' && /^a_[\w-]{1,24}$/.test(p.trip) && to !== null) entry.trip = p.trip;
      out.push(entry);
    });

    out.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });

    // Como mucho un tramo abierto: dos pausas a la vez no significan nada y
    // harían imposible saber cuál reanudar. (Ya no tiene por qué ser el
    // último: una ausencia programada puede empezar después.)
    const abiertos = out.filter(function (p) { return p.to === null; });
    if (abiertos.length > 1) {
      abiertos.slice(0, -1).forEach(function (p) { p.to = abiertos[abiertos.length - 1].from; });
    }

    return out.filter(function (p) { return p.to === null || p.to > p.from; })
              .slice(-MAX_PAUSES);
  }

  /**
   * Semanas ya planificadas: { lunes → día en que se confirmó }. Una semana
   * confirmada queda bloqueada hasta que termina.
   */
  function cleanPlannedWeeks(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.keys(raw)
      .filter(function (k) { return U.isValidKey(k) && U.fromKey(k).getDay() === 1 && U.isValidKey(raw[k]); })
      .sort()
      .slice(-MAX_WEEK_PLANS)
      .forEach(function (k) { out[k] = raw[k]; });
    return out;
  }

  /**
   * Misiones aceptadas: { lunes → [misión] }, como mucho tres por semana.
   * Una misión es { type, habitId, target, from }: `from` es el día desde el
   * que cuenta —el de aceptarla, si fue a media semana—, para que elegir el
   * sábado "entrenar 2 veces" con las dos ya hechas no regale la EXP.
   * Si el hábito ya no existe o ya no es del tipo que pide la misión, se
   * descarta: medirla contra otra cosa daría un resultado inventado.
   */
  function cleanMissions(raw, byId) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

    Object.keys(raw)
      .filter(function (k) { return U.isValidKey(k) && U.fromKey(k).getDay() === 1 && Array.isArray(raw[k]); })
      .sort()
      .slice(-MAX_MISSION_WEEKS)
      .forEach(function (wk) {
        const list = raw[wk]
          .map(function (m) { return cleanMission(m, wk, byId); })
          .filter(Boolean)
          .slice(0, MAX_MISSIONS);
        if (list.length) out[wk] = list;
      });
    return out;
  }

  function cleanMission(m, weekKey, byId) {
    if (!m || typeof m !== 'object' || MISSION_TYPES.indexOf(m.type) < 0) return null;

    const conHabito = m.type === 'habit_count' || m.type === 'avoid_clean' || m.type === 'cap_avg';
    const habit = conHabito ? byId[m.habitId] : null;
    if (conHabito && !habit) return null;
    if (m.type === 'habit_count' && habit.type === 'avoid') return null;
    if (m.type === 'avoid_clean' && (habit.type !== 'avoid' || habit.target)) return null;
    if (m.type === 'cap_avg' && !(habit.type === 'avoid' && habit.target)) return null;

    const fin = U.addDaysKey(weekKey, 6);
    const from = U.isValidKey(m.from) && m.from >= weekKey && m.from <= fin ? m.from : weekKey;

    const n = Number(m.target);
    let target = isFinite(n) ? n : 0;
    if (m.type === 'cap_avg') {
      target = Math.round(Math.min(Math.max(target, 0), 100000) * 10) / 10;
      if (!(target > 0)) return null;
    } else if (m.type === 'log_all') {
      target = 0;                              // son todos los días que queden: no hay número
    } else {
      target = Math.min(Math.max(Math.floor(target), m.type === 'avoid_clean' ? 0 : 1), MAX_FAILS);
    }

    return { type: m.type, habitId: habit ? habit.id : null, target: target, from: from };
  }

  /** Libro de EXP por fecha: { día o lunes → cantidad }. */
  function cleanLedger(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw)
      .filter(function (k) { return U.isValidKey(k); })
      .sort()
      .slice(-MAX_LEDGER)
      .forEach(function (k) {
        const n = Math.floor(Number(raw[k]));
        if (isFinite(n) && n >= 0) out[k] = Math.min(n, 100000);
      });
    return out;
  }

  /** Normaliza el valor de un log según el tipo de hábito. */
  function cleanLogValue(habit, value) {
    if (habit.type === 'check') return value === true ? true : null;

    // 'avoid' guarda lo contrario que los demás: el número de fallos del
    // día, no un logro. El `true` de la versión anterior vale un fallo, así
    // que los datos viejos se leen solos sin migración aparte.
    if (habit.type === 'avoid') {
      // Con límite de cantidad se guarda lo que llevas (minutos, euros…),
      // no fallos. Cero vale lo mismo que no apuntar nada.
      if (habit.target) {
        const n = Number(value);
        return isFinite(n) && n > 0 ? Math.min(n, 100000) : null;
      }

      // Con franjas, el registro dice EN CUÁL se falló, igual que en
      // 'schedule' pero con el significado invertido.
      if (habit.slots) {
        if (!value || typeof value !== 'object') {
          // Formato anterior (true o número) sobre un hábito que ahora tiene
          // franjas. No se sabe en cuáles se falló, así que se reparten por
          // orden: así un "2" no pierde uno de sus dos fallos por el camino.
          const previo = value === true ? 1 : Math.floor(Number(value)) || 0;
          if (previo <= 0) return null;

          const repartido = {};
          habit.slots.slice(0, previo).forEach(function (s) { repartido[s] = true; });
          return repartido;
        }
        const out = {};
        habit.slots.forEach(function (s) { if (value[s] === true) out[s] = true; });
        return Object.keys(out).length ? out : null;
      }

      if (value === true) return 1;
      const fails = Math.floor(Number(value));
      return isFinite(fails) && fails > 0 ? Math.min(fails, MAX_FAILS) : null;
    }

    if (habit.type === 'quantity') {
      const n = Number(value);
      return isFinite(n) && n > 0 ? n : null;
    }

    if (!value || typeof value !== 'object') return null;
    const out = {};
    habit.slots.forEach(function (s) { if (value[s] === true) out[s] = true; });
    return Object.keys(out).length ? out : null;
  }

  /** Mapa fecha → valor, descartando fechas inválidas. */
  function cleanByDate(raw, mapValue) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;

    Object.keys(raw).forEach(function (dateKey) {
      if (!U.isValidKey(dateKey)) return;
      const v = mapValue(raw[dateKey]);
      if (v !== null) out[dateKey] = v;
    });
    return out;
  }

  /**
   * Historial de ascensos: un apunte por nivel, ordenado y sin repetidos.
   * De cada nivel se queda el primero que aparezca, porque lo que se guarda
   * es la primera vez que se llegó, no cada ida y vuelta.
   */
  function cleanLevelLog(raw) {
    if (!Array.isArray(raw)) return [];

    const vistos = {};
    const out = [];

    raw.forEach(function (entry) {
      if (!entry || typeof entry !== 'object') return;
      const level = Math.floor(Number(entry.level));
      if (!(level >= 1) || vistos[level]) return;
      if (!U.isValidKey(entry.date)) return;
      vistos[level] = true;
      out.push({ level: level, date: entry.date });
    });

    out.sort(function (a, b) { return a.level - b.level; });
    return out.slice(-MAX_LEVEL_LOG);   // si hay que recortar, sobran los niveles bajos
  }

  /**
   * Notas libres: las que no van atadas a un día (objetivos, listas…).
   * Ordenadas por última edición, la más reciente primero.
   */
  function cleanFreeNotes(raw) {
    if (!Array.isArray(raw)) return [];

    const vistos = {};
    const out = [];
    raw.forEach(function (n) {
      if (!n || typeof n !== 'object') return;
      const id = typeof n.id === 'string' && n.id ? n.id : U.uid('n');
      if (vistos[id]) return;

      const title = cleanName(n.title, '').slice(0, MAX_FREE_TITLE);
      const text = typeof n.text === 'string' ? n.text.slice(0, MAX_NOTE) : '';
      if (!title && !text.trim()) return;            // vacía: no hay nada que guardar

      vistos[id] = true;
      out.push({
        id: id, title: title, text: text,
        updated: typeof n.updated === 'number' && isFinite(n.updated) ? n.updated : 0
      });
    });

    out.sort(function (a, b) { return b.updated - a.updated; });
    return out.slice(0, MAX_FREE_NOTES);
  }

  /**
   * Un peso en kg, con un decimal. El rango es amplio a propósito: está para
   * descartar un 7 o un 720 tecleados por error, no para opinar del dato.
   */
  function cleanWeight(raw) {
    const n = Number(String(raw).replace(',', '.'));
    if (!isFinite(n) || n < 20 || n > 400) return null;
    return Math.round(n * 10) / 10;
  }

  /**
   * Un objetivo a largo plazo: llegar a `amount` con un hábito entre `from`
   * y `to` (los dos incluidos). Qué se cuenta depende del hábito y lo decide
   * stats.js; aquí solo se valida la forma. `doneAt` es el día en que se
   * celebró haberlo alcanzado, para no celebrarlo dos veces.
   */
  function cleanGoal(raw, byId) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.habitId !== 'string' || !byId[raw.habitId]) return null;
    if (!U.isValidKey(raw.from) || !U.isValidKey(raw.to) || raw.to < raw.from) return null;

    const amount = Math.round(Number(raw.amount) * 100) / 100;
    if (!isFinite(amount) || amount <= 0) return null;

    return {
      habitId: raw.habitId,
      amount: Math.min(amount, MAX_GOAL_AMOUNT),
      from: raw.from,
      to: raw.to,
      created: U.isValidKey(raw.created) ? raw.created : raw.from,
      doneAt: U.isValidKey(raw.doneAt) ? raw.doneAt : null
    };
  }

  function cleanGoals(raw, byId) {
    if (!isObj(raw)) return {};
    const out = {};
    Object.keys(raw)
      .filter(function (id) { return /^g_[\w-]{1,30}$/.test(id); })
      .map(function (id) { return { id: id, goal: cleanGoal(raw[id], byId) }; })
      .filter(function (x) { return x.goal; })
      .sort(function (a, b) { return a.goal.created < b.goal.created ? 1 : -1; })
      .slice(0, MAX_GOALS)
      .forEach(function (x) { out[x.id] = x.goal; });
    return out;
  }

  /**
   * Una línea del registro: { t (ms), d (día), k (tipo), xp, n (texto),
   * h (hábito, opcional: para ocultarla si el hábito está oculto) }.
   */
  function cleanLogEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const t = Number(raw.t);
    if (!isFinite(t) || t <= 0) return null;
    if (!U.isValidKey(raw.d) || SYSLOG_KINDS.indexOf(raw.k) < 0) return null;
    const xp = Math.round(Number(raw.xp) || 0);
    const out = {
      t: Math.round(t), d: raw.d, k: raw.k, xp: isFinite(xp) ? xp : 0,
      n: typeof raw.n === 'string' ? raw.n.slice(0, 120) : ''
    };
    if (typeof raw.h === 'string' && raw.h) out.h = raw.h;
    return out;
  }

  /** Lista de castigos: textos cortos, sin repetidos; vacía → la de fábrica. */
  function cleanPunishList(raw) {
    if (!Array.isArray(raw)) return PUNISH_LIST.slice();
    const vistos = {};
    const out = raw.map(function (x) { return typeof x === 'string' ? x.trim().slice(0, 40) : ''; })
      .filter(function (x) {
        if (!x || vistos[x.toLowerCase()]) return false;
        vistos[x.toLowerCase()] = true;
        return true;
      })
      .slice(0, 12);
    return out.length ? out : PUNISH_LIST.slice();
  }

  /** Una misión de castigo: { id, at, task, reps, deadline, status, xp }. */
  /** Apartados de Ajustes fijados (2.12.0): ids «set-…», sin repetir, como mucho 12. */
  function cleanPinnedFolds(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach(function (id) {
      if (typeof id === 'string' && /^set-[a-z]{2,20}$/.test(id) && out.indexOf(id) < 0 && out.length < 12) out.push(id);
    });
    return out;
  }

  function cleanPunishMission(m) {
    if (!isObj(m) || typeof m.id !== 'string' || !m.id) return null;
    const at = Number(m.at), deadline = Number(m.deadline);
    if (!isFinite(at) || !isFinite(deadline) || deadline <= at) return null;
    return {
      id: m.id.slice(0, 24),
      at: Math.round(at),
      // El castigo mayor (2.13.0) junta toda la lista: cabe más texto.
      task: typeof m.task === 'string' ? m.task.slice(0, m.major ? 240 : 60) : 'castigo',
      reps: Math.max(0, Math.round(Number(m.reps) || 0)),
      deadline: Math.round(deadline),
      status: PUNISH_STATUS.indexOf(m.status) >= 0 ? m.status : 'active',
      xp: Math.max(0, Math.round(Number(m.xp) || 0)),
      major: m.major === true             // castigo mayor por HP a cero (2.13.0)
    };
  }

  function cleanPunish(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).filter(U.isValidKey).sort().slice(-MAX_PUNISH_DAYS).forEach(function (k) {
      const d = raw[k];
      if (!isObj(d)) return;
      out[k] = {
        base: Math.max(0, Math.floor(Number(d.base) || 0)),
        list: (Array.isArray(d.list) ? d.list : []).map(cleanPunishMission).filter(Boolean).slice(0, 30)
      };
    });
    return out;
  }

  /**
   * Tareas sueltas: { id → { text, day, done, xp, t } }. `day` es el día en
   * que se apuntó, `done` el día en que se hizo (o null), `xp` lo que pagó
   * de verdad (0 si se pasó del tope del día), `t` el momento en que se creó.
   * Las hechas hace más de 60 días se van; como mucho 300, las más nuevas.
   */
  function cleanTasks(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    const desde = U.addDaysKey(U.todayKey(), -TASK_KEEP_DAYS);
    Object.keys(raw)
      .filter(function (id) { return /^k_[\w-]{1,30}$/.test(id) && isObj(raw[id]); })
      .map(function (id) {
        const x = raw[id];
        const text = typeof x.text === 'string' ? x.text.trim().slice(0, MAX_TASK_TEXT) : '';
        if (!text || !U.isValidKey(x.day)) return null;
        const done = U.isValidKey(x.done) ? x.done : null;
        return { id: id, v: {
          text: text, day: x.day, done: done,
          xp: done ? U.clamp(Math.round(Number(x.xp) || 0), 0, TASK_XP) : 0,
          t: Math.max(0, Math.round(Number(x.t) || 0))
        } };
      })
      .filter(function (x) { return x && !(x.v.done && x.v.done < desde); })
      .sort(function (a, b) { return b.v.t - a.v.t; })
      .slice(0, MAX_TASKS)
      .forEach(function (x) { out[x.id] = x.v; });
    return out;
  }

  /** Pestañas donde va el tema: solo las conocidas, sin repetir. Sin lista → todas. */
  function cleanThemeTabs(list) {
    if (!Array.isArray(list)) return THEME_TABS.slice();
    return THEME_TABS.filter(function (t) { return list.indexOf(t) >= 0; });
  }

  /**
   * Resurrección (2.17.0): { day, lost, from, status }. `day` es el día en que
   * se rompió la racha, `lost` los días que se perdieron, `from` el primero
   * de la misión y `status` active | done | failed | cancelled.
   */
  function cleanResurrect(raw) {
    if (!isObj(raw) || !U.isValidKey(raw.day) || !U.isValidKey(raw.from)) return null;
    return {
      day: raw.day,
      lost: Math.max(0, Math.floor(Number(raw.lost) || 0)),
      from: raw.from,
      status: ['active', 'done', 'failed', 'cancelled'].indexOf(raw.status) >= 0 ? raw.status : 'cancelled'
    };
  }

  /** [{ rank, date }]: cada rango confirmado y cuándo, sin repetir. */
  function cleanRankLog(raw) {
    if (!Array.isArray(raw)) return [];
    const vistos = {};
    return raw.filter(function (e) {
      if (!isObj(e) || typeof e.rank !== 'string' || !/^[a-z-]{1,10}$/.test(e.rank) || !U.isValidKey(e.date) || vistos[e.rank]) return false;
      vistos[e.rank] = true;
      return true;
    }).map(function (e) { return { rank: e.rank, date: e.date }; }).slice(-20);
  }

  /** Juramentos: id → { h, days, from, status, xp, at }. Los 40 más nuevos. */
  function cleanOaths(raw, byId) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).filter(function (id) { return /^o_[\w-]{1,30}$/.test(id) && isObj(raw[id]); })
      .map(function (id) { return { id: id, o: raw[id] }; })
      .filter(function (x) { return byId[x.o.h] && OATH_DAYS.indexOf(Number(x.o.days)) >= 0 && U.isValidKey(x.o.from); })
      .sort(function (a, b) { return a.o.from < b.o.from ? 1 : -1; })
      .slice(0, 40)
      .forEach(function (x) {
        out[x.id] = {
          h: x.o.h, days: Number(x.o.days), from: x.o.from,
          status: ['active', 'done', 'broken'].indexOf(x.o.status) >= 0 ? x.o.status : 'active',
          xp: Math.max(0, Math.round(Number(x.o.xp) || 0)),
          at: U.isValidKey(x.o.at) ? x.o.at : null
        };
      });
    return out;
  }

  /** Crónica: [{ d, k, t }], de la más vieja a la más nueva, como mucho 150. */
  function cleanChronicle(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (e) { return isObj(e) && U.isValidKey(e.d) && typeof e.t === 'string' && e.t; })
      .map(function (e) { return { d: e.d, k: typeof e.k === 'string' ? e.k.slice(0, 12) : 'misc', t: e.t.slice(0, 140) }; })
      .sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; })
      .slice(-150);
  }

  /** Evoluciones ofrecidas: hábito → racha (múltiplo de 60) en que se ofreció. */
  function cleanEvolveSeen(raw, byId) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).forEach(function (id) {
      const n = Math.floor(Number(raw[id]));
      if (byId[id] && n > 0) out[id] = n;
    });
    return out;
  }

  /** Nombre de jugador (2.23.0): texto corto, sin saltos ni símbolos raros. */
  function cleanPlayerName(v) {
    return typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20) : '';
  }

  /** Ids de ventanas del Sistema apagadas: cortos, sin repetir. */
  function cleanWinOff(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach(function (id) {
      if (typeof id === 'string' && /^[a-z]{3,20}$/.test(id) && out.indexOf(id) < 0 && out.length < 40) out.push(id);
    });
    return out;
  }

  /** { rank, from, tries }: la prueba hacia `rank`, que cuenta desde `from`. */
  function cleanRankTrial(raw) {
    if (!isObj(raw) || typeof raw.rank !== 'string' || !/^[a-z-]{1,10}$/.test(raw.rank) || !U.isValidKey(raw.from)) return null;
    return { rank: raw.rank, from: raw.from, tries: Math.max(1, Math.floor(Number(raw.tries) || 1)) };
  }

  function cleanThreat(raw, byId) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).forEach(function (id) {
      if (byId[id] && typeof raw[id] === 'string' && 'EDCBAS'.indexOf(raw[id]) >= 0 && raw[id].length === 1) out[id] = raw[id];
    });
    return out;
  }

  function cleanShadows(raw, byId) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).forEach(function (id) {
      const x = raw[id];
      if (!byId[id] || !isObj(x) || !U.isValidKey(x.at)) return;
      out[id] = {
        name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 24) : '',
        at: x.at,
        fallen: x.fallen === true
      };
    });
    return out;
  }

  /** { '30' | '90' | '180' | '270' → lunes }. */
  function cleanRivalWeek(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    RIVAL_DAYS.forEach(function (d) {
      if (U.isValidKey(raw[d])) out[d] = raw[d];
    });
    return out;
  }

  /** { día → { ids: ['disciplina', …], pct } }, los últimos 90 días. */
  function cleanDayBuffs(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).filter(U.isValidKey).sort().slice(-MAX_BUFF_DAYS).forEach(function (k) {
      const d = raw[k];
      if (!isObj(d)) return;
      out[k] = {
        ids: (Array.isArray(d.ids) ? d.ids : [])
          .filter(function (id) { return typeof id === 'string' && /^[a-z]{3,20}$/.test(id); })
          .slice(0, 8),
        pct: U.clamp(Math.round(Number(d.pct) || 0), -50, 50),
        // Dificultad de ese día (2.21.0): se fija con los estados.
        mode: DIFFICULTIES.indexOf(d.mode) >= 0 ? d.mode : 'normal'
      };
    });
    return out;
  }

  /** { hábito → { día → minuto (0-1439) } }, solo de hábitos que existen. */
  function cleanDoneTimes(raw, byId) {
    const out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).forEach(function (hid) {
      if (!byId[hid] || !isObj(raw[hid])) return;
      const dias = {};
      Object.keys(raw[hid]).filter(U.isValidKey).sort().slice(-MAX_DONE_DAYS).forEach(function (k) {
        const m = Math.round(Number(raw[hid][k]));
        if (isFinite(m) && m >= 0 && m < 1440) dias[k] = m;
      });
      if (Object.keys(dias).length) out[hid] = dias;
    });
    return out;
  }

  /** { STR: 'C', … }: solo códigos y letras conocidos. */
  function cleanAttrBest(raw) {
    const out = {};
    if (!isObj(raw)) return out;
    ATTR_CODES.forEach(function (c) {
      if (typeof raw[c] === 'string' && raw[c].length === 1 && GRADES.indexOf(raw[c]) >= 0) out[c] = raw[c];
    });
    return out;
  }

  /** Las MAX_SYSLOG líneas más recientes. */
  function cleanSysLog(raw) {
    if (!isObj(raw)) return {};
    const out = {};
    Object.keys(raw)
      .filter(function (id) { return /^l_[\w-]{1,30}$/.test(id); })
      .map(function (id) { return { id: id, e: cleanLogEntry(raw[id]) }; })
      // Lo apuntado antes de que empiece el registro (la 2.10.0 ya apuntaba)
      // se descarta: el registro arranca limpio el 1 de enero.
      .filter(function (x) { return x.e && U.toKey(new Date(x.e.t)) >= SYSLOG_FROM; })
      .sort(function (a, b) { return b.e.t - a.e.t; })
      .slice(0, MAX_SYSLOG)
      .forEach(function (x) { out[x.id] = x.e; });
    return out;
  }

  /** Ánimo de un día: un entero del 1 al 5, o null. */
  function cleanMood(raw) {
    const n = Number(raw);
    return n === Math.floor(n) && n >= 1 && n <= 5 ? n : null;
  }

  /**
   * Marca de un día: por qué no salió y si cuenta o no.
   *   reason — id del catálogo, o null si se salvó sin dar motivo
   *   note   — texto libre, solo tiene sentido con reason 'otro'
   *   skip   — true si ese día no cuenta para las rachas (cuesta comodín)
   */
  function cleanDayMark(raw) {
    if (raw === true) return { reason: null, note: '', skip: true };
    if (!raw || typeof raw !== 'object') return null;

    const reason = U.dayReasonById(raw.reason) ? raw.reason : null;
    const skip = raw.skip === true;

    // Sin motivo y sin salvar no hay nada que guardar.
    if (!reason && !skip) return null;

    const out = { reason: reason, note: cleanName(raw.note, '').slice(0, 80), skip: skip };
    // Salvado por una resurrección (2.17.0): no costó comodín, no lo devuelve.
    if (skip && raw.res === true) out.res = true;
    return out;
  }

  function cleanState(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('estado no es un objeto');

    const habits = (Array.isArray(raw.habits) ? raw.habits : [])
      .map(cleanHabit)
      .filter(Boolean);

    const byId = {};
    habits.forEach(function (h) { byId[h.id] = h; });

    // Logs: se descartan los de hábitos borrados y las fechas inválidas.
    const logs = {};
    const rawLogs = (raw.logs && typeof raw.logs === 'object') ? raw.logs : {};
    Object.keys(rawLogs).forEach(function (habitId) {
      const habit = byId[habitId];
      if (!habit) return;
      const kept = cleanByDate(rawLogs[habitId], function (v) { return cleanLogValue(habit, v); });
      if (Object.keys(kept).length) logs[habitId] = kept;
    });

    const s = raw.settings || {};
    const g = raw.game || {};
    const trainingId = raw.trainingHabitId || (raw.workout && raw.workout.linkedHabitId);
    const today = U.todayKey();

    return {
      version: VERSION,
      settings: {
        // Fijo en lunes desde la 1.6.5: dejó de ser una opción y ya no se
        // lee lo que hubiera guardado. Sigue en el estado porque lo usan el
        // calendario, la rejilla de la semana y media docena de cálculos.
        weekStart: 1,
        accent: HEX.test(s.accent) ? s.accent : U.DEFAULT_ACCENT,
        notificationsEnabled: s.notificationsEnabled === true,
        // Ausente en los datos de la v1: se activa por defecto.
        effects: s.effects !== false,
        controls: CONTROLS.indexOf(s.controls) >= 0 ? s.controls : 'compact',
        // Todos estos nacen en la 1.6.2. Cada uno cae del lado que deja la
        // app como estaba, para que actualizar no cambie nada sin pedirlo.
        theme: s.theme === 'light' ? 'light' : 'dark',
        fontSize: FONT_SIZES.indexOf(s.fontSize) >= 0 ? s.fontSize : 'normal',
        hideDone: s.hideDone !== false,
        // `showBadges` salió en la 2.2.1 con los distintivos: se descarta aquí.
        backupDays: [0, 7, 14, 30].indexOf(Number(s.backupDays)) >= 0
          ? Number(s.backupDays) : 14,
        streakGoal: STREAK_GOALS.indexOf(s.streakGoal) >= 0 ? s.streakGoal : '2',
        showDayBar: s.showDayBar !== false,
        // La EXP de cada tarjeta de Hoy (2.9.1): se ve salvo que se apague.
        showXp: s.showXp !== false,
        // Sonido de las ventanas del Sistema (2.9.4): apagado salvo que se encienda.
        sysSound: s.sysSound === true,
        // Pantalla de arranque del Sistema (2.10.3): encendida salvo que se apague.
        bootSplash: s.bootSplash !== false,
        // Estilo del Sistema (2.10.4): segundos de la pantalla de arranque y
        // tres interruptores, todos encendidos salvo que se apaguen.
        splashSecs: SPLASH_SECS.indexOf(Number(s.splashSecs)) >= 0 ? Number(s.splashSecs) : 4,
        sysTheme: s.sysTheme !== false,
        sysBg: s.sysBg !== false,
        rankAccent: s.rankAccent !== false,
        // Escaneo al cambiar de pantalla (2.10.5): encendido salvo que se apague.
        sysScan: s.sysScan !== false,
        // Restar EXP al perder la racha ◈ (2.10.6): activado salvo que se apague.
        streakPenalty: s.streakPenalty !== false,
        // Misión de castigo (2.11.0): activada salvo que se apague.
        punishOn: s.punishOn !== false,
        punishFrom: PUNISH_FROM.indexOf(Number(s.punishFrom)) >= 0 ? Number(s.punishFrom) : 2,
        punishMins: PUNISH_MINS.indexOf(Number(s.punishMins)) >= 0 ? Number(s.punishMins) : 15,
        punishXp: PUNISH_XP.indexOf(Number(s.punishXp)) >= 0 ? Number(s.punishXp) : 25,
        punishList: cleanPunishList(s.punishList),
        // Detalles del Sistema (2.12.0): encendidos salvo que se apaguen.
        habitRank: s.habitRank !== false,
        xpFly: s.xpFly !== false,
        countUp: s.countUp !== false,
        manaDust: s.manaDust !== false,
        appBadge: s.appBadge !== false,
        newHabitWin: s.newHabitWin !== false,
        // 2.13.0: encendidos salvo que se apaguen.
        hpMp: s.hpMp !== false,
        punishMajor: s.punishMajor !== false,
        sndWake: s.sndWake !== false,
        sndWindows: s.sndWindows !== false,
        sndStatus: s.sndStatus !== false,
        sndLevel: s.sndLevel !== false,
        sndHabit: s.sndHabit !== false,
        sndPunish: s.sndPunish !== false,
        // Apartados de Ajustes fijados arriba (2.12.0), en el orden en que se fijaron.
        pinnedFolds: cleanPinnedFolds(s.pinnedFolds),
        // 2.14.0: encogerse al bajar y las tareas, encendidos; la rejilla
        // mini, apagada salvo que se encienda.
        shrinkHeader: s.shrinkHeader !== false,
        miniGrid: s.miniGrid === true,
        showTasks: s.showTasks !== false,
        // 2.15.0: sin tema salvo que se elija; el resto, encendido.
        accentTheme: ACCENT_THEMES.indexOf(s.accentTheme) >= 0 ? s.accentTheme : 'none',
        themeTabs: cleanThemeTabs(s.themeTabs),
        streakWarn: s.streakWarn !== false,
        showHud: s.showHud !== false,
        buffsOn: s.buffsOn !== false,
        // 2.16.0: encendidos salvo que se apaguen.
        punishZone: s.punishZone !== false,
        aura: s.aura !== false,
        rivals: s.rivals !== false,
        resurrect: s.resurrect !== false,
        threat: s.threat !== false,
        shadows: s.shadows !== false,
        winOff: cleanWinOff(s.winOff),
        difficulty: DIFFICULTIES.indexOf(s.difficulty) >= 0 ? s.difficulty : 'normal',
        // 2.22.0: formato del Sistema, apagado salvo que se encienda; la
        // materialización, encendida salvo que se apague.
        questView: s.questView === true,
        sysIcons: s.sysIcons === true,
        sysFont: s.sysFont === true,
        materialize: s.materialize !== false,
        // 2.23.0: nombre (solo en este dispositivo y en tu copia), rareza y portal.
        playerName: cleanPlayerName(s.playerName),
        rarity: s.rarity !== false,
        portal: s.portal !== false,
        showNotes: s.showNotes !== false,
        showFreeze: s.showFreeze !== false,
        showWeight: s.showWeight !== false,
        // Privacidad (2.3.0): ocultan lo sensible en toda la app, no solo en
        // Hoy. Solo cambian lo que se ve; los datos se siguen guardando.
        hideWeight: s.hideWeight === true,
        hideAvoid: s.hideAvoid === true,
        hideNotes: s.hideNotes === true,
        // Restar EXP por día en blanco (2.6.0): activado salvo que se apague.
        blankPenalty: s.blankPenalty !== false,
        // Peso objetivo en kg, o null si no hay.
        weightGoal: s.weightGoal === null || s.weightGoal === undefined ? null : cleanWeight(s.weightGoal)
      },
      habits: habits,
      logs: logs,
      notes: cleanByDate(raw.notes, function (v) {
        return typeof v === 'string' && v.trim() ? v.slice(0, MAX_NOTE) : null;
      }),
      // Marcas de día. Hasta la v9 era `true` y punto; desde la v10 guarda
      // el motivo. El `true` antiguo se lee como "salvado sin motivo", que
      // es exactamente lo que significaba.
      frozen: cleanByDate(raw.frozen, cleanDayMark),
      // Peso por día, en kg. Ausente antes de la v11: empieza vacío.
      weights: cleanByDate(raw.weights, cleanWeight),
      // Ánimo del día (v17), de 1 (muy mal) a 5 (muy bien).
      moods: cleanByDate(raw.moods, cleanMood),
      freeNotes: cleanFreeNotes(raw.freeNotes),
      plannedWeeks: cleanPlannedWeeks(raw.plannedWeeks),
      // Semanas que ya usaron su único desbloqueo (v16): lunes → día en que
      // se desbloqueó. Misma forma que plannedWeeks.
      planUnlocks: cleanPlannedWeeks(raw.planUnlocks),
      // Ausente antes de la v15: sin misiones.
      missions: cleanMissions(raw.missions, byId),
      // Objetivos a largo plazo (v18): id → objetivo. Objeto y no lista para
      // que dos ventanas que tocan objetivos distintos no se pisen al mezclar.
      goals: cleanGoals(raw.goals, byId),
      // Registro del Sistema (v19): id → línea. Objeto y no lista, como los
      // objetivos, para que dos ventanas no se pisen las líneas al mezclar.
      sysLog: cleanSysLog(raw.sysLog),
      // Misiones de castigo (v20): día → { base, list }. `base` son los
      // hábitos a evitar ya fallados cuando se empezó a contar ese día (el de
      // la actualización, o al encender el interruptor): esos no castigan.
      punish: cleanPunish(raw.punish),
      // Tareas sueltas (v21): id → tarea. Objeto, como los objetivos, para
      // que dos ventanas no se pisen al mezclar.
      tasks: cleanTasks(raw.tasks),
      // Hora de cumplimiento (v21): hábito → { día → minuto del día }.
      doneTimes: cleanDoneTimes(raw.doneTimes, byId),
      // Hasta la v13 vivía en workout.linkedHabitId, junto a la tabla de
      // ejercicios. La tabla, las rutinas y las series se descartan aquí:
      // la sección salió en la 2.2.0 y el hábito es lo único que sigue.
      trainingHabitId: byId[trainingId] ? trainingId : null,
      game: {
        points: Math.max(0, Math.floor(Number(g.points) || 0)),
        achievements: Array.isArray(g.achievements)
          ? g.achievements.filter(function (a) { return typeof a === 'string'; })
          : [],
        bestStreak: Math.max(0, Math.floor(Number(g.bestStreak) || 0)),
        // Contador propio, no derivado de habits.length: cuenta los que ha
        // creado el usuario, que es lo que mide "Coleccionista".
        habitsCreated: Math.max(0, Math.floor(Number(g.habitsCreated) || 0)),
        // XP por hitos de malos hábitos ya cobrada. Ausente en datos
        // anteriores: empieza a 0 y solo puede subir.
        avoidXpPaid: Math.max(0, Math.floor(Number(g.avoidXpPaid) || 0)),
        // Pendiente de reajustar lo cobrado a la tabla nueva de hitos (2.7.0).
        // Lo pone la migración a la v16 y lo quita app.js al arrancar, porque
        // la cuenta necesita las rachas, que se calculan en stats.js.
        avoidXpRebase: g.avoidXpRebase === true,
        // Última copia exportada, para poder avisar cuando lleve tiempo.
        lastExport: U.isValidKey(g.lastExport) ? g.lastExport : null,
        // Lunes de la última semana cuyo resumen cerraste.
        weekSummarySeen: U.isValidKey(g.weekSummarySeen) ? g.weekSummarySeen : null,
        // El único dato de progresión que NO se deriva de la XP: la XP guarda
        // cuánta llevas, no cuándo la ganaste. Si se pierde este registro, las
        // fechas de los ascensos ya no se pueden reconstruir.
        levelLog: cleanLevelLog(g.levelLog),
        // Nivel desde el que el registro es fiable. `null` significa "sin
        // fijar": lo pone la app al arrancar con el nivel que ya tuviera el
        // usuario, para no inventar fechas de ascensos anteriores a la 1.6.3.
        levelLogFrom: g.levelLogFrom === null || g.levelLogFrom === undefined
          ? null : Math.max(0, Math.floor(Number(g.levelLogFrom) || 0)),
        freezes: U.clamp(Math.floor(Number(g.freezes) || 0), 0, MAX_FREEZES),
        // Desde la 1.6.1 los comodines son semanales, así que se guarda el
        // lunes de la semana y no el mes. Quien venga del formato viejo
        // empieza a contar desde esta semana, sin regalo ni castigo.
        freezeWeek: U.isValidKey(g.freezeWeek) ? g.freezeWeek : today,
        // EXP de misiones ya cobrada, por semana. Igual que avoidXpPaid: se
        // paga la diferencia entre lo que toca y lo cobrado, en los dos
        // sentidos, y así nunca se cobra dos veces.
        missionPaid: cleanLedger(g.missionPaid),
        // EXP restada por días en blanco, por día: lo que se quitó de verdad
        // (puede ser menos de 25 si no había de dónde), para devolver eso
        // mismo si el día se rellena.
        penalties: cleanLedger(g.penalties),
        // Desde qué día cuenta la penalización. Quien actualiza empieza hoy:
        // no se cobran días en blanco anteriores a que existiera.
        penaltyFrom: U.isValidKey(g.penaltyFrom) ? g.penaltyFrom : today,
        // La mejor letra alcanzada por cada atributo (2.10.5). Solo sube: así
        // un atributo que baila entre 59 y 60 no anuncia la B cada dos días.
        attrBest: cleanAttrBest(g.attrBest),
        // Penalización por perder la racha ◈ (2.10.6): lo restado de verdad
        // por cada día en que se rompió, para devolverlo si el día se arregla,
        // y desde cuándo cuenta (no se cobran rachas rotas de antes).
        streakPenalties: cleanLedger(g.streakPenalties),
        streakPenaltyFrom: U.isValidKey(g.streakPenaltyFrom) ? g.streakPenaltyFrom : today,
        // Estados alterados (2.15.0): día → { ids, pct }. Se fijan al empezar
        // el día con lo que pasó el anterior y ya no cambian: así desmarcar un
        // hábito devuelve justo lo que dio.
        dayBuffs: cleanDayBuffs(g.dayBuffs),
        // Día en que ya saltó el aviso de racha en peligro (2.15.0).
        warnSeen: U.isValidKey(g.warnSeen) ? g.warnSeen : null,
        // Rivales (2.16.0): por cada rival (días atrás), el lunes de la semana
        // en que ya se celebró haberlo superado, para no repetirlo.
        rivalWeek: cleanRivalWeek(g.rivalWeek),
        // Resurrección de racha (2.17.0): la misión en curso o la última.
        resurrect: cleanResurrect(g.resurrect),
        // Rango de amenaza (2.18.0): hábito a evitar → última letra vista.
        threat: cleanThreat(g.threat, byId),
        // Ejército de sombras (2.18.0): hábito → { name, at, fallen }.
        shadows: cleanShadows(g.shadows, byId),
        // Prueba de ascenso (2.19.0): el rango ya validado (null = sin fijar
        // todavía: lo fija app.js al actualizar) y la prueba en curso.
        rankEarned: typeof g.rankEarned === 'string' && /^[a-z-]{1,10}$/.test(g.rankEarned) ? g.rankEarned : null,
        rankTrial: cleanRankTrial(g.rankTrial),
        // Reajuste único de la ausencia en curso al actualizar a la 2.19.0.
        absenceFixPending: g.absenceFixPending === true,
        // 2.21.0. Rangos confirmados con su fecha (null = por rellenar desde
        // el registro de niveles: lo hace app.js), juramentos, crónica,
        // evoluciones ofrecidas y la semana en que se cambió la dificultad.
        rankLog: g.rankLog === null || g.rankLog === undefined ? null : cleanRankLog(g.rankLog),
        oaths: cleanOaths(g.oaths, byId),
        chronicle: g.chronicle === null || g.chronicle === undefined ? null : cleanChronicle(g.chronicle),
        evolveSeen: cleanEvolveSeen(g.evolveSeen, byId),
        modeWeek: U.isValidKey(g.modeWeek) ? g.modeWeek : null
      }
    };
  }

  /**
   * Un comodín por semana, hasta el tope. Se cuentan las semanas pasadas y no
   * solo "ha cambiado la semana": si no abres la app en un mes, recuperas los
   * cuatro de golpe en vez de uno.
   */
  function refillFreezes() {
    const week = U.toKey(U.startOfWeek(new Date(), state.settings.weekStart));
    const last = state.game.freezeWeek;

    if (!U.isValidKey(last)) { state.game.freezeWeek = week; return; }

    const semanas = Math.floor(U.daysBetween(last, week) / 7);
    if (semanas <= 0) return;

    state.game.freezeWeek = week;
    state.game.freezes = Math.min(MAX_FREEZES, state.game.freezes + semanas);
  }

  /**
   * Migración a la v3: quien ya usaba la app no tenía hábito de entreno.
   * (La v3 también traía la tabla de ejercicios, que salió en la 2.2.0.)
   */
  function migrateToWorkout() {
    if (!state.trainingHabitId) {
      const training = mkHabit(
        { name: 'Entrenar', icon: '💪', color: '#f472b6', type: 'check' }, U.todayKey()
      );
      state.habits.push(training);
      state.game.habitsCreated++;
      state.trainingHabitId = training.id;
    }
  }

  /**
   * Migración a la v4: reparte por categorías lo que ya existía y añade los
   * dos hábitos a evitar. Solo rellena huecos — una categoría ya elegida a
   * mano no se pisa, y un hábito que ya exista por nombre no se duplica.
   */
  function migrateToCategories() {
    state.habits.forEach(function (h) {
      if (h.category) return;
      // Sin nombre conocido, un hábito a evitar cae en su categoría y el
      // resto se queda sin clasificar antes que clasificarse mal.
      h.category = CATEGORY_BY_NAME[plainName(h.name)] ||
                   (h.type === 'avoid' ? 'evitar' : null);
    });

    const existentes = state.habits.map(function (h) { return plainName(h.name); });

    AVOID_SEED.forEach(function (seed) {
      if (existentes.indexOf(plainName(seed.name)) >= 0) return;
      state.habits.push(mkHabit(seed, U.todayKey()));
    });
  }

  /**
   * Migración a la v5: el hábito de las pantallas pasa a llamarse "Evitar
   * pantallas", se muda a la categoría de evitar y gana las dos franjas.
   * Se busca por nombre y solo se toca lo que sigue con el valor anterior,
   * para no pisar un cambio hecho a mano.
   */
  function migrateToScreenSlots() {
    const viejos = ['pantallas antes de dormir', 'sin pantallas antes de dormir',
                    'evitar pantallas antes de dormir'];

    state.habits.forEach(function (h) {
      if (h.type !== 'avoid' || viejos.indexOf(plainName(h.name)) < 0) return;
      h.name = 'Evitar pantallas';
      h.category = 'evitar';
      if (!h.slots) h.slots = ['morning', 'night'];

      // El saneado corrió antes de que existieran las franjas, así que el
      // histórico sigue como booleano o número. Se reconvierte aquí para
      // que el recuento y las fichas de la tarjeta no discrepen ni un solo
      // arranque.
      const logs = state.logs[h.id];
      if (!logs) return;

      Object.keys(logs).forEach(function (key) {
        const limpio = cleanLogValue(h, logs[key]);
        if (limpio === null) delete logs[key];
        else logs[key] = limpio;
      });
    });
  }

  /**
   * Migración a la v6: bandera para Japonés y tolerancia cero en Gula y Lujo.
   * Solo se toca lo que sigue con el valor anterior, para no pisar un icono
   * o un límite cambiados a mano.
   */
  function migrateSeedTweaks() {
    state.habits.forEach(function (h) {
      const nombre = plainName(h.name);
      if (nombre === 'japones' && h.icon === '🗾') h.icon = '🇯🇵';
      if (h.type === 'avoid' && h.limit === 2 &&
          (nombre === 'gula' || nombre === 'lujo')) h.limit = 1;
    });
  }

  /**
   * Migración a la v8: cambian dos valores de fábrica —controles compactos y
   * apartar los cumplidos—, y un predeterminado nuevo no alcanza a quien ya
   * tiene el viejo escrito en su almacén. Se aplica una sola vez; a partir de
   * ahí manda lo que elija el usuario en Ajustes.
   */
  function migrateNewDefaults() {
    state.settings.controls = 'compact';
    state.settings.hideDone = true;
  }

  /**
   * Migración a la v11: "Redes" entra como hábito de partida. A quien ya
   * tiene la app se le añade una vez, salvo que ya tenga uno con ese nombre
   * —creado a mano, archivado o como sea—, para no duplicarlo.
   * No suma a `habitsCreated`: lo regala la app, no lo has creado tú.
   */
  function migrateAddRedes() {
    const existe = state.habits.some(function (h) { return plainName(h.name) === 'redes'; });
    if (existe) return;
    state.habits.push(mkHabit(AVOID_SEED[2], U.todayKey()));
  }

  /**
   * Migración a la v13: "Planificar la semana" deja de ser un hábito, porque
   * planificar ya tiene su pestaña. Se ARCHIVA, no se borra: su histórico se
   * conserva y se puede restaurar o eliminar desde Ajustes. Se reconoce por
   * el nombre, sin tildes ni mayúsculas.
   */
  function migrateDropPlanner() {
    state.habits.forEach(function (h) {
      if (!h.archived && plainName(h.name) === 'planificar la semana') h.archived = true;
    });
  }

  /* ── Carga y guardado ─────────────────────────────────────── */

  /** Deja en `state` unos datos leídos del almacén, saneados y migrados. */
  function adopt(parsed) {
    const incoming = Math.floor(Number(parsed && parsed.version)) || 1;

    state = cleanState(parsed);
    refillFreezes();
    if (incoming < 3) migrateToWorkout();
    if (incoming < 4) migrateToCategories();
    if (incoming < 5) migrateToScreenSlots();
    if (incoming < 6) migrateSeedTweaks();
    if (incoming < 8) migrateNewDefaults();
    if (incoming < 11) migrateAddRedes();
    if (incoming < 13) migrateDropPlanner();
    // v16: los hitos de evitar pasan de 50/150/400 a 50/100/200.
    if (incoming < 16) state.game.avoidXpRebase = true;
    // v20 (2.11.0): llegan los sonidos de verdad del Sistema; el usuario los
    // pidió, así que el sonido se enciende una vez. Se puede apagar en Ajustes.
    if (incoming < 20) state.settings.sysSound = true;
    // v25 (2.19.0): la ausencia en curso se reajusta una vez (lo hace app.js)
    // y el rango se revisa para la prueba de ascenso (rankEarned null).
    if (incoming < 25) { state.game.absenceFixPending = true; state.game.rankEarned = null; }
    // v26 (2.21.0): historial de rangos y crónica se rellenan desde lo que hay.
    if (incoming < 26) { state.game.rankLog = null; state.game.chronicle = null; }
  }

  /** La primera línea del registro: cuánta EXP había al empezar. */
  function logStart(points) {
    const t = Math.max(Date.now(), lastLogT + 1);
    lastLogT = t;
    state.sysLog['l_' + t.toString(36) + 'start'] = {
      t: t, d: U.todayKey(), k: 'start', xp: 0,
      n: 'Empieza el registro · ' + points + ' EXP acumulada hasta hoy'
    };
  }

  /**
   * Abre el registro el primer día que toca (el 1 de enero de 2027, o el
   * primero en que se abra la app desde entonces). Lo llama app.js al
   * arrancar y al cambiar de día, antes de cobrar nada.
   */
  function ensureLogStart() {
    if (!writable || U.todayKey() < SYSLOG_FROM || Object.keys(state.sysLog).length) return;
    logStart(state.game.points);
    save();
  }

  function load() {
    lastError = null;
    let raw = null;

    try {
      raw = localStorage.getItem(KEY);
    } catch (err) {
      // Safari en privado, cookies bloqueadas: la app sigue en memoria.
      console.warn('localStorage no accesible:', err);
      lastError = { type: 'unavailable' };
      writable = false;
      state = defaultState();
      return state;
    }

    if (!raw) {
      state = defaultState();
      save();
      return state;
    }

    try {
      const parsed = JSON.parse(raw);
      adopt(parsed);
      disk = raw;

      // Guardado por una versión más nueva de la app (otra ventana ya
      // actualizada): esta se ve, pero no escribe, o borraría lo que no conoce.
      if ((Math.floor(Number(parsed && parsed.version)) || 1) > VERSION) {
        writable = false;
        lastError = { type: 'outdated' };
        return state;
      }
      save();
    } catch (err) {
      console.error('Datos corruptos en localStorage:', err);
      // Se conserva el original por si el usuario quiere recuperarlo a mano.
      try { localStorage.setItem(BACKUP_KEY, raw); } catch (e) { /* sin espacio: se pierde */ }
      lastError = { type: 'corrupt' };
      state = defaultState();
      save();
    }
    return state;
  }

  /* ── Varias ventanas a la vez ─────────────────────────────
     La app instalada y una pestaña del navegador comparten el almacén.
     Hasta la 2.3.3 cada ventana guardaba su copia entera sin mirar, y la
     que llevaba rato abierta pisaba, al recargarse o cerrarse, lo apuntado
     en la otra: el fallo desaparecía "solo".

     Ahora cada ventana recuerda qué había en el almacén la última vez que
     leyó o escribió (`disk`). Si al guardar sigue igual, escribe sin más.
     Si otra ventana lo ha cambiado, se queda con lo de la otra y pone encima
     solo lo que ha cambiado aquí. Y no espera a guardar: en cuanto otra
     ventana escribe, o al volver a esta, se trae lo nuevo. ───────────── */

  let disk = null;           // el texto del almacén tal como lo vio esta ventana
  let pending = false;       // hay cambios de aquí sin escribir

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  function same(a, b) {
    if (a === b) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    return ka.every(function (k) { return same(a[k], b[k]); });
  }

  /**
   * Mezcla a tres bandas. `base` es lo que había, `mine` lo de esta ventana y
   * `theirs` lo que ha guardado otra. Lo que solo ha cambiado un lado gana; si
   * han cambiado los dos el mismo dato, gana esta ventana, que es la que
   * guarda ahora. Los objetos se mezclan clave a clave —así un registro de
   * Gula aquí y uno de Lectura allí sobreviven los dos—; las listas, enteras.
   * `undefined` es "no existe", y así borrar también cuenta como cambio.
   */
  function merge3(base, mine, theirs) {
    if (same(mine, base)) return theirs;
    if (same(theirs, base)) return mine;
    if (!isObj(mine) || !isObj(theirs)) return mine;

    const b = isObj(base) ? base : {};
    const out = {};
    Object.keys(Object.assign({}, b, mine, theirs)).forEach(function (k) {
      const v = merge3(b[k], mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }

  /**
   * Si otra ventana ha guardado desde la última vez, trae lo suyo mezclado
   * con lo pendiente de aquí. Devuelve true si ha cambiado algo.
   */
  function syncFromDisk() {
    if (!writable || disk === null) return false;

    let current;
    try { current = localStorage.getItem(KEY); } catch (e) { return false; }
    if (current === null || current === disk) return false;

    let parsed;
    try { parsed = JSON.parse(current); } catch (e) { return false; }   // dañado: manda lo de aquí
    if (!isObj(parsed)) return false;

    // Otra ventana ya va con una versión más nueva: esta no sabría guardar sus
    // datos sin perder lo que no conoce. Deja de escribir y pide recargar.
    if ((Math.floor(Number(parsed.version)) || 1) > VERSION) {
      writable = false;
      scheduleWrite.cancel();
      emit('outdated');
      return false;
    }

    const base = JSON.parse(disk);
    const mine = JSON.parse(JSON.stringify(state));
    adopt(parsed);
    const theirs = state;
    const merged = merge3(base, mine, theirs);

    // La EXP se suma, no se elige: si aquí ganaste 10 y allí 20, son 30.
    if (isObj(merged.game) && base.game && mine.game) {
      merged.game.points = Math.max(0, theirs.game.points + mine.game.points - base.game.points);
    }

    state = cleanState(merged);
    disk = current;
    emit('state:replace');
    return true;
  }

  function writeNow(force) {
    if (!writable) return false;
    try {
      // Reemplazar todo (importar, restablecer) no mezcla: es lo que se pide.
      if (!force) syncFromDisk();
      if (!writable) return false;
      const json = JSON.stringify(state);
      localStorage.setItem(KEY, json);
      disk = json;
      pending = false;
      return true;
    } catch (err) {
      console.error('No se pudo guardar:', err);
      lastError = { type: err.name === 'QuotaExceededError' ? 'quota' : 'write' };
      emit('error');
      return false;
    }
  }

  /* Tope de localStorage por origen en Chrome, Firefox y Safari: 5 MiB,
     contados en caracteres (claves incluidas). Ojo: el origen es
     alexlobar.github.io entero, así que se reparte con las demás apps
     publicadas ahí. */
  const STORAGE_MAX = 5 * 1024 * 1024;

  /**
   * Cuánto ocupa el almacenamiento, en caracteres (≈ bytes: el JSON es casi
   * todo ASCII). `mine` es el estado tal como se guarda más la copia de
   * rescate; se mide el estado en memoria y no lo escrito, para que una
   * escritura pendiente no falsee la cifra. `others` es lo que ocupan otras
   * apps del mismo origen, que restan del mismo tope.
   */
  function storageUse() {
    let mine = KEY.length + JSON.stringify(state).length;
    let others = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k === KEY) continue;
        const size = k.length + (localStorage.getItem(k) || '').length;
        if (k === BACKUP_KEY) mine += size;
        else others += size;
      }
    } catch (e) { /* sin acceso al almacenamiento: solo cuenta el estado */ }
    return { mine: mine, others: others, max: STORAGE_MAX };
  }

  // Marcar hábitos genera ráfagas de escrituras (el stepper y las notas,
  // sobre todo): se agrupan para no serializar el estado en cada pulsación.
  const scheduleWrite = U.debounce(writeNow, 180);

  function save(immediate, force) {
    pending = true;
    if (immediate) { scheduleWrite.cancel(); return writeNow(force); }
    scheduleWrite();
    return true;
  }

  /** Escribe ya lo pendiente. Sin nada pendiente no toca el almacén. */
  function flush() {
    if (pending) save(true);
  }

  // Cerrar la pestaña con una escritura pendiente perdería el último check.
  // Esconderla también cuenta: Android puede cerrar una app de fondo sin
  // avisar con `pagehide`.
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  // Otra ventana acaba de guardar: se trae lo suyo al momento. Si aquí había
  // algo a medio escribir, la mezcla lo conserva y se guarda enseguida.
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY || e.newValue === null) return;
    if (syncFromDisk() && pending) save();
  });

  // El móvil congela las ventanas de fondo y pueden perderse ese aviso: al
  // volver a esta se comprueba igualmente.
  function syncOnReturn() {
    if (document.hidden) return;
    if (syncFromDisk() && pending) save();
  }
  document.addEventListener('visibilitychange', syncOnReturn);
  window.addEventListener('pageshow', syncOnReturn);

  /* ── Suscripción ──────────────────────────────────────────── */

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (l) { return l !== fn; });
    };
  }

  function emit(event, payload) {
    listeners.forEach(function (fn) {
      try { fn(event, payload); } catch (err) { console.error('Listener falló:', err); }
    });
  }

  /** Persiste y avisa a la UI. */
  function commit(event, payload) {
    absentCache = null;                   // una ausencia nueva o cancelada cambia los días
    save();
    emit(event || 'change', payload);
  }

  /* ── Lectura: hábitos ─────────────────────────────────────── */

  function getState() { return state; }
  function getSettings() { return state.settings; }
  function getGame() { return state.game; }
  function getLastError() { return lastError; }

  function getHabits(includeArchived) {
    return includeArchived
      ? state.habits.slice()
      : state.habits.filter(function (h) { return !h.archived; });
  }

  function getArchivedHabits() {
    return state.habits.filter(function (h) { return h.archived; });
  }

  function getHabit(id) {
    return state.habits.filter(function (h) { return h.id === id; })[0] || null;
  }

  /** Hábitos que "tocan" ese día según sus días activos. */
  function getHabitsForDate(dateKey) {
    const dow = U.fromKey(dateKey).getDay();
    return getHabits().filter(function (h) {
      return activeDaysFor(h, dateKey).indexOf(dow) >= 0 && h.createdAt <= dateKey &&
             !isPausedOn(h, dateKey);
    });
  }

  /* ── Plan semanal ─────────────────────────────────────────
     Un hábito tiene sus días de siempre (`activeDays`) y, si quieres,
     días distintos para semanas concretas (`weekPlan`). Esta es la ÚNICA
     pregunta que hace el resto de la app sobre qué días toca: la
     usan getHabitsForDate() y St.isActiveOn(), y de ellas dependen la
     tarjeta, el porcentaje del día, las rachas, la rejilla y la EXP.
     ──────────────────────────────────────────────────────── */

  function activeDaysFor(habit, dateKey) {
    if (!habit.weekPlan) return habit.activeDays;       // el caso normal, sin cuentas
    const plan = habit.weekPlan[weekKeyOf(dateKey)];
    return plan || habit.activeDays;
  }

  /** Las semanas que se pueden planificar: la que está en curso y la siguiente. */
  function planWeeks() {
    const actual = weekKeyOf(U.todayKey());
    return [actual, U.addDaysKey(actual, 7)];
  }

  function isWeekLocked(weekKey) {
    return !!state.plannedWeeks[weekKey];
  }

  function weekPlannedOn(weekKey) {
    return state.plannedWeeks[weekKey] || null;
  }

  /**
   * Los días que pide `days`, salvo en lo que ya pasó: ahí se queda lo que
   * tocaba. Quitar un día pasado borraría un fallo de tus rachas a
   * posteriori. Hoy sí se puede cambiar, porque se empieza cuando se quiera
   * y "cuando se quiera" puede ser hoy.
   */
  function lockPastDays(habit, weekKey, days) {
    const hoy = U.todayKey();
    const antes = activeDaysFor(habit, weekKey);
    let nuevo = cleanDays(days) || [];

    for (let i = 0; i < 7; i++) {
      const key = U.addDaysKey(weekKey, i);
      if (key >= hoy) continue;
      const dow = U.fromKey(key).getDay();
      const estaba = antes.indexOf(dow) >= 0;
      if (estaba && nuevo.indexOf(dow) < 0) nuevo.push(dow);
      if (!estaba) nuevo = nuevo.filter(function (d) { return d !== dow; });
    }
    return cleanDays(nuevo);
  }

  /**
   * Confirma el plan de una semana y la BLOQUEA hasta que termina. `draft`
   * es { hábito → días }; los que no vengan se quedan con lo que tocaba.
   *
   * Se guarda cada hábito explícitamente, aunque coincida con sus días de
   * siempre: si luego editas esos días, una semana ya bloqueada no debe
   * cambiar por detrás. Devuelve lo necesario para deshacerlo.
   */
  function confirmWeekPlan(weekKey, draft) {
    if (planWeeks().indexOf(weekKey) < 0 || isWeekLocked(weekKey)) return null;

    const plan = draft || {};
    const prev = {};

    getHabits().forEach(function (h) {
      if (h.type === 'avoid') return;
      prev[h.id] = h.weekPlan && h.weekPlan[weekKey] ? h.weekPlan[weekKey].slice() : null;

      const pedido = Array.isArray(plan[h.id]) ? plan[h.id] : activeDaysFor(h, weekKey);
      const wp = h.weekPlan ? Object.assign({}, h.weekPlan) : {};
      wp[weekKey] = lockPastDays(h, weekKey, pedido);
      h.weekPlan = wp;
    });

    state.plannedWeeks[weekKey] = U.todayKey();
    commit('habit:plan', { weekKey: weekKey });
    return { weekKey: weekKey, prev: prev };
  }

  /**
   * El único desbloqueo de una semana ya confirmada (2.7.0), para cuando
   * surge algo que impide lo planificado. El plan se queda como estaba y sirve
   * de punto de partida; lo que ya pasó sigue fijo, porque confirmWeekPlan()
   * nunca toca días pasados. Al volver a confirmar, ya no hay más.
   */
  function unlockWeekPlan(weekKey) {
    if (planWeeks().indexOf(weekKey) < 0 || !isWeekLocked(weekKey) || state.planUnlocks[weekKey]) return false;
    delete state.plannedWeeks[weekKey];
    state.planUnlocks[weekKey] = U.todayKey();
    commit('habit:plan', { weekKey: weekKey });
    return true;
  }

  /** ¿Esa semana ya gastó su desbloqueo? */
  function wasWeekUnlocked(weekKey) {
    return !!state.planUnlocks[weekKey];
  }

  /** Deshace una confirmación: vuelve el plan anterior y la semana se desbloquea. */
  function undoWeekPlan(snapshot) {
    if (!snapshot || !isWeekLocked(snapshot.weekKey)) return false;
    const wk = snapshot.weekKey;

    Object.keys(snapshot.prev).forEach(function (id) {
      const h = getHabit(id);
      if (!h || !h.weekPlan) return;
      const wp = Object.assign({}, h.weekPlan);
      if (snapshot.prev[id]) wp[wk] = snapshot.prev[id];
      else delete wp[wk];
      h.weekPlan = Object.keys(wp).length ? wp : null;
    });

    delete state.plannedWeeks[wk];
    commit('habit:plan', { weekKey: wk });
    return true;
  }

  /** ¿Estaba en pausa ese día? Se consulta por fecha, nunca "ahora mismo". */
  function isPausedOn(habit, dateKey) {
    if (!habit) return false;
    // Ausencias (2.19.0): un día de ausencia congela TODOS los hábitos, no
    // solo los elegidos —también los de evitar, que si no se cumplían solos—.
    if (absenceFreeze && isAbsentDay(dateKey)) return true;
    // Se consulta en cada pintado y para cada hábito: si algún día llega uno
    // con una forma inesperada, lo que no puede hacer es tumbar la app.
    if (!habit.pauses || !habit.pauses.length) return false;
    return habit.pauses.some(function (p) {
      return dateKey >= p.from && (p.to === null || dateKey < p.to);
    });
  }

  /* Días de ausencia: los de cualquier tramo con `trip`. Se calculan una vez
     y se rehacen cuando cambia el estado (commit, mezcla, importación).
     `absenceFreeze` en false recupera la regla anterior a la 2.19.0: solo
     sirve para el reajuste único de app.js. */
  let absenceFreeze = true;
  let absentCache = null;
  let absentCacheState = null;

  function setAbsenceFreeze(on) { absenceFreeze = on !== false; }

  /** [{ id, from, to }] de todas las ausencias guardadas; `to` incluido. */
  function getTrips() {
    const byId = {};
    (state.habits || []).forEach(function (h) {
      (h.pauses || []).forEach(function (p) {
        if (!p.trip || !p.to) return;
        const fin = U.addDaysKey(p.to, -1);
        const t = byId[p.trip] || (byId[p.trip] = { id: p.trip, from: p.from, to: fin });
        if (p.from < t.from) t.from = p.from;
        if (fin > t.to) t.to = fin;
      });
    });
    return Object.keys(byId).map(function (k) { return byId[k]; })
      .sort(function (a, b) { return a.from < b.from ? -1 : 1; });
  }

  function isAbsentDay(dateKey) {
    if (absentCache === null || absentCacheState !== state) {
      absentCache = {};
      absentCacheState = state;
      getTrips().forEach(function (t) {
        for (let k = t.from, i = 0; k <= t.to && i < 200; k = U.addDaysKey(k, 1), i++) absentCache[k] = true;
      });
    }
    return absentCache[dateKey] === true;
  }

  /**
   * El tramo abierto, si lo hay: es lo que se enseña y lo que se reanuda.
   * Se busca en toda la lista y no solo al final: una ausencia programada
   * para más adelante puede ir detrás.
   */
  function pauseInfo(habit) {
    if (!habit || !habit.pauses || !habit.pauses.length) return null;
    return habit.pauses.filter(function (p) { return p.to === null; })[0] || null;
  }

  /**
   * Pausa desde hoy. Un hábito en pausa no toca: ni suma cumplido ni cuenta
   * como fallado, así que la racha se queda donde estaba en vez de romperse.
   */
  function pauseHabit(id, reason, note) {
    const habit = getHabit(id);
    if (!habit || pauseInfo(habit)) return null;

    const entry = {
      from: U.todayKey(),
      to: null,
      reason: U.pauseReasonById(reason) ? reason : 'otro',
      note: cleanName(note, '').slice(0, 80)
    };

    habit.pauses.push(entry);
    while (habit.pauses.length > MAX_PAUSES) habit.pauses.shift();

    commit('habit:pause', { habitId: id, pause: entry });
    return entry;
  }

  /**
   * Reanuda hoy. El tramo se cierra con `to` = hoy —excluido—, así que hoy
   * ya toca otra vez y los días de la pausa siguen sin contar para siempre.
   */
  function resumeHabit(id) {
    const habit = getHabit(id);
    if (!habit) return null;

    const abierto = pauseInfo(habit);
    if (!abierto) return null;

    const hoy = U.todayKey();
    if (hoy <= abierto.from) {
      // Pausado y reanudado el mismo día: no llegó a pasar nada.
      habit.pauses.splice(habit.pauses.indexOf(abierto), 1);
    } else {
      abierto.to = hoy;
    }

    commit('habit:pause', { habitId: id, pause: null });
    return habit;
  }

  /* ── Ausencias programadas ────────────────────────────────
     Un viaje, una temporada fuera: varios hábitos en pausa entre dos
     fechas, programado con antelación. Por debajo son tramos de pausa
     normales —los mismos que ya entienden rachas, porcentajes y EXP—
     con un id común (`trip`) que permite listarlos y cancelarlos juntos.
     ──────────────────────────────────────────────────────── */

  const MAX_ABSENCE_DAYS = 180;

  /**
   * `to` es el último día de la ausencia, incluido. No puede empezar antes
   * de hoy: pausar días pasados borraría fallos ya contados.
   * Devuelve { id, count } o { error }.
   */
  function addAbsence(data) {
    const hoy = U.todayKey();
    const d = data || {};
    if (!U.isValidKey(d.from) || !U.isValidKey(d.to)) return { error: 'fechas' };
    if (d.from < hoy) return { error: 'pasado' };
    if (d.to < d.from) return { error: 'orden' };
    if (U.daysBetween(d.from, d.to) >= MAX_ABSENCE_DAYS) return { error: 'larga' };

    const id = U.uid('a');
    const reason = U.pauseReasonById(d.reason) ? d.reason : 'otro';
    const note = cleanName(d.note, '').slice(0, 80);
    const fin = U.addDaysKey(d.to, 1);              // los tramos excluyen el final
    let count = 0;

    (Array.isArray(d.habitIds) ? d.habitIds : []).forEach(function (hid) {
      const h = getHabit(hid);
      if (!h || h.archived) return;
      // Si ya está en pausa indefinida desde antes, esto no añade nada.
      const abierto = pauseInfo(h);
      if (abierto && abierto.from <= d.from) return;

      h.pauses.push({ from: d.from, to: fin, reason: reason, note: note, trip: id });
      h.pauses.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
      while (h.pauses.length > MAX_PAUSES) h.pauses.shift();
      count++;
    });

    if (!count) return { error: 'vacia' };
    commit('habit:pause', { trip: id });
    return { id: id, count: count };
  }

  /** Ausencias en curso o por venir, agrupadas. `to` es el último día, incluido. */
  function getAbsences() {
    const hoy = U.todayKey();
    const byId = {};

    getHabits().forEach(function (h) {
      h.pauses.forEach(function (p) {
        if (!p.trip || p.to <= hoy) return;
        const a = byId[p.trip] || (byId[p.trip] = {
          id: p.trip, from: p.from, to: U.addDaysKey(p.to, -1),
          reason: p.reason, note: p.note, habitIds: []
        });
        a.habitIds.push(h.id);
      });
    });

    return Object.keys(byId).map(function (k) { return byId[k]; })
      .sort(function (a, b) { return a.from < b.from ? -1 : 1; });
  }

  /**
   * Cancela una ausencia. Lo que aún no ha empezado desaparece; si ya está
   * en curso, termina hoy —hoy vuelve a contar, como al reanudar una pausa—
   * y los días que ya pasaron siguen sin contar.
   */
  function cancelAbsence(id) {
    const hoy = U.todayKey();
    let n = 0;

    getHabits(true).forEach(function (h) {
      h.pauses = h.pauses.filter(function (p) {
        if (p.trip !== id || p.to <= hoy) return true;
        n++;
        if (p.from >= hoy) return false;
        p.to = hoy;
        return true;
      });
    });

    if (!n) return false;
    commit('habit:pause', { trip: id });
    return true;
  }

  /** La ausencia que afecta a un hábito hoy o más adelante, si la hay. */
  function absenceOf(habit) {
    const hoy = U.todayKey();
    if (!habit || !habit.pauses) return null;
    return habit.pauses.filter(function (p) { return p.trip && p.to > hoy; })[0] || null;
  }

  function getLog(habitId, dateKey) {
    const days = state.logs[habitId];
    return days && days[dateKey] !== undefined ? days[dateKey] : null;
  }

  function getHabitLogs(habitId) {
    return state.logs[habitId] || {};
  }

  function getNote(dateKey) {
    return state.notes[dateKey] || '';
  }

  /**
   * ¿Ese día queda fuera de las rachas? Es la única puerta por la que el
   * resto de la app pregunta por esto, así que cambiar lo que se guarda
   * debajo no obliga a tocar los veinte sitios que lo consultan.
   */
  function isFrozen(dateKey) {
    const mark = state.frozen[dateKey];
    return !!(mark && mark.skip);
  }

  /* ── Escritura: hábitos ───────────────────────────────────── */

  function addHabit(data) {
    const habit = cleanHabit(Object.assign({ createdAt: U.todayKey() }, data));
    if (!habit) return null;
    state.habits.push(habit);
    state.game.habitsCreated++;
    commit('habit:add', habit);
    return habit;
  }

  /**
   * Qué significa el número guardado en sus registros. Dos hábitos del
   * mismo tipo pueden guardar cosas distintas: un hábito a evitar por
   * fallos guarda fallos, y uno con límite guarda minutos.
   */
  function modeOf(habit) {
    return habit.type === 'avoid' && habit.target ? 'avoid-cap' : habit.type;
  }

  function updateHabit(id, patch) {
    const current = getHabit(id);
    if (!current) return null;

    const merged = cleanHabit(Object.assign({}, current, patch, { id: id, createdAt: current.createdAt }));
    if (!merged) return null;

    state.habits[state.habits.indexOf(current)] = merged;

    // Cambiar de tipo invalida el histórico: un número no significa nada
    // como check, ni al revés. Se limpia en lugar de mostrar datos falsos.
    // Lo mismo al pasar un hábito a evitar de "fallos" a "límite": un 3 eran
    // tres fallos y como minutos no significa nada.
    if (modeOf(merged) !== modeOf(current)) delete state.logs[id];

    commit('habit:update', merged);
    return merged;
  }

  /** Devuelve una instantánea con la que restoreHabit() puede deshacer. */
  function deleteHabit(id) {
    const habit = getHabit(id);
    if (!habit) return null;

    const snapshot = {
      habit: habit, logs: state.logs[id] || {}, training: state.trainingHabitId === id, goals: {}
    };
    state.habits = state.habits.filter(function (h) { return h.id !== id; });
    delete state.logs[id];
    // Sus objetivos se van con él; deshacer los devuelve.
    Object.keys(state.goals).forEach(function (gid) {
      if (state.goals[gid].habitId !== id) return;
      snapshot.goals[gid] = state.goals[gid];
      delete state.goals[gid];
    });
    if (snapshot.training) state.trainingHabitId = null;

    commit('habit:delete', habit);
    return snapshot;
  }

  function restoreHabit(snapshot) {
    if (!snapshot || getHabit(snapshot.habit.id)) return false;
    state.habits.push(snapshot.habit);
    if (Object.keys(snapshot.logs).length) state.logs[snapshot.habit.id] = snapshot.logs;
    if (snapshot.training) state.trainingHabitId = snapshot.habit.id;
    Object.keys(snapshot.goals || {}).forEach(function (gid) { state.goals[gid] = snapshot.goals[gid]; });
    commit('habit:add', snapshot.habit);
    return true;
  }

  /**
   * Cambia la EXP que da un hábito. Vale desde MAÑANA, nunca desde hoy: si
   * valiera ya, se podría marcar con 40, bajarlo a 10 y desmarcar, y
   * quedarían 30 regalados. Así cada día paga y devuelve con el mismo valor.
   * Un cambio pendiente para mañana se sustituye por el nuevo.
   */
  function setHabitXp(id, value) {
    const habit = getHabit(id);
    const v = Number(value);
    if (!habit || habit.type === 'avoid' || XP_TIERS.indexOf(v) < 0) return null;

    const hoy = U.todayKey();
    const hist = (habit.xp || []).filter(function (e) { return e.from <= hoy; });
    hist.push({ from: U.addDaysKey(hoy, 1), xp: v });
    habit.xp = cleanXpHistory(hist);

    commit('habit:update', habit);
    return habit;
  }

  function setArchived(id, archived) {
    return updateHabit(id, { archived: !!archived });
  }

  /* ── Escritura: registros ─────────────────────────────────── */

  function setLog(habitId, dateKey, value) {
    const habit = getHabit(habitId);
    if (!habit || !U.isValidKey(dateKey)) return null;

    const clean = cleanLogValue(habit, value);
    if (clean === null) {
      if (state.logs[habitId]) {
        delete state.logs[habitId][dateKey];
        if (!Object.keys(state.logs[habitId]).length) delete state.logs[habitId];
      }
    } else {
      if (!state.logs[habitId]) state.logs[habitId] = {};
      state.logs[habitId][dateKey] = clean;
    }

    commit('log:change', { habitId: habitId, dateKey: dateKey, value: clean });
    return clean;
  }

  function toggleCheck(habitId, dateKey) {
    return setLog(habitId, dateKey, getLog(habitId, dateKey) === true ? null : true);
  }

  /** Suma (o resta) al acumulado del día; nunca baja de 0. */
  function addQuantity(habitId, dateKey, delta) {
    const current = Number(getLog(habitId, dateKey)) || 0;
    return setLog(habitId, dateKey, Math.max(0, current + delta));
  }

  function toggleSlot(habitId, dateKey, slot) {
    const habit = getHabit(habitId);
    if (!habit || (habit.type !== 'schedule' && habit.type !== 'avoid')) return null;
    if (!habit.slots || habit.slots.indexOf(slot) < 0) return null;

    const current = getLog(habitId, dateKey) || {};
    const next = Object.assign({}, current);
    if (next[slot]) delete next[slot]; else next[slot] = true;
    return setLog(habitId, dateKey, next);
  }

  function setNote(dateKey, text) {
    if (!U.isValidKey(dateKey)) return null;

    const clean = String(text || '').slice(0, MAX_NOTE);
    if (clean.trim()) state.notes[dateKey] = clean;
    else delete state.notes[dateKey];

    commit('note:change', dateKey);
    return clean;
  }

  /* ── Marcar un día ────────────────────────────────────────
     Dos cosas que antes iban pegadas y ahora van sueltas:

       · El MOTIVO es gratis e ilimitado. Solo anota por qué el día no
         salió, y el día sigue contando como fallado.
       · Que el día NO CUENTE cuesta un comodín, uno por semana y cuatro
         como mucho. Es lo que mantiene viva la racha, porque motivo hay
         siempre y si salvar el día fuera gratis no mediría nada.
     ──────────────────────────────────────────────────────── */

  /* ── Peso ─────────────────────────────────────────────────
     Va aparte de los hábitos a propósito: no es algo que se "cumpla", así
     que no debe entrar en el porcentaje del día, ni en las rachas, ni dar
     EXP. Es un registro, y solo cuenta para la racha de registro. ─────── */

  function getWeight(dateKey) {
    return state.weights[dateKey] !== undefined ? state.weights[dateKey] : null;
  }

  function getWeights() { return state.weights; }

  /** Guarda el peso de un día. null o vacío lo borra. */
  function setWeight(dateKey, kg) {
    if (!U.isValidKey(dateKey)) return null;

    const limpio = kg === null || kg === '' ? null : cleanWeight(kg);
    if (limpio === null) delete state.weights[dateKey];
    else state.weights[dateKey] = limpio;

    commit('weight:change', dateKey);
    return limpio;
  }

  /* ── Ánimo del día (2.7.4) ─────────────────────────────────
     Como el peso: no se cumple, no da EXP ni entra en porcentajes. Sí es
     un registro, así que cuenta para la racha de registro y salva un día de
     quedar en blanco. ─────────────────────────────────────────────── */

  function getMood(dateKey) {
    return state.moods[dateKey] !== undefined ? state.moods[dateKey] : null;
  }

  /** Guarda el ánimo de un día; null lo borra. */
  function setMood(dateKey, value) {
    if (!U.isValidKey(dateKey)) return null;
    const limpio = value === null ? null : cleanMood(value);
    if (limpio === null) delete state.moods[dateKey];
    else state.moods[dateKey] = limpio;
    commit('mood:change', dateKey);
    return limpio;
  }

  /** La marca completa de un día, o null si no tiene. */
  function getDayMark(dateKey) {
    return state.frozen[dateKey] || null;
  }

  /**
   * Guarda el motivo y, si se pide, gasta un comodín para que el día no
   * cuente. Devuelve la marca guardada; `skip` puede volver en false si se
   * pidió salvar el día y no quedaban comodines.
   */
  function setDayMark(dateKey, reason, note, skip) {
    if (!U.isValidKey(dateKey)) return null;

    const antes = getDayMark(dateKey);
    const eraSkip = !!(antes && antes.skip);
    let quiereSkip = skip === true;

    // El comodín solo se cobra al pasar de "cuenta" a "no cuenta".
    if (quiereSkip && !eraSkip && state.game.freezes <= 0) quiereSkip = false;

    // Un día salvado por resurrección (2.17.0) lo sigue estando sin coste.
    const gratis = !!(antes && antes.res);
    const limpia = cleanDayMark({ reason: reason, note: note, skip: quiereSkip, res: gratis && quiereSkip });

    if (!limpia) {
      clearDayMark(dateKey);
      return null;
    }

    if (quiereSkip && !eraSkip) state.game.freezes--;
    if (!quiereSkip && eraSkip && !gratis) state.game.freezes = Math.min(MAX_FREEZES, state.game.freezes + 1);

    state.frozen[dateKey] = limpia;
    commit('freeze:change', dateKey);
    return limpia;
  }

  /** Quita la marca entera. Si el día estaba salvado, devuelve el comodín. */
  function clearDayMark(dateKey) {
    const antes = getDayMark(dateKey);
    if (!antes) return false;

    if (antes.skip && !antes.res) state.game.freezes = Math.min(MAX_FREEZES, state.game.freezes + 1);
    delete state.frozen[dateKey];
    commit('freeze:change', dateKey);
    return true;
  }

  /* ── Notas libres ─────────────────────────────────────────────
     No van atadas a ningún día: no cuentan para la racha de registro. ── */

  function getFreeNotes() { return state.freeNotes.slice(); }

  function getFreeNote(id) {
    return state.freeNotes.filter(function (n) { return n.id === id; })[0] || null;
  }

  /** Crea una nota vacía arriba del todo. Si se queda vacía, se descarta al cerrar. */
  function addFreeNote() {
    if (state.freeNotes.length >= MAX_FREE_NOTES) return null;
    const note = { id: U.uid('n'), title: '', text: '', updated: Date.now() };
    state.freeNotes.unshift(note);
    commit('freenote:change', note.id);
    return note;
  }

  /** Cambia título y/o texto. Solo sube arriba si algo cambió de verdad. */
  function updateFreeNote(id, patch) {
    const note = getFreeNote(id);
    if (!note || !patch) return null;

    const title = patch.title !== undefined
      ? cleanName(patch.title, '').slice(0, MAX_FREE_TITLE) : note.title;
    const text = patch.text !== undefined
      ? String(patch.text || '').slice(0, MAX_NOTE) : note.text;
    if (title === note.title && text === note.text) return note;

    note.title = title;
    note.text = text;
    note.updated = Date.now();
    state.freeNotes.sort(function (a, b) { return b.updated - a.updated; });
    commit('freenote:change', id);
    return note;
  }

  function deleteFreeNote(id) {
    const antes = state.freeNotes.length;
    state.freeNotes = state.freeNotes.filter(function (n) { return n.id !== id; });
    if (state.freeNotes.length === antes) return false;
    commit('freenote:change', id);
    return true;
  }

  /** Deshacer un borrado: vuelve con su id y su fecha de edición. */
  function restoreFreeNote(note) {
    if (!note || getFreeNote(note.id) || state.freeNotes.length >= MAX_FREE_NOTES) return false;
    state.freeNotes.push(note);
    state.freeNotes.sort(function (a, b) { return b.updated - a.updated; });
    commit('freenote:change', note.id);
    return true;
  }

  /** El resumen de esa semana ya se vio y se cerró: no vuelve a salir. */
  function dismissWeekSummary(weekKey) {
    if (!U.isValidKey(weekKey)) return;
    state.game.weekSummarySeen = weekKey;
    save();
  }

  /** El hábito que alimenta el atributo Fuerza, o null si se borró. */
  function getTrainingHabit() {
    return state.trainingHabitId ? getHabit(state.trainingHabitId) : null;
  }

  /* ── Escritura: ajustes y gamificación ────────────────────── */

  function setSettings(patch) {
    const next = Object.assign({}, state.settings, patch);

    // Volver a encender la penalización no cobra los días que estuvo apagada.
    if (next.blankPenalty !== false && state.settings.blankPenalty === false) {
      state.game.penaltyFrom = U.todayKey();
    }
    // Lo mismo con la de perder la racha (2.10.6).
    if (next.streakPenalty !== false && state.settings.streakPenalty === false) {
      state.game.streakPenaltyFrom = U.todayKey();
    }

    state.settings = {
      weekStart: 1,
      accent: HEX.test(next.accent) ? next.accent : state.settings.accent,
      notificationsEnabled: next.notificationsEnabled === true,
      effects: next.effects !== false,
      controls: CONTROLS.indexOf(next.controls) >= 0 ? next.controls : 'compact',
      theme: next.theme === 'light' ? 'light' : 'dark',
      fontSize: FONT_SIZES.indexOf(next.fontSize) >= 0 ? next.fontSize : 'normal',
      hideDone: next.hideDone !== false,
      backupDays: [0, 7, 14, 30].indexOf(Number(next.backupDays)) >= 0
        ? Number(next.backupDays) : 14,
      streakGoal: STREAK_GOALS.indexOf(next.streakGoal) >= 0 ? next.streakGoal : '2',
      showDayBar: next.showDayBar !== false,
      showXp: next.showXp !== false,
      sysSound: next.sysSound === true,
      bootSplash: next.bootSplash !== false,
      splashSecs: SPLASH_SECS.indexOf(Number(next.splashSecs)) >= 0 ? Number(next.splashSecs) : 4,
      sysTheme: next.sysTheme !== false,
      sysBg: next.sysBg !== false,
      rankAccent: next.rankAccent !== false,
      sysScan: next.sysScan !== false,
      streakPenalty: next.streakPenalty !== false,
      punishOn: next.punishOn !== false,
      punishFrom: PUNISH_FROM.indexOf(Number(next.punishFrom)) >= 0 ? Number(next.punishFrom) : 2,
      punishMins: PUNISH_MINS.indexOf(Number(next.punishMins)) >= 0 ? Number(next.punishMins) : 15,
      punishXp: PUNISH_XP.indexOf(Number(next.punishXp)) >= 0 ? Number(next.punishXp) : 25,
      punishList: cleanPunishList(next.punishList),
      habitRank: next.habitRank !== false,
      xpFly: next.xpFly !== false,
      countUp: next.countUp !== false,
      manaDust: next.manaDust !== false,
      appBadge: next.appBadge !== false,
      newHabitWin: next.newHabitWin !== false,
      hpMp: next.hpMp !== false,
      punishMajor: next.punishMajor !== false,
      sndWake: next.sndWake !== false,
      sndWindows: next.sndWindows !== false,
      sndStatus: next.sndStatus !== false,
      sndLevel: next.sndLevel !== false,
      sndHabit: next.sndHabit !== false,
      sndPunish: next.sndPunish !== false,
      pinnedFolds: cleanPinnedFolds(next.pinnedFolds),
      shrinkHeader: next.shrinkHeader !== false,
      miniGrid: next.miniGrid === true,
      showTasks: next.showTasks !== false,
      accentTheme: ACCENT_THEMES.indexOf(next.accentTheme) >= 0 ? next.accentTheme : 'none',
      themeTabs: cleanThemeTabs(next.themeTabs),
      streakWarn: next.streakWarn !== false,
      showHud: next.showHud !== false,
      buffsOn: next.buffsOn !== false,
      punishZone: next.punishZone !== false,
      aura: next.aura !== false,
      rivals: next.rivals !== false,
      resurrect: next.resurrect !== false,
      threat: next.threat !== false,
      shadows: next.shadows !== false,
      winOff: cleanWinOff(next.winOff),
      difficulty: DIFFICULTIES.indexOf(next.difficulty) >= 0 ? next.difficulty : 'normal',
      questView: next.questView === true,
      sysIcons: next.sysIcons === true,
      sysFont: next.sysFont === true,
      materialize: next.materialize !== false,
      playerName: cleanPlayerName(next.playerName),
      rarity: next.rarity !== false,
      portal: next.portal !== false,
      showNotes: next.showNotes !== false,
      showFreeze: next.showFreeze !== false,
      showWeight: next.showWeight !== false,
      hideWeight: next.hideWeight === true,
      hideAvoid: next.hideAvoid === true,
      hideNotes: next.hideNotes === true,
      blankPenalty: next.blankPenalty !== false,
      weightGoal: next.weightGoal === null || next.weightGoal === undefined || next.weightGoal === ''
        ? null : cleanWeight(next.weightGoal)
    };
    commit('settings:change', state.settings);
    return state.settings;
  }

  /**
   * `game.points` es el acumulador de XP: se conserva con ese nombre porque
   * es el que ya está escrito en el almacén de todos los usuarios. El nivel
   * y el rango NO se guardan — se derivan de aquí con HT.stats.levelInfo(),
   * así que cambiar la curva de experiencia nunca corrompe datos.
   */
  function addPoints(n) {
    state.game.points = Math.max(0, state.game.points + Math.floor(n));
    commit('game:points', state.game.points);
    return state.game.points;
  }

  function unlockAchievement(id) {
    if (state.game.achievements.indexOf(id) >= 0) return false;
    state.game.achievements.push(id);
    commit('game:achievement', id);
    return true;
  }

  /**
   * Reajuste único al cambiar la tabla de hitos (2.7.0). Lo cobrado con la
   * tabla vieja puede pasar de lo que da la nueva por las mismas rachas; si
   * no se bajara, los hitos siguientes no se pagarían hasta superarlo. La
   * EXP ya ganada no se toca: solo cambia la cuenta de lo cobrado.
   */
  function rebaseAvoidXp(n) {
    state.game.avoidXpPaid = Math.max(0, Math.floor(Number(n) || 0));
    state.game.avoidXpRebase = false;
    save();
  }

  /** Marca hasta dónde se ha cobrado ya la XP de hitos. Nunca baja. */
  function setAvoidXpPaid(n) {
    const next = Math.max(0, Math.floor(Number(n) || 0));
    if (next <= state.game.avoidXpPaid) return state.game.avoidXpPaid;
    state.game.avoidXpPaid = next;
    save();
    return next;
  }

  function setBestStreak(n) {
    if (n <= state.game.bestStreak) return state.game.bestStreak;
    state.game.bestStreak = n;
    commit('game:streak', n);
    return n;
  }

  /**
   * Apunta la fecha de un ascenso, y de los niveles que se hayan saltado de
   * una tacada si un bonus grande sube dos de golpe.
   *
   * Solo cuenta la primera vez que se alcanza cada nivel: la XP es simétrica
   * —desmarcar un hábito la retira— y ese vaivén alrededor de un umbral no es
   * un ascenso nuevo, así que nunca se apunta dos veces ni se borra.
   */
  function recordLevelUp(level, dateKey) {
    const objetivo = Math.floor(Number(level) || 0);
    if (objetivo < 1) return [];

    const log = state.game.levelLog;
    const base = Math.max(0, Number(state.game.levelLogFrom) || 0);
    const ultimo = log.length ? Math.max(base, log[log.length - 1].level) : base;
    if (objetivo <= ultimo) return [];

    const date = U.isValidKey(dateKey) ? dateKey : U.todayKey();
    const nuevos = [];
    for (let n = ultimo + 1; n <= objetivo; n++) nuevos.push({ level: n, date: date });

    log.push.apply(log, nuevos);
    while (log.length > MAX_LEVEL_LOG) log.shift();

    save();
    return nuevos;
  }

  function getLevelLog() { return state.game.levelLog; }

  /**
   * Fija el nivel desde el que el registro cuenta. Solo actúa una vez, al
   * arrancar con datos anteriores a la 1.6.3: a partir de ahí es un dato
   * histórico y cambiarlo falsearía lo ya apuntado.
   */
  function initLevelLogFrom(level) {
    if (state.game.levelLogFrom !== null) return state.game.levelLogFrom;
    state.game.levelLogFrom = Math.max(0, Math.floor(Number(level) || 0));
    save();
    return state.game.levelLogFrom;
  }

  /** Deja constancia de la última copia exportada. */
  function markExported() {
    state.game.lastExport = U.todayKey();
    save();
    return state.game.lastExport;
  }

  /**
   * Reinicia solo la progresión: EXP, nivel, logros y récord. Los hábitos y
   * todo su histórico se quedan intactos — es la diferencia con reset().
   */
  function resetProgress() {
    state.game.points = 0;
    state.game.achievements = [];
    state.game.avoidXpPaid = 0;
    state.game.bestStreak = 0;
    // Sin EXP no hay nivel, y sin nivel las fechas de los ascensos anteriores
    // contarían una historia que ya no existe.
    state.game.levelLog = [];
    state.game.levelLogFrom = 0;
    // Los libros de misiones y penalizaciones van con la EXP: las misiones ya
    // cumplidas se vuelven a cobrar, como los hitos de evitar, y los días en
    // blanco solo cuentan desde hoy.
    state.game.missionPaid = {};
    state.game.penalties = {};
    state.game.penaltyFrom = U.todayKey();
    state.game.streakPenalties = {};
    state.game.streakPenaltyFrom = U.todayKey();
    save(true);
    emit('state:replace');
    return state.game;
  }

  /* ── Misiones semanales ───────────────────────────────────── */

  function getMissions(weekKey) {
    return state.missions[weekKey] || [];
  }

  /** Las semanas con misiones, de la más antigua a la más reciente. */
  function getMissionWeeks() {
    return Object.keys(state.missions).sort();
  }

  /**
   * Acepta las misiones de una semana: esta o la que viene, y solo una vez.
   * Una vez aceptadas no se cambian hasta el domingo —si no, se elegirían
   * a toro pasado—. Cuentan desde hoy si la semana ya ha empezado.
   */
  function acceptMissions(weekKey, list) {
    if (planWeeks().indexOf(weekKey) < 0 || getMissions(weekKey).length) return null;

    const from = U.todayKey() > weekKey ? U.todayKey() : weekKey;
    const byId = {};
    state.habits.forEach(function (h) { byId[h.id] = h; });

    const vistos = {};
    const limpias = (Array.isArray(list) ? list : [])
      .map(function (m) { return cleanMission(Object.assign({}, m, { from: from }), weekKey, byId); })
      .filter(function (m) {
        if (!m) return false;
        const clave = m.type + ':' + m.habitId;
        if (vistos[clave]) return false;           // la misma misión dos veces no vale doble
        vistos[clave] = true;
        return true;
      })
      .slice(0, MAX_MISSIONS);

    if (!limpias.length) return null;
    state.missions[weekKey] = limpias;
    commit('missions:change', { weekKey: weekKey });
    return limpias;
  }

  function getMissionPaid(weekKey) {
    return state.game.missionPaid[weekKey] || 0;
  }

  function setMissionPaid(weekKey, n) {
    const v = Math.max(0, Math.floor(Number(n) || 0));
    if (v) state.game.missionPaid[weekKey] = v;
    else delete state.game.missionPaid[weekKey];
    save();
  }

  /* ── Penalización por día en blanco ───────────────────────── */

  function getPenalties() { return state.game.penalties; }

  function setPenalty(dateKey, n) {
    if (!U.isValidKey(dateKey)) return;
    state.game.penalties[dateKey] = Math.max(0, Math.floor(Number(n) || 0));
    save();
  }

  function clearPenalty(dateKey) {
    if (!(dateKey in state.game.penalties)) return;
    delete state.game.penalties[dateKey];
    save();
  }

  /* ── Objetivos a largo plazo (2.8.0) ──────────────────────── */

  /** Todos los objetivos, como [{ id, habitId, amount, from, to, … }]. */
  function getGoals() {
    return Object.keys(state.goals).map(function (id) {
      return Object.assign({ id: id }, state.goals[id]);
    });
  }

  function getGoal(id) {
    return state.goals[id] ? Object.assign({ id: id }, state.goals[id]) : null;
  }

  function habitIndex() {
    const byId = {};
    state.habits.forEach(function (h) { byId[h.id] = h; });
    return byId;
  }

  /** Crea un objetivo. null si los datos no valen o ya hay demasiados. */
  function addGoal(data) {
    if (Object.keys(state.goals).length >= MAX_GOALS) return null;
    const goal = cleanGoal(Object.assign({}, data, { created: U.todayKey(), doneAt: null }), habitIndex());
    if (!goal) return null;
    const id = U.uid('g');
    state.goals[id] = goal;
    commit('goal:change', { id: id });
    return Object.assign({ id: id }, goal);
  }

  /** Cambia meta, fechas o hábito. Vuelve a celebrarse si se alcanza de nuevo. */
  function updateGoal(id, patch) {
    const current = state.goals[id];
    if (!current) return null;
    const goal = cleanGoal(Object.assign({}, current, patch, { created: current.created, doneAt: null }),
                           habitIndex());
    if (!goal) return null;
    state.goals[id] = goal;
    commit('goal:change', { id: id });
    return Object.assign({ id: id }, goal);
  }

  /** Devuelve una instantánea con la que restoreGoal() puede deshacer. */
  function deleteGoal(id) {
    const goal = state.goals[id];
    if (!goal) return null;
    delete state.goals[id];
    commit('goal:change', { id: id });
    return { id: id, goal: goal };
  }

  function restoreGoal(snapshot) {
    if (!snapshot || state.goals[snapshot.id]) return false;
    const goal = cleanGoal(snapshot.goal, habitIndex());
    if (!goal) return false;
    state.goals[snapshot.id] = goal;
    commit('goal:change', { id: snapshot.id });
    return true;
  }

  /** Apunta (o quita) el día en que se celebró. No repinta: lo llama app.js. */
  function setGoalDone(id, dateKey) {
    const goal = state.goals[id];
    if (!goal) return;
    goal.doneAt = U.isValidKey(dateKey) ? dateKey : null;
    save();
  }

  /* ── Registro del Sistema (2.10.0) ────────────────────────── */

  /**
   * Apunta una línea: { k, xp, n, h?, d? }. `d` es el día al que se refiere
   * (por defecto hoy). Avisa con un evento 'game:' para que el repintado no
   * vuelva a lanzar el cálculo de misiones y días en blanco.
   */
  let lastLogT = 0;

  function addLog(entry) {
    // Dos líneas del mismo clic (hábito y bono) caen en el mismo milisegundo:
    // se separan uno para que la lista respete el orden en que pasaron.
    if (U.todayKey() < SYSLOG_FROM) return;          // aún no ha empezado
    // Si por lo que sea no se abrió al cambiar de día, se abre aquí, con la
    // EXP de antes de este cambio.
    if (!Object.keys(state.sysLog).length) {
      logStart(state.game.points - (Number(entry && entry.xp) || 0));
    }
    const t = Math.max(Date.now(), lastLogT + 1);
    lastLogT = t;
    const e = cleanLogEntry(Object.assign({ t: t, d: U.todayKey() }, entry));
    if (!e) return;
    const id = 'l_' + e.t.toString(36) + Math.random().toString(36).slice(2, 7);
    state.sysLog[id] = e;

    const ids = Object.keys(state.sysLog);
    if (ids.length > MAX_SYSLOG + 50) state.sysLog = cleanSysLog(state.sysLog);
    save();
    emit('game:log');
  }

  /** Guarda la mejor letra de los atributos (2.10.5). No avisa: lo llama app.js. */
  function setAttrBest(map) {
    state.game.attrBest = cleanAttrBest(map);
    save();
  }

  /** Todas las líneas, de la más reciente a la más antigua. */
  function getSysLog() {
    return Object.keys(state.sysLog)
      .map(function (id) { return Object.assign({ id: id }, state.sysLog[id]); })
      .sort(function (a, b) { return b.t - a.t; });
  }

  /* ── Misión de castigo (2.11.0) ───────────────────────────── */

  /** El día de castigos, o null si aún no existe. */
  function getPunishDay(dateKey) {
    return state.punish[dateKey] || null;
  }

  /** Crea el día con su base (hábitos ya fallados que no castigan). */
  function startPunishDay(dateKey, base) {
    if (!U.isValidKey(dateKey) || state.punish[dateKey]) return state.punish[dateKey] || null;
    state.punish[dateKey] = { base: Math.max(0, Math.floor(base) || 0), list: [] };
    save();
    return state.punish[dateKey];
  }

  /** Reinicia la base de un día (al encender el interruptor). */
  function setPunishBase(dateKey, base) {
    if (!U.isValidKey(dateKey)) return;
    if (!state.punish[dateKey]) state.punish[dateKey] = { base: 0, list: [] };
    state.punish[dateKey].base = Math.max(0, Math.floor(base) || 0);
    save();
  }

  function addPunish(dateKey, m) {
    const d = state.punish[dateKey];
    const limpia = cleanPunishMission(m);
    if (!d || !limpia) return null;
    d.list.push(limpia);
    commit('punish:change', { dateKey: dateKey });
    return limpia;
  }

  function setPunishStatus(dateKey, id, status, xp) {
    const d = state.punish[dateKey];
    if (!d || PUNISH_STATUS.indexOf(status) < 0) return null;
    const m = d.list.filter(function (x) { return x.id === id; })[0];
    if (!m) return null;
    m.status = status;
    if (xp !== undefined) m.xp = Math.max(0, Math.round(Number(xp) || 0));
    commit('punish:change', { dateKey: dateKey });
    return m;
  }

  /** Todas las misiones en marcha, de cualquier día: [{ dateKey, m }]. */
  function getActivePunish() {
    const out = [];
    Object.keys(state.punish).forEach(function (k) {
      state.punish[k].list.forEach(function (m) { if (m.status === 'active') out.push({ dateKey: k, m: m }); });
    });
    out.sort(function (a, b) { return a.m.deadline - b.m.deadline; });
    return out;
  }

  /* ── Tareas sueltas (2.14.0) ──────────────────────────────── */

  /** Todas, como lista [{ id, text, day, done, xp, t }], de la más vieja a la más nueva. */
  function getTasks() {
    return Object.keys(state.tasks)
      .map(function (id) { return Object.assign({ id: id }, state.tasks[id]); })
      .sort(function (a, b) { return a.t - b.t; });
  }

  function addTask(text) {
    const limpio = typeof text === 'string' ? text.trim().slice(0, MAX_TASK_TEXT) : '';
    if (!limpio) return null;
    const t = Date.now();
    const id = 'k_' + t.toString(36) + Math.random().toString(36).slice(2, 6);
    state.tasks[id] = { text: limpio, day: U.todayKey(), done: null, xp: 0, t: t };
    commit('task:change', { id: id });
    return Object.assign({ id: id }, state.tasks[id]);
  }

  /** Marca hecha (día y EXP pagada) o la desmarca (`dateKey` null). */
  function setTaskDone(id, dateKey, xp) {
    const k = state.tasks[id];
    if (!k) return null;
    k.done = U.isValidKey(dateKey) ? dateKey : null;
    k.xp = k.done ? U.clamp(Math.round(Number(xp) || 0), 0, TASK_XP) : 0;
    commit('task:change', { id: id });
    return Object.assign({ id: id }, k);
  }

  function deleteTask(id) {
    if (!state.tasks[id]) return false;
    delete state.tasks[id];
    commit('task:change', { id: id });
    return true;
  }

  /* ── Estados alterados (2.15.0) ───────────────────────────── */

  function getDayBuff(dateKey) {
    return state.game.dayBuffs[dateKey] || null;
  }

  /** Fija los estados (y la dificultad) de un día. Solo una vez. */
  function setDayBuff(dateKey, ids, pct, mode) {
    if (!U.isValidKey(dateKey) || state.game.dayBuffs[dateKey]) return false;
    state.game.dayBuffs = cleanDayBuffs(Object.assign({}, state.game.dayBuffs, {
      [dateKey]: { ids: ids, pct: pct, mode: mode }
    }));
    save();
    emit('game:buffs');
    return true;
  }

  /** Rival superado esta semana: no se vuelve a celebrar hasta la que viene. */
  function setRivalWeek(map) {
    state.game.rivalWeek = cleanRivalWeek(Object.assign({}, state.game.rivalWeek, map));
    save();
  }

  /* ── 2.21.0: historial real, juramentos, crónica, evolución ── */

  /** Quita del registro de ascensos los niveles por encima del actual (si bajas, no cuentan). */
  function trimLevelLog(level) {
    const antes = state.game.levelLog.length;
    state.game.levelLog = state.game.levelLog.filter(function (e) { return e.level <= level; });
    if (state.game.levelLog.length !== antes) save();
  }

  function setRankLog(list) {
    state.game.rankLog = cleanRankLog(list);
    save();
  }

  function addRankLog(rank, dateKey) {
    const log = (state.game.rankLog || []).filter(function (e) { return e.rank !== rank; });
    log.push({ rank: rank, date: dateKey });
    state.game.rankLog = cleanRankLog(log);
    save();
  }

  /** Quita del historial de rangos los que ya no se tienen (el nivel bajó). */
  function trimRankLog(validos) {
    if (!state.game.rankLog) return;
    const antes = state.game.rankLog.length;
    state.game.rankLog = state.game.rankLog.filter(function (e) { return validos.indexOf(e.rank) >= 0; });
    if (state.game.rankLog.length !== antes) save();
  }

  function addChronicle(k, text, dateKey) {
    const c = (state.game.chronicle || []).slice();
    c.push({ d: U.isValidKey(dateKey) ? dateKey : U.todayKey(), k: k, t: text });
    state.game.chronicle = cleanChronicle(c);
    save();
  }

  function setChronicle(list) {
    state.game.chronicle = cleanChronicle(list);
    save();
  }

  function getOaths() {
    return Object.keys(state.game.oaths).map(function (id) { return Object.assign({ id: id }, state.game.oaths[id]); })
      .sort(function (a, b) { return a.from < b.from ? 1 : -1; });
  }

  function addOath(habitId, days) {
    if (!getHabit(habitId) || OATH_DAYS.indexOf(days) < 0) return null;
    const activas = getOaths().filter(function (o) { return o.status === 'active'; });
    if (activas.length >= 3 || activas.some(function (o) { return o.h === habitId; })) return null;
    const id = 'o_' + Date.now().toString(36);
    state.game.oaths = cleanOaths(Object.assign({}, state.game.oaths, {
      [id]: { h: habitId, days: days, from: U.todayKey(), status: 'active', xp: 0, at: null }
    }), habitIndex());
    commit('game:oath');
    return id;
  }

  function setOathStatus(id, status, xp) {
    const o = state.game.oaths[id];
    if (!o) return;
    o.status = status;
    o.xp = Math.max(0, Math.round(Number(xp) || 0));
    o.at = U.todayKey();
    commit('game:oath');
  }

  function setEvolveSeen(habitId, n) {
    state.game.evolveSeen = cleanEvolveSeen(Object.assign({}, state.game.evolveSeen, { [habitId]: n }), habitIndex());
    save();
  }

  function setModeWeek(weekKey) {
    state.game.modeWeek = U.isValidKey(weekKey) ? weekKey : null;
    save();
  }

  /**
   * ¿Dormido ese día? Un día de ausencia en que el hábito habría tocado (por
   * sus días y su fecha de creación, y sin una pausa suya aparte). No cuenta
   * para nada, pero lo apuntado se sigue viendo en el histórico.
   */
  function isAsleepOn(habit, dateKey) {
    if (!habit || !isAbsentDay(dateKey) || habit.createdAt > dateKey) return false;
    if (activeDaysFor(habit, dateKey).indexOf(U.fromKey(dateKey).getDay()) < 0) return false;
    return !(habit.pauses || []).some(function (p) {
      return !p.trip && dateKey >= p.from && (p.to === null || dateKey < p.to);
    });
  }

  /* ── Prueba de ascenso y reajuste de ausencia (2.19.0) ────── */

  function setRankEarned(id) {
    state.game.rankEarned = typeof id === 'string' ? id : 'e';
    save();
    emit('game:rank');
  }

  function setRankTrial(t) {
    state.game.rankTrial = cleanRankTrial(t);
    save();
    emit('game:rank');
  }

  function clearAbsenceFix() {
    state.game.absenceFixPending = false;
    save();
  }

  /* ── Amenaza y sombras (2.18.0) ───────────────────────────── */

  function setThreat(map) {
    state.game.threat = cleanThreat(Object.assign({}, state.game.threat, map), habitIndex());
    save();
  }

  /** Cambia una sombra (o la crea con `patch` completo). `null` la borra. */
  function setShadow(habitId, patch) {
    const sh = Object.assign({}, state.game.shadows);
    if (patch === null) delete sh[habitId];
    else sh[habitId] = Object.assign({}, sh[habitId] || {}, patch);
    state.game.shadows = cleanShadows(sh, habitIndex());
    commit('game:shadows');
  }

  function setResurrect(r) {
    state.game.resurrect = cleanResurrect(r);
    save();
    emit('game:resurrect');
  }

  /**
   * El Sistema salva el día en que se rompió la racha (2.17.0): como un
   * comodín, pero sin gastarlo. Queda marcado (`res`) para que quitarlo no
   * regale un comodín que nunca se gastó.
   */
  function resurrectDay(dateKey) {
    if (!U.isValidKey(dateKey)) return false;
    const antes = getDayMark(dateKey);
    if (antes && antes.skip) return false;
    state.frozen[dateKey] = { reason: antes ? antes.reason : null,
      note: 'Resurrección del Sistema', skip: true, res: true };
    commit('freeze:change', dateKey);
    return true;
  }

  function setWarnSeen(dateKey) {
    state.game.warnSeen = U.isValidKey(dateKey) ? dateKey : null;
    save();
  }

  /* ── Hora de cumplimiento (2.14.0) ────────────────────────── */

  /** { día → minuto } de un hábito (vacío si no hay). */
  function getDoneTimes(habitId) {
    return state.doneTimes[habitId] || {};
  }

  /** Apunta el minuto del día, o lo borra con `minutes` null. No avisa: va con el check. */
  function setDoneTime(habitId, dateKey, minutes) {
    if (!U.isValidKey(dateKey) || !getHabit(habitId)) return;
    if (minutes === null || minutes === undefined) {
      if (!state.doneTimes[habitId] || !(dateKey in state.doneTimes[habitId])) return;
      delete state.doneTimes[habitId][dateKey];
      if (!Object.keys(state.doneTimes[habitId]).length) delete state.doneTimes[habitId];
    } else {
      const m = Math.round(Number(minutes));
      if (!isFinite(m) || m < 0 || m >= 1440) return;
      if (!state.doneTimes[habitId]) state.doneTimes[habitId] = {};
      state.doneTimes[habitId][dateKey] = m;
    }
    save();
  }

  /* ── Penalización por perder la racha (2.10.6) ────────────── */

  function getStreakPenalties() { return state.game.streakPenalties; }

  function setStreakPenalty(dateKey, n) {
    if (!U.isValidKey(dateKey)) return;
    state.game.streakPenalties[dateKey] = Math.max(0, Math.floor(Number(n) || 0));
    save();
  }

  function clearStreakPenalty(dateKey) {
    if (!(dateKey in state.game.streakPenalties)) return;
    delete state.game.streakPenalties[dateKey];
    save();
  }

  /* ── Mantenimiento ────────────────────────────────────────── */

  function replaceState(raw) {
    state = cleanState(raw);
    // Importar no pasa por las migraciones, pero una copia anterior a la 2.1.0
    // traería de vuelta "Planificar la semana" como hábito activo.
    if (!(raw && raw.version >= 13)) migrateDropPlanner();
    // Una copia anterior a la v16 trae lo cobrado con la tabla vieja de hitos.
    if (!(raw && raw.version >= 16)) state.game.avoidXpRebase = true;
    save(true, true);
    emit('state:replace');
    return state;
  }

  function reset() {
    state = defaultState();
    save(true, true);
    emit('state:replace');
    return state;
  }

  return {
    MAX_FREEZES: MAX_FREEZES,
    load: load, save: save, flush: flush, subscribe: subscribe, storageUse: storageUse,
    MAX_MISSIONS: MAX_MISSIONS, MAX_GOALS: MAX_GOALS, MAX_TIMER: MAX_TIMER,
    addLog: addLog, getSysLog: getSysLog, setAttrBest: setAttrBest, ensureLogStart: ensureLogStart, SYSLOG_FROM: SYSLOG_FROM,
    getGoals: getGoals, getGoal: getGoal, addGoal: addGoal, updateGoal: updateGoal,
    deleteGoal: deleteGoal, restoreGoal: restoreGoal, setGoalDone: setGoalDone,
    setHabitXp: setHabitXp, unlockWeekPlan: unlockWeekPlan, wasWeekUnlocked: wasWeekUnlocked,
    getMood: getMood, setMood: setMood,
    rebaseAvoidXp: rebaseAvoidXp,
    getMissions: getMissions, getMissionWeeks: getMissionWeeks, acceptMissions: acceptMissions,
    getMissionPaid: getMissionPaid, setMissionPaid: setMissionPaid,
    getPenalties: getPenalties, setPenalty: setPenalty, clearPenalty: clearPenalty,
    getStreakPenalties: getStreakPenalties, setStreakPenalty: setStreakPenalty,
    getPunishDay: getPunishDay, startPunishDay: startPunishDay, setPunishBase: setPunishBase,
    addPunish: addPunish, setPunishStatus: setPunishStatus, getActivePunish: getActivePunish,
    PUNISH_LIST: PUNISH_LIST,
    getTasks: getTasks, addTask: addTask, setTaskDone: setTaskDone, deleteTask: deleteTask,
    TASK_XP: TASK_XP, TASK_DAY_CAP: TASK_DAY_CAP, MAX_TASK_TEXT: MAX_TASK_TEXT,
    getDoneTimes: getDoneTimes, setDoneTime: setDoneTime,
    getDayBuff: getDayBuff, setDayBuff: setDayBuff, setWarnSeen: setWarnSeen, setRivalWeek: setRivalWeek,
    setResurrect: setResurrect, resurrectDay: resurrectDay, setThreat: setThreat, setShadow: setShadow,
    setRankEarned: setRankEarned, setRankTrial: setRankTrial, clearAbsenceFix: clearAbsenceFix,
    trimLevelLog: trimLevelLog, setRankLog: setRankLog, addRankLog: addRankLog, trimRankLog: trimRankLog,
    addChronicle: addChronicle, setChronicle: setChronicle, getOaths: getOaths, addOath: addOath,
    setOathStatus: setOathStatus, setEvolveSeen: setEvolveSeen, setModeWeek: setModeWeek, isAsleepOn: isAsleepOn,
    OATH_DAYS: OATH_DAYS,
    isAbsentDay: isAbsentDay, getTrips: getTrips, setAbsenceFreeze: setAbsenceFreeze,
    THEME_TABS: THEME_TABS,
    clearStreakPenalty: clearStreakPenalty,
    getState: getState, getSettings: getSettings, getGame: getGame, getLastError: getLastError,
    getHabits: getHabits, getArchivedHabits: getArchivedHabits, getHabit: getHabit,
    getHabitsForDate: getHabitsForDate, getLog: getLog, getHabitLogs: getHabitLogs,
    getNote: getNote, isFrozen: isFrozen,
    addHabit: addHabit, updateHabit: updateHabit, deleteHabit: deleteHabit,
    restoreHabit: restoreHabit, setArchived: setArchived,
    isPausedOn: isPausedOn, pauseInfo: pauseInfo,
    pauseHabit: pauseHabit, resumeHabit: resumeHabit,
    setLog: setLog, toggleCheck: toggleCheck, addQuantity: addQuantity, toggleSlot: toggleSlot,
    setNote: setNote,
    getDayMark: getDayMark, setDayMark: setDayMark, clearDayMark: clearDayMark,
    getWeight: getWeight, getWeights: getWeights, setWeight: setWeight,
    activeDaysFor: activeDaysFor, weekKeyOf: weekKeyOf, planWeeks: planWeeks,
    isWeekLocked: isWeekLocked, weekPlannedOn: weekPlannedOn,
    confirmWeekPlan: confirmWeekPlan, undoWeekPlan: undoWeekPlan,
    addAbsence: addAbsence, getAbsences: getAbsences, cancelAbsence: cancelAbsence,
    absenceOf: absenceOf,
    getFreeNotes: getFreeNotes, getFreeNote: getFreeNote, addFreeNote: addFreeNote,
    updateFreeNote: updateFreeNote, deleteFreeNote: deleteFreeNote, restoreFreeNote: restoreFreeNote,
    dismissWeekSummary: dismissWeekSummary,

    getTrainingHabit: getTrainingHabit,

    setSettings: setSettings,
    addPoints: addPoints, unlockAchievement: unlockAchievement, setBestStreak: setBestStreak,
    setAvoidXpPaid: setAvoidXpPaid,
    recordLevelUp: recordLevelUp, getLevelLog: getLevelLog,
    initLevelLogFrom: initLevelLogFrom,
    markExported: markExported, resetProgress: resetProgress,
    replaceState: replaceState, reset: reset
  };
})();
