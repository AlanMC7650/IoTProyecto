// Guía de estudio para la presentación de la 3ra evaluación (AquaControl)
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, HeadingLevel,
  WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber,
} = require("docx");

const SALIDA = process.argv[2];
const FUENTE = "Calibri", AZUL = "1F4E79", ANCHO = 9360;

function runs(t, base = {}) {
  const out = [], re = /(\*\*[^*]+\*\*|`[^`]+`)/g; let u = 0, m;
  while ((m = re.exec(t))) {
    if (m.index > u) out.push(new TextRun({ text: t.slice(u, m.index), ...base }));
    const s = m[0];
    out.push(s.startsWith("**") ? new TextRun({ text: s.slice(2, -2), bold: true, ...base }) : new TextRun({ text: s.slice(1, -1), font: "Consolas", ...base }));
    u = m.index + s.length;
  }
  if (u < t.length) out.push(new TextRun({ text: t.slice(u), ...base }));
  return out;
}
const C = [];
const P = (t) => C.push(new Paragraph({ children: runs(t), spacing: { after: 100, line: 264 } }));
const H1 = (t, salto = true) => C.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: salto, children: [new TextRun(t)] }));
const H2 = (t) => C.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] }));
const B = (...xs) => xs.forEach((t) => C.push(new Paragraph({ numbering: { reference: "v", level: 0 }, children: runs(t), spacing: { after: 60, line: 260 } })));

// Recuadro "Qué decir" (resumen para abrir la pregunta)
function DECIR(t) {
  const b = { style: BorderStyle.SINGLE, size: 6, color: "2E75B6" };
  C.push(new Table({ width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO], rows: [new TableRow({ children: [new TableCell({
    width: { size: ANCHO, type: WidthType.DXA }, borders: { top: b, bottom: b, left: b, right: b },
    shading: { type: ShadingType.CLEAR, color: "auto", fill: "EAF2FB" }, margins: { top: 100, bottom: 100, left: 160, right: 160 },
    children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: "Qué decir (30–45 s)", bold: true, color: AZUL })] }),
      ...t.split("\n").map((l) => new Paragraph({ spacing: { after: 40 }, children: runs(l) }))],
  })] })] }));
  C.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
}

// Pregunta probable del docente + respuesta
function QA(q, a) {
  C.push(new Paragraph({ keepNext: true, spacing: { before: 120, after: 40 }, children: [new TextRun({ text: "P: ", bold: true, color: "C55A11" }), ...runs(q, { bold: true })] }));
  a.split("\n").forEach((l) => C.push(new Paragraph({ indent: { left: 360 }, spacing: { after: 40, line: 260 }, children: [new TextRun({ text: "", }), ...runs(l)] })));
}

const borde = { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
function TABLA(enc, filas, pesos) {
  const tot = pesos.reduce((a, b) => a + b, 0);
  const w = pesos.map((p) => Math.floor((p / tot) * ANCHO)); w[w.length - 1] += ANCHO - w.reduce((a, b) => a + b, 0);
  const celda = (t, i, e) => new TableCell({ width: { size: w[i], type: WidthType.DXA }, borders: { top: borde, bottom: borde, left: borde, right: borde },
    shading: e ? { type: ShadingType.CLEAR, color: "auto", fill: AZUL } : undefined, margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: [new Paragraph({ spacing: { after: 0 }, children: runs(String(t), { size: 19, ...(e ? { bold: true, color: "FFFFFF" } : {}) }) })] });
  C.push(new Table({ width: { size: ANCHO, type: WidthType.DXA }, columnWidths: w,
    rows: [new TableRow({ tableHeader: true, children: enc.map((t, i) => celda(t, i, true)) }), ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((t, i) => celda(t, i)) }))] }));
  C.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
}

// ======================================================================
C.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 600, after: 120 }, children: [new TextRun({ text: "AquaControl", bold: true, size: 56, color: AZUL })] }));
C.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "Guía de estudio para la presentación — Tercera evaluación", size: 30 })] }));
C.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 }, children: [new TextRun({ text: "Internet de las Cosas · Qué decir y qué responder en cada pregunta", italics: true, size: 22, color: "595959" })] }));

H2("Cómo usar esta guía");
B("Cada pregunta de la evaluación tiene un recuadro **Qué decir**: el resumen para abrir esa parte en 30 a 45 segundos.",
  "Después vienen las **preguntas probables del docente** con la respuesta corta. Las palabras en **negrita** son las que conviene decir textualmente.",
  "Al final hay una **hoja de números** para memorizar y el **orden de la demo**.");

H2("El proyecto en una frase");
DECIR("**AquaControl** mide el consumo de agua de una casa en tiempo real con un **ESP32** y un **caudalímetro YF-S201**, corta el agua con una **electroválvula** cuando se supera el **límite diario**, y muestra todo en un **dashboard web y una app móvil** desde cualquier lugar.\nLos datos se guardan en **Supabase (PostgreSQL)**; el servidor es **Node.js + Express** publicado con **ngrok**.");

H2("Arquitectura en 5 piezas (para dibujar en la pizarra si lo piden)");
TABLA(["Pieza", "Qué hace", "Cómo se comunica"], [
  ["Nodo ESP32 (MicroPython)", "Mide caudal, decide la válvula, maneja el LED", "HTTPS POST a Supabase cada 5 s (conexión abierta)"],
  ["Supabase", "Base PostgreSQL + API REST para el ESP32", "Funciones rpc/anunciar_dispositivo y rpc/registrar_lecturas"],
  ["Servidor Node.js", "API REST /api, sirve el dashboard, tiempo real (SSE)", "SQL a Supabase; LISTEN/NOTIFY para lecturas nuevas"],
  ["ngrok", "Publica el servidor de la PC en Internet", "Túnel HTTPS con dominio fijo"],
  ["Clientes", "Dashboard web (React) y app Android (Flutter)", "HTTPS REST + SSE"],
], [2.2, 3.5, 3.8]);
P("**Clave para defender:** el ESP32 **no pasa por ngrok** porque ngrok gratis permite 20 000 peticiones al mes y el ESP32 haría unas 518 000 (una cada 5 s). Por eso va directo a Supabase, que no limita peticiones.");

// ---------------------------------------------------------------- P1
H1("Pregunta 1 — Diseño del circuito del nodo IoT (20 pts)");
DECIR("El nodo tiene un **ESP32**, un **sensor de caudal YF-S201**, un **módulo relé** que maneja una **electroválvula normalmente cerrada de 220 VAC** y un **LED RGB**.\nEl YF-S201 entrega pulsos (f = 7,5 × Q) que el ESP32 cuenta por **interrupción** en el GPIO 27, con un **divisor 10 kΩ / 20 kΩ** para bajar de 5 V a 3,3 V.\nTodo se alimenta con **5 V / 2 A**; los 220 VAC solo pasan por los contactos del relé, en una caja aislada.");
H2("Conexiones (de memoria)");
TABLA(["Componente", "Pin ESP32", "Detalle"], [
  ["YF-S201 (señal amarilla)", "GPIO 27", "Divisor 10 kΩ – 20 kΩ; rojo a 5 V, negro a GND"],
  ["Relé (IN)", "GPIO 26", "Activo en bajo: 0 V lo activa, pin suelto lo apaga"],
  ["LED RGB R / G / B", "GPIO 25 / 33 / 32", "220 Ω por color, PWM 1 kHz, cátodo a GND"],
  ["Botón BOOT", "GPIO 0", "5 s presionado borra Wi-Fi y vinculación"],
], [2.6, 2, 5]);
H2("Preguntas probables");
QA("¿Por qué eligieron el YF-S201?", "Mide el rango de una casa (**1–30 L/min**), es de rosca **1/2\"** como la tubería, aguanta la presión de la red y es barato. Su precisión de **±10 %** alcanza para llevar el consumo diario, y se **calibra** con el parámetro pulsos por litro desde el dashboard.");
QA("¿Cómo funciona el sensor?", "Tiene un **rotor con un imán**; un sensor de **efecto Hall** da un pulso por vuelta. La frecuencia es proporcional al caudal: **f (Hz) = 7,5 × Q (L/min)**, unos **450 pulsos por litro**.\nCaudal = (pulsos / Δt) / 7,5. Volumen = pulsos / 450.");
QA("¿Por qué por interrupción y no leyendo el pin en un bucle?", "Porque a 30 L/min son **225 pulsos por segundo**; si el programa está ocupado enviando datos, un bucle perdería pulsos. La **interrupción por flanco de bajada** cuenta cada pulso siempre. El contador se lee de forma **atómica** (se desactivan las interrupciones un instante).");
QA("¿Para qué es el divisor de tensión?", "La señal del sensor es de **5 V** y el ESP32 trabaja a **3,3 V**. Vout = 5 × 20 / (10 + 20) = **3,33 V**, un nivel alto válido que no daña el pin.");
QA("¿Qué protocolo usa el sensor?", "No usa un bus como I²C ni UART: es una **señal digital de pulsos** (información en la **frecuencia**). Por eso basta un GPIO con interrupción.");
QA("¿Por qué la válvula es normalmente cerrada?", "Es **fail-safe**: si se corta la luz o el ESP32 se reinicia, la válvula se **cierra sola** y no hay inundación. La contra es que la bobina queda energizada mientras está abierta (debe ser de servicio continuo).");
QA("¿Por qué el relé se apaga dejando el pin suelto?", "El módulo es de **5 V y activo en bajo**: con 0 V se activa, pero los **3,3 V** del ESP32 en alto no alcanzan para apagarlo. Entonces se apaga poniendo el pin como **entrada (suelto)**, que equivale a desconectarlo. Arranca suelto, así la válvula empieza cerrada.");
QA("¿Es adecuada la alimentación?", "Sí. Consumo estimado **< 0,4 A**: ESP32 80–240 mA con picos de Wi-Fi, YF-S201 ≤ 15 mA, bobina del relé ≈ 70–80 mA, LED ≈ 6 mA por color. La fuente de **2 A** tiene margen de sobra. Los 220 VAC van aparte.");
QA("¿Cómo funciona el LED RGB?", "Con **PWM a 1 kHz**. Verde con caudal bajo (0–4 L/min), pasa a amarillo (4–8) y a rojo (> 8). El brillo sube **de a poco**: cada 20 ms se acerca un 6 % al objetivo. Límite alcanzado: rojo que «respira». Esperando vinculación: azul parpadeando.");
QA("¿Cómo simularon el circuito? (Wokwi)", "En **Wokwi** con MicroPython. Como no trae caudalímetro ni electroválvula, programamos **dos chips propios en C** (Custom Chips API):\n• **YF-S201**: genera los pulsos f = 7,5 × Q; el caudal se elige con un deslizante; su pantalla muestra el rotor girando.\n• **Electroválvula NC**: bobina L/N conectada al relé; su pantalla muestra el obturador (verde abierta, rojo cerrada).\nUn cable **AGUA** une la válvula con el sensor: al cerrarse, el rotor se detiene, como en la tubería real.");
QA("¿Qué pasa si se pierde el Wi-Fi?", "El nodo **sigue midiendo** y sigue controlando la válvula; el límite se calcula en el propio ESP32. Guarda hasta **120 lecturas (~10 min)** y las manda al volver la conexión, con su hora real.");

// ---------------------------------------------------------------- P2
H1("Pregunta 2 — Diseño de la red IoT");
DECIR("La red es en **estrella**: el ESP32 se conecta como **estación** al Wi-Fi del domicilio (**2,4 GHz, WPA2**), y el router es el gateway a Internet.\nTodo va **cifrado con TLS (HTTPS)**. El ESP32 envía a Supabase, el servidor habla con Supabase por el **session pooler** y los usuarios entran por **ngrok**.\nNo hay que abrir puertos en el router porque **todas las conexiones son salientes**.");
H2("Protocolos por capa");
TABLA(["Capa", "Protocolo", "Uso"], [
  ["Enlace", "Wi-Fi 802.11 b/g/n, WPA2", "ESP32 en modo estación; modo AP solo para configurar"],
  ["Red / transporte", "IPv4, TCP, TLS 1.2/1.3", "Todo HTTPS"],
  ["Aplicación (nodo)", "HTTP/1.1 REST con keep-alive", "ESP32 → Supabase"],
  ["Aplicación (clientes)", "HTTP REST + JSON", "Dashboard y app → Express"],
  ["Tiempo real", "Server-Sent Events (SSE)", "Servidor → navegador"],
  ["Base de datos", "PostgreSQL + LISTEN/NOTIFY", "Aviso de lecturas nuevas"],
], [2.2, 3.2, 4]);
H2("Preguntas probables");
QA("¿Por qué HTTP y no MQTT?", "Supabase **ya ofrece una API REST** con autenticación y seguridad por fila; con MQTT tendríamos que **instalar y publicar un broker**. Una lectura cada 5 s no necesita la eficiencia de MQTT. El costo de HTTPS (el saludo TLS) lo resolvimos con **keep-alive**.");
QA("¿Qué es el keep-alive y por qué lo agregaron?", "Antes, cada envío abría una **conexión HTTPS nueva**: DNS + TCP + saludo TLS le tomaban **3 a 5 s** al ESP32, con cortes y demoras de 5 a 10 s en el dashboard. Ahora `cliente_http.py` **abre la conexión una vez y la reusa**; cada envío tarda solo la ida y vuelta. Si el servidor la cierra, se reabre sola.");
QA("¿Cómo se configura el Wi-Fi sin tocar el código?", "Si no hay `wifi.json`, el ESP32 crea su propia red **AquaControl-XXXXXX** y un portal en **192.168.4.1**. El usuario entra con el celular, elige su red y escribe la clave. Es como los enchufes inteligentes comerciales.");
QA("¿Cómo se vincula el ESP32 a una cuenta?", "El ESP32 se **anuncia con su MAC**; Supabase le asigna un **código de 6 caracteres**. El usuario escribe ese código en el dashboard. En el siguiente anuncio el ESP32 recibe un **token** (se entrega una sola vez y en la base solo se guarda su **hash SHA-256**). No se copia ninguna clave al código.");
QA("¿Qué mecanismos de reconexión y tolerancia a fallos hay?", "• Sin Internet: **cola de 120 lecturas**.\n• Error o timeout: solo se borra de la cola lo que Supabase confirmó con **200**.\n• Programa colgado: **watchdog de 30 s** reinicia el ESP32.\n• SSE cortado: el navegador **reconecta a los 5 s** y recarga lo que faltó.\n• LISTEN cortado: el servidor se manda un **aviso de control cada 30 s**; si no vuelve, reabre la escucha.");
QA("¿Por qué el session pooler de Supabase?", "La conexión directa del plan gratuito es **solo IPv6** y muchas redes son IPv4. El **session pooler** funciona en IPv4 (puerto 5432, TLS).");

// ---------------------------------------------------------------- P3
H1("Pregunta 3 — Diseño de la base de datos (5 pts)");
DECIR("Usamos **PostgreSQL en Supabase** con 4 tablas: **cliente**, **dispositivo**, **lectura_caudal** y **evento**. Un cliente tiene dispositivos; un dispositivo tiene lecturas y eventos.\nEs relacional porque los datos tienen **estructura fija y relaciones claras**, y las consultas son por **rango de fechas con promedios y sumas**.\nLa seguridad: **RLS en todas las tablas**, el ESP32 solo puede ejecutar **dos funciones**, contraseñas con **bcrypt** y tokens guardados como **hash**.");
H2("Tablas y campos clave");
TABLA(["Tabla", "Campos que hay que saber explicar"], [
  ["cliente", "email e identificador únicos, password_hash (bcrypt), rol (usuario / admin), activo"],
  ["dispositivo", "mac, codigo_vinculo, token_hash, pulsos_por_litro (450), limite_diario_l, valvula_modo (auto/abierta/cerrada)"],
  ["lectura_caudal", "caudal_lmin, volumen_l, pulsos, valvula_abierta, led_estado, led_brillo, fecha_medicion"],
  ["evento", "tipo (LIMITE, FLUJO_CONTINUO, VALVULA), detalle, fecha, atendido"],
], [2, 7.5]);
H2("Preguntas probables");
QA("¿Por qué PostgreSQL y no Firebase u otra NoSQL?", "Por las **relaciones** (claves foráneas) y porque las consultas son **agregaciones por rango de tiempo**, que SQL resuelve con índices. Supabase además da una **API REST con RLS** lista para el ESP32 y es gratis.");
QA("¿Qué tipos de datos usaron y por qué?", "**DECIMAL** para caudal y volumen (sin errores de redondeo de los flotantes), **BIGSERIAL** para lecturas y eventos (las tablas que más crecen), **TIMESTAMPTZ** para fechas con zona horaria, **CHECK** para valores válidos (no negativos, brillo 0–100, listas cerradas).");
QA("¿Qué relaciones e integridad tiene?", "lectura_caudal y evento → dispositivo con **ON DELETE CASCADE**; dispositivo → cliente con **ON DELETE SET NULL** (un dispositivo existe aunque todavía no tenga dueño). Campos **UNIQUE**: email, identificador, mac, código y token_hash.");
QA("¿Cómo optimizaron la inserción y la consulta?", "• **Índice compuesto** (id_dispositivo, fecha_medicion DESC), que es justo el filtro del dashboard.\n• **Inserción por lotes**: hasta 20 lecturas en un solo INSERT.\n• **Una lectura cada 5 s** (promedio) en vez de una por segundo.\n• **Borrado automático** de lecturas de más de 30 días (plan gratuito de 500 MB).\n• Para rangos largos el servidor **promedia** (`agrupar_s`), máximo ~800 puntos.");
QA("¿Por qué los litros del día se calculan con los pulsos y no con el volumen?", "Porque el **volumen acumulado vuelve a cero** cuando el ESP32 se reinicia. La **suma de pulsos / pulsos por litro** siempre da el consumo correcto.");
QA("¿Qué técnicas de seguridad aplicaron en la base?", "• **RLS** en todas las tablas: la API pública (rol anon) **no puede leer ninguna**.\n• El ESP32 solo ejecuta **anunciar_dispositivo** y **registrar_lecturas**, funciones **SECURITY DEFINER** que validan MAC/token.\n• Contraseñas **bcrypt** (10 rondas); tokens de 24 bytes guardados como **SHA-256**.\n• Credenciales en **.env**, fuera de GitHub.\n• **Consultas parametrizadas** (TypeORM) contra inyección SQL.");
QA("¿Por qué existen las columnas nivel_agua y fuga si no usan ese sensor?", "Quedan **reservadas** para ampliar el nodo con un detector de agua en una versión futura. Admiten NULL o falso y la versión actual no las usa.");

// ---------------------------------------------------------------- P4
H1("Pregunta 4 — Diseño de Front End (15 pts)");
DECIR("El front es una **SPA en React + TypeScript** con **Vite** y gráficas **Recharts**. Lo sirve el mismo servidor Express.\nEstá organizado en **pages** (vistas), **components** (paneles, gráficas), **services** (llamadas a la API), **context** (sesión) y **types**.\nNo toca la base de datos: todo pasa por la **API con JWT**.");
H2("Vistas");
TABLA(["Ruta", "Vista", "Acceso"], [
  ["/login · /registro", "Inicio de sesión y creación de cuenta", "Público"],
  ["/dashboard", "Lista de dispositivos + paneles en tiempo real", "Usuario"],
  ["/admin", "Usuarios registrados, suspender o reactivar", "Superadmin"],
  ["/admin/usuarios/:id", "Dashboards ajenos en solo lectura", "Superadmin"],
], [2.5, 4.5, 2.5]);
H2("Preguntas probables");
QA("¿Cómo se protege una ruta?", "Con el componente **ProtectedRoute**: si no hay sesión manda al login. Las de admin usan **ProtectedRoute soloAdmin**, que además exige el rol. Igual el **control real lo hace el servidor**: aunque alguien modifique el front, la API responde 401/403.");
QA("¿Dónde se guarda la sesión?", "El **JWT** se guarda en **localStorage** y `api.ts` lo agrega como **Authorization: Bearer** en cada petición. Vence a las **8 horas**; con un 401 se borra y se vuelve al login.");
QA("¿Cómo se insertan y consultan datos desde el front?", "**Inserción/modificación**: registro, vincular dispositivo, límite diario, orden de la válvula (POST/PATCH).\n**Consulta**: dispositivos, lecturas por rango, resumen, estado, eventos (GET).\n**Tiempo real**: `tiempoReal.ts` abre el canal SSE `/api/stream`.");
QA("¿Es responsivo?", "Sí: cortes en **900, 700 y 480 px**; la barra lateral pasa arriba, los paneles se apilan y los botones crecen para el uso táctil.");
QA("¿Qué seguridad básica tiene el front?", "• **No conoce credenciales de la base** de datos.\n• La contraseña solo viaja por **HTTPS**; nunca se guarda en el navegador.\n• React **escapa el texto** (evita XSS).\n• El token vence a las 8 h.\n• Mejora pendiente (decirlo si preguntan por debilidades): **restringir CORS** y **limitar intentos de login**.");

// ---------------------------------------------------------------- P5
H1("Pregunta 5 — Back End y script en MicroPython (20 pts)");
DECIR("El back es **Node.js + Express 5 + TypeORM** en capas: **rutas → controladores → servicios → repositorios**.\nHay **dos APIs**: la de **Supabase** para el ESP32 (dos funciones) y la de **Express** para el dashboard y la app, con **JWT**.\nEl script del ESP32 en **MicroPython** lee el sensor por interrupción, arma una lectura cada **5 s** y la manda por una **conexión HTTPS abierta**; si no hay red, las guarda en una **cola**.");
H2("Endpoints que conviene nombrar");
TABLA(["Método y ruta", "Para qué"], [
  ["POST /rest/v1/rpc/registrar_lecturas", "Telemetría del ESP32; responde la orden de la válvula y el consumo de hoy"],
  ["POST /api/auth/registro · /login", "Crear cuenta / iniciar sesión → JWT"],
  ["POST /api/dispositivos/vincular", "Vincular con el código de 6 caracteres"],
  ["GET /api/dispositivos/:id/lecturas · /resumen", "Datos por rango para las gráficas"],
  ["POST /api/dispositivos/:id/valvula", "Abrir / cerrar / automático"],
  ["GET /api/stream?dispositivo=:id", "Canal SSE de tiempo real"],
  ["GET /api/admin/usuarios", "Panel del superadmin"],
], [4.5, 5]);
H2("Preguntas probables — Back End");
QA("¿Cómo validan las peticiones?", "Registro: campos completos, **email válido**, contraseña de **6+ caracteres**, email/identificador no repetidos (409). Las funciones de Supabase validan el **token y el rango** de cada valor, y los **CHECK** de la base son la última barrera.");
QA("¿Cómo manejan los errores?", "Los servicios lanzan **AppError** con el código HTTP; un **middleware central** responde `{ \"error\": \"mensaje\" }`. Lo no previsto se responde **500** sin mostrar detalles.\nCódigos: **400** datos inválidos, **401** sin token o vencido, **403** sin permiso o cuenta suspendida, **404** no existe o es de otro usuario, **409** duplicado.");
QA("¿Cómo funciona el tiempo real?", "Cuando Supabase guarda una lectura, la función hace **NOTIFY**. El servidor escucha con **LISTEN** y la reenvía por **SSE** a las pantallas abiertas de ese dispositivo. Es **una sola conexión por pantalla**, clave para no gastar las peticiones de ngrok.");
QA("¿El login revela si el email existe?", "No: ante cualquier fallo responde lo mismo, **«Credenciales inválidas»**.");
H2("Preguntas probables — MicroPython");
QA("¿Cómo lee el sensor con precisión?", "**Interrupción** por flanco de bajada + **lectura atómica** del contador + el caudal se divide por el **Δt real** medido con `ticks_ms()`, no por un valor fijo.");
QA("¿Cómo garantiza un envío estable?", "• **Keep-alive**: el socket TLS queda abierto.\n• Si el servidor cerró la conexión, la **reabre y reintenta una vez**.\n• Un **timeout no se repite** (pudo haberse procesado): la lectura queda en la cola.\n• Solo se borra lo confirmado con **200**.\n• `gc.collect()` porque el TLS usa ~**40 KB de RAM**.");
QA("¿Qué recibe el ESP32 en la respuesta?", "La **orden de la válvula** (abrir / cerrar según el dashboard o el límite), el **límite diario** y el **consumo de hoy**. Así una orden del dashboard llega en **≤ 5 s**.");
QA("¿Cómo se relaciona el script con el proyecto?", "Cada dato tiene un fin: el **caudal** pinta el LED y la gráfica; los **pulsos** dan el consumo exacto; **valvula_abierta** guarda el historial del actuador. Lo crítico (**cortar el agua al pasar el límite**) se decide en el ESP32 aunque no haya Internet.");
QA("¿Está documentado?", "Cada archivo (`main.py`, `cliente_http.py`, `portal.py`) tiene un **encabezado** que explica qué hace y por qué, comentarios por bloque, y `ESP32/README.md` con instalación, fallas y mensajes de consola.");

// ---------------------------------------------------------------- P6
H1("Pregunta 6 — Dashboard (15 pts)");
DECIR("El dashboard tiene **un panel por componente**: **sensor de flujo**, **electroválvula** y **LED RGB** (como gemelo digital), más **eventos**.\nSe actualiza **en tiempo real por SSE**, sin recargar. Tiene rangos de **10 min, 1 h, 24 h y personalizado**, **exportar CSV**, **límite diario** y control de la válvula.\nTambién existe la **app Android en Flutter** con la misma API.");
H2("Preguntas probables");
QA("¿Qué métricas muestra y por qué son útiles?", "• **Caudal actual** (L/min): si hay agua corriendo ahora.\n• **Consumo de hoy vs límite**: cuánto falta para que corte.\n• **Promedio, máximo y litros del rango**: patrones de uso.\n• **Minutos con la válvula cerrada** y **eventos** (LÍMITE, FLUJO_CONTINUO): qué pasó y cuándo.");
QA("¿Por qué la válvula y el LED tienen gráfica si no son sensores?", "Porque también generan datos: **su estado en cada momento**. Así se ve, por ejemplo, que el cierre de la válvula coincide con el caudal en cero. El LED se muestra como **gemelo digital** (mismo color y brillo que el físico).");
QA("¿Es realmente tiempo real?", "Sí: **SSE**. Cada lectura llega al navegador ~**1 s** después de guardarse; el ESP32 arma una cada **5 s**. Si la conexión se corta, muestra «Reconectando…» y reintenta a los **5 s**.");
QA("¿Cuándo un dispositivo aparece «en línea»?", "Si envió datos en los **últimos 30 s**; así un envío fallido no lo marca desconectado.");
QA("¿Qué pasa con rangos largos (24 h)?", "El servidor **promedia por intervalos** para que la gráfica no reciba más de **~800 puntos**. Si el dispositivo estuvo apagado, la línea **se corta** en vez de unir los extremos.");
QA("¿Qué puede hacer el superadministrador?", "Ver los **usuarios registrados**, suspenderlos o reactivarlos y abrir sus dashboards **en solo lectura** (puede exportar CSV pero **no** mover válvulas ni cambiar límites; la API responde 404).");

// ---------------------------------------------------------------- P7
H1("Pregunta 7 — Maquetado del proyecto");
DECIR("La maqueta representa un **punto de consumo**: un tramo de tubería de **1/2\"** con el **YF-S201 y la electroválvula en serie**.\nLa electrónica está en **dos zonas**: una caja de **baja tensión** (ESP32, divisor, relé, LED visible) y una caja **aislada para los 220 VAC** de la válvula, que solo recibe los cables COM y NO del relé.");
H2("Preguntas probables");
QA("¿Por qué el caudalímetro va antes de la válvula?", "Para medir **todo el agua que entra** al punto de consumo; la válvula, aguas abajo, corta el paso cuando se cierra.");
QA("¿Cómo separaron la parte de 220 VAC?", "En una **caja aislada**; los 220 VAC solo pasan por los **contactos del relé**, que tiene **optoacoplador**. Ningún punto de 220 VAC toca la placa.");
QA("¿Qué pruebas hicieron?", "En **Wokwi** (chips propios), con el **simulador del ESP32** (`npm run simular`) contra el servidor y el dashboard, y en la **maqueta física**: que el caudal aparezca en el dashboard, que la válvula se cierre al superar el límite y con el botón Cerrar, y que el LED cambie de color.");
QA("Tip para la demo", "Llevar la maqueta **ya configurada en el Wi-Fi** (o el celular como punto de acceso), el dashboard **abierto y con sesión iniciada**, y un **límite diario bajo** para mostrar el cierre automático en vivo.");

// ---------------------------------------------------------------- P8
H1("Pregunta 8 — Políticas de privacidad web");
DECIR("La política de privacidad es el **documento que informa a los usuarios** qué datos recolectamos, **para qué**, **dónde se guardan y cuánto tiempo**, **cómo se protegen** y **qué derechos tienen**.\nNo es la configuración de la red ni depende de dónde esté alojado: si se despliega en AWS, la política solo indica que el servidor está allí.");
H2("Puntos que hay que poder decir");
TABLA(["Tema", "Qué dice nuestra política"], [
  ["Datos de la cuenta", "Nombre, identificador, email, contraseña (solo el hash bcrypt), rol"],
  ["Datos del dispositivo", "MAC, código, nombre, calibración, límite, modo de la válvula"],
  ["Telemetría", "Caudal, volumen, estado de válvula y LED, con fecha y hora"],
  ["Finalidad", "Mostrar el consumo, aplicar el límite y generar alertas. **No se venden ni se ceden** datos"],
  ["Dónde", "PostgreSQL en Supabase; servidor publicado con ngrok"],
  ["Retención", "Lecturas: **30 días** (se borran solas). Cuenta: mientras exista"],
  ["Protección", "TLS, bcrypt, hash SHA-256 de tokens, RLS, roles, secretos fuera del código"],
  ["Derechos", "**Acceso** (dashboard y CSV), **rectificación**, **eliminación** (15 días hábiles), oposición"],
  ["Cookies", "Sin cookies de seguimiento; la sesión es un JWT en localStorage que vence a las 8 h"],
  ["Marco legal", "Constitución Política del Estado de Bolivia, **arts. 21 y 130** (protección de privacidad)"],
], [2.3, 7.2]);
H2("Preguntas probables");
QA("¿Por qué los datos de consumo son sensibles?", "Porque revelan **hábitos del hogar**: a qué horas hay consumo y, por lo tanto, cuándo hay gente en la casa. Por eso se tratan con el mismo cuidado que los datos personales.");
QA("¿Quién puede ver mis datos?", "Solo el **dueño** de la cuenta. El **superadministrador** puede verlos en **solo lectura** para soporte, sin ver contraseñas ni modificar nada.");
QA("¿Cómo borro mis datos?", "Desvinculando el dispositivo desde el dashboard o pidiendo la **eliminación de la cuenta** al contacto del responsable; se atiende en **15 días hábiles**.");

// ---------------------------------------------------------------- hoja de números
H1("Hoja de números para memorizar");
TABLA(["Dato", "Valor"], [
  ["Fórmula del YF-S201", "f (Hz) = 7,5 × Q (L/min) · ≈ 450 pulsos/L · rango 1–30 L/min · ±10 %"],
  ["Divisor de la señal", "10 kΩ y 20 kΩ → 3,33 V"],
  ["Pines", "Sensor 27 · Relé 26 · LED 25/33/32 · BOOT 0"],
  ["Tiempos del nodo", "LED cada 20 ms · medición 1 s · lectura 5 s · cola revisada cada 1 s"],
  ["Cola sin Internet", "120 lecturas ≈ 10 min · hasta 20 por envío"],
  ["Watchdog", "30 s"],
  ["Colores del LED", "verde 0–4 · amarillo 4–8 · rojo > 8 L/min"],
  ["Alimentación", "5 V / 2 A · consumo < 0,4 A"],
  ["Válvula", "NC · 220 VAC · 1/2\" · 0,02–0,8 MPa"],
  ["Límites gratuitos", "ngrok 20 000 peticiones/mes · Supabase 500 MB, peticiones ilimitadas"],
  ["Volumen de datos", "17 280 lecturas/día por dispositivo ≈ 2,5 MB/día · retención 30 días"],
  ["Sesión", "JWT 8 h · bcrypt 10 rondas · token del ESP32 24 bytes (SHA-256)"],
  ["Tiempo real", "SSE · en línea si envió en 30 s · reconexión 5 s · control LISTEN cada 30 s"],
  ["Gráficas", "Rangos 10 min / 1 h / 24 h / personalizado · máx. ~800 puntos"],
], [3, 6.5]);

H1("Orden sugerido de la demo (5–7 minutos)", false);
B("**Arquitectura** (30 s): mostrar la figura de arquitectura y explicar las 5 piezas.",
  "**Circuito** (1 min): esquema y maqueta; nombrar sensor, relé, válvula y LED con sus pines.",
  "**Wokwi** (1 min): subir el caudal del chip YF-S201, mostrar el LED cambiando de color y el cierre de la válvula.",
  "**Login y dashboard** (1,5 min): iniciar sesión, mostrar el caudal en vivo, cambiar el rango, exportar CSV.",
  "**Control** (1 min): pulsar **Cerrar** y mostrar que la válvula física se cierra y el caudal cae a 0; volver a **Automático**.",
  "**Base de datos y seguridad** (1 min): tablas en Supabase, RLS, funciones del ESP32.",
  "**App móvil y superadmin** (30 s).",
  "**Privacidad** (30 s): qué datos, para qué, cuánto tiempo y derechos.");
H2("Antes de presentar");
B("`docker compose down` (si Docker está encendido ocupa el puerto 3000).",
  "Terminal 1: `cd Back; npm run dev` → debe decir «Conexión a Postgres establecida» y «puerto 3000».",
  "Terminal 2: `cd Back; npm run tunnel` → abrir la URL **Forwarding** (https://…ngrok-free.dev) y pulsar «Visit Site».",
  "Sin la placa: Terminal 3: `cd Back; npm run simular`.",
  "Dejar el dashboard abierto con sesión iniciada y el proyecto Wokwi cargado en otra pestaña.");

// ======================================================================
const doc = new Document({
  creator: "Equipo AquaControl", title: "Guía de estudio - AquaControl",
  styles: {
    default: { document: { run: { font: FUENTE, size: 21 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FUENTE, size: 32, bold: true, color: AZUL }, paragraph: { spacing: { before: 120, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FUENTE, size: 25, bold: true, color: "2E75B6" }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: "v", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 260 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1080, bottom: 1080, left: 1440, right: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "AquaControl · Guía de estudio · ", size: 16, color: "808080" }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "808080" })] })] }) },
    children: C,
  }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(SALIDA, b); console.log("ok"); });
