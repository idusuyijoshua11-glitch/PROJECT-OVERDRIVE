
import { useCallback, useEffect, useRef, useState } from "react";
import "./intro.css";

export async function preloadAssets(
  urls: string[],
  onProgress: (percent: number) => void,
): Promise<void> {
  const total = urls.length;

  if (total === 0) {
    onProgress(100);
    return;
  }

  let done = 0;

  const bump = () => {
    done += 1;
    onProgress((done / total) * 100);
  };

  await Promise.all(
    urls.map(async (url) => {
      try {
        if (/\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/i.test(url)) {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = url;
          });
        } else {
          const res = await fetch(url);
          await res.blob();
        }
      } catch {
        // Missing assets must not block the game.
      } finally {
        bump();
      }
    }),
  );
}

export interface GameIntroProps {
  redmagicLogo: string;
  introVideo: string;
  overdriveLogo: string;
  onComplete: () => void;
  load?: (report: (percent: number) => void) => Promise<void>;
  assets?: string[];
  fallbackSeconds?: number;
  waitForVideo?: boolean;
}

type Phase = "logo" | "black" | "video" | "done";

const LOGO_HOLD_MS = 2800;
const GAP_MS = 400;

function statusFor(p: number): string {
  if (p >= 100) return "Ready";
  if (p < 25) return "Warming up the engine";
  if (p < 50) return "Loading tracks";
  if (p < 75) return "Tuning your ride";
  return "Final checks";
}

export function GameIntro({
  redmagicLogo,
  introVideo,
  overdriveLogo,
  onComplete,
  load,
  assets,
  fallbackSeconds = 6,
}: GameIntroProps) {
  const [phase, setPhase] = useState<Phase>("logo");
  const [ready, setReady] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);

  const target = useRef(0);
  const shown = useRef(0);
  const startedLoad = useRef(false);
  const finished = useRef(false);

  const phaseRef = useRef<Phase>("logo");
  const completeRef = useRef(onComplete);

  const cfg = useRef({
    simulated: !load && !(assets && assets.length),
    fallbackSeconds,
  });

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    cfg.current = {
      simulated: !load && !(assets && assets.length),
      fallbackSeconds,
    };
  }, [load, assets, fallbackSeconds]);

  const finish = useCallback(() => {
    if (finished.current) return;

    finished.current = true;

    if (videoRef.current) {
      videoRef.current.pause();
    }

    phaseRef.current = "done";
    setPhase("done");
    completeRef.current();
  }, []);

  useEffect(() => {
    if (startedLoad.current) return;

    startedLoad.current = true;

    const report = (p: number) => {
      target.current = Math.max(
        target.current,
        Math.min(100, p),
      );
    };

    void (async () => {
      try {
        if (load) {
          await load(report);
        } else if (assets && assets.length) {
          await preloadAssets(assets, report);
        } else {
          return;
        }
      } catch {
        // Continue to the intro completion.
      }

      report(100);
    })();
  }, [load, assets]);

  useEffect(() => {
    const a = window.setTimeout(
      () => setPhase("black"),
      LOGO_HOLD_MS,
    );

    const b = window.setTimeout(
      () => setPhase("video"),
      LOGO_HOLD_MS + GAP_MS,
    );

    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);

  useEffect(() => {
    if (phase !== "video") return;

    const video = videoRef.current;

    if (!video) return;

    video.currentTime = 0;
    video.muted = false;

    video.play().catch(() => {
      video.muted = true;

      video.play().catch((error) => {
        console.error(
          "[GameIntro] Intro video could not play:",
          error,
        );
      });
    });
  }, [phase]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let simStart = 0;

    const paint = (progress: number) => {
      const whole = Math.floor(progress);

      rootRef.current?.style.setProperty(
        "--p",
        progress.toFixed(2),
      );

      if (pctRef.current) {
        pctRef.current.textContent = String(whole);
      }

      if (statusRef.current) {
        statusRef.current.textContent = statusFor(progress);
      }

      barRef.current?.setAttribute(
        "aria-valuenow",
        String(whole),
      );
    };

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const config = cfg.current;

      if (
        config.simulated &&
        phaseRef.current === "video"
      ) {
        if (!simStart) simStart = now;

        target.current = Math.max(
          target.current,
          Math.min(
            100,
            ((now - simStart) / 1000 / config.fallbackSeconds) * 100,
          ),
        );
      }

      let progress = shown.current;

      progress +=
        (target.current - progress) *
        (1 - Math.exp(-dt * 5));

      if (target.current - progress < 0.05) {
        progress = target.current;
      }

      shown.current = progress;
      paint(progress);

      if (
        progress >= 100 &&
        phaseRef.current === "video"
      ) {
        setReady(true);
        finish();
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, [finish]);

  if (phase === "done") return null;

  return (
    <div
      ref={rootRef}
      className="gi"
      data-phase={phase}
      data-ready={ready}
      onPointerDown={() => {
        const video = videoRef.current;

        if (video && video.muted) {
          video.muted = false;
        }
      }}
    >
      <img
        className="gi-rm"
        src={redmagicLogo}
        alt="RedMagic"
        draggable={false}
      />

      <video
        ref={videoRef}
        className="gi-video"
        src={introVideo}
        playsInline
        preload="auto"
        onError={(event) => {
          console.error(
            "[GameIntro] Intro video failed:",
            event.currentTarget.error,
          );
        }}
      />

      <div className="gi-tint" />

      <div className="gi-streaks" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <i
            key={i}
            style={{
              top: `${(i * 37 + 11) % 92}%`,
              width: `${18 + ((i * 13) % 30)}vw`,
              animationDelay: `${((i * 37) % 26) / 10}s`,
              animationDuration: `${0.9 + (i % 5) * 0.25}s`,
            }}
          />
        ))}
      </div>

      <div className="gi-vig" />
      <div className="gi-letter gi-letter-top" />
      <div className="gi-letter gi-letter-bot" />

      <div className="gi-title">
        <img
          className="gi-od"
          src={overdriveLogo}
          alt="Project Overdrive"
          draggable={false}
        />
      </div>

      <div className="gi-flash" />

      <div className="gi-hud">
        <div className="gi-row">
          <span className="gi-status" ref={statusRef}>
            Warming up the engine
          </span>

          <span className="gi-pct">
            <b ref={pctRef}>0</b>
            <small>%</small>
          </span>
        </div>

        <div
          className="gi-bar"
          ref={barRef}
          role="progressbar"
          aria-label="Loading"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
        >
          <div className="gi-seg gi-track" />

          <div className="gi-fillwrap">
            <div className="gi-seg gi-fill" />
          </div>

          <div className="gi-tip" />
        </div>
      </div>
    </div>
  );
}
