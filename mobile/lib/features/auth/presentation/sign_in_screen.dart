import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:skace_markets/app/colors.dart';
import 'package:skace_markets/core/widgets/action_form.dart';
import 'package:skace_markets/core/widgets/notice.dart';
import 'package:skace_markets/features/auth/application/start_info.dart';
import 'package:skace_markets/features/auth/presentation/start_info_retry.dart';
import 'package:skace_markets/features/market/application/market_controller.dart';

class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});

  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<String?> _signIn() => ref.read(marketProvider.notifier).signIn('/api/auth/login', {
    'email': _email.text.trim(),
    'password': _password.text,
  });

  @override
  Widget build(BuildContext context) {
    final start = ref.watch(startInfoProvider);

    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            const SizedBox(height: 24),
            const Text(
              'Work near you, paid when it is done.',
              style: TextStyle(fontSize: 30, height: 1.1, fontWeight: FontWeight.w700, letterSpacing: -0.6),
            ),
            const SizedBox(height: 24),
            AutofillGroup(
              child: ActionForm(
                submitLabel: 'Sign in',
                onSubmit: _signIn,
                children: [
                  TextFormField(
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.username],
                    autocorrect: false,
                    decoration: const InputDecoration(labelText: 'Email'),
                    validator: (value) =>
                        RegExp(r'^\S+@\S+\.\S+$').hasMatch((value ?? '').trim()) ? null : 'Enter your email.',
                  ),
                  TextFormField(
                    controller: _password,
                    obscureText: true,
                    autofillHints: const [AutofillHints.password],
                    decoration: const InputDecoration(labelText: 'Password'),
                    validator: (value) => (value ?? '').isEmpty ? 'Enter your password.' : null,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 32),
            ...switch (start) {
              AsyncData(:final value) when value.isDemo => [_DemoAccounts(value.demoAccounts)],
              AsyncError() => const [StartInfoRetry()],
              _ => const [],
            },
          ],
        ),
      ),
    );
  }
}

class _DemoAccounts extends ConsumerStatefulWidget {
  const _DemoAccounts(this.accounts);

  final List<DemoAccount> accounts;

  @override
  ConsumerState<_DemoAccounts> createState() => _DemoAccountsState();
}

class _DemoAccountsState extends ConsumerState<_DemoAccounts> {
  bool _pending = false;
  String? _error;

  Future<void> _open(DemoAccount account) async {
    setState(() => _pending = true);
    final error = await ref.read(marketProvider.notifier).signIn('/api/auth/demo', {
      'userId': account.id,
      'demoCode': account.demoCode,
    });
    if (mounted) {
      setState(() {
        _pending = false;
        _error = error;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text('Or look around with a demo account', style: TextStyle(fontWeight: FontWeight.w600)),
      Text('Practice money only. Anyone can use these.', style: TextStyle(color: context.colors.mutedText)),
      const SizedBox(height: 8),
      if (_error case final error?) Notice(error, tone: Tone.bad, live: true),
      // Admin work needs a big screen, so admins use the website.
      for (final account in widget.accounts.where((account) => account.role != 'admin'))
        ListTile(
          contentPadding: EdgeInsets.zero,
          enabled: !_pending,
          title: Text(account.name),
          subtitle: Text('${account.role == 'freelancer' ? 'Worker' : 'Customer'}. ${account.about}'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => _open(account),
        ),
    ],
  );
}
