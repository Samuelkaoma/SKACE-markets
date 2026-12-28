import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/api/api_client.dart' show Json;
import 'package:skace_markets/core/money.dart';
import 'package:skace_markets/core/widgets/action_form.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/core/widgets/panel.dart';
import 'package:skace_markets/core/widgets/press_scale.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';
import 'package:skace_markets/features/market/data/models.dart';

class HireCard extends ConsumerWidget {
  const HireCard(this.hire, {required this.isWorker, super.key});

  final Hire hire;
  final bool isWorker;

  String get _amount => formatMoney(hire.amount);
  String get _other => isWorker ? hire.company : hire.workerName;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final market = ref.read(marketProvider.notifier);
    Future<String?> act(String path, [Json extra = const {}]) =>
        market.act(path, {'hireId': hire.id, ...extra});

    return Panel(
      children: [
        TitleRow(
          title: hire.jobTitle,
          subtitle: _other,
          amount: _amount,
          pill: switch (hire.escrow) {
            'DISPUTED' => const Pill('In dispute', tone: Tone.warn),
            'REFUNDED' => const Pill('Refunded', tone: Tone.bad),
            'RELEASED' => const Pill('Paid', tone: Tone.good),
            'LOCKED' => const Pill('Money held', tone: Tone.held),
            _ => const Pill('Not funded', tone: Tone.warn),
          },
        ),
        Detail('Agreed work', hire.scope),
        if (hire.directions case final text?) Detail('Directions', text),
        if (hire.completion case final text?) Detail('Finished work', text),
        ..._next(context, act),
      ],
    );
  }

  List<Widget> _next(BuildContext context, Future<String?> Function(String, [Json]) act) {
    if (hire.status == 'cancelled') return const [Text('This job was cancelled.')];

    if (hire.status == 'completed') {
      return [
        if (hire.reviewed)
          Text('You reviewed $_other. This job is finished.')
        else
          _Primary('Review $_other', () => _review(context, act)),
      ];
    }

    if (hire.escrow == 'DISPUTED') {
      return [
        Notice(
          'An admin is reviewing this. The money stays held until then. ${hire.disputeReason ?? ''}',
          tone: Tone.warn,
        ),
      ];
    }

    final submitted = hire.status == 'submitted';
    final funded = hire.escrow != null;

    return [
      if (isWorker && !funded)
        const Notice('The money is not held yet. Wait for that before you start.', tone: Tone.warn),
      if (isWorker && submitted) Text('Work sent. $_other needs to accept it.'),
      if (isWorker && !submitted)
        _Primary(
          'Send finished work',
          () => _askForText(
            context,
            title: 'Send your finished work',
            description: 'Say what you did and where to find it. $_other then accepts it and you are paid.',
            label: 'What did you do?',
            min: 16,
            submitLabel: 'Send work',
            done: 'Work sent. $_other needs to accept it.',
            onSubmit: (text) => act('/api/hires/submit', {'completionSummary': text}),
          ),
        ),
      if (!isWorker && !funded)
        _Primary(
          'Hold $_amount',
          () => showActionSheet(
            context,
            title: 'Hold $_amount for this job?',
            description: '$_amount leaves your wallet and is held until you accept the work from $_other.',
            submitLabel: 'Hold $_amount',
            done: '$_amount is now held.',
            onSubmit: () => act('/api/escrows/fund'),
          ),
        ),
      if (!isWorker && funded)
        _Primary(
          submitted ? 'Accept work and pay' : 'Pay early',
          () => showActionSheet(
            context,
            title: 'Pay $_other $_amount?',
            description:
                '${submitted ? '' : 'The work has not been sent yet. '}'
                'This pays $_amount for ${hire.jobTitle} and cannot be undone.',
            submitLabel: 'Pay $_amount',
            done: '$_amount paid to $_other.',
            onSubmit: () => act('/api/escrows/release'),
          ),
          quiet: !submitted,
        ),
      Wrap(
        spacing: 8,
        children: [
          if (funded)
            TextButton(
              onPressed: () => _askForText(
                context,
                title: 'Report a problem',
                description: 'The money stays held until an admin decides.',
                label: 'What went wrong?',
                min: 16,
                submitLabel: 'Report it',
                done: 'Problem reported. An admin will decide.',
                onSubmit: (text) => act('/api/disputes', {'reason': text}),
              ),
              child: const Text('Report a problem'),
            ),
          if (isWorker || !funded) _leave(context, act),
        ],
      ),
    ];
  }

  Widget _leave(BuildContext context, Future<String?> Function(String, [Json]) act) {
    final label = isWorker ? 'Hand the job back' : 'Cancel this hire';
    return TextButton(
      onPressed: () => showActionSheet(
        context,
        title: '$label?',
        description: hire.escrow == null
            ? 'No money has been held yet. This cannot be undone.'
            : 'You are not paid, and $_amount goes back to ${hire.company}. This cannot be undone.',
        submitLabel: label,
        done: 'The job is cancelled.',
        onSubmit: () => act('/api/hires/leave'),
      ),
      child: Text(label),
    );
  }

  Future<void> _askForText(
    BuildContext context, {
    required String title,
    required String description,
    required String label,
    required int min,
    required String submitLabel,
    required String done,
    required Future<String?> Function(String) onSubmit,
  }) {
    var text = '';
    return showActionSheet(
      context,
      title: title,
      description: description,
      submitLabel: submitLabel,
      done: done,
      onSubmit: () => onSubmit(text.trim()),
      children: [
        TextFormField(
          minLines: 3,
          maxLines: 6,
          decoration: InputDecoration(labelText: label),
          onChanged: (value) => text = value,
          validator: lengthBetween(min, 2000),
        ),
      ],
    );
  }

  Future<void> _review(BuildContext context, Future<String?> Function(String, [Json]) act) {
    var rating = 0;
    var comment = '';
    return showActionSheet(
      context,
      title: 'Review $_other',
      description: 'Others can see it, and it cannot be changed.',
      submitLabel: 'Post review',
      done: 'Review posted.',
      onSubmit: () => act('/api/reviews', {'rating': rating, 'comment': comment.trim()}),
      children: [
        StarField(onChanged: (value) => rating = value),
        TextFormField(
          minLines: 3,
          maxLines: 6,
          decoration: const InputDecoration(labelText: 'Your review'),
          onChanged: (value) => comment = value,
          validator: lengthBetween(12, 1000),
        ),
      ],
    );
  }
}

class _Primary extends StatelessWidget {
  const _Primary(this.label, this.onPressed, {this.quiet = false});

  final String label;
  final VoidCallback onPressed;
  final bool quiet;

  @override
  Widget build(BuildContext context) => PressScale(
    child: quiet
        ? OutlinedButton(onPressed: onPressed, child: Text(label))
        : FilledButton(onPressed: onPressed, child: Text(label)),
  );
}

class StarField extends FormField<int> {
  StarField({required ValueChanged<int> onChanged, super.key})
    : super(
        initialValue: 0,
        validator: (value) => (value ?? 0) == 0 ? 'Choose 1 to 5 stars.' : null,
        builder: (field) => InputDecorator(
          decoration: InputDecoration(
            labelText: 'Stars',
            errorText: field.errorText,
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            filled: false,
          ),
          child: Wrap(
            children: [
              for (var star = 1; star <= 5; star++)
                IconButton(
                  tooltip: '$star of 5',
                  isSelected: star <= field.value!,
                  icon: const Icon(Icons.star_border),
                  selectedIcon: const Icon(Icons.star),
                  onPressed: () {
                    field.didChange(star);
                    onChanged(star);
                  },
                ),
            ],
          ),
        ),
      );
}
