import 'package:flutter/foundation.dart';

abstract final class Env {
  static const _url = String.fromEnvironment('API_BASE_URL', defaultValue: 'https://skace.samuelkaoma.dev');

  /// The session travels with every request, so a released app only talks over HTTPS.
  static String get apiBaseUrl {
    if (kReleaseMode && !_url.startsWith('https://')) {
      throw StateError('API_BASE_URL must use https in a release build.');
    }
    return _url;
  }
}
