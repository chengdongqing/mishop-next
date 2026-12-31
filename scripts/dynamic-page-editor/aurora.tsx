/// <reference types="react" />
declare const React: {
  useRef<T>(initial: null): { current: T | null };
  useState<T>(value: T): [T, (value: T | ((old: T) => T)) => void];
  useEffect(effect: () => () => void, deps: unknown[]): void;
};

// Edit the palettes and callouts here. The dial is drawn entirely with CSS and SVG.
const finishes = [
  ["深海蓝", "#81f3dc", "#14565b", "#061920"],
  ["赤陶橙", "#ffa564", "#8b4637", "#241315"],
  ["月岩银", "#d6dcff", "#576387", "#121523"],
];
const features = [
  ["01", "精密刻度", "每五分钟一道加长刻度。十二点方向的双标记，让视线迅速找到基准。", "50%", "8%"],
  [
    "02",
    "独立小秒盘",
    "独立秒盘与主盘同步读取设备的本地时间。每秒校准，回到页面即刻同步。",
    "69%",
    "73%",
  ],
  ["03", "滚花表冠", "细密的横向纹路延伸到表壳侧面，与拉丝金属的光泽形成对比。", "97%", "50%"],
];
const css = `
.mer {--x:50%;--y:42%;--rx:0deg;--ry:0deg;background:#090d11;color:#f4f6f6;font:16px/1.6 system-ui,sans-serif;overflow:clip}
.mer button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}
.mer button:focus-visible{outline:3px solid white;outline-offset:5px}
.mer .micro{font:600 11px/1.5 ui-monospace,monospace;letter-spacing:.2em;text-transform:uppercase}
.mer header,.mer footer{display:flex;justify-content:space-between;align-items:center;margin:0 6%;padding:24px 0;border-bottom:1px solid #ffffff25}
.mer .hero{display:grid;grid-template-columns:42% 58%;align-items:center;min-height:calc(100svh - 70px);padding:4% 6%;background:radial-gradient(ellipse at 74% 50%,color-mix(in srgb,var(--dial) 55%,transparent),transparent 55%)}
.mer h1{font-size:clamp(46px,6.9vw,128px);line-height:1.04;letter-spacing:-.065em;margin:24px 0;font-weight:530}
.mer .intro{color:#b1bdc5;max-width:30em;font-size:clamp(14px,1.3vw,20px)}
.mer .palette{display:flex;align-items:center;gap:12px;margin:32px 0}
.mer .swatch{width:42px;height:42px;border:4px solid #0d1116;border-radius:50%;box-shadow:0 0 0 1px #ffffff42;transition:transform .3s}
.mer .swatch[aria-pressed=true]{box-shadow:0 0 0 2px var(--light);transform:scale(1.06)}
.mer .stage{position:relative;display:grid;place-items:center;perspective:1100px;isolation:isolate;min-height:clamp(420px,48vw,820px)}
.mer .stage:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at var(--x) var(--y),var(--dial),transparent 60%);opacity:.55}
.mer .watch{width:min(37vw,60svh,630px);aspect-ratio:1;position:relative;transform:rotateX(var(--rx)) rotateY(var(--ry));transition:transform .18s ease-out;transform-style:preserve-3d}
.mer .band{position:absolute;inset:-18% 23%;border-radius:13%;background:repeating-linear-gradient(#0008 0 1px,transparent 1px 5px),linear-gradient(90deg,#141a1b,#40494a 6%,#151a1e 10%,#272f32 50%,#13181a 90%,#40494a 96%,#101318);box-shadow:0 24px 45px #0009}
.mer .crown{position:absolute;right:-4%;top:42%;width:10%;height:16%;border-radius:18%;background:repeating-linear-gradient(#888 0,#ddd 2px,#313637 4px);box-shadow:4px 5px 12px #0009}
.mer .case{position:absolute;inset:0;border-radius:50%;background:conic-gradient(#c9d2d6,#fff 9%,#505c60 17%,#d6dcde 28%,#39464a 41%,#8e999d 50%,#fff 60%,#384145 74%,#e7ecee 87%,#c9d2d6);box-shadow:0 6px 0 #424a50,0 10px 0 #101416,0 32px 60px #000a}
.mer .dial{position:absolute;inset:5%;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 40% 28%,var(--dial),var(--deep) 78%);box-shadow:0 0 0 3px #0b1012,inset 0 0 22px #000}
.mer .dial:after{content:"";position:absolute;inset:0;background:radial-gradient(circle at var(--x) var(--y),#fff2,transparent 54%);pointer-events:none}
.mer svg{width:100%;height:100%;display:block}
.mer .pin{position:absolute;transform:translate(-50%,-50%) translateZ(18px);width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font:700 12px monospace;background:#101a21d9;border:1px solid #ffffff91;box-shadow:0 3px 10px #0005}
.mer .pin[aria-pressed=true]{color:#081214;background:var(--light);box-shadow:0 0 0 7px #ffffff26}
.mer .pin:hover{border-color:var(--light)}
.mer .callout{border-top:1px solid #ffffff30;padding-top:16px;min-height:115px;max-width:390px}
.mer .callout p{color:#bac6cf;margin:6px 0;font-size:14px}
.mer time{font:500 16px/2 ui-monospace,monospace;letter-spacing:.12em;color:var(--light)}
.mer .details{padding:9% 6%;background:#e8ebe6;color:#141a1c}
.mer .details h2{font:500 clamp(34px,5vw,90px)/1.2 system-ui;letter-spacing:-.05em;margin:20px 0 6%}
.mer .parts{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
.mer article{border-top:1px solid #13232955;padding-top:20px}
.mer article p{color:#465257;font-size:15px}
.mer .detailArt{position:relative;aspect-ratio:1.72;overflow:hidden;border-radius:12px;background:linear-gradient(135deg,var(--dial),var(--deep));margin-bottom:24px}
.mer .detailArt:before{content:"";position:absolute;inset:12% -20% -140% 10%;border-radius:50%;background:repeating-conic-gradient(var(--light) 0 1deg, transparent 1deg 6deg);mask:radial-gradient(transparent 50%,black 50% 67%,transparent 67%);transform:rotate(-18deg);transition:transform 1s}
.mer article:nth-child(2) .detailArt:before{inset:7% 25%;background:conic-gradient(var(--light),transparent 70%);mask:radial-gradient(transparent 56%,black 57% 66%,transparent 67%)}
.mer article:last-child .detailArt:before{inset:-15% 15%;border-radius:10%;mask:none;background:repeating-linear-gradient(#26383d,#c9d5d8 4px,#596367 6px,#141a1d 11px);box-shadow:inset 30px 0 45px #000c}
.mer article:hover .detailArt:before{transform:rotate(8deg) scale(1.08)}
@keyframes mer-rise{from{opacity:0;transform:translateY(36px)}to{opacity:1;transform:none}}
@supports (animation-timeline:view()){.mer article{animation:mer-rise linear both;animation-timeline:view();animation-range:entry 0% entry 65%}}
@media(max-width:800px){.mer .hero,.mer .parts{grid-template-columns:1fr}.mer .hero{padding:32px 6%}.mer .stage{grid-row:1;min-height:108vw;margin-bottom:24px}.mer .watch{width:74vw}.mer header{padding:18px 0}.mer .micro{font-size:10px}.mer .palette{margin:24px 0}.mer .callout{min-height:100px}.mer .parts{gap:40px}.mer .details{padding-block:48px}.mer h1{font-size:14vw}}
@media(prefers-reduced-motion:reduce){.mer *, .mer *:before{animation:none!important;transition:none!important}.mer .watch{transform:none}.mer article:hover .detailArt:before{transform:rotate(-18deg)}}
`;

export default function Meridian() {
  const [finish, setFinish] = React.useState(0);
  const [feature, setFeature] = React.useState(0);
  const [now, setNow] = React.useState(new Date());
  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;
  const [label, light, dial, deep] = finishes[finish];
  const [number, title, copy] = features[feature];
  const root = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    let timer: number;
    function sync() {
      window.clearTimeout(timer);
      const local = new Date();
      setNow(local);
      timer = window.setTimeout(sync, 1000 - local.getMilliseconds());
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  function tilt(x: number, y: number) {
    const style = root.current!.style;
    style.setProperty("--rx", (0.5 - y) * 26 + "deg");
    style.setProperty("--ry", (x - 0.5) * 32 + "deg");
    style.setProperty("--x", x * 100 + "%");
    style.setProperty("--y", y * 100 + "%");
  }
  return (
    <main
      ref={root}
      className="mer"
      style={{ "--light": light, "--dial": dial, "--deep": deep } as React.CSSProperties}
    >
      <style>{css}</style>
      <header className="micro">
        <strong>◈ MERIDIAN</strong>
        <span>01 / FIELD SERIES</span>
      </header>
      <section className="hero">
        <div>
          <div className="micro" style={{ color: light }}>
            M—01　 /　{label}
          </div>
          <h1>刻度之间</h1>
          <p className="intro">
            一枚把秒针留在六点钟的腕表。移动指针感受金属反光，轻触表盘上的数字查看细节。
          </p>
          <div role="group" aria-label="表盘配色" className="palette">
            {finishes.map(([name, tint, base], i) => (
              <button
                type="button"
                className="swatch"
                key={name}
                aria-label={name}
                aria-pressed={finish === i}
                onClick={() => setFinish(i)}
                style={{ background: "linear-gradient(145deg," + tint + "," + base + ")" }}
              />
            ))}
          </div>
          <div className="callout" aria-live="polite">
            <strong>
              <span style={{ color: light }}>{number}　</span>
              {title}
            </strong>
            <p>{copy}</p>
          </div>
          <time suppressHydrationWarning>
            本地时间　
            {[now.getHours(), now.getMinutes(), seconds]
              .map((n) => String(n).padStart(2, "0"))
              .join(":")}
          </time>
        </div>
        <div
          className="stage"
          onPointerMove={(event) => {
            if (
              event.pointerType === "touch" ||
              matchMedia("(prefers-reduced-motion: reduce)").matches
            )
              return;
            const rect = event.currentTarget.getBoundingClientRect();
            tilt(
              (event.clientX - rect.left) / rect.width,
              (event.clientY - rect.top) / rect.height,
            );
          }}
          onPointerLeave={() => tilt(0.5, 0.5)}
        >
          <div className="watch">
            <div className="band" />
            <div className="crown" />
            <div className="case" />
            <div className="dial">
              <svg viewBox="0 0 400 400" aria-label="MERIDIAN 机械腕表" role="img">
                {Array.from({ length: 60 }, (_, i) => (
                  <path
                    key={i}
                    transform={"rotate(" + i * 6 + " 200 200)"}
                    d={i % 5 ? "M200 16v8" : "M200 16v24"}
                    stroke={i % 5 ? "#ffffff88" : light}
                    strokeWidth={i % 5 ? 1.5 : 6}
                  />
                ))}
                <path d="M190 16v24" stroke={light} strokeWidth="6" />
                <g fill="white" textAnchor="middle" fontFamily="system-ui">
                  <text x="200" y="112" fontSize="15" letterSpacing="4">
                    MERIDIAN
                  </text>
                  <text x="200" y="132" fontSize="9" letterSpacing="2">
                    AUTOMATIC
                  </text>
                  <text x="67" y="208" fontSize="24">
                    9
                  </text>
                  <text x="333" y="208" fontSize="24">
                    3
                  </text>
                </g>
                <circle cx="200" cy="276" r="50" fill={deep} stroke="#ffffff49" />
                <circle
                  cx="200"
                  cy="276"
                  r="43"
                  fill="none"
                  stroke={light}
                  strokeDasharray="1 3.5"
                  strokeWidth="5"
                />
                <path
                  className="seconds"
                  suppressHydrationWarning
                  transform={`rotate(${seconds * 6} 200 276)`}
                  d="M200 286V236"
                  stroke={light}
                  strokeWidth="3"
                />
                <circle cx="200" cy="276" r="4" fill={light} />
                <g
                  className="hours"
                  suppressHydrationWarning
                  transform={`rotate(${hours * 30} 200 200)`}
                >
                  <path d="M200 208V96" stroke="#121818" strokeWidth="17" />
                  <path d="M200 208V96" stroke="#f2f5f0" strokeWidth="12" />
                </g>
                <g
                  className="minutes"
                  suppressHydrationWarning
                  transform={`rotate(${minutes * 6} 200 200)`}
                >
                  <path d="M200 213V53" stroke="#131918" strokeWidth="10" />
                  <path d="M200 213V53" stroke={light} strokeWidth="6" />
                </g>
                <circle cx="200" cy="200" r="10" stroke="#fff" strokeWidth="3" fill={deep} />
              </svg>
            </div>
            {features.map(([n, text, , left, top], i) => (
              <button
                key={n}
                className="pin"
                style={{ left, top }}
                type="button"
                aria-label={text}
                aria-pressed={feature === i}
                onClick={() => setFeature(i)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="details">
        <span className="micro">DESIGN NOTES / 03</span>
        <h2>从外圈到芯部</h2>
        <div className="parts">
          {features.map(([n, text, description]) => (
            <article key={n}>
              <div className="detailArt" />
              <strong>
                {n}　{text}
              </strong>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
      <footer className="micro">
        MERIDIAN / 01 <span>原创概念腕表 · 交互示例</span>
      </footer>
    </main>
  );
}
