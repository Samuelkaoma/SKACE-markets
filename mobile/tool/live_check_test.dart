// Runs one quick task from start to finish against a real server in demo mode, with the app's own code.
// flutter test tool/live_check_test.dart --dart-define=API_BASE_URL=http://localhost:3000
import 'package:flutter_test/flutter_test.dart';
import 'package:skace_markets/core/api/api_client.dart';
import 'package:skace_markets/core/api/api_exception.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';
import 'package:skace_markets/features/market/data/models.dart';

import '../test/helpers.dart';

class Person {
  Person(this.client);

  final ApiClient client;

  static Future<Person> signIn(DemoAccount account) async {
    final person = Person(ApiClient(MemorySession()));
    await person.client.signIn('/api/auth/demo', {'userId': account.id, 'demoCode': account.demoCode});
    return person;
  }

  Future<Account> read() async => Account.fromJson(await client.get('/api/me') as Json);
}

Matcher refusedWith(List<int> statuses) =>
    throwsA(isA<ApiException>().having((error) => error.status, 'status', isIn(statuses)));

void main() {
  test('a quick task goes from posted to paid', () async {
    final info = StartInfo.fromJson(await ApiClient(MemorySession()).get('/api/start') as Json);
    final workers = info.demoAccounts.where((account) => account.role == 'freelancer').take(2).toList();
    final customer = await Person.signIn(
      info.demoAccounts.firstWhere((account) => account.role == 'employer'),
    );
    final worker = await Person.signIn(workers.first);
    final rival = await Person.signIn(workers.last);

    for (final person in [worker, rival]) {
      await person.client.post('/api/work-settings', {
        'areaId': 'lusaka-chilenje',
        'travelKm': 10,
        'available': true,
        'services': ['tank-cleaning'],
      });
    }

    final title = 'Clean a tank ${DateTime.now().millisecondsSinceEpoch}';
    await customer.client.post('/api/quick-tasks', {
      'title': title,
      'description': 'Empty, scrub and rinse one water tank.',
      'serviceId': 'tank-cleaning',
      'areaId': 'lusaka-chilenje',
      'directions': 'The green gate by the market.',
      'price': 12.5,
    });

    final task = (await worker.read()).nearbyTasks.firstWhere((task) => task.title == title);
    expect(task.price, 1250);

    // Both press accept at the same moment. Exactly one gets it, and the other hears a clear no.
    final results = await Future.wait([
      for (final person in [worker, rival])
        person.client
            .post('/api/quick-tasks/accept', {'taskId': task.id})
            .then<int?>((_) => null, onError: (Object error) => (error as ApiException).status),
    ]);
    expect(results.where((status) => status == null), hasLength(1));
    expect(results.whereType<int>().single, isIn([404, 409]));
    final (winner, loser) = results.first == null ? (worker, rival) : (rival, worker);

    Future<Hire> hireFor(Person person) async =>
        (await person.read()).hires.firstWhere((hire) => hire.jobTitle == title);

    final hire = await hireFor(winner);
    expect(hire.escrow, 'LOCKED');
    expect(hire.directions, contains('green gate'));

    final body = {'hireId': hire.id};
    await expectLater(winner.client.post('/api/escrows/release', body), refusedWith([403]));
    await expectLater(
      loser.client.post('/api/hires/submit', {...body, 'completionSummary': 'I did not do this work.'}),
      refusedWith([403, 404]),
    );

    await winner.client.post('/api/hires/submit', {
      ...body,
      'completionSummary': 'Tank scrubbed and rinsed.',
    });
    await customer.client.post('/api/escrows/release', body);
    await expectLater(customer.client.post('/api/escrows/release', body), refusedWith([409, 422]));
    expect((await hireFor(winner)).escrow, 'RELEASED');

    await customer.client.post('/api/reviews', {...body, 'rating': 5, 'comment': 'Clean and on time.'});
    expect((await hireFor(customer)).reviewed, isTrue);
  }, timeout: const Timeout(Duration(minutes: 1)));
}
