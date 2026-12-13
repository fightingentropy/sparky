import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { DemoCue } from "./demo";

type Point = { x: number; y: number; clearanceX?: number; clearanceY?: number };
type PlayerProps = {
  cues: DemoCue[];
  canvas: RefObject<HTMLCanvasElement | null>;
  draw: (cue: DemoCue, fraction: number) => Point | undefined;
  close: () => void;
};

export function reducedMotion() {
  return (
    document.documentElement.classList.contains("reduce-motion") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// The bench projects each highlighted contact into canvas coordinates. Leave
// a gap for the contact and probe, and keep the tail pointing at the contact
// even when the bubble has to slide away from a corner.
function positionBubble(bubble: HTMLDivElement, canvas: HTMLCanvasElement, point: Point) {
  const area = canvas.parentElement!;
  const w = area.clientWidth,
    h = area.clientHeight;
  const bw = bubble.offsetWidth,
    bh = bubble.offsetHeight;
  const gap = Math.min(56, Math.max(32, h * 0.09));
  const { x, y } = point;
  const dx = Math.max(gap, point.clearanceX ?? 0);
  const dy = Math.max(gap, point.clearanceY ?? 0);
  const clamp = (v: number, max: number) => Math.max(10, Math.min(max - 10, v));
  let left: number, top: number, side: string, tail: number;
  const verticalRoom = Math.max(y, h - y) - bh - dy;
  const horizontalRoom = Math.max(x, w - x) - bw - dx;
  if (verticalRoom >= 10 || verticalRoom >= horizontalRoom) {
    const above = y >= bh + dy + 10 || y > h / 2;
    left = clamp(x - bw / 2, w - bw);
    top = clamp(above ? y - dy - bh : y + dy, h - bh);
    side = above ? "bottom" : "top";
    tail = clamp(x - left - 10, bw - 20) + 10;
  } else {
    const before = x > w / 2;
    left = clamp(before ? x - dx - bw : x + dx, w - bw);
    top = clamp(y - bh / 2, h - bh);
    side = before ? "right" : "left";
    tail = clamp(y - top - 10, bh - 20) + 10;
  }
  bubble.dataset.side = side;
  bubble.style.setProperty("--tail", tail + "px");
  bubble.style.setProperty("--cloud-x", left + area.offsetLeft + "px");
  bubble.style.setProperty("--cloud-y", top + area.offsetTop + "px");
}

const icons = {
  previous: "M16 5l-7 7 7 7",
  next: "M8 5l7 7-7 7",
  play: "M6 4v16l13-8z",
  pause: "M8 5v14M16 5v14",
  again: "M4 11a8 8 0 1 1 2 7M4 4v7h7"
};

function TransportIcon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "pause" ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  );
}

export function DemoPlayer({ cues, canvas, draw, close }: PlayerProps) {
  const [index, setIndex] = useState(0);
  const [reduced] = useState(reducedMotion);
  const [playing, setPlaying] = useState(!reduced);
  const [ended, setEnded] = useState(false);
  const elapsed = useRef(0);
  const cloud = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const cue = cues[index];

  useEffect(() => {
    play.current?.focus({ preventScroll: true });
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    function visibility() {
      if (document.hidden) setPlaying(false);
    }
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [close]);

  useLayoutEffect(() => {
    const bubble = cloud.current!;
    const element = canvas.current!;
    const motion = cue.command?.type === "test" ? 1650 : 1280;
    const duration = Math.max(4300, (cue.title.length + cue.why.length) * 47);
    let frame = 0;
    let last = performance.now();
    let fraction = -1;
    let anchor: Point | undefined;
    function paint(resize = false) {
      const amount = reduced ? 1 : Math.min(1, Math.max(0, (elapsed.current - 320) / motion));
      if (amount !== fraction || resize) {
        const point = draw(cue, amount);
        if (point && (resize || point.x !== anchor?.x || point.y !== anchor?.y)) {
          positionBubble(bubble, element, point);
          anchor = point;
        }
        fraction = amount;
      }
      const progress = reduced && !playing ? 1 : Math.min(1, elapsed.current / duration);
      if (fill.current) fill.current.style.transform = "scaleX(" + progress + ")";
    }
    function tick(now: number) {
      elapsed.current += Math.min(100, Math.max(0, now - last));
      last = now;
      paint();
      if (elapsed.current < duration) {
        frame = requestAnimationFrame(tick);
      } else if (index + 1 < cues.length) {
        elapsed.current = 0;
        setIndex(index + 1);
      } else {
        setEnded(true);
        setPlaying(false);
      }
    }
    paint();
    if (playing) frame = requestAnimationFrame(tick);
    const observer = new ResizeObserver(() => paint(true));
    observer.observe(element);
    observer.observe(bubble);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [index, cue, cues.length, canvas, draw, playing, reduced]);

  function seek(next: number) {
    elapsed.current = playing ? 0 : 2000;
    setIndex(next);
    setEnded(false);
  }
  function toggle() {
    if (ended) {
      elapsed.current = 0;
      setIndex(0);
      setEnded(false);
    }
    setPlaying(!playing);
  }
  const action = ended ? "Play again" : playing ? "Pause" : "Play";
  return (
    <div className="pv-transport">
      <div className="pv-cloud" ref={cloud} aria-live="polite" aria-atomic="true">
        <strong>{cue.title}</strong>
        <span>{cue.why}</span>
      </div>
      <div className="pv-demo-counter">
        <span aria-label={`Action ${index + 1} of ${cues.length}`}>
          {index + 1} / {cues.length}
        </span>
        <div className="pv-film" aria-hidden="true">
          {cues.map((_, i) => (
            <span key={i}>
              <i ref={index === i ? fill : null} style={{ transform: i < index ? "scaleX(1)" : "scaleX(0)" }} />
            </span>
          ))}
        </div>
      </div>
      <div className="pv-views" role="group" aria-label="Demonstration playback">
        <button
          aria-label="Previous action"
          title="Previous action"
          disabled={index === 0}
          onClick={() => seek(index - 1)}
        >
          <TransportIcon name="previous" />
        </button>
        <button className="pv-play" ref={play} aria-label={action} title={action} onClick={toggle}>
          <TransportIcon name={ended ? "again" : playing ? "pause" : "play"} />
        </button>
        <button
          aria-label="Next action"
          title="Next action"
          disabled={index + 1 === cues.length}
          onClick={() => seek(index + 1)}
        >
          <TransportIcon name="next" />
        </button>
      </div>
    </div>
  );
}
