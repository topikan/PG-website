import Link from "next/link";
import { Fragment } from "react";
import Linkify from "./Linkify";
import { authorHref } from "@/lib/href";

/*
  Текст автора со ссылками — только для записей самого автора (новости, его комментарии).
  Понимает:  [слова](/адрес/)  [слова](https://…)  и просто https://… в тексте, а также **жирный текст**.
  Работают только ссылки на этот сайт и на http(s) — никаких javascript: и прочего.
  У чужих комментариев ссылки не превращаются в кнопки (см. Comments).
*/
// в скобках — адрес сайта (/…), внешний https://… или домен без https:// (см. authorHref)
const RE = /\[([^\]\n]{1,200})\]\(((?:\/|https?:\/\/|(?:www\.)?[\p{L}\p{N}-]+\.)[^)\s]{0,500})\)|(https?:\/\/[^\s<>"')\]]{2,500})/gu;

function Links({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  RE.lastIndex = 0;
  while ((m = RE.exec(text))) {
    if (m.index > last) parts.push(<Linkify key={`t${last}`} text={text.slice(last, m.index)} />);
    const label = m[1] ?? m[3];
    let href = m[2] ?? m[3];
    // точка или запятая в конце голой ссылки — это знак препинания, а не часть адреса
    let tail = "";
    if (!m[1]) {
      const t = href.match(/[.,;:!?]+$/);
      if (t) {
        tail = t[0];
        href = href.slice(0, -tail.length);
      }
    }
    const to = authorHref(href);
    if (!to) {
      parts.push(m[0]); // непонятный адрес — оставляем текст как есть
      last = m.index + m[0].length;
      continue;
    }
    href = to.href;
    if (to.internal)
      parts.push(
        <Link key={m.index} href={href} className="rich-link">
          {label}
        </Link>,
      );
    else
      parts.push(
        <a key={m.index} href={href} target="_blank" rel="noopener noreferrer nofollow ugc" className="rich-link">
          {m[1] ? label : href}
        </a>,
      );
    if (tail) parts.push(tail);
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

// **жирный** и ==цветной== — выделения автора; внутри тоже работают ссылки
const MARK = /\*\*([^*\n][^\n]{0,400}?)\*\*|==([^=\n][^\n]{0,400}?)==/g;
export default function AuthorText({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  MARK.lastIndex = 0;
  while ((m = MARK.exec(text))) {
    if (m.index > last) out.push(<Links key={`l${last}`} text={text.slice(last, m.index)} />);
    out.push(
      m[1] !== undefined ? (
        <b key={`b${m.index}`}>
          <Links text={m[1]} />
        </b>
      ) : (
        <span key={`c${m.index}`} className="txt-mark">
          <Links text={m[2]} />
        </span>
      ),
    );
    last = m.index + m[0].length;
  }
  if (!out.length) return <Links text={text} />;
  out.push(<Links key={`l${last}`} text={text.slice(last)} />);
  return <>{out}</>;
}
