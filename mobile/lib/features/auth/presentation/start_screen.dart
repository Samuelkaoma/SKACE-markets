import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/api/api_exception.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

/// Shown while the saved session is checked, and when that could not be done.
class StartScreen extends ConsumerWidget {
  const StartScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final market = ref.watch(marketProvider);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: market.hasError && !market.isLoading
              ? Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    spacing: 12,
                    children: [
                      Notice(switch (market.error) {
                        ApiException(failure: ApiFailure.offline) => 'You are offline.',
                        ApiException(:final message) => message,
                        _ => 'This phone could not open your account. Try again, or sign out.',
                      }, tone: Tone.warn),
                      FilledButton(
                        onPressed: () => ref.invalidate(marketProvider),
                        child: const Text('Try again'),
                      ),
                      TextButton(
                        onPressed: ref.read(marketProvider.notifier).signOut,
                        child: const Text('Sign out'),
                      ),
                    ],
                  ),
                )
              : const CircularProgressIndicator(semanticsLabel: 'Opening your account'),
        ),
      ),
    );
  }
}
