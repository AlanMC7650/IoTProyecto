# AquaControl - ESP32 con MicroPython.
#
# Sensor:     YF-S201 (caudal, GPIO 22).
# Actuadores: relé de la electroválvula NC (GPIO 23), LED RGB (GPIO 21/19/18) y
#             buzzer (GPIO 4): suena con caudal alto o al pasar el límite diario.
#
# No hay que escribir ninguna clave por dispositivo:
#   1. Sin Wi-Fi guardado crea la red AquaControl-XXXXXX (portal.py).
#   2. Se anuncia en Supabase con su MAC y muestra su código (LED azul parpadeando).
#   3. El usuario escribe ese código en el dashboard; el ESP32 recibe su token y
#      lo guarda en token.json.
#   4. Cada 5 s arma una lectura y la guarda en Supabase (registrar_lecturas);
#      si no hay conexión queda en una cola y se envía al volver.
#   5. Cada 0,5 s, si no hay lectura que guardar, manda un "pulso" (pulso_dispositivo) con el
#      estado instantáneo: no guarda filas, solo actualiza el dashboard en vivo.
#      Todo va por UNA conexión TLS que queda abierta (socket keep-alive,
#      cliente_http.py), así cada envío tarda ~0,1-0,5 s.
#      Cada respuesta trae la orden de la válvula: una orden del dashboard
#      llega al ESP32 en menos de 1 s y la válvula se mueve en ese momento.
# El límite diario se resuelve acá mismo, aunque no haya Internet.
# Wi-Fi: usa la red del portal y, si no está al alcance, las de respaldo de
# config.py (WIFI_RESPALDO), por ejemplo el hotspot del celular.
# Mantener presionado el botón BOOT 5 s borra el Wi-Fi y la vinculación.

from machine import Pin, PWM, WDT
import machine
import network
import time
import math
import gc

try:
    import ujson as json
except ImportError:
    import json

import config
import portal
from cliente_http import ClienteHTTP

# --- Pines -------------------------------------------------------------------
# Todo va en el borde del 3V3 de la placa (ESP32 DevKit de 30 pines).
# Se evitan GPIO 1/3 (USB de Thonny) y 2/5/15 (definen cómo arranca la placa).
PIN_RELE = 23                # D23
PIN_FLUJO = 22               # D22
PIN_R, PIN_G, PIN_B = 21, 19, 18   # D21 / D19 / D18
PIN_BUZZER = 4               # D4
PIN_BOOT = 0

# --- Parámetros -----------------------------------------------------------------
FACTOR_K = 7.5               # YF-S201: f (Hz) = 7.5 * Q (L/min)
PULSOS_POR_LITRO = 450       # se reemplaza por el valor del dashboard al conectar
CAUDAL_MEDIO = 4.0           # L/min: verde -> amarillo
CAUDAL_ALTO = 8.0            # L/min: rojo
# La conexión HTTPS con Supabase queda abierta (keep-alive) y cada envío tarda
# lo que la ida y vuelta (~0,1-0,5 s), no los 3-5 s de abrir una conexión nueva.
# Por eso la cola se revisa cada segundo: cada lectura sale apenas se arma.
# INTERVALO_LECTURA_S sigue en 5 porque el Back y el Front cuentan con eso
# (SEGUNDOS_POR_LECTURA).
INTERVALO_LECTURA_S = 5      # cada cuánto se arma una lectura y se agrega a la cola
# Cada medio segundo se manda algo: la cola, o si no hay nada, un pulso. Cada
# respuesta trae la orden de la válvula, así una orden del dashboard tarda como
# mucho 0,5 s + la ida y vuelta en llegar, y la válvula se mueve apenas llega.
INTERVALO_ENVIO_MS = 500
MEDICION_MS = 250            # cada cuánto se recalcula el caudal (LED, buzzer, válvula)
VENTANA_MS = 500             # el caudal es el de los últimos 0,5 s
SUAVIZADO_LED_MS = 120       # constante de tiempo del encendido gradual del LED
PASO_LOCAL_MS = 20           # cada cuánto se actualizan el LED y el buzzer
ESPERA_TRAS_ERROR_S = 5      # después de un error de red, para no bloquear en cada vuelta
INTERVALO_ANUNCIO_S = 5      # sin vincular: cada cuánto pregunta si ya lo vincularon
MAX_COLA = 120               # ~10 minutos sin conexión
MAX_LOTE = 20
ESPERA_WIFI_SIN_VINCULAR_S = 30   # sin vincular y sin conectar: vuelve al portal
# La mayoría de los módulos relé de 5 V (como el del proyecto) se activan con 0 V
# en IN. Poner RELE_ACTIVO_EN_ALTO = True en config.py solo si el módulo se
# activa con señal alta (3,3 V).
RELE_ACTIVO_EN_ALTO = getattr(config, "RELE_ACTIVO_EN_ALTO", False)
# La electroválvula va en los bornes COM y NO del relé: relé activado = abierta.
# Si está en COM y NC (o es una válvula normalmente abierta) funciona al revés:
# lo correcto es pasar el cable a NO; si no se puede, VALVULA_INVERTIDA = True.
VALVULA_INVERTIDA = getattr(config, "VALVULA_INVERTIDA", False)

# Buzzer: suena con caudal alto y cuando se pasa el límite diario.
BUZZER = getattr(config, "BUZZER", True)
# Pasivo (sin "+" marcado ni circuito, necesita un tono) o activo (suena solo).
BUZZER_PASIVO = getattr(config, "BUZZER_PASIVO", False)
# Algunos módulos de 3 pines se activan con 0 V: si suena todo el tiempo, True.
BUZZER_ACTIVO_EN_BAJO = getattr(config, "BUZZER_ACTIVO_EN_BAJO", False)
CAUDAL_ALARMA = getattr(config, "CAUDAL_ALARMA", CAUDAL_ALTO)   # L/min
ALARMA_LIMITE_S = 10         # cuánto suena al pasar el límite (si sigue saliendo agua, sigue)

CABECERAS = {"apikey": config.SUPABASE_ANON_KEY, "Content-Type": "application/json"}
# El socket TLS queda abierto entre envíos y se reabre solo si el servidor lo cierra
supabase = ClienteHTTP(config.SUPABASE_URL.rstrip("/") + "/rest/v1/rpc", CABECERAS, timeout=10)
ARCHIVO_TOKEN = "token.json"

sta = network.WLAN(network.STA_IF)
sta.active(True)
MAC = ":".join("{:02X}".format(b) for b in sta.config("mac"))
CODIGO = MAC.replace(":", "")[-6:]

# --- LED RGB -------------------------------------------------------------------
led_r = PWM(Pin(PIN_R), freq=1000, duty_u16=0)
led_g = PWM(Pin(PIN_G), freq=1000, duty_u16=0)
led_b = PWM(Pin(PIN_B), freq=1000, duty_u16=0)


def pintar(r, g, b, brillo):
    led_r.duty_u16(int(65535 * r * brillo))
    led_g.duty_u16(int(65535 * g * brillo))
    led_b.duty_u16(int(65535 * b * brillo))


def parpadeo_azul():
    pintar(0, 0, 1, 1.0 if (time.ticks_ms() // 500) % 2 else 0.05)


# --- Archivos ------------------------------------------------------------------
def leer_json(nombre):
    try:
        with open(nombre) as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def guardar_json(nombre, datos):
    with open(nombre, "w") as f:
        json.dump(datos, f)


def borrar(nombre):
    try:
        import os
        os.remove(nombre)
    except OSError:
        pass


# --- Wi-Fi ---------------------------------------------------------------------
# Redes conocidas, en orden de preferencia: la elegida en el portal (wifi.json) y
# las de respaldo de config.py (WIFI_RESPALDO), por ejemplo el hotspot del celular.
redes_wifi = []
wifi = portal.leer_wifi()
if wifi:
    redes_wifi.append((wifi["ssid"], wifi.get("clave", "")))
for ssid, clave in getattr(config, "WIFI_RESPALDO", []):
    if ssid and ssid not in [r[0] for r in redes_wifi]:
        redes_wifi.append((ssid, clave))
if not redes_wifi:
    portal.configurar("AquaControl-" + CODIGO, parpadeo_azul)   # reinicia al guardar
indice_wifi = -1


def conectar_wifi():
    """Se conecta a la primera red conocida que esté al alcance. Si no ve
    ninguna, prueba la siguiente de la lista (puede ser una red oculta)."""
    global indice_wifi
    try:
        sta.disconnect()
    except OSError:
        pass
    try:
        visibles = [r[0].decode() for r in sta.scan()]
    except OSError:
        visibles = []
    for i, (ssid, _) in enumerate(redes_wifi):
        if ssid in visibles:
            indice_wifi = i
            break
    else:
        indice_wifi = (indice_wifi + 1) % len(redes_wifi)
    ssid, clave = redes_wifi[indice_wifi]
    print("Conectando al Wi-Fi", ssid)
    try:
        sta.connect(ssid, clave)
    except OSError as e:
        print("Error de Wi-Fi:", e)

datos_token = leer_json(ARCHIVO_TOKEN) or {}
token = datos_token.get("token")
# Última orden recibida: así, si arranca sin Internet, respeta lo que había
orden_valvula = datos_token.get("valvula", "abrir")

print("AquaControl", MAC, "· código de vinculación:", CODIGO)
conectar_wifi()
ultimo_intento_wifi = time.ticks_ms()
inicio = time.ticks_ms()

# --- Sensores y actuadores -----------------------------------------------------
pulsos = 0


def contar_pulso(pin):
    global pulsos
    pulsos += 1


sensor_flujo = Pin(PIN_FLUJO, Pin.IN, Pin.PULL_UP)
sensor_flujo.irq(trigger=Pin.IRQ_FALLING, handler=contar_pulso)

rele = Pin(PIN_RELE, Pin.IN, None)   # arranca suelto: relé apagado y válvula cerrada
boton = Pin(PIN_BOOT, Pin.IN, Pin.PULL_UP)


def mover_valvula(abrir):
    # Electroválvula NC en COM-NO: relé activado = válvula abierta
    activar = abrir != VALVULA_INVERTIDA
    if RELE_ACTIVO_EN_ALTO:
        rele.init(Pin.OUT, value=1 if activar else 0)
    elif activar:
        # Módulo que se activa con 0 V: para prenderlo, el pin va a 0 V
        rele.init(Pin.OUT, value=0)
    else:
        # ...y para apagarlo el pin queda suelto (entrada, sin resistencia interna).
        # Con 3,3 V los módulos de 5 V no se apagan: la entrada IN necesita casi 5 V
        # o quedar desconectada, y un pin suelto equivale a desconectado.
        rele.init(Pin.IN, None)


mover_valvula(False)   # empieza cerrada hasta evaluar el estado

# --- Buzzer --------------------------------------------------------------------
if BUZZER_PASIVO:
    buzzer = PWM(Pin(PIN_BUZZER), freq=2700, duty_u16=0)
else:
    buzzer = Pin(PIN_BUZZER, Pin.OUT, value=1 if BUZZER_ACTIVO_EN_BAJO else 0)
buzzer_sonando = False


def sonar(encendido):
    global buzzer_sonando
    encendido = encendido and BUZZER
    if encendido == buzzer_sonando:
        return
    buzzer_sonando = encendido
    if BUZZER_PASIVO:
        buzzer.duty_u16(32768 if encendido else 0)
    else:
        buzzer.value(1 if encendido != BUZZER_ACTIVO_EN_BAJO else 0)


bip_desde = None


def bip(ahora, periodo_ms, encendido_ms):
    """Patrón de bips: cada bip empieza contando desde el anterior, así no se
    pierde ninguno aunque un envío bloquee el programa unos cientos de ms."""
    global bip_desde
    if bip_desde is None or time.ticks_diff(ahora, bip_desde) >= periodo_ms:
        bip_desde = ahora
    return time.ticks_diff(ahora, bip_desde) < encendido_ms


# Bip corto al arrancar: así se sabe que el buzzer está bien conectado
sonar(True)
time.sleep_ms(200)
sonar(False)

# --- Comunicación con Supabase -------------------------------------------------
def rpc(funcion, cuerpo):
    """Devuelve (codigo_http, datos). Lanza OSError si no hay conexión.
    Reusa la conexión abierta; si se cortó, la reabre (unos 3-5 s esa vez)."""
    try:
        return supabase.post_json("/" + funcion, cuerpo)
    finally:
        gc.collect()


def anunciar():
    global token
    codigo_http, datos = rpc("anunciar_dispositivo", {"p_mac": MAC})
    if codigo_http != 200 or not datos:
        print("Anuncio rechazado:", codigo_http, datos)
        return
    if datos.get("token"):
        token = datos["token"]
        guardar_json(ARCHIVO_TOKEN, {"token": token, "valvula": orden_valvula})
        print("Vinculado como", datos.get("nombre"), "- empiezo a enviar lecturas")
    elif datos.get("estado") == "pendiente":
        print("Esperando vinculación. Código:", datos.get("codigo"))
    else:
        print("Figura vinculado pero no tengo token: desvincularlo desde el dashboard")


def enviar_cola():
    """Envía lo que haya en la cola. Devuelve la respuesta de Supabase o None."""
    global token
    lote = cola[:MAX_LOTE]
    ahora = time.ticks_ms()
    lecturas = []
    for (t, lectura) in lote:
        item = dict(lectura)
        # El ESP32 no tiene reloj real: se manda hace cuánto se midió
        item["ms_atras"] = time.ticks_diff(ahora, t)
        lecturas.append(item)

    codigo_http, datos = rpc("registrar_lecturas", {"p_token": token, "p_lecturas": lecturas})
    if codigo_http == 200 and datos:
        del cola[:len(lote)]   # solo se borra lo que Supabase confirmó
        return datos

    mensaje = str(datos.get("message", "")) if isinstance(datos, dict) else ""
    print("Envío rechazado:", codigo_http, mensaje)
    revisar_token(mensaje)
    return None


def revisar_token(mensaje):
    global token
    if "token" in mensaje:
        # Lo desvincularon desde el dashboard: vuelve a anunciarse
        token = None
        borrar(ARCHIVO_TOKEN)
        del cola[:]


def enviar_pulso():
    """Estado instantáneo, sin guardar fila. Devuelve la respuesta o None."""
    codigo_http, datos = rpc("pulso_dispositivo", {"p_token": token, "p_vivo": {
        "caudal_lmin": round(caudal, 3),
        "volumen_l": round(total_pulsos / PULSOS_POR_LITRO, 3),
        "valvula_abierta": valvula_abierta,
        "led_estado": led_estado,
        "led_brillo": int(brillo * 100),
    }})
    if codigo_http == 200 and datos:
        return datos
    mensaje = str(datos.get("message", "")) if isinstance(datos, dict) else ""
    print("Pulso rechazado:", codigo_http, mensaje)
    revisar_token(mensaje)
    return None


def aplicar_respuesta(respuesta):
    """La respuesta de Supabase (lectura o pulso) trae la orden y el estado."""
    global consumo_servidor, litros_desde_respuesta, limite, modo, fugas_pendientes
    global PULSOS_POR_LITRO, motivo, orden_valvula, estado_recibido
    estado_recibido = True
    with candado:
        consumo_servidor = float(respuesta.get("consumo_hoy_l") or 0)
        litros_desde_respuesta = 0.0
    limite = respuesta.get("limite_diario_l")
    limite = float(limite) if limite is not None else None
    modo = respuesta.get("modo", "auto")
    fugas_pendientes = int(respuesta.get("fugas_pendientes") or 0)
    PULSOS_POR_LITRO = float(respuesta.get("pulsos_por_litro") or PULSOS_POR_LITRO)
    motivo = respuesta.get("motivo")
    nueva = respuesta.get("valvula", "abrir")
    if nueva != orden_valvula:
        orden_valvula = nueva
        guardar_json(ARCHIVO_TOKEN, {"token": token, "valvula": orden_valvula})
        print("Orden del servidor: válvula", nueva, "-", motivo)
    # La parte local mueve la válvula en su próxima vuelta (cada 20 ms)


def consumo_actual():
    return consumo_servidor + litros_desde_respuesta


def actualizar_valvula():
    """Decide si la válvula va abierta y la mueve si hace falta."""
    global valvula_abierta, limite_local, espera_envio_ms
    # Límite diario también sin Internet: lo último que dijo Supabase + lo medido después
    limite_local = modo == "auto" and limite is not None and consumo_actual() >= limite
    abrir = not limite_local and orden_valvula == "abrir"
    if abrir != valvula_abierta:
        valvula_abierta = abrir
        mover_valvula(abrir)
        print("Válvula", "ABIERTA" if abrir else "CERRADA")
        # Avisar ya mismo al dashboard que la válvula se movió
        espera_envio_ms = 0


# --- Estado del programa -------------------------------------------------------
cola = []                   # (ticks_ms, lectura)
total_pulsos = 0
pulsos_intervalo = 0
consumo_servidor = 0.0      # litros de hoy según Supabase
litros_desde_respuesta = 0.0
limite = None
modo = "auto"
fugas_pendientes = 0
motivo = None               # por qué Supabase manda cerrar: fuga, manual o limite
limite_local = False
estado_recibido = False     # ya llegó al menos una respuesta de Supabase
limite_pasado = None        # para detectar el momento en que se pasa el límite
alarma_limite_hasta = None  # ticks_ms hasta cuando suena la alarma del límite
caudal = 0.0
brillo = 0.0
led_estado = "apagado"
valvula_abierta = False
boton_desde = None

t_inicio = time.ticks_ms()
t_local = t_inicio
t_medicion = t_inicio
t_lectura = t_inicio
t_envio = t_inicio
t_anuncio = time.ticks_add(t_inicio, -INTERVALO_ANUNCIO_S * 1000)
espera_envio_ms = INTERVALO_ENVIO_MS
fase = 0
mediciones = []             # (pulsos, ms) de las últimas mediciones
wdt = WDT(timeout=30000)    # reinicia el ESP32 si el programa se cuelga


def esperando_portal():
    wdt.feed()
    parpadeo_azul()


# --- Parte local: medición, válvula, LED y buzzer -------------------------------
# Corre en un hilo propio (_thread), separado de los envíos. Cada envío a Supabase
# deja al programa esperando la respuesta 0,1-0,5 s; si el LED y el buzzer
# estuvieran en el mismo bucle, solo se actualizarían entre envío y envío y
# tardarían segundos en reaccionar. Así reaccionan en ~0,3-0,5 s.
def paso_local():
    global fase, t_local, t_medicion, t_lectura, pulsos, total_pulsos, pulsos_intervalo
    global litros_desde_respuesta, caudal, limite_pasado, alarma_limite_hasta
    global boton_desde, brillo, led_estado, bip_desde
    ahora = time.ticks_ms()
    dt_ms = time.ticks_diff(ahora, t_local)
    t_local = ahora
    fase += 1

    # Botón BOOT 5 s: borrar Wi-Fi y vinculación
    if boton.value() == 0:
        boton_desde = boton_desde or ahora
        if time.ticks_diff(ahora, boton_desde) > 5000:
            print("Borrando configuración...")
            borrar(portal.ARCHIVO_WIFI)
            borrar(ARCHIVO_TOKEN)
            machine.reset()
    else:
        boton_desde = None

    # --- Medición, cada MEDICION_MS ---
    if time.ticks_diff(ahora, t_medicion) >= MEDICION_MS:
        dt = time.ticks_diff(ahora, t_medicion)
        t_medicion = ahora

        estado_irq = machine.disable_irq()
        n = pulsos
        pulsos = 0
        machine.enable_irq(estado_irq)

        with candado:
            total_pulsos += n
            pulsos_intervalo += n
            litros_desde_respuesta += n / PULSOS_POR_LITRO
        # Caudal = pulsos de las últimas VENTANA_MS / tiempo (con 250 ms solos
        # saldría muy saltado a caudal bajo: pocos pulsos por medición)
        mediciones.append((n, dt))
        while len(mediciones) > 1 and sum(m[1] for m in mediciones[1:]) >= VENTANA_MS:
            mediciones.pop(0)
        ms = sum(m[1] for m in mediciones)
        caudal = (sum(m[0] for m in mediciones) * 1000 / ms) / FACTOR_K if ms else 0.0

        # Alarma del límite: suena al pasarlo (en cualquier modo), no al arrancar
        # si ya estaba pasado. Solo después de saber el consumo real de Supabase.
        if estado_recibido:
            pasado = limite is not None and consumo_actual() >= limite
            if pasado and limite_pasado is False:
                print("Límite diario superado:", round(consumo_actual(), 1), "de", limite, "L")
                alarma_limite_hasta = time.ticks_add(ahora, ALARMA_LIMITE_S * 1000)
            limite_pasado = pasado

    # Válvula: en cada vuelta, así una orden recién llegada se aplica en <= 20 ms
    actualizar_valvula()

    # --- Lectura, cada INTERVALO_LECTURA_S: se arma y se agrega a la cola ---
    if time.ticks_diff(ahora, t_lectura) >= INTERVALO_LECTURA_S * 1000:
        dt = time.ticks_diff(ahora, t_lectura) / 1000
        t_lectura = ahora
        with candado:
            n_intervalo = pulsos_intervalo
            pulsos_intervalo = 0
        if token:
            cola.append((ahora, {
                "caudal_lmin": round(n_intervalo / dt / FACTOR_K, 3),
                "volumen_l": round(total_pulsos / PULSOS_POR_LITRO, 3),
                "pulsos": n_intervalo,
                "valvula_abierta": valvula_abierta,
                "led_estado": led_estado,
                "led_brillo": int(brillo * 100),
            }))
            if len(cola) > MAX_COLA:
                del cola[:len(cola) - MAX_COLA]   # se descartan las más viejas

    # --- LED RGB ---
    if not token:
        led_estado = "vinculando"
        brillo = 1.0
        parpadeo_azul()
    elif motivo == "fuga":   # fuga marcada en el servidor (eventos viejos)
        led_estado = "fuga"
        brillo = 1.0
        rojo = (ahora // 300) % 2 == 0
        pintar(1 if rojo else 0, 0, 0 if rojo else 1, 1.0)
    elif limite_local or motivo == "limite":
        led_estado = "limite"
        brillo = 0.15 + 0.85 * (0.5 + 0.5 * math.sin(ahora / 240))
        pintar(1, 0, 0, brillo)
    else:
        objetivo = 0.0 if caudal < 0.1 else 0.15 + 0.85 * min(caudal / CAUDAL_ALTO, 1.0)
        # Encendido gradual, por tiempo (no por vuelta): llega al brillo en ~0,3-0,5 s
        brillo += (objetivo - brillo) * min(1.0, dt_ms / SUAVIZADO_LED_MS)
        if caudal < 0.1 and brillo < 0.02:
            led_estado = "apagado"
            pintar(0, 0, 0, 0)
        elif caudal <= CAUDAL_MEDIO:
            led_estado = "verde"
            pintar(caudal / CAUDAL_MEDIO, 1.0, 0.0, brillo)
        else:
            t = min((caudal - CAUDAL_MEDIO) / (CAUDAL_ALTO - CAUDAL_MEDIO), 1.0)
            led_estado = "rojo" if caudal > CAUDAL_ALTO else "amarillo"
            pintar(1.0, 1.0 - t, 0.0, brillo)

    # --- Buzzer ---
    if alarma_limite_hasta is not None and time.ticks_diff(alarma_limite_hasta, ahora) <= 0:
        alarma_limite_hasta = None
    # Límite: bip-bip rápido 10 s al pasarlo, y mientras siga saliendo agua (modo manual)
    if alarma_limite_hasta is not None or (limite_pasado and caudal >= 0.1):
        sonar(bip(ahora, 300, 150))
    elif caudal >= CAUDAL_ALARMA:
        sonar(bip(ahora, 1000, 120))   # caudal alto: un bip corto por segundo
    else:
        bip_desde = None
        sonar(False)


def hilo_local():
    while True:
        try:
            paso_local()
        except Exception as e:
            print("Error en la parte local:", e)
        time.sleep_ms(PASO_LOCAL_MS)


try:
    import _thread
    candado = _thread.allocate_lock()
    _thread.stack_size(8192)
    _thread.start_new_thread(hilo_local, ())
    con_hilo = True
except Exception as e:
    # Sin hilos (firmware viejo): la parte local corre en el mismo bucle, como antes
    print("Sin hilo para el LED y el buzzer:", e)

    class _SinCandado:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    candado = _SinCandado()
    con_hilo = False


# --- Bucle principal: Wi-Fi y envíos a Supabase --------------------------------
while True:
    wdt.feed()
    if not con_hilo:
        paso_local()
    time.sleep_ms(20)
    ahora = time.ticks_ms()

    # --- Envío: cada INTERVALO_ENVIO_MS se manda la cola o un pulso ---
    if time.ticks_diff(ahora, t_envio) >= espera_envio_ms:
        t_envio = ahora
        espera_envio_ms = INTERVALO_ENVIO_MS

        if not sta.isconnected():
            if not token and time.ticks_diff(ahora, inicio) > ESPERA_WIFI_SIN_VINCULAR_S * 1000:
                # Nunca se vinculó y no conecta: probablemente la clave del Wi-Fi está mal
                print("No conecta al Wi-Fi: abro el portal de configuración")
                portal.configurar("AquaControl-" + CODIGO, esperando_portal)
            if time.ticks_diff(ahora, ultimo_intento_wifi) > 10000:
                ultimo_intento_wifi = ahora
                print("Sin Wi-Fi, reintentando.", len(cola), "lecturas en cola")
                conectar_wifi()
            supabase.cerrar()   # sin Wi-Fi el socket ya no sirve: se reabre al volver
        else:
            try:
                if not token:
                    if time.ticks_diff(ahora, t_anuncio) >= INTERVALO_ANUNCIO_S * 1000:
                        t_anuncio = ahora
                        anunciar()
                elif cola:
                    for _ in range(3):   # se pone al día de a poco después de un corte
                        if not cola:
                            break
                        respuesta = enviar_cola()
                        if respuesta is None:
                            espera_envio_ms = ESPERA_TRAS_ERROR_S * 1000   # rechazado: no insistir cada segundo
                            break
                        aplicar_respuesta(respuesta)
                    print("Caudal", round(caudal, 2), "L/min · hoy", consumo_servidor, "L · cola", len(cola))
                else:
                    # Nada que guardar este segundo: pulso en vivo (y de paso trae la orden)
                    respuesta = enviar_pulso()
                    if respuesta is None:
                        espera_envio_ms = ESPERA_TRAS_ERROR_S * 1000
                    else:
                        aplicar_respuesta(respuesta)
            except Exception as e:
                supabase.cerrar()
                espera_envio_ms = ESPERA_TRAS_ERROR_S * 1000
                print("Sin conexión con Supabase, se reintenta en", ESPERA_TRAS_ERROR_S, "s:", e)
