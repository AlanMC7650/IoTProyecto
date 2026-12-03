# Copiar este archivo como config.py (config.py no se sube a GitHub).
# Es el mismo para todos los ESP32: no lleva Wi-Fi ni claves por dispositivo.

# Supabase -> Project Settings -> Data API (URL del proyecto)
SUPABASE_URL = "https://TU-PROYECTO.supabase.co"

# Supabase -> Project Settings -> API Keys -> clave "anon" / "publishable"
# (es la misma que SUPABASE_ANON_KEY de Back/.env)
SUPABASE_ANON_KEY = "pegar-aca-la-clave-anon"

# Wi-Fi de respaldo (opcional). La red principal se elige en el portal
# (http://192.168.4.1) y se guarda en wifi.json. Si esa red no está al alcance,
# el ESP32 prueba estas, en orden. Solo redes de 2,4 GHz.
# Ejemplo: el hotspot del celular para presentar el proyecto fuera de casa.
WIFI_RESPALDO = [
    # ("NombreDelHotspot", "clave"),
]

# La mayoría de los módulos relé se activan con 0 V en IN: dejar en False.
# Poner True solo si el LED del relé se enciende al CERRAR y se apaga al ABRIR.
RELE_ACTIVO_EN_ALTO = False

# La electroválvula va en los bornes COM y NO del relé. Si el relé funciona bien
# (LED encendido = Abrir) pero el agua pasa con la válvula CERRADA, está en COM y NC:
# lo mejor es pasar el cable a NO (si se corta la luz, el agua queda cortada).
# Si no se puede recablear, poner True.
VALVULA_INVERTIDA = False

# Buzzer (GPIO 4): suena con caudal alto y al pasar el límite diario.
BUZZER = True                 # False para silenciarlo
BUZZER_PASIVO = False         # True si es pasivo (no suena con solo darle 3,3 V)
BUZZER_ACTIVO_EN_BAJO = False # True si suena todo el tiempo y se calla al alarmar
CAUDAL_ALARMA = 8.0           # L/min a partir de los cuales hace bip
