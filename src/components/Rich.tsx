import { Fragment } from "react";
import AuthorText from "./AuthorText";
import { withPrices } from "@/lib/site";

/*
  Текст из админки: абзацы через пустую строку, **жирный**, список строками «- …»,
  ссылки [слова](/адрес/) и https://… (через AuthorText — только безопасные адреса),
  {месяц}/{год} — цена подписки. Абзац целиком в ** ** — выделенный (белый, жирный).
*/
function Inline({ text }: { text: string }) {
  const parts = text.split(/\*\*([^*]+?)\*\*/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <b key={i}>
            <AuthorText text={p} />
          </b>
        ) : (
          <AuthorText key={i} text={p} />
        ),
      )}
    </>
  );
}

function Lines({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          <Inline text={l} />
        </Fragment>
      ))}
    </>
  );
}

export default function Rich({ text, pClass, keyClass = "rich-key" }: { text: string; pClass?: string; keyClass?: string }) {
  const blocks = withPrices(text)
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n").map((l) => l.trim());
        if (lines.every((l) => /^[-•]\s+/.test(l)))
          return (
            <ul key={i} className="rich-list">
              {lines.map((l, k) => (
                <li key={k}>
                  <Inline text={l.replace(/^[-•]\s+/, "")} />
                </li>
              ))}
            </ul>
          );
        const whole = /^\*\*[^*]+\*\*$/.test(b);
        return (
          <p key={i} className={[pClass, whole ? keyClass : ""].filter(Boolean).join(" ") || undefined}>
            {whole ? <Lines text={b.slice(2, -2)} /> : <Lines text={b} />}
          </p>
        );
      })}
    </>
  );
}
