import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:skace_markets/core/api/api_client.dart';
import 'package:skace_markets/core/storage/session_storage.dart';

class MemorySession implements SessionStorage {
  MemorySession([this.value]);

  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String session) async => value = session;

  @override
  Future<void> clear() async => value = null;
}

typedef Reply = ({int status, Object? body, String? cookie});

Reply ok(Object? data, {String? cookie}) =>
    (status: 200, body: {'success': true, 'data': data}, cookie: cookie);

Reply refused(int status, String message) => (
  status: status,
  body: {
    'success': false,
    'error': {'message': message},
  },
  cookie: null,
);

/// Stands in for the network. Each path answers with a function, so a test can change its mind.
class FakeServer implements HttpClientAdapter {
  final Map<String, Future<Reply> Function(RequestOptions)> routes = {};
  final List<RequestOptions> requests = [];
  bool offline = false;

  Iterable<RequestOptions> sentTo(String path) => requests.where((request) => request.path == path);

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? body, Future<void>? cancel) async {
    if (offline) throw const SocketException('Failed host lookup: skace');
    requests.add(options);
    final reply = await routes[options.path]!(options);
    return ResponseBody.fromString(
      jsonEncode(reply.body),
      reply.status,
      headers: {
        'content-type': ['application/json'],
        if (reply.cookie case final cookie?) 'set-cookie': [cookie],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

ApiClient clientFor(FakeServer server, SessionStorage session) =>
    ApiClient(session, dio: Dio()..httpClientAdapter = server);

dynamic overrides(FakeServer server, SessionStorage session) => [
  sessionStorageProvider.overrideWithValue(session),
  apiClientProvider.overrideWithValue(clientFor(server, session)),
];

Json task({String id = 'task-1'}) => {
  'id': id,
  'title': 'Clean a water tank',
  'description': 'A tank of 5,000 litres behind the house.',
  'company': 'Example Homes',
  'service': 'Tank cleaning',
  'price': 35000,
  'distanceKm': 3,
  'offeredToYou': false,
  'postedLabel': '5 minutes ago',
  'scamCheck': {'level': 'low', 'reason': 'Nothing worrying.'},
};

Json hire({String status = 'active', String? escrow = 'LOCKED', bool reviewed = false}) => {
  'id': 'hire-1',
  'jobTitle': 'Clean a water tank',
  'company': 'Example Homes',
  'freelancerName': 'Example Worker',
  'amount': 35000,
  'status': status,
  'scopeSummary': 'Empty, scrub and rinse the tank.',
  'completionSummary': null,
  'directions': null,
  'reviewed': reviewed,
  'escrow': escrow == null ? null : {'status': escrow, 'disputeReason': null},
};

Json workerAccount({String id = 'worker-1', List<Json>? tasks, List<Json> hires = const []}) => {
  'user': {'id': id, 'role': 'freelancer', 'name': 'Example Worker'},
  'dashboard': {
    'profile': {'walletBalance': 'K120', 'protectedPipeline': 'K0'},
    'workSettings': {
      'areaId': 'lusaka-cbd',
      'travelKm': 10,
      'available': true,
      'services': ['tank-cleaning'],
    },
    'nearbyTasks': tasks ?? [task()],
    'hires': hires,
  },
};

Json customerAccount({List<Json> hires = const []}) => {
  'user': {'id': 'customer-1', 'role': 'employer', 'name': 'Example Customer'},
  'dashboard': {
    'profile': {'availableBalance': 'K900', 'heldBalance': 'K350'},
    'quickTasks': <Json>[],
    'hires': hires,
  },
};

final startInfo = {
  'demoAccounts': <Json>[],
  'places': [
    {'id': 'lusaka-cbd', 'label': 'Lusaka, town centre'},
  ],
  'services': [
    {'id': 'tank-cleaning', 'label': 'Tank cleaning', 'online': false},
  ],
};
