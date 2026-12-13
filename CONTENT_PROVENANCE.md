# Content provenance audit

Updated 13 December 2026 after checking the generated iOS content.

Erlin Hoxha confirmed on 4 September 2026 that he owns the practice questions.

## What is covered

Every delivered exam question and calculator definition has at least one `ContentSource`. Each record carries classification, jurisdiction, document identifier, edition, amendment, effective date, section or table locator, provenance profile version, content version, a scoped hash and flags for further checks.

The generated exam bank contains 4,038 questions with unique IDs.

- 106 have both a question-bank record and a citation. Of these, 102 cite BS 7671 and four cite IET Guidance Note 3.
- 3,932 have only the question-bank record.
- The question-bank record is classified as `exam-convention` and marked as needing editorial confirmation only.
- No source is classified as `law`, because the repository does not contain a verified question-to-legislation mapping. Wording that mentions legislation is not treated as proof of provenance.

The bank record makes missing question-level evidence explicit. Each answer still needs editorial verification against the applicable edition.

## Hash meanings

- `repository-file` SHA-256 values fingerprint the exact question-bank source JSON.
- `citation-record` and `provenance-record` FNV-1a values fingerprint local metadata only.
- `content-manifest.json` supplies SHA-256 file and aggregate hashes for the generated iOS content, including corrections, rationales and citations.
- The PWA content-cache digest covers exam sources, transforms, rationales, citations, notes, the Learn roadmap and exam-image bytes.

Question IDs derive from the delivered exam, variant, section and position. Reordering questions can change their IDs.

## Licensing and editorial boundary

On 13 December 2026 we removed 11 BS 7671 and IET reference tables from Notes and 106 single-row answer lookups from Exams. We also revised Notes and Learn passages that repeated those lists of values. The generated iOS resources contain zero reference tables in `cheat-sheet.json` and zero `solutionTables` entries in the exam files.

The [citation code](src/examCitations.ts) retains publication details and locators in the source metadata. A `needsLicensedConfirmation` flag means the cited material still needs checking against the applicable licensed edition. These records make no claim to distribution rights for the publications.

The automated answer check requires one A–D answer key and one matching `correct` feedback marker for each question. Editorial review covers the accuracy of the answer and explanation.

## Calculator boundary

All 10 web calculator definitions have provenance records and independently authored golden fixtures. The voltage drop calculator uses a simplified copper resistivity model and cites BS 7671 Appendix 4 for verification. It contains no voltage drop lookup table. The structural calculator separates the public Approved Document A wall-chase locator from a local one-eighth joist-notch convention that still needs editorial confirmation.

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
