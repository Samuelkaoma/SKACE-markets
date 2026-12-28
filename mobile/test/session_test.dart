import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:skace_markets/app/router.dart';
import 'package:skace_markets/core/api/api_client.dart';
import 'package:skace_markets/core/api/api_exception.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

import 'helpers.dart';

void main() {
  late FakeServer server;
  late MemorySession session;
  late ProviderContainer app;

  setUp(() {
    server = FakeServer()..routes['/api/me'] = (_) async => ok(workerAccount());
    server.routes['/api/auth/logout'] = (_) async => ok(null);
    session = MemorySession('skace_session=old');
    app = ProviderContainer(retry: (_, _) => null, overrides: [...overrides(server, session)]);
    addTearDown(app.dispose);
  });

  MarketController controller() => app.read(marketProvider.notifier);
  MarketState? shown() => app.read(marketProvider).value;

  test('signing in keeps the cookie and sends it with later requests', () async {
    session.value = null;
    server.routes['/api/auth/login'] = (_) async => ok(null, cookie: 'skace_session=abc; Path=/; HttpOnly');
    await app.read(marketProvider.future);
    expect(shown(), isNull);

    expect(await controller().signIn('/api/auth/login', {}), isNull);
    expect(session.value, 'skace_session=abc');
    expect(server.sentTo('/api/me').last.headers['cookie'], 'skace_session=abc');
    expect(shown()!.account.id, 'worker-1');
  });

  test('an admin is told to use the website and is not left half signed in', () async {
    session.value = null;
    server.routes['/api/auth/login'] = (_) async => ok(null, cookie: 'skace_session=admin; Path=/');
    server.routes['/api/me'] = (_) async => refused(403, 'Admins use the website.');
    await app.read(marketProvider.future);

    expect(await controller().signIn('/api/auth/login', {}), 'Admins use the website.');
    expect(session.value, isNull);
    expect(server.sentTo('/api/auth/logout'), hasLength(1));
  });

  test('a session the server has ended signs the phone out', () async {
    await app.read(marketProvider.future);
    server.routes['/api/me'] = (_) async => refused(401, 'You need to sign in to continue.');
    await controller().refresh();
    expect(shown(), isNull);
    expect(session.value, isNull);
  });

  test('a late refusal of an old session does not end a newer one', () async {
    final late = Completer<Reply>();
    server.routes['/api/me'] = (_) => late.future;
    final request = app.read(apiClientProvider).get('/api/me');
    await pumpEventQueue();
    session.value = 'skace_session=new';
    late.complete(refused(401, 'You need to sign in to continue.'));
    await expectLater(request, throwsA(isA<ApiException>()));
    expect(session.value, 'skace_session=new');
  });

  test('a late answer never brings an account back after signing out', () async {
    await app.read(marketProvider.future);
    final late = Completer<Reply>();
    server.routes['/api/me'] = (_) => late.future;
    final refresh = controller().refresh();
    await pumpEventQueue();
    await controller().signOut();
    late.complete(ok(workerAccount()));
    await refresh;
    expect(shown(), isNull);
  });

  test('signing out does not wait for the server, and a refresh cannot undo it', () async {
    await app.read(marketProvider.future);
    final slow = Completer<Reply>();
    server.routes['/api/auth/logout'] = (_) => slow.future;
    final signOut = controller().signOut();
    await pumpEventQueue();
    expect(shown(), isNull);
    expect(session.value, isNull);
    await controller().refresh();
    expect(shown(), isNull);
    slow.complete(ok(null));
    await signOut;
    expect(server.sentTo('/api/auth/logout').single.headers['cookie'], 'skace_session=old');
  });

  test('an account the app cannot read is a clear error, not a half sign-in', () async {
    session.value = null;
    server.routes['/api/auth/login'] = (_) async => ok(null, cookie: 'skace_session=abc; Path=/');
    server.routes['/api/me'] = (_) async => ok({'user': null, 'dashboard': null});
    await app.read(marketProvider.future);
    expect(await controller().signIn('/api/auth/login', {}), contains('could not read your account'));
    expect(session.value, isNull);
    expect(shown(), isNull);
  });

  test('a second sign-in at the same time is refused', () async {
    session.value = null;
    server.routes['/api/auth/login'] = (_) async => ok(null, cookie: 'skace_session=abc; Path=/');
    await app.read(marketProvider.future);
    final first = controller().signIn('/api/auth/login', {});
    expect(await controller().signIn('/api/auth/login', {}), isNotNull);
    expect(await first, isNull);
    expect(session.value, 'skace_session=abc');
  });

  test('signing out works with no connection', () async {
    await app.read(marketProvider.future);
    server.offline = true;
    await controller().signOut();
    expect(shown(), isNull);
    expect(session.value, isNull);
  });

  test('an offline action is refused, and is not kept to send later', () async {
    await app.read(marketProvider.future);
    server.routes['/api/quick-tasks/accept'] = (_) async => ok(null);
    server.offline = true;
    expect(
      await controller().act('/api/quick-tasks/accept', {'taskId': 'task-1'}),
      'You are offline. Nothing was sent.',
    );
    server.offline = false;
    await controller().refresh();
    expect(server.sentTo('/api/quick-tasks/accept'), isEmpty);
  });

  test('losing a race shows the reason and what is true now', () async {
    await app.read(marketProvider.future);
    server.routes['/api/quick-tasks/accept'] = (_) async => refused(409, 'Someone else took this task.');
    server.routes['/api/me'] = (_) async => ok(workerAccount(tasks: []));
    expect(await controller().act('/api/quick-tasks/accept', {}), 'Someone else took this task.');
    expect(shown()!.account.nearbyTasks, isEmpty);
  });

  test('what is on screen is marked as old when a refresh fails', () async {
    await app.read(marketProvider.future);
    server.offline = true;
    await controller().refresh();
    expect(shown()!.stale, isTrue);
    server.offline = false;
    await controller().refresh();
    expect(shown()!.stale, isFalse);
  });

  test('a lost answer is never called offline or done', () {
    ApiFailure kind(DioExceptionType type, [int? status]) => toApiException(
      DioException(
        requestOptions: RequestOptions(),
        type: type,
        response: status == null ? null : Response(requestOptions: RequestOptions(), statusCode: status),
      ),
    ).failure;

    final lost = toApiException(
      DioException(
        requestOptions: RequestOptions(method: 'POST'),
        type: DioExceptionType.badResponse,
        response: Response(requestOptions: RequestOptions(), statusCode: 502),
      ),
    );
    expect(lost.message, contains('cannot tell if this went through'));
    expect(kind(DioExceptionType.receiveTimeout), ApiFailure.unconfirmed);
    expect(kind(DioExceptionType.connectionError), ApiFailure.unconfirmed);
    expect(kind(DioExceptionType.badResponse, 502), ApiFailure.unconfirmed);
    expect(kind(DioExceptionType.connectionTimeout), ApiFailure.offline);
  });

  test('people are sent to the right screen', () async {
    expect(redirectFor(const AsyncLoading(), '/work'), '/');
    expect(redirectFor(const AsyncData(null), '/work'), '/sign-in');
    final signedIn = AsyncData(await app.read(marketProvider.future));
    expect(redirectFor(signedIn, '/sign-in'), '/tasks');
    expect(redirectFor(signedIn, '/work'), isNull);
  });
}
