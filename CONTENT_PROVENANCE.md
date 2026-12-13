# Content provenance audit

Audit snapshot: 1 August 2026.

Question ownership updated: 4 September 2026. Erlin Hoxha confirmed that the practice questions are his. Question-bank records do not require ownership or licensing confirmation.

## What is covered

Every delivered exam question resolves at least one `ContentSource`, and every calculator definition has one or more source records. Each record carries classification, jurisdiction, document identifier, edition, amendment, effective date, section/table locator, provenance-profile version, content version, a scoped hash, and licensed/editorial confirmation flags.

The current generated delivery contains 4,038 question instances:

- 101 resolve an existing focused section/table citation in addition to their bank source.
- 3,937 resolve only the question-bank source record.
- The question-bank record is classified as `exam-convention` and marked as needing editorial confirmation only.
- No source is classified as `law`, because the repository does not contain a verified question-to-legislation mapping. Wording that mentions legislation is not treated as proof of provenance.

This is complete machine-readable coverage, not a claim that every answer has been authoritatively verified. The fallback records make missing evidence explicit instead of guessing it.

## Hash meanings

- `repository-file` SHA-256 values fingerprint the exact question-bank source JSON, not a cited standard.
- `citation-record` and `provenance-record` FNV-1a values fingerprint local metadata only.
- `content-manifest.json` supplies SHA-256 file and aggregate hashes for the transformed iOS delivery, including corrections, rationales and focused tables.
- The PWA content-cache digest separately covers exam sources, transforms, rationales and exam-image bytes.

Question IDs are deterministic and globally unique in the current delivery. They are derived from delivered exam, variant, section and position; they are not promised to remain attached to the same semantic question after a future reorder.

## Licensing and editorial boundary

No licensed standards table was added by this audit. On 4 September 2026, Erlin Hoxha confirmed permission to publish the BS 7671/IET-derived reference tables. Existing machine-readable licensed-confirmation flags remain conservative provenance metadata; this release records the publisher's permission here. Editorial review against the applicable edition remains separate. Focused question citations retain the locators that were already present without copying the underlying publication.

The automated “exactly one correct answer” gate proves that each question has one A-D key and exactly one matching `correct` feedback marker. It does not prove semantic correctness. Question-bank answers remain flagged for editorial review against the applicable official edition; this does not question their ownership.

## Calculator boundary

All 10 web calculator definitions have provenance records and independently authored golden fixtures. One calculation path relies on BS 7671 Appendix 4 and is marked for licensed confirmation. The structural calculator separates the public Approved Document A wall-chase locator from an unverified local one-eighth joist-notch convention; the latter remains marked for editorial confirmation.

The native app currently exposes two calculator surfaces and has four native calculation engines. Native unit tests cover those engines and their shared bend conventions, while the complete 10-calculator golden suite executes against the web implementations. Generated iOS content parity does not imply that all 10 web calculators have native UI/engine parity.

## 3D practice board

The practice exercise is separate from the exam bank. Its original scenario models a single UK TN-C-S supply, one B32 Type A RCBO and two points on a ring. The 230 V supply, impedances, 24 ms trip, wiring resistances, design limits and fault values are simulated examples. The ring solver uses two taps at one eighth and one half of the conductor length. The trainer assumes a verified earth, no parallel paths for the bonding and external loop tests and an enclosed source test fixture. No real installation certificate is generated.

The 3D models are original geometry with simulated controls and readings. Visual references for the equipment include the [NAPIT training rig brochure](https://www.napit.org.uk/downloads/NAPIT_Rig_Brochure.pdf), [Megger multifunction tester](https://www.megger.com/en-gb/products/mft-x1-multifunction-tester) and [Martindale proving unit](https://martindale-electric.co.uk/product/martindale-pd230srd-proving-unit/). The exercise uses a simplified two-lead interface. Device-specific operating procedures and certification are outside its scope.

Technical references reviewed on 13 December 2026 include the following.

- For identification, locking off, proving dead and instrument suitability, see [HSE HSG85, paragraphs 46–59](https://www.hse.gov.uk/pubns/priced/hsg85.pdf), [HSE GS38](https://www.hse.gov.uk/pubns/books/gs38.htm) and [NICEIC safe isolation](https://niceic.com/views/safe-isolation-procedure-in-10-easy-steps/).
- For the project edition and intended handover documents, see the IET [edition checker](https://electrical.theiet.org/bs-7671-18th-edition-wiring-regulations/ensure-you-are-up-to-date-with-bs-7671) and [BS 7671:2018+A4:2026 model forms](https://electrical.theiet.org/bs-7671-18th-edition-wiring-regulations/model-forms).
- For ring tests and interpretation, see the IET [Guidance Note 3 ninth edition errata, section 2.6.6](https://electrical.theiet.org/media/qxhf2est/guidance-note-3-2022-ninth-edition-first-printing-errata-november-2024.pdf) and [Wiring Matters on step 3 variation](https://electrical.theiet.org/wiring-matters/years/2022/89-march-2022/resistance-readings-for-step-3-of-the-ring-final-circuit-test/).
- For insulation, polarity, loop impedance, prospective fault current and residual current testing, see the IET [inspection and testing FAQs](https://electrical.theiet.org/bs-7671-18th-edition-wiring-regulations/faqs/inspection-and-testing-faqs/) and [minimising live testing for initial verification](https://electrical.theiet.org/wiring-matters/years/2025/105-may-2025/minimizing-unnecessary-live-testing-for-initial-verification/).

Some explanatory publications predate Amendment 4. A competent UK inspector should review this exercise against the complete current BS 7671 Part 6, Guidance Note 3 and equipment instructions before formal assessment use.
