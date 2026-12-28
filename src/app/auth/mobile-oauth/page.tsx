import { notFound } from "next/navigation";
import { getUserInfo } from "@/services/users";
import {
  signInWithWechat,
  signInWithAlipay,
  signInWithGithub,
  signInWithGoogle,
} from "@/services/auth";
import { oauthAvailability } from "@/app/auth/(auth)/signin/oauth-availability";
import { browserOAuthStatus, mobileOAuthBrowserPath } from "@/services/mobile-api/oauth";
import { validChallenge } from "@/modules/mobile-api/challenge-state";
import Button from "@/components/ui/button";
import Confirm from "./confirm";
export const dynamic = "force-dynamic";

const actions = {
  wechat: signInWithWechat,
  alipay: signInWithAlipay,
  github: signInWithGithub,
  google: signInWithGoogle,
};
const names = { wechat: "微信", alipay: "支付宝", github: "GitHub", google: "Google" };

export default async function MobileOAuthPage({
  searchParams,
}: {
  searchParams: Promise<{ challenge?: string }>;
}) {
  const { challenge: id } = await searchParams;
  if (!validChallenge(id)) notFound();
  const challenge = await browserOAuthStatus(id);
  if (!challenge) notFound();
  const enabled = (await oauthAvailability())[challenge.provider];
  const user = await getUserInfo();
  return (
    <div className="mx-auto w-full max-w-md space-y-5 rounded-3xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
      <div>
        <h1 className="text-xl font-semibold">MiShop 移动端登录</h1>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          {challenge.device.osFamily} · {challenge.device.browserFamily}
        </p>
      </div>
      {!enabled ? (
        <p role="alert">此登录方式暂不可用，请返回手机应用选择其他方式。</p>
      ) : challenge.status === "approved" ? (
        <p role="status">已授权，请返回手机应用。</p>
      ) : user ? (
        <Confirm id={id} name={user.name} />
      ) : (
        <form action={actions[challenge.provider]} className="space-y-4">
          <input type="hidden" name="callback" value={mobileOAuthBrowserPath(id)} />
          <p className="text-sm text-[var(--color-text-secondary)]">
            请通过 {names[challenge.provider]} 登录，然后核对手机确认码并授权。
          </p>
          <Button type="submit" className="w-full">
            使用 {names[challenge.provider]} 登录
          </Button>
        </form>
      )}
    </div>
  );
}
