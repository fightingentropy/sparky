import CryptoKit
import XCTest

final class PracticeResourceTests: XCTestCase {
    func testOfflineBoardIncludesItsAuthorisedScript() throws {
        let page = try XCTUnwrap(Bundle.main.url(forResource: "practice", withExtension: "html"))
        let html = try String(contentsOf: page, encoding: .utf8)
        XCTAssertTrue(html.contains("default-src 'none'"))
        XCTAssertFalse(html.contains("<script src="))

        // WebKit normalises newlines before checking the script hash.
        let start = try XCTUnwrap(html.range(of: "<script>")).upperBound
        let end = try XCTUnwrap(html[start...].range(of: "</script>")).lowerBound
        let script = html[start..<end].replacingOccurrences(of: "\r\n", with: "\n")
        XCTAssertFalse(script.isEmpty)
        let digest = Data(SHA256.hash(data: Data(script.utf8))).base64EncodedString()
        XCTAssertTrue(html.contains("script-src 'sha256-\(digest)'"))
    }
}
