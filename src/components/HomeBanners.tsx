"use client";

import { loadBanners, useBannersVersion } from "@/lib/banners";
import { AdBanner } from "./Blocks";
import { useAccount } from "./RoleProvider";

// Баннеры на главной: какие показывать и что в них написано, решает автор в админке
export default function HomeBanners() {
  const { ready } = useAccount();
  useBannersVersion();
  const ads = loadBanners().ads.filter((a) => !a.off);
  return (
    <>
      {ads.map((a) => (
        <AdBanner key={`${a.id}-${ready}`} title={a.title} kicker={a.kicker} text={a.text} avatar={a.avatar} cta={a.cta} href={a.href} image={a.image} pos={a.pos} />
      ))}
    </>
  );
}
