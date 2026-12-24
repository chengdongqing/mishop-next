import Space from "@/components/ui/space";
import { AlipayIcon, QQIcon, WeChatIcon, WeiboIcon } from "./icons";

export default function OtherWays() {
  const iconClass = "w-[46] opacity-60 cursor-not-allowed";

  return (
    <div className={"mt-2.5"}>
      <h4 className={"text-center text-base leading-[40px] text-[var(--color-text-secondary)]"}>
        其他方式登录
      </h4>
      <div className={"mt-2.5 flex justify-center"}>
        <Space size={24}>
          <button
            type="button"
            disabled
            aria-label="支付宝登录（暂未开放）"
            title="支付宝登录暂未开放"
          >
            <AlipayIcon className={iconClass} />
          </button>
          <button type="button" disabled aria-label="微信登录（暂未开放）" title="微信登录暂未开放">
            <WeChatIcon className={iconClass} />
          </button>
          <button type="button" disabled aria-label="QQ登录（暂未开放）" title="QQ登录暂未开放">
            <QQIcon className={iconClass} />
          </button>
          <button type="button" disabled aria-label="微博登录（暂未开放）" title="微博登录暂未开放">
            <WeiboIcon className={iconClass} />
          </button>
        </Space>
      </div>
    </div>
  );
}
