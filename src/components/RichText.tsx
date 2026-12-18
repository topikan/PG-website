import Link from "next/link";
import { Fragment } from "react";
import Linkify from "./Linkify";

// Абзац со ссылками вида [слова](/адрес/) — так автор отмечает ссылки в описаниях
export default function RichText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  const re = /\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)/g; // только адреса этого сайта (не //чужой-сайт)
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(<Linkify key={`t${last}`} text={text.slice(last, m.index)} />);
    parts.push(
      <Link key={m.index} href={m[2]} className="rich-link">
        {m[1]}
      </Link>,
    );
    last = m.index + m[0].length;
  }
  parts.push(<Linkify key={`t${last}`} text={text.slice(last)} />);
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </>
  );
}
