import type { Account } from "../RoleProvider";
import { IconStar } from "../Icons";

// Кружок с фото или первой буквой имени. У подписчика — красная обводка и звезда
// (та же отметка будет в комментариях).
export default function Avatar({
  account,
  sub,
  size = 36,
}: {
  account: Pick<Account, "name" | "hue" | "avatar">;
  sub?: boolean;
  size?: number;
}) {
  const tick = Math.round(Math.max(16, size * 0.36));
  const letter = (account.name.trim()[0] || "?").toUpperCase();
  return (
    <span
      className={`avatar ${sub ? "avatar--sub" : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.44, ["--hue" as string]: account.hue }}
      aria-hidden
    >
      {account.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={account.avatar} alt="" className="avatar__img" />
      ) : (
        letter
      )}
      {sub && (
        // на маленьком аватаре (в шапке) звезда не меньше 16 px, иначе её не видно
        <span
          className="avatar__tick"
          title="Подписчик"
          style={{ width: tick, height: tick, borderWidth: size < 40 ? 1.5 : 2, right: -tick * 0.3, bottom: -tick * 0.3 }}
        >
          <IconStar size={Math.round(tick * 0.78)} />
        </span>
      )}
    </span>
  );
}
