# AquaControl · Cambios para el examen final (07/12/2026)

Resumen de lo que se cambió para cumplir los puntos de evaluación y las
observaciones del docente.

| Punto evaluado / observación | Qué se hizo | Dónde |
|---|---|---|
| Datos en tiempo real (demora de 5 s, "Abrir" parecía cerrar) | Pulso de 1 s del ESP32 + WebSocket + estado "Abriendo…/Cerrando…" | BD, Back, ESP32, Front, Móvil |
| Dashboard más funcional, como Power BI, con etiquetas | Rediseño completo: KPIs, etiquetas de datos, barras por hora y por día, dona del límite | `Front/` |
| Aporte ingenieril: mejorar la interfaz del celular | Pantalla del dispositivo rediseñada y conectada por WebSocket | `Movil/aquacontrol_app/` |
| Protocolos de comunicación y seguridad | Tablas completas en el README | `README.md` |
| README de GitHub | README nuevo en la raíz del repositorio | `README.md` |
| Suministrar el ESP32 (energía propia) | Diseño con batería recargable solo para el ESP32 | Sección 5 de este documento |
| Respuesta de la válvula más rápida | Pulso cada 0,5 s y el relé se mueve apenas llega la orden | `ESP32/main.py` |
| Alarma sonora | Buzzer con caudal alto y al pasar el límite | Sección 6 |

---

## 1. Tiempo real

### Problema

- El ESP32 solo hablaba con el servidor cada 5 s, al guardar una lectura.
- La orden de la válvula le llegaba en la respuesta de ese envío: entre 5 y 10 s de demora.
- Mientras tanto el dashboard mostraba la última lectura (válvula todavía cerrada), así que al
  tocar **Abrir** parecía que la válvula se cerraba.

### Solución

1. **Pulso de 1 segundo** — nueva función `pulso_dispositivo` en la base de datos
   (`migraciones/001_pulso_dispositivo.sql`, también agregada a `BD.sql`).
   - En los segundos en que no guarda una lectura, el ESP32 manda su estado instantáneo
     (caudal, válvula, LED) por la **misma conexión TLS que ya tiene abierta**.
   - No inserta filas: la base crece igual que antes (una lectura cada 5 s).
   - Avisa al servidor con `pg_notify('estado_vivo')` y su respuesta trae la orden de la válvula.
   - Cuando el ESP32 mueve la válvula, manda un pulso extra al instante.
2. **WebSocket** (`/api/ws`) entre el Back y la web/app, como sugirió el docente.
   - El servidor envía `vivo` (cada ~1 s), `lectura` (cada 5 s) y `estado` (cuando alguien
     cambia la válvula o el límite).
   - Las órdenes de la válvula también viajan por el socket.
   - El token JWT va en el primer mensaje (no en la URL).
3. **Estado de transición**: al tocar un botón se muestra **ABRIENDO… / CERRANDO…** hasta que
   el ESP32 confirma. Ya no aparece el estado viejo.

### Resultado (medido con el simulador)

| | Antes | Ahora |
|---|---|---|
| Actualización del caudal en pantalla | cada 5 s | **cada ~1 s** |
| "Cerrar" hasta ver la válvula cerrada | 5–10 s | **2,0 s** |
| "Automático" hasta verla abierta | 5–10 s | **1,5 s** |

### Archivos

| Archivo | Cambio |
|---|---|
| `migraciones/001_pulso_dispositivo.sql`, `BD.sql` | Función `pulso_dispositivo` y permiso para el rol `anon` |
| `Back/scripts/migrar.ts` (`npm run migrar`) | Aplica las migraciones a la base del `.env` |
| `Back/src/services/websocket.service.ts` | **Nuevo**: servidor WebSocket (auth, suscripción, órdenes, ping/pong) |
| `Back/src/services/realtime.service.ts` | Escucha `nueva_lectura` y `estado_vivo` y reenvía a WebSocket y SSE |
| `Back/src/services/dispositivo.service.ts` | Publica el estado al cambiar válvula, límite o confirmar fuga |
| `Back/src/index.ts` | Levanta el WebSocket en el mismo puerto |
| `ESP32/main.py` | Pulso de 1 s, pulso extra al mover la válvula |
| `Back/scripts/simular-esp32.ts` | El simulador también manda pulsos |
| `Front/src/services/tiempoReal.ts` | Cliente WebSocket con reconexión y envío de órdenes |
| `Front/vite.config.ts` | Proxy del WebSocket en desarrollo |

> **Importante:** volver a subir `ESP32/main.py` a la placa. La función nueva ya está aplicada
> en Supabase; para otra base: `cd Back && npm run migrar`.

---

## 2. Dashboard estilo Power BI

- **Barra lateral** azul oscuro con acento naranja (como la imagen de referencia).
- **Fila de 5 KPIs**: caudal ahora, consumo de hoy (con ▲▼ % contra el promedio diario),
  últimos 7 días, máximo del rango y estado de la válvula.
- **Caudal en tiempo real**: se actualiza cada segundo, con etiquetas de **máximo**,
  **último valor** y **promedio**, y la línea de "caudal alto".
- **Consumo por hora** (últimas 24 h) y **consumo por día** (últimos 7 días): barras con el
  **valor escrito arriba de cada barra**; la hora/día actual en naranja.
- **Dona del límite diario**: % consumido, leyenda con consumido / disponible / límite.
- Electroválvula (control + historial), gemelo digital del LED, eventos y exportar CSV.
- Adaptable a tablet y celular.

Archivos: `Front/src/components/DispositivoDashboard.tsx`, `PanelesComponentes.tsx`,
`charts/GraficasBI.tsx` (nuevo), `Front/src/dashboard-bi.css` (nuevo).

---

## 3. App móvil (aporte ingenieril)

- Usa el **mismo WebSocket** que la web (`web_socket_channel`): caudal cada segundo y órdenes
  de la válvula por el socket.
- **Tarjeta principal** azul con el caudal en vivo y chips de estado (ESP32 en línea / WebSocket).
- **KPIs**: consumo de hoy con anillo de % del límite, y estado de la válvula.
- Válvula con **ABRIENDO… / CERRANDO…** hasta que el ESP32 confirma.
- Se quitó `fetch_client` (no compilaba con la versión actual de Flutter y solo servía para SSE).

Archivos: `lib/servicios/tiempo_real.dart`, `lib/pantallas/dispositivo.dart`, `lib/modelos.dart`,
`lib/tema.dart`, `lib/config.dart`, `pubspec.yaml`.

---

## 4. Protocolos y seguridad (resumen para explicar)

**Protocolos**

| Tramo | Protocolo |
|---|---|
| Sensores → ESP32 | Pulsos digitales por interrupción (YF-S201), GPIO/PWM (relé, LED y buzzer) |
| ESP32 ↔ router | Wi-Fi 802.11 b/g/n 2,4 GHz, WPA2; configuración por portal cautivo |
| ESP32 ↔ Supabase | HTTPS (HTTP/1.1 sobre TLS) con conexión keep-alive, JSON, RPC de PostgREST |
| Supabase → Back | Protocolo PostgreSQL sobre TLS, `LISTEN/NOTIFY` |
| Back ↔ web/app | WebSocket (RFC 6455) `wss://` por ngrok, JSON |
| Web/app → Back | HTTPS REST + JWT |

**Seguridad**

- Todo cifrado con TLS; Wi-Fi WPA2.
- Vinculación sin claves en el código: código de 6 caracteres, válido 10 min.
- Token del dispositivo aleatorio de 192 bits; en la base solo su hash SHA-256.
- Row Level Security en todas las tablas; el ESP32 solo puede ejecutar 3 funciones.
- Contraseñas con bcrypt, sesiones con JWT (8 h), roles usuario/superadmin.
- WebSocket: token en el primer mensaje, cierre si no se autentica en 10 s, límites de tamaño.
- Válvula normalmente cerrada: si falla la energía o el ESP32, el agua se corta (falla segura).

Detalle completo en [README.md](README.md).

---

## 5. Alimentación propia del ESP32

**Objetivo:** el ESP32 funciona con **su propia batería**, sin la PC.
La electroválvula sigue con su cable de 220 VAC aparte; solo pasa por los contactos del relé.

### Qué se alimenta con la batería (lado de 5 V)

La batería entra por VIN y el regulador de la placa da 3,3 V (pin 3V3) al relé, al YF-S201, al
buzzer y al LED, así que la batería cubre todo el lado de baja tensión:

| Componente | Consumo aprox. |
|---|---|
| ESP32 con Wi-Fi | 80–120 mA (picos de 240 mA) |
| Módulo relé (bobina activada) | ~70 mA |
| YF-S201 | ≤ 15 mA |
| LED RGB + buzzer | ~50 mA |
| **Total** | **≈ 0,25 A promedio, < 0,4 A en picos (≈ 1,3 W a 5 V)** |

### Opción A — Power bank (la más simple)

- 1 **power bank de 10 000 mAh** con salida USB 5 V / 2 A.
- 1 **cable micro-USB o USB-C** (según la placa) al puerto USB del ESP32.
- Autonomía ≈ 37 Wh × 0,85 / 1,3 W ≈ **24 h**.
- Ojo: algunos power bank se apagan solos si el consumo es bajo. Este circuito consume
  ~250 mA, normalmente alcanza; si se apaga, usar uno con "modo bajo consumo" o
  "carga continua".

### Opción B — Batería 18650 recargable dentro de la caja (más "ingenieril")

| Material | Cant. | Para qué |
|---|---|---|
| Batería **18650** 3,7 V ~2600–3000 mAh (de marca, con protección) | 2 | Energía (en paralelo) |
| Portapilas 2 × 18650 en paralelo | 1 | Sostener y conectar las baterías |
| Módulo **TP4056 con protección** (USB-C, el de 6 pines con DW01) | 1 | Cargar las baterías y protegerlas |
| Módulo elevador **MT3608** (o MT3608 2 A) | 1 | Subir 3,7 V → 5,1 V |
| Interruptor ON/OFF | 1 | Encender/apagar |
| Capacitor electrolítico **470–1000 µF / 16 V** | 1 | Absorber los picos del Wi-Fi y del relé |
| Cables, bornera, multímetro (para ajustar el MT3608) | — | Armado |

Conexión:

```
18650 ×2 (paralelo) ──► TP4056 (B+ / B−)
TP4056 OUT+ ──► interruptor ──► MT3608 IN+      TP4056 OUT− ──► MT3608 IN−
MT3608 OUT+ (ajustado a 5,1 V) ──► VIN del ESP32
Pin 3V3 del ESP32 ──► VCC del relé, rojo del YF-S201, + del buzzer
MT3608 OUT− ──► GND del ESP32 (tierra común con relé, buzzer y sensor)
Capacitor 1000 µF entre VIN y GND, cerca del ESP32
Cargar: cable USB al TP4056 (se puede usar mientras carga)
```

- **Ajustar el MT3608 con el multímetro a 5,1 V antes de conectar el ESP32** (gira el
  potenciómetro; viene de fábrica con otra tensión y puede quemar la placa).
- Autonomía ≈ (2 × 3000 mAh × 3,7 V × 0,85) / 1,3 W ≈ **14 h**.
- Con un panel solar de 6 V / 2 W en la entrada del TP4056 se puede agregar recarga solar.

### ¿Funciona?

Sí. El ESP32 se alimenta por VIN con 5 V y su regulador interno baja a 3,3 V; el relé, el
YF-S201, el buzzer y el LED toman de ese pin 3V3 (~600 mA disponibles, se usan ~0,4 A en picos). La batería no toca nunca los 220 V: la válvula
solo pasa por los contactos del relé, que está aislado con optoacoplador.

---

## 6. Cableado nuevo, buzzer y válvula

Todo se pasó al **borde del 3V3** de la placa (DevKit de 30 pines). Se quitó el sensor de agua
T1592 (fugas): el ESP32 solo usa el YF-S201.

| Componente | Antes | Ahora |
|---|---|---|
| Relé IN / VCC | D26 / VIN | **D23** / **3V3** |
| YF-S201 señal / rojo | D27 / VIN (con divisor) | **D22** / **3V3** (directo, sin divisor) |
| LED R / G / B | D25 / D33 / D32 | **D21 / D19 / D18** |
| Sensor de agua T1592 | D34 / D13 | **se quitó** |
| Buzzer (nuevo) | — | **D4** y GND (bip corto al arrancar) |

- **Buzzer:** un bip corto por segundo con caudal alto (`CAUDAL_ALARMA`, 8 L/min) y bip-bip rápido
  10 s al pasar el límite diario (sigue sonando si en modo manual sigue saliendo agua).
- **Válvula más rápida:** el ESP32 consulta cada **0,5 s** (antes 1 s) y mueve el relé en el mismo
  momento en que llega la orden (antes esperaba hasta la siguiente medición, hasta 1 s más).
- **LED y buzzer más rápidos:** antes iban en el mismo bucle que los envíos a Supabase y solo se
  actualizaban entre envío y envío (el LED tardaba ~4 s en llegar al brillo). Ahora corren en un
  hilo propio y el caudal se recalcula cada 250 ms: el LED se enciende en ~0,15 s y llega al brillo
  en ~0,6 s; el buzzer suena en ~0,6 s (medido con la placa simulada).
- **Válvula al revés:** si el LED del relé se enciende con *Abrir* pero el agua pasa con *Cerrar*,
  la válvula está en los bornes COM–NC: pasarla a **COM–NO** (así, si se corta la luz, el agua
  queda cortada). Si no se puede, `VALVULA_INVERTIDA = True` en `config.py`.

## 7. Cómo probar antes del examen

```bash
cd Back
npm run front        # compila la web con la URL de ngrok
npm run dev          # API + web + WebSocket en el puerto 3000
npm run tunnel       # (otra terminal) publicar por ngrok
npm run simular      # (opcional) ESP32 simulado
```

1. Abrir el dashboard por la URL de ngrok y verificar el chip **"⚡ WebSocket activo"**.
2. Tocar **Cerrar** → debe mostrar **CERRANDO…** y en ~2 s **CERRADA**.
3. En el celular: `cd Movil/aquacontrol_app && flutter build apk --release` e instalar el APK.
