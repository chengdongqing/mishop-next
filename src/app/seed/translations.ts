import type { LocalizedContentTranslations } from "@/i18n/localized-content";
import type { ProductAttributeTranslations } from "@/types/product";

/** Authored translations for the checked-in initialization fixtures only. */
const text: Record<string, Record<string, readonly [string, string, string]>> = {
  "product_categories.name": {
    手机: ["手機", "Phones", "الهواتف"],
    电脑: ["電腦", "Computers", "الحواسيب"],
    笔记本电脑: ["筆記型電腦", "Laptops", "الحواسيب المحمولة"],
    平板电脑: ["平板電腦", "Tablets", "الأجهزة اللوحية"],
    家电: ["家電", "Home appliances", "الأجهزة المنزلية"],
    电视: ["電視", "TVs", "أجهزة التلفاز"],
    空调: ["空調", "Air conditioners", "مكيفات الهواء"],
    冰箱: ["冰箱", "Refrigerators", "الثلاجات"],
    洗衣机: ["洗衣機", "Washing machines", "الغسالات"],
    风扇: ["風扇", "Fans", "المراوح"],
    烤箱: ["烤箱", "Ovens", "الأفران"],
    出行: ["出行", "Mobility", "التنقل"],
    平衡车: ["平衡車", "Self-balancing scooters", "سكوترات ذاتية التوازن"],
    对讲机: ["對講機", "Walkie-talkies", "أجهزة اتصال لاسلكية"],
    健康: ["健康", "Health", "الصحة"],
    洗手机: ["洗手機", "Automatic soap dispensers", "موزعات الصابون التلقائية"],
    吹风机: ["吹風機", "Hair dryers", "مجففات الشعر"],
    牙刷: ["牙刷", "Toothbrushes", "فرش الأسنان"],
    剃须刀: ["刮鬍刀", "Shavers", "آلات الحلاقة"],
    理发器: ["理髮器", "Hair clippers", "ماكينات قص الشعر"],
    毛巾: ["毛巾", "Towels", "المناشف"],
    跑步机: ["跑步機", "Treadmills", "أجهزة المشي"],
    儿童: ["兒童", "Kids", "الأطفال"],
    益智积木: ["益智積木", "Educational building blocks", "مكعبات بناء تعليمية"],
    儿童手表: ["兒童手錶", "Kids' watches", "ساعات الأطفال"],
    儿童滑板车: ["兒童滑板車", "Kids' scooters", "سكوترات الأطفال"],
    婴儿推车: ["嬰兒推車", "Strollers", "عربات الأطفال"],
    服饰: ["服飾", "Clothing", "الملابس"],
    T恤: ["T 恤", "T-shirts", "قمصان تي شيرت"],
    箱包: ["箱包", "Bags & luggage", "الحقائب والأمتعة"],
    旅行箱: ["行李箱", "Suitcases", "حقائب السفر"],
    书包: ["書包", "Backpacks", "حقائب الظهر"],
    胸包: ["胸包", "Chest bags", "حقائب الصدر"],
    单肩包: ["單肩包", "Shoulder bags", "حقائب الكتف"],
    路由器: ["路由器", "Routers", "أجهزة التوجيه"],
    智能: ["智慧", "Smart devices", "الأجهزة الذكية"],
    摄像机: ["攝影機", "Cameras", "الكاميرات"],
    门铃: ["門鈴", "Doorbells", "أجراس الأبواب"],
    门锁: ["門鎖", "Door locks", "أقفال الأبواب"],
    电源: ["電源", "Power", "الطاقة"],
    移动电源: ["行動電源", "Power banks", "شواحن متنقلة"],
    电池: ["電池", "Batteries", "البطاريات"],
    配件: ["配件", "Accessories", "الملحقات"],
    手机壳: ["手機殼", "Phone cases", "أغطية الهواتف"],
    充电器: ["充電器", "Chargers", "الشواحن"],
    手机贴膜: ["手機保護貼", "Screen protectors", "واقيات الشاشة"],
    数据线: ["傳輸線", "Data cables", "كابلات البيانات"],
    显示器: ["顯示器", "Monitors", "الشاشات"],
    穿戴: ["穿戴", "Wearables", "الأجهزة القابلة للارتداء"],
    眼镜: ["眼鏡", "Glasses", "النظارات"],
    手环: ["手環", "Fitness bands", "أساور اللياقة"],
    手表: ["手錶", "Watches", "الساعات"],
    文具: ["文具", "Stationery", "القرطاسية"],
    笔: ["筆", "Pens", "الأقلام"],
    办公: ["辦公", "Office", "المكتب"],
    打印机: ["印表機", "Printers", "الطابعات"],
    音乐: ["音樂", "Audio", "الصوت"],
    耳机: ["耳機", "Headphones", "سماعات الرأس"],
    音箱: ["音箱", "Speakers", "مكبرات الصوت"],
  },
  "product_labels.name": {
    小米手机: ["小米手機", "Xiaomi phones", "هواتف Xiaomi"],
    Redmi手机: ["Redmi 手機", "Redmi phones", "هواتف Redmi"],
    "Xiaomi 数字旗舰": [
      "Xiaomi 數字旗艦",
      "Xiaomi numbered flagship series",
      "سلسلة Xiaomi الرئيسية المرقّمة",
    ],
    "Xiaomi MIX系列": ["Xiaomi MIX 系列", "Xiaomi MIX series", "سلسلة Xiaomi MIX"],
    "Xiaomi Civi系列": ["Xiaomi Civi 系列", "Xiaomi Civi series", "سلسلة Xiaomi Civi"],
    "Redmi K系列": ["Redmi K 系列", "Redmi K series", "سلسلة Redmi K"],
    "Redmi Turbo系列": ["Redmi Turbo 系列", "Redmi Turbo series", "سلسلة Redmi Turbo"],
    "Redmi Note系列": ["Redmi Note 系列", "Redmi Note series", "سلسلة Redmi Note"],
    "Redmi 数字系列": ["Redmi 數字系列", "Redmi numbered series", "سلسلة Redmi المرقّمة"],
    "Redmi 平板": ["Redmi 平板", "Redmi tablets", "أجهزة Redmi اللوحية"],
    "Xiaomi 平板": ["Xiaomi 平板", "Xiaomi tablets", "أجهزة Xiaomi اللوحية"],
    办公娱乐显示器: [
      "辦公娛樂顯示器",
      "Monitors for work and entertainment",
      "شاشات للعمل والترفيه",
    ],
    游戏电竞显示器: ["遊戲電競顯示器", "Gaming monitors", "شاشات الألعاب"],
    入耳式耳机: ["入耳式耳機", "In-ear earbuds", "سماعات داخل الأذن"],
    头戴式耳机: ["頭戴式耳機", "Over-ear headphones", "سماعات رأس"],
    开放式耳机: ["開放式耳機", "Open-ear headphones", "سماعات الأذن المفتوحة"],
    骨传导耳机: ["骨傳導耳機", "Bone-conduction headphones", "سماعات التوصيل العظمي"],
    有线耳机: ["有線耳機", "Wired headphones", "سماعات سلكية"],
    蓝牙耳机: ["藍牙耳機", "Bluetooth headphones", "سماعات بلوتوث"],
    壁挂空调: ["壁掛空調", "Wall-mounted air conditioners", "مكيفات هواء جدارية"],
    立式空调: ["立式空調", "Floor-standing air conditioners", "مكيفات هواء أرضية"],
    中央空调: ["中央空調", "Central air conditioning", "تكييف الهواء المركزي"],
    滚筒洗衣机: ["滾筒洗衣機", "Front-load washing machines", "غسالات تحميل أمامي"],
    波轮洗衣机: ["波輪洗衣機", "Top-load washing machines", "غسالات تحميل علوي"],
    落地风扇: ["落地風扇", "Pedestal fans", "مراوح أرضية"],
    台式风扇: ["桌上型風扇", "Desk fans", "مراوح مكتبية"],
    风扇灯: ["風扇燈", "Ceiling fan lights", "مراوح سقف مزودة بإضاءة"],
  },
  "layout_header_navs.name": {
    Xiaomi手机: ["Xiaomi 手機", "Xiaomi phones", "هواتف Xiaomi"],
    REDMI手机: ["REDMI 手機", "REDMI phones", "هواتف REDMI"],
    电视: ["電視", "TVs", "أجهزة التلفاز"],
    笔记本: ["筆記型電腦", "Laptops", "الحواسيب المحمولة"],
    平板: ["平板", "Tablets", "الأجهزة اللوحية"],
    家电: ["家電", "Home appliances", "الأجهزة المنزلية"],
    路由器: ["路由器", "Routers", "أجهزة التوجيه"],
    服务中心: ["服務中心", "Service center", "مركز الخدمة"],
    社区: ["社群", "Community", "المجتمع"],
  },
  "layout_hero_categories.name": {
    手机: ["手機", "Phones", "الهواتف"],
    电视: ["電視", "TVs", "أجهزة التلفاز"],
    家电: ["家電", "Home appliances", "الأجهزة المنزلية"],
    "笔记本 平板 显示器": [
      "筆記型電腦 平板 顯示器",
      "Laptops · Tablets · Monitors",
      "حواسيب محمولة · أجهزة لوحية · شاشات",
    ],
    "出行 穿戴": ["出行 穿戴", "Mobility · Wearables", "التنقل · الأجهزة القابلة للارتداء"],
    "耳机 音箱": ["耳機 音箱", "Headphones · Speakers", "سماعات الرأس · مكبرات الصوت"],
    "健康 儿童": ["健康 兒童", "Health · Kids", "الصحة · الأطفال"],
    "生活 箱包": ["生活 箱包", "Lifestyle · Bags", "نمط الحياة · الحقائب"],
    "智能 路由器": ["智慧 路由器", "Smart devices · Routers", "الأجهزة الذكية · أجهزة التوجيه"],
    "电源 配件": ["電源 配件", "Power · Accessories", "الطاقة · الملحقات"],
  },
  "layout_bricks.name": {
    手机: ["手機", "Phones", "الهواتف"],
    智能穿戴: ["智慧穿戴", "Smart wearables", "الأجهزة الذكية القابلة للارتداء"],
    "笔记本 | 平板": ["筆記型電腦 | 平板", "Laptops | Tablets", "حواسيب محمولة | أجهزة لوحية"],
    家电: ["家電", "Home appliances", "الأجهزة المنزلية"],
    生活电器: ["生活電器", "Everyday appliances", "الأجهزة المنزلية اليومية"],
    厨房电器: ["廚房電器", "Kitchen appliances", "أجهزة المطبخ"],
    智能家居: ["智慧居家", "Smart home", "المنزل الذكي"],
  },
  "layout_brick_tabs.name": {
    热门: ["熱門", "Popular", "الأكثر رواجًا"],
    耳机: ["耳機", "Headphones", "سماعات الرأس"],
    穿戴: ["穿戴", "Wearables", "الأجهزة القابلة للارتداء"],
    电视影音: ["電視影音", "TV & audio", "التلفاز والصوت"],
    空调: ["空調", "Air conditioners", "مكيفات الهواء"],
  },
  "videos.title": {
    "2021年春季新品发布会第一场": [
      "2021 年春季新品發表會第一場",
      "Spring 2021 new product launch, part one",
      "الجزء الأول من إطلاق المنتجات الجديدة لربيع 2021",
    ],
    "Redmi 10X系列发布会": [
      "Redmi 10X 系列發表會",
      "Redmi 10X series launch",
      "إطلاق سلسلة Redmi 10X",
    ],
    "小米MIX Alpha 开箱视频": [
      "小米 MIX Alpha 開箱影片",
      "Xiaomi MIX Alpha unboxing",
      "فيديو فتح علبة Xiaomi MIX Alpha",
    ],
    "小米10 8K手机拍大片": [
      "小米 10 8K 手機拍大片",
      "Shoot cinematic footage in 8K with Xiaomi 10",
      "تصوير لقطات سينمائية بدقة 8K بهاتف Xiaomi 10",
    ],
    小米10发布会: ["小米 10 發表會", "Xiaomi 10 launch", "إطلاق Xiaomi 10"],
    "小米10 青春版 发布会": [
      "小米 10 青春版發表會",
      "Xiaomi 10 Youth Edition launch",
      "إطلاق Xiaomi 10 Youth Edition",
    ],
    小米5G新品手机发布会: [
      "小米 5G 新品手機發表會",
      "Xiaomi new 5G smartphone launch",
      "إطلاق هواتف Xiaomi الجديدة بتقنية 5G",
    ],
    "Redmi Note 8 系列发布会": [
      "Redmi Note 8 系列發表會",
      "Redmi Note 8 series launch",
      "إطلاق سلسلة Redmi Note 8",
    ],
    "小米电视5 创新背后的故事": [
      "小米電視 5 創新背後的故事",
      "Xiaomi TV 5: The story behind the innovation",
      "Xiaomi TV 5: قصة الابتكار",
    ],
    小米CC9: ["小米 CC9", "Xiaomi CC9", "Xiaomi CC9"],
    "Redmi Note 7系列": ["Redmi Note 7 系列", "Redmi Note 7 series", "سلسلة Redmi Note 7"],
    "黑鲨游戏手机2 Pro": [
      "黑鯊遊戲手機 2 Pro",
      "Black Shark 2 Pro gaming phone",
      "هاتف الألعاب Black Shark 2 Pro",
    ],
    小米手环4: ["小米手環 4", "Xiaomi Smart Band 4", "سوار Xiaomi Smart Band 4"],
    "王源 & 小米9 全新广告大片": [
      "王源 & 小米 9 全新廣告大片",
      "Roy Wang & Xiaomi 9 — new commercial",
      "الإعلان الجديد لـ Roy Wang و Xiaomi 9",
    ],
    雷军对话王源: [
      "雷軍對話王源",
      "Lei Jun in conversation with Roy Wang",
      "حوار Lei Jun مع Roy Wang",
    ],
    "小米MIX 3 磁动力滑盖全面屏": [
      "小米 MIX 3 磁動力滑蓋全螢幕",
      "Xiaomi MIX 3 magnetic slider full-screen display",
      "Xiaomi MIX 3 بشاشة كاملة وآلية انزلاق مغناطيسية",
    ],
  },
  "videos.description": {
    "Redmi 10X系列发布会": [
      "Redmi 10X 系列發表會",
      "Redmi 10X series launch",
      "إطلاق سلسلة Redmi 10X",
    ],
    深蓝星球: ["深藍星球", "Deep blue planet", "الكوكب الأزرق الداكن"],
    镜花水月: [
      "鏡花水月",
      "Flowers in the mirror, moon on the water",
      "زهور في المرآة وقمر على الماء",
    ],
    "指尖主宰 发布会": [
      "指尖主宰 發表會",
      "Master the game at your fingertips — launch event",
      "السيطرة على اللعبة بأطراف أصابعك — حفل الإطلاق",
    ],
    改变从今开始: ["改變從今開始", "Change starts today", "التغيير يبدأ اليوم"],
    "好看又能打！我反正被帅到了，Will You？": [
      "好看又能打！我反正被帥到了，Will You？",
      "Great looks, great performance! I'm impressed. Will you be?",
      "مظهر رائع وأداء قوي! لقد أُعجبت به، فهل ستُعجب به أيضًا؟",
    ],
    "聊了3小时，这9个秘密决定公开": [
      "聊了 3 小時，這 9 個祕密決定公開",
      "After a three-hour conversation, we decided to reveal these nine secrets",
      "بعد حوار دام ثلاث ساعات، قررنا كشف هذه الأسرار التسعة",
    ],
    "全新滑盖交互体验，不一样的新感觉": [
      "全新滑蓋互動體驗，不一樣的新感覺",
      "A new slider interaction, a fresh feel",
      "تجربة تفاعل جديدة بآلية الانزلاق وإحساس مختلف",
    ],
  },
  "layout_quick_links.title": {
    保障服务: ["保障服務", "Protection services", "خدمات الحماية"],
    企业团购: ["企業團購", "Corporate bulk purchases", "المشتريات الجماعية للشركات"],
    F码通道: ["F 碼通道", "F-code access", "بوابة رمز F"],
    米粉卡: ["米粉卡", "Mi Fan SIM card", "بطاقة SIM لمحبي Mi"],
    以旧换新: ["以舊換新", "Trade-in", "استبدال الجهاز القديم بالجديد"],
    话费充值: ["話費儲值", "Mobile top-up", "شحن رصيد الهاتف"],
  },
  "products.name": {
    "Xiaomi 15 Ultra": ["Xiaomi 15 Ultra", "Xiaomi 15 Ultra", "Xiaomi 15 Ultra"],
    "REDMI Turbo 4": ["REDMI Turbo 4", "REDMI Turbo 4", "REDMI Turbo 4"],
    "Redmi 14C": ["Redmi 14C", "Redmi 14C", "Redmi 14C"],
    "REDMI K80 Pro": ["REDMI K80 Pro", "REDMI K80 Pro", "REDMI K80 Pro"],
    "REDMI K80": ["REDMI K80", "REDMI K80", "REDMI K80"],
    "Xiaomi 15": ["Xiaomi 15", "Xiaomi 15", "Xiaomi 15"],
    "Xiaomi 15 Pro": ["Xiaomi 15 Pro", "Xiaomi 15 Pro", "Xiaomi 15 Pro"],
    "Xiaomi 15 定制版": [
      "Xiaomi 15 客製版",
      "Xiaomi 15 Customized Edition",
      "Xiaomi 15 إصدار مخصص",
    ],
    "Xiaomi Buds 5 Pro": ["Xiaomi Buds 5 Pro", "Xiaomi Buds 5 Pro", "Xiaomi Buds 5 Pro"],
    "REDMI Buds 6 Pro": ["REDMI Buds 6 Pro", "REDMI Buds 6 Pro", "REDMI Buds 6 Pro"],
    "Redmi Buds 6 青春版": [
      "Redmi Buds 6 青春版",
      "Redmi Buds 6 Youth Edition",
      "Redmi Buds 6 إصدار الشباب",
    ],
    "Redmi Buds 6": ["Redmi Buds 6", "Redmi Buds 6", "Redmi Buds 6"],
    "Xiaomi Buds 5": ["Xiaomi Buds 5", "Xiaomi Buds 5", "Xiaomi Buds 5"],
    "Redmi Buds 6S": ["Redmi Buds 6S", "Redmi Buds 6S", "Redmi Buds 6S"],
    "Redmi Buds 6 活力版": [
      "Redmi Buds 6 活力版",
      "Redmi Buds 6 Vitality Edition",
      "Redmi Buds 6 إصدار الحيوية",
    ],
    "Xiaomi 开放式耳机": [
      "Xiaomi 開放式耳機",
      "Xiaomi Open-Ear Headphones",
      "سماعات Xiaomi مفتوحة الأذن",
    ],
    "REDMI Watch 5": ["REDMI Watch 5", "REDMI Watch 5", "REDMI Watch 5"],
    "Xiaomi Watch S4": ["Xiaomi Watch S4", "Xiaomi Watch S4", "Xiaomi Watch S4"],
    "小米手环9 Pro": ["小米手環9 Pro", "Xiaomi Smart Band 9 Pro", "سوار Xiaomi Smart Band 9 Pro"],
    "Redmi 手环 3": ["Redmi 手環 3", "Redmi Smart Band 3", "سوار Redmi Smart Band 3"],
    小米手环9: ["小米手環9", "Xiaomi Smart Band 9", "سوار Xiaomi Smart Band 9"],
    "小米手环9 NFC": ["小米手環9 NFC", "Xiaomi Smart Band 9 NFC", "سوار Xiaomi Smart Band 9 NFC"],
    "Xiaomi Watch S4 Sport": [
      "Xiaomi Watch S4 Sport",
      "Xiaomi Watch S4 Sport",
      "Xiaomi Watch S4 Sport",
    ],
    "小米手环8 Pro 原神定制版": [
      "小米手環8 Pro 原神客製版",
      "Xiaomi Smart Band 8 Pro Genshin Impact Edition",
      "سوار Xiaomi Smart Band 8 Pro إصدار Genshin Impact",
    ],
    "Xiaomi MIX Fold 4": ["Xiaomi MIX Fold 4", "Xiaomi MIX Fold 4", "Xiaomi MIX Fold 4"],
    "Xiaomi MIX Flip": ["Xiaomi MIX Flip", "Xiaomi MIX Flip", "Xiaomi MIX Flip"],
    "Redmi Note 14 Pro+": ["Redmi Note 14 Pro+", "Redmi Note 14 Pro+", "Redmi Note 14 Pro+"],
    "Redmi Note 14 Pro": ["Redmi Note 14 Pro", "Redmi Note 14 Pro", "Redmi Note 14 Pro"],
    "小米电视S Pro Mini LED": [
      "小米電視S Pro Mini LED",
      "Xiaomi TV S Pro Mini LED",
      "تلفزيون Xiaomi TV S Pro Mini LED",
    ],
    "小米电视S Mini LED": [
      "小米電視S Mini LED",
      "Xiaomi TV S Mini LED",
      "تلفزيون Xiaomi TV S Mini LED",
    ],
    "REDMI智能电视 MAX": ["REDMI智慧電視 MAX", "REDMI Smart TV MAX", "تلفزيون REDMI الذكي MAX"],
    "REDMI智能电视 X 2025": [
      "REDMI智慧電視 X 2025",
      "REDMI Smart TV X 2025",
      "تلفزيون REDMI الذكي X 2025",
    ],
    "REDMI智能电视 A Pro": [
      "REDMI智慧電視 A Pro",
      "REDMI Smart TV A Pro",
      "تلفزيون REDMI الذكي A Pro",
    ],
    "REDMI智能电视 A 2025": [
      "REDMI智慧電視 A 2025",
      "REDMI Smart TV A 2025",
      "تلفزيون REDMI الذكي A 2025",
    ],
    "REDMI Book Pro 16 2025": [
      "REDMI Book Pro 16 2025",
      "REDMI Book Pro 16 2025",
      "REDMI Book Pro 16 2025",
    ],
    "REDMI Book Pro 14 2025": [
      "REDMI Book Pro 14 2025",
      "REDMI Book Pro 14 2025",
      "REDMI Book Pro 14 2025",
    ],
    "REDMI Book 16 2025": ["REDMI Book 16 2025", "REDMI Book 16 2025", "REDMI Book 16 2025"],
    "REDMI Book 14 2025": ["REDMI Book 14 2025", "REDMI Book 14 2025", "REDMI Book 14 2025"],
    "Redmi Book Pro 14 2024": [
      "Redmi Book Pro 14 2024",
      "Redmi Book Pro 14 2024",
      "Redmi Book Pro 14 2024",
    ],
    "Redmi Book Pro 16 2024": [
      "Redmi Book Pro 16 2024",
      "Redmi Book Pro 16 2024",
      "Redmi Book Pro 16 2024",
    ],
    "Xiaomi Pad 7 Pro": ["Xiaomi Pad 7 Pro", "Xiaomi Pad 7 Pro", "Xiaomi Pad 7 Pro"],
    "Xiaomi Pad 7": ["Xiaomi Pad 7", "Xiaomi Pad 7", "Xiaomi Pad 7"],
    "Redmi Pad Pro": ["Redmi Pad Pro", "Redmi Pad Pro", "Redmi Pad Pro"],
    "Xiaomi Pad 6S Pro 12.4": [
      "Xiaomi Pad 6S Pro 12.4",
      "Xiaomi Pad 6S Pro 12.4",
      "Xiaomi Pad 6S Pro 12.4",
    ],
    "Redmi Pad SE": ["Redmi Pad SE", "Redmi Pad SE", "Redmi Pad SE"],
    "Xiaomi Pad 6 Max 14": ["Xiaomi Pad 6 Max 14", "Xiaomi Pad 6 Max 14", "Xiaomi Pad 6 Max 14"],
    米家冰箱对开门610L墨羽岩: [
      "米家冰箱對開門610L墨羽岩",
      "Mijia Side-by-Side Refrigerator 610L, Ink Feather Rock",
      "ثلاجة Mijia بأبواب متقابلة 610L، لون الصخر الداكن",
    ],
    "米家冰箱 对开门536L 墨羽岩": [
      "米家冰箱 對開門536L 墨羽岩",
      "Mijia Side-by-Side Refrigerator 536L, Ink Feather Rock",
      "ثلاجة Mijia بأبواب متقابلة 536L، لون الصخر الداكن",
    ],
    "巨省电Pro 立式3匹 超一级能效 米家空调": [
      "巨省電Pro 立式3匹 超一級能效 米家空調",
      "Mijia Energy-Saving Pro Floor-Standing AC, 3 HP, Above Grade 1 Efficiency",
      "مكيف Mijia Energy-Saving Pro قائم، 3 HP، كفاءة أعلى من المستوى الأول",
    ],
    "小米空调 1.5匹新1级能效": [
      "小米空調 1.5匹新1級能效",
      "Xiaomi AC, 1.5 HP, New Grade 1 Efficiency",
      "مكيف Xiaomi، 1.5 HP، كفاءة المستوى الأول الجديدة",
    ],
    "米家洗烘一体机 12kg": [
      "米家洗烘一體機 12kg",
      "Mijia Washer-Dryer 12kg",
      "غسالة ومجفف Mijia 12kg",
    ],
    "米家冰柜 203L": ["米家冷凍櫃 203L", "Mijia Chest Freezer 203L", "مجمد أفقي Mijia 203L"],
    Xiaomi路由器AX3000T: ["Xiaomi路由器AX3000T", "Xiaomi Router AX3000T", "موجه Xiaomi AX3000T"],
    "Xiaomi全屋路由 BE3600Pro 套装": [
      "Xiaomi全屋路由 BE3600Pro 套裝",
      "Xiaomi Whole-Home Router BE3600Pro Kit",
      "طقم موجه Xiaomi BE3600Pro للمنزل بالكامل",
    ],
    "Xiaomi路由器 BE3600": ["Xiaomi路由器 BE3600", "Xiaomi Router BE3600", "موجه Xiaomi BE3600"],
    "Xiaomi路由器 BE6500 Pro": [
      "Xiaomi路由器 BE6500 Pro",
      "Xiaomi Router BE6500 Pro",
      "موجه Xiaomi BE6500 Pro",
    ],
    "Xiaomi路由器 BE5000": ["Xiaomi路由器 BE5000", "Xiaomi Router BE5000", "موجه Xiaomi BE5000"],
    "米家迷你波轮洗衣机Pro 3kg": [
      "米家迷你波輪洗衣機Pro 3kg",
      "Mijia Mini Pulsator Washing Machine Pro 3kg",
      "غسالة Mijia Mini Pro صغيرة بمروحة غسيل 3kg",
    ],
    "米家双门冰箱 185L": [
      "米家雙門冰箱 185L",
      "Mijia Double-Door Refrigerator 185L",
      "ثلاجة Mijia ببابين 185L",
    ],
    米家电烤箱: ["米家電烤箱", "Mijia Electric Oven", "فرن كهربائي Mijia"],
    小米巨能写多彩中性笔: [
      "小米巨能寫多彩中性筆",
      "Xiaomi Long-Lasting Multicolor Gel Pens",
      "أقلام حبر هلامي Xiaomi متعددة الألوان وطويلة الاستخدام",
    ],
    "日常元素软乎毛巾/浴巾": [
      "日常元素軟乎毛巾/浴巾",
      "Everyday Elements Soft Towels / Bath Towels",
      "مناشف ناعمة / مناشف حمام Everyday Elements",
    ],
  },
  "products.description": {
    "徕卡1英寸主摄 | 徕卡2亿超级长焦 | 徕卡超纯光学系统 | 骁龙8至尊版移动平台 | 6000mAh 小米金沙江电池 | 小米澎湃OS 2":
      [
        "徠卡1英吋主相機 | 徠卡2億超級長焦 | 徠卡超純光學系統 | 驍龍8至尊版行動平台 | 6000mAh 小米金沙江電池 | 小米澎湃OS 2",
        "Leica 1-inch main camera | Leica 200MP super telephoto | Leica ultra-pure optics | Snapdragon 8 Elite mobile platform | 6000mAh Xiaomi Jinshajiang battery | Xiaomi HyperOS 2",
        "كاميرا Leica رئيسية بحجم 1 بوصة | عدسة Leica مقربة فائقة بدقة 200MP | نظام بصريات Leica فائق النقاء | منصة Snapdragon 8 Elite المحمولة | بطارية Xiaomi Jinshajiang بسعة 6000mAh | نظام Xiaomi HyperOS 2",
      ],
    "REDMI Turbo 4 好看又能打": [
      "REDMI Turbo 4 好看又能打",
      "REDMI Turbo 4: stylish and powerful",
      "REDMI Turbo 4: أنيق وقوي الأداء",
    ],
    "【持久续航】5160mAh 大电池": [
      "【持久續航】5160mAh 大電池",
      "Long battery life | Large 5160mAh battery",
      "عمر بطارية طويل | بطارية كبيرة بسعة 5160mAh",
    ],
    "骁龙8至尊版|2K新国屏|全焦段影像": [
      "驍龍8至尊版｜2K新國產螢幕｜全焦段影像",
      "Snapdragon 8 Elite | New Chinese-made 2K display | Full focal-range imaging",
      "Snapdragon 8 Elite | شاشة 2K جديدة صينية الصنع | تصوير عبر كامل النطاق البؤري",
    ],
    "第三代骁龙8|2K新国屏|6550mAh 超长续航": [
      "第三代驍龍8｜2K新國產螢幕｜6550mAh 超長續航",
      "Snapdragon 8 Gen 3 | New Chinese-made 2K display | 6550mAh long battery life",
      "Snapdragon 8 Gen 3 | شاشة 2K جديدة صينية الصنع | عمر بطارية طويل بسعة 6550mAh",
    ],
    "徕卡光学 Summilux 高速镜头｜骁龙®8至尊版移动平台｜5400mAh 小米金沙江电池 小米澎湃OS 2": [
      "徠卡光學 Summilux 高速鏡頭｜驍龍®8至尊版行動平台｜5400mAh 小米金沙江電池 小米澎湃OS 2",
      "Leica Summilux fast optical lens | Snapdragon® 8 Elite mobile platform | 5400mAh Xiaomi Jinshajiang battery | Xiaomi HyperOS 2",
      "عدسة Leica Summilux سريعة | منصة Snapdragon® 8 Elite المحمولة | بطارية Xiaomi Jinshajiang بسعة 5400mAh | Xiaomi HyperOS 2",
    ],
    "徕卡光学 Summilux 高速镜头｜ 骁龙®8至尊版移动平台｜6100mAh 小米金沙江电池｜小米澎湃OS 2": [
      "徠卡光學 Summilux 高速鏡頭｜驍龍®8至尊版行動平台｜6100mAh 小米金沙江電池｜小米澎湃OS 2",
      "Leica Summilux fast optical lens | Snapdragon® 8 Elite mobile platform | 6100mAh Xiaomi Jinshajiang battery | Xiaomi HyperOS 2",
      "عدسة Leica Summilux سريعة | منصة Snapdragon® 8 Elite المحمولة | بطارية Xiaomi Jinshajiang بسعة 6100mAh | Xiaomi HyperOS 2",
    ],
    "小米首发双功放三单元｜55dB 深度降噪｜哈曼联合调音": [
      "小米首發雙功放三單體｜55dB 深度降噪｜哈曼聯合調音",
      "Xiaomi's first dual-amplifier, triple-driver design | 55dB deep noise cancellation | Co-tuned with Harman",
      "تصميم Xiaomi الأول بمضخمين وثلاث وحدات تشغيل | إلغاء ضوضاء عميق 55dB | ضبط صوتي بالتعاون مع Harman",
    ],
    "小米首发圈瓷同轴三单元 | 55dB深度降噪 | 无级动态降噪技术": [
      "小米首發圈瓷同軸三單體 | 55dB深度降噪 | 無段動態降噪技術",
      "Xiaomi's first coaxial dynamic-and-ceramic triple-driver design | 55dB deep noise cancellation | Continuously adaptive noise cancellation",
      "تصميم Xiaomi الأول بثلاث وحدات محورية ديناميكية وخزفية | إلغاء ضوضاء عميق 55dB | تقنية إلغاء ضوضاء ديناميكية متدرجة باستمرار",
    ],
    "42dB深度主动降噪 | 双麦AI通话抗风噪 | 12.4mm超大镀钛动圈": [
      "42dB深度主動降噪 | 雙麥AI通話抗風噪 | 12.4mm超大鍍鈦動圈",
      "42dB deep active noise cancellation | Dual-microphone AI wind noise reduction for calls | Extra-large 12.4mm titanium-coated dynamic driver",
      "إلغاء ضوضاء نشط عميق 42dB | تقليل ضوضاء الرياح أثناء المكالمات بالذكاء الاصطناعي وميكروفونين | وحدة تشغيل ديناميكية كبيرة مطلية بالتيتانيوم 12.4mm",
    ],
    "旗舰双单元架构 | 49dB深度降噪 | 42h超长续航": [
      "旗艦雙單體架構 | 49dB深度降噪 | 42h超長續航",
      "Flagship dual-driver architecture | 49dB deep noise cancellation | 42h long battery life",
      "بنية رائدة بوحدتي تشغيل | إلغاء ضوضاء عميق 49dB | عمر بطارية طويل 42h",
    ],
    "舒适无感佩戴｜高通全链路无损音频｜哈曼 AudioEFX 联合调音": [
      "舒適無感佩戴｜高通全鏈路無損音訊｜哈曼 AudioEFX 聯合調音",
      "Comfortable, barely-there fit | Qualcomm end-to-end lossless audio | Co-tuned with Harman AudioEFX",
      "ارتداء مريح يكاد لا يُشعر به | صوت Qualcomm دون فقدان على امتداد السلسلة | ضبط صوتي بالتعاون مع Harman AudioEFX",
    ],
    "14.2mm超大动圈单元 | 半入耳主动降噪 | 33小时超长续航": [
      "14.2mm超大動圈單體 | 半入耳主動降噪 | 33小時超長續航",
      "Extra-large 14.2mm dynamic driver | Semi-in-ear active noise cancellation | 33-hour long battery life",
      "وحدة تشغيل ديناميكية كبيرة 14.2mm | إلغاء ضوضاء نشط بتصميم شبه داخل الأذن | عمر بطارية طويل 33 ساعة",
    ],
    "14.2mm超大动圈 | 内置五种调音模式 | 30小时长续航": [
      "14.2mm超大動圈 | 內建五種調音模式 | 30小時長續航",
      "Extra-large 14.2mm dynamic driver | Five built-in sound tuning modes | 30-hour battery life",
      "وحدة تشغيل ديناميكية كبيرة 14.2mm | خمسة أوضاع ضبط صوت مدمجة | عمر بطارية 30 ساعة",
    ],
    "2.07英寸高刷高亮大屏 | 24天超长续航 | 搭载小米澎湃OS 2": [
      "2.07英吋高更新率高亮度大螢幕 | 24天超長續航 | 搭載小米澎湃OS 2",
      "Large, bright 2.07-inch high-refresh display | 24-day long battery life | Powered by Xiaomi HyperOS 2",
      "شاشة كبيرة ساطعة 2.07 بوصة بمعدل تحديث مرتفع | عمر بطارية طويل 24 يومًا | يعمل بنظام Xiaomi HyperOS 2",
    ],
    "百变表圈 | 旋转表冠 | 小米澎湃OS2 | 双模对讲模式": [
      "百變錶圈 | 旋轉錶冠 | 小米澎湃OS2 | 雙模式對講",
      "Interchangeable bezels | Rotating crown | Xiaomi HyperOS 2 | Dual-mode intercom",
      "حواف ساعة قابلة للتبديل | تاج دوار | Xiaomi HyperOS 2 | اتصال داخلي ثنائي الوضع",
    ],
    "超窄四等边大屏 | 金属机身 | 21天超长续航": [
      "超窄四等邊大螢幕 | 金屬機身 | 21天超長續航",
      "Large display with ultra-narrow, even bezels | Metal body | 21-day long battery life",
      "شاشة كبيرة بحواف متساوية فائقة النحافة | جسم معدني | عمر بطارية طويل 21 يومًا",
    ],
    "18天超长续航 | 60Hz高刷大屏 | 全天健康监测 ": [
      "18天超長續航 | 60Hz高更新率大螢幕 | 全天健康監測",
      "18-day long battery life | Large 60Hz high-refresh display | All-day health monitoring",
      "عمر بطارية طويل 18 يومًا | شاشة كبيرة بمعدل تحديث 60Hz | مراقبة صحية طوال اليوم",
    ],
    "多彩金属机身 | 高精度运动健康监测 | 21天超耐久续航": [
      "多彩金屬機身 | 高精度運動健康監測 | 21天超耐久續航",
      "Colorful metal body | High-precision fitness and health monitoring | 21-day enduring battery life",
      "جسم معدني متعدد الألوان | مراقبة لياقة وصحة عالية الدقة | عمر بطارية طويل 21 يومًا",
    ],
    "多彩金属机身 | 高精度运动健康监测 | 18天超耐久续航": [
      "多彩金屬機身 | 高精度運動健康監測 | 18天超耐久續航",
      "Colorful metal body | High-precision fitness and health monitoring | 18-day enduring battery life",
      "جسم معدني متعدد الألوان | مراقبة لياقة وصحة عالية الدقة | عمر بطارية طويل 18 يومًا",
    ],
    "一体钛机身 蓝宝石玻璃 | 颂拓运动算法支持 | 全新旋转表冠": [
      "一體鈦金屬機身 藍寶石玻璃 | Suunto 運動演算法支援 | 全新旋轉錶冠",
      "Unibody titanium body and sapphire glass | Suunto sports algorithm support | New rotating crown",
      "جسم موحد من التيتانيوم وزجاج ياقوتي | دعم خوارزميات Suunto الرياضية | تاج دوار جديد",
    ],
    "144Hz超高刷、4+64G大存储": [
      "144Hz超高更新率、4+64G大容量儲存",
      "Ultra-high 144Hz refresh rate | Large 4+64G storage",
      "معدل تحديث فائق 144Hz | ذاكرة وتخزين بسعة 4+64G",
    ],
    "Mini LED 高分区背光、1200nits峰值亮度": [
      "Mini LED 高分區背光、1200nits峰值亮度",
      "Mini LED backlight with many dimming zones | 1200nits peak brightness",
      "إضاءة خلفية Mini LED بمناطق تعتيم متعددة | سطوع ذروة 1200nits",
    ],
    "240Hz竞技模式|4+64GB|全色温双色域色准管控": [
      "240Hz競技模式｜4+64GB｜全色溫雙色域色準控制",
      "240Hz competitive gaming mode | 4+64GB | Color accuracy control across color temperatures and two color gamuts",
      "وضع ألعاب تنافسي 240Hz | 4+64GB | ضبط دقة الألوان عبر درجات حرارة اللون ونطاقين لونيين",
    ],
    "47W 满血性能 | 小米澎湃智联 | 旗舰硬核品质": [
      "47W 全效能 | 小米澎湃智聯 | 旗艦級品質",
      "Full 47W performance | Xiaomi HyperConnect | Flagship-grade quality",
      "أداء كامل بقدرة 47W | Xiaomi HyperConnect | جودة بمستوى الأجهزة الرائدة",
    ],
    "65W 满血性能｜全新酷睿 Ultra 处理器": [
      "65W 全效能｜全新 Core Ultra 處理器",
      "Full 65W performance | New Intel Core Ultra processor",
      "أداء كامل بقدرة 65W | معالج Intel Core Ultra الجديد",
    ],
    "70W 狂暴性能｜3.1K 165Hz 高刷高亮屏": [
      "70W 強勁效能｜3.1K 165Hz 高更新率高亮度螢幕",
      "Powerful 70W performance | Bright 3.1K 165Hz high-refresh display",
      "أداء قوي بقدرة 70W | شاشة ساطعة 3.1K بمعدل تحديث 165Hz",
    ],
    "11.2英寸3.2K高清高刷屏 | 第三代骁龙8s 旗舰芯片 | HyperOS 2 ": [
      "11.2英吋3.2K高解析度高更新率螢幕 | 第三代驍龍8s 旗艦晶片 | HyperOS 2",
      "11.2-inch 3.2K high-resolution, high-refresh display | Snapdragon 8s Gen 3 flagship chip | HyperOS 2",
      "شاشة 11.2 بوصة بدقة 3.2K ومعدل تحديث مرتفع | شريحة Snapdragon 8s Gen 3 الرائدة | HyperOS 2",
    ],
    "11.2英寸3.2K高清高刷屏 | 第三代骁龙7+ 旗舰芯片 | HyperOS 2": [
      "11.2英吋3.2K高解析度高更新率螢幕 | 第三代驍龍7+ 旗艦晶片 | HyperOS 2",
      "11.2-inch 3.2K high-resolution, high-refresh display | Snapdragon 7+ Gen 3 flagship chip | HyperOS 2",
      "شاشة 11.2 بوصة بدقة 3.2K ومعدل تحديث مرتفع | شريحة Snapdragon 7+ Gen 3 الرائدة | HyperOS 2",
    ],
    "12.1英寸2.5K旗舰机大屏 | 10000mAh超大电池": [
      "12.1英吋2.5K旗艦級大螢幕 | 10000mAh超大電池",
      "12.1-inch 2.5K flagship-grade large display | Extra-large 10000mAh battery",
      "شاشة كبيرة 12.1 بوصة بدقة 2.5K بمستوى الأجهزة الرائدة | بطارية ضخمة بسعة 10000mAh",
    ],
    "第二代骁龙8 旗舰处理器 | 小米澎湃OS": [
      "第二代驍龍8 旗艦處理器 | 小米澎湃OS",
      "Snapdragon 8 Gen 2 flagship processor | Xiaomi HyperOS",
      "معالج Snapdragon 8 Gen 2 الرائد | Xiaomi HyperOS",
    ],
    "强劲制冷 | 高效节能 | 智能互联": [
      "強勁冷房 | 高效節能 | 智慧互聯",
      "Powerful cooling | Energy efficiency | Smart connectivity",
      "تبريد قوي | كفاءة في استهلاك الطاقة | اتصال ذكي",
    ],
    "高温煮洗 杀菌除螨": [
      "高溫煮洗 殺菌除蟎",
      "High-temperature boil wash | Germ and mite removal",
      "غسيل بالغليان عند حرارة عالية | إزالة الجراثيم وعث الغبار",
    ],
    "小体积大容量 节能低噪": [
      "小體積大容量 節能低噪",
      "Compact size, large capacity | Energy-saving and low-noise",
      "حجم صغير وسعة كبيرة | توفير الطاقة وانخفاض الضوضاء",
    ],
  },
  "product_skus.name": {
    "16GB+512GB 经典黑银 标准版": [
      "16GB+512GB 經典黑銀 標準版",
      "16GB+512GB Classic Black & Silver Standard Edition",
      "16GB+512GB أسود وفضي كلاسيكي الإصدار القياسي",
    ],
    "16GB+512GB 白色 标准版": [
      "16GB+512GB 白色 標準版",
      "16GB+512GB White Standard Edition",
      "16GB+512GB أبيض الإصدار القياسي",
    ],
    "16GB+512GB 松柏绿 标准版": [
      "16GB+512GB 松柏綠 標準版",
      "16GB+512GB Pine Green Standard Edition",
      "16GB+512GB أخضر صنوبرى الإصدار القياسي",
    ],
    "16GB+512GB 黑色 标准版": [
      "16GB+512GB 黑色 標準版",
      "16GB+512GB Black Standard Edition",
      "16GB+512GB أسود الإصدار القياسي",
    ],
    "16GB+256GB 黑色 标准版": [
      "16GB+256GB 黑色 標準版",
      "16GB+256GB Black Standard Edition",
      "16GB+256GB أسود الإصدار القياسي",
    ],
    白色: ["白色", "White", "أبيض"],
    彩色: ["彩色", "Multicolor", "متعدد الألوان"],
    "轻柔毛巾34cmx76cm 肤粉": [
      "輕柔毛巾34cmx76cm 膚粉",
      "Soft Towel 34cmx76cm Blush Pink",
      "منشفة ناعمة 34cmx76cm وردي فاتح",
    ],
    "轻柔毛巾34cmx76cm 灰绿": [
      "輕柔毛巾34cmx76cm 灰綠",
      "Soft Towel 34cmx76cm Gray Green",
      "منشفة ناعمة 34cmx76cm أخضر رمادي",
    ],
    "浴巾70cmx140cm 肤粉": [
      "浴巾70cmx140cm 膚粉",
      "Bath Towel 70cmx140cm Blush Pink",
      "منشفة حمام 70cmx140cm وردي فاتح",
    ],
    "浴巾70cmx140cm 灰绿": [
      "浴巾70cmx140cm 灰綠",
      "Bath Towel 70cmx140cm Gray Green",
      "منشفة حمام 70cmx140cm أخضر رمادي",
    ],
  },
  "static_details.name": {
    商品详情: ["商品詳情", "Product details", "تفاصيل المنتج"],
    规格参数: ["規格參數", "Specifications", "المواصفات"],
    安装费用: ["安裝費用", "Installation fees", "رسوم التركيب"],
  },
  "demo.name": {
    本地功能演示: ["本機功能示範", "Local feature demo", "عرض توضيحي محلي للميزات"],
    "本地演示 · 普通杯": [
      "本機示範 · 一般杯子",
      "Local demo · Standard mug",
      "عرض محلي · كوب عادي",
    ],
    "本地演示 · 个性化杯": [
      "本機示範 · 個人化杯子",
      "Local demo · Personalized mug",
      "عرض محلي · كوب مخصص",
    ],
    "本地演示 · 限时抢购": [
      "本機示範 · 限時搶購",
      "Local demo · Flash sale",
      "عرض محلي · تخفيضات خاطفة",
    ],
    "本地演示 · 新品首发": [
      "本機示範 · 新品首發",
      "Local demo · Product launch",
      "عرض محلي · إطلاق منتج جديد",
    ],
    演示规格: ["示範規格", "Demo variant", "خيار تجريبي"],
  },
  "demo.description": {
    "本地开发合成示例，非真实商品或交易。": [
      "本機開發合成範例，並非真實商品或交易。",
      "Synthetic local development example, not a real product or transaction.",
      "مثال اصطناعي للتطوير المحلي، وليس منتجًا أو معاملة حقيقية.",
    ],
  },
  "demo.title": {
    "本地演示 · 限时抢购": [
      "本機示範 · 限時搶購",
      "Local demo · Flash sale",
      "عرض محلي · تخفيضات خاطفة",
    ],
  },
};

const attributes: Record<number, ProductAttributeTranslations> = {
  "1": {
    "zh-TW": {
      版本: {
        name: "版本",
        values: {
          "16GB+512GB": "16GB+512GB",
          "16GB+256GB": "16GB+256GB",
        },
      },
      颜色: {
        name: "顏色",
        values: {
          经典黑银: "經典黑銀",
          白色: "白色",
          松柏绿: "松柏綠",
          黑色: "黑色",
        },
      },
      套装: {
        name: "套裝",
        values: {
          标准版: "標準版",
        },
      },
    },
    en: {
      版本: {
        name: "Version",
        values: {
          "16GB+512GB": "16GB+512GB",
          "16GB+256GB": "16GB+256GB",
        },
      },
      颜色: {
        name: "Color",
        values: {
          经典黑银: "Classic Black & Silver",
          白色: "White",
          松柏绿: "Pine Green",
          黑色: "Black",
        },
      },
      套装: {
        name: "Bundle",
        values: {
          标准版: "Standard Edition",
        },
      },
    },
    ar: {
      版本: {
        name: "الإصدار",
        values: {
          "16GB+512GB": "16GB+512GB",
          "16GB+256GB": "16GB+256GB",
        },
      },
      颜色: {
        name: "اللون",
        values: {
          经典黑银: "أسود وفضي كلاسيكي",
          白色: "أبيض",
          松柏绿: "أخضر صنوبرى",
          黑色: "أسود",
        },
      },
      套装: {
        name: "الحزمة",
        values: {
          标准版: "الإصدار القياسي",
        },
      },
    },
  },
  "58": {
    "zh-TW": {
      颜色: {
        name: "顏色",
        values: {
          白色: "白色",
        },
      },
    },
    en: {
      颜色: {
        name: "Color",
        values: {
          白色: "White",
        },
      },
    },
    ar: {
      颜色: {
        name: "اللون",
        values: {
          白色: "أبيض",
        },
      },
    },
  },
  "69": {
    "zh-TW": {
      颜色: {
        name: "顏色",
        values: {
          彩色: "彩色",
        },
      },
    },
    en: {
      颜色: {
        name: "Color",
        values: {
          彩色: "Multicolor",
        },
      },
    },
    ar: {
      颜色: {
        name: "اللون",
        values: {
          彩色: "متعدد الألوان",
        },
      },
    },
  },
  "70": {
    "zh-TW": {
      规格: {
        name: "規格",
        values: {
          轻柔毛巾34cmx76cm: "輕柔毛巾34cmx76cm",
          浴巾70cmx140cm: "浴巾70cmx140cm",
        },
      },
      颜色: {
        name: "顏色",
        values: {
          肤粉: "膚粉",
          灰绿: "灰綠",
        },
      },
    },
    en: {
      规格: {
        name: "Specification",
        values: {
          轻柔毛巾34cmx76cm: "Soft Towel 34cmx76cm",
          浴巾70cmx140cm: "Bath Towel 70cmx140cm",
        },
      },
      颜色: {
        name: "Color",
        values: {
          肤粉: "Blush Pink",
          灰绿: "Gray Green",
        },
      },
    },
    ar: {
      规格: {
        name: "المواصفات",
        values: {
          轻柔毛巾34cmx76cm: "منشفة ناعمة 34cmx76cm",
          浴巾70cmx140cm: "منشفة حمام 70cmx140cm",
        },
      },
      颜色: {
        name: "اللون",
        values: {
          肤粉: "وردي فاتح",
          灰绿: "أخضر رمادي",
        },
      },
    },
  },
  "910001": {
    "zh-TW": {
      规格: {
        name: "規格",
        values: {
          示例: "範例",
        },
      },
    },
    en: {
      规格: {
        name: "Variant",
        values: {
          示例: "Example",
        },
      },
    },
    ar: {
      规格: {
        name: "الخيار",
        values: {
          示例: "مثال",
        },
      },
    },
  },
  "910002": {
    "zh-TW": {
      规格: {
        name: "規格",
        values: {
          示例: "範例",
        },
      },
    },
    en: {
      规格: {
        name: "Variant",
        values: {
          示例: "Example",
        },
      },
    },
    ar: {
      规格: {
        name: "الخيار",
        values: {
          示例: "مثال",
        },
      },
    },
  },
  "910003": {
    "zh-TW": {
      规格: {
        name: "規格",
        values: {
          示例: "範例",
        },
      },
    },
    en: {
      规格: {
        name: "Variant",
        values: {
          示例: "Example",
        },
      },
    },
    ar: {
      规格: {
        name: "الخيار",
        values: {
          示例: "مثال",
        },
      },
    },
  },
  "910004": {
    "zh-TW": {
      规格: {
        name: "規格",
        values: {
          示例: "範例",
        },
      },
    },
    en: {
      规格: {
        name: "Variant",
        values: {
          示例: "Example",
        },
      },
    },
    ar: {
      规格: {
        name: "الخيار",
        values: {
          示例: "مثال",
        },
      },
    },
  },
};

export function seedTranslations<F extends string>(
  scope: string,
  fields: Partial<Record<F, string | null | undefined>>,
): LocalizedContentTranslations<F> {
  const translations: LocalizedContentTranslations<F> = {};
  for (const field of Object.keys(fields) as F[]) {
    const source = fields[field];
    if (!source) continue;
    const values = text[scope + "." + field]?.[source];
    if (!values) throw new Error("Missing seed translation: " + scope + "." + field + " " + source);
    for (const [index, locale] of (["zh-TW", "en", "ar"] as const).entries()) {
      (translations[locale] ??= {} as Partial<Record<F, string>>)[field] = values[index];
    }
  }
  return translations;
}

export function seedAttributeTranslations(id: number): ProductAttributeTranslations | undefined {
  return attributes[id];
}
