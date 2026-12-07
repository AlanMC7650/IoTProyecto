import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../tema.dart';
import '../utils/caudal.dart';

class BarraConsumo {
  final String etiqueta;
  final double litros;
  final bool actual; // hora o día en curso: va en naranja
  const BarraConsumo(this.etiqueta, this.litros, {this.actual = false});
}

// Barras de consumo (por hora o por día) con degradado, el valor arriba de cada
// barra y la línea del promedio, igual que BarrasConsumo de la web.
class BarrasConsumo extends StatelessWidget {
  final List<BarraConsumo> datos;
  final double? promedio;
  final double alto;
  // Cada cuántas barras se escribe la etiqueta de abajo (24 horas no entran todas)
  final int cadaEtiqueta;

  const BarrasConsumo({super.key, required this.datos, this.promedio, this.alto = 210, this.cadaEtiqueta = 1});

  @override
  Widget build(BuildContext context) {
    final maximo = datos.fold<double>(0, (m, d) => d.litros > m ? d.litros : m);
    final tope = maximo <= 0 ? 1.0 : maximo * 1.25;
    // Con muchas barras los números no entran: se escriben solo si son pocas
    final conValores = datos.length <= 10;

    return SizedBox(
      height: alto,
      child: BarChart(
        BarChartData(
          maxY: tope,
          minY: 0,
          alignment: BarChartAlignment.spaceAround,
          barGroups: [
            for (var i = 0; i < datos.length; i++)
              BarChartGroupData(
                x: i,
                showingTooltipIndicators: conValores && datos[i].litros > 0 ? [0] : const [],
                barRods: [
                  BarChartRodData(
                    toY: datos[i].litros,
                    width: datos.length > 12 ? 8 : 22,
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(6), bottom: Radius.circular(2)),
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: datos[i].actual
                          ? const [Color(0xFFFFC58A), Color(0xE6E8853A)]
                          : const [Color(0xFF5EE6D5), Color(0xD91C8C9E)],
                    ),
                  ),
                ],
              ),
          ],
          barTouchData: BarTouchData(
            enabled: !conValores,
            handleBuiltInTouches: !conValores,
            touchTooltipData: BarTouchTooltipData(
              getTooltipColor: (_) => conValores ? Colors.transparent : colorSuperficie,
              tooltipPadding: conValores ? EdgeInsets.zero : const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              tooltipMargin: 4,
              fitInsideHorizontally: true,
              getTooltipItem: (grupo, _, vara, _) => BarTooltipItem(
                conValores ? numero(vara.toY, 1) : '${datos[grupo.x].etiqueta}\n${formatoVolumen(vara.toY)}',
                TextStyle(
                  color: conValores ? const Color(0xFFCFE8F2) : colorTexto,
                  fontSize: conValores ? 10 : 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          extraLinesData: ExtraLinesData(horizontalLines: [
            if (promedio != null && promedio! > 0)
              HorizontalLine(
                y: promedio!,
                color: colorTextoSecundario,
                strokeWidth: 1,
                dashArray: [4, 4],
                label: HorizontalLineLabel(
                  show: true,
                  alignment: Alignment.topLeft,
                  style: const TextStyle(color: colorTextoSecundario, fontSize: 10),
                  labelResolver: (_) => 'promedio ${numero(promedio!, 1)} L',
                ),
              ),
          ]),
          gridData: FlGridData(
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => const FlLine(color: Color(0x147DF9FF), strokeWidth: 1),
          ),
          borderData: FlBorderData(show: false),
          titlesData: FlTitlesData(
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            leftTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 34,
                getTitlesWidget: (v, meta) => v == meta.max
                    ? const SizedBox.shrink()
                    : Text(numero(v, v < 10 && v != v.roundToDouble() ? 1 : 0),
                        style: const TextStyle(fontSize: 10, color: colorTextoSuave)),
              ),
            ),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 22,
                getTitlesWidget: (v, meta) {
                  final i = v.toInt();
                  final ultima = i == datos.length - 1;
                  if (i < 0 || i >= datos.length || (!ultima && (datos.length - 1 - i) % cadaEtiqueta != 0)) {
                    return const SizedBox.shrink();
                  }
                  return SideTitleWidget(
                    meta: meta,
                    child: Text(
                      datos[i].etiqueta,
                      style: TextStyle(
                        fontSize: 10,
                        color: datos[i].actual ? colorAcento : colorTextoSuave,
                        fontWeight: datos[i].actual ? FontWeight.w700 : FontWeight.w400,
                      ),
                    ),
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
