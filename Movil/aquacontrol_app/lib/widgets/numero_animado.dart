import 'package:flutter/material.dart';

import '../utils/caudal.dart';

// Número que "corre" suavemente hasta el valor nuevo (como NumeroAnimado de la
// web). TweenAnimationBuilder anima desde lo que se estaba mostrando.
class NumeroAnimado extends StatelessWidget {
  final double valor;
  final int decimales;
  final TextStyle? estilo;

  const NumeroAnimado(this.valor, {super.key, this.decimales = 0, this.estilo});

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: valor, end: valor),
      duration: MediaQuery.of(context).disableAnimations ? Duration.zero : const Duration(milliseconds: 700),
      curve: Curves.easeOutCubic,
      builder: (_, v, _) => Text(numero(v, decimales), style: estilo),
    );
  }
}
