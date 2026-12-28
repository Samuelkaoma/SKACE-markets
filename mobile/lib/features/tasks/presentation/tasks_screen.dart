import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/app/colors.dart';
import 'package:skace_markets/core/money.dart';
import 'package:skace_markets/core/widgets/action_form.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/core/widgets/panel.dart';
import 'package:skace_markets/core/widgets/press_scale.dart';
import 'package:skace_markets/core/widgets/refresh_list.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';
import 'package:skace_markets/features/market/data/models.dart';
import 'package:skace_markets/features/tasks/presentation/post_task_form.dart';

class TasksScreen extends ConsumerWidget {
  const TasksScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(marketProvider).value?.account;
    if (account == null) return const SizedBox.shrink();

    if (!account.isWorker) {
      return RefreshList(
        title: 'Quick tasks',
        children: [const PostTaskForm(), for (final task in account.postedTasks) _PostedTaskCard(task)],
      );
    }

    final settings = account.settings;
    return RefreshList(
      title: 'Nearby',
      children: [
        if (settings == null)
          const Notice('Choose your area and services under Account to see tasks near you.')
        else if (!settings.available)
          const Notice('You are set as not free. Change that under Account to get tasks.')
        else if (account.nearbyTasks.isEmpty)
          const Notice('No tasks near you right now. Pull down to check again.'),
        for (final task in account.nearbyTasks) NearbyTaskCard(task),
      ],
    );
  }
}

class NearbyTaskCard extends ConsumerWidget {
  const NearbyTaskCard(this.task, {super.key});

  final NearbyTask task;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final price = formatMoney(task.price);
    final market = ref.read(marketProvider.notifier);

    return Panel(
      children: [
        TitleRow(
          title: task.title,
          subtitle: '${task.company} · ${task.distance}',
          amount: price,
          pill: task.offeredToYou ? const Pill('Offered to you', tone: Tone.good) : null,
        ),
        Text(task.description),
        if (task.warning case final warning?) Notice('Be careful. $warning', tone: Tone.warn),
        Text('${task.service} · ${task.posted}', style: TextStyle(color: context.colors.mutedText)),
        PressScale(
          child: FilledButton(
            onPressed: () => showActionSheet(
              context,
              title: 'Take this task for $price?',
              description:
                  '$price is held for you as soon as you accept. You are paid when '
                  '${task.company} accepts the work.',
              submitLabel: 'Accept for $price',
              done: 'It is yours. $price is held for you.',
              onSubmit: () => market.act('/api/quick-tasks/accept', {'taskId': task.id}),
            ),
            child: Text('Accept for $price'),
          ),
        ),
      ],
    );
  }
}

class _PostedTaskCard extends ConsumerWidget {
  const _PostedTaskCard(this.task);

  final PostedTask task;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final market = ref.read(marketProvider.notifier);

    return Panel(
      children: [
        TitleRow(
          title: task.title,
          subtitle: '${task.service} · ${task.area ?? 'Online'} · ${task.posted}',
          amount: formatMoney(task.price),
        ),
        if (!task.covered)
          const Notice('Your wallet no longer covers this, so no worker can see it.', tone: Tone.warn),
        OutlinedButton(
          onPressed: () => showActionSheet(
            context,
            title: 'Take this task down?',
            description: 'Workers will no longer see it. No money has been held.',
            submitLabel: 'Take it down',
            done: 'The task is taken down.',
            onSubmit: () => market.act('/api/quick-tasks/cancel', {'taskId': task.id}),
          ),
          child: const Text('Take down'),
        ),
      ],
    );
  }
}
