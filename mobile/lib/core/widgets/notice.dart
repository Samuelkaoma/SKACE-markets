import 'package:flutter/material.dart';
import 'package:skace_markets/app/colors.dart';

enum Tone { good, warn, bad, held, plain }

extension ToneColor on Tone {
  Color of(BuildContext context) => switch (this) {
    Tone.good => context.colors.good,
    Tone.warn => context.colors.warn,
    Tone.bad => context.colors.bad,
    Tone.held => context.colors.held,
    Tone.plain => context.colors.mutedText,
  };
}

class Notice extends StatelessWidget {
  const Notice(this.text, {this.tone = Tone.plain, this.live = false, super.key});

  /// Read out by a screen reader as soon as it shows up.
  final bool live;
  final String text;
  final Tone tone;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: tone.of(context).withValues(alpha: 0.1),
      borderRadius: BorderRadius.circular(10),
    ),
    child: Semantics(liveRegion: live, child: Text(text)),
  );
}

class Pill extends StatelessWidget {
  const Pill(this.text, {required this.tone, super.key});

  final String text;
  final Tone tone;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
    decoration: BoxDecoration(
      color: tone.of(context).withValues(alpha: 0.06),
      borderRadius: BorderRadius.circular(99),
    ),
    child: Text(
      text,
      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: tone.of(context)),
    ),
  );
}

class DemoBanner extends StatelessWidget {
  const DemoBanner({super.key});

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    color: context.colors.muted,
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
    child: const Text(
      'Demo with practice money. Do not use your real details.',
      textAlign: TextAlign.center,
      style: TextStyle(fontSize: 12),
    ),
  );
}
