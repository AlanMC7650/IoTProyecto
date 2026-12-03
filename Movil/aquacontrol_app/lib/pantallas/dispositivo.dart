import 'dart:async';

import 'package:flutter/material.dart';

import '../config.dart';
import '../modelos.dart';
import '../servicios/api.dart';
import '../servicios/tiempo_real.dart';
import '../tema.dart';
import '../widgets/grafica_caudal.dart';
import 'login.dart';

const _textoMotivo = {
  'fuga': 'Cerrada por una fuga sin confirmar',
  'manual': 'Cerrada desde la app o el dashboard',
  'limite': 'Cerrada: se alcanzó el límite diario',
};

const _textoEvento = {
  'FUGA': 'Fuga',
  'LIMITE': 'Límite',
  'FLUJO_CONTINUO': 'Flujo continuo',
  'VALVULA': 'Válvula',
};

// Un dispositivo en tiempo real: caudal, electroválvula y LED, igual que el
// dashboard web. Los datos iniciales se piden a la API y después todo llega
// solo por el WebSocket: el estado en vivo cada ~1 s y las lecturas cada 5 s.
class DispositivoPantalla extends StatefulWidget {
  final Dispositivo dispositivo;
  const DispositivoPantalla({super.key, required this.dispositivo});

  @override
  State<DispositivoPantalla> createState() => _DispositivoPantallaState();
}

class _DispositivoPantallaState extends State<DispositivoPantalla> {
  final _api = Api.instancia;
  late final int _id = widget.dispositivo.id;

  List<Lectura> _lecturas = [];
  Lectura? _ultima;
  EstadoVivo? _vivo;
  // Orden enviada que el ESP32 todavía no confirmó: true abrir, false cerrar
  bool? _ordenAbrir;
  DateTime? _ordenDesde;
  EstadoDispositivo? _estado;
  List<Evento> _eventos = [];
  bool _cargando = true;
  bool _conectado = false;
  bool _ocupado = false;
  String? _error;
  DateTime _ahora = DateTime.now();

  TiempoReal? _tiempoReal;
  Timer? _reloj;

  @override
  void initState() {
    super.initState();
    _cargar();
    var primeraConexion = true;
    _tiempoReal = TiempoReal(
      idDispositivo: _id,
      alRecibir: _alRecibir,
      alVivo: (vivo, estado) {
        if (!mounted) return;
        setState(() {
          _vivo = vivo;
          _estado = estado;
          if (_ordenAbrir != null && vivo.valvulaAbierta == _ordenAbrir) _ordenAbrir = null;
        });
      },
      alEstado: (estado) {
        if (!mounted) return;
        setState(() => _estado = estado);
        _api.eventos(_id).then((e) {
          if (mounted) setState(() => _eventos = e);
        }).catchError((_) {});
      },
      alConectar: () {
        if (!mounted) return;
        setState(() => _conectado = true);
        // Al reconectar se recarga, para traer lo que llegó mientras estuvo cortado
        if (!primeraConexion) _cargar();
        primeraConexion = false;
      },
      alDesconectar: () {
        if (mounted) setState(() => _conectado = false);
      },
    );
    // Reloj para pasar a "Desconectado" si dejan de llegar lecturas
    _reloj = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {
        _ahora = DateTime.now();
        // Si el ESP32 no confirma en 12 s, se deja de mostrar "Abriendo…"
        if (_ordenDesde != null && _ahora.difference(_ordenDesde!) > const Duration(seconds: 12)) _ordenAbrir = null;
      });
    });
  }

  @override
  void dispose() {
    _tiempoReal?.cerrar();
    _reloj?.cancel();
    super.dispose();
  }

  Future<void> _cargar() async {
    try {
      final resultados = await Future.wait([
        _api.lecturas(_id, DateTime.now().subtract(rangoGrafica)),
        _api.ultima(_id),
        _api.estado(_id),
        _api.eventos(_id),
      ]);
      if (!mounted) return;
      setState(() {
        _lecturas = resultados[0] as List<Lectura>;
        _ultima = resultados[1] as Lectura?;
        _estado = resultados[2] as EstadoDispositivo;
        _eventos = resultados[3] as List<Evento>;
        _error = null;
        _cargando = false;
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.mensaje;
          _cargando = false;
        });
      }
    }
  }

  void _alRecibir(MensajeTiempoReal m) {
    if (!mounted) return;
    final anterior = _estado;
    setState(() {
      _ultima = m.lectura;
      _estado = m.estado;
      // Las lecturas llegan en orden; se descartan las que ya quedaron fuera del rango
      final minimo = DateTime.now().subtract(rangoGrafica);
      _lecturas = [
        ..._lecturas.where((l) => l.fecha.isAfter(minimo) && l.fecha.isBefore(m.lectura.fecha)),
        m.lectura,
      ];
    });
    // Una fuga nueva, un límite o un cambio de motivo: refrescar los eventos
    if (anterior?.motivo != m.estado.motivo || anterior?.fugasPendientes != m.estado.fugasPendientes) {
      _api.eventos(_id).then((e) {
        if (mounted) setState(() => _eventos = e);
      }).catchError((_) {});
    }
  }

  Future<void> _accion(Future<void> Function() fn) async {
    setState(() {
      _ocupado = true;
      _error = null;
    });
    try {
      await fn();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    } finally {
      if (mounted) setState(() => _ocupado = false);
    }
  }

  // La orden va por el WebSocket (si está conectado) o por la API REST
  Future<void> _cambiarValvula(String modo) => _accion(() async {
        final tr = _tiempoReal;
        final estado = tr != null && tr.conectado ? await tr.valvula(modo) : await _api.cambiarValvula(_id, modo);
        final abrir = estado.valvula == 'abrir';
        if (mounted) {
          setState(() {
            _estado = estado;
            _ordenAbrir = _valvulaAbierta == abrir ? null : abrir;
            _ordenDesde = DateTime.now();
          });
        }
        final eventos = await _api.eventos(_id);
        if (mounted) setState(() => _eventos = eventos);
      });

  Future<void> _confirmarFuga() => _accion(() async {
        final estado = await _api.atenderFugas(_id);
        final eventos = await _api.eventos(_id);
        if (mounted) {
          setState(() {
            _estado = estado;
            _eventos = eventos;
          });
        }
      });

  Future<void> _editarLimite() async {
    final actual = _estado?.limiteDiarioL;
    final control = TextEditingController(text: actual == null ? '' : actual.toStringAsFixed(0));
    final resultado = await showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Límite diario'),
        content: TextField(
          controller: control,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(
            suffixText: 'L',
            helperText: 'Al llegar al límite, la válvula se cierra sola\n(en modo automático). Vacío = sin límite.',
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(c, control.text), child: const Text('Guardar')),
        ],
      ),
    );
    if (resultado == null) return;
    final texto = resultado.trim().replaceAll(',', '.');
    final litros = texto.isEmpty ? null : double.tryParse(texto);
    if (texto.isNotEmpty && (litros == null || litros <= 0)) {
      setState(() => _error = 'El límite tiene que ser un número de litros mayor a 0');
      return;
    }
    await _accion(() async {
      await _api.cambiarLimite(_id, litros);
      final estado = await _api.estado(_id);
      if (mounted) setState(() => _estado = estado);
    });
  }

  // Lo más reciente entre el pulso en vivo y la última lectura guardada
  bool get _vivoMasNuevo => _vivo != null && (_ultima == null || !_vivo!.fecha.isBefore(_ultima!.fecha));
  DateTime? get _ultimaFecha => _vivoMasNuevo ? _vivo!.fecha : _ultima?.fecha;
  bool get _enVivo => _ultimaFecha != null && _ahora.difference(_ultimaFecha!) < tiempoEnLinea;
  double get _caudal => _vivoMasNuevo ? _vivo!.caudal : (_ultima?.caudal ?? 0);
  bool? get _valvulaAbierta => _vivoMasNuevo ? _vivo!.valvulaAbierta : _ultima?.valvulaAbierta;
  String get _ledEstado => (_vivoMasNuevo ? _vivo!.ledEstado : _ultima?.ledEstado) ?? 'apagado';
  int get _ledBrillo => (_vivoMasNuevo ? _vivo!.ledBrillo : _ultima?.ledBrillo) ?? 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.dispositivo.nombre)),
      body: RefreshIndicator(
        onRefresh: _cargar,
        child: _cargando
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _hero(),
                  const SizedBox(height: 12),
                  if (_error != null) ...[MensajeError(_error!), const SizedBox(height: 12)],
                  _kpis(),
                  const SizedBox(height: 14),
                  _panelFlujo(),
                  _panelValvula(),
                  _panelLed(),
                  _panelEventos(),
                ],
              ),
      ),
    );
  }

  // Tarjeta principal: caudal en vivo sobre fondo azul oscuro (como el dashboard web)
  Widget _hero() {
    final estadoTexto = _enVivo
        ? 'ESP32 en línea'
        : _ultima == null
            ? 'Todavía no envió datos'
            : 'Desconectado · ${haceCuanto(_ultima!.fecha)}';
    return Container(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
            colors: [colorNavy, Color(0xFF1F4268)], begin: Alignment.topLeft, end: Alignment.bottomRight),
        borderRadius: BorderRadius.circular(18),
        boxShadow: [BoxShadow(color: colorNavy.withValues(alpha: 0.25), blurRadius: 16, offset: const Offset(0, 6))],
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, runSpacing: 6, children: [
          _chip(estadoTexto, _enVivo ? colorOk : colorTextoSuave, Icons.circle),
          _chip(_conectado ? 'WebSocket' : 'Reconectando…', _conectado ? colorAcento : colorTextoSuave,
              _conectado ? Icons.bolt : Icons.sync),
        ]),
        const SizedBox(height: 14),
        const Text('Caudal ahora', style: TextStyle(color: Colors.white70, fontSize: 13)),
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 250),
            child: Text(
              _enVivo ? _caudal.toStringAsFixed(1) : '—',
              key: ValueKey(_enVivo ? _caudal.toStringAsFixed(1) : '-'),
              style: const TextStyle(fontSize: 48, fontWeight: FontWeight.w800, color: Colors.white, height: 1.1),
            ),
          ),
          const Padding(
            padding: EdgeInsets.only(bottom: 9, left: 6),
            child: Text('L/min', style: TextStyle(color: Colors.white70, fontSize: 15)),
          ),
          const Spacer(),
          Icon(Icons.water_drop,
              size: 40, color: Colors.white.withValues(alpha: _enVivo && _caudal > 0.1 ? 0.9 : 0.25)),
        ]),
        const SizedBox(height: 4),
        Text(
          !_enVivo
              ? 'Sin conexión con el dispositivo'
              : _caudal < 0.1
                  ? 'No está pasando agua'
                  : _caudal > 8
                      ? 'Caudal alto'
                      : 'Pasando agua · se actualiza cada segundo',
          style: const TextStyle(color: Colors.white70, fontSize: 12),
        ),
      ]),
    );
  }

  Widget _chip(String texto, Color color, IconData icono) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(20)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icono, size: 11, color: color),
          const SizedBox(width: 5),
          Text(texto, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600)),
        ]),
      );

  // Fila de indicadores: consumo de hoy (anillo con % del límite) y válvula
  Widget _kpis() {
    final consumo = _estado?.consumoHoyL ?? 0;
    final limite = _estado?.limiteDiarioL;
    final avance = limite == null ? 0.0 : (consumo / limite).clamp(0.0, 1.0);
    final colorAvance = avance >= 1
        ? colorPeligro
        : avance >= 0.8
            ? colorAcento
            : colorPrimario;
    final abierta = _valvulaAbierta;
    return Row(children: [
      Expanded(
        child: _kpi(
          titulo: 'Consumo de hoy',
          valor: '${consumo.toStringAsFixed(1)} L',
          detalle: limite == null ? 'sin límite diario' : 'de ${limite.toStringAsFixed(0)} L',
          adorno: SizedBox(
            width: 44,
            height: 44,
            child: Stack(alignment: Alignment.center, children: [
              CircularProgressIndicator(
                value: limite == null ? 0 : avance,
                strokeWidth: 5,
                color: colorAvance,
                backgroundColor: const Color(0xFFE5E9F0),
              ),
              Text(limite == null ? '—' : '${(avance * 100).round()}%',
                  style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800)),
            ]),
          ),
        ),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: _kpi(
          titulo: 'Válvula',
          valor: !_enVivo || abierta == null ? '—' : (abierta ? 'Abierta' : 'Cerrada'),
          colorValor: !_enVivo || abierta == null ? null : (abierta ? colorOk : colorPeligro),
          detalle: _estado?.modo == 'auto' ? 'modo automático' : 'control manual',
          adorno: Icon(Icons.power_settings_new,
              size: 30,
              color: !_enVivo || abierta == null ? colorTextoSuave : (abierta ? colorOk : colorPeligro)),
        ),
      ),
    ]);
  }

  Widget _kpi(
      {required String titulo, required String valor, required String detalle, Color? colorValor, Widget? adorno}) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE7ECEB)),
      ),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(titulo, style: const TextStyle(fontSize: 11, color: colorTextoSuave, fontWeight: FontWeight.w600)),
            const SizedBox(height: 4),
            Text(valor, style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: colorValor)),
            Text(detalle, style: const TextStyle(fontSize: 10.5, color: colorTextoSuave)),
          ]),
        ),
        ?adorno,
      ]),
    );
  }

  Widget _tarjeta({required String titulo, String? etiqueta, Color colorEtiqueta = colorValvula, required List<Widget> hijos}) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(titulo, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            if (etiqueta != null) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                    color: colorEtiqueta.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(5)),
                child: Text(etiqueta,
                    style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: colorEtiqueta)),
              ),
            ],
          ]),
          const SizedBox(height: 12),
          ...hijos,
        ]),
      ),
    );
  }

  // --- Sensor de flujo YF-S201 ---
  Widget _panelFlujo() {
    final consumo = _estado?.consumoHoyL ?? 0;
    final limite = _estado?.limiteDiarioL;
    final avance = limite == null ? null : (consumo / limite).clamp(0.0, 1.0);
    return _tarjeta(titulo: 'Caudal · últimos 10 min', etiqueta: 'YF-S201', colorEtiqueta: colorPrimario, hijos: [
      Text(limite == null
          ? 'Hoy: ${consumo.toStringAsFixed(1)} L · sin límite diario'
          : 'Hoy: ${consumo.toStringAsFixed(1)} L de ${limite.toStringAsFixed(0)} L'),
      if (avance != null) ...[
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(5),
          child: LinearProgressIndicator(
            value: avance,
            minHeight: 8,
            color: avance >= 1 ? colorPeligro : colorPrimario,
            backgroundColor: const Color(0xFFE5E9F0),
          ),
        ),
      ],
      TextButton.icon(
        onPressed: _ocupado ? null : _editarLimite,
        icon: const Icon(Icons.speed, size: 18),
        label: Text(limite == null ? 'Definir límite diario' : 'Cambiar límite diario'),
        style: TextButton.styleFrom(padding: EdgeInsets.zero),
      ),
      const SizedBox(height: 6),
      GraficaCaudal(lecturas: _lecturas),
    ]);
  }

  // --- Electroválvula ---
  Widget _panelValvula() {
    final estado = _estado;
    // Lo que reportó el ESP32; si no está en línea, lo que debería hacer
    final bool? abierta = _enVivo && _valvulaAbierta != null
        ? _valvulaAbierta
        : estado == null
            ? null
            : estado.valvula == 'abrir';
    // Orden enviada y todavía no aplicada: "ABRIENDO…" / "CERRANDO…"
    final transicion = _enVivo && abierta != null && _ordenAbrir != null && abierta != _ordenAbrir;
    final motivo = estado?.motivo != null
        ? _textoMotivo[estado!.motivo]!
        : estado?.modo == 'abierta'
            ? 'Abierta manualmente'
            : 'Modo automático';
    final fugasPendientes = estado?.fugasPendientes ?? 0;

    return _tarjeta(titulo: 'Electroválvula', etiqueta: 'ACTUADOR', hijos: [
      Row(children: [
        AnimatedContainer(
          duration: const Duration(milliseconds: 300),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          decoration: BoxDecoration(
            color: abierta == null
                ? const Color(0xFFE5E9F0)
                : transicion
                    ? const Color(0xFFFFF3E0)
                    : (abierta ? colorOk : colorPeligro),
            borderRadius: BorderRadius.circular(30),
          ),
          child: Text(
            abierta == null
                ? 'SIN DATOS'
                : transicion
                    ? (_ordenAbrir! ? 'ABRIENDO…' : 'CERRANDO…')
                    : (abierta ? 'ABIERTA' : 'CERRADA'),
            style: TextStyle(
                color: abierta == null ? colorTextoSuave : (transicion ? const Color(0xFFB26A00) : Colors.white),
                fontWeight: FontWeight.w800,
                letterSpacing: 1),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(child: Text(motivo, style: const TextStyle(color: colorTextoSuave))),
      ]),
      if (transicion) ...[
        const SizedBox(height: 8),
        const Text('Orden enviada por WebSocket · el ESP32 la aplica en ~1 s',
            style: TextStyle(fontSize: 12, color: colorValvula)),
      ],
      if (fugasPendientes > 0) ...[
        const SizedBox(height: 10),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: const Color(0xFFFFEBEE), borderRadius: BorderRadius.circular(10)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Hay una fuga sin confirmar: la válvula no se abre hasta que la confirmes.',
                style: TextStyle(color: Color(0xFFC62828))),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _ocupado ? null : _confirmarFuga,
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC62828)),
              child: const Text('Ya revisé la fuga'),
            ),
          ]),
        ),
      ],
      const SizedBox(height: 12),
      SizedBox(
        width: double.infinity,
        child: SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'abierta', label: Text('Abrir'), icon: Icon(Icons.water_drop)),
            ButtonSegment(value: 'cerrada', label: Text('Cerrar'), icon: Icon(Icons.block)),
            ButtonSegment(value: 'auto', label: Text('Auto'), icon: Icon(Icons.autorenew)),
          ],
          selected: {estado?.modo ?? 'auto'},
          onSelectionChanged: _ocupado ? null : (s) => _cambiarValvula(s.first),
          style: SegmentedButton.styleFrom(selectedBackgroundColor: colorValvula.withValues(alpha: 0.18)),
        ),
      ),
    ]);
  }

  // --- LED RGB (gemelo digital) ---
  Widget _panelLed() {
    final estadoLed = _enVivo ? _ledEstado : 'apagado';
    final brillo = _enVivo ? _ledBrillo : 0;
    final color = coloresLed[estadoLed] ?? coloresLed['apagado']!;
    final intensidad = estadoLed == 'apagado' ? 0.0 : (brillo.clamp(20, 100) / 100);
    return _tarjeta(titulo: 'LED RGB', etiqueta: 'ACTUADOR', hijos: [
      Row(children: [
        AnimatedContainer(
          duration: const Duration(milliseconds: 500),
          width: 64,
          height: 64,
          margin: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: color.withValues(alpha: 0.25 + 0.75 * intensidad),
            boxShadow: [BoxShadow(color: color.withValues(alpha: 0.6 * intensidad), blurRadius: 22 * intensidad, spreadRadius: 3 * intensidad)],
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(_enVivo ? 'Brillo $brillo %' : 'Sin datos',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: estadoLed == 'apagado' ? colorTextoSuave : color)),
            const SizedBox(height: 4),
            Text(_enVivo ? (textosLed[estadoLed] ?? estadoLed) : 'El dispositivo no está enviando datos',
                style: const TextStyle(color: colorTextoSuave)),
          ]),
        ),
      ]),
    ]);
  }

  // --- Eventos ---
  Widget _panelEventos() {
    return _tarjeta(titulo: 'Eventos recientes', hijos: [
      if (_eventos.isEmpty)
        const Text('Sin eventos: no hubo límites alcanzados ni cambios de válvula.',
            style: TextStyle(color: colorTextoSuave)),
      ..._eventos.map((e) => Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                width: 92,
                padding: const EdgeInsets.symmetric(vertical: 3),
                decoration: BoxDecoration(
                  color: e.tipo == 'FUGA' ? const Color(0xFFFFEBEE) : const Color(0xFFEEF1F5),
                  borderRadius: BorderRadius.circular(5),
                ),
                child: Text(_textoEvento[e.tipo] ?? e.tipo,
                    textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(e.detalle ?? '', style: const TextStyle(fontSize: 13)),
                  Text(haceCuanto(e.fecha), style: const TextStyle(fontSize: 11, color: colorTextoSuave)),
                ]),
              ),
            ]),
          )),
    ]);
  }
}
