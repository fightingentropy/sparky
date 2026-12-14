import XCTest

/// Opt in with TEST_RUNNER_SPARKY_WALKTHROUGH=1 when running the SparkyStore scheme.
/// This uses the isolated capture app and replaces its saved practice session.
@MainActor
final class PracticeWalkthroughTests: XCTestCase {
    func testGuidedRingFinal() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["SPARKY_WALKTHROUGH"] == "1",
                          "Set TEST_RUNNER_SPARKY_WALKTHROUGH=1 to run the full 76 checks.")
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = [
            "-AppleLanguages", "(en-GB)", "-AppleLocale", "en_GB",
            "-sparky.hidden-navigation-tabs.v1", String(reflecting: "[]")
        ]
        app.launch()
        let practice = app.buttons["tab-practice"]
        XCTAssertTrue(practice.waitForExistence(timeout: 20))
        practice.tap()
        let board = app.webViews.firstMatch
        XCTAssertTrue(board.waitForExistence(timeout: 20))
        let controls = board.descendants(matching: .any)
        XCTAssertTrue(controls.matching(identifier: "Board").firstMatch.waitForExistence(timeout: 20),
                      "The 3D camera controls require WebGL")

        // WebKit can expose controls with aria-pressed as toggles.
        func tap(_ labels: String..., file: StaticString = #filePath, line: UInt = #line) {
            for label in labels {
                let control = controls.matching(identifier: label).firstMatch
                guard control.exists || control.waitForExistence(timeout: 8) else {
                    XCTFail("Missing \(label) in \(board.debugDescription)", file: file, line: line)
                    return
                }
                control.tap()
            }
        }
        func enter(_ number: String, step: Int, previousResult: String? = nil) {
            let field = board.textFields.firstMatch
            XCTAssertTrue(field.waitForExistence(timeout: 8))
            // The entry form has its own Job log button, separate from the header.
            let log = board.buttons.matching(identifier: "Job log").element(boundBy: 1)
            if let previousResult {
                log.tap()
                let result = board.buttons.matching(
                    NSPredicate(format: "label CONTAINS %@", previousResult)
                ).firstMatch
                XCTAssertTrue(result.waitForExistence(timeout: 8), board.debugDescription)
                capture("guided-step-\(step)-log")
                XCTAssertTrue(result.isHittable, "The latest measurement should be visible on opening the log")
                tap("Close")
            }
            field.tap()
            field.typeText(number)
            let record = board.buttons["Record"]
            let keyboard = app.keyboards.firstMatch
            let bottom = keyboard.exists ? min(keyboard.frame.minY, board.frame.maxY) : board.frame.maxY
            capture("guided-step-\(step)-entry")
            for item in [field, log, record] {
                let frame = item.frame
                print("Step \(step) \(item.label) \(frame), visible bottom \(bottom), keyboard \(keyboard.exists)")
                XCTAssertTrue(item.isHittable)
                XCTAssertTrue(board.frame.contains(frame), "Entry control clipped by the board")
                XCTAssertLessThanOrEqual(frame.maxY, bottom, "Entry control obscured by the keyboard")
            }
            tap("Record")
        }
        // Consecutive checks keep one probe connected and preselect the other one.
        func points(_ first: String, _ second: String? = nil) {
            tap("Points", first)
            if let second { tap(second) }
            tap("Done")
        }
        func measure(_ first: String, _ second: String? = nil) {
            points(first, second)
            tap("TEST", "Record")
        }
        func capture(_ name: String) {
            let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .original)
            attachment.name = name
            attachment.lifetime = .keepAlways
            add(attachment)
        }

        tap("Practice options", "Start again", "Guided practice")
        tap("Start the job", "Double-pole main switch", "Confirm permission & shutdown", "Kit inspected")
        tap("Switch main off", "Lock off & retain key", "Attach danger tag")
        XCTAssertFalse(board.buttons["Confirm reading"].isEnabled)
        points("Prover 1", "Prover 2")
        tap("Confirm indication")
        for prefix in ["", "Ring ", "A · ", "B · "] {
            points(prefix + "L", prefix + "N")
            tap("Confirm no indication")
            points(prefix + "E")
            tap("Confirm no indication")
            points(prefix + "N")
            tap("Confirm no indication")
        }
        points("Prover 1", "Prover 2")
        tap("Confirm indication")
        tap("Inspection satisfactory", "B32 · 30 mA · Type A", "Confirm schedule & accessories")
        tap("Ω", "Join tips", "NULL")
        measure("MET", "Bond")
        measure("Ring E")

        tap("Open ring test panel")
        for conductor in ["L", "N", "E"] {
            measure(conductor + "1", conductor + "2")
        }
        for link in ["N", "E"] {
            tap("L1", link + "2", "L2", link + "1")
            measure("A · L", "A · " + link)
            measure("B · L", "B · " + link)
            if link == "N" { tap("Remove both links") }
        }
        enter("0.21", step: 41, previousResult: "40. Socket B")
        tap("Remove links & restore ring", "Separate equipment", "500 V")
        measure("Ring L", "Ring N")
        measure("Ring E")
        measure("Ring N")
        tap("Restore connections", "Ω")
        for socket in ["A", "B"] {
            measure("Ring L", socket + " · L")
            tap("Switch " + socket + " off")
            measure("Ring L", socket + " · L")
            tap("Switch " + socket + " on")
        }
        tap("Confirm reinstatement", "Select supply test ports", "V~")
        points("L", "N")
        tap("Record")
        points("E")
        tap("Record")
        points("N")
        tap("Record", "Park", "LOOP")
        measure("L", "E")
        measure("N")
        enter("1.21", step: 63, previousResult: "62. Prospective short circuit")
        enter("0.44", step: 64)
        tap("Close ports & confirm clear", "Remove lock & notice", "Switch main on", "Switch RCBO on")
        tap("RCD")
        points("Ring L", "Ring E")
        tap("TEST")
        XCTAssertTrue(board.staticTexts["RCBO tripped"].waitForExistence(timeout: 8))
        XCTAssertFalse(board.buttons["Points"].isEnabled)
        XCTAssertFalse(board.buttons["Park"].isEnabled)
        capture("guided-rcbo-tripped")
        tap("Record")
        tap("Pass", "Reset RCBO", "Press T", "Reset RCBO")
        enter("2", step: 74)
        tap("Electrical Installation Certificate", "Finish handover")

        let complete = board.staticTexts.matching(
            NSPredicate(format: "label CONTAINS %@", "All 76 checks completed with 0 corrections")
        ).firstMatch
        XCTAssertTrue(complete.waitForExistence(timeout: 10), board.debugDescription)
        capture("guided-handover")
        tap("Review your job log")
        XCTAssertTrue(board.buttons["Close"].waitForExistence(timeout: 8))
        let handover = board.buttons.matching(
            NSPredicate(format: "label BEGINSWITH %@", "Handover 3 / 3")
        ).firstMatch
        XCTAssertTrue(handover.waitForExistence(timeout: 8), board.debugDescription)
        capture("guided-job-log-chapters")
        if !handover.isHittable { board.swipeUp() }
        XCTAssertTrue(handover.isHittable)
        handover.tap()
        let lastEntry = board.buttons.matching(
            NSPredicate(format: "label CONTAINS %@", "76. Hand over to the client")
        ).firstMatch
        XCTAssertTrue(lastEntry.waitForExistence(timeout: 8), board.debugDescription)
        if !lastEntry.isHittable { board.swipeUp() }
        XCTAssertTrue(lastEntry.isHittable)
        capture("guided-job-log")
    }
}
