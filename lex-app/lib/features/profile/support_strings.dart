import 'package:flutter/material.dart';

import '../../core/theme/display_preferences.dart';

extension SupportLocale on BuildContext {
  SupportStrings get support =>
      SupportStrings(DisplayScope.of(this)?.language ?? 'zh-CN');
}

class SupportStrings extends DisplayStrings {
  const SupportStrings(super.language);

  String get back => text('返回', '返回', 'Back', '戻る');
  String get home => text('首页', '首頁', 'Home', 'ホーム');
  String get messages => text('消息', '訊息', 'Messages', 'メッセージ');
  String get help => text('帮助', '說明', 'Help', 'ヘルプ');
  String get helpCenter => text('帮助中心', '說明中心', 'Help center', 'ヘルプセンター');
  String get close => text('关闭客服', '關閉客服', 'Close support', 'サポートを閉じる');
  String get greeting => text('你好，有什么可以帮你？', '您好，有什麼可以協助您？',
      'Hi, how can we help?', 'こんにちは。どのようなご用件ですか？');
  String get online => text('客服在线', '客服在線', 'Online', '対応中');
  String get offline => text('当前可留言', '目前可留言', 'Leave a message', 'メッセージを残せます');
  String get hours => text('服务时间', '服務時間', 'Hours', '受付時間');
  String get newChat =>
      text('发起新咨询', '開始新對話', 'Start a new chat', '新しいチャットを開始');
  String get startOver =>
      text('发起新咨询？', '開始新對話？', 'Start a new chat?', '新しいチャットを開始しますか？');
  String get endPrevious => text(
      '当前会话将结束，聊天记录保留在消息中。',
      '目前的對話將結束，紀錄會保留在訊息中。',
      'This chat will end. You can still find it in Messages.',
      '現在のチャットを終了します。履歴はメッセージで確認できます。');
  String get endAndStart =>
      text('结束并新建', '結束並新建', 'End and start new chat', '終了して新規作成');
  String get openFailed => text('暂时无法打开会话，请重试', '暫時無法開啟對話，請重試',
      'Could not open the chat. Please try again.', 'チャットを開けません。もう一度お試しください。');
  String get linkGuest =>
      text('关联访客记录', '連結訪客紀錄', 'Link guest chats', 'ゲスト履歴を連携');
  String get linkQuestion =>
      text('关联访客记录？', '連結訪客紀錄？', 'Link guest chats?', 'ゲスト履歴を連携しますか？');
  String get linkDetails => text(
      '本次访客会话将结束，聊天记录会永久关联至当前登录账户。',
      '這次訪客對話將結束，對話紀錄會永久連結至目前登入的帳戶。',
      'This guest chat will end. Its history will be permanently linked to the account you are signed in to.',
      'ゲストのチャットを終了し、現在ログイン中のアカウントに履歴を永続的に紐付けます。');
  String get confirmLink => text('确认关联', '確認連結', 'Link chats', '連携する');
  String get linked =>
      text('访客记录已关联', '訪客紀錄已連結', 'Guest chats linked', 'ゲスト履歴を連携しました');
  String get linkFailed => text(
      '记录关联未确认，请重试',
      '未能確認連結，請重試',
      'Could not confirm the link. Please try again.',
      '連携を確認できません。もう一度お試しください。');
  String get recentFailed => text('最近会话加载失败，点击重试', '最近的對話載入失敗，點按重試',
      'Could not load recent chats. Tap to retry.', '最近のチャットを読み込めません。タップして再試行');
  String get faq =>
      text('常见问题', '常見問題', 'Frequently asked questions', 'よくある質問');
  String get searchHelp =>
      text('搜索帮助中心', '搜尋說明中心', 'Search the help center', 'ヘルプセンターを検索');
  String get subject => text('在线咨询', '線上諮詢', 'Support chat', 'お問い合わせ');
  String get previous => text('上一次咨询', '上一次諮詢', 'Previous chat', '前回のチャット');
  String get resume => text('继续对话', '繼續對話', 'Continue chat', 'チャットを続ける');
  String get resolved => text('已解决', '已解決', 'Resolved', '解決済み');
  String get active => text('进行中', '進行中', 'In progress', '対応中');
  String get historyFailed =>
      text('加载失败，重试', '載入失敗，重試', 'Could not load chats. Retry', '読み込めません。再試行');
  String get loadMore => text('加载更多', '載入更多', 'Load more', 'さらに表示');
  String get noChats => text('暂无会话', '暫無對話', 'No chats yet', 'チャット履歴はありません');
  String get articlesFailed => text('文章加载失败，点击重试', '文章載入失敗，點按重試',
      'Could not load articles. Tap to retry.', '記事を読み込めません。タップして再試行');
  String get noArticles =>
      text('暂无相关文章', '暫無相關文章', 'No matching articles', '該当する記事はありません');
  String get searchArticles => text('搜索文章', '搜尋文章', 'Search articles', '記事を検索');
  String get contact => text('咨询客服', '聯絡客服', 'Contact support', 'サポートに問い合わせる');
  String get moreHelp => text('仍需帮助，咨询客服', '仍需協助？聯絡客服',
      'Still need help? Contact support', '解決しない場合はお問い合わせください');
  String get assistant => text('智能助手', '智慧助理', 'AI assistant', 'AIアシスタント');
  String get waiting =>
      text('等待人工接待', '等候客服人員', 'Waiting for an agent', '担当者を待っています');
  String get tooLong => text('消息过长，请缩短后再发送', '訊息過長，請縮短後再傳送',
      'Please shorten your message before sending.', 'メッセージを短くしてから送信してください。');
  String get endChat =>
      text('结束本次咨询？', '結束這次諮詢？', 'End this chat?', 'このチャットを終了しますか？');
  String get endDetails => text(
      '会话结束后，可在消息中查看记录。',
      '對話結束後，可在訊息中查看紀錄。',
      'You can find this chat in Messages after it ends.',
      '終了後もメッセージで履歴を確認できます。');
  String get confirmEnd => text('确认结束', '確認結束', 'End chat', '終了する');
  String get actionFailed => text(
      '操作未确认，正在刷新会话',
      '操作尚未確認，正在重新整理對話',
      'Could not confirm the action. Refreshing chat…',
      '操作を確認できません。チャットを更新しています。');
  String get shareQuestion => text('分享入金订单并转人工？', '分享入金訂單並轉接客服？',
      'Share this deposit and connect to an agent?', '入金注文を共有して担当者に接続しますか？');
  String get shareDetails => text('仅与有权限的客服共享这笔订单。', '僅與有權限的客服人員分享這筆訂單。',
      'Only authorized agents can view this order.', 'この注文は権限のある担当者のみが閲覧できます。');
  String get confirmShare => text('确认分享', '確認分享', 'Share', '共有する');
  String get ordersFailed => text(
      '加载入金订单失败，请重试',
      '載入入金訂單失敗，請重試',
      'Could not load deposits. Please try again.',
      '入金注文を読み込めません。もう一度お試しください。');
  String get upload => text('上传附件', '上傳附件', 'Upload a file', 'ファイルを添付');
  String get fileLimit => text('最多 5 MB', '最多 5 MB', 'Up to 5 MB', '最大 5 MB');
  String get deposit => text('入金订单', '入金訂單', 'Deposit order', '入金注文');
  String get fileSize => text('请选择不超过 5 MB 的非空附件', '請選擇不超過 5 MB 的非空白檔案',
      'Choose a non-empty file up to 5 MB.', '空でない 5 MB 以下のファイルを選択してください。');
  String get sendFile =>
      text('发送附件？', '傳送附件？', 'Send this file?', '添付ファイルを送信しますか？');
  String get confirmSend => text('确认发送', '確認傳送', 'Send', '送信する');
  String get readFailed => text(
      '读取失败，请重试',
      '讀取失敗，請重試',
      'Could not read the file. Please try again.',
      'ファイルを読み込めません。もう一度お試しください。');
  String get snoozed => text('等待跟进', '等待跟進', 'Awaiting follow-up', '対応待ち');
  String get handoff => text('转人工', '轉接客服', 'Live agent', '担当者へ');
  String get actions => text('会话操作', '對話選項', 'Chat options', 'チャットの操作');
  String get closeChat => text('结束会话', '結束對話', 'End chat', 'チャットを終了');
  String get syncFailed => text('消息同步失败，点击重试', '訊息同步失敗，點按重試',
      'Could not sync messages. Tap to retry.', 'メッセージを同期できません。タップして再試行');
  String get ended => text('会话已结束', '對話已結束', 'Chat ended', 'チャットは終了しました');
  String get prompt =>
      text('有什么可以帮你？', '有什麼可以協助您？', 'How can we help?', 'どのようなご用件ですか？');
  String get today => text('今天', '今天', 'Today', '今日');
  String get sendFailed => text('发送失败', '傳送失敗', 'Send failed', '送信できません');
  String get cancel => text('取消', '取消', 'Cancel', 'キャンセル');
  String get pickDeposit =>
      text('选择入金订单', '選擇入金訂單', 'Choose a deposit', '入金注文を選択');
  String get tooLongEmoji => text('消息过长，请缩短后再添加表情', '訊息過長，請縮短後再加入表情符號',
      'Shorten your message before adding emoji.', 'メッセージを短くしてから絵文字を追加してください。');
  String get attachment => text('附件', '附件', 'Attach', '添付');
  String get draft => text('输入消息…', '輸入訊息…', 'Type a message…', 'メッセージを入力…');
  String get emoji => text('表情', '表情符號', 'Emoji', '絵文字');
  String get send => text('发送消息', '傳送訊息', 'Send message', 'メッセージを送信');
  String get noOrders =>
      text('暂无入金订单', '暫無入金訂單', 'No deposit orders', '入金注文はありません');
  String get chooseOrder => text(
      '选择要分享的入金订单', '選擇要分享的入金訂單', 'Choose a deposit to share', '共有する入金注文を選択');
  String get orderUnavailable => text('订单不可用或无查看权限', '訂單無法使用或無權查看',
      'Order unavailable or access denied.', '注文を表示できないか、閲覧権限がありません。');
  String get imageUnavailable =>
      text('图片不可用', '圖片無法使用', 'Image unavailable', '画像を表示できません');
  String get fileUnavailable => text(
      '附件不可用，请稍后重试',
      '附件無法使用，請稍後再試',
      'File unavailable. Please try again later.',
      '添付ファイルを表示できません。しばらくしてからお試しください。');
  String get me => text('我', '我', 'You', '自分');
  String get read => text('已读', '已讀', 'Read', '既読');
  String get sent => text('已发送', '已傳送', 'Sent', '送信済み');
  String get ratingFailed => text(
      '评价未确认，请重试',
      '評價未確認，請重試',
      'Could not confirm your rating. Please try again.',
      '評価を確認できません。もう一度お試しください。');
  String get ratingLoadFailed => text('评价加载失败，点击重试', '評價載入失敗，點按重試',
      'Could not load your rating. Tap to retry.', '評価を読み込めません。タップして再試行');
  String get ratingQuestion => text('本次服务体验如何？', '這次的服務體驗如何？',
      'How was your experience?', '今回のサポートはいかがでしたか？');
  String get unresolved => text('未解决', '未解決', 'Unresolved', '未解決');
  String get followUp => text('待跟进', '待跟進', 'Needs follow-up', '要フォロー');
  String get comment =>
      text('补充意见（选填）', '補充意見（選填）', 'Comments (optional)', 'コメント（任意）');
  String get submitRating => text('提交评价', '送出評價', 'Submit rating', '評価を送信');
  String get faces => text('笑脸与情感', '笑臉與情感', 'Smileys and emotion', '顔と感情');
  String get people =>
      text('人物与手势', '人物與手勢', 'People and gestures', '人とジェスチャー');
  String get nature => text('动物与自然', '動物與自然', 'Animals and nature', '動物と自然');
  String get food => text('食物与饮品', '食物與飲品', 'Food and drink', '食べ物と飲み物');
  String get travel => text('旅行与地点', '旅行與地點', 'Travel and places', '旅行と場所');
  String get activities => text('活动', '活動', 'Activities', 'アクティビティ');
  String get objects => text('物品', '物品', 'Objects', '物');
  String get symbols => text('符号', '符號', 'Symbols', '記号');
  String get flags => text('旗帜', '旗幟', 'Flags', '旗');
  String get recent => text('最近使用', '最近使用', 'Recently used', '最近使った絵文字');
  String get common => text('常用表情', '常用表情符號', 'Frequently used', 'よく使う絵文字');
  String get defaultTone =>
      text('默认肤色', '預設膚色', 'Default skin tone', 'デフォルトの肌の色');
  String get emojiFailed => text('表情加载失败，请重新打开', '表情符號載入失敗，請重新開啟',
      'Could not load emoji. Reopen the picker.', '絵文字を読み込めません。もう一度開いてください。');
  String get searchEmoji => text('搜索表情', '搜尋表情符號', 'Search emoji', '絵文字を検索');
  String get clearSearch => text('清空搜索', '清除搜尋', 'Clear search', '検索をクリア');
  String get closeEmoji =>
      text('关闭表情', '關閉表情符號', 'Close emoji picker', '絵文字を閉じる');
  String get results => text('搜索结果', '搜尋結果', 'Results', '検索結果');
  String get toneHint =>
      text('长按切换肤色', '長按切換膚色', 'Hold to change skin tone', '長押しで肌の色を変更');
  String get noRecent =>
      text('暂无最近使用的表情', '尚無最近使用的表情符號', 'No recent emoji', '最近使った絵文字はありません');
  String get noEmoji => text('没有找到表情，请换个关键词', '找不到表情符號，請更換關鍵字',
      'No emoji found. Try another keyword.', '絵文字が見つかりません。別のキーワードで検索してください。');
  String brand(String name) =>
      text('$name 客服', '$name 客服', '$name Support', '$name サポート');
  String stars(int n) =>
      text('$n 星', '$n 星', n == 1 ? '1 star' : '$n stars', '星$n');
  String thanks(int n) => text('感谢你的 $n 星评价', '感謝您的 $n 星評價',
      'Thank you for your $n-star rating', '星$nの評価をありがとうございます');

  String status(String state) => switch (state) {
        'CLOSED' => resolved,
        'WAITING' => text('排队中，可继续留言', '排隊中，可繼續留言',
            'Queued, you can still leave a message', '順番待ち中もメッセージを送信できます'),
        'HUMAN' => text('人工服务中', '客服人員服務中', 'Connected to an agent', '担当者が対応中'),
        'AI' => text('智能接待', '智慧接待', 'AI support', 'AIが対応中'),
        _ => active
      };

  String depositStatus(String code) => switch (code) {
        '1' => text('待支付', '待付款', 'Pending', '支払い待ち'),
        '2' => text('支付成功', '付款成功', 'Paid', '支払い済み'),
        '3' => text('支付失败', '付款失敗', 'Failed', '支払い失敗'),
        _ => text('状态未知', '狀態不明', 'Unknown', '不明')
      };

  String event(String code) => switch (code) {
        'CLAIMED' => text(
            '人工客服接入会话', '客服人員已加入對話', 'An agent joined the chat', '担当者が参加しました'),
        'LINKED' => linked,
        'CLOSED' => text('会话已解决', '對話已解決', 'Chat resolved', '問題が解決しました'),
        'REOPENED' => text('会话已恢复', '對話已恢復', 'Chat reopened', 'チャットを再開しました'),
        'TRANSFERRED' => text('已转交其他客服', '已轉交其他客服人員',
            'Transferred to another agent', '別の担当者に引き継ぎました'),
        'REQUEUED' =>
          text('已重新排队', '已重新排隊', 'Returned to the queue', '再び順番待ちになりました'),
        'USER_REQUEST' =>
          text('已请求人工客服', '已要求客服人員協助', 'Agent requested', '担当者をリクエストしました'),
        'AI_RESUMED' => text(
            '已转至智能助手', '已轉至智慧助理', 'AI assistant resumed', 'AIアシスタントに切り替わりました'),
        'AI_DISABLED' ||
        'AI_UNAVAILABLE' ||
        'AI_BUSY' ||
        'NO_KNOWLEDGE' =>
          waiting,
        'ATTACHMENT_REVIEW' => text('已请求客服查看附件', '已請客服查看附件',
            'Agent asked to review the attachment', '添付ファイルの確認を担当者に依頼しました'),
        _ => code,
      };

  List<String> get tones => [
        text('默认', '預設', 'Default', 'デフォルト'),
        text('浅肤色', '淺膚色', 'Light skin tone', '明るい肌色'),
        text('中浅肤色', '中淺膚色', 'Medium-light skin tone', 'やや明るい肌色'),
        text('中等肤色', '中等膚色', 'Medium skin tone', '中間の肌色'),
        text('中深肤色', '中深膚色', 'Medium-dark skin tone', 'やや濃い肌色'),
        text('深肤色', '深膚色', 'Dark skin tone', '濃い肌色')
      ];
}
