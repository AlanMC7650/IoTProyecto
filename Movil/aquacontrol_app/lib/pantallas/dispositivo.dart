import 'dart:async';

import 'package:flutter/material.dart';

import '../config.dart';
import '../modelos.dart';
import '../servicios/api.dart';
import '../servicios/tiempo_real.dart';
import '../tema.dart';
import '../utils/caudal.dart';
import '../widgets/barras_consumo.dart';
import '../widgets/grafica_caudal.dart';
import '../widgets/numero_animado.dart';
import '../widgets/tarjeta_plegable.dart';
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

// Rangos de la gráfica, iguales a los de la web
enum _Rango {
  m1('1 min', Duration(minutes: 1), 'el último minuto'),
  m10('10 min', Duration(minutes: 10), 'los últimos 10 min'),
  h1('1 h', Duration(hours: 1), 'la última hora'),
  h24('24 h', Duration(hours: 24), 'las últimas 24 h');

  final String etiqueta;
  final Duration duracion;
  final String texto;
  const _Rango(this.etiqueta, this.duracion, this.texto);
}

// Hasta 30 minutos se dibuja cada lectura (y cada pulso en vivo). En rangos
// más largos el Back promedia por intervalos para no mandar miles de puntos.
const _sinAgruparHasta = Duration(minutes: 30);
const _maxPuntos = 400;
const _intervalosS = [10, 30, 60, 120, 300, 600, 1800, 3600, 7200, 21600, 86400];
// Caudal a partir del cual el LED se pone rojo (igual que ESP32/main.py)
const _caudalAlto = 8.0;
const _diasHistorial = 7;
const _horaMs = 3600 * 1000;
const _maxPuntosVivos = 180;
const _diasSemana = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

int? _intervaloPara(Duration d) {
  if (d <= _sinAgruparHasta) return null;
  final segundos = d.inSeconds;
  return _intervalosS.firstWhere((i) => segundos / i <= _maxPuntos, orElse: () => _intervalosS.last);
}

int _inicioHora(int ms) => (ms ~/ _horaMs) * _horaMs;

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
  late final double _pulsosPorLitro = widget.dispositivo.pulsosPorLitro;

  _Rango _rango = _Rango.m1;
  // Lecturas guardadas del rango (agrupadas si el rango es largo)
  List<PuntoCaudal> _puntos = [];
  // Pulsos en vivo (uno por segundo), solo en rangos cortos
  List<PuntoCaudal> _puntosVivos = [];
  Resumen? _resumen;
  // Litros por hora de los últimos 7 días: inicio de la hora (ms) -> litros
  Map<int, double> _consumo = {};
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
  // Para descartar respuestas de un rango que ya no está elegido
  int _pedido = 0;

  TiempoReal? _tiempoReal;
  Timer? _reloj;
  Timer? _refresco;

  bool get _agrupado => _rango.duracion > _sinAgruparHasta;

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
          if (!_agrupado) {
            final p = PuntoCaudal(vivo.fecha, vivo.caudal);
            final previos = _puntosVivos.where((x) => x.fecha.isBefore(p.fecha)).toList();
            _puntosVivos = [
              ...previos.skip(previos.length > _maxPuntosVivos ? previos.length - _maxPuntosVivos : 0),
              p,
            ];
          }
        });
      },
      alEstado: (estado) {
        if (!mounted) return;
        setState(() => _estado = estado);
        _recargarEventos();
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
    // Resumen, eventos y consumo histórico se recalculan cada minuto
    _refresco = Timer.periodic(const Duration(minutes: 1), (_) => _cargarResumen());
  }

  @override
  void dispose() {
    _tiempoReal?.cerrar();
    _reloj?.cancel();
    _refresco?.cancel();
    super.dispose();
  }

  Future<Map<int, double>> _pedirConsumo() async {
    final desde = DateTime.fromMillisecondsSinceEpoch(
        _inicioHora(DateTime.now().millisecondsSinceEpoch) - _diasHistorial * 24 * _horaMs);
    final filas = await _api.lecturas(_id, desde, agruparS: 3600);
    return {for (final f in filas) _inicioHora(f.fecha.millisecondsSinceEpoch): f.pulsos / _pulsosPorLitro};
  }

  Future<void> _cargar() async {
    final pedido = ++_pedido;
    final rango = _rango;
    final desde = DateTime.now().subtract(rango.duracion);
    try {
      final r = await Future.wait([
        _api.lecturas(_id, desde, agruparS: _intervaloPara(rango.duracion)),
        _api.ultima(_id),
        _api.estado(_id),
        _api.eventos(_id),
        _api.resumen(_id, desde),
        _pedirConsumo(),
      ]);
      if (!mounted || pedido != _pedido) return;
      setState(() {
        _puntos = (r[0] as List<Lectura>).map((l) => PuntoCaudal(l.fecha, l.caudal)).toList();
        _ultima = r[1] as Lectura?;
        _estado = r[2] as EstadoDispositivo;
        _eventos = r[3] as List<Evento>;
        _resumen = r[4] as Resumen;
        _consumo = r[5] as Map<int, double>;
        _error = null;
        _cargando = false;
      });
    } on ApiException catch (e) {
      if (mounted && pedido == _pedido) {
        setState(() {
          _error = e.mensaje;
          _cargando = false;
        });
      }
    }
  }

  Future<void> _cargarResumen() async {
    final rango = _rango;
    try {
      final r = await Future.wait([
        _api.resumen(_id, DateTime.now().subtract(rango.duracion)),
        _api.eventos(_id),
        _api.estado(_id),
        _pedirConsumo(),
      ]);
      if (!mounted || rango != _rango) return;
      setState(() {
        _resumen = r[0] as Resumen;
        _eventos = r[1] as List<Evento>;
        _estado = r[2] as EstadoDispositivo;
        _consumo = r[3] as Map<int, double>;
      });
    } on ApiException {
      // Se reintenta en el próximo minuto
    }
  }

  void _recargarEventos() {
    _api.eventos(_id).then((e) {
      if (mounted) setState(() => _eventos = e);
    }).catchError((_) {});
  }

  void _cambiarRango(_Rango r) {
    if (r == _rango) return;
    setState(() {
      _rango = r;
      _puntos = [];
      _puntosVivos = [];
      _resumen = null;
    });
    _cargar();
  }

  void _alRecibir(MensajeTiempoReal m) {
    if (!mounted) return;
    final anterior = _estado;
    final l = m.lectura;
    setState(() {
      _ultima = l;
      _estado = m.estado;
      // En los rangos cortos se agrega la lectura y se descartan las que quedaron fuera
      if (!_agrupado) {
        final minimo = DateTime.now().subtract(_rango.duracion);
        _puntos = [
          ..._puntos.where((p) => p.fecha.isAfter(minimo) && p.fecha.isBefore(l.fecha)),
          PuntoCaudal(l.fecha, l.caudal),
        ];
      }
      _resumen = _resumen?.sumar(l, _pulsosPorLitro);
      final hora = _inicioHora(l.fecha.millisecondsSinceEpoch);
      _consumo = {..._consumo, hora: (_consumo[hora] ?? 0) + l.pulsos / _pulsosPorLitro};
    });
    // Una fuga nueva, un límite o un cambio de motivo: refrescar los eventos
    if (anterior?.motivo != m.estado.motivo || anterior?.fugasPendientes != m.estado.fugasPendientes) {
      _recargarEventos();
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
  double get _mlAhora => _enVivo ? aMlS(_caudal) : 0;
  bool? get _valvulaAbierta => _vivoMasNuevo ? _vivo!.valvulaAbierta : _ultima?.valvulaAbierta;
  String get _ledEstado => (_vivoMasNuevo ? _vivo!.ledEstado : _ultima?.ledEstado) ?? 'apagado';
  int get _ledBrillo => (_vivoMasNuevo ? _vivo!.ledBrillo : _ultima?.ledBrillo) ?? 0;

  // Donde hay pulsos en vivo (uno por segundo) se usan esos; antes, las
  // lecturas guardadas (una cada 5 s). Así la línea no "salta".
  List<PuntoCaudal> get _puntosGrafica {
    if (_puntosVivos.isEmpty) return _puntos;
    final desde = _puntosVivos.first.fecha;
    return [..._puntos.where((p) => p.fecha.isBefore(desde)), ..._puntosVivos];
  }

  List<BarraConsumo> _porHora() {
    final actual = _inicioHora(_ahora.millisecondsSinceEpoch);
    return List.generate(24, (i) {
      final t = actual - (23 - i) * _horaMs;
      final hora = DateTime.fromMillisecondsSinceEpoch(t).hour.toString().padLeft(2, '0');
      return BarraConsumo('${hora}h', _consumo[t] ?? 0, actual: t == actual);
    });
  }

  List<BarraConsumo> _porDia() {
    final hoy = DateTime(_ahora.year, _ahora.month, _ahora.day);
    final dias = List.generate(_diasHistorial, (i) => DateTime(hoy.year, hoy.month, hoy.day - (_diasHistorial - 1 - i)));
    return List.generate(dias.length, (i) {
      final desde = dias[i].millisecondsSinceEpoch;
      final hasta = i == dias.length - 1 ? 1 << 62 : dias[i + 1].millisecondsSinceEpoch;
      var litros = 0.0;
      _consumo.forEach((t, l) {
        if (t >= desde && t < hasta) litros += l;
      });
      final esHoy = i == dias.length - 1;
      final d = dias[i];
      return BarraConsumo(esHoy ? 'Hoy' : '${_diasSemana[d.weekday - 1]} ${d.day.toString().padLeft(2, '0')}', litros,
          actual: esHoy);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.dispositivo.nombre, style: const TextStyle(fontWeight: FontWeight.w700))),
      body: FondoAgua(
        child: RefreshIndicator(
          onRefresh: _cargar,
          child: _cargando
              ? const Center(child: CircularProgressIndicator())
              : _contenido(),
        ),
      ),
    );
  }

  Widget _contenido() {
    final porHora = _porHora();
    final porDia = _porDia();
    final horasCompletas = porHora.where((h) => !h.actual).toList();
    final promedioHora =
        horasCompletas.isEmpty ? 0.0 : horasCompletas.fold<double>(0, (s, h) => s + h.litros) / horasCompletas.length;
    final total24h = porHora.fold<double>(0, (s, h) => s + h.litros);
    final totalSemana = porDia.fold<double>(0, (s, d) => s + d.litros);
    final diasConConsumo = porDia.where((d) => !d.actual && d.litros > 0).toList();
    final promedioDiario =
        diasConConsumo.isEmpty ? 0.0 : diasConConsumo.fold<double>(0, (s, d) => s + d.litros) / diasConConsumo.length;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        _hero(),
        const SizedBox(height: 12),
        if (_error != null) ...[MensajeError(_error!), const SizedBox(height: 12)],
        _kpis(totalSemana, promedioDiario),
        const SizedBox(height: 14),
        _panelCaudal(),
        _panelLimite(),
        TarjetaPlegable(
          id: 'consumo-hora',
          titulo: 'Consumo por hora',
          subtitulo: 'Litros en cada hora de las últimas 24 h · ■ hora actual',
          resumen: Text.rich(TextSpan(children: [
            const TextSpan(text: 'Total 24 h: '),
            TextSpan(text: formatoVolumen(total24h), style: const TextStyle(fontWeight: FontWeight.w800, color: colorTexto)),
          ])),
          child: BarrasConsumo(datos: porHora, promedio: promedioHora, cadaEtiqueta: 4),
        ),
        _panelValvula(),
        TarjetaPlegable(
          id: 'consumo-dia',
          titulo: 'Consumo por día',
          subtitulo: 'Últimos $_diasHistorial días · litros',
          resumen: Text.rich(TextSpan(children: [
            const TextSpan(text: 'Total 7 días: '),
            TextSpan(
                text: formatoVolumen(totalSemana), style: const TextStyle(fontWeight: FontWeight.w800, color: colorTexto)),
          ])),
          child: BarrasConsumo(datos: porDia, promedio: promedioDiario, alto: 220),
        ),
        _panelLed(),
        _panelEventos(),
      ],
    );
  }

  // Tarjeta principal: caudal en vivo en mL/s (como la KPI destacada de la web)
  Widget _hero() {
    final estadoTexto = _enVivo
        ? 'ESP32 en línea'
        : _ultima == null
            ? 'Todavía no envió datos'
            : 'Desconectado · ${haceCuanto(_ultima!.fecha)}';
    final corriendo = _enVivo && _mlAhora >= 1;
    return Container(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF0E5A6E), Color(0xFF12808A), Color(0xFF2BB5A5)],
          stops: [0, 0.6, 1],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0x597DF9FF)),
        boxShadow: const [BoxShadow(color: Color(0x5912808A), blurRadius: 30, offset: Offset(0, 12))],
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, runSpacing: 6, children: [
          _chip(estadoTexto, _enVivo ? colorOk : const Color(0xFFB8D4DE), Icons.circle),
          _chip(_conectado ? 'WebSocket' : 'Reconectando…', _conectado ? colorAcento : const Color(0xFFB8D4DE),
              _conectado ? Icons.bolt : Icons.sync),
        ]),
        const SizedBox(height: 14),
        const Text('Caudal ahora', style: TextStyle(color: Colors.white70, fontSize: 13)),
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          if (_enVivo)
            NumeroAnimado(_mlAhora,
                estilo: const TextStyle(fontSize: 48, fontWeight: FontWeight.w800, color: Colors.white, height: 1.1))
          else
            const Text('—', style: TextStyle(fontSize: 48, fontWeight: FontWeight.w800, color: Colors.white, height: 1.1)),
          const Padding(
            padding: EdgeInsets.only(bottom: 9, left: 6),
            child: Text('mL/s', style: TextStyle(color: Colors.white70, fontSize: 15)),
          ),
          const Spacer(),
          AnimatedOpacity(
            opacity: corriendo ? 0.95 : 0.3,
            duration: const Duration(milliseconds: 400),
            child: const Icon(Icons.water_drop, size: 40, color: Colors.white),
          ),
        ]),
        const SizedBox(height: 4),
        Text(
          !_enVivo
              ? 'Sin conexión con el dispositivo'
              : _caudal > _caudalAlto
                  ? 'Caudal alto'
                  : textoVaso(_mlAhora, corto: true),
          style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w600),
        ),
      ]),
    );
  }

  Widget _chip(String texto, Color color, IconData icono) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
        decoration: BoxDecoration(color: const Color(0x33041622), borderRadius: BorderRadius.circular(20)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icono, size: 11, color: color),
          const SizedBox(width: 5),
          Text(texto, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600)),
        ]),
      );

  // Indicadores: consumo de hoy, últimos 7 días, máximo del rango y válvula
  Widget _kpis(double totalSemana, double promedioDiario) {
    final consumo = _estado?.consumoHoyL ?? 0;
    final limite = _estado?.limiteDiarioL;
    final avance = limite == null ? 0.0 : (consumo / limite).clamp(0.0, 1.0);
    final colorAvance = avance >= 1
        ? colorPeligro
        : avance >= 0.8
            ? colorAcento
            : colorCian;
    final variacion = promedioDiario > 0 ? (consumo - promedioDiario) / promedioDiario * 100 : null;
    final abierta = _valvulaAbierta;
    final r = _resumen;

    return Column(children: [
      Row(children: [
        Expanded(
          child: _kpi(
            titulo: 'Consumo de hoy',
            valor: NumeroAnimado(consumo, decimales: 1, estilo: _estiloKpi),
            unidad: 'L',
            detalle: variacion != null
                ? Row(children: [
                    Text('${variacion > 0 ? '▲' : '▼'} ${variacion.abs().toStringAsFixed(0)} % ',
                        style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: variacion > 0 ? const Color(0xFFFF9BA4) : colorOk)),
                    const Flexible(child: Text('vs. promedio', style: _estiloDetalle, overflow: TextOverflow.ellipsis)),
                  ])
                : Text(limite == null ? 'sin límite diario' : 'de ${limite.toStringAsFixed(0)} L', style: _estiloDetalle),
            adorno: limite == null
                ? null
                : SizedBox(
                    width: 40,
                    height: 40,
                    child: Stack(alignment: Alignment.center, children: [
                      TweenAnimationBuilder<double>(
                        tween: Tween(begin: avance, end: avance),
                        duration: const Duration(milliseconds: 900),
                        curve: Curves.easeOutCubic,
                        builder: (_, v, _) => CircularProgressIndicator(
                            value: v, strokeWidth: 4.5, color: colorAvance, backgroundColor: colorPista),
                      ),
                      Text('${(avance * 100).round()}%', style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800)),
                    ]),
                  ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _kpi(
            titulo: 'Últimos 7 días',
            valor: NumeroAnimado(totalSemana, decimales: 1, estilo: _estiloKpi),
            unidad: 'L',
            detalle: Text(promedioDiario > 0 ? 'prom. ${numero(promedioDiario, 1)} L/día' : 'acumulado',
                style: _estiloDetalle),
          ),
        ),
      ]),
      const SizedBox(height: 10),
      Row(children: [
        Expanded(
          child: _kpi(
            titulo: 'Máximo del rango',
            valor: r == null ? const Text('—', style: _estiloKpi) : NumeroAnimado(aMlS(r.caudalMaximo), estilo: _estiloKpi),
            unidad: 'mL/s',
            detalle: Text(r == null ? ' ' : 'promedio ${aMlS(r.caudalPromedio).toStringAsFixed(0)} mL/s',
                style: _estiloDetalle),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: _kpi(
            titulo: 'Válvula',
            valor: Text(
              !_enVivo || abierta == null ? '—' : (abierta ? 'Abierta' : 'Cerrada'),
              style: _estiloKpi.copyWith(
                  color: !_enVivo || abierta == null ? null : (abierta ? colorOk : const Color(0xFFFF6B78))),
            ),
            detalle: Text(
                r != null
                    ? 'cerrada ${r.minutosValvulaCerrada} min en el rango'
                    : (_estado?.modo == 'auto' ? 'modo automático' : 'control manual'),
                style: _estiloDetalle),
          ),
        ),
      ]),
    ]);
  }

  static const _estiloKpi = TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: colorTexto);
  static const _estiloDetalle = TextStyle(fontSize: 10.5, color: colorTextoSuave);

  Widget _kpi({required String titulo, required Widget valor, String? unidad, required Widget detalle, Widget? adorno}) {
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: decoracionVidrio(radio: 14),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(titulo, style: const TextStyle(fontSize: 11, color: colorTextoSecundario, fontWeight: FontWeight.w600)),
            const SizedBox(height: 4),
            Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
              Flexible(child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: valor)),
              if (unidad != null) ...[
                const SizedBox(width: 4),
                Text(unidad, style: const TextStyle(fontSize: 12, color: colorTextoSecundario)),
              ],
            ]),
            const SizedBox(height: 2),
            detalle,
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
            Flexible(child: Text(titulo, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
            if (etiqueta != null) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                    color: colorEtiqueta.withValues(alpha: 0.18), borderRadius: BorderRadius.circular(5)),
                child: Text(etiqueta,
                    style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Color.lerp(colorEtiqueta, Colors.white, 0.35))),
              ),
            ],
          ]),
          const SizedBox(height: 12),
          ...hijos,
        ]),
      ),
    );
  }

  // --- Caudal en tiempo real (sensor YF-S201) ---
  Widget _panelCaudal() {
    final r = _resumen;
    final corriendo = _enVivo && _mlAhora >= 1;
    return _tarjeta(titulo: 'Caudal en tiempo real', etiqueta: 'YF-S201', colorEtiqueta: colorPrimario, hijos: [
      Text(
        '${_agrupado ? 'Promedios por intervalo' : 'Se actualiza cada segundo'} · mililitros por segundo (mL/s)',
        style: const TextStyle(fontSize: 12, color: colorTextoSuave),
      ),
      const SizedBox(height: 10),
      SizedBox(
        width: double.infinity,
        child: SegmentedButton<_Rango>(
          showSelectedIcon: false,
          segments: [for (final r in _Rango.values) ButtonSegment(value: r, label: Text(r.etiqueta))],
          selected: {_rango},
          onSelectionChanged: (s) => _cambiarRango(s.first),
          style: const ButtonStyle(visualDensity: VisualDensity.compact),
        ),
      ),
      const SizedBox(height: 12),
      // Lectura grande y fácil de entender
      AnimatedContainer(
        duration: const Duration(milliseconds: 400),
        width: double.infinity,
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          color: corriendo ? const Color(0x1A48CAE4) : const Color(0x0DFFFFFF),
          border: Border.all(color: corriendo ? const Color(0x4D7DF9FF) : colorBorde),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Icon(Icons.water_drop, color: corriendo ? colorCianClaro : colorTextoSuave, size: 26),
            const SizedBox(width: 6),
            if (_enVivo)
              NumeroAnimado(_mlAhora,
                  estilo: const TextStyle(fontSize: 34, fontWeight: FontWeight.w800, color: colorCianClaro, height: 1))
            else
              const Text('—', style: TextStyle(fontSize: 34, fontWeight: FontWeight.w800, color: colorTextoSuave, height: 1)),
            const SizedBox(width: 6),
            const Padding(
              padding: EdgeInsets.only(bottom: 3),
              child: Text('mL por segundo', style: TextStyle(fontSize: 12, color: colorTextoSecundario)),
            ),
          ]),
          const SizedBox(height: 6),
          Text(_enVivo ? textoVaso(_mlAhora) : 'Esperando datos del ESP32',
              style: const TextStyle(fontSize: 13, color: colorTexto)),
          if (r != null) ...[
            const SizedBox(height: 4),
            Text.rich(
              TextSpan(children: [
                TextSpan(text: 'Usado en ${_rango.texto}: '),
                TextSpan(
                    text: formatoVolumen(r.litrosConsumidos),
                    style: const TextStyle(fontWeight: FontWeight.w800, color: colorTexto)),
              ]),
              style: const TextStyle(fontSize: 12.5, color: colorTextoSecundario),
            ),
          ],
        ]),
      ),
      const SizedBox(height: 14),
      GraficaCaudal(
        puntos: _puntosGrafica,
        ventana: _rango.duracion,
        enVivo: _enVivo,
        umbral: _caudalAlto,
        hueco: Duration(seconds: _agrupado ? (_intervaloPara(_rango.duracion)! * 2.5).round() : 30),
        sinDatos: 'Sin lecturas en ${_rango.texto}',
      ),
      if (r != null) ...[
        const SizedBox(height: 10),
        Wrap(spacing: 14, runSpacing: 4, children: [
          _datoPie(formatoVolumen(r.litrosConsumidos), 'en el rango'),
          _datoPie('${aMlS(r.caudalPromedio).toStringAsFixed(0)} mL/s', 'promedio'),
          _datoPie('${r.cantidadLecturas}', 'lecturas guardadas'),
          if (_ultima != null) _datoPie(formatoVolumen(_ultima!.volumen), 'desde que se encendió'),
        ]),
      ],
    ]);
  }

  Widget _datoPie(String valor, String texto) => Text.rich(
        TextSpan(children: [
          TextSpan(text: valor, style: const TextStyle(fontWeight: FontWeight.w800, color: colorTexto)),
          TextSpan(text: ' $texto'),
        ]),
        style: const TextStyle(fontSize: 11.5, color: colorTextoSuave),
      );

  // --- Límite diario ---
  Widget _panelLimite() {
    final consumo = _estado?.consumoHoyL ?? 0;
    final limite = _estado?.limiteDiarioL;
    final avance = limite == null ? null : (consumo / limite).clamp(0.0, 1.0);
    return _tarjeta(titulo: 'Límite diario', hijos: [
      Text(limite == null
          ? 'Hoy: ${consumo.toStringAsFixed(1)} L · sin límite diario'
          : 'Hoy: ${consumo.toStringAsFixed(1)} L de ${limite.toStringAsFixed(0)} L · '
              'disponible ${(limite - consumo).clamp(0, double.infinity).toStringAsFixed(1)} L'),
      if (avance != null) ...[
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(5),
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: avance, end: avance),
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeOutCubic,
            builder: (_, v, _) => LinearProgressIndicator(
              value: v,
              minHeight: 8,
              color: avance >= 1 ? colorPeligro : (avance >= 0.8 ? colorAcento : colorCian),
              backgroundColor: colorPista,
            ),
          ),
        ),
      ],
      const SizedBox(height: 4),
      TextButton.icon(
        onPressed: _ocupado ? null : _editarLimite,
        icon: const Icon(Icons.speed, size: 18),
        label: Text(limite == null ? 'Definir límite diario' : 'Cambiar límite diario'),
        style: TextButton.styleFrom(padding: EdgeInsets.zero),
      ),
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
                ? colorPista
                : transicion
                    ? const Color(0x29F4A261)
                    : (abierta ? const Color(0xFF2E9E5E) : colorPeligro),
            borderRadius: BorderRadius.circular(30),
          ),
          child: Text(
            abierta == null
                ? 'SIN DATOS'
                : transicion
                    ? (_ordenAbrir! ? 'ABRIENDO…' : 'CERRANDO…')
                    : (abierta ? 'ABIERTA' : 'CERRADA'),
            style: TextStyle(
                color: abierta == null ? colorTextoSuave : (transicion ? colorAcento : Colors.white),
                fontWeight: FontWeight.w800,
                letterSpacing: 1),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(child: Text(motivo, style: const TextStyle(color: colorTextoSecundario))),
      ]),
      if (transicion) ...[
        const SizedBox(height: 8),
        const Text('Orden enviada por WebSocket · el ESP32 la aplica en ~1 s',
            style: TextStyle(fontSize: 12, color: Color(0xFFC9B8FF))),
      ],
      if (fugasPendientes > 0) ...[
        const SizedBox(height: 10),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0x29E63946),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: const Color(0x59FF7882)),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Hay una fuga sin confirmar: la válvula no se abre hasta que la confirmes.',
                style: TextStyle(color: colorPeligroTexto)),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _ocupado ? null : _confirmarFuga,
              style: FilledButton.styleFrom(backgroundColor: colorPeligro, foregroundColor: Colors.white),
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
          style: SegmentedButton.styleFrom(selectedBackgroundColor: colorValvula),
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
            boxShadow: [
              BoxShadow(
                  color: color.withValues(alpha: 0.6 * intensidad),
                  blurRadius: 22 * intensidad,
                  spreadRadius: 3 * intensidad)
            ],
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(_enVivo ? 'Brillo $brillo %' : 'Sin datos',
                style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: estadoLed == 'apagado' ? colorTextoSuave : Color.lerp(color, Colors.white, 0.2))),
            const SizedBox(height: 4),
            Text(_enVivo ? (textosLed[estadoLed] ?? estadoLed) : 'El dispositivo no está enviando datos',
                style: const TextStyle(color: colorTextoSecundario)),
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
                  color: e.tipo == 'FUGA' ? const Color(0x29E63946) : const Color(0x1A7DF9FF),
                  borderRadius: BorderRadius.circular(5),
                ),
                child: Text(_textoEvento[e.tipo] ?? e.tipo,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: e.tipo == 'FUGA' ? colorPeligroTexto : colorTextoSecundario)),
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
