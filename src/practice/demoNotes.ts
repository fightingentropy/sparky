import type { DemoTarget } from "./demo";
import type { Step } from "./lesson";

type GuidedStep = Extract<Step, { kind: "choice" | "entry" | "action" }>;
type Note = { target: DemoTarget; title: string; why: string };

function note(target: DemoTarget, title: string, why: string): Note {
  return { target, title, why };
}

// Each pair frames one operation, first pointing out a detail on the rig,
// then explaining the result as the demonstration performs the operation.
const notes: Record<string, [Note, Note]> = {
  "Initial verification": [
    note("schedule", "Find DB 01", "This simulated 230 V TN-C-S board has a new 32 A ring final circuit."),
    note("ring", "Follow the ring to A and B", "We’ll check this circuit from safe isolation through to the client’s handover.")
  ],
  "Identify the supply": [
    note("rcbo", "Find the B32 marked RING", "It’s already off, but it controls just the ring. The survey confirms one supply and no backfeed."),
    note("main", "Choose the double-pole switch", "The red main switch disconnects line and neutral downstream. Its incoming side stays live.")
  ],
  "Make the area safe": [
    note("board", "Check permission to isolate", "Review the risk assessment and find out who will lose power when this board goes off."),
    note("ring", "Confirm the shutdown", "Warn everyone affected, shut down the loads and secure the work area before switching off.")
  ],
  "Check the test kit": [
    note("kit", "Inspect the two-pole detector", "Check the GS38-suitable detector, leads and guards for damage. Check their ratings and batteries."),
    note("P1", "Check the proving unit", "Inspect both ports. Check the tester verification records and your personal lock-off kit too.")
  ],
  "Isolate at the main switch": [
    note("rcbo", "Check the ring is off", "The B32 lever is down. Leave it there while we isolate the board."),
    note("main", "Switch the red main lever off", "This opens both poles. The incoming terminals behind the barrier stay live.")
  ],
  "Secure the isolation": [
    note("main", "Find the open main switch", "Someone could still move that red lever. Fit your personal lock here."),
    note("lock", "Check the lock and keep the key", "Check the lever can’t move. Keep the only key with you so you control when the lock comes off.")
  ],
  "Fit a warning notice": [
    note("lock", "Attach your signed danger tag", "Put the warning beside the lock so anyone approaching the main switch can see it."),
    note("main", "Keep clear of the incoming side", "The lock and notice guard against switching on. We still need to prove the circuit dead.")
  ],
  "Inspect before testing": [
    note("board", "Compare the board with the design", "Check the enclosure, barriers, cable routes, conductor identification and terminations."),
    note("MET", "Trace the earth and bond", "Follow the green and yellow conductor from the MET to the water pipe. This rig has no parallel path.")
  ],
  "Check the protective device": [
    note("rcbo", "Read the B32 marking", "The B tells us the trip curve. The 32 A rating matches the ring design."),
    note("rcbo", "Match 30 mA and Type A", "Look below the lever. Both the residual operating current and the RCD type match the design.")
  ],
  "Check the circuit schedule": [
    note("ring", "Read the ring panel label", "The schedule calls for 2.5 mm² copper line and neutral, with a 1.5 mm² protective conductor."),
    note("board", "Count the two switched sockets", "A and B are on the ring with no spurs. Check labels, accessories, IP protection and isolation.")
  ],
  "Separate the ring ends": [
    note("lock", "Check the main is still locked", "The ring must stay isolated while we separate its two legs on the trainer."),
    note("ring", "Open the ring test panel", "The two rows give us separate ends of line, neutral and CPC for the end-to-end tests.")
  ],
  "Remove the L–N links": [
    note("ring", "Find both line–neutral links", "The orange and yellow links joined opposite legs for the socket checks."),
    note("ring", "Remove both links", "Keep the six ring ends separate so the old links can’t affect the next line–CPC readings.")
  ],
  "Record R₁ + R₂": [
    note("schedule", "Compare the L–CPC readings", "The job log shows 0.20 Ω at socket A and 0.21 Ω at B. We need the higher value."),
    note("schedule", "Enter 0.21 Ω for R₁ + R₂", "Socket B gives the highest result. The 0.52 Ω end-to-end reading was for the CPC alone.")
  ],
  "Restore the ring": [
    note("ring", "Remove both line–CPC links", "These links were temporary. Check that both are clear before rejoining the ring."),
    note("ring", "Reunite the matching ends", "Return both lines to L, both neutrals to N and both CPCs to E. Check connections and close the panel.")
  ],
  "Prepare the insulation test": [
    note("board", "Keep the ring isolated", "Disconnect loads, surge protection and sensitive electronics. Leave both socket switches on."),
    note("ring", "Look for RCBO DISCONNECTED", "The trainer separates line and neutral from the RCBO but keeps the CPC earthed for the 500 V test.")
  ],
  "Reinstate equipment": [
    note("display", "Check for zero residual voltage", "Wait for the tester to discharge the ring before restoring any connections."),
    note("ring", "Look for RCBO OUTPUT", "The rig restores the original connections to the open RCBO. The main switch stays locked off.")
  ],
  "Review dead tests": [
    note("schedule", "Review the dead test results", "Check earth continuity, insulation and polarity at both sockets. Check the torque records too."),
    note("lock", "Leave your lock in place", "Remove temporary links, clear tools and replace covers. The next checks use a separate supply unit.")
  ],
  "Check the source": [
    note("lock", "Keep the main switch locked off", "The instructor has secured the area and authorised checks on the rig’s enclosed supply unit."),
    note("panel", "Look for SUPPLY LIVE", "The shrouded ports now connect upstream of the lock. Only these simulated ports are used.")
  ],
  "Record prospective fault current": [
    note("schedule", "Compare PEFC and PSCC", "The earth fault current is 1.00 kA. The line–neutral short-circuit current is higher at 1.21 kA."),
    note("rcbo", "Record 1.21 kA", "Use the higher current at the origin. It’s below the 6 kA breaking capacity marked on the RCBO.")
  ],
  "Calculate Zₛ": [
    note("schedule", "Add Zₑ to R₁ + R₂", "Add the source reading of 0.23 Ω to the highest socket result of 0.21 Ω."),
    note("schedule", "Enter 0.44 Ω for Zₛ", "That’s below the adjusted B32 limit of 1.09 Ω. This rig needs no extra live socket loop test.")
  ],
  "Prepare to energise": [
    note("panel", "Close the supply test ports", "Finish the source checks. Verify the earth connections and barriers and clear the test equipment."),
    note("board", "Confirm everyone is clear", "Check permission to restore power and warn everyone affected before removing the lock.")
  ],
  "Remove your lock": [
    note("rcbo", "Leave the B32 switched off", "Keeping the RCBO open lets us restore the board and the ring separately."),
    note("lock", "Remove your lock and notice", "Use the key you kept. The red main switch stays off until the next step.")
  ],
  "Restore the board": [
    note("main", "Switch the red main lever on", "The double-pole switch reconnects the board to the supply."),
    note("rcbo", "Check the ring is still off", "The B32 lever is down, so the new ring stays disconnected while the board is live.")
  ],
  "Energise the ring": [
    note("rcbo", "Switch the B32 ring lever on", "The checks are complete and the area is clear. We can now energise this circuit."),
    note("ring", "Find the protected ring output", "The ring output is now live. We’ll use these ports for the timed trip test.")
  ],
  "Assess the trip": [
    note("schedule", "Check the recorded time", "The RCBO opened in 24 ms at 30 mA, its rated residual current."),
    note("rcbo", "Choose Pass", "For this non-delay RCBO, 24 ms is within the 300 ms limit at 1 × IΔn.")
  ],
  "Reset after the timed test": [
    note("rcbo", "Find the tripped B32 lever", "The tester opened the RCBO. The ring needs power again for the separate button check."),
    note("rcbo", "Reset the RCBO", "The lever returns to ON. We can now check the RCBO’s own test mechanism.")
  ],
  "Operate the test button": [
    note("trip", "Press the yellow T button", "This checks the RCBO’s built-in test mechanism separately from the timed instrument test."),
    note("rcbo", "Watch the B32 lever drop", "The RCBO opens the ring again. The button check confirms operation but gives no trip time.")
  ],
  "Restore normal service": [
    note("rcbo", "Reset the RCBO after the check", "Return the B32 lever to ON so the sockets have power again."),
    note("board", "Check both sockets and switches", "Confirm the accessories work and the board is back in its intended service condition.")
  ],
  "Review voltage drop": [
    note("schedule", "Use the design voltage drop", "Divide the 4.6 V drop at design load by the nominal 230 V, then multiply by 100."),
    note("schedule", "Enter 2%", "The design loses 2% of the supply voltage. The 4.6 V drop is below this project’s 11.5 V limit.")
  ],
  "Complete the paperwork": [
    note("ring", "Identify the work as a new ring", "We’ve added a circuit to DB 01. A condition report would describe an existing installation."),
    note("schedule", "Choose the EIC", "Give the client an Electrical Installation Certificate with the inspection and test schedules.")
  ],
  "Hand over to the client": [
    note("schedule", "Review the completed log", "In this exercise, hand over the EIC and both schedules. Explain the next inspection recommendation."),
    note("trip", "Show the client the controls", "Explain the RCD test instructions and confirm that service has been restored to the ring.")
  ]
};

export function notesFor(step: GuidedStep): Note[] {
  if (step.kind === "action" && (step.control === "a" || step.control === "b")) {
    const socket = step.control === "a" ? "A" : "B";
    const contact = step.control === "a" ? "AL" : "BL";
    return step.after?.[step.control]
      ? [
          note(contact, "Check the open line path", "The OL reading confirms that the switch interrupted the line to socket " + socket + "."),
          note(step.control, "Switch socket " + socket + " back on", "The rocker reconnects the line contact. The main switch remains locked off.")
        ]
      : [
          note(step.control, "Switch socket " + socket + " off", "Use the rocker above the adaptor. This single-pole switch should break the line path."),
          note(contact, "Find the same L contact", "Repeat the line check here. An open circuit should now give OL on the tester.")
        ];
  }
  return notes[step.title];
}
