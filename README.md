# AquaControl 💧

**Sistema IoT para medir y controlar el consumo de agua de una vivienda.**
Un ESP32 mide el caudal, avisa con alarma y abre o cierra una electroválvula; el
usuario lo controla en tiempo real desde un dashboard web y una app Android.

> Proyecto final de **Internet de las Cosas** · Ingeniería de Sistemas · La Paz, Bolivia, 2026
> Docente: Ing. Pamela Valenzuela
> Integrantes: Alan Ariel Maldonado Carvajal · Elias Milan Lecoña Condori · Juan Jose Claros Suntura

---

## Índice

1. [Qué hace](#1-qué-hace)
2. [Arquitectura](#2-arquitectura)
3. [Protocolos de comunicación](#3-protocolos-de-comunicación)
4. [Seguridad](#4-seguridad)
5. [Tiempo real (WebSocket + pulso de 0,5 s)](#5-tiempo-real-websocket--pulso-de-05-s)
6. [Aporte ingenieril](#6-aporte-ingenieril)
7. [Hardware y alimentación propia](#7-hardware-y-alimentación-propia)
8. [Estructura del repositorio](#8-estructura-del-repositorio)
9. [Cómo levantarlo](#9-cómo-levantarlo)

---

## 1. Qué hace

| Función | Cómo |
|---|---|
| Medir el consumo | Sensor de caudal **YF-S201** (efecto Hall, 450 pulsos/L) leído por interrupción. |
| Control remoto del agua | **Electroválvula NC** con módulo relé; se abre/cierra desde la web o la app en ~1 s. |
| Límite diario | Al llegar a los litros del día, la válvula se cierra sola (también sin Internet). |
| Consumo anormal | Alerta en el dashboard si el agua corre 30 min sin parar (grifo goteando, inodoro). |
| Indicador local | **LED RGB**: verde/amarillo/rojo según caudal, rojo pulsante al llegar al límite, azul si espera vinculación. |
| Alarma sonora | **Buzzer**: un bip por segundo con caudal alto y bip-bip rápido al pasar el límite diario. |
| Dashboard | KPIs, caudal segundo a segundo, consumo por hora y por día, % del límite, eventos, exportar CSV. |
| App móvil | Android (Flutter): mismo tiempo real y control de la válvula. |
| Multiusuario | Cuentas con roles (usuario / superadmin), varios dispositivos por cuenta. |

## 2. Arquitectura

```mermaid
flowchart LR
    subgraph Casa["Vivienda"]
        S1[YF-S201<br/>caudal] --> ESP
        ESP[ESP32<br/>MicroPython] --> R[Relé] --> V[Electroválvula NC]
        ESP --> LED[LED RGB]
        ESP --> BZ[Buzzer]
    end

    ESP -- "HTTPS (TLS) keep-alive<br/>lectura c/5 s + pulso c/0,5 s<br/>← orden de la válvula" --> SB[(Supabase<br/>PostgreSQL + PostgREST)]
    SB -- "LISTEN / NOTIFY<br/>(TLS)" --> BK[Back<br/>Node.js + Express]
    BK -- "WebSocket wss://<br/>vivo · lectura · estado · órdenes" --> WEB[Dashboard web<br/>React]
    BK -- "WebSocket wss://" --> APP[App Android<br/>Flutter]
    WEB -- "HTTPS REST + JWT" --> BK
    APP -- "HTTPS REST + JWT" --> BK
    NG{{ngrok<br/>túnel HTTPS}} -.- BK
```

- **ESP32 → Supabase directo.** El dispositivo no depende de que el Back esté encendido: guarda sus lecturas y recibe la orden de la válvula en la respuesta.
- **Back** (Express + TypeORM): API REST para la web y la app, autenticación, y puente de tiempo real (escucha la base y reenvía por WebSocket).
- **Front** (React + Vite + Recharts): se compila y lo sirve el mismo Back.
- **ngrok** publica el Back en Internet con HTTPS (dominio fijo del equipo).

## 3. Protocolos de comunicación

| Tramo | Protocolo | Por qué |
|---|---|---|
| Sensor de caudal → ESP32 | Señal digital de pulsos (interrupción por flanco, GPIO 22) | Cada pulso es un volumen fijo: se cuentan sin perder ninguno aunque el programa esté enviando. |
| ESP32 → relé / LED / buzzer | GPIO digital (relé GPIO 23, buzzer GPIO 4) / PWM 1 kHz (LED GPIO 21/19/18) | PWM da el brillo gradual del LED. |
| ESP32 ↔ red local | **Wi-Fi IEEE 802.11 b/g/n (2,4 GHz), WPA2-PSK** | Lo que ya hay en cualquier casa. Configuración por **portal cautivo** (AP propio + página web) sin tocar el código. |
| ESP32 ↔ Supabase | **HTTPS = HTTP/1.1 sobre TLS 1.2+ / TCP**, cuerpo **JSON**, llamadas **RPC** de PostgREST | El socket TLS queda **abierto (keep-alive)**: el saludo TLS (3-5 s en el ESP32) se hace una vez y cada envío tarda ~0,1-0,5 s. |
| Supabase → Back | **Protocolo de PostgreSQL** sobre TLS, `LISTEN/NOTIFY` | La base avisa al instante cada lectura/pulso; no hay que consultar periódicamente. |
| Back ↔ Web / App | **WebSocket (RFC 6455)**, `wss://` a través de ngrok, mensajes JSON | Bidireccional y persistente: el servidor empuja datos cada segundo y por el mismo socket viajan las órdenes de la válvula. Ping/pong cada 25 s. |
| Web / App → Back | **HTTPS REST** + JSON + `Authorization: Bearer <JWT>` | Login, listas, rangos históricos, exportar CSV, configuración. |

**¿Por qué no MQTT?** Con MQTT haría falta un broker más (otro servicio que mantener y asegurar). Supabase ya ofrece HTTPS con autenticación y el socket keep-alive da una latencia similar (~1 s) sin agregar infraestructura. El tiempo real hacia los usuarios se resolvió con WebSocket, que es lo nativo para navegadores y apps.

## 4. Seguridad

| Capa | Medida |
|---|---|
| Transporte | Todo cifrado con **TLS**: ESP32→Supabase (HTTPS), Back→Postgres (SSL), usuarios→Back (HTTPS/WSS por ngrok). Wi-Fi con **WPA2**. |
| Identidad del dispositivo | Sin claves en el código. El ESP32 se **anuncia con su MAC**, muestra un **código de 6 caracteres** y el dueño lo escribe en el dashboard (válido 10 min). Recién ahí el ESP32 recibe un **token aleatorio de 192 bits**, que se entrega una sola vez. |
| Tokens del dispositivo | En la base solo se guarda su **hash SHA-256**. Desvincular el dispositivo invalida el token. |
| Base de datos | **Row Level Security** en todas las tablas y sin permisos para el rol público. El ESP32 (rol `anon`) solo puede ejecutar 3 funciones `SECURITY DEFINER`: `anunciar_dispositivo`, `registrar_lecturas`, `pulso_dispositivo`. Las restricciones `CHECK` rechazan valores fuera de rango. |
| Usuarios | Contraseñas con **bcrypt**; sesión con **JWT** (HS256, vence en 8 h). El rol y si la cuenta está activa se revisan en la base en cada petición (una cuenta suspendida deja de funcionar al instante). |
| Autorización | Cada consulta filtra por el dueño. El **superadmin** puede ver los dashboards de todos, pero no mover válvulas ni cambiar configuraciones. |
| WebSocket | El JWT va en el **primer mensaje**, no en la URL (no queda en logs de proxies). Sin autenticación en 10 s se cierra. Mensajes de máx. 4 KB, máx. 20 suscripciones, y cada suscripción/orden se valida igual que en la API REST. |
| Secretos | `.env` y `ESP32/config.py` fuera del repositorio (`.gitignore`); se publican plantillas `*.example`. |
| Seguridad física/funcional | Electroválvula **normalmente cerrada**: si se corta la luz o falla el ESP32, el agua se corta (falla segura). El límite diario se resuelve **en el ESP32**, aunque no haya Internet. Watchdog de 30 s reinicia el ESP32 si se cuelga. |

## 5. Tiempo real (WebSocket + pulso de 0,5 s)

**Problema observado:** el dashboard tardaba ~5 s en mostrar datos y al tocar *Abrir* la válvula parecía cerrarse.
**Causa:** el ESP32 solo hablaba con el servidor cada 5 s (al guardar una lectura), así que la orden tardaba 5-10 s en llegarle; mientras tanto el dashboard mostraba el estado de la última lectura (todavía cerrada).

**Solución:**

1. **Pulso cada 0,5 s** (`pulso_dispositivo`): cuando no tiene una lectura que guardar, el ESP32 manda su estado instantáneo por la **misma conexión TLS abierta**. No inserta filas (la base sigue creciendo igual), pero avisa a los dashboards y su respuesta trae la orden de la válvula. El ESP32 mueve la válvula **en el momento en que recibe la orden** y manda un pulso extra al instante.
2. **WebSocket** entre el Back y la web/app: el servidor empuja `vivo` (cada ~1 s), `lectura` (cada 5 s) y `estado` (cuando alguien cambia la válvula o el límite). Las órdenes de la válvula también viajan por el socket.
3. **Estado de transición**: al tocar un botón la web y la app muestran **ABRIENDO… / CERRANDO…** hasta que el ESP32 confirma; ya no aparece el estado viejo.

| Medición (simulador → Supabase → Back → navegador) | Antes | Ahora |
|---|---|---|
| Actualización del caudal en pantalla | cada 5 s | **cada ~1 s** |
| Orden *Cerrar* hasta ver la válvula cerrada | 5-10 s | **~2 s** (pulso de 1 s) |
| Orden *Automático/Abrir* hasta verla abierta | 5-10 s | **~1,5 s** (pulso de 1 s) |

Con el pulso de 0,5 s y la válvula moviéndose apenas llega la orden, el tiempo esperado baja a **~1 s** (la orden llega en ≤ 0,5 s + la ida y vuelta a Supabase).

## 6. Aporte ingenieril

- **App móvil Android (Flutter)** — `Movil/aquacontrol_app`: inicio de sesión, lista de dispositivos, vinculación por código, caudal en vivo, anillo de % del límite diario, control de la válvula con estado de transición, gemelo digital del LED y eventos. Usa el mismo WebSocket que la web.
- **Dashboard estilo Power BI**: fila de KPIs (caudal ahora, consumo de hoy con variación vs. el promedio, últimos 7 días, máximo, válvula), gráfica de caudal con **etiquetas de máximo, último valor y promedio**, **barras de consumo por hora y por día con el valor arriba de cada barra**, dona de % del límite, gemelo digital del LED, historial de la válvula, eventos y exportación CSV.
- **Vinculación sin claves** (código de 6 caracteres) y **portal Wi-Fi** propio: se instala sin reprogramar.
- **Funcionamiento offline**: cola de hasta 10 min de lecturas; el límite se aplica localmente.
- **Simulador del ESP32** (`npm run simular`) para probar todo sin hardware.

## 7. Hardware y alimentación propia

| Componente | Tensión | Consumo aprox. |
|---|---|---|
| ESP32 DevKit (Wi-Fi activo) | 5 V (VIN) → 3,3 V regulador interno | 80-120 mA, picos de 240 mA |
| Módulo relé (optoacoplado) | 3,3 V (pin 3V3) | ~70 mA con la bobina activada |
| YF-S201 | 3,3 V (pin 3V3) | ≤ 15 mA |
| LED RGB + buzzer | 3,3 V | ~50 mA |
| **Total** | **5 V en VIN** | **≈ 0,25 A (picos < 0,4 A) ≈ 1,3 W** |
| Electroválvula NC | 220 VAC (solo pasa por los contactos del relé) | — |

**Alimentación propia del ESP32 (sin la PC):** el ESP32 funciona con su **propia batería recargable**. La electroválvula sigue con su cable de 220 VAC aparte; solo pasa por los contactos del relé (aislado con optoacoplador), así que la batería nunca toca los 220 V. El relé, el YF-S201, el buzzer y el LED toman 3,3 V del regulador de la placa (pin 3V3), así que la batería solo se conecta a VIN.

| Material | Cant. |
|---|---|
| Batería 18650 3,7 V 2600–3000 mAh (con protección) + portapilas 2× en paralelo | 2 |
| Módulo cargador **TP4056 con protección** (USB-C) | 1 |
| Elevador **MT3608** ajustado a **5,1 V** | 1 |
| Interruptor ON/OFF y capacitor 1000 µF / 16 V | 1 c/u |

```
18650 ×2 (paralelo) ─► TP4056 ─► interruptor ─► MT3608 (5,1 V) ─► VIN del ESP32 (+1000 µF a GND)
Pin 3V3 del ESP32 ─► VCC del relé, rojo del YF-S201, + del buzzer
Tierra común: MT3608 OUT− = GND del ESP32, del relé, del buzzer y del sensor
Electroválvula NC: cable de 220 VAC propio ─► contactos COM/NO del relé
```

Autonomía ≈ (2 × 3000 mAh × 3,7 V × 0,85) / 1,3 W ≈ **14 h**; se recarga por USB en el TP4056 sin apagarlo.
Alternativa más simple: un **power bank de 10 000 mAh** al puerto USB del ESP32 (≈ 24 h).
Ajustar el MT3608 a 5,1 V con el multímetro **antes** de conectar el ESP32. Detalle en [CAMBIOS_EXAMEN_FINAL.md](CAMBIOS_EXAMEN_FINAL.md#5-alimentación-propia-del-esp32).

## 8. Estructura del repositorio

```
BD.sql                 Esquema completo (tablas, funciones RPC, RLS)
migraciones/           Cambios incrementales de la BD (npm run migrar)
Back/                  API Express + WebSocket + simulador del ESP32
  src/services/realtime.service.ts   LISTEN/NOTIFY → suscriptores
  src/services/websocket.service.ts  Servidor WebSocket /api/ws
  scripts/simular-esp32.ts           ESP32 simulado
Front/                 Dashboard React (Vite)
Movil/aquacontrol_app/ App Android (Flutter)
ESP32/                 Firmware MicroPython (main.py, cliente_http.py, portal.py)
Fase2/, Fase3/         Informes, figuras y simulación Wokwi
docker-compose.yml     Todo el sistema en contenedores (ver DOCKER.md)
```

## 9. Cómo levantarlo

Requisitos: Node 20+, una base Supabase (o Docker), Flutter para la app.

```bash
# 1. Base de datos: correr BD.sql en el editor SQL de Supabase (una vez)
#    y, si la base ya existía, aplicar las migraciones nuevas:
cd Back && cp .env.example .env     # completar DB_*, JWT_SECRET, SUPABASE_ANON_KEY
npm install
npm run migrar

# 2. Compilar la web y levantar el servidor (API + web + WebSocket en :3000)
npm run front
npm run dev

# 3. Publicarlo en Internet (otra terminal)
npm run tunnel

# 4. Probar sin hardware
npm run simular                 # se anuncia, mostrar el código y vincularlo en el dashboard
```

App móvil:

```bash
cd Movil/aquacontrol_app
flutter run                       # usa el dominio de ngrok del equipo
flutter build apk --release       # APK para instalar en el celular
```

Firmware: crear `ESP32/config.py` con `SUPABASE_URL` y `SUPABASE_ANON_KEY` (clave pública de Supabase) y subir `main.py`, `cliente_http.py`, `portal.py` y `config.py` al ESP32 (Thonny). Detalles en [ESP32/README.md](ESP32/README.md).
