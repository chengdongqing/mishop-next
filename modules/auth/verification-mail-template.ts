import { localeDirection, parseLocale } from "@/i18n/locales";
import type { Locale } from "@/types/common";

type Copy = {
  subject: string;
  label: string;
  heading: string;
  intro: string;
  expiry: string;
  safety: string;
  ignore: string;
  footer: string;
};
const translations: Record<Locale, Copy> = {
  "zh-CN": {
    subject: "MiShop 邮箱验证码",
    label: "账号安全验证",
    heading: "验证您的邮箱",
    intro: "请在 MiShop 中输入以下验证码，完成本次验证。",
    expiry: "验证码 5 分钟内有效，仅可使用一次。",
    safety: "为保障账号安全，请勿向任何人透露此验证码。",
    ignore: "如果不是您本人操作，请忽略此邮件。",
    footer: "这是一封系统自动发送的邮件，请勿直接回复。",
  },
  "zh-TW": {
    subject: "MiShop 電子郵件驗證碼",
    label: "帳號安全驗證",
    heading: "驗證您的電子郵件",
    intro: "請在 MiShop 中輸入以下驗證碼，完成此次驗證。",
    expiry: "驗證碼 5 分鐘內有效，僅可使用一次。",
    safety: "為保障帳號安全，請勿向任何人透露此驗證碼。",
    ignore: "如果不是您本人操作，請忽略此郵件。",
    footer: "這是一封系統自動寄送的郵件，請勿直接回覆。",
  },
  en: {
    subject: "Your MiShop verification code",
    label: "ACCOUNT SECURITY",
    heading: "Verify your email",
    intro: "Enter the code below in MiShop to complete your verification.",
    expiry: "This single-use code expires in 5 minutes.",
    safety: "For your security, never share this code with anyone.",
    ignore: "If you didn't request this code, you can safely ignore this email.",
    footer: "This is an automated email. Please do not reply.",
  },
  ar: {
    subject: "رمز التحقق من MiShop",
    label: "أمان الحساب",
    heading: "تحقق من بريدك الإلكتروني",
    intro: "أدخل الرمز التالي في MiShop لإتمام عملية التحقق.",
    expiry: "ينتهي الرمز بعد 5 دقائق، ويُستخدم مرة واحدة فقط.",
    safety: "حفاظًا على أمان حسابك، لا تشارك هذا الرمز مع أي شخص.",
    ignore: "إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة.",
    footer: "هذه رسالة آلية. يرجى عدم الرد عليها.",
  },
  ug: {
    subject: "MiShop دەلىللەش كودى",
    label: "ھېسابات بىخەتەرلىكى",
    heading: "ئېلخەت ئادرېسىڭىزنى دەلىللەڭ",
    intro: "دەلىللەشنى تاماملاش ئۈچۈن تۆۋەندىكى كودنى MiShop قا كىرگۈزۈڭ.",
    expiry: "بۇ كود 5 مىنۇت ئىچىدە كۈچكە ئىگە، پەقەت بىر قېتىم ئىشلىتىلىدۇ.",
    safety: "ھېساباتىڭىزنىڭ بىخەتەرلىكى ئۈچۈن بۇ كودنى ھېچكىمگە بەرمەڭ.",
    ignore: "ئەگەر بۇ كودنى سىز تەلەپ قىلمىغان بولسىڭىز، بۇ خەتكە پەرۋا قىلماڭ.",
    footer: "بۇ سىستېما ئاپتوماتىك يوللىغان خەت، جاۋاب قايتۇرماڭ.",
  },
};
function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  );
}

/** Email-safe markup: no external assets, external links, scripts or tracking. */
export function createVerificationMail(code: string, requestedLocale: unknown = "zh-CN") {
  if (!/^\d{6}$/.test(code)) throw new Error("Invalid verification code format");
  const locale = parseLocale(requestedLocale);
  const direction = localeDirection(locale);
  const align = direction === "rtl" ? "right" : "left";
  const copy = translations[locale];
  const x = Object.fromEntries(Object.entries(copy).map(([k, v]) => [k, escapeHtml(v)])) as Copy;
  const text = [
    copy.heading,
    copy.intro,
    code,
    copy.expiry,
    copy.safety,
    copy.ignore,
    "MiShop",
    copy.footer,
  ].join("\n\n");
  const html = `<!doctype html>
<html lang="${locale}" dir="${direction}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${x.subject}</title>
<style>
  :root{color-scheme:light dark;supported-color-schemes:light dark}
  @media only screen and (max-width:600px){
    .outer{padding:24px 14px!important}.body-cell{padding:28px 24px!important}
    .otp{font-size:34px!important;letter-spacing:5px!important}
  }
  @media (prefers-color-scheme:dark){
    .page{background-color:#171717!important}.card{background-color:#252525!important;border-color:#414141!important}
    .title,.brand{color:#fafafa!important}.body-text{color:#dedede!important}.muted{color:#bcbcbc!important}
    .label{color:#ffb27a!important}.code-panel{background-color:#392a21!important;border-color:#805035!important}
    .otp{color:#ffc49a!important}.divider{border-color:#454545!important}
  }
  [data-ogsc] .card{background:#252525!important;border-color:#414141!important}
  [data-ogsc] .code-panel{background:#392a21!important}
  [data-ogsc] .otp{color:#ffc49a!important}
</style>
</head>
<body class="page" style="margin:0;padding:0;background-color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Arial,sans-serif;font-size:16px;line-height:1.65;-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="page" bgcolor="#f5f5f5">
<tr><td align="center" class="outer" style="padding:46px 18px">
  <!--[if mso]><table role="presentation" width="520" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
    <tr><td align="${align}" style="padding:0 4px 18px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" dir="ltr"><tr>
        <td bgcolor="#ff6700" style="width:8px;height:28px;border-radius:4px;font-size:0">&nbsp;</td>
        <td width="10"></td><td class="brand" style="font-size:24px;font-weight:700;letter-spacing:-0.5px;color:#222">MiShop</td>
      </tr></table>
    </td></tr>
    <tr><td class="card body-cell" bgcolor="#ffffff" valign="top" dir="${direction}" align="${align}" style="padding:36px 38px;background-color:#fff;border:1px solid #e4e4e4;border-top:4px solid #ff6700;border-radius:16px">
      <p class="label" style="margin:0 0 8px;font-size:13px;font-weight:700;color:#ad4800;letter-spacing:.4px">${x.label}</p>
      <h1 class="title" style="margin:0 0 12px;color:#222;font-size:26px;font-weight:700;line-height:1.35">${x.heading}</h1>
      <p class="body-text" style="margin:0 0 24px;color:#505050;line-height:1.7">${x.intro}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td class="code-panel" align="center" bgcolor="#fff4eb" style="padding:24px 10px;background-color:#fff4eb;border:1px solid #ffd6b5;border-radius:12px">
          <div class="otp" dir="ltr" lang="en" style="font-family:Consolas,'Courier New',monospace;font-size:40px;line-height:1.2;letter-spacing:7px;font-weight:700;color:#a64200;direction:ltr;unicode-bidi:isolate;white-space:nowrap;user-select:all">${code}</div>
        </td></tr>
      </table>
      <p class="muted" style="margin:14px 0 26px;text-align:center;color:#616161;font-size:14px">${x.expiry}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="divider" style="border-top:1px solid #e9e9e9;padding-top:20px">
        <p class="body-text" style="margin:0 0 6px;color:#505050;font-size:14px">${x.safety}</p>
        <p class="muted" style="margin:0;color:#666;font-size:14px">${x.ignore}</p>
      </td></tr></table>
    </td></tr>
    <tr><td class="muted" align="center" style="padding:22px 12px 0;color:#757575;font-size:12px;line-height:1.6">${x.footer}</td></tr>
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
  return { subject: copy.subject, text, html };
}
