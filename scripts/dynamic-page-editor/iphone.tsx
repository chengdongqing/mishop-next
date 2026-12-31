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
.prism{background:#f7f6f4;color:#222;--accent:#212121;--ink:white}
.stage{perspective:1100px;padding:42px 0 24px;touch-action:pan-y;cursor:ew-resize}
.device{margin:auto;width:clamp(164px,21vw,305px);aspect-ratio:78/163.4;position:relative;transform-style:preserve-3d;transition:transform .16s ease-out}
.layer{position:absolute;inset:0;border-radius:18% / 9%;background:linear-gradient(140deg,#fffa,transparent 32%,#0004 70%,#fff7),var(--metal);box-shadow:inset 0 0 0 1px #0002}
.screen{position:absolute;inset:2%;border-radius:17% / 8%;background:radial-gradient(ellipse at 85% 20%,transparent 37%,#fff9 38%,transparent 41%),radial-gradient(ellipse at 10% 84%,transparent 45%,#fff8 46%,transparent 51%),linear-gradient(35deg,#090914,var(--metal),#faf6eb);border:5px solid #111}
.screen:before{content:"";position:absolute;top:3%;left:38%;width:24%;height:5%;border-radius:60px;background:black}
nav button{display:flex;align-items:center;gap:7px}i{width:16px;height:16px;border:1px solid #999;border-radius:50%}
article{background:#17151b;color:white}article h2{font-size:clamp(65px,13vw,205px);background:linear-gradient(145deg,white,var(--metal),white);background-clip:text;color:transparent}
`;
const finishes = [
  ["Burgundy", "#823444"],
  ["Glacier", "#a4c7df"],
  ["Silver", "#d4d2cf"],
  ["Black", "#353639"],
];
export default function Prism() {
  const [angle, tilt] = React.useState(-31);
  const [index, set] = React.useState(0);
  return (
    <main className="prism" style={{ "--metal": finishes[index][1] } as React.CSSProperties}>
      <style>{css}</style>
      <header>STUDIO　/　美国版 · 非官方设计示例</header>
      <h1>iPhone 18 Pro Max</h1>
      <div
        className="stage"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          tilt(130 * ((e.clientX - r.left) / r.width - 0.5));
        }}
        onPointerLeave={() => tilt(-31)}
      >
        <div className="device" style={{ transform: "rotateX(8deg) rotateY(" + angle + "deg)" }}>
          {Array.from({ length: 19 }, (_, j) => (
            <div key={j} className="layer" style={{ transform: "translateZ(" + (j - 9) + "px)" }}>
              {j === 18 && <div className="screen" />}
            </div>
          ))}
        </div>
      </div>
      <p>左右滑动观察边框 · 配色为示意</p>
      <nav>
        {finishes.map(([n, c], j) => (
          <button
            key={n}
            aria-pressed={index === j}
            onClick={() => {
              set(j);
              tilt(j % 2 ? 32 : -31);
            }}
          >
            <i style={{ background: c }} />
            {n}
          </button>
        ))}
      </nav>
      <article>
        <p>02　/　芯片</p>
        <h2>A20 Pro</h2>
        <p>从取景到成片，主摄可变光圈为创作多留一层选择。</p>
      </article>
      <article>
        <h2>249 g</h2>
        <p>铝金属一体式机身　·　163.4 × 78.0 × 8.75 mm</p>
      </article>
      <footer>来源 · Apple US / iPhone 18 Pro Max Technical Specifications</footer>
    </main>
  );
}
