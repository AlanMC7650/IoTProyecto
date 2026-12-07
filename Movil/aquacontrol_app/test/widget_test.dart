import 'package:flutter_test/flutter_test.dart';

import 'package:aquacontrol/modelos.dart';
import 'package:aquacontrol/pantallas/registro.dart';
import 'package:aquacontrol/utils/caudal.dart';

void main() {
  test('los decimales llegan como texto (API) o como número (tiempo real)', () {
    expect(aDouble('6.333'), 6.333);
    expect(aDouble(6.333), 6.333);
    expect(aDouble(null), isNull);
  });

  test('una lectura del tiempo real se interpreta bien', () {
    final m = MensajeTiempoReal.desdeJson({
      'id_dispositivo': 33,
      'lectura': {
        'caudal_lmin': 6.4, 'volumen_l': 1.2, 'pulsos': 240, 'nivel_agua': 200, 'fuga': false,
        'valvula_abierta': true, 'led_estado': 'amarillo', 'led_brillo': 62,
        'fecha_medicion': '2026-10-18T15:00:00.000Z',
      },
      'estado': {
        'valvula': 'abrir', 'motivo': null, 'modo': 'auto', 'limite_diario_l': null,
        'consumo_hoy_l': 12.5, 'fugas_pendientes': 0,
      },
    });
    expect(m.lectura.caudal, 6.4);
    expect(m.lectura.ledEstado, 'amarillo');
    expect(m.estado.consumoHoyL, 12.5);
  });

  test('el caudal se pasa a mL/s y se compara con un vaso, como en la web', () {
    expect(aMlS(6), closeTo(100, 1e-9));
    expect(textoVaso(0.5), 'No está pasando agua');
    expect(textoVaso(100, corto: true), '≈ 1 vaso cada 2,5 s');
    expect(textoVaso(1), '≈ 1 vaso de agua (250 mL) cada 4,2 min');
    expect(formatoVolumen(0.25), '250 mL');
    expect(formatoVolumen(1234.5), '1.234,5 L');
  });

  test('fuerza de la contraseña igual que el registro web', () {
    expect(fuerzaPassword('abc'), 0);
    expect(fuerzaPassword('abcdef'), 1);
    expect(fuerzaPassword('Abcdefghij'), 3);
    expect(fuerzaPassword('Abcdefghi1!'), 4);
  });

  test('el resumen suma las lecturas del tiempo real', () {
    final r = Resumen.desdeJson({
      'cantidad_lecturas': 1, 'caudal_promedio': '2', 'caudal_maximo': '2',
      'litros_consumidos': '1', 'minutos_valvula_cerrada': 0,
    });
    final l = Lectura.desdeJson({
      'fecha_medicion': '2026-12-06T10:00:00.000Z', 'caudal_lmin': 4, 'volumen_l': 1, 'pulsos': 450,
    });
    final s = r.sumar(l, 450);
    expect(s.cantidadLecturas, 2);
    expect(s.caudalPromedio, 3);
    expect(s.caudalMaximo, 4);
    expect(s.litrosConsumidos, 2);
  });
}
