import 'package:flutter/material.dart';

import '../modelos.dart';
import '../servicios/api.dart';
import '../tema.dart';

// Interruptor del modo simulación (igual que SimulacionSwitch de la web).
// Al activarlo, el servidor le crea a cada usuario que entre un ESP32 virtual
// que manda datos. Es para todo el servidor, no solo para este teléfono.
class SimulacionSwitch extends StatefulWidget {
  const SimulacionSwitch({super.key});

  @override
  State<SimulacionSwitch> createState() => _SimulacionSwitchState();
}

class _SimulacionSwitchState extends State<SimulacionSwitch> {
  EstadoSimulacion? _estado;
  bool _cambiando = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _consultar();
  }

  Future<void> _consultar() async {
    try {
      final e = await Api.instancia.simulacion();
      if (mounted) setState(() => _estado = e);
    } on ApiException {
      if (mounted) setState(() => _error = 'No se pudo consultar el servidor');
    }
  }

  Future<void> _alternar() async {
    final actual = _estado;
    if (actual == null || _cambiando) return;
    setState(() {
      _cambiando = true;
      _error = null;
    });
    try {
      final e = await Api.instancia.cambiarSimulacion(!actual.activa);
      if (mounted) setState(() => _estado = e);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    } finally {
      if (mounted) setState(() => _cambiando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = _estado;
    // Si el servidor no responde se deja un aviso para poder reintentar
    if (e != null && !e.permitida) return const SizedBox.shrink();
    final activa = e?.activa ?? false;

    return AnimatedContainer(
      duration: const Duration(milliseconds: 300),
      padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        color: activa ? const Color(0x1F2BB5A5) : const Color(0x0DFFFFFF),
        border: Border.all(color: activa ? const Color(0x662BB5A5) : colorBorde),
      ),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Modo simulación', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
            const SizedBox(height: 2),
            Text(
              e == null
                  ? (_error == null ? 'Consultando...' : 'Tocá para reintentar')
                  : activa
                      ? 'Activa: al entrar verás un ESP32 virtual enviando datos'
                      : 'Apagada: solo se ven los dispositivos reales',
              style: const TextStyle(fontSize: 12, color: colorTextoSecundario),
            ),
            if (_error != null)
              Text(_error!, style: const TextStyle(fontSize: 12, color: colorPeligroTexto)),
          ]),
        ),
        const SizedBox(width: 8),
        if (_cambiando)
          const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4))
        else if (e == null && _error != null)
          IconButton(onPressed: _consultar, icon: const Icon(Icons.refresh), tooltip: 'Reintentar')
        else
          Switch(
            value: activa,
            onChanged: e == null ? null : (_) => _alternar(),
            activeThumbColor: Colors.white,
            activeTrackColor: colorPrimario,
          ),
      ]),
    );
  }
}

// Chip "Simulación activa" para la parte de arriba de la lista de dispositivos
class ChipSimulacion extends StatelessWidget {
  const ChipSimulacion({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: const Color(0x1F2BB5A5),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0x662BB5A5)),
      ),
      child: const Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(Icons.circle, size: 8, color: colorOk),
        SizedBox(width: 6),
        Text('Simulación activa', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: colorOk)),
      ]),
    );
  }
}
