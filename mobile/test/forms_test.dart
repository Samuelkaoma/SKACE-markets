import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:skace_markets/app/app.dart';
import 'package:skace_markets/core/api/api_client.dart' show Json;

import 'helpers.dart';

/// Each form sends exactly what the server's rules in lib/contracts/api.ts expect.
void main() {
  late FakeServer server;

  setUp(() {
    server = FakeServer()..routes['/api/start'] = ((_) async => ok(startInfo));
  });

  Future<void> open(WidgetTester tester, Json account, {String? tab}) async {
    tester.view
      ..physicalSize = const Size(420, 1800)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    server.routes['/api/me'] = (_) async => ok(account);
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [...overrides(server, MemorySession('skace_session=abc'))],
        child: const SkaceApp(),
      ),
    );
    await tester.pumpAndSettle();
    if (tab != null) {
      await tester.tap(find.text(tab).last);
      await tester.pumpAndSettle();
    }
  }

  Future<void> press(WidgetTester tester, String label) async {
    await tester.tap(find.text(label).last);
    await tester.pumpAndSettle();
  }

  Future<void> write(WidgetTester tester, String label, String text) =>
      tester.enterText(find.widgetWithText(TextFormField, label), text);

  Object? sent(String path) => server.sentTo(path).single.data;

  void accepts(String path) => server.routes[path] = (_) async => ok(null);

  testWidgets('posting a task sends kwacha and the chosen place', (tester) async {
    accepts('/api/quick-tasks');
    await open(tester, customerAccount());
    await press(tester, 'Post quick task');
    expect(server.sentTo('/api/quick-tasks'), isEmpty);

    await press(tester, 'What do you need?');
    await press(tester, 'Tank cleaning');
    await press(tester, 'Where?');
    await press(tester, 'Lusaka, town centre');
    await write(tester, 'Short title', ' Clean a water tank ');
    await write(tester, 'What should be done?', 'Empty, scrub and rinse the tank.');
    await write(tester, 'Directions', 'The green gate by the market.');
    await write(tester, 'Price (K)', '350.50');
    await press(tester, 'Post quick task');

    expect(sent('/api/quick-tasks'), {
      'title': 'Clean a water tank',
      'description': 'Empty, scrub and rinse the tank.',
      'serviceId': 'tank-cleaning',
      'areaId': 'lusaka-cbd',
      'directions': 'The green gate by the market.',
      'price': 350.5,
    });
  });

  testWidgets('holding money', (tester) async {
    accepts('/api/escrows/fund');
    await open(tester, customerAccount(hires: [hire(escrow: null)]), tab: 'Work');
    await press(tester, 'Hold K350');
    await press(tester, 'Hold K350');
    expect(sent('/api/escrows/fund'), {'hireId': 'hire-1'});
  });

  testWidgets('sending work, and handing a job back', (tester) async {
    accepts('/api/hires/submit');
    accepts('/api/hires/leave');
    await open(tester, workerAccount(hires: [hire()]), tab: 'Work');
    await press(tester, 'Send finished work');
    await write(tester, 'What did you do?', 'Too short');
    await press(tester, 'Send work');
    expect(server.sentTo('/api/hires/submit'), isEmpty);
    await write(tester, 'What did you do?', 'Tank scrubbed and rinsed.');
    await press(tester, 'Send work');
    expect(sent('/api/hires/submit'), {'hireId': 'hire-1', 'completionSummary': 'Tank scrubbed and rinsed.'});

    await press(tester, 'Hand the job back');
    await press(tester, 'Hand the job back');
    expect(sent('/api/hires/leave'), {'hireId': 'hire-1'});
  });

  testWidgets('reporting a problem', (tester) async {
    accepts('/api/disputes');
    await open(tester, customerAccount(hires: [hire()]), tab: 'Work');
    await press(tester, 'Report a problem');
    await write(tester, 'What went wrong?', 'Nobody came to do the work.');
    await press(tester, 'Report it');
    expect(sent('/api/disputes'), {'hireId': 'hire-1', 'reason': 'Nobody came to do the work.'});
  });

  testWidgets('a review needs stars and words', (tester) async {
    accepts('/api/reviews');
    await open(
      tester,
      customerAccount(
        hires: [hire(status: 'completed', escrow: 'RELEASED')],
      ),
      tab: 'Work',
    );
    await press(tester, 'Review Example Worker');
    await write(tester, 'Your review', 'Clean and on time.');
    await press(tester, 'Post review');
    expect(server.sentTo('/api/reviews'), isEmpty);
    await tester.tap(find.byTooltip('4 of 5'));
    await press(tester, 'Post review');
    expect(sent('/api/reviews'), {'hireId': 'hire-1', 'rating': 4, 'comment': 'Clean and on time.'});
  });

  testWidgets('work settings', (tester) async {
    accepts('/api/work-settings');
    await open(tester, workerAccount(), tab: 'Account');
    await press(tester, 'I am free for work');
    await press(tester, 'Save');
    expect(sent('/api/work-settings'), {
      'areaId': 'lusaka-cbd',
      'travelKm': 10,
      'available': false,
      'services': ['tank-cleaning'],
    });
    expect(find.text('Saved.'), findsOneWidget);
  });

  testWidgets('a payment stays on screen until its answer is known', (tester) async {
    final answer = Completer<Reply>();
    server.routes['/api/escrows/release'] = (_) => answer.future;
    await open(
      tester,
      customerAccount(hires: [hire(status: 'submitted')]),
      tab: 'Work',
    );
    await press(tester, 'Accept work and pay');
    await tester.tap(find.text('Pay K350'));
    await tester.pump();

    await tester.tapAt(const Offset(200, 20));
    await tester.tap(find.text('Close'));
    await tester.binding.handlePopRoute();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Sending…'), findsOneWidget);

    answer.complete((status: 502, body: null, cookie: null));
    await tester.pumpAndSettle();
    expect(find.textContaining('cannot tell if this went through'), findsOneWidget);
    await press(tester, 'Close');
    expect(find.text('Accept work and pay'), findsOneWidget);
  });
}
