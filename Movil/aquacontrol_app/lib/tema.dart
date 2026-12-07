import 'package:flutter/material.dart';

// Tema oscuro "agua": los mismos colores que Front/src/tema-oscuro.css
const colorPrimario = Color(0xFF2BB5A5);
const colorCian = Color(0xFF48CAE4);
const colorCianClaro = Color(0xFF7DF9FF);
const colorCaudal = Color(0xFF2BC4B4);
const colorValvula = Color(0xFF7B61C9);
const colorPeligro = Color(0xFFE63946);
const colorPeligroTexto = Color(0xFFFF8A93);
const colorOk = Color(0xFF5BE39A);
const colorAcento = Color(0xFFF4A261);

const colorFondo = Color(0xFF061520);
const colorSuperficie = Color(0xFF0C2533);
const colorTexto = Color(0xFFE6F4FA);
const colorTextoSecundario = Color(0xFFA9C6D3);
const colorTextoSuave = Color(0xFF7D9CAB);
const colorBorde = Color(0x1A7DF9FF); // rgba(125,249,255,.10)
const colorBordeFuerte = Color(0x337DF9FF); // rgba(125,249,255,.20)
const colorPista = Color(0x1A7DF9FF); // fondo de barras y anillos

// Degradado principal de los botones (igual que la web)
const degradadoBoton = LinearGradient(colors: [Color(0xFF2A9D8F), Color(0xFF1F8FB0), colorCian]);

// "Vidrio" de las tarjetas
const degradadoVidrio = LinearGradient(
  colors: [Color(0x8C164056), Color(0x990A2230)],
  begin: Alignment.topLeft,
  end: Alignment.bottomRight,
);

// Color de cada estado del LED RGB, igual que el LED físico
const Map<String, Color> coloresLed = {
  'apagado': Color(0xFF4A6573),
  'verde': Color(0xFF2CA02C),
  'amarillo': Color(0xFFF4A300),
  'rojo': Color(0xFFE63946),
  'limite': Color(0xFFE63946),
  'fuga': Color(0xFF1F77B4),
  'vinculando': Color(0xFF1F77B4),
};

const Map<String, String> textosLed = {
  'apagado': 'Apagado: no pasa agua',
  'verde': 'Verde: caudal bajo (hasta 67 mL/s)',
  'amarillo': 'Amarillo: caudal medio (67 a 133 mL/s)',
  'rojo': 'Rojo: pasa mucha agua',
  'limite': 'Rojo intermitente: límite diario alcanzado',
  'fuga': 'Rojo y azul: agua en el piso',
  'vinculando': 'Azul: esperando que lo vinculen',
};

ThemeData temaAquaControl() {
  final esquema = ColorScheme.fromSeed(
    seedColor: colorPrimario,
    brightness: Brightness.dark,
    primary: colorPrimario,
    secondary: colorCian,
    surface: colorSuperficie,
    onSurface: colorTexto,
    error: colorPeligroTexto,
  );
  final bordeCampo = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: colorBordeFuerte),
  );
  return ThemeData(
    colorScheme: esquema,
    brightness: Brightness.dark,
    useMaterial3: true,
    scaffoldBackgroundColor: colorFondo,
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.transparent,
      foregroundColor: colorTexto,
      elevation: 0,
      scrolledUnderElevation: 0,
    ),
    cardTheme: CardThemeData(
      color: const Color(0xA60E2A3A),
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 14),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: colorBorde),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: colorSuperficie,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: colorBordeFuerte),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0x99041622),
      border: bordeCampo,
      enabledBorder: bordeCampo,
      focusedBorder: bordeCampo.copyWith(borderSide: const BorderSide(color: colorCian, width: 1.6)),
      labelStyle: const TextStyle(color: colorTextoSecundario),
      hintStyle: const TextStyle(color: colorTextoSuave),
      prefixIconColor: colorTextoSuave,
      suffixIconColor: colorTextoSuave,
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: SegmentedButton.styleFrom(
        backgroundColor: const Color(0x99041C2C),
        foregroundColor: colorTextoSecundario,
        selectedForegroundColor: Colors.white,
        selectedBackgroundColor: const Color(0x2E48CAE4),
        side: const BorderSide(color: colorBorde),
      ),
    ),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(
      backgroundColor: colorPrimario,
      foregroundColor: Colors.white,
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: const Color(0xFF7DE3F4))),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: colorCian),
  );
}

// Fondo de pantalla: azul profundo con dos resplandores, como el body de la web
class FondoAgua extends StatelessWidget {
  final Widget child;
  const FondoAgua({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(color: colorFondo),
      child: Stack(children: [
        const Positioned.fill(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: RadialGradient(
                center: Alignment(0.85, -1),
                radius: 0.9,
                colors: [Color(0x1F48CAE4), Color(0x0048CAE4)],
              ),
            ),
          ),
        ),
        const Positioned.fill(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: RadialGradient(
                center: Alignment(-0.8, 1),
                radius: 1,
                colors: [Color(0x242A9D8F), Color(0x002A9D8F)],
              ),
            ),
          ),
        ),
        Positioned.fill(child: child),
      ]),
    );
  }
}

// Tarjeta de "vidrio" para los KPIs y paneles
BoxDecoration decoracionVidrio({double radio = 16, Color borde = colorBorde}) => BoxDecoration(
      gradient: degradadoVidrio,
      borderRadius: BorderRadius.circular(radio),
      border: Border.all(color: borde),
      boxShadow: const [BoxShadow(color: Color(0x47000000), blurRadius: 24, offset: Offset(0, 8))],
    );

// Botón principal con el degradado de la web
class BotonDegradado extends StatelessWidget {
  final VoidCallback? onPressed;
  final Widget child;
  const BotonDegradado({super.key, required this.onPressed, required this.child});

  @override
  Widget build(BuildContext context) {
    final activo = onPressed != null;
    return Opacity(
      opacity: activo ? 1 : 0.7,
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: degradadoBoton,
          borderRadius: BorderRadius.circular(14),
          boxShadow: const [BoxShadow(color: Color(0x731F8FB0), blurRadius: 24, offset: Offset(0, 10))],
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            onTap: onPressed,
            borderRadius: BorderRadius.circular(14),
            child: SizedBox(
              height: 52,
              child: Center(
                child: DefaultTextStyle(
                  style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w800),
                  child: child,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// "hace 5 s", "hace 3 min", "hace 2 h", "hace 4 días"
String haceCuanto(DateTime fecha) {
  final segundos = DateTime.now().difference(fecha).inSeconds.clamp(0, 1 << 31);
  if (segundos < 60) return 'hace $segundos s';
  final minutos = (segundos / 60).round();
  if (minutos < 60) return 'hace $minutos min';
  final horas = (minutos / 60).round();
  if (horas < 24) return 'hace $horas h';
  final dias = (horas / 24).round();
  return 'hace $dias ${dias == 1 ? 'día' : 'días'}';
}
