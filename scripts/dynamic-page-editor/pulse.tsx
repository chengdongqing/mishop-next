/// <reference types="react" />
declare const React: {
  useState<T>(initial: T): [T, (next: T) => void];
  useRef<T>(initial: T): { current: T };
};

// Six faces share one perspective. Edit the angles and product details below.
const parts = [
  ["01", "低频单元", "一枚长冲程振膜藏在金属网罩下。点亮声波，观察振膜的律动。", -30, -16],
  ["02", "触感控制", "三颗独立按键，一道定位凹槽。盲操作也能找到中间的播放键。", 22, -62],
  ["03", "被动辐射器", "背面的柔性悬边随箱体气压起伏，为小体积补足低频。", -205, -12],
] as const;
const sheet = `
.pulse{background:#edeae3;color:#1b211f;overflow:clip;font:16px/1.6 system-ui,sans-serif;--paint:#ff5827}
.pulse button{cursor:pointer;color:inherit;background:none;border:none;font:inherit;min-height:44px;padding:0 12px;border-radius:8px}
.pulse button:focus-visible,.pulse .stage:focus-visible{outline:3px solid #006254;outline-offset:3px}
.pulse .eyebrow{font:bold 12px/1.6 ui-monospace,monospace;letter-spacing:.15em}
.pulse header,.pulse footer{padding:20px 6%;display:flex;justify-content:space-between;align-items:center}
.pulse header{border-bottom:1px solid #151a1726}
.pulse .hero{display:grid;grid-template-columns:39% 61%;padding:4% 6%;align-items:center;min-height:88svh}
.pulse h1{font:900 clamp(68px,9vw,180px)/.86 Arial,sans-serif;letter-spacing:-.085em;margin:20px 0}
.pulse h2{font-size:clamp(26px,2.5vw,48px);letter-spacing:-.05em;margin-bottom:10px}
.pulse .copy{max-width:390px;min-height:80px;color:#4a514f}
.pulse nav{display:flex;gap:6px;margin-block:20px;flex-wrap:wrap}
.pulse nav button{border:1px solid #0003;font-size:14px;font-weight:600}
.pulse nav button[aria-pressed=true],.pulse .power{color:white;background:#1a211f}
.pulse .power{padding-inline:20px;border-radius:30px}
.pulse .stage{position:relative;display:grid;place-items:center;perspective:1150px;min-height:clamp(470px,49vw,850px);touch-action:pan-y;cursor:grab;user-select:none;background:radial-gradient(#fff9,transparent 68%)}
.pulse .stage:active{cursor:grabbing}
.pulse .stage:before{content:"";position:absolute;width:76%;height:14%;border-radius:50%;bottom:5%;background:radial-gradient(closest-side,#43281566,transparent);transform:rotate(-7deg)}
.pulse .cube{position:relative;transform-style:preserve-3d;width:1em;height:1em;font-size:min(29vw,44svh,490px);transition:transform .65s cubic-bezier(.2,.8,.24,1)}
.pulse .stage:active .cube{transition:none}
.pulse .face{position:absolute;inset:0;border-radius:4%;backface-visibility:hidden;background:var(--paint);box-shadow:inset 0 0 .012em #fff8,inset 0 -.016em .016em #0002}
.pulse .front{transform:translateZ(.5em);background:linear-gradient(135deg,#ffffff27,#0001),var(--paint)}
.pulse .front:after{content:"";position:absolute;inset:5%;background:radial-gradient(circle,#140f0d 36%,transparent 42%) 0 0 / .016em .016em;border-radius:4%;opacity:.86}
.pulse .cone,.pulse .passive{position:absolute;inset:11%;border-radius:50%;background:repeating-radial-gradient(#171915 0 2px,#2b2c29 3px 4px);box-shadow:inset 0 0 .07em #000,0 0 .03em #0007}
.pulse .cone:before,.pulse .passive:before{content:"";position:absolute;inset:25%;border-radius:50%;background:radial-gradient(circle at 35% 22%,#555853,#101210 74%);box-shadow:0 .012em .05em #000}
.pulse .badge{position:absolute;z-index:1;bottom:8%;right:7%;background:#f6efdf;color:#181a18;font:900 .044em/1 Arial;padding:3% 4%;letter-spacing:-.03em}
.pulse .side{transform:rotateY(90deg) translateZ(.5em);background:linear-gradient(90deg,#0004,#0001),repeating-linear-gradient(90deg,transparent 0 .022em,#15110e30 .023em .029em),var(--paint)}
.pulse .side:after{content:"P / 01";position:absolute;top:43%;left:25%;font:900 .16em/1 Arial;letter-spacing:-.08em;color:#160c0450}
.pulse .top{transform:rotateX(90deg) translateZ(.5em);background:linear-gradient(130deg,#fff6,transparent),var(--paint);display:flex;align-items:center;justify-content:center;gap:5%}
.pulse .top b{display:grid;place-items:center;width:21%;height:21%;border-radius:50%;font:600 .08em/1 system-ui;background:var(--paint);box-shadow:0 .08em .18em #17070080,inset 0 .05em .08em #fff9}
.pulse .rear{transform:rotateY(180deg) translateZ(.5em)}
.pulse .passive{inset:14%;border:.035em solid #131612}
.pulse .left{transform:rotateY(-90deg) translateZ(.5em);background:linear-gradient(120deg,#0003,transparent),var(--paint)}
.pulse .left:after{content:"◉";position:absolute;font-size:.22em;left:40%;bottom:12%}
.pulse .bottom{transform:rotateX(-90deg) translateZ(.5em);background:#1b1e1c}
.pulse .waves{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
.pulse .waves i{position:absolute;width:68%;aspect-ratio:1;border:2px solid var(--paint);border-radius:50%;animation:wave 2.6s ease-out infinite}
.pulse .live .cone,.pulse .live .passive{animation:beat .72s ease-in-out infinite alternate}
@keyframes beat{to{transform:scale(1.075)}}
@keyframes wave{from{transform:scale(.68);opacity:.8}to{transform:scale(1.42);opacity:0}}
.pulse .readout{position:absolute;bottom:0;font:12px monospace;letter-spacing:.09em}
.pulse .spec{background:#17211f;color:#f9f5ed;padding:8% 6%;display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:6%}
.pulse .spec h2{font-size:clamp(36px,5vw,86px);line-height:1.1}
.pulse .signal{display:flex;gap:1%;align-items:center;height:260px}
.pulse .signal i{background:var(--paint);flex:1;border-radius:8px}
@keyframes expand{from{transform:scaleY(.1)}to{transform:scaleY(1)}}
@supports(animation-timeline:view()){.pulse .signal{animation:expand linear both;animation-timeline:view();animation-range:entry 0% cover 50%}}
@media(max-width:780px){.pulse .hero,.pulse .spec{grid-template-columns:1fr;gap:24px;padding-block:28px}.pulse .stage{grid-row:1;min-height:88vw}.pulse .cube{font-size:48vw}.pulse h1{font-size:18vw}.pulse .copy{min-height:56px}.pulse .signal{height:150px}.pulse .eyebrow{font-size:10px}}
@media(prefers-reduced-motion:reduce){.pulse *{transition:none!important;animation:none!important}.pulse .waves i{opacity:.25}}
`;
export default function Pulse() {
  const [part, select] = React.useState(0);
  const [pose, setPose] = React.useState<number[]>([-30, -16]);
  const [live, toggle] = React.useState(false);
  const start = React.useRef<number[] | null>(null);
  function turn(y: number, x: number) {
    setPose([y, Math.min(72, Math.max(-72, x))]);
  }
  const [, title, copy] = parts[part];
  return (
    <main className="pulse">
      <style>{sheet}</style>
      <header className="eyebrow">
        <strong>◧　PULSE AUDIO</strong>
        <span>PORTABLE / 01</span>
      </header>
      <section className="hero">
        <div>
          <div className="eyebrow">橙焰　/　无线音箱</div>
          <h1>PULSE</h1>
          <nav aria-label="查看部件">
            {parts.map(([id, label, , y, x], i) => (
              <button
                type="button"
                key={id}
                aria-pressed={part === i}
                onClick={() => {
                  select(i);
                  turn(y, x);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          <div aria-live="polite">
            <h2>{title}</h2>
            <p className="copy">{copy}</p>
          </div>
          <button type="button" className="power" aria-pressed={live} onClick={() => toggle(!live)}>
            {live ? "■　关闭声波" : "◉　点亮声波"}
          </button>
        </div>
        <div
          className={"stage" + (live ? " live" : "")}
          tabIndex={0}
          role="group"
          aria-label="3D 音箱，拖动或使用方向键旋转"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = [e.clientX, e.clientY, ...pose];
          }}
          onPointerMove={(e) => {
            const origin = start.current;
            if (origin)
              turn(
                origin[2] + (e.clientX - origin[0]) * 0.58,
                origin[3] - (e.clientY - origin[1]) * 0.4,
              );
          }}
          onLostPointerCapture={() => {
            start.current = null;
          }}
          onKeyDown={(e) => {
            const [y, x] = pose;
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
            e.preventDefault();
            turn(
              y + (e.key === "ArrowLeft" ? -15 : e.key === "ArrowRight" ? 15 : 0),
              x + (e.key === "ArrowUp" ? -10 : e.key === "ArrowDown" ? 10 : 0),
            );
          }}
        >
          {live && (
            <div className="waves">
              {[0, 1, 2].map((i) => (
                <i key={i} style={{ animationDelay: -i * 0.85 + "s" }} />
              ))}
            </div>
          )}
          <div
            className="cube"
            style={{ transform: "rotateX(" + pose[1] + "deg) rotateY(" + pose[0] + "deg)" }}
          >
            <div className="face bottom" />
            <div className="face left" />
            <div className="face side" />
            <div className="face rear">
              <div className="passive" />
            </div>
            <div className="face top">
              <b>−</b>
              <b>▶</b>
              <b>+</b>
            </div>
            <div className="face front">
              <div className="cone" />
              <strong className="badge">PULSE.</strong>
            </div>
          </div>
          <span className="readout">
            ↔　拖动旋转　/　{((Math.round(pose[0]) % 360) + 360) % 360}°
          </span>
        </div>
      </section>
      <section className="spec">
        <div>
          <span className="eyebrow">02 / ACOUSTICS</span>
          <h2>
            把节拍
            <br />
            握在手心。
          </h2>
          <p>前置振膜与背面辐射器相互呼应。转到背面，看看低频如何推动空气。</p>
        </div>
        <div className="signal" aria-hidden="true">
          {Array.from({ length: 44 }, (_, i) => (
            <i
              key={i}
              style={{ height: 10 + 80 * Math.abs(Math.sin(i * 0.32) * Math.cos(i * 0.11)) + "%" }}
            />
          ))}
        </div>
      </section>
      <footer className="eyebrow">
        PULSE / 01<span>概念音箱 · 静音演示</span>
      </footer>
    </main>
  );
}
