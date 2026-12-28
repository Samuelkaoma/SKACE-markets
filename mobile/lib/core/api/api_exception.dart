enum ApiFailure {
  /// The server answered and said no.
  refused,

  /// The request never left the phone.
  offline,

  /// It may have reached the server, but no answer came back.
  unconfirmed,
}

class ApiException implements Exception {
  const ApiException(this.message, {this.failure = ApiFailure.refused, this.status});

  final String message;
  final ApiFailure failure;
  final int? status;

  @override
  String toString() => message;
}
