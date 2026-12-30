# LEX App

`lex-app` is the native Flutter rewrite of the LEX client and mobile application for iOS and Android.

## Architecture

- `lib/core` contains secure sessions, HTTP transport, configuration, typed models, and shared theme.
- `lib/features/auth` contains login and token persistence.
- `lib/features/insights` contains economic calendar, trading signals, and market news.
- `lib/features/home` owns the native tab shell and feature composition.

The API paths follow the public contracts already used by `lex-client`.

## Current migration scope

The signed-in navigation contains five destinations.

| Destination | Main actions |
| --- | --- |
| Home | Review account equity, featured instruments, market movers, signals, news and the calendar. Matched signals open the corresponding chart. |
| Quotes | Search and filter, reorder favorites, switch between compact and detailed rows, swipe left for shortcuts and open specifications. |
| Chart | Switch instruments and intervals, edit TradingView indicators, drawings and settings, and open an order ticket. |
| Trade | Check account metrics, positions, pending orders and history. Open a chart from a matching record. |
| Account | Switch or create accounts, manage funding and copy trading, review KYC, support, security and notification settings. |

The app supports session recovery, registration and password reset. The app stores theme, quote density and language preferences on the device.
Switch between Simplified Chinese, Traditional Chinese, English and Japanese at sign-in, in account settings or in support. The selection also sets the language for research, charts and new support requests. Existing chat messages and custom brand content retain their original language. Review the [release gates](../docs/flutter-release-validation.md)
for native configuration, CI and device acceptance. The Android manifest and iOS URL types use the `lexapp` scheme for `lexapp://kyc-result`. Check the callback after regenerating platform files. The identity provider must allow the new callback URL. The [CI workflow](../.github/workflows/lex-app.yml) pins Flutter 3.47.9.

## Market charts

Tap a symbol to open TradingView. Long-press or swipe left for shortcuts including instrument details.
Starred symbols persist in device secure storage per tenant, user and account.
Only the chart uses a WebView in this flow. Its files are bundled from
`lex-client/public/tradingview/charting_library` and the shared adapters in
`packages/` through relative symlinks. Build from the complete repository.
A temporary loopback server serves static chart assets. Flutter retains the
session, requests history for the selected symbol, and forwards matching
account-group quotes without exposing credentials to JavaScript.

The history endpoint uses `chart=true`, `klineType` and millisecond
`klineTime`. Use the raw timestamp for pagination and the broker calendar
display time for candles. The native selector offers 1, 5, 15 and 30 minutes,
1 and 4 hours, day, week and month. Chart drawings and indicators are scoped
to the tenant, user, account, group and symbol. The app remembers the last
successfully displayed symbol and interval for each account and checks that
the instrument is still available. The preview uses validated historical bars
while TradingView loads. Bundled symbol icons link to the MinIO seed assets.

When the market is closed, the latest valid two-sided quote and its timestamp
are for display only. Daily OHLC and change use the daily candle, which may
have been backfilled independently. While the feed is syncing or delayed,
the watchlist can show a dated, non-tradable reference. Only live Bid and Ask open the
native sell and buy forms respectively. Orders require a current quote for the
selected account group and a confirmed trading session. Temporary failures
reading accounts or symbols retry after 2, 5 and 12 seconds. Order submissions
are never retried automatically.

The ticket checks quote freshness, validates size and protection prices, then
requests a margin estimate before separate confirmation. An unconfirmed
submission locks that ticket. Follow the link to review positions or pending
orders for the same account. Close and cancel actions block back navigation
while awaiting a response. An ambiguous result never triggers a resubmission.
See the [mobile trading review](../docs/mobile-trading-review.md).

Run `node --test test/mobile_chart.test.mjs ../tests/chart-datafeed.test.mjs ../tests/kline-chart.test.mjs`
and `flutter test` from this directory.

## Local setup

Use Flutter 3.41 or newer and Dart 3.4 or newer within the constraints in
[pubspec.yaml](pubspec.yaml). The checked-in platform projects use the app IDs
below. If you regenerate them, follow the [CI steps](../.github/workflows/lex-app.yml)
and reapply the platform and Firebase configuration before building.

From this directory, prepare the Firebase files described below, then run the
following commands. Replace the example origin with the authorized test endpoint.

```sh
flutter pub get
python3 tool/configure_platforms.py
python3 tool/configure_firebase.py
flutter analyze
flutter test
flutter run --dart-define=LEX_ORIGIN=https://your-lex-host.example
```

Build both targets with:

```sh
flutter build apk --release --dart-define=LEX_ORIGIN=https://your-lex-host.example
flutter build ios --release --dart-define=LEX_ORIGIN=https://your-lex-host.example
```

Install full Xcode for iOS builds. Release builds require Apple signing.

## Firebase configuration and release evidence

[configure_firebase.py](tool/configure_firebase.py) expects Android
`com.lex.lex_app` and iOS `com.lex.lexApp` in the same Firebase project.
Store `google-services.json` and `GoogleService-Info.plist` under the ignored
`config/firebase/` directory. The script checks the IDs, configures the
Android plugin and installs the iOS plist.

Changing the Android application ID or iOS bundle ID creates a separate
app installation. The new installation cannot use the previous app ID for in-place updates. Users sign in again and register push notifications on the new installation. Register the new IDs in Firebase, set up signing and APNs,
and download matching configuration files. Do not edit identifiers in old
configuration files. Test the KYC callback and push registration on each device.

CI restores both files from `LEX_FIREBASE_ANDROID_BASE64` and
`LEX_FIREBASE_IOS_BASE64`. The workflow builds debug Android and unsigned
debug iOS targets. Verify release signing, APNs credentials, entitlements,
server delivery and real-device receipt separately.

The app registers FCM tokens on login and session restoration, listens for
rotation and unbinds on logout. The profile page shows registration status
and supports retry. API requests use `LEX_TENANT_ID` (default `000000`).
Registration uses `LEX_REGISTER_CODE` (default `STANDARD`).

The [December 15 validation record](../docs/flutter-release-validation.md)
covers an earlier SDK and CI run. Check the current build and delivery
environment before using those results for a release.
