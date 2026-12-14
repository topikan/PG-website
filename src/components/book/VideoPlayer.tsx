"use client";

import { useEffect, useRef } from "react";
import { asset } from "@/lib/asset";
import { usePlayer } from "../player/PlayerProvider";
import { IconLock } from "../Icons";

// Видео серии. Бесплатные серии открыты всем, платные без доступа закрыты (правило автора).
// В прототипе — тестовый ролик 12 секунд.
export default function VideoPlayer({ open }: { open: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  const player = usePlayer();

  useEffect(() => {
    const el = v.current;
    if (!el) return;
    // включили видео — ставим аудиоплеер на паузу
    const onPlay = () => player.playing && player.toggle();
    el.addEventListener("play", onPlay);
    return () => el.removeEventListener("play", onPlay);
  }, [player]);

  if (!open)
    return (
      <div className="video video--locked">
        <IconLock size={34} />
        <span>Серия закрыта</span>
      </div>
    );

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
    </div>
  );
}
