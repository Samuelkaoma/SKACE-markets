import 'package:skace_markets/core/api/api_client.dart';

List<T> _list<T>(Json json, String key, T Function(Json) read) => [
  for (final item in json[key] as List? ?? const []) read(item as Json),
];

class NearbyTask {
  NearbyTask.fromJson(Json json)
    : id = json['id'] as String,
      title = json['title'] as String,
      description = json['description'] as String,
      company = json['company'] as String,
      service = json['service'] as String,
      price = json['price'] as int,
      distanceKm = (json['distanceKm'] as num?)?.round(),
      offeredToYou = json['offeredToYou'] as bool,
      posted = json['postedLabel'] as String,
      warning = switch (json['scamCheck']) {
        {'level': 'low'} => null,
        {'reason': final String reason} => reason,
        _ => null,
      };

  final String id, title, description, company, service, posted;
  final int price;
  final int? distanceKm;
  final bool offeredToYou;

  /// Why the scam check is worried, or null when it is not.
  final String? warning;

  String get distance => switch (distanceKm) {
    null => 'Online',
    0 => 'In your area',
    final km => 'About $km km',
  };
}

class PostedTask {
  PostedTask.fromJson(Json json)
    : id = json['id'] as String,
      title = json['title'] as String,
      service = json['service'] as String,
      area = json['area'] as String?,
      price = json['price'] as int,
      posted = json['postedLabel'] as String,
      covered = json['covered'] as bool;

  final String id, title, service, posted;
  final String? area;
  final int price;
  final bool covered;
}

class Hire {
  Hire.fromJson(Json json)
    : id = json['id'] as String,
      jobTitle = json['jobTitle'] as String,
      company = json['company'] as String,
      workerName = json['freelancerName'] as String,
      amount = json['amount'] as int,
      status = json['status'] as String,
      scope = json['scopeSummary'] as String,
      completion = json['completionSummary'] as String?,
      directions = json['directions'] as String?,
      reviewed = json['reviewed'] as bool,
      escrow = (json['escrow'] as Json?)?['status'] as String?,
      disputeReason = (json['escrow'] as Json?)?['disputeReason'] as String?;

  final String id, jobTitle, company, workerName, status, scope;
  final int amount;
  final String? completion, directions, escrow, disputeReason;
  final bool reviewed;

  bool get isOpen => status == 'active' || status == 'submitted';
}

class WorkSettings {
  WorkSettings.fromJson(Json json)
    : areaId = json['areaId'] as String,
      travelKm = json['travelKm'] as int,
      available = json['available'] as bool,
      services = [...(json['services'] as List).cast<String>()];

  final String areaId;
  final int travelKm;
  final bool available;
  final List<String> services;

  String get fingerprint => '$areaId $travelKm $available ${services.join(',')}';
}

/// One person's account, exactly as the server sends it for their session.
class Account {
  Account.fromJson(Json json) : this._(json['user'] as Json, json['dashboard'] as Json);

  Account._(Json user, Json dashboard)
    : id = user['id'] as String,
      name = user['name'] as String,
      isWorker = user['role'] == 'freelancer',
      wallet =
          ((dashboard['profile'] as Json)['walletBalance'] ??
                  (dashboard['profile'] as Json)['availableBalance'])
              as String,
      held =
          ((dashboard['profile'] as Json)['protectedPipeline'] ??
                  (dashboard['profile'] as Json)['heldBalance'])
              as String,
      nearbyTasks = _list(dashboard, 'nearbyTasks', NearbyTask.fromJson),
      postedTasks = _list(dashboard, 'quickTasks', PostedTask.fromJson),
      hires = _list(dashboard, 'hires', Hire.fromJson),
      settings = switch (dashboard['workSettings']) {
        final Json settings => WorkSettings.fromJson(settings),
        _ => null,
      };

  final String id, name, wallet, held;
  final bool isWorker;
  final List<NearbyTask> nearbyTasks;
  final List<PostedTask> postedTasks;
  final List<Hire> hires;
  final WorkSettings? settings;
}
