import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../tema.dart';

// Tarjeta que se abre y se cierra tocando el título; recuerda cómo la dejaste
// (igual que TarjetaPlegable de la web, que lo guarda en localStorage).
class TarjetaPlegable extends StatefulWidget {
  final String id;
  final String titulo;
  final String? subtitulo;
  final Widget? resumen;
  final Widget child;

  const TarjetaPlegable({
    super.key,
    required this.id,
    required this.titulo,
    this.subtitulo,
    this.resumen,
    required this.child,
  });

  @override
  State<TarjetaPlegable> createState() => _TarjetaPlegableState();
}

class _TarjetaPlegableState extends State<TarjetaPlegable> {
  bool _abierta = true;
  String get _clave => 'tarjeta-plegada:${widget.id}';

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((prefs) {
      if (mounted && prefs.getBool(_clave) == true) setState(() => _abierta = false);
    });
  }

  Future<void> _alternar() async {
    setState(() => _abierta = !_abierta);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_clave, !_abierta);
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: _alternar,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(widget.titulo, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  if (widget.subtitulo != null) ...[
                    const SizedBox(height: 2),
                    Text(widget.subtitulo!, style: const TextStyle(fontSize: 12, color: colorTextoSuave)),
                  ],
                  if (widget.resumen != null) ...[
                    const SizedBox(height: 6),
                    DefaultTextStyle.merge(
                      style: const TextStyle(fontSize: 12.5, color: colorTextoSecundario),
                      child: widget.resumen!,
                    ),
                  ],
                ]),
              ),
              AnimatedRotation(
                turns: _abierta ? 0.5 : 0,
                duration: const Duration(milliseconds: 250),
                child: const Icon(Icons.expand_more, color: colorTextoSecundario),
              ),
            ]),
          ),
        ),
        AnimatedCrossFade(
          firstChild: Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 14), child: widget.child),
          secondChild: const SizedBox(width: double.infinity),
          crossFadeState: _abierta ? CrossFadeState.showFirst : CrossFadeState.showSecond,
          duration: const Duration(milliseconds: 280),
          sizeCurve: Curves.easeOutCubic,
        ),
      ]),
    );
  }
}
