import { contactEmail, personal, socials } from "@/data/social";
import Donate from "../Donate";
import { IconBoosty, IconTelegram, IconVK, IconYouTube } from "../Icons";

const icons: Record<string, React.ReactNode> = {
  youtube: <IconYouTube size={26} />,
  vk: <IconVK size={26} />,
  boosty: <IconBoosty size={26} />,
  telegram: <IconTelegram size={26} />,
};

/*
  «Контакты» (по письму автора 16.12.2026):
  основной контакт — почта на домене сайта, дополнительно — личные Telegram и ВК;
  ниже — каналы автора (список он пришлёт), затем донаты.
*/
export default function Contacts() {
  return (
    <div className="container page contacts">
      <h1 className="page__title">Контакты</h1>
      <p className="contacts__lead">
        Вопросы по подписке, сотрудничеству или просто хотите сказать спасибо — пишите. Отвечаю сам, иногда не сразу:
        чаще всего я в наушниках над новой главой.
      </p>

      <h2 className="contacts__h">Связаться со мной</h2>
      {contactEmail && (
        <a href={`mailto:${contactEmail}`} className="contact contact--main">
          <span className="contact__ico">
            <span className="oway__at">@</span>
          </span>
          <span className="contact__name">Электронная почта</span>
          <span className="contact__handle">{contactEmail}</span>
          <span className="contact__text">Основной способ связи</span>
        </a>
      )}
      <div className="contacts__grid contacts__grid--two">
        {personal.map((s) => (
          <a key={s.id} href={s.href} target="_blank" rel="noopener noreferrer" className={`contact contact--${s.id}`}>
            <span className="contact__ico">{icons[s.id]}</span>
            <span className="contact__name">{s.name}</span>
            <span className="contact__handle">{s.handle}</span>
            <span className="contact__text">Личная страница</span>
          </a>
        ))}
      </div>

      <h2 className="contacts__h">Мои каналы</h2>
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

      <Donate />
    </div>
  );
}
