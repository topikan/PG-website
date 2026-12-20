import Link from "next/link";
import { Fragment } from "react";
import Linkify from "./Linkify";
import { authorHref } from "@/lib/href";

// Абзац со ссылками вида [слова](/адрес/) — так автор отмечает ссылки в описаниях
export default function RichText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  // адреса этого сайта (/…), внешние https://… и домены без https:// (см. authorHref)
  const re = /\[([^\]]+)\]\(((?:\/(?!\/)|https?:\/\/|(?:www\.)?[\p{L}\p{N}-]+\.)[^)\s]*)\)/gu;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(<Linkify key={`t${last}`} text={text.slice(last, m.index)} />);
    const to = authorHref(m[2]);
    parts.push(
      !to ? (
        m[0]
      ) : to.internal ? (
        <Link key={m.index} href={to.href} className="rich-link">
          {m[1]}
        </Link>
      ) : (
        <a key={m.index} href={to.href} target="_blank" rel="noopener noreferrer nofollow" className="rich-link">
          {m[1]}
        </a>
      ),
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
