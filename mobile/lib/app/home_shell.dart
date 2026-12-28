import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

class HomeShell extends ConsumerWidget {
  const HomeShell({required this.shell, super.key});

  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final market = ref.watch(marketProvider).value;
    final demo = ref.watch(startInfoProvider).value?.isDemo ?? false;
    final worker = market?.account.isWorker ?? true;

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            if (demo) const DemoBanner(),
            if (market?.stale ?? false)
              const Notice('This may be out of date. Pull down to refresh.', tone: Tone.warn, live: true),
            Expanded(child: shell),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (index) => shell.goBranch(index, initialLocation: index == shell.currentIndex),
        destinations: [
          NavigationDestination(
            icon: Icon(worker ? Icons.near_me_outlined : Icons.add_task),
            label: worker ? 'Nearby' : 'Quick tasks',
          ),
          const NavigationDestination(icon: Icon(Icons.handshake_outlined), label: 'Work'),
          const NavigationDestination(icon: Icon(Icons.person_outline), label: 'Account'),
        ],
      ),
    );
  }
}
