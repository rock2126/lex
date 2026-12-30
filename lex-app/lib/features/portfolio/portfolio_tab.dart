import '../../core/l10n/app_messages.dart';

/// A receipt is a reason to open a list, never a replacement for its data.
enum PortfolioTab {
  positions('BAG'),
  pending('ENTRUST'),
  closed('FINISH'),
  cancelled('CANCEL');

  const PortfolioTab(this.status);
  final String status;

  String title(DisplayStrings strings) => switch (this) {
        positions => strings.positions,
        pending => strings.pending,
        closed => strings.closed,
        cancelled => strings.cancelled,
      };
}
