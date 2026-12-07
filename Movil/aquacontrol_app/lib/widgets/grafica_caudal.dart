import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../tema.dart';
import '../utils/caudal.dart';

class PuntoCaudal {
  final DateTime fecha;
  final double caudal; // L/min
  const PuntoCaudal(this.fecha, this.caudal);
}

// Caudal en tiempo real (mL/s), igual que GraficaCaudal de la web: la ventana
// avanza sola, la punta de la línea se desliza hasta cada valor nuevo y se
// marcan el máximo, el promedio y el umbral de caudal alto. Si entre dos puntos
// pasa más de [hueco] (el dispositivo estuvo desconectado), la línea se corta.
class GraficaCaudal extends StatefulWidget {
  final List<PuntoCaudal> puntos;
  final Duration ventana;
  final bool enVivo;
  final double? umbral; // L/min
  final Duration hueco;
  final double alto;
  final String sinDatos;

  const GraficaCaudal({
    super.key,
    required this.puntos,
    required this.ventana,
    required this.enVivo,
    this.umbral,
    this.hueco = const Duration(seconds: 30),
    this.alto = 230,
    this.sinDatos = 'Sin lecturas en este rango',
  });

  @override
  State<GraficaCaudal> createState() => _GraficaCaudalState();
}

class _GraficaCaudalState extends State<GraficaCaudal> with SingleTickerProviderStateMixin {
  static const _msSinDatos = 4000;
  static const _msTransicion = 700;

  late final Ticker _ticker;
  Duration _ultimoFotograma = Duration.zero;

  // Diferencia entre el reloj del servidor y el del teléfono (suavizada)
  double? _desfase;
  // Transición de la punta de la línea hasta el último valor
  double _desde = 0, _hasta = 0;
  int _inicio = 0;
  DateTime? _ultimaFecha;
  double? _tope;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_alFotograma)..start();
    _alCambiarPuntos();
  }

  @override
  void didUpdateWidget(GraficaCaudal viejo) {
    super.didUpdateWidget(viejo);
    if (viejo.ventana != widget.ventana) _tope = null;
    _alCambiarPuntos();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  // 30 cuadros por segundo en las ventanas cortas, 4 en las largas
  void _alFotograma(Duration transcurrido) {
    if (widget.puntos.isEmpty) return;
    final fps = widget.ventana <= const Duration(minutes: 10) ? 30 : 4;
    if ((transcurrido - _ultimoFotograma).inMicroseconds < 1e6 / fps) return;
    _ultimoFotograma = transcurrido;
    setState(() {});
  }

  void _alCambiarPuntos() {
    if (widget.puntos.isEmpty) return;
    final ultimo = widget.puntos.last;
    if (ultimo.fecha == _ultimaFecha) return;
    final ahora = DateTime.now().millisecondsSinceEpoch;
    final candidato = (ultimo.fecha.millisecondsSinceEpoch - ahora).toDouble();
    _desfase = _desfase == null ? candidato : _desfase! * 0.8 + candidato * 0.2;
    final valor = aMlS(ultimo.caudal);
    _desde = _ultimaFecha == null ? valor : _valorCabeza(ahora);
    _hasta = valor;
    _inicio = ahora;
    _ultimaFecha = ultimo.fecha;
  }

  double _valorCabeza(int ahora) {
    final k = ((ahora - _inicio) / _msTransicion).clamp(0.0, 1.0);
    return _desde + (_hasta - _desde) * Curves.easeOutCubic.transform(k);
  }

  @override
  Widget build(BuildContext context) {
    final puntos = widget.puntos;
    if (puntos.isEmpty) {
      return SizedBox(
        height: widget.alto * 0.7,
        child: Center(child: Text(widget.sinDatos, style: const TextStyle(color: colorTextoSuave))),
      );
    }

    final ahoraLocal = DateTime.now().millisecondsSinceEpoch;
    final ultimo = puntos.last;
    final tUltimo = ultimo.fecha.millisecondsSinceEpoch;
    // "Ahora" en el reloj del servidor: el borde derecho de la gráfica
    final derecha = math.max(ahoraLocal + (_desfase ?? 0), tUltimo.toDouble());
    final ventanaS = widget.ventana.inMilliseconds / 1000;
    final cabezaActiva = widget.enVivo && derecha - tUltimo < _msSinDatos;
    final valorFinal = cabezaActiva ? _valorCabeza(ahoraLocal) : aMlS(ultimo.caudal);

    // x = segundos respecto de "ahora" (negativo hacia la izquierda)
    double x(int t) => (t - derecha) / 1000;
    final margen = ventanaS * 0.05;
    final spots = <FlSpot>[];
    for (var i = 0; i < puntos.length; i++) {
      final p = puntos[i];
      final t = p.fecha.millisecondsSinceEpoch;
      if (x(t) < -ventanaS - margen) continue;
      final esUltimo = i == puntos.length - 1;
      if (spots.isNotEmpty && i > 0 && p.fecha.difference(puntos[i - 1].fecha) > widget.hueco) {
        spots.add(FlSpot.nullSpot);
      }
      spots.add(esUltimo && cabezaActiva ? FlSpot(0, valorFinal) : FlSpot(x(t), aMlS(p.caudal)));
    }

    final visibles = spots.where((s) => !s.isNull() && s.x >= -ventanaS).toList();
    FlSpot? maximo;
    for (final s in visibles) {
      if (maximo == null || s.y > maximo.y) maximo = s;
    }
    final promedio = visibles.isEmpty ? 0.0 : visibles.map((s) => s.y).reduce((a, b) => a + b) / visibles.length;
    final ultimoSpot = spots.lastWhere((s) => !s.isNull(), orElse: () => FlSpot.nullSpot);

    // Techo del eje Y en pasos de 25 mL/s, que se acomoda suavemente
    final umbralMl = widget.umbral == null ? null : aMlS(widget.umbral!);
    final objetivo = math.max(25.0, ((math.max(maximo?.y ?? 0, (umbralMl ?? 0) * 0.5) * 1.2) / 25).ceil() * 25.0);
    _tope = _tope == null ? objetivo : _tope! + (objetivo - _tope!) * 0.12;
    final tope = _tope!;

    final relativas = widget.ventana <= const Duration(minutes: 10);
    final paso = widget.ventana <= const Duration(minutes: 1)
        ? 10.0
        : relativas
            ? 120.0
            : widget.ventana <= const Duration(hours: 1)
                ? 600.0
                : 14400.0;
    String etiquetaX(double v) {
      if (v > -0.5) return 'ahora';
      if (relativas) {
        final s = (-v).round();
        return s < 60 ? 'hace $s s' : 'hace ${(s / 60).round()} min';
      }
      final f = DateTime.fromMillisecondsSinceEpoch((derecha + v * 1000).round());
      String dos(int n) => n.toString().padLeft(2, '0');
      return '${dos(f.hour)}:${dos(f.minute)}';
    }

    final barra = LineChartBarData(
      spots: spots,
      isCurved: true,
      curveSmoothness: 0.25,
      preventCurveOverShooting: true,
      gradient: const LinearGradient(colors: [Color(0xFF1F8FB0), colorCianClaro]),
      barWidth: 2.6,
      belowBarData: BarAreaData(
        show: true,
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [colorCaudal.withValues(alpha: 0.45), colorCaudal.withValues(alpha: 0)],
        ),
      ),
      dotData: FlDotData(
        show: true,
        checkToShowDot: (s, _) => s == ultimoSpot || (s == maximo && maximo!.y > 0),
        getDotPainter: (s, _, _, _) => s == ultimoSpot
            ? FlDotCirclePainter(radius: cabezaActiva ? 6 : 5, color: colorCaudal, strokeWidth: 2, strokeColor: colorFondo)
            : FlDotCirclePainter(radius: 4, color: colorFondo, strokeWidth: 2, strokeColor: colorAcento),
      ),
    );

    final etiquetas = <LineBarSpot>[
      if (!ultimoSpot.isNull()) LineBarSpot(barra, 0, ultimoSpot),
      if (maximo != null && maximo.y > 0 && maximo != ultimoSpot) LineBarSpot(barra, 0, maximo),
    ];

    return SizedBox(
      height: widget.alto,
      child: LineChart(
        LineChartData(
          minX: -ventanaS,
          maxX: 0,
          minY: 0,
          maxY: tope,
          clipData: const FlClipData(top: false, bottom: true, left: true, right: false),
          lineBarsData: [barra],
          showingTooltipIndicators: [ShowingTooltipIndicators(etiquetas)],
          lineTouchData: LineTouchData(
            enabled: true,
            handleBuiltInTouches: false,
            getTouchedSpotIndicator: (_, indices) => indices.map((_) => null).toList(),
            touchTooltipData: LineTouchTooltipData(
              getTooltipColor: (_) => Colors.transparent,
              tooltipPadding: EdgeInsets.zero,
              tooltipMargin: 6,
              fitInsideHorizontally: true,
              fitInsideVertically: true,
              getTooltipItems: (spots) => spots.map((s) {
                final esMaximo = s.x == maximo?.x && s.y == maximo?.y && maximo != ultimoSpot;
                return LineTooltipItem(
                  esMaximo ? 'máx ${numero(s.y)}' : '${numero(s.y)} mL/s',
                  TextStyle(
                    color: esMaximo ? colorAcento : colorCianClaro,
                    fontSize: esMaximo ? 11 : 12,
                    fontWeight: FontWeight.w800,
                  ),
                );
              }).toList(),
            ),
          ),
          extraLinesData: ExtraLinesData(horizontalLines: [
            if (visibles.length > 1)
              HorizontalLine(
                y: promedio,
                color: colorTextoSuave,
                strokeWidth: 1,
                dashArray: [4, 4],
                label: HorizontalLineLabel(
                  show: true,
                  alignment: Alignment.bottomLeft,
                  style: const TextStyle(color: colorTextoSuave, fontSize: 10),
                  labelResolver: (_) => 'promedio ${numero(promedio)}',
                ),
              ),
            if (umbralMl != null && umbralMl <= tope)
              HorizontalLine(
                y: umbralMl,
                color: colorAcento,
                strokeWidth: 1,
                dashArray: [5, 4],
                label: HorizontalLineLabel(
                  show: true,
                  alignment: Alignment.topLeft,
                  style: const TextStyle(color: colorAcento, fontSize: 10),
                  labelResolver: (_) => 'caudal alto',
                ),
              ),
          ]),
          gridData: FlGridData(
            drawVerticalLine: false,
            horizontalInterval: tope > 150 ? 50 : 25,
            getDrawingHorizontalLine: (_) => const FlLine(color: Color(0x147DF9FF), strokeWidth: 1),
          ),
          borderData: FlBorderData(show: false),
          titlesData: FlTitlesData(
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            leftTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 36,
                interval: tope > 150 ? 50 : 25,
                getTitlesWidget: (v, meta) => v > tope - 1 && v != meta.max
                    ? const SizedBox.shrink()
                    : Text(v.toStringAsFixed(0), style: const TextStyle(fontSize: 10, color: colorTextoSuave)),
              ),
            ),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 22,
                interval: paso,
                getTitlesWidget: (v, meta) {
                  // Solo las marcas exactas (fl_chart también dibuja los extremos)
                  final exacta = (v / paso - (v / paso).round()).abs() < 0.001;
                  if (!exacta) return const SizedBox.shrink();
                  return SideTitleWidget(
                    meta: meta,
                    child: Text(etiquetaX(v), style: const TextStyle(fontSize: 9.5, color: colorTextoSuave)),
                  );
                },
              ),
            ),
          ),
        ),
        duration: Duration.zero,
      ),
    );
  }
}
