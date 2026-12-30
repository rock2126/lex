import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';
import '../../core/network/lex_api_client.dart';
import '../../core/notifications/push_notification_service.dart';
import '../../core/theme/app_theme.dart';
import '../home/assets_page.dart';
import '../portfolio/funding_page.dart';
import '../portfolio/records_page.dart';
import '../social/social_page.dart';
import '../social/social_repository.dart';
import 'kyc_page.dart';
import 'notifications_page.dart';
import 'risk_disclosure_page.dart';
import 'security_page.dart';
import 'support_page.dart';
import 'transfer_page.dart';

class ProfilePage extends StatelessWidget {
  const ProfilePage(
      {required this.api,
      required this.userId,
      required this.account,
      required this.switchAccount,
      required this.createAccount,
      required this.onSignedOut,
      required this.push,
      required this.hidden,
      required this.toggle,
      required this.refresh,
      required this.onHistory,
      super.key});
  final LexApiClient api;
  final String userId;
  final TradingAccount? account;
  final bool hidden;
  final VoidCallback switchAccount, createAccount, toggle, onHistory;
  final Future<void> Function() onSignedOut, refresh;
  final PushNotificationService push;
  Future<void> _signOut(BuildContext context) async {
    final sure = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
                title: Text(context.displayStrings.signOutQuestion),
                content: Text(context.displayStrings.signOutHint),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: Text(context.displayStrings.cancel)),
                  TextButton(
                      onPressed: () => Navigator.pop(ctx, true),
                      child: Text(context.displayStrings.signOut))
                ]));
    if (sure != true || !context.mounted) return;
    try {
      await onSignedOut();
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(context.displayStrings.signOutFailed)));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = account;
    Future<void> open(Widget page) async {
      await Navigator.of(context)
          .push(MaterialPageRoute<void>(builder: (_) => page));
      if (context.mounted) await refresh();
    }

    void funding(
        {bool withdraw = false, FundingPane pane = FundingPane.methods}) {
      if (a?.live == true) {
        open(FundingPage(
            api: api, accountId: a!.id, withdraw: withdraw, initialPane: pane));
      }
    }

    return RefreshIndicator(
        onRefresh: refresh,
        child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 32),
            children: [
              Card(
                  child: ListTile(
                      leading: CircleAvatar(
                          backgroundColor: context.palette.primaryContainer,
                          child: Icon(Icons.person_rounded,
                              color: context.palette.primary)),
                      title: Text(
                          a?.badge(context.displayStrings) ??
                              context.displayStrings.openTradingAccount,
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(a?.tradingAllowed == true
                          ? context.displayStrings.tradingEnabled
                          : context.displayStrings.tradingDisabled),
                      trailing: a == null
                          ? const Icon(Icons.chevron_right)
                          : Row(mainAxisSize: MainAxisSize.min, children: [
                              Text(context.displayStrings.switchAccount,
                                  style: TextStyle(
                                      color: context.palette.primary,
                                      fontSize: 13)),
                              const Icon(Icons.expand_more, size: 18)
                            ]),
                      onTap: a == null ? createAccount : switchAccount)),
              if (a != null) ...[
                const SizedBox(height: 12),
                BalancePanel(
                    account: a,
                    hidden: hidden,
                    toggle: toggle,
                    actions: a.live
                        ? Row(children: [
                            Expanded(
                                child: FilledButton.tonal(
                                    onPressed: () => funding(withdraw: true),
                                    child:
                                        Text(context.displayStrings.withdraw))),
                            const SizedBox(width: 12),
                            Expanded(
                                child: FilledButton(
                                    onPressed: () => funding(),
                                    child:
                                        Text(context.displayStrings.deposit)))
                          ])
                        : null),
                MenuGroup(context.displayStrings.accountsAndFunds, [
                  if (a.live)
                    MenuLink(
                        Icons.receipt_long_outlined,
                        context.displayStrings.fundingHistory,
                        () => funding(pane: FundingPane.history)),
                  MenuLink(
                      Icons.account_balance_wallet_outlined,
                      context.displayStrings.transactions,
                      () => open(Scaffold(
                          appBar: AppBar(
                              title: Text(context.displayStrings.transactions)),
                          body: RecordsPage(api: api, accountId: a.id)))),
                  if (a.live)
                    MenuLink(
                        Icons.credit_card_outlined,
                        context.displayStrings.bankAndAddresses,
                        () => funding(
                            withdraw: true, pane: FundingPane.addresses)),
                  if (a.live)
                    MenuLink(Icons.swap_horiz, context.displayStrings.transfer,
                        () => open(TransferPage(api: api, userId: userId))),
                  MenuLink(Icons.bar_chart_rounded,
                      context.displayStrings.tradeHistory, onHistory),
                  MenuLink(
                      Icons.groups_outlined,
                      context.displayStrings.myCopyTrading,
                      () => open(SocialPage(
                          repository: SocialRepository(api), accountId: a.id)))
                ])
              ],
              MenuGroup(context.displayStrings.accountManagement, [
                MenuLink(Icons.person_add_alt,
                    context.displayStrings.openTradingAccount, createAccount),
                MenuLink(Icons.badge_outlined, context.displayStrings.identity,
                    () => open(KycPage(api: api))),
                MenuLink(
                    Icons.security_outlined,
                    context.displayStrings.security,
                    () => open(SecurityPage(api: api))),
                MenuLink(
                    Icons.policy_outlined,
                    context.displayStrings.riskAndSuitability,
                    () => open(const RiskDisclosurePage()))
              ]),
              MenuGroup(context.displayStrings.services, [
                MenuLink(
                    Icons.mail_outline,
                    context.displayStrings.notifications,
                    () => open(NotificationsPage(api: api))),
                MenuLink(
                    Icons.headset_mic_outlined,
                    context.displayStrings.liveSupport,
                    () => open(SupportPage(api: api))),
                MenuLink(
                    Icons.settings_outlined,
                    context.displayStrings.settings,
                    () => open(_Settings(push: push, userId: userId)))
              ]),
              const SizedBox(height: 18),
              TextButton(
                  onPressed: () => _signOut(context),
                  child: Text(context.displayStrings.signOut,
                      style: const TextStyle(color: Color(0xffbb3344))))
            ]));
  }
}

class _Settings extends StatelessWidget {
  const _Settings({required this.push, required this.userId});
  final PushNotificationService push;
  final String userId;

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: Text(context.displayStrings.settings)),
      body: ListView(padding: const EdgeInsets.all(14), children: [
        MenuGroup(
            context.displayStrings.appearance, const [AppearanceSettings()]),
        MenuGroup(context.displayStrings.notification, [
          ValueListenableBuilder<PushState>(
              valueListenable: push.state,
              builder: (_, state, child) => ListTile(
                  leading: const Icon(Icons.notifications_outlined),
                  title: Text(context.displayStrings.pushNotifications),
                  subtitle: Text(switch (state) {
                    PushState.registered =>
                      context.displayStrings.registeredDevice,
                    PushState.registering => context.displayStrings.connecting,
                    PushState.denied =>
                      context.displayStrings.allowNotifications,
                    PushState.failed => context.displayStrings.pushFailed,
                    PushState.idle => context.displayStrings.enablePush
                  }),
                  onTap: state == PushState.registering ||
                          state == PushState.registered
                      ? null
                      : () => push.start(userId)))
        ]),
        MenuGroup(context.displayStrings.languageTitle, [
          for (final item in informationLanguages.entries)
            ListTile(
                title: Text(item.value),
                trailing: context.displayStrings.language == item.key
                    ? Icon(Icons.check, color: context.palette.primary)
                    : null,
                onTap: () {
                  if (context.displayStrings.language == item.key) return;
                  DisplayScope.update(context, language: item.key);
                })
        ])
      ]));
}
