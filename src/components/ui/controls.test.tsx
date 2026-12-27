import { renderToStaticMarkup as render } from "react-dom/server";
import { it, expect } from "vite-plus/test";
import Button, { ButtonLink } from "./button";
import Input from "./input";
import Textarea from "./textarea";
import VerificationCodeInput from "./verification-code-input";

it("导航按钮只渲染链接，操作按钮默认不提交表单", () => {
  const link = render(
    <ButtonLink href="/cart" size="large" outlined>
      购物车
    </ButtonLink>,
  );
  expect(link).toContain('href="/cart"');
  expect(link).not.toContain("<button");
  expect(render(<Button>修改</Button>)).toContain('type="button"');
});
it("提交中的按钮不可重复触发，并保留名称和忙碌状态", () => {
  const html = render(
    <Button loading type="submit">
      保存
    </Button>,
  );
  expect(html).toContain("disabled");
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('type="submit"');
  expect(html).toContain("保存");
});
it("多行输入保留错误关联、只读属性、字段标识和字符数", () => {
  const html = render(
    <Textarea
      id="detail"
      placeholder="详细地址"
      defaultValue="上海"
      error
      readOnly
      aria-describedby="address-error"
      maxLength={50}
    />,
  );
  for (const attr of [
    'id="detail"',
    'aria-label="详细地址"',
    'aria-invalid="true"',
    'aria-describedby="address-error"',
    "readOnly",
    "2/50",
  ])
    expect(html).toContain(attr);
});
it("密码输入有独立的标签和非提交切换按钮", () => {
  const html = render(
    <Input type="password" id="pwd" placeholder="密码" autoComplete="current-password" />,
  );
  for (const attr of [
    'for="pwd"',
    'aria-label="显示密码"',
    'type="button"',
    'autoComplete="current-password"',
  ])
    expect(html).toContain(attr);
});
it("验证码保留前导零，允许一次性验证码自动填充，禁用时不发送", () => {
  const html = render(
    <VerificationCodeInput disabled defaultValue="001234" onSend={async () => {}} />,
  );
  for (const attr of [
    'value="001234"',
    'type="text"',
    'inputMode="numeric"',
    'maxLength="6"',
    'autoComplete="one-time-code"',
  ])
    expect(html).toContain(attr);
  expect(html).toMatch(/<button[^>]*disabled/);
});
