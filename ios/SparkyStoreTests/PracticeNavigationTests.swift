import XCTest

@MainActor
final class PracticeNavigationTests: XCTestCase {
    private func launch(hiddenTabs: String = "[]") -> XCUIApplication {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = [
            "-AppleLanguages", "(en-GB)", "-AppleLocale", "en_GB",
            "-appAppearance", "light",
            // UserDefaults parses launch values as property lists. Quote the JSON as a string.
            "-sparky.hidden-navigation-tabs.v1", String(reflecting: hiddenTabs),
            "-selectedTool", "bendCut",
            "-bendCut.angle", "90", "-bendCut.cuts", "3", "-bendCut.width", "100"
        ]
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20))
        return app
    }

    func testPracticeResumesFromLearnAndReturnsToOrigin() {
        let app = launch()
        let tools = app.buttons["tab-tools"]
        let preview = app.descendants(matching: .any)["Bend preview"]
        let practice = app.buttons["tab-practice"]
        let learn = app.buttons["tab-learn"]
        let learnPractice = app.buttons["learn-practice"]
        require(preview)
        require(practice)
        XCTAssertTrue(tools.isSelected)
        XCTAssertTrue(practice.isHittable)
        capture("practice-navigation-tabs")

        practice.tap()
        let board = requireFullScreenBoard(in: app)
        // Reset the isolated capture app through the board's own controls.
        for label in [
            "Practice options", "Start again", "Guided practice",
            "Start the job", "Double-pole main switch"
        ] {
            tap(board.buttons[label])
        }
        let nextStep = "Confirm permission & shutdown"
        require(board.buttons[nextStep])
        tap(app.buttons["Close Practice"])
        XCTAssertTrue(board.waitForNonExistence(timeout: 10))
        require(preview)
        XCTAssertTrue(tools.isSelected)

        tap(learn)
        tap(learnPractice)
        let resumed = requireFullScreenBoard(in: app)
        require(resumed.buttons[nextStep])
        XCTAssertFalse(resumed.buttons["Start the job"].exists)
        capture("practice-navigation-resumed")

        tap(app.buttons["Close Practice"])
        XCTAssertTrue(resumed.waitForNonExistence(timeout: 10))
        require(learnPractice)
        XCTAssertTrue(learn.isSelected)
    }

    func testLearnOpensPracticeWithoutRestoringHiddenButton() {
        let app = launch(hiddenTabs: #"["practice"]"#)
        tap(app.buttons["tab-learn"])
        XCTAssertFalse(app.buttons["tab-practice"].exists)
        tap(app.buttons["learn-practice"])
        let board = requireFullScreenBoard(in: app)
        tap(app.buttons["Close Practice"])
        XCTAssertTrue(board.waitForNonExistence(timeout: 10))
        require(app.buttons["learn-practice"])
        XCTAssertFalse(app.buttons["tab-practice"].exists)
    }

    func testPracticeOnlyLaunchKeepsSettingsAccessible() {
        let app = launch(hiddenTabs: #"["tools","notes","learn","exams","more"]"#)
        require(app.webViews.firstMatch)
        XCTAssertFalse(app.buttons["Close Practice"].exists)
        tap(app.buttons["Profile menu"])
        tap(app.buttons["Settings"])
        require(app.switches["Practice"])
        tap(app.buttons["Done"])
        require(app.buttons["Profile menu"])
    }

    private func requireFullScreenBoard(in app: XCUIApplication) -> XCUIElement {
        require(app.buttons["Close Practice"])
        let board = app.webViews.firstMatch
        require(board)
        // The Board camera control appears only when WebGL is available.
        require(board.descendants(matching: .any).matching(identifier: "Board").firstMatch)
        XCTAssertFalse(board.staticTexts["3D view unavailable"].exists)
        let tabs = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "tab-"))
        XCTAssertTrue(tabs.firstMatch.waitForNonExistence(timeout: 5), "Tabs exposed under Practice")
        return board
    }

    private func require(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: 20), "Missing \(element)", file: file, line: line)
    }

    private func tap(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        require(element, file: file, line: line)
        XCTAssertTrue(element.isEnabled, "Disabled \(element)", file: file, line: line)
        element.tap()
    }

    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot(), quality: .original)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
