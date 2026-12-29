# LEX Flutter release validation · 2026-12-15

Validation checkout: `codex/firebase-validation`, Flutter 3.24.5 / Dart 3.5.4.

This is a dated validation record for the checkout above, not the current SDK
baseline. The current `lex-app/pubspec.yaml` requires Flutter 3.41.0 or newer;
rerun the release checks with that baseline before treating this record as
current release evidence.

| Check | Evidence |
| --- | --- |
| Dart formatting | 45 files, 0 changes, exit 0 |
| Flutter analyzer | No issues found, exit 0 |
| Flutter tests | 10 passed, including OAuth, push lifecycle and risk disclosure |
| Firebase configuration | Both configs installed; project/application IDs validated; repeat install succeeded |
| Xcode project format | `plutil -lint ios/Runner.xcodeproj/project.pbxproj`: OK |
| Android debug build | Passed after pinning app_links 6.3.2; app-debug.apk generated (88 MB) |
| iOS unsigned debug build | Failed locally (`Application not configured for iOS`); full Xcode is absent |
| Hosted CI | Run 49264154718: neither job started; GitHub billing/spending restriction |

The earlier Firebase registration and GitHub configuration applied to the
previous app IDs. The LEX application IDs require matching Firebase apps and
CI secrets. Verify APNs credentials and delivery on signed devices before
release. The commands below use the new package names and do not constitute
a new acceptance run.

The existing frontend pre-commit hook could not run in this checkout because
`lex-client/.husky/_/husky.sh` is absent. The Flutter checks above were run directly.

Android build exposed an incompatible app_links 6.4.1 Gradle template. The
dependency is now pinned to 6.3.2 and locked; Android platform configuration
sets compileSdk 35 for the lifecycle plugin. Existing Android SDK licenses
were recognized during automatic installation of missing build tools/platforms.

## Android emulator and local backend

On 2026-12-15 the Android API 36 emulator signed in with a newly registered
local customer through the development gateway. The debug acceptance entry
point used the app's AuthRepository, Firebase Messaging and push service.
After initial registration, forcing token rotation triggered onTokenRefresh
and a second registration without signing in again or restarting the app.
Redis showed two distinct tokens in succession for the same installation.
The tenant and customer matched the login, the user index contained one
device and the TTL reset to 90 days. Logout removed both keys.

The authenticated POST routes are `/api/blade-message/push/devices/register`
and `/api/blade-message/push/devices/unregister`. Ownership comes from the
session. Unregister compares both owner and token to protect newer bindings.
Five backend tests passed, including controller validation and an isolated
Redis test for rotation, account transfer and stale logout.

To repeat on a disposable Google APIs emulator, start the local gateway on
8080 and run these commands in lex-app. The private JSON file must contain
the local test account's email and password. Keep it outside the repository.
The debug entry point consumes and deletes the copy inside the app sandbox.

```sh
adb reverse tcp:18080 tcp:8080
flutter build apk --debug --dart-define=LEX_LOCAL_LOGIN=true -t tool/push_acceptance.dart
adb install -r -t -g build/app/outputs/flutter-apk/app-debug.apk
adb shell 'run-as com.lex.lex_app sh -c "cat > cache/push-fixture.json"' < "$LEX_TEST_ACCOUNT_FILE"
adb shell am start -S -n com.lex.lex_app/.MainActivity
adb logcat -s flutter:I | grep LEX_CHECK
```

Check the current process for sign-in, FCM acquisition, registration, rotation
and unregistration. Verify the local Redis device hash and user set during the
two eight-second observation periods. Do not log token values. This checks
token management only. Notification delivery and physical devices are untested.
