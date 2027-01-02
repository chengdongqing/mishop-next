import { parseLocale } from "../locales";

type Phrase = readonly [string, string, string, string];
// Domain exceptions are deliberately stable, safe server messages. Translate
// them only at the UI boundary, without exposing arbitrary server exceptions.
const known: Readonly<Record<string, Phrase>> = {
  "商品没有规格，请先设置商品规格": [
    "商品没有规格，请先设置商品规格",
    "商品沒有規格，請先設定商品規格",
    "Add product variants before publishing.",
    "أضف خيارات المنتج قبل النشر.",
  ],
  请先绑定设计和商品规格: [
    "请先绑定设计和商品规格",
    "請先綁定設計和商品規格",
    "Link artworks to product variants before publishing.",
    "اربط التصاميم بخيارات المنتج قبل النشر.",
  ],
  请先设置打印尺寸: [
    "请先设置打印尺寸",
    "請先設定列印尺寸",
    "Set the physical print size before publishing.",
    "اضبط أبعاد الطباعة قبل النشر.",
  ],
  规格和打印区域数据表尚未初始化: [
    "规格和打印区域数据表尚未初始化",
    "規格與列印區域資料表尚未初始化",
    "Variant and print-area tables are not initialized.",
    "جداول الخيارات ومناطق الطباعة غير مهيأة.",
  ],
  "当前设计尚不支持购买验证，请调整设计": [
    "当前设计尚不支持购买验证，请调整设计",
    "目前設計尚不支援購買驗證，請調整設計",
    "This design cannot yet be validated for purchase. Adjust the design.",
    "لا يمكن التحقق من شراء هذا التصميم بعد. عدّل التصميم.",
  ],

  定制设计选择无效: [
    "定制设计选择无效",
    "客製設計選擇無效",
    "Invalid artwork selection.",
    "اختيار التصميم غير صالح.",
  ],
  "定制商品配置无效（最多 50 个不重复设计）": [
    "定制商品配置无效（最多 50 个不重复设计）",
    "客製商品設定無效（最多 50 個不重複設計）",
    "Invalid campaign configuration (up to 50 unique artworks).",
    "تهيئة الحملة غير صالحة (حتى 50 تصميمًا غير مكرر).",
  ],
  当前账号没有编辑商品定制的权限: [
    "当前账号没有编辑商品定制的权限",
    "目前帳號沒有編輯商品客製的權限",
    "You do not have permission to edit campaigns.",
    "ليس لديك إذن بتعديل الحملات.",
  ],
  当前账号没有发布商品定制预览的权限: [
    "当前账号没有发布商品定制预览的权限",
    "目前帳號沒有發佈商品客製預覽的權限",
    "You do not have permission to publish campaign previews.",
    "ليس لديك إذن بنشر معاينات الحملات.",
  ],
  当前账号没有删除商品定制的权限: [
    "当前账号没有删除商品定制的权限",
    "目前帳號沒有刪除商品客製的權限",
    "You do not have permission to delete campaigns.",
    "ليس لديك إذن بحذف الحملات.",
  ],
  商品不存在: ["商品不存在", "商品不存在", "Product not found.", "المنتج غير موجود."],
  商城商品不存在: [
    "商城商品不存在",
    "商城商品不存在",
    "Store product not found.",
    "منتج المتجر غير موجود.",
  ],
  所选设计不存在或已删除: [
    "所选设计不存在或已删除",
    "所選設計不存在或已刪除",
    "A selected artwork is missing or has been deleted.",
    "أحد التصاميم المحددة غير موجود أو حُذف.",
  ],
  定制资源库尚未初始化: [
    "定制资源库尚未初始化",
    "客製資源庫尚未初始化",
    "The customization resource library has not been initialized.",
    "لم تُهيّأ مكتبة موارد التخصيص بعد.",
  ],
  定制数据表尚未初始化: [
    "定制数据表尚未初始化",
    "客製資料表尚未初始化",
    "Customization database tables have not been initialized.",
    "لم تُهيّأ جداول بيانات التخصيص بعد.",
  ],
  "定制数据表尚未初始化，请先部署数据库迁移": [
    "定制数据表尚未初始化，请先部署数据库迁移",
    "客製資料表尚未初始化，請先部署資料庫遷移",
    "Customization database tables have not been initialized. Apply the database migrations first.",
    "لم تُهيّأ جداول التخصيص. طبّق ترحيلات قاعدة البيانات أولاً.",
  ],
  "此配置已有更新，请刷新后重试": [
    "此配置已有更新，请刷新后重试",
    "此設定已有更新，請重新整理後重試",
    "This configuration has changed. Refresh and try again.",
    "تغيرت هذه التهيئة. حدّث الصفحة وحاول مجددًا.",
  ],
  "配置已有更新，请刷新后重试": [
    "配置已有更新，请刷新后重试",
    "設定已有更新，請重新整理後重試",
    "The configuration has changed. Refresh and try again.",
    "تغيرت التهيئة. حدّث الصفحة وحاول مجددًا.",
  ],
  "配置已有更新，请刷新": [
    "配置已有更新，请刷新",
    "設定已有更新，請重新整理",
    "The configuration has changed. Refresh the page.",
    "تغيرت التهيئة. حدّث الصفحة.",
  ],
  定制规格与打印区域配置尚未初始化: [
    "定制规格与打印区域配置尚未初始化",
    "客製規格與列印區域設定尚未初始化",
    "Variant and print-area settings have not been initialized.",
    "لم تُهيّأ إعدادات المتغيرات ومناطق الطباعة بعد.",
  ],
  "规格、设计模板或打印尺寸配置无效，请检查商品与设计关联": [
    "规格、设计模板或打印尺寸配置无效，请检查商品与设计关联",
    "規格、設計範本或列印尺寸設定無效，請檢查商品與設計關聯",
    "Invalid variant, artwork template or print-size settings. Check the product and artwork associations.",
    "إعدادات المتغيرات أو قوالب التصاميم أو أبعاد الطباعة غير صالحة. تحقق من ارتباطات المنتج والتصاميم.",
  ],
  "规格、设计模板或打印尺寸已变化，请更新配置": [
    "规格、设计模板或打印尺寸已变化，请更新配置",
    "規格、設計範本或列印尺寸已變更，請更新設定",
    "Variants, artwork templates or print dimensions have changed. Update the configuration.",
    "تغيرت المتغيرات أو القوالب أو أبعاد الطباعة. حدّث التهيئة.",
  ],
  请重新登录: ["请重新登录", "請重新登入", "Please sign in again.", "يرجى تسجيل الدخول مجددًا."],
  配置版本无效: [
    "配置版本无效",
    "設定版本無效",
    "Invalid configuration revision.",
    "إصدار التهيئة غير صالح.",
  ],
  "商城商品尚未上架，不能发布顾客预览": [
    "商城商品尚未上架，不能发布顾客预览",
    "商城商品尚未上架，無法發佈顧客預覽",
    "The store product is not published. Publish the product before enabling customer previews.",
    "منتج المتجر غير منشور. انشره قبل تفعيل معاينة العميل.",
  ],
  公开预览快照过大: [
    "公开预览快照过大",
    "公開預覽快照過大",
    "The public preview snapshot exceeds the size limit.",
    "لقطة المعاينة العامة تتجاوز حد الحجم.",
  ],
  "请先撤下定制商品发布，再删除配置": [
    "请先撤下定制商品发布，再删除配置",
    "請先撤下客製商品發佈，再刪除設定",
    "Unpublish the campaign before deleting its configuration.",
    "ألغِ نشر الحملة قبل حذف تهيئتها.",
  ],
  "仍有未完成的定制订单，暂不能删除": [
    "仍有未完成的定制订单，暂不能删除",
    "仍有未完成的客製訂單，暫時無法刪除",
    "There are unfinished customized orders. The campaign cannot be deleted yet.",
    "توجد طلبات مخصصة غير مكتملة. لا يمكن حذف الحملة بعد.",
  ],
  "仍有未完成的定制生产任务，暂不能删除": [
    "仍有未完成的定制生产任务，暂不能删除",
    "仍有未完成的客製生產任務，暫時無法刪除",
    "There are unfinished customization production jobs. The campaign cannot be deleted yet.",
    "توجد مهام إنتاج تخصيص غير مكتملة. لا يمكن حذف الحملة بعد.",
  ],
  "保存失败，请重试": [
    "保存失败，请重试",
    "儲存失敗，請重試",
    "Could not save the campaign. Try again.",
    "تعذر حفظ الحملة. حاول مجددًا.",
  ],
  "操作失败，请重试": [
    "操作失败，请重试",
    "操作失敗，請重試",
    "Action failed. Try again.",
    "تعذر إتمام الإجراء. حاول مجددًا.",
  ],
  "删除失败，请重试": [
    "删除失败，请重试",
    "刪除失敗，請重試",
    "Could not delete the campaign. Try again.",
    "تعذر حذف الحملة. حاول مجددًا.",
  ],
  设计含未授权资源或仍为导入占位图: [
    "设计含未授权资源或仍为导入占位图",
    "設計包含未授權資源或仍為匯入預留位置圖片",
    "The artwork contains unauthorized resources or import placeholder images.",
    "يحتوي التصميم على موارد غير مصرّح بها أو صور بديلة ناتجة عن الاستيراد.",
  ],
  "原生预览暂不可用，请核对设计及授权资源": [
    "原生预览暂不可用，请核对设计及授权资源",
    "原生預覽暫時無法使用，請檢查設計及授權資源",
    "Native preview is unavailable. Check the artworks and their authorized resources.",
    "المعاينة الأصلية غير متاحة. تحقق من التصاميم ومواردها المصرّح بها.",
  ],
  "运行时限定可授权的本地图片和字体；来源包含未支持的资源地址": [
    "运行时限定可授权的本地图片和字体；来源包含未支持的资源地址",
    "執行時僅支援授權的本機圖片和字型；來源包含不支援的資源位址",
    "Only authorized local images and fonts are allowed; the source contains an unsupported resource address.",
    "لا يُسمح إلا بالصور والخطوط المحلية المصرّح بها؛ يحتوي المصدر على عنوان مورد غير مدعوم.",
  ],
  本地资源缺失或过大: [
    "本地资源缺失或过大",
    "本機資源遺失或過大",
    "A local resource is missing or exceeds the size limit.",
    "مورد محلي مفقود أو يتجاوز حد الحجم.",
  ],
  本地资源无效: [
    "本地资源无效",
    "本機資源無效",
    "A local resource is invalid.",
    "مورد محلي غير صالح.",
  ],
  本地资源格式或内容无效: [
    "本地资源格式或内容无效",
    "本機資源格式或內容無效",
    "A local resource has an invalid format or contents.",
    "تنسيق مورد محلي أو محتواه غير صالح.",
  ],
  静态资源路径越界: [
    "静态资源路径越界",
    "靜態資源路徑超出範圍",
    "A static resource path is outside the permitted directory.",
    "مسار مورد ثابت خارج المجلد المسموح به.",
  ],
  静态资源不可用: [
    "静态资源不可用",
    "靜態資源無法使用",
    "A static resource is unavailable.",
    "مورد ثابت غير متاح.",
  ],
  静态资源格式无效: [
    "静态资源格式无效",
    "靜態資源格式無效",
    "A static resource has an invalid format.",
    "تنسيق مورد ثابت غير صالح.",
  ],
  图片池引用失效: [
    "图片池引用失效",
    "圖片集參照已失效",
    "An image-pool reference is invalid.",
    "مرجع مجموعة الصور غير صالح.",
  ],
  设计资源数量超限: [
    "设计资源数量超限",
    "設計資源數量超限",
    "The artwork exceeds the resource count limit.",
    "يتجاوز التصميم الحد الأقصى لعدد الموارد.",
  ],
  设计资源总量超限: [
    "设计资源总量超限",
    "設計資源總量超限",
    "Artwork resources exceed the total size limit.",
    "تتجاوز موارد التصميم الحد الإجمالي للحجم.",
  ],
  资源类别数量超限: [
    "资源类别数量超限",
    "資源類別數量超限",
    "The resource category count exceeds the limit.",
    "يتجاوز عدد فئات الموارد الحد الأقصى.",
  ],
  资源类别编号冲突: [
    "资源类别编号冲突",
    "資源類別編號衝突",
    "Resource category IDs conflict.",
    "تتعارض معرّفات فئات الموارد.",
  ],
  资源分组过深或过多: [
    "资源分组过深或过多",
    "資源分組過深或過多",
    "Resource groups are too deeply nested or too numerous.",
    "مجموعات الموارد كثيرة أو متداخلة بعمق زائد.",
  ],
  资源选项数量超限: [
    "资源选项数量超限",
    "資源選項數量超限",
    "There are too many resource options.",
    "عدد خيارات الموارد يتجاوز الحد الأقصى.",
  ],
  资源标识不匹配: [
    "资源标识不匹配",
    "資源識別碼不符",
    "Resource identifiers do not match.",
    "معرّفات الموارد غير متطابقة.",
  ],
  原生设计编号或尺寸无效: [
    "原生设计编号或尺寸无效",
    "原生設計編號或尺寸無效",
    "The artwork ID or dimensions are invalid.",
    "معرّف التصميم أو أبعاده غير صالح.",
  ],
  设计数据过深: [
    "设计数据过深",
    "設計資料過深",
    "The artwork data is nested too deeply.",
    "بيانات التصميم متداخلة بعمق زائد.",
  ],
  设计数据无效: [
    "设计数据无效",
    "設計資料無效",
    "Artwork data is invalid.",
    "بيانات التصميم غير صالحة.",
  ],
  设计尺寸无效: [
    "设计尺寸无效",
    "設計尺寸無效",
    "Artwork dimensions are invalid.",
    "أبعاد التصميم غير صالحة.",
  ],
  设计缺少模板: [
    "设计缺少模板",
    "設計缺少範本",
    "The artwork is missing a template.",
    "يفتقد التصميم قالبًا.",
  ],
  设计图层编号重复: [
    "设计图层编号重复",
    "設計圖層編號重複",
    "Artwork layer IDs are duplicated.",
    "معرّفات طبقات التصميم مكررة.",
  ],
  图层编号重复: [
    "图层编号重复",
    "圖層編號重複",
    "Layer IDs are duplicated.",
    "معرّفات الطبقات مكررة.",
  ],
  模板编号重复: [
    "模板编号重复",
    "範本編號重複",
    "Template IDs are duplicated.",
    "معرّفات القوالب مكررة.",
  ],
  图层分组循环: [
    "图层分组循环",
    "圖層分組循環",
    "A layer group contains a circular reference.",
    "تحتوي مجموعة طبقات على مرجع دائري.",
  ],
  图层分组引用无效: [
    "图层分组引用无效",
    "圖層分組參照無效",
    "A layer group reference is invalid.",
    "مرجع مجموعة الطبقات غير صالح.",
  ],
  图层几何超出有效范围: [
    "图层几何超出有效范围",
    "圖層幾何超出有效範圍",
    "Layer geometry is outside the valid range.",
    "هندسة الطبقة خارج النطاق الصالح.",
  ],
  字体名称无效: ["字体名称无效", "字型名稱無效", "A font name is invalid.", "اسم خط غير صالح."],
  "运行时预览暂不支持此上传方式、地图或外部图片服务": [
    "运行时预览暂不支持此上传方式、地图或外部图片服务",
    "執行時預覽暫不支援此上傳方式、地圖或外部圖片服務",
    "Native preview does not support this upload method, map or external image service.",
    "لا تدعم المعاينة الأصلية طريقة الرفع هذه أو الخرائط أو خدمات الصور الخارجية.",
  ],
  "运行时预览暂不支持该图层类型（上传/地图/音乐/外部服务等）": [
    "运行时预览暂不支持该图层类型（上传/地图/音乐/外部服务等）",
    "執行時預覽暫不支援此圖層類型（上傳/地圖/音樂/外部服務等）",
    "Native preview does not support this layer type (upload, map, music or external service).",
    "لا تدعم المعاينة الأصلية نوع الطبقة هذا (رفع أو خرائط أو موسيقى أو خدمات خارجية).",
  ],
  此预览不支持附加商品或地图服务: [
    "此预览不支持附加商品或地图服务",
    "此預覽不支援附加商品或地圖服務",
    "This preview does not support additional products or map services.",
    "لا تدعم هذه المعاينة المنتجات الإضافية أو خدمات الخرائط.",
  ],
  附加商品尚不支持此预览桥接: [
    "附加商品尚不支持此预览桥接",
    "附加商品尚不支援此預覽",
    "Additional products are not supported in this preview.",
    "المنتجات الإضافية غير مدعومة في هذه المعاينة.",
  ],
  含收费规则的设计尚未接入此预览桥接: [
    "含收费规则的设计尚未接入此预览桥接",
    "含收費規則的設計尚未接入此預覽",
    "Artworks with surcharge rules are not yet supported in this preview.",
    "التصاميم ذات قواعد الرسوم الإضافية غير مدعومة بعد.",
  ],
  不支持外部去背景服务: [
    "不支持外部去背景服务",
    "不支援外部去背服務",
    "External background-removal services are not supported.",
    "خدمات إزالة الخلفية الخارجية غير مدعومة.",
  ],
  打印区域关联设计不完整或未发布: [
    "打印区域关联设计不完整或未发布",
    "列印區域關聯設計不完整或未發佈",
    "The artwork linked to a print area is incomplete or unpublished.",
    "التصميم المرتبط بمنطقة الطباعة غير مكتمل أو غير منشور.",
  ],
  打印区域规格关联失效: [
    "打印区域规格关联失效",
    "列印區域規格關聯失效",
    "A print-area variant association is invalid.",
    "ربط أحد متغيرات منطقة الطباعة غير صالح.",
  ],
  缺少已发布设计: [
    "缺少已发布设计",
    "缺少已發佈設計",
    "No published artwork is available.",
    "لا يوجد تصميم منشور متاح.",
  ],
  缺少本地样机: [
    "缺少本地样机",
    "缺少本機樣機",
    "A local mockup is missing.",
    "نموذج عرض محلي مفقود.",
  ],
  请选择有效设计: [
    "请选择有效设计",
    "請選擇有效設計",
    "Select valid artworks.",
    "حدد تصاميم صالحة.",
  ],
  "不支持的 POD 文档版本": [
    "不支持的 POD 文档版本",
    "不支援的 POD 文件版本",
    "Unsupported POD document version.",
    "إصدار مستند POD غير مدعوم.",
  ],
  "POD 运行时数据结构过深或过大": [
    "POD 运行时数据结构过深或过大",
    "POD 執行時資料結構過深或過大",
    "POD runtime data is too large or deeply nested.",
    "بيانات تشغيل POD كبيرة أو متداخلة بعمق زائد.",
  ],
  运行时配置含不允许的字段: [
    "运行时配置含不允许的字段",
    "執行時設定包含不允許的欄位",
    "Runtime configuration contains a disallowed field.",
    "تهيئة التشغيل تحتوي على حقل غير مسموح به.",
  ],
  "运行时配置不是 JSON 数据": [
    "运行时配置不是 JSON 数据",
    "執行時設定不是 JSON 資料",
    "Runtime configuration is not valid JSON.",
    "تهيئة التشغيل ليست JSON صالحًا.",
  ],
  运行时配置超过大小限制: [
    "运行时配置超过大小限制",
    "執行時設定超過大小限制",
    "Runtime configuration exceeds the size limit.",
    "تتجاوز تهيئة التشغيل حد الحجم.",
  ],
  运行时资源数量超限: [
    "运行时资源数量超限",
    "執行時資源數量超限",
    "Runtime resource count exceeds the limit.",
    "يتجاوز عدد موارد التشغيل الحد الأقصى.",
  ],
  运行时样式包含不允许的外部引用: [
    "运行时样式包含不允许的外部引用",
    "執行時樣式包含不允許的外部參照",
    "Runtime styles contain a disallowed external reference.",
    "أنماط التشغيل تحتوي على مرجع خارجي غير مسموح به.",
  ],
  "只允许已发布 POD 活动，不能导出草稿": [
    "只允许已发布 POD 活动，不能导出草稿",
    "僅允許已發佈 POD 活動，不可匯出草稿",
    "Only published POD campaigns can be exported; drafts cannot.",
    "لا يمكن تصدير إلا حملات POD المنشورة، وليس المسودات.",
  ],
  "活动与 POD 商品编号不匹配": [
    "活动与 POD 商品编号不匹配",
    "活動與 POD 商品編號不符",
    "Campaign and POD product IDs do not match.",
    "معرّفات الحملة ومنتج POD غير متطابقة.",
  ],
  "POD 商品不可用": [
    "POD 商品不可用",
    "POD 商品無法使用",
    "The POD product is unavailable.",
    "منتج POD غير متاح.",
  ],
  商品图库无效: [
    "商品图库无效",
    "商品圖庫無效",
    "The product gallery is invalid.",
    "معرض صور المنتج غير صالح.",
  ],
  "invalid public design fields": [
    "公开设计字段无效",
    "公開設計欄位無效",
    "Public artwork fields are invalid.",
    "حقول التصميم العامة غير صالحة.",
  ],
};
const prefix: Readonly<Record<string, Phrase>> = {
  "无法发布完整原生预览：": [
    "无法发布完整原生预览：",
    "無法發佈完整原生預覽：",
    "Cannot publish the complete native preview: ",
    "تعذر نشر المعاينة الأصلية الكاملة: ",
  ],
  "原生预览暂不可发布：": [
    "原生预览暂不可发布：",
    "原生預覽暫時無法發佈：",
    "Native preview cannot be published: ",
    "لا يمكن نشر المعاينة الأصلية: ",
  ],
};
const labels: Readonly<Record<string, Phrase>> = {
  活动: ["活动", "活動", "Campaign", "الحملة"],
  活动商品: ["活动商品", "活動商品", "Campaign products", "منتجات الحملة"],
  商品: ["商品", "商品", "Product", "المنتج"],
  商品规格组: ["商品规格组", "商品規格組", "Product variant groups", "مجموعات متغيرات المنتج"],
  商品规格: ["商品规格", "商品規格", "Product variants", "متغيرات المنتج"],
  本地样机: ["本地样机", "本機樣機", "Local mockups", "نماذج العرض المحلية"],
  附加商品: ["附加商品", "附加商品", "Additional products", "المنتجات الإضافية"],
  打印区域: ["打印区域", "列印區域", "Print area", "منطقة الطباعة"],
  规格: ["规格", "規格", "Variant", "المتغير"],
  设计: ["设计", "設計", "Artwork", "التصميم"],
  打印规格: ["打印规格", "列印規格", "Print variant", "متغير الطباعة"],
  设计模板: ["设计模板", "設計範本", "Artwork templates", "قوالب التصميم"],
  模板: ["模板", "範本", "Template", "القالب"],
  设计图层: ["设计图层", "設計圖層", "Artwork layers", "طبقات التصميم"],
  图层: ["图层", "圖層", "Layer", "الطبقة"],
  资源: ["资源", "資源", "Resource", "المورد"],
};
const invalidId: Phrase = [" 编号无效", " 編號無效", " ID is invalid.", " معرّفه غير صالح."];
const invalidLimit: Phrase = [
  " 无效或超限",
  " 無效或超限",
  " are invalid or exceed the limit.",
  " غير صالحة أو تتجاوز الحد.",
];
export function localizeBindingError(locale: string, error: string) {
  const index = { "zh-CN": 0, "zh-TW": 1, en: 2, ar: 3 }[parseLocale(locale)];
  const phrase = (values: Phrase) => values[index];
  const get = (raw: string, allowPrefix = true): string => {
    if (Object.hasOwn(known, raw)) return phrase(known[raw]);
    if (allowPrefix) {
      for (const [start, translated] of Object.entries(prefix))
        if (raw.startsWith(start)) return phrase(translated) + get(raw.slice(start.length), false);
    }
    // Asset diagnostics may carry only a bounded, allowlisted list of numeric
    // context IDs; preserve them without exposing untrusted titles or URLs.
    const context =
      /^(.*)（((?:(?:设计|模板|图层|资源|规格) [1-9]\d{0,15})(?:，(?:设计|模板|图层|资源|规格) [1-9]\d{0,15}){0,3})）$/.exec(
        raw,
      );
    if (context && Object.hasOwn(known, context[1])) {
      const details = context[2].split("，").map((item) => {
        const [label, id] = item.split(" ");
        return `${phrase(labels[label])} ${id}`;
      });
      return (
        phrase(known[context[1]]) +
        (index <= 1 ? `（${details.join("，")}）` : ` (${details.join(index === 3 ? "، " : ", ")})`)
      );
    }
    const structural = /^(\S+) (编号无效|无效或超限)$/.exec(raw);
    if (structural && Object.hasOwn(labels, structural[1]))
      return (
        phrase(labels[structural[1]]) +
        phrase(structural[2] === "编号无效" ? invalidId : invalidLimit)
      );
    return phrase(
      known[allowPrefix ? "操作失败，请重试" : "原生预览暂不可用，请核对设计及授权资源"],
    );
  };
  return get(error);
}
