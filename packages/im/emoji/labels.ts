import type { SupportLocale } from '../language'

const en = {
  categories: [
    'Frequently used',
    'Smileys & emotion',
    'People & body',
    'Animals & nature',
    'Food & drink',
    'Travel & places',
    'Activities',
    'Objects',
    'Symbols',
    'Flags'
  ],
  search: 'Search emoji',
  recent: 'Recently used',
  results: 'Search results',
  empty: 'No matching emoji',
  close: 'Close',
  reset: 'Clear search',
  tone: 'Skin tone',
  tones: ['Default', 'Light', 'Medium light', 'Medium', 'Medium dark', 'Dark'],
  more: 'Hold or right-click for more skin tones',
  limit: 'Character limit reached',
  retry: 'Reload emoji'
}

const rows: Record<string, typeof en> = {
  'en-US': en,
  'zh-CN': {
    categories: ['常用', '笑脸与情感', '人物与手势', '动物与自然', '食物与饮料', '旅行与地点', '活动', '物品', '符号', '旗帜'],
    search: '搜索表情',
    recent: '最近使用',
    results: '搜索结果',
    empty: '没有找到匹配的表情',
    close: '关闭',
    reset: '清除搜索',
    tone: '肤色',
    tones: ['默认', '浅肤色', '中浅肤色', '中等肤色', '中深肤色', '深肤色'],
    more: '长按或右键选择其他肤色',
    limit: '已达字数上限',
    retry: '重新加载表情'
  },
  'zh-TW': {
    categories: ['常用', '笑臉與情感', '人物與手勢', '動物與自然', '食物與飲料', '旅行與地點', '活動', '物品', '符號', '旗幟'],
    search: '搜尋表情',
    recent: '最近使用',
    results: '搜尋結果',
    empty: '找不到符合的表情',
    close: '關閉',
    reset: '清除搜尋',
    tone: '膚色',
    tones: ['預設', '淺膚色', '中淺膚色', '中等膚色', '中深膚色', '深膚色'],
    more: '長按或按右鍵選擇其他膚色',
    limit: '已達字數上限',
    retry: '重新載入表情'
  },
  'ja-JP': {
    categories: ['よく使う絵文字', '顔と感情', '人と体', '動物と自然', '食べ物と飲み物', '旅行と場所', '活動', '物', '記号', '旗'],
    search: '絵文字を検索',
    recent: '最近使った絵文字',
    results: '検索結果',
    empty: '該当する絵文字はありません',
    close: '閉じる',
    reset: '検索をクリア',
    tone: '肌の色',
    tones: ['標準', '明るい肌', 'やや明るい肌', '中間の肌', 'やや濃い肌', '濃い肌'],
    more: '長押しまたは右クリックで肌の色を選択',
    limit: '文字数の上限に達しました',
    retry: '絵文字を再読み込み'
  },
  'vi-VN': {
    categories: [
      'Thường dùng',
      'Mặt cười và cảm xúc',
      'Người và cơ thể',
      'Động vật và thiên nhiên',
      'Đồ ăn và thức uống',
      'Du lịch và địa điểm',
      'Hoạt động',
      'Đồ vật',
      'Biểu tượng',
      'Cờ'
    ],
    search: 'Tìm biểu tượng cảm xúc',
    recent: 'Đã dùng gần đây',
    results: 'Kết quả tìm kiếm',
    empty: 'Không tìm thấy biểu tượng phù hợp',
    close: 'Đóng',
    reset: 'Xóa tìm kiếm',
    tone: 'Màu da',
    tones: ['Mặc định', 'Sáng', 'Hơi sáng', 'Trung bình', 'Hơi sẫm', 'Sẫm'],
    more: 'Nhấn giữ hoặc nhấp chuột phải để chọn màu da',
    limit: 'Đã đạt giới hạn ký tự',
    retry: 'Tải lại biểu tượng cảm xúc'
  },
  'id-ID': {
    categories: [
      'Sering digunakan',
      'Wajah dan emosi',
      'Orang dan tubuh',
      'Hewan dan alam',
      'Makanan dan minuman',
      'Perjalanan dan tempat',
      'Aktivitas',
      'Benda',
      'Simbol',
      'Bendera'
    ],
    search: 'Cari emoji',
    recent: 'Baru digunakan',
    results: 'Hasil pencarian',
    empty: 'Emoji tidak ditemukan',
    close: 'Tutup',
    reset: 'Hapus pencarian',
    tone: 'Warna kulit',
    tones: ['Default', 'Terang', 'Agak terang', 'Sedang', 'Agak gelap', 'Gelap'],
    more: 'Tekan lama atau klik kanan untuk memilih warna kulit',
    limit: 'Batas karakter tercapai',
    retry: 'Muat ulang emoji'
  },
  'th-TH': {
    categories: [
      'ใช้บ่อย',
      'ใบหน้าและอารมณ์',
      'ผู้คนและร่างกาย',
      'สัตว์และธรรมชาติ',
      'อาหารและเครื่องดื่ม',
      'การเดินทางและสถานที่',
      'กิจกรรม',
      'สิ่งของ',
      'สัญลักษณ์',
      'ธง'
    ],
    search: 'ค้นหาอีโมจิ',
    recent: 'ใช้ล่าสุด',
    results: 'ผลการค้นหา',
    empty: 'ไม่พบอีโมจิที่ตรงกัน',
    close: 'ปิด',
    reset: 'ล้างการค้นหา',
    tone: 'โทนสีผิว',
    tones: ['ค่าเริ่มต้น', 'อ่อน', 'ค่อนข้างอ่อน', 'ปานกลาง', 'ค่อนข้างเข้ม', 'เข้ม'],
    more: 'กดค้างหรือคลิกขวาเพื่อเลือกโทนสีผิว',
    limit: 'ถึงจำนวนอักขระสูงสุดแล้ว',
    retry: 'โหลดอีโมจิใหม่'
  },
  'ms-MY': {
    categories: [
      'Kerap digunakan',
      'Wajah dan emosi',
      'Orang dan badan',
      'Haiwan dan alam semula jadi',
      'Makanan dan minuman',
      'Perjalanan dan tempat',
      'Aktiviti',
      'Objek',
      'Simbol',
      'Bendera'
    ],
    search: 'Cari emoji',
    recent: 'Baru digunakan',
    results: 'Hasil carian',
    empty: 'Tiada emoji yang sepadan',
    close: 'Tutup',
    reset: 'Kosongkan carian',
    tone: 'Tona kulit',
    tones: ['Lalai', 'Cerah', 'Agak cerah', 'Sederhana', 'Agak gelap', 'Gelap'],
    more: 'Tekan lama atau klik kanan untuk memilih tona kulit',
    limit: 'Had aksara dicapai',
    retry: 'Muat semula emoji'
  }
} satisfies Record<SupportLocale, typeof en>

export function labels(locale: string) {
  return rows[locale] || (locale.startsWith('zh') ? rows['zh-CN'] : en)
}

export const icons = [
  'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2',
  'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M8 14q4 5 8 0 M9 9v.7 M15 9v.7',
  'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3l-3.5-6q1.5-2.5 4.5 1',
  'M5 9a1.7 2.2 0 1 1-3.4 0 1.7 2.2 0 1 1 3.4 0 M10.5 5a1.7 2.2 0 1 1-3.4 0 1.7 2.2 0 1 1 3.4 0 M17 5a1.7 2.2 0 1 1-3.4 0 1.7 2.2 0 1 1 3.4 0 M22 9a1.7 2.2 0 1 1-3.4 0 1.7 2.2 0 1 1 3.4 0 M6 15Q12 4 18 15c4 7-2 6-6 5s-10 2-6-5Z',
  'M12 7C3 3 1 12 6 19q2 3 6 1 4 2 6-1c5-7 3-16-6-12Z M12 7q0-4 4-5 M12 7l-3-4',
  'M3 18h18l-6-11-4 6-3-5-5 10ZM5 4h.1 M2 21h20',
  'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3v18 M6 5q6 7 0 14 M18 5q-6 7 0 14',
  'M9 17c0-4-4-4-4-8a7 7 0 0 1 14 0c0 4-4 4-4 8Z M10 21h4',
  'M12 20 4 12C-2 6 7 0 12 7c5-7 14-1 8 5Z',
  'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0'
]
