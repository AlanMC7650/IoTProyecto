# Copiar este archivo como config.py (config.py no se sube a GitHub).
# Es el mismo para todos los ESP32: no lleva Wi-Fi ni claves por dispositivo.

# Supabase -> Project Settings -> Data API (URL del proyecto)
SUPABASE_URL = "https://TU-PROYECTO.supabase.co"

# Supabase -> Project Settings -> API Keys -> clave "anon" / "publishable"
# (es la misma que SUPABASE_ANON_KEY de Back/.env)
SUPABASE_ANON_KEY = "pegar-aca-la-clave-anon"

# La mayoría de los módulos relé de 5 V se activan con 0 V en IN: dejar en False.
# Poner True solo si el relé hace lo contrario de lo que se pide.
RELE_ACTIVO_EN_ALTO = False
