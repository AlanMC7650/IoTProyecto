# Diagrama de la red IoT propuesta de AquaControl (infografía estilo topología).
# Uso: python red_iot.py <salida.png>
import sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle, Circle, Polygon, Ellipse

SAL = sys.argv[1] if len(sys.argv) > 1 else "red_iot.png"
plt.rcParams.update({"font.family": "DejaVu Sans"})
W, H = 2000, 1250
fig, ax = plt.subplots(figsize=(W / 100, H / 100), dpi=150)
ax.set_xlim(0, W); ax.set_ylim(0, H + 25); ax.axis("off")
_texto = ax.text
def _texto_escalado(*a, **k):
    k["fontsize"] = k.get("fontsize", 10) * 0.8   # fuentes un 20 % más chicas para que no se encimen
    return _texto(*a, **k)
ax.text = _texto_escalado

AZ, VE, NA, MO, RO, GR = "#1f4e79", "#2e7d32", "#e65100", "#6a1b9a", "#c62828", "#404040"
V10, V20, V30 = "#2e7d32", "#1565c0", "#e65100"


def panel(x, y, w, h, color, titulo):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=8", ec=color, fc="white", lw=1.8))
    ax.text(x + w / 2, y + h - 18, titulo, ha="center", va="top", fontsize=12.5, fontweight="bold", color=color)


def tabla(x, y, cols, filas, anchos, color, fs=9.2, alto=26):
    cx = x
    for c, w in zip(cols, anchos):
        ax.add_patch(Rectangle((cx, y - alto), w, alto, fc=color, ec="white", lw=1))
        ax.text(cx + w / 2, y - alto / 2, c, ha="center", va="center", fontsize=fs, color="white", fontweight="bold")
        cx += w
    for i, f in enumerate(filas):
        cx = x
        yy = y - alto * (i + 2)
        for j, (v, w) in enumerate(zip(f, anchos)):
            col = None
            if isinstance(v, tuple):
                v, col = v
            ax.add_patch(Rectangle((cx, yy), w, alto, fc="#f7f9fc" if i % 2 else "white", ec="#d0d7e2", lw=0.8))
            ax.text(cx + 6, yy + alto / 2, v, ha="left", va="center", fontsize=fs, color=col or "#222",
                    fontweight="bold" if col else "normal")
            cx += w


def router(x, y, nombre, sub):
    ax.add_patch(Ellipse((x, y), 120, 56, fc="#2f6fa3", ec="#1b4f7a", lw=2))
    ax.add_patch(Rectangle((x - 60, y - 22), 120, 22, fc="#2f6fa3", ec="none"))
    ax.add_patch(Ellipse((x, y - 22), 120, 56, fc="#245b88", ec="#1b4f7a", lw=2, zorder=0))
    ax.add_patch(Ellipse((x, y), 120, 56, fc="#3c86c2", ec="#1b4f7a", lw=2))
    for dx, dy, r in ((-22, 0, 0), (22, 0, 180), (0, 10, 90), (0, -10, 270)):
        ax.annotate("", xy=(x + dx * 1.2, y + dy * 1.3), xytext=(x + dx * 0.2, y + dy * 0.2),
                    arrowprops=dict(arrowstyle="-|>", color="white", lw=2))
    ax.text(x, y + 62, nombre, ha="center", fontsize=13, fontweight="bold", color=AZ)
    ax.text(x, y + 42, sub, ha="center", fontsize=10, color=GR)


def switch(x, y, nombre):
    ax.add_patch(Polygon([(x - 85, y), (x + 70, y), (x + 95, y + 22), (x - 60, y + 22)], fc="#4f8fc6", ec="#1b4f7a", lw=1.6))
    ax.add_patch(Rectangle((x - 85, y - 34), 155, 34, fc="#2f6fa3", ec="#1b4f7a", lw=1.6))
    ax.add_patch(Polygon([(x + 70, y), (x + 95, y + 22), (x + 95, y - 12), (x + 70, y - 34)], fc="#245b88", ec="#1b4f7a", lw=1.6))
    ax.text(x - 8, y - 17, nombre, ha="center", va="center", fontsize=12, color="white", fontweight="bold")


def servidor(x, y):
    ax.add_patch(Rectangle((x - 28, y - 50), 56, 96, fc="#3a5f86", ec="#1f3b57", lw=1.6))
    for k in range(4):
        ax.add_patch(Rectangle((x - 20, y + 30 - k * 20), 40, 10, fc="#a9c4df", ec="none"))


def pc(x, y):
    ax.add_patch(Rectangle((x - 40, y - 5), 80, 52, fc="#3a5f86", ec="#1f3b57", lw=1.6))
    ax.add_patch(Rectangle((x - 33, y + 2), 66, 38, fc="#cfe3f5", ec="none"))
    ax.add_patch(Rectangle((x - 8, y - 18), 16, 13, fc="#3a5f86"))
    ax.add_patch(Rectangle((x - 30, y - 26), 60, 8, fc="#3a5f86"))


def telefono(x, y):
    ax.add_patch(FancyBboxPatch((x - 18, y - 32), 36, 64, boxstyle="round,pad=0,rounding_size=6", fc="#263238", ec="#111"))
    ax.add_patch(Rectangle((x - 13, y - 22), 26, 46, fc="#90caf9"))


def ap(x, y):
    ax.add_patch(FancyBboxPatch((x - 45, y - 16), 90, 30, boxstyle="round,pad=0,rounding_size=8", fc="#3c86c2", ec="#1b4f7a", lw=1.6))
    for k, r in enumerate((26, 40, 54)):
        for s in (-1, 1):
            ax.add_patch(matplotlib.patches.Arc((x + s * 22, y + 14), r, r * 1.3, theta1=60 if s > 0 else 0, theta2=180 if s < 0 else 120,
                                                color="#1b4f7a", lw=2))
    ax.text(x, y - 2, "((·))", ha="center", va="center", color="white", fontsize=10, fontweight="bold")


def esp32(x, y):
    ax.add_patch(Rectangle((x - 22, y - 34), 44, 68, fc="#1b1b1b", ec="#000", lw=1.2))
    ax.add_patch(Rectangle((x - 15, y + 6), 30, 22, fc="#9e9e9e", ec="none"))
    ax.text(x, y + 17, "ESP32", ha="center", va="center", fontsize=6.5, color="white", fontweight="bold")
    for k in range(7):
        ax.add_patch(Rectangle((x - 26, y - 28 + k * 9), 4, 4, fc="#d4af37"))
        ax.add_patch(Rectangle((x + 22, y - 28 + k * 9), 4, 4, fc="#d4af37"))
    # caudalímetro
    ax.add_patch(Circle((x, y - 52), 11, fc="#212121", ec="#000"))
    ax.add_patch(Rectangle((x - 22, y - 56), 12, 8, fc="#424242"))
    ax.add_patch(Rectangle((x + 10, y - 56), 12, 8, fc="#424242"))


def nube(x, y, w, h):
    for dx, dy, r in ((0, 0, 0.42), (-0.28, -0.08, 0.3), (0.3, -0.06, 0.32), (-0.12, 0.18, 0.3), (0.16, 0.2, 0.28)):
        ax.add_patch(Ellipse((x + dx * w, y + dy * h), r * w * 1.2, r * h * 2.0, fc="#e3f2fd", ec="#90caf9", lw=1.5))


def linea(p, q, color, ls="-", lw=2.2, z=1):
    ax.plot([p[0], q[0]], [p[1], q[1]], color=color, ls=ls, lw=lw, zorder=z)


# ============================== título
ax.text(W / 2, H + 18, "AquaControl · Diseño de la red IoT (despliegue escalable propuesto)", ha="center", va="top",
        fontsize=19, fontweight="bold", color=AZ)

# ============================== columna izquierda
panel(15, 1040, 455, 160, GR, "TOPOLOGÍA")
for i, (c, ls, t) in enumerate([("#222", "-", "Enlace Ethernet (acceso)"), ("#222", "--", "Trunk 802.1Q (VLANs 10/20/30)"),
                                 ("#c62828", "-", "Enlace WAN hacia el ISP"), ("#e65100", ":", "Wi-Fi 2,4 GHz (VLAN 30 IoT)"),
                                 ("#6a1b9a", "-.", "Túnel HTTPS saliente (ngrok)")]):
    y = 1150 - i * 22
    ax.plot([35, 105], [y, y], color=c, ls=ls, lw=2.4)
    ax.text(118, y, t, va="center", fontsize=10)

panel(15, 840, 455, 190, VE, "VLANs Y REDES")
tabla(28, 985, ["VLAN", "Red IPv4", "Uso"], [
    [("10 ADMIN", V10), "192.168.10.0/24", "Servidor y administración"],
    [("20 USUARIOS", V20), "192.168.20.0/24", "Residentes (dashboard/app)"],
    [("30 IoT", V30), "192.168.30.0/24", "Nodos ESP32 (Wi-Fi)"],
    ["99 GESTIÓN", "192.168.99.0/24", "Gestión de switch y AP"],
], [105, 135, 190], VE)

panel(15, 545, 455, 285, NA, "SERVICIOS DEL SERVIDOR (VLAN 10)")
srv = [("Express :3000", "API REST /api + dashboard React"), ("SSE", "Tiempo real /api/stream"),
       ("Agente ngrok", "Túnel HTTPS saliente, dominio fijo"), ("Docker", "Despliegue (compose) del servidor"),
       ("LISTEN/NOTIFY", "Aviso de lecturas nuevas (Supabase)"), ("Router", "DHCP · DNS · NTP para las VLANs")]
for i, (a, b) in enumerate(srv):
    y = 780 - i * 37
    ax.add_patch(Circle((40, y), 9, fc=NA, ec="none"))
    ax.text(58, y, a, va="center", fontsize=10.5, fontweight="bold", color="#333")
    ax.text(200, y, b, va="center", fontsize=9.6, color="#333")

panel(15, 300, 455, 235, RO, "ACL IOT-IN (en G0/0.30 del router)")
acl = [("permit", "udp 192.168.30.0/24 → any eq 53, 123, 67/68"),
       ("permit", "tcp 192.168.30.0/24 → Internet eq 443"),
       ("deny", "ip 192.168.30.0/24 → 192.168.10.0/24"),
       ("deny", "ip 192.168.30.0/24 → 192.168.20.0/24"),
       ("deny", "ip any any  (log)")]
for i, (a, b) in enumerate(acl):
    y = 485 - i * 30
    ax.text(32, y, a.upper(), va="center", fontsize=10, fontweight="bold", color=VE if a == "permit" else RO, family="monospace")
    ax.text(110, y, b, va="center", fontsize=9.6, family="monospace")
ax.text(32, 325, "Los nodos solo salen por HTTPS a Supabase: no\npueden entrar a la red del servidor ni a los usuarios.",
        fontsize=9.3, color="#333", va="center")

panel(15, 60, 455, 230, MO, "QoS · PRIORIDAD EN LA SALIDA WAN")
tabla(28, 245, ["VLAN", "Tráfico", "Prioridad", "Reserva"], [
    [("30 IoT", V30), "Telemetría ESP32", ("ALTA", RO), "1 Mbps"],
    [("10 ADMIN", V10), "Servidor / ngrok / BD", ("MEDIA", NA), "10 Mbps"],
    [("20 USUARIOS", V20), "Navegación", ("BAJA", V20), "resto"],
], [100, 160, 80, 90], MO)
ax.text(32, 95, "Consumo IoT: ~1 KB cada 5 s por nodo → 20 nodos ≈ 32 kbps.\nSe prioriza por latencia, no por ancho de banda.", fontsize=9.3, va="center")

# ============================== topología central
CX = 1000
nube(CX + 150, 1075, 330, 120)
ax.text(CX + 150, 1100, "INTERNET", ha="center", fontsize=15, fontweight="bold", color=AZ)
ax.text(CX + 150, 1070, "Supabase (PostgreSQL + API REST)", ha="center", fontsize=10, color=GR)
ax.text(CX + 150, 1050, "*.supabase.co :443 · pooler :5432", ha="center", fontsize=9.5, color=GR)
nube(CX + 420, 930, 190, 85)
ax.text(CX + 420, 935, "ngrok", ha="center", fontsize=13, fontweight="bold", color=MO)
ax.text(CX + 420, 912, "<dominio>.ngrok-free.dev", ha="center", fontsize=8.8, color=GR)

router(CX - 90, 905, "R1 · Router de borde", "Gateway · NAT/PAT · DHCP · ACL · QoS")
linea((CX - 30, 915), (CX + 40, 1035), "#c62828", lw=3)
ax.text(CX + 55, 960, "G0/1 · WAN\nIP por DHCP del ISP", fontsize=10, color=RO)
ax.text(CX - 110, 830, "", fontsize=1)
ax.add_patch(FancyBboxPatch((CX + 90, 700), 330, 165, boxstyle="round,pad=0,rounding_size=6", ec=AZ, fc="#f4f8fd", lw=1.4))
ax.text(CX + 255, 850, "SUBINTERFACES R1 (G0/0 trunk)", ha="center", fontsize=10.5, fontweight="bold", color=AZ)
for i, (t, c) in enumerate([("G0/0.10  VLAN 10  192.168.10.1/24", V10), ("G0/0.20  VLAN 20  192.168.20.1/24", V20),
                            ("G0/0.30  VLAN 30  192.168.30.1/24", V30), ("G0/0.99  VLAN 99  192.168.99.1/24", GR)]):
    ax.text(CX + 102, 818 - i * 28, t, fontsize=9.6, color=c, fontweight="bold", family="monospace")
ax.text(CX + 102, 710, "DHCP: .100–.199 en cada VLAN", fontsize=9, color=GR)

switch(CX - 90, 640, "SW1 · L2")
linea((CX - 90, 845), (CX - 90, 662), "#222", ls="--", lw=2.6)
ax.text(CX - 82, 760, "G0/0 ↔ G0/1\nTrunk 802.1Q", fontsize=9.6, color=GR)
ax.text(CX - 330, 650, "Rapid-PVST+ · Port-Security\nBPDU Guard", ha="center", va="center", fontsize=9.6, color=GR)

# extremos del switch
SV = (CX - 410, 480); PCA = (CX - 235, 480); APX = (CX - 10, 505); TEL = (CX + 250, 505)
for p, c, txt in ((SV, V10, "Fa0/1 · VLAN 10"), (PCA, V10, "Fa0/2 · VLAN 10"), (APX, "#222", "Fa0/24 · Trunk 10/20/30"),
                  (TEL, V20, "Wi-Fi VLAN 20")):
    linea((CX - 90, 606), (p[0], p[1] + 55), c, ls="--" if p in (APX,) else ("-." if p == TEL else "-"), lw=2)
servidor(*SV)
ax.text(SV[0], SV[1] - 72, "SERVIDOR (VLAN 10)", ha="center", fontsize=10.5, fontweight="bold", color=V10)
ax.text(SV[0], SV[1] - 92, "192.168.10.20 (fija)\nExpress · ngrok · Docker", ha="center", va="top", fontsize=9.2)
pc(*PCA)
ax.text(PCA[0], PCA[1] - 52, "PC ADMIN (VLAN 10)", ha="center", fontsize=10.5, fontweight="bold", color=V10)
ax.text(PCA[0], PCA[1] - 72, "DHCP 192.168.10.100+\nPanel superadmin", ha="center", va="top", fontsize=9.2)
ap(*APX)
ax.text(APX[0], APX[1] - 40, "AP WI-FI", ha="center", fontsize=10.5, fontweight="bold", color=V30)
ax.text(APX[0], APX[1] - 60, "SSID AquaControl-IoT → VLAN 30\nSSID AquaControl-Usuarios → VLAN 20\nWPA2-PSK (AES) · 2,4 GHz", ha="center", va="top", fontsize=9)
telefono(*TEL)
ax.text(TEL[0], TEL[1] - 50, "USUARIOS (VLAN 20)", ha="center", fontsize=10.5, fontweight="bold", color=V20)
ax.text(TEL[0], TEL[1] - 70, "DHCP 192.168.20.100+\nDashboard web y app móvil", ha="center", va="top", fontsize=9.2)

# nodos IoT
ax.add_patch(FancyBboxPatch((CX - 470, 60), 880, 250, boxstyle="round,pad=0,rounding_size=10", ec=V30, fc="#fffaf5", lw=1.8, ls="--"))
ax.text(CX - 30, 290, "NODOS IoT AQUACONTROL (VLAN 30 · un nodo por punto de medición)", ha="center", fontsize=12.5,
        fontweight="bold", color=V30)
nodos = [("Nodo 01 (Depto 1A)", ".30.101"), ("Nodo 02 (Depto 1B)", ".30.102"), ("…", ""),
         ("Nodo 19 (Depto 5A)", ".30.119"), ("Nodo 20 (Depto 5B)", ".30.120")]
for i, (n, ip) in enumerate(nodos):
    x = CX - 380 + i * 175
    if n == "…":
        ax.text(x, 200, "· · ·", ha="center", fontsize=22, color=GR)
        continue
    esp32(x, 205)
    ax.text(x, 115, n, ha="center", fontsize=9.6, fontweight="bold")
    ax.text(x, 95, "DHCP 192.168" + ip, ha="center", fontsize=8.8, color=GR)
    ax.text(x, 77, "YF-S201 · válvula · LED", ha="center", fontsize=8.2, color=GR)
    ax.plot([x, APX[0]], [240, APX[1] - 125], color=V30, ls=":", lw=1.6)

# flujos numerados
def flujo(n, x, y, color):
    ax.add_patch(Circle((x, y), 13, fc=color, ec="white", lw=1.5, zorder=5))
    ax.text(x, y, str(n), ha="center", va="center", color="white", fontsize=10, fontweight="bold", zorder=6)
flujo(1, CX + 15, 1000, V30); flujo(2, CX - 160, 760, V10); flujo(3, CX + 300, 960, MO); flujo(4, TEL[0] + 40, 540, V20)

# ============================== columna derecha
RX = 1520
panel(RX, 905, 465, 295, AZ, "DIRECCIONAMIENTO IP")
tabla(RX + 12, 1150, ["Equipo", "Interfaz / IP", "Gateway"], [
    ["R1 WAN", "G0/1 · DHCP ISP", "ISP"],
    ["R1 VLAN 10/20/30", "192.168.x.1/24", "—"],
    ["Servidor", "192.168.10.20 fija", "192.168.10.1"],
    ["PC admin", "192.168.10.100+", "192.168.10.1"],
    ["Usuarios", "192.168.20.100+", "192.168.20.1"],
    ["Nodos ESP32", "192.168.30.101–.150", "192.168.30.1"],
    ["SW1 / AP (gestión)", "192.168.99.2 / .3", "192.168.99.1"],
], [150, 165, 125], AZ, fs=9)

panel(RX, 545, 465, 350, RO, "PROTOCOLOS Y TECNOLOGÍAS")
prot = ["Wi-Fi IEEE 802.11 b/g/n 2,4 GHz · WPA2-PSK (AES)",
        "VLANs IEEE 802.1Q · router-on-a-stick en R1",
        "DHCP, DNS y NTP para todas las VLANs",
        "NAT Overload (PAT) en R1 hacia Internet",
        "HTTPS (TLS 1.2/1.3) · HTTP/1.1 keep-alive en el ESP32",
        "API REST + JSON · Server-Sent Events (tiempo real)",
        "PostgreSQL con TLS (session pooler, IPv4)",
        "JWT para usuarios · token SHA-256 por nodo",
        "Rapid-PVST+ · Port-Security · BPDU Guard",
        "ACL IOT-IN: la VLAN IoT solo sale por 443",
        "Portal AP del ESP32 (192.168.4.1) para configurar"]
for i, t in enumerate(prot):
    ax.text(RX + 18, 850 - i * 26.5, "•  " + t, fontsize=9.6, va="center")

panel(RX, 300, 465, 235, VE, "FLUJOS DE COMUNICACIÓN")
fl = [(1, V30, "Nodo → Supabase: POST rpc/registrar_lecturas\n   cada 5 s por HTTPS 443 (no pasa por ngrok)"),
      (2, V10, "Servidor ↔ Supabase: SQL/TLS + LISTEN"),
      (3, MO, "Servidor → ngrok: túnel saliente, sin abrir\n   puertos en el router"),
      (4, V20, "Usuarios → ngrok → servidor: REST + SSE")]
yy = 485
for n, c, t in fl:
    flujo(n, RX + 30, yy, c)
    ax.text(RX + 52, yy, t, fontsize=9.5, va="top" if "\n" in t else "center")
    yy -= 48 if "\n" in t else 36

panel(RX, 60, 465, 230, NA, "TOLERANCIA A FALLOS")
tol = ["Sin Internet: el nodo guarda 120 lecturas (~10 min)",
       "El límite diario se decide en el ESP32 (sin red)",
       "Válvula NC: sin energía queda cerrada (fail-safe)",
       "Watchdog de 30 s en el nodo",
       "Reconexión Wi-Fi cada 10 s y HTTPS automática",
       "SSE y LISTEN se reconectan solos"]
for i, t in enumerate(tol):
    ax.text(RX + 18, 245 - i * 28, "✓  " + t, fontsize=9.6, va="center", color="#222")

# ============================== barra inferior
ax.add_patch(FancyBboxPatch((15, 8), W - 30, 42, boxstyle="round,pad=0,rounding_size=8", ec=MO, fc="#faf7fd", lw=1.5))
caract = ["Segmentación con VLANs", "IoT aislado por ACL", "NAT/PAT sin puertos abiertos", "Todo cifrado con TLS",
          "QoS para telemetría", "Escalable a N nodos", "Tiempo real (SSE)"]
for i, t in enumerate(caract):
    ax.text(40 + i * 280, 29, "◆ " + t, fontsize=10.5, va="center", color=MO, fontweight="bold")

fig.savefig(SAL, dpi=150, bbox_inches="tight", facecolor="white")
print("ok", SAL)
