"use client";

import { banners } from "@/data/banners";
import { getOverrides } from "@/lib/overrides";
import { AdBanner } from "./Blocks";
import { useAccount } from "./RoleProvider";

// Баннеры на главной: какие показывать, решает автор в админке
export default function HomeBanners() {
  const { ready } = useAccount();
  const o = ready ? getOverrides() : {};
  return (
    <>
      {banners
        .filter((b) => (b.hidden ? o.bannersOn?.includes(b.id) : !o.bannersOff?.includes(b.id)))
        .map((b) => (
          <AdBanner key={b.id} title={b.title} text={b.text} cta={b.cta} href={b.href} />
        ))}
    </>
  );
}
