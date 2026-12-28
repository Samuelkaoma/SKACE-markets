import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/app/app.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  // People press "Try again" themselves, so failures show at once instead of hiding behind retries.
  runApp(ProviderScope(retry: (_, _) => null, child: const SkaceApp()));
}
