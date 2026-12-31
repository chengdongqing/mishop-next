/// <reference types="react" />
declare const React: { useState<T>(value: T): [T, (value: T) => void] };
const css = `
main{overflow:clip;font:16px/1.65 system-ui,sans-serif;text-align:center}
header,footer{padding:22px 5%;font:12px/1.7 monospace;letter-spacing:.08em}
h1,h2,p{margin:0}h1{font:600 clamp(36px,6vw,106px)/1.15 system-ui;letter-spacing:-.055em}h2{font-size:clamp(30px,4vw,78px);letter-spacing:-.04em}
nav{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin:22px auto}
button{font:inherit;cursor:pointer;background:transparent;color:inherit;border:1px solid;border-radius:99px;padding:9px 17px;min-height:44px}
button[aria-pressed=true]{background:var(--accent);color:var(--ink);border-color:transparent}
article{padding:8% 6%;background:#8881}
@keyframes rise{from{opacity:.15;transform:translateY(45px)}}
@supports(animation-timeline:view()){article{animation:rise linear both;animation-timeline:view();animation-range:entry 0% entry 85%}}
@media(prefers-reduced-motion:reduce){main *{animation:none!important;transition:none!important}}
.road{background:#e8e1d5;color:#30291f;--accent:#28241f;--ink:white}
section{background:linear-gradient(#9db2bc,#ffe3c5 68%,#b9a999 68%,#eee8df);padding:5% 0 2%}
h1{font-size:clamp(60px,12vw,225px);color:#fff9ef;letter-spacing:-.08em}
svg{margin:-3% auto 0;width:min(96%,1250px);display:block}
article{text-align:left;background:#1d292d;color:#f5dbb6}article+article{background:#ede9df;color:#343329;text-align:right}
strong{font:italic clamp(74px,14vw,220px)/1 Georgia}
path{transition:fill .5s}
`;
const paint = [
  ["松绿", "#28635b"],
  ["朱砂", "#bc3825"],
  ["暮蓝", "#3b557c"],
];
export default function Road() {
  const [i, set] = React.useState(0);
  const [front, turn] = React.useState(false);
  return (
    <main className="road">
      <style>{css}</style>
      <header>GRAND TOUR　/　中国大陆 Max 版　·　非官方示例</header>
      <section>
        <h1>小米 YU7</h1>
        <svg viewBox="0 0 900 320" role="img" aria-label={front ? "车头示意" : "车侧示意"}>
          <defs>
            <linearGradient id="body" x2="0" y2="1">
              <stop stopColor="#fff" stopOpacity=".68" />
              <stop offset=".36" stopColor="#fff" stopOpacity="0" />
              <stop offset=".65" stopOpacity=".62" />
              <stop offset=".95" stopColor="#fff" stopOpacity=".28" />
              <stop offset="1" stopOpacity=".8" />
            </linearGradient>
            <radialGradient id="rim">
              <stop stopColor="#ccc" />
              <stop offset=".2" stopColor="#303032" />
              <stop offset=".75" stopColor="#101013" />
              <stop offset=".8" stopColor="#999" />
              <stop offset=".83" stopColor="#141419" />
            </radialGradient>
          </defs>
          <ellipse cx="450" cy="282" rx={front ? 220 : 411} ry="20" fill="#20171855" />
          {front ? (
            <g>
              {[1, -1].map((s) => (
                <g key={s} transform={"translate(450 0) scale(" + s + " 1)"}>
                  <rect x="126" y="197" width="57" height="92" rx="10" fill="#181818" />
                  <path fill={paint[i][1]} d="M0 25Q108 23 120 47L154 118Q200 143 182 257L0 270Z" />
                  <path fill="url(#body)" d="M0 25Q108 23 120 47L154 118Q200 143 182 257L0 270Z" />
                  <path fill="#182933" d="M0 36Q96 32 112 49L139 115H0ZM0 222L98 210 140 252H0Z" />
                  <path fill="white" d="M84 182L164 141Q172 184 84 182" />
                </g>
              ))}
            </g>
          ) : (
            <g>
              {[paint[i][1], "url(#body)"].map((fill) => (
                <path
                  key={fill}
                  fill={fill}
                  d="M53 230L70 165Q85 133 282 110Q440 -5 658 75L795 105 838 154 850 222 807 253H87Z"
                />
              ))}
              <path
                fill="#142734"
                d="M309 111Q374 56 459 54L461 114ZM471 54Q556 44 672 92L706 113H482Z"
              />
              <path fill="#ffffffaa" d="M90 154L178 131 150 157Z M266 150L743 124 512 147Z" />
              <path fill="#fa503b" d="M756 133L831 150 834 167Z" />
              {[209, 697].map((x) => (
                <g key={x} transform={"translate(" + x + " 226)"}>
                  <circle r="69" fill="url(#rim)" />
                  {Array.from({ length: 10 }, (_, j) => (
                    <path
                      key={j}
                      transform={"rotate(" + j * 36 + ")"}
                      d="M-4 -9L-1 -54 10 -52 4 -10Z"
                      fill="#afb2ae"
                    />
                  ))}
                </g>
              ))}
            </g>
          )}
        </svg>
        <nav>
          {paint.map(([name], j) => (
            <button key={name} aria-pressed={i === j} onClick={() => set(j)}>
              {name}
            </button>
          ))}
          <button aria-pressed={front} onClick={() => turn(!front)}>
            {front ? "看侧面" : "看车头"}
          </button>
        </nav>
        <p>原创造型与配色示意 · 非选配目录</p>
      </section>
      <article>
        <p>01　/　性能 · 空气动力学</p>
        <strong>0.245 Cd</strong>
        <h2>让风沿车身流走。</h2>
        <p>YU7 Max · 中国汽研重庆风洞实验室，风速 120 km/h。不同配置结果有差异。</p>
      </article>
      <article>
        <p>02　/　储物空间</p>
        <strong>141 L</strong>
        <h2>把常用的，放在前面。</h2>
        <p>电动前备箱 · 小米汽车实验室数据</p>
      </article>
      <footer>来源 · 小米汽车官网 Xiaomi YU7 产品页，具体配置以实车为准。</footer>
    </main>
  );
}
