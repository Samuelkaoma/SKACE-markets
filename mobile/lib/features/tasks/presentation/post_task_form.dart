import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/money.dart';
import 'package:skace_markets/core/widgets/action_form.dart';
import 'package:skace_markets/core/widgets/panel.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';
import 'package:skace_markets/features/auth/presentation/start_info_retry.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

const _maxPrice = 5000 * 100;

String? validatePrice(String? text) {
  final price = parseMoney(text ?? '');
  if (price == null || price < 1) return 'Enter an amount such as 350 or 350.50.';
  return price > _maxPrice ? 'A quick task can pay up to ${formatMoney(_maxPrice)}.' : null;
}

class PostTaskForm extends ConsumerStatefulWidget {
  const PostTaskForm({super.key});

  @override
  ConsumerState<PostTaskForm> createState() => _PostTaskFormState();
}

class _PostTaskFormState extends ConsumerState<PostTaskForm> with AutomaticKeepAliveClientMixin {
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _directions = TextEditingController();
  final _price = TextEditingController();
  String? _serviceId, _areaId;

  // What someone typed stays when they scroll away.
  @override
  bool get wantKeepAlive => true;

  @override
  void dispose() {
    for (final field in [_title, _description, _directions, _price]) {
      field.dispose();
    }
    super.dispose();
  }

  void _clear() {
    for (final field in [_title, _description, _directions, _price]) {
      field.clear();
    }
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('Posted. The first worker to accept gets it.')));
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final start = ref.watch(startInfoProvider);
    final info = start.value;

    if (info == null) {
      return start.hasError ? const StartInfoRetry() : const Center(child: CircularProgressIndicator());
    }

    final online = info.services.any((service) => service.id == _serviceId && service.online);

    return Panel(
      children: [
        const Text('Post a quick task', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        const Text('For small jobs with a fixed price. The first worker to accept gets it.'),
        ActionForm(
          submitLabel: 'Post quick task',
          onDone: _clear,
          onSubmit: () => ref.read(marketProvider.notifier).act('/api/quick-tasks', {
            'title': _title.text.trim(),
            'description': _description.text.trim(),
            'serviceId': _serviceId,
            'areaId': online ? null : _areaId,
            'directions': _directions.text.trim(),
            'price': parseMoney(_price.text)! / 100,
          }),
          children: [
            ChoiceField(
              label: 'What do you need?',
              value: _serviceId,
              choices: info.services,
              onChanged: (id) => setState(() => _serviceId = id),
            ),
            if (!online)
              ChoiceField(
                label: 'Where?',
                value: _areaId,
                choices: info.places,
                onChanged: (id) => setState(() => _areaId = id),
              ),
            TextFormField(
              controller: _title,
              decoration: const InputDecoration(labelText: 'Short title'),
              validator: lengthBetween(8, 80),
            ),
            TextFormField(
              controller: _description,
              minLines: 3,
              maxLines: 6,
              decoration: const InputDecoration(labelText: 'What should be done?'),
              validator: lengthBetween(16, 1000),
            ),
            TextFormField(
              controller: _directions,
              decoration: InputDecoration(
                labelText: online ? 'How will you share the details?' : 'Directions',
                helperText: 'Only the worker who accepts can see this.',
              ),
              validator: lengthBetween(8, 300),
            ),
            TextFormField(
              controller: _price,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(
                labelText: 'Price (K)',
                helperText: 'It leaves your wallet and is held when a worker accepts.',
              ),
              validator: validatePrice,
            ),
          ],
        ),
      ],
    );
  }
}

class ChoiceField extends StatelessWidget {
  const ChoiceField({
    required this.label,
    required this.value,
    required this.choices,
    required this.onChanged,
    super.key,
  });

  final String label;
  final String? value;
  final List<Choice> choices;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context) => DropdownButtonFormField<String>(
    initialValue: value,
    isExpanded: true,
    decoration: InputDecoration(labelText: label),
    items: [for (final choice in choices) DropdownMenuItem(value: choice.id, child: Text(choice.label))],
    onChanged: onChanged,
    validator: (value) => value == null ? 'Choose one.' : null,
  );
}
