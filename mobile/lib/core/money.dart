/// Money is a whole number of ngwee (100 ngwee = 1 kwacha), never a fraction.
String formatMoney(int ngwee) {
  final kwacha = (ngwee ~/ 100).toString().replaceAllMapped(
    RegExp(r'(\d)(?=(\d{3})+$)'),
    (match) => '${match[1]},',
  );
  final rest = ngwee % 100;
  return rest == 0 ? 'K$kwacha' : 'K$kwacha.${rest.toString().padLeft(2, '0')}';
}

/// Reads "350" or "350.50" as ngwee. Null when it is not a clear amount.
int? parseMoney(String text) {
  final match = RegExp(r'^(\d{1,7})(?:\.(\d{1,2}))?$').firstMatch(text.trim());
  if (match == null) return null;
  return int.parse(match[1]!) * 100 + int.parse((match[2] ?? '').padRight(2, '0'));
}
