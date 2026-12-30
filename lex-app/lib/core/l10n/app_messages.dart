import '../theme/display_preferences.dart';

export '../theme/display_preferences.dart';

const defaultStrings = DisplayStrings('zh-CN');

extension AppMessages on DisplayStrings {
  // Network and sign-in
  String get invalidResponse => text('服务器返回了无效数据', '伺服器傳回的資料無效',
      'The server returned invalid data.', 'サーバーからのデータが無効です。');
  String get loginFailed =>
      text('登录失败', '登入失敗', 'Sign-in failed', 'ログインできませんでした');
  String get loginTimeout => text(
      '登录请求超时，请稍后重试',
      '登入請求逾時，請稍後重試',
      'Sign-in timed out. Try again later.',
      'ログインがタイムアウトしました。しばらくしてから再度お試しください。');
  String get networkError => text('网络连接失败，请检查网络后重试', '網路連線失敗，請檢查網路後重試',
      'Check your connection and try again.', '通信環境をご確認の上、もう一度お試しください。');
  String get guestUnavailable => text(
      '访客身份不可用', '訪客身分不可用', 'Guest session unavailable', 'ゲストセッションを利用できません');
  String get guestHistoryUnavailable =>
      text('访客记录不可用', '訪客記錄不可用', 'Guest history unavailable', 'ゲストの履歴を利用できません');
  String get identityUnavailable =>
      text('请求身份不可用', '請求身分不可用', 'Session unavailable', 'セッションを利用できません');
  String get attachmentUnavailable =>
      text('附件不可用', '附件不可用', 'Attachment unavailable', '添付ファイルを利用できません');
  String get requestTimeout => text(
      '请求超时，请稍后重试',
      '請求逾時，請稍後重試',
      'Request timed out. Try again later.',
      'リクエストがタイムアウトしました。しばらくしてから再度お試しください。');
  String get chooseDocument =>
      text('未选择证件图片', '未選擇證件影像', 'No ID image selected', '本人確認書類の画像が選択されていません');
  String uploadFailed(int status) => text('上传失败 ($status)', '上傳失敗 ($status)',
      'Upload failed ($status)', 'アップロードできませんでした（$status）');
  String get uploadResponseInvalid => text(
      '上传响应格式错误', '上傳回應格式錯誤', 'Invalid upload response', 'アップロードの応答形式が無効です');
  String get uploadTimeout => text(
      '上传超时，请稍后重试',
      '上傳逾時，請稍後重試',
      'Upload timed out. Try again later.',
      'アップロードがタイムアウトしました。しばらくしてから再度お試しください。');
  String get uploadNetworkError => text(
      '上传失败，请检查网络后重试',
      '上傳失敗，請檢查網路後重試',
      'Upload failed. Check your connection and try again.',
      'アップロードできませんでした。通信環境をご確認の上、再度お試しください。');
  String configFailed(int status) => text(
      '配置请求失败 ($status)',
      '設定請求失敗 ($status)',
      'Could not load settings ($status)',
      '設定の読み込みに失敗しました（$status）');
  String get requestFailed =>
      text('请求失败', '請求失敗', 'Request failed', 'リクエストに失敗しました');
  String get invalidResponseFormat => text('服务器返回格式错误', '伺服器傳回的格式錯誤',
      'Invalid server response format', 'サーバーの応答形式が無効です');
  String get unconfirmed =>
      text('操作结果未确认', '操作結果未確認', 'Result not confirmed', '処理結果を確認できません');
  String get enterContact => text('请填写邮箱或手机号', '請填寫電子信箱或手機號碼',
      'Enter your email or phone number.', 'メールアドレスまたは電話番号を入力してください。');
  String get checkCredentials => text(
      '请检查账户和两次密码',
      '請檢查帳號及兩次輸入的密碼',
      'Check your account and make sure both passwords match.',
      'アカウントと、2回入力したパスワードが一致するかをご確認ください。');
  String get passwordRequirements => text(
      '密码至少六位，需包含大小写字母和特殊字符',
      '密碼至少六位，需包含大小寫字母和特殊字元',
      'Use at least 6 characters, including uppercase and lowercase letters and a special character.',
      '大文字・小文字・記号を含む6文字以上のパスワードを入力してください。');
  String get enterCode => text(
      '请输入验证码', '請輸入驗證碼', 'Enter your verification code.', '認証コードを入力してください。');
  String get acceptTerms => text('请阅读并同意服务条款', '請閱讀並同意服務條款',
      'Read and accept the terms of service.', '利用規約をお読みの上、同意してください。');
  String get register => text('注册', '註冊', 'Sign up', '新規登録');
  String get resetPassword =>
      text('重置密码', '重設密碼', 'Reset password', 'パスワードを再設定');
  String get email => text('邮箱', '電子信箱', 'Email', 'メールアドレス');
  String get phone => text('手机号', '手機號碼', 'Phone number', '電話番号');
  String get password => text('密码', '密碼', 'Password', 'パスワード');
  String get confirmPassword =>
      text('确认密码', '確認密碼', 'Confirm password', 'パスワードを確認');
  String get verificationCode =>
      text('验证码', '驗證碼', 'Verification code', '認証コード');
  String get sendCode => text('发送验证码', '傳送驗證碼', 'Send code', 'コードを送信');
  String get termsAgreement => text(
      '我已阅读并同意服务条款和隐私协议',
      '我已閱讀並同意服務條款和隱私權政策',
      'I have read and agree to the Terms of Service and Privacy Policy.',
      '利用規約とプライバシーポリシーを読み、同意します。');
  String get incompleteConfig => text('平台配置不完整', '平台設定不完整',
      'Platform configuration is incomplete.', 'プラットフォームの設定が不完全です。');
  String get missingToken => text('登录响应缺少令牌', '登入回應缺少權杖',
      'Sign-in response is missing a token.', 'ログイン応答にトークンがありません。');
  String get registered => text('注册成功，请登录', '註冊成功，請登入',
      'Registration complete. Please sign in.', '登録が完了しました。ログインしてください。');
  String get passwordReset => text(
      '密码已重置，请使用新密码登录',
      '密碼已重設，請使用新密碼登入',
      'Password reset. Sign in with your new password.',
      'パスワードを再設定しました。新しいパスワードでログインしてください。');
  String get supportUnavailable => text(
      '暂时无法连接在线客服，请稍后重试',
      '暫時無法連線線上客服，請稍後重試',
      'Could not connect to live support. Try again later.',
      'チャットサポートに接続できません。しばらくしてから再度お試しください。');
  String get enterCredentials => text('请输入账号和密码', '請輸入帳號和密碼',
      'Enter your account and password.', 'アカウントとパスワードを入力してください。');
  String get liveSupport => text('在线客服', '線上客服', 'Live support', 'チャットサポート');
  String get signInTitle =>
      text('登录账户', '登入帳戶', 'Sign in to your account', 'アカウントにログイン');
  String get emailOrPhone =>
      text('邮箱或手机号', '電子信箱或手機號碼', 'Email or phone number', 'メールアドレスまたは電話番号');
  String get showPassword => text('显示密码', '顯示密碼', 'Show password', 'パスワードを表示');
  String get hidePassword => text('隐藏密码', '隱藏密碼', 'Hide password', 'パスワードを非表示');
  String get forgotPassword =>
      text('忘记密码？', '忘記密碼？', 'Forgot password?', 'パスワードをお忘れですか？');
  String get signIn => text('登录', '登入', 'Sign in', 'ログイン');
  String get noAccount =>
      text('还没有账户？', '還沒有帳戶？', 'No account yet?', 'アカウントをお持ちでない方');
  String get signUpNow => text('立即注册', '立即註冊', 'Sign up now', '今すぐ登録');
  String get riskWarning => text(
      '杠杆交易涉及高风险，请在交易前了解相关风险。',
      '槓桿交易涉及高風險，請在交易前瞭解相關風險。',
      'Leveraged trading carries a high level of risk. Understand the risks before trading.',
      'レバレッジ取引には高いリスクが伴います。取引前にリスクをご確認ください。');

  // Accounts and dashboard
  String get demoAccount => text('模拟账户', '模擬帳戶', 'Demo account', 'デモ口座');
  String get liveAccount => text('真实账户', '真實帳戶', 'Live account', 'リアル口座');
  String get tradingAccount => text('交易账户', '交易帳戶', 'Trading account', '取引口座');
  String get showAmounts => text('显示金额', '顯示金額', 'Show amounts', '金額を表示');
  String get hideAmounts => text('隐藏金额', '隱藏金額', 'Hide amounts', '金額を非表示');
  String get positions => text('持仓', '持倉', 'Positions', '保有中');
  String get equity => text('账户净值', '帳戶淨值', 'Equity', '有効証拠金');
  String get freeMargin => text('可用保证金', '可用保證金', 'Free margin', '余剰証拠金');
  String get floatingPnl =>
      text('浮动盈亏（含费用）', '浮動盈虧（含費用）', 'Floating P&L incl. fees', '含み損益（手数料込）');
  String accountOverview(String currency) => text(
      '账户总览  ·  $currency',
      '帳戶總覽  ·  $currency',
      'Account overview  ·  $currency',
      '口座概要  ·  $currency');
  String get demo => text('模拟', '模擬', 'Demo', 'デモ');
  String get accountBalance => text('账户余额', '帳戶餘額', 'Balance', '口座残高');
  String get usedMargin => text('占用保证金', '佔用保證金', 'Used margin', '必要証拠金');
  String get crossMarginLevel =>
      text('全仓保证金率', '全倉保證金率', 'Cross margin level', 'クロス証拠金維持率');
  String get crossEquity => text('全仓净值', '全倉淨值', 'Cross equity', 'クロス有効証拠金');
  String get maintenanceMargin =>
      text('维持保证金', '維持保證金', 'Maintenance margin', '維持証拠金');
  String get waitingForPrices => text(
      '等待持仓或最新行情，可下拉刷新',
      '等待持倉或最新行情，可下拉重新整理',
      'Waiting for positions or quotes. Pull down to refresh.',
      '保有状況またはレートの更新を待っています。下に引いて更新できます。');
  String lastWithValue(String value) =>
      text('末笔 $value', '末筆 $value', 'Last $value', '最終 $value');
  String closeWithValue(String value) =>
      text('收盘 $value', '收盤 $value', 'Close $value', '終値 $value');
  String get moversTitle => text('涨跌排行 · 较开盘快照', '漲跌排行 · 較開盤快照',
      'Top movers · Since open', '騰落率ランキング・始値比');
  String get gainers => text('涨幅榜', '漲幅榜', 'Top gainers', '上昇率');
  String get losers => text('跌幅榜', '跌幅榜', 'Top losers', '下落率');
  String get noMatchingQuotes =>
      text('暂无符合条件的报价', '暫無符合條件的報價', 'No matching quotes', '該当するレートはありません');
  String get closePrice => text('收盘', '收盤', 'Close', '終値');
  String get movers => text('涨跌排行', '漲跌排行', 'Top movers', '騰落率');
  String get switchAccount => text('切换账户', '切換帳戶', 'Switch account', '口座切替');
  String get copyTrading => text('跟单交易', '跟單交易', 'Copy trading', 'コピートレード');
  String get riskDisclosure => text('风险披露', '風險披露', 'Risk disclosure', 'リスク開示');
  String get featuredQuotes => text('精选行情', '精選行情', 'Featured quotes', '注目の銘柄');
  String get refreshQuotes =>
      text('刷新行情', '重新整理行情', 'Refresh quotes', 'レートを更新');
  String get viewAll => text('全部  ›', '全部  ›', 'All  ›', 'すべて  ›');
  String get reconnectingQuotes => text('行情连接中断，正在重试', '行情連線中斷，正在重試',
      'Quotes disconnected. Retrying…', 'レートに再接続中');
  String get syncingQuotes =>
      text('正在同步行情', '正在同步行情', 'Syncing quotes…', 'レートを同期中');
  String get quotesUnavailable => text('行情暂不可用，点击重试', '行情暫不可用，點選重試',
      'Quotes unavailable. Tap to retry.', 'レートを取得できません。タップして再試行');
  String get noTradableInstruments => text('当前账户暂无可交易品种', '目前帳戶暫無可交易商品',
      'No instruments available for this account.', 'この口座で取引可能な銘柄はありません。');
  String get strategies => text('策略', '策略', 'Strategies', '戦略');
  String get news => text('新闻', '新聞', 'News', 'ニュース');
  String get calendar => text('日历', '日曆', 'Calendar', 'カレンダー');
  String get openTradingAccount =>
      text('开立交易账户', '開立交易帳戶', 'Open a trading account', '取引口座を開設');
  String get accountNotSaved => text(
      '已切换，本次选择未能保存到设备',
      '已切換，本次選擇未能儲存到裝置',
      'Switched accounts but could not save the selection on this device.',
      '口座を切り替えましたが、端末に選択を保存できませんでした。');
  String get visibilityNotSaved => text('本次金额显示设置未能保存', '本次金額顯示設定未能儲存',
      'Could not save the amount display setting.', '金額の表示設定を保存できませんでした。');
  String get chooseAccount => text('选择账户', '選擇帳戶', 'Choose account', '口座を選択');
  String get syncingAccounts =>
      text('正在同步交易账户', '正在同步交易帳戶', 'Syncing trading accounts…', '取引口座を同期中');
  String get reconnectingAccount => text('账户连接中断，正在重试', '帳戶連線中斷，正在重試',
      'Account disconnected. Retrying…', '口座に再接続中');
  String get accountUnavailable => text('暂时无法获取账户信息', '暫時無法獲取帳戶資訊',
      'Account details are temporarily unavailable.', '現在、口座情報を取得できません。');
  String get reload => text('重新加载', '重新載入', 'Reload', '再読み込み');
  String get signOut => text('退出登录', '登出', 'Sign out', 'ログアウト');
  String get noTradingAccount => text('尚未开立交易账户', '尚未開立交易帳戶',
      'You have no trading accounts yet.', '取引口座がまだありません。');
  String get profile => text('我的', '我的', 'Profile', 'マイページ');
  String get notifications => text('通知消息', '通知訊息', 'Notifications', 'お知らせ');
  String get home => text('首页', '首頁', 'Home', 'ホーム');
  String get quotes => text('行情', '行情', 'Quotes', '気配値');
  String get chart => text('图表', '圖表', 'Chart', 'チャート');
  String get trade => text('交易', '交易', 'Trade', '取引');

  // Research
  String get forex => text('外汇', '外匯', 'Forex', '為替');
  String get stocks => text('股票', '股票', 'Stocks', '株式');
  String get commodities => text('商品', '商品', 'Commodities', '商品');
  String get indices => text('指数', '指數', 'Indices', '指数');
  String get crypto => text('加密', '加密', 'Crypto', '暗号資産');
  String get bullish => text('看涨', '看漲', 'Bullish', '強気');
  String get bearish => text('看跌', '看跌', 'Bearish', '弱気');
  String get neutral => text('中性', '中性', 'Neutral', '中立');
  String get timeframe => text('周期', '週期', 'Time frame', '時間足');
  String get expectedMove => text('预期波动', '預期波動', 'Expected move', '予想変動幅');
  String get targetPrice => text('目标价', '目標價', 'Target price', '目標価格');
  String get pivotPrice => text('枢轴价', '樞軸價', 'Pivot price', 'ピボット価格');
  String viewSymbolChart(Object? symbol) => text('查看 $symbol 图表',
      '查看 $symbol 圖表', 'View $symbol chart', '$symbol のチャートを表示');
  String get instrumentNotMatched => text('当前账户未匹配到该品种', '目前帳戶未匹配到該商品',
      'No matching instrument on this account.', 'この口座に該当する銘柄はありません。');
  String get strategiesUnavailable => text('策略暂时无法加载，点击重试', '策略暫時無法載入，點選重試',
      'Could not load strategies. Tap to retry.', '戦略を取得できません。タップして再試行');
  String get noStrategies => text('暂无该分类的交易策略', '暫無該分類的交易策略',
      'No strategies in this category', 'このカテゴリーの戦略はありません');
  String get searchEvents => text('搜索事件', '搜尋事件', 'Search events', 'イベントを検索');
  String get all => text('全部', '全部', 'All', 'すべて');
  String get low => text('低', '低', 'Low', '低');
  String get medium => text('中', '中', 'Medium', '中');
  String get high => text('高', '高', 'High', '高');
  String get noEvents =>
      text('暂无经济事件', '暫無經濟事件', 'No economic events', '経済イベントはありません');
  String loadFailed(Object? error) => text('加载失败：$error', '載入失敗：$error',
      'Could not load data. $error', '読み込みに失敗しました。$error');
  String get noDescription =>
      text('暂无说明', '暫無說明', 'No description', '説明はありません');
  String historyCount(int count) => text('历史数据：$count 条', '歷史資料：$count 條',
      'Historical records: $count', '過去のデータ：$count 件');
  String get noNews => text('暂无新闻', '暫無新聞', 'No news', 'ニュースはありません');
  String get previousPage => text('上一页', '上一頁', 'Previous', '前のページ');
  String get nextPage => text('下一页', '下一頁', 'Next', '次のページ');
  String get noContent => text('暂无正文', '暫無正文', 'No article text', '本文はありません');

  // Charts
  String get invalidChartRequest =>
      text('无效的图表请求', '無效的圖表請求', 'Invalid chart request', 'チャートのリクエストが無効です');
  String get invalidBars => text(
      'K 线数据格式错误', 'K 線資料格式錯誤', 'Invalid candlestick data', 'ローソク足のデータ形式が無効です');
  String get chartConnectionFailed => text('图表连接失败', '圖表連線失敗',
      'Could not connect to the chart.', 'チャートに接続できませんでした。');
  String get chartRefreshFailed => text(
      '图表刷新失败，可在更多中重试',
      '圖表重新整理失敗，可在更多中重試',
      'Could not refresh the chart. Retry under More.',
      'チャートを更新できません。「その他」から再度お試しください。');
  String get chartTimeout => text(
      '图表加载超时', '圖表載入逾時', 'Chart loading timed out.', 'チャートの読み込みがタイムアウトしました。');
  String get chartInitFailed => text('图表初始化失败', '圖表初始化失敗',
      'Could not initialize the chart.', 'チャートを初期化できませんでした。');
  String get noBars => text('当前周期暂无 K 线', '目前週期暫無 K 線',
      'No data for this interval', 'この時間足のデータはありません');
  String get historyFailed => text('历史行情加载失败', '歷史行情載入失敗',
      'Could not load price history.', '過去のレートを取得できませんでした。');
  String get olderBarsUnavailable => text('更早的 K 线暂时无法加载', '更早的 K 線暫時無法載入',
      'Older candles are temporarily unavailable.', '以前のローソク足を現在取得できません。');
  String get toolUnavailable => text('当前工具暂不可用', '目前工具暫不可用',
      'This tool is temporarily unavailable.', '現在このツールは利用できません。');
  String get layoutNotSaved => text('布局未能保存到设备', '版面配置未能儲存到裝置',
      'Could not save layout on this device.', '端末にレイアウトを保存できませんでした。');
  String layoutSaved(String symbol) => text(
      '已保存 $symbol 图表布局',
      '已儲存 $symbol 圖表版面配置',
      'Saved $symbol chart layout',
      '$symbol のチャートレイアウトを保存しました');
  String get chartDataError =>
      text('图表数据异常', '圖表資料異常', 'Invalid chart data', 'チャートのデータに問題があります');
  String chartClose(String value) =>
      text('收盘  $value', '收盤  $value', 'Close  $value', '終値  $value');
  String get lastBid => text('末笔卖价', '末筆賣價', 'Last bid', '最終売値');
  String sinceOpen(String value) =>
      text('较开盘  $value', '較開盤  $value', 'Since open  $value', '始値比  $value');
  String get openPrice => text('开盘', '開盤', 'Open', '始値');
  String get highPrice => text('最高', '最高', 'High', '高値');
  String get lowPrice => text('最低', '最低', 'Low', '安値');
  String get last => text('末笔', '末筆', 'Last', '最終');
  String get unstar =>
      text('移出自选', '移出自選', 'Remove from favorites', 'お気に入りから削除');
  String get star => text('加入自选', '加入自選', 'Add to favorites', 'お気に入りに追加');
  String get switchInstrument =>
      text('切换品种', '切換商品', 'Switch instrument', '銘柄を切り替え');
  String get exitExpanded => text('退出大图', '退出大圖', 'Exit full screen', '全画面を終了');
  String get expandChart => text('放大图表', '放大圖表', 'Expand chart', 'チャートを拡大');
  String get openDefaultLayout =>
      text('使用默认布局打开', '使用預設版面配置打開', 'Use default layout', '標準レイアウトで開く');
  String endDrawing(String tool) =>
      text('结束$tool', '結束$tool', 'Finish $tool', '$toolを終了');
  String get loadingBars =>
      text('正在获取 K 线…', '正在獲取 K 線…', 'Loading candles…', 'ローソク足を取得中…');
  String get chartPreview => text('历史快照 · 正在连接互动图表', '歷史快照 · 正在連線互動圖表',
      'Historical data · Connecting to chart…', '過去のデータ・チャートに接続中…');
  String get minute1 => text('1分', '1分', '1m', '1分');
  String get minute5 => text('5分', '5分', '5m', '5分');
  String get minute15 => text('15分', '15分', '15m', '15分');
  String get minute30 => text('30分', '30分', '30m', '30分');
  String get hour1 => text('1时', '1時', '1h', '1時間');
  String get hour4 => text('4时', '4時', '4h', '4時間');
  String get day => text('日', '日', 'D', '日');
  String get week => text('周', '週', 'W', '週');
  String get month => text('月', '月', 'M', '月');
  String get chartStyle => text('图形', '圖形', 'Style', '種類');
  String get indicators => text('指标', '指標', 'Indicators', '指標');
  String get draw => text('画线', '畫線', 'Draw', '描画');
  String get settings => text('设置', '設定', 'Settings', '設定');
  String get more => text('更多', '更多', 'More', 'その他');
  String get candles => text('蜡烛图', '蠟燭圖', 'Candles', 'ローソク足');
  String get hollowCandles => text('空心蜡烛', '空心蠟燭', 'Hollow candles', '中空ローソク足');
  String get bars => text('美国线', '美國線', 'Bars', 'バーチャート');
  String get lineChart => text('折线图', '折線圖', 'Line', 'ライン');
  String get areaChart => text('面积图', '面積圖', 'Area', 'エリア');
  String get highLow => text('高低价', '高低價', 'High-low', '高値・安値');
  String get trendLine => text('趋势线', '趨勢線', 'Trend line', 'トレンドライン');
  String get horizontalLine => text('水平线', '水平線', 'Horizontal line', '水平線');
  String get verticalLine => text('垂直线', '垂直線', 'Vertical line', '垂直線');
  String get fibRetracement =>
      text('斐波那契回撤', '費波那契回撤', 'Fibonacci retracement', 'フィボナッチ・リトレースメント');
  String get parallelChannel =>
      text('平行通道', '平行通道', 'Parallel channel', '平行チャネル');
  String get ray => text('射线', '射線', 'Ray', '半直線');
  String get rectangle => text('矩形', '矩形', 'Rectangle', '長方形');
  String get arrow => text('箭头', '箭頭', 'Arrow', '矢印');
  String get drawingText => text('文字', '文字', 'Text', 'テキスト');
  String get cursor => text('光标', '游標', 'Cursor', 'カーソル');
  String get objectTree => text('对象树', '物件樹', 'Object tree', 'オブジェクトツリー');
  String get drawingToolbar =>
      text('绘图工具栏', '繪圖工具列', 'Drawing toolbar', '描画ツールバー');
  String get undo => text('撤销', '撤銷', 'Undo', '元に戻す');
  String get redo => text('重做', '重做', 'Redo', 'やり直す');
  String get resetView => text('重置视图', '重設視圖', 'Reset view', '表示をリセット');
  String get toggleDrawings =>
      text('显示/隐藏画线', '顯示/隱藏畫線', 'Show/hide drawings', '描画の表示切替');
  String get lockDrawings =>
      text('锁定/解锁画线', '鎖定/解鎖畫線', 'Lock/unlock drawings', '描画のロック切替');
  String get scaleSettings =>
      text('坐标轴设置', '座標軸設定', 'Scale settings', 'スケール設定');
  String get countdown => text('K 线倒计时', 'K 線倒計時', 'Bar countdown', '確定までの時間');
  String get saveLayout => text('保存布局', '儲存版面配置', 'Save layout', 'レイアウトを保存');
  String get contractDetails =>
      text('合约详情', '合約詳情', 'Contract details', '銘柄詳細');
  String get reloadChart => text('重载图表', '重載圖表', 'Reload chart', 'チャートを再読み込み');
  String get chartType => text('图表类型', '圖表類型', 'Chart type', 'チャートの種類');
  String get drawingTools => text('画线工具', '畫線工具', 'Drawing tools', '描画ツール');
  String get chartTools => text('图表工具', '圖表工具', 'Chart tools', 'チャートツール');

  // Instruments and quotes
  String symbolDetails(String symbol) => text('$symbol · 合约详情',
      '$symbol · 合約詳情', '$symbol · Contract details', '$symbol · 銘柄詳細');
  String get viewChart => text('查看图表', '查看圖表', 'View chart', 'チャートを表示');
  String get marketStatus => text('市场状态', '市場狀態', 'Market status', '市場の状況');
  String get closingPrice => text('收盘价', '收盤價', 'Closing price', '終値');
  String get lastQuoteTime => text('末笔时间', '末筆時間', 'Last quote', '最終配信時刻');
  String get sellBuy => text('卖出 / 买入', '賣出 / 買入', 'Sell / Buy', '売値 / 買値');
  String get spread => text('点差', '點差', 'Spread', 'スプレッド');
  String get contractSpecs =>
      text('合约规格', '合約規格', 'Contract specifications', '取引条件');
  String get permission => text('交易权限', '交易權限', 'Trading permissions', '取引権限');
  String get minDistance => text('挂单及止盈止损最小距离', '掛單及止盈止損最小距離',
      'Minimum distance for pending orders, TP and SL', '予約注文・利確・損切りの最小値幅');
  String points(Object? count) =>
      text('$count 点', '$count 點', '$count pts', '$count ポイント');
  String get contractSize => text('合约大小', '合約大小', 'Contract size', '契約サイズ');
  String get precision => text('价格小数位', '價格小數位', 'Price decimals', '価格の小数桁数');
  String get minLots => text('最小手数', '最小手數', 'Minimum lots', '最小ロット数');
  String get lotStep => text('手数步长', '手數步長', 'Lot step', 'ロット刻み');
  String get maxLots => text('最大手数', '最大手數', 'Maximum lots', '最大ロット数');
  String get marginCurrency =>
      text('保证金币种', '保證金幣種', 'Margin currency', '証拠金通貨');
  String get profitCurrency => text('盈亏币种', '盈虧幣種', 'Profit currency', '損益通貨');
  String tradingHours(String zone) => text('常规交易时段 · $zone', '常規交易時段 · $zone',
      'Trading hours · $zone', '通常取引時間 · $zone');
  String get monday => text('一', '一', 'Mon', '月');
  String get tuesday => text('二', '二', 'Tue', '火');
  String get wednesday => text('三', '三', 'Wed', '水');
  String get thursday => text('四', '四', 'Thu', '木');
  String get friday => text('五', '五', 'Fri', '金');
  String get saturday => text('六', '六', 'Sat', '土');
  String weekday(String day) => text('周$day', '週$day', day, '$day曜日');
  String get marketClosed => text('休市', '休市', 'Closed', '休場');
  String get hoursNote => text(
      '以上为合约当地时间，节假日时段以实际交易安排为准。',
      '以上為合約當地時間，節假日時段以實際交易安排為準。',
      'Times are local to the instrument. Holiday hours may vary.',
      '銘柄の現地時間で表示しています。祝日は取引スケジュールをご確認ください。');
  String get favorites => text('自选', '自選', 'Favorites', 'お気に入り');
  String get exitSearch => text('退出搜索', '退出搜尋', 'Exit search', '検索を終了');
  String get editFavorites =>
      text('编辑自选', '編輯自選', 'Edit favorites', 'お気に入りを編集');
  String get compactQuotes =>
      text('切换为简洁行情', '切換為簡潔行情', 'Use compact quotes', '簡易表示に切り替え');
  String get detailedQuotes =>
      text('切换为详细行情', '切換為詳細行情', 'Use detailed quotes', '詳細表示に切り替え');
  String get searchInstruments =>
      text('搜索品种', '搜尋商品', 'Search instruments', '銘柄を検索');
  String get noMatch =>
      text('没有匹配的品种', '沒有匹配的商品', 'No matching instruments', '該当する銘柄はありません');
  String get favoritesHint => text(
      '点击行情左侧星标，添加自选品种',
      '點選報價左側的星號以加入自選',
      'Tap the star next to a quote to add a favorite.',
      'レートの左にある星をタップして登録します。');
  String get noInstruments =>
      text('暂无可用品种', '暫無可用商品', 'No instruments available', '利用可能な銘柄はありません');
  String get backToQuotes =>
      text('返回行情列表', '返回行情列表', 'Back to quotes', '気配値一覧に戻る');
  String get allInstruments =>
      text('查看所有品种', '查看所有商品', 'View all instruments', 'すべての銘柄を表示');
  String get zeroInstruments => text('0 个品种', '0 個商品', '0 instruments', '0 銘柄');
  String opensAt(String time) => text('休市 · $time 开市', '休市 · $time 開市',
      'Closed · Opens $time', '休場 · $time 開始');
  String closedCount(int count) =>
      text('$count 个品种休市', '$count 個商品休市', 'Closed: $count', '$count 銘柄が休場中');
  String get reconnecting => text('重新连接中', '重新連線中', 'Reconnecting', '再接続中');
  String liveCount(int count) =>
      text('实时 $count', '即時 $count', 'Live $count', '配信中 $count');
  String closedTotal(int count) =>
      text('休市 $count', '休市 $count', 'Closed $count', '休場 $count');
  String expiredCount(int count) =>
      text('过期 $count', '過期 $count', 'Stale $count', '期限切れ $count');
  String waitingCount(int count) =>
      text('待报价 $count', '待報價 $count', 'Waiting $count', '待機中 $count');
  String get staleQuote => text('报价过期', '報價過期', 'Stale quote', '期限切れ');
  String get syncingQuote => text('同步报价', '同步報價', 'Syncing', '同期中');
  String get waitingForQuote =>
      text('等待报价', '等待報價', 'Waiting for quote', '配信待ち');
  String get live => text('实时', '即時', 'Live', '配信中');
  String get missingPositions =>
      text('缺少持仓快照', '缺少持倉快照', 'Position snapshot missing', '保有状況を取得できません');
  String get incompletePositions => text(
      '持仓快照不完整', '持倉快照不完整', 'Incomplete position snapshot', '保有状況のデータが不完全です');
  String localDateTime(int month, int day, String time) => text(
      '$month月$day日 $time',
      '$month月$day日 $time',
      '$month/$day $time',
      '$month月$day日 $time');
  String get holiday => text('假期休市', '假期休市', 'Holiday', '祝日休場');
  String get marketOpen => text('交易时段', '交易時段', 'Open', '取引時間内');
  String get sessionUnknown =>
      text('时段待确认', '時段待確認', 'Hours unconfirmed', '取引時間未確認');
  String nextSession(String status, String time) => text(
      '$status · 预计 $time 开市（本地）',
      '$status · 預計 $time 開市（本地）',
      '$status · Expected to open $time (local time)',
      '$status · $time に開始予定（現地時間）');
  String get readFavoritesFailed => text('自选读取失败，请重试', '自選讀取失敗，請重試',
      'Could not load favorites. Try again.', 'お気に入りを読み込めません。もう一度お試しください。');
  String get saveFavoritesFailed => text('保存自选失败，请重试', '儲存自選失敗，請重試',
      'Could not save favorites. Try again.', 'お気に入りを保存できません。もう一度お試しください。');
  String get missingSymbol => text(
      '当前账户找不到对应品种，请刷新行情',
      '目前帳戶找不到對應商品，請重新整理行情',
      'Instrument not found for this account. Refresh quotes.',
      'この口座で銘柄が見つかりません。レートを更新してください。');
  String get symbolUnavailable => text('该品种暂不可交易', '該商品暫不可交易',
      'Trading is unavailable for this instrument.', 'この銘柄は現在取引できません。');
  String get quoteLoadFailed => text(
      '行情加载失败，请检查连接',
      '行情載入失敗，請檢查連線',
      'Could not load quotes. Check your connection.',
      'レートを取得できません。通信環境をご確認ください。');
  String get reloadQuotes =>
      text('重新加载行情', '重新載入行情', 'Reload quotes', 'レートを再読み込み');
  String get noChart => text('暂无可用图表，返回', '暫無可用圖表，返回',
      'No chart available. Go back', '表示できるチャートがありません。戻る');
  String get retryQuotes => text('行情连接中断，点此重试', '行情連線中斷，點此重試',
      'Quotes disconnected. Tap to retry.', '配信が切断されました。タップして再試行');

  // Orders
  String get buy => text('买入', '買入', 'Buy', '買い');
  String get sell => text('卖出', '賣出', 'Sell', '売り');
  String get positiveNumber => text('请输入有效的正数', '請輸入有效的正數',
      'Enter a valid positive number.', '正の数を入力してください。');
  String decimalLimit(int decimals) => text(
      '最多支持 $decimals 位小数',
      '最多支援 $decimals 位小數',
      'Use up to $decimals decimal places.',
      '小数点以下は$decimals桁まで入力できます。');
  String get greaterThanZero => text('数值必须大于零', '數值必須大於零',
      'Value must be greater than zero.', '0より大きい値を入力してください。');
  String get waitingForAccountQuote => text('等待当前账户的有效报价', '等待目前帳戶的有效報價',
      'Waiting for a valid quote for this account.', 'この口座の有効なレートを待っています。');
  String get noStopLoss => text('该合约不支持止损', '該合約不支援止損',
      'Stop loss is unavailable for this contract.', 'この銘柄では損切りを設定できません。');
  String get noTakeProfit => text('该合约不支持止盈', '該合約不支援止盈',
      'Take profit is unavailable for this contract.', 'この銘柄では利確を設定できません。');
  String get missingSpecs => text(
      '缺少交易规格，请刷新行情',
      '缺少交易規格，請重新整理行情',
      'Trading specifications missing. Refresh quotes.',
      '取引条件がありません。レートを更新してください。');
  String lotRules(Object? minimum, Object? step) => text(
      '最小手数 $minimum，步长 $step',
      '最小手數 $minimum，步長 $step',
      'Minimum $minimum lots, step $step',
      '最小 $minimum ロット、刻み $step');
  String maximumLots(Object? maximum) => text('最大手数 $maximum', '最大手數 $maximum',
      'Maximum $maximum lots', '最大 $maximum ロット');
  String priceBoundary(String field, String limit, String price) => text(
      '$field须$limit $price',
      '$field須$limit $price',
      '$field must be $limit $price',
      '$fieldは$price$limitにしてください');
  String get noHigher => text('不高于', '不高於', 'at most', '以下');
  String get noLower => text('不低于', '不低於', 'at least', '以上');
  String get entryPrice => text('挂单价', '掛單價', 'Order price', '注文価格');
  String get stopPrice => text('止损价', '止損價', 'Stop loss price', '損切り価格');
  String get takePrice => text('止盈价', '止盈價', 'Take profit price', '利確価格');
  String get market => text('市价', '市價', 'Market', '成行');
  String get limit => text('限价', '限價', 'Limit', '指値');
  String get stopMarket => text('止损市价', '止損市價', 'Stop market', '逆指値');
  String get twoWay => text('双向交易', '雙向交易', 'Buy and sell', '売買可');
  String get buyOnly => text('仅买入', '僅買入', 'Buy only', '買いのみ');
  String get sellOnly => text('仅卖出', '僅賣出', 'Sell only', '売りのみ');
  String get closeOnly => text('仅平仓', '僅平倉', 'Close only', '決済のみ');
  String get disabled => text('禁止交易', '禁止交易', 'Trading disabled', '取引不可');
  String get permissionUnknown =>
      text('交易权限待确认', '交易權限待確認', 'Trading permissions unconfirmed', '取引権限未確認');
  String get specsUnknown => text(
      '交易规格待确认', '交易規格待確認', 'Trading specifications unconfirmed', '取引条件未確認');
  String get unsupportedSide => text('不支持当前方向的订单', '不支援目前方向的訂單',
      'Orders on this side are unavailable.', 'この売買方向の注文はできません。');
  String get unsupportedOrder => text(
      '不支持该订单类型', '不支援該訂單類型', 'Order type not supported.', 'この注文種別は利用できません。');
  String get buyAsk => text('买入 · Ask', '買入 · Ask', 'Buy · Ask', '買い · Ask');
  String get sellBid => text('卖出 · Bid', '賣出 · Bid', 'Sell · Bid', '売り · Bid');
  String get instrument => text('品种', '商品', 'Symbol', '銘柄');
  String get bidLabel => text('卖出 Bid', '賣出 Bid', 'Sell Bid', '売り Bid');
  String get askLabel => text('买入 Ask', '買入 Ask', 'Buy Ask', '買い Ask');
  String orderHint(String side, String symbol) => text(
      '$side $symbol，填写订单',
      '$side $symbol，填寫訂單',
      '$side $symbol, open order ticket',
      '$symbolの$side注文を入力');
  String spreadValue(String value) =>
      text('点差 $value', '點差 $value', 'Spread $value', 'スプレッド $value');
  String get referenceOnly => text('仅供参考', '僅供參考', 'Indicative only', '参考値');
  String get noSpread => text('点差 —', '點差 —', 'Spread —', 'スプレッド —');
  String get noClosePrice =>
      text('暂无收盘报价', '暫無收盤報價', 'No closing quote', '終値なし');

  // Instrument names
  String get gold => text('黄金', '黃金', 'Gold', '金');
  String get silver => text('白银', '白銀', 'Silver', '銀');
  String get brent => text('布伦特原油', '布蘭特原油', 'Brent crude', 'ブレント原油');
  String get wti => text('美原油', '西德州原油', 'WTI crude', 'WTI原油');
  String get bitcoin => text('比特币', '比特幣', 'Bitcoin', 'ビットコイン');
  String get ethereum => text('以太坊', '以太坊', 'Ethereum', 'イーサリアム');
  String get apple => text('苹果', '蘋果', 'Apple', 'アップル');
  String get nvidia => text('英伟达', '輝達', 'NVIDIA', 'エヌビディア');
  String get microsoft => text('微软', '微軟', 'Microsoft', 'マイクロソフト');
  String get amazon => text('亚马逊', '亞馬遜', 'Amazon', 'アマゾン');
  String get google => text('谷歌', 'Google', 'Google', 'グーグル');
  String get tesla => text('特斯拉', '特斯拉', 'Tesla', 'テスラ');
  String get meta =>
      text('Meta 平台', 'Meta Platforms', 'Meta Platforms', 'メタ・プラットフォームズ');
  String get amd => text('超威半导体', '超微半導體', 'AMD', 'AMD');
  String get nasdaq => text('纳斯达克 100', '那斯達克 100', 'Nasdaq 100', 'ナスダック100');
  String get dow => text('道琼斯 30', '道瓊 30', 'Dow Jones 30', 'ダウ30');
  String get sp500 => text('标普 500', '標普 500', 'S&P 500', 'S&P 500');
  String get usd => text('美元', '美元', 'US dollar', '米ドル');
  String get eur => text('欧元', '歐元', 'Euro', 'ユーロ');
  String get jpy => text('日元', '日圓', 'Japanese yen', '日本円');
  String get chf => text('瑞郎', '瑞士法郎', 'Swiss franc', 'スイスフラン');
  String get gbp => text('英镑', '英鎊', 'British pound', '英ポンド');
  String get aud => text('澳元', '澳元', 'Australian dollar', '豪ドル');
  String get cad => text('加元', '加幣', 'Canadian dollar', 'カナダドル');
  String get nzd => text('纽元', '紐幣', 'New Zealand dollar', 'NZドル');
  String get hkd => text('港元', '港元', 'Hong Kong dollar', '香港ドル');
  String get cnh => text('离岸人民币', '離岸人民幣', 'Offshore yuan', 'オフショア人民元');
  String get searchHint => text('搜索品种，例如 EUR/USD、黄金', '搜尋商品，例如 EUR/USD、黃金',
      'Search, e.g. EUR/USD or Gold', '銘柄を検索（例：EUR/USD、金）');
  String get clearSearch => text('清空搜索', '清空搜尋', 'Clear search', '検索をクリア');
  String get emptyFavorites => text('自选已清空，点击完成保存', '自選已清空，點選完成儲存',
      'Favorites cleared. Tap Done to save.', 'お気に入りをクリアしました。「完了」で保存します。');
  String removeSymbol(Object? symbol) =>
      text('移除 $symbol', '移除 $symbol', 'Remove $symbol', '$symbolを削除');

  // Order ticket
  String get lotLimit => text(
      '已达到该品种的交易手数限制',
      '已達到該商品的交易手數限制',
      'You have reached the lot limit for this instrument.',
      'この銘柄のロット数が上限に達しました。');
  String get enterLots =>
      text('请输入交易手数', '請輸入交易手數', 'Enter the trade volume.', '取引ロット数を入力してください。');
  String get enterEntry =>
      text('请输入挂单价', '請輸入掛單價', 'Enter the order price.', '注文価格を入力してください。');
  String get enterStop =>
      text('请输入止损价', '請輸入止損價', 'Enter the stop loss price.', '損切り価格を入力してください。');
  String get enterTarget => text(
      '请输入止盈价', '請輸入止盈價', 'Enter the take profit price.', '利確価格を入力してください。');
  String get marketChanged => text(
      '市场或账户状态已变化，请返回核对',
      '市場或帳戶狀態已變化，請返回核對',
      'Market or account status changed. Go back and check.',
      '市場または口座の状況が変わりました。戻ってご確認ください。');
  String get accountType => text('账户类型', '帳戶類型', 'Account type', '口座タイプ');
  String get lots => text('手数', '手數', 'Lots', 'ロット数');
  String get referencePrice => text('参考价', '參考價', 'Reference price', '参考価格');
  String get stopLoss => text('止损', '止損', 'Stop loss', '損切り');
  String get unset => text('未设置', '未設定', 'Not set', '未設定');
  String get takeProfit => text('止盈', '止盈', 'Take profit', '利確');
  String get marginMode => text('保证金模式', '保證金模式', 'Margin mode', '証拠金モード');
  String get cross => text('全仓', '全倉', 'Cross', 'クロス');
  String get marginChange =>
      text('预估保证金变化', '預估保證金變化', 'Est. margin change', '証拠金変動見込額');
  String get tradeRisk => text(
      '实际成交价和保证金可能变化。杠杆会放大亏损，止损可能滑点。',
      '實際成交價和保證金可能變化。槓桿會放大虧損，止損可能滑點。',
      'Execution price and margin may change. Leverage magnifies losses. Stop orders may slip.',
      '約定価格と証拠金は変動します。レバレッジにより損失が拡大し、損切り時にスリッページが生じる場合があります。');
  String previewSeconds(int seconds) => text(
      '本次预览还剩 $seconds 秒',
      '本次預覽還剩 $seconds 秒',
      'Preview expires in $seconds s',
      '有効期限まであと $seconds 秒');
  String submitOrder(String order) =>
      text('确认提交$order单', '確認送出$order單', 'Confirm $order order', '$order注文を確定');
  String get previewExpired => text('预览已过期，返回刷新', '預覽已過期，返回重新整理',
      'Preview expired. Go back to refresh', '期限切れです。戻って更新してください');
  String get editOrder => text('返回修改', '返回修改', 'Back to edit', '戻って変更');
  String get checkPreview => text(
      '预览已过期，请重新核对报价和保证金',
      '預覽已過期，請重新核對報價和保證金',
      'Preview expired. Check the quote and margin again.',
      '有効期限が切れました。レートと証拠金を再度ご確認ください。');
  String get accountChanged => text('账户状态已变化，请重新核对', '帳戶狀態已變化，請重新核對',
      'Account status changed. Check again.', '口座の状況が変わりました。再度ご確認ください。');
  String get orderFilled => text('订单已完成', '訂單已完成', 'Order filled', '約定しました');
  String get orderPlaced =>
      text('已提交委托', '已送出委託', 'Order placed', '注文を受け付けました');
  String get orderFailed => text('订单失败', '訂單失敗', 'Order failed', '注文に失敗しました');
  String get orderCancelled =>
      text('订单已取消', '訂單已取消', 'Order canceled', '注文を取り消しました');
  String viewTab(String tab) =>
      text('查看$tab', '查看$tab', 'View $tab', '$tabを表示');
  String get orderUnconfirmed => text(
      '提交结果未确认，请先到交易记录核对，避免重复下单。',
      '尚未確認送出結果，請先核對交易紀錄，避免重複下單。',
      'Submission unconfirmed. Check your trade history before placing another order to avoid duplicates.',
      '注文結果を確認できません。重複注文を避けるため、先に取引履歴をご確認ください。');
  String get estimateFailed => text(
      '无法获取保证金预估，尚未提交订单。请稍后重试。',
      '無法獲取保證金預估，尚未送出訂單。請稍後重試。',
      'Could not estimate margin. No order was submitted. Try again later.',
      '証拠金を試算できません。注文は送信されていません。しばらくしてから再度お試しください。');
  String get decrease => text('减少', '減少', 'Decrease', '減らす');
  String get increase => text('增加', '增加', 'Increase', '増やす');
  String get quoteExpired =>
      text('报价已过期', '報價已過期', 'Quote expired', 'レートの有効期限が切れました');
  String orderTitle(Object? symbol) =>
      text('$symbol · 订单', '$symbol · 訂單', '$symbol · Order', '$symbol · 注文');
  String checkTab(String tab) =>
      text('前往$tab核对', '前往$tab核對', 'Check $tab', '$tabを確認');
  String get tradingUnavailable => text('当前账户暂不可交易', '目前帳戶暫不可交易',
      'Trading is unavailable for this account.', 'この口座では現在取引できません。');
  String get volumeLots => text('交易手数', '交易手數', 'Volume (lots)', '取引ロット数');
  String volumeHint(Object? minimum, Object? step, Object? maximum) => text(
      '最小 $minimum  ·  步长 $step  ·  最大 $maximum',
      '最小 $minimum  ·  步長 $step  ·  最大 $maximum',
      'Min $minimum · Step $step · Max $maximum',
      '最小 $minimum · 刻み $step · 最大 $maximum');
  String entryHint(String relation, String side) => text(
      '须$relation当前$side价',
      '須$relation目前$side價',
      'Must be $relation the current $side price',
      '現在の$side価格より$relationしてください');
  String get below => text('低于', '低於', 'below', '低く');
  String get above => text('高于', '高於', 'above', '高く');
  String get estimatedMargin => text('预估保证金', '預估保證金', 'Est. margin', '概算証拠金');
  String get estimatedCapacity =>
      text('可开（估算）', '可開（估算）', 'Est. capacity', '取引可能目安');
  String lotUnit(Object? volume) => text('手', '手',
      RegExp(r'^1(?:\.0+)?$').hasMatch('$volume') ? 'lot' : 'lots', 'ロット');
  String get capacityNote => text(
      '全仓 · 可开按 1 手保证金估算，仍受交易规格限制',
      '全倉 · 可開按 1 手保證金估算，仍受交易規格限制',
      'Cross margin · Capacity is estimated from margin per lot and subject to trading limits.',
      'クロス証拠金・1ロットの証拠金に基づく概算です。取引条件による制限があります。');
  String get crossMarginNote => text(
      '全仓保证金 · 预览时将查询保证金变化',
      '全倉保證金 · 預覽時將查詢保證金變化',
      'Cross margin · Margin changes are calculated at preview.',
      'クロス証拠金・プレビュー時に証拠金の変動額を照会します。');
  String get processing => text('处理中…', '處理中…', 'Processing…', '処理中…');
  String previewOrder(String kind, String side) => text('预览$kind$side单',
      '預覽$kind$side單', 'Preview $kind $side order', '$kind$side注文を確認');

  // Funding
  String get enterAmount =>
      text('请输入有效金额', '請輸入有效金額', 'Enter a valid amount.', '有効な金額を入力してください。');
  String get confirmDeposit => text('确认入金', '確認入金', 'Confirm deposit', '入金を確認');
  String get confirmWithdrawal =>
      text('确认出金', '確認出金', 'Confirm withdrawal', '出金を確認');
  String amountConfirm(String amount) => text(
      '金额 $amount，提交后请通过记录确认最终状态。',
      '金額 $amount，送出後請通過記錄確認最終狀態。',
      'Amount: $amount. Check the final status in your history after submission.',
      '金額 $amount。送信後に履歴から最終状況をご確認ください。');
  String get cancel => text('取消', '取消', 'Cancel', 'キャンセル');
  String get confirm => text('确认', '確認', 'Confirm', '確認');
  String get requestSubmitted => text(
      '申请已提交，请在记录中确认状态',
      '申請已送出，請在記錄中確認狀態',
      'Request submitted. Check the status in your history.',
      '申請を送信しました。履歴で状況をご確認ください。');
  String get deposit => text('入金', '入金', 'Deposit', '入金');
  String get withdraw => text('出金', '出金', 'Withdraw', '出金');
  String get amount => text('金额', '金額', 'Amount', '金額');
  String get submitDeposit =>
      text('提交入金申请', '送出入金申請', 'Request deposit', '入金を申請');
  String get submitWithdrawal =>
      text('提交出金申请', '送出出金申請', 'Request withdrawal', '出金を申請');
  String get methods => text('支付渠道', '支付管道', 'Methods', '決済方法');
  String get orderHistory => text('订单记录', '訂單記錄', 'Orders', '注文履歴');
  String get addresses => text('收款地址', '收款地址', 'Recipients', '受取先');
  String get noData => text('暂无数据', '暫無資料', 'No data', 'データはありません');
  String createFundingOrder(String mode) =>
      text('创建$mode订单', '建立$mode訂單', 'New request · $mode', '$modeを申請');
  String get continueAction => text('继续', '繼續', 'Continue', '続ける');
  String fundingFailed(String mode, Object? error) => text(
      '$mode提交失败：$error',
      '$mode送出失敗：$error',
      '$mode request failed. $error',
      '$modeを申請できませんでした。$error');
  String get depositOrder => text('入金订单', '入金訂單', 'Deposit order', '入金注文');
  String orderId(String id) => text('订单 $id', '訂單 $id', 'Order $id', '注文 $id');
  String get dismiss => text('关闭', '關閉', 'Close', '閉じる');
  String get cancelOrder => text('取消订单', '取消訂單', 'Cancel order', '注文を取り消す');
  String cancelFailed(Object? error) => text('取消订单失败：$error', '取消訂單失敗：$error',
      'Could not cancel order. $error', '注文を取り消せませんでした。$error');

  // Portfolio
  String get pending => text('挂单', '掛單', 'Pending', '予約中');
  String get accountMismatch => text(
      '账户或订单信息不匹配，请返回刷新',
      '帳戶或訂單資訊不匹配，請返回重新整理',
      'Account or order mismatch. Go back and refresh.',
      '口座または注文が一致しません。戻って更新してください。');
  String get invalidClose => text('平仓手数或方向无效', '平倉手數或方向無效',
      'Invalid volume or direction for closing.', '決済ロット数または売買方向が無効です。');
  String get actionUnconfirmed => text(
      '操作结果未确认，请先返回交易页核对记录，避免重复操作。',
      '操作結果未確認，請先返回交易頁核對記錄，避免重複操作。',
      'Result unconfirmed. Check the Trade tab before retrying to avoid a duplicate action.',
      '処理結果を確認できません。重複操作を避けるため、先に取引画面で履歴をご確認ください。');
  String get cancelPending =>
      text('撤销挂单', '撤銷掛單', 'Cancel pending order', '予約注文を取り消す');
  String get closePosition => text('平仓', '平倉', 'Close position', '決済');
  String get order => text('订单', '訂單', 'Order', '注文');
  String orderSummary(Object? id, String side, Object? volume) => text(
      '订单号 $id\n$side  ·  $volume 手',
      '訂單號 $id\n$side  ·  $volume 手',
      'Order $id\n$side  ·  $volume ${lotUnit(volume)}',
      '注文番号 $id\n$side  ·  $volume ロット');
  String get unknownSide =>
      text('方向待确认', '方向待確認', 'Side unconfirmed', '売買方向未確認');
  String get closeVolume => text('平仓手数', '平倉手數', 'Lots to close', '決済ロット数');
  String get confirmCancel =>
      text('确认撤单', '確認撤單', 'Confirm cancellation', '取消を確定');
  String get confirmClose => text('确认平仓', '確認平倉', 'Confirm close', '決済を確定');
  String get checkTrades =>
      text('返回交易页核对', '返回交易頁核對', 'Back to Trade to check', '取引画面に戻って確認');
  String get cancelled => text('已撤单', '已撤單', 'Canceled', '取消済');
  String get closed => text('已平仓', '已平倉', 'Closed', '決済済');
  String requestedPrice(String price) =>
      text('委托价 $price', '委託價 $price', 'Order price $price', '注文価格 $price');
  String openingPrice(String price) =>
      text('开仓价 $price', '開倉價 $price', 'Open price $price', '建値 $price');
  String orderVolume(String type, String side, String volume) => text(
      '$type$side · $volume 手',
      '$type$side · $volume 手',
      '${type.isEmpty ? side : '$type $side'} · $volume ${lotUnit(volume)}',
      '$type$side · $volume ロット');
  String get orderPending => text('委托中', '委託中', 'Pending', '注文中');
  String get orderNumber => text('订单号', '訂單號', 'Order ID', '注文番号');
  String get placedAt => text('委托时间', '委託時間', 'Placed', '注文日時');
  String get openedAt => text('开仓时间', '開倉時間', 'Opened', '新規約定日時');
  String get cancelledAt => text('撤单时间', '撤單時間', 'Canceled', '取消日時');
  String get closedAt => text('平仓时间', '平倉時間', 'Closed', '決済日時');
  String get margin => text('保证金', '保證金', 'Margin', '証拠金');
  String get fees => text('手续费', '手續費', 'Commission', '手数料');
  String get swap => text('库存费', '庫存費', 'Swap', 'スワップ');
  String get realizedPnl => text('已实现盈亏', '已實現盈虧', 'Realized P&L', '実現損益');
  String get cancelTrade => text('撤单', '撤單', 'Cancel order', '取消');
  String get allTime => text('全部时间', '全部時間', 'All time', '全期間');
  String get today => text('今天', '今天', 'Today', '今日');
  String get lastWeek => text('近 7 天', '近 7 天', 'Last 7 days', '過去7日間');
  String get lastMonth => text('近 30 天', '近 30 天', 'Last 30 days', '過去30日間');
  String get wrongAccount =>
      text('账户不匹配', '帳戶不匹配', 'Account mismatch', '口座が一致しません');
  String get newOrder => text('新订单', '新訂單', 'New order', '新規注文');
  String get filterRecords => text('筛选记录', '篩選記錄', 'Filter records', '履歴の絞り込み');
  String get opened => text('开仓', '開倉', 'Opened', '新規');
  String get placed => text('委托', '委託', 'Placed', '注文');
  String get clearFilter => text('清除筛选', '清除篩選', 'Clear filter', '絞り込みを解除');
  String tabFailed(String tab) => text('$tab加载失败，点击重试', '$tab載入失敗，點選重試',
      'Could not load $tab. Tap to retry.', '$tabを読み込めません。タップして再試行');
  String get noMatchingRecords =>
      text('没有符合条件的记录', '沒有符合條件的記錄', 'No matching records', '該当する履歴はありません');
  String emptyTab(String tab) =>
      text('暂无$tab记录', '暫無$tab記錄', 'No records in $tab', '$tabの記録はありません');
  String get clearFilters =>
      text('清除筛选条件', '清除篩選條件', 'Clear filters', '絞り込み条件をクリア');
  String get goToTrade => text('前往交易', '前往交易', 'Go to Trade', '取引へ');
  String get tapRetry => text('加载失败，点击重试', '載入失敗，點選重試',
      'Could not load. Tap to retry.', '読み込みに失敗しました。タップして再試行');
  String get loading => text('正在加载…', '正在載入…', 'Loading…', '読み込み中…');
  String get loadMore => text('加载更多', '載入更多', 'Load more', 'さらに読み込む');
  String get symbolCode => text('品种代码', '商品代碼', 'Symbol', '銘柄コード');
  String get applyFilters => text('应用筛选', '應用篩選', 'Apply filters', '絞り込む');
  String get noTransactions =>
      text('暂无资金记录', '暫無資金記錄', 'No transactions', '入出金履歴はありません');
  String get transaction => text('资金变动', '資金變動', 'Account activity', '資金移動');
  String get wallet => text('资产账户', '資產帳戶', 'Assets', '資産口座');
  String get balance => text('余额', '餘額', 'Balance', '残高');
  String get pnl => text('盈亏', '盈虧', 'P&L', '損益');

  // Profile and verification
  String get selectGroup =>
      text('请选择账户组', '請選擇帳戶群組', 'Select an account group.', '口座グループを選択してください。');
  String get enterAccountName =>
      text('请输入账户名称', '請輸入帳戶名稱', 'Enter an account name.', '口座名を入力してください。');
  String get accountRequested =>
      text('账户申请已提交', '帳戶申請已送出', 'Account request submitted.', '口座開設を申請しました。');
  String groupFailed(Object? error) => text('加载账户组失败：$error', '載入帳戶組失敗：$error',
      'Could not load account groups. $error', '口座グループを読み込めません。$error');
  String get accountGroup => text('账户组', '帳戶群組', 'Account group', '口座グループ');
  String get accountName => text('账户名称', '帳戶名稱', 'Account name', '口座名');
  String get accountNameHint => text('留空将默认使用所选账户组名称', '留空會使用所選帳戶群組的名稱',
      'Leave blank to use the selected group name', '空欄の場合は選択したグループ名を使用します');
  String get submitAccount =>
      text('提交开户', '送出開戶', 'Request account', '口座開設を申請');
  String get selectTradingAccount =>
      text('选择交易账户', '選擇交易帳戶', 'Select trading account', '取引口座を選択');
  String get faceSubmitted => text(
      '人脸核身结果已提交，等待系统更新状态',
      '臉部驗證結果已送出，等待系統更新狀態',
      'Facial verification submitted. Waiting for a status update.',
      '顔認証結果を送信しました。ステータスの更新をお待ちください。');
  String get faceUnavailable => text('无法打开核身地址', '無法打開驗證地址',
      'Could not open the verification page.', '認証ページを開けませんでした。');
  String get faceVerification =>
      text('人脸核身', '臉部驗證', 'Facial verification', '顔認証');
  String get faceHint => text(
      '请在光线充足环境中完成核身。核身服务会跳转到安全的第三方页面，完成后返回 LEX。',
      '請在光線充足的環境中完成驗證。您將前往安全的第三方頁面，完成後返回 LEX。',
      'Use a well-lit area. You will be taken to a secure third-party page and returned to LEX after verification.',
      '明るい場所で認証してください。安全な外部サイトに移動し、認証後にLEXに戻ります。');
  String get startFaceVerification =>
      text('开始人脸核身', '開始臉部驗證', 'Start facial verification', '顔認証を開始');
  String get missingFile => text('上传响应缺少文件地址', '上傳回應缺少檔案網址',
      'Upload response is missing the file URL.', 'アップロード応答にファイルのURLがありません。');
  String get advancedSubmitted => text(
      '高级认证资料已提交，请等待审核',
      '高級認證資料已送出，請等待審核',
      'Advanced verification submitted. Awaiting review.',
      '追加認証の書類を提出しました。審査をお待ちください。');
  String get completeIdentity => text('请完整填写身份信息', '請完整填寫身分資訊',
      'Complete all identity details.', '本人情報をすべて入力してください。');
  String get basicSubmitted => text(
      '基础资料已提交，请继续完成高级认证',
      '基礎資料已送出，請繼續完成高級認證',
      'Basic details submitted. Continue with advanced verification.',
      '基本情報を送信しました。追加認証に進んでください。');
  String get identity => text('身份认证', '身分認證', 'Identity verification', '本人確認');
  String get basicVerification =>
      text('基础认证', '基礎認證', 'Basic verification', '基本認証');
  String get givenName => text('名', '名', 'Given name', '名');
  String get familyName => text('姓', '姓', 'Family name', '姓');
  String get country => text('国家或地区', '國家或地區', 'Country or region', '国または地域');
  String get china => text('中国', '中國', 'China', '中国');
  String get singapore => text('新加坡', '新加坡', 'Singapore', 'シンガポール');
  String get hongKong => text('中国香港', '中國香港', 'Hong Kong, China', '香港（中国）');
  String get documentType => text('证件类型', '證件類型', 'Document type', '本人確認書類の種類');
  String get idCard => text('身份证', '身分證', 'ID card', '身分証明書');
  String get passport => text('护照', '護照', 'Passport', 'パスポート');
  String get documentNumber => text('证件号码', '證件號碼', 'Document number', '書類番号');
  String get advancedVerification =>
      text('高级认证', '高級認證', 'Advanced verification', '追加認証');
  String get selectDocument =>
      text('选择证件图片', '選擇證件影像', 'Choose ID image', '本人確認書類の画像を選択');
  String fileSelected(String name) =>
      text('已选择 $name', '已選擇 $name', 'Selected $name', '選択済み：$name');
  String get submitAdvanced =>
      text('提交高级认证', '送出高級認證', 'Submit advanced verification', '追加認証を申請');
  String get submitIdentity =>
      text('提交认证', '送出認證', 'Submit for verification', '本人確認を申請');
  String get notification => text('通知', '通知', 'Notifications', '通知');
  String get noNotifications =>
      text('暂无通知', '暫無通知', 'No notifications', 'お知らせはありません');
  String get signOutQuestion => text('退出登录？', '登出？', 'Sign out?', 'ログアウトしますか？');
  String get signOutHint => text(
      '退出后需重新登录才能查看账户。',
      '登出後需重新登入才能查看帳戶。',
      'You will need to sign in again to view your account.',
      '口座を表示するには再度ログインする必要があります。');
  String get signOutFailed => text('退出失败，请重试', '登出失敗，請重試',
      'Could not sign out. Try again.', 'ログアウトできませんでした。もう一度お試しください。');
  String get tradingEnabled =>
      text('交易已启用', '交易已啟用', 'Trading enabled', '取引可能');
  String get tradingDisabled =>
      text('暂不可交易', '暫不可交易', 'Trading unavailable', '取引不可');
  String get accountsAndFunds =>
      text('账户与资金', '帳戶與資金', 'Accounts and funds', '口座と資金');
  String get fundingHistory =>
      text('出入金记录', '出入金記錄', 'Deposits and withdrawals', '入出金履歴');
  String get transactions =>
      text('资金流水明细', '資金流水明細', 'Transaction history', '資金移動の明細');
  String get bankAndAddresses =>
      text('银行卡与收款地址', '銀行卡與收款地址', 'Bank cards and recipients', '銀行カードと受取先');
  String get transfer =>
      text('账户划转', '帳戶轉帳', 'Transfer between accounts', '口座間振替');
  String get tradeHistory => text('交易记录', '交易記錄', 'Trade history', '取引履歴');
  String get myCopyTrading => text('我的跟单', '我的跟單', 'My copy trades', 'コピー取引一覧');
  String get accountManagement =>
      text('账户管理', '帳戶管理', 'Account management', '口座管理');
  String get security =>
      text('账户安全', '帳戶安全', 'Account security', 'アカウントセキュリティ');
  String get riskAndSuitability => text(
      '风险披露与适当性', '風險披露與適當性', 'Risk disclosure and suitability', 'リスク開示と適合性');
  String get services =>
      text('服务与设置', '服務與設定', 'Services and settings', 'サービスと設定');
  String get appearance => text('外观', '外觀', 'Appearance', '外観');
  String get pushNotifications =>
      text('通知推送', '通知推播', 'Push notifications', 'プッシュ通知');
  String get registeredDevice =>
      text('设备已注册', '裝置已註冊', 'Device registered', '端末登録済み');
  String get connecting => text('正在连接', '正在連線', 'Connecting…', '接続中');
  String get allowNotifications => text(
      '请先在系统设置中允许 LEX 通知，再点此重试',
      '請先在系統設定中允許 LEX 通知，再點此重試',
      'Allow LEX notifications in device settings, then tap here to retry.',
      '端末の設定でLEXの通知を許可し、ここをタップして再度お試しください。');
  String get pushFailed => text('连接失败，点击重试', '連線失敗，點選重試',
      'Connection failed. Tap to retry.', '接続できません。タップして再試行');
  String get enablePush => text('未连接，点击开启', '未連線，點選開啟',
      'Not connected. Tap to enable.', '未接続です。タップして有効化');
  String get leverageRisk => text(
      '我了解 CFD 杠杆会放大盈利和亏损。',
      '我瞭解 CFD 槓桿會放大盈利和虧損。',
      'I understand that CFD leverage magnifies both profits and losses.',
      'CFDのレバレッジが利益と損失の両方を拡大させることを理解しています。');
  String get liquidationRisk => text(
      '我能承受保证金不足导致的强制平仓。',
      '我能承受保證金不足導致的強制平倉。',
      'I can bear the risk of forced liquidation due to insufficient margin.',
      '証拠金不足による強制決済のリスクを負うことができます。');
  String get checkRules => text(
      '我会在下单前核对交易规则、费用和风险。',
      '我會在下單前核對交易規則、費用和風險。',
      'I will review the trading rules, fees and risks before placing an order.',
      '注文前に取引ルール、手数料、リスクを確認します。');
  String get suitability => text('风险披露与适当性评估', '風險披露與適當性評估',
      'Risk disclosure and suitability assessment', 'リスク開示と適合性評価');
  String get riskDetails => text(
      'CFD 属于高风险杠杆产品，可能损失全部保证金。市场快速波动时，止损可能无法按指定价格成交。请确认你已阅读产品说明、费用、投诉流程和适用地区的风险披露。',
      'CFD 屬於高風險槓桿產品，可能損失全部保證金。市場快速波動時，止損可能無法按指定價格成交。請確認你已閱讀產品說明、費用、申訴流程和適用地區的風險披露。',
      'CFDs are high-risk leveraged products. You may lose your entire margin. In fast-moving markets, stop orders may not execute at the requested price. Confirm that you have read the product information, fees, complaints procedure and risk disclosures for your region.',
      'CFDはリスクの高いレバレッジ商品で、証拠金の全額を失う可能性があります。相場が急変すると、損切り注文が指定価格で約定しない場合があります。商品説明、手数料、苦情申立て手続き、お住まいの地域に適用されるリスク開示をお読みになったことをご確認ください。');
  String get yes => text('是', '是', 'Yes', 'はい');
  String get no => text('否', '否', 'No', 'いいえ');
  String get confirmContinue =>
      text('确认并继续', '確認並繼續', 'Confirm and continue', '確認して続ける');
  String get enterContactCode => text(
      '请填写联系方式和有效验证码',
      '請填寫聯絡方式和有效驗證碼',
      'Enter your contact details and a valid verification code.',
      '連絡先と有効な認証コードを入力してください。');
  String get contactLinked =>
      text('联系方式绑定成功', '聯絡方式綁定成功', 'Contact details linked.', '連絡先を登録しました。');
  String get enterPasswordCode => text(
      '请输入新密码和有效验证码',
      '請輸入新密碼和有效驗證碼',
      'Enter your new password and a valid verification code.',
      '新しいパスワードと有効な認証コードを入力してください。');
  String get passwordChanged =>
      text('密码修改成功', '密碼修改成功', 'Password changed.', 'パスワードを変更しました。');
  String get callingCode =>
      text('区号（如 +86）', '國碼（如 +86）', 'Country code (e.g. +86)', '国番号（例：+86）');
  String get linkContact =>
      text('绑定联系方式', '綁定聯絡方式', 'Link contact details', '連絡先を登録');
  String get newPassword => text('新密码', '新密碼', 'New password', '新しいパスワード');
  String get changePassword =>
      text('修改密码', '修改密碼', 'Change password', 'パスワードを変更');
  String get transferDetails => text(
      '请选择不同账户并填写有效金额',
      '請選擇不同帳戶並填寫有效金額',
      'Choose different accounts and enter a valid amount.',
      '異なる口座を選択し、有効な金額を入力してください。');
  String get transferSubmitted =>
      text('划转申请已提交', '轉帳申請已送出', 'Transfer request submitted.', '振替を申請しました。');
  String get fromAccount => text('转出账户', '轉出帳戶', 'From account', '振替元口座');
  String get toAccount => text('转入账户', '轉入帳戶', 'To account', '振替先口座');
  String get confirmTransfer =>
      text('确认划转', '確認轉帳', 'Confirm transfer', '振替を確認');

  // Copy trading
  String get findTraders => text('发现带单人', '發現帶單人', 'Find traders', 'トレーダー検索');
  String get active => text('进行中', '進行中', 'Active', '進行中');
  String get history => text('历史', '歷史', 'History', '履歴');
  String get noCopyTrades =>
      text('暂无跟单数据', '暫無跟單資料', 'No copy trades', 'コピー取引のデータはありません');
  String get leadTrader => text('带单人', '帶單人', 'Lead trader', '配信トレーダー');
  String returnAndDrawdown(Object? profit, Object? drawdown) => text(
      '收益 $profit · 回撤 $drawdown',
      '收益 $profit · 回撤 $drawdown',
      'Return $profit · Drawdown $drawdown',
      '収益 $profit · ドローダウン $drawdown');
  String get copy => text('跟单', '跟單', 'Copy', 'コピー');
  String returnValue(Object? profit) =>
      text('收益：$profit', '收益：$profit', 'Return: $profit', '収益：$profit');
  String maxDrawdown(Object? drawdown) => text('最大回撤：$drawdown',
      '最大回撤：$drawdown', 'Max. drawdown: $drawdown', '最大ドローダウン：$drawdown');
  String description(Object? value) =>
      text('说明：$value', '說明：$value', 'Description: $value', '説明：$value');
  String get unavailable => text('暂无', '暫無', 'None', 'なし');
  String get stopCopying => text('结束跟单', '結束跟單', 'Stop copying', 'コピーを終了');
  String get confirmCopy =>
      text('确认跟单', '確認跟單', 'Confirm copy trading', 'コピー取引を確認');
  String get copyRisk => text(
      '跟单包含市场风险，请确认账户、跟单比例和风险承受能力。',
      '跟單包含市場風險，請確認帳戶、跟單比例和風險承受能力。',
      'Copy trading involves market risk. Check your account, copy ratio and risk tolerance.',
      'コピー取引には市場リスクがあります。口座、コピー比率、リスク許容度をご確認ください。');
  String get copySubmitted => text(
      '跟单申请已提交', '跟單申請已送出', 'Copy trading request submitted.', 'コピー取引を申請しました。');
  String get officialNews => text('官方', '官方', 'Official', '公式');
  String get wireNews => text('通讯社', '通訊社', 'Newswires', '通信社');
  String get marketNews => text('市场', '市場', 'Markets', '市場');
  String secondsLeft(int count) =>
      text('$count 秒', '$count 秒', '${count}s', '$count 秒');
  String get readAll =>
      text('全部标为已读', '全部標為已讀', 'Mark all as read', 'すべて既読にする');
  String get sunday => text('日', '日', 'Sun', '日');
  String orderSide(String kind, String side) =>
      text('$kind$side', '$kind$side', '$kind $side', '$kind$side');
  String adjust(String label, bool up) {
    final change = up ? increase : decrease;
    return text(
        '$change$label', '$change$label', '$change $label', '$labelを$change');
  }
}
