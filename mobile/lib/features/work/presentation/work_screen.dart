import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/core/widgets/refresh_list.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';
import 'package:skace_markets/features/work/presentation/hire_card.dart';

class WorkScreen extends ConsumerWidget {
  const WorkScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(marketProvider).value?.account;
    if (account == null) return const SizedBox.shrink();

    return RefreshList(
      title: 'Work',
      children: [
        if (account.hires.isEmpty)
          Notice(
            account.isWorker
                ? 'No work yet. Tasks you accept show up here.'
                : 'No work yet. It starts when a worker accepts your task.',
          ),
        for (final hire in [
          ...account.hires.where((hire) => hire.isOpen),
          ...account.hires.where((hire) => !hire.isOpen),
        ])
          HireCard(hire, isWorker: account.isWorker, key: ValueKey(hire.id)),
      ],
    );
  }
}
