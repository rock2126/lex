typedef SupportJson = Map<String, dynamic>;

int supportNumber(Object? value) => int.tryParse('$value') ?? 0;

final _internalRole = RegExp(
    '管理[员員者人]|主管|超管|后[台臺]|後[台臺]|系[统統]|坐席|admin|supervisor|superuser|root|quảntrị',
    caseSensitive: false);

String _supportName(Object? raw) {
  final name = raw is String ? raw.trim() : '';
  final compact = name.replaceAll(RegExp(r"[ .·’'_-]"), '');
  if (name.length > 32 ||
      !RegExp(r"^[\p{L}\p{M} .·’'-]+$", unicode: true).hasMatch(name) ||
      _internalRole.hasMatch(compact)) {
    return '';
  }
  return name;
}

enum SupportScope {
  guest,
  user;

  String get root => '/api/im-manager/$name';
  String path(String id) => '$root/sessions/${Uri.encodeComponent(id)}';
}

class SupportSession {
  SupportSession(SupportJson json)
      : id = '${json['id'] ?? ''}',
        state = json['state'] ?? 'AI',
        agent = json['agent'] ?? '',
        version = supportNumber(json['version']),
        subject = json['subject'] ?? '',
        preview = json['preview'] ?? '',
        unread = supportNumber(json['unread']),
        seq = supportNumber(json['seq']),
        updatedAt = supportNumber(json['updatedAt']),
        direct = json['kind'] == 'DIRECT' {
    if (id.isEmpty) throw const FormatException('Missing support session ID');
  }
  final String id, state, agent, subject, preview;
  final int version, updatedAt, seq, unread;
  final bool direct;
  bool get closed => state == 'CLOSED';
}

class SupportMessage {
  SupportMessage(SupportJson json)
      : seq = supportNumber(json['seq']),
        author = json['author'] ?? '',
        authorName = _supportName(json['authorName']),
        kind = json['kind'] ?? '',
        body = json['body'] ?? '',
        time = DateTime.fromMillisecondsSinceEpoch(
            supportNumber(json['createdAt'])),
        filename = json['attachment']?['name'],
        mediaType = json['attachment']?['mediaType'] ?? '';
  final int seq;
  final String author, authorName, kind, body, mediaType;
  bool get asksAboutDeposit =>
      kind == 'USER' &&
      RegExp(r'入金|充值|儲值|deposit|USDT', caseSensitive: false).hasMatch(body);
  final String? filename;
  final DateTime time;
}

class SupportThread {
  SupportThread(SupportJson json)
      : session = SupportSession(json['session']),
        read = supportNumber(json['readSeq']),
        otherRead = supportNumber(json['otherReadSeq']),
        snoozedUntil = supportNumber(json['snoozedUntil']),
        agent = _supportName(json['agentName']),
        messages = (json['messages'] as List)
            .cast<SupportJson>()
            .map(SupportMessage.new)
            .toList();
  final SupportSession session;
  final int read, otherRead, snoozedUntil;
  final String agent;
  final List<SupportMessage> messages;
}

class SupportDeposit {
  SupportDeposit(SupportJson json)
      : id = '${json['id']}',
        orderNo = '${json['orderNo']}',
        amount = '${json['amount']} ${json['currency']}',
        createdAt = DateTime.fromMillisecondsSinceEpoch(
            supportNumber(json['createdAt'])),
        status = '${json['status']}';
  final String id, orderNo, amount, status;
  final DateTime createdAt;
}
