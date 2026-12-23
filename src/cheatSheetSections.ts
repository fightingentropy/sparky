export type LegendItem = {
  label: string;
  swatch?: string | string[];
  swatchStyle?: "solid" | "stripe" | "ladder" | "x" | "outline" | "box";
  swatchExtra?: string;
};

export type ReferenceTable = {
  title: string;
  headers: string[];
  rows: string[][];
};

export type CheatSheetSection = {
  id: string;
  title: string;
  summary: string;
  items: string[];
  legend?: LegendItem[];
  tables?: ReferenceTable[];
};


export const CHEAT_SHEET_SECTIONS: readonly CheatSheetSection[] = [
  {
    id: "cheat-core-formulas",
    title: "Core formulas",
    summary: "Quick relationships for basic electrical calculations.",
    items: [
      "Ohm's law triangle: V = I x R",
      "Power triangle: P = I x V",
      "Rule of thumb at 230 V: 1 kW is about 4.35 A"
    ]
  },
  {
    id: "cheat-key-definitions",
    title: "Key definitions",
    summary: "Terms describing parts that can become hazardous under fault conditions.",
    items: [
      "Exposed-conductive-part: a conductive part of equipment that can be touched and is not normally live, but can become live under fault conditions.",
      "Extraneous-conductive-part: a conductive part that can introduce a potential, generally earth potential, and is not part of the electrical installation."
    ]
  },
  {
    id: "cheat-protection-devices",
    title: "Protection devices and earthing",
    summary: "What each protection measure is intended to handle.",
    items: [
      "RCD: protects against earth faults and electric shock.",
      "Circuit breaker: protects against overcurrent and short circuit.",
      "Earth cable: provides a low-resistance escape route for fault current if live touches metal."
    ]
  },
  {
    id: "cheat-regulations",
    title: "Regulations and scope",
    summary: "Where specific regulations and protections apply.",
    items: [
      "Part P: applies where people permanently reside, meaning dwellings.",
      "Reg 522.6.202: cables less than 50 mm deep in safe zones must be 30 mA RCD protected.",
      "Reg 522.5.204: if cables are in earthed metallic covering, conduit, or trunking, an RCD can be avoided.",
      "Reg 522.6.203: if a circuit is in a stud wall made mainly of metal, 30 mA RCD is required unless Reg 522.6.204 is followed."
    ]
  },
  {
    id: "cheat-safe-zones",
    title: "Cable routes and safe zones",
    summary: "Guidance for routing to avoid damage and help compliance.",
    items: [
      "Safe zones include directly above or below a switch or socket for vertical runs.",
      "Safe zones include horizontal runs to accessories.",
      "Safe zones include areas within 150 mm of the ceiling.",
      "Safe zones include areas within 150 mm of corners."
    ]
  },
  {
    id: "cheat-structural-limits",
    title: "Structural limits for building work",
    summary: "Limits for notches and chases to help maintain structural integrity.",
    items: [
      "Joist notches: maximum depth is 0.125 x joist depth.",
      "Wall chases: vertical up to 1/3 of wall thickness.",
      "Wall chases: horizontal up to 1/6 of wall thickness.",
      "If wall thickness is unknown, approximate with one brick, about 100 mm of brick depth.",
      "Exclude plaster thickness because it is not structural."
    ]
  },
  {
    id: "cheat-site-math",
    title: "Site math",
    summary: "Useful geometry for tray, bracket, and offset work.",
    items: [
      "Angled piece length = vertical drop / sin(angle from horizontal).",
      "Horizontal offset = angled piece length x cos(angle from horizontal).",
      "Total developed length = top straight + angled piece + bottom straight + extra allowance.",
      "100 mm trunking opposite mark = tan(desired bend angle / 2) x 100 mm; a 45 degree bend gives 41.4 mm, rounded to 41 mm.",
      "These relationships assume the angle is measured from the horizontal."
    ]
  },
  {
    id: "cheat-drawing-legend",
    title: "Drawing legend",
    summary: "Standard colour codes and symbols used on electrical services coordination drawings.",
    items: [],
    legend: [
      { label: "SP&N Distribution Board", swatch: "#3366cc", swatchStyle: "x" },
      { label: "TP&N Distribution Board", swatch: "#7733bb", swatchStyle: "x" },
      { label: "Main Control Panel", swatch: "#5522aa", swatchStyle: "x" },
      { label: "Telecommunications Basket", swatch: "#cc2299", swatchStyle: "solid" },
      { label: "Data, BMS & Security Basket", swatch: "#8833aa", swatchStyle: "solid" },
      { label: "Fire Alarm Basket", swatch: "#cc2222", swatchStyle: "solid" },
      { label: "HV Ladder", swatch: "#663322", swatchStyle: "ladder" },
      { label: "LV Ladder", swatch: "#888822", swatchStyle: "ladder" },
      { label: "LV Tray", swatch: ["#22aa22", "#cccc00", "#cccc00", "#22aa22"], swatchStyle: "stripe" },
      { label: "Lighting & Small Power Trunking", swatch: ["#cc2299", "#aa22cc"], swatchStyle: "stripe" },
      { label: "PV Tray", swatch: ["#88bbdd", "transparent", "#88bbdd", "transparent"], swatchStyle: "stripe" },
      { label: "Busbar", swatch: ["#aaaa22", "#aaaa22", "#88aa22", "#aaaa22", "#aaaa22"], swatchStyle: "stripe" },
      { label: "Diesel Fuel Dump Pipework", swatch: "#886622", swatchStyle: "solid" },
      { label: "Diesel Fuel Fill Pipework", swatch: "#662222", swatchStyle: "solid" },
      { label: "Secondary Dedicated Life Safety Tray", swatch: ["#cc2299", "#22aa22", "#cccc00", "#3366cc", "#cc2222"], swatchStyle: "stripe" },
      { label: "ATS", swatch: "#f8e0e8", swatchStyle: "box", swatchExtra: "#cc3366" },
      { label: "2 Hr Fire Rated Enclosure", swatch: "#cc2222", swatchStyle: "outline" }
    ]
  },
  {
    id: "cheat-drawing-abbreviations",
    title: "Drawing abbreviations",
    summary: "Common abbreviations found on electrical coordination drawings.",
    items: [
      "FA — From Above",
      "FB — From Below",
      "HL — High Level",
      "TA — To Above",
      "FL — Floor Level (used with dimensions, e.g. 9000 mm FL)"
    ]
  },
  {
    id: "cheat-sketch-colours",
    title: "Sketch colour identification",
    summary: "How to identify services by colour on site coordination sketches.",
    items: [],
    legend: [
      { label: "Dark blue — SP&N Distribution Board routing", swatch: "#2244aa", swatchStyle: "solid" },
      { label: "Red — Fire Alarm Basket routing", swatch: "#cc1111", swatchStyle: "solid" },
      { label: "Purple / violet — TP&N or Data, BMS & Security", swatch: "#7733bb", swatchStyle: "solid" },
      { label: "Magenta / pink — Telecom or Lighting & Small Power", swatch: "#cc2299", swatchStyle: "solid" },
      { label: "Green — LV Tray (green-yellow-green pattern)", swatch: "#22aa22", swatchStyle: "solid" },
      { label: "Yellow / olive — LV Tray or Busbar route", swatch: "#bbbb22", swatchStyle: "solid" },
      { label: "Dark maroon / brown — Diesel Fuel Fill Pipework", swatch: "#662222", swatchStyle: "solid" },
      { label: "Ladder pattern (brown) — HV Ladder", swatch: "#886644", swatchStyle: "ladder" },
      { label: "Ladder pattern (olive) — LV Ladder", swatch: "#999944", swatchStyle: "ladder" },
      { label: "Multicoloured stripe — Life Safety Tray", swatch: ["#cc2299", "#22aa22", "#cccc00", "#3366cc", "#cc2222"], swatchStyle: "stripe" },
      { label: "Blue square with X — SP&N Distribution Board", swatch: "#3366cc", swatchStyle: "x" },
      { label: "Red outlined rectangle — Fire Rated Enclosure", swatch: "#cc2222", swatchStyle: "outline" }
    ]
  },
  {
    id: "cheat-course-earthing-systems",
    title: "Earthing systems (TN-S/TN-C-S/TT/IT)",
    summary: "Three UK supply earthing arrangements plus the rare IT system, and where each is used.",
    items: [
      "TN-S: DNO supplies a separate earth, usually via the metallic sheath of the service cable; older properties.",
      "TN-C-S (PME): DNO neutral and earth combined as PEN to cut-out, split at consumer end; commonest UK arrangement.",
      "TT: DNO provides no earth; consumer's own earth electrode (rod) used. Common on rural/overhead supplies.",
      "IT: high-impedance earth, used where a first-fault must not trip (e.g. operating theatres). Requires insulation monitoring (BS 7671 Section 411.6).",
      "For a question about external loop impedance (Ze), check which earthing arrangement and supply data the example gives you.",
      "TN-C-S supplies should now have a supplementary earth electrode to mitigate PEN faults (esp. EV chargers).",
      "On a PEN/open-PEN fault, neutral and all bonded metalwork rise to line potential - 'looks dead but is live'."
    ]
  },
  {
    id: "cheat-course-earthing-bonding-sizing",
    title: "Earthing & bonding sizing",
    summary: "Identify which protective conductor the question asks you to size.",
    items: [
      "Sketch the connection from the supply to the main earthing terminal. Label the earthing conductor, the main protective bonding and the circuit protective conductor (CPC).",
      "For a CPC question, note the line conductor size and the material of both conductors. Check whether the question calls for a lookup or an adiabatic calculation.",
      "For main bonding, identify the supply earthing arrangement and check which supply conductor the question gives you.",
      "Use the applicable method in BS 7671 Chapter 54. Show your working and give the cross-sectional area in mm²."
    ]
  },
  {
    id: "cheat-course-supplementary-bonding",
    title: "Supplementary bonding (Reg 701.415.2)",
    summary: "When supp. bonding can be omitted in a room containing a bath or shower.",
    items: [
      "Reg 701.415.2 - supplementary bonding may be omitted in a bathroom if ALL THREE conditions are met.",
      "1) All final circuits comply with disconnection times of Reg 411.3.2.",
      "2) All final circuits have 30 mA RCD additional protection (Reg 415.1.1).",
      "3) All extraneous-conductive-parts are connected to main protective bonding (Reg 411.3.1.2).",
      "Check the supplementary bonding requirements in Chapter 54, including the effect of mechanical protection on conductor sizing.",
      "Sup. bonding doesn't need a dedicated path back to the MET - linking exposed and extraneous parts together is enough."
    ]
  },
  {
    id: "cheat-course-disconnection-times",
    title: "Maximum disconnection times",
    summary: "Find the relevant time limit for a circuit in an exam question.",
    items: [
      "Identify the earthing system and the nominal voltage to Earth.",
      "Is this a distribution circuit or a final circuit? For a final circuit, note the rating and what it supplies.",
      "Use those details to find the applicable requirement in BS 7671 Chapter 41. Check the scope of the clause before using a value.",
      "Keep the required maximum time and the device’s actual operating time separate in your working."
    ]
  },
  {
    id: "cheat-course-zs-tables",
    title: "Earth fault loop impedance (Zs)",
    summary: "Compare a calculated or measured Zs with the applicable maximum.",
    items: [
      "In a simple radial circuit example, Zs = Ze + (R1 + R2). Ze is the external loop impedance. R1 and R2 are the line and protective conductor resistances.",
      "Underline the protective device type and rating. Use the current BS 7671 Chapter 41 and the relevant device data to find the applicable limit.",
      "Check the temperature assumptions for each value. Guidance Note 3 explains how to compare test readings with design values.",
      "Keep the units in ohms throughout. If the question already gives a corrected limit, avoid applying the same correction twice."
    ]
  },
  {
    id: "cheat-course-rcd-types",
    title: "RCD types (AC/A/F/B)",
    summary: "RCD type describes the residual waveform it can detect - distinct from MCB types B/C/D.",
    items: [
      "Type AC - sinusoidal AC residual currents only. Now restricted; can be 'blinded' by DC fault current.",
      "Type A - AC plus pulsating DC; modern default for general circuits (LED drivers, SMPS, etc.).",
      "Type F - as Type A plus higher-frequency / mixed-frequency residuals (some VSD / inverter loads).",
      "Type B - all of the above plus smooth DC; required for EV chargers and similar DC-fault-prone loads.",
      "RCD 'job' is set by mA rating, not type: 30 mA = additional protection; 100/300/500 mA also used for fault/fire.",
      "Fire protection (areas of increased risk): RCD rating must NOT exceed 300 mA.",
      "BS EN 60898 = MCB; BS EN 61008 = RCCB (no overcurrent); BS EN 61009 = RCBO (combined).",
      "30% rule: connected leakage on a 30 mA circuit should not exceed 9 mA to avoid nuisance tripping."
    ]
  },
  {
    id: "cheat-course-where-rcd-required",
    title: "Where 30 mA RCD required",
    summary: "BS 7671 regulations that mandate 30 mA additional protection.",
    items: [
      "Reg 411.3.3 - all socket outlets <=32 A used by ordinary persons (BA1). Exception only with risk assessment for BA4/BA5.",
      "Reg 411.3.3 also applies to mobile equipment <=32 A used outdoors.",
      "Reg 411.3.4 - all final circuits supplying luminaires within domestic dwellings.",
      "Reg 522.6.202 - cables in masonry walls at depth <50 mm not protected by an earthed metallic covering.",
      "Reg 522.6.203 - cables in metal-stud partition walls (regardless of depth).",
      "Reg 522.6.204 alternatives: SWA, earthed metallic conduit/trunking, mechanical strike plate, or part of SELV/PELV.",
      "Part 7 special locations: bathrooms (701), pools (702), saunas, EV (722) etc. as required by the section.",
      "RCD socket outlet or RCD-FCU acceptable retrofit when CU change is impractical (regs say 'outlets', not 'circuits')."
    ]
  },
  {
    id: "cheat-course-consumer-unit",
    title: "Consumer unit requirements",
    summary: "Reg 421.1.201, AFDDs, SPDs and main switch rules.",
    items: [
      "Reg 421.1.201 - domestic CU must be non-combustible (metal) or in a non-combustible cabinet (since 17th Ed Amd 3, 2015).",
      "Applies to NEW CUs only; existing plastic CUs without thermal damage may remain - note on cert.",
      "Main switch is normally a double-pole switch to BS EN 60947-3, breaks both line and neutral.",
      "Enclosure IP: top minimum IP4X, sides/front/bottom minimum IP2X (Reg 416 / page 80).",
      "Unused ways must be filled with blanking plates to maintain enclosure rating.",
      "AFDDs (Reg 421.1.7) required on socket circuits <=32 A in HRRBs (>18 m or >6 storeys), HMOs, purpose-built student accommodation, care homes.",
      "SPDs (Type 2) required at origin per Reg 443; check green/red indicator window - replace cartridge when red.",
      "Different makes of MCB in one CU is C3 unless thermal damage / modification / loose -> C2."
    ]
  },
  {
    id: "cheat-course-cable-design-sequence",
    title: "Cable design sequence",
    summary: "Organise the information in a cable sizing question.",
    items: [
      "Label the design current Ib, protective device rating In and installed cable capacity Iz. For a standard overload protection exercise, check Ib ≤ In ≤ Iz.",
      "Sketch the route and mark changes in installation method, insulation, grouping and ambient temperature.",
      "Use the cable type and reference method to locate the relevant data in BS 7671 Appendix 4. Work out which correction factors the question needs.",
      "Check the voltage drop over the complete route. State the assumptions behind your choice of cable."
    ]
  },
  {
    id: "cheat-course-correction-factors",
    title: "Correction factors Ca, Cg and Ci",
    summary: "Recognise which conditions affect how easily a cable loses heat.",
    items: [
      "Ca accounts for ambient temperature. Check the cable insulation type and the temperature around the cable.",
      "Cg accounts for grouping. Draw the cables together and identify which circuits the example includes in the group.",
      "Ci accounts for thermal insulation. Note the length of cable affected and how much of it the insulation surrounds.",
      "Look up the factors in the current BS 7671 Appendix 4 or the On-Site Guide. Check whether the selected reference method already accounts for a condition."
    ]
  },
  {
    id: "cheat-course-cable-resistance",
    title: "Cable resistance and R1 + R2",
    summary: "Use resistance per metre to estimate a reading for a radial circuit.",
    items: [
      "Take the conductor resistances from the question or the cable manufacturer’s data. Check the temperature and units before comparing values.",
      "Add the line and CPC resistances per metre, then multiply by the one-way route length. This already includes both legs of the path.",
      "If the data is in milliohms per metre and the length is in metres, divide the result by 1,000 to get ohms.",
      "If a practice reading is higher than expected, review the assumed route length, temperature, connections and test lead resistance."
    ]
  },
  {
    id: "cheat-course-volt-drop",
    title: "Voltage drop calculations",
    summary: "Work out how much voltage a circuit loses along the cable route.",
    items: [
      "Choose the voltage drop coefficient for the cable and supply arrangement from the question, manufacturer’s data or BS 7671 Appendix 4.",
      "For a coefficient in mV/A/m, multiply by the design current in amps and route length in metres. Divide by 1,000 to convert millivolts to volts.",
      "Include the drop along any distribution circuit supplying the final circuit. Check which part of the route the question asks about.",
      "To express the total as a percentage, divide by the nominal voltage and multiply by 100."
    ]
  },
  {
    id: "cheat-course-final-circuit-specs",
    title: "Ring and radial final circuits",
    summary: "Use the circuit layout to recognise how the load connects to the distribution board.",
    items: [
      "Sketch a radial circuit from the protective device to the last outlet. Trace the path back from each outlet along the same route.",
      "Now sketch a ring final circuit. Follow the conductors around the outlets and back to the same point at the board.",
      "Mark any spurs separately. Does the drawing show a fused connection unit on the branch?",
      "Check the assumptions about load, cable route and protection against the circuit example in the current On-Site Guide or BS 7671 Appendix 15."
    ]
  },
  {
    id: "cheat-course-iv-test-sequence",
    title: "Initial verification - test sequence",
    summary: "BS 7671 / GN3 sequence for new installations (dead then live).",
    items: [
      "DEAD: 1) Continuity of CPCs / main + supplementary bonding. 2) Continuity of ring final. 3) Insulation resistance. 4) Polarity (continuity method).",
      "LIVE: 5) Supply polarity. 6) Earth electrode resistance (if TT). 7) Ze. 8) Zs / PFC. 9) RCD test. 10) Phase sequence (3-ph). 11) Functional test. 12) Volt-drop verification.",
      "Always null/zero test leads before any continuity test.",
      "Disconnect both ends of bonding from MET when testing, to remove parallel paths.",
      "For insulation resistance questions, find the nominal circuit voltage and identify any SELV or PELV circuits. Use BS 7671 Part 6 to check the appropriate test voltage and minimum resistance.",
      "Continuity record HIGHEST value; insulation record LOWEST value.",
      "Earth electrode E1 (3-spike) - record AVERAGE of 3 readings within 5%."
    ]
  },
  {
    id: "cheat-course-test-methods",
    title: "Specific test methods",
    summary: "Method 1, Method 2, ring final 3-step, Ze, Zs measured/calculated.",
    items: [
      "Method 1 (R1+R2): temp link L-CPC at DB, probe each accessory, record highest. Preferred - feeds Zs calc.",
      "Method 2 (R2 only): probe CPC at MET to far end, often with wandering lead. Used for bonding.",
      "Ring step 1: end-to-end r1, rn, r2. r1 ~= rn; r2 = r1 x (CSA_line/CSA_cpc). 2.5/1.5 ratio = 1.67.",
      "Ring step 2 (L-N cross): each socket reads (r1+rn)/4 - catches L-E or N-E reverse polarity.",
      "Ring step 3 (L-CPC cross): each socket reads (r1+r2)/4 - catches L-N reverse; this is the recorded R1+R2.",
      "Wrong cross-connection (L-L instead of L-N) = readings rise then fall around the ring.",
      "Ze: isolate, lock off, disconnect earthing conductor and bonding from MET, test L to disconnected earth lead.",
      "Zs measured live or calculated as Ze + R1+R2 (origin) or ZDB + R1+R2 (sub-board).",
      "PSCC measured L-N (probes piggy-backed); PEFC measured L-E. Single-phase: record HIGHER. 3-ph rule of thumb: highest L-N PSCC x 2."
    ]
  },
  {
    id: "cheat-course-ir-detail",
    title: "Insulation resistance detail",
    summary: "Test voltages, what to disconnect, L+N-link trick, parallel maths.",
    items: [
      "Disconnect/bypass: loads, lamps, dimmers, RCDs, electronic switches; close all MCBs and ordinary switches.",
      "Draw the conductors in the example and mark each pair under consideration. Check the permitted test arrangements in the current Guidance Note 3.",
      "On a periodic, do NOT test L-N (sensitive equipment may be in service); record L-N as 'NV'.",
      "If something might still be connected: link L+N together, test to E - load is at same potential, not damaged.",
      "Whole-installation IR test only valid when no RCDs/RCBOs in circuit.",
      "Combined IR (parallel): 1/R_total = 1/R1 + 1/R2 + ... ; total is always lower than the lowest reading.",
      "Cable resistance doubles with length; insulation resistance HALVES when length doubles.",
      "Verify leads at 250 V first (sanity-check) before pressing 500 V test."
    ]
  },
  {
    id: "cheat-course-pat-testing",
    title: "PAT - classes & pass criteria",
    summary: "In-service inspection of equipment per IET CoP 5th Ed.",
    items: [
      "Three levels: User check; formal visual inspection; combined inspection and test.",
      "Class I: needs PCC + IR + functional test. Class II: IR + functional only (no CPC).",
      "When comparing protective conductor continuity readings, account for the resistance of the appliance lead.",
      "Identify the equipment class and test method before looking up the applicable limit in the current IET Code of Practice.",
      "For voltage-sensitive equipment use protective conductor / touch current test instead of 500 V IR.",
      "A plug fuse question may give both appliance power and flex size. Explain what the fuse protects.",
      "Test instruments to BS EN 61010 (safety) + BS EN 61557 (accuracy); leads to GS38 (probe tip 2-4 mm).",
      "V-forms: V1 asset register, V2 inspection record, V3 labels, V4 repair, V5 faulty register, V6 instrument accuracy.",
      "Inspection intervals set by risk assessment - labels do NOT show next-inspection date (equipment may move)."
    ]
  },
  {
    id: "cheat-course-eicr-codes",
    title: "EICR codes (C1/C2/C3/FI)",
    summary: "Connect each observation to a risk before deciding how to classify it.",
    items: [
      "Start with the evidence. What has the inspector observed, who could be affected and how could harm occur?",
      "Compare a damaged accessory that exposes a live part with one that has only a cosmetic mark. What changes the urgency?",
      "Use the current reporting guidance to distinguish present danger, potential danger, an improvement and a need for further investigation.",
      "Write a short reason for your classification. Check the effect on the overall report against Guidance Note 3 and Best Practice Guide 4."
    ]
  },
  {
    id: "cheat-course-eicr-procedure",
    title: "Periodic / EICR procedure",
    summary: "Sampling, limitations and how a periodic differs from initial verification.",
    items: [
      "EICR purpose (GN3 p.109): to determine whether the existing installation is safe for continued use.",
      "Customer defines extent (what to inspect) and limitations (no-go areas).",
      "When revising sampling, use Guidance Note 3 to compare the scope of an external inspection with that of an internal inspection.",
      "Increase the sample size when a fault is found. Do not re-sample the same set.",
      "Mnemonic SAD COWS: Safety, Age, Damage, Corrosion, Overloading, Wear & tear, change of uSe.",
      "Use all 4 senses on a periodic (live, in service): sight, hearing, smell, touch.",
      "EICR mandated by Housing Act for rented dwellings - every 5 years or change of occupancy.",
      "EICR result: Satisfactory or Unsatisfactory (never 'condemned')."
    ]
  },
  {
    id: "cheat-course-bathroom-zones",
    title: "Bathroom & pool zones",
    summary: "Use a plan and a side view to locate equipment in a bathroom or pool question.",
    items: [
      "Identify the location first. BS 7671 Section 701 covers baths and showers. Section 702 covers swimming pools and similar locations.",
      "Mark the relevant features on a sketch, including the finished floor, water outlets, fixed partitions and equipment.",
      "Use the diagrams for that location in the current edition to check where the zone boundaries fall.",
      "Once you have identified the zone, check the rules for the proposed equipment, its IP rating and the required protection."
    ]
  },
  {
    id: "cheat-course-iv-inspection-checklist",
    title: "Using an inspection checklist",
    summary: "Relate an inspection observation to the right part of the schedule.",
    items: [
      "Use the current BS 7671 Appendix 6 model forms to find the schedule that matches the work described.",
      "Trace the example installation from the intake to a final circuit. Where would you record the earthing arrangement, a missing label or a damaged enclosure?",
      "Look for details that change the scope of the inspection, such as an alternative supply or a special location.",
      "For each item, decide what evidence an inspector could obtain visually and what would require a test result."
    ]
  },
  {
    id: "cheat-course-safe-isolation",
    title: "Safe isolation procedure",
    summary: "Per Electrician's Guide Ch.7.5 / Best Practice Guide 2 - not in GN3.",
    items: [
      "1) Identify circuit / installation to isolate; 2) seek permission from duty holder.",
      "3) Locate ALL sources (mains, PV, UPS, CHP, generators, battery storage).",
      "4) Discharge any capacitors. 5) Use AVI to BS EN 61243 (probe tip <=4 mm exposed, GS38 leads).",
      "6) Prove AVI on known live source or proving unit BEFORE isolation.",
      "7) Switch off and lock off (correct lock-off device, retain key personally).",
      "8) Apply warning notice with name/contact/work being done.",
      "9) Prove dead at point of isolation: single-phase = 3 tests (E-L, E-N, L-N); three-phase = 10 tests.",
      "10) Re-prove AVI on known source AFTER. Replace CU cover before leaving area.",
      "Always prove dead at the actual point of work, not just at the DB."
    ]
  },
  {
    id: "cheat-course-instruments-gs38",
    title: "Test instruments & GS38",
    summary: "Standards, calibration practice and lead/probe rules.",
    items: [
      "BS EN 61010 - safety of test equipment. BS EN 61557 - accuracy/measurement performance.",
      "GS38 - HSE guidance on test leads and probes (free PDF, 9 pages). Probe tip exposure 2-4 mm.",
      "CAT II/III/IV ratings - select instrument appropriate to the install (GN3 Table 1.1).",
      "Calibration not legally required, but accuracy must be demonstrable - regular accuracy checks against a calibration card; log on Form V6.",
      "MFT functions: continuity (low-resistance ohmmeter), insulation resistance, EFLI, RCD test, voltage.",
      "EFLI 'no-trip' two-wire test injects DC-modulated pulses so an upstream RCD does not trip.",
      "Always null/zero leads before continuity test. Disconnect bonding ends from MET to remove parallel paths."
    ]
  },
  {
    id: "cheat-course-rcd-trip-times",
    title: "RCD trip-time test",
    summary: "Read the device details and interpret a simulated test result.",
    items: [
      "Find the rated residual operating current, IΔn, on the device. Keep it separate from the load current rating.",
      "Check whether the device has an intentional time delay and identify the test current used in the example.",
      "Use the relevant device instructions and current Guidance Note 3 to interpret the result. Record the operating time in milliseconds.",
      "Distinguish the built-in test button from a timed instrument test. Which one gives you a measured operating time?"
    ]
  },
  {
    id: "cheat-course-supply-intake",
    title: "Mains position / intake",
    summary: "Order of supply equipment and ownership boundaries.",
    items: [
      "Order from street: DNO supply cable -> service head (cut-out) -> main fuse -> meter tails -> meter -> (optional isolator) -> consumer unit.",
      "Main fuse typically BS 88-3 (formerly BS 1361), 60/80/100 A. SEALED - do NOT pull.",
      "DNO owns up to and including the meter (and DNO-side tails). Consumer owns CU and consumer-side tails.",
      "Tail length from meter to CU normally <=3 m without DNO sub-main protection (e.g. switch-fuse).",
      "Henley block used to tap existing meter tails when adding a second CU.",
      "ESQCR (Electricity Safety, Quality & Continuity Regs) governs DNO equipment - not the electrician's responsibility.",
      "If installation is fed via a Henley + sub-main, fit a switch-fuse <=80 A so house fault blows that, not the DNO 100 A fuse.",
      "Document supply: U_0, type/no. of conductors, frequency, PSCC, Ze, OCPD type/rating - obtain from DNO if not measured."
    ]
  },
  {
    id: "cheat-course-adiabatic-pfc",
    title: "Adiabatic & PFC calcs",
    summary: "Cable survival check and prospective fault current formulas.",
    items: [
      "Adiabatic equation (Reg 543.1.3, page 98/99): t = k^2 * S^2 / I^2, or S = sqrt(I^2 * t / k^2).",
      "Choose k from BS 7671 Chapter 54 for the conductor material, insulation and temperature assumptions in the question.",
      "If cable t > OCPD clearance time, the cable survives the fault (e.g. cable t = 2.3 s vs OCPD 0.1 s -> safe).",
      "PEFC = (U_0 x C_min) / Zs, with C_min = 0.95 (Reg 411.4.4).",
      "Recorded PFC (single-phase) = HIGHER of PEFC and PSCC. Three-phase rule of thumb: highest L-N PSCC x 2.",
      "Voltage limits (CENELEC): 230 V +10%/-6% = 216.2 V to 253 V. C_max = 1.10.",
      "Device breaking capacity: PFC at any DB must not exceed device I_cn (typical 6 kA, 10 kA, etc.)."
    ]
  },
  {
    id: "cheat-course-three-phase-basics",
    title: "Three-phase basics",
    summary: "Voltages, colours and supply structure.",
    items: [
      "L1 = brown (was red), L2 = black (was yellow), L3 = grey (was blue), N = blue (was black).",
      "Line to neutral nominal = 230 V. Line to line = 400 V (= 230 x sqrt(3)).",
      "RMS to peak: peak = RMS / 0.707 = 230 / 0.707 = 325 V.",
      "Domestic supply normally 100 A single-phase max; >100 A demand suggests three-phase.",
      "Phase sequence must be L1-L2-L3 throughout - check at every rotating-equipment point, not just intake.",
      "To correct wrong phase rotation, swap any TWO conductors (not all three).",
      "Three-phase polarity = 10 voltage tests during safe isolation (incl. all L-L pairs at 400 V).",
      "On National Grid HV transmission only L1/L2/L3 - neutral created at distribution star point."
    ]
  },
  {
    id: "cheat-course-special-cables-fp200",
    title: "Fire alarm & special cables",
    summary: "FP200 use and conductor identification.",
    items: [
      "FP200 (round, soft, fire-rated) - CPC same CSA as live conductors; foil screen contacts CPC.",
      "Feed TO panel = LV: foil + CPC sleeved green/yellow as the protective conductor.",
      "Loops FROM panel = ELV (~24 V): screen is FUNCTIONAL earth only - sleeve pink, NOT connected to earth at devices.",
      "MICC (pyro / mineral-insulated) accepted but rare; FP200 fulfils evidence requirement on the NVQ.",
      "SWA armour can be used as CPC (with proper gland + banjo); plastic enclosure must use earth tag.",
      "Resin joints kit includes braided continuity strap so SWA armour stays continuous.",
      "Don't use BS 951 saddle clamp on SWA armour - damages the cable; use a gland.",
      "Heat-resistant flex (90 deg C thermosetting / silicone) at immersion heater terminations."
    ]
  },
  {
    id: "cheat-course-buried-cables-outbuildings",
    title: "Buried cables & outbuildings",
    summary: "OSG Section 5.7.3 / Section 528 guidance.",
    items: [
      "BS 7671 specifies 'suitable depth' - rule of thumb roughly two spades deep.",
      "Use SWA on a bed of sifted sand; lay marker tape/tile ~150 mm above cable; backfill.",
      "Best practice: pull SWA through twin-line ducting with draw rope - future-proofs replacement.",
      "Outbuilding with extraneous-conductive-parts: main bond back to house MET.",
      "Decide whether to export TN-C-S earth or fit local TT electrode at the outbuilding.",
      "External cable: galvanised steel conduit/trunking outside (plastic degrades and lets water in).",
      "Solar PV: AC isolator (red/yellow rotary) at inverter output; DC isolator (grey) between panels and inverter."
    ]
  },
  {
    id: "cheat-course-conduit-sizing",
    title: "Conduit fill & install",
    summary: "OSG Appendix E rules and conduit selection.",
    items: [
      "OSG Appendix E: cables must not occupy more than 45% of the cross-sectional area of the conduit.",
      "Conduit installation per BS 7671 Chapter 52.",
      "Metal conduit/trunking is an exposed-conductive-part - must be earthed, can serve as the CPC if continuous.",
      "Plastic conduit not exposed-conductive-part; uses glue at joints, not threads. May warp with temperature.",
      "Smooth inside of cut conduit with file to prevent cable damage.",
      "Cables grouping factor Cg applied based on number of circuits in same conduit/trunking.",
      "Capping (in chases) is NOT mechanical protection - capping does NOT replace 30 mA RCD requirement.",
      "Trunking >=710 mm^2 cross-section requires a fire barrier through fire-rated walls (Appendix 13)."
    ]
  },
  {
    id: "cheat-course-diversity",
    title: "Diversity and maximum demand",
    summary: "Explain why the connected load and the expected peak demand may differ.",
    items: [
      "List the loads in the example and identify which could run together. Look for any controls that prevent simultaneous use.",
      "Check whether the question is about one appliance, one circuit or the whole installation.",
      "If the exercise specifies the On-Site Guide, check the scope and assumptions in Appendix A for the premises and load type.",
      "Show the allowance for each group of loads separately. Compare the resulting demand with the supply capacity given in the question."
    ]
  },
  {
    id: "cheat-course-eic-paperwork",
    title: "EIC / MEIWC paperwork",
    summary: "Certification rules and what each form is for.",
    items: [
      "EIC issued for: new circuit, full/partial rewire, CU change, any wholly new work.",
      "MEIWC issued for: alteration/addition to ONE existing circuit (no new circuit).",
      "EIC valid only with two schedules: schedule of inspections + schedule of test results (one per DB).",
      "Three signatories: Designer, Constructor (installer), Inspector. Client does NOT sign.",
      "ONE intake = ONE EIC, with as many schedules as there are DBs.",
      "Designer recommends next inspection on EIC; Inspector decides on EICR.",
      "For an inspection interval question, identify how the premises are used and check the applicable legal requirements and current Guidance Note 3.",
      "Don't write 'Safe for continued use' on an EIC - that wording belongs on EICRs.",
      "'Limitation' belongs on EICR, not EIC. Never leave 'Departures' or 'Comments on existing installation' blank."
    ]
  },
  {
    id: "cheat-course-protective-measures",
    title: "Shock protection methods (Ch 41)",
    summary: "BS 7671 Chapter 41 shock-protection methods to identify.",
    items: [
      "ADS (411) - the standard method: earthing + bonding + OCPD/RCD that disconnects in time.",
      "Double / reinforced insulation (412) - Class II equipment, square-in-square symbol.",
      "Electrical separation (413) - isolating transformer, no earth on secondary (e.g. shaver socket).",
      "SELV (414) - extra-low voltage, no CPC continuity to secondary, max 50 V AC.",
      "PELV (414) - extra-low voltage, CPC DOES continue to secondary.",
      "Additional protection (415): only TWO recognised - 30 mA RCD and supplementary bonding.",
      "Basic protection (416): insulation of live parts (only removable by destruction) + barriers/enclosures.",
      "Obstacles / placing out of reach (417) - skilled persons only; live above 2.5 m, horizontal 1.25 m, behind barrier 0.75 m.",
      "Non-conducting locations (418) - bonding without an earth reference (data centres, labs)."
    ]
  }
];
