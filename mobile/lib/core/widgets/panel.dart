import 'package:flutter/material.dart';
import 'package:skace_markets/app/colors.dart';

class Panel extends StatelessWidget {
  const Panel({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Material(
    color: context.colors.card,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(color: context.colors.border),
    ),
    child: Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, spacing: 12, children: children),
    ),
  );
}

/// A title on the left and an amount on the right. The title wraps, so big text still fits.
class TitleRow extends StatelessWidget {
  const TitleRow({required this.title, required this.subtitle, required this.amount, this.pill, super.key});

  final String title, subtitle, amount;
  final Widget? pill;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 12,
    children: [
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 2,
          children: [
            Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
            Text(subtitle, style: TextStyle(color: context.colors.mutedText)),
          ],
        ),
      ),
      Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        spacing: 6,
        children: [
          Text(
            amount,
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w600,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
          ?pill,
        ],
      ),
    ],
  );
}

class Detail extends StatelessWidget {
  const Detail(this.label, this.text, {super.key});

  final String label, text;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 2,
    children: [
      Text(label, style: TextStyle(color: context.colors.mutedText, fontSize: 13)),
      Text(text),
    ],
  );
}
