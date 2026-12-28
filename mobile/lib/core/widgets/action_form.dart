import 'package:flutter/material.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/core/widgets/press_scale.dart';

/// Fields with one button. It blocks a second press, and keeps what was typed when something fails.
class ActionForm extends StatefulWidget {
  const ActionForm({
    required this.submitLabel,
    required this.onSubmit,
    this.children = const [],
    this.onDone,
    this.onPending,
    super.key,
  });

  final String submitLabel;
  final ValueChanged<bool>? onPending;

  /// Returns what went wrong, or null.
  final Future<String?> Function() onSubmit;
  final VoidCallback? onDone;
  final List<Widget> children;

  @override
  State<ActionForm> createState() => _ActionFormState();
}

class _ActionFormState extends State<ActionForm> {
  final _form = GlobalKey<FormState>();
  bool _pending = false;
  String? _error;

  Future<void> _submit() async {
    if (_pending || !_form.currentState!.validate()) return;
    setState(() {
      _pending = true;
      _error = null;
    });
    widget.onPending?.call(true);
    String? error;
    try {
      error = await widget.onSubmit();
    } on Exception {
      error = 'Something went wrong. Check before you try again.';
    }
    if (!mounted) return;
    setState(() {
      _pending = false;
      _error = error;
    });
    widget.onPending?.call(false);
    if (error == null) widget.onDone?.call();
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        ...widget.children,
        if (_error case final error?) Notice(error, tone: Tone.bad, live: true),
        PressScale(
          enabled: !_pending,
          child: FilledButton(
            onPressed: _pending ? null : _submit,
            child: Text(_pending ? 'Sending…' : widget.submitLabel),
          ),
        ),
      ],
    ),
  );
}

/// Asks before doing something. Says it is done only after the server has confirmed it.
Future<void> showActionSheet(
  BuildContext context, {
  required String title,
  required String description,
  required String submitLabel,
  required String done,
  required Future<String?> Function() onSubmit,
  List<Widget> children = const [],
}) async {
  final messenger = ScaffoldMessenger.of(context);
  final confirmed = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useRootNavigator: true,
    useSafeArea: true,
    // Dragging would close it even while it is sending, and hide the answer.
    enableDrag: false,
    showDragHandle: false,
    sheetAnimationStyle: MediaQuery.disableAnimationsOf(context)
        ? AnimationStyle.noAnimation
        : const AnimationStyle(
            duration: Duration(milliseconds: 250),
            reverseDuration: Duration(milliseconds: 180),
          ),
    builder: (_) => _ActionSheet(
      title: title,
      description: description,
      submitLabel: submitLabel,
      onSubmit: onSubmit,
      children: children,
    ),
  );
  if (confirmed ?? false) messenger.showSnackBar(SnackBar(content: Text(done)));
}

/// Stays open while it is sending, so nobody misses whether a payment went through.
class _ActionSheet extends StatefulWidget {
  const _ActionSheet({
    required this.title,
    required this.description,
    required this.submitLabel,
    required this.onSubmit,
    required this.children,
  });

  final String title, description, submitLabel;
  final Future<String?> Function() onSubmit;
  final List<Widget> children;

  @override
  State<_ActionSheet> createState() => _ActionSheetState();
}

class _ActionSheetState extends State<_ActionSheet> {
  bool _pending = false;

  void _close([bool? done]) {
    if (ModalRoute.of(context)?.isCurrent ?? false) Navigator.of(context).pop(done);
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_pending,
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 24, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          Text(widget.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
          Text(widget.description),
          ActionForm(
            submitLabel: widget.submitLabel,
            onSubmit: widget.onSubmit,
            onPending: (pending) => setState(() => _pending = pending),
            onDone: () => _close(true),
            children: widget.children,
          ),
          TextButton(onPressed: _pending ? null : _close, child: const Text('Close')),
        ],
      ),
    ),
  );
}

/// The same lengths as the server, so people hear about it before they send.
String? Function(String?) lengthBetween(int min, int max) => (value) {
  final length = (value ?? '').trim().length;
  if (length < min) return 'Write at least $min characters.';
  if (length > max) return 'Keep it under $max characters.';
  return null;
};
