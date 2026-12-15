import { donate, socials } from "@/data/social";
import { IconBoosty, IconGift, IconTelegram, IconVK, IconYouTube } from "../Icons";

const icons: Record<string, React.ReactNode> = {
  youtube: <IconYouTube size={26} />,
  vk: <IconVK size={26} />,
  boosty: <IconBoosty size={26} />,
  telegram: <IconTelegram size={26} />,
};

// «Контакты»: ссылки из открытых профилей автора. Почта — заглушка до запуска.
export default function Contacts() {
  return (
    <div className="container page contacts">
      <p className="tpl-note">Текст-шаблон: контакты взяты из открытых профилей автора, перед запуском сверить.</p>
      <h1 className="page__title">Контакты</h1>
      <p className="contacts__lead">
        Вопросы по подписке, сотрудничеству или просто хотите сказать спасибо — пишите. Отвечаю сам, иногда не сразу:
        чаще всего я в наушниках над новой главой.
      </p>

      <div className="contacts__grid">
        {socials.map((s) => (
          <a key={s.id} href={s.href} target="_blank" rel="noopener noreferrer" className={`contact contact--${s.id}`}>
            <span className="contact__ico">{icons[s.id]}</span>
            <span className="contact__name">{s.name}</span>
            <span className="contact__handle">{s.handle}</span>
            <span className="contact__text">{s.text}</span>
          </a>
        ))}
      </div>

      <div className="contacts__row">
        <section className="contacts__box">
          <h2>Почта</h2>
          <p>
            Для деловых вопросов: <span className="contacts__mail">mail@example.ru</span>
          </p>
          <p className="muted">Адрес появится перед запуском сайта.</p>
        </section>
        <section className="contacts__box contacts__box--red">
          <h2>
            <IconGift size={22} /> Поддержать автора
          </h2>
          <p>Разовый донат через Telegram-бота — любая сумма помогает выпускать новые главы быстрее.</p>
          <a href={donate.href} target="_blank" rel="noopener noreferrer" className="btn btn--red">
            {donate.handle}
          </a>
        </section>
      </div>
    </div>
  );
}
