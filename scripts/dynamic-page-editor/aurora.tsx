/// <reference types="react" />
declare const React: {
  useRef<T>(v: null): { current: T | null };
  useEffect(f: () => () => void, d: unknown[]): void;
};
export default function Story() {
  const stage = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const el = stage.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function update() {
      frame = 0;
      const t = Math.max(
        0,
        Math.min(1, -el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - innerHeight)),
      );
      el.style.setProperty("--spin", reduced.matches ? "0deg" : t * 145 - 24 + "deg");
      el.style.setProperty("--tilt", reduced.matches ? "0deg" : Math.sin(t * Math.PI) * 68 + "deg");
      el.style.setProperty(
        "--scale",
        String(reduced.matches ? 1 : 1 + Math.sin(t * Math.PI) * 0.24),
      );
      el.style.setProperty("--hue", String(188 + t * 94));
      el.style.setProperty("--glow", String(0.2 + t * 0.65));
    }
    const draw = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", draw, { passive: true });
    addEventListener("resize", draw);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", draw);
      removeEventListener("resize", draw);
    };
  }, []);
  const cards = [
    ["01 / FORM", "一束光的形状。", "一体成型的悬浮灯环，轻轻落在桌面上。"],
    ["02 / OPTICS", "让光，慢下来。", "72 道微棱镜，把每一次呼吸折成柔和的光晕。"],
    ["03 / DUSK", "留一盏暮色。", "从冰川蓝到紫罗兰，晚安模式随夜色渐变。"],
  ];
  return (
    <main style={{ background: "#08090e", color: "#f6f6fc", overflow: "clip" }}>
      <section ref={stage} style={{ height: "330svh", position: "relative" }}>
        <div
          className="sticky top-0 flex flex-col items-center justify-center"
          style={{
            height: "100svh",
            background:
              "radial-gradient(ellipse at 52% 42%,hsl(var(--hue) 55% 18%),transparent 63%)",
          }}
        >
          <div
            className="absolute flex justify-between uppercase"
            style={{ top: "5%", width: "86%", fontSize: 11, letterSpacing: 3 }}
          >
            <strong>ORBIT / 01</strong>
            <span>CONCEPT</span>
          </div>
          <div
            style={{
              position: "absolute",
              top: "13%",
              letterSpacing: "-.075em",
              fontSize: "clamp(48px,14vw,165px)",
              fontWeight: 700,
              color: "#ffffff24",
            }}
          >
            AURORA
          </div>
          <div
            style={{
              position: "absolute",
              top: "21%",
              width: "min(64vw,49svh)",
              aspectRatio: "1",
              perspective: 900,
            }}
          >
            <div
              className="relative rounded-full"
              style={{
                width: "100%",
                height: "100%",
                transform: "scale(var(--scale)) rotateX(var(--tilt)) rotateZ(var(--spin))",
                background:
                  "conic-gradient(#626673,#f4fcff 14%,#363948 32%,#b8bcc6,#10121e 58%,#8e94a0 76%,#f7ffff 88%,#626673)",
                boxShadow: "0 12px 2px #1b1c25,0 15px 1px #626677,0 45px 90px #0009",
              }}
            >
              <div
                className="absolute rounded-full"
                style={{
                  inset: "4%",
                  background:
                    "repeating-conic-gradient(#fff5 0deg 1deg,transparent 1deg 5deg),hsl(var(--hue) 80% 67%)",
                  boxShadow: "0 0 80px hsl(var(--hue) 100% 64% / var(--glow)),inset 0 0 25px white",
                }}
              />
              <div
                className="absolute rounded-full"
                style={{
                  inset: "12%",
                  background: "radial-gradient(ellipse at 38% 35%,#313543,#090a11 68%)",
                  border: "3px solid #d9e7fc",
                  boxShadow: "0 0 35px white,inset 0 0 35px hsl(var(--hue) 80% 60%)",
                }}
              />
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{ letterSpacing: 5, fontSize: 11 }}
              >
                O / 01
              </div>
            </div>
          </div>
        </div>
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {cards.map(([num, title, desc], i) => (
            <div
              key={num}
              className="flex flex-col justify-end"
              style={{
                height: i ? "115svh" : "100svh",
                padding: "0 7% 6svh",
                background: "linear-gradient(transparent 65%,#060711cc)",
              }}
            >
              <span style={{ color: "#8fdbff", letterSpacing: 3, fontSize: 11 }}>{num}</span>
              <h2
                style={{
                  fontSize: "clamp(24px,5vw,64px)",
                  letterSpacing: "-.04em",
                  marginBlock: "1svh",
                }}
              >
                {title}
              </h2>
              <p style={{ fontSize: "clamp(12px,1.7vw,18px)", color: "#bfc5d3" }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>
      <footer
        className="text-center"
        style={{ padding: "14svh 5%", background: "#f1f0f7", color: "#14151a" }}
      >
        <b>AURORA / 01</b>
        <p style={{ marginTop: 10, fontSize: 13 }}>虚构概念灯具 · 仅供交互演示</p>
      </footer>
    </main>
  );
}
