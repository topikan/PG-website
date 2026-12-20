"use client";

import { useRouter } from "next/navigation";
import { cameFromFeed, rememberFeed } from "@/lib/feed";
import { IconChevronUp } from "./Icons";

// «Свернуть» на открытой новости / благодарности: обратно в ленту, к этой же карточке
export default function CollapseButton({ feed, id, to }: { feed: "news" | "thanks"; id: string; to: string }) {
  const router = useRouter();
  return (
    <button
      className="btn btn--ghost btn--sm post__collapse"
      onClick={() => {
        const back = cameFromFeed(feed, id) && window.history.length > 1;
        rememberFeed(feed, id); // лента покажет эту карточку
        if (back) router.back();
        else router.push(to);
      }}
    >
      <IconChevronUp size={16} /> Свернуть
    </button>
  );
}
