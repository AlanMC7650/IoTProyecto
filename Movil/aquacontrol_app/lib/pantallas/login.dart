import 'package:flutter/material.dart';

import '../servicios/api.dart';
import '../servicios/sesion.dart';
import '../tema.dart';
import '../widgets/auth_layout.dart';
import '../widgets/simulacion_switch.dart';
import 'registro.dart';

class LoginPantalla extends StatefulWidget {
  const LoginPantalla({super.key});

  @override
  State<LoginPantalla> createState() => _LoginPantallaState();
}

class _LoginPantallaState extends State<LoginPantalla> {
  final _formulario = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _verPassword = false;
  bool _enviando = false;
  String? _error;

  Future<void> _ingresar() async {
    if (!_formulario.currentState!.validate()) return;
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      // Si sale bien, la sesión avisa y la app pasa sola a la lista de dispositivos
      await Api.instancia.login(_email.text.trim(), _password.text);
    } on ApiException catch (e) {
      setState(() => _error = e.mensaje);
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthLayout(
      titulo: 'Cada gota cuenta.\nControlala desde cualquier lugar.',
      descripcion: 'Medí el consumo de agua de tu vivienda segundo a segundo, recibí alertas de consumo '
          'anormal y abrí o cerrá la electroválvula con un toque.',
      tarjeta: Form(
        key: _formulario,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const SimulacionSwitch(),
          const SizedBox(height: 18),
          const AuthCardHead(titulo: 'Bienvenido de nuevo', subtitulo: 'Iniciá sesión para ver el consumo de tu hogar'),
          const SizedBox(height: 22),
          TextFormField(
            controller: _email,
            enabled: !_enviando,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            autofillHints: const [AutofillHints.email],
            decoration:
                const InputDecoration(labelText: 'Email', hintText: 'tu@email.com', prefixIcon: Icon(Icons.mail_outline)),
            validator: (v) => (v == null || !v.contains('@')) ? 'Escribí tu email' : null,
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: _password,
            enabled: !_enviando,
            obscureText: !_verPassword,
            autofillHints: const [AutofillHints.password],
            decoration: InputDecoration(
              labelText: 'Contraseña',
              hintText: '••••••••',
              prefixIcon: const Icon(Icons.lock_outline),
              suffixIcon: BotonOjo(visible: _verPassword, onPressed: () => setState(() => _verPassword = !_verPassword)),
            ),
            validator: (v) => (v == null || v.length < 6) ? 'Mínimo 6 caracteres' : null,
            onFieldSubmitted: (_) => _ingresar(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 14),
            MensajeError(_error!),
          ],
          const SizedBox(height: 20),
          BotonDegradado(
            onPressed: _enviando ? null : _ingresar,
            child: _enviando
                ? const Row(mainAxisSize: MainAxisSize.min, children: [
                    SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white)),
                    SizedBox(width: 10),
                    Text('Ingresando...'),
                  ])
                : const Text('Ingresar  →'),
          ),
          const SizedBox(height: 18),
          const DivisorTexto('¿Primera vez aquí?'),
          const SizedBox(height: 14),
          BotonSecundario(
            'Crear una cuenta nueva',
            onPressed: _enviando
                ? null
                : () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const RegistroPantalla())),
          ),
          const SizedBox(height: 16),
          const PieSeguro('Conexión segura · contraseñas cifradas con bcrypt'),
          const SizedBox(height: 6),
          const SelectorServidor(),
        ]),
      ),
    );
  }
}

class BotonOjo extends StatelessWidget {
  final bool visible;
  final VoidCallback onPressed;
  const BotonOjo({super.key, required this.visible, required this.onPressed});

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: onPressed,
      tooltip: visible ? 'Ocultar contraseña' : 'Mostrar contraseña',
      icon: Icon(visible ? Icons.visibility_off_outlined : Icons.visibility_outlined),
    );
  }
}

class MensajeError extends StatelessWidget {
  final String texto;
  const MensajeError(this.texto, {super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0x29E63946),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0x59FF7882)),
      ),
      child: Text(texto, style: const TextStyle(color: colorPeligroTexto)),
    );
  }
}

// Dirección del Back. Por defecto es el dominio de ngrok del equipo; se puede
// cambiar, por ejemplo, a la IP de la PC si el celular está en la misma red.
class SelectorServidor extends StatefulWidget {
  const SelectorServidor({super.key});

  @override
  State<SelectorServidor> createState() => _SelectorServidorState();
}

class _SelectorServidorState extends State<SelectorServidor> {
  final _sesion = Sesion.instancia;

  Future<void> _editar() async {
    final control = TextEditingController(text: _sesion.servidor);
    final nuevo = await showDialog<String>(
      context: context,
      builder: (contexto) => AlertDialog(
        title: const Text('Servidor'),
        content: TextField(
          controller: control,
          keyboardType: TextInputType.url,
          autocorrect: false,
          decoration: const InputDecoration(helperText: 'Ej: https://tu-dominio.ngrok-free.dev'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(contexto), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(contexto, control.text), child: const Text('Guardar')),
        ],
      ),
    );
    if (nuevo != null && nuevo.trim().startsWith('http')) {
      await _sesion.cambiarServidor(nuevo);
      setState(() {});
    }
  }

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: _editar,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.all(8),
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          const Icon(Icons.dns_outlined, size: 16, color: colorTextoSuave),
          const SizedBox(width: 6),
          Flexible(
            child: Text('Servidor: ${_sesion.servidor}',
                style: const TextStyle(color: colorTextoSuave, fontSize: 12), overflow: TextOverflow.ellipsis),
          ),
          const SizedBox(width: 4),
          const Icon(Icons.edit, size: 14, color: colorTextoSuave),
        ]),
      ),
    );
  }
}
