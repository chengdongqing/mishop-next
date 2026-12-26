"use client";
import { useEffect, useState } from "react";
import Space from "@/components/ui/space";
import GithubLogin from "./github-login";
import GoogleLogin from "./google-login";
import ChinaLogin from "./china-login";
import { oauthAvailability } from "./oauth-availability";
type Availability = Awaited<ReturnType<typeof oauthAvailability>>;
const unavailable: Availability = { github: false, google: false, wechat: false, alipay: false };
export default function OAuthOptions() {
  const [available, setAvailable] = useState(unavailable);
  useEffect(() => {
    let disposed = false;
    void oauthAvailability()
      .then((value) => {
        if (!disposed) setAvailable(value);
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, []);
  return (
    <Space size={20} wrap className="justify-center">
      <ChinaLogin provider="alipay" configured={available.alipay} />
      <ChinaLogin provider="wechat" configured={available.wechat} />
      <GithubLogin configured={available.github} />
      <GoogleLogin configured={available.google} />
    </Space>
  );
}
