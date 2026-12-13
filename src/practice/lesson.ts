import type { BoardState } from "./board";

export const modes = ["OFF", "Ω", "500 V", "V~", "LOOP", "RCD"] as const;
export type Mode = (typeof modes)[number];
export type Range = Exclude<Mode, "OFF"> | "Indicator";
export type Lead = "red" | "black";
export const terminals = {
  P1: "Prover 1",
  P2: "Prover 2",
  L: "L",
  N: "N",
  E: "E",
  RL: "Ring L",
  RN: "Ring N",
  RE: "Ring E",
  AL: "A · L",
  AN: "A · N",
  AE: "A · E",
  BL: "B · L",
  BN: "B · N",
  BE: "B · E",
  MET: "MET",
  bond: "Bond",
  L1: "L1",
  N1: "N1",
  E1: "E1",
  L2: "L2",
  N2: "N2",
  E2: "E2"
};
export type Terminal = keyof typeof terminals;
export type Pair = [Terminal, Terminal];
export const chapters = [
  "Job brief",
  "Safe isolation",
  "Inspection",
  "Continuity",
  "Ring final",
  "Insulation resistance",
  "Polarity",
  "Supply & protection",
  "Functional tests",
  "Handover"
];
export type Control = "main" | "lock" | "rcbo" | "a" | "b" | "trip";
type Task = {
  title: string;
  detail: string;
  after?: Partial<BoardState>;
};
export type Step = Task &
  (
    | { kind: "action"; button: string; control?: Control }
    | { kind: "choice"; options: string[]; answer: number; explain: string }
    | { kind: "read"; range: Range; pair: Pair; fault?: Fault }
    | { kind: "entry"; unit: string; value: number; explain: string }
    | { kind: "link"; pair: Pair }
    | { kind: "null" }
  );
export type Fault = "cpc" | "insulation";

function action(title: string, detail: string, button: string, after?: Partial<BoardState>, control?: Control): Step {
  return { kind: "action", title, detail, button, after, control };
}

function choice(title: string, detail: string, options: string[], answer: number, explain: string): Step {
  return { kind: "choice", title, detail, options, answer, explain };
}

function entry(title: string, detail: string, unit: string, value: number, explain: string): Step {
  return { kind: "entry", title, detail, unit, value, explain };
}

function read(title: string, range: Range, pair: Pair, detail: string, fault?: Fault): Step {
  return { kind: "read", title, range, pair, detail, fault };
}

function crossLinks(link: "ln" | "le"): Step[] {
  const label = link === "ln" ? "neutral" : "CPC";
  const other = link === "ln" ? "N" : "E";
  return ([1, 2] as const).map((leg) => ({
    kind: "link",
    title: "Link line to " + label + " · " + leg + "/2",
    detail:
      "Drag from L" + leg + " to the opposite " + label + " end or tap both terminals. The test leads stay parked.",
    pair: ["L" + leg, other + (3 - leg)] as Pair,
    after: { link, halfLink: leg === 1 }
  }));
}

const prove = (again: boolean) =>
  read(
    again ? "Re-prove the indicator" : "Prove the indicator",
    "Indicator",
    ["P1", "P2"],
    again
      ? "Check for the full response again. A failed re-check invalidates every absence-of-voltage check."
      : "Drag both probes to the proving unit or tap its two ports. Look for the full 230 V indication."
  );

function checkDead(name: string, l: Terminal, n: Terminal, e: Terminal) {
  return (
    [
      [l, n],
      [l, e],
      [n, e]
    ] as Pair[]
  ).map((pair) =>
    read(
      name + " · " + pair.map((t) => t.slice(-1)).join("–"),
      "Indicator",
      pair,
      "Check for voltage at the " +
        name.toLowerCase() +
        ". Stop if there is any indication. Keep clear of the incoming supply."
    )
  );
}

const lineSwitch = (socket: "A" | "B", on: boolean) => {
  const control = socket === "A" ? "a" : "b";
  return action(
    "Socket " + socket + " · " + (on ? "close" : "open") + " switch",
    on
      ? "Restore the switch so the line contact is connected."
      : "Operate the socket rocker. The single-pole switch should interrupt the line.",
    "Switch " + socket + (on ? " on" : " off"),
    { [control]: on },
    control
  );
};
function polarity(socket: "A" | "B") {
  const pair: Pair = ["RL", socket === "A" ? "AL" : "BL"];
  return [
    read(
      socket + " · line path",
      "Ω",
      pair,
      "Trace the ring line to the L contact of the socket adaptor with the switch on."
    ),
    lineSwitch(socket, false),
    read(
      socket + " · switched line",
      "Ω",
      pair,
      "Repeat on the same line contacts with the switch off. Expect an open circuit (OL)."
    ),
    lineSwitch(socket, true)
  ];
}

// Only an exercise-specific subset of the inspections and tests is applicable to this rig.
const groups: Step[][] = [
  [
    action(
      "Initial verification",
      "Commission a new 32 A ring on an existing 230 V TN-C-S board. Simulation only. Real work needs competence, supervision and a site-specific safe system of work.",
      "Start the job"
    ),
    choice(
      "Identify the supply",
      "The survey shows one supply, no generation, storage or backfeed. The new ring is off. Which device isolates the whole board downstream?",
      ["B32 RCBO", "Double-pole main switch", "Socket switches"],
      1,
      "Only the main switch isolates both supply conductors to the board. Its incoming side stays live."
    ),
    action(
      "Make the area safe",
      "Check the risk assessment, authority to isolate and effect on other users. Notify everyone affected, shut down loads and secure the work area.",
      "Confirm permission & shutdown"
    ),
    action(
      "Check the test kit",
      "Inspect the GS38-suitable two-pole detector, leads, guards and proving unit. Check ratings, batteries, MFT verification records and lock-off kit.",
      "Kit inspected"
    )
  ],
  [
    action(
      "Isolate at the main switch",
      "The RCBO is already off. Operate the red double-pole main switch. The incoming terminals remain live behind a barrier.",
      "Switch main off",
      { main: false },
      "main"
    ),
    action(
      "Secure the isolation",
      "Fit your personal lock to the open main switch. Check it cannot be operated and keep the only key with you.",
      "Lock off & retain key",
      { locked: true },
      "lock"
    ),
    action(
      "Fit a warning notice",
      "Attach a signed warning at the point of isolation and protect against nearby live parts. The switch position alone proves nothing.",
      "Attach danger tag",
      { tagged: true }
    ),
    prove(false),
    ...checkDead("Main output", "L", "N", "E"),
    ...checkDead("Ring panel", "RL", "RN", "RE"),
    ...checkDead("Socket A", "AL", "AN", "AE"),
    ...checkDead("Socket B", "BL", "BN", "BE"),
    prove(true)
  ],
  [
    action(
      "Inspect before testing",
      "Review the installation records. Check barriers, cable routes, enclosure, earthing, bonding, conductor identification and terminations against the design. The trainer has no parallel bonding paths.",
      "Inspection satisfactory"
    ),
    choice(
      "Check the protective device",
      "Read the device on the board. The design specifies a B32 Type A RCBO with 30 mA additional protection for this ring.",
      ["B32 · 30 mA · Type A", "B32 · 100 mA · Type S", "B16 · 30 mA · Type AC"],
      0,
      "Match the rated current, trip curve, RCD type and residual operating current to the design."
    ),
    action(
      "Check the circuit schedule",
      "Two switched outlets, no spurs. Copper line and neutral are 2.5 mm², CPC 1.5 mm². Check circuit labels, accessories, IP protection and isolation arrangements.",
      "Confirm schedule & accessories"
    )
  ],
  [
    {
      kind: "null",
      title: "Null the test leads",
      detail:
        "Select low resistance (Ω), touch the probe tips together and press NULL. Check for 0.00 Ω before measuring."
    },
    read(
      "Main protective bonding",
      "Ω",
      ["MET", "bond"],
      "Measure from the main earthing terminal to the far end of the bond. Compare with the design value of about 0.03 Ω."
    ),
    read(
      "Earth path to the ring",
      "Ω",
      ["MET", "RE"],
      "Check continuity from the MET to the ring CPC terminal before separating the ring ends."
    )
  ],
  [
    action(
      "Separate the ring ends",
      "The board remains locked off. Use the trainer’s test panel to separate both legs of L, N and CPC from their terminals.",
      "Open ring test panel",
      { split: true }
    ),
    read(
      "End to end · r₁",
      "Ω",
      ["L1", "L2"],
      "Test the two line ends. The design predicts about 0.32 Ω for this ring."
    ),
    read(
      "End to end · rₙ",
      "Ω",
      ["N1", "N2"],
      "Compare neutral with line. Both conductors have the same length and cross-section."
    ),
    read(
      "End to end · r₂",
      "Ω",
      ["E1", "E2"],
      "Test the CPC. Its smaller cross-section gives a higher resistance. An open ring requires investigation.",
      "cpc"
    ),
    ...crossLinks("ln"),
    read(
      "Socket A · L–N",
      "Ω",
      ["AL", "AN"],
      "Check the line and neutral at the first socket. Expect about (r₁ + rₙ) ÷ 4."
    ),
    read(
      "Socket B · L–N",
      "Ω",
      ["BL", "BN"],
      "Repeat at the second socket. Compare both values for unexpected differences."
    ),
    action(
      "Remove the L–N links",
      "Clear both temporary links before crossing line and CPC. Confirm the ring remains separated.",
      "Remove both links",
      { link: "none" }
    ),
    ...crossLinks("le"),
    read(
      "Socket A · L–CPC",
      "Ω",
      ["AL", "AE"],
      "Measure line to earth at A. The readings may vary slightly because line and CPC have different cross-sections."
    ),
    read(
      "Socket B · L–CPC",
      "Ω",
      ["BL", "BE"],
      "Test the other outlet. Retain the highest reading for R₁ + R₂. These checks also help verify socket polarity."
    ),
    entry(
      "Record R₁ + R₂",
      "Enter the highest socket L–CPC result in the schedule. Open the job log to review both readings.",
      "Ω",
      0.21,
      "Use the highest socket L–CPC result. The end-to-end CPC reading is r₂ alone."
    ),
    action(
      "Restore the ring",
      "Remove both links. Reunite each pair of ring conductors at its own terminal, check connections and close the panel.",
      "Remove links & restore ring",
      { split: false, link: "none" }
    )
  ],
  [
    action(
      "Prepare the insulation test",
      "Keep the ring isolated. Disconnect loads, SPDs and sensitive electronics. Both outlets are on. The trainer’s test harness separates L and N from the RCBO and keeps the CPC earthed.",
      "Separate equipment",
      { bypass: true }
    ),
    read(
      "Insulation · L–N",
      "500 V",
      ["RL", "RN"],
      "Test only the clear ring wiring at 500 V DC. Keep clear until the tester has discharged the circuit."
    ),
    read(
      "Insulation · L–E",
      "500 V",
      ["RL", "RE"],
      "Check line to earth. The minimum here is 1 MΩ. Investigate unexpectedly low results even above that limit.",
      "insulation"
    ),
    read(
      "Insulation · N–E",
      "500 V",
      ["RN", "RE"],
      "Check neutral to earth. Wait for discharge before moving either probe."
    ),
    action(
      "Reinstate equipment",
      "Check for zero residual voltage. Reconnect the circuit to the open RCBO and restore the original connections.",
      "Restore connections",
      { bypass: false }
    )
  ],
  [
    ...polarity("A"),
    ...polarity("B"),
    action(
      "Review dead tests",
      "Confirm switch and socket polarity, earth continuity and all readings. Check torque records, replace covers, remove temporary links and clear tools. Keep the main switch locked off.",
      "Confirm reinstatement"
    )
  ],
  [
    action(
      "Check the source",
      "Only simulated, shrouded ports are used. The trainer selects its enclosed supply test unit upstream of the lock. An instructor has authorised the necessary live checks and secured the area.",
      "Select supply test ports",
      { source: true }
    ),
    read(
      "Supply polarity · L–N",
      "V~",
      ["L", "N"],
      "Use the supply test ports to confirm the nominal voltage before energising the installation."
    ),
    read(
      "Supply polarity · L–E",
      "V~",
      ["L", "E"],
      "Confirm the identified line is at nominal voltage relative to earth."
    ),
    read(
      "Supply polarity · N–E",
      "V~",
      ["N", "E"],
      "Check neutral to earth. Interpret all three readings together with the verified earthing arrangement."
    ),
    read(
      "External loop · Zₑ",
      "LOOP",
      ["L", "E"],
      "The trainer reproduces a source test excluding parallel paths. The simulated supply earth is verified. Leave real earthing connections alone."
    ),
    read(
      "Prospective short circuit",
      "LOOP",
      ["L", "N"],
      "Read the L–N loop impedance. The tester derives prospective short-circuit current from voltage divided by impedance."
    ),
    entry(
      "Record prospective fault current",
      "Compare PEFC and PSCC in the job log. Enter the higher of the two in kA. The protective device has a breaking capacity of 6 kA.",
      "kA",
      1.21,
      "Record the higher prospective current at the origin and check it against the equipment rating."
    ),
    entry(
      "Calculate Zₛ",
      "Use Zₑ and R₁ + R₂ from your job log. Compare the sum with the design’s temperature-adjusted limit of 1.09 Ω for the B32 element.",
      "Ω",
      0.44,
      "Add Zₑ and R₁ + R₂ to check automatic disconnection. No extra live loop test is needed at the sockets here."
    ),
    action(
      "Prepare to energise",
      "Close the supply test ports. Verify earth connections, barriers, removal of equipment and that everyone is clear. Confirm permission and warn users before restoring supply.",
      "Close ports & confirm clear",
      { source: false }
    ),
    action(
      "Remove your lock",
      "The circuit RCBO remains open. Use your retained key to remove your lock and warning notice.",
      "Remove lock & notice",
      { locked: false, tagged: false },
      "lock"
    ),
    action(
      "Restore the board",
      "Operate the double-pole main switch. The new circuit remains off at its RCBO.",
      "Switch main on",
      { main: true },
      "main"
    ),
    action(
      "Energise the ring",
      "With the area controlled and the checks complete, close the B32 RCBO.",
      "Switch RCBO on",
      { rcbo: true },
      "rcbo"
    )
  ],
  [
    read(
      "RCBO operating time",
      "RCD",
      ["RL", "RE"],
      "Use the protected ring output ports. This two-lead tester applies a 30 mA AC test at 1 × IΔn. Expect the non-delay RCBO to trip."
    ),
    choice(
      "Assess the trip",
      "The RCBO opened in 24 ms at rated residual current. The general non-delay device limit for this test is 300 ms.",
      ["Fail", "Pass"],
      1,
      "Compare the recorded time with 300 ms at 1 × IΔn for this non-delay device."
    ),
    action(
      "Reset after the timed test",
      "Restore the RCBO for the independent mechanical test.",
      "Reset RCBO",
      { rcbo: true },
      "rcbo"
    ),
    action(
      "Operate the test button",
      "Press T on the RCBO. Check that the mechanism opens the circuit. This check complements the instrument test.",
      "Press T",
      { rcbo: false },
      "trip"
    ),
    action(
      "Restore normal service",
      "Reset the RCBO. Check operation of switches and accessories and confirm the installation is left in its intended state.",
      "Reset RCBO",
      { rcbo: true },
      "rcbo"
    )
  ],
  [
    entry(
      "Review voltage drop",
      "Design calculations give 4.6 V at design load against the project limit of 11.5 V. What percentage of 230 V is lost?",
      "%",
      2,
      "Divide the drop by nominal voltage and multiply by 100. The design meets this project limit."
    ),
    choice(
      "Complete the paperwork",
      "A new circuit has been installed. Which document goes to the client together with inspection and test schedules?",
      [
        "Minor Electrical Installation Works Certificate",
        "Electrical Installation Certificate",
        "Electrical Installation Condition Report"
      ],
      1,
      "A new circuit needs an EIC with the relevant schedules. An EICR concerns the condition of an existing installation."
    ),
    action(
      "Hand over to the client",
      "Review the log. In the exercise, give the client the completed EIC and schedules, explain the controls, RCD test instructions and next inspection recommendation, and confirm service has been restored.",
      "Finish handover"
    )
  ]
];

export const steps = groups.flatMap((group, chapter) => group.map((step) => ({ ...step, chapter })));
export const mftStart = steps.findIndex((step) => step.kind === "null");

const initialBoard: BoardState = {
  main: true,
  locked: false,
  tagged: false,
  rcbo: false,
  split: false,
  link: "none",
  a: true,
  b: true,
  bypass: false,
  source: false
};

// Reconstruct the fixture from completed tasks. Persisted data never controls individual interlocks.
export function boardAt(index: number): BoardState {
  const state = { ...initialBoard };
  for (const step of steps.slice(0, index)) {
    Object.assign(state, step.after);
    if (step.kind === "read" && step.range === "RCD") state.rcbo = false;
  }
  return state;
}
