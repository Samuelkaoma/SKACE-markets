import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

/// A tab with a title that can be pulled down to refresh.
class RefreshList extends ConsumerWidget {
  const RefreshList({required this.title, required this.children, super.key});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: AppBar(title: Text(title), primary: false),
    body: RefreshIndicator(
      onRefresh: ref.read(marketProvider.notifier).refresh,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        itemCount: children.length,
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (_, index) => children[index],
      ),
    ),
  );
}
