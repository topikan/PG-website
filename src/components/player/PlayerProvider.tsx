"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { findChapter as getChapter, findWork as getWork } from "@/lib/catalog";
import { asset, coverSrc } from "@/lib/asset";
import { audioLimit, levelOf, type Level } from "@/lib/access";
import { chName } from "@/data/works";
import { useAccount, useRole } from "../RoleProvider";
import { DIRECT_WAIT, directOff, hasMedia, MEDIA_KEY, mediaUrl, setDirectOff } from "@/lib/media";
import { flushPlaces, PLACES_EVT, pullPlaces, savePlace } from "@/lib/places";

/*
  Общий аудиоплеер сайта. Живёт в общем каркасе страницы, поэтому звук
  не обрывается при переходах между страницами. Умеет:
  - ознакомительные фрагменты по правилам автора (см. lib/access.ts);
  - запоминать, где человек остановился в каждой главе;
  - управление с экрана блокировки телефона и с клавиш мультимедиа (Media Session).
  Файлы — в хранилище; ссылку на главу даёт сервер (/api/media/), только если глава открыта слушателю.
*/

export interface Track {
  workSlug: string;
  chapterSlug: string;
  title: string; // название главы
  subtitle: string; // книга
  level: Level;
  cover?: string;
}

interface PlayerState {
  track: Track | null;
  playing: boolean;
  time: number;
  duration: number;
  rate: number;
  volume: number; // 0..1
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  full: boolean; // можно ли слушать главу целиком
  limit: number; // сколько секунд можно слушать (Infinity — без ограничения)
  previewEnded: boolean;
  missing: boolean;
  play: (t: Track) => void;
  toggle: () => void;
  seek: (s: number) => void;
  skip: (d: number) => void;
  cycleRate: () => void;
  next: () => void;
  close: () => void;
}

const Ctx = createContext<PlayerState | null>(null);
export const usePlayer = () => useContext(Ctx)!;

// Тишина на долю секунды: включается прямо в момент нажатия, чтобы телефон (особенно iPhone) «разрешил» звук,
// а настоящая ссылка на главу приходит с сервера чуть позже.
const SILENCE = "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA/+M4wAAAAAAAAAAAAEluZm8AAAAPAAAABQAAAkAAgICAgICAgICAgICAgICAgICAgKCgoKCgoKCgoKCgoKCgoKCgoKCgwMDAwMDAwMDAwMDAwMDAwMDAwMDg4ODg4ODg4ODg4ODg4ODg4ODg4P//////////////////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEUAAAAAAAAAJAvfcVLgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+MYxAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV/+MYxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxLEAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
const RATES = [1, 1.25, 1.5, 1.75, 2, 0.75];
const posKey = (t: Track) => `pg-pos:${t.workSlug}/${t.chapterSlug}`;
// что играло — чтобы после обновления страницы плеер остался на месте (на паузе), как в YouTube Music
const readPos = (t: Track): number => {
  try {
    const n = Number(localStorage.getItem(posKey(t)) || 0);
    return Number.isFinite(n) && n > 0 ? n : 0; // испорченное сохранение не ломает плеер
  } catch {
    return 0;
  }
};
const SAVED = "pg-player";
interface Saved {
  track: Track;
  at: number;
  dur: number;
  rate: number;
}
const readSaved = (): Saved | null => {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) || "null");
    if (!v || typeof v !== "object" || !v.track || typeof v.track.workSlug !== "string" || typeof v.track.chapterSlug !== "string") return null;
    return {
      track: v.track,
      at: Number.isFinite(v.at) && v.at > 0 ? v.at : 0,
      dur: Number.isFinite(v.dur) && v.dur > 0 ? v.dur : 0,
      rate: RATES.includes(v.rate) ? v.rate : 1,
    };
  } catch {
    return null;
  }
};

export default function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { role } = useRole();
  const { ready } = useAccount();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [previewEnded, setPreviewEnded] = useState(false);
  const [missing, setMissing] = useState(false); // у главы ещё нет аудиофайла
  const req = useRef(0); // номер последнего запроса ссылки — старые ответы не перебивают новые
  const live = useRef(false); // сейчас в плеере настоящая ссылка (а не тишина)
  const exp = useRef(0); // когда истекает ссылка (с запасом)
  const want = useRef(0); // где слушатель хочет быть (последняя перемотка или текущее место)
  const loading = useRef(false); // ссылка сейчас запрашивается — перемотки копятся в want

  // сколько можно слушать — по правилам доступа и ознакомительных фрагментов автора
  const limitFor = useCallback(
    (t: Track) => {
      const w = getWork(t.workSlug);
      // саундтрек книги открыт всем
      if (w && /^ost-\d+$/.test(t.chapterSlug) && w.soundtrack?.length) return Infinity;
      const c = w && getChapter(w, t.chapterSlug);
      return w && c ? audioLimit(role, w, c) : 0;
    },
    [role],
  );
  const limit = track ? limitFor(track) : Infinity;
  const full = limit === Infinity;

  // запомнить место в главе (для кнопки "Продолжить" и для других устройств человека)
  const now = useRef<{ track: Track | null; full: boolean }>({ track: null, full: false });
  useEffect(() => {
    now.current = { track, full };
  }, [track, full]);
  const keepPos = useCallback(() => {
    const { track: t, full: f } = now.current;
    const a = audio.current;
    if (!t || !f || !a) return;
    if (live.current && a.ended) return savePlace(posKey(t), "0"); // дослушали — в следующий раз с начала
    const at = Math.floor((live.current ? a.currentTime : want.current) || 0);
    if (at > 0 && !(live.current && a.readyState < 1)) savePlace(posKey(t), String(at));
  }, []);

  // один <audio> на весь сайт
  useEffect(() => {
    const a = new Audio();
    a.preload = "metadata";
    // громкость запоминается между визитами
    try {
      const v = Number(localStorage.getItem("pg-volume"));
      if (Number.isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem("pg-volume") !== null) {
        a.volume = v;
        setVolumeState(v);
      }
    } catch {}
    audio.current = a;
    const onTime = () => {
      if (!live.current) return;
      setTime(a.currentTime);
      if (!a.seeking) want.current = a.currentTime;
    };
    const onMeta = () => live.current && setDuration(a.duration || 0);
    const onPlay = () => live.current && setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      if (!live.current) return;
      keepPos();
      void flushPlaces();
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    return () => {
      a.pause();
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
    };
  }, [keepPos]);

  // после обновления страницы — тот же трек на том же месте, на паузе (браузер не даёт включить звук без нажатия)
  const restored = useRef(false);
  useEffect(() => {
    if (!ready || restored.current || !audio.current) return;
    restored.current = true;
    if (track) return;
    const v = readSaved();
    if (!v) return;
    const lim = limitFor(v.track);
    if (lim === 0) return; // глава больше не открыта этому человеку
    // место могло уйти вперёд на другом устройстве — тогда оно уже в сохранённых местах
    const at = lim === Infinity ? readPos(v.track) || v.at : Math.min(v.at, lim);
    live.current = false;
    want.current = at;
    setTrack(v.track);
    setTime(at);
    setDuration(v.dur);
    setRate(v.rate);
    setPlaying(false);
    if (lim !== Infinity && v.at >= lim) setPreviewEnded(true);
  }, [ready, track, limitFor]);

  // запоминаем, что играет и где (раз в несколько секунд и при уходе со страницы)
  useEffect(() => {
    if (!restored.current) return;
    const save = () => {
      try {
        if (!track) return localStorage.removeItem(SAVED);
        const a = audio.current;
        const at = live.current && a ? a.currentTime : want.current;
        localStorage.setItem(SAVED, JSON.stringify({ track, at: Math.floor(at || 0), dur: Math.round(duration || 0), rate }));
      } catch {}
    };
    save();
    const id = setInterval(save, 3000);
    window.addEventListener("pagehide", save);
    return () => {
      clearInterval(id);
      window.removeEventListener("pagehide", save);
    };
  }, [track, duration, rate]);

  // конец ознакомительного фрагмента
  useEffect(() => {
    const a = audio.current;
    if (!a || !track) return;
    if (time >= limit) {
      a.pause(); // просто останавливаем на границе фрагмента, без перемотки
      setPreviewEnded(true);
    }
  }, [time, limit, track]);

  // если доступ появился (например, оформили подписку) — снимаем ограничение
  useEffect(() => {
    if (full) setPreviewEnded(false);
  }, [full]);

  // запоминаем место, где остановились
  useEffect(() => {
    if (!track || !full) return;
    const id = setInterval(() => {
      try {
        keepPos();
      } catch {}
    }, 4000);
    return () => clearInterval(id);
  }, [track, full, keepPos]);

  // человек послушал дальше на другом устройстве, а здесь стоит на паузе — переставляем и здесь
  useEffect(() => {
    if (!track || !full) return;
    const on = (e: Event) => {
      const a = audio.current;
      if (!a || loading.current || !a.paused || !(e as CustomEvent<string[]>).detail?.includes(posKey(track))) return;
      const at = readPos(track);
      want.current = at;
      setTime(at);
      if (live.current && a.readyState >= 1) a.currentTime = at;
    };
    window.addEventListener(PLACES_EVT, on);
    return () => window.removeEventListener(PLACES_EVT, on);
  }, [track, full]);

  const wantPlay = useRef(false); // включали главу нажатием — после смены пути играем дальше сами
  const slow = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reload = useRef<(t: Track, at: number, autoplay: boolean) => Promise<void>>(async () => {});
  // ссылку на файл даёт сервер — только если глава открыта; ссылка временная
  const load = useCallback(
    async (t: Track, at: number, autoplay: boolean, fresh = false) => {
      const a = audio.current;
      if (!a) return;
      const my = ++req.current;
      wantPlay.current = autoplay;
      loading.current = true;
      want.current = at;
      // включили главу: заодно спрашиваем, не слушал ли человек её на другом устройстве (ждём не дольше полутора секунд)
      const [r] = await Promise.all([
        mediaUrl(t.workSlug, t.chapterSlug, "audio"),
        fresh ? Promise.race([pullPlaces(), new Promise<void>((ok) => setTimeout(ok, 1500))]) : null,
      ]);
      if (my !== req.current) return; // пока ждали, включили другую главу
      loading.current = false;
      if (fresh && want.current === at) want.current = readPos(t);
      at = want.current; // пока ждали ссылку, могли перемотать
      if (!r) {
        live.current = false;
        a.pause();
        a.removeAttribute("src");
        setMissing(true);
        return;
      }
      live.current = true;
      exp.current = Date.now() + (r.ttl - 30) * 1000;
      a.src = r.url;
      a.playbackRate = rate;
      clearTimeout(slow.current);
      // хранилище молчит — у провайдера может быть закрыт его адрес: берём тот же файл через сайт
      if (r.direct)
        slow.current = setTimeout(() => {
          if (my !== req.current || a.readyState > 0) return;
          setDirectOff(true);
          void reload.current(t, want.current, autoplay);
        }, DIRECT_WAIT * 1000);
      const go = () => {
        if (at > 0) a.currentTime = at;
        if (autoplay) a.play().catch(() => {});
      };
      if (a.readyState >= 1) go();
      else a.addEventListener("loadedmetadata", go, { once: true });
    },
    [rate],
  );
  useEffect(() => {
    reload.current = load;
  }, [load]);

  const play = useCallback(
    (t: Track) => {
      const a = audio.current;
      if (!a || limitFor(t) === 0) return; // закрытая глава не играет
      const same = track && track.workSlug === t.workSlug && track.chapterSlug === t.chapterSlug;
      if (same && live.current) {
        if (!previewEnded) a.play().catch(() => {});
        return;
      }
      if (same && !loading.current && !missing && want.current > 0) {
        // плеер восстановлен после обновления страницы — продолжаем с того же места
        if (previewEnded) return;
        a.src = SILENCE;
        a.play().catch(() => {});
        return void load(t, want.current, true);
      }
      keepPos(); // где остановились в прошлой главе
      now.current = { track: t, full: limitFor(t) === Infinity };
      setTrack(t);
      setPreviewEnded(false);
      const w = getWork(t.workSlug);
      const c = w && getChapter(w, t.chapterSlug);
      const ost = /^ost-(\d+)$/.exec(t.chapterSlug);
      const tr = ost ? w?.soundtrack?.[Number(ost[1]) - 1] : undefined;
      const has = ost ? !!tr && (!!tr.has || MEDIA_KEY.test(tr.file || "")) : !!c && hasMedia(c, "audio");
      setMissing(!has);
      if (!has) {
        req.current++;
        loading.current = false;
        want.current = 0;
        live.current = false;
        a.pause();
        a.removeAttribute("src");
        return;
      }
      try {
        if (!t.chapterSlug.startsWith("ost-")) savePlace(`pg-last:${t.workSlug}`, t.chapterSlug); // для кнопки «Продолжить слушать»
      } catch {}
      // разрешение на звук — прямо сейчас, пока длится нажатие
      live.current = false;
      a.src = SILENCE;
      a.play().catch(() => {});
      const whole = limitFor(t) === Infinity;
      load(t, whole ? readPos(t) : 0, true, whole);
    },
    [track, previewEnded, missing, limitFor, load, keepPos],
  );

  // ссылка истекла (долгая пауза) или связь моргнула — берём новую и продолжаем с того же места
  useEffect(() => {
    const a = audio.current;
    if (!a || !track) return;
    let tries = 0;
    const onErr = () => {
      if (!live.current || tries >= 3) return;
      tries++;
      // файл не открылся совсем — пробуем другой путь (через сайт или снова напрямую)
      const never = a.readyState === 0;
      if (never) setDirectOff(!directOff());
      const at = Math.max(want.current, a.currentTime || 0) || time;
      load(track, at, !a.paused || playing || (never && wantPlay.current));
    };
    const onOk = () => (tries = 0);
    a.addEventListener("error", onErr);
    a.addEventListener("playing", onOk);
    return () => {
      a.removeEventListener("error", onErr);
      a.removeEventListener("playing", onOk);
    };
  }, [track, load, time, playing]);

  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a || !track) return;
    if (a.paused) {
      if (previewEnded) return;
      if (!live.current) {
        if (loading.current) return;
        // после обновления страницы: разрешение на звук прямо в нажатии, потом ссылка и то же место
        a.src = SILENCE;
        a.play().catch(() => {});
        return void load(track, want.current, true);
      }
      // ссылка истекла, пока стояли на паузе — берём новую и продолжаем с того же места
      if (live.current && Date.now() > exp.current) return void load(track, a.currentTime, true);
      a.play().catch(() => {});
    } else a.pause();
  }, [track, previewEnded, load]);

  const seek = useCallback(
    (s: number) => {
      const a = audio.current;
      if (!a) return;
      const max = Math.min(limit, a.duration || duration || limit);
      const to = Math.max(0, Math.min(s, max));
      if (s < limit) setPreviewEnded(false);
      if (loading.current) return void (want.current = to); // ссылка в пути — перемотаем, когда придёт
      if (!live.current) {
        // восстановленный плеер ещё не загружен — запоминаем место, начнём с него
        want.current = to;
        return void setTime(to);
      }
      want.current = to;
      // ссылка уже истекла — перемотка на новое место требует новой ссылки
      if (live.current && track && Date.now() > exp.current) return void load(track, to, !a.paused);
      a.currentTime = to;
    },
    [limit, track, load, duration],
  );

  const skip = useCallback((d: number) => seek((loading.current ? want.current : audio.current?.currentTime || 0) + d), [seek]);

  const cycleRate = useCallback(() => {
    const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(r);
    if (audio.current) audio.current.playbackRate = r;
  }, [rate]);

  const next = useCallback(() => {
    if (!track) return;
    const w = getWork(track.workSlug);
    const list = w?.chapters?.filter((c) => c.formats.includes("audio")) || [];
    const i = list.findIndex((c) => c.slug === track.chapterSlug);
    const n = list[i + 1];
    if (w && n && audioLimit(role, w, n) > 0)
      play({
        workSlug: w.slug,
        chapterSlug: n.slug,
        title: chName(n),
        subtitle: `${w.title}${w.part ? `. ${w.part}` : ""}`,
        level: levelOf(w, n, "audio"),
        cover: n.cover || w.cover,
      });
  }, [track, play, role]);

  const setVolume = useCallback((v: number) => {
    const a = audio.current;
    const val = Math.min(1, Math.max(0, v));
    setVolumeState(val);
    setMuted(val === 0);
    if (a) {
      a.volume = val;
      a.muted = val === 0;
    }
    try {
      localStorage.setItem("pg-volume", String(val));
    } catch {}
  }, []);

  const toggleMute = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    // если громкость стояла на нуле — «включить звук» возвращает её на половину
    if (muted && volume === 0) return setVolume(0.5);
    a.muted = !muted;
    setMuted(!muted);
  }, [muted, volume, setVolume]);

  const close = useCallback(() => {
    keepPos();
    void flushPlaces();
    audio.current?.pause();
    setTrack(null);
  }, [keepPos]);

  // следующая глава после окончания
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onEnd = () => live.current && full && next(); // тишина-«разрешение» не переключает главу
    a.addEventListener("ended", onEnd);
    return () => a.removeEventListener("ended", onEnd);
  }, [next, full]);

  // экран блокировки и клавиши мультимедиа
  useEffect(() => {
    if (!("mediaSession" in navigator) || !track) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: track.title,
      artist: "Паль Городенский",
      album: track.subtitle,
      artwork: track.cover
        ? [
            { src: coverSrc(track.cover, 600), sizes: "600x900" },
            { src: coverSrc(track.cover, 1200), sizes: "1200x1800" },
          ]
        : [{ src: asset("/icons/icon-512.png"), sizes: "512x512", type: "image/png" }],
    });
    ms.setActionHandler("play", () => toggle());
    ms.setActionHandler("pause", () => toggle());
    ms.setActionHandler("seekbackward", () => skip(-15));
    ms.setActionHandler("seekforward", () => skip(15));
    ms.setActionHandler("nexttrack", () => next());
    try {
      ms.setActionHandler("seekto", (d) => d.seekTime != null && seek(d.seekTime));
    } catch {}
  }, [track, toggle, skip, next, seek]);

  // экран блокировки: состояние «играет/пауза» и полоса прогресса (телефон показывает их при выключенном экране)
  useEffect(() => {
    if (!("mediaSession" in navigator) || !track) return;
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    const a = audio.current;
    if (!a || !Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({ duration, playbackRate: rate || 1, position: Math.min(a.currentTime, duration) });
    } catch {}
  }, [track, playing, duration, rate]);

  const value = useMemo(
    () => ({ track, playing, time, duration, rate, volume, muted, setVolume, toggleMute, full, limit, previewEnded, missing, play, toggle, seek, skip, cycleRate, next, close }),
    [track, playing, time, duration, rate, volume, muted, setVolume, toggleMute, full, limit, previewEnded, missing, play, toggle, seek, skip, cycleRate, next, close],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
