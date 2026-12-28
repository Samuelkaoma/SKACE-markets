import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/api/api_client.dart';
import 'package:skace_markets/core/api/api_exception.dart';
import 'package:skace_markets/core/storage/session_storage.dart';
import 'package:skace_markets/features/market/data/models.dart';

class MarketState {
  const MarketState(this.account, {this.stale = false});

  final Account account;

  /// True when the last refresh failed, so what is on screen may have changed.
  final bool stale;
}

final marketProvider = AsyncNotifierProvider<MarketController, MarketState?>(MarketController.new);

/// Null means signed out. Nothing here is guessed: every change is read back from the server.
class MarketController extends AsyncNotifier<MarketState?> {
  /// Goes up on every sign-in and sign-out, so a late answer cannot show the wrong account.
  int _visit = 0;

  /// Goes up on every load, so an older answer cannot replace a newer one.
  int _load = 0;

  bool _signingIn = false;

  ApiClient get _api => ref.read(apiClientProvider);
  SessionStorage get _storage => ref.read(sessionStorageProvider);

  @override
  Future<MarketState?> build() async {
    if (await _storage.read() == null) return null;
    try {
      return MarketState(await _fetch());
    } on ApiException catch (error) {
      if (error.status == 401) return null;
      rethrow;
    }
  }

  Future<Account> _fetch() async {
    final data = await _api.get('/api/me');
    try {
      return Account.fromJson(data as Json);
    } on TypeError {
      throw const ApiException('This app could not read your account. It may need an update.');
    }
  }

  /// Returns what went wrong, or null.
  Future<String?> signIn(String path, Json body) async {
    if (_signingIn) return 'Wait for the other sign-in to finish.';
    _signingIn = true;
    try {
      await _api.signIn(path, body);
      final account = await _fetch();
      _visit++;
      state = AsyncData(MarketState(account));
      return null;
    } on Exception catch (error) {
      await signOut();
      return error is ApiException ? error.message : 'This phone could not keep you signed in. Try again.';
    } finally {
      _signingIn = false;
    }
  }

  /// The phone forgets the session first, so a slow connection cannot keep anyone signed in.
  Future<void> signOut() async {
    String? session;
    try {
      session = await _storage.read();
      await _storage.clear();
    } on Exception {
      // Secure storage failed. The server is still told below.
    }
    _visit++;
    state = const AsyncData(null);

    try {
      if (session != null) await _api.endSession(session);
    } on ApiException {
      // Not reached. The session still ends by itself on the server.
    }
  }

  Future<void> refresh() async {
    if (state.value == null) return;
    final visit = _visit;
    final load = ++_load;
    bool current() => visit == _visit && load == _load;

    try {
      final account = await _fetch();
      if (current()) state = AsyncData(MarketState(account));
    } on ApiException catch (error) {
      if (!current()) return;
      final shown = state.value;
      if (error.status == 401) {
        _visit++;
        state = const AsyncData(null);
      } else if (shown != null) {
        state = AsyncData(MarketState(shown.account, stale: true));
      }
    }
  }

  /// Sends one action. Returns what went wrong, or null once the server has confirmed it.
  /// Nothing is kept to send later: a payment must never go through after someone has moved on.
  Future<String?> act(String path, Json body) async {
    try {
      await _api.post(path, body);
      await refresh();
      return null;
    } on ApiException catch (error) {
      // Someone else may have been first, or it may have gone through. Show what is true now.
      if (error.failure != ApiFailure.offline) await refresh();
      return error.message;
    }
  }
}
