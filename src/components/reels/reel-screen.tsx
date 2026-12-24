import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Play, Square, Volume2, VolumeX } from "lucide-react";
import { aspectValue } from "@/lib/reels";
import { prefersLightMedia } from "./media-preferences";
import { pickActive, VISIBLE } from "./reel-active";

// One shared store so only one <video> exists on the page at a time.
const ratios = new Map<string, number>();
const listeners = new Set<() => void>();
let tapped: string | null = null;
let active: string | null = null;

function update() {
  if (tapped && (ratios.get(tapped) ?? 0) < VISIBLE) tapped = null;
  const next = pickActive(ratios, tapped);
  if (next === active) return;
  active = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Poster first. Muted autoplay while in view; tap for sound. */
export function ReelScreen({
  poster,
  video,
  title,
  ratio,
}: {
  poster: string | null;
  video: string | null;
  title: string;
  ratio?: string | null;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const isActive = useSyncExternalStore(subscribe, () => active === id, () => false);
  // null = follow the visitor's data and motion settings; true/false = their tap.
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [allowAuto, setAllowAuto] = useState(false);
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = Boolean(video) && isActive && !failed && (wanted ?? allowAuto);

  useEffect(() => {
    const element = box.current;
    if (!element || !video) return;
    setAllowAuto(!prefersLightMedia());
    const observer = new IntersectionObserver(
      ([entry]) => {
        ratios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0);
        update();
      },
      { threshold: [0, VISIBLE, 0.9, 1] },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      ratios.delete(id);
      update();
    };
  }, [id, video]);

  useEffect(() => {
    if (!isActive) {
      setSound(false);
      setPlaying(false);
    }
  }, [isActive]);

  useEffect(() => {
    if (!mounted) return;
    player.current?.play().catch(() => setPlaying(false));
    const onHide = () => {
      if (document.hidden) player.current?.pause();
      else void player.current?.play().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [mounted]);

  function start(withSound: boolean) {
    // Mount the video inside the tap so phones allow it to play with sound.
    flushSync(() => {
      setFailed(false);
      setWanted(true);
      setSound(withSound);
      tapped = id;
      update();
    });
    const element = player.current;
    if (!element) return;
    element.muted = !withSound;
    element.play().catch(() => {
      element.muted = true;
      setSound(false);
      void element.play().catch(() => undefined);
    });
  }

  return (
    <div ref={box} className="reel-screen" style={{ aspectRatio: aspectValue(ratio) }}>
      {poster ? (
        <img src={poster} alt={title} loading="lazy" decoding="async" />
      ) : (
        <span className="reel-screen__title">{title}</span>
      )}
      {mounted && (
        <video
          ref={player}
          src={video ?? undefined}
          poster={poster ?? undefined}
          muted={!sound}
          loop
          playsInline
          preload="auto"
          aria-label={title}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setFailed(true)}
        />
      )}
      {video && (
        <>
          <button
            type="button"
            className="reel-screen__tap"
            onClick={() => start(!playing || !sound)}
            aria-label={playing && sound ? `Mute ${title}` : `Play ${title} with sound`}
          >
            <span className="reel-screen__hint" aria-hidden>
              {!playing ? (
                <><Play size={15} /> {failed ? "Retry" : "Watch"}</>
              ) : sound ? (
                <><Volume2 size={15} /> Sound on</>
              ) : (
                <><VolumeX size={15} /> Tap for sound</>
              )}
            </span>
          </button>
          {playing && (
            <button
              type="button"
              className="reel-screen__pause"
              onClick={() => setWanted(false)}
              aria-label={`Stop ${title}`}
            >
              <Square size={14} aria-hidden />
            </button>
          )}
        </>
      )}
    </div>
  );
}
