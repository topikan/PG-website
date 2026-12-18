import { Fragment } from "react";

/*
  Почта и голые https://… в обычном тексте становятся кликабельными
  (текст глав, описания книг). Только mailto: и http(s) — ничего другого.
*/
const RE = /([A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24})|(https?:\/\/[^\s<>"')\]]{2,500})/g;

export default function Linkify({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  RE.lastIndex = 0;
  while ((m = RE.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    let s = m[0];
    let tail = "";
    const t = s.match(/[.,;:!?]+$/);
    if (t) {
      tail = t[0];
      s = s.slice(0, -tail.length);
    }
    parts.push(
      m[1] ? (
        <a key={m.index} href={`mailto:${s}`} className="rich-link">
          {s}
        </a>
      ) : (
        <a key={m.index} href={s} target="_blank" rel="noopener noreferrer nofollow" className="rich-link">
          {s}
        </a>
      ),
    );
    if (tail) parts.push(tail);
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </>
  );
}
