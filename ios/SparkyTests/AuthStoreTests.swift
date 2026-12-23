import XCTest
@testable import Sparky

final class AuthAPIClientTests: XCTestCase {
    private var session: URLSession!
    private var client: AuthAPIClient!

    override func setUp() {
        super.setUp()
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthURLProtocol.self]
        session = URLSession(configuration: configuration)
        client = AuthAPIClient(
            baseURL: URL(string: "https://sparky.test/api/")!,
            session: session
        )
    }

    override func tearDown() {
        MockAuthURLProtocol.handler = nil
        session.invalidateAndCancel()
        session = nil
        client = nil
        super.tearDown()
    }

    func testLoginUsesWebContractAndDecodesSession() async throws {
        MockAuthURLProtocol.handler = { request in
            XCTAssertEqual(request.url?.absoluteString, "https://sparky.test/api/auth/login")
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")

            let body = try XCTUnwrap(MockAuthURLProtocol.bodyData(for: request))
            let json = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: String])
            XCTAssertEqual(json["email"], "electrician@example.com")
            XCTAssertEqual(json["password"], "not-a-real-password")

            return MockAuthURLProtocol.response(
                for: request,
                status: 200,
                json: [
                    "token": "secure-token",
                    "user": [
                        "id": "user-1",
                        "email": "electrician@example.com",
                        "nickname": "Sparky",
                        "avatar": NSNull(),
                    ],
                ]
            )
        }

        let session = try await client.login(
            email: "electrician@example.com",
            password: "not-a-real-password"
        )

        XCTAssertEqual(session.token, "secure-token")
        XCTAssertEqual(session.user.id, "user-1")
        XCTAssertEqual(session.user.displayName, "Sparky")
    }

    func testMeSendsBearerToken() async throws {
        MockAuthURLProtocol.handler = { request in
            XCTAssertEqual(request.url?.path, "/api/auth/me")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer secure-token")
            return MockAuthURLProtocol.response(
                for: request,
                status: 200,
                json: [
                    "user": [
                        "id": "user-1",
                        "email": "electrician@example.com",
                        "nickname": NSNull(),
                        "avatar": NSNull(),
                    ],
                ]
            )
        }

        let user = try await client.me(token: "secure-token")

        XCTAssertEqual(user.email, "electrician@example.com")
        XCTAssertEqual(user.displayName, "electrician@example.com")
    }

#if SPARKY_APP_STORE
    func testStoreIgnoresPrivateMaterialsInAccountResponses() throws {
        let json = #"""
        {"id":"user-1","email":"electrician@example.com","nickname":"Sparky","materials":[
          {"id":"book","title":"Test","url":"/api/materials/book"}
        ]}
        """#
        let user = try JSONDecoder().decode(SparkyUser.self, from: Data(json.utf8))
        XCTAssertEqual(user.displayName, "Sparky")
        let encoded = try JSONSerialization.jsonObject(with: JSONEncoder().encode(user))
        let profile = try XCTUnwrap(encoded as? [String: Any])
        XCTAssertNil(profile["materials"])
    }
#else
    func testUserWithoutMaterialsHasAnEmptyShelf() throws {
        let user = try JSONDecoder().decode(
            SparkyUser.self,
            from: Data(#"{"id":"user-1","email":"electrician@example.com","nickname":null,"avatar":null}"#.utf8)
        )

        XCTAssertEqual(user.materials, [])
    }

    func testUserDecodesPrivateLibraryMaterials() throws {
        let json = #"""
        {"id":"user-1","email":"electrician@example.com","nickname":null,"avatar":null,"materials":[
          {"id":"sample-book","kind":"book","group":"Books","title":"Inspection & Testing","series":"Guidance Note 3",
           "publisher":null,"edition":"BS 7671:2018+A2:2022","url":"/api/materials/sample-book",
           "cover":{"background":"#f4a81d","band":"#b5533c"}},
          {"id":"elsewhere","kind":"book","group":" ","title":"Loose Notes","series":null,
           "publisher":null,"edition":null,"url":"https://library.example/m/elsewhere","cover":null}
        ]}
        """#
        let user = try JSONDecoder().decode(SparkyUser.self, from: Data(json.utf8))

        XCTAssertEqual(user.materials.map(\.id), ["sample-book", "elsewhere"])
        let book = try XCTUnwrap(user.materials.first)
        XCTAssertEqual(book.readingURL()?.absoluteString, "https://electrics.pages.dev/api/materials/sample-book")
        XCTAssertEqual(
            book.readingURL(page: "68")?.absoluteString,
            "https://electrics.pages.dev/api/materials/sample-book#page-68"
        )
        XCTAssertNil(book.readingURL(page: "68#x"))
        XCTAssertEqual(book.shelfTitle, "Books")
        XCTAssertEqual(book.headline, "Guidance Note 3")
        XCTAssertEqual(book.subheadline, "Inspection & Testing")
        XCTAssertEqual(book.spokenName, "Guidance Note 3: Inspection & Testing")

        // The token that opens a book only ever goes to the account service: a material
        // pointing anywhere else cannot be opened. A blank group falls back to Books.
        let loose = user.materials[1]
        XCTAssertNil(loose.readingURL())
        XCTAssertEqual(loose.shelfTitle, "Books")
        XCTAssertEqual(loose.headline, "Loose Notes")
        XCTAssertNil(loose.subheadline)
    }

    func testMaterialPathsCannotLeaveTheLibrary() throws {
        func material(url: String) throws -> LibraryMaterial {
            try JSONDecoder().decode(
                LibraryMaterial.self,
                from: JSONSerialization.data(withJSONObject: ["id": "x", "title": "X", "url": url])
            )
        }

        XCTAssertNil(try material(url: "/api/materials/../auth/me").readingURL())
        XCTAssertNil(try material(url: "//evil.example/api/materials/x").readingURL())
        XCTAssertNil(try material(url: "/api/auth/me").readingURL())
        XCTAssertNotNil(try material(url: "/api/materials/x").readingURL())
    }
#endif

    func testBookReferenceReadsStoredPageAndSection() {
        let full = BookReference(storedValue: "68|2.6.7", bookTitle: "Guidance Note 3")
        XCTAssertEqual(full?.page, "68")
        XCTAssertEqual(full?.section, "2.6.7")
        XCTAssertEqual(full?.label, "Guidance Note 3, section 2.6.7, page 68")

        let pageOnly = BookReference(storedValue: "11", bookTitle: "Guidance Note 3")
        XCTAssertNil(pageOnly?.section)
        XCTAssertEqual(pageOnly?.label, "Guidance Note 3, page 11")

        XCTAssertEqual(BookReference(storedValue: "172|A1", bookTitle: "B")?.section, "A1")
        XCTAssertNil(BookReference(storedValue: "", bookTitle: "B"))
        XCTAssertNil(BookReference(storedValue: "page-68", bookTitle: "B"))
        XCTAssertNil(BookReference(storedValue: "68|2.6.7|x", bookTitle: "B"))
        XCTAssertNil(BookReference(storedValue: "68|<script>", bookTitle: "B"))
    }

    func testUnreadableMaterialsNeverBlockSignIn() throws {
        let user = try JSONDecoder().decode(
            SparkyUser.self,
            from: Data(#"{"id":"user-1","email":"electrician@example.com","materials":[{"id":7}]}"#.utf8)
        )

        XCTAssertEqual(user.id, "user-1")
#if !SPARKY_APP_STORE
        XCTAssertEqual(user.materials, [])
#endif
    }

    func testProfileCanExplicitlyClearAvatarWithoutTouchingNickname() async throws {
        MockAuthURLProtocol.handler = { request in
            XCTAssertEqual(request.url?.path, "/api/profile")
            XCTAssertEqual(request.httpMethod, "PUT")
            let body = try XCTUnwrap(MockAuthURLProtocol.bodyData(for: request))
            let json = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
            XCTAssertTrue(json["avatar"] is NSNull)
            XCTAssertNil(json["nickname"])
            return MockAuthURLProtocol.response(
                for: request,
                status: 200,
                json: [
                    "user": [
                        "id": "user-1",
                        "email": "electrician@example.com",
                        "nickname": "Sparky",
                        "avatar": NSNull(),
                    ],
                ]
            )
        }

        let user = try await client.updateProfile(
            token: "secure-token",
            update: .avatar(nil)
        )

        XCTAssertNil(user.avatar)
        XCTAssertEqual(user.nickname, "Sparky")
    }

    func testServerErrorPreservesStatusAndMessage() async {
        MockAuthURLProtocol.handler = { request in
            MockAuthURLProtocol.response(
                for: request,
                status: 401,
                json: ["error": "Invalid email or password"]
            )
        }

        do {
            _ = try await client.login(email: "wrong@example.com", password: "bad-password")
            XCTFail("Expected login to fail")
        } catch {
            XCTAssertEqual(
                error as? AuthError,
                .server(statusCode: 401, message: "Invalid email or password")
            )
        }
    }

    func testMalformedSuccessPayloadThrowsTypedError() async {
        MockAuthURLProtocol.handler = { request in
            MockAuthURLProtocol.response(for: request, status: 200, json: ["unexpected": true])
        }

        do {
            _ = try await client.me(token: "secure-token")
            XCTFail("Expected decoding to fail")
        } catch {
            XCTAssertEqual(error as? AuthError, .invalidResponsePayload)
        }
    }
}

@MainActor
final class AuthStoreTests: XCTestCase {
    private var session: URLSession!
    private var tokenStore: InMemoryAuthTokenStore!
    private var store: AuthStore!

    override func setUp() {
        super.setUp()
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthURLProtocol.self]
        session = URLSession(configuration: configuration)
        tokenStore = InMemoryAuthTokenStore()
        store = AuthStore(
            service: AuthAPIClient(
                baseURL: URL(string: "https://sparky.test/api/")!,
                session: session
            ),
            tokenStore: tokenStore
        )
    }

    override func tearDown() {
        MockAuthURLProtocol.handler = nil
        session.invalidateAndCancel()
        session = nil
        tokenStore = nil
        store = nil
        super.tearDown()
    }

    func testLoginStoresOnlyTokenAndLogoutRemovesIt() async throws {
        MockAuthURLProtocol.handler = { request in
            MockAuthURLProtocol.response(
                for: request,
                status: 200,
                json: [
                    "token": "keychain-token",
                    "user": [
                        "id": "user-1",
                        "email": "electrician@example.com",
                        "nickname": "Sparky",
                        "avatar": NSNull(),
                    ],
                ]
            )
        }

        try await store.login(email: "electrician@example.com", password: "not-a-real-password")

        XCTAssertEqual(try tokenStore.loadToken(), "keychain-token")
        XCTAssertEqual(try store.bearerToken(), "keychain-token")
        XCTAssertEqual(store.user?.nickname, "Sparky")
        XCTAssertNil(store.lastError)

        store.logout()

        XCTAssertNil(try tokenStore.loadToken())
        XCTAssertNil(store.user)
    }

    func testRestoreClearsRejectedToken() async throws {
        try tokenStore.saveToken("expired-token")
        MockAuthURLProtocol.handler = { request in
            MockAuthURLProtocol.response(
                for: request,
                status: 401,
                json: ["error": "Unauthorized"]
            )
        }

        await store.restoreSession()

        XCTAssertNil(store.user)
        XCTAssertNil(try tokenStore.loadToken())
        XCTAssertEqual(store.lastError, .server(statusCode: 401, message: "Unauthorized"))
    }

    func testRestoreKeepsTokenDuringTemporaryFailure() async throws {
        try tokenStore.saveToken("recoverable-token")
        MockAuthURLProtocol.handler = { _ in
            throw URLError(.notConnectedToInternet)
        }

        await store.restoreSession()

        XCTAssertNil(store.user)
        XCTAssertEqual(try tokenStore.loadToken(), "recoverable-token")
        guard case .transport = store.lastError else {
            return XCTFail("Expected a typed transport error")
        }
    }

    func testProfileUpdateRefreshesObservableUser() async throws {
        try tokenStore.saveToken("secure-token")
        MockAuthURLProtocol.handler = { request in
            MockAuthURLProtocol.response(
                for: request,
                status: 200,
                json: [
                    "user": [
                        "id": "user-1",
                        "email": "electrician@example.com",
                        "nickname": "Updated",
                        "avatar": NSNull(),
                    ],
                ]
            )
        }

        try await store.updateProfile(.nickname("Updated"))

        XCTAssertEqual(store.user?.displayName, "Updated")
    }
}

final class AvatarDataURLTests: XCTestCase {
    func testAvatarRoundTrip() throws {
        let original = Data([0x89, 0x50, 0x4E, 0x47])
        let dataURL = try AvatarDataURL.encode(original, mimeType: "image/png")
        let decoded = try XCTUnwrap(AvatarDataURL.decode(dataURL))

        XCTAssertEqual(decoded.mimeType, "image/png")
        XCTAssertEqual(decoded.data, original)
    }

    func testUnsupportedAvatarIsRejected() {
        XCTAssertThrowsError(try AvatarDataURL.decode("data:image/svg+xml;base64,PHN2Zz4=")) { error in
            XCTAssertEqual(error as? AuthError, .invalidAvatarData)
        }
    }
}

private final class InMemoryAuthTokenStore: AuthTokenStoring {
    private var token: String?

    func loadToken() throws -> String? { token }
    func saveToken(_ token: String) throws { self.token = token }
    func deleteToken() throws { token = nil }
}

private final class MockAuthURLProtocol: URLProtocol {
    static var handler: ((URLRequest) throws -> (HTTPURLResponse, Data))?

    override class func canInit(with request: URLRequest) -> Bool { true }

    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let handler = Self.handler else {
            client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }
        do {
            let (response, data) = try handler(request)
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}

    static func response(
        for request: URLRequest,
        status: Int,
        json: Any
    ) -> (HTTPURLResponse, Data) {
        let response = HTTPURLResponse(
            url: request.url!,
            statusCode: status,
            httpVersion: nil,
            headerFields: ["Content-Type": "application/json"]
        )!
        let data = try! JSONSerialization.data(withJSONObject: json)
        return (response, data)
    }

    static func bodyData(for request: URLRequest) -> Data? {
        if let body = request.httpBody { return body }
        guard let stream = request.httpBodyStream else { return nil }

        stream.open()
        defer { stream.close() }
        var data = Data()
        let bufferSize = 1_024
        let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: bufferSize)
        defer { buffer.deallocate() }

        while stream.hasBytesAvailable {
            let read = stream.read(buffer, maxLength: bufferSize)
            guard read >= 0 else { return nil }
            if read == 0 { break }
            data.append(buffer, count: read)
        }
        return data
    }
}
