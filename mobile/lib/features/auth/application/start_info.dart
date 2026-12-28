import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/core/api/api_client.dart';

class DemoAccount {
  DemoAccount.fromJson(Json json)
    : id = json['id'] as String,
      name = json['name'] as String,
      role = json['role'] as String,
      about = (json['company'] ?? json['headline'] ?? '') as String,
      demoCode = json['demoCode'] as String;

  final String id, name, role, about, demoCode;
}

class Choice {
  Choice.fromJson(Json json)
    : id = json['id'] as String,
      label = json['label'] as String,
      online = json['online'] as bool? ?? false;

  final String id, label;
  final bool online;
}

class StartInfo {
  StartInfo.fromJson(Json json)
    : demoAccounts = [for (final item in json['demoAccounts'] as List) DemoAccount.fromJson(item as Json)],
      places = [for (final item in json['places'] as List) Choice.fromJson(item as Json)],
      services = [for (final item in json['services'] as List) Choice.fromJson(item as Json)];

  final List<DemoAccount> demoAccounts;
  final List<Choice> places, services;

  bool get isDemo => demoAccounts.isNotEmpty;
}

final startInfoProvider = FutureProvider<StartInfo>(
  (ref) async => StartInfo.fromJson(await ref.watch(apiClientProvider).get('/api/start') as Json),
);
