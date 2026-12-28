import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:skace_markets/app/home_shell.dart';
import 'package:skace_markets/features/account/presentation/account_screen.dart';
import 'package:skace_markets/features/auth/presentation/sign_in_screen.dart';
import 'package:skace_markets/features/auth/presentation/start_screen.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';
import 'package:skace_markets/features/tasks/presentation/tasks_screen.dart';
import 'package:skace_markets/features/work/presentation/work_screen.dart';

/// Where someone belongs, or null when they are already there.
/// This only picks a screen. The server decides what each account may see and do.
String? redirectFor(AsyncValue<MarketState?> market, String location) {
  if (!market.hasValue) return location == '/' ? null : '/';
  if (market.value == null) return location == '/sign-in' ? null : '/sign-in';
  return location == '/' || location == '/sign-in' ? '/tasks' : null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final changed = ValueNotifier(0);
  ref.listen(marketProvider, (_, _) => changed.value++);

  GoRoute tab(String path, Widget screen) => GoRoute(path: path, builder: (_, _) => screen);

  final router = GoRouter(
    refreshListenable: changed,
    redirect: (_, state) => redirectFor(ref.read(marketProvider), state.matchedLocation),
    routes: [
      GoRoute(path: '/', builder: (_, _) => const StartScreen()),
      GoRoute(path: '/sign-in', builder: (_, _) => const SignInScreen()),
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => HomeShell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [tab('/tasks', const TasksScreen())]),
          StatefulShellBranch(routes: [tab('/work', const WorkScreen())]),
          StatefulShellBranch(routes: [tab('/account', const AccountScreen())]),
        ],
      ),
    ],
  );

  ref.onDispose(() {
    router.dispose();
    changed.dispose();
  });
  return router;
});
