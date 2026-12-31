/// <reference types="react" />
declare const React: { useState<T>(value: T): [T, (value: T) => void] };
const notes = [
  ["前调", "青柑", "微苦的果皮在指尖裂开，留下清亮的柑橘气息。", "#f0e9c7", "#b99c34", "CITRUS"],
  ["中调", "晚香玉", "夜色柔和下来，白花的奶香慢慢浮现。", "#f5dfd7", "#b46a54", "TUBEROSE"],
  ["尾调", "雪松", "木纹里的温暖与干燥，像日光晒过的旧书页。", "#e0e6d7", "#657654", "CEDAR"],
];
const style = `
.folio{color:#282b23;background:var(--paper);font:16px/1.8 Georgia,serif;transition:background .7s;overflow:clip}
.folio header,.folio footer{margin-inline:6%;display:flex;justify-content:space-between;align-items:center;padding:23px 0;border-bottom:1px solid #37392d44;font:12px/1.6 monospace;letter-spacing:.14em}
.folio .spread{display:grid;align-items:center;grid-template-columns:1fr 1fr;gap:6%;padding:6%;min-height:85svh}
.folio h1{font:italic 400 clamp(66px,11vw,192px)/1 Georgia,serif;letter-spacing:-.07em;margin:0 0 28px}
.folio h2{font:400 clamp(25px,2.8vw,52px)/1.5 Georgia,serif}
.folio p{max-width:30em;letter-spacing:.06em;font-size:16px}
.folio nav{display:flex;gap:10px;margin:32px 0}
.folio button{color:inherit;background:transparent;cursor:pointer;padding:12px 21px;min-height:46px;border:1px solid #24262177;border-radius:99px;font-size:15px}
.folio button[aria-pressed=true]{color:var(--paper);background:#242621}
.folio .photo{position:relative;display:grid;place-items:center;aspect-ratio:4/5;border-radius:50% 50% 4px 4px;background:linear-gradient(124deg,#fdf8ea 20%,var(--ink) 135%);isolation:isolate;overflow:hidden}
.folio .photo:after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,#fff0 32%,#fff5 41%,#fff0 52%);animation:shine 9s ease-in-out infinite alternate;pointer-events:none}
@keyframes shine{from{transform:translateX(-45%)}to{transform:translateX(45%)}}
.folio .flask{width:47%;aspect-ratio:.82;position:relative;top:9%;border:3px solid #fff9;border-radius:12% 12% 8% 8%;background:linear-gradient(90deg,#59482a44,transparent 14%,#fff5 35%,transparent 86%,#65482544),linear-gradient(transparent 17%,var(--ink) 18%,#ffffff33);box-shadow:inset 0 -12px 10px #fff9,inset 0 0 16px #644a25aa,18px 32px 32px #322a1544;display:grid;place-items:center}
.folio .flask:before{content:"";position:absolute;left:26%;width:48%;height:24%;bottom:100%;border-radius:6px;background:repeating-linear-gradient(90deg,#0003 0 1px,transparent 1px 4px),linear-gradient(90deg,#151912,#54564a,#181b15 86%);box-shadow:0 5px 0 #ba9958}
.folio .label{width:78%;background:#fbf7eb;text-align:center;padding:15% 0;box-shadow:0 3px 8px #201a1222;font:italic clamp(24px,4vw,72px)/1 Georgia,serif}
.folio small{display:block;font:10px/1.5 monospace;letter-spacing:.18em;margin-top:12px}
.folio .leaf{position:absolute;bottom:6%;left:-10%;width:77%;height:28%;border-radius:100% 0;background:repeating-linear-gradient(22deg,transparent 0 5px,#ffffff1c 6px 7px),linear-gradient(155deg,#494c21,#828b59 49%,#393d1e 50%,#686d3d);transform:rotate(-36deg);transform-origin:0 100%;z-index:-1}
.folio .leaf.right{left:61%;bottom:-6%;transform:rotate(-25deg)}
.folio .index{display:grid;grid-template-columns:repeat(3,1fr);background:#fffaf0;padding:7% 6%;gap:5%}
.folio article{border-top:1px solid #34382f66;padding-top:18px}
@keyframes leaf{to{transform:rotate(-57deg)}}
@supports(animation-timeline:view()){.folio .leaf{animation:leaf linear both;animation-timeline:view();animation-range:cover 20% cover 100%}}
@media(max-width:740px){.folio .spread,.folio .index{grid-template-columns:1fr;gap:26px;padding:30px 6%}.folio .photo{grid-row:1;aspect-ratio:1}.folio .flask{width:42%}.folio nav{margin:18px 0}.folio button{padding-inline:16px}.folio .label{font-size:8vw}.folio h1{margin-bottom:12px}}
@media(prefers-reduced-motion:reduce){.folio,.folio *,.folio *:after{animation:none!important;transition:none!important}}
`;
export default function Folio() {
  const [current, choose] = React.useState(0);
  const [phase, note, text, paper, ink, latin] = notes[current];
  return (
    <main className="folio" style={{ "--paper": paper, "--ink": ink } as React.CSSProperties}>
      <style>{style}</style>
      <header>
        <strong>F / 03</strong>
        <span>EAU DE PARFUM</span>
      </header>
      <section className="spread">
        <div>
          <h1>Folio</h1>
          <p>一支香，三段记忆。轻触不同香调，翻开下一页。</p>
          <nav aria-label="香调">
            {notes.map(([name], i) => (
              <button
                type="button"
                key={name}
                aria-pressed={i === current}
                onClick={() => choose(i)}
              >
                {name}
              </button>
            ))}
          </nav>
          <div aria-live="polite">
            <h2>
              {phase} · {note}
            </h2>
            <p>{text}</p>
          </div>
        </div>
        <div className="photo" aria-hidden="true">
          <i className="leaf" />
          <i className="leaf right" />
          <div className="flask">
            <div className="label">
              Folio<small>{latin}</small>
            </div>
          </div>
        </div>
      </section>
      <section className="index">
        {notes.map(([name, material, desc, , , code], i) => (
          <article key={name}>
            <small>
              0{i + 1} / {code}
            </small>
            <h2>{material}</h2>
            <p>{desc}</p>
          </article>
        ))}
      </section>
      <footer>
        FOLIO · 50 ML<span>概念香氛</span>
      </footer>
    </main>
  );
}
