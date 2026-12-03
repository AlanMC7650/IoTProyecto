// Chip propio de Wokwi: electroválvula normalmente cerrada (NC).
//
// - L y N son los bornes de la bobina. En el circuito real van a 220 VAC a
//   través del contacto NO del relé; en Wokwi, L se conecta al NO del relé
//   (con COM a 5 V) y N a GND. Bobina energizada = válvula abierta. Sin
//   energía se cierra sola (fail-safe), como la válvula real.
// - AGUA representa el agua que sale aguas abajo: va al pin AGUA del chip
//   YF-S201, así al cerrar la válvula el caudalímetro deja de girar.
// - La pantalla dibuja la tubería con el agua y el obturador:
//   verde y levantado = ABIERTA, rojo atravesando el tubo = CERRADA.

#include "wokwi-api.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define ANCHO 96
#define ALTO 40
#define ESCALA 3          // cada pixel lógico se dibuja como un cuadro de 3x3

typedef struct {
  pin_t l;
  pin_t n;
  pin_t agua;
  timer_t timer;
  buffer_t pantalla;
  uint32_t ancho, alto;
  uint32_t fase;      // para animar el agua
  uint32_t pixeles[ANCHO * ALTO];
  uint32_t fila[ANCHO * ESCALA];
} chip_t;

#define RGBA(r, g, b) ((uint32_t)(r) | ((uint32_t)(g) << 8) | ((uint32_t)(b) << 16) | 0xFF000000u)

// Copia la imagen lógica a la pantalla del chip, ampliada ESCALA veces
static void publicar(chip_t *chip) {
  for (int y = 0; y < ALTO; y++) {
    for (int x = 0; x < ANCHO * ESCALA; x++) chip->fila[x] = chip->pixeles[y * ANCHO + x / ESCALA];
    for (int k = 0; k < ESCALA; k++)
      buffer_write(chip->pantalla, ((y * ESCALA + k) * ANCHO * ESCALA) * 4, chip->fila, sizeof(chip->fila));
  }
}


static bool abierta(chip_t *chip) {
  // Hay corriente en la bobina si L está en alto y N en bajo
  return pin_read(chip->l) == HIGH && pin_read(chip->n) == LOW;
}

static void rect(chip_t *chip, int x0, int y0, int x1, int y1, uint32_t color) {
  for (int y = y0; y <= y1; y++)
    for (int x = x0; x <= x1; x++)
      if (x >= 0 && y >= 0 && x < ANCHO && y < ALTO) chip->pixeles[y * ANCHO + x] = color;
}

static void actualizar(chip_t *chip) {
  bool ab = abierta(chip);
  pin_write(chip->agua, ab ? HIGH : LOW);

  uint32_t fondo = RGBA(20, 24, 32), tubo = RGBA(120, 125, 135);
  uint32_t agua = RGBA(40, 140, 255), agua2 = RGBA(110, 190, 255);
  for (int i = 0; i < ANCHO * ALTO; i++) chip->pixeles[i] = fondo;

  // Tubería horizontal
  rect(chip, 0, 18, ANCHO - 1, 19, tubo);
  rect(chip, 0, 30, ANCHO - 1, 31, tubo);
  // Agua: siempre a la entrada (izquierda); a la salida solo si está abierta
  int fin = ab ? ANCHO - 1 : 43;
  for (int x = 0; x <= fin; x++) {
    uint32_t c = ((x + chip->fase) % 12 < 3 && ab) ? agua2 : agua;
    rect(chip, x, 20, x, 29, c);
  }
  // Cuerpo de la válvula y bobina
  rect(chip, 40, 2, 55, 9, RGBA(90, 95, 110));
  rect(chip, 42, 10, 53, 17, RGBA(70, 75, 90));
  if (ab) {
    rect(chip, 44, 11, 51, 16, RGBA(60, 200, 90));      // obturador arriba, en verde
    rect(chip, 41, 3, 54, 8, RGBA(60, 200, 90));        // bobina energizada
  } else {
    rect(chip, 44, 18, 51, 31, RGBA(230, 60, 50));      // obturador corta el tubo
  }
  publicar(chip);
}

static void en_timer(void *datos) {
  chip_t *chip = (chip_t *)datos;
  chip->fase = (chip->fase + 11) % 12;   // el agua se desplaza hacia la derecha
  actualizar(chip);
}

static void en_cambio(void *datos, pin_t pin, uint32_t valor) {
  actualizar((chip_t *)datos);
}

void chip_init(void) {
  chip_t *chip = malloc(sizeof(chip_t));
  memset(chip, 0, sizeof(chip_t));
  chip->l = pin_init("L", INPUT_PULLDOWN);    // contacto del relé abierto = sin energía
  chip->n = pin_init("N", INPUT_PULLDOWN);
  chip->agua = pin_init("AGUA", OUTPUT_LOW);
  chip->pantalla = framebuffer_init(&chip->ancho, &chip->alto);

  const pin_watch_config_t cfg_pin = {.edge = BOTH, .pin_change = en_cambio, .user_data = chip};
  pin_watch(chip->l, &cfg_pin);
  pin_watch(chip->n, &cfg_pin);

  const timer_config_t cfg = {.callback = en_timer, .user_data = chip};
  chip->timer = timer_init(&cfg);
  timer_start(chip->timer, 100000, true);
  actualizar(chip);
}
