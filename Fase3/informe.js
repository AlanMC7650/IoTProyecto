// Genera el informe de la 3ra evaluación de AquaControl con docx-js.
// Uso: node informe.js <carpeta del repo> <salida.docx> <logo.png>
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, WidthType, ShadingType, BorderStyle, LevelFormat,
  PageBreak, TableOfContents, PageOrientation, Footer, PageNumber, ExternalHyperlink,
} = require("docx");

const [, , REPO, SALIDA, LOGO] = process.argv;
const FIG = (n) => path.join(REPO, "Fase3", "figuras", n);
const FIG2 = (n) => path.join(REPO, "Fase2", "figuras", n);
const CAP = (n) => path.join(REPO, "Fase3", "capturas", n);

const FUENTE = "Verdana";
const ANCHO = 8640; // ancho útil en DXA (carta, márgenes 1,25")
const AZUL = "1F4E79";

// ---------------------------------------------------------------- utilidades
function tamImagen(archivo) {
  const b = fs.readFileSync(archivo);
  if (b[0] === 0x89) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), tipo: "png", b };
  let i = 2;
  while (i < b.length) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), tipo: "jpg", b };
    i += 2 + len;
  }
  throw new Error("no se pudo leer " + archivo);
}

// Texto con **negrita** y `código`
function runs(texto, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let ult = 0, m;
  while ((m = re.exec(texto))) {
    if (m.index > ult) out.push(new TextRun({ text: texto.slice(ult, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: "Consolas", ...base }));
    ult = m.index + t.length;
  }
  if (ult < texto.length) out.push(new TextRun({ text: texto.slice(ult), ...base }));
  return out;
}

const C = []; // contenido del cuerpo
const APAISADA = { __apaisada: true }; // marcador: lo que sigue va en páginas horizontales
const P = (t, o = {}) => C.push(new Paragraph({ children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 120, line: 276 }, ...o }));
const H1 = (t) => C.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: true }));
const H1b = (t) => C.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] }));
const H2 = (t) => C.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] }));
const H3 = (t) => C.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] }));
const B = (...items) => items.forEach((t) => C.push(new Paragraph({ numbering: { reference: "vinetas", level: 0 }, children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 264 } })));
const N = (...items) => items.forEach((t) => C.push(new Paragraph({ numbering: { reference: "numeros", level: 0, instance: nInst }, children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80 } })));
let nInst = 0;
const nuevaLista = () => { nInst++; };

function CODE(texto) {
  const lineas = texto.replace(/^\n/, "").replace(/\s+$/, "").split("\n");
  lineas.forEach((l, i) => C.push(new Paragraph({
    children: [new TextRun({ text: l.length ? l : " ", font: "Consolas", size: 16 })],
    shading: { type: ShadingType.CLEAR, color: "auto", fill: "F2F2F2" },
    spacing: { before: i === 0 ? 80 : 0, after: i === lineas.length - 1 ? 160 : 0, line: 240 },
    indent: { left: 120, right: 120 },
    border: i === 0 ? { top: { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF", space: 4 } } :
      i === lineas.length - 1 ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF", space: 4 } } : undefined,
  })));
}

let nFig = 0, nTab = 0;
function FIGURA(archivo, titulo, anchoPulg = 6.0) {
  const im = tamImagen(archivo);
  const w = Math.round(anchoPulg * 96), h = Math.round((w * im.h) / im.w);
  nFig++;
  C.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
    children: [new ImageRun({ type: im.tipo, data: im.b, transformation: { width: w, height: h }, altText: { title: titulo, description: titulo, name: path.basename(archivo) } })] }));
  C.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
    children: [new TextRun({ text: `Figura ${nFig}. `, bold: true, size: 18, color: AZUL }), new TextRun({ text: titulo, italics: true, size: 18 })] }));
  return nFig;
}
function FIGURA2(a, b, titulo, anchoPulg = 2.9) {
  const ims = [a, b].map(tamImagen);
  nFig++;
  const hs = ims.map((im) => Math.round((anchoPulg * 96 * im.h) / im.w));
  const h = Math.min(...hs, 6.2 * 96);
  C.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
    children: ims.flatMap((im, i) => [
      new ImageRun({ type: im.tipo, data: im.b, transformation: { width: Math.round((h * im.w) / im.h), height: h }, altText: { title: titulo, description: titulo, name: "img" + i } }),
      ...(i === 0 ? [new TextRun("   ")] : [])]) }));
  C.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
    children: [new TextRun({ text: `Figura ${nFig}. `, bold: true, size: 18, color: AZUL }), new TextRun({ text: titulo, italics: true, size: 18 })] }));
}
function PENDIENTE(texto) {
  nFig++;
  C.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
    border: { top: { style: BorderStyle.DASHED, size: 6, color: "C00000", space: 18 }, bottom: { style: BorderStyle.DASHED, size: 6, color: "C00000", space: 18 },
      left: { style: BorderStyle.DASHED, size: 6, color: "C00000", space: 18 }, right: { style: BorderStyle.DASHED, size: 6, color: "C00000", space: 18 } },
    children: [new TextRun({ text: `[Insertar fotografía o captura: ${texto}]`, italics: true, color: "C00000", size: 18 })] }));
  C.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
    children: [new TextRun({ text: `Figura ${nFig}. `, bold: true, size: 18, color: AZUL }), new TextRun({ text: texto, italics: true, size: 18 })] }));
}

const borde = { style: BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
const bordes = { top: borde, bottom: borde, left: borde, right: borde };
function TABLA(titulo, encabezado, filas, pesos) {
  const total = pesos.reduce((a, b) => a + b, 0);
  const anchos = pesos.map((p) => Math.floor((p / total) * ANCHO));
  anchos[anchos.length - 1] += ANCHO - anchos.reduce((a, b) => a + b, 0);
  const celda = (t, i, enc) => new TableCell({
    borders: bordes, width: { size: anchos[i], type: WidthType.DXA },
    shading: enc ? { type: ShadingType.CLEAR, color: "auto", fill: AZUL } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: String(t).split("\n").map((l) => new Paragraph({ spacing: { after: 0 }, children: runs(l, { size: 16, ...(enc ? { bold: true, color: "FFFFFF" } : {}) }) })),
  });
  nTab++;
  C.push(new Paragraph({ keepNext: true, spacing: { before: 160, after: 60 },
    children: [new TextRun({ text: `Tabla ${nTab}. `, bold: true, size: 18, color: AZUL }), new TextRun({ text: titulo, italics: true, size: 18 })] }));
  C.push(new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos,
    rows: [new TableRow({ tableHeader: true, children: encabezado.map((t, i) => celda(t, i, true)) }),
      ...filas.map((f, k) => new TableRow({ cantSplit: true, children: f.map((t, i) => {
        const c = celda(t, i, false);
        return c;
      }) }))],
  }));
  C.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
}

// ================================================================ CONTENIDO
// ---------------------------------------------------------------- 1
H1b("1. Introducción");
H2("1.1. Descripción general del proyecto y su importancia");
P("AquaControl es un sistema IoT cliente-servidor para medir, visualizar y controlar el consumo de agua de un domicilio. Un nodo con ESP32 programado en MicroPython mide el caudal con el sensor de efecto Hall **YF-S201** y maneja dos actuadores: una **electroválvula normalmente cerrada** de 220 VAC, conmutada por un módulo relé, que corta el paso del agua, y un **LED RGB** que indica el consumo con su color y su brillo. Las lecturas se guardan en PostgreSQL alojado en **Supabase**. Un servidor **Node.js + Express** entrega el dashboard web y la API REST; se publica en Internet con **ngrok** y también puede levantarse con **Docker Compose**. Cualquier persona con el enlace puede registrarse, vincular su dispositivo y ver en tiempo real el caudal, el consumo del día y el estado de los actuadores. Un superadministrador consulta los usuarios registrados y abre, en modo de solo lectura, el dashboard de cualquiera de ellos, y una aplicación Android en **Flutter** ofrece las mismas funciones desde el celular.");
P("La importancia del proyecto está en convertir el consumo de agua, que normalmente solo se conoce a fin de mes por la factura, en información inmediata y accionable. Saber cuántos litros se usan, cuándo y a qué ritmo permite detectar desperdicios a tiempo, fijar metas de ahorro y que la propia instalación corte el agua cuando se supera el consumo definido.");
P("Este informe corresponde a la **tercera evaluación**. En la primera fase se construyó la base del sistema (autenticación, API REST, base de datos y dashboard) con datos simulados; en la segunda se incorporaron el sensor de caudal real, los actuadores, la base de datos en Supabase, la publicación con ngrok, la vinculación automática del ESP32 y la app móvil. En esta tercera fase se consolida el sistema completo: el envío del ESP32 pasa a una conexión HTTPS persistente (keep-alive) que elimina las demoras de 5 a 10 s del dashboard, se agrega el despliegue con Docker, se documentan el maquetado y la política de privacidad, y el nodo queda definido con un sensor de caudal y dos actuadores.");
H2("1.2. Planteamiento del problema");
P("En los hogares no existe una forma sencilla de saber cuánta agua se consume en tiempo real. Según la propuesta del proyecto, alrededor del 30 % del agua potable se desperdicia sin un control efectivo: grifos mal cerrados, duchas prolongadas o pérdidas internas que pasan desapercibidas durante días. El medidor de la empresa distribuidora solo informa el total acumulado, no permite fijar límites y no actúa por sí mismo cuando el consumo se dispara.");
P("**Pregunta central:** ¿cómo puede un usuario conocer y controlar su consumo de agua en tiempo real desde cualquier lugar, y cómo puede la propia instalación cortar el suministro cuando se supera un consumo definido o el agua corre sin parar?");
H2("1.3. Objetivos");
H3("Objetivo general");
P("Desarrollar un sistema IoT cliente-servidor basado en ESP32 que mida el consumo de agua en tiempo real, almacene los datos de forma segura en Supabase (PostgreSQL), los muestre en un dashboard web y móvil accesible desde Internet y controle una electroválvula de forma automática (límite diario) y remota (dashboard).");
H3("Objetivos específicos");
B("Medir caudal (L/min) y volumen (L) con el sensor YF-S201 contando sus pulsos por interrupción.",
  "Controlar una electroválvula NC de 220 VAC mediante un módulo relé, de forma automática al superar el límite diario y de forma remota desde el dashboard.",
  "Indicar el consumo con un LED RGB que se enciende de forma gradual y cambia de verde a amarillo y a rojo según el caudal.",
  "Diseñar la red del nodo con configuración Wi-Fi desde el celular, vinculación automática a la cuenta del usuario y tolerancia a cortes de conexión.",
  "Diseñar una base de datos relacional con integridad referencial, índices para consultas por rango y seguridad por fila (RLS).",
  "Implementar un back-end con API REST, autenticación JWT y roles, y un front-end y dashboard que muestren los datos en tiempo real.",
  "Construir la maqueta del prototipo y definir la política de privacidad del sitio web.");
H2("1.4. Alcance del proyecto");
B("**Hardware:** un punto de medición (tubería de 1/2\") con ESP32, YF-S201, módulo relé, electroválvula NC y LED RGB, más su modelo de simulación en Wokwi.",
  "**Firmware:** MicroPython con portal de configuración Wi-Fi, vinculación automática, lectura del sensor, lógica local del límite diario, cola de lecturas y envío por HTTPS persistente.",
  "**Nube de datos:** Supabase (PostgreSQL) con las tablas cliente, dispositivo, lectura_caudal y evento, funciones para el ESP32 y RLS.",
  "**Servidor:** Node.js + Express + TypeORM publicado con ngrok o levantado con Docker Compose; sirve el dashboard y la API REST.",
  "**Clientes:** dashboard web responsivo (React + Vite + Recharts) con vistas de usuario y de superadministrador, y app Android en Flutter.",
  "**Fuera del alcance:** la clasificación automática del consumo por actividad (ducha, lavadora, riego) y un servidor alojado de forma permanente: el sitio funciona mientras la PC del servidor y ngrok estén encendidos, aunque las lecturas del ESP32 se siguen guardando en Supabase.");

// ---------------------------------------------------------------- 2
H1("2. Diseño del Circuito del Nodo IoT (Pregunta 1)");
H2("2.1. Arquitectura general del sistema");
P("El sistema sigue el modelo cliente-servidor sobre una arquitectura IoT en capas (Figura 1):");
B("**Nodo IoT (percepción, actuación y borde):** el ESP32 mide cada segundo, decide localmente si la válvula debe estar abierta y qué color muestra el LED, y cada 5 segundos arma una lectura que envía a Supabase.",
  "**Nube de datos (Supabase):** guarda las lecturas. El ESP32 solo puede ejecutar dos funciones (`anunciar_dispositivo` y `registrar_lecturas`); todas las tablas tienen RLS y la API pública no puede leer ninguna.",
  "**Servidor (Node.js + Express):** sirve el dashboard, expone la API REST (usuarios, dispositivos, consultas, administración) y reenvía las lecturas nuevas a los navegadores y a la app en tiempo real (SSE).",
  "**ngrok:** túnel HTTPS desde Internet hasta el puerto 3000 de la PC del servidor, con un dominio fijo gratuito `<dominio>.ngrok-free.dev`.",
  "**Clientes:** navegadores de usuarios y del superadministrador, y la app móvil, desde cualquier red.");
FIGURA(FIG("arquitectura.png"), "Arquitectura cliente-servidor de AquaControl.");
P("Una decisión clave es que el ESP32 no envíe sus datos a través de ngrok. El plan gratuito de ngrok permite 20 000 peticiones HTTP por mes; un ESP32 que envía cada 5 segundos haría unas 518 000. Supabase no limita la cantidad de peticiones a su API en el plan gratuito, por lo que las lecturas van directo a Supabase y ngrok solo transporta el tráfico de los navegadores y de la app, que usan una sola conexión persistente (SSE) por pantalla abierta para el tiempo real.");
TABLA("Límites de los servicios gratuitos usados.", ["Servicio (plan gratuito)", "Límite", "Consumo previsto de AquaControl"], [
  ["ngrok", "20 000 peticiones/mes, 1 GB/mes, 1 dominio fijo", "Carga de páginas, acciones del usuario y una conexión SSE por pantalla"],
  ["Supabase", "500 MB de base de datos, 5 GB de egreso, peticiones ilimitadas", "17 280 lecturas/día por dispositivo (una cada 5 s), ≈ 2,5 MB/día; se borran solas las de más de 30 días"],
  ["Supabase (pausa)", "Se pausa tras 7 días sin actividad", "El ESP32 encendido mantiene el proyecto activo"],
], [2, 3, 4]);

H2("2.2. Arquitectura lógica del nodo IoT");
P("Dentro del ESP32 el firmware se organiza en cinco etapas que se ejecutan en un único bucle no bloqueante (Figura 2). El LED se actualiza cada 20 ms, la medición y la decisión local cada 1 s, la lectura se arma cada 5 s y la cola se revisa cada 1 s para enviarla. La respuesta de Supabase cierra el lazo: trae la orden de la válvula definida en el dashboard y el límite diario, que el nodo aplica en ese momento.");
FIGURA(FIG("logica_nodo.png"), "Arquitectura lógica del nodo: percepción, procesamiento, decisión, actuación y comunicación.");

H2("2.3. Esquema electrónico y diagrama del circuito");
FIGURA(FIG("circuito.png"), "Diagrama esquemático de conexiones del nodo AquaControl.");
TABLA("Tabla de conexiones y asignación de pines.", ["Componente", "Pin del componente", "Conexión en el ESP32", "Observación"], [
  ["YF-S201", "Rojo / Negro / Amarillo", "5V (VIN) / GND / GPIO 27", "Divisor 10 kΩ – 20 kΩ en la señal (5 V → 3,3 V); entrada con pull-up e interrupción por flanco de bajada"],
  ["Módulo relé 5 V", "VCC / GND / IN", "5V / GND / GPIO 26", "Activo en bajo: 0 V en IN lo activa y el pin suelto lo apaga. Contactos COM–NO en serie con la fase de 220 VAC"],
  ["Electroválvula NC", "Bobina 220 VAC", "Contacto NO del relé y neutro", "Relé activado = válvula abierta; sin energía queda cerrada"],
  ["LED RGB (cátodo común)", "R / G / B / COM", "GPIO 25 / 33 / 32 / GND", "Resistencia de 220 Ω en cada color, PWM a 1 kHz"],
  ["Pulsador BOOT", "—", "GPIO 0 (en la placa)", "Mantenerlo 5 s borra el Wi-Fi y la vinculación"],
], [2.2, 2.2, 2.4, 4]);
H3("Alimentación");
P("Todo el circuito de baja tensión se alimenta con una fuente de **5 V / 2 A** (cargador USB o adaptador) conectada al ESP32; del pin 5V (VIN) se toman el YF-S201 y el módulo relé, y los 3,3 V del regulador de la placa alimentan la lógica del ESP32. La Tabla 3 muestra que el consumo máximo estimado queda muy por debajo de la capacidad de la fuente. La electroválvula se alimenta directamente de la red de 220 VAC, dentro de una caja aislada, y su circuito solo pasa por los contactos del relé, que tiene optoacoplador; así ningún punto de 220 VAC toca la placa.");
TABLA("Presupuesto de consumo del circuito de 5 V (valores aproximados de hoja de datos).", ["Elemento", "Tensión", "Corriente aprox.", "Comentario"], [
  ["ESP32 DevKit con Wi-Fi", "5 V (regulado a 3,3 V)", "80–240 mA (picos al transmitir)", "El pico ocurre durante la transmisión Wi-Fi"],
  ["YF-S201", "5 V", "≤ 15 mA", "Rango de alimentación 5–18 V"],
  ["Módulo relé (bobina activada)", "5 V", "≈ 70–80 mA", "Solo mientras la válvula está abierta"],
  ["LED RGB (3 canales)", "3,3 V por GPIO", "≈ 6 mA por canal", "(3,3 V − Vf) / 220 Ω; muy por debajo del límite del GPIO"],
  ["Total estimado", "5 V", "< 0,4 A", "Margen amplio con una fuente de 2 A"],
], [2.6, 2, 2.4, 3.4]);
P("**Adaptación de niveles:** la salida del YF-S201 es de 5 V y las entradas del ESP32 toleran 3,3 V. El divisor de 10 kΩ y 20 kΩ entrega Vout = 5 · 20 / (10 + 20) ≈ 3,33 V, un nivel alto válido que no daña el pin.");
P("**Fail-safe:** se eligió una electroválvula normalmente cerrada: si se corta la energía o el ESP32 se reinicia, la válvula se cierra sola y no hay riesgo de inundación. Como contrapartida, la bobina permanece energizada mientras la válvula está abierta, por lo que debe ser de servicio continuo. La válvula requiere una presión mínima de 0,02 MPa, que la red domiciliaria cumple.");

H2("2.4. Descripción técnica de componentes");
TABLA("Componentes del nodo.", ["Componente", "Tipo", "Características principales", "Función"], [
  ["ESP32 DevKit", "Microcontrolador", "Doble núcleo 240 MHz, 520 KB SRAM, Wi-Fi 2,4 GHz, ADC 12 bits, PWM (LEDC), 3,3 V", "Mide, decide y comunica"],
  ["YF-S201", "Sensor digital de caudal (efecto Hall)", "1–30 L/min, 5–18 V, f (Hz) = 7,5 × Q (L/min), ≈ 450 pulsos/L, máx. 1,75 MPa, precisión ±10 %", "Mide caudal y volumen"],
  ["Módulo relé 5 V", "Interfaz de potencia", "Bobina 5 V, contactos 10 A / 250 VAC, optoacoplado, activo en bajo", "Conmuta los 220 VAC de la válvula"],
  ["Electroválvula NC", "Actuador hidráulico", "220 VAC, rosca 1/2\", 0,02–0,8 MPa, normalmente cerrada", "Abre o corta el paso de agua"],
  ["LED RGB cátodo común", "Actuador visual", "Tres canales PWM, brillo 0–100 %", "Indica el caudal y el límite"],
], [2, 2.2, 4, 2.2]);
H3("Selección y justificación del sensor YF-S201");
P("Se necesitaba un sensor que midiera **caudal instantáneo y volumen acumulado** en una tubería domiciliaria de 1/2\". El YF-S201 cubre el rango de consumo de un hogar (1–30 L/min), se instala en línea con roscas de 1/2\", soporta la presión de la red y es económico y fácil de conseguir. Frente a un medidor ultrasónico o electromagnético, mucho más caros, su precisión de ±10 % es suficiente para el objetivo del proyecto (detectar consumos altos y llevar la cuenta diaria), y además se calibra por dispositivo con el parámetro pulsos por litro, que el usuario ajusta desde el dashboard.");
H3("Funcionamiento y protocolo de lectura del YF-S201");
P("El sensor tiene un rotor con un imán que gira con el paso del agua; un sensor de efecto Hall genera un pulso cuadrado por cada vuelta, con una frecuencia proporcional al caudal (f = 7,5 × Q). No usa un bus como I²C o UART: la información viaja en la **frecuencia de los pulsos**, por eso se lee con una **interrupción por flanco de bajada** en GPIO 27, que cuenta cada pulso sin perder ninguno aunque el programa esté ocupado enviando datos. Cada segundo el firmware lee el contador de forma atómica (deshabilitando las interrupciones un instante) y calcula Q = (pulsos / Δt) / 7,5 y V = pulsos acumulados / 450. Se eligió este método porque un muestreo por sondeo (polling) perdería pulsos a caudales altos (hasta 225 Hz a 30 L/min).");
P("El mismo sensor permite detectar **pérdidas internas** (un grifo que gotea o un inodoro que pierde agua): si el caudal nunca vuelve a cero durante 30 minutos, la base de datos registra un evento FLUJO_CONTINUO que aparece en el dashboard.");
H3("Electroválvula y relé");
P("La válvula se abre solo si se cumplen dos condiciones: el consumo del día no superó el límite (en modo automático) y el usuario no la cerró desde el dashboard. El módulo relé aísla el ESP32 de los 220 VAC. El módulo de 5 V del proyecto se activa con 0 V en su entrada IN, y los 3,3 V de un pin en alto no alcanzan para apagarlo; por eso el firmware lo activa poniendo el pin en 0 V y lo apaga dejando el pin suelto (configurado como entrada), que equivale a desconectarlo. El ESP32 arranca con el pin suelto, así la válvula NC empieza cerrada.");
H3("LED RGB");
TABLA("Estados del LED RGB.", ["Situación", "Comportamiento del LED"], [
  ["Sin consumo", "Apagado"],
  ["Caudal bajo (0–4 L/min)", "Verde; el brillo sube de forma gradual con el caudal"],
  ["Caudal medio (4–8 L/min)", "Transición de verde a amarillo"],
  ["Caudal alto (> 8 L/min)", "Rojo con brillo máximo («pasa mucha agua»)"],
  ["Límite diario alcanzado", "Rojo que se enciende y apaga suavemente (respiración)"],
  ["Esperando vinculación", "Azul parpadeando lento"],
], [3, 6]);
P("El encendido gradual se logra con PWM a 1 kHz: cada 20 ms el brillo se acerca un 6 % hacia el valor objetivo, lo que produce una transición suave en lugar de un salto.");

H2("2.5. Simulación del circuito en Wokwi");
P("El circuito se modeló y probó en el simulador Wokwi (ESP32 con MicroPython; archivos en `Fase3/wokwi`). Wokwi no trae caudalímetro ni electroválvula, así que para que cada componente tenga su propia representación se programaron dos **chips propios** con la API de Custom Chips de Wokwi (archivos `.chip.json` y `.chip.c`, escritos en C). El ESP32 corre el mismo algoritmo del nodo real, con un límite diario de prueba de 20 L.");
TABLA("Representación de cada componente en Wokwi.", ["Componente real", "Representación en Wokwi", "Pines"], [
  ["Caudalímetro YF-S201", "Chip propio «YF-S201» con pines VCC, GND, OUT y AGUA. Genera en OUT un pulso por vuelta con f = 7,5 × Q, igual que el sensor real; el caudal se elige con su control deslizante (0–30 L/min). Su pantalla muestra el rotor girando y una barra con el caudal (verde, amarillo o rojo).", "OUT → GPIO 27"],
  ["Electroválvula NC 220 VAC", "Chip propio «Electroválvula NC» con bornes de bobina L y N y salida AGUA. Con la bobina energizada se abre; sin energía se cierra sola. Su pantalla dibuja la tubería con el agua y el obturador: verde y levantado = abierta, rojo atravesando el tubo = cerrada.", "L ← NO del relé, N → GND"],
  ["Tubería entre válvula y sensor", "Cable AGUA de la válvula al YF-S201: si la válvula se cierra, deja de circular agua y el rotor del caudalímetro se detiene", "AGUA → AGUA"],
  ["Módulo relé 5 V", "Módulo relé de Wokwi; COM a 5 V representa la fase de 220 VAC", "IN ← GPIO 26"],
  ["LED RGB de cátodo común", "LED RGB de Wokwi con tres resistencias de 220 Ω", "25 / 33 / 32"],
], [2.4, 5.6, 2]);
FIGURA(CAP("wokwi_abierta.png"), "Simulación en Wokwi con 6 L/min: la electroválvula está abierta (obturador verde, agua circulando), el rotor del YF-S201 gira y el LED RGB brilla en verde-amarillo.", 6.0);
FIGURA(CAP("wokwi_cerrada.png"), "La misma simulación al alcanzar el límite (prueba con un límite de 3 L): el relé se apaga, la válvula se cierra (obturador rojo), el rotor del YF-S201 se detiene y el LED queda en rojo.", 6.0);
P("En la simulación se verificó: al subir el caudal del YF-S201 el ESP32 calcula el caudal y el volumen a partir de los pulsos y el LED RGB se enciende de forma gradual de verde a amarillo y a rojo; al llegar a 20 L se cierra la válvula, su pantalla pasa a rojo, el rotor del caudalímetro se detiene porque ya no circula agua y el LED queda en rojo «respirando». El chip del caudalímetro reemplaza al truco de la versión anterior (un potenciómetro y un PWM puenteado de GPIO 4 a GPIO 27) y la electroválvula ya no es un simple LED azul.");
CODE(`
// yf-s201.chip.c (extracto): un medio periodo de la señal por cada llamada
static void en_pulso(void *datos) {
  chip_t *chip = (chip_t *)datos;
  float f = caudal_actual(chip) * FACTOR_K;      // f = 7,5 x Q; 0 si la válvula está cerrada
  if (f < 0.5f) { pin_write(chip->out, HIGH); timer_start(chip->timer_pulso, 50000, false); return; }
  chip->nivel = !chip->nivel;
  pin_write(chip->out, chip->nivel ? HIGH : LOW); // el ESP32 cuenta los flancos de bajada
  timer_start(chip->timer_pulso, (uint32_t)(500000.0f / f), false);
}
`);

H2("2.6. Lógica de lectura, procesamiento local y control (firmware)");
P("El mismo `main.py` se graba una sola vez en todos los dispositivos con Thonny, junto con `config.py`, `portal.py` y `cliente_http.py`. El bucle principal cuenta pulsos por interrupción, calcula el caudal cada segundo, decide la válvula localmente y arma una lectura cada 5 segundos:");
CODE(`
def contar_pulso(pin):              # interrupción del YF-S201 (flanco de bajada)
    global pulsos
    pulsos += 1

sensor_flujo = Pin(27, Pin.IN, Pin.PULL_UP)
sensor_flujo.irq(trigger=Pin.IRQ_FALLING, handler=contar_pulso)

# --- Medición, una vez por segundo (extracto simplificado) ---
estado_irq = machine.disable_irq()  # lectura atómica del contador
n = pulsos; pulsos = 0
machine.enable_irq(estado_irq)
total_pulsos += n
caudal = (n / dt) / FACTOR_K        # L/min  (FACTOR_K = 7.5)

# Límite diario también sin Internet: último consumo informado + lo medido después
limite_local = (modo == "auto" and limite is not None
                and consumo_servidor + litros_desde_respuesta >= limite)
abrir = not limite_local and orden_valvula == "abrir"
if abrir != valvula_abierta:
    valvula_abierta = abrir
    mover_valvula(abrir)

def mover_valvula(abrir):           # módulo relé de 5 V, activo en bajo
    if abrir:
        rele.init(Pin.OUT, value=0) # 0 V en IN: relé activado, válvula abierta
    else:
        rele.init(Pin.IN, None)     # pin suelto: relé apagado, válvula cerrada
`);
P("El control del límite se resuelve en el propio nodo: el ESP32 suma al último consumo informado por Supabase los litros que midió después, así que corta el agua aunque no haya Internet. Un watchdog (`machine.WDT` de 30 s) reinicia el ESP32 si el programa se cuelga; al reiniciar, la válvula NC queda cerrada hasta evaluar el estado.");

// ---------------------------------------------------------------- 3
H1("3. Diseño de la Red IoT (Pregunta 2)");
H2("3.1. Topología y arquitectura de la red");
P("La red del nodo tiene una **topología en estrella**: el ESP32 se conecta como estación al punto de acceso Wi-Fi del domicilio, que hace de gateway hacia Internet. El router no necesita configuración especial ni puertos abiertos, porque todas las conexiones son salientes: el ESP32 abre la conexión hacia Supabase y el agente de ngrok abre el túnel hacia la nube de ngrok. Sobre esa red física, el sistema sigue un modelo **cliente-servidor con un servicio de datos en la nube** (Supabase) al que llegan tanto el nodo como el servidor de la aplicación.");
H2("3.2. Diagrama de red y flujo de comunicación");
FIGURA(FIG("red.png"), "Diagrama de red: LAN del domicilio, servicios en Internet y clientes.");
N("**ESP32 → Supabase:** cada lectura se envía por HTTPS (puerto 443) a `https://<proyecto>.supabase.co/rest/v1/rpc/registrar_lecturas`. No depende de que el servidor esté encendido.",
  "**Servidor ↔ Supabase:** el back-end se conecta a PostgreSQL por el session pooler de Supabase (puerto 5432, TLS), que funciona en redes IPv4. Ejecuta las consultas de la API y mantiene una conexión LISTEN para enterarse de cada lectura nueva.",
  "**Servidor → ngrok:** el agente de ngrok abre un túnel saliente cifrado desde el puerto 3000 de la PC hasta el dominio público fijo.",
  "**Clientes → ngrok → servidor:** el navegador o la app abren `https://<dominio>.ngrok-free.dev`; ngrok reenvía el tráfico por el túnel. El tiempo real llega por una conexión SSE abierta.");
H2("3.3. Protocolos de comunicación y transporte");
TABLA("Protocolos del sistema.", ["Capa", "Protocolo / estándar", "Uso en AquaControl"], [
  ["Enlace", "Wi-Fi IEEE 802.11 b/g/n (2,4 GHz), WPA2", "ESP32 en modo estación; en modo punto de acceso solo para el portal de configuración"],
  ["Red / transporte", "IPv4, TCP, TLS 1.2/1.3", "Todas las conexiones hacia Internet van cifradas (HTTPS)"],
  ["Aplicación (nodo)", "HTTP/1.1 REST con keep-alive", "API de Supabase (PostgREST): el ESP32 reusa la misma conexión TLS para cada envío"],
  ["Aplicación (clientes)", "HTTP/1.1 REST + JSON", "API de Express para el dashboard y la app"],
  ["Tiempo real", "Server-Sent Events (SSE)", "El servidor envía cada lectura nueva al navegador por una conexión abierta"],
  ["Túnel", "ngrok (HTTPS)", "Publica el servidor local en un dominio público fijo"],
  ["Base de datos", "Protocolo PostgreSQL + LISTEN/NOTIFY", "Consultas del back-end y aviso de lecturas nuevas"],
  ["Seguridad", "JWT (RFC 7519), SHA-256, bcrypt", "Sesiones, tokens de dispositivo y contraseñas"],
], [2, 3, 5]);
P("Se eligió **HTTP/REST en lugar de MQTT** porque Supabase ya ofrece una API REST con autenticación y RLS, no hace falta instalar ni publicar un broker, y una lectura cada 5 segundos no necesita la eficiencia de MQTT. El costo de HTTPS en el ESP32 era el saludo TLS de 3 a 5 s en cada envío; se resolvió manteniendo la conexión abierta (sección 3.4), con lo que cada envío tarda solo la ida y vuelta.");
H2("3.4. Configuración de red, reconexión y tolerancia a fallos");
H3("Configuración Wi-Fi sin editar código");
P("Al encender, el ESP32 busca el archivo `wifi.json`. Si no existe, crea su propia red **AquaControl-XXXXXX** (las últimas 6 cifras de su MAC) y levanta un portal web en 192.168.4.1. El usuario se conecta con el celular, elige su red, escribe la contraseña y el ESP32 la guarda y se reinicia. Si el equipo no está vinculado y no logra conectarse en 30 s, vuelve a abrir el portal. Mantener presionado BOOT 5 s borra la configuración.");
H3("Vinculación automática con la cuenta del usuario");
FIGURA(FIG2("vinculacion.png"), "Secuencia de configuración y vinculación del ESP32.");
B("El ESP32 llama a `anunciar_dispositivo` con su MAC cada 5 s mientras no tenga token. Supabase lo crea en estado pendiente con un código de 6 caracteres, que aparece en la consola y en una etiqueta del equipo; el LED parpadea en azul.",
  "El usuario pulsa «Agregar dispositivo», escribe el código y un nombre. El servidor solo acepta códigos anunciados en los últimos 10 minutos y sin dueño.",
  "En el siguiente anuncio la función genera un token aleatorio, guarda solo su hash y lo entrega una única vez. El ESP32 lo guarda en `token.json` y empieza a enviar lecturas.",
  "Si el usuario lo desvincula, el token deja de valer; el ESP32 lo borra y vuelve a anunciarse.");
H3("Conexión HTTPS persistente (keep-alive)");
P("En la versión anterior el ESP32 usaba `urequests`, que abre una conexión nueva en cada envío: DNS, TCP y saludo TLS le llevaban de 3 a 5 s, lo que producía cortes `ETIMEDOUT` y demoras de 5 a 10 s en el dashboard. Ahora `cliente_http.py` implementa un cliente HTTP/1.1 mínimo que abre el socket TLS una vez y lo reusa para cada POST (`Connection: keep-alive`). La cola se revisa cada segundo, de modo que cada lectura sale apenas se arma. El cliente se probó en la PC con `prueba_cliente_http.py`, que verifica varios POST por la misma conexión, respuestas con `Content-Length` y `chunked`, la reconexión cuando el servidor cierra el socket y que un timeout no se repita.");
H3("Tolerancia a fallos");
TABLA("Mecanismos de reconexión y tolerancia a fallos.", ["Situación", "Comportamiento"], [
  ["Sin Wi-Fi o sin Internet", "Sigue midiendo y controlando la válvula; guarda hasta 120 lecturas (~10 min) y las envía al volver, hasta 20 por petición, con su hora real (`ms_atras`)."],
  ["Supabase cierra la conexión", "El próximo envío la reabre (3 a 5 s esa única vez). Si falla, reintenta cada 5 s; las lecturas siguen en la cola."],
  ["Error HTTP o timeout", "La cola solo se vacía con una respuesta 200. Un envío sin respuesta no se repite al instante: la lectura sale en el siguiente intento."],
  ["Token rechazado (400)", "El ESP32 borra el token y vuelve al modo de vinculación."],
  ["Programa colgado", "El watchdog reinicia el ESP32 a los 30 s; la válvula NC queda cerrada mientras tanto."],
  ["Corte del canal SSE", "El navegador y la app reabren la conexión a los 5 s y recargan el rango para traer lo que faltó."],
  ["Corte de LISTEN en el servidor", "Cada 30 s el servidor se envía un aviso de control; si no vuelve en 10 s, reabre la escucha. Cada 20 s manda un latido por cada conexión SSE para que ngrok no la corte."],
], [3, 7]);
H3("Puesta en marcha del servidor");
CODE(`
# En la PC del servidor (una sola vez):
ngrok config add-authtoken <token de la cuenta de ngrok>

# Cada vez que se levanta el sistema (carpeta Back/):
npm run dev        # servidor en el puerto 3000
npm run tunnel     # ngrok con el dominio fijo de ngrok.yml

# Alternativa con contenedores (raíz del repositorio):
docker compose up -d --build                  # BD local + servidor en :3000
docker compose --profile esp32 up -d --build  # + API tipo Supabase para el ESP32 en :8000
`);

// ---------------------------------------------------------------- 4
H2("3.5. Diseño de red propuesto para un despliegue escalable");
P("El prototipo funciona sobre la red Wi-Fi de un domicilio (secciones 3.1 a 3.4). Para instalar AquaControl en un edificio con varios puntos de medición se propone la red de la Figura 8: un router de borde con subinterfaces 802.1Q (router-on-a-stick), un switch de capa 2 y un punto de acceso Wi-Fi que separa el tráfico en **VLANs**. Los nodos ESP32 quedan en una **VLAN IoT aislada** (VLAN 30) que, por la ACL IOT-IN, solo puede salir por HTTPS (puerto 443) hacia Supabase, más DNS, NTP y DHCP; no puede alcanzar la red del servidor (VLAN 10) ni la de los usuarios (VLAN 20). El servidor mantiene el túnel saliente de ngrok, así que el router no necesita abrir puertos, y QoS da prioridad a la telemetría en la salida WAN.");
TABLA("Resumen del diseño de red propuesto.", ["Elemento", "Decisión", "Motivo"], [
  ["Segmentación", "VLAN 10 admin/servidor, 20 usuarios, 30 IoT, 99 gestión", "Si un nodo es comprometido no alcanza al servidor ni a los usuarios"],
  ["Direccionamiento", "192.168.10/20/30/99.0/24; DHCP .100–.199; servidor fijo 192.168.10.20", "Rangos claros por función y crecimiento hasta ~100 nodos por VLAN"],
  ["Wi-Fi", "SSID AquaControl-IoT (VLAN 30) y AquaControl-Usuarios (VLAN 20), WPA2-PSK, 2,4 GHz", "El ESP32 solo trabaja en 2,4 GHz"],
  ["Salida a Internet", "NAT Overload (PAT) en R1", "Una IP pública para todos; sin puertos abiertos"],
  ["Seguridad L2", "Rapid-PVST+, Port-Security, BPDU Guard", "Evita bucles y equipos no autorizados en los puertos"],
  ["QoS", "Telemetría IoT prioridad alta (~32 kbps para 20 nodos)", "Las lecturas no se demoran aunque los usuarios saturen el enlace"],
], [2.2, 4.5, 3.8]);
C.push(APAISADA);
FIGURA(FIG("red_iot.png"), "Diseño de la red IoT propuesta para un despliegue escalable: VLANs, direccionamiento, ACL, QoS, servicios y flujos de comunicación.", 9.0);
C.push(APAISADA);
H1("4. Diseño de la Base de Datos (Pregunta 3)");
H2("4.1. Tipo de base de datos y justificación técnica");
P("Se usa **PostgreSQL administrado por Supabase**. Se eligió porque:");
B("Los datos tienen una estructura fija y relaciones claras (un cliente tiene dispositivos; un dispositivo tiene lecturas y eventos), que se protegen con claves foráneas.",
  "Las consultas principales son por rango de fechas y agregaciones (promedio, máximo, suma de pulsos), que SQL resuelve con índices compuestos.",
  "Supabase aloja la base en la nube sin costo, ofrece copias de seguridad, editor SQL y una API REST lista para el ESP32, protegida con RLS.",
  "Es PostgreSQL estándar: el back-end (TypeORM) se conecta cambiando solo la cadena de conexión, y el mismo `BD.sql` crea la base local de Docker.");
P("La propuesta inicial mencionaba Firebase. Se descartó porque su modelo documental dificulta las agregaciones por rango de tiempo y porque el equipo ya contaba con el modelo relacional de la fase 1.");
H2("4.2. Modelo entidad-relación y estructura de tablas");
FIGURA(FIG2("er.png"), "Modelo entidad-relación.");
TABLA("Tablas de la base de datos.", ["Tabla", "Propósito", "Campos destacados"], [
  ["cliente", "Usuarios del sistema", "email e identificador únicos, password_hash (bcrypt), rol (usuario o admin), activo"],
  ["dispositivo", "Cada ESP32; existe desde que se anuncia, aunque aún no tenga dueño", "mac, codigo_vinculo, estado, token_hash, pulsos_por_litro, limite_diario_l, valvula_modo, ultima_conexion"],
  ["lectura_caudal", "Una fila cada 5 s con la medición y el estado de los actuadores", "caudal_lmin, volumen_l, pulsos, valvula_abierta, led_estado, led_brillo, fecha_medicion"],
  ["evento", "Alertas y acciones relevantes", "tipo (LIMITE, FLUJO_CONTINUO, VALVULA), detalle, fecha, atendido"],
], [2, 3.5, 4.5]);
H2("4.3. Explicación de los campos y su relación con los objetivos");
TABLA("Campos principales y objetivo del proyecto al que responden.", ["Campo", "Tipo", "Para qué sirve"], [
  ["dispositivo.mac", "CHAR(17) UNIQUE", "Identifica al ESP32 de fábrica; permite la vinculación sin escribir claves en el código"],
  ["dispositivo.codigo_vinculo", "CHAR(6) UNIQUE", "Código que el usuario escribe en el dashboard para adueñarse del equipo"],
  ["dispositivo.token_hash", "CHAR(64) UNIQUE", "Hash SHA-256 del token del ESP32; la base nunca guarda el token en claro"],
  ["dispositivo.pulsos_por_litro", "DECIMAL(8,3)", "Calibración por equipo del YF-S201 (por defecto 450)"],
  ["dispositivo.limite_diario_l", "DECIMAL(10,3)", "Meta de consumo diario; al superarla la válvula se cierra en modo automático"],
  ["dispositivo.valvula_modo", "VARCHAR(10)", "Orden del usuario: auto, abierta o cerrada; viaja al ESP32 en cada respuesta"],
  ["lectura_caudal.caudal_lmin", "DECIMAL(10,3)", "Caudal promedio del intervalo; alimenta la gráfica principal y el color del LED"],
  ["lectura_caudal.pulsos", "INT", "Pulsos del intervalo; con ellos se calculan los litros consumidos aunque el ESP32 se reinicie"],
  ["lectura_caudal.volumen_l", "DECIMAL(14,3)", "Volumen acumulado desde el arranque del nodo"],
  ["lectura_caudal.valvula_abierta", "BOOLEAN", "Historial del actuador: permite graficar cuándo estuvo cortada el agua"],
  ["lectura_caudal.led_estado / led_brillo", "VARCHAR(15) / SMALLINT", "Historial del LED para el gemelo digital del dashboard"],
  ["lectura_caudal.fecha_medicion", "TIMESTAMPTZ", "Hora real de la medición, calculada con ms_atras aunque el envío se haya demorado"],
  ["evento.tipo / atendido", "VARCHAR(20) / BOOLEAN", "Alertas de límite, flujo continuo y cambios de válvula, y si el usuario ya las revisó"],
], [3.2, 2.3, 5]);
P("La tabla lectura_caudal conserva además las columnas `nivel_agua` y `fuga` (admiten NULL y falso por defecto) para ampliar el nodo con un detector de agua en una versión futura; la versión actual no las usa.");
H2("4.4. Tipos de datos, llaves y restricciones de integridad");
B("**Claves primarias:** SERIAL para cliente y dispositivo; BIGSERIAL para lectura_caudal y evento, que son las tablas que más crecen.",
  "**Claves foráneas:** lectura_caudal y evento → dispositivo con ON DELETE CASCADE; dispositivo.id_cliente → cliente con ON DELETE SET NULL, y admite NULL mientras el equipo está pendiente de vinculación.",
  "**Unicidad:** email e identificador del cliente; mac, codigo_vinculo y token_hash del dispositivo.",
  "**Precisión:** DECIMAL para caudal y volumen, evitando los errores de redondeo de los tipos flotantes.",
  "**CHECK:** valores no negativos, límite y pulsos por litro mayores que cero, led_brillo entre 0 y 100 y listas cerradas para rol, estado, valvula_modo, led_estado y tipo de evento.");
CODE(`
CREATE TABLE dispositivo (
  id_dispositivo   SERIAL PRIMARY KEY,
  id_cliente       INT REFERENCES cliente(id_cliente) ON DELETE SET NULL,
  mac              CHAR(17) NOT NULL UNIQUE,
  codigo_vinculo   CHAR(6)  NOT NULL UNIQUE,
  estado           VARCHAR(10) NOT NULL DEFAULT 'pendiente'
                   CHECK (estado IN ('pendiente','vinculado')),
  token_hash       CHAR(64) UNIQUE,
  pulsos_por_litro DECIMAL(8,3) NOT NULL DEFAULT 450 CHECK (pulsos_por_litro > 0),
  limite_diario_l  DECIMAL(10,3) CHECK (limite_diario_l > 0),
  valvula_modo     VARCHAR(10) NOT NULL DEFAULT 'auto'
                   CHECK (valvula_modo IN ('auto','abierta','cerrada')),
  ultima_conexion  TIMESTAMPTZ);

CREATE TABLE lectura_caudal (
  id_lectura      BIGSERIAL PRIMARY KEY,
  id_dispositivo  INT NOT NULL REFERENCES dispositivo(id_dispositivo) ON DELETE CASCADE,
  caudal_lmin     DECIMAL(10,3) NOT NULL CHECK (caudal_lmin >= 0),
  volumen_l       DECIMAL(14,3) NOT NULL CHECK (volumen_l >= 0),
  pulsos          INT NOT NULL CHECK (pulsos >= 0),
  valvula_abierta BOOLEAN NOT NULL,
  led_estado      VARCHAR(15),
  led_brillo      SMALLINT CHECK (led_brillo BETWEEN 0 AND 100),
  fecha_medicion  TIMESTAMPTZ NOT NULL);
`);
H2("4.5. Optimización de inserción y consulta");
B("**Índices compuestos:** (id_dispositivo, fecha_medicion DESC) en lectura_caudal y (id_dispositivo, fecha DESC) en evento, que son exactamente el filtro y el orden de las consultas del dashboard; además un índice en dispositivo(id_cliente) para listar los equipos de cada usuario.",
  "**Inserción por lotes:** `registrar_lecturas` recibe hasta 20 lecturas en un solo llamado y las inserta con un único INSERT … SELECT sobre el JSON, en una sola transacción.",
  "**Menos filas:** una lectura cada 5 s con el promedio del intervalo, en lugar de una por segundo, reduce cinco veces el volumen de datos sin perder pulsos.",
  "**Retención automática:** en 1 de cada 100 llamadas la función borra las lecturas de más de 30 días de ese dispositivo, para no llenar los 500 MB del plan gratuito.",
  "**Agregación en el servidor:** para rangos largos, el parámetro `agrupar_s` promedia las lecturas por intervalos, de modo que la gráfica nunca recibe más de unos 800 puntos.",
  "**Consumo sin depender del acumulado:** los litros del día se calculan con la suma de pulsos dividida por pulsos_por_litro, porque el volumen acumulado vuelve a cero cuando el ESP32 se reinicia.");
H2("4.6. Seguridad de la base de datos");
P("Supabase publica automáticamente una API REST sobre las tablas, accesible con la clave pública (anon) que lleva el firmware. Por eso la protección se organiza en capas:");
B("**Row Level Security en todas las tablas:** el rol anon no tiene políticas sobre ninguna tabla, por lo que no puede leer ni modificar filas directamente.",
  "**Funciones como única puerta del ESP32:** anon solo puede ejecutar `anunciar_dispositivo` y `registrar_lecturas`. Son funciones SECURITY DEFINER que validan la MAC o el token y el rango de cada valor antes de tocar las tablas.",
  "**Acceso por rol en el servidor:** el back-end filtra cada consulta por el cliente del token JWT; para leer también acepta al superadministrador y para modificar exige ser el dueño.",
  "**Encriptación:** contraseñas con bcrypt (10 rondas de sal); tokens de dispositivo de 24 bytes aleatorios de los que solo se guarda el hash SHA-256; tráfico siempre por TLS (HTTPS y conexión a PostgreSQL cifrada).",
  "**Gestión segura de credenciales:** la cadena de conexión, el secreto JWT y el authtoken de ngrok están en el archivo `.env` del servidor, excluido del repositorio por `.gitignore`; el front-end no tiene ninguna credencial de la base.",
  "**Prevención de inyecciones:** el back-end usa TypeORM con consultas parametrizadas y las funciones de Supabase reciben los datos como parámetros tipados (text, jsonb), nunca concatenados en SQL.");
CODE(`
-- RLS en todas las tablas del esquema public, sin políticas para anon ni authenticated
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- La API pública (anon) no ve las tablas: solo ejecuta las dos funciones del ESP32
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION anunciar_dispositivo(text), registrar_lecturas(text, jsonb) TO anon;
`);
H2("4.7. Almacenamiento de los datos");
P("Las lecturas del nodo se almacenan en la tabla lectura_caudal del proyecto de Supabase a través de `registrar_lecturas`, que además actualiza ultima_conexion, registra los eventos de límite y flujo continuo y ejecuta NOTIFY para el tiempo real. Para trabajar sin Supabase, `docker compose` levanta PostgreSQL 16 con el mismo `BD.sql` y, con el perfil `esp32`, PostgREST detrás de nginx, que expone la misma ruta `/rest/v1/rpc/...` con los mismos permisos del rol anon.");
FIGURA(CAP("supabase_lecturas.png"), "Tabla lectura_caudal en el editor de Supabase: lecturas registradas cada 5 s con su caudal, volumen, pulsos y fechas de medición y recepción.", 6.0);

// ---------------------------------------------------------------- 5
H1("5. Diseño de Front End (Pregunta 4)");
H2("5.1. Arquitectura y tecnologías");
P("El front-end es una aplicación de una sola página (SPA) en **React 19 + TypeScript**, construida con **Vite** y con gráficas de **Recharts**. Se compila y se copia a `Back/public`, de modo que el mismo servidor Express la sirve en el mismo dominio que la API. El código se organiza por responsabilidad:");
TABLA("Organización del código del front-end (carpeta Front/src).", ["Carpeta", "Contenido"], [
  ["pages/", "Vistas completas: LoginPage, RegisterPage, DashboardPage, AdminPage, AdminUsuarioPage"],
  ["components/", "Piezas reutilizables: DispositivoDashboard, PanelesComponentes, VincularDispositivo, ProtectedRoute y charts/ (SerieTiempoChart, eje de tiempo y paleta)"],
  ["services/", "Acceso a la API: api.ts (fetch con el token), auth, dispositivos, lecturas, admin, tiempoReal (SSE) y manejo de errores"],
  ["context/", "AuthContext: sesión, usuario actual y rol"],
  ["types/ y utils/", "Tipos de las respuestas de la API, formato de litros y tiempos, exportación a CSV"],
], [2.2, 7]);
H2("5.2. Estructura de vistas, navegación y experiencia de usuario");
TABLA("Rutas del front-end.", ["Ruta", "Vista", "Acceso"], [
  ["/login", "Inicio de sesión", "Público"],
  ["/registro", "Creación de cuenta", "Público"],
  ["/dashboard", "Barra lateral con los dispositivos y paneles del dispositivo elegido", "Usuario autenticado"],
  ["/admin", "Lista de usuarios registrados, búsqueda, suspender o reactivar", "Superadministrador"],
  ["/admin/usuarios/:id", "Dashboards de un usuario en solo lectura", "Superadministrador"],
  ["*", "Redirige a /dashboard", "—"],
], [2.5, 5, 2.5]);
P("La navegación es directa: tras iniciar sesión el usuario llega a su dashboard, ve sus dispositivos con un punto verde o gris según estén en línea y con un clic abre los paneles de uno. Los formularios muestran los errores de la API en el mismo lugar donde ocurren, y las acciones importantes (cerrar la válvula, desvincular) piden confirmación.");
FIGURA2(CAP("login.png"), CAP("registro.png"), "Pantallas de inicio de sesión y de registro del dashboard web.", 3.0);
H2("5.3. Integración con la autenticación y control de acceso");
P("El token JWT que devuelve el login se guarda en `localStorage` y `api.ts` lo agrega como `Authorization: Bearer` en cada petición. Al recargar la página, `AuthContext` recupera el perfil con `GET /api/clientes/me`; si el token venció, lo elimina y redirige al login. Las rutas privadas están envueltas en `ProtectedRoute`, y las de administración en `ProtectedRoute soloAdmin`, que además exige el rol admin. El control real lo hace el servidor: aunque alguien modifique el front, la API rechaza con 401/403/404 lo que no le corresponde.");
H2("5.4. Diseño responsivo y manejo de estados");
P("La hoja de estilos define cortes en 900, 700 y 480 px: la barra lateral pasa arriba, los paneles se apilan en una columna y los botones crecen para el uso táctil. El estado se maneja con hooks de React: `AuthContext` para la sesión, estado local en cada vista para los datos cargados y un estado de conexión del tiempo real (conectado / reconectando). Las lecturas que llegan por SSE se agregan a la serie existente sin volver a pedir todo el rango.");
H2("5.5. Inserción y consulta de datos desde el front-end");
B("**Inserción / modificación:** registro de cuenta, vinculación de dispositivos, cambio de nombre, pulsos por litro y límite diario, orden de la válvula y confirmación de alertas (POST y PATCH a la API).",
  "**Consulta:** lista de dispositivos, lecturas por rango, resumen del rango, estado de la válvula, eventos y, para el superadmin, usuarios y sus dispositivos (GET).",
  "**Tiempo real:** `tiempoReal.ts` abre `GET /api/stream?dispositivo=:id` y reconecta solo a los 5 s si se corta.");
H2("5.6. Seguridad básica en el front-end");
B("El front-end **no se conecta a la base de datos** ni conoce ninguna credencial de Supabase: todo pasa por la API, que valida el JWT y filtra por dueño.",
  "La contraseña viaja solo por HTTPS y nunca se guarda en el navegador; el servidor solo guarda su hash bcrypt.",
  "El token vence a las 8 horas y se borra al cerrar sesión o ante un 401.",
  "React escapa por defecto todo el texto que se muestra, lo que evita la inyección de HTML (XSS) desde nombres de dispositivos o usuarios.",
  "Mejora prevista: restringir CORS al dominio propio (hoy el servidor acepta cualquier origen, aunque el front se sirve desde el mismo dominio) y limitar los intentos de inicio de sesión por IP.");

// ---------------------------------------------------------------- 6
H1("6. Back End (Pregunta 5)");
H2("6.1. Arquitectura del servidor y servicios API REST");
P("El back-end usa **Node.js + Express 5 + TypeORM** con una arquitectura en capas: rutas → controladores → servicios → repositorios. Las rutas definen los endpoints y los middlewares de acceso; los controladores leen la petición y arman la respuesta; los servicios contienen la lógica de negocio; los repositorios encapsulan las consultas. Junto a la API, `realtime.service.ts` mantiene la conexión LISTEN con PostgreSQL y reparte las lecturas nuevas por SSE. El sistema usa dos API REST con responsabilidades separadas:");
B("**API de Supabase (PostgREST), usada por el ESP32:** dos funciones expuestas como `POST /rest/v1/rpc/<función>`. El ESP32 envía la clave pública del proyecto y su token personal dentro del cuerpo.",
  "**API de Express, usada por el dashboard y la app móvil:** en `https://<dominio>.ngrok-free.dev/api`, autenticada con `Authorization: Bearer <JWT>`.");
H2("6.2. Endpoints implementados");
TABLA("Endpoints del sistema.", ["Método", "Ruta", "Acceso", "Descripción"], [
  ["POST", "/rest/v1/rpc/anunciar_dispositivo", "ESP32", "Registra la MAC; devuelve el código o el token"],
  ["POST", "/rest/v1/rpc/registrar_lecturas", "ESP32", "Telemetría: guarda lecturas; devuelve la orden de la válvula y el consumo de hoy"],
  ["POST", "/api/auth/registro · /api/auth/login", "Público", "Crea cuenta o inicia sesión; devuelve JWT"],
  ["GET", "/api/clientes/me", "Usuario", "Perfil del usuario autenticado"],
  ["POST", "/api/dispositivos/vincular", "Usuario", "Vincula un ESP32 con su código de 6 caracteres"],
  ["GET", "/api/dispositivos", "Usuario", "Lista sus dispositivos con el estado en línea"],
  ["PATCH", "/api/dispositivos/:id", "Dueño", "Nombre, pulsos por litro o límite diario"],
  ["POST", "/api/dispositivos/:id/valvula", "Dueño", "Modo de la válvula: auto, abierta o cerrada"],
  ["DELETE", "/api/dispositivos/:id", "Dueño", "Desvincula el dispositivo (vuelve a pendiente)"],
  ["GET", "/api/dispositivos/:id/ultima", "Dueño o admin", "Última lectura"],
  ["GET", "/api/dispositivos/:id/lecturas", "Dueño o admin", "Lecturas del rango (desde, hasta, agrupar_s)"],
  ["GET", "/api/dispositivos/:id/resumen", "Dueño o admin", "Promedio, máximo y litros del rango"],
  ["GET", "/api/dispositivos/:id/estado", "Dueño o admin", "Qué debe hacer la válvula y por qué; consumo de hoy"],
  ["GET", "/api/dispositivos/:id/eventos", "Dueño o admin", "Alertas registradas"],
  ["POST", "/api/dispositivos/:id/eventos/atender-fugas", "Dueño", "Marca como revisadas las alertas pendientes"],
  ["GET", "/api/stream?dispositivo=:id", "Dueño o admin", "Canal SSE con las lecturas en tiempo real"],
  ["GET", "/api/admin/usuarios", "Superadmin", "Usuarios registrados con sus dispositivos"],
  ["GET", "/api/admin/usuarios/:id/dispositivos", "Superadmin", "Dispositivos de un usuario, para ver sus dashboards"],
  ["PATCH", "/api/admin/usuarios/:id", "Superadmin", "Activar o suspender una cuenta"],
], [1.2, 4, 1.7, 4]);
H3("Recepción de telemetría (POST)");
P("El ESP32 arma cada 5 s una lectura que resume el intervalo (caudal promedio, pulsos sumados y el último estado de los actuadores). Como no tiene reloj de tiempo real, indica hace cuántos milisegundos se midió (`ms_atras`) y la función calcula la fecha exacta.");
CODE(`
POST https://<proyecto>.supabase.co/rest/v1/rpc/registrar_lecturas
apikey: <clave pública del proyecto>
Content-Type: application/json
Connection: keep-alive

{ "p_token": "9b1f...c07e",
  "p_lecturas": [ { "caudal_lmin": 6.42, "volumen_l": 12.875, "pulsos": 241,
                    "valvula_abierta": true, "led_estado": "amarillo",
                    "led_brillo": 62, "ms_atras": 0 } ] }

200 OK
{ "guardadas": 1, "valvula": "abrir", "limite_diario_l": 250, "consumo_hoy_l": 145.3 }
`);
H3("Consulta de datos (GET)");
CODE(`
GET /api/dispositivos/3/resumen?desde=2026-11-20T00:00:00Z&hasta=2026-11-20T23:59:59Z
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...

200 OK
{ "cantidad_lecturas": 8624, "caudal_promedio": 0.412, "caudal_maximo": 11.83,
  "litros_consumidos": 145.3, "minutos_valvula_cerrada": 34 }
`);
H2("6.3. Lógica de negocio, validación y seguridad en el servidor");
B("**Validación de peticiones:** el registro exige campos completos, email con formato válido y contraseña de al menos 6 caracteres; las funciones de Supabase validan el token y el rango de cada valor, y las restricciones CHECK son la última barrera.",
  "**Tokens:** JWT firmado con un secreto del servidor, con el id del cliente y su rol, que vence a las 8 horas. El middleware `authMiddleware` lo verifica en cada ruta privada y `soloAdmin` comprueba el rol en todas las rutas `/api/admin`.",
  "**Autorización por dueño:** cada consulta filtra por el cliente del token; el superadmin puede leer, pero las acciones que modifican siguen siendo solo del dueño.",
  "**Login sin filtrar información:** ante cualquier fallo responde el mismo mensaje «Credenciales inválidas», sin revelar si el email existe; una cuenta suspendida no puede iniciar sesión.",
  "**Variables de entorno:** conexión a la base, secreto JWT y SSL se leen de `.env` con dotenv; `.env.example` documenta las variables sin valores reales.",
  "**CORS:** habilitado con el middleware `cors` para que la app y el front en desarrollo puedan llamar a la API.");
H2("6.4. Manejo de errores y códigos de respuesta HTTP");
P("Los servicios lanzan una excepción `AppError` con el código HTTP y un mensaje claro; el middleware central `errorHandler` la convierte en `{ \"error\": \"mensaje\" }`. Los errores no previstos se registran en el servidor y se responden con 500 sin exponer detalles. En Supabase, las funciones usan RAISE EXCEPTION, que PostgREST devuelve como 400.");
TABLA("Códigos de respuesta.", ["Código", "Cuándo ocurre", "Reacción del cliente"], [
  ["200 / 201", "Operación correcta / recurso creado", "Se actualiza la vista"],
  ["400 Bad Request", "Datos inválidos o token del ESP32 rechazado", "El dashboard muestra el mensaje; el ESP32 descarta el token y vuelve a anunciarse"],
  ["401 Unauthorized", "JWT ausente, inválido o vencido", "El dashboard cierra la sesión y lleva al login"],
  ["403 Forbidden", "Usuario sin rol admin en /api/admin o cuenta suspendida", "Mensaje de acceso denegado"],
  ["404 Not Found", "Dispositivo inexistente o de otro usuario, código no anunciado; también si el superadmin intenta modificar un equipo ajeno", "Mensaje en pantalla"],
  ["409 Conflict", "Email o identificador ya registrado; dispositivo ya vinculado", "Mensaje en el formulario"],
  ["5xx", "Supabase o el servidor no responden", "El ESP32 conserva las lecturas en cola y reintenta"],
], [2, 4.5, 4]);
H2("6.5. Script del nodo en MicroPython");
P("El script del nodo forma parte del back-end del sistema porque es el productor de toda la telemetría. A continuación se resume cómo cumple la lectura, el envío, la adaptación al proyecto y la documentación.");
H3("Lectura del sensor");
P("La lectura del YF-S201 se hace por interrupción y con lectura atómica del contador (sección 2.6), lo que garantiza que no se pierdan pulsos aunque el programa esté enviando. El caudal se calcula con el Δt real medido con `time.ticks_ms()`, no con un valor fijo, de modo que si una vuelta del bucle se demora el cálculo sigue siendo correcto. Cada lectura de 5 s se arma con la suma de pulsos del intervalo:");
CODE(`
if time.ticks_diff(ahora, t_lectura) >= INTERVALO_LECTURA_S * 1000:   # cada 5 s
    dt = time.ticks_diff(ahora, t_lectura) / 1000
    t_lectura = ahora
    if token:
        cola.append((ahora, {
            "caudal_lmin": round(pulsos_intervalo / dt / FACTOR_K, 3),
            "volumen_l": round(total_pulsos / PULSOS_POR_LITRO, 3),
            "pulsos": pulsos_intervalo,
            "valvula_abierta": valvula_abierta,
            "led_estado": led_estado,
            "led_brillo": int(brillo * 100),
        }))
        if len(cola) > MAX_COLA:                 # 120 lecturas, ~10 minutos
            del cola[:len(cola) - MAX_COLA]      # se descartan las más viejas
    pulsos_intervalo = 0
`);
H3("Envío de datos con comunicación estable");
P("El envío usa `ClienteHTTP`, que mantiene abierto el socket TLS. Si la conexión reusada estaba cerrada por el servidor, la reabre y repite el pedido una sola vez; un timeout no se repite, porque el pedido pudo haberse procesado, y la lectura queda en la cola. Solo se borran de la cola las lecturas que Supabase confirmó con 200:");
CODE(`
supabase = ClienteHTTP(config.SUPABASE_URL + "/rest/v1/rpc", CABECERAS, timeout=10)

def rpc(funcion, cuerpo):
    try:
        return supabase.post_json("/" + funcion, cuerpo)   # reusa la conexión abierta
    finally:
        gc.collect()                                       # el TLS ocupa ~40 KB de RAM

# Bucle: cada 1 s se revisa la cola (extracto simplificado de enviar_cola)
lote = [l for (_, l) in cola[:MAX_LOTE]]
codigo, resp = rpc("registrar_lecturas", {"p_token": token, "p_lecturas": lote})
if codigo == 200:
    del cola[:len(lote)]                     # solo se borra lo confirmado
    orden_valvula = resp["valvula"]          # orden del dashboard
    limite = resp["limite_diario_l"]
`);
H3("Adaptación al proyecto");
P("Cada variable del script responde a una necesidad concreta: el caudal alimenta el LED y la gráfica principal, los pulsos permiten calcular el consumo diario exacto y el límite, `valvula_abierta` registra el historial del actuador y la respuesta de Supabase trae la orden del usuario. El script resuelve localmente lo crítico (cortar el agua al superar el límite), funciona sin Internet y se instala sin tocar el código gracias al portal Wi-Fi y a la vinculación por código.");
H3("Documentación del código");
P("Los archivos del firmware (`main.py`, `cliente_http.py`, `portal.py`) empiezan con un encabezado que explica qué hace el módulo y por qué, y cada bloque del bucle está comentado (medición, lectura, envío, LED). `ESP32/README.md` documenta la instalación con Thonny, la vinculación, el comportamiento ante cada falla, los mensajes de la consola y cómo probar el cliente HTTP en la PC.");

// ---------------------------------------------------------------- 7
H1("7. Dashboard (Pregunta 6)");
H2("7.1. Diseño estructural y distribución de métricas");
P("El dashboard muestra, para el dispositivo elegido, un panel por componente del nodo: el sensor de flujo y los dos actuadores (Figura 12). Aunque la electroválvula y el LED no son sensores, también generan datos (su estado en cada momento), por eso cada uno tiene su propio panel con el estado actual, su historial y, en el caso de la válvula, los controles. El LED se presenta como un gemelo digital, una réplica en pantalla del color y brillo que tiene el LED físico.");
FIGURA(CAP("dashboard_completo.png"), "Dashboard en funcionamiento (cuenta de prueba con el simulador del ESP32): al llegar al límite diario de 100 L la válvula se cerró sola y quedó registrado el evento LÍMITE.", 6.0);
TABLA("Paneles y métricas del dashboard.", ["Panel", "Indicador principal", "Gráfica", "Interacción"], [
  ["Sensor de flujo YF-S201", "Caudal actual (L/min) y consumo del día frente al límite", "Línea de caudal con área", "Definir el límite diario y los pulsos por litro"],
  ["Electroválvula", "ABIERTA / CERRADA y motivo (manual o límite)", "Gráfica escalonada abierta–cerrada", "Botones Abrir, Cerrar y Automático"],
  ["LED RGB", "Círculo con el color y brillo actuales", "Barras de brillo coloreadas por estado", "Solo visualización"],
  ["Resumen y eventos", "Litros del rango, caudal promedio y máximo, minutos con la válvula cerrada", "Lista de eventos", "Marcar alertas como revisadas"],
], [2.2, 3, 2.6, 2.6]);
P("Estas métricas responden a las preguntas del usuario: cuánto consumí hoy y cuánto me falta para el límite (consumo frente al límite), a qué hora consumo más (serie de caudal), si hubo cortes y por qué (historial de la válvula y eventos) y si hay agua corriendo sin parar (evento FLUJO_CONTINUO).");
H2("7.2. Visualización de datos históricos y en tiempo real");
P("Las gráficas de Recharts comparten el mismo eje de tiempo, para poder relacionar los paneles: por ejemplo, el cierre de la válvula coincide con la caída del caudal a cero y con el LED rojo «respirando». Cuando el dispositivo estuvo desconectado, las líneas se cortan en lugar de unir los extremos. Los rangos disponibles son 10 minutos, 1 hora, 24 horas y uno personalizado; en los rangos largos se usan datos promediados por el servidor.");
H2("7.3. Actualización dinámica de lecturas");
P("Al abrir un dispositivo, el navegador abre una conexión SSE con `GET /api/stream`. Cuando Supabase guarda una lectura, `registrar_lecturas` ejecuta NOTIFY; el servidor, que escucha con LISTEN, reenvía la lectura a las conexiones abiertas para ese dispositivo (las del dueño, en la web o en la app, y la del superadmin si lo está mirando) y los paneles se actualizan sin recargar. Con la conexión HTTPS persistente del ESP32, cada lectura sale apenas se arma, en lugar de esperar los 3 a 5 s del saludo TLS, y el dashboard se actualiza cada 5 s de forma regular. Si un lote trae varias lecturas (por ejemplo, después de un corte), llega un aviso por cada una y la gráfica dibuja todos los puntos.");
P("Un dispositivo se considera en línea si envió datos en los últimos 30 segundos, así un envío fallido no lo marca como desconectado; ese estado se recalcula cada segundo en pantalla.");
H2("7.4. Interactividad");
B("Cambiar el rango de tiempo o elegir fechas exactas, y exportar las lecturas a CSV.",
  "Definir el límite diario y abrir, cerrar o dejar en automático la electroválvula (la orden llega al ESP32 con la respuesta de su próximo envío, en unos 5 s como máximo).",
  "Vincular dispositivos con su código, renombrarlos, ajustar los pulsos por litro o desvincularlos.",
  "Superadmin: buscar usuarios, suspender o reactivar cuentas y abrir sus dashboards en solo lectura, con exportación a CSV, marcados con la etiqueta «Vista de administrador · solo lectura».");
FIGURA(CAP("superadmin.png"), "Panel de superadministrador con los usuarios registrados, su rol, dispositivos, último dato y acceso a sus dashboards.", 6.0);
H2("7.5. Manejo de errores de carga");
B("Los mensajes de error de la API se muestran tal como los envía el servidor; si no hay mensaje, se usa uno genérico.",
  "Si el dispositivo deja de enviar datos, su estado pasa a «Desconectado» y se indica hace cuánto llegó la última lectura.",
  "Si la conexión SSE se corta, se muestra «Reconectando tiempo real…» y se reintenta automáticamente.",
  "Un código de vinculación inválido o vencido muestra cómo reiniciar el anuncio del ESP32.",
  "Un 401 (sesión vencida) cierra la sesión; un 403 en el panel de administración muestra «Acceso denegado».");
H2("7.6. Aplicación móvil (Flutter)");
P("Además del dashboard web se desarrolló una aplicación Android en Flutter (`Movil/aquacontrol_app`). Usa la misma API REST y el mismo canal SSE a través de ngrok, con el mismo usuario y contraseña de la web: inicio de sesión y registro, lista de dispositivos con su estado, vinculación con el código de 6 caracteres y, para cada dispositivo, caudal en vivo con la gráfica de los últimos 10 minutos, consumo de hoy contra el límite, electroválvula con Abrir, Cerrar y Auto, LED como gemelo digital y eventos recientes. La app no incluye el panel de superadministrador, que queda en la web.");
FIGURA2(CAP("movil_lista.png"), CAP("movil_dispositivo.png"), "App móvil AquaControl (versión web de la app Flutter, en tamaño de celular): lista de dispositivos y pantalla del dispositivo en tiempo real.", 2.4);

// ---------------------------------------------------------------- 8
H1("8. Maquetado del Proyecto (Pregunta 7)");
H2("8.1. Diseño físico y estructural del prototipo");
P("La maqueta representa un punto de consumo domiciliario: un tramo de tubería de 1/2\" con el caudalímetro YF-S201 y la electroválvula en serie, montados sobre una base rígida. La parte electrónica se separa en dos zonas: una caja de baja tensión con el ESP32, el divisor de la señal del sensor, el módulo relé y el LED RGB visible desde el frente, y una caja aislada para la conexión de 220 VAC de la válvula, que solo recibe los cables de los contactos COM y NO del relé.");
FIGURA(CAP("prototipo.jpg"), "Prototipo del nodo AquaControl en etapa de armado y pruebas: ESP32, caudalímetro YF-S201 y electroválvula.", 3.4);
H2("8.2. Distribución e integración de los componentes");
TABLA("Ubicación de los componentes en la maqueta.", ["Componente", "Ubicación", "Criterio"], [
  ["YF-S201", "En línea con la tubería, antes de la válvula, con la flecha en el sentido del flujo", "Mide todo el caudal que entra al punto de consumo"],
  ["Electroválvula NC", "En línea, después del caudalímetro", "Al cerrarse corta el paso aguas abajo"],
  ["ESP32 y divisor", "Caja de baja tensión, sobre protoboard o placa perforada", "Lejos del agua y de los 220 VAC"],
  ["Módulo relé", "Caja de baja tensión, junto al paso de cables hacia la caja de 220 VAC", "Cables de potencia cortos y separados de la señal"],
  ["LED RGB", "Frente de la caja de baja tensión", "Visible para el usuario"],
  ["Fuente 5 V / 2 A", "Exterior de la caja, con cable USB", "Fácil de reemplazar"],
], [2.2, 4.3, 3.5]);
H2("8.3. Evidencia del ensamblaje, montaje y pruebas");
P("Las pruebas de funcionamiento se hicieron primero en el entorno simulado: en Wokwi (sección 2.5) y con el simulador de ESP32 del repositorio (`npm run simular`) contra el servidor y el dashboard. En la maqueta física se repiten las mismas verificaciones: que el caudal aparece en el dashboard, que la válvula se cierra al superar el límite y desde el botón Cerrar, y que el LED cambia de color con el caudal.");

// ---------------------------------------------------------------- 9
H1("9. Definición de las Políticas de Privacidad WEB (Pregunta 8)");
H2("9.1. Alcance y propósito");
P("Esta política se aplica al sitio web de AquaControl, a su API y a la aplicación móvil, y a los nodos ESP32 vinculados a una cuenta. Su propósito es informar qué datos se recopilan, para qué se usan, dónde se guardan, cuánto tiempo y qué derechos tiene el usuario sobre ellos. El responsable del tratamiento es el equipo del proyecto AquaControl (integrantes indicados en la portada), en el marco académico de la asignatura Internet de las Cosas.");
H2("9.2. Datos recopilados y finalidad");
TABLA("Datos tratados por AquaControl.", ["Categoría", "Datos", "Finalidad"], [
  ["Cuenta de usuario", "Nombre, identificador, email, contraseña (solo se guarda su hash bcrypt), rol, estado de la cuenta y fecha de registro", "Identificar al usuario, iniciar sesión y separar los datos de cada cuenta"],
  ["Dispositivo", "Dirección MAC del ESP32, código de vinculación, nombre, calibración, límite diario y modo de la válvula, última conexión", "Vincular el equipo a su dueño y aplicar su configuración"],
  ["Telemetría IoT", "Caudal, volumen, pulsos, estado de la válvula y del LED, con fecha y hora", "Mostrar el consumo, calcular el límite diario y generar alertas"],
  ["Eventos", "Alertas de límite y flujo continuo, cambios de válvula y si fueron revisados", "Informar al usuario y llevar un historial de acciones"],
  ["Datos técnicos", "Dirección IP y datos de conexión que registran ngrok y Supabase al atender cada petición", "Funcionamiento y seguridad de los servicios"],
], [2, 4.5, 3.5]);
P("Los datos de telemetría revelan hábitos del hogar (a qué horas hay consumo y, por lo tanto, actividad en la vivienda); por eso se tratan con el mismo cuidado que los datos personales. AquaControl **no vende ni cede** los datos a terceros, no los usa con fines publicitarios y no los combina con otras fuentes.");
H2("9.3. Almacenamiento, retención y medidas de protección");
B("**Dónde:** en una base de datos PostgreSQL alojada en Supabase. El servidor de la aplicación corre en una PC del equipo y se publica mediante ngrok; ambos servicios actúan como proveedores de infraestructura.",
  "**Retención:** las lecturas se borran automáticamente a los 30 días. La cuenta, sus dispositivos y eventos se conservan mientras la cuenta exista; al eliminar la cuenta se eliminan sus datos y los dispositivos quedan desvinculados.",
  "**Protección:** cifrado TLS en todas las comunicaciones; contraseñas con bcrypt y tokens de dispositivo guardados solo como hash SHA-256; Row Level Security en todas las tablas; acceso por roles (cada usuario solo ve sus dispositivos y el superadministrador solo puede leerlos, sin ver contraseñas ni modificar nada); credenciales del servidor fuera del código fuente.",
  "**Acceso del superadministrador:** existe para soporte y supervisión del sistema, en modo de solo lectura.");
H2("9.4. Derechos de los usuarios");
B("**Acceso:** el usuario ve en todo momento sus datos y lecturas en el dashboard y puede exportarlas a CSV.",
  "**Rectificación:** puede cambiar el nombre, la calibración y el límite de sus dispositivos desde el dashboard, y solicitar la corrección de los datos de su cuenta al contacto del responsable.",
  "**Eliminación:** puede desvincular sus dispositivos en cualquier momento y solicitar la eliminación de su cuenta y de todos sus datos, que se atenderá en un plazo máximo de 15 días hábiles.",
  "**Oposición y revocación:** puede dejar de usar el servicio desconectando el nodo; el ESP32 deja de enviar datos al ser desvinculado.",
  "En Bolivia, la Constitución Política del Estado reconoce el derecho a la intimidad y a la protección de los datos personales (arts. 21 y 130, acción de protección de privacidad); esta política se rige por esos principios.");
H2("9.5. Cookies, sesiones y almacenamiento local");
P("AquaControl no usa cookies propias de seguimiento ni publicidad. La sesión se mantiene con un token JWT guardado en el `localStorage` del navegador, que vence a las 8 horas y se borra al cerrar sesión. El servicio ngrok puede guardar en el navegador una marca técnica para no repetir su página de aviso; no se usan herramientas de analítica de terceros.");
H2("9.6. Cambios y contacto del responsable");
P("Cualquier cambio en esta política se publicará en el sitio con su fecha de actualización. Para ejercer los derechos descritos o hacer consultas sobre privacidad, el usuario puede comunicarse con el equipo responsable del proyecto (integrantes indicados en la portada).");

// ---------------------------------------------------------------- 10
H1("10. Conclusiones");
H2("10.1. Resultados obtenidos respecto a los objetivos");
B("Se midió el caudal y el volumen con el YF-S201 por interrupción y se controlaron la electroválvula y el LED RGB según el consumo, con la decisión del límite tomada en el propio nodo.",
  "Se diseñó una red sin puertos abiertos, con configuración Wi-Fi desde el celular, vinculación por código y tolerancia a cortes (cola de 10 minutos, watchdog y reconexión automática).",
  "La conexión HTTPS persistente del ESP32 eliminó el saludo TLS de cada envío, que causaba demoras de 5 a 10 s en el dashboard.",
  "La base de datos en Supabase garantiza integridad referencial y responde rápido a las consultas por rango gracias a los índices, la agregación y la retención de 30 días; la API pública queda cerrada con RLS.",
  "El dashboard web y la app móvil presentan el caudal y los actuadores en tiempo real, y el superadministrador puede consultar los usuarios y ver sus dashboards en solo lectura.",
  "El sistema se puede desplegar con ngrok o con Docker Compose, y el circuito se verificó en Wokwi.");
H2("10.2. Problemas técnicos encontrados y soluciones");
TABLA("Problemas encontrados y soluciones.", ["Problema", "Solución"], [
  ["ngrok gratuito: 20 000 peticiones/mes, insuficiente para un ESP32 enviando cada 5 s", "El ESP32 envía a Supabase; ngrok solo atiende navegadores y el tiempo real usa SSE (1 petición por pantalla)"],
  ["Cada envío abría una conexión HTTPS nueva: 3 a 5 s de bloqueo, ETIMEDOUT y demoras de 5 a 10 s en el dashboard", "Cliente HTTP/1.1 propio con keep-alive (`cliente_http.py`): el saludo TLS se hace una vez"],
  ["Copiar la clave API a cada ESP32 era propenso a errores", "Vinculación automática por MAC con código de 6 caracteres y token entregado una sola vez"],
  ["Escribir el Wi-Fi en el código obligaba a usar Thonny en cada cambio de red", "Portal de configuración en modo punto de acceso"],
  ["La conexión directa a Supabase es solo IPv6", "Session pooler (IPv4) en el puerto 5432"],
  ["La API pública de Supabase expone las tablas", "RLS en todas las tablas y acceso del ESP32 solo mediante funciones"],
  ["500 MB de base de datos en el plan gratuito", "Una lectura cada 5 s y borrado automático de las de más de 30 días"],
  ["La señal del YF-S201 es de 5 V y el ESP32 trabaja a 3,3 V", "Divisor resistivo de 10 kΩ y 20 kΩ"],
  ["El relé de 5 V no se apagaba con 3,3 V y la válvula quedaba abierta", "Relé activo en bajo: 0 V lo activa y el pin suelto lo apaga"],
  ["Wokwi no incluye sensor de flujo ni electroválvula", "Chips propios en C (Custom Chips API) que se comportan como el YF-S201 y la electroválvula NC"],
  ["La escucha LISTEN del servidor se cortaba sin aviso", "Aviso de control cada 30 s con reconexión automática y latido SSE cada 20 s"],
  ["Levantar el sistema en otra PC requería instalar Node y PostgreSQL", "Docker Compose con la BD, el servidor y una API tipo Supabase para el ESP32"],
], [5, 5]);
H2("10.3. Aprendizaje logrado");
P("El proyecto permitió integrar todas las capas de un sistema IoT: la electrónica (adaptación de niveles, aislamiento de 220 VAC, interrupciones y PWM), la programación de un microcontrolador con recursos limitados, el diseño de una base de datos en la nube con control de acceso por fila, la publicación de un servidor local en Internet y la definición de cómo se tratan los datos de los usuarios. Dejó también tres lecciones de diseño: los servicios gratuitos tienen límites que condicionan la arquitectura y hay que calcularlos antes de elegir; en IoT la red no es confiable, por lo que las decisiones críticas, como cortar el agua, deben tomarse en el propio dispositivo; y en un microcontrolador el costo de una conexión segura importa tanto como el de los datos, por lo que reusar la conexión fue la clave para el tiempo real.");

// ---------------------------------------------------------------- 11
H1("11. Anexos");
H2("11.1. Código fuente");
TABLA("Contenido del repositorio.", ["Carpeta / archivo", "Contenido"], [
  ["ESP32/", "Firmware MicroPython: main.py, cliente_http.py (HTTPS keep-alive), portal.py (Wi-Fi), prueba_cliente_http.py y README"],
  ["Back/", "Servidor Node.js (Express, TypeORM): API REST, SSE, simulador del ESP32 y archivos del dashboard"],
  ["Front/", "Dashboard web (React, Vite, TypeScript, Recharts)"],
  ["Movil/aquacontrol_app/", "App móvil Android (Flutter)"],
  ["BD.sql", "Script SQL: tablas, índices, funciones, RLS y permisos de la API pública"],
  ["docker-compose.yml, docker/, DOCKER.md", "Despliegue con contenedores: PostgreSQL, servidor y API para el ESP32"],
  ["Fase3/wokwi/", "Simulación en Wokwi: diagram.json, main.py, chips propios del YF-S201 y de la electroválvula y guía de uso"],
  ["Fase3/figuras/", "Figuras de este informe"],
], [3.2, 7]);
H2("11.2. Capturas del sistema en funcionamiento");
FIGURA(CAP("vinculacion.png"), "Vinculación del dispositivo con el código de 6 caracteres que anuncia el ESP32.", 6.0);
FIGURA(CAP("api_prueba.png"), "Prueba de la API REST: respuestas reales de /resumen y /estado con token (200) y rechazo sin token (401).", 5.5);

// ---------------------------------------------------------------- 12
H1("12. Referencias");
[
  "Espressif Systems. (2023). ESP32 Series Datasheet. https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf",
  "MicroPython. (2024). Quick reference for the ESP32. https://docs.micropython.org/en/latest/esp32/quickref.html",
  "Seeed Studio. (s.f.). G1/2 Water Flow Sensor (YF-S201). https://wiki.seeedstudio.com/G1_2_Water_Flow_sensor/",
  "Fielding, R., Nottingham, M. y Reschke, J. (2022). RFC 9112: HTTP/1.1. IETF. https://www.rfc-editor.org/rfc/rfc9112",
  "Supabase. (2025). Connecting to your database. https://supabase.com/docs/guides/database/connecting-to-postgres",
  "Supabase. (2025). Row Level Security. https://supabase.com/docs/guides/database/postgres/row-level-security",
  "Supabase. (2025). Pricing (límites del plan gratuito). https://supabase.com/pricing",
  "ngrok. (2025). Free plan limits. https://ngrok.com/docs/pricing-limits/free-plan-limits/",
  "PostgreSQL Global Development Group. (2025). Row Security Policies y NOTIFY. https://www.postgresql.org/docs/current/ddl-rowsecurity.html",
  "WHATWG. (2025). HTML Living Standard: Server-sent events. https://html.spec.whatwg.org/multipage/server-sent-events.html",
  "OpenJS Foundation. (2025). Express – Manejo de errores. https://expressjs.com/es/guide/error-handling.html",
  "Meta Platforms. (2025). React – Documentación. https://react.dev/",
  "Recharts. (2025). Recharts API. https://recharts.org/en-US/api",
  "Docker Inc. (2025). Docker Compose overview. https://docs.docker.com/compose/",
  "Jones, M., Bradley, J. y Sakimura, N. (2015). RFC 7519: JSON Web Token (JWT). IETF. https://www.rfc-editor.org/rfc/rfc7519",
  "OWASP Foundation. (2021). Password Storage Cheat Sheet. https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html",
  "Estado Plurinacional de Bolivia. (2009). Constitución Política del Estado, arts. 21 y 130.",
  "Wokwi. (2025). Wokwi Docs. https://docs.wokwi.com/",
  "Wokwi. (2025). Custom Chips API. https://docs.wokwi.com/chips-api/getting-started",
].forEach((r) => C.push(new Paragraph({ children: [new TextRun(r)], indent: { left: 567, hanging: 567 }, spacing: { after: 100 } })));

// ---------------------------------------------------------------- 13
H1b("13. Enlace al repositorio GitHub");
C.push(new Paragraph({ spacing: { before: 120, after: 120 }, children: [new ExternalHyperlink({ link: "https://github.com/AlanMC7650/IoTProyecto",
  children: [new TextRun({ text: "https://github.com/AlanMC7650/IoTProyecto", style: "Hyperlink" })] })] }));
P("Rama con la versión de esta evaluación: `feat/ultimo`.");

// Secciones: el contenido se corta en los marcadores APAISADA (páginas horizontales)
function secciones() {
  const pie = () => ({ default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "808080" })] })] }) });
  const vertical = { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1800, right: 1800 } } };
  const horizontal = { page: { size: { width: 12240, height: 15840, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } };
  const out = []; let actual = [...portada, ...indice]; let hor = false;
  for (const c of C) {
    if (c && c.__apaisada) { out.push({ properties: hor ? horizontal : vertical, footers: pie(), children: actual }); actual = []; hor = !hor; continue; }
    actual.push(c);
  }
  out.push({ properties: hor ? horizontal : vertical, footers: pie(), children: actual });
  return out;
}

// ================================================================ PORTADA
const logo = tamImagen(LOGO);
const lw = 480, lh = Math.round((lw * logo.h) / logo.w);
const centrado = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: t, bold: true, italics: o.it !== false, size: o.size || 28, color: o.color })] });
const portada = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new ImageRun({ type: logo.tipo, data: logo.b, transformation: { width: lw, height: lh }, altText: { title: "Logo", description: "Logo de la universidad", name: "logo" } })] }),
  centrado("INFORME", { size: 36 }),
  centrado("TERCERA EVALUACIÓN", { size: 32 }),
  centrado("ASIGNATURA:", { size: 24 }),
  centrado("INTERNET DE LAS COSAS", { size: 28 }),
  centrado("INTEGRANTES", { size: 24 }),
  centrado("ALAN ARIEL MALDONADO CARVAJAL", { size: 24 }),
  centrado("ELIAS MILAN LECOÑA CONDORI", { size: 24 }),
  centrado("JUAN JOSE CLAROS SUNTURA", { size: 24 }),
  centrado("DOCENTE:", { size: 24 }),
  centrado("ING. PAMELA VALENZUELA", { size: 24 }),
  centrado("CARRERA: INGENIERIA DE SISTEMAS", { size: 24, it: false }),
  centrado("FECHA DE ENTREGA: 28 / 11 / 2026", { size: 24, it: false }),
  centrado("LA PAZ – BOLIVIA", { size: 24, it: false }),
  centrado("2026", { size: 24, it: false }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 360 }, children: [new TextRun({ text: "AQUACONTROL: SISTEMA INTELIGENTE DE MEDICIÓN Y GESTIÓN DEL CONSUMO DE AGUA", bold: true, size: 30, color: AZUL })] }),
];
const indice = [
  new Paragraph({ pageBreakBefore: true, spacing: { after: 200 }, children: [new TextRun({ text: "Índice", bold: true, size: 32, color: AZUL })] }),
  new TableOfContents("Índice", { hyperlink: true, headingStyleRange: "1-2" }),
  new Paragraph({ pageBreakBefore: true, spacing: { after: 0 }, children: [] }),
];

const doc = new Document({
  creator: "Equipo AquaControl",
  title: "Informe AquaControl - Tercera Evaluación",
  styles: {
    default: { document: { run: { font: FUENTE, size: 20 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 30, bold: true, color: AZUL }, paragraph: { spacing: { before: 240, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 24, bold: true, color: AZUL }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 21, bold: true, color: "2E75B6" }, paragraph: { spacing: { before: 180, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: "vinetas", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] },
    { reference: "numeros", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] },
  ] },
  sections: secciones(),
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(SALIDA, buf); console.log("ok", SALIDA, "figuras:", nFig, "tablas:", nTab); });
