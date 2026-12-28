import 'package:flutter/material.dart';

/// The same colours as the website (app/globals.css). Copper (held) is only for held money.
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.background,
    required this.foreground,
    required this.card,
    required this.primary,
    required this.onPrimary,
    required this.muted,
    required this.mutedText,
    required this.border,
    required this.good,
    required this.warn,
    required this.bad,
    required this.held,
  });

  final Color background, foreground, card, primary, onPrimary, muted, mutedText, border;
  final Color good, warn, bad, held;

  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(AppColors? other, double t) => t < 0.5 ? this : other ?? this;
}

const lightColors = AppColors(
  background: Color(0xFFF8FBF9),
  foreground: Color(0xFF121B17),
  card: Color(0xFFFFFFFF),
  primary: Color(0xFF065F3D),
  onPrimary: Color(0xFFF9FDFB),
  muted: Color(0xFFEDF1EF),
  mutedText: Color(0xFF59635E),
  border: Color(0xFFDCE1DE),
  good: Color(0xFF136239),
  warn: Color(0xFF845011),
  bad: Color(0xFFB32322),
  held: Color(0xFFAD5622),
);

const darkColors = AppColors(
  background: Color(0xFF0B0F0D),
  foreground: Color(0xFFEBF0ED),
  card: Color(0xFF121815),
  primary: Color(0xFF6CD79D),
  onPrimary: Color(0xFF07180F),
  muted: Color(0xFF19201D),
  mutedText: Color(0xFF98A19C),
  border: Color(0xFF262D2A),
  good: Color(0xFF76E1A7),
  warn: Color(0xFFF4C26A),
  bad: Color(0xFFFC928A),
  held: Color(0xFFEF9F67),
);

extension AppColorsContext on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
}
