import { isLibraryMaterialUrl, type LibraryMaterial } from "./api";
import { usePersistedState } from "./usePersistedState";

/*
 * Learn > Materials: a shelf of the admin's private study materials, grouped
 * by kind ("Books"). The list comes with the account from the API and is empty
 * for every other account, so the section then renders nothing. A book is not
 * part of the site or the app bundle: its cover links to /api/materials/<id>,
 * which serves the file to the admin's reading session only.
 */

/** Whether the shelf is open; it starts folded to its header row. */
export const LEARN_MATERIALS_OPEN_STORAGE_KEY = "learn-materials-open-v1";

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
const DEFAULT_COVER = { background: "#3a3222", band: "#5e5235" };

type MaterialGroup = { title: string; items: LibraryMaterial[] };

function isMaterial(value: unknown): value is LibraryMaterial {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LibraryMaterial>;
  return typeof item.id === "string" && typeof item.title === "string" && isLibraryMaterialUrl(item.url);
}

/** Groups materials under their shelf heading, in the order the API sent them. */
export function groupMaterials(materials: readonly unknown[] | null | undefined): MaterialGroup[] {
  const groups: MaterialGroup[] = [];
  for (const material of materials ?? []) {
    if (!isMaterial(material)) continue;
    const title = typeof material.group === "string" && material.group.trim() ? material.group.trim() : "Books";
    const group = groups.find((entry) => entry.title === title);
    if (group) group.items.push(material);
    else groups.push({ title, items: [material] });
  }
  return groups;
}

function coverColours(material: LibraryMaterial) {
  const background = material.cover?.background;
  const band = material.cover?.band;
  return {
    background: typeof background === "string" && HEX_COLOUR.test(background) ? background : DEFAULT_COVER.background,
    band: typeof band === "string" && HEX_COLOUR.test(band) ? band : DEFAULT_COVER.band
  };
}

function materialLabel(material: LibraryMaterial): string {
  const name = material.series ? `${material.series}: ${material.title}` : material.title;
  return `${name}. Opens the book in a new tab`;
}

function BookCover({ material }: { material: LibraryMaterial }) {
  const colours = coverColours(material);
  return (
    <span className="learn-book-cover" style={{ background: colours.background }} aria-hidden="true">
      {material.series ? <span className="learn-book-cover-series">{material.series}</span> : null}
      <span className="learn-book-cover-title">{material.title}</span>
      <span className="learn-book-cover-band" style={{ background: colours.band }} />
    </span>
  );
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

/** e.g. "1 book", "3 books", or "4 items" when the shelf holds more than books. */
export function materialsSummary(groups: readonly MaterialGroup[]): string {
  const count = groups.reduce((total, group) => total + group.items.length, 0);
  const onlyBooks = groups.every((group) => group.title === "Books");
  const noun = onlyBooks ? "book" : "item";
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function LearnMaterials({ materials }: { materials: readonly LibraryMaterial[] | null | undefined }) {
  const [open, setOpen] = usePersistedState(LEARN_MATERIALS_OPEN_STORAGE_KEY, false, isBoolean);
  const groups = groupMaterials(materials);
  if (groups.length === 0) return null;

  return (
    <section className={`learn-materials${open ? " is-open" : ""}`} aria-labelledby="learn-materials-title">
      <h2 className="learn-materials-head">
        <button
          type="button"
          id="learn-materials-title"
          className="learn-materials-toggle"
          aria-expanded={open}
          aria-controls="learn-materials-body"
          onClick={() => setOpen((current) => !current)}
        >
          <span className="learn-materials-title">Materials</span>
          <span className="learn-materials-summary">{materialsSummary(groups)} · private to you</span>
          <svg className="learn-materials-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      <div id="learn-materials-body" className="learn-materials-body" hidden={!open}>
      {groups.map((group) => (
        <div key={group.title} className="learn-materials-group">
          <h3>{group.title}</h3>
          <ul className="learn-shelf">
            {group.items.map((material) => (
              <li key={material.id}>
                <a
                  className="learn-book"
                  href={material.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={materialLabel(material)}
                >
                  <BookCover material={material} />
                  <span className="learn-book-text">
                    <span className="learn-book-title">{material.series ?? material.title}</span>
                    {material.series ? <span className="learn-book-subtitle">{material.title}</span> : null}
                    {material.edition ? <span className="learn-book-meta">{material.edition}</span> : null}
                    <span className="learn-book-open">
                      Open book
                      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M8 16 16 8M9.5 8H16v6.5" />
                      </svg>
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
      </div>
    </section>
  );
}
