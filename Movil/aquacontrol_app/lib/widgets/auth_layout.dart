import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../tema.dart';
import 'gota_animada.dart';

// Diseño común del login y del registro (como AuthLayout de la web): arriba la
// presentación con la gota, las funciones y unas olas animadas; abajo la tarjeta.
class AuthLayout extends StatelessWidget {
  final String titulo;
  final String descripcion;
  final Widget tarjeta;

  const AuthLayout({super.key, required this.titulo, required this.descripcion, required this.tarjeta});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: FondoAgua(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 460),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  _Presentacion(titulo: titulo, descripcion: descripcion),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
                      decoration: decoracionVidrio(radio: 24, borde: colorBordeFuerte),
                      child: tarjeta,
                    ),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Presentacion extends StatelessWidget {
  final String titulo;
  final String descripcion;
  const _Presentacion({required this.titulo, required this.descripcion});

  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      const Positioned.fill(child: _Olas()),
      Padding(
        padding: const EdgeInsets.fromLTRB(22, 18, 22, 46),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: const Color(0x1F48CAE4),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0x407DF9FF)),
              ),
              child: const GotaAnimada(tamano: 30),
            ),
            const SizedBox(width: 10),
            const Flexible(
              child: Text('AquaControl',
                  overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            ),
          ]),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: const Color(0x1F48CAE4),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0x337DF9FF)),
            ),
            child: const Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(Icons.circle, size: 8, color: colorOk),
              SizedBox(width: 6),
              Flexible(
                child: Text('Sistema IoT en tiempo real', style: TextStyle(fontSize: 12, color: Color(0xFF9BEFFF))),
              ),
            ]),
          ),
          const SizedBox(height: 12),
          Text(titulo,
              style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, height: 1.15, letterSpacing: -0.3)),
          const SizedBox(height: 8),
          Text(descripcion, style: const TextStyle(color: colorTextoSecundario, height: 1.45)),
          const SizedBox(height: 14),
          const Wrap(spacing: 8, runSpacing: 8, children: [
            _Funcion(Icons.show_chart, 'Caudal en vivo cada segundo'),
            _Funcion(Icons.power_settings_new, 'Control remoto de la válvula'),
            _Funcion(Icons.warning_amber_rounded, 'Límite diario y alertas de fugas'),
          ]),
          const SizedBox(height: 16),
          const Wrap(runSpacing: 8, children: [
            _Dato('~1 s', 'respuesta'),
            _Dato('24/7', 'monitoreo'),
            _Dato('TLS', 'cifrado'),
          ]),
        ]),
      ),
    ]);
  }
}

class _Funcion extends StatelessWidget {
  final IconData icono;
  final String texto;
  const _Funcion(this.icono, this.texto);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(color: const Color(0x0DFFFFFF), borderRadius: BorderRadius.circular(10)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icono, size: 15, color: colorCianClaro),
        const SizedBox(width: 6),
        Flexible(child: Text(texto, style: const TextStyle(fontSize: 12, color: colorTexto))),
      ]),
    );
  }
}

class _Dato extends StatelessWidget {
  final String valor;
  final String etiqueta;
  const _Dato(this.valor, this.etiqueta);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 26),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(valor, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.white)),
        Text(etiqueta, style: const TextStyle(fontSize: 11, color: colorTextoSuave)),
      ]),
    );
  }
}

// Dos olas que se desplazan al pie de la presentación
class _Olas extends StatefulWidget {
  const _Olas();

  @override
  State<_Olas> createState() => _OlasState();
}

class _OlasState extends State<_Olas> with SingleTickerProviderStateMixin {
  late final AnimationController _control =
      AnimationController(vsync: this, duration: const Duration(seconds: 9))..repeat();

  @override
  void dispose() {
    _control.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final quieto = MediaQuery.of(context).disableAnimations;
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: _control,
        builder: (_, _) => CustomPaint(painter: _PintorOlas(quieto ? 0 : _control.value)),
      ),
    );
  }
}

class _PintorOlas extends CustomPainter {
  final double t;
  _PintorOlas(this.t);

  @override
  void paint(Canvas canvas, Size size) {
    void ola(double base, double amplitud, double largo, double fase, Color color) {
      final p = Path()..moveTo(0, size.height);
      for (double x = 0; x <= size.width; x += 4) {
        p.lineTo(x, size.height - base + math.sin((x / largo) * 2 * math.pi + fase) * amplitud);
      }
      p
        ..lineTo(size.width, size.height)
        ..close();
      canvas.drawPath(p, Paint()..color = color);
    }

    final fase = t * 2 * math.pi;
    ola(30, 7, size.width * 0.6, fase, const Color(0x1A48CAE4));
    ola(20, 6, size.width * 0.45, -fase + 1.2, const Color(0x262BB5A5));
  }

  @override
  bool shouldRepaint(_PintorOlas viejo) => viejo.t != t;
}

// Encabezado de la tarjeta: gota grande con ondas y título
class AuthCardHead extends StatelessWidget {
  final String titulo;
  final String subtitulo;
  const AuthCardHead({super.key, required this.titulo, required this.subtitulo});

  @override
  Widget build(BuildContext context) {
    return Column(children: [
      Container(
        width: 72,
        height: 72,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: const Color(0x1448CAE4),
          border: Border.all(color: const Color(0x337DF9FF)),
          boxShadow: const [BoxShadow(color: Color(0x3348CAE4), blurRadius: 24)],
        ),
        child: const Center(child: GotaAnimada(tamano: 50)),
      ),
      const SizedBox(height: 12),
      Text(titulo, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
      const SizedBox(height: 4),
      Text(subtitulo, textAlign: TextAlign.center, style: const TextStyle(color: colorTextoSecundario)),
    ]);
  }
}

// Separador con texto: "──── ¿Primera vez aquí? ────"
class DivisorTexto extends StatelessWidget {
  final String texto;
  const DivisorTexto(this.texto, {super.key});

  @override
  Widget build(BuildContext context) {
    return Row(children: [
      const Expanded(child: Divider(color: colorBordeFuerte)),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10),
        child: Text(texto, style: const TextStyle(fontSize: 12, color: colorTextoSuave)),
      ),
      const Expanded(child: Divider(color: colorBordeFuerte)),
    ]);
  }
}

// Botón con borde para la acción secundaria (registrarse / iniciar sesión)
class BotonSecundario extends StatelessWidget {
  final String texto;
  final VoidCallback? onPressed;
  const BotonSecundario(this.texto, {super.key, this.onPressed});

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        foregroundColor: const Color(0xFF9BEFFF),
        side: const BorderSide(color: colorBordeFuerte),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      child: Text(texto, style: const TextStyle(fontWeight: FontWeight.w700)),
    );
  }
}

class PieSeguro extends StatelessWidget {
  final String texto;
  const PieSeguro(this.texto, {super.key});

  @override
  Widget build(BuildContext context) {
    return Row(mainAxisAlignment: MainAxisAlignment.center, children: [
      const Icon(Icons.shield_outlined, size: 14, color: colorTextoSuave),
      const SizedBox(width: 6),
      Flexible(child: Text(texto, style: const TextStyle(fontSize: 11.5, color: colorTextoSuave))),
    ]);
  }
}
