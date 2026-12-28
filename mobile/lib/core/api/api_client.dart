import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/api/api_exception.dart';
import 'package:skace_markets/core/config/env.dart';
import 'package:skace_markets/core/storage/session_storage.dart';

typedef Json = Map<String, dynamic>;

final apiClientProvider = Provider<ApiClient>((ref) => ApiClient(ref.watch(sessionStorageProvider)));

class ApiClient {
  ApiClient(this._storage, {Dio? dio}) : _dio = dio ?? Dio() {
    _dio.options
      ..baseUrl = Env.apiBaseUrl
      ..connectTimeout = const Duration(seconds: 15)
      ..receiveTimeout = const Duration(seconds: 20)
      ..sendTimeout = const Duration(seconds: 20)
      // A redirect could carry the session to another address.
      ..followRedirects = false;
  }

  final SessionStorage _storage;
  final Dio _dio;

  Future<Object?> get(String path) => _send('GET', path);

  Future<Object?> post(String path, [Json body = const {}]) => _send('POST', path, body);

  /// Signs in and keeps the session cookie the server sets.
  Future<void> signIn(String path, Json body) async {
    final response = await _request('POST', path, body);
    // Something in between may add cookies of its own, so look for ours by name.
    final session = [
      for (final cookie in response.headers.map['set-cookie'] ?? const <String>[])
        if (cookie.startsWith('skace_session=')) cookie.split(';').first,
    ].firstOrNull;
    if (session == null) throw const ApiException('The server did not start a session. Try again.');
    await _storage.write(session);
  }

  /// Ends a session the phone has already forgotten.
  Future<void> endSession(String session) => _request('POST', '/api/auth/logout', const {}, session);

  Future<Object?> _send(String method, String path, [Json? body]) async {
    final session = await _storage.read();
    try {
      final response = await _request(method, path, body, session);
      return (response.data as Json)['data'];
    } on ApiException catch (error) {
      // Only end the session this request used. A newer sign-in stays.
      if (error.status == 401 && session != null && session == await _storage.read()) {
        await _storage.clear();
      }
      rethrow;
    }
  }

  Future<Response<Object?>> _request(String method, String path, [Json? body, String? session]) async {
    try {
      final response = await _dio.request<Object?>(
        path,
        data: body,
        options: Options(
          method: method,
          contentType: body == null ? null : Headers.jsonContentType,
          headers: {'cookie': ?session},
        ),
      );
      if (response.data is! Json) {
        throw _noClearAnswer(method);
      }
      return response;
    } on DioException catch (error) {
      throw toApiException(error);
    }
  }
}

ApiException toApiException(DioException error) {
  final status = error.response?.statusCode;

  if (status != null) {
    final data = error.response?.data;
    final details = data is Json ? data['error'] : null;
    // A server or gateway error does not say whether the work was done.
    if (status >= 500 || details is! Json) return _noClearAnswer(error.requestOptions.method, status);

    final message = switch (details) {
      {'fieldErrors': final Json fields} when fields.isNotEmpty => (fields.values.first as List).first,
      _ => details['message'],
    };
    return ApiException('$message', status: status);
  }

  return _neverSent(error)
      ? const ApiException('You are offline. Nothing was sent.', failure: ApiFailure.offline)
      : _noClearAnswer(error.requestOptions.method);
}

ApiException _noClearAnswer(String method, [int? status]) => ApiException(
  method == 'GET'
      ? 'SKACE Markets is not answering properly. Try again soon.'
      : 'No clear answer came back, so we cannot tell if this went through. Check before you try again.',
  status: status,
  failure: ApiFailure.unconfirmed,
);

bool _neverSent(DioException error) {
  if (error.type == DioExceptionType.connectionTimeout) return true;
  final cause = error.error;
  return cause is SocketException &&
      RegExp('Failed host lookup|Connection refused|Connection failed|unreachable').hasMatch('$cause');
}
