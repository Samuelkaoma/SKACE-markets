import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';

/// Shown where the list of places and services is needed but could not be loaded.
class StartInfoRetry extends ConsumerWidget {
  const StartInfoRetry({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Notice('We could not load the places and services.', tone: Tone.warn),
      TextButton(onPressed: () => ref.invalidate(startInfoProvider), child: const Text('Try again')),
    ],
  );
}
