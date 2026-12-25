"use client";

import { clearHash } from "@/lib/anchor";
import Link from "next/link";
import AuthorText from "../AuthorText";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AUTHOR, MAX, type C } from "@/lib/comments";
import { api } from "@/lib/api";
import { asset } from "@/lib/asset";
import { banActive, useAccount, type Account } from "../RoleProvider";
import Avatar from "../account/Avatar";
import AccessModal from "../auth/AccessModal";
import { IconHeart, IconStar } from "../Icons";

/*
  Комментарии к произведению (правила автора):
  - писать могут все зарегистрированные, к любым книгам; гость только читает;
  - новые комментарии сверху, ответы — под комментарием по порядку;
  - у подписчика на аватаре звезда;
  - своё можно изменить и удалить, чужое — пожаловаться; модератор скрывает.
  Всё хранится на сервере: он же проверяет, кто может писать, править и удалять.
*/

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
  return new Date(t)
    .toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .replace(/ г\.$/, "");
}

const plural = (n: number) => {
  const a = n % 10,
    b = n % 100;
  if (a === 1 && b !== 11) return "комментарий";
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "комментария";
  return "комментариев";
};

// модерация комментариев — в админке (вкладка «Комментарии»); на страницах сайта кнопок модератора нет
export function useModerator() {
  return false;
}

// Фото автора в кружке и подпись «АВТОР» под ним
export function AuthorAvatar({
  size = 40,
  label = true,
}: {
  size?: number;
  label?: boolean;
}) {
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
      // от имени автора (со значком и рабочими ссылками) пишет только сам автор
      set(localStorage.getItem("pg-admin") === "author");
    } catch {}
  }, []);
  return is;
}

export default function Comments({
  slug,
  title = "Комментарии",
  membersOnly = false,
  bare = false,
}: {
  slug: string;
  title?: string;
  membersOnly?: boolean; // читать и писать — только зарегистрированным (благодарности)
  bare?: boolean; // внутри карточки: без большого заголовка
}) {
  const { ready, account, role } = useAccount();
  const isAuthor = useIsAuthor();
  const mod = useModerator();
  const [list, setList] = useState<C[]>([]);
  const [shown, setShown] = useState(PAGE);
  const [gate, setGate] = useState(false);
  const [replyTo, setReplyTo] = useState<{ root: string; name: string } | null>(
    null,
  );

  const [reportedIds, setReported] = useState<Set<string>>(new Set());
  const reload = useCallback(async () => {
    const r = await api<C[]>(`comments/?slug=${encodeURIComponent(slug)}`);
    if (r.ok && Array.isArray(r.data)) setList(r.data);
  }, [slug]);
  useEffect(() => {
    void reload();
  }, [reload]);
  // пришли по ссылке "Комментарии" с карточки (…#comments) — сразу к комментариям
  useEffect(() => {
    if (bare || !ready || location.hash !== "#comments") return;
    const go = () => document.getElementById("comments")?.scrollIntoView({ block: "start" });
    const a = setTimeout(() => {
      go();
      clearHash();
    }, 80);
    const b = setTimeout(go, 700); // картинка записи могла догрузиться и сдвинуть страницу
    const stop = () => clearTimeout(b);
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [bare, ready]);

  const me = isAuthor ? AUTHOR.id : account ? `u${account.id}` : null;

  const add = async (text: string, parent?: string): Promise<string | null> => {
    if (!account && !isAuthor) return "Нужно войти";
    const t = text.trim();
    if (t.length < 2) return "Слишком коротко";
    const r = await api<{ list: C[] }>("comments/", "POST", {
      slug,
      text: t,
      parent,
      asAuthor: isAuthor,
    });
    if (!r.ok) return r.data.error || "Не удалось отправить";
    setList(r.data.list);
    return null;
  };
  const patch = async (id: string, p: Partial<C>) => {
    if (p.text === undefined) return;
    const r = await api<{ list: C[] }>(
      `comments/${encodeURIComponent(id)}/`,
      "PATCH",
      { text: p.text },
    );
    if (r.ok) setList(r.data.list);
    else alert(r.data.error || "Не удалось сохранить");
  };
  const remove = async (id: string) => {
    const r = await api<{ list: C[] }>(
      `comments/${encodeURIComponent(id)}/`,
      "DELETE",
    );
    if (r.ok) setList(r.data.list);
    else alert(r.data.error || "Не удалось удалить");
  };
  const report = async (id: string) => {
    const r = await api(
      `comments/${encodeURIComponent(id)}/report/`,
      "POST",
      {},
    );
    if (r.ok) setReported((s) => new Set(s).add(id));
    else alert(r.data.error || "Не удалось отправить жалобу");
  };

  const visible = (c: C) => (mod || !c.hidden || c.authorId === me) && !!c;
  // свои данные (имя, фото, звезда) всегда актуальные
  const view = (c: C): C => {
    const v =
      account && !c.author && c.authorId === me
        ? {
            ...c,
            name: account.name,
            hue: account.hue,
            avatar: account.avatar,
            sub: role === "subscriber",
          }
        : c;
    return me && reportedIds.has(c.id) ? { ...v, reports: [me] } : v;
  };

  const roots = list
    .filter((c) => !c.parent && visible(c))
    .sort((a, b) => b.created - a.created);
  const repliesOf = (id: string) =>
    list
      .filter((c) => c.parent === id && visible(c))
      .sort((a, b) => a.created - b.created);
  // считаем только то, что человек реально видит (ответы под скрытым комментарием не видны)
  const total = roots.reduce(
    (n, r) =>
      n +
      (r.deleted ? 0 : 1) +
      repliesOf(r.id).filter((x) => !x.deleted).length,
    0,
  );
  const unconfirmed =
    account?.via === "email" && account.emailConfirmed === false;
  const banned = !isAuthor && !!account?.noComments;
  const timeBan = !isAuthor && banActive(account);
  const canWrite = isAuthor || (!!account && !unconfirmed && !banned && !timeBan);
  const composer = (
    extra: Partial<React.ComponentProps<typeof Composer>> = {},
  ) => (
    <Composer
      avatar={
        isAuthor || !account ? (
          <AuthorAvatar
            size={extra.reply !== undefined ? 32 : 40}
            label={false}
          />
        ) : (
          <Avatar
            account={account}
            sub={role === "subscriber"}
            size={extra.reply !== undefined ? 32 : 40}
          />
        )
      }
      onSend={(t) => add(t)}
      {...extra}
    />
  );

  if (membersOnly && ready && !account && !isAuthor)
    return (
      <section className={`block cmts ${bare ? "cmts--bare" : ""}`} id={bare ? undefined : "comments"}>
        <div className="cmts__guest">
          <p>Комментарии здесь видят и пишут зарегистрированные пользователи.</p>
          <button className="btn btn--red btn--sm" onClick={() => setGate(true)}>
            Зарегистрироваться или войти
          </button>
        </div>
        {gate && <AccessModal initial="register" onClose={() => setGate(false)} />}
      </section>
    );

  if (ready && timeBan)
    return (
      <section className={`block cmts ${bare ? "cmts--bare" : ""}`} id={bare ? undefined : "comments"}>
        {!bare && (
          <div className="block__head">
            <h2 className="block__title">{title}</h2>
          </div>
        )}
        <div className="cmts__guest cmts__guest--ban">
          <p>
            Во время бана комментарии закрыты.{" "}
            {account!.ban!.until > 4e15
              ? "Бан пожизненный — пока автор его не снимет"
              : `Бан закончится ${new Date(account!.ban!.until).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}`}
          </p>
          <Link href="/account/" className="btn btn--ghost btn--sm">
            Подробнее в кабинете
          </Link>
        </div>
      </section>
    );

  return (
    <section className={`block cmts ${bare ? "cmts--bare" : ""}`} id={bare ? undefined : "comments"}>
      {!bare && (
        <div className="block__head">
          <h2 className="block__title">
            {title} {total > 0 && <span className="cmts__count">{total}</span>}
          </h2>
        </div>
      )}

      {!ready ? null : isAuthor ? (
        <>
          <p className="cmts__as">
            Вы пишете от имени автора — у комментария будет ваше фото и подпись
            &quot;Автор&quot;.
          </p>
          {composer()}
        </>
      ) : !account ? (
        <div className="cmts__guest">
          <p>
            Комментарии откроются после регистрации на сайте или после
            оформления платной подписки.
          </p>
          <button
            className="btn btn--red btn--sm"
            onClick={() => setGate(true)}
          >
            Зарегистрироваться или войти
          </button>
        </div>
      ) : banned ? (
        <div className="cmts__guest">
          <p>Администратор ограничил вам возможность оставлять комментарии.</p>
        </div>
      ) : unconfirmed ? (
        <div className="cmts__guest">
          <p>
            Подтвердите почту {account.email}, чтобы оставлять комментарии.
            Письмо можно отправить ещё раз в кабинете.
          </p>
        </div>
      ) : (
        composer()
      )}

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
                onReply={() =>
                  setReplyTo(
                    replyTo?.root === c.id
                      ? null
                      : { root: c.id, name: view(c).name },
                  )
                }
                onEdit={(text) =>
                  patch(c.id, { text: text.slice(0, MAX), edited: Date.now() })
                }
                onDelete={() => remove(c.id)}
                onReport={() => report(c.id)}
                onHide={() => {}}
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
                        onReply={() =>
                          setReplyTo({ root: c.id, name: view(r).name })
                        }
                        onEdit={(text) =>
                          patch(r.id, {
                            text: text.slice(0, MAX),
                            edited: Date.now(),
                          })
                        }
                        onDelete={() => remove(r.id)}
                        onReport={() => report(r.id)}
                        onHide={() => {}}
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
                        onSend: async (t) => {
                          const err = await add(t, c.id);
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
        <button
          className="btn btn--ghost cmts__more"
          onClick={() => setShown(shown + PAGE)}
        >
          Показать ещё
        </button>
      )}
      {gate && (
        <AccessModal initial="register" onClose={() => setGate(false)} />
      )}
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
  onSend: (text: string) => Promise<string | null>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(reply ? `${reply}, ` : "");
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus && ta.current) {
      ta.current.focus();
      ta.current.setSelectionRange(
        ta.current.value.length,
        ta.current.value.length,
      );
    }
  }, [autoFocus]);
  // поле растёт вместе с текстом
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    // высота текста + рамка поля; полоса прокрутки — только у очень длинного комментария
    const h = el.scrollHeight + el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(h, 320)}px`;
    el.style.overflowY = h > 320 ? "auto" : "hidden";
  }, [text]);

  return (
    <form
      className={`composer ${reply !== undefined || onCancel ? "composer--reply" : ""}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending) return;
        setSending(true);
        const er = await onSend(text);
        setSending(false);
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
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
              (e.currentTarget.form as HTMLFormElement).requestSubmit();
          }}
        />
        <div className="composer__row">
          {err ? (
            <span className="field__err" role="alert">
              {err}
            </span>
          ) : (
            <span
              className={`composer__count ${text.length > MAX * 0.9 ? "is-warn" : ""}`}
            >
              {text.length > 0 ? `${text.length} / ${MAX}` : ""}
            </span>
          )}
          <div className="composer__btns">
            {onCancel && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={onCancel}
              >
                Отмена
              </button>
            )}
            <button
              className="btn btn--red btn--sm"
              disabled={text.trim().length < 2}
            >
              {reply !== undefined || onCancel ? "Ответить" : "Отправить"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

// сердечко под комментарием: как у книг — число и нажатие (повторное снимает)
function CLike({ c, can, onGate }: { c: C; can: boolean; onGate: () => void }) {
  const [n, setN] = useState(c.likes || 0);
  const [on, setOn] = useState(!!c.liked);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setN(c.likes || 0);
    setOn(!!c.liked);
  }, [c.likes, c.liked]);
  return (
    <button
      className={`cmt__like ${on ? "is-on" : ""}`}
      aria-pressed={on}
      aria-label={`${on ? "Убрать лайк" : "Нравится"}: ${n}`}
      disabled={busy}
      onClick={async () => {
        if (!can) return onGate();
        setBusy(true);
        const next = !on;
        setOn(next);
        setN((x) => Math.max(0, x + (next ? 1 : -1)));
        const r = await api<{ likes: number; liked: boolean }>(`comments/${c.id}/like/`, "POST", { on: next });
        if (r.ok) {
          setN(r.data.likes);
          setOn(r.data.liked);
        } else {
          setOn(!next);
          setN((x) => Math.max(0, x + (next ? -1 : 1)));
          alert((r.data as { error?: string }).error || "Не получилось");
        }
        setBusy(false);
      }}
    >
      <IconHeart size={15} /> <span>{n}</span>
    </button>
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
      {c.author ? (
        <AuthorAvatar size={44} />
      ) : (
        <Avatar account={c} sub={c.sub} size={40} />
      )}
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
          <time
            className="cmt__time"
            dateTime={new Date(c.created).toISOString()}
          >
            {ago(c.created)}
            {c.edited ? " · изменён" : ""}
          </time>
        </header>
        {c.hidden && (
          <div className="cmt__flag">
            {mine && !mod
              ? "Скрыт модератором — другие его не видят"
              : "Скрыт модератором"}
          </div>
        )}
        {mod && (c.reports?.length || 0) > 0 && (
          <div className="cmt__flag">Жалоб: {c.reports!.length}</div>
        )}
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
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
              rows={3}
              maxLength={MAX}
              aria-label="Изменить комментарий"
              autoFocus
            />
            <div className="composer__btns">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => (setEditing(false), setDraft(c.text))}
              >
                Отмена
              </button>
              <button
                className="btn btn--red btn--sm"
                disabled={draft.trim().length < 2}
              >
                Сохранить
              </button>
            </div>
          </form>
        ) : (
          <p className="cmt__text">
            {c.author ? <AuthorText text={c.text} /> : c.text}
          </p>
        )}
        {!editing && (
          <div className="cmt__actions">
            <CLike c={c} can={canWrite} onGate={onGate} />
            <button onClick={canWrite ? onReply : onGate}>Ответить</button>
            {mine && (
              <button onClick={() => (setDraft(c.text), setEditing(true))}>
                Изменить
              </button>
            )}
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
            {mod && (
              <button onClick={() => onHide(!c.hidden)}>
                {c.hidden ? "Показать" : "Скрыть"}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
