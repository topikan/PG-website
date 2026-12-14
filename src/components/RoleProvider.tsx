"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { roleLabel, type Role } from "@/lib/access";

// Только для прототипа: переключатель «кто смотрит сайт», чтобы показать правила доступа
// без настоящей регистрации. На сайте роль будет браться из аккаунта.

const Ctx = createContext<{ role: Role; setRole: (r: Role) => void }>({ role: "guest", setRole: () => {} });
export const useRole = () => useContext(Ctx);

export default function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<Role>("guest");

  useEffect(() => {
    try {
      const r = localStorage.getItem("pg-demo-role") as Role | null;
      if (r && r in roleLabel) setRoleState(r);
    } catch {}
  }, []);

  const setRole = (r: Role) => {
    setRoleState(r);
    try {
      localStorage.setItem("pg-demo-role", r);
    } catch {}
  };

  return <Ctx.Provider value={{ role, setRole }}>{children}</Ctx.Provider>;
}

export function RoleSwitcher() {
  const { role, setRole } = useRole();
  const [open, setOpen] = useState(false);
  return (
    <div className={`demo-role ${open ? "is-open" : ""}`}>
      <button className="demo-role__toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        Режим просмотра: <b>{roleLabel[role]}</b>
      </button>
      {open && (
        <div className="demo-role__menu" role="menu">
          <p>Только в прототипе: посмотреть сайт глазами разных посетителей.</p>
          {(Object.keys(roleLabel) as Role[]).map((r) => (
            <button
              key={r}
              role="menuitemradio"
              aria-checked={role === r}
              className={role === r ? "is-active" : ""}
              onClick={() => {
                setRole(r);
                setOpen(false);
              }}
            >
              {roleLabel[r]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
