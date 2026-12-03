// Chip propio de Wokwi: caudalímetro YF-S201 (efecto Hall).
//
// Igual que el sensor real, entrega en OUT un pulso cuadrado por vuelta del
// rotor, con frecuencia f (Hz) = 7,5 x Q (L/min), unos 450 pulsos por litro.
// - El caudal se elige con el control deslizante del chip (clic en el chip
//   durante la simulación).
// - AGUA representa la tubería: si la electroválvula está cerrada (AGUA en
//   bajo) no pasa agua y el rotor se detiene. Sin conectar, se asume abierta.
// - La pantalla dibuja el rotor girando y una barra con el caudal.

#include "wokwi-api.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define FACTOR_K 7.5f
#define CAUDAL_MAX 30.0f
#define ANCHO 64
#define ALTO 32
#define ESCALA 3          // cada pixel lógico se dibuja como un cuadro de 3x3

typedef struct {
  pin_t out;
  pin_t agua;
  uint32_t attr_caudal;
  timer_t timer_pulso;
  timer_t timer_pantalla;
  buffer_t pantalla;
  uint32_t ancho, alto;
  bool nivel;          // estado actual de OUT
  uint32_t vueltas;    // pulsos generados, para dibujar el rotor
  uint32_t pixeles[ANCHO * ALTO];
  uint32_t fila[ANCHO * ESCALA];
} chip_t;

static float caudal_actual(chip_t *chip) {
  if (pin_read(chip->agua) == LOW) return 0;   // válvula cerrada: no circula agua
  float q = attr_read_float(chip->attr_caudal);
  if (q < 0) q = 0;
  if (q > CAUDAL_MAX) q = CAUDAL_MAX;
  return q;
}

// Cada medio periodo cambia OUT; el siguiente medio periodo se recalcula con
// el caudal de ese momento, así el deslizante responde enseguida.
static void en_pulso(void *datos) {
  chip_t *chip = (chip_t *)datos;
  float f = caudal_actual(chip) * FACTOR_K;
  if (f < 0.5f) {
    chip->nivel = true;                  // en reposo la salida queda en alto (pull-up)
    pin_write(chip->out, HIGH);
    timer_start(chip->timer_pulso, 50000, false);   // revisar de nuevo en 50 ms
    return;
  }
  chip->nivel = !chip->nivel;
  pin_write(chip->out, chip->nivel ? HIGH : LOW);
  if (!chip->nivel) chip->vueltas++;     // un pulso por cada flanco de bajada
  uint32_t medio_periodo_us = (uint32_t)(500000.0f / f);
  timer_start(chip->timer_pulso, medio_periodo_us, false);
}

// --- Dibujo -------------------------------------------------------------------
#define RGBA(r, g, b) ((uint32_t)(r) | ((uint32_t)(g) << 8) | ((uint32_t)(b) << 16) | 0xFF000000u)

// Copia la imagen lógica a la pantalla del chip, ampliada ESCALA veces
static void publicar(chip_t *chip) {
  for (int y = 0; y < ALTO; y++) {
    for (int x = 0; x < ANCHO * ESCALA; x++) chip->fila[x] = chip->pixeles[y * ANCHO + x / ESCALA];
    for (int k = 0; k < ESCALA; k++)
      buffer_write(chip->pantalla, ((y * ESCALA + k) * ANCHO * ESCALA) * 4, chip->fila, sizeof(chip->fila));
  }
}


static void punto(chip_t *chip, int x, int y, uint32_t color) {
  if (x >= 0 && y >= 0 && x < ANCHO && y < ALTO) chip->pixeles[y * ANCHO + x] = color;
}

static void rect(chip_t *chip, int x0, int y0, int x1, int y1, uint32_t color) {
  for (int y = y0; y <= y1; y++)
    for (int x = x0; x <= x1; x++) punto(chip, x, y, color);
}

static void linea(chip_t *chip, int x0, int y0, int x1, int y1, uint32_t color) {
  int dx = abs(x1 - x0), dy = -abs(y1 - y0);
  int sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  while (1) {
    punto(chip, x0, y0, color);
    if (x0 == x1 && y0 == y1) break;
    int e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// Direcciones del aspa del rotor (8 posiciones), radio 11 px
static const int8_t ASPA[8][2] = {{11, 0}, {8, 8}, {0, 11}, {-8, 8}, {-11, 0}, {-8, -8}, {0, -11}, {8, -8}};

static void dibujar(void *datos) {
  chip_t *chip = (chip_t *)datos;
  float q = caudal_actual(chip);
  uint32_t fondo = RGBA(20, 24, 32);
  uint32_t agua = q > 0 ? RGBA(40, 140, 255) : RGBA(60, 70, 90);
  for (int i = 0; i < ANCHO * ALTO; i++) chip->pixeles[i] = fondo;

  // Cuerpo del sensor con el rotor
  rect(chip, 2, 2, 31, 29, RGBA(50, 55, 65));
  int cx = 16, cy = 15, k = chip->vueltas % 4;
  for (int a = 0; a < 2; a++) {
    int d = (k + a * 2) % 8;
    linea(chip, cx - ASPA[d][0], cy - ASPA[d][1], cx + ASPA[d][0], cy + ASPA[d][1], agua);
  }
  rect(chip, cx - 1, cy - 1, cx + 1, cy + 1, RGBA(230, 230, 230));

  // Barra de caudal (0 a 30 L/min)
  rect(chip, 38, 3, 58, 28, RGBA(45, 50, 60));
  int alto_barra = (int)(q / CAUDAL_MAX * 24.0f + 0.5f);
  uint32_t color = q > 8 ? RGBA(230, 60, 50) : q > 4 ? RGBA(240, 190, 40) : RGBA(60, 200, 90);
  if (alto_barra > 0) rect(chip, 40, 27 - alto_barra + 1, 56, 27, color);
  // marcas de 4 y 8 L/min (cambios de color del LED)
  for (int x = 36; x <= 60; x += 2) {
    punto(chip, x, 27 - (int)(4.0f / CAUDAL_MAX * 24.0f), RGBA(200, 200, 200));
    punto(chip, x, 27 - (int)(8.0f / CAUDAL_MAX * 24.0f), RGBA(200, 200, 200));
  }
  publicar(chip);
}

void chip_init(void) {
  chip_t *chip = malloc(sizeof(chip_t));
  memset(chip, 0, sizeof(chip_t));
  chip->out = pin_init("OUT", OUTPUT_HIGH);
  chip->agua = pin_init("AGUA", INPUT_PULLUP);
  chip->attr_caudal = attr_init_float("caudal", 0);
  chip->nivel = true;
  chip->pantalla = framebuffer_init(&chip->ancho, &chip->alto);

  const timer_config_t cfg_pulso = {.callback = en_pulso, .user_data = chip};
  chip->timer_pulso = timer_init(&cfg_pulso);
  timer_start(chip->timer_pulso, 50000, false);

  const timer_config_t cfg_pantalla = {.callback = dibujar, .user_data = chip};
  chip->timer_pantalla = timer_init(&cfg_pantalla);
  timer_start(chip->timer_pantalla, 100000, true);   // 10 cuadros por segundo
}
