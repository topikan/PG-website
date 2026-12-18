"use client";

import { useState } from "react";
import { adminRequisites } from "@/lib/adminData";
import { siteLinks, sitePages, useSiteVersion } from "@/lib/site";
import { IconCard, IconCheck, IconCopy, IconGift, IconWallet, LinkIco } from "./Icons";
import Rich from "./Rich";
import Points from "./sub/Points";
import { YooCardHint } from "./sub/Subscribe";

/*
  Разовые донаты автору, сумма — любая (просьба автора, 16.12.2026).
  Мир — ЮMoney и карта Альфа-Банка: реквизиты берутся из админки; на тестовом адресе их нет.
  Остальные — Tribute (ссылка из админки) и ссылки из «Контакты и ссылки» → донаты.
*/
// inModal — внутри окна «Разовый донат»: заголовок даёт само окно
export default function Donate({ inModal = false }: { inModal?: boolean }) {
  useSiteVersion();
  const req = adminRequisites();
  const world = siteLinks().donate;
  const c = sitePages().contacts;
  const pay = sitePages().pay;
  const mir = [
    { id: "yoomoney", name: "ЮMoney", label: "Номер кошелька", value: req.yoomoney?.trim() || "", ico: <IconWallet size={22} /> },
    { id: "card", name: "Карта Альфа-Банка", label: "Номер карты", value: req.card?.trim() || "", ico: <IconCard size={22} /> },
  ];
  return (
    <section className={`donate ${inModal ? "donate--modal" : ""}`} id={inModal ? undefined : "donate"} aria-labelledby={inModal ? undefined : "donate-h"}>
      {!inModal && (
        <h2 id="donate-h" className="donate__h">
          <IconGift size={24} /> {c.donateTitle || "Поддержать автора"}
        </h2>
      )}
      {c.donateLead && (
        <div className="donate__lead">
          <Rich text={c.donateLead} />
        </div>
      )}
      <div className="donate__cols">
        <div className="donate__col">
          <h3>{pay.mirHead}</h3>
          <Points text={pay.donMirPoints} />
          {mir.map((m) => (
            <div key={m.id} className="dway guard-off">
              <span className="dway__ico">{m.ico}</span>
              <span className="dway__txt">
                <b>{m.name}</b>
                {m.value ? (
                  <span className="dway__val">
                    {m.label}: <span>{m.value}</span>
                  </span>
                ) : (
                  <small>Реквизиты появятся после запуска сайта</small>
                )}
              </span>
              {m.value && <Copy value={m.value} />}
            </div>
          ))}
          {mir[0].value && <YooCardHint link={req.yoomoneyLink} />}
          <div className="payimp">
            <b className="payimp__h">Важно для этого способа!</b>
            <Rich text={pay.donMir} />
          </div>
        </div>
        <div className="donate__col">
          <h3>{pay.otherHead}</h3>
          <Points text={pay.donOtherPoints} />
          {req.tributeDonate ? (
            <a href={req.tributeDonate} target="_blank" rel="noopener noreferrer" className="sbtn sbtn--tribute donate__tribute">
              Tribute
            </a>
          ) : (
            <p className="donate__soon">Ссылка на Tribute появится после запуска сайта</p>
          )}
          {world.map((d) => (
            <a key={d.id} href={d.href} target="_blank" rel="noopener noreferrer" className="dway dway--link">
              <span className="dway__ico">
                <LinkIco icon={d.icon} />
              </span>
              <span className="dway__txt">
                <b>{d.name}</b>
                <small>{d.text}</small>
              </span>
              <span className="dway__go" aria-hidden>
                →
              </span>
            </a>
          ))}
          <div className="payimp">
            <b className="payimp__h">Важно для этого способа!</b>
            <Rich text={pay.donTribute} />
          </div>
        </div>
      </div>
      {pay.safe && (
        <div className="paysafe">
          <Rich text={pay.safe} />
        </div>
      )}
    </section>
  );
}

function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`copy ${done ? "is-done" : ""}`}
      aria-label="Скопировать"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.replace(/\s/g, ""));
        } catch {}
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? <IconCheck size={16} /> : <IconCopy size={16} />}
      <span className="copy__txt">{done ? "Скопировано" : "Копировать"}</span>
    </button>
  );
}
