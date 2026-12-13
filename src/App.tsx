import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DEFAULT_TRAY_BEND_CUT_VALUES,
  calcAngle,
  calcTrayBendCut,
  formulas
} from "./calculators";
import { usePersistedState } from "./usePersistedState";
import { useFocusTrap } from "./useFocusTrap";
import { writeClipboardText } from "./clipboard";
import { scrollIntoViewSafely, scrollToSafely } from "./scroll";
import { isBoolean } from "./validators";
import { AngleDropDiagram } from "./AngleDropDiagram";
import { BendCutDiagram } from "./BendCutDiagram";
import { FormulaToggle } from "./FormulaToggle";
import {
  clearLegacyContainmentRodStorage,
  clearRetiredStorage
} from "./calculatorStorage";
import {
  DEFAULT_HIDDEN_EXAM_IDS,
  EXAM_REGISTRY,
  isExamIdArray,
  type ExamId
} from "./examRegistry";
// Lazy-load heavy pages so the home/cheat-sheet bundle stays small. The
// chunks are fetched the first time the user navigates to each page and the
// component stays mounted thereafter (so per-page state is preserved across
// navigation, same as before the split).
// memo() so a calculator keystroke (which re-renders the big App component)
// doesn't reconcile these heavy, already-mounted pages when their props are
// unchanged. Their props are referentially stable across keystrokes (isActive
// is a boolean; the navigation callbacks below are useCallback'd).
const ExamPage = memo(lazy(() => import("./ExamPage").then((m) => ({ default: m.ExamPage }))));
const Practice = lazy(() => import("./practice/Practice").then((m) => ({ default: m.Practice })));
const InteractivePage = memo(lazy(() => import("./InteractivePage").then((m) => ({ default: m.InteractivePage }))));
const LearnPage = memo(lazy(() => import("./LearnPage").then((m) => ({ default: m.LearnPage }))));
import { useAuth } from "./AuthContext";
import { AuthModal } from "./AuthModal";
import { SettingsPage } from "./SettingsPage";
import { AccountAvatar } from "./AccountAvatar";
import {
  NAVIGATION_ITEMS,
  NAVIGATION_VISIBILITY_STORAGE_KEY,
  isNavigationPageIdArray,
  visibleNavigationItems,
  type NavigationPageId
} from "./navigationPreferences";
import {
  CHEAT_SHEET_SECTIONS,
  type CheatSheetSection,
  type ReferenceTable
} from "./cheatSheetSections";
import { LEARN_ROADMAP } from "./learnRoadmap";

type PageId = NavigationPageId | "practice" | "interactive" | "settings";

type Applet = {
  id: string;
  title: string;
  subtitle: string;
  keywords: string;
};

type PaletteItem = {
  title: string;
  subtitle: string;
  tag: string;
  keywords: string;
  action: () => void;
};

type PracticeLink = {
  examId: ExamId;
  label: string;
};

type AngleUnit = "mm" | "cm" | "m";
type ColorTheme = "dark" | "light";

function isColorTheme(value: unknown): value is ColorTheme {
  return value === "dark" || value === "light";
}

const DEFAULT_PAGE: NavigationPageId = "exams";
// Learn topics shown at most in one palette search, so notes and tools still fit.
const MAX_PALETTE_TOPICS = 4;
// Section heading each palette result sits under, keyed by its tag.
const PALETTE_GROUP_LABELS: Record<string, string> = {
  Page: "Pages",
  Action: "Actions",
  Topic: "Learn",
  Tool: "Tools",
  Sheet: "Notes",
  Note: "Notes"
};

const PAGE_NAV_ITEMS: { id: PageId; label: string }[] = [
  ...NAVIGATION_ITEMS,
  { id: "practice", label: "Practice" },
  { id: "interactive", label: "Interactive" }
];

const PRIMARY_NAV_ITEMS = NAVIGATION_ITEMS;

// The primary pages surfaced in the mobile bottom tab bar. The remaining pages
// (Practice, Interactive, Settings) stay reachable from the avatar menu and the
// command palette, both of which list every page. Exam actions sit above the
// tab bar so primary navigation remains available during practice.
const MOBILE_TAB_ITEMS: { id: NavigationPageId; label: string; icon: ReactNode }[] = [
  {
    id: "exams",
    label: "Exams",
    icon: (
      <>
        <rect width="8" height="4" x="8" y="2" rx="1" />
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <path d="m9 14 2 2 4-4" />
      </>
    )
  },
  {
    id: "learn",
    label: "Learn",
    icon: (
      <>
        <circle cx="6" cy="19" r="3" />
        <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
        <circle cx="18" cy="5" r="3" />
      </>
    )
  },
  {
    id: "cheatsheet",
    label: "Notes",
    icon: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="M16 13H8" />
        <path d="M16 17H8" />
        <path d="M10 9H8" />
      </>
    )
  },
  {
    id: "home",
    label: "Tools",
    icon: (
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    )
  }
];
const ANGLE_UNITS: readonly AngleUnit[] = ["mm", "cm", "m"];

const cheatSheetSections = CHEAT_SHEET_SECTIONS;

const NOTE_PRACTICE_LINKS: Record<string, PracticeLink[]> = {
  "cheat-core-formulas": [{ examId: "level-2-electrical-installation", label: "Level 2" }],
  "cheat-key-definitions": [{ examId: "level-2-electrical-installation", label: "Level 2" }],
  "cheat-protection-devices": [
    { examId: "level-2-electrical-installation", label: "Level 2" },
    { examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }
  ],
  "cheat-regulations": [
    { examId: "building-regulations", label: "Building Regulations" },
    { examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }
  ],
  "cheat-safe-zones": [
    { examId: "building-regulations", label: "Building Regulations" },
    { examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }
  ],
  "cheat-structural-limits": [{ examId: "building-regulations", label: "Building Regulations" }],
  "cheat-site-math": [{ examId: "level-2-electrical-installation", label: "Level 2" }],
  "cheat-course-earthing-systems": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-earthing-bonding-sizing": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-supplementary-bonding": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-disconnection-times": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-zs-tables": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-rcd-types": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-where-rcd-required": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-consumer-unit": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-cable-design-sequence": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-correction-factors": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-cable-resistance": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" },
    { examId: "level-2-electrical-installation", label: "Level 2" }
  ],
  "cheat-course-volt-drop": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-final-circuit-specs": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-iv-test-sequence": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" }
  ],
  "cheat-course-test-methods": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" }
  ],
  "cheat-course-ir-detail": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" }
  ],
  "cheat-course-pat-testing": [
    { examId: "pat-testing", label: "Portable Appliance Testing" }
  ],
  "cheat-course-eicr-codes": [
    { examId: "periodic-inspection", label: "Periodic Inspection and Testing (Condition Reporting)" }
  ],
  "cheat-course-eicr-procedure": [
    { examId: "periodic-inspection", label: "Periodic Inspection and Testing (Condition Reporting)" }
  ],
  "cheat-course-bathroom-zones": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-iv-inspection-checklist": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" }
  ],
  "cheat-course-safe-isolation": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" },
    { examId: "am2-installation-assessment", label: "AM2" }
  ],
  "cheat-course-instruments-gs38": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" }
  ],
  "cheat-course-rcd-trip-times": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" }
  ],
  "cheat-course-supply-intake": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-adiabatic-pfc": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-three-phase-basics": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-special-cables-fp200": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-buried-cables-outbuildings": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-conduit-sizing": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-diversity": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }],
  "cheat-course-eic-paperwork": [
    { examId: "fundamental-inspection-testing", label: "Fundamental Inspection and Testing" },
    { examId: "initial-verification", label: "Initial Verification" },
    { examId: "periodic-inspection", label: "Periodic Inspection and Testing (Condition Reporting)" }
  ],
  "cheat-course-protective-measures": [{ examId: "18th-edition", label: "Wiring Regulations (18th Edition)" }]
};

const applets: Applet[] = [
  {
    id: "tool-tray-bend-cut",
    title: "Containment bend cut",
    subtitle: "Notch marks, tray or trunking",
    keywords:
      "containment bend cut twice segmented notch gusset 90 degree right angle inside angle deflection setback mark tangent number of cuts width tray trunking basket ladder cable corner turn"
  },
  {
    id: "tool-angle",
    title: "Angle drop",
    subtitle: "Drop and developed length",
    keywords: "angle drop tray bracket piece length offset trig 45 degree bend top straight bottom straight allowance developed length"
  }
];

const toolHints = {
  angle: "Angled length = drop / sin(theta). Advanced: total = top + angled + bottom + allowance.",
  trayBendCut:
    "Bend per cut = total bend angle / cuts. Each cut mark = tan(bend per cut / 2) x containment width.",
} as const;

function normalize(text: string) {
  return text.toLowerCase();
}

function getTerms(query: string) {
  return normalize(query)
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);
}

function matchesQuery(haystack: string, query: string) {
  const terms = getTerms(query);
  if (!terms.length) return true;
  const normalizedHaystack = normalize(haystack);
  return terms.every((term) => normalizedHaystack.includes(term));
}

function referenceTableText(table: ReferenceTable) {
  return [table.title, ...table.headers, ...table.rows.flat()].join(" ");
}

function referenceTableClipboardText(table: ReferenceTable) {
  const header = table.headers.join(" | ");
  const rows = table.rows.map((row) => row.join(" | "));
  return [table.title, header, ...rows].join("\n");
}

function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === "string" && options.includes(value as T);
}

function isStringArrayValue(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isAngleUnit(value: unknown): value is AngleUnit {
  return isOneOf(ANGLE_UNITS, value);
}

function ToolTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="tool-title-wrap">
      <h3 className="tool-title" tabIndex={0}>
        {title}
      </h3>
      <div className="tool-tooltip" role="tooltip">
        {hint}
      </div>
    </div>
  );
}

function PresetButtons({
  ariaLabel,
  presets
}: {
  ariaLabel: string;
  presets: Array<{ label: string; onSelect: () => void }>;
}) {
  return (
    <div className="preset-row" role="group" aria-label={ariaLabel}>
      {presets.map((preset) => (
        <button key={preset.label} type="button" className="preset-button" onClick={preset.onSelect}>
          {preset.label}
        </button>
      ))}
    </div>
  );
}

// The Workplace Tutorials page was removed. Old bookmarks and history entries
// land on the default page with the address rewritten to match.
const REMOVED_PAGE_PATHS = new Set(["/tutorials"]);
// The study-guide list used to live at /guides; the Learn roadmap replaces it.
const LEGACY_PAGE_PATHS = new Set(["/guides"]);

function currentPath(): string {
  return window.location.pathname.replace(/\/+$/, "") || "/";
}

function getPageFromLocation(): PageId {
  const path = currentPath();
  if (path === "/" || path === "/exams") return "exams";
  if (path === "/tools") return "home";
  if (path === "/notes" || path === "/cheatsheet") return "cheatsheet";
  if (path === "/learn" || path === "/guides") return "learn";
  if (path === "/practice") return "practice";
  if (path === "/interactive") return "interactive";
  if (path === "/settings") return "settings";
  return DEFAULT_PAGE;
}

function getPageHref(page: PageId): string {
  switch (page) {
    case "home":
      return "/tools";
    case "cheatsheet":
      return "/notes";
    case "learn":
      return "/learn";
    case "exams":
      return "/";
    case "practice":
      return "/practice";
    case "interactive":
      return "/interactive";
    case "settings":
      return "/settings";
  }
}

export default function App() {
  const { user, library, logout } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = usePersistedState<boolean>("pref-reduce-motion", false, isBoolean);
  const [comfortableText, setComfortableText] = usePersistedState<boolean>("pref-comfortable-text", false, isBoolean);
  const [colorTheme, setColorTheme] = usePersistedState<ColorTheme>("pref-color-theme", "dark", isColorTheme);
  const [hiddenExamIds, setHiddenExamIds] = usePersistedState<ExamId[]>(
    "pref-hidden-exam-ids-v2",
    [...DEFAULT_HIDDEN_EXAM_IDS],
    isExamIdArray
  );
  const [hiddenNavigationPageIds, setHiddenNavigationPageIds] = usePersistedState<NavigationPageId[]>(
    NAVIGATION_VISIBILITY_STORAGE_KEY,
    [],
    isNavigationPageIdArray
  );
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const navMenuRef = useRef<HTMLDivElement | null>(null);
  const navMenuButtonRef = useRef<HTMLButtonElement | null>(null);

  // Apply the reduce-motion preference globally by toggling a class on <html>
  // (the matching CSS mirrors the prefers-reduced-motion media query).
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.classList.toggle("comfortable-text", comfortableText);
  }, [comfortableText]);

  useEffect(() => {
    document.documentElement.dataset.theme = colorTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      colorTheme === "light" ? "#f5f3ef" : "#100e0c"
    );
  }, [colorTheme]);

  const displayName = user ? (user.nickname?.trim() || user.email) : null;
  const visiblePrimaryNavItems = useMemo(
    () => visibleNavigationItems(hiddenNavigationPageIds),
    [hiddenNavigationPageIds]
  );
  const visibleNavigationPageIdSet = useMemo(
    () => new Set(visiblePrimaryNavItems.map((item) => item.id)),
    [visiblePrimaryNavItems]
  );
  const visibleMobileTabItems = useMemo(
    () => MOBILE_TAB_ITEMS.filter((item) => visibleNavigationPageIdSet.has(item.id)),
    [visibleNavigationPageIdSet]
  );
  const [page, setPage] = useState<PageId>(getPageFromLocation);
  // Track which lazy-loaded pages we have ever activated. We only mount each
  // lazy page after its first activation so its chunk isn't downloaded for
  // users who never visit it. After the first visit it stays mounted so its
  // state is preserved when the user navigates away and back.
  const [visitedPages, setVisitedPages] = useState<Set<PageId>>(() => new Set([page]));
  useEffect(() => {
    setVisitedPages((prev) => (prev.has(page) ? prev : new Set(prev).add(page)));
  }, [page]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [activePaletteIndex, setActivePaletteIndex] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [copiedSectionId, setCopiedSectionId] = useState<string | null>(null);
  const [noteQuery, setNoteQuery] = useState("");
  const [savedNoteIds, setSavedNoteIds] = usePersistedState<string[]>("saved-note-ids", [], isStringArrayValue);
  const [showSavedNotes, setShowSavedNotes] = useState(false);
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(() => new Set());
  const [examPracticeTarget, setExamPracticeTarget] = useState<{ examId: ExamId; nonce: number } | null>(null);
  const [learnTarget, setLearnTarget] = useState<{ nodeId: string; nonce: number } | null>(null);
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null);

  const paletteTrapRef = useFocusTrap<HTMLDivElement>(paletteOpen);
  const helpTrapRef = useFocusTrap<HTMLDivElement>(helpOpen);

  // ── Persisted calculator state ──

  const [angleDrop, setAngleDrop] = usePersistedState("angle-drop", "10");
  const [angleValue, setAngleValue] = usePersistedState("angle-value", "45");
  const [angleTopStraight, setAngleTopStraight] = usePersistedState("angle-top", "0");
  const [angleBottomStraight, setAngleBottomStraight] = usePersistedState("angle-bottom", "0");
  const [angleAllowance, setAngleAllowance] = usePersistedState("angle-allowance", "0");
  const [angleUnit, setAngleUnit] = usePersistedState<AngleUnit>("angle-unit", "cm", isAngleUnit);
  const [angleTopBend, setAngleTopBend] = usePersistedState("angle-top-bend", false, isBoolean);
  const [angleBottomBend, setAngleBottomBend] = usePersistedState("angle-bottom-bend", false, isBoolean);
  const [angleBendHeight, setAngleBendHeight] = usePersistedState("angle-bend-height", "5");
  const [angleAdvanced, setAngleAdvanced] = useState(false);

  const [trayBendAngle, setTrayBendAngle] = usePersistedState<string>(
    "tbc-bend-angle",
    DEFAULT_TRAY_BEND_CUT_VALUES.bendAngle
  );
  const [trayBendCuts, setTrayBendCuts] = usePersistedState<string>(
    "tbc-cuts",
    DEFAULT_TRAY_BEND_CUT_VALUES.cuts
  );
  const [trayBendWidth, setTrayBendWidth] = usePersistedState<string>(
    "tbc-width",
    DEFAULT_TRAY_BEND_CUT_VALUES.width
  );

  const [activeToolIndex, setActiveToolIndex] = useState(0);

  const paletteInputRef = useRef<HTMLInputElement | null>(null);
  const copiedSectionTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    clearLegacyContainmentRodStorage();
    clearRetiredStorage();
  }, []);

  // useCallback so the page components below stay referentially stable as
  // props and their React.memo wrappers can skip re-renders. Only stable
  // setters / module-scope helpers are referenced, so the deps are empty.
  const navigateTo = useCallback((nextPage: PageId, targetId?: string) => {
    window.history.pushState(null, "", getPageHref(nextPage));
    setPage(nextPage);
    if (nextPage === "home" && targetId) {
      const index = applets.findIndex((applet) => applet.id === targetId);
      if (index >= 0) setActiveToolIndex(index);
    }

    if (targetId) {
      window.setTimeout(() => {
        scrollIntoViewSafely(document.getElementById(targetId), { block: "start" });
      }, 50);
    }
  }, []);

  const openPractice = useCallback(() => navigateTo("practice"), [navigateTo]);

  // A link names a specific exam, so reveal it if the user (or the default list)
  // hid it; otherwise the Exams page would silently fall back to another exam.
  const openPracticeExam = useCallback(
    (examId: ExamId) => {
      setHiddenExamIds((current) => (current.includes(examId) ? current.filter((id) => id !== examId) : current));
      setExamPracticeTarget({ examId, nonce: Date.now() });
      navigateTo("exams");
    },
    [navigateTo, setHiddenExamIds]
  );

  // Opens a note from elsewhere (the Learn roadmap): clears filters that could
  // hide it, expands it and briefly outlines it so the eye lands in the right place.
  const handleOpenNote = useCallback(
    (noteId: string) => {
      setNoteQuery("");
      setShowSavedNotes(false);
      setExpandedNoteIds((current) => new Set(current).add(noteId));
      setHighlightedNoteId(noteId);
      navigateTo("cheatsheet", noteId);
      window.setTimeout(() => setHighlightedNoteId((current) => (current === noteId ? null : current)), 2200);
    },
    [navigateTo]
  );

  const openLearnNode = useCallback(
    (nodeId: string) => {
      setLearnTarget({ nodeId, nonce: Date.now() });
      navigateTo("learn");
    },
    [navigateTo]
  );

  const setExamVisibility = useCallback(
    (examId: ExamId, visible: boolean) => {
      setHiddenExamIds((current) => {
        const hidden = current.includes(examId);
        if (visible) return hidden ? current.filter((id) => id !== examId) : current;
        if (hidden || EXAM_REGISTRY.length - current.length <= 1) return current;
        return [...current, examId];
      });
    },
    [setHiddenExamIds]
  );

  const setNavigationVisibility = useCallback(
    (pageId: NavigationPageId, visible: boolean) => {
      setHiddenNavigationPageIds((current) => {
        const hidden = current.includes(pageId);
        if (visible) return hidden ? current.filter((id) => id !== pageId) : current;
        if (hidden || NAVIGATION_ITEMS.length - current.length <= 1) return current;
        return [...current, pageId];
      });
    },
    [setHiddenNavigationPageIds]
  );

  function selectTool(index: number) {
    setActiveToolIndex(Math.min(Math.max(index, 0), applets.length - 1));
  }

  function openCommandPalette() {
    setPaletteQuery("");
    setPaletteOpen(true);
  }

  function applyAnglePreset(
    drop: string,
    angle: string,
    unit: AngleUnit,
    topStraight = "0",
    bottomStraight = "0",
    allowance = "0"
  ) {
    setAngleDrop(drop);
    setAngleValue(angle);
    setAngleUnit(unit);
    setAngleTopStraight(topStraight);
    setAngleBottomStraight(bottomStraight);
    setAngleAllowance(allowance);
    setAngleAdvanced(topStraight !== "0" || bottomStraight !== "0" || allowance !== "0");
  }

  function clearTrayBendCut() {
    setTrayBendAngle("");
    setTrayBendCuts("");
    setTrayBendWidth("");
  }

  // ── Calculator results ──
  const angleResult = useMemo(() =>
    calcAngle(
      angleDrop,
      angleValue,
      angleTopStraight,
      angleBottomStraight,
      angleAllowance,
      angleUnit,
      angleTopBend,
      angleBottomBend,
      angleBendHeight
    ),
    [
      angleAllowance,
      angleBendHeight,
      angleBottomBend,
      angleBottomStraight,
      angleDrop,
      angleTopBend,
      angleTopStraight,
      angleUnit,
      angleValue
    ]
  );

  const trayBendCutResult = useMemo(() =>
    calcTrayBendCut(trayBendAngle, trayBendCuts, trayBendWidth),
    [trayBendAngle, trayBendCuts, trayBendWidth]
  );

  const filteredApplets = applets;
  const filteredCheatSections = useMemo(() => {
    const query = noteQuery.trim();
    return cheatSheetSections.filter((section) => {
      if (showSavedNotes && !savedNoteIds.includes(section.id)) return false;
      if (!query) return true;
      return matchesQuery(
        [
          section.title,
          section.summary,
          ...section.items,
          ...(section.tables?.flatMap((table) => [table.title, ...table.headers, ...table.rows.flat()]) ?? []),
          ...(section.legend?.map((entry) => entry.label) ?? [])
        ].join(" "),
        query
      );
    });
  }, [noteQuery, savedNoteIds, showSavedNotes]);

  // Built once — every source is module-static and navigateTo is stable — so
  // typing in the palette only re-runs the cheap filter below rather than
  // rebuilding the whole index (hundreds of items with large keyword strings)
  // on every keystroke.
  const paletteBaseItems = useMemo<PaletteItem[]>(() => {
    return [
      {
        title: "Exams",
        subtitle: "Interactive mock exams.",
        tag: "Page",
        keywords: "home exam mock quiz questions nvq level 3 city guilds",
        action: () => navigateTo("exams")
      },
      {
        title: "Learn",
        subtitle: "The UK electrician roadmap, one topic at a time.",
        tag: "Page",
        keywords: "learn roadmap map study plan topics stages course route progress qualify apprenticeship guides",
        action: () => navigateTo("learn")
      },
      {
        title: "Notes",
        subtitle: "Open the cheat sheet.",
        tag: "Page",
        keywords: "cheat sheet notes formulas regs safe zones",
        action: () => navigateTo("cheatsheet")
      },
      {
        title: "Tools",
        subtitle: "Open the calculator dashboard.",
        tag: "Page",
        keywords: "tools calculators dashboard",
        action: () => navigateTo("home")
      },
      {
        title: "Practice",
        subtitle: "3D test board · Safe isolation and initial verification",
        tag: "Page",
        keywords: "tester leads ring final testing inspection BS 7671 continuity insulation RCBO simulation",
        action: openPractice
      },
      {
        title: "Interactive",
        subtitle: "Build and energize circuits with floating tips.",
        tag: "Page",
        keywords: "interactive circuit builder simulator playground series parallel breaker switch",
        action: () => navigateTo("interactive")
      },
      {
        title: "Profile & settings",
        subtitle: "Your account, appearance, and study preferences.",
        tag: "Page",
        keywords: "settings profile account avatar photo nickname display name preferences reduce motion log out",
        action: () => navigateTo("settings")
      },
      {
        title: "Help",
        subtitle: "Show shortcuts.",
        tag: "Action",
        keywords: "help keyboard shortcuts",
        action: () => setHelpOpen(true)
      },
      ...LEARN_ROADMAP.stages.flatMap((stage, stageIndex) =>
        stage.topics.map((topic) => ({
          title: topic.title,
          subtitle: `Learn · Stage ${stageIndex + 1}: ${stage.title}`,
          tag: "Topic",
          // Titles only: matching on the reading copy would let roadmap topics
          // crowd notes and tools out of the 12 palette results.
          keywords: ["learn roadmap", topic.title, ...topic.branches.map((branch) => branch.title)].join(" "),
          action: () => openLearnNode(topic.id)
        }))
      ),
      ...applets.map((applet) => ({
        title: applet.title,
        subtitle: applet.subtitle,
        tag: "Tool",
        keywords: applet.keywords,
        action: () => navigateTo("home", applet.id)
      })),
      ...cheatSheetSections.flatMap((section) => [
        {
          title: section.title,
          subtitle: section.summary,
          tag: "Sheet",
          keywords: `${section.title} ${section.summary} ${section.items.join(" ")} ${(section.legend || []).map((l) => l.label).join(" ")} ${(section.tables || []).map(referenceTableText).join(" ")}`,
          action: () => navigateTo("cheatsheet", section.id)
        },
        ...section.items.map((item) => ({
          title: item.split(":")[0],
          // The row already shows the title, so the detail is what follows it.
          subtitle: item.includes(":") ? item.slice(item.indexOf(":") + 1).trim() : section.title,
          tag: "Note",
          keywords: `${section.title} ${item}`,
          action: () => navigateTo("cheatsheet", section.id)
        }))
      ])
    ];
  }, [navigateTo, openLearnNode, openPractice]);

  const paletteItems = useMemo(
    () =>
      paletteBaseItems
        .filter((item) =>
          // Before anything is typed the palette is a short jump list; topics,
          // tools and notes only appear as search results.
          getTerms(paletteQuery).length
            ? matchesQuery(`${item.title} ${item.subtitle} ${item.keywords}`, paletteQuery)
            : item.tag === "Page" || item.tag === "Action"
        )
        .filter(
          (item, index, matches) =>
            item.tag !== "Topic" ||
            matches.slice(0, index).filter((earlier) => earlier.tag === "Topic").length < MAX_PALETTE_TOPICS
        )
        .slice(0, 12),
    [paletteBaseItems, paletteQuery]
  );

  useEffect(() => {
    const updatePage = () => {
      const nextPage = getPageFromLocation();
      const path = currentPath();
      if (REMOVED_PAGE_PATHS.has(path)) window.history.replaceState(null, "", getPageHref(nextPage));
      else if (LEGACY_PAGE_PATHS.has(path)) {
        window.history.replaceState(null, "", `${getPageHref(nextPage)}${window.location.hash}`);
      }
      setPage(nextPage);
    };
    updatePage();
    window.addEventListener("popstate", updatePage);
    return () => window.removeEventListener("popstate", updatePage);
  }, []);

  useEffect(() => {
    document.body.setAttribute("data-page", page);
    const pageTitle: Record<PageId, string> = {
      home: "Tools",
      cheatsheet: "Notes",
      learn: "Learn",
      exams: "Practice Exams",
      practice: "3D testing practice",
      interactive: "Interactive Training",
      settings: "Profile & settings"
    };
    document.title = `${pageTitle[page]} · Sparky`;
  }, [page]);

  useEffect(() => {
    try {
      localStorage.removeItem("sparky-theme");
    } catch {}
  }, []);

  useEffect(() => {
    if (!paletteOpen) return;
    setActivePaletteIndex(0);
    document.getElementById("palette-results")?.scrollTo(0, 0);
    window.setTimeout(() => {
      paletteInputRef.current?.focus();
    }, 0);
  }, [paletteOpen, paletteQuery]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const commandKey = event.metaKey || event.ctrlKey;

      if (commandKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openCommandPalette();
      }

      if (commandKey && event.key === "/") {
        event.preventDefault();
        setHelpOpen(true);
      }

      if (event.key === "Escape") {
        setPaletteOpen(false);
        setHelpOpen(false);
        setNavMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!navMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (navMenuRef.current?.contains(target)) return;
      if (navMenuButtonRef.current?.contains(target)) return;
      setNavMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [navMenuOpen]);

  // Move focus into the menu when it opens so keyboard users land on the first
  // item (paired with arrow-key roving in handleNavMenuKeyDown below).
  useEffect(() => {
    if (!navMenuOpen) return;
    navMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [navMenuOpen]);

  useEffect(() => {
    return () => {
      if (copiedSectionTimeoutRef.current !== null) {
        window.clearTimeout(copiedSectionTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const onInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    scrollToSafely(window, { top: 0, behavior: "instant" });
  }, [page]);

  function handleNavMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const container = navMenuRef.current;
    if (!container) return;
    const items = Array.from(container.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[currentIndex < 0 ? 0 : (currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  function handlePaletteKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!paletteItems.length) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = (activePaletteIndex + step + paletteItems.length) % paletteItems.length;
      setActivePaletteIndex(next);
      // Keep the row in view; the first row also brings its group heading back.
      if (next === 0) document.getElementById("palette-results")?.scrollTo(0, 0);
      else document.getElementById(`palette-option-${next}`)?.scrollIntoView({ block: "nearest" });
    }

    if (event.key === "Enter") {
      event.preventDefault();
      setPaletteOpen(false);
      paletteItems[activePaletteIndex]?.action();
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  async function copyNoteSection(section: CheatSheetSection) {
    const legendLabels = section.legend ? section.legend.map((l) => l.label) : [];
    const tableBlocks = section.tables ? section.tables.map(referenceTableClipboardText) : [];
    const text = [section.title, section.summary, ...section.items, ...legendLabels, ...tableBlocks].join("\n");

    try {
      await writeClipboardText(text);
      setCopiedSectionId(section.id);
      if (copiedSectionTimeoutRef.current !== null) {
        window.clearTimeout(copiedSectionTimeoutRef.current);
      }
      copiedSectionTimeoutRef.current = window.setTimeout(() => {
        setCopiedSectionId((current) => (current === section.id ? null : current));
        copiedSectionTimeoutRef.current = null;
      }, 1400);
    } catch {
      setCopiedSectionId(null);
    }
  }

  return (
    <>
      <div className="site-shell">
        <header className="topbar">
        <a
          className="brand"
          href={getPageHref(DEFAULT_PAGE)}
          aria-label="Go to Exams"
          onClick={(event) => {
            event.preventDefault();
            navigateTo(DEFAULT_PAGE);
          }}
        >
          <strong>Sparky</strong>
        </a>

        <nav className="desktop-primary-nav" aria-label="Primary">
          {visiblePrimaryNavItems.map((item) => (
            <a
              key={item.id}
              href={getPageHref(item.id)}
              className={`desktop-primary-nav-item${page === item.id ? " is-active" : ""}`}
              aria-current={page === item.id ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault();
                navigateTo(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <button
          type="button"
          className="search-field"
          aria-label="Open command palette"
          aria-haspopup="dialog"
          aria-expanded={paletteOpen}
          onClick={openCommandPalette}
        >
          <svg className="search-icon" viewBox="0 0 20 20" aria-hidden="true" fill="none">
            <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12.7 12.7 17 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className="search-placeholder">Search</span>
          <span className="search-hint">
            <span className="search-hint-command">⌘</span>
            <span>K</span>
          </span>
        </button>

        <div className="topbar-actions">
          <button
            type="button"
            className="topbar-icon-button theme-toggle"
            onClick={() => setColorTheme((current) => current === "light" ? "dark" : "light")}
            aria-label={`Switch to ${colorTheme === "light" ? "dark" : "light"} mode`}
            title={`Switch to ${colorTheme === "light" ? "dark" : "light"} mode`}
          >
            {colorTheme === "light" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
              </svg>
            )}
          </button>
          <div className="nav-menu-wrap">
            <button
              type="button"
              ref={navMenuButtonRef}
              className="topbar-account-btn"
              aria-label={user ? `Menu and account for ${displayName}` : "Menu"}
              aria-haspopup="menu"
              aria-expanded={navMenuOpen}
              aria-controls="page-nav-menu"
              onClick={() => setNavMenuOpen((open) => !open)}
            >
              <AccountAvatar avatar={user?.avatar} name={displayName} />
            </button>
            {navMenuOpen ? (
              <div
                id="page-nav-menu"
                ref={navMenuRef}
                className="nav-menu"
                role="menu"
                aria-label="Pages"
                onKeyDown={handleNavMenuKeyDown}
              >
                <div className="nav-menu-pages" role="none">
                  {PAGE_NAV_ITEMS.map((item) => (
                    <a
                      key={item.id}
                      role="menuitem"
                      href={getPageHref(item.id)}
                      className={`nav-menu-item${PRIMARY_NAV_ITEMS.some((primary) => primary.id === item.id) ? " nav-menu-item--primary" : ""}${page === item.id ? " is-active" : ""}`}
                      aria-current={page === item.id ? "page" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        navigateTo(item.id);
                        setNavMenuOpen(false);
                      }}
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
                <div className="nav-menu-account" role="none">
                  {user ? (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-menu-item nav-menu-account-card"
                        aria-label={`Profile and settings for ${displayName}`}
                        onClick={() => {
                          navigateTo("settings");
                          setNavMenuOpen(false);
                        }}
                      >
                        <AccountAvatar avatar={user.avatar} name={displayName} />
                        <span className="nav-menu-account-identity">
                          <span className="nav-menu-account-name">{displayName}</span>
                          {user.nickname?.trim() ? <span className="nav-menu-account-email">{user.email}</span> : null}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-menu-item nav-menu-account-action"
                        onClick={() => {
                          logout();
                          setNavMenuOpen(false);
                        }}
                      >
                        Log out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-menu-item nav-menu-account-action"
                        onClick={() => {
                          navigateTo("settings");
                          setNavMenuOpen(false);
                        }}
                      >
                        Settings
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="nav-menu-item nav-menu-account-action"
                        onClick={() => {
                          setAuthOpen(true);
                          setNavMenuOpen(false);
                        }}
                      >
                        Log in
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="workspace">
        <section className={`page page-home ${page === "home" ? "is-active" : ""}`}>
          <section className="tool-library" aria-labelledby="tool-library-title">
            <div className="tool-library-head">
              <div>
                <h1 id="tool-library-title">Tools</h1>
                <p className="page-copy">Quick calculations for work on site.</p>
              </div>
            </div>
            <ul className="tool-library-list">
              {filteredApplets.map((applet, index) => (
                <li key={applet.id}>
                  <button
                    type="button"
                    className={`tool-library-item${index === activeToolIndex ? " is-active" : ""}`}
                    aria-pressed={index === activeToolIndex}
                    onClick={() => selectTool(index)}
                  >
                    <strong>{applet.title}</strong>
                    <span>{applet.subtitle}</span>
                  </button>
                </li>
              ))}
            </ul>
            <label className="mobile-tool-picker">
              <span>Choose calculator</span>
              <select
                value={filteredApplets[activeToolIndex]?.id ?? ""}
                onChange={(event) => {
                  const index = filteredApplets.findIndex((applet) => applet.id === event.target.value);
                  if (index >= 0) selectTool(index);
                }}
              >
                {filteredApplets.map((applet) => (
                  <option key={applet.id} value={applet.id}>{applet.title}</option>
                ))}
              </select>
            </label>
          </section>

          <div className="tool-grid">
            {filteredApplets[activeToolIndex]?.id === "tool-tray-bend-cut" ? (
              <article id="tool-tray-bend-cut" className="tool-panel">
                <div className="tool-heading">
                  <ToolTitle title="Containment bend cut" hint={toolHints.trayBendCut} />
                  <button type="button" className="ghost-button" onClick={clearTrayBendCut}>
                    Clear
                  </button>
                </div>

                <div className="tool-form">
                  <div className="field-row">
                    <label className="field">
                      <span>Total bend angle</span>
                      <div className="input-wrap">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.1"
                          max="179.9"
                          step="0.1"
                          aria-invalid={
                            trayBendCutResult.validationMessage?.includes("Bend angle")
                              ? true
                              : undefined
                          }
                          value={trayBendAngle}
                          onChange={(e) => setTrayBendAngle(e.target.value)}
                        />
                        <span className="suffix">deg</span>
                      </div>
                    </label>

                    <label className="field">
                      <span>Number of cuts</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="1"
                        aria-invalid={
                          trayBendCutResult.validationMessage?.includes("cuts")
                            ? true
                            : undefined
                        }
                        value={trayBendCuts}
                        onChange={(e) => setTrayBendCuts(e.target.value)}
                      />
                    </label>
                  </div>

                  <label className="field">
                    <span>Width (tray / trunking)</span>
                    <div className="input-wrap">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0.1"
                        step="0.1"
                        aria-invalid={
                          trayBendCutResult.validationMessage?.includes("Width")
                            ? true
                            : undefined
                        }
                        value={trayBendWidth}
                        onChange={(e) => setTrayBendWidth(e.target.value)}
                      />
                      <span className="suffix">mm</span>
                    </div>
                  </label>

                  <p className="field-note">
                    Enter the total angle you want the containment to turn. One cut uses tan(angle / 2) x width. Add cuts only to split that turn into gentler bends; each mark then uses half the per-cut angle.
                  </p>

                  {trayBendCutResult.validationMessage ? (
                    <p className="field-error" role="alert">
                      {trayBendCutResult.validationMessage}
                    </p>
                  ) : null}

                  <BendCutDiagram
                    angle={trayBendAngle}
                    cuts={trayBendCuts}
                    cutEachSide={trayBendCutResult.validationMessage ? "" : trayBendCutResult.roundedSetbackValue}
                    onAngleChange={setTrayBendAngle}
                  />
                </div>

                <div className="tool-output">
                  <div className="result-main">
                    <p className="result-label">Cut each side</p>
                    <p className="result-value">
                      {trayBendCutResult.roundedSetbackValue}
                    </p>
                    <p className="result-sub">
                      {trayBendCutResult.cutsLabel}, marked from centre · nearest mm
                    </p>
                  </div>
                  <div className="mini-metrics">
                    <div>
                      <span>Total bend</span>
                      <strong>{trayBendCutResult.totalBendValue}</strong>
                    </div>
                    <div>
                      <span>Bend per cut</span>
                      <strong>{trayBendCutResult.bendPerCutValue}</strong>
                    </div>
                    <div>
                      <span>Calculation angle</span>
                      <strong>{trayBendCutResult.calculationAngleValue}</strong>
                    </div>
                    <div>
                      <span>Each side (exact)</span>
                      <strong>{trayBendCutResult.setbackValue}</strong>
                    </div>
                  </div>
                </div>
                <FormulaToggle formula={formulas.trayBendCut} />
              </article>
            ) : null}

            {filteredApplets[activeToolIndex]?.id === "tool-angle" ? (
              <article id="tool-angle" className="tool-panel">
                <div className="tool-heading">
                  <ToolTitle title="Angle drop" hint={toolHints.angle} />
                  <button
                    type="button"
                    className={`switch-chip ${angleAdvanced ? "is-active" : ""}`}
                    onClick={() => setAngleAdvanced((c) => !c)}
                    aria-pressed={angleAdvanced}
                  >
                    Advanced
                  </button>
                </div>

                <div className="tool-form">
                  <div className="field-row">
                    <label className="field">
                      <span>Vertical drop</span>
                      <div className="input-wrap">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          value={angleDrop}
                          onChange={(e) => setAngleDrop(e.target.value)}
                        />
                        <select
                          className="unit-select"
                          aria-label="Unit"
                          value={angleUnit}
                          onChange={(e) => setAngleUnit(e.target.value as AngleUnit)}
                        >
                          <option value="mm">mm</option>
                          <option value="cm">cm</option>
                          <option value="m">m</option>
                        </select>
                      </div>
                    </label>

                    <label className="field">
                      <span>Angle from horizontal</span>
                      <div className="input-wrap">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max="90"
                          step="0.1"
                          value={angleValue}
                          onChange={(e) => setAngleValue(e.target.value)}
                        />
                        <span className="suffix">deg</span>
                      </div>
                      {Number.parseFloat(angleValue) >= 90 && <span className="field-hint">Angle must be less than 90</span>}
                    </label>
                  </div>

                  <div className="field-row">
                    <div className="field">
                      <span>Prefab bends</span>
                      <div className="check-row">
                        <label className="check-option">
                          <input
                            type="checkbox"
                            checked={angleTopBend}
                            onChange={(e) => setAngleTopBend(e.target.checked)}
                          />
                          <span>Top</span>
                        </label>
                        <label className="check-option">
                          <input
                            type="checkbox"
                            checked={angleBottomBend}
                            onChange={(e) => setAngleBottomBend(e.target.checked)}
                          />
                          <span>Bottom</span>
                        </label>
                      </div>
                    </div>

                    <label className="field">
                      <span>Bend height</span>
                      <div className="input-wrap">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.1"
                          value={angleBendHeight}
                          onChange={(e) => setAngleBendHeight(e.target.value)}
                          disabled={!angleTopBend && !angleBottomBend}
                        />
                        <span className="suffix">{angleUnit}</span>
                      </div>
                    </label>
                  </div>

                  <PresetButtons
                    ariaLabel="Angle presets"
                    presets={[
                      { label: "45° tray drop", onSelect: () => applyAnglePreset("300", "45", "mm") },
                      { label: "30° long offset", onSelect: () => applyAnglePreset("450", "30", "mm", "200", "200", "50") },
                      { label: "60° tight rise", onSelect: () => applyAnglePreset("250", "60", "mm") }
                    ]}
                  />

                  {angleAdvanced ? (
                    <>
                      <div className="field-row">
                        <label className="field">
                          <span>Top straight</span>
                          <div className="input-wrap">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.01"
                              value={angleTopStraight}
                              onChange={(e) => setAngleTopStraight(e.target.value)}
                            />
                            <span className="suffix">{angleUnit}</span>
                          </div>
                        </label>

                        <label className="field">
                          <span>Bottom straight</span>
                          <div className="input-wrap">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.01"
                              value={angleBottomStraight}
                              onChange={(e) => setAngleBottomStraight(e.target.value)}
                            />
                            <span className="suffix">{angleUnit}</span>
                          </div>
                        </label>
                      </div>

                      <label className="field">
                        <span>Extra allowance</span>
                        <div className="input-wrap">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={angleAllowance}
                            onChange={(e) => setAngleAllowance(e.target.value)}
                          />
                          <span className="suffix">{angleUnit}</span>
                        </div>
                      </label>
                    </>
                  ) : null}

                  <AngleDropDiagram
                    angle={angleValue}
                    drop={angleDrop}
                    unit={angleUnit}
                    topBend={angleTopBend}
                    bottomBend={angleBottomBend}
                    bendHeight={angleBendHeight}
                    angledLength={angleResult.angledLengthValue}
                    offset={angleResult.offsetValue}
                    onAngleChange={setAngleValue}
                  />
                </div>

                <div className="tool-output">
                  <div className="result-main">
                    <p className="result-label">Angled piece</p>
                    <p className="result-value">
                      {angleResult.angledLengthValue}
                    </p>
                  </div>
                  {angleAdvanced ? (
                    <div className="mini-metrics">
                      <div>
                        <span>Horizontal offset</span>
                        <strong>{angleResult.offsetValue}</strong>
                      </div>
                      <div>
                        <span>Total developed length</span>
                        <strong>{angleResult.totalLengthValue}</strong>
                      </div>
                    </div>
                  ) : null}
                </div>
                <FormulaToggle formula={formulas.angle} />
              </article>
            ) : null}

          </div>

          {!filteredApplets.length ? <p className="empty-state">No tools match that search.</p> : null}
        </section>

        <section className={`page page-notes ${page === "cheatsheet" ? "is-active" : ""}`}>
          <header className="page-header notes-header">
            <div>
              <h1>Notes</h1>
              <p className="page-copy">Formulas, regulations and the essentials to hand.</p>
            </div>
            <div className="notes-controls">
              <label className="notes-search">
                <span className="sr-only">Search notes</span>
                <input
                  type="search"
                  value={noteQuery}
                  onChange={(event) => setNoteQuery(event.target.value)}
                  placeholder="Search notes and formulas"
                />
              </label>
              <button
                type="button"
                className={`ghost-button notes-saved-toggle${showSavedNotes ? " is-active" : ""}`}
                aria-pressed={showSavedNotes}
                onClick={() => setShowSavedNotes((current) => !current)}
              >
                Saved ({savedNoteIds.length})
              </button>
            </div>
          </header>
          <aside className="content-notice" role="note">
            <strong>Study aid for UK electrical practice.</strong>
            <span>Always confirm the current BS 7671 edition, official guidance, manufacturer data and site conditions before work.</span>
          </aside>
          <div className="sheet-grid">
            {filteredCheatSections.map((section) => {
              const expanded = expandedNoteIds.has(section.id);
              return (
              <article
                key={section.id}
                id={section.id}
                className={`sheet-card${expanded ? " is-expanded" : ""}${highlightedNoteId === section.id ? " is-highlighted" : ""}`}
              >
                <div className="sheet-card-head">
                  <h3>
                    <button
                      type="button"
                      className="note-toggle"
                      aria-expanded={expanded}
                      aria-controls={`${section.id}-detail`}
                      onClick={() => setExpandedNoteIds((current) => {
                        const next = new Set(current);
                        if (next.has(section.id)) next.delete(section.id);
                        else next.add(section.id);
                        return next;
                      })}
                    >
                      <span>{section.title}</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
                    </button>
                  </h3>
                  <div className="sheet-card-actions">
                    <button
                      type="button"
                      className={`icon-button sheet-save-btn${savedNoteIds.includes(section.id) ? " is-active" : ""}`}
                      aria-pressed={savedNoteIds.includes(section.id)}
                      aria-label={savedNoteIds.includes(section.id) ? `Remove ${section.title} from saved notes` : `Save ${section.title}`}
                      onClick={() => setSavedNoteIds((current) =>
                        current.includes(section.id)
                          ? current.filter((id) => id !== section.id)
                          : [...current, section.id]
                      )}
                    >
                      <svg viewBox="0 0 24 24" fill={savedNoteIds.includes(section.id) ? "currentColor" : "none"} aria-hidden="true">
                        <path d="M6 4h12v17l-6-4-6 4V4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={copiedSectionId === section.id ? "Copied" : `Copy ${section.title}`}
                      onClick={() => copyNoteSection(section)}
                    >
                      {copiedSectionId === section.id ? (
                      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
                        <path
                          d="M5.5 12.5l4.2 4.2L18.5 7.9"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      ) : (
                      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
                        <rect
                          x="8"
                          y="8"
                          width="10"
                          height="10"
                          rx="2"
                          stroke="currentColor"
                          strokeWidth="1.8"
                        />
                        <path
                          d="M6 14H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      )}
                    </button>
                  </div>
                </div>
                <p className="sheet-summary">{section.summary}</p>
                {expanded ? (
                  <div id={`${section.id}-detail`} className="sheet-detail">
                {(NOTE_PRACTICE_LINKS[section.id] ?? []).length > 0 ? (
                  <div className="sheet-practice-links" aria-label={`${section.title} practice exams`}>
                    {(NOTE_PRACTICE_LINKS[section.id] ?? []).map((link) => (
                      <button
                        key={`${section.id}-${link.examId}`}
                        type="button"
                        className="sheet-practice-btn"
                        onClick={() => openPracticeExam(link.examId)}
                      >
                        Practice {link.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {section.items.length > 0 ? (
                  <ul className="sheet-list">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
                {section.tables?.length ? (
                  <div className="reference-table-stack">
                    {section.tables.map((table) => (
                      <div key={table.title} className="reference-table">
                        <h4>{table.title}</h4>
                        <div className="reference-table-scroll">
                          <table>
                            <thead>
                              <tr>
                                {table.headers.map((header) => (
                                  <th key={header} scope="col">{header}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {table.rows.map((row) => (
                                <tr key={row.join("|")}>
                                  {row.map((cell, index) => (
                                    <td key={`${row.join("|")}-${index}`}>{cell}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                {section.legend ? (
                  <div className="legend-grid">
                    {section.legend.map((entry) => (
                      <div key={entry.label} className="legend-row">
                        <span
                          className={`legend-swatch legend-swatch--${entry.swatchStyle || "solid"}`}
                          style={
                            entry.swatchStyle === "stripe"
                              ? undefined
                              : entry.swatchStyle === "ladder"
                                ? {
                                    borderTop: `2.5px solid ${entry.swatch as string}`,
                                    borderBottom: `2.5px solid ${entry.swatch as string}`
                                  }
                                : entry.swatchStyle === "x"
                                  ? { background: entry.swatch as string }
                                  : entry.swatchStyle === "outline"
                                    ? { background: "transparent", border: `2.5px solid ${entry.swatch as string}` }
                                    : entry.swatchStyle === "box"
                                      ? { background: entry.swatch as string, color: entry.swatchExtra }
                                      : { background: entry.swatch as string }
                          }
                        >
                          {entry.swatchStyle === "stripe" ? (
                            <span className="legend-stripe-bars" aria-hidden="true">
                              {(Array.isArray(entry.swatch) ? entry.swatch : [entry.swatch]).filter(Boolean).map((color, index) => (
                                <span key={`${entry.label}-${color}-${index}`} style={{ background: color }} />
                              ))}
                            </span>
                          ) : entry.swatchStyle === "ladder" ? (
                            <span className="legend-ladder-rungs" aria-hidden="true">
                              {[0, 1, 2, 3].map((index) => (
                                <span key={`${entry.label}-rung-${index}`} style={{ background: entry.swatch as string }} />
                              ))}
                            </span>
                          ) : entry.swatchStyle === "x" ? (
                            <svg viewBox="0 0 56 22" className="legend-x"><line x1="4" y1="2" x2="52" y2="20" stroke="#fff" strokeWidth="2"/><line x1="4" y1="20" x2="52" y2="2" stroke="#fff" strokeWidth="2"/></svg>
                          ) : entry.swatchStyle === "box" ? (
                            <span className="legend-box-text">ATS</span>
                          ) : null}
                        </span>
                        <span className="legend-label">{entry.label}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                  </div>
                ) : null}
              </article>
              );
            })}
          </div>

          {!filteredCheatSections.length ? (
            <p className="empty-state">
              {showSavedNotes ? "No saved notes match these filters." : "No notes match that search."}
            </p>
          ) : null}
        </section>

        <Suspense fallback={null}>
          {visitedPages.has("exams") ? (
            <ExamPage
              isActive={page === "exams"}
              practiceTarget={examPracticeTarget}
              hiddenExamIds={hiddenExamIds}
            />
          ) : null}
          {visitedPages.has("learn") ? (
            <LearnPage
              isActive={page === "learn"}
              target={learnTarget}
              materials={library}
              onOpenExam={openPracticeExam}
              onOpenNote={handleOpenNote}
              onOpenPractice={openPractice}
            />
          ) : null}
          {visitedPages.has("interactive") ? <InteractivePage isActive={page === "interactive"} /> : null}
        </Suspense>

        {page === "practice" && (
          <Suspense fallback={<p role="status">Loading the practice board…</p>}>
            <Practice onClose={() => navigateTo("learn")} />
          </Suspense>
        )}

        <SettingsPage
          isActive={page === "settings"}
          colorTheme={colorTheme}
          onColorThemeChange={setColorTheme}
          reduceMotion={reduceMotion}
          onReduceMotionChange={setReduceMotion}
          comfortableText={comfortableText}
          onComfortableTextChange={setComfortableText}
          hiddenNavigationPageIds={hiddenNavigationPageIds}
          onNavigationVisibilityChange={setNavigationVisibility}
          hiddenExamIds={hiddenExamIds}
          onExamVisibilityChange={setExamVisibility}
          onRequestAuth={() => setAuthOpen(true)}
        />
      </main>

      {paletteOpen ? (
        <div className="modal-backdrop palette-backdrop" onClick={() => setPaletteOpen(false)}>
          <div
            ref={paletteTrapRef}
            className="modal-shell palette-shell"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="palette-search">
              <svg className="palette-search-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <circle cx="9" cy="9" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d="m13.5 13.5 3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              <input
                ref={paletteInputRef}
                id="palette-input"
                type="text"
                role="combobox"
                aria-label="Search pages, topics, tools and notes"
                aria-expanded="true"
                aria-controls="palette-results"
                aria-autocomplete="list"
                aria-activedescendant={paletteItems.length ? `palette-option-${activePaletteIndex}` : undefined}
                placeholder="Search pages, topics, tools and notes"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="go"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={handlePaletteKeyDown}
              />
              <button
                className="palette-close"
                type="button"
                aria-label="Close command palette"
                onClick={() => setPaletteOpen(false)}
              >
                <kbd aria-hidden="true">esc</kbd>
                <span aria-hidden="true">Close</span>
              </button>
            </div>

            <div className="palette-results" id="palette-results" role="listbox" aria-label="Results">
              {paletteItems.length ? (
                paletteItems.flatMap((item, index) => {
                  const group = PALETTE_GROUP_LABELS[item.tag] ?? item.tag;
                  const previous = paletteItems[index - 1];
                  const startsGroup = !previous || (PALETTE_GROUP_LABELS[previous.tag] ?? previous.tag) !== group;
                  const row = (
                    <button
                      key={`${item.tag}-${item.title}-${index}`}
                      id={`palette-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={activePaletteIndex === index}
                      tabIndex={-1}
                      className={`palette-result ${activePaletteIndex === index ? "is-active" : ""}`}
                      // Move, not enter: rows sliding under a still pointer while
                      // arrowing through the list must not steal the selection.
                      onMouseMove={() => setActivePaletteIndex(index)}
                      onClick={() => {
                        setPaletteOpen(false);
                        item.action();
                      }}
                    >
                      <span className="palette-result-title">{item.title}</span>
                      <span className="palette-result-subtitle">{item.subtitle}</span>
                      <span className="palette-result-enter" aria-hidden="true">
                        ↵
                      </span>
                    </button>
                  );
                  return startsGroup
                    ? [
                        <div key={`group-${group}`} className="palette-group" role="presentation">
                          {group}
                        </div>,
                        row
                      ]
                    : [row];
                })
              ) : (
                <div className="palette-empty">No results for “{paletteQuery.trim()}”</div>
              )}
            </div>

            <div className="palette-footer" aria-hidden="true">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd>
                Navigate
              </span>
              <span>
                <kbd>↵</kbd>
                Open
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {helpOpen ? (
        <div className="modal-backdrop" onClick={() => setHelpOpen(false)}>
          <div
            ref={helpTrapRef}
            className="modal-shell help-shell"
            role="dialog"
            aria-modal="true"
            aria-label="Help"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2>Help</h2>
                <p className="page-copy">Shortcuts</p>
              </div>
              <button className="ghost-button" type="button" onClick={() => setHelpOpen(false)}>
                Close
              </button>
            </div>

            <div className="help-grid">
              <div className="help-row">
                <span>Command palette</span>
                <kbd>⌘/Ctrl + K</kbd>
              </div>
              <div className="help-row">
                <span>Help</span>
                <kbd>⌘/Ctrl + /</kbd>
              </div>
              <div className="help-row">
                <span>Close modal</span>
                <kbd>Esc</kbd>
              </div>
              <div className="help-row">
                <span>Move in palette</span>
                <kbd>↑ ↓</kbd>
              </div>
              <div className="help-row">
                <span>Open selection</span>
                <kbd>Enter</kbd>
              </div>
              {installPrompt ? (
                <div className="help-row help-action-row">
                  <span>Install app</span>
                  <button className="ghost-button" type="button" onClick={installApp}>
                    Install
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <nav className="mobile-tabbar" aria-label="Primary">
        {visibleMobileTabItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-tab${page === item.id ? " is-active" : ""}`}
            aria-current={page === item.id ? "page" : undefined}
            onClick={() => navigateTo(item.id)}
          >
            <svg
              className="mobile-tab-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {item.icon}
            </svg>
            <span className="mobile-tab-label">{item.label}</span>
          </button>
        ))}
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
    </>
  );
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
