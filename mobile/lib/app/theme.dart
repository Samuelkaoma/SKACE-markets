import 'package:flutter/material.dart';
import 'package:skace_markets/app/colors.dart';

const easeOut = Cubic(0.23, 1, 0.32, 1);

ThemeData buildTheme(Brightness brightness) {
  final c = brightness == Brightness.dark ? darkColors : lightColors;
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(10));
  OutlineInputBorder outline(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(10),
    borderSide: BorderSide(color: color, width: width),
  );

  return ThemeData(
    brightness: brightness,
    extensions: [c],
    scaffoldBackgroundColor: c.background,
    splashFactory: NoSplash.splashFactory,
    colorScheme: ColorScheme.fromSeed(seedColor: c.primary, brightness: brightness).copyWith(
      primary: c.primary,
      onPrimary: c.onPrimary,
      surface: c.background,
      onSurface: c.foreground,
      onSurfaceVariant: c.mutedText,
      outline: c.border,
      outlineVariant: c.border,
      error: c.bad,
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: c.background,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(color: c.foreground, fontSize: 20, fontWeight: FontWeight.w600),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(48, 48), shape: shape),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 48),
        shape: shape,
        side: BorderSide(color: c.border),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(minimumSize: const Size(48, 48), shape: shape),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.card,
      helperMaxLines: 3,
      errorMaxLines: 3,
      border: outline(c.border),
      enabledBorder: outline(c.border),
      focusedBorder: outline(c.primary, 2),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.card,
      indicatorColor: c.muted,
      elevation: 0,
    ),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: c.card),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}
