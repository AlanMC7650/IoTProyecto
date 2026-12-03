# ESP32 de AquaControl (MicroPython)

El ESP32 mide el caudal (YF-S201), maneja la electroválvula con un relé, el LED RGB y el buzzer, cada 5 s arma una lectura y la guarda **directo en Supabase** (`registrar_lecturas`), y en los segundos intermedios manda un **pulso** (`pulso_dispositivo`) con el estado instantáneo, que no guarda filas pero actualiza el dashboard en vivo y trae la orden de la válvula. No pasa por ngrok: el plan gratuito de ngrok permite 20 000 peticiones por mes y un ESP32 enviando cada 5 s haría ~518 000.

La conexión HTTPS con Supabase **queda abierta** (`cliente_http.py`, HTTP/1.1 con `Connection: keep-alive`). Antes se usaba `urequests`, que abre una conexión nueva en cada envío: DNS + TCP + saludo TLS le llevan 3 a 5 s al ESP32, y eso producía los cortes `ETIMEDOUT` y las demoras de 5 a 10 s en el dashboard. Ahora el saludo se hace una sola vez y cada envío tarda lo que tarda la ida y vuelta. Si la conexión se corta (Wi-Fi, servidor que la cierra por inactividad, `Connection: close`) se reabre sola en el próximo envío y las lecturas siguen en la cola hasta que Supabase las confirma.

No hay que escribir el Wi-Fi ni ninguna clave por dispositivo: el Wi-Fi se configura desde el celular y el dispositivo se vincula con un código de 6 caracteres.

## Cableado

Todo va en el **borde del 3V3** de la placa (ESP32 DevKit de 30 pines).

| Componente | Pin del componente | ESP32 |
|---|---|---|
| Módulo relé | VCC / GND / IN | 3V3 / GND / **D23** (se activa con 0 V; para apagarlo el ESP32 deja el pin suelto) |
| Electroválvula NC 220 VAC | bobina | contacto **COM–NO** del relé (fase) y neutro |
| YF-S201 | Rojo / Negro / Amarillo | 3V3 / GND / **D22**, directo, sin divisor. Si el caudal da 0 al soplar: rojo a VIN (5 V) y divisor 10 kΩ – 20 kΩ en el amarillo |
| LED RGB cátodo común | R / G / B / COM | **D21 / D19 / D18** (220 Ω cada uno) / GND |
| Buzzer | S / + / − (módulo) o + / − | **D4** / 3V3 / GND. Uno de 2 patas: **+ a D4** y la otra pata a **GND** (no a 3V3) |

- No se usan TX0/RX0 (son el USB de Thonny) ni D2, D5 y D15 (definen cómo arranca la placa).
- El regulador de 3,3 V de la placa da hasta ~600 mA: alcanza para el ESP32 con Wi-Fi (picos de 240 mA), el relé (~70 mA), el buzzer (~30 mA), el LED y el sensor.

La parte de 220 VAC va en una caja aislada. Al arrancar, el buzzer hace un bip corto: si no suena, revisar su conexión.

## Subirlo con Thonny (una sola vez por ESP32)

1. El ESP32 tiene que tener el firmware de MicroPython (Thonny: *Herramientas → Opciones → Intérprete → MicroPython (ESP32)*).
2. Copiá `config.example.py` como `config.py` y completá `SUPABASE_URL` y `SUPABASE_ANON_KEY` (Supabase → Project Settings → API Keys). Es el mismo archivo para todos los dispositivos.
3. Guardá en el ESP32 (*Archivo → Guardar como... → Dispositivo MicroPython*) los cuatro archivos: `config.py`, `portal.py`, `cliente_http.py` y `main.py`. Ya no hace falta `urequests`. (`prueba_cliente_http.py` es para la PC, no va en la placa.)
4. Reiniciá el ESP32 (botón EN).

## Configurar y vincular

1. **Wi-Fi:** la primera vez el ESP32 crea la red `AquaControl-XXXXXX` y el LED parpadea en azul. Conectate con el celular, abrí `http://192.168.4.1`, elegí tu red (2,4 GHz) y escribí la contraseña. El ESP32 se reinicia.
2. **Vincular:** con el LED azul parpadeando, entrá al dashboard → **Agregar dispositivo** y escribí el código (las 6 letras y números de `AquaControl-XXXXXX`; también aparece en la consola de Thonny) y un nombre.
3. En unos segundos el ESP32 recibe su token, lo guarda en `token.json` y empieza a enviar lecturas.

Para empezar de cero (otra red Wi-Fi u otro dueño): mantener el botón **BOOT** 5 segundos.

**Segunda red (respaldo):** en `config.py`, `WIFI_RESPALDO = [("MiHotspot", "clave")]`. Si la red del portal no está al alcance, el ESP32 se conecta a la de respaldo (por ejemplo, el hotspot del celular para la presentación) sin perder la vinculación. Para cambiar solo la red principal sin desvincular, borrar `wifi.json` de la placa desde Thonny (*Ver → Archivos*) y reiniciar: se abre el portal.

## Cómo funciona

| Situación | Qué hace el ESP32 |
|---|---|
| Límite diario alcanzado (modo automático) | Cierra la válvula. Lleva la cuenta también sin Internet. Se reabre al día siguiente o si el usuario sube el límite. |
| El usuario abre o cierra la válvula en el dashboard | La orden llega en la respuesta del próximo pulso (cada 0,5 s) y el relé se mueve en ese mismo momento. Apenas lo mueve manda un pulso extra, así el dashboard la ve cambiar enseguida. |
| Sale agua | El caudal se recalcula cada 250 ms (con los pulsos de los últimos 0,5 s). El LED, el buzzer y la válvula corren en **un hilo propio** (`_thread`), separado de los envíos a Supabase: reaccionan en menos de 1 s aunque la placa esté esperando una respuesta. |
| Caudal alto (≥ `CAUDAL_ALARMA`, 8 L/min) | Buzzer: un bip corto por segundo mientras dure. |
| Se pasa el límite diario | Buzzer: bip-bip rápido 10 s (en modo automático la válvula se cierra). Si sigue saliendo agua (modo manual), sigue sonando. |
| Se corta la conexión con Supabase | El próximo envío la reabre (3 a 5 s esa única vez). Si falla, reintenta cada 5 s; las lecturas quedan en la cola. Un envío que se quedó sin respuesta (timeout) no se repite al instante: la lectura sale en el siguiente intento. |
| Sin Wi-Fi | Sigue midiendo y controlando la válvula; guarda hasta 120 lecturas (~10 min) y las envía al volver, con su hora real. |
| Lo desvinculan desde el dashboard | Borra su token y vuelve a mostrar el código. |
| El programa se cuelga | El watchdog lo reinicia a los 30 s. La válvula NC queda cerrada mientras tanto. |

## Qué se ve en la consola

```
AquaControl 24:6F:28:3F:2A:1B · código de vinculación: 3F2A1B
Esperando vinculación. Código: 3F2A1B
Vinculado como Cocina - empiezo a enviar lecturas
Válvula ABIERTA
Caudal 6.42 L/min · hoy 145.3 L · cola 0
```

## Si algo falla

| Mensaje | Causa probable |
|---|---|
| Vuelve a abrir el portal después de 30 s | La contraseña del Wi-Fi está mal o la red es de 5 GHz. |
| `Sin conexión con Supabase` | El Wi-Fi no tiene Internet, o `SUPABASE_URL` está mal escrita. Una vez cada tanto es normal (el servidor cerró la conexión y se reabre); si aparece en cada envío, ver la sección de abajo. |
| `Sin hilo para el LED y el buzzer` | El firmware de MicroPython no tiene `_thread`: funciona igual, pero el LED y el buzzer reaccionan más lento. Actualizar MicroPython. |
| `ImportError: no module named 'cliente_http'` | Falta subir `cliente_http.py` a la placa. |
| `OSError: [Errno 12] ENOMEM` al conectar | No queda RAM junta para el saludo TLS (~40 KB). Reiniciar; si se repite, bajar `MAX_COLA`. |

## Probar el cliente HTTP en la PC

`prueba_cliente_http.py` corre el mismo `cliente_http.py` con CPython (`ssl` y `socket`) y comprueba: varios POST por la misma conexión, respuestas con `Content-Length` y `chunked`, reconexión cuando el socket se corta o el servidor lo cerró entre envíos, `Connection: close`, y que un timeout no se repite. Lee `SUPABASE_ANON_KEY` y `SUPABASE_URL` (o el id del proyecto de `DB_USER`) de `Back/.env`; no escribe lecturas (usa un token inválido y la MAC del simulador).

```bash
pip install cryptography
python ESP32/prueba_cliente_http.py                              # Supabase + servidor local
python ESP32/prueba_cliente_http.py --sin-supabase               # solo el servidor local
python ESP32/prueba_cliente_http.py --url https://httpbin.org    # otro servidor HTTPS real
```

## Qué falta probar en la placa (Thonny)

El banco de pruebas corre en CPython; en MicroPython cambian el TLS (mbedTLS) y los sockets. En la placa hay que mirar:

1. **Arranque:** que no aparezca `ImportError` y que el primer envío diga `Caudal ... · cola 0`.
2. **Reuso:** que los envíos siguientes salgan en menos de 1 s (la consola imprime cada 5 s sin pausas largas y el LED no se traba). Para verlo, agregar temporalmente `supabase.conexiones, supabase.envios` al `print("Caudal", ...)`: `conexiones` tiene que quedar en 1 mientras `envios` sube.
3. **Reconexión:** apagar el router 30 s y volver a prenderlo; tiene que aparecer `Sin Wi-Fi, reintentando`, después un `Sin conexión con Supabase` como mucho, y luego se vacía la cola. También dejarlo andar más de 10 minutos para ver si Supabase cierra la conexión por inactividad o por cantidad de pedidos (se nota porque `conexiones` sube de a uno, sin errores en el medio).
4. **RAM:** `import gc; gc.mem_free()` con la conexión abierta; tiene que quedar por encima de ~30 KB. Si la placa no tiene PSRAM y aparece `ENOMEM`, avisar.
5. **Firmware:** con MicroPython 1.23 o posterior usa el módulo `tls`; con versiones anteriores, `ssl.wrap_socket`. Las dos ramas pasan `server_hostname` (SNI), que Supabase necesita.
| `Anuncio rechazado: 401` | `SUPABASE_ANON_KEY` está mal copiada. |
| `Figura vinculado pero no tengo token` | Se borró `token.json` (por ejemplo, al regrabar el ESP32): desvincularlo en el dashboard y volver a vincularlo. |
| El caudal siempre da 0 | Revisar el cable amarillo y D22. Si el YF-S201 está en 3V3, probarlo en VIN (5 V) con el divisor. |
| El relé no se apaga al tocar "Cerrar" (queda con las dos luces prendidas) | Con `RELE_ACTIVO_EN_ALTO = False` (el valor por defecto) el ESP32 deja el pin suelto para apagarlo. Revisá que el `config.py` de la placa no diga `True`. |
| El LED del relé se enciende al **cerrar** y se apaga al **abrir** | Módulo que se activa con señal alta: `RELE_ACTIVO_EN_ALTO = True`. |
| El LED del relé hace bien, pero el agua pasa con la válvula **CERRADA** | La válvula está en COM–NC. Pasar el cable a **COM–NO** (o `VALVULA_INVERTIDA = True`). |
| El LED del relé cambia pero no se oye el *clic* | La bobina no recibe suficiente tensión: medir VCC del relé (relé de 5 V con 3,3 V puede no alcanzar) y pasarlo a VIN. |
| El buzzer suena todo el tiempo | `BUZZER_ACTIVO_EN_BAJO = True`. Si en vez de sonar hace un clic: `BUZZER_PASIVO = True`. |
