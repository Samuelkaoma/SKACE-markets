import 'package:flutter_test/flutter_test.dart';
import 'package:skace_markets/core/money.dart';
import 'package:skace_markets/features/tasks/presentation/post_task_form.dart';

void main() {
  test('money reads and prints without losing a ngwee', () {
    expect(formatMoney(35000), 'K350');
    expect(formatMoney(123456789), 'K1,234,567.89');
    expect(formatMoney(5), 'K0.05');
    expect(parseMoney('350'), 35000);
    expect(parseMoney(' 0.07 '), 7);
    expect(parseMoney('19.9'), 1990);
  });

  test('unclear amounts are refused, not guessed', () {
    for (final text in ['', '-5', '1,000', '1.234', '1e3', 'K50', '.5']) {
      expect(parseMoney(text), isNull, reason: text);
    }
  });

  test('a quick task has the same limits as the server', () {
    expect(validatePrice('0'), isNotNull);
    expect(validatePrice('5000'), isNull);
    expect(validatePrice('5000.01'), isNotNull);
  });
}
