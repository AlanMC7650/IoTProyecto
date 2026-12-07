import 'dart:math' as math;

import 'package:flutter/material.dart';

// Logo de AquaControl: una gota de vidrio con agua que ondula y burbujas que
// suben, igual que Front/src/components/GotaAnimada.tsx.
class GotaAnimada extends StatefulWidget {
  final double tamano;
  const GotaAnimada({super.key, this.tamano = 64});

  @override
  State<GotaAnimada> createState() => _GotaAnimadaState();
}

class _GotaAnimadaState extends State<GotaAnimada> with SingleTickerProviderStateMixin {
  late final AnimationController _control =
      AnimationController(vsync: this, duration: const Duration(seconds: 4))..repeat();

  @override
  void dispose() {
    _control.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final sinMovimiento = MediaQuery.of(context).disableAnimations;
    return SizedBox.square(
      dimension: widget.tamano,
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _control,
          builder: (_, _) => CustomPaint(painter: _PintorGota(sinMovimiento ? 0 : _control.value)),
        ),
      ),
    );
  }
}

class _PintorGota extends CustomPainter {
  final double t; // 0..1
  _PintorGota(this.t);

  static Path _forma() => Path()
    ..moveTo(12, 1.5)
    ..relativeCubicTo(-3.4, 4.4, -7, 8.4, -7, 12.3)
    ..arcToPoint(const Offset(19, 13.8), radius: const Radius.circular(7), clockwise: false)
    ..relativeCubicTo(0, -3.9, -3.6, -7.9, -7, -12.3)
    ..close();

  Path _ola(double base, double amplitud, double fase) {
    final p = Path()..moveTo(0, 24);
    for (double x = 0; x <= 24; x += 0.5) {
      p.lineTo(x, base + math.sin((x / 6) * math.pi + fase) * amplitud);
    }
    return p
      ..lineTo(24, 24)
      ..close();
  }

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24, size.height / 24);
    final forma = _forma();
    final fase = t * 2 * math.pi;
    // Nivel que sube y baja un poco
    final nivel = 12.0 + math.sin(fase) * 0.6;

    // Vidrio
    canvas.drawPath(forma, Paint()..color = const Color(0x2648CAE4));

    canvas.save();
    canvas.clipPath(forma);
    canvas.drawPath(_ola(nivel - 1, 0.8, -fase * 2), Paint()..color = const Color(0x8048CAE4));
    canvas.drawPath(
      _ola(nivel + 0.5, 0.8, fase * 2),
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFF7DF9FF), Color(0xFF0077B6)],
        ).createShader(const Rect.fromLTWH(0, 10, 24, 12)),
    );
    // Burbujas que suben
    final burbuja = Paint()..color = const Color(0xB3FFFFFF);
    for (final (x, r, desfase) in [(9.0, 0.9, 0.0), (14.0, 0.6, 0.4), (12.0, 0.5, 0.7)]) {
      final k = (t + desfase) % 1;
      canvas.drawCircle(Offset(x, 20 - k * 7), r, burbuja..color = Color.fromRGBO(255, 255, 255, 0.7 * (1 - k)));
    }
    canvas.restore();

    // Borde y brillo
    canvas.drawPath(
      forma,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..color = const Color(0xCC9BEFFF),
    );
    canvas.drawPath(
      Path()
        ..moveTo(8.6, 12.5)
        ..cubicTo(8.8, 10.9, 9.6, 9.5, 10.6, 8.1),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..strokeCap = StrokeCap.round
        ..color = const Color(0xB3FFFFFF),
    );
  }

  @override
  bool shouldRepaint(_PintorGota viejo) => viejo.t != t;
}
