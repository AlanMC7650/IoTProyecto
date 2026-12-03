import 'dart:async';
import 'dart:convert';

import 'package:web_socket_channel/web_socket_channel.dart';

import '../modelos.dart';
import 'api.dart';
import 'sesion.dart';

// Canal de tiempo real con el Back: WebSocket en /api/ws (wss:// con ngrok).
// Es bidireccional: por acá llegan el estado en vivo del ESP32 (cada ~1 s) y
// las lecturas guardadas (cada 5 s), y por acá mismo se mandan las órdenes de
// la válvula. El token va en el primer mensaje, no en la URL. Si se corta,
// se reconecta solo.
class TiempoReal {
  final int idDispositivo;
  final void Function(MensajeTiempoReal mensaje) alRecibir;
  final void Function(EstadoVivo vivo, EstadoDispositivo estado) alVivo;
  final void Function(EstadoDispositivo estado) alEstado;
  // Al conectar (y al reconectar) conviene recargar para traer lo que faltó
  final void Function() alConectar;
  final void Function() alDesconectar;

  static const _reintento = Duration(seconds: 3);
  static const _esperaRespuesta = Duration(seconds: 8);

  bool _cerrado = false;
  bool _listo = false;
  WebSocketChannel? _canal;
  StreamSubscription<dynamic>? _suscripcion;
  Timer? _timer;
  int _ref = 0;
  final _pendientes = <int, Completer<EstadoDispositivo>>{};

  TiempoReal({
    required this.idDispositivo,
    required this.alRecibir,
    required this.alVivo,
    required this.alEstado,
    required this.alConectar,
    required this.alDesconectar,
  }) {
    _conectar();
  }

  bool get conectado => _listo;

  Uri _url() {
    final http = Api.instancia.url('/ws');
    return http.replace(scheme: http.scheme == 'https' ? 'wss' : 'ws', queryParameters: null);
  }

  void _mandar(Map<String, dynamic> datos) => _canal?.sink.add(jsonEncode(datos));

  Future<void> _conectar() async {
    if (_cerrado) return;
    try {
      final canal = WebSocketChannel.connect(_url());
      _canal = canal;
      await canal.ready;
      if (_cerrado) {
        await canal.sink.close();
        return;
      }
      _suscripcion = canal.stream.listen(
        _procesar,
        onDone: _cortado,
        onError: (_) => _cortado(),
        cancelOnError: true,
      );
      _mandar({'tipo': 'auth', 'token': Sesion.instancia.token});
    } catch (_) {
      _cortado();
    }
  }

  void _procesar(dynamic bruto) {
    Map<String, dynamic> m;
    try {
      m = jsonDecode(bruto as String) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    try {
      switch (m['tipo']) {
        case 'listo':
          _mandar({'tipo': 'suscribir', 'id_dispositivo': idDispositivo});
        case 'conectado':
          _listo = true;
          alConectar();
        case 'lectura':
          alRecibir(MensajeTiempoReal.desdeJson(m));
        case 'vivo':
          alVivo(EstadoVivo.desdeJson(m['vivo'] as Map<String, dynamic>),
              EstadoDispositivo.desdeJson(m['estado'] as Map<String, dynamic>));
        case 'estado':
          alEstado(EstadoDispositivo.desdeJson(m['estado'] as Map<String, dynamic>));
        case 'respuesta':
          final p = _pendientes.remove(m['ref']);
          if (p == null) break;
          if (m['ok'] == true) {
            p.complete(EstadoDispositivo.desdeJson(m['estado'] as Map<String, dynamic>));
          } else {
            p.completeError(ApiException((m['mensaje'] ?? 'No se pudo cambiar la válvula').toString()));
          }
      }
    } catch (_) {
      // Mensaje con un formato inesperado: se ignora
    }
  }

  void _cortado() {
    final estaba = _listo;
    _listo = false;
    _suscripcion?.cancel();
    _suscripcion = null;
    for (final p in _pendientes.values) {
      p.completeError(ApiException('Se cortó la conexión de tiempo real'));
    }
    _pendientes.clear();
    if (_cerrado) return;
    if (estaba) alDesconectar();
    _timer?.cancel();
    _timer = Timer(_reintento, _conectar);
  }

  // Orden de la válvula por el mismo WebSocket
  Future<EstadoDispositivo> valvula(String modo) {
    if (!_listo) return Future.error(ApiException('Tiempo real desconectado'));
    final id = ++_ref;
    final completer = Completer<EstadoDispositivo>();
    _pendientes[id] = completer;
    _mandar({'tipo': 'valvula', 'id_dispositivo': idDispositivo, 'modo': modo, 'ref': id});
    return completer.future.timeout(_esperaRespuesta, onTimeout: () {
      _pendientes.remove(id);
      throw ApiException('El servidor no respondió a tiempo');
    });
  }

  void cerrar() {
    _cerrado = true;
    _timer?.cancel();
    _suscripcion?.cancel();
    _canal?.sink.close();
  }
}
