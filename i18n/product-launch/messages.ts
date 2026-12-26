const messages = {
  title: ["新品首发", "新品首發", "New product launches", "إطلاق المنتجات الجديدة"],
  upcoming: ["即将开售", "即將開售", "Coming soon", "قريبًا"],
  open: ["现已开售", "現已開售", "Now available", "متاح الآن"],
  paused: ["首发已暂停", "首發已暫停", "Launch paused", "الإطلاق متوقف"],
  time: ["开售时间", "開售時間", "Available from", "متاح من"],
  view: ["查看新品", "查看新品", "View product", "عرض المنتج"],
  create: ["新增首发", "新增首發", "New launch", "إطلاق جديد"],
  edit: ["编辑", "編輯", "Edit", "تعديل"],
  product: ["选择商品", "選擇商品", "Select product", "اختر المنتج"],
  save: ["保存", "儲存", "Save", "حفظ"],
  cancel: ["取消", "取消", "Cancel", "إلغاء"],
  ordinary: ["恢复普通销售", "恢復一般銷售", "Restore regular sale", "استعادة البيع العادي"],
  scheduled: ["按期开售", "如期開售", "Scheduled", "مجدول"],
  explain: [
    "首发只配置开售时间，使用商品现有价格、图片和库存。暂停后隐藏预告并禁止购买；恢复普通销售将解除时间限制。",
    "首發只設定開售時間，沿用商品價格、圖片和庫存。暫停後隱藏預告並禁止購買；恢復一般銷售將解除時間限制。",
    "A launch uses the existing price, image and stock. Pausing hides the announcement and blocks purchases; restoring regular sale removes the time restriction.",
    "يستخدم الإطلاق السعر والصورة والمخزون الحاليين. يؤدي الإيقاف إلى إخفاء الإعلان ومنع الشراء، وتزيل استعادة البيع العادي قيد الوقت.",
  ],
  confirm: [
    "确认解除首发限制？商品将恢复普通销售（如已上架）。",
    "確認解除首發限制？商品將恢復一般銷售（如已上架）。",
    "Remove the launch restriction? An enabled product will return to regular sale.",
    "هل تريد إزالة قيد الإطلاق؟ سيعود المنتج المفعّل للبيع العادي.",
  ],
  empty: ["暂无首发配置", "暫無首發設定", "No launches configured", "لا توجد إطلاقات"],
  error: [
    "保存失败，请检查开售时间、权限或闪购冲突后重试",
    "儲存失敗，請確認開售時間、權限或閃購衝突後重試",
    "Unable to save. Check the schedule, permissions and flash-sale conflicts.",
    "تعذر الحفظ. تحقق من الجدول والأذونات وتعارض العروض.",
  ],
  busy: [
    "新品抢购请求较多，请稍后重试",
    "新品搶購請求較多，請稍後重試",
    "Many launch requests. Please try again shortly.",
    "طلبات إطلاق كثيرة، حاول مجددًا بعد قليل.",
  ],
  blocked: [
    "新品尚未开售",
    "新品尚未開售",
    "This product is not available yet",
    "هذا المنتج غير متاح بعد",
  ],
  timeZone: [
    "时间按当前设备时区显示",
    "時間依目前裝置時區顯示",
    "Times are shown in your device’s timezone",
    "تُعرض الأوقات بالمنطقة الزمنية لجهازك",
  ],
} as const;
export function launchT(locale: string) {
  const idx = locale === "zh-TW" ? 1 : locale === "en" ? 2 : locale === "ar" ? 3 : 0;
  return (key: keyof typeof messages) => messages[key][idx];
}

const launchErrors = {
  活动配置无效: [
    "活动配置无效",
    "活動設定無效",
    "Invalid launch configuration",
    "إعداد إطلاق غير صالح",
  ],
  权限不足: ["权限不足", "權限不足", "Insufficient permissions", "أذونات غير كافية"],
  "商品配置已变化，请刷新重试": [
    "商品配置已变化，请刷新重试",
    "商品設定已變更，請重新整理重試",
    "The product configuration changed. Refresh and retry.",
    "تغير إعداد المنتج. حدّث الصفحة وحاول مجددًا.",
  ],
  请选择已上架商品和开售时间: [
    "请选择已上架商品和开售时间",
    "請選擇已上架商品和開售時間",
    "Choose an enabled product and a launch date.",
    "اختر منتجًا مفعّلًا وموعد إطلاق.",
  ],
  开售时间无效: ["开售时间无效", "開售時間無效", "Invalid launch time", "وقت إطلاق غير صالح"],
  新品开售时间必须晚于当前时间: [
    "新品开售时间必须晚于当前时间",
    "新品開售時間必須晚於目前時間",
    "Choose a future launch time.",
    "اختر موعد إطلاق مستقبليًا.",
  ],
  请先调整冲突的闪购场次: [
    "请先调整冲突的闪购场次",
    "請先調整衝突的閃購場次",
    "Adjust conflicting flash-sale events first.",
    "اضبط العروض الخاطفة المتعارضة أولًا.",
  ],
} as const;
export function launchError(locale: string, error: string) {
  const row = launchErrors[error as keyof typeof launchErrors];
  const idx = locale === "zh-TW" ? 1 : locale === "en" ? 2 : locale === "ar" ? 3 : 0;
  return row ? row[idx] : launchT(locale)("error");
}
