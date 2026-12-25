import { expect, it } from "vite-plus/test";
import { createVerificationMail } from "./verification-mail-template";

it.each([
  ["zh-CN", "ltr", "您的邮箱"],
  ["zh-TW", "ltr", "您的電子郵件"],
  ["en", "ltr", "Verify your email"],
  ["ar", "rtl", "تحقق من بريدك الإلكتروني"],
  ["ug", "rtl", "ئېلخەت ئادرېسىڭىزنى دەلىللەڭ"],
])("邮件 %s 正确语言、方向、无网络素材且验证码可选择", (locale, dir, heading) => {
  const result = createVerificationMail("123456", locale);
  expect(result.subject.length).toBeGreaterThan(0);
  expect(result.text).toContain(heading);
  expect(result.text).toContain("123456");
  expect(result.html).toContain(`<html lang="${locale}" dir="${dir}">`);
  expect(result.html).toContain(heading);
  expect(result.html).toMatch(/class="otp" dir="ltr"[^>]*>123456<\/div>/);
  expect(result.html).toContain("prefers-color-scheme:dark");
  expect(result.html).toContain("max-width:600px");
  expect(result.html).not.toMatch(/<(img|script|link)\b|https?:\/\//i);
});
it("不会让动态值注入 HTML、头或语言标签", () => {
  expect(() => createVerificationMail("<x>123", "en")).toThrow();
  expect(() => createVerificationMail("123456\r\n", "en")).toThrow();
  expect(createVerificationMail("123456", '"><script>').html).toContain(
    '<html lang="zh-CN" dir="ltr">',
  );
});
