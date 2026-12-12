# Hábitos

Seguimiento de hábitos en HTML, CSS y JavaScript vanilla. Sin dependencias, sin
build, sin servidor: los datos viven en el `localStorage` del navegador.

Versión documentada: **2.23.0** · esquema de datos **v26**.

El sistema de experiencia, niveles, rangos, logros y rachas tiene su propio
documento con el detalle completo: [`PROGRESION.md`](PROGRESION.md).

## Archivos

```
index.html          Marcado completo: vistas, modales y navegación
manifest.json       Metadatos PWA
sw.js               Service worker (caché offline)
icon.svg            Icono de la app (navegador y escritorio)
icon-180.png        Icono de pantalla de inicio en iPhone (iOS no admite SVG)
icon-192.png        Icono Android
icon-512.png        Icono Android
icon-maskable-512.png  Icono Android a sangre, para que el lanzador le dé su forma
.gitignore
css/styles.css      Estilos, en secciones numeradas y comentadas
js/utils.js         Fechas, DOM, catálogos (categorías, motivos) y la versión
js/store.js         localStorage, saneado, migraciones y escritura de datos
js/stats.js         Rachas, porcentajes, EXP, niveles, rangos y logros
js/ui.js            Todo lo que toca el DOM: pintado de vistas y modales
js/app.js           Orquestación: eventos, reparto de EXP, exportación, arranque
img/estatua.jpg     La estatua sonriente de la misión de castigo (2.11.0)
sonidos/*.mp3       okiro, sistema y subida-nivel (2.11.0)
README.md           Este documento
PROGRESION.md       Referencia del sistema de progresión
```

La dependencia va en una sola dirección: `utils → store → stats → ui → app`.
Los `<script>` deben cargarse en ese orden.

---

## Las pantallas

La barra de navegación tiene cuatro secciones: **Hoy · Histórico · Notas ·
Ajustes**. (Ejercicios salió en la 2.2.0: el entreno se apunta en otra app y
aquí queda el hábito "Entrenar". Plan salió de la barra en la 2.3.0: se entra
por *Planificar* de Histórico.) Sistema (hasta la 2.3.0 se llamaba Progreso) tampoco está en ella: se abre desde la
chapa de nivel y rango de arriba a la derecha.

**Cabecera.** El día que estás mirando en grande, con flechas para ir hacia
atrás y un calendario para saltar a cualquier fecha. A la izquierda, el rombo
`◈` de la racha de cumplimiento: en el color de la app a cero, cian y con el
número en racha, rojo y latiendo si hoy está en juego (2.3.3). Junto al
calendario, el lápiz violeta (icono de línea) de la racha de registro, siempre
a la vista. Al tocarlos se explican. A la derecha, la chapa con nivel,
rango y EXP. Debajo, la barra del día con su cuenta (`5/9`).

**Hoy.** Los hábitos del día agrupados por categoría. Los ya cumplidos se
apartan a un cajón plegado al final. Debajo: los hábitos en pausa, el botón
*Anotar el día*, el peso del día y la nota del día. De lunes a miércoles, arriba
del todo, el **resumen de la semana pasada** (cumplimiento contra la anterior,
días perfectos, racha, lo que más se escapó, Redes y peso) con el botón para
planificar la semana en curso; se quita con ✕ hasta la semana siguiente. Si la
semana está sin planificar, una línea discreta lo recuerda (el domingo, si lo
está la que viene). Durante una ausencia, otra línea dice hasta cuándo dura.
Con **misiones** aceptadas (2.6.0), una tarjeta arriba con su progreso; tocarla
lleva a Plan. Con la semana planificada y sin misiones, una línea invita a
elegirlas.

**La EXP en cada tarjeta** (2.9.0). A la derecha de la barra de progreso, una
ficha pequeña con lo que da el hábito ese día (`+25`). Cuanto más difícil, más
viva: violeta con *Difícil* (40) y ámbar con *Muy difícil* (50). En verde
cuando ya está ganada. En los hábitos a evitar dice el próximo hito y cuánto
falta (`+100 en 12 d`), porque no pagan por día. No cuenta los bonos de día
bueno o perfecto, que son del día y no del hábito. En el ordenador, al pasar
el ratón por encima, explica la dificultad o el hito. Va junto a la barra y no
junto al nombre para no cortar nombres largos en el móvil. Siempre hay uno por delante:
desde la 2.9.0, pasados los 100 días sin caer, +50 cada 30 días más
(PROGRESION.md, apartado 3). Se puede ocultar en *Ajustes → EXP de cada
hábito* (2.9.1, `settings.showXp`, encendido de entrada); solo cambia lo que
se ve, la EXP se cobra igual.

**La EXP vuela a la chapa** (2.9.2). Al cumplir un hábito, un «+25 EXP» sale
de su tarjeta (de la ficha de EXP si está a la vista), sube un poco, se queda
un instante y vuela hasta la chapa de nivel, que da un pequeño salto con un
destello. La cifra es lo que de verdad ha sumado: si ese hábito deja el día
bueno o perfecto, lleva también el bono. Va con *Efectos* de Ajustes y no sale
si el sistema tiene activado *reducir movimiento* (`floatXp()` en `ui.js`).

**Detalles del Sistema** (2.9.3):

- *Tarjetas que brillan con la racha*: un halo suave del color del hábito a
  partir de 7 días seguidos, más intenso desde 30 y **dorado** (respirando
  despacio) desde 100. En los de evitar, días sin caer. Es una sombra: no
  mueve nada.
- *Misión diaria completada*: al cumplir todo el día sale la ventana del
  Sistema, en dorado, con la EXP del día (hábitos y bono) y la racha ◈. Si
  coincide con una subida de nivel, salen una detrás de otra.
- *Números que ruedan*: el `3/9` del día y el nivel giran al cambiar (hacia
  arriba si suben), y la EXP de la chapa cuenta hasta la cifra nueva.
- *Anillo de nivel vivo*: se llena despacio con un destello al ganar EXP; al
  subir de nivel termina de llenarse, se vacía y vuelve a llenarse.
- *Color del rango*: el anillo, la pastilla de EXP que vuela y, al ascender de
  rango, el confeti y la etiqueta de la ventana van en el color de tu rango
  (E celeste, D verde, C amarillo, B naranja, A rojo, S rosa… X blanco).

Lo que se mueve va con *Efectos* y respeta *reducir movimiento*; sin ellos,
los valores cambian de golpe como antes y el día perfecto es el aviso de
siempre. El brillo de las rachas y los colores de rango se ven siempre (el
dorado deja de respirar con *reducir movimiento*).

**Más Sistema** (2.9.4):

- *Misiones diarias*: la primera vez que abres la app cada día (también si
  vuelves a ella pasada la medianoche), una ventana del Sistema con los hábitos
  que faltan hoy, la EXP de cada uno (los que más dan primero, hasta seis) y
  lo que hay en juego en total con el bono de día perfecto. Una vez al día por
  dispositivo (`habitTracker.dailySeen`, aparte de tus datos). No sale si no
  queda nada, ni al abrir desde un atajo del icono.
- *Penalización en rojo*: un día en blanco que resta EXP abre una ventana roja
  «PENALIZACIÓN · −25 EXP» con el día, seguida del aviso con *Ir al día*. Al
  rellenarlo, otra en verde: «Penalización anulada · +25 EXP».
- *Avisos del Sistema*: todos los avisos de abajo llevan la etiqueta
  `[SISTEMA]`, fondo azul noche, borde cian y el canto izquierdo de su color
  (verde si va bien, rojo si es un error, violeta en logros). Son oscuros
  también con el tema claro, como la pantalla del Sistema.
- *Sonido del Sistema*: en *Ajustes → Preferencias* (apagado de entrada). Un
  acorde que sube al subir de nivel, dos notas al completar el día, dos graves
  en una penalización y un «ding» en lo demás. Lo genera el navegador, sin
  archivos. Al abrir la app, el navegador puede no dejar sonar nada hasta
  que toques la pantalla.

Las ventanas nuevas van con *Efectos*; sin ellos, la penalización y su
devolución son los avisos de siempre y no hay ventana de misiones.

**Nota del día** (2.10.0). Cada día recibe una letra según lo cumplido de lo
que tocaba (solo los hábitos que se hacen): **S** el día perfecto, **A** desde
el 80%, **B** desde el 60%, **C** desde el 40%, **D** desde el 20% y **E** por
debajo (`St.dayGrade()`). Sale junto al `3/9` de la cabecera («Hoy vas en
rango B»), y hoy solo a partir del primer hábito cumplido. En el calendario
de Histórico, en la esquina de cada día (en la vista de año no cabe). Colores:
S dorada, A verde, B cian, C violeta, D naranja, E gris.

**Registro del Sistema** (2.10.0). En el Sistema, plegable y a todo el ancho
en el ordenador. Es el histórico de **toda la EXP que entra y sale y por qué**:

- Arriba, la EXP neta de hoy, de 7 días y de 30 días.
- *De dónde sale tu EXP (30 días)*: barras por origen —hábitos cumplidos,
  bonos de día bueno y perfecto, misiones, hitos de evitar y penalizaciones
  netas—.
- La lista, por días y con la hora, con aspecto de terminal: `+25 HÁBITO
  Cumplido: Lectura`, `+65 BONO Bono de día perfecto`, `−25 PENAL.
  Penalización: día 8 nov en blanco`, `+25 ANULADA…`, `+50 MISIÓN…`,
  `+100 HITO Un mes limpio: Gula`. También lo que no da EXP: subidas de
  nivel, rangos nuevos, logros y objetivos cumplidos. Desmarcar sale en negativo.
- Filtro *Todo / EXP / Hitos* y *Ver más* (60 líneas de entrada).

Guarda las 1.500 líneas más recientes (unos 150 KB, más de un año de uso
normal). **Empieza el 1 de enero de 2027** (2.10.1, `S.SYSLOG_FROM`): hasta
entonces la tarjeta solo dice cuándo empieza, no se apunta nada y lo que
hubiera apuntado la 2.10.0 se descarta. El primer día de 2027 que se abra la
app, antes de cobrar nada, se escribe la primera línea con la EXP acumulada
hasta ese momento. Con los hábitos a evitar ocultos, sus líneas salen como
«Hábito privado».

**Arranque, estado e interferencia** (2.10.3):

- *Pantalla de arranque*: al abrir la app, un segundo de «SISTEMA ·
  Sincronizando con el jugador…» que se escribe solo y se funde; tocarla la
  quita. Interruptor en *Ajustes → Preferencias* (encendido de entrada,
  `settings.bootSplash`). Está en el HTML para salir desde el primer
  fotograma; un script mínimo en el `<head>` la esconde antes de pintar si
  está apagada, sin *Efectos* o al abrir desde un atajo, y el CSS la retira
  solo a los 4 s si el JS no llegara a cargar. La ventana de misiones del día
  espera a que se quite.
- *Ventana de estado*: la chapa de nivel abre primero una ventana «ESTADO DEL
  JUGADOR» con el nivel, el rango (en su color), la barra de EXP del nivel,
  racha ◈, racha de registro, el día de hoy con su nota, los logros y los
  cinco atributos. *Abrir el Sistema* lleva a la pantalla completa; *Cerrar*,
  tocar fuera o Escape la cierran.
- *Interferencia al ascender de rango*: la ventana de subida entra con medio
  segundo de fallo de señal (tiembla, se corta en franjas y separa rojo y
  cian) y después escribe su texto. Con *Sonido del Sistema*, unos chasquidos
  desafinados. Solo en los ascensos de rango, no en cada nivel.

**Estilo del Sistema** (2.10.4). Una tarjeta propia en Ajustes reúne todo lo
que da aire de Sistema a la app, cada cosa con su interruptor:

- *Modo Sistema total* (encendido): la paleta azul noche del Sistema en todas
  las pantallas, también con el tema claro; tarjetas con filo cian y títulos
  de terminal en mayúsculas. Solo cambia los tokens de color y unos títulos.
- *Fondo vivo* (encendido): una rejilla cian tenue detrás de toda la app con
  un barrido lento de luz (el barrido va con *Efectos* y se para con *reducir
  movimiento*).
- *Color del rango* (encendido): el color principal de la app es el de tu
  rango (E celeste, D verde, C amarillo, B naranja, A rojo, S rosa… X blanco)
  y cambia solo al ascender. Con colores muy claros, el texto de los botones
  pasa a oscuro para que se lea. Apagado, manda el *Color predeterminado*.
- *Sonido del Sistema* y *Pantalla de arranque*, que antes estaban en
  Preferencias, y la **duración de la pantalla de arranque**: 2, 4 (de
  entrada), 6 u 8 segundos.

La **pantalla de arranque** muestra ahora, al terminar de escribir
«Sincronizando con el jugador…», un resumen de tu estado: nivel, rango, EXP
del nivel y total, rachas, el día de hoy, logros y los cinco atributos.
Tocarla la quita. Un script mínimo en el `<head>` aplica el modo Sistema y el
fondo antes de pintar, para que no se vea un instante el tema normal.

**Confirmaciones del Sistema** (2.10.4). Las preguntas de «¿seguro?» ya no son
la ventana gris del navegador: eliminar un hábito o un objetivo, reiniciar la
progresión, importar una copia, borrar todo, desbloquear una semana, aceptar
misiones, terminar o cancelar una ausencia y descartar el temporizador abren
una ventana del Sistema con su explicación, en rojo si no se puede deshacer y
en cian si no es peligrosa. *Cancelar* está enfocado de entrada; Escape o
tocar fuera cancelan.

**Resultado del día** (2.10.4). La primera vez que abres la app cada día, antes
de las misiones diarias, una ventana con cómo fue ayer: su nota («Rango C», en
el color de la nota), la EXP que dio (hábitos y bono, menos la penalización si
quedó en blanco), cuántos hábitos cumpliste y la racha ◈.

**Atributos con rango de letra** (2.10.4). Cada atributo lleva su letra según
su valor: S desde 90, A desde 75, B desde 60, C desde 40, D desde 20 y E por
debajo, con los colores de la nota del día. Sale en la ventana de estado, en
la pantalla de arranque y en *Estado del jugador* del Sistema.

**Atributos que suben de rango** (2.10.5). Cuando un atributo alcanza una
letra que nunca había tenido (por ejemplo, STR de C a B), sale la ventana
«RANGO DE ATRIBUTO · STR · B» con su barra llenándose, y queda en el registro
del Sistema (desde 2027). Se guarda la mejor letra de cada uno
(`game.attrBest`): si baja y vuelve a subir, no se repite. Al actualizar se
apuntan las letras de ese momento sin anunciar nada.

**Transición entre pantallas** (2.10.5). Al cambiar de sección, una línea de
escaneo cian baja por la pantalla en medio segundo. Interruptor en *Estilo del
Sistema* (encendido, `settings.sysScan`); va con *Efectos* y no sale con
*reducir movimiento*.

**Tarjeta de jugador** (2.10.5). El botón *Compartir* de la ventana de estado
crea una imagen de 1080×1350 con tu estado al estilo del Sistema: nivel, rango
en su color, EXP, rachas, el día de hoy, logros, los cinco atributos con su
letra y la fecha. En el móvil abre el menú de compartir (como *Guardar
copia*); en el ordenador se descarga como `jugador-AAAA-MM-DD.png`.

**Análisis del hábito** (2.10.6). La ficha de cada hábito lleva su **rango**
junto al nombre: la letra (S–E, la escala de los atributos) de su constancia en
los últimos 30 días; en los de evitar, de los días limpios. La primera vez que
abres una ficha cada día, la línea de escaneo la recorre y sale un momento el
sello «ANÁLISIS COMPLETADO · RANGO B». Va con el interruptor de *Transición
entre pantallas*; la lista de fichas ya analizadas hoy es del dispositivo
(`habitTracker.analyzed`).

**Novedades del Sistema** (2.10.6). La primera vez que abres una versión nueva
sale «ACTUALIZACIÓN DEL SISTEMA · v2.10.6» con lo que trae, antes del resultado
del día y las misiones. Las novedades están en `CHANGELOG` (`ui.js`); la última
versión vista, en `habitTracker.seenVersion`.

**Ajustes plegables** (2.10.6). Preferencias, Estilo del Sistema, La pantalla
Hoy, Privacidad, Todos tus hábitos y Tus datos se pliegan y despliegan como
los del Sistema, y cada uno recuerda cómo lo dejaste. La versión queda a la
vista abajo.

**Penalización por perder la racha** (2.10.6). Tarjeta plegable en el Sistema.
Perder la racha ◈ cuesta **25 EXP** y nunca baja de nivel:

- *Automática* (interruptor en la propia tarjeta, encendido): cada día ya
  cerrado en que se rompe una racha de 3 días o más resta 25. Si después
  arreglas ese día (lo marcas, o lo salvas con un comodín), se devuelven:
  «Racha recuperada». Un día que ya restó por quedar en blanco no resta otra
  vez. Mira como mucho 31 días atrás y no cobra rachas rotas de antes de
  activarla.
- *Manual*: el botón **Aplicar −25 EXP**, con su ventana de confirmación, para
  penalizarte cuando tú decidas.

La tarjeta dice tu racha actual y cuántas has perdido este mes.

**Misión de castigo** (2.11.0). Interruptor en esa misma tarjeta (encendido);
las reglas, en Ajustes → *Misión de castigo*. Cuando fallas en un mismo día
**2 hábitos a evitar distintos** (1, 2 o 3), el Sistema lanza un castigo al azar
de tu lista (flexiones, abdominales, sentadillas, plancha… una por línea, con la
cantidad delante) con la estatua sonriendo y una cuenta atrás de **15 minutos**
(10, 15 o 30):

- Una barra roja encima de la navegación lleva el tiempo; en los dos últimos
  minutos parpadea. Al terminar, **Cumplida** (con confirmación) y la ventana
  verde «Castigo superado». Es un sistema de honor.
- Si se acaba el tiempo: **−25 EXP** (25 o 50), y **sí puede bajar de nivel**,
  aunque nunca de 0 EXP. Queda en el registro.
- Cada hábito más que falles ese día lanza otro castigo **multiplicado**: ×2,
  ×3… (el tercero con 2 de umbral: 2 × la cantidad).
- Si deshaces el fallo que lo lanzó, la misión en marcha se cancela sin coste.
- La hora límite se guarda: con la app cerrada sigue contando, pero no hay
  alarma (una PWA no puede avisar sin servidor); al volver, si caducó, se cobra.
- Al encender el interruptor, lo ya fallado ese día no cuenta. Al apagarlo,
  las misiones en marcha se cancelan.

**Sonidos de Solo Leveling** (2.11.0), en `sonidos/`: *okiro* al despertar en la
pantalla de arranque, *sistema* en las ventanas del Sistema y en la de estado,
*subida de nivel* al subir. Con *Sonido del Sistema* encendido, la pantalla de
arranque espera un toque («Toca para despertar»): los navegadores no dejan
sonar nada sin un gesto. Si en 15 s no tocas, arranca en silencio.

Desde la 2.11.1 **solo suenan esos tres archivos**: ni pitidos sintetizados ni
«tic» por letra (la interferencia del ascenso de rango va en silencio). Para que
coincidan con lo que se ve:

- Se precargan al arrancar (`loadSounds()`: un `<audio>` por archivo), mientras
  se ve la pantalla de arranque. Cada archivo se baja entero a memoria (un
  `blob:`), porque con el enlace normal el navegador no deja adelantar hasta
  tenerlo descargado y el salto del silencio no se aplicaba.
- Empiezan donde de verdad suenan, saltando el silencio inicial: `sistema.mp3`
  trae 0,43 s de silencio delante, que era el retraso que se notaba. Las cifras
  van en `SOUND_FILES` y, si el navegador puede, `measureSilence()` las vuelve a
  medir al cargar con un `OfflineAudioContext` (la primera muestra por encima
  del 5 % del pico), sin reproducir nada.
- Al tocar «Toca para despertar», *okiro* suena dentro del mismo toque y a los
  0,35 s empieza a escribir, algo más despacio que antes (32 ms por letra).
- Al encender *Sonido del Sistema* en Ajustes suena el del Sistema, para
  comprobarlo.

La 2.11.1 los pasó a Web Audio y en el móvil se quedaron mudos (en Android un
`AudioContext` solo despierta con ciertos toques; en iPhone, además, calla con
el modo silencio). La 2.11.2 vuelve a `<audio>`, que sí suena, y conserva la
precarga y el salto del silencio.

**Detalles del Sistema** (2.12.0). Apartado propio en Ajustes, con un
interruptor para cada uno (todos encendidos de entrada):

- *Rango de cada hábito*: una letra en la esquina del icono de cada tarjeta
  según su racha (en los de evitar, días sin caer): E, D a los 3 días, C a los
  7, B a los 14, A a los 30 y **S a los 60**, con los colores de los rangos del
  jugador. Las de rango S llevan el borde violeta y la letra late (las de 100
  días mantienen su dorado). `habitRankOf()` en `ui.js`.
- *La EXP vuela a la chapa*: ya existía desde la 2.9.2 (`floatXp()`); ahora
  deja una estela de dos copias más tenues y se puede apagar.
- *Cifras que suben contando*: la EXP de la cabecera ya contaba (`countTo()`);
  ahora también la cifra grande de las ventanas del Sistema («−25 EXP»,
  «20 FLEXIONES», el nivel), la EXP y el nivel de la ventana de estado y los
  del arranque (`countText()`). No cuenta lo que no sean enteros (una versión,
  una hora).
- *Llamas de maná* (hasta la 2.13.0, *polvo de maná*): hilos de fuego azul
  medio, con la punta más clara, que suben ondeando por detrás de la ventana de
  estado y de la pantalla de arranque, con un resplandor que respira abajo
  (`manaDust()`; el span sube y su `::before` ondea con el eje abajo). Desde la
  2.13.3 tienen **profundidad**, como una cámara con poco foco: al fondo el
  doble de llamas (`.mana__far`, al 30 % y desenfocada la capa entera, que sale
  más barato que difuminar cada una) y delante unas pocas **líneas de energía**
  finas y nítidas que suben más deprisa y más arriba (`.mana__near`, al 45 %).
  Va con *Efectos* y respeta *reducir movimiento*. El ajuste sigue llamándose
  `manaDust`.
- *Aviso en el icono de la app* (Badging API): con la app instalada, el número
  de hábitos que faltan hoy, o solo un punto si hay una misión de castigo en
  marcha. Funciona en Windows, macOS, ChromeOS e iPhone (con permiso de
  notificaciones); **Chrome para Android, de momento, no lo admite**, y Ajustes
  lo dice. Solo se toca el icono cuando cambia lo que tiene que enseñar.
- *Ventana al crear un hábito*: «Nueva misión registrada», con el nombre, la
  EXP que da (o el primer hito, en los de evitar), el atributo al que suma
  según su categoría y los días que toca. Apagada, el aviso de siempre.

**Barras de HP y MP** (2.13.0). HP son los *hit points*, la **vida**, y MP los
*mana points*, el **maná**, como en los juegos de rol. En la cabecera (dos
líneas finas bajo la barra del día), en la ventana de estado y en la pantalla
de arranque, donde se llenan al aparecer. Desde la 2.13.4 van **sobre 100**:
**HP** empieza en 100 y cada hábito a evitar en el que caes ese día le quita su
parte (con 4, 25 cada uno: 100 → 75 → 50…); con 25 o menos la cifra se pone
roja y la barra parpadea, y a 0 parpadea entera. **MP** empieza en 0 y cada
hábito cumplido le suma su parte (con 9, unos 11 cada uno), hasta 100. Se
redondea a enteros. Al pasar el dedo o el ratón, dice de dónde sale
(«1 de 4 hábitos a evitar fallados hoy»). Sale de `St.dayStats()` (`slips`, `avoidTotal`,
`done`, `total`), así que no guarda nada ni toca la EXP (`paintHpMp()`). Sin
hábitos a evitar no hay barra de HP, y con *Ocultar los hábitos a evitar* se
esconde. Se apaga en *Detalles del Sistema*.

**Castigo mayor con HP a cero** (2.13.0). Si caes el mismo día en **todos** tus
hábitos a evitar, salta una vez ese día el castigo mayor: la estatua en versión
intensa (más roja, temblando, unos 3 s), «HP AGOTADO · CASTIGO MAYOR» y **toda
tu lista de castigos de una vez**, con el doble de tiempo (30 min como mínimo)
y **el doble de EXP en juego** (−50 de entrada; también puede bajar de nivel).
Va aparte de los castigos normales, en la misma barra roja (más intensa, «Castigo
mayor»), y se cumple igual, con *Cumplida*. Si deshaces un fallo y el HP sube,
se cancela sin coste; los fallos de antes de activar los castigos no lo
disparan. Interruptor en Ajustes → *Misión de castigo* (`syncMajorPunish()`,
misiones con `major: true`).

**Sonidos uno por uno** (2.13.0). Apartado *Sonidos* en Ajustes: el interruptor
general y uno por sonido, cada uno con un botón ▶ para escucharlo aunque esté
apagado: *despertar* («Okiro»; apagado, el arranque ya no pide el toque),
*ventanas del Sistema*, *ventana de estado*, *subida de nivel*, *hábito
cumplido* (2.13.1: el mismo sonido de subir de nivel cada vez que cumples un
hábito, desde `withScoring()`) y *misión de castigo* (la ventana al saltar, al
cumplirlo y al no cumplirlo). `playFile(nombre, ajuste, forzar)`.

Desde la 2.13.2 el sonido de subida de nivel (también el de hábito cumplido)
suena **la mitad**: `SOUND_FILES.nivel.cut = 0.5` corta a la mitad de lo que se
oye (de `from` a `end`, el último tramo audible, medido al cargar) mirando la
posición real del audio, con 0,15 s de desvanecido (`cutSound()`). En iPhone,
donde el volumen no se puede tocar, se para sin desvanecido. El archivo no se
toca.

**Nombre de jugador** (2.23.0). En *Estilo del Sistema*, «Tu nombre de jugador»
(hasta 20 letras): el Sistema te saluda por tu nombre al arrancar y en las
misiones diarias («Buenas tardes, Alejandro.»), y sale en tu ventana de estado
(«Jugador: Alejandro · Día 45 con el Sistema») y en la tarjeta para compartir.
Vacío, te llama «jugador». Va en tus ajustes (y por tanto en tu copia).

**Daño en el HP** (2.23.0). Al caer en un hábito a evitar, la barra de HP de la
cabecera tiembla, destella en rojo y sale volando «−25 HP» (lo que has perdido
sobre 100). Se compara el HP de hoy antes y después de cada acción
(`syncHpHit()`), así vale para fallos, franjas y máximos. Va con *Efectos* y con
las barras de HP/MP.

**Rareza de misión** (2.23.0). El borde de cada tarjeta lleva el color de su
dificultad de ese día, como los objetos de un juego: gris (común, +10), verde
(poco común, +20), azul (rara, +25), morado (épica, +40) y dorado con un brillo
que respira (legendaria, +50). El canto izquierdo sigue siendo el de la
categoría. En la vista «Misión diaria» tiñe el nombre. Los hábitos a evitar no
tienen. Interruptor en *Detalles del Sistema*.

**Apertura de portal** (2.23.0). Al abrir tu ventana de estado o el Sistema, un
anillo azul nace en la chapa del nivel y se abre hasta cubrir la pantalla en
0,45 s, como una puerta. Interruptor en *Estilo del Sistema*.

**Formato del Sistema** (2.22.0). Cambios de aspecto, cada uno con su
interruptor para probarlo y volver atrás (los «nombres de la serie» de esa
versión se quitaron en la 2.23.0, a petición):

- **Vista «Misión diaria»** (*La pantalla Hoy*, apagada de entrada): Hoy como una
  sola ventana del Sistema —«SISTEMA · MISIÓN DIARIA · Completa las misiones de
  hoy · 3 / 9»—, cada hábito una línea con su icono, nombre en letra de
  terminal, contador a la derecha (`[3/10]`, `[1/1]`, `[LIMPIO]`, `[✕ 1]`) y su
  control; los cumplidos en verde. Abajo, en rojo: «Advertencia: si no llegas al
  listón de la misión diaria, tu racha ◈ se romperá». Son las mismas tarjetas
  con otro CSS (`data-quest-view`), así que marcar, − y + funcionan igual. Manda
  sobre la rejilla mini.

- **Iconos del Sistema** (apagado): iconos de línea con brillo en vez de emojis,
  por categoría (pesa, cristal, libro, escudo; espada para el hábito de
  entreno), en las tarjetas y en la ficha.
- **Fuente del Sistema** (apagada): letra estrecha para títulos, cifras y
  ventanas. No se descarga nada: usa la del propio dispositivo (Bahnschrift,
  Roboto Condensed, Avenir Next Condensed…), así funciona sin conexión.
- **Materialización** (encendida): al cambiar de pestaña, las tarjetas se
  proyectan de arriba abajo con un destello, 0,3 s y 22 ms entre una y otra.
  Solo al cambiar de pestaña, no al marcar. Va con *Efectos*.

**Dificultad del Sistema** (2.21.0). En *Estilo del Sistema*: **Normal**, **Difícil**
(penalizaciones y castigos ×1,5, bonos de día bueno y perfecto ×1,25) o
**Pesadilla** (×2 y ×1,5, sin comodines y con la estatua al perder una racha). Se
cambia una vez por semana y vale desde el día siguiente. La ventana de estado
dice el modo. Detalle en PROGRESION.

**Juramentos** (2.21.0). En la ficha de un hábito: «Jurar» 7, 14, 21, 30 o 60
días cumpliéndolo (o sin caer, si es a evitar). Confirmación con lo que hay en
juego, ventana «Juramento sellado», una línea morada en Hoy con cómo vas y, al
final, «Juramento cumplido · +150 EXP» o «Juramento roto» con la estatua y la
mitad en contra. Los pasados quedan en la ficha. Como mucho 3 a la vez.

**Evolución de misión** (2.21.0). A los 60 días de racha (y cada 60 más) el
Sistema propone subir el hábito un escalón de dificultad desde mañana (+25 →
+40 → +50 EXP): «La misión ha evolucionado». La meta no cambia, para no
reescribir el histórico.

**Crónica del jugador** (2.21.0). En el Sistema, una línea del tiempo con tus
momentos clave: rangos confirmados con su fecha real, sombras extraídas,
resurrecciones, enemigos debilitados, juramentos, evoluciones y récords de racha
◈ (7, 14, 30, 60, 100…). Hasta 150.

**Ascensos fieles a la realidad** (2.21.0). Si bajas de nivel (un reajuste, una
penalización), los ascensos por encima de tu nivel salen del registro. Y desde
la prueba de ascenso cada nivel lleva el rango que tenías de verdad ese día, con
cada rango confirmado como línea propia con su fecha.

**Hábitos dormidos** (2.21.0). En una ausencia, Hoy enseña aparte «Dormidos ·
ausencia» los hábitos que tocaban: puedes apuntarlos para tu histórico, sin EXP
ni rachas. En la ficha y en la rejilla semanal lo apuntado esos días se ve con
borde discontinuo (y la «z» si no apuntaste nada).

**Bandeja del Sistema** (2.20.0). En el Sistema, encima del registro: las
**últimas 30 ventanas** que han saltado, de la más nueva a la más vieja, con su
icono, título, cifra y fecha y hora. Tocar una la **vuelve a abrir tal cual**
(sin guardarse otra vez, y aunque ese tipo esté apagado). Filtros Todas /
Progreso / Avisos / Castigos (los grupos de Ajustes → Ventanas del Sistema) y
botón para vaciarla. Las que salieron como **aviso pequeño** por estar apagadas
quedan **sin leer**: un punto rojo en la chapa del nivel lo avisa hasta que abres
la bandeja. Se guarda **aparte de tus datos**, en su propia clave del navegador
(`habitTracker.inbox`, solo lo justo de cada ventana y como mucho 30, unos pocos
KB): no entra en la copia de seguridad ni cambia el esquema.

**Ausencias que congelan todo** (2.19.0). Una ausencia pausa **todos** los
hábitos esos días, también los de evitar: el selector de hábitos desaparece del
formulario. Nada sube ni baja solo. Al actualizar, la ausencia en curso se
reajusta una vez («Reajuste del Sistema», con lo restado y el nivel antes y
después). Detalle en PROGRESION.

**Prueba de ascenso** (2.19.0). Llegar al nivel de un rango abre su prueba:
«PRUEBA DE ASCENSO · Rango C · 4 días perfectos en 7 días» (ventana dorada).
Mientras dura, una línea dorada en Hoy y en la ventana de estado («2 de 4 días
perfectos · quedan 3 días») y «RANGO D → C?» en el HUD. Superada, «Ascenso
confirmado» con el color del rango; fallada, otra prueba al día siguiente. Al
actualizar, un rango alcanzado hace menos de 30 días vuelve al anterior hasta
superar su prueba. Detalle en PROGRESION.

**Ventanas del Sistema a la carta** (2.19.0). Ajustes → *Ventanas del Sistema*:
los 21 tipos de ventana en cuatro grupos (al abrir, progreso, avisos y
castigos), cada uno con ▶ (la enseña de ejemplo) y su interruptor. Apagada, sale
como aviso pequeño abajo (y lo que viniera detrás, como la zona de
penalización, pasa igual). `settings.winOff` (ids) y `WIN_TYPES` en ui.js.

**Panel de amenazas** (2.19.0). En el Sistema, tus hábitos a evitar del más
peligroso al que menos: su letra, el % de los últimos 30 días, la tendencia
contra los 30 anteriores (▲ más, ▼ menos) y, si cae al menos dos veces el mismo
día de la semana en 90 días, «sobre todo los viernes».

**Rango de amenaza** (2.18.0). Cada hábito a evitar lleva arriba a la derecha de
su tarjeta una letra de E a S (☠B) según la parte de los últimos 30 días ya
cerrados en que te ganó (cayste o te pasaste del máximo): **S** la mitad o más,
**A** desde el 30 %, **B** desde el 15 %, **C** desde el 7 %, **D** alguna vez y
**E** ninguna (`St.threatOf()`; hoy no cuenta, así no baila mientras apuntas).
También en su ficha, con el porcentaje. Cuando la letra **baja**, ventana
«ENEMIGO DEBILITADO · B → C» (`game.threat` guarda la última de cada uno; la
primera vez solo se apunta). Interruptor en *Detalles del Sistema*.

**Ejército de sombras** (2.18.0). Un hábito que llega a **30 días de racha** —o
uno a evitar que lleva 30 días sin ganarte: un enemigo vencido— se extrae como
sombra: «EXTRACCIÓN DE SOMBRA · ¡Levántate!», en una ventana morada que humea.
Pasa a tu ejército, en la ventana de estado, donde le pones nombre con ✎
(Intro guarda, Escape cancela). Su grado sale de la mejor racha: Soldado,
Caballero (60), Élite (100), Comandante (180) y Mariscal (365). Si la racha se
rompe (se mira el último día cerrado), la sombra **cae** (gris y tachada) y
vuelve a **levantarse** al llegar otra vez a 7 días de racha. No dan EXP.
`game.shadows` (hábito → `{ name, at, fallen }`). Interruptor en *Detalles del
Sistema*.

**Guía del Sistema** (2.17.0). Pantalla propia (desde el botón *Guía* del
Sistema, «Cómo funciona todo esto» en la ventana de estado y *Guía del Sistema*
en Ajustes) con 15 apartados plegables: EXP y nivel, rangos, rachas, HP y MP,
estados alterados, aura, misión de castigo, resurrección, días en blanco y
comodines, misiones semanales, hitos y enemigos, rivales, tareas, atributos, y
logros y objetivos. Cada uno lleva, en cian bajo el título, **cómo vas tú ahora**
(«◈ 4 días · se vuelve azul en 3 días más», «si el día acabara ahora, mañana:
Concentración») y dentro la explicación. Vive en `GUIDE` (ui.js).

**Resurrección de racha** (2.17.0). Si pierdes una racha ◈ de 14 días o más, al
día siguiente: «RACHA PERDIDA · 21 días · Misión de resurrección: 3 días
perfectos». Mientras dura, una línea morada en Hoy dice cómo vas. Cumplida,
«¡LEVÁNTATE!»: el día en que cayó queda salvado sin gastar comodín y la racha
vuelve entera. Un día no perfecto la hace fallar. Interruptor en *Estilo del
Sistema*. Detalle en PROGRESION.

**Aura avivada** (2.17.0). Con Disciplina o Concentración, el aura arde más
rápido, con chispas cian y un anillo que late; sin racha de 7 días, un estado
bueno ya enciende un aura cian.

**Zona de penalización** (2.16.0). Tras la ventana de un castigo —el normal, al
apuntar fallos en hábitos a evitar, y el mayor—, justo después de la estatua,
la pantalla entera se vuelve un **desierto rojo**: cielo granate, un sol pálido,
tres capas de dunas y arena que vuela de lado. Encima, «ZONA DE PENALIZACIÓN»,
la **cuenta atrás en grande** (roja y latiendo en los 2 últimos minutos), el
castigo (o la lista entera en el mayor, que además tiembla), lo que cuesta no
cumplirlo y dos botones: *Cumplida* (pide la misma confirmación que la barra) y
*Minimizar*. Minimizada queda la barra roja de siempre; **tocarla** (fuera de
*Cumplida*) la vuelve a abrir, y Escape la minimiza. Se cierra sola al cumplir
o caducar todos los castigos. Interruptor en *Misión de castigo*
(`punishZone`).

**Aura del jugador** (2.16.0). La chapa del nivel desprende llamas según tu
estado: **azules** desde 7 días de racha ◈, **moradas** desde 30, **doradas**
desde 100, y **grises y apagadas** si hoy arrastras Fatiga o Herido (manda
sobre la racha). Sin racha ni estados malos, nada. `paintAura()` en cada pintado
de la cabecera (`data-aura` en la chapa). Interruptor en *Detalles del Sistema*.

**Rivales** (2.16.0). En la ventana de estado, tú contra ti: tu EXP de hábitos
de los últimos 7 días (con bonos y estados) contra la de los 7 días que
acababan **hace 30 días, 3 meses, 6 y 9 meses** (`St.rivals()`), en verde si vas
por delante y en rojo si no; «aún sin datos» si entonces no usabas la app.
Tareas, misiones y penalizaciones no cuentan: solo lo que se puede rehacer de
tus registros. Superar a uno abre «RIVAL SUPERADO» (una vez por semana y rival,
`game.rivalWeek`; si caen varios a la vez, una sola ventana con el más lejano).
La primera vez, al actualizar, se apunta sin celebrar. Interruptor en *Detalles
del Sistema*.

**Enemigos derrotados** (2.16.0). Cada día ya cerrado sin caer en un hábito a
evitar (o sin pasarte del máximo) es un enemigo derrotado. El total sale en la
ventana de estado («⚔ Enemigos derrotados») y el de cada hábito en su ficha
(«⚔ 41 enemigos derrotados»). Con *Ocultar los hábitos a evitar*, no sale.

**Estados alterados** (2.15.0). Lo que pasó ayer deja estados que cambian la EXP
de tus hábitos hoy: **Disciplina** (racha ◈ de 7 días o más, +5 %),
**Concentración** (ayer todo cumplido, +5 %), **Fatiga** (ayer caducó un
castigo, −10 %) y **Herido** (ayer HP a 0, −5 %). Se fijan una vez al empezar el
día y van como un bono aparte sobre lo ganado en hábitos (el detalle, en
PROGRESION). Salen en la ventana de estado (icono, nombre, por qué y efecto), en
la barra HUD y al principio de la ventana de misiones diarias. Interruptor en
*Estilo del Sistema*.

**Barra HUD** (2.15.0). En Hoy, bajo el título: «NV 3 · RANGO E · ◈ 12 · STR B»
(el atributo más alto con su letra), los estados del día como chapitas (al
pasar el dedo dicen por qué) y **«Hoy: 125 / 340 EXP»** con su barra: lo ganado
hoy —hábitos, bonos, estados y tareas— contra lo que darías cumpliéndolo todo.
Solo mirando hoy. Interruptor en *La pantalla Hoy*.

**Racha en peligro** (2.15.0). Desde las 20:00, si la racha ◈ sigue viva pero
hoy aún no llegas al listón, una ventana **ámbar** que late: «ADVERTENCIA · 12
días de racha · Se romperá a las 00:00 · Faltan 2 misiones». Una vez al día (se
apunta en `game.warnSeen`), al abrir, al volver a la app o con ella abierta (se
mira cada minuto). Sin efectos, un aviso. Interruptor en *Estilo del Sistema*.

**Saludo del Sistema** (2.15.0). «Buenos días, jugador» (6–14 h), «Buenas
tardes» (14–21 h) o «Buenas noches». Desde la 2.16.1 se escribe en la pantalla
de arranque, justo debajo de «Sincronizando con el jugador…»; si el arranque no
sale (apagado, o abriendo desde un atajo), va en la etiqueta de la ventana de
misiones diarias, como antes.

**Objetivos e hitos como ventanas del Sistema** (2.15.0). Cumplir un objetivo
abre «OBJETIVO CUMPLIDO» en dorado, con la cifra y el hábito; un hito de un
hábito a evitar, «HITO ALCANZADO · +50 EXP» en verde agua. Con los hábitos a
evitar ocultos no sale el nombre (la EXP se cobra igual). Sin efectos, los
avisos de siempre.

**La estatua al arrancar** (2.15.0). El primer arranque del día, si ayer caducó
una misión de castigo, sale la estatua y «EL SISTEMA NO OLVIDA» con lo que costó
y, si toca, que hoy arrastras Fatiga. Si el castigo caducó justo al abrir (con
la app cerrada), ya lo enseña la ventana de castigo no cumplido y no se repite.

**Temas de color por pestañas** (2.15.0). En *Preferencias → Tema de color*:
Cazador (azul), Monarca (morado), Carmesí (rojo), Esmeralda (verde) o Dorado, y
debajo **en qué pestañas se aplica** (Hoy, Histórico, Notas, Sistema, Ajustes;
la ficha de un hábito va con Hoy y el Plan con Histórico). En las demás manda lo
de siempre: el color del rango o el de Preferencias. Cambia el acento de toda la
app al cambiar de pestaña (`effectiveAccent()` mira la vista).

**Tareas sueltas** (2.14.0). Una tarjeta en Hoy, bajo los hábitos, para cosas
de una vez («Llamar al médico»): se escriben y se añaden con Intro o con +.
Hacer una da **+10 EXP**, solo las 5 primeras de cada día (las demás se marcan
pero no suman, y la tarjeta lo dice); desmarcarla o borrarla devuelve lo que
pagó. Suena como un hábito cumplido. Las que no haces **pasan al día siguiente**
con «De ayer» o «Desde el 16 nov · 3 días»; las hechas hoy quedan tachadas al
final y desaparecen mañana. No cuentan para rachas, nota del día, HP/MP ni días
en blanco. Solo salen mirando hoy. Se guardan en `tasks` (id → `{ text, day,
done, xp, t }`); las hechas hace más de 60 días se borran solas. Interruptor en
*Ajustes → La pantalla Hoy*.

**A qué hora lo cumples** (2.14.0). Al marcar un hábito como cumplido **el mismo
día** se apunta la hora (`doneTimes`: hábito → día → minuto; desmarcarlo la
borra; corregir un día pasado no la toca). En su ficha, la tarjeta *A qué hora
lo cumples* dice la hora típica —la mediana de las últimas 30 veces, redondeada
a 5 minutos, con la franja («por la mañana»)— y una barra por cada hora del
día, con la más repetida resaltada. Con menos de 3 veces lo avisa. Los hábitos a
evitar no la tienen. Se guardan 120 días por hábito.

**Cabecera que se encoge** (2.14.0). Al bajar más de 90 px en cualquier
pantalla, la cabecera queda en una franja fina: una chapita «NV 3», la barra del
día, el «3/9», la nota y el HP/MP en dos columnas. Se despliega al volver arriba
(por debajo de 30 px; el margen evita que tiemble) y tocar la chapita sube del
todo. En páginas cortas no se encoge. Interruptor en *Ajustes → La pantalla Hoy*
(`shrinkHeader`, encendido de entrada).

**Rejilla mini** (2.14.0). Hoy en tres columnas (cuatro desde 600 px): cada
tarjeta solo con icono, nombre en dos líneas, su control (check, − y +, franjas
o campo) y la barrita de progreso, todo más pequeño, para marcar rápido. Sin la
ficha de EXP ni el porcentaje. Interruptor en *Ajustes → La pantalla Hoy*
(`miniGrid`, apagado de entrada; `data-mini-grid` en `<html>`).

**Ajustes plegados con resumen y chincheta** (2.12.0). Cada apartado de
Ajustes lleva un icono con su color, el título y **una línea con lo elegido**
(«Tema oscuro · letra normal · controles compactos · con efectos»), que se
recalcula en cada pintado (`FOLD_SUMS` en `ui.js`). La chincheta 📌 lo **fija
arriba y siempre abierto**; los fijados van en el orden en que se fijaron y,
al desfijarlo, vuelve a su sitio plegado. Los fijados se guardan en
`settings.pinnedFolds`, así que van en la copia; qué apartados dejaste
abiertos lo sigue recordando este navegador (`habitTracker.folds`).

**La estatua sola** (2.11.1). Al saltar una misión de castigo, y al no
cumplirla, la estatua aparece primero sola a pantalla completa: sale de la
oscuridad con un brillo rojo, parpadea, se queda unos 2 s y se desvanece; luego
llega el aviso. Tocar la adelanta. Va con *Efectos*.

**Detalles del Sistema** (2.10.7):

- *La racha que brilla*: el ◈ de la cabecera brilla más según la racha: halo
  cian a los 7 días, más intenso con un toque violeta a los 30 y **dorado**
  (latiendo despacio) a los 100. Si hoy está en peligro, manda el rojo.
- *Días perfectos dorados*: en el calendario de Histórico (mes y año), los
  días con nota S llevan borde dorado brillante.
- *Subidas en el calendario*: un ▲ cian en la esquina del día en que subiste de
  nivel, dorado si abriste rango; al pasar por encima dice a qué nivel. Sale
  del registro de ascensos.
- *Destello al cumplir*: al marcar un hábito, un barrido cian cruza su tarjeta.
  Va con *Efectos*.
- *Días con el Sistema*: «Día 312 con el Sistema», contando desde tu hábito más
  antiguo, en la pantalla de arranque, en la ventana de estado y en la tarjeta
  de jugador.

**Días pasados cerrados** (2.10.1). **Ayer sigue abierto todo el día de hoy**
(2.10.2), para apuntar por la mañana lo de anoche: arriba sale «🕓 Ayer sigue
abierto» y se cierra solo a medianoche. A partir de anteayer, un día se abre
**en solo lectura**, como una semana ya planificada: arriba sale «🔒 Día cerrado», los
controles se apagan un poco, la nota y el peso no se pueden escribir, y tocar
un hábito, el ánimo o *Anotar el día* avisa con un botón *Desbloquear*. El
botón del aviso de arriba lo abre («🔓 Día desbloqueado»: los cambios cuentan)
y lo vuelve a cerrar; cambiar de día lo cierra solo. Ir a un día en blanco
desde la ventana de penalización lo abre ya desbloqueado, porque se va a
rellenar. El aviso «Ayer quedó a medias» sigue abriendo la nota de ayer
directamente. El día de hoy nunca se cierra.

**Texto que se escribe solo** (2.10.1). En las ventanas del Sistema, el título,
la etiqueta y la frase de abajo se escriben letra a letra (35 ms por letra)
con un cursor ▌ al final, y la cifra grande y la lista aparecen al terminar el
título. Las letras están desde el principio, invisibles, así que la ventana
no cambia de tamaño. Tocar mientras escribe lo completa; tocar otra vez la
cierra. La ventana dura lo de siempre más lo que tarda en escribirse. La
etiqueta `[SISTEMA]` de los avisos también se escribe. Se escribe en silencio:
el «tic» por letra se quitó en la 2.11.1. El lector de pantalla lee el texto entero de una
vez. Va con *Efectos* y respeta *reducir movimiento*.

**Plan.** Tres partes:

- *El plan de la semana*: qué días toca cada hábito en **esta semana** o en
  **la que viene**, sin cambiar sus días de siempre. Se empieza cuando se
  quiera: un martes se planifica de hoy al domingo, y lo que ya pasó se queda
  como estaba. Al pulsar *Confirmar y bloquear*, la semana queda **bloqueada
  hasta el domingo** (hay 7 segundos para deshacerlo). El domingo, Plan se abre
  directamente en la semana que viene. Sin plan, todo sigue sus días de
  siempre. Planificar no da EXP. **Cada semana se puede desbloquear una vez**
  (2.7.0), esta y la que viene, por si surge algo que impide lo planificado:
  el plan confirmado sirve de punto de partida, lo que ya pasó se queda como
  estaba y, al volver a confirmar, queda bloqueada del todo hasta el domingo.
  Las misiones aceptadas no cambian.
- *Misiones* (2.6.0): hasta tres retos para la semana —cumplir un hábito N
  veces, semana limpia de un hábito a evitar, media por debajo de un máximo,
  N días perfectos o registrar todos los días—. *Sugerir* las propone según la
  semana anterior. Una vez aceptadas no se cambian hasta el domingo y cuentan
  desde ese día. 50 EXP cada una y 50 más por las tres (PROGRESION.md, 11).
- *Ausencias*: un viaje o una temporada fuera. Fechas de inicio y fin, motivo,
  una nota y los hábitos que se pausan (todos marcados de entrada). Esos días
  no se piden, no cuentan como fallados y las rachas se quedan donde estén.
  Una ausencia por venir se cancela; una en curso se termina hoy.

Se entra desde **Planificar** (en negrita, con el icono del calendario) en
Histórico, desde el resumen semanal y desde el aviso de semana sin planificar
de Hoy. *Volver* lleva a la pantalla desde la que se entró.

**Histórico.** La semana en rejilla (hábito × día), los totales de los hábitos
por cantidad, el cumplimiento de la semana y del mes, el calendario en vista
de mes o de año, la gráfica de evolución y la evolución del peso (30 días,
3, 6 o 12 meses, o todo, con la media de 7 días). Debajo, **Peso de un mes**
(2.7.5): un mes y un peso, para rellenar meses pasados sin ir día a día; se
guarda como el día 1 de ese mes y avisa si ese día ya tenía uno. Bajo el peso, el **peso objetivo**:
cuánto falta, a qué ritmo vas y para cuándo llegarías; en la gráfica, una
línea discontinua si el objetivo está cerca de tus datos.

**Notas.** Un campo para escribir la nota de hoy, un buscador, las **notas
libres** (con título opcional, sin día: objetivos, listas, ideas) y todas tus
notas de día en orden, cada una con cómo fue ese día. La fecha lleva a ese día y
el lápiz la edita ahí mismo; vaciarla la borra. Una nota libre que se cierra
vacía se descarta, y al eliminarla hay 7 segundos para deshacerlo. El buscador
filtra las dos listas.

**Ajustes.** Apariencia, qué se ve en Hoy, privacidad, la lista de todos tus
hábitos (con archivados y pausados), copia de seguridad y la información de la
instalación. En *Preferencias*, el interruptor **Restar EXP por días en blanco**
(2.6.0, encendido de entrada): −25 EXP por cada día que acabe sin registrar
nada, sin bajar nunca de nivel y devueltos si rellenas el día.

**Guardar copia** (2.6.0), en *Tus datos* y en el aviso de copia: abre el menú
de compartir del móvil para mandarla a Drive, WhatsApp, el correo… Chrome no
deja compartir archivos `.json`, así que va como `habitos-AAAA-MM-DD.txt` con el
mismo contenido; *Importar* acepta `.json` y `.txt`. Se comparte solo el archivo,
sin texto al lado: con texto, apps como Drive se quedaban con él y tiraban el
archivo (2.6.1). En el ordenador (sin pantalla táctil) se descarga, y si el
menú falla también, con un aviso que dice el error. Cancelar el menú no cuenta
como copia. Desde la 2.8.1 va **siempre** como `.txt`: hasta entonces se probaba
antes `.json`, y Chrome para Android lo daba por bueno al preguntar
(`canShare`) pero lo rechazaba al compartir con `NotAllowedError`. Si el
navegador pide un toque nuevo (el anterior caducó), sale un aviso con el botón
*Compartir* en vez de descargar; a la segunda, se descarga.
*Exportar JSON* sigue descargando el archivo como siempre.

**Privacidad** (2.3.0), para enseñar la app sin enseñar lo más personal. Tres
interruptores, todos apagados de entrada:

- *Ocultar el peso*: el peso del día en Hoy, la tarjeta de peso de Histórico
  y su línea del resumen semanal.
- *Ocultar los hábitos a evitar*: sus tarjetas en Hoy, "Días sin" del
  Sistema, sus líneas del resumen semanal, la lista de Ajustes y el aviso de
  pausa. Mientras estén ocultos no se pueden apuntar fallos; la EXP de sus
  hitos se cobra igual, pero el aviso no dice el nombre.
- *Ocultar las notas*: la sección Notas (sale de la barra), la nota del día en
  Hoy y lo escrito a mano al anotar un día.

Solo cambia lo que se ve: todo sigue guardado y contando para rachas,
porcentajes y EXP, y las exportaciones lo llevan todo. La barra del día no
delata nada, porque ya solo contaba los hábitos normales.

**Sistema** (desde la chapa). Nivel y rango, los cinco atributos, las dos
rachas (◈ cumpliendo y el lápiz registrando, sin caja propia desde la 2.3.1), el historial de ascensos, las rachas por hábito, los días sin caer en
los hábitos a evitar y los logros. En *Días sin*, además de la racha, cada
hábito a evitar lleva su acumulado de toda la historia (2.3.2): `Σ 4 h 50 min`
en los de máximo al día como Redes, `Σ 3 fallos` en los de fallos o franjas.
**Recompensas** (2.7.0): cada hábito con su dificultad (*Muy fácil* 10 ·
*Fácil* 20 · *Normal* 25 · *Difícil* 40 · *Muy difícil* 50 EXP), cambiable ahí mismo o en el
formulario del hábito; los cambios valen desde mañana. Debajo, la **previsión
hasta el rango X**: cumpliéndolo todo con esos valores y a tu ritmo real de
los últimos 30 días. El panel de nivel la resume en una línea.
Desde la 2.7.1, **Recompensas, Rachas por hábito y Días sin se pliegan** como
Ascensos y Logros (con su cuenta en la cabecera), y cada desplegable recuerda
si lo dejaste abierto (en `habitTracker.folds`, aparte de tus datos). Se
quedan siempre a la vista el panel de nivel, el estado del jugador, las dos
rachas y las cuatro cifras.

**Ficha de un hábito** (tocando su icono o su nombre). Estadísticas, totales,
calendario del mes (la tarjeta "Por día de la semana" salió en la 2.7.5) y los botones de editar,
pausar, archivar y eliminar. Los hábitos con máximo diario (Redes) tienen sus
propios totales: semana pasada, día más alto, días pasados del mes, y la
comparación con la semana anterior a estas alturas.

Las cuatro cifras de arriba dependen del tipo (2.7.5):

| Hábitos que se hacen | Hábitos a evitar |
|---|---|
| Racha actual | Días sin caer (o *sin pasarte*, con máximo) |
| Récord | Récord sin caer |
| Últimos 30 días (% cumplido) | Días limpios en 30 días (o *dentro* del máximo) |
| EXP ganada (con el valor de cada día, sin bonos) | Días que faltan para el siguiente hito de EXP |

Desde la 2.7.2 **todos los hábitos** tienen *Totales acumulados* y *Valores de
los últimos 30 días*, cada uno en su unidad (`habitCounts()` y `habitChart()`
en `stats.js`):

| Tipo | Totales | Gráfica |
|---|---|---|
| Check | veces esta semana y este mes "de" las que tocaban, total, media y mejor semana, semana pasada | veces cumplido en los 7 días hasta cada día, contra sus días por semana |
| Franjas | igual, contando franjas | franjas cumplidas cada día que tocaba, contra las que tiene |
| A evitar por fallos | fallos de la semana, del mes y totales, media por semana, día con más, días con fallo del mes, y la semana contra la pasada a estas alturas | fallos de cada día (un día limpio es un 0), con el tope de crítico como techo |
| Cantidad y con máximo | como hasta ahora | como hasta ahora |

Desde la 2.7.3 la ficha dice también **a qué atributos suma** el hábito (Fuerza
si es el de entreno; si no, el de su categoría), cuánto aporta él
(constancia × experiencia) y cuánto vale el atributo entero
(`habitAttributes()` en `stats.js`). Desde la 2.7.4, *Totales acumulados* abre
con **este mes contra el anterior a estas alturas** (del día 1 a hoy, contra
lo mismo del mes pasado), en verde si vas mejor y en rojo si peor; en los
hábitos a evitar, mejor es menos (`monthCompare()`).

**Ánimo del día** (2.7.4). En la tarjeta de la nota de Hoy, cinco caras (😞 🙁
😐 🙂 😄); tocar la elegida otra vez la quita. No da EXP ni entra en
porcentajes, pero es un registro: cuenta para la racha de registro y salva un
día de quedar en blanco. En **Histórico**, la tarjeta *Ánimo* cruza los
últimos 90 días con lo cumplido: cuántos días de cada ánimo, qué porcentaje
de hábitos cumpliste esos días y el ánimo medio de los días buenos (80% o
más) frente a los demás (`moodSummary()`). El resumen semanal añade el ánimo
medio. Va con las notas: si se ocultan en Privacidad, se oculta también.

**Temporizador** (2.8.0). Un botón ▶ junto al nombre del hábito, en Hoy, en:

- los **check con minutos**: se activa en el formulario del hábito,
  *Temporizador (opcional)*, de 1 a 600 min. Al llegar al tiempo suena (si los
  efectos están activados), vibra y **el hábito se marca solo**. Si terminas
  antes, avisa de cuánto faltaba y ofrece *Marcar igual*.
- los **de cantidad medidos en tiempo** (unidad `min`, `h` o `seg`, sin pedir
  nada): al pulsar *Terminar* se **suma lo cronometrado** al día (a minuto
  entero; en horas, con dos decimales). Al llegar a la meta del día avisa y
  sigue contando. Con menos de un minuto no apunta nada.

Mientras corre, una barra flota sobre la navegación en cualquier sección, con el
tiempo, la meta, un anillo de progreso, *Pausar/Seguir*, *Terminar* y ✕
(descartar; si lleva un minuto o más, pregunta). Solo hay uno a la vez y solo
se ve en el día de hoy. Se guarda la hora de inicio, no un contador: **sigue
contando aunque cierres la app o recargues**, y lo apuntado va al día en que
empezó, aunque se termine pasada la medianoche. Si lleva más de 3 horas,
pregunta antes de apuntar, por si se quedó olvidado. Mientras corre mantiene la
pantalla encendida (si el navegador lo permite): con ella apagada el móvil
congela la app y el aviso llegaría al volver, aunque el tiempo se cuenta bien
igualmente. Vive en `habitTracker.timer`, aparte de tus datos: es del
dispositivo, no se exporta. Otra ventana abierta lo ve al momento.

**Objetivos a largo plazo** (2.8.0). Metas con fecha para un hábito: «3.000
páginas en 2027», «100 entrenos este año», «200 días sin Gula». Están en el
**Sistema** (tarjeta *Objetivos*, abierta de entrada y plegable) y en la **ficha
de cada hábito** (los suyos, con *+ Nuevo*). Qué cuenta cada uno:

| Hábito | Cuenta |
|---|---|
| Cantidad | lo apuntado sumado (páginas, minutos…) |
| Check y franjas | días cumplidos |
| A evitar | días sin caer (o sin pasarte del máximo); el de hoy cuenta al acabar |

Cuenta todo lo apuntado entre las dos fechas, también lo anterior a crear el
objetivo. El formulario tiene fechas rápidas (*Este mes*, *3 meses*, *Este año*,
*12 meses*) y dice cuántos días son, cuánto saldría cumpliendo todo lo que
toca, cuánto llevas ya y cuánto pide al día o por semana. En la lista, cada
objetivo lleva su barra con una rayita de **dónde tocaría ir hoy**, lo
conseguido y su estado: *Vas bien* (llevas al menos lo que tocaría), *Vas
justo* (a este ritmo llegarías al 85%), *Vas por detrás*, *Ya no da tiempo* (ni
cumpliendo todos los días que quedan), *Recién empezado* (los dos primeros
días), *Aún no ha empezado*, *Conseguido* o *No se consiguió*; con lo que hace
falta al día (o días por semana) y dónde acabarías a este ritmo. Al alcanzar uno
salta un aviso con confeti, una sola vez. Los terminados pasan a un
desplegable *Terminados*. Hasta 30. **No dan EXP**, para que fijarse una meta
fácil no sea una forma de subir de nivel, pero el primero cumplido da el logro
*Visionario* 🏁. Borrar un hábito se lleva sus objetivos (y *Deshacer* los
devuelve). Con los hábitos a evitar ocultos en Privacidad, sus objetivos
también se ocultan.

---

## Instalación

### En este ordenador

Doble clic en `index.html`. Funciona con `file://` porque los scripts son
clásicos, no módulos ES (los módulos fallarían por CORS al abrir un archivo).

Comprueba que guarda: marca un hábito, cierra el navegador y vuelve a abrir. Si
sale el aviso "El navegador bloquea el almacenamiento", ese navegador no permite
`localStorage` sobre `file://` — usa otro, o sírvelo desde `localhost`.

### En el móvil

Copiar la carpeta al teléfono **no sirve**: Android e iOS no permiten instalar
una app desde archivos locales. Hace falta una URL `https://`. Los datos siguen
siendo tuyos y locales — el servidor solo entrega HTML, CSS y JS; tus hábitos
nunca salen del dispositivo.

**Con GitHub Pages** (gratis, permanente):

1. Crea un repositorio público en [github.com](https://github.com), por ejemplo
   `habitos`.
2. En el repositorio, *Add file → Upload files*.
3. Entra **dentro** de la carpeta del proyecto, selecciona todo (`Ctrl+A`) y
   arrástralo: los archivos sueltos y las carpetas `css` y `js`.

   > No arrastres la carpeta entera desde fuera. Si lo haces, los archivos
   > quedan un nivel más abajo, Pages no encuentra el `index.html` y la
   > dirección acaba siendo `usuario.github.io/habitos/Habitos/`.

4. *Commit changes*.
5. **Settings → Pages**: rama `main`, carpeta `/ (root)`. Guarda.
6. Al minuto aparece la URL: `https://TU-USUARIO.github.io/habitos/`.

En el móvil, abre esa URL y añádela a la pantalla de inicio:

- **Android (Chrome)**: menú ⋮ → *Añadir a pantalla de inicio* o *Instalar app*.
- **iPhone (Safari)**: botón compartir → *Añadir a pantalla de inicio*.

> El repositorio es público: cualquiera puede ver el **código**, pero nadie
> puede ver tus **datos**, que están solo en tu navegador.

**Si Chrome dice «Esta aplicación ya está instalada» sin estarlo**: es un fallo
de Chrome para Android (hasta la 157) cuando hay otra app tuya instalada en el
mismo `usuario.github.io`. Usa el botón *Instalar la app* de **Ajustes → Esta
instalación**, que solo aparece cuando el navegador permite instalarla. Detalle
en `PWA-Android-ya-instalada.md`.

**Atajos del icono** (2.6.0). Con la app instalada, mantener pulsado su icono
ofrece *Apuntar fallo*, *Escribir nota*, *Peso de hoy* y *Planificar la semana*
(`shortcuts` en `manifest.json`; cada uno abre `index.html?go=…` y
`openShortcut()` lleva a su sitio). En una app ya instalada, Android tarda en
mostrarlos: Chrome actualiza el manifest por su cuenta, a veces en un día. Con
lo que apuntan oculto en Privacidad, abren Hoy sin más.

**PC y móvil son instalaciones independientes y no se sincronizan.** Para pasar
datos de uno a otro: *Ajustes → Exportar JSON* en el origen y *Ajustes →
Importar* en el destino. Importar **reemplaza** todo lo que haya en el destino.

### Publicar una versión nueva

1. Sube el número de versión en los **tres** sitios (ver abajo).
2. En GitHub, *Add file → Upload files* y arrastra **la carpeta entera por
   dentro**, igual que la primera vez. GitHub sustituye los archivos que
   cambian.
3. *Commit changes*.

**Sube siempre todos los archivos, no sueltos.** Un `index.html` de una versión
con los `.js` de otra deja la app pintada pero sin responder. Desde la 1.6.7 la
app lo detecta y lo avisa en pantalla, pero es mejor no llegar ahí.

### La versión, en tres sitios

| Dónde | Qué |
|---|---|
| `js/utils.js` | `VERSION` y `BUILD_DATE` — la fuente de verdad |
| `sw.js` | `CACHE = 'habitos-vX.Y.Z'` — un service worker no puede leer `utils.js` |
| `index.html` | `data-build="X.Y.Z"` en la etiqueta `<html>` |

Los tres tienen que coincidir, y están separados a propósito para que un
desajuste se note en vez de pasar en silencio:

- Si `data-build` no coincide con `VERSION`, al arrancar sale *"El navegador ha
  mezclado versiones… Recarga forzando: Ctrl + Mayús + R"*.
- Al final de **Ajustes**, la línea **Versión** enseña la que guarda la caché
  offline, su fecha y lo que ocupa todo en KB (app guardada + tus datos; el
  desglose sale al pasar el ratón). Si la caché es de otra versión se pone en
  ámbar y dice cómo arreglarlo. Es la causa habitual de "he subido los cambios
  y el móvil no los ve".
- Debajo, **Datos: X KB de 5120 KB máx.** El tope real es el de localStorage:
  5 MiB por origen, contados en caracteres, y el origen es
  `alexlobar.github.io` entero, así que lo que guarden otras apps publicadas
  ahí resta del mismo saco (se enseña si pasa de 1 KB). Pasa a ámbar al 70 % y
  a rojo al 90 %. La caché de la app no cuenta: va aparte y su cuota es de
  gigas. Como referencia, un día con 13 hábitos, nota y peso son ~0,4 KB.
- Y debajo, si los datos están **protegidos** (🔒) o **sin proteger** (⚠️, en
  ámbar). Al arrancar, `requestPersist()` en `app.js` pide
  `navigator.storage.persist()` mientras no esté concedido, y otra vez al
  instalar la app. Sin protección el navegador puede borrarlos si le falta
  espacio (y Safari tras días sin abrir la web). Chrome la concede sin
  preguntar a apps instaladas o muy usadas; Firefox pregunta una vez. No
  amplía los 5 MB.
- Cuando el service worker nuevo releva al viejo con la página abierta, la app
  se recarga sola una vez para no quedarse con archivos de dos versiones.
- Al instalarse, el service worker descarga los archivos con
  `cache: 'reload'`, saltándose la caché HTTP del navegador (GitHub Pages da
  10 minutos): así una versión subida poco después de otra no se guarda con
  archivos de la anterior (2.2.2).
- El almacén de cachés es del origen entero (`alexlobar.github.io`), igual que
  `localStorage`: al actualizar, `sw.js` borra solo las cachés que empiezan por
  `habitos-v`, nunca las de las otras apps publicadas ahí. Hasta la 2.2.1
  borraba todas las que no fueran la suya.

Formato `MAYOR.MENOR.PARCHE`: parche para correcciones y retoques, menor para
funcionalidad nueva compatible, mayor para rediseños o datos incompatibles.

---

## Personalización

### Colores y forma

Todo el aspecto sale de las variables del bloque `:root` en `css/styles.css`
(sección 1). Las principales:

| Variable | Qué controla |
|---|---|
| `--bg`, `--bg-elevated` | Fondo de la página y de los paneles elevados |
| `--surface`, `--surface-2`, `--surface-3`, `--card-bg` | Tarjetas, campos y hover |
| `--border`, `--border-strong` | Separadores y bordes |
| `--text`, `--text-muted`, `--text-faint` | Los tres niveles de texto |
| `--accent` y derivados | Color principal (lo reescribe `applyAccent()`) |
| `--success`, `--warning`, `--danger`, `--streak`, `--frost` | Colores semánticos |

Otras palancas: `--radius*`, `--sp-1`…`--sp-6`, `--fs-xs`…`--fs-2xl`, `--dur` y
`--ease`, `--nav-h`, `--rail-w` y `--content-max`.

**El acento** se cambia desde Ajustes. `HT.utils.ACCENTS` lista los colores y
`DEFAULT_ACCENT` es el de partida. `UI.applyAccent()` deriva de él
`--accent-hover`, `--accent-text`, `--accent-soft` y la rampa `--heat-*`, y lo
ajusta al tema: lo aclara sobre oscuro y lo oscurece sobre claro.

**Tema claro** (sección 1b): solo redefine tokens; ningún componente sabe en qué
tema está. **Tamaño de letra** (sección 1c): cuatro escalones que reescriben los
seis `--fs-*` a la vez. **Tamaño de los controles**: muy compacto, compacto,
cómodo o amplio, vía `data-controls` en `<html>`. *Muy compacto* (2.3.0) está
pensado para el móvil: tarjetas más bajas, controles de 32px y, cuando cabe, el
control al lado del nombre en vez de en su propia línea.

### El tema del Sistema

Sistema tiene su propia piel de ventana del System, **confinada a
`#view-progress`** en la sección 8d. Redefine sus `--sys-*`, su rampa
`--heat-*` y también los tokens de texto y superficie, para que se vea igual en
tema oscuro y en tema claro. Ninguna otra pantalla hereda nada de ahí; para
quitar el tema basta con borrar ese bloque.

Fuera del Sistema hay dos piezas que usan el mismo lenguaje a propósito: la
chapa de rango de la cabecera (colores por tramo con `[data-rank]`) y el
los contadores de las rachas (el `◈` y el lápiz).

### Puntos de corte

- **≤ 420px** — la chapa de la cabecera esconde la EXP y deja nivel y rango.
- **< 768px** — dos tarjetas de hábito por fila, navegación inferior fija,
  modales como hoja inferior.
- **≥ 768px** — más aire entre tarjetas, estadísticas en fila de cuatro,
  modales centrados.
- **≥ 1024px** — la barra inferior pasa a raíl lateral reescribiendo las áreas
  del grid de `.app-shell`, y las tarjetas se reparten en tantas columnas como
  quepan (mínimo 320px cada una). No hay marcado duplicado.
- **≥ 1440px** — el contenido gana ancho máximo.

### Catálogos

| Qué | Dónde |
|---|---|
| Categorías de hábito | `CATEGORIES` en `js/utils.js` |
| Motivos de pausa | `PAUSE_REASONS` en `js/utils.js` |
| Motivos de un día flojo | `DAY_REASONS` en `js/utils.js` |
| Iconos sugeridos | `EMOJI_GROUPS` al principio de `js/ui.js` |
| Hábitos de partida | `defaultState()` y `AVOID_SEED` en `js/store.js` |
| Opciones con más de dos valores | `CONTROLS`, `FONT_SIZES`, `STREAK_GOALS` en `js/store.js` |

Los catálogos de opciones están en el almacén y no solo en el HTML para que el
saneado y el desplegable no puedan discrepar. Los iconos sugeridos son arrays de
emoji, no cadenas que luego se parten: `🏋️` ocupa dos unidades UTF-16.

Los hábitos de partida solo se usan la primera vez que se abre la app; después
manda lo guardado.

---

## Estructura de datos

Una sola clave, `habitTracker.v1`:

```jsonc
{
  "version": 20,
  "settings": {
    "accent": "#4361ee", "effects": true,
    "theme": "dark",                  // "dark" | "light"
    "fontSize": "normal",             // "small" | "normal" | "large" | "xlarge"
    "controls": "compact",            // "mini" | "compact" | "comfy" | "roomy"
    "hideDone": true,
    "showDayBar": true, "showNotes": true, "showFreeze": true, "showWeight": true,
    // privacidad: ocultan en toda la app, no solo en Hoy (2.3.0)
    "hideWeight": false, "hideAvoid": false, "hideNotes": false,
    "blankPenalty": true,             // −25 EXP por día en blanco (2.6.0)
    // Detalles del Sistema (2.12.0), encendidos salvo que se apaguen
    "habitRank": true, "xpFly": true, "countUp": true, "manaDust": true,
    "appBadge": true, "newHabitWin": true,
    "pinnedFolds": ["set-punish"],    // apartados de Ajustes fijados, en orden
    // 2.13.0: barras de HP/MP, castigo mayor y cada sonido (todos encendidos)
    "hpMp": true, "punishMajor": true,
    "sndWake": true, "sndWindows": true, "sndStatus": true, "sndLevel": true, "sndHabit": true, "sndPunish": true,
    // 2.14.0: cabecera que se encoge, rejilla mini y tareas sueltas
    "shrinkHeader": true, "miniGrid": false, "showTasks": true,
    // 2.15.0: tema de color y sus pestañas, aviso de racha, HUD y estados
    "accentTheme": "none",            // "hunter" | "monarch" | "crimson" | "emerald" | "gold"
    "themeTabs": ["today", "week", "notes", "progress", "settings"],
    "streakWarn": true, "showHud": true, "buffsOn": true,
    // 2.16.0: zona de penalización, aura y rivales (encendidos)
    "punishZone": true, "aura": true, "rivals": true,
    "resurrect": true,                // 2.17.0: resurrección de racha
    "threat": true, "shadows": true,  // 2.18.0: amenaza y ejército de sombras
    "winOff": [],                     // 2.19.0: ventanas del Sistema apagadas
    "difficulty": "normal",           // 2.21.0: "normal" | "dificil" | "pesadilla"
    // 2.22.0: formato del Sistema (solo la materialización encendida)
    "questView": false, "sysIcons": false, "sysFont": false, "materialize": true,
    // 2.23.0: nombre de jugador, rareza de misión y apertura de portal
    "playerName": "", "rarity": true, "portal": true,
    "backupDays": 14,                 // aviso de copia: 0, 7, 14 o 30 días
    "streakGoal": "2",                // "1" | "2" | "3" | "quarter" | "half"
    "weekStart": 1,                   // fijo en lunes desde la 1.6.5
    "notificationsEnabled": false,    // sin uso desde la 1.6.8
    "weightGoal": 80                  // kg, o null si no hay objetivo
  },
  "habits": [{
    "id": "h_k3f9", "name": "Lectura", "icon": "📖", "color": "#e879f9",
    "category": "aprendizaje",        // "fisico" | "mental" | "aprendizaje" | "evitar" | null
    "type": "quantity",               // "check" | "quantity" | "schedule" | "avoid"
    // quantity: la meta del día · entry: "stepper" (botones + y −) o "manual"
    // avoid con target: un MÁXIMO al día ("Redes": 90 min), siempre "manual"
    "target": { "amount": 10, "unit": "páginas", "step": 1, "entry": "stepper" },
    "slots": null,                    // schedule y avoid por fallos: "morning" | "afternoon" | "night"
    "limit": null,                    // solo avoid por fallos: fallos del día hasta "crítico"
    "activeDays": [0, 1, 2, 3, 4, 5, 6],   // 0 = domingo
    "createdAt": "2026-09-15",
    "archived": false,
    // tramos [from, to): "to" es el día en que se reanudó, null si sigue en pausa.
    // Los de una ausencia programada llevan "trip": el id que los agrupa.
    "pauses": [{ "from": "2026-09-13", "to": "2026-09-19", "reason": "vacaciones", "note": "" },
               { "from": "2026-11-10", "to": "2026-12-07", "reason": "viaje", "note": "Japón", "trip": "a_x1" }],
    // días de semanas concretas: clave = el lunes; [] = esa semana no toca.
    // null si no hay ninguna. Al confirmar una semana se guardan todos los
    // hábitos, aunque coincidan con activeDays, para que no cambie por detrás.
    "weekPlan": { "2026-10-26": [2, 4, 6] },
    // EXP al cumplirlo (v16): cambios con la fecha desde la que valen.
    // null = 25 siempre. Valores: 10 | 20 | 25 | 40 | 50. Los de evitar, null.
    "xp": [{ "from": "2026-11-06", "xp": 40 }],
    // minutos del temporizador (v18), solo en los check: 1–600, o null
    "timer": null,
    "reminder": { "enabled": false, "time": "08:00" }   // sin uso desde la 1.6.8
  }],
  "logs": {
    // check → true · quantity → número · schedule → { "night": true }
    // avoid por fallos → número de fallos del día; con franjas, en cuáles se falló
    // avoid con máximo → cuánto llevas (minutos, euros…)
    "h_k3f9": { "2026-09-15": 12 }
  },
  "notes": { "2026-09-15": "Día raro, pero saqué el rato de leer." },
  "weights": { "2026-09-15": 72.4 },  // kg, un decimal, entre 20 y 400
  "moods": { "2026-09-15": 4 },       // ánimo del día (v17): 1 muy mal … 5 muy bien
  // notas sin día, la más reciente primero; "updated" en milisegundos
  "freeNotes": [{ "id": "n_x1", "title": "Objetivos", "text": "…", "updated": 1793009134893 }],
  // semanas confirmadas (bloqueadas): lunes → día en que se confirmó
  "plannedWeeks": { "2026-10-26": "2026-10-27" },
  // semanas que ya gastaron su único desbloqueo (v16): lunes → día
  "planUnlocks": { "2026-10-26": "2026-10-29" },
  // misiones aceptadas (v15): lunes → hasta tres. "from" es el día desde el
  // que cuentan; "target", las veces, los fallos máximos o la media máxima.
  // type: "habit_count" | "avoid_clean" | "cap_avg" | "perfect_days" | "log_all"
  "missions": { "2026-10-26": [{ "type": "habit_count", "habitId": "h_xxx", "target": 3, "from": "2026-10-28" }] },
  // objetivos a largo plazo (v18): id → objetivo, hasta 30. Objeto y no lista
  // para que dos ventanas que tocan objetivos distintos no se pisen al mezclar.
  // "doneAt": día en que se celebró, para no celebrarlo dos veces.
  "goals": { "g_ab12cd3": { "habitId": "h_k3f9", "amount": 3000, "from": "2027-01-01",
                            "to": "2027-12-31", "created": "2026-11-05", "doneAt": null } },
  // registro del Sistema (v19): id → línea, las 1.500 más recientes.
  // t: momento (ms) · d: día al que se refiere · xp: cambio real (0 en eventos)
  // k: "habit" | "bonus" | "plan" | "mission" | "avoid" | "penalty" | "refund" |
  //    "level" | "rank" | "achievement" | "goal" | "start" | "reset"
  // h (opcional): hábito, para ocultar la línea si el hábito está oculto
  "sysLog": { "l_mh3x9k2ab1c": { "t": 1794357460000, "d": "2026-11-11", "k": "habit",
                                 "xp": 25, "n": "Cumplido: Lectura", "h": "h_k3f9" } },
  // misiones de castigo (v20): día → base (fallos que no castigan, por haber
  // ocurrido antes de activarlo) y sus misiones, las de los últimos 120 días.
  // status: "active" | "done" | "failed" | "cancelled" · xp: EXP restada
  "punish": { "2026-11-17": { "base": 0, "list": [{ "id": "p_x1", "at": 1794900000000,
              "task": "sentadillas", "reps": 80, "deadline": 1794900900000,
              "status": "done", "xp": 0 }] } },
  "frozen": {
    // marcas de día: el motivo es gratis; "skip": true cuesta un comodín
    "2026-09-20": { "reason": "energia", "note": "", "skip": false },
    "2026-09-12": { "reason": null,      "note": "", "skip": true }
  },

  // El hábito que mide el atributo Fuerza (STR). Hasta la v13 era
  // workout.linkedHabitId; routines, exercises, sessions y workout se
  // descartan al sanear desde la 2.2.0.
  "trainingHabitId": "h_xxx",

  "game": {
    "points": 1240,                   // acumulador de EXP; nivel y rango se derivan
    "achievements": ["first_step"],
    "bestStreak": 12,                 // mejor racha de un solo hábito
    "habitsCreated": 0,               // los de partida no cuentan
    "avoidXpPaid": 50,                // EXP de hitos de "evitar" ya cobrada
    "avoidXpRebase": false,           // v16: reajuste pendiente a la tabla nueva de hitos
    "lastExport": "2026-09-30",
    "weekSummarySeen": "2026-10-26", // lunes de la semana cuyo resumen ya se cerró
    "levelLog": [{ "level": 1, "date": "2026-09-16" }],
    "levelLogFrom": 0,                // nivel desde el que el registro es fiable
    "freezes": 2,                     // comodines disponibles (máx. 4)
    "freezeWeek": "2026-09-28",       // lunes de la última recarga semanal
    "missionPaid": { "2026-10-26": 100 },   // EXP de misiones cobrada, por semana (v15)
    "penalties": { "2026-10-29": 25 },      // EXP restada por día en blanco (v15)
    "penaltyFrom": "2026-10-30"             // desde cuándo cuentan los días en blanco
  }
}
```

`logs` está indexado por hábito y luego por fecha, así que consultar un día es
un acceso directo. Las fechas son `YYYY-MM-DD` **en hora local**:
`toISOString()` convertiría a UTC y apuntaría en el día equivocado a quien marque
un hábito de madrugada.

`frozen` conserva su nombre aunque ya no signifique solo "congelado": es lo que
está escrito en el almacén de todos los usuarios. El resto de la app no lo lee
directamente — pregunta a `S.isFrozen()` (¿el día queda fuera de las rachas?) y
a `S.getDayMark()` (la marca completa).

### Saneado y migraciones

Al arrancar, `cleanState()` valida todo lo que sale de `localStorage` y rellena
lo que falte. Si el JSON está roto, guarda el original en
`habitTracker.corrupt-backup` y empieza de cero.

Después se ejecutan las migraciones que tocan, según la versión guardada:

| Esquema | Migración | Qué hace |
|---|---|---|
| < 3 | `migrateToWorkout()` | Crea el hábito "Entrenar" (hasta la 2.2.0 creaba también la tabla de calistenia) |
| < 4 | `migrateToCategories()` | Asigna categoría a los hábitos que existían |
| < 5 | `migrateToScreenSlots()` | Pasa "Evitar pantallas" a franjas y convierte su histórico |
| < 6 | `migrateSeedTweaks()` | Bandera para Japonés, tope 1 para Gula y Lujo |
| < 8 | `migrateNewDefaults()` | Controles compactos y "apartar cumplidos" por defecto |
| < 11 | `migrateAddRedes()` | Añade "Redes" (máximo 90 min) si no hay ya un hábito con ese nombre |
| < 13 | `migrateDropPlanner()` | Archiva "Planificar la semana" (por nombre, sin tildes ni mayúsculas): planificar tiene su pestaña |

La v12 (2.0.0) daba a ese hábito un campo `role`; desde la v13 el saneado lo
descarta. Las versiones 7 (`levelLog`), 9 (`pauses`), 10 (marcas de día), la
parte de `weights` de la 11, `weekPlan`, `freeNotes`, `weightGoal` y
`weekSummarySeen` de la 12, `plannedWeeks` y el `trip` de las pausas de la 13 y
la 14 no necesitan migración propia: el saneado rellena los campos nuevos o, en
el caso de la v10, lee el `true` antiguo de `frozen` como "salvado sin motivo".
En la v14 el saneado copia `workout.linkedHabitId` a `trainingHabitId` y deja
fuera rutinas, ejercicios, sesiones y el ajuste `restSeconds`; eso vale igual
al cargar que al importar una copia antigua. La EXP que dieron los entrenos se
queda. La v15 (2.6.0) tampoco necesita migración: `missions`, `missionPaid` y
`penalties` empiezan vacíos y `penaltyFrom` en el día de la actualización, para
no cobrar días en blanco anteriores. Una misión cuyo hábito ya no existe, o ya
no es del tipo que pide, se descarta al sanear.

La v16 (2.7.0) añade `habit.xp` y `planUnlocks`, que empiezan vacíos (todos los
hábitos valen 25, como antes). Su única migración es una marca: los hitos de
evitar pasan de 50/150/400 a 50/100/200, y al arrancar `syncAvoidXp()` baja una
vez lo cobrado a lo que daría la tabla nueva por las mismas rachas, sin quitar
EXP. Importar una copia anterior a la v16 hace lo mismo.

La v17 (2.7.4) añade `moods`, que empieza vacío: no necesita migración.

La v18 (2.8.0) añade `goals` (vacío) y `habit.timer` (null): tampoco necesita
migración. Sube el número para que una ventana abierta con la 2.7.x, que no
conoce los objetivos, deje de guardar en vez de borrarlos al sanear. Un objetivo
cuyo hábito ya no existe se descarta al sanear.

La v19 (2.10.0) añade `sysLog`, que empieza vacío. Desde la 2.10.1 no se
apunta nada hasta el 1 de enero de 2027: ese día `ensureLogStart()` escribe la
primera línea, «Empieza el registro · N EXP acumulada hasta hoy», y el saneado
descarta cualquier línea anterior a esa fecha. También añade
dos ajustes que no necesitan migración: `settings.showXp` (2.9.1) y
`settings.sysSound` (2.9.4). Sin migración tampoco los de la 2.10.3–2.10.4:
`bootSplash` y `sysTheme`, `sysBg`, `rankAccent` (encendidos salvo que se
apaguen) y `splashSecs` (2, 4, 6 u 8; 4 de entrada).

La v20 (2.11.0) añade `punish` (vacío) y los ajustes `punishOn`, `punishFrom`,
`punishMins`, `punishXp` y `punishList`, que el saneado rellena. Su única
migración es **encender `settings.sysSound` una vez**, para que suenen los
sonidos nuevos; quien no los quiera lo apaga en Ajustes y ya no se toca. El
primer día de castigos que se crea toma como base los fallos que ya hubiera ese
día, para no castigar lo de antes de actualizar. Sube el número para que una
ventana con la 2.10.x, que no conoce `punish`, deje de guardar en vez de
borrarlo al sanear.

La 2.12.0 añade ajustes que el saneado rellena sin migración ni cambio de
esquema: los seis de *Detalles del Sistema* (encendidos salvo que se apaguen) y
`pinnedFolds` (ids `set-…` sin repetir, como mucho 12). La 2.13.0, igual: los
siete ajustes nuevos se rellenan encendidos y las misiones de `punish` ganan
`major` (false salvo en el castigo mayor, cuyo texto admite hasta 240 letras).
La 2.13.1 suma `sndHabit`, que también se rellena encendido.

La **2.14.0 sube el esquema a la v21** porque añade dos colecciones nuevas:
`tasks` (tareas sueltas, id → tarea, objeto para que dos ventanas no se pisen)
y `doneTimes` (hora de cumplimiento, hábito → día → minuto). Las dos empiezan
vacías, sin migración. Sube el número para que una ventana con la 2.13.x, que
no las conoce, deje de guardar en vez de borrarlas al sanear. Los tres ajustes
nuevos (`shrinkHeader`, `showTasks` encendidos; `miniGrid` apagado) se rellenan
solos.

La **2.15.0 sube a la v22**: `game.dayBuffs` (estados fijados por día, de los
que depende devolver bien la EXP) y `game.warnSeen`, más cinco ajustes que se
rellenan solos (`accentTheme: 'none'`, `themeTabs` con las cinco pestañas,
`streakWarn`, `showHud` y `buffsOn` encendidos). Sin migración. Sube el número
para que una ventana con la 2.14.x no borre los estados ya fijados al guardar.

La 2.16.0 sigue en la v22: añade `game.rivalWeek` (rival → lunes en que ya se
celebró) y tres ajustes encendidos (`punishZone`, `aura`, `rivals`), que se
rellenan solos. Si una ventana vieja borrase `rivalWeek`, como mucho se repetiría
una ventana de rival.

La **2.17.0 sube a la v23**: `game.resurrect` (la misión de resurrección en curso)
y `res: true` en las marcas de día salvadas por ella, más el ajuste `resurrect`.
Sin migración. Sube el número para que una ventana vieja no borre una misión en
marcha.

La **2.18.0 sube a la v24**: `game.threat` (última letra de amenaza de cada
hábito a evitar) y `game.shadows` (tu ejército, con los nombres que les pones),
más los ajustes `threat` y `shadows`. Sin migración; sube para que una ventana
vieja no borre los nombres de tus sombras.

La **2.19.0 sube a la v25**: `game.rankEarned` y `game.rankTrial` (prueba de
ascenso), `game.absenceFixPending` y `settings.winOff`. La migración marca el
reajuste único de la ausencia y deja `rankEarned` en null para que app.js lo
fije (y retenga un rango reciente hasta su prueba).

La **2.21.0 sube a la v26**: `game.rankLog`, `game.oaths`, `game.chronicle`,
`game.evolveSeen`, `game.modeWeek`, `mode` en cada `dayBuffs` y el ajuste
`difficulty`. La migración deja `rankLog` y `chronicle` en null para que app.js
los rellene desde lo que hay, y recorta el registro de ascensos a tu nivel real.

### Varias ventanas a la vez (2.3.4)

La app instalada y una pestaña del navegador comparten el mismo almacén. Hasta
la 2.3.3 cada ventana escribía su copia entera, y la que llevaba rato abierta
pisaba al recargarse o cerrarse lo apuntado en la otra. Ahora:

- Cada ventana recuerda el texto del almacén que leyó o escribió por última vez.
  Al guardar, si sigue igual escribe; si otra ventana lo ha cambiado, hace una
  mezcla a tres bandas (`merge3()`): lo que solo cambió un lado gana, y si
  cambiaron los dos el mismo dato, gana la que guarda. La EXP se suma.
- Con el evento `storage`, al volver a la ventana (`visibilitychange`) y al
  restaurarla (`pageshow`), trae lo nuevo sin esperar a guardar.
- Al cerrarse (`pagehide`) solo escribe si tiene cambios pendientes.
- Importar y restablecer no mezclan: reemplazan.
- Si otra ventana ya ha guardado con un esquema más nuevo, esta deja de
  escribir y se recarga.

**Importar no ejecuta las migraciones**, solo el saneado, con una excepción:
una copia anterior a la v13 pasa también por `migrateDropPlanner()`, para que
no vuelva "Planificar la semana" como hábito activo. Comprobado que importar
exportaciones de los esquemas 6 a 9 da el mismo resultado que cargarlas; con
archivos anteriores no está verificado.

Comprobado al arrancar: estados guardados con los esquemas 4 a 9 se cargan sin
perder ningún dato (1.7.0), el paso de la v9 a la v10 conserva los días
congelados como "salvados sin motivo" (1.7.2) y el de la v12 a la v13 archiva
el hábito planificador y conserva las ausencias (2.1.0). De la v13 a la v14 se
conserva el enlace con "Entrenar", tanto al cargar como al importar (2.2.0).

---

## Cómo extender

**Un tipo nuevo de hábito** — `cleanHabit()` y `cleanLogValue()` en `store.js`
(validación), `isComplete()` y `progressOf()` en `stats.js` (cuándo cuenta como
hecho), `buildCard()` y `paintCard()` en `ui.js` (cómo se pinta) y el manejador
de clics de la lista en `app.js`.

**Un campo nuevo en un hábito** — solo en `cleanHabit()`. Los hábitos de partida
también pasan por ahí (`mkHabit()` lo llama), así que no puede quedar fuera
ninguno. Fue justo ese descuido lo que dejó la app sin arrancar en una
instalación nueva entre la 1.6.6 y la 1.6.8.

**Una vista nueva** — una `<section class="view">` en el HTML, un botón en `.nav`
con su `data-view` (o ninguno, como Sistema), una entrada en `els.views` y otra
en `NAV_OF_VIEW` dentro de `ui.js`.

**Un elemento nuevo en el HTML** — su `id` en la lista de `UI.init()`. Si falta
en el HTML, la app ya no se cae: lo sustituye por un nodo suelto, sigue
funcionando y lo dice en la consola y en pantalla.

**Migrar el esquema** — subir `VERSION` en `store.js`, transformar en una función
`migrateXxx()` y llamarla en `load()` con su `if (incoming < N)`.

**Sincronización con un servidor** — `store.js` es la única capa que persiste.
Sustituir `writeNow()` y `load()` por llamadas de red deja intacto el resto.

---

## Decisiones que conviene conocer

- **Dos rachas, porque miden cosas distintas.** La de *cumplimiento* exige un
  mínimo de hábitos al día (ajustable); la de *registro* solo que apuntes algo,
  aunque sea por qué el día salió mal. Un día malo contado con honestidad
  mantiene la segunda y rompe la primera. Detalle en `PROGRESION.md`.
- **Anotar el motivo es gratis; salvar el día cuesta un comodín.** Si salvar
  fuera gratis, siempre habría un motivo y la racha no mediría nada. Los
  comodines se recargan uno por semana, hasta cuatro.
- **Un hábito a evitar se mide de dos formas.** Contando fallos (Gula: un
  fallo y el día está tocado) o con un máximo al día (Redes: 45 de 90 minutos
  es un día bueno, solo pasarse es fallar). El segundo reutiliza `target`
  leído como techo. Todo lo que pregunta si un hábito a evitar ha fallado pasa
  por `St.slipsOf()`, nunca por `failsOf()`, que solo entiende fallos: si no,
  45 minutos contarían como 45 fallos.
- **El peso no es un hábito.** No se "cumple", así que va aparte y no entra en
  el porcentaje del día, ni en rachas de cumplimiento, ni da EXP. Sí cuenta
  como registro. Los cambios se calculan entre **medias de 7 días**, no entre
  pesadas sueltas, porque el peso de un día baila por el agua y la comida.
- **El plan de la semana es una excepción, no otro horario.** Cada hábito
  conserva sus días de siempre (`activeDays`) y `weekPlan` guarda las semanas
  planificadas. Toda la app pregunta qué toca a través de `S.activeDaysFor()`
  —la usan `getHabitsForDate()` y `St.isActiveOn()`—, así que tarjetas,
  porcentajes, rachas, rejilla y EXP lo respetan sin saber que existe.
- **Se empieza cuando se quiera y se bloquea semana a semana.** Solo se
  planifican la semana en curso y la siguiente. Al confirmar, los días ya
  pasados se quedan como estaban (quitar uno borraría un fallo a posteriori) y
  el resto queda fijado hasta el domingo: un plan que se puede retocar a media
  semana deja de ser un compromiso, y quitar a las 23:00 el hábito que no has
  hecho sería hacerse trampas. Para lo imprevisto están anotar el día, pausar
  el hábito o programar una ausencia. Si confirmar cambia lo que toca hoy, el
  bonus del día se paga o se retira por diferencia (`withTodayBonus()`).
- **"Planificar la semana" dejó de ser un hábito en la 2.1.0.** Planificar no da
  EXP: la migración v13 lo archiva (no lo borra) y Plan ocupa su lugar.
- **Una ausencia son pausas con fecha.** No hay un tipo de dato nuevo: cada
  hábito elegido recibe un tramo de pausa normal con un `trip` común. Por eso
  rachas, porcentajes y EXP la entienden sin cambios, y una pausa sigue
  ganando a un plan bloqueado. No puede empezar antes de hoy ni durar más de
  180 días; un hábito que ya está en pausa indefinida no recibe tramo.
- **Peso objetivo con ritmo de medias.** El ritmo compara la media de 7 días
  actual con la de hace 4 semanas (2 si aún no hay tanto). A ±0,3 kg se da por
  llegado; por debajo de 50 g por semana, por estable. El texto es neutro: no
  sabe si quieres bajar o subir, solo cuánto falta.
- **Pausar no es archivar.** Un hábito en pausa sale de Hoy y sus días no
  cuentan ni a favor ni en contra, así que la racha se queda donde estaba. Se
  guardan los tramos, no un "está en pausa": borrar el rastro al reanudar haría
  que aquellos días contaran como fallados semanas después.
- **El nivel no se guarda.** Se deriva de la EXP en cada pintado, así que cambiar
  la curva nunca corrompe datos.
- **La EXP se paga por diferencia.** Cada acción hace una foto antes y después y
  paga solo lo que cambió. Repetir algo ya cumplido vale 0, y deshacer devuelve
  exactamente lo que dio.
- **Escribir el valor es un modo de Cantidad, no un tipo aparte.** Pasos y
  minutos guardan el mismo dato; solo cambia cómo se introduce.
- **El entreno es solo un hábito.** La sección Ejercicios (rutinas, series,
  descanso) salió en la 2.2.0 porque el entreno se apunta en otra app más
  completa. Aquí queda "Entrenar" como cualquier otro hábito, y el atributo
  Fuerza sale de él (respeta el plan semanal y las pausas).
- **Los atributos suben con el tiempo (2.4.0).** Cada uno es constancia (30
  días) × experiencia (veces cumplido, con el máximo a las 12 semanas de los
  días de cada hábito). Antes era solo la constancia, y dos entrenos de dos
  daban 100. Detalle en PROGRESION.md, sección 6.
- **La curva de niveles cuesta la mitad desde la 2.5.0** (`XP_STEP` 25), y
  **cada hábito da 25 EXP desde la 2.5.1** (antes 20). Con 6-7 hábitos al día,
  el rango S llega en unos 4,5 meses y el X en 1 año y medio. La misma EXP vale
  más niveles; al arrancar se apuntan los que faltan en el registro de
  ascensos. Tablas en PROGRESION.md, secciones 3 y 4.
- **Se puede registrar hacia atrás, nunca hacia delante.** Marcar mañana no
  significaría nada.
- **Las rachas perdonan el día en curso.** Se rompen cuando el día termina sin
  llegar al listón, no a las 00:01.
- **Los días sin nada programado no rompen rachas.** Un hábito de lunes a viernes
  sobrevive al fin de semana.
- **El calendario valora el progreso parcial.** 20 de 30 minutos tiñen la celda.
- **La gráfica distingue el cero del vacío.** Un día al 0% y un día sin hábitos
  no se pintan igual.
- **Cambiar el tipo de un hábito borra su histórico.** Un `1500` reinterpretado
  como check no significa nada.
- **El campo de Notas escribe siempre en hoy**, mires el día que mires: un
  diario se escribe en presente. La nota de la pantalla Hoy escribe en el día que
  tengas abierto.
- **No hay recordatorios.** Una página web solo puede avisar mientras está
  abierta, que es justo cuando no hace falta. Se quitaron en la 1.6.8 en vez de
  prometer algo que no se podía cumplir.

## Limitaciones

- Los datos son de este navegador y este dispositivo. Exporta a JSON para
  moverlos o guardarlos; la propia app te avisa cuando hace tiempo que no lo
  haces.
- Borrar los datos de navegación borra el historial de hábitos.
- Importar reemplaza, no fusiona.
- Sin notificaciones de ningún tipo.
- Si cambias el icono, hay que regenerar también los PNG: el SVG solo lo usan el
  navegador y Android; el iPhone usa `icon-180.png`.
