"use client";

import { useEffect, useRef, useState } from "react";
import { asset } from "@/lib/asset";
import { PREVIEW_SECONDS } from "@/lib/access";
import { usePlayer } from "../player/PlayerProvider";

// Видео главы/серии. Без полного доступа — только начало.
// В прототипе тестовый ролик 12 секунд, фрагмент — первые 6.
export default function VideoPlayer({ full }: { full: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  const [ended, setEnded] = useState(false);
  const player = usePlayer();
  const limit = full ? Infinity : Math.min(PREVIEW_SECONDS, 6);

  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const onTime = () => {
      if (el.currentTime >= limit) {
        el.pause();
        setEnded(true);
      }
    };
    // включили видео — ставим аудиоплеер на паузу
    const onPlay = () => player.playing && player.toggle();
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("play", onPlay);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("play", onPlay);
    };
  }, [limit, player]);

  useEffect(() => setEnded(false), [full]);

  return (
    <div className="video">
      <video
        ref={v}
        src={asset("/media/test-video.mp4")}
        controls
        controlsList="nodownload noplaybackrate"
        disablePictureInPicture
        playsInline
        preload="metadata"
        onContextMenu={(e) => e.preventDefault()}
      />
      {ended && <div className="video__gate">Ознакомительный фрагмент закончился</div>}
    </div>
  );
}
