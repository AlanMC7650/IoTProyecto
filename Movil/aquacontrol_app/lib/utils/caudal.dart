// Unidades fáciles de entender, igual que Front/src/utils/caudal.ts:
// el caudal se muestra en mililitros por segundo y se compara con un vaso.

const double mlSPorLMin = 1000 / 60;
const double vasoMl = 250;

double aMlS(double litrosPorMinuto) => litrosPorMinuto * mlSPorLMin;

// Número con coma decimal y punto de miles, como "es-BO"
String numero(double v, [int decimales = 0]) {
  final texto = v.abs().toStringAsFixed(decimales);
  final partes = texto.split('.');
  final entero = partes[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.');
  final signo = v < 0 && double.parse(texto) != 0 ? '-' : '';
  return partes.length > 1 ? '$signo$entero,${partes[1]}' : '$signo$entero';
}

String textoVaso(double mlPorSegundo, {bool corto = false}) {
  if (mlPorSegundo < 1) return 'No está pasando agua';
  final segundos = vasoMl / mlPorSegundo;
  final cada = segundos > 120 ? '${numero(segundos / 60, 1)} min' : '${numero(segundos, segundos < 10 ? 1 : 0)} s';
  return corto ? '≈ 1 vaso cada $cada' : '≈ 1 vaso de agua (250 mL) cada $cada';
}

String formatoVolumen(double litros) {
  if (litros < 10) return '${numero(litros * 1000)} mL';
  return '${numero(litros, 1)} L';
}
