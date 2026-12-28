# SKACE Markets for Android and iOS

One Flutter app for workers and customers. Workers see tasks near them, accept them, send their work and
get paid. Customers post tasks, pay and leave reviews. Admins use the website.

## Run it

```
flutter run                                                        # the demo site
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000        # your computer, from the Android emulator
```

A released app refuses an address without HTTPS.

## Checks

```
flutter analyze
flutter test
flutter test tool/live_check_test.dart --dart-define=API_BASE_URL=http://localhost:3000
```

The last one posts, accepts, pays and reviews one task on a real server in demo mode.

## How it fits together

| Folder | Job |
| --- | --- |
| `lib/app` | Theme, screens and which one to show |
| `lib/core` | API, session storage, money and shared parts |
| `lib/features` | One folder each: sign-in, market data, tasks, work, account |
| `test` | Money, session and screen tests with a stand-in server |

## Rules the code must keep

- **The server decides.** The app never works out who may do something.
- **Done means the server said so.** With no connection, nothing is sent and nothing is saved for later.
  When an answer is lost, the app says it does not know, and reads the account again.
- **Money is whole ngwee**, as on the server.
- **The session is kept in the phone's secure storage** and only ever sent to the one address.

## Not done yet

- Jobs with applications, services, bug hunts, the forum, new accounts and forgotten passwords are only on the website.
- The app has not been run on an iPhone. Building it needs a Mac with Xcode.
- It is signed with the debug key and has the Flutter icon. Both must change before a store release.
- There are no notifications.
