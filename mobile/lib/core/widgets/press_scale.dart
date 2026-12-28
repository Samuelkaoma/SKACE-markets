import 'package:flutter/material.dart';
import 'package:skace_markets/app/theme.dart';

/// Shrinks a little under the finger, so a press is felt at once.
class PressScale extends StatefulWidget {
  const PressScale({required this.child, this.enabled = true, super.key});

  final bool enabled;
  final Widget child;

  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale> {
  bool _down = false;

  void _set(bool down) => setState(() => _down = down);

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: (_) => _set(true),
    onPointerUp: (_) => _set(false),
    onPointerCancel: (_) => _set(false),
    child: AnimatedScale(
      scale: _down && widget.enabled && !MediaQuery.disableAnimationsOf(context) ? 0.97 : 1,
      duration: const Duration(milliseconds: 150),
      curve: easeOut,
      child: widget.child,
    ),
  );
}
