import type { Account } from "../RoleProvider";
import { IconCheck } from "../Icons";

// Кружок с первой буквой имени. У подписчика — красная обводка и галочка
// (та же отметка будет в комментариях).
export default function Avatar({ account, sub, size = 36 }: { account: Account; sub?: boolean; size?: number }) {
  const letter = (account.name.trim()[0] || "?").toUpperCase();
  return (
    <span
      className={`avatar ${sub ? "avatar--sub" : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.44, ["--hue" as string]: account.hue }}
      aria-hidden
    >
      {letter}
      {sub && (
        <span className="avatar__tick" title="Подписчик">
          <IconCheck size={Math.max(10, size * 0.28)} />
        </span>
      )}
    </span>
  );
}
