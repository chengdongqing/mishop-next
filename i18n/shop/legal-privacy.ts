/** Original MiShop development-preview policy. Operator-specific terms must be
 * reviewed and completed before deployment to real customers. */
export const privacyContent = {
  "zh-CN": {
    title: "小米商城隐私政策",
    intro:
      "本政策说明小米商城商城、账号和定制服务如何处理个人信息。小米商城是独立开发项目，不是小米公司的官方商城。本页是开发预览，正式运营主体、联系方式、适用法律和实际服务商须在正式上线前确认并公布。",
    sections: [
      {
        id: "scope",
        title: "一、适用范围与处理原则",
        body: [
          "个人信息是能够单独或结合其他信息识别个人的信息，例如邮箱、账号标识、收货地址和交易记录。本政策涵盖商城、账号中心、商品定制、订单履约及相关管理系统。",
          "我们仅为提供你请求的服务、维护账号和交易安全、处理售后或履行适用法律义务而处理必要信息；可选的行为分析另行征得同意。拒绝提供非必要资料或拒绝参与体验改进计划，不影响基本浏览和购买，但缺少完成订单所必需的信息时，无法提供相应服务。",
        ],
      },
      {
        id: "account",
        title: "二、账号、登录与安全",
        body: [
          "2.1 账号注册与资料。邮箱注册、邮箱验证、密码登录和找回密码需要邮箱及必要的身份验证信息。密码以单向哈希保存，不保存明文；临时验证码和会话用于验证身份。昵称、头像和手机号等可在个人中心按需填写，手机号不是必需登录方式。",
          "2.2 第三方登录与账号安全。使用 GitHub、Google、微信或支付宝登录或绑定时，仅在你发起授权且相关服务已配置时处理平台账号标识及授权范围内的信息；在适用条件下接收已验证邮箱，不按相同邮箱自动合并账号。登录安全事件可记录账号、时间、登录方式、来源 IP、浏览器或设备提供的 User-Agent 及客户端提供的时区，用于安全核查和防止滥用。新增登录设备会话仅保存粗粒度浏览器和系统类别、登录方式、登录与最近活动时间及有效期，用于管理安全会话，不额外保存原始 IP 或请求头；会话最长 30 天，退出时撤销，后台清除到期记录。",
        ],
      },
      {
        id: "commerce",
        title: "三、购买、订单及定制内容",
        body: [
          "3.1 交易与履约信息。购物车、收藏、订单、配送及售后会处理商品和规格、数量、金额、订单号、收件人姓名、联系电话、收货地址、物流、交易号、支付状态及退款记录，以完成交易、配送、售后和必要的对账。",
          "3.2 定制内容及支付安全。定制服务仅在你使用时处理上传的图片、文字、设计素材、位置选择及与订单关联的定制内容，用于效果预览、印刷和履约。请仅上传你有权使用的内容，避免向定制素材中加入不必要的敏感个人信息。支付密码、完整银行卡或银行卡安全码应由支付机构处理，小米商城不要求在商城页面填写这些资料。",
        ],
      },
      {
        id: "preferences",
        title: "四、Cookie、本地存储与技术运行",
        body: [
          "4.1 浏览器存储。浏览器 Cookie 或本地存储用于保存登录会话、主题、语言和访客购物车；它们支持账号识别、站内安全、跨页面体验和购物车恢复。你可以在浏览器中清理这些数据，但可能导致退出登录或丢失尚未同步的购物车。",
          "4.2 数据库与缓存。当前应用使用配置的 MySQL 保存账号、订单和定制数据等持久记录，Redis 处理临时验证码、OAuth 状态、缓存、搜索索引及异步队列。开发环境使用本地配置；正式部署的数据所在地、备份、访问权限及跨境传输情况，应依据实际部署在上线前明确。",
        ],
      },
      {
        id: "analytics",
        title: "五、独立可选的用户体验改进计划",
        body: [
          "5.1 选择与处理范围。计划默认关闭，独立于用户协议和基础服务。只有主动同意后，才针对当前账号记录页面浏览、可见停留时间、商品点击及成功加购，用于了解和改进商城体验。",
          "5.2 保存期限及撤回。该计划不记录搜索词、表单输入或支付敏感信息。行为记录最长保留 30 天，由后台 Worker 执行到期清理任务。你可随时在个人中心关闭计划并删除已记录的行为；拒绝或撤回同意不会影响购买、支付和售后服务。",
        ],
      },
      {
        id: "sharing",
        title: "六、服务商、信息共享与跨境处理",
        body: [
          "6.1 第三方服务。只有在相关功能已启用且为提供服务所需时，才向邮箱验证码服务商、OAuth 平台、支付机构、配送服务或地图服务传递必要信息。例如，邮件服务处理收件邮箱和验证码邮件，支付机构处理交易请求，配送服务接收履约所需的收件资料，地图服务处理你主动提交的地点查询或地图参数。",
          "6.2 共享及跨境处理。独立服务商还可能依据自身隐私政策处理信息。正式运营时须明确处理者身份、实际使用的服务商及数据所在地，按适用法律处理委托、共享和跨境传输；在依法必须披露或为维护合法权益所必需时，可在必要范围内披露相关信息。不应将可选体验分析数据用于未经同意的其他用途。",
        ],
      },
      {
        id: "retention",
        title: "七、保存期限与安全保护",
        body: [
          "7.1 保存期限。账号资料、订单、交易、物流、售后及安全记录按提供服务、履行义务、处理争议和必要的安全审计所需保存。除上文体验计划的期限外，具体保存期限、归档和备份规则须在正式运营前依据实际业务和适用法律明确。",
          "7.2 安全措施。系统采用密码哈希、会话校验、权限访问限制及支付通知验签等措施减少风险。任何系统均无法保证绝对安全；正式部署还需要配置 HTTPS、限制数据库和密钥访问、建立备份、监控及安全事件处理机制。",
        ],
      },
      {
        id: "rights",
        title: "八、个人信息权利、注销与联系",
        body: [
          "8.1 个人资料管理与权利。你可在个人中心查看和更正账号资料、管理收货地址、修改密码、绑定或解除第三方登录、关闭体验计划。解除第三方绑定时仍需保留可用登录方式以避免账号无法访问。根据适用法律，你还可能享有访问、复制、更正、删除、限制处理或撤回同意等权利。",
          "8.2 注销与删除。账号注销或删除申请需要核验身份，并评估未完成交易、售后、法定留存和争议处理要求；不代表所有历史订单、支付凭证和备份会立即删除。若不再有合法保存必要，应按适用要求删除或去标识化。",
          "8.3 未成年人、政策更新与联系。未成年人应在适用法律要求的情况下由监护人指导或同意。正式运营前须公布真实运营主体、隐私联系渠道、适用的投诉途径和政策生效日期。政策有实质变更时应通过合适方式告知；本开发预览不构成对尚未确定的运营条件或法律程序的承诺。",
        ],
      },
    ],
  },
  "zh-TW": {
    title: "小米商城隱私政策",
    intro:
      "本政策說明小米商城商城、帳號和客製化服務如何處理個人資料。小米商城是獨立開發專案，並非小米公司的官方商城。本頁為開發預覽，正式營運主體、聯絡方式、適用法律和實際服務供應商須於正式上線前確認並公布。",
    sections: [
      {
        id: "scope",
        title: "一、適用範圍與處理原則",
        body: [
          "個人資料是能單獨或結合其他資料識別個人的資訊，例如電子郵件、帳號識別碼、收貨地址及交易紀錄。本政策涵蓋商城、帳號中心、商品客製化、訂單履約及相關管理系統。",
          "我們僅為提供你要求的服務、維護帳號與交易安全、處理售後或履行適用法律義務而處理必要資料；選擇性行為分析另行取得同意。拒絕提供非必要資料或參加體驗改善計畫，不影響基本瀏覽和購買，但缺少完成訂單所必需的資料時，無法提供相應服務。",
        ],
      },
      {
        id: "account",
        title: "二、帳號、登入與安全",
        body: [
          "2.1 帳號註冊與資料。電子郵件註冊、郵件驗證、密碼登入和找回密碼需要電子郵件及必要的身分驗證資訊。密碼以單向雜湊保存，不保存明文；暫時驗證碼和工作階段用於驗證身分。暱稱、頭像和手機號碼等可依需要在個人中心填寫，手機號碼不是必要登入方式。",
          "2.2 第三方登入與帳號安全。使用 GitHub、Google、微信或支付寶登入或綁定時，僅在你發起授權且服務已設定時處理平台帳號識別碼及授權範圍內的資訊；在適用條件下接收已驗證的電子郵件，不依相同郵件地址自動合併帳號。登入安全事件可記錄帳號、時間、登入方式、來源 IP、瀏覽器或裝置提供的 User-Agent 及用戶端提供的時區，用於安全核查和防止濫用。新增登入裝置工作階段僅保存粗略瀏覽器和系統類別、登入方式、登入與最近活動時間及有效期限，用於管理安全工作階段，不額外保存原始 IP 或請求標頭；工作階段最長 30 天，登出時撤銷，背景清除到期紀錄。",
        ],
      },
      {
        id: "commerce",
        title: "三、購買、訂單及客製化內容",
        body: [
          "3.1 交易與履約資料。購物車、收藏、訂單、配送及售後會處理商品和規格、數量、金額、訂單編號、收件人姓名、聯絡電話、收貨地址、物流、交易編號、付款狀態和退款紀錄，以完成交易、配送、售後及必要的對帳。",
          "3.2 客製化內容及付款安全。客製化服務僅在你使用時處理上傳的圖片、文字、設計素材、位置選擇和訂單相關客製化內容，用於效果預覽、印刷及履約。請僅上傳你有權使用的內容，避免在客製化素材中加入不必要的敏感個人資料。付款密碼、完整銀行卡或銀行卡安全碼應由付款機構處理，小米商城不要求在商城頁面填寫這些資料。",
        ],
      },
      {
        id: "preferences",
        title: "四、Cookie、本機儲存與技術運作",
        body: [
          "4.1 瀏覽器儲存。瀏覽器 Cookie 或本機儲存用於保存登入工作階段、主題、語言和訪客購物車；它們支援帳號識別、站內安全、跨頁體驗及購物車恢復。你可在瀏覽器中清除這些資料，但可能導致登出或遺失尚未同步的購物車。",
          "4.2 資料庫與快取。目前應用使用設定的 MySQL 保存帳號、訂單和客製化資料等持久紀錄，Redis 處理暫時驗證碼、OAuth 狀態、快取、搜尋索引及非同步佇列。開發環境使用本機設定；正式部署的資料所在地、備份、存取權限及跨境傳輸情況，應依實際部署於上線前明確說明。",
        ],
      },
      {
        id: "analytics",
        title: "五、獨立選擇性的使用者體驗改善計畫",
        body: [
          "5.1 選擇與處理範圍。計畫預設關閉，獨立於使用者協議與基本服務。僅在主動同意後，才針對目前帳號記錄頁面瀏覽、可見停留時間、商品點擊及成功加入購物車，用於了解和改善商城體驗。",
          "5.2 保存期限及撤回。該計畫不記錄搜尋詞、表單輸入或付款敏感資訊。行為紀錄最長保留 30 天，由背景 Worker 執行到期清理工作。你可隨時在個人中心關閉計畫並刪除已記錄的行為；拒絕或撤回同意不影響購買、付款和售後服務。",
        ],
      },
      {
        id: "sharing",
        title: "六、服務供應商、資料共享與跨境處理",
        body: [
          "6.1 第三方服務。僅在相關功能已啟用且為提供服務所需時，才向電子郵件驗證碼服務供應商、OAuth 平台、付款機構、配送服務或地圖服務傳遞必要資料。例如，郵件服務處理收件電子郵件與驗證碼郵件，付款機構處理交易請求，配送服務接收履約必要的收件資料，地圖服務處理你主動提交的位置查詢或地圖參數。",
          "6.2 共享及跨境處理。獨立服務供應商亦可能依自身隱私政策處理資訊。正式營運時須明確處理者身分、實際服務供應商及資料所在地，按適用法律處理委託、共享和跨境傳輸；依法必須揭露或維護合法權益所必需時，可於必要範圍內揭露相關資料。不應將選擇性體驗分析資料用於未經同意的其他用途。",
        ],
      },
      {
        id: "retention",
        title: "七、保存期限與安全保護",
        body: [
          "7.1 保存期限。帳號資料、訂單、交易、物流、售後及安全紀錄按提供服務、履行義務、處理爭議和必要的安全稽核所需保存。除上述體驗計畫的期限外，具體保存期限、封存和備份規則須於正式營運前依實際業務及適用法律明確說明。",
          "7.2 安全措施。系統採用密碼雜湊、工作階段驗證、權限存取限制及付款通知驗簽等措施降低風險。任何系統均無法保證絕對安全；正式部署還需要設定 HTTPS、限制資料庫和密鑰存取，建立備份、監控及安全事件處理機制。",
        ],
      },
      {
        id: "rights",
        title: "八、個人資料權利、註銷與聯絡",
        body: [
          "8.1 個人資料管理與權利。你可在個人中心查看和更正帳號資料、管理收貨地址、修改密碼、綁定或解除第三方登入、關閉體驗計畫。解除第三方綁定時仍須保留可用登入方式，以免帳號無法存取。依適用法律，你也可能享有存取、複製、更正、刪除、限制處理或撤回同意等權利。",
          "8.2 註銷與刪除。帳號註銷或刪除申請需要驗證身分，並評估未完成交易、售後、法定保存與爭議處理要求；並非所有歷史訂單、付款憑證和備份都會立即刪除。若不再具有合法保存必要，應按適用要求刪除或去識別化。",
          "8.3 未成年人、政策更新與聯絡。未成年人應在適用法律要求的情況下由監護人指導或同意。正式營運前須公布真實營運主體、隱私聯絡管道、適用的申訴途徑及政策生效日期。政策有實質變更時應以適當方式告知；本開發預覽不構成對尚未確定的營運條件或法律程序的承諾。",
        ],
      },
    ],
  },
  en: {
    title: "Xiaomi Store Privacy Policy",
    intro:
      "This policy describes how Xiaomi Store handles personal information in its storefront, account and customization services. Xiaomi Store is an independently developed project, not an official Xiaomi store. This page is a development preview. The responsible operator, contact details, applicable laws and actual service providers must be confirmed and disclosed before public launch.",
    sections: [
      {
        id: "scope",
        title: "1. Scope and principles",
        body: [
          "Personal information is information that can identify an individual alone or together with other information, such as an email address, account identifier, shipping address or transaction record. This policy covers the storefront, account center, customizable goods, order fulfillment and related administration.",
          "Necessary information is processed to provide requested services, protect account and transaction security, address after-sales requests or comply with applicable legal obligations. Optional behavioral analytics requires separate consent. Declining optional information or the experience improvement program does not affect ordinary browsing or purchases, although we cannot complete a service if information necessary for it is missing.",
        ],
      },
      {
        id: "account",
        title: "2. Accounts, sign-in and security",
        body: [
          "2.1 Account registration and profile. Email registration, email verification, password sign-in and password recovery require an email address and relevant verification information. Passwords are stored as one-way hashes, not plaintext; temporary codes and sessions verify identity. Profile details such as nickname, avatar and phone number may be provided voluntarily. A phone number is not required for sign-in.",
          "2.2 Third-party sign-in and account security. If you initiate authorization and the service is configured, GitHub, Google, WeChat or Alipay sign-in or linking processes platform account identifiers and information within the authorized scope. A verified email address may be received where supported, but matching email addresses do not automatically merge accounts. Sign-in security events may record account, time, method, source IP, browser or device User-Agent and client-supplied time zone to investigate security and prevent misuse. New device sessions separately retain only coarse browser and system categories, sign-in method, sign-in and last-active times and expiry for session security; no additional raw IP address or request header is stored. Sessions last up to 30 days, are revoked on sign-out, and expired records are cleaned up by background jobs.",
        ],
      },
      {
        id: "commerce",
        title: "3. Shopping, orders and customization",
        body: [
          "3.1 Transactions and fulfillment. Cart, favorites, orders, delivery and after-sales services process goods and variants, quantities, amounts, order references, recipient names and phone numbers, shipping addresses, logistics, transaction references, payment status and refund records to complete transactions, deliveries, after-sales work and reconciliation.",
          "3.2 Customization and payment security. When you use customization services, uploaded images, text, design assets, selected locations and order-linked personalization content are processed for preview, printing and fulfillment. Upload only content you have the right to use, and avoid including unnecessary sensitive personal information. Payment passwords, full payment card numbers and security codes belong with the payment provider; Xiaomi Store does not request these in its storefront forms.",
        ],
      },
      {
        id: "preferences",
        title: "4. Cookies, local storage and technical operation",
        body: [
          "4.1 Browser storage. Browser cookies or local storage preserve sign-in sessions, theme, language and guest cart data. They support account recognition, security, navigation and cart recovery. You can clear these through your browser, although this may sign you out or remove unsynchronized cart items.",
          "4.2 Database and cache. The current application uses configured MySQL for persistent account, order and customization data, and Redis for temporary verification codes, OAuth states, caching, search indexes and background queues. Development uses local configuration. Data locations, backup practices, access controls and cross-border transfers must be documented before public launch based on the actual deployment.",
        ],
      },
      {
        id: "analytics",
        title: "5. Optional User Experience Improvement Program",
        body: [
          "5.1 Choice and processing scope. The program is off by default and separate from the terms of service and essential functions. Only after you actively opt in are page views, visible dwell time, product clicks and successful cart additions associated with your account recorded to help understand and improve the storefront.",
          "5.2 Retention and withdrawal. The program does not record search terms, form inputs or sensitive payment information. Activity records are retained for up to 30 days, with background Worker jobs removing expired records. You may turn the program off and delete recorded activity at any time in your account center. Declining or withdrawing consent does not affect purchases, payment or after-sales services.",
        ],
      },
      {
        id: "sharing",
        title: "6. Service providers, sharing and cross-border processing",
        body: [
          "6.1 Third-party services. When a relevant feature is enabled, only information necessary for that service is sent to email verification providers, OAuth platforms, payment providers, delivery services or mapping services. For instance, email services process recipient addresses and verification messages, payment providers process transaction requests, delivery services receive fulfillment details, and mapping services handle location queries or map parameters you submit.",
          "6.2 Sharing and cross-border processing. Independent providers may also process information under their own privacy policies. The identities of processors, actual providers and data locations must be disclosed before launch, and outsourcing, sharing and transfers must comply with applicable law. Necessary disclosures may be made where legally required or to protect legitimate rights. Optional analytics information should not be used for other purposes without appropriate consent.",
        ],
      },
      {
        id: "retention",
        title: "7. Retention and safeguards",
        body: [
          "7.1 Retention periods. Account, order, transaction, logistics, after-sales and security records are retained as needed to provide services, meet obligations, resolve disputes and conduct necessary security audits. Aside from the experience program period stated above, retention, archival and backup rules must be finalized before public operation in accordance with actual business needs and applicable law.",
          "7.2 Security measures. The application uses password hashing, session verification, access restrictions and verification of payment notifications to reduce risk. No system can guarantee absolute security. Public deployment also requires HTTPS, restricted access to databases and secrets, backups, monitoring and incident response procedures.",
        ],
      },
      {
        id: "rights",
        title: "8. Your rights, account closure and contact",
        body: [
          "8.1 Data management and personal rights. In the account center you can view and correct profile details, manage shipping addresses, change passwords, link or unlink third-party sign-in methods and disable the experience program. At least one usable sign-in method must remain when unlinking an account. Depending on applicable law, you may have additional rights to access, obtain copies, correct, erase, restrict processing or withdraw consent.",
          "8.2 Account closure and deletion. Account closure or deletion requests require identity verification and consideration of outstanding orders, after-sales obligations, mandatory retention and disputes. Closure does not mean all historical orders, payment evidence and backups can be deleted immediately. When lawful retention is no longer needed, data should be removed or de-identified as applicable.",
          "8.3 Minors, policy changes and contact. Minors should have appropriate guardian guidance or consent where required by law. Before public launch, the actual operator, privacy contact, relevant complaint channels and effective date must be published. Material updates should be communicated appropriately. This development preview does not make commitments about operating conditions or legal procedures that have not been finalized.",
        ],
      },
    ],
  },
  ar: {
    title: "سياسة خصوصية متجر شاومي",
    intro:
      "توضح هذه السياسة كيفية معالجة متجر شاومي للمعلومات الشخصية في المتجر والحسابات وخدمات التخصيص. متجر شاومي مشروع تطوير مستقل وليس متجرًا رسميًا لشركة شاومي. هذه الصفحة معاينة تطويرية؛ يجب تحديد الجهة المشغّلة المسؤولة وبيانات الاتصال والقوانين المعمول بها ومقدمي الخدمات الفعليين والإفصاح عنها قبل الإطلاق العام.",
    sections: [
      {
        id: "scope",
        title: "١. النطاق والمبادئ",
        body: [
          "المعلومات الشخصية هي المعلومات التي يمكن أن تحدد هوية شخص بمفردها أو بالاقتران مع معلومات أخرى، مثل عنوان البريد الإلكتروني ومعرّف الحساب وعنوان الشحن وسجل المعاملات. تشمل السياسة المتجر ومركز الحساب وتخصيص المنتجات وتنفيذ الطلبات والأنظمة الإدارية ذات الصلة.",
          "تُعالج المعلومات الضرورية لتقديم الخدمات المطلوبة وحماية أمن الحسابات والمعاملات ومعالجة طلبات ما بعد البيع أو الوفاء بالالتزامات القانونية. وتتطلب التحليلات السلوكية الاختيارية موافقة منفصلة. لا يؤثر رفض المعلومات غير الضرورية أو المشاركة في برنامج تحسين التجربة على التصفح والشراء، لكن لا يمكن إتمام الخدمة إذا غابت المعلومات اللازمة لها.",
        ],
      },
      {
        id: "account",
        title: "٢. الحسابات وتسجيل الدخول والأمان",
        body: [
          "٢.١ تسجيل الحساب والملف الشخصي. يتطلب التسجيل بالبريد الإلكتروني والتحقق منه وتسجيل الدخول بكلمة المرور واستعادتها عنوان البريد الإلكتروني والمعلومات اللازمة للتحقق. تُحفظ كلمات المرور باستخدام تجزئة أحادية الاتجاه، لا كنص واضح، وتُستخدم رموز التحقق المؤقتة والجلسات للتحقق من الهوية. يمكنك إضافة الاسم المستعار والصورة ورقم الهاتف اختياريًا؛ ولا يلزم رقم الهاتف لتسجيل الدخول.",
          "٢.٢ تسجيل الدخول عبر الجهات الخارجية وأمن الحساب. عند طلب التفويض وتكوين الخدمة، يُعالج تسجيل الدخول أو الربط عبر GitHub أو Google أو WeChat أو Alipay معرّفات الحساب لدى المنصة والمعلومات ضمن نطاق التفويض. قد يُستلم بريد إلكتروني موثّق عند توفر ذلك، ولا تُدمج الحسابات تلقائيًا بناء على تطابق البريد. وقد تسجل أحداث الأمان الحساب والوقت وطريقة الدخول وعنوان IP المصدر ووكيل المستخدم للمتصفح أو الجهاز والمنطقة الزمنية التي يزود بها العميل، للتحقق من الأمان ومنع إساءة الاستخدام. تحفظ جلسات الأجهزة الجديدة فئات عامة للمتصفح والنظام وطريقة الدخول وأوقات الدخول وآخر نشاط والانتهاء لأمان الجلسة فقط، ولا تُخزّن عناوين IP أو رؤوس الطلبات الخام بشكل إضافي. تدوم الجلسات حتى 30 يومًا وتُلغى عند تسجيل الخروج، وتحذف المهام الخلفية السجلات المنتهية.",
        ],
      },
      {
        id: "commerce",
        title: "٣. التسوق والطلبات ومحتوى التخصيص",
        body: [
          "٣.١ المعاملات والتنفيذ. تُعالج خدمات السلة والمفضلة والطلبات والتوصيل وما بعد البيع بيانات المنتجات وخياراتها والكميات والمبالغ ومراجع الطلبات وأسماء المستلمين وأرقام هواتفهم وعناوين الشحن والخدمات اللوجستية ومراجع المعاملات وحالة الدفع والاسترداد، لإتمام المعاملات والتوصيل وخدمة ما بعد البيع والتسوية اللازمة.",
          "٣.٢ التخصيص وأمان الدفع. عند استخدام خدمة التخصيص، تُعالج الصور والنصوص ومواد التصميم المحمّلة والمواقع المختارة ومحتوى التخصيص المرتبط بالطلب لأغراض المعاينة والطباعة والتنفيذ. حمّل فقط المحتوى الذي يحق لك استخدامه، وتجنب إدراج معلومات شخصية حساسة غير ضرورية. ينبغي أن يتولى مزود الدفع كلمات مرور الدفع وأرقام البطاقات الكاملة ورموز الأمان؛ لا يطلب متجر شاومي هذه المعلومات في نماذج المتجر.",
        ],
      },
      {
        id: "preferences",
        title: "٤. ملفات تعريف الارتباط والتخزين المحلي والتشغيل",
        body: [
          "٤.١ تخزين المتصفح. تحتفظ ملفات تعريف الارتباط أو التخزين المحلي في المتصفح بجلسات الدخول والمظهر واللغة وسلة الزائر، لدعم التعرف على الحساب والأمان والتنقل واستعادة السلة. يمكنك مسح هذه البيانات من متصفحك، لكن ذلك قد يؤدي إلى تسجيل الخروج أو فقد عناصر السلة غير المتزامنة.",
          "٤.٢ قواعد البيانات والتخزين المؤقت. يستخدم التطبيق الحالي قاعدة MySQL المُعدّة لحفظ بيانات الحساب والطلبات والتخصيص المستمرة، ويستخدم Redis لرموز التحقق المؤقتة وحالات OAuth والتخزين المؤقت وفهارس البحث والطوابير الخلفية. تستخدم بيئة التطوير إعدادات محلية. ويجب توثيق أماكن البيانات والنسخ الاحتياطية وضوابط الوصول والنقل عبر الحدود قبل الإطلاق حسب النشر الفعلي.",
        ],
      },
      {
        id: "analytics",
        title: "٥. برنامج تحسين تجربة المستخدم الاختياري",
        body: [
          "٥.١ الاختيار ونطاق المعالجة. البرنامج معطّل افتراضيًا ومستقل عن شروط الخدمة والوظائف الأساسية. ولا تُسجّل سوى مشاهدات الصفحات ومدة بقائها ظاهرة والنقرات على المنتجات والإضافات الناجحة إلى السلة المرتبطة بحسابك بعد موافقتك النشطة، لفهم تجربة المتجر وتحسينها.",
          "٥.٢ الاحتفاظ وسحب الموافقة. لا يسجل البرنامج عبارات البحث أو محتويات النماذج أو معلومات الدفع الحساسة. تُحفظ سجلات النشاط لمدة تصل إلى 30 يومًا، وتنفذ المهام الخلفية إزالة السجلات المنتهية. يمكنك إيقاف البرنامج وحذف النشاط المسجل في أي وقت من مركز الحساب. لا يؤثر رفض الموافقة أو سحبها على الشراء أو الدفع أو خدمات ما بعد البيع.",
        ],
      },
      {
        id: "sharing",
        title: "٦. مقدمو الخدمات والمشاركة والنقل عبر الحدود",
        body: [
          "٦.١ خدمات الجهات الخارجية. عند تفعيل ميزة ذات صلة، تُرسل المعلومات اللازمة فقط إلى مزودي التحقق بالبريد أو منصات OAuth أو مزودي الدفع أو التسليم أو الخرائط. على سبيل المثال، تعالج خدمة البريد عنوان المستلم ورسالة التحقق، ويعالج مزود الدفع طلب المعاملة، ويتلقى مزود التسليم بيانات التنفيذ، وتُعالج خدمات الخرائط استعلامات الموقع أو معلمات الخريطة التي تقدمها.",
          "٦.٢ المشاركة والمعالجة عبر الحدود. قد يعالج مقدمو الخدمات المستقلون المعلومات وفق سياسات الخصوصية الخاصة بهم. يجب الإفصاح عن هويات جهات المعالجة ومقدمي الخدمات الفعليين وأماكن البيانات قبل الإطلاق، والالتزام بالقانون المعمول به عند الإسناد والمشاركة والنقل عبر الحدود. ويمكن الإفصاح بالقدر اللازم عندما يفرض القانون ذلك أو لحماية الحقوق المشروعة. ولا ينبغي استخدام بيانات التحليلات الاختيارية لأغراض أخرى دون موافقة ملائمة.",
        ],
      },
      {
        id: "retention",
        title: "٧. مدد الاحتفاظ وتدابير الحماية",
        body: [
          "٧.١ مدد الاحتفاظ. يُحتفظ بسجلات الحساب والطلبات والمعاملات والخدمات اللوجستية وما بعد البيع والأمان بحسب الحاجة لتقديم الخدمات والوفاء بالالتزامات وحل النزاعات وإجراء التدقيق الأمني الضروري. وباستثناء مدة برنامج تحسين التجربة المذكورة أعلاه، يجب تحديد مدد الاحتفاظ والأرشفة والنسخ الاحتياطية قبل التشغيل العام طبقًا لاحتياجات العمل الفعلية والقوانين المنطبقة.",
          "٧.٢ تدابير الأمان. يستخدم التطبيق تجزئة كلمات المرور والتحقق من الجلسات وتقييد الوصول والتحقق من إشعارات الدفع لتقليل المخاطر. لا يمكن لأي نظام ضمان الأمان المطلق. ويتطلب النشر العام أيضًا استخدام HTTPS وتقييد الوصول إلى قواعد البيانات والأسرار وإنشاء نسخ احتياطية ومراقبة وإجراءات للاستجابة للحوادث.",
        ],
      },
      {
        id: "rights",
        title: "٨. حقوقك وإغلاق الحساب ووسائل الاتصال",
        body: [
          "٨.١ إدارة البيانات والحقوق الشخصية. يمكنك في مركز الحساب عرض معلومات الملف الشخصي وتصحيحها، وإدارة عناوين الشحن، وتغيير كلمة المرور، وربط أو إلغاء ربط طرق الدخول عبر الجهات الخارجية، وإيقاف برنامج تحسين التجربة. يجب إبقاء طريقة دخول واحدة قابلة للاستخدام على الأقل عند إلغاء الربط. وقد يمنحك القانون المعمول به حقوقًا إضافية في الوصول والنسخ والتصحيح والمحو وتقييد المعالجة أو سحب الموافقة.",
          "٨.٢ إغلاق الحساب والحذف. تتطلب طلبات إغلاق الحساب أو الحذف التحقق من الهوية ومراعاة الطلبات المعلقة والتزامات ما بعد البيع والاحتفاظ الإلزامي والنزاعات. لا يعني الإغلاق حذف كل الطلبات السابقة وإثباتات الدفع والنسخ الاحتياطية فورًا. وعندما تنتفي الحاجة القانونية للاحتفاظ، ينبغي حذف البيانات أو إزالة إمكانية التعرف على الهوية وفق المتطلبات المنطبقة.",
          "٨.٣ القاصرون وتحديث السياسة ووسائل الاتصال. ينبغي للقاصرين الحصول على إرشاد الولي أو موافقته حيث يقتضي القانون ذلك. قبل الإطلاق العام، يجب نشر هوية المشغّل الفعلي ووسيلة الاتصال الخاصة بالخصوصية وقنوات الشكاوى ذات الصلة وتاريخ سريان السياسة. ينبغي الإعلان عن التغييرات الجوهرية بالطريقة المناسبة. لا تشكل هذه المعاينة التطويرية التزامًا بشروط تشغيل أو إجراءات قانونية لم تُحدّد نهائيًا.",
        ],
      },
    ],
  },
} as const;
