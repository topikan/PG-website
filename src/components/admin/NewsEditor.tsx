"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { loadNews, saveNews, type Post } from "@/lib/news";
import { resizeImage } from "@/lib/image";
import { IconUpload } from "../Icons";

/*
  Новости в админке: написать, изменить, удалить. Картинка — по желанию.
  На сервере подписчикам новостей уйдёт уведомление о новой записи.
*/
const date = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export default function NewsEditor() {
  const [list, setList] = useState<Post[]>([]);
  const [edit, setEdit] = useState<Post | null>(null);
  useEffect(() => setList(loadNews()), []);
  const commit = (next: Post[]) => {
    saveNews(next);
    setList(next);
  };

  const isNew = !!edit && !list.some((x) => x.id === edit.id);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    commit(n);
  };
  // форма открывается прямо под новостью, которую меняем
  const postForm = () => edit && (
        <PostForm
          key={edit.id}
          p={edit}
          onCancel={() => setEdit(null)}
          onSave={(p) => {
            const exists = list.some((x) => x.id === p.id);
            // первая своя запись убирает примеры
            const base = list.filter((x) => !x.demo || exists);
            commit(exists ? base.map((x) => (x.id === p.id ? p : x)) : [p, ...base]);
            setEdit(null);
          }}
        />
  );

  return (
    <section className="cab__sec">
      <div className="adm__head">
        <h2 className="cab__h">Новости</h2>
        {!isNew && (
          <button className="btn btn--red btn--sm" onClick={() => setEdit({ id: `n${Date.now()}`, title: "", text: "", created: Date.now() })}>
            + Написать новость
          </button>
        )}
      </div>
      {edit && isNew && postForm()}
      {(
        <>
          <p className="cab__hint">
            Порядок как в ленте на сайте: новые встают наверх, стрелками можно поднять или опустить любую. У каждой новости своя ссылка — её можно поставить на слайд в шапке. Подписчики новостей
            получат уведомление. <Link href="/news/">Открыть ленту на сайте</Link>
          </p>
          <ol className="alist">
            {list.map((p, i) => (
              <Fragment key={p.id}>
              <li className={edit?.id === p.id ? "is-editing" : ""}>
                <span className="alist__img">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image} alt="" />
                  ) : (
                    <em>без картинки</em>
                  )}
                </span>
                <span className="alist__text">
                  <b>{p.title}</b>
                  <small>
                    {date(p.created)}
                    {p.demo ? " · пример" : ""} · ссылка: <code>/news/{p.id}/</code>
                  </small>
                </span>
                <span className="alist__btns">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Выше">
                    ↑
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Ниже">
                    ↓
                  </button>
                  <button onClick={() => setEdit(edit?.id === p.id ? null : p)} aria-expanded={edit?.id === p.id}>
                    {edit?.id === p.id ? "Свернуть" : "Изменить"}
                  </button>
                  <button className="is-danger" onClick={() => confirm(`Удалить новость "${p.title}"?`) && commit(list.filter((x) => x.id !== p.id))}>
                    Удалить
                  </button>
                </span>
              </li>
              {edit?.id === p.id && <li className="alist__form">{postForm()}</li>}
              </Fragment>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function PostForm({ p: init, onCancel, onSave }: { p: Post; onCancel: () => void; onSave: (p: Post) => void }) {
  const [p, setP] = useState<Post>(init);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="aform"
      onSubmit={(e) => {
        e.preventDefault();
        if (!p.title.trim()) return setErr("Напишите заголовок");
        if (!p.text.trim()) return setErr("Напишите текст");
        onSave({ ...p, title: p.title.trim(), text: p.text.trim(), demo: undefined });
      }}
    >
      <label className="field">
        <span className="field__label">Заголовок *</span>
        <input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} maxLength={120} />
      </label>
      <label className="field">
        <span className="field__label">Текст *</span>
        <textarea className="aform__ta" value={p.text} onChange={(e) => setP({ ...p, text: e.target.value })} rows={8} maxLength={8000} />
        <span className="field__hint">Абзацы — через пустую строку. **Жирный**, ==другим цветом== (как в ЭСЗ — например, названия разделов). Ссылки работают: просто вставьте адрес https://…, или [слова](https://…), или на страницу сайта — [слушать](/book/gorod/)</span>
      </label>
      <div className="field">
        <span className="field__label">Картинка (по желанию)</span>
        <div className="aimg">
          {p.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.image} alt="" />
          ) : (
            <span className="aimg__ph">нет</span>
          )}
          <div className="aimg__btns">
            <label className="btn btn--ghost btn--sm">
              <IconUpload size={16} /> {p.image ? "Заменить" : "Загрузить"}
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
                    setP({ ...p, image: await resizeImage(f, 1200, 1200, false) });
                  } catch (x) {
                    setErr((x as Error).message);
                  }
                }}
              />
            </label>
            {p.image && (
              <button type="button" className="ways__btn" onClick={() => setP({ ...p, image: undefined })}>
                Убрать
              </button>
            )}
          </div>
        </div>
      </div>
      {err && <div className="field__err">{err}</div>}
      <div className="apay__btns">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Отмена
        </button>
        <button className="btn btn--red btn--sm">{init.title ? "Сохранить" : "Опубликовать"}</button>
      </div>
    </form>
  );
}
