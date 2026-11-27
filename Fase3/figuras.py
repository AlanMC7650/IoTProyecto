# Genera las figuras del informe de la 3ra evaluación (sin el sensor T1592).
import math, sys, os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle
import numpy as np

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 11})

VERDE, VERDE_F = "#38761d", "#e3f0db"
NARANJA, NARANJA_F = "#c55a11", "#fbe5d6"
AZUL, AZUL_F = "#1f4e79", "#deebf7"
AMAR, AMAR_F = "#bf9000", "#fff2cc"
MORADO, MORADO_F = "#7030a0", "#e8e0f3"
GRIS, GRIS_F = "#404040", "#f2f2f2"
TXT = "#404040"


def caja(ax, x, y, w, h, borde, relleno, titulo, cuerpo="", fs_t=15, fs_c=11.5, ls="-"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=8",
                                ec=borde, fc=relleno, lw=2.2, ls=ls))
    ax.text(x + w / 2, y + h - 22, titulo, ha="center", va="top", fontsize=fs_t,
            fontweight="bold", color=borde)
    if cuerpo:
        ax.text(x + w / 2, y + h - 58, cuerpo, ha="center", va="top", fontsize=fs_c,
                color=TXT, linespacing=1.45)


def flecha(ax, x1, y1, x2, y2, color, both=False, lw=2.2):
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle="<|-|>" if both else "-|>", color=color, lw=lw,
                                mutation_scale=16, shrinkA=0, shrinkB=0))


def lienzo(w, h):
    fig, ax = plt.subplots(figsize=(w / 100, h / 100), dpi=150)
    ax.set_xlim(0, w); ax.set_ylim(0, h); ax.axis("off")
    return fig, ax


def guardar(fig, nombre):
    fig.savefig(os.path.join(OUT, nombre), dpi=150, bbox_inches="tight", facecolor="white")
    plt.close(fig)


# ---------------------------------------------------------------- arquitectura
def arquitectura():
    fig, ax = lienzo(1750, 1000)
    caja(ax, 40, 70, 400, 740, VERDE, VERDE_F, "Nodo IoT (ESP32)",
         "MicroPython\n\nSensor:\n• YF-S201 (caudal, efecto Hall)\n\nActuadores:\n"
         "• Relé (activo en bajo)\n   + electroválvula NC 220 VAC\n• LED RGB (PWM)\n\n"
         "Lógica local de seguridad\n(límite diario)\nPortal Wi-Fi y\nvinculación automática\n\n"
         "Mide cada 1 s; arma una\nlectura cada 5 s y la envía\npor HTTPS keep-alive")
    caja(ax, 620, 480, 505, 325, AMAR, AMAR_F, "Supabase (nube)",
         "PostgreSQL (500 MB)\nAPI REST (PostgREST):\nrpc/anunciar_dispositivo\nrpc/registrar_lecturas\n"
         "RLS en todas las tablas\n(la API pública no lee ninguna)")
    caja(ax, 620, 30, 505, 315, AZUL, AZUL_F, "Servidor (PC del equipo / Docker)",
         "Node.js + Express + TypeORM\nSirve el dashboard (React)\nAPI REST /api (JWT, filtra por usuario)\n"
         "SSE /api/stream (tiempo real)\nLISTEN con reconexión automática")
    caja(ax, 1200, 60, 228, 250, GRIS, GRIS_F, "ngrok", "Túnel HTTPS\n*.ngrok-free.dev\n(dominio fijo)")
    caja(ax, 1478, 620, 240, 215, MORADO, MORADO_F, "Usuario web", "Navegador\n(PC o celular)\nDashboard")
    caja(ax, 1478, 360, 240, 215, MORADO, MORADO_F, "App móvil", "Flutter (Android)\nmisma API y SSE")
    caja(ax, 1478, 60, 240, 255, MORADO, MORADO_F, "Superadmin",
         "Panel de\nadministración:\nusuarios y\ndashboards ajenos\n(solo lectura)")
    flecha(ax, 440, 690, 620, 690, AMAR)
    ax.text(530, 720, "HTTPS POST\n(conexión abierta)", ha="center", color=AMAR, fontsize=11.5)
    flecha(ax, 620, 575, 440, 575, NARANJA)
    ax.text(530, 445, "respuesta:\ncomando válvula\ny límite", ha="center", color=NARANJA, fontsize=11.5)
    flecha(ax, 820, 480, 820, 345, AZUL)
    flecha(ax, 926, 345, 926, 480, AZUL)
    ax.text(708, 400, "NOTIFY\nnueva lectura", ha="center", color=AZUL, fontsize=11.5)
    ax.text(1037, 400, "SQL / TLS\n(session pooler)", ha="center", color=AZUL, fontsize=11.5)
    flecha(ax, 1125, 185, 1200, 185, GRIS, both=True)
    flecha(ax, 1428, 230, 1478, 700, MORADO, both=True)
    flecha(ax, 1428, 210, 1478, 460, MORADO, both=True)
    flecha(ax, 1428, 185, 1478, 185, MORADO, both=True)
    ax.text(1372, 400, "HTTPS\nREST + SSE", ha="center", color=MORADO, fontsize=11.5)
    ax.add_patch(Rectangle((1170, 855), 540, 120, ec=NARANJA, fc="white", lw=1.8, ls="--"))
    ax.text(1440, 915, "Las lecturas del ESP32 van directo a Supabase\ny no pasan por ngrok: el plan gratuito de\n"
            "ngrok permite 20 000 peticiones por mes y un\nESP32 enviando cada 5 s haría ~518 000.",
            ha="center", va="center", color=NARANJA, fontsize=11.5)
    guardar(fig, "arquitectura.png")


# ---------------------------------------------------------------- red
def red():
    fig, ax = lienzo(1750, 900)
    # zonas
    ax.add_patch(FancyBboxPatch((20, 40), 610, 820, boxstyle="round,pad=0,rounding_size=10",
                                ec=VERDE, fc="#f7fbf4", lw=1.6, ls="--"))
    ax.text(325, 835, "Red local (LAN, Wi-Fi 2,4 GHz WPA2)", ha="center", color=VERDE,
            fontsize=12.5, fontweight="bold")
    ax.add_patch(FancyBboxPatch((680, 40), 520, 820, boxstyle="round,pad=0,rounding_size=10",
                                ec=AMAR, fc="#fffbef", lw=1.6, ls="--"))
    ax.text(940, 835, "Internet (todo cifrado con TLS)", ha="center", color=AMAR, fontsize=12.5,
            fontweight="bold")
    ax.add_patch(FancyBboxPatch((1250, 40), 480, 820, boxstyle="round,pad=0,rounding_size=10",
                                ec=MORADO, fc="#faf7fd", lw=1.6, ls="--"))
    ax.text(1490, 835, "Clientes (cualquier red)", ha="center", color=MORADO, fontsize=12.5,
            fontweight="bold")

    caja(ax, 50, 560, 260, 220, VERDE, VERDE_F, "Nodo ESP32", "Modo estación (STA)\nIP por DHCP\nAP propio solo para\nconfigurar (192.168.4.1)", fs_c=11)
    caja(ax, 360, 360, 240, 200, GRIS, GRIS_F, "Router Wi-Fi", "Gateway de la LAN\nNAT hacia Internet\nsin puertos abiertos", fs_c=11)
    caja(ax, 50, 90, 270, 230, AZUL, AZUL_F, "PC servidor", "Express :3000\n(o Docker compose)\nagente ngrok", fs_c=11)
    caja(ax, 760, 560, 380, 220, AMAR, AMAR_F, "Supabase", "API REST  :443 (HTTPS)\nPostgreSQL :5432 (TLS,\nsession pooler IPv4)", fs_c=11)
    caja(ax, 760, 110, 380, 210, GRIS, GRIS_F, "ngrok (borde)", "https://<dominio>.ngrok-free.dev\n:443 → túnel → :3000", fs_c=11)
    caja(ax, 1300, 600, 380, 170, MORADO, MORADO_F, "Navegador", "Dashboard web + SSE", fs_c=11)
    caja(ax, 1300, 340, 380, 170, MORADO, MORADO_F, "App Android", "Flutter: REST + SSE", fs_c=11)
    caja(ax, 1300, 90, 380, 170, MORADO, MORADO_F, "Superadmin", "Panel /admin", fs_c=11)

    flecha(ax, 230, 560, 400, 560, VERDE, both=True)
    ax.text(285, 520, "Wi-Fi\n802.11 b/g/n", ha="center", color=VERDE, fontsize=10.5)
    flecha(ax, 250, 320, 400, 360, AZUL, both=True)
    ax.text(300, 380, "LAN", ha="center", color=AZUL, fontsize=10.5)
    flecha(ax, 600, 520, 760, 660, AMAR)
    ax.text(625, 700, "① HTTPS POST\nrpc/registrar_lecturas\n(keep-alive)", ha="center", color=AMAR, fontsize=10.5)
    flecha(ax, 600, 420, 760, 600, AZUL, both=True)
    ax.text(700, 470, "② SQL/TLS\n+ LISTEN", ha="center", color=AZUL, fontsize=10.5)
    flecha(ax, 600, 380, 760, 230, GRIS, both=True)
    ax.text(690, 270, "③ túnel saliente\nngrok", ha="center", color=GRIS, fontsize=10.5)
    flecha(ax, 1140, 260, 1300, 680, MORADO, both=True)
    flecha(ax, 1140, 230, 1300, 420, MORADO, both=True)
    flecha(ax, 1140, 200, 1300, 175, MORADO, both=True)
    ax.text(1225, 560, "④ HTTPS\nREST + SSE", ha="center", color=MORADO, fontsize=10.5)
    guardar(fig, "red.png")


# ---------------------------------------------------------------- lógica del nodo
def logica_nodo():
    fig, ax = lienzo(1750, 640)
    cols = [
        (30, VERDE, VERDE_F, "Percepción", "YF-S201\nInterrupción por\nflanco de bajada\n(GPIO 27)\n\nBotón BOOT\n(GPIO 0)"),
        (370, AZUL, AZUL_F, "Procesamiento", "Cada 1 s:\nQ = (pulsos/Δt)/7,5\nV = pulsos/450\n\nCada 5 s: lectura\ncon el promedio\ndel intervalo"),
        (710, NARANJA, NARANJA_F, "Decisión local", "abrir = sin límite\n   y orden = abrir\n\nLímite diario contado\ntambién sin Internet\n\nWatchdog 30 s"),
        (1050, MORADO, MORADO_F, "Actuación", "Relé GPIO 26\n→ electroválvula NC\n\nLED RGB PWM 1 kHz\nGPIO 25/33/32\n(cada 20 ms)"),
        (1390, AMAR, AMAR_F, "Comunicación", "Cola de hasta\n120 lecturas\n\nHTTPS keep-alive\na Supabase\n\nRespuesta: orden\nde la válvula"),
    ]
    for x, b, f, t, c in cols:
        caja(ax, x, 150, 310, 430, b, f, t, c, fs_c=11.5)
    for x in (340, 680, 1020, 1360):
        flecha(ax, x, 365, x + 30, 365, GRIS)
    ax.annotate("", xy=(865, 145), xytext=(1545, 145),
                arrowprops=dict(arrowstyle="-|>", color=AMAR, lw=2, connectionstyle="arc3,rad=-0.12",
                                mutation_scale=16))
    ax.text(1205, 20, "orden del dashboard (abrir / cerrar / auto) y límite diario", ha="center",
            color=AMAR, fontsize=11.5)
    guardar(fig, "logica_nodo.png")


# ---------------------------------------------------------------- circuito
def circuito():
    fig, ax = lienzo(1750, 950)
    ax.add_patch(Rectangle((700, 120), 345, 640, fc="#2f3a4c", ec="black", lw=2))
    ax.text(872, 735, "ESP32 DevKit", ha="center", va="top", color="white", fontsize=17, fontweight="bold")
    izq = {"5V (VIN)": 650, "GPIO 27": 570, "GND": 490, "GPIO 0 (BOOT)": 300, "3V3": 200}
    der = {"GPIO 26": 650, "GPIO 25": 465, "GPIO 33": 400, "GPIO 32": 335, "GND ": 260}
    for t, y in izq.items():
        ax.plot([678, 702], [y, y], color="black", lw=3)
        ax.text(715, y, t, va="center", color="white", fontsize=13)
    for t, y in der.items():
        ax.plot([1043, 1070], [y, y], color="black", lw=3)
        ax.text(1030, y, t.strip(), va="center", ha="right", color="white", fontsize=13)

    caja(ax, 40, 470, 345, 225, VERDE, VERDE_F, "YF-S201",
         "Rojo: 5 V · Negro: GND\nAmarillo: señal (pulsos)\n1–30 L/min · ≈450 pulsos/L")
    # YF-S201 5V
    ax.plot([385, 425, 425, 678], [640, 640, 650, 650], color="red", lw=2.5)
    # señal con divisor
    ax.plot([385, 465], [585, 585], color="#bf9000", lw=2.5)
    ax.add_patch(Rectangle((465, 573), 80, 24, fc="white", ec="black", lw=1.5))
    ax.text(505, 607, "10 kΩ", ha="center", fontsize=12)
    ax.plot([545, 678, 678], [585, 585, 570], color="#bf9000", lw=2.5)
    ax.plot([597, 597], [585, 560], color="#bf9000", lw=2.5)
    ax.add_patch(Rectangle((585, 510), 24, 50, fc="white", ec="black", lw=1.5))
    ax.text(578, 535, "20 kΩ", ha="right", va="center", fontsize=12)
    ax.plot([597, 597], [510, 490], color="black", lw=2.5)
    ax.plot([385, 410, 410, 678], [530, 530, 490, 490], color="black", lw=2.5)
    ax.text(500, 405, "Divisor 5 V → 3,3 V\nVout = 5 · 20/(10+20) = 3,33 V", ha="center", fontsize=11.5, color=TXT)

    # botón BOOT (en placa)
    ax.add_patch(FancyBboxPatch((420, 270), 210, 60, boxstyle="round,pad=0,rounding_size=6",
                                ec=GRIS, fc=GRIS_F, lw=1.6))
    ax.text(525, 300, "Pulsador BOOT\n(integrado en la placa)", ha="center", va="center", fontsize=10.5, color=TXT)
    ax.plot([630, 678], [300, 300], color=GRIS, lw=2)

    # relé
    caja(ax, 1200, 600, 268, 200, NARANJA, NARANJA_F, "Módulo relé 5 V",
         "VCC: 5 V · GND\nIN: GPIO 26\nCOM / NO", fs_t=14)
    ax.plot([1070, 1200], [650, 650], color="orange", lw=2.5)
    ax.text(1135, 665, "IN", ha="center", fontsize=12)
    ax.plot([650, 650, 1150, 1150, 1200], [650, 830, 830, 725, 725], color="red", lw=2.2)
    ax.text(900, 842, "5 V → VCC relé", ha="center", color="red", fontsize=12)
    caja(ax, 1500, 600, 235, 200, NARANJA, NARANJA_F, "Electroválvula", "NC · 220 VAC\n1/2\" · 0,02–0,8 MPa", fs_t=14, fs_c=11)
    ax.plot([1468, 1500], [680, 680], color="#c00000", lw=4)
    ax.text(1484, 695, "NO", ha="center", fontsize=11)
    ax.add_patch(Rectangle((1240, 515), 495, 70, ec="#c00000", fc="white", lw=1.5, ls="--"))
    ax.text(1487, 550, "Fase 220 VAC → COM del relé · NO → válvula\nNeutro → válvula (caja aislada)",
            ha="center", va="center", color="#c00000", fontsize=11)

    # LED RGB
    caja(ax, 1280, 200, 270, 300, NARANJA, NARANJA_F, "LED RGB",
         "Cátodo común\nR, G, B con 220 Ω\nCOM → GND\nPWM 1 kHz", fs_t=14)
    for y, c in ((465, "red"), (400, "green"), (335, "blue")):
        ax.plot([1070, 1150], [y, y], color=c, lw=2.5)
        ax.add_patch(Rectangle((1150, y - 11), 65, 22, fc="white", ec="black", lw=1.5))
        ax.plot([1215, 1280], [y, y], color=c, lw=2.5)
    ax.text(1182, 485, "220 Ω", ha="center", fontsize=12)
    ax.plot([1070, 1280], [260, 260], color="black", lw=2.5)

    ax.text(875, 60, "Alimentación: fuente 5 V / 2 A (USB o adaptador) para ESP32, relé y YF-S201. "
            "La línea de 220 VAC va aislada y solo pasa por los contactos del relé.",
            ha="center", fontsize=12, color=TXT)
    guardar(fig, "circuito.png")


# ---------------------------------------------------------------- simulación Wokwi
def simular_wokwi():
    """Reproduce el bucle de Fase2/wokwi/main.py (20 ms LED, 1 s lectura) con un
    guion fijo del potenciómetro deslizante."""
    FACTOR_K, PPL, LIMITE = 7.5, 450, 20.0
    C_MEDIO, C_ALTO = 4.0, 8.0

    def deslizante(t):  # caudal pedido (L/min) según el segundo de simulación
        if t < 30: return 0.0
        if t < 120: return 3.0
        if t < 200: return 6.0
        return 11.0

    def color(q):
        if q <= C_MEDIO: return q / C_MEDIO, 1.0, 0.0
        tt = min((q - C_MEDIO) / (C_ALTO - C_MEDIO), 1.0)
        return 1.0, 1.0 - tt, 0.0

    valv = False; f_gen = 0; total = 0; caudal = 0.0; brillo = 0.0; limite = False
    seg = []; led = []
    fase = 0
    for paso in range(1, 300 * 50 + 1):
        fase += 1
        t = paso * 0.02
        if paso % 50 == 0:
            n = f_gen                         # pulsos del segundo anterior (PWM a f_gen Hz)
            q_pedido = deslizante(t) if valv else 0.0
            f = q_pedido * FACTOR_K
            f_gen = int(f) if f >= 1 else 0   # simular_caudal(): PWM con frecuencia entera
            total += n
            caudal = n / FACTOR_K
            vol = total / PPL
            if vol >= LIMITE and not limite:
                limite = True
            abrir = not limite
            valv = abrir
            seg.append((t, deslizante(t), caudal, vol, int(valv), n))
        if limite:
            r, g, b, br = 1, 0, 0, 0.15 + 0.85 * (0.5 + 0.5 * math.sin(fase / 12))
        else:
            obj = 0.0 if caudal < 0.1 else 0.15 + 0.85 * min(caudal / C_ALTO, 1.0)
            brillo += (obj - brillo) * 0.06
            r, g, b = color(caudal); br = brillo
        led.append((t, r, g, b, br))
    return np.array(seg), np.array(led)


def graficas_wokwi():
    seg, led = simular_wokwi()
    t, pedido, q, vol, valv, n = seg.T
    t_lim = t[np.argmax(vol >= 20)]
    estilo = dict(color="#d9d9d9", lw=0.8)

    # --- YF-S201
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(12, 4.3), dpi=150, gridspec_kw={"width_ratios": [1, 1.6]})
    qq = np.linspace(0, 15, 100)
    a1.plot(qq, 7.5 * qq, color=AZUL, lw=2.2, label="f = 7,5 · Q (YF-S201)")
    pts = [3, 6, 11]
    a1.scatter(pts, [int(7.5 * p) for p in pts], color=NARANJA, zorder=3, s=45, label="PWM generado en Wokwi")
    for p in pts:
        a1.annotate(f"{int(7.5*p)} Hz", (p, int(7.5 * p)), textcoords="offset points", xytext=(6, -14), fontsize=9.5)
    a1.set_xlabel("Caudal Q (L/min)"); a1.set_ylabel("Frecuencia de pulsos (Hz)")
    a1.set_title("Curva característica", fontsize=12, fontweight="bold", color=AZUL)
    a1.grid(**estilo); a1.legend(fontsize=9.5, loc="upper left")
    a2.plot(t, pedido, color="#a6a6a6", lw=1.5, ls="--", label="Caudal fijado con el deslizante")
    a2.plot(t, q, color=AZUL, lw=2.2, label="Caudal medido (L/min)")
    a2.set_xlabel("Tiempo de simulación (s)"); a2.set_ylabel("Caudal (L/min)")
    a2.set_ylim(0, 13); a2.grid(**estilo)
    a3 = a2.twinx()
    a3.plot(t, vol, color=VERDE, lw=2.2, label="Volumen acumulado (L)")
    a3.axhline(20, color="#c00000", ls=":", lw=1.5)
    a3.text(5, 20.6, "límite diario = 20 L (cierre)", color="#c00000", fontsize=9.5)
    a3.set_ylabel("Volumen (L)", color=VERDE); a3.set_ylim(0, 24)
    a2.set_title("Lecturas por segundo en la simulación", fontsize=12, fontweight="bold", color=AZUL)
    h1, l1 = a2.get_legend_handles_labels(); h2, l2 = a3.get_legend_handles_labels()
    a2.legend(h1 + h2, l1 + l2, fontsize=9, loc="center right")
    fig.tight_layout(); guardar(fig, "wokwi_yfs201.png")

    # --- Relé / electroválvula
    fig, ax = plt.subplots(figsize=(12, 3.6), dpi=150)
    ax.step(t, valv, where="post", color=MORADO, lw=2.4)
    ax.fill_between(t, valv, step="post", color=MORADO, alpha=0.12)
    ax.set_yticks([0, 1]); ax.set_yticklabels(["cerrada\n(relé apagado)", "abierta\n(relé activado)"])
    ax.set_ylim(-0.15, 1.3); ax.set_xlabel("Tiempo de simulación (s)")
    ax.grid(**estilo)
    ax.annotate(f"t = {t_lim:.0f} s: volumen ≥ 20 L\n→ cierre automático", xy=(t_lim, 0), xytext=(t_lim - 95, 0.45),
                color="#c00000", fontsize=10.5, arrowprops=dict(arrowstyle="-|>", color="#c00000"))
    ax.annotate("t = 1 s: arranca cerrada y\nse abre tras la 1.ª lectura", xy=(1, 1), xytext=(15, 1.12),
                color=TXT, fontsize=10)
    ax2 = ax.twinx()
    ax2.plot(t, q, color=AZUL, lw=1.2, alpha=0.6)
    ax2.set_ylabel("Caudal (L/min)", color=AZUL); ax2.set_ylim(0, 13)
    ax.set_title("Relé (GPIO 26) y LED de la electroválvula en Wokwi", fontsize=12, fontweight="bold", color=MORADO)
    fig.tight_layout(); guardar(fig, "wokwi_valvula.png")

    # --- LED RGB
    lt, r, g, b, br = led.T
    fig, (a1, a2) = plt.subplots(2, 1, figsize=(12, 5.6), dpi=150, sharex=True,
                                 gridspec_kw={"height_ratios": [1.3, 1]})
    cols = np.clip(np.stack([r, g, b], 1), 0, 1)
    from matplotlib.collections import LineCollection
    p = np.stack([lt, br * 100], 1)
    segs = np.stack([p[:-1], p[1:]], 1)
    a1.add_collection(LineCollection(segs, colors=cols[:-1], lw=2.2))
    a1.set_xlim(-5, 305)
    a1.set_ylabel("Brillo (%)"); a1.set_ylim(0, 118); a1.grid(**estilo)
    for x0, x1, txt in ((30, 120, "verde-lima (3 L/min)"), (120, 200, "naranja (6 L/min)"),
                        (200, t_lim, "rojo\n(11 L/min)"), (t_lim, 300, "límite: rojo\n«respirando»")):
        a1.text((x0 + x1) / 2, 104, txt.replace(chr(10), " "), ha="center", fontsize=9.5, color=TXT)
    a1.set_title("LED RGB (GPIO 25/33/32): color y brillo cada 20 ms", fontsize=12, fontweight="bold", color=NARANJA)
    a2.plot(lt, r * br * 100, color="red", lw=1.4, label="R")
    a2.plot(lt, g * br * 100, color="green", lw=1.4, label="G")
    a2.plot(lt, b * br * 100, color="blue", lw=1.4, label="B")
    a2.set_ylabel("Ciclo útil PWM (%)"); a2.set_xlabel("Tiempo de simulación (s)")
    a2.set_ylim(0, 105); a2.grid(**estilo); a2.legend(fontsize=9.5, ncol=3, loc="upper left")
    fig.tight_layout(); guardar(fig, "wokwi_led.png")
    return t_lim, seg


# ---------------------------------------------------------------- diseño dashboard
def dashboard():
    rng = np.random.default_rng(3)
    m = np.linspace(0, 10, 121)
    q = np.where((m > 1.5) & (m < 4.5), 6.4, 0) + np.where((m > 6.5) & (m < 8.2), 9.6, 0)
    q = np.where(q > 0, q + rng.normal(0, 0.25, m.size), 0).clip(0)
    fig = plt.figure(figsize=(13, 9), dpi=150, facecolor="#f5f6fa")
    fig.text(0.02, 0.965, "AquaControl", fontsize=20, fontweight="bold", color=AZUL)
    fig.text(0.2, 0.968, "Dispositivo: Cocina   ● En línea", fontsize=13, color=VERDE)
    fig.text(0.98, 0.968, "Rango: 10 min ▾   ·   Exportar CSV", fontsize=12, color=TXT, ha="right")
    # panel caudal
    a = fig.add_axes([0.06, 0.55, 0.9, 0.3])
    a.plot(m, q, color="#1f77b4", lw=2); a.fill_between(m, q, color="#1f77b4", alpha=0.12)
    a.set_ylabel("L/min"); a.grid(color="#e0e0e0"); a.set_xlim(0, 10)
    fig.text(0.06, 0.91, "Sensor de flujo YF-S201", fontsize=14, fontweight="bold", color=AZUL)
    fig.text(0.06, 0.875, "6,4 L/min  ·  Consumo hoy: 145 L de 250 L (58 %)", fontsize=12, color=TXT)
    # válvula
    a = fig.add_axes([0.06, 0.09, 0.42, 0.3])
    v = np.where((m > 8.2) & (m < 9.3), 0, 1)
    a.step(m, v, where="post", color=MORADO, lw=2); a.fill_between(m, v, step="post", color=MORADO, alpha=0.1)
    a.set_yticks([0, 1]); a.set_yticklabels(["cerrada", "abierta"]); a.set_ylim(-0.2, 1.3)
    a.set_xlabel("minutos"); a.grid(color="#e0e0e0"); a.set_xlim(0, 10)
    a.annotate("cierre manual", xy=(8.2, 0), xytext=(4.6, 0.4), color="#c00000",
               arrowprops=dict(arrowstyle="-|>", color="#c00000"))
    fig.text(0.06, 0.45, "Electroválvula (actuador)", fontsize=14, fontweight="bold", color=AZUL)
    fig.text(0.06, 0.415, "ABIERTA · modo automático   [Abrir] [Cerrar] [Auto]", fontsize=12, color=VERDE)
    # LED
    a = fig.add_axes([0.54, 0.09, 0.42, 0.3])
    colores = [("#2ca02c" if x < 4 else "#ffb000" if x < 8 else "#d62728") if x > 0.1 else "#ffffff" for x in q]
    a.bar(m, (0.15 + 0.85 * np.minimum(q / 8, 1)) * 100 * (q > 0.1), width=0.085, color=colores)
    a.set_ylabel("brillo %"); a.set_xlabel("minutos"); a.grid(color="#e0e0e0"); a.set_xlim(0, 10)
    fig.text(0.54, 0.45, "LED RGB (gemelo digital)", fontsize=14, fontweight="bold", color=AZUL)
    fig.text(0.54, 0.415, "Amarillo · 62 %  ·  caudal medio (4–8 L/min)", fontsize=12, color="#b38600")
    guardar(fig, "dashboard.png")


arquitectura(); red(); logica_nodo(); circuito()
dashboard()
