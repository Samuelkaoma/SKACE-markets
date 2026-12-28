import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/app/colors.dart';
import 'package:skace_markets/core/widgets/panel.dart';
import 'package:skace_markets/core/widgets/refresh_list.dart';
import 'package:skace_markets/features/account/presentation/work_settings_form.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';
import 'package:skace_markets/features/auth/presentation/start_info_retry.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(marketProvider).value?.account;
    final start = ref.watch(startInfoProvider);
    if (account == null) return const SizedBox.shrink();

    return RefreshList(
      title: account.name,
      children: [
        Panel(
          children: [
            _Amount('In your wallet', account.wallet),
            _Amount(
              account.isWorker ? 'Held for your work' : 'Held for work you ordered',
              account.held,
              color: context.colors.held,
            ),
          ],
        ),
        if (account.isWorker)
          switch (start) {
            // The key brings in newer settings, for example ones saved on the website.
            AsyncData(:final value) => WorkSettingsForm(
              settings: account.settings,
              info: value,
              key: ValueKey('${account.id} ${account.settings?.fingerprint}'),
            ),
            AsyncError() => const StartInfoRetry(),
            _ => const Center(child: CircularProgressIndicator()),
          },
        const Text('Use the website for services, bug hunts, the forum and your profile.'),
        OutlinedButton(onPressed: ref.read(marketProvider.notifier).signOut, child: const Text('Sign out')),
      ],
    );
  }
}

class _Amount extends StatelessWidget {
  const _Amount(this.label, this.amount, {this.color});

  final String label, amount;
  final Color? color;

  @override
  Widget build(BuildContext context) => Row(
    spacing: 12,
    children: [
      Expanded(child: Text(label)),
      Text(
        amount,
        style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: color),
      ),
    ],
  );
}
