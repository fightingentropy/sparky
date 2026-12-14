import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createBench, type View } from "./bench";
import { DemoPlayer, reducedMotion } from "./DemoPlayer";
import { demoFrame, demonstration, type DemoCue } from "./demo";
import {
  apply,
  available,
  connected,
  display,
  expected,
  prospective,
  restore,
  save,
  saveKey,
  schedule,
  start,
  tripped,
  type Command,
  type Session
} from "./engine";
import { boardAt, chapters, mftStart, modes, steps, terminals, type Lead } from "./lesson";
import "./Practice.css";

function initialSession() {
  try {
    return restore(localStorage.getItem(saveKey));
  } catch {
    return start();
  }
}

function Icon({ name }: { name: "back" | "menu" | "log" | "reset" | "close" | "help" | "check" | "play" }) {
  const paths = {
    back: "M14 5l-7 7 7 7",
    menu: "M4 6h16M4 12h16M4 18h16",
    log: "M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6M9 16h6",
    reset: "M4 11a8 8 0 1 1 2 7M4 4v7h7",
    close: "M6 6l12 12M6 18 18 6",
    play: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8.5v7l5.5-3.5z",
    help: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18M9.5 9a2.5 2.5 0 1 1 4 2c-1.3 1-1.5 1.3-1.5 2.4M12 16.8v.1",
    check: "m5 12 4 4L19 6"
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

type Sheet = "Job log" | "Test points" | "Practice options" | "New session";
function SheetView({ title, close, children }: { title: Sheet; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Open the log with the relevant results in view, including the readings
    // needed by calculation steps towards the end of the exercise.
    const result = dialog.querySelector('.pv-chapter [aria-current="step"]')
      ?? dialog.querySelector(".pv-chapter[open] li:last-child");
    if (result) {
      dialog.scrollTop = Math.max(0, result.getBoundingClientRect().bottom - dialog.getBoundingClientRect().bottom + 12);
    }
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="pv-sheet"
      ref={ref}
      aria-labelledby="pv-sheet-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section>
        <header>
          <h2 id="pv-sheet-title">{title}</h2>
          <button className="pv-icon" onClick={close} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}

function JobLog({ s, busy, revisit }: { s: Session; busy: boolean; revisit: (index: number) => void }) {
  const saved = s.resume ?? s;
  const entries = schedule(saved).map((row, index) => ({ ...row, index }));
  return (
    <>
      <p>
        DB 01 · Ring final · B32 · Type A · 30 mA
        <br />
        Practice only. This is not a certificate.
      </p>
      {saved.repaired && (
        <p className="pv-note">
          The supervisor corrected {s.fault === "cpc" ? "an open CPC (OL)" : "low L–E insulation (0.35 MΩ)"}. Only
          accepted retest results appear below.
        </p>
      )}
      {entries.length > 0 && (
        <p>
          {busy
            ? "Wait for the test to finish before replaying a check."
            : tripped(s)
              ? "Record the trip time before replaying a check."
              : "Replay a completed check without losing your place or results."}
        </p>
      )}
      {chapters.map((name, index) => {
        const rows = entries.filter((row) => row.chapter === index);
        const total = steps.filter((step) => step.chapter === index).length;
        return (
          <details className="pv-chapter" key={name} open={index === steps[s.index]?.chapter}>
            <summary>
              {name}{" "}
              <small>
                {rows.length} / {total}
              </small>
            </summary>
            <ol>
              {rows.map((row) => (
                <li key={row.index}>
                  <button
                    disabled={busy || tripped(s) || row.index === s.index}
                    aria-current={row.index === s.index ? "step" : undefined}
                    onClick={() => revisit(row.index)}
                  >
                    <span>
                      {row.index + 1}. {row.title}
                    </span>
                    <span>
                      {row.value}
                      {row.calculation && <small>{row.calculation}</small>}
                    </span>
                    <Icon name="back" />
                  </button>
                </li>
              ))}
            </ol>
            {rows.length === 0 && <p>No completed checks yet.</p>}
          </details>
        );
      })}
    </>
  );
}

function LeadButton({ s, lead, send }: { s: Session; lead: Lead; send: (cmd: Command) => void }) {
  const point = s[lead];
  const name = lead === "red" ? "Red" : "Black";
  return (
    <button
      className={"pv-lead pv-" + lead}
      aria-pressed={s.selected === lead}
      disabled={tripped(s)}
      onClick={() => send({ type: "select", lead })}
    >
      <i aria-hidden="true" />
      <span>
        {name}
        <b>{s.shorted ? "Joined" : point ? terminals[point] : "Parked"}</b>
      </span>
    </button>
  );
}

function testCaption(s: Session, hints: boolean) {
  const step = steps[s.index];
  if (step.kind === "null")
    return s.mode !== "Ω"
      ? "Select Ω on the dial"
      : s.shorted
        ? "Press NULL to compensate"
        : "Drag one tip to the other";
  if (step.kind !== "read") return "";
  const indicator = step.range === "Indicator";
  if (!indicator && s.mode !== step.range && connected(s)) return "Park leads to change range";
  if (!indicator && s.mode !== step.range) return hints ? "Select " + step.range : "Select the test range";
  if (expected(s)) return "Assess the reading";
  const pair = step.pair.map((p) => terminals[p]).join("  /  ");
  if (s.red && s.black && step.pair.includes(s.red) && step.pair.includes(s.black)) return "Press TEST on the meter";
  return hints ? pair : "Connect the probes";
}

export function Practice({ onClose }: { onClose?: () => void }) {
  const [s, set] = useState(initialSession);
  const [sheet, open] = useState<Sheet | null>(null);
  const [guided, guide] = useState(!s.fault);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [view, setView] = useState<View>("all");
  const [demo, setDemo] = useState<DemoCue[] | null>(null);
  const [preview, setPreview] = useState<{ cue: DemoCue; frame: ReturnType<typeof demoFrame> } | null>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const bench = useRef<ReturnType<typeof createBench> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const step = steps[s.index];
  const complete = !step;
  const meter = step?.kind === "read" || step?.kind === "null";
  const indicator = s.index < mftStart;
  // The dock follows the animation, but only the learner's session drives
  // the lesson index, job log, progress bar and persisted state.
  const shown = preview?.frame.state ?? s;
  const measuring = preview?.frame.testing ?? busy;
  const action = preview?.cue.command;
  const b = boardAt(shown.index);
  const value = display(shown);
  const insulationTest = measuring && shown.mode === "500 V";
  const safe = !insulationTest && b.locked && !b.source && (step?.chapter ?? 0) >= 2;
  const supply = insulationTest
    ? "500 V test"
    : b.source
      ? "Live supply ports"
      : safe
        ? "Proved dead"
        : b.locked
          ? "Locked off"
          : b.main
            ? tripped(shown)
              ? "RCBO tripped"
              : b.rcbo
                ? "Ring live"
                : "Main on"
            : "Main off";
  const currentSession = useRef(s);
  useEffect(() => {
    currentSession.current = s;
  }, [s]);
  const send = useCallback((cmd: Command) => {
    if (timer.current !== undefined) return;
    if (cmd.type === "test") {
      // Validate before showing a TEST output, especially on live circuits.
      const measured = apply(currentSession.current, cmd);
      if (measured.message || measured === currentSession.current) {
        set(measured);
        return;
      }
      setBusy(true);
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        set(measured);
        setBusy(false);
      }, 700);
    } else set((prev) => apply(prev, cmd));
  }, []);
  useEffect(() => {
    try {
      bench.current = createBench(canvas.current!, send);
    } catch (error) {
      console.error("Could not initialise the practice board", error);
      setUnavailable(true);
    }
    return () => {
      window.clearTimeout(timer.current);
      bench.current?.dispose();
      bench.current = null;
    };
  }, [send]);
  useEffect(() => {
    if (!demo) bench.current?.update(s, busy, guided, !reducedMotion());
  }, [s, busy, guided, demo]);
  const drawDemo = useCallback((cue: DemoCue, fraction: number) => {
    const frame = demoFrame(cue, fraction);
    setPreview((previous) => (previous?.cue === cue && previous.frame === frame ? previous : { cue, frame }));
    return bench.current?.demonstrate(cue, fraction);
  }, []);
  const closeDemo = useCallback(() => {
    setDemo(null);
    setPreview(null);
    requestAnimationFrame(() => showButton.current?.focus({ preventScroll: true }));
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(saveKey, save(s));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [s]);
  useEffect(() => {
    if (dock.current) dock.current.scrollTop = 0;
  }, [s.index, s.message]);
  function focus(next: View) {
    setView(next);
    bench.current?.focus(next);
  }
  function restart(challenge: boolean) {
    set(start(challenge ? (Math.random() < 0.5 ? "cpc" : "insulation") : null));
    guide(!challenge);
    focus("all");
    open(null);
  }
  const noIndication = indicator && value === "0 V";
  const status = noIndication ? "No indication" : value;
  const confirmation = noIndication ? "Confirm no indication" : value ? "Confirm indication" : "Confirm reading";
  const auto = step?.kind === "read" && (indicator || step.range === "V~");
  const readingReady = expected(shown);
  const showRecord = auto || readingReady;
  const assessing = preview?.cue.target === "display" && readingReady;
  const faultDetected = step?.kind === "read" && step.fault === shown.fault && !shown.repaired;
  const progress = Math.round((s.index / steps.length) * 100);
  const replayLocked = !!demo || busy || tripped(s);
  return (
    <section className="pv" aria-label="3D testing practice">
      <header className="pv-bar">
        {onClose && (
          <button className="pv-icon" onClick={onClose} aria-label="Back to Learn">
            <Icon name="back" />
          </button>
        )}
        <h1>
          <span>{onClose ? "Practice" : "Ring final"}</span>
          <small>{onClose ? "UK ring final" : "DB 01"}</small>
        </h1>
        <button disabled={!!demo} onClick={() => open("Job log")}>
          <Icon name="log" />
          Job log
        </button>
        <button
          className="pv-icon"
          disabled={!!demo}
          onClick={() => open("Practice options")}
          aria-label="Practice options"
        >
          <Icon name="menu" />
        </button>
      </header>
      <div className="pv-progress" role="progressbar" aria-label="Job progress" aria-valuenow={progress}>
        <i style={{ width: progress + "%" }} />
      </div>
      <div className={demo ? "pv-work pv-showing" : "pv-work"}>
        <div className={unavailable ? "pv-stage pv-no-3d" : "pv-stage"}>
          <div className="pv-stage-bar">
            <span className={safe ? "pv-safe" : ""}>{supply}</span>
            {demo ? (
              <DemoPlayer cues={demo} canvas={canvas} draw={drawDemo} close={closeDemo} />
            ) : (
              !unavailable && (
                <div className="pv-views" aria-label="Camera">
                  {(["all", "board", "tester"] as const).map((item) => (
                    <button key={item} aria-pressed={view === item} onClick={() => focus(item)}>
                      {item === "all" ? "Reset" : item === "board" ? "Board" : "Tester"}
                    </button>
                  ))}
                </div>
              )
            )}
          </div>
          <div className="pv-canvas">
            <canvas
              ref={canvas}
              aria-label={
                demo
                  ? "3D demonstration of " + step.title
                  : "3D training board. Drag the probes, tap the switches, rotate the dial or use the controls below."
              }
            />
            {unavailable && !demo && (
              <div className="pv-fallback">
                <h2>3D view unavailable</h2>
                <p>WebGL couldn’t start. You can still use the switches and test points below.</p>
              </div>
            )}
          </div>
          {!unavailable && (
            <div className="pv-caption">
              {demo ? (
                <>
                  Demonstration <span /> Choose My turn to practise
                </>
              ) : (
                <>
                  {step?.kind === "link"
                    ? "Join opposite legs"
                    : meter
                      ? "Drag probes or tap a terminal"
                      : "Drag to rotate"}
                  <span />
                  Pinch or scroll to zoom
                </>
              )}
            </div>
          )}
        </div>
        <div className="pv-dock" ref={dock}>
          <div className="pv-kicker">
            <span>{complete ? "Job complete" : chapters[step.chapter]}</span>
            {s.index > 0 && (
              <button
                className="pv-previous"
                aria-label="Previous step"
                title={tripped(s) ? "Record the trip time first" : steps[s.index - 1].title}
                disabled={replayLocked}
                onClick={() => send({ type: "revisit", index: s.index - 1 })}
              >
                <Icon name="back" />
                Previous
              </button>
            )}
            <button disabled={!!demo} onClick={() => open("Job log")} aria-label="View job progress">
              {s.index + (complete ? 0 : 1)} / {steps.length}
            </button>
          </div>
          {storageError && (
            <div className="pv-note" role="alert">
              Progress cannot be saved on this device.
            </div>
          )}
          {s.resume && (
            <div className="pv-replay">
              Replaying
              <button disabled={replayLocked} onClick={() => send({ type: "resume" })}>
                {s.resume.index === steps.length ? "Return to results" : "Resume step " + (s.resume.index + 1)}
                <Icon name="back" />
              </button>
            </div>
          )}
          {complete ? (
            <>
              <h2>Handover complete</h2>
              <p>
                All {steps.length} checks completed with {s.errors} {s.errors === 1 ? "correction" : "corrections"}.{" "}
                {s.repaired && "You caught the defect and repeated the affected tests."}
              </p>
              <button className="pv-primary" onClick={() => open("Job log")}>
                Review your job log
              </button>
              <button className="pv-full" onClick={() => open("New session")}>
                Practise again
              </button>
            </>
          ) : (
            <>
              <div aria-live="polite">
                <div className="pv-task-title">
                  <h2>{step.title}</h2>
                  <button
                    className="pv-show-me"
                    ref={showButton}
                    disabled={busy}
                    onClick={() => {
                      if (demo) closeDemo();
                      else if (timer.current === undefined) setDemo(demonstration(s));
                    }}
                  >
                    <Icon name={demo ? "close" : "play"} />
                    {demo ? "My turn" : "Show me"}
                  </button>
                </div>
                <p className="pv-detail">{step.detail}</p>
                {preview && (
                  <p className="pv-compact-hint">
                    <strong>{preview.cue.title}</strong> {preview.cue.why}
                  </p>
                )}
              </div>
              {!demo && s.message && (
                <div className="pv-note" role="status">
                  {s.message}
                </div>
              )}
              <div className="pv-task-controls" inert={!!demo}>
                {step.kind === "choice" && (
                  <div className="pv-choices">
                    {step.options.map((label, option) => (
                      <button
                        key={label}
                        data-demo-target={(action?.type === "answer" && action.option === option) || undefined}
                        onClick={() => send({ type: "answer", option })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {step.kind === "action" && (
                  <button
                    className="pv-primary"
                    data-demo-target={action?.type === "operate" || undefined}
                    onClick={() => send({ type: "operate", id: step.control ?? "confirm" })}
                  >
                    {step.button}
                  </button>
                )}
                {step.kind === "entry" && (
                  <form
                    key={step.title}
                    className="pv-entry"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const reading = new FormData(event.currentTarget).get("reading");
                      if (typeof reading === "string") send({ type: "enter", reading });
                    }}
                  >
                    <label>
                      <input
                        aria-label={step.title + " in " + step.unit}
                        name="reading"
                        hidden={!!demo}
                        inputMode="decimal"
                        autoComplete="off"
                        maxLength={8}
                        placeholder="0.00"
                      />
                      {demo && <output>{action?.type === "enter" ? action.reading : "– – –"}</output>}
                      <span>{step.unit}</span>
                    </label>
                    <button type="button" onClick={() => open("Job log")}>
                      Job log
                    </button>
                    <button className="pv-primary" type="submit">
                      Record
                    </button>
                  </form>
                )}
                {step.kind === "link" && (
                  <>
                    <div className="pv-points" aria-label="Ring link terminals">
                      {available(s)
                        .filter((id) => /[12]$/.test(id))
                        .map((point) => (
                          <button
                            key={point}
                            aria-pressed={point === shown.pending}
                            data-demo-target={preview?.cue.target === point || undefined}
                            className={point === shown.pending ? "pv-r" : ""}
                            onClick={() => send({ type: "link", point })}
                          >
                            {point}
                          </button>
                        ))}
                    </div>
                    <p>
                      {shown.index > s.index
                        ? "Link fitted."
                        : shown.pending
                          ? "From " + shown.pending + " · Choose the other end"
                          : "Select the first end of the link."}
                    </p>
                  </>
                )}
                {meter && (
                  <fieldset className="pv-meter" disabled={busy}>
                    <div className="pv-reading">
                      <div>
                        <b>{indicator ? "Two-pole indicator" : "MFT  ·  " + shown.mode}</b>
                        <span>
                          {measuring
                            ? shown.mode === "500 V"
                              ? "Testing & discharging"
                              : "Testing…"
                            : preview
                              ? preview.cue.title
                              : testCaption(s, guided)}
                        </span>
                      </div>
                      <output aria-live="polite">{measuring ? "···" : status || "– – –"}</output>
                    </div>
                    {!indicator && (
                      <div className="pv-modes" aria-label="Meter range">
                        {modes.map((mode) => (
                          <button
                            key={mode}
                            aria-pressed={mode === shown.mode}
                            disabled={tripped(shown)}
                            onClick={() => send({ type: "mode", mode })}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="pv-leads">
                      <LeadButton s={shown} lead="red" send={send} />
                      <LeadButton s={shown} lead="black" send={send} />
                      <button disabled={tripped(shown)} onClick={() => open("Test points")}>Points</button>
                      <button
                        data-demo-target={action?.type === "park" || undefined}
                        onClick={() => send({ type: "park" })}
                        disabled={tripped(shown) || !connected(shown)}
                      >
                        Park
                      </button>
                    </div>
                    {step.kind === "null" ? (
                      <div className="pv-row">
                        <button
                          data-demo-target={action?.type === "short" || undefined}
                          onClick={() => send({ type: "short" })}
                        >
                          Join tips
                        </button>
                        <button
                          className="pv-primary"
                          data-demo-target={action?.type === "null" || undefined}
                          onClick={() => send({ type: "null" })}
                        >
                          NULL
                        </button>
                      </div>
                    ) : (
                      <div className="pv-row">
                        {step.kind === "read" && step.range === "LOOP" && readingReady && (
                          <span className="pv-current">{prospective(step.pair, value)}</span>
                        )}
                        {!auto && !tripped(shown) && (
                          <button
                            className={showRecord ? "" : "pv-primary"}
                            data-demo-target={(action?.type === "test" && !showRecord) || undefined}
                            onClick={() => send({ type: "test" })}
                          >
                            {showRecord ? "Retest" : "TEST"}
                          </button>
                        )}
                        {step.kind === "read" && ["Ω", "500 V"].includes(step.range) && readingReady && (
                          <button
                            data-demo-target={(assessing && faultDetected) || undefined}
                            onClick={() => send({ type: "report" })}
                          >
                            Report fault
                          </button>
                        )}
                        {showRecord && (
                          <button
                            className="pv-primary"
                            data-demo-target={(assessing && !faultDetected) || undefined}
                            disabled={!status}
                            onClick={() => send({ type: "record" })}
                          >
                            {indicator ? confirmation : "Record"}
                          </button>
                        )}
                      </div>
                    )}
                  </fieldset>
                )}
                {s.index === 0 && !s.resume && (
                  <button className="pv-full" onClick={() => open("New session")}>
                    Try a hidden fault
                  </button>
                )}
              </div>
            </>
          )}
          <footer>
            <span>{s.fault ? "Fault exercise" : "Simulation only"}</span>
            <button disabled={!!demo} onClick={() => open("Practice options")}>
              <Icon name="help" />
              Controls &amp; scope
            </button>
          </footer>
        </div>
      </div>
      {sheet && (
        <SheetView key={sheet} title={sheet} close={() => open(null)}>
          {sheet === "Job log" && (
            <JobLog
              s={s}
              busy={busy}
              revisit={(index) => {
                send({ type: "revisit", index });
                open(null);
              }}
            />
          )}
          {sheet === "Test points" && (
            <>
              <p>Choose a probe, then a terminal. The other probe is selected after each connection.</p>
              <div className="pv-row">
                <LeadButton s={s} lead="red" send={send} />
                <LeadButton s={s} lead="black" send={send} />
              </div>
              <div className="pv-points">
                {available(s).map((point) => (
                  <button
                    key={point}
                    className={s.red === point ? "pv-r" : s.black === point ? "pv-b" : ""}
                    onClick={() => send({ type: "place", lead: s.selected, point })}
                  >
                    {terminals[point]}
                  </button>
                ))}
              </div>
              {s.message && (
                <div className="pv-note" role="status">
                  {s.message}
                </div>
              )}
              <button className="pv-primary" onClick={() => open(null)}>
                Done
              </button>
            </>
          )}
          {sheet === "Practice options" && (
            <>
              <button className="pv-full" aria-pressed={guided} onClick={() => guide(!guided)}>
                {guided && <Icon name="check" />}Highlight target points {guided ? "on" : "off"}
              </button>
              <button className="pv-full" disabled={busy} onClick={() => open("New session")}>
                <Icon name="reset" />
                Start again
              </button>
              <h3>Using the bench</h3>
              <p>
                Choose Show me to watch the current check. Pause or use the arrows to review each action. My turn
                returns you to your own setup without changing your results.
              </p>
              <p>
                Use Previous or select a completed check in the Job log to replay it. Resume returns you to your saved
                step. You also rejoin automatically when you catch up.
              </p>
              <p>
                Drag a probe by its handle and release on a terminal. You can also tap Red or Black, then tap the
                terminal or choose Points. Park both probes to change range.
              </p>
              <p>
                Use the top row for main output or supply tests. The lower panel serves the ring. The left and right
                socket adaptors are A and B. E marks the protective conductor.
              </p>
              <p>
                Tap or turn the dial. Press TEST on the instrument or use the controls below it. The two-pole indicator
                and V~ respond on contact. Test output is locked until discharge finishes.
              </p>
              <p>
                Drag the background to orbit. Pinch or scroll to zoom, then drag to pan. Reset restores the full view.
                Each completed step is saved on this device when storage is available.
              </p>
              <h3>Scope of the exercise</h3>
              <p>
                A single-phase TN-C-S training rig with shrouded test ports and simulated readings. The instructor
                handles isolation of sensitive equipment, source test arrangements and fault repairs. This is a
                rehearsal for supervised training.
              </p>
              <p>
                Other installations need their own inspection and test plan. TT electrodes, three-phase rotation,
                multiple sources and special locations are outside this exercise.
              </p>
              <h3>UK references</h3>
              <p>
                HSE HSG85 and GS38 · BS 7671:2018+A4:2026 Part 6 · IET Guidance Note 3 · IET model forms. Check the
                current publications, site procedures and manufacturer’s instructions for real work.
              </p>
            </>
          )}
          {sheet === "New session" && (
            <>
              <p>
                {s.index || s.resume
                  ? "Starting again replaces your current practice record on this device."
                  : "Practise the full job with a sound circuit or investigate a hidden defect."}
              </p>
              <button className="pv-primary" disabled={busy} onClick={() => restart(false)}>
                Guided practice
              </button>
              <button className="pv-full" disabled={busy} onClick={() => restart(true)}>
                Hidden fault
              </button>
            </>
          )}
        </SheetView>
      )}
    </section>
  );
}
