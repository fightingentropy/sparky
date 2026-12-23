import XCTest

/// Run the SparkyStore scheme separately on each supported display size.
/// The numbered attachments are full-resolution, uncropped App Store candidates.
@MainActor
final class StoreScreenshots: XCTestCase {
    private func launch(
        _ tab: String, appearance: String = "light", arguments: [String] = []
    ) -> XCUIApplication {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = [
            "-AppleLanguages", "(en-GB)", "-AppleLocale", "en_GB",
            "-appAppearance", appearance, "-sparkyPreviewTab", tab
        ] + arguments
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20))
        return app
    }

    private func require(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(
            element.waitForExistence(timeout: 20), "Missing \(element)", file: file, line: line
        )
    }

    private func tap(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        require(element, file: file, line: line)
        XCTAssertTrue(element.isEnabled, "Disabled \(element)", file: file, line: line)
        element.tap()
    }

    private func capture(_ name: String, in app: XCUIApplication) {
        XCTAssertTrue(app.state == .runningForeground && app.frame.height > app.frame.width)
        XCTAssertFalse(app.alerts.firstMatch.exists || app.keyboards.firstMatch.exists)
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .original)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func scroll(_ app: XCUIApplication, by points: CGFloat) {
        // Drag on the gutter so the interactive diagrams keep their current angle.
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.025, dy: 0.56))
        let end = start.withOffset(CGVector(dx: 0, dy: -points))
        start.press(forDuration: 0.1, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.35)
    }

    func test01Practice() {
        let app = launch("learn", appearance: "dark")
        tap(app.buttons["learn-practice"])
        let board = app.webViews.firstMatch
        require(board)
        // The camera controls only exist when WebGL started successfully.
        require(board.descendants(matching: .any).matching(identifier: "Board").firstMatch)

        // Practice persists between launches, even offline. Start a fresh guided
        // session through its own controls in the isolated screenshot app.
        for label in [
            "Practice options", "Start again", "Guided practice",
            "Start the job", "Double-pole main switch", "Confirm permission & shutdown",
            "Kit inspected", "Switch main off", "Lock off & retain key", "Attach danger tag",
            "Points", "Prover 1", "Prover 2", "Done"
        ] {
            tap(board.buttons[label])
        }
        require(board.buttons["Confirm indication"])
        XCTAssertFalse(board.staticTexts["3D view unavailable"].exists)
        capture("01-practice", in: app)

        // Pause and step to the completed reading. This also works when
        // Reduce Motion has already paused playback on the first action.
        tap(board.buttons["Park"])
        tap(board.buttons["Show me"])
        require(board.buttons["My turn"])
        if board.buttons["Pause"].exists { tap(board.buttons["Pause"]) }
        let next = board.buttons["Next action"]
        require(next)
        for _ in 0..<3 where next.isEnabled { tap(next) }
        require(board.staticTexts.matching(
            NSPredicate(format: "label CONTAINS %@", "Confirm the 230 V indication")
        ).firstMatch)
        capture("08-show-me", in: app)
    }

    func test02WorkedAnswer() {
        let app = launch("exams", arguments: [
            "-sparkyPreviewExam", "pat-testing", "-sparkyPreviewTest", "quiz-29741",
            "-sparkyPreviewReset"
        ])
        tap(app.buttons["Option C, Must be earthed"])
        tap(app.buttons["exam.question.answer-toggle"])
        require(app.staticTexts["exam.option.C.explanation"])
        if app.frame.width >= 700 {
            tap(app.buttons["exam.option.B.explanation-toggle"])
            require(app.staticTexts["exam.option.B.explanation"])
        }
        capture("02-worked-answer", in: app)
    }

    func test03LearnRoadmap() {
        let app = launch("learn", arguments: [
            "-sparky.learn-roadmap-progress.v1",
            #"{ "route-apprenticeship" = done; "site-safety" = learning; }"#
        ])
        require(app.buttons["learn-practice"])
        capture("09-learn", in: app)
        let firstStage = app.buttons.matching(
            NSPredicate(format: "label BEGINSWITH %@", "Stage 1, Getting started,")
        ).firstMatch
        tap(firstStage)
        let topic = app.buttons.matching(
            NSPredicate(format: "label BEGINSWITH %@", "Site safety, Core topic")
        ).firstMatch
        require(topic)
        XCTAssertTrue(topic.isHittable, "The roadmap should have scrolled to the first stage")
        // Include the map heading above the stage, clear of the status bar.
        scroll(app, by: -52)
        capture("03-roadmap", in: app)
    }

    func test04BendCut() {
        let app = launch("tools", appearance: "dark", arguments: [
            "-selectedTool", "bendCut", "-bendCut.angle", "90",
            "-bendCut.cuts", "3", "-bendCut.width", "100"
        ])
        require(app.descendants(matching: .any)["Bend preview"])
        if app.frame.width < 700 { scroll(app, by: 223) }
        capture("04-bend-cut", in: app)
    }

    func test05Notes() {
        let app = launch("notes")
        for title in ["Core formulas", "Key definitions"] {
            let saved = app.buttons["Remove \(title) from saved notes"]
            if !saved.exists { tap(app.buttons["Save \(title)"]) }
            require(saved)
        }
        capture("05-notes", in: app)
        tap(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Core formulas")).firstMatch)
        require(app.navigationBars["Core formulas"])
        capture("10-formulas", in: app)
    }

    func test06ExamLibrary() {
        let app = launch("exams", appearance: "dark")
        require(app.staticTexts["Practice tests with worked answers"])
        require(app.buttons.matching(
            NSPredicate(format: "label CONTAINS %@", "Wiring Regulations")
        ).firstMatch)
        capture("06-exams", in: app)
    }

    func test07AngleDrop() {
        let app = launch("tools", arguments: [
            "-selectedTool", "angleDrop", "-angle.drop", "350",
            "-angle.unit", "mm", "-angle.degrees", "45"
        ])
        require(app.descendants(matching: .any)["Angle drop preview"])
        if app.frame.width < 700 { scroll(app, by: 230) }
        capture("07-angle-drop", in: app)
    }

    func testCalculatorHelpStaysAboveTabBar() {
        let app = launch("tools", arguments: ["-selectedTool", "angleDrop"])
        require(app.descendants(matching: .any)["Angle drop preview"])
        if app.frame.width < 700 {
            scroll(app, by: 360)
            scroll(app, by: 260)
        }
        let help = app.buttons["How it works"]
        require(help)
        let learn = app.buttons["tab-learn"]
        require(learn)
        let proof = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .original)
        proof.name = "help-position"
        proof.lifetime = .keepAlways
        add(proof)
        XCTAssertLessThan(help.frame.maxY, learn.frame.minY)
        tap(help)
        require(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "Angled piece =")).firstMatch)
    }
}
