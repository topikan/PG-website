"use client";

/*
  «Страницы» в админке: тексты «Обо мне», FAQ, подписки, контактов, документов; ссылки (контакты, каналы, донаты);
  благодарности. Каждый раздел — черновик: правки видны на сайте только после «Сохранить».
  «Вернуть как было» — встроенные тексты (как при запуске сайта).
*/
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { ICON_NAMES, LINK_ICONS, type Helper, type LinkItem, type Links, type Pages, type QA, type Sec, type Thanks } from "@/data/pages";
import { resizeImage } from "@/lib/image";
import { saveLinks, savePages, saveShopInfo, saveThanks, siteLinksAll, sitePages, siteShop, siteThanks, type ShopInfo } from "@/lib/site";
import { asset } from "@/lib/asset";
import { isMedia, mediaSrc, storePut, type StoreKey } from "@/lib/store";
import { IconUpload, LinkIco } from "../Icons";

export const RICH_HINT =
  "Абзацы — через пустую строку. **Жирный текст**. ==Другим цветом== (как в ЭСЗ). Строки, начинающиеся с \"- \", — список. Ссылки: [слова](/faq/) на страницу сайта или [слова](https://…). {месяц} и {год} — подставится цена подписки, {дней} — за сколько дней напоминаем о продлении (например, \"5 дней\").";

// подсказка про вставки — для полей, где разметки нет, а вставки работают
export const VARS_HINT = "Можно писать {месяц} и {год} — подставится цена подписки, {дней} — за сколько дней напоминаем о продлении (например, \"5 дней\").";

// есть ли несохранённые правки (чтобы не потерять их при переключении разделов)
let unsaved = false;
export const hasUnsaved = () => unsaved;
const leaveOk = () => !unsaved || confirm("Есть несохранённые изменения. Уйти без сохранения?");

const TABS = [
  ["about", "Обо мне"],
  ["faq", "FAQ"],
  ["sub", "Подписка"],
  ["links", "Контакты и ссылки"],
  ["thanks", "Благодарности"],
  ["docs", "Документы"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function PagesEditor() {
  const [tab, setTab] = useState<Tab>("about");
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (unsaved) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      unsaved = false;
    };
  }, []);
  return (
    <section className="cab__sec aed ped">
      <div className="adm__head">
        <h2 className="cab__h">Страницы</h2>
      </div>
      <div className="adm__filters" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => tab !== id && leaveOk() && ((unsaved = false), setTab(id))}>
            {label}
          </button>
        ))}
      </div>
      {tab === "about" && <AboutEd />}
      {tab === "faq" && <FaqEd />}
      {tab === "sub" && <SubEd />}
      {tab === "links" && <LinksEd />}
      {tab === "thanks" && <ThanksEd />}
      {tab === "docs" && <DocsEd />}
    </section>
  );
}

// ---------- общее ----------

function useDraft<T>(load: () => T, save: (v: T) => Promise<boolean>, key: StoreKey) {
  const [base, setBase] = useState<T>(load);
  const [d, setD] = useState<T>(base);
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle");
  const dirty = JSON.stringify(d) !== JSON.stringify(base);
  useEffect(() => {
    unsaved = dirty;
  }, [dirty]);
  const fresh = () => {
    const v = load();
    setBase(v);
    setD(v);
  };
  return {
    d,
    set: (v: T) => {
      setD(v);
      setState("idle");
    },
    dirty,
    state,
    save: async () => {
      setState("busy");
      const ok = await save(d);
      if (ok) {
        fresh();
        setState("ok");
      } else setState("idle");
    },
    undo: () => setD(base),
    reset: async () => {
      if (!confirm("Вернуть встроенные тексты, как было при запуске сайта? Ваши правки в этом разделе пропадут.")) return;
      setState("busy");
      await storePut(key, null);
      fresh();
      setState("idle");
    },
  };
}

type Bar = { dirty: boolean; state: string; save: () => unknown; undo: () => void; reset: () => unknown };
function SaveBar({ dr, view }: { dr: Bar; view?: string }) {
  return (
    <div className="ped__bar">
      <button className="btn btn--red" disabled={!dr.dirty || dr.state === "busy"} onClick={() => void dr.save()}>
        {dr.state === "busy" ? "Сохраняю…" : dr.state === "ok" && !dr.dirty ? "Сохранено" : "Сохранить"}
      </button>
      {dr.dirty && (
        <button className="btn btn--ghost btn--sm" onClick={dr.undo}>
          Отменить правки
        </button>
      )}
      {view && (
        <Link href={view} target="_blank" className="btn btn--ghost btn--sm">
          Открыть на сайте
        </Link>
      )}
      <button className="ped__reset" onClick={() => void dr.reset()}>
        Вернуть встроенные тексты
      </button>
    </div>
  );
}

function F({
  label,
  value,
  onChange,
  rows,
  max = 300,
  hint,
  ph,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  max?: number;
  hint?: string;
  ph?: string;
}) {
  return (
    <label className="field aed__f">
      <span className="field__label">{label}</span>
      {rows ? (
        <textarea value={value} rows={rows} maxLength={max} placeholder={ph} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={value} maxLength={max} placeholder={ph} onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}

// список с порядком: ↑ ↓, раскрыть, удалить, добавить
function Items<T>({
  list,
  onChange,
  title,
  sub,
  render,
  make,
  addLabel,
  max = 100,
  off,
}: {
  list: T[];
  onChange: (l: T[]) => void;
  title: (x: T, i: number) => string;
  sub?: (x: T) => string;
  render: (x: T, set: (x: T) => void) => React.ReactNode;
  make: () => T;
  addLabel: string;
  max?: number;
  off?: (x: T) => boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const move = (i: number, d: number) => {
    const n = [...list];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    onChange(n);
    if (open === i) setOpen(i + d);
    else if (open === i + d) setOpen(i);
  };
  return (
    <>
      <ol className="alist ped__list">
        {list.map((x, i) => (
          <Fragment key={i}>
            <li className={`${open === i ? "is-editing" : ""} ${off?.(x) ? "is-off" : ""}`}>
              <span className="ped__num">{i + 1}</span>
              <span className="alist__text">
                <b>{title(x, i) || "Без названия"}</b>
                {sub && <small>{sub(x)}</small>}
              </span>
              <span className="alist__btns">
                <button disabled={i === 0} onClick={() => move(i, -1)} aria-label="Выше">
                  ↑
                </button>
                <button disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Ниже">
                  ↓
                </button>
                <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                  {open === i ? "Свернуть" : "Изменить"}
                </button>
                <button
                  className="is-danger"
                  onClick={() => {
                    if (!confirm(`Удалить "${title(x, i) || "без названия"}"?`)) return;
                    onChange(list.filter((_, k) => k !== i));
                    setOpen(null);
                  }}
                >
                  Удалить
                </button>
              </span>
            </li>
            {open === i && (
              <li className="alist__form">
                <div className="aform">{render(x, (v) => onChange(list.map((y, k) => (k === i ? v : y))))}</div>
              </li>
            )}
          </Fragment>
        ))}
      </ol>
      {list.length < max && (
        <button
          className="btn btn--ghost btn--sm ped__add"
          onClick={() => {
            onChange([...list, make()]);
            setOpen(list.length);
          }}
        >
          + {addLabel}
        </button>
      )}
    </>
  );
}

function Photo({ value, onChange, w, h, crop, round }: { value?: string; onChange: (v: string) => void; w: number; h: number; crop: boolean; round?: boolean }) {
  const [err, setErr] = useState<string | null>(null);
  const src = value ? (value.startsWith("data:") ? value : isMedia(value) ? mediaSrc(value) : asset(value)) : "";
  return (
    <div className="aimg">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" style={round ? { borderRadius: "50%", width: 64, height: 64, objectFit: "cover" } : undefined} />
      ) : (
        <span className="aimg__ph">нет</span>
      )}
      <div className="aimg__btns">
        <label className="btn btn--ghost btn--sm">
          <IconUpload size={16} /> {src ? "Заменить" : "Загрузить"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                setErr(null);
                onChange(await resizeImage(f, w, h, crop));
              } catch (x) {
                setErr((x as Error).message);
              }
            }}
          />
        </label>
        {src && (
          <button type="button" className="ways__btn" onClick={() => onChange("")}>
            Убрать
          </button>
        )}
      </div>
      {err && <div className="field__err">{err}</div>}
    </div>
  );
}

const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// ---------- Обо мне ----------
function AboutEd() {
  const dr = useDraft<Pages>(sitePages, savePages, "pages");
  const a = dr.d.about;
  const set = (p: Partial<Pages["about"]>) => dr.set({ ...dr.d, about: { ...a, ...p } });
  return (
    <>
      <div className="field aed__f">
        <span className="field__label">Фото</span>
        <Photo value={a.photo} onChange={(v) => set({ photo: v })} w={900} h={1200} crop={false} />
      </div>
      <F label="Заголовок (имя)" value={a.title} onChange={(v) => set({ title: v })} max={120} />
      <F label="Вступление (рядом с фото)" value={a.lead} onChange={(v) => set({ lead: v })} rows={8} max={20000} hint={RICH_HINT} />
      <h3 className="cab__sub-h">Разделы</h3>
      <Items<Sec>
        list={a.sections}
        onChange={(sections) => set({ sections })}
        title={(x) => x.h}
        sub={(x) => (x.accent ? "выделенный раздел" : `${x.body.length} знаков`)}
        make={() => ({ h: "Новый раздел", body: "" })}
        addLabel="Добавить раздел"
        max={40}
        render={(x, s) => <SecFields x={x} s={s} accent />}
      />
      <F label="Совет со значком наушников (после второго раздела; пусто — не показывать)" value={a.tip} onChange={(v) => set({ tip: v })} max={300} />
      <F label="Строка в конце страницы" value={a.bye} onChange={(v) => set({ bye: v })} max={500} />
      <F label="Заголовок над ссылками на каналы" value={a.channelsTitle} onChange={(v) => set({ channelsTitle: v })} max={120} hint="Сами каналы — во вкладке &quot;Контакты и ссылки&quot;" />
      <SaveBar dr={dr} view="/about/" />
    </>
  );
}

function SecFields({ x, s, accent }: { x: Sec; s: (x: Sec) => void; accent?: boolean }) {
  return (
    <>
      <F label="Заголовок" value={x.h} onChange={(h) => s({ ...x, h })} max={200} />
      <F label="Текст" value={x.body} onChange={(body) => s({ ...x, body })} rows={10} max={50000} hint={RICH_HINT} />
      {accent && (
        <label className="check">
          <input type="checkbox" checked={!!x.accent} onChange={(e) => s({ ...x, accent: e.target.checked || undefined })} />
          <span>Выделить раздел красным (как &quot;О публикациях и правилах&quot;)</span>
        </label>
      )}
    </>
  );
}

// ---------- FAQ ----------
function QAList({ list, onChange, withId }: { list: QA[]; onChange: (l: QA[]) => void; withId?: boolean }) {
  return (
    <Items<QA>
      list={list}
      onChange={onChange}
      title={(x) => x.q}
      sub={(x) => (withId ? `ссылка: /faq/#${x.id}` : `${x.a.length} знаков`)}
      make={() => ({ id: newId("q"), q: "", a: "" })}
      addLabel="Добавить вопрос"
      max={200}
      render={(x, s) => (
        <>
          <F label="Вопрос" value={x.q} onChange={(q) => s({ ...x, q })} max={300} />
          <F label="Ответ" value={x.a} onChange={(a) => s({ ...x, a })} rows={8} max={20000} hint={RICH_HINT} />
        </>
      )}
    />
  );
}

function FaqEd() {
  const dr = useDraft<Pages>(sitePages, savePages, "pages");
  return (
    <>
      <p className="cab__hint">
        Вопросы показываются в две колонки в этом порядке. У каждого вопроса свой адрес — на него можно сослаться, например [что такое аудиофильмы](/faq/#audiofilm).
        Пустые вопросы не сохраняются.
      </p>
      <QAList list={dr.d.faq} onChange={(faq) => dr.set({ ...dr.d, faq })} withId />
      <SaveBar dr={dr} view="/faq/" />
    </>
  );
}

// ---------- Подписка ----------
function SubEd() {
  const dr = useDraft<Pages>(sitePages, savePages, "pages");
  const s = dr.d.sub;
  const set = (p: Partial<Pages["sub"]>) => dr.set({ ...dr.d, sub: { ...s, ...p } });
  return (
    <>
      <p className="cab__hint">
        Цена подписки и срок напоминания о продлении меняются во вкладке &quot;Настройки&quot;. Во всех текстах этой вкладки можно писать вставки:{" "}
        <b>{"{месяц}"}</b> и <b>{"{год}"}</b> — подставится цена подписки (например, &quot;3$&quot;), <b>{"{дней}"}</b> — за сколько дней напоминаем о продлении
        (например, &quot;5 дней&quot;). Поменяете цену или срок в настройках — тексты обновятся сами.
      </p>
      <F label="Заголовок на странице подписки" value={s.title} onChange={(title) => set({ title })} max={120} hint="Под ним крупно — цена за месяц" />
      <F
        label="Что даёт подписка (каждый пункт с новой строки)"
        value={s.perks.join("\n")}
        onChange={(v) => set({ perks: v.split("\n") })}
        rows={5}
        max={3000}
        hint={VARS_HINT}
      />
      <F label="Текст на баннере подписки (на главной)" value={s.home} onChange={(home) => set({ home })} rows={2} max={400} hint={VARS_HINT} />
      <h3 className="cab__sub-h">Частые вопросы на странице подписки</h3>
      <QAList list={s.faq} onChange={(faq) => set({ faq })} />
      <h3 className="cab__sub-h">Способы оплаты — тексты</h3>
      <p className="cab__hint">
        Номера кошелька и карты, ссылки Tribute — во вкладке &quot;Настройки&quot; → &quot;Реквизиты для оплаты&quot;. Пункты — каждый с новой строки. В текстах &quot;Важно&quot; абзацы — через пустую строку, **жирный** — в двух звёздочках, вставки {"{месяц}"}, {"{год}"} и {"{дней}"} тоже работают.
      </p>
      {(() => {
        const p = dr.d.pay;
        const sp = (x: Partial<Pages["pay"]>) => dr.set({ ...dr.d, pay: { ...p, ...x } });
        return (
          <>
            <F label="Заголовок: Мир и Белкарт" value={p.mirHead} onChange={(mirHead) => sp({ mirHead })} max={200} />
            <F label="Заголовок: все остальные" value={p.otherHead} onChange={(otherHead) => sp({ otherHead })} max={200} />
            <F label="Подписка, Мир и Белкарт — пункты" value={p.subMirPoints} onChange={(subMirPoints) => sp({ subMirPoints })} rows={3} max={2000} />
            <F label="Подписка, Мир и Белкарт — &quot;Важно для этого способа!&quot;" value={p.subMir} onChange={(subMir) => sp({ subMir })} rows={8} max={6000} />
            <F label="Подписка, Tribute — пункты" value={p.subOtherPoints} onChange={(subOtherPoints) => sp({ subOtherPoints })} rows={3} max={2000} />
            <F label="Подписка, Tribute — &quot;Важно для этого способа!&quot;" value={p.subTribute} onChange={(subTribute) => sp({ subTribute })} rows={8} max={6000} />
            <F label="Донат, Мир и Белкарт — пункты" value={p.donMirPoints} onChange={(donMirPoints) => sp({ donMirPoints })} rows={3} max={2000} />
            <F label="Донат, Мир и Белкарт — &quot;Важно для этого способа!&quot;" value={p.donMir} onChange={(donMir) => sp({ donMir })} rows={5} max={6000} />
            <F label="Донат, Tribute — пункты" value={p.donOtherPoints} onChange={(donOtherPoints) => sp({ donOtherPoints })} rows={4} max={2000} />
            <F label="Донат, Tribute — &quot;Важно для этого способа!&quot;" value={p.donTribute} onChange={(donTribute) => sp({ donTribute })} rows={5} max={6000} />
            <F label="Общий блок внизу (подписка и донат)" value={p.safe} onChange={(safe) => sp({ safe })} rows={3} max={2000} />
          </>
        );
      })()}
      <h3 className="cab__sub-h">Письмо-благодарность подписчику</h3>
      <p className="cab__hint">
        Уходит на почту подписчика, когда вы подтверждаете его оплату. Вместо {"{ник}"} подставится ник, вместо {"{до}"} — дата окончания подписки, вместо {"{срок}"} — &quot;1 месяц&quot; или &quot;год&quot;. Перед текстом
        будет &quot;Здравствуйте, ник!&quot;, после — кнопка &quot;Перейти на сайт&quot;.
      </p>
      <F label="Тема письма" value={dr.d.mail.subject} onChange={(subject) => dr.set({ ...dr.d, mail: { ...dr.d.mail, subject } })} max={200} />
      <F label="Заголовок в письме" value={dr.d.mail.title} onChange={(title) => dr.set({ ...dr.d, mail: { ...dr.d.mail, title } })} max={200} />
      <F label="Текст письма" value={dr.d.mail.text} onChange={(text) => dr.set({ ...dr.d, mail: { ...dr.d.mail, text } })} rows={9} max={8000} hint="Абзацы — через пустую строку. Разметка и ссылки в письме не работают — только текст." />
      <SaveBar dr={dr} view="/subscribe/" />
    </>
  );
}

// ---------- Документы ----------
function DocsEd() {
  const dr = useDraft<Pages>(sitePages, savePages, "pages");
  const doc = (k: "privacy" | "terms", title: string, href: string) => {
    const v = dr.d[k];
    const set = (p: Partial<Pages["privacy"]>) => dr.set({ ...dr.d, [k]: { ...v, ...p } });
    return (
      <div className="ped__doc">
        <h3 className="cab__sub-h">
          {title} · <Link href={href} target="_blank">открыть</Link>
        </h3>
        <F label="Дата редакции (по желанию)" value={v.updated} onChange={(updated) => set({ updated })} max={40} ph="17.12.2026" />
        <Items<Sec>
          list={v.secs}
          onChange={(secs) => set({ secs })}
          title={(x) => x.h}
          make={() => ({ h: "", body: "" })}
          addLabel="Добавить пункт"
          max={60}
          render={(x, s) => <SecFields x={x} s={s} />}
        />
      </div>
    );
  };
  return (
    <>
      <p className="adm__warn">Это юридические тексты. Перед запуском их стоит показать юристу.</p>
      {doc("privacy", "Политика конфиденциальности", "/privacy/")}
      {doc("terms", "Пользовательское соглашение", "/terms/")}
      <SaveBar dr={dr} />
    </>
  );
}

// ---------- Контакты и ссылки ----------
const HREF_OK = /^(https:\/\/[^\s"'<>]{3,800}|mailto:[^\s@"'<>]{1,64}@[^\s"'<>]{3,200})$/;
const EMAIL_OK = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>"]{2,24}$/;

function LinkList({ list, onChange, addLabel, kind }: { list: LinkItem[]; onChange: (l: LinkItem[]) => void; addLabel: string; kind: string }) {
  return (
    <Items<LinkItem>
      list={list}
      onChange={onChange}
      title={(x) => x.name || x.handle}
      sub={(x) => `${ICON_NAMES[x.icon]} · ${x.off ? "выключена" : "показывается"}${x.footer ? " · в подвале" : ""}${x.href && !HREF_OK.test(x.href) ? " · ⚠ неверная ссылка" : ""}`}
      off={(x) => !!x.off}
      make={() => ({ id: newId(kind), icon: "telegram", name: "", handle: "", href: "https://", text: "" })}
      addLabel={addLabel}
      max={40}
      render={(x, s) => (
        <>
          <div className="field aed__f">
            <span className="field__label">Иконка</span>
            <div className="ped__icons" role="radiogroup" aria-label="Иконка">
              {LINK_ICONS.map((ic) => (
                <button key={ic} type="button" role="radio" aria-checked={x.icon === ic} className={x.icon === ic ? "is-on" : ""} onClick={() => s({ ...x, icon: ic, name: x.name || ICON_NAMES[ic] })} title={ICON_NAMES[ic]}>
                  <LinkIco icon={ic} size={20} />
                  <small>{ICON_NAMES[ic]}</small>
                </button>
              ))}
            </div>
          </div>
          <F label="Название" value={x.name} onChange={(name) => s({ ...x, name })} max={80} ph="Telegram" />
          <F label="Ссылка *" value={x.href} onChange={(href) => s({ ...x, href: href.trim() })} max={1000} ph="https://t.me/…" hint={x.href && !HREF_OK.test(x.href) ? "⚠ Ссылка должна начинаться с https:// (для почты — mailto:адрес)" : "Начинается с https://"} />
          <F label="Подпись под названием (по желанию)" value={x.handle} onChange={(handle) => s({ ...x, handle })} max={120} ph="@имя" />
          <F label="Описание (по желанию)" value={x.text} onChange={(text) => s({ ...x, text })} max={200} />
          <label className="check">
            <input type="checkbox" checked={!x.off} onChange={(e) => s({ ...x, off: !e.target.checked || undefined })} />
            <span>Показывать на сайте</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!x.footer} onChange={(e) => s({ ...x, footer: e.target.checked || undefined })} />
            <span>Значок в подвале сайта (внизу каждой страницы)</span>
          </label>
        </>
      )}
    />
  );
}

function LinksEd() {
  const dr = useDraft<Links>(siteLinksAll, saveLinks, "links");
  const pg = useDraft<Pages>(sitePages, savePages, "pages");
  const l = dr.d;
  const c = pg.d.contacts;
  const setC = (p: Partial<Pages["contacts"]>) => pg.set({ ...pg.d, contacts: { ...c, ...p } });
  const bad = [...l.personal, ...l.channels, ...l.donate].filter((x) => !HREF_OK.test(x.href));
  const badEmail = !!l.email && !EMAIL_OK.test(l.email);
  const both = {
    dirty: dr.dirty || pg.dirty,
    state: dr.state === "busy" || pg.state === "busy" ? "busy" : dr.state === "ok" || pg.state === "ok" ? "ok" : "idle",
    save: async () => {
      if (bad.length) return alert(`Исправьте ссылку: "${bad[0].name || bad[0].handle || "без названия"}" — она должна начинаться с https://`);
      if (badEmail) return alert("Неверный адрес почты");
      if (dr.dirty) await dr.save();
      if (pg.dirty) await pg.save();
    },
    undo: () => (dr.undo(), pg.undo()),
    reset: async () => {
      if (!confirm("Вернуть встроенные контакты и ссылки? Ваши правки здесь пропадут.")) return;
      await storePut("links", null);
      location.reload();
    },
  };
  return (
    <>
      <F label="Текст вверху страницы &quot;Контакты&quot;" value={c.lead} onChange={(lead) => setC({ lead })} rows={4} max={4000} hint={RICH_HINT} />
      <h3 className="cab__sub-h">Почта</h3>
      <F
        label="Адрес почты (пусто — не показывать)"
        value={l.email}
        onChange={(email) => dr.set({ ...l, email: email.trim() })}
        max={200}
        hint={badEmail ? "⚠ Неверный адрес" : undefined}
      />
      <F label="Подпись под почтой" value={l.emailText} onChange={(emailText) => dr.set({ ...l, emailText })} max={200} />
      <h3 className="cab__sub-h">Личные страницы (&quot;Связаться со мной&quot;)</h3>
      <LinkList list={l.personal} onChange={(personal) => dr.set({ ...l, personal })} addLabel="Добавить личную страницу" kind="p" />
      <h3 className="cab__sub-h">Мои каналы</h3>
      <p className="cab__hint">Показываются в &quot;Контактах&quot; и внизу страницы &quot;Обо мне&quot;.</p>
      <LinkList list={l.channels} onChange={(channels) => dr.set({ ...l, channels })} addLabel="Добавить канал" kind="c" />
      <h3 className="cab__sub-h">Донаты</h3>
      <F label="Заголовок блока донатов" value={c.donateTitle} onChange={(donateTitle) => setC({ donateTitle })} max={120} />
      <F label="Текст блока донатов" value={c.donateLead} onChange={(donateLead) => setC({ donateLead })} rows={3} max={2000} hint={RICH_HINT} />
      <p className="cab__hint">
        Карта Мир и ЮMoney для донатов берутся из &quot;Настроек&quot; (реквизиты). Ниже — ссылки для тех, у кого карты Мир нет.
      </p>
      <LinkList list={l.donate} onChange={(donate) => dr.set({ ...l, donate })} addLabel="Добавить способ доната" kind="d" />
      <SaveBar dr={both} view="/contacts/" />
    </>
  );
}

// ---------- Благодарности ----------
function ThanksEd() {
  const dr = useDraft<Thanks>(siteThanks, saveThanks, "thanks");
  const t = dr.d;
  return (
    <>
      <F label="Текст вверху страницы (по желанию)" value={t.lead} onChange={(lead) => dr.set({ ...t, lead })} rows={4} max={4000} hint={RICH_HINT} />
      <h3 className="cab__sub-h">Карточки благодарностей</h3>
      <Items<Helper>
        list={t.helpers}
        onChange={(helpers) => dr.set({ ...t, helpers })}
        title={(x) => x.name}
        sub={(x) => x.role}
        make={() => ({ id: Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, "0")).join(""), name: "", role: "", text: "" })}
        addLabel="Добавить человека"
        max={1000}
        render={(x, s) => (
          <>
            <F label="Имя или ник *" value={x.name} onChange={(name) => s({ ...x, name })} max={120} />
            <F label="За что / кто это (коротко)" value={x.role} onChange={(role) => s({ ...x, role })} max={200} ph="Обложка &quot;Города&quot;" />
            <F label="Текст (по желанию)" value={x.text} onChange={(text) => s({ ...x, text })} rows={4} max={4000} hint={RICH_HINT} />
            <div className="field aed__f">
              <span className="field__label">Картинка (по желанию). Загружается целиком, без обрезки; в ленте лучше всего смотрятся широкие, примерно 1920×500</span>
              <Photo value={x.photo} onChange={(photo) => s({ ...x, photo: photo || undefined })} w={1920} h={1200} crop={false} />
            </div>
          </>
        )}
      />
      <h3 className="cab__sub-h">🤝 Благодарность платным подписчикам</h3>
      <p className="cab__hint">
        Всегда стоит под всеми остальными благодарностями. Список ников сайт ведёт сам: оформил подписку — ник появился, не продлил — пропал, продлил — снова в списке. Подписка &quot;навсегда&quot; в список не попадает.
      </p>
      <F label="Заголовок" value={t.patronsTitle} onChange={(patronsTitle) => dr.set({ ...t, patronsTitle })} max={120} />
      <F label="Ваш текст" value={t.patronsText} onChange={(patronsText) => dr.set({ ...t, patronsText })} rows={6} max={8000} hint={RICH_HINT} />
      <SaveBar
        dr={{
          ...dr,
          save: async () => {
            if (t.helpers.some((h) => !h.name.trim())) return alert("У каждой карточки должно быть имя");
            await dr.save();
          },
        }}
        view="/thanks/"
      />
    </>
  );
}

// ---------- Магазин: вступление и разделы (во вкладке «Магазин») ----------
export function ShopInfoEditor({ productCats }: { productCats: Record<string, number> }) {
  const dr = useDraft<ShopInfo>(siteShop, saveShopInfo, "shopInfo");
  const v = dr.d;
  const [open, setOpen] = useState(false);
  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || newId("s").toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    <section className="cab__sec aed ped">
      <div className="adm__head">
        <h2 className="cab__h">Описание и разделы магазина</h2>
        <button className="btn btn--ghost btn--sm" onClick={() => (open ? leaveOk() && ((unsaved = false), dr.undo(), setOpen(false)) : setOpen(true))}>
          {open ? "Свернуть" : "Изменить"}
        </button>
      </div>
      {open && (
        <>
          <F label="Вступление вверху магазина" value={v.intro} onChange={(intro) => dr.set({ ...v, intro })} rows={10} max={20000} hint={RICH_HINT} />
          <F label="Подпись на вкладке &quot;Всё&quot;" value={v.allText} onChange={(allText) => dr.set({ ...v, allText })} max={400} />
          <h3 className="cab__sub-h">Разделы (вкладки магазина)</h3>
          <Items<ShopInfo["sections"][number]>
            list={v.sections}
            onChange={(sections) => dr.set({ ...v, sections, subs: v.subs.filter((s) => sections.some((x) => x.id === s.section)) })}
            title={(x) => x.title}
            sub={(x) => `подразделов: ${v.subs.filter((s) => s.section === x.id).length}`}
            make={() => ({ id: newId("sec").toLowerCase().replace(/[^a-z0-9-]/g, ""), title: "Новый раздел", text: [] })}
            addLabel="Добавить раздел"
            max={30}
            render={(x, s) => (
              <>
                <F label="Название" value={x.title} onChange={(title) => s({ ...x, title })} max={120} />
                <F label="Описание раздела" value={x.text.join("\n\n")} onChange={(t) => s({ ...x, text: t.split(/\n\s*\n/) })} rows={5} max={8000} hint="Абзацы — через пустую строку" />
              </>
            )}
          />
          <h3 className="cab__sub-h">Подразделы (в них лежат товары)</h3>
          <p className="cab__hint">
            Товар выбирает подраздел в своей карточке. Если удалить подраздел, его товары пропадут с витрины, пока не выбрать им другой.
          </p>
          <Items<ShopInfo["subs"][number]>
            list={v.subs}
            onChange={(subs) => dr.set({ ...v, subs })}
            title={(x) => x.title}
            sub={(x) => `${v.sections.find((s) => s.id === x.section)?.title || "—"} · товаров: ${productCats[x.id] || 0}`}
            make={() => ({ id: slug(newId("sub")), section: v.sections[0]?.id || "", title: "Новый подраздел", text: [] })}
            addLabel="Добавить подраздел"
            max={100}
            render={(x, s) => (
              <>
                <F label="Название" value={x.title} onChange={(title) => s({ ...x, title })} max={120} />
                <label className="field aed__f">
                  <span className="field__label">Раздел</span>
                  <select className="aed__select" value={x.section} onChange={(e) => s({ ...x, section: e.target.value })}>
                    {v.sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.title}
                      </option>
                    ))}
                  </select>
                </label>
                <F label="Описание подраздела" value={x.text.join("\n\n")} onChange={(t) => s({ ...x, text: t.split(/\n\s*\n/) })} rows={6} max={8000} hint="Абзацы — через пустую строку" />
                <F label="Надпись, когда товаров нет" value={x.soon || ""} onChange={(soon) => s({ ...x, soon: soon || undefined })} max={400} ph="Скоро появятся" />
              </>
            )}
          />
          <SaveBar
            dr={{
              ...dr,
              save: async () => {
                const lost = v.subs.length ? 0 : 1;
                if (lost || !v.sections.length) return alert("Нужен хотя бы один раздел и один подраздел");
                const gone = Object.keys(productCats).filter((id) => productCats[id] > 0 && !v.subs.some((s) => s.id === id));
                if (gone.length && !confirm(`У удалённых подразделов есть товары (${gone.reduce((n, id) => n + productCats[id], 0)} шт.) — они пропадут с витрины, пока не выбрать им новый подраздел. Сохранить?`)) return;
                await dr.save();
              },
            }}
            view="/shop/"
          />
        </>
      )}
    </section>
  );
}
