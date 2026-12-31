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
.optic{background:#0c1211;color:#f8f3df;--accent:#eab877;--ink:#161412}
section{display:grid;grid-template-columns:1fr 1fr;align-items:center;padding:5%;background:radial-gradient(ellipse at 75% 45%,#315752,transparent 53%)}
.lens{width:86%;margin:auto;aspect-ratio:1;border-radius:50%;position:relative;display:grid;place-items:center;background:repeating-conic-gradient(#555 0 .2deg,#111 .2deg 2deg);box-shadow:0 24px 45px #0009,0 0 0 2px #ceb897}
.glass{width:90%;aspect-ratio:1;border-radius:50%;overflow:hidden;border:2vw solid #080a0c;position:relative;box-shadow:0 0 0 2px #a79574}
.glass svg{height:100%;width:100%;transition:transform .85s}
.glass:after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 4vw black;background:linear-gradient(135deg,#fff5,transparent 45%);border-radius:50%}
b{display:block;color:#eab877;font:italic clamp(46px,7vw,136px) Georgia}
@media(max-width:720px){section{grid-template-columns:1fr;gap:32px}.lens{width:79%}}
`;
const lenses = [
  ["超广角", "5000 万", "让山脊从画面一侧贯穿到另一侧。", 1],
  ["主摄", "2 亿", "沿着光线，寻找山峰的转折。", 1.6],
  ["潜望长焦", "2 亿", "收紧构图，只留下落日和远峰。", 3],
];
export default function Optic() {
  const [i, set] = React.useState(1);
  const [label, pixels, story, zoom] = lenses[i];
  return (
    <main className="optic">
      <style>{css}</style>
      <header>01　/　光学手记　 ·　中国大陆版　 ·　非官方示例</header>
      <section>
        <div>
          <h1>Xiaomi 18 Pro Max</h1>
          <nav>
            {lenses.map(([n], j) => (
              <button key={n} aria-pressed={i === j} onClick={() => set(j)}>
                {n}
              </button>
            ))}
          </nav>
          <p>{story}</p>
        </div>
        <div className="lens">
          <div className="glass">
            <svg viewBox="0 0 400 400" style={{ transform: "scale(" + zoom + ")" }}>
              <defs>
                <linearGradient id="sky" x2="0" y2="1">
                  <stop stopColor="#355769" />
                  <stop offset=".55" stopColor="#ffbb76" />
                  <stop offset="1" stopColor="#762d22" />
                </linearGradient>
              </defs>
              <rect width="400" height="400" fill="url(#sky)" />
              <circle cx="218" cy="173" r="34" fill="#fff4bf" />
              {["#ac6552", "#764441", "#392934", "#171f29"].map((c, j) => (
                <path
                  key={c}
                  fill={c}
                  transform={"translate(0 " + j * 32 + ")"}
                  d={
                    j % 2
                      ? "M0 128 L84 157 142 213 205 199 260 220 400 132V400H0Z"
                      : "M0 215 L64 193 100 204 174 160 242 222 325 177 400 204V400H0Z"
                  }
                />
              ))}
            </svg>
          </div>
        </div>
      </section>
      <article>
        <p>02　/　徕卡影像 · {label}</p>
        <b>{pixels}</b>
        <h2>像素，记录这一刻。</h2>
        <p>构图为原创插画裁切示意，非实拍或实际倍率。</p>
      </article>
      <footer>参数来源 · 小米商城中国大陆 Xiaomi 18 Pro Max 规格页</footer>
    </main>
  );
}
