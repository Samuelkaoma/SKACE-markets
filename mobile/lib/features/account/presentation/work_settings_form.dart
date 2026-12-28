import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/widgets/action_form.dart';
import 'package:skace_markets/core/widgets/panel.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';
import 'package:skace_markets/features/market/data/models.dart';
import 'package:skace_markets/features/tasks/presentation/post_task_form.dart';

class WorkSettingsForm extends ConsumerStatefulWidget {
  const WorkSettingsForm({required this.settings, required this.info, super.key});

  final WorkSettings? settings;
  final StartInfo info;

  @override
  ConsumerState<WorkSettingsForm> createState() => _WorkSettingsFormState();
}

class _WorkSettingsFormState extends ConsumerState<WorkSettingsForm> {
  late String? _areaId = widget.settings?.areaId;
  late double _travelKm = (widget.settings?.travelKm ?? 10).toDouble();
  late bool _available = widget.settings?.available ?? true;
  late final Set<String> _services = {...?widget.settings?.services};

  Future<String?> _save() async {
    if (_services.isEmpty) return 'Choose at least one service.';
    if (_services.length > 8) return 'Choose up to 8 services.';
    final messenger = ScaffoldMessenger.of(context);
    final error = await ref.read(marketProvider.notifier).act('/api/work-settings', {
      'areaId': _areaId,
      'travelKm': _travelKm.round(),
      'available': _available,
      'services': _services.toList(),
    });
    // Said here, because the form is built again once the new settings come back.
    if (error == null) messenger.showSnackBar(const SnackBar(content: Text('Saved.')));
    return error;
  }

  @override
  Widget build(BuildContext context) => Panel(
    children: [
      const Text('Where and what you work on', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
      ActionForm(
        submitLabel: 'Save',
        onSubmit: _save,
        children: [
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('I am free for work'),
            value: _available,
            onChanged: (value) => setState(() => _available = value),
          ),
          ChoiceField(
            label: 'Your area',
            value: _areaId,
            choices: widget.info.places,
            onChanged: (id) => setState(() => _areaId = id),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('I travel up to ${_travelKm.round()} km'),
              Slider(
                value: _travelKm,
                max: 100,
                divisions: 100,
                label: '${_travelKm.round()} km',
                onChanged: (value) => setState(() => _travelKm = value),
              ),
            ],
          ),
          Wrap(
            spacing: 8,
            children: [
              for (final service in widget.info.services)
                FilterChip(
                  label: Text(service.label),
                  selected: _services.contains(service.id),
                  onSelected: (on) => setState(() {
                    if (on) {
                      _services.add(service.id);
                    } else {
                      _services.remove(service.id);
                    }
                  }),
                ),
            ],
          ),
        ],
      ),
    ],
  );
}
