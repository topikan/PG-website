"use client";

import AuthorText from "../AuthorText";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AUTHOR, isBanned, load, MAX, meId, saveComments, type C } from "@/lib/comments";
import { asset } from "@/lib/asset";
import { useAccount, type Account } from "../RoleProvider";
import Avatar from "../account/Avatar";
import AccessModal from "../auth/AccessModal";
import { IconStar } from "../Icons";

/*
  Комментарии к произведению (правила автора):
  - писать могут все зарегистрированные, к любым книгам; гость только читает;
  - новые комментарии сверху, ответы — под комментарием по порядку;
  - у подписчика на аватаре звезда;
  - своё можно изменить и удалить, чужое — пожаловаться; модератор скрывает.
  В прототипе всё хранится в этом браузере. На сервере автору будет приходить письмо о каждом новом комментарии.
*/

const GAP = 60_000; // не чаще одного комментария в минуту
const PAGE = 10;

function ago(t: number) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "только что";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.floor(h / 24);
  if (d === 1) return "вчера";
  if (d < 7) return `${d} дн назад`;
  return new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/ г\.$/, "");
}

const plural = (n: number) => {
  const a = n % 10,
    b = n % 100;
  if (a === 1 && b !== 11) return "комментарий";
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "комментария";
  return "комментариев";
};

// модератор в прототипе включается в «Режиме просмотра»
export function useModerator() {
  const [mod, setMod] = useState(false);
  useEffect(() => {
    const read = () => {
      try {
        setMod(localStorage.getItem("pg-demo-mod") === "1");
      } catch {}
    };
    read();
    window.addEventListener("pg-mod", read);
    return () => window.removeEventListener("pg-mod", read);
  }, []);
  return mod;
}

// Фото автора в кружке и подпись «АВТОР» под ним
export function AuthorAvatar({ size = 40, label = true }: { size?: number; label?: boolean }) {
  return (
    <span className="author-ava" style={{ width: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset(AUTHOR.photo)} alt="" width={size} height={size} />
      {label && <span className="author-ava__label">Автор</span>}
    </span>
  );
}

// Вошёл ли автор (в прототипе — через админку): тогда он пишет от своего имени
export function useIsAuthor() {
  const [is, set] = useState(false);
  useEffect(() => {
    try {
      // от имени автора (со значком и рабочими ссылками) пишет только сам Павел
      set(localStorage.getItem("pg-admin") === "pavel");
    } catch {}
  }, []);
  return is;
}

export default function Comments({ slug, title = "Комментарии" }: { slug: string; title?: string }) {
  const { ready, account, role } = useAccount();
  const isAuthor = useIsAuthor();
  const mod = useModerator();
  const [list, setList] = useState<C[]>([]);
  const [shown, setShown] = useState(PAGE);
  const [gate, setGate] = useState(false);
  const [replyTo, setReplyTo] = useState<{ root: string; name: string } | null>(null);

  useEffect(() => setList(load(slug)), [slug]);

  const save = useCallback(
    (next: C[]) => {
      setList(next);
      saveComments(slug, next);
    },
    [slug],
  );

  const me = isAuthor ? AUTHOR.id : account ? meId(account) : null;
  const lastMine = useMemo(() => Math.max(0, ...list.filter((c) => c.authorId === me).map((c) => c.created)), [list, me]);

  const add = (text: string, parent?: string): string | null => {
    if (!account && !isAuthor) return "Нужно войти";
    if (!isAuthor && Date.now() - lastMine < GAP) return `Подождите ${Math.ceil((GAP - (Date.now() - lastMine)) / 1000)} с — не чаще одного комментария в минуту`;
    const t = text.trim();
    if (t.length < 2) return "Слишком коротко";
    const id = Math.random().toString(36).slice(2, 10);
    const base = { id, text: t.slice(0, MAX), created: Date.now(), parent };
    save([
      ...list,
      isAuthor || !account
        ? { ...base, authorId: AUTHOR.id, name: AUTHOR.name, hue: 0, sub: false, author: true }
        : { ...base, authorId: meId(account), name: account.name, hue: account.hue, avatar: account.avatar, sub: role === "subscriber" },
    ]);
    return null;
  };
  const patch = (id: string, p: Partial<C>) => save(list.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const remove = (id: string) => {
    const hasReplies = list.some((c) => c.parent === id && !c.deleted);
    // если есть ответы — оставляем «Комментарий удалён», чтобы ветка не развалилась
    if (hasReplies) patch(id, { deleted: true, text: "" });
    else save(list.filter((c) => c.id !== id));
  };

  const visible = (c: C) => mod || !c.hidden || c.authorId === me;
  // свои данные (имя, фото, звезда) всегда актуальные
  const view = (c: C): C => (account && !c.author && c.authorId === me ? { ...c, name: account.name, hue: account.hue, avatar: account.avatar, sub: role === "subscriber" } : c);

  const roots = list.filter((c) => !c.parent && visible(c)).sort((a, b) => b.created - a.created);
  const repliesOf = (id: string) => list.filter((c) => c.parent === id && visible(c)).sort((a, b) => a.created - b.created);
  // считаем только то, что человек реально видит (ответы под скрытым комментарием не видны)
  const total = roots.reduce((n, r) => n + (r.deleted ? 0 : 1) + repliesOf(r.id).filter((x) => !x.deleted).length, 0);
  const unconfirmed = account?.via === "email" && account.emailConfirmed === false;
  const banned = !isAuthor && isBanned(me);
  const canWrite = isAuthor || (!!account && !unconfirmed && !banned);
  const composer = (extra: Partial<React.ComponentProps<typeof Composer>> = {}) => (
    <Composer
      avatar={isAuthor || !account ? <AuthorAvatar size={extra.reply !== undefined ? 32 : 40} label={false} /> : <Avatar account={account} sub={role === "subscriber"} size={extra.reply !== undefined ? 32 : 40} />}
      onSend={(t) => add(t)}
      {...extra}
    />
  );

  return (
    <section className="block cmts" id="comments">
      <div className="block__head">
        <h2 className="block__title">
          {title} {total > 0 && <span className="cmts__count">{total}</span>}
        </h2>
      </div>

      {!ready ? null : isAuthor ? (
        <>
          <p className="cmts__as">Вы пишете от имени автора — у комментария будет ваше фото и подпись «Автор».</p>
          {composer()}
        </>
      ) : !account ? (
        <div className="cmts__guest">
          <p>Комментарии откроются после регистрации на сайте или после оформления платной подписки.</p>
          <button className="btn btn--red btn--sm" onClick={() => setGate(true)}>
            Зарегистрироваться или войти
          </button>
        </div>
      ) : banned ? (
        <div className="cmts__guest">
          <p>Администратор ограничил вам возможность оставлять комментарии.</p>
        </div>
      ) : unconfirmed ? (
        <div className="cmts__guest">
          <p>Подтвердите почту {account.email}, чтобы оставлять комментарии. Письмо можно отправить ещё раз в кабинете.</p>
        </div>
      ) : (
        composer()
      )}

      {list.some((c) => c.demo) && <p className="cmts__demo">Прототип: первые комментарии — примеры, чтобы было видно, как это выглядит.</p>}

      {roots.length === 0 ? (
        <p className="cmts__empty">Пока никто не написал. Будьте первым!</p>
      ) : (
        <ol className="cmts__list">
          {roots.slice(0, shown).map((c) => (
            <li key={c.id}>
              <Item
                c={view(c)}
                me={me}
                mod={mod}
                canWrite={canWrite}
                onReply={() => setReplyTo(replyTo?.root === c.id ? null : { root: c.id, name: view(c).name })}
                onEdit={(text) => patch(c.id, { text: text.slice(0, MAX), edited: Date.now() })}
                onDelete={() => remove(c.id)}
                onReport={() => me && patch(c.id, { reports: [...new Set([...(c.reports || []), me])] })}
                onHide={(h) => patch(c.id, { hidden: h })}
                onGate={() => setGate(true)}
              />
              {(repliesOf(c.id).length > 0 || replyTo?.root === c.id) && (
                <ol className="cmts__replies">
                  {repliesOf(c.id).map((r) => (
                    <li key={r.id}>
                      <Item
                        c={view(r)}
                        me={me}
                        mod={mod}
                        canWrite={canWrite}
                        onReply={() => setReplyTo({ root: c.id, name: view(r).name })}
                        onEdit={(text) => patch(r.id, { text: text.slice(0, MAX), edited: Date.now() })}
                        onDelete={() => remove(r.id)}
                        onReport={() => me && patch(r.id, { reports: [...new Set([...(r.reports || []), me])] })}
                        onHide={(h) => patch(r.id, { hidden: h })}
                        onGate={() => setGate(true)}
                      />
                    </li>
                  ))}
                  {replyTo?.root === c.id && canWrite && (
                    <li key={replyTo.name}>
                      {composer({
                        reply: replyTo.name,
                        autoFocus: true,
                        onCancel: () => setReplyTo(null),
                        onSend: (t) => {
                          const err = add(t, c.id);
                          if (!err) setReplyTo(null);
                          return err;
                        },
                      })}
                    </li>
                  )}
                </ol>
              )}
            </li>
          ))}
        </ol>
      )}
      {roots.length > shown && (
        <button className="btn btn--ghost cmts__more" onClick={() => setShown(shown + PAGE)}>
          Показать ещё
        </button>
      )}
      {gate && <AccessModal initial="register" onClose={() => setGate(false)} />}
    </section>
  );
}

function Composer({
  avatar,
  reply,
  autoFocus,
  onSend,
  onCancel,
}: {
  avatar: React.ReactNode;
  reply?: string;
  autoFocus?: boolean;
  onSend: (text: string) => string | null;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(reply ? `${reply}, ` : "");
  const [err, setErr] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus && ta.current) {
      ta.current.focus();
      ta.current.setSelectionRange(ta.current.value.length, ta.current.value.length);
    }
  }, [autoFocus]);
  // поле растёт вместе с текстом
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text]);

  return (
    <form
      className={`composer ${reply !== undefined || onCancel ? "composer--reply" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        const er = onSend(text);
        setErr(er);
        if (!er) setText("");
      }}
    >
      {avatar}
      <div className="composer__body">
        <textarea
          ref={ta}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX))}
          placeholder={reply ? `Ответ ${reply}…` : "Поделитесь впечатлением…"}
          rows={2}
          maxLength={MAX}
          aria-label={reply ? `Ответ ${reply}` : "Ваш комментарий"}
          onKeyDown={(e) => {
            // Ctrl+Enter — отправить
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit();
          }}
        />
        <div className="composer__row">
          {err ? (
            <span className="field__err" role="alert">
              {err}
            </span>
          ) : (
            <span className={`composer__count ${text.length > MAX * 0.9 ? "is-warn" : ""}`}>
              {text.length > 0 ? `${text.length} / ${MAX}` : ""}
            </span>
          )}
          <div className="composer__btns">
            {onCancel && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
                Отмена
              </button>
            )}
            <button className="btn btn--red btn--sm" disabled={text.trim().length < 2}>
              {reply !== undefined || onCancel ? "Ответить" : "Отправить"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function Item({
  c,
  me,
  mod,
  canWrite,
  onReply,
  onEdit,
  onDelete,
  onReport,
  onHide,
  onGate,
}: {
  c: C;
  me: string | null;
  mod: boolean;
  canWrite: boolean;
  onReply: () => void;
  onEdit: (t: string) => void;
  onDelete: () => void;
  onReport: () => void;
  onHide: (h: boolean) => void;
  onGate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.text);
  const [confirmDel, setConfirmDel] = useState(false);
  const mine = !!me && c.authorId === me;
  const reported = !!me && (c.reports || []).includes(me);

  if (c.deleted)
    return (
      <article className="cmt cmt--deleted">
        <p>Комментарий удалён</p>
      </article>
    );

  return (
    <article className={`cmt ${c.hidden ? "is-hidden" : ""}`}>
      {c.author ? <AuthorAvatar size={44} /> : <Avatar account={c} sub={c.sub} size={40} />}
      <div className="cmt__body">
        <header className="cmt__head">
          <span className="cmt__name">{c.name}</span>
          {/* статус рядом с именем: платный подписчик — красным со звездой, зарегистрированный — жёлтым */}
          {c.author ? null : c.sub ? (
            <span className="cmt__sub">
              <IconStar size={12} /> платный подписчик
            </span>
          ) : (
            <span className="cmt__reg">зарегистрированный пользователь</span>
          )}
          <time className="cmt__time" dateTime={new Date(c.created).toISOString()}>
            {ago(c.created)}
            {c.edited ? " · изменён" : ""}
          </time>
        </header>
        {c.hidden && (
          <div className="cmt__flag">{mine && !mod ? "Скрыт модератором — другие его не видят" : "Скрыт модератором"}</div>
        )}
        {mod && (c.reports?.length || 0) > 0 && <div className="cmt__flag">Жалоб: {c.reports!.length}</div>}
        {editing ? (
          <form
            className="cmt__edit"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim().length < 2) return;
              onEdit(draft.trim());
              setEditing(false);
            }}
          >
            <textarea value={draft} onChange={(e) => setDraft(e.target.value.slice(0, MAX))} rows={3} maxLength={MAX} aria-label="Изменить комментарий" autoFocus />
            <div className="composer__btns">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => (setEditing(false), setDraft(c.text))}>
                Отмена
              </button>
              <button className="btn btn--red btn--sm" disabled={draft.trim().length < 2}>
                Сохранить
              </button>
            </div>
          </form>
        ) : (
          <p className="cmt__text">{c.author ? <AuthorText text={c.text} /> : c.text}</p>
        )}
        {!editing && (
          <div className="cmt__actions">
            <button onClick={canWrite ? onReply : onGate}>Ответить</button>
            {mine && <button onClick={() => (setDraft(c.text), setEditing(true))}>Изменить</button>}
            {mine &&
              (confirmDel ? (
                <span className="cmt__confirm">
                  Удалить?{" "}
                  <button className="is-danger" onClick={onDelete}>
                    Да
                  </button>{" "}
                  <button onClick={() => setConfirmDel(false)}>Нет</button>
                </span>
              ) : (
                <button onClick={() => setConfirmDel(true)}>Удалить</button>
              ))}
            {!mine && me && (
              <button onClick={onReport} disabled={reported}>
                {reported ? "Жалоба отправлена" : "Пожаловаться"}
              </button>
            )}
            {mod && <button onClick={() => onHide(!c.hidden)}>{c.hidden ? "Показать" : "Скрыть"}</button>}
          </div>
        )}
      </div>
    </article>
  );
}
