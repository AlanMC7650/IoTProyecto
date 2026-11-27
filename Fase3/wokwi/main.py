# AquaControl - Fase 3 (simulación en Wokwi, MicroPython en ESP32)
#
# Cada componente tiene su representación en Wokwi:
# - YF-S201: chip propio (yf-s201.chip.*) que genera los pulsos en GPIO 27 con
#   f = 7,5 x Q. El caudal se elige con el deslizante del chip.
# - Electroválvula NC: chip propio (electrovalvula.chip.*) alimentado por el
#   contacto NO del relé de GPIO 26. Su pin AGUA va al YF-S201: al cerrarse,
#   el caudalímetro deja de girar, como en la tubería real.
# - LED RGB de cátodo común en GPIO 25/33/32, igual que el real.
#
# Lógica (la misma del nodo real):
# - Una lectura por segundo: caudal (L/min) y volumen (L).
# - La válvula se cierra sola al superar el límite diario.
# - El LED se enciende de forma gradual según el caudal: verde -> amarillo -> rojo.
#   Límite alcanzado: rojo que "respira".

from machine import Pin, PWM
import machine
import time
import math

# --- Pines ---
PIN_SENSOR_FLUJO = 27
PIN_RELE = 26
PIN_R, PIN_G, PIN_B = 25, 33, 32

# --- Parámetros ---
FACTOR_K = 7.5               # YF-S201: f (Hz) = 7.5 * Q (L/min)
PULSOS_POR_LITRO = 450
LIMITE_DIARIO_L = 20         # en el sistema real lo define el usuario desde el dashboard
CAUDAL_MEDIO = 4.0           # L/min: el LED pasa de verde a amarillo
CAUDAL_ALTO = 8.0            # L/min: rojo ("pasa mucha agua")
RELE_ACTIVO_EN_ALTO = True   # el relé de Wokwi se activa con HIGH; el módulo real, con LOW

# --- Sensor de flujo por interrupción ---
pulsos = 0
total_pulsos = 0


def contar_pulso(pin):
    global pulsos
    pulsos += 1


sensor_flujo = Pin(PIN_SENSOR_FLUJO, Pin.IN, Pin.PULL_UP)
sensor_flujo.irq(trigger=Pin.IRQ_FALLING, handler=contar_pulso)

# --- Relé / electroválvula NC: relé activado = válvula abierta ---
rele = Pin(PIN_RELE, Pin.OUT)


def mover_valvula(abrir):
    rele.value(1 if abrir == RELE_ACTIVO_EN_ALTO else 0)


mover_valvula(False)         # arranca cerrada hasta evaluar el estado

# --- LED RGB por PWM ---
led_r = PWM(Pin(PIN_R), freq=1000, duty_u16=0)
led_g = PWM(Pin(PIN_G), freq=1000, duty_u16=0)
led_b = PWM(Pin(PIN_B), freq=1000, duty_u16=0)


def pintar(r, g, b, brillo):
    led_r.duty_u16(int(65535 * r * brillo))
    led_g.duty_u16(int(65535 * g * brillo))
    led_b.duty_u16(int(65535 * b * brillo))


def color_por_caudal(q):
    # Verde (0) -> amarillo (CAUDAL_MEDIO) -> rojo (CAUDAL_ALTO)
    if q <= CAUDAL_MEDIO:
        return q / CAUDAL_MEDIO, 1.0, 0.0
    t = min((q - CAUDAL_MEDIO) / (CAUDAL_ALTO - CAUDAL_MEDIO), 1.0)
    return 1.0, 1.0 - t, 0.0


# --- Bucle principal: LED cada 20 ms, lectura cada 1 s ---
caudal = 0.0
brillo = 0.0
limite_alcanzado = False
valvula_abierta = False
t_anterior = time.ticks_ms()
fase = 0

while True:
    time.sleep_ms(20)
    fase += 1
    ahora = time.ticks_ms()

    if time.ticks_diff(ahora, t_anterior) >= 1000:
        dt = time.ticks_diff(ahora, t_anterior) / 1000
        t_anterior = ahora

        estado = machine.disable_irq()
        n = pulsos
        pulsos = 0
        machine.enable_irq(estado)

        total_pulsos += n
        caudal = (n / dt) / FACTOR_K
        volumen = total_pulsos / PULSOS_POR_LITRO

        if volumen >= LIMITE_DIARIO_L and not limite_alcanzado:
            limite_alcanzado = True
            print("Limite diario alcanzado:", LIMITE_DIARIO_L, "L")

        abrir = not limite_alcanzado
        if abrir != valvula_abierta:
            valvula_abierta = abrir
            mover_valvula(abrir)
            print("Valvula", "ABIERTA" if abrir else "CERRADA")

        print("Caudal_Lmin:", round(caudal, 2), "Volumen_L:", round(volumen, 3),
              "Valvula:", int(valvula_abierta))

    # LED RGB
    if limite_alcanzado:
        pintar(1, 0, 0, 0.15 + 0.85 * (0.5 + 0.5 * math.sin(fase / 12)))
    else:
        # Encendido gradual: el brillo se acerca de a poco al objetivo
        objetivo = 0.0 if caudal < 0.1 else 0.15 + 0.85 * min(caudal / CAUDAL_ALTO, 1.0)
        brillo += (objetivo - brillo) * 0.06
        r, g, b = color_por_caudal(caudal)
        pintar(r, g, b, brillo)
