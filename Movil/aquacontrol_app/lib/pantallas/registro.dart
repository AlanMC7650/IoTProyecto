import 'package:flutter/material.dart';

import '../servicios/api.dart';
import '../tema.dart';
import '../widgets/auth_layout.dart';
import 'login.dart';

// Igual que fuerzaPassword de la web: 0 a 4 puntos
int fuerzaPassword(String p) {
  var puntos = 0;
  if (p.length >= 6) puntos++;
  if (p.length >= 10) puntos++;
  if (RegExp('[A-Z]').hasMatch(p) && RegExp('[a-z]').hasMatch(p)) puntos++;
  if (RegExp(r'\d').hasMatch(p) && RegExp('[^A-Za-z0-9]').hasMatch(p)) puntos++;
  return puntos;
}

const _niveles = ['Muy débil', 'Débil', 'Aceptable', 'Buena', 'Excelente'];
const _coloresFuerza = [colorPeligroTexto, colorPeligroTexto, colorAcento, colorCian, colorOk];

class RegistroPantalla extends StatefulWidget {
  const RegistroPantalla({super.key});

  @override
  State<RegistroPantalla> createState() => _RegistroPantallaState();
}

class _RegistroPantallaState extends State<RegistroPantalla> {
  final _formulario = GlobalKey<FormState>();
  final _nombre = TextEditingController();
  final _identificador = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _verPassword = false;
  bool _enviando = false;
  String? _error;

  Future<void> _registrar() async {
    if (!_formulario.currentState!.validate()) return;
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      // Al registrarse ya queda con la sesión iniciada y la app pasa a la lista
      await Api.instancia.registrar(
          _nombre.text.trim(), _identificador.text.trim(), _email.text.trim(), _password.text);
    } on ApiException catch (e) {
      setState(() => _error = e.mensaje);
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  String? _obligatorio(String? v) => (v == null || v.trim().isEmpty) ? 'Campo obligatorio' : null;

  @override
  Widget build(BuildContext context) {
    final fuerza = fuerzaPassword(_password.text);
    return AuthLayout(
      titulo: 'Empezá a cuidar\nel agua de tu casa.',
      descripcion: 'Creá tu cuenta, vinculá tu ESP32 con un código de 6 caracteres y en minutos vas a ver '
          'el consumo de tu vivienda en tiempo real.',
      tarjeta: Form(
        key: _formulario,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AuthCardHead(titulo: 'Crear cuenta', subtitulo: 'Registrate para usar AquaControl'),
          const SizedBox(height: 22),
          TextFormField(
            controller: _nombre,
            enabled: !_enviando,
            autofillHints: const [AutofillHints.name],
            decoration:
                const InputDecoration(labelText: 'Nombre', hintText: 'Tu nombre', prefixIcon: Icon(Icons.person_outline)),
            validator: _obligatorio,
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: _identificador,
            enabled: !_enviando,
            decoration: const InputDecoration(
                labelText: 'Identificador', hintText: 'Legajo o cédula', prefixIcon: Icon(Icons.badge_outlined)),
            validator: _obligatorio,
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: _email,
            enabled: !_enviando,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            autofillHints: const [AutofillHints.email],
            decoration:
                const InputDecoration(labelText: 'Email', hintText: 'tu@email.com', prefixIcon: Icon(Icons.mail_outline)),
            validator: (v) => (v == null || !v.contains('@')) ? 'Escribí un email válido' : null,
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: _password,
            enabled: !_enviando,
            obscureText: !_verPassword,
            autofillHints: const [AutofillHints.newPassword],
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: 'Contraseña',
              hintText: 'Mínimo 6 caracteres',
              prefixIcon: const Icon(Icons.lock_outline),
              suffixIcon: BotonOjo(visible: _verPassword, onPressed: () => setState(() => _verPassword = !_verPassword)),
            ),
            validator: (v) => (v == null || v.length < 6) ? 'Mínimo 6 caracteres' : null,
          ),
          if (_password.text.isNotEmpty) ...[
            const SizedBox(height: 8),
            _BarraFuerza(fuerza),
          ],
          if (_error != null) ...[
            const SizedBox(height: 14),
            MensajeError(_error!),
          ],
          const SizedBox(height: 20),
          BotonDegradado(
            onPressed: _enviando ? null : _registrar,
            child: _enviando
                ? const Row(mainAxisSize: MainAxisSize.min, children: [
                    SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white)),
                    SizedBox(width: 10),
                    Text('Creando cuenta...'),
                  ])
                : const Text('Crear mi cuenta  →'),
          ),
          const SizedBox(height: 18),
          const DivisorTexto('¿Ya tenés cuenta?'),
          const SizedBox(height: 14),
          BotonSecundario('Iniciar sesión', onPressed: _enviando ? null : () => Navigator.of(context).pop()),
          const SizedBox(height: 16),
          const PieSeguro('Tu contraseña se guarda cifrada con bcrypt'),
          const SizedBox(height: 8),
        ]),
      ),
    );
  }
}

class _BarraFuerza extends StatelessWidget {
  final int fuerza;
  const _BarraFuerza(this.fuerza);

  @override
  Widget build(BuildContext context) {
    final color = _coloresFuerza[fuerza];
    return Row(children: [
      for (var i = 0; i < 4; i++)
        Expanded(
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            height: 4,
            margin: const EdgeInsets.only(right: 4),
            decoration: BoxDecoration(
              color: i < fuerza ? color : colorPista,
              borderRadius: BorderRadius.circular(3),
            ),
          ),
        ),
      const SizedBox(width: 6),
      Text(_niveles[fuerza], style: TextStyle(fontSize: 11.5, color: color, fontWeight: FontWeight.w700)),
    ]);
  }
}
