import { getAdminT } from "@/i18n/admin/server";
import GoogleLogin from "./google-login";
import GithubLogin, { OAuthError } from "./github-login";
import Space from "@/components/ui/space";
import ChinaLogin from "./china-login";
import { chinaLoginConfig } from "@/modules/auth/china-oauth-config";

export default async function OtherWays() {
  const t = await getAdminT();

  return (
    <div className={"mt-2.5"}>
      <h4 className={"text-center text-base leading-[40px] text-[var(--color-text-secondary)]"}>
        {t("auth.other")}
      </h4>
      <div className={"mt-2.5 flex justify-center"}>
        <Space size={20} wrap className="justify-center">
          <ChinaLogin provider="alipay" configured={Boolean(chinaLoginConfig("alipay"))} />
          <ChinaLogin provider="wechat" configured={Boolean(chinaLoginConfig("wechat"))} />
          <GithubLogin
            configured={Boolean(
              process.env.AUTH_GITHUB_ID?.trim() && process.env.AUTH_GITHUB_SECRET?.trim(),
            )}
          />
          <GoogleLogin
            configured={Boolean(
              process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim(),
            )}
          />
        </Space>
      </div>
      <OAuthError />
    </div>
  );
}
