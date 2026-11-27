# AquaControl en Wokwi (fase 3)

Simulación del nodo con una representación propia para cada componente. Wokwi no trae caudalímetro ni electroválvula, así que se programaron dos **chips propios** (Custom Chips API, en C).

| Componente real | En Wokwi | Pines |
|---|---|---|
| Caudalímetro YF-S201 | Chip `yf-s201`: pulsos en OUT con f = 7,5 × Q. El caudal se elige con su deslizante (clic en el chip con la simulación andando). La pantalla muestra el rotor girando y una barra de caudal. | OUT → GPIO 27 |
| Electroválvula NC | Chip `electrovalvula`: bobina L/N. Energizada = abierta. La pantalla dibuja la tubería: obturador verde arriba = abierta, rojo cruzando el tubo = cerrada. | L ← NO del relé, N → GND |
| Tubería | Cable AGUA de la válvula al YF-S201: con la válvula cerrada no pasa agua y el rotor se detiene. | AGUA → AGUA |
| Módulo relé | Relé de Wokwi (COM a 5 V hace de fase de 220 VAC). | IN ← GPIO 26 |
| LED RGB | LED RGB de cátodo común + 3 resistencias de 220 Ω. | 25 / 33 / 32 |

## Cómo abrirlo

1. Entrar a https://wokwi.com/projects/new/micropython-esp32
2. Pegar [diagram.json](diagram.json) y [main.py](main.py) en sus pestañas.
3. Crear cuatro archivos nuevos (flecha ▾ junto a las pestañas → **New file...**) con estos nombres exactos y pegar su contenido:
   `yf-s201.chip.json`, `yf-s201.chip.c`, `electrovalvula.chip.json`, `electrovalvula.chip.c`.
   El nombre importa: la pieza `chip-yf-s201` del diagrama busca `yf-s201.chip.*`.
4. Play. Para guardarlo con un link propio hay que iniciar sesión en Wokwi y pulsar **Save**.

## Qué probar

- Clic en el chip YF-S201 y subir el caudal: la consola muestra el caudal y el volumen, y el LED se enciende de a poco, de verde a amarillo y a rojo (más de 8 L/min).
- Dejar correr el agua hasta 20 L: se alcanza el límite diario, el relé se apaga, la válvula pasa a rojo, el rotor del YF-S201 se detiene y el LED queda en rojo "respirando".

En el ESP32 real el relé es activo en bajo (`RELE_ACTIVO_EN_ALTO = False`); el de Wokwi se activa con HIGH.
