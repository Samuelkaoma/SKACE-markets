import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:skace_markets/app/app.dart';

import 'helpers.dart';

void main() {
  late FakeServer server;

  setUp(() {
    server = FakeServer()
      ..routes['/api/me'] = ((_) async => ok(workerAccount()))
      ..routes['/api/start'] = ((_) async => ok(startInfo));
  });

  Future<void> open(WidgetTester tester, {String? session = 'skace_session=abc'}) async {
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [...overrides(server, MemorySession(session))],
        child: const SkaceApp(),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> openAccept(WidgetTester tester) async {
    await tester.tap(find.text('Accept for K350'));
    await tester.pumpAndSettle();
  }

  final confirm = find.text('Accept for K350').last;

  testWidgets('accepting offline says nothing was sent, and never says it is yours', (tester) async {
    await open(tester);
    await openAccept(tester);
    server.offline = true;
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(find.text('You are offline. Nothing was sent.'), findsOneWidget);
    expect(find.textContaining('It is yours'), findsNothing);
  });

  testWidgets('a double press sends once, and done waits for the server', (tester) async {
    final answer = Completer<Reply>();
    server.routes['/api/quick-tasks/accept'] = (_) => answer.future;
    await open(tester);
    await openAccept(tester);
    await tester.tap(confirm);
    await tester.tap(confirm);
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Sending…'), findsOneWidget);
    expect(find.textContaining('It is yours'), findsNothing);

    server.routes['/api/me'] = (_) async => ok(workerAccount(tasks: [], hires: [hire()]));
    answer.complete(ok(null));
    await tester.pumpAndSettle();
    expect(server.sentTo('/api/quick-tasks/accept'), hasLength(1));
    expect(find.text('It is yours. K350 is held for you.'), findsOneWidget);
  });

  testWidgets('a customer pays only after confirming', (tester) async {
    server.routes['/api/me'] = (_) async => ok(customerAccount(hires: [hire(status: 'submitted')]));
    server.routes['/api/escrows/release'] = (_) async => ok(null);
    await open(tester);
    await tester.tap(find.text('Work'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Accept work and pay'));
    await tester.pumpAndSettle();
    expect(server.sentTo('/api/escrows/release'), isEmpty);
    expect(find.textContaining('cannot be undone'), findsOneWidget);
    await tester.tap(find.text('Pay K350'));
    await tester.pumpAndSettle();
    expect(server.sentTo('/api/escrows/release').single.data, {'hireId': 'hire-1'});
  });

  testWidgets('a worker is warned before starting work with no money held', (tester) async {
    server.routes['/api/me'] = (_) async => ok(workerAccount(hires: [hire(escrow: null)]));
    await open(tester);
    await tester.tap(find.text('Work'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Wait for that before you start'), findsOneWidget);
    expect(find.text('Report a problem'), findsNothing);
  });

  testWidgets('no connection at the start offers another try, not a sign-in', (tester) async {
    server.offline = true;
    await open(tester);
    expect(find.text('Try again'), findsOneWidget);
    server.offline = false;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Clean a water tank'), findsOneWidget);
  });

  testWidgets('every tab fits a small phone with large text', (tester) async {
    tester.view
      ..physicalSize = const Size(320, 640)
      ..devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.6;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    for (final account in [
      workerAccount(hires: [hire()]),
      customerAccount(hires: [hire()]),
    ]) {
      server.routes['/api/me'] = (_) async => ok(account);
      await tester.pumpWidget(const SizedBox());
      await open(tester);
      for (final icon in [Icons.handshake_outlined, Icons.person_outline]) {
        await tester.tap(find.byIcon(icon));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      }
    }
    await tester.pumpWidget(const SizedBox());
    await open(tester, session: null);
    expect(find.text('Sign in'), findsOneWidget);
  });
}
