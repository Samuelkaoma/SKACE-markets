import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

abstract interface class SessionStorage {
  Future<String?> read();
  Future<void> write(String session);
  Future<void> clear();
}

/// Keeps the session in the Android Keystore or the iOS Keychain.
class SecureSessionStorage implements SessionStorage {
  const SecureSessionStorage();

  static const _key = 'session';
  static const _storage = FlutterSecureStorage(
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
  );

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String session) => _storage.write(key: _key, value: session);

  @override
  Future<void> clear() => _storage.delete(key: _key);
}

final sessionStorageProvider = Provider<SessionStorage>((_) => const SecureSessionStorage());
