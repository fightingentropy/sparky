#if !SPARKY_APP_STORE
import SwiftUI
import WebKit

/// A library book to read, at an address the account service serves to the admin.
struct LibraryReaderTarget: Identifiable, Hashable {
    let id: String
    let title: String
    let url: URL

    /// The book itself, or one of its pages when `reference` is given.
    init?(material: LibraryMaterial, reference: BookReference? = nil) {
        guard let url = material.readingURL(page: reference?.page) else { return nil }
        id = url.absoluteString
        title = reference.map { ref in
            ref.section.map { "\(material.headline) · \($0)" } ?? "\(material.headline) · p. \(ref.page)"
        } ?? material.headline
        self.url = url
    }
}

/// Opens the private reference for an exam question, if the account has one.
struct QuestionBookLink: View {
    let questionID: String

    @Environment(ContentStore.self) private var contentStore
    @Environment(AuthStore.self) private var authStore
    @State private var openedBook: LibraryReaderTarget?

    /// The first of the account's library books that covers the question, and where.
    /// Only the admin account has library books, so this is nil for everyone else.
    private var bookLink: (reference: BookReference, target: LibraryReaderTarget)? {
        for material in authStore.user?.materials ?? [] {
            guard let reference = contentStore.bookReference(materialID: material.id, questionID: questionID),
                  let target = LibraryReaderTarget(material: material, reference: reference)
            else { continue }
            return (reference, target)
        }
        return nil
    }

    var body: some View {
        if let bookLink {
            Button {
                Haptics.selection()
                openedBook = bookLink.target
            } label: {
                Label("Read in the book", systemImage: "book")
                    .labelStyle(.iconOnly)
                    .font(.sparky(.caption, weight: .semibold))
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.circle)
            .controlSize(.small)
            .tint(Color.sparkyText)
            .accessibilityIdentifier("exam.question.book-link")
            .accessibilityLabel("Read about this in \(bookLink.reference.label)")
            .accessibilityHint("Opens the book at that page")
            .fullScreenCover(item: $openedBook) { target in
                LibraryReaderSheet(target: target)
            }
        }
    }
}

/// Reads a private library book inside the app. The book is fetched with the signed-in
/// account's token, so nothing but Sparky's own sign-in stands in front of it.
struct LibraryReaderSheet: View {
    let target: LibraryReaderTarget

    @Environment(AuthStore.self) private var authStore
    @Environment(\.dismiss) private var dismiss
    @State private var phase = LibraryReaderPhase.loading

    var body: some View {
        NavigationStack {
            ZStack {
                Color.sparkyBackground.ignoresSafeArea()

                if let token = try? authStore.bearerToken() {
                    LibraryWebView(url: target.url, token: token, phase: $phase)
                        .ignoresSafeArea(edges: .bottom)
                        .opacity(phase == .loaded ? 1 : 0)

                    switch phase {
                    case .loading:
                        ProgressView("Opening the book…")
                            .font(.sparky(.subheadline))
                            .tint(Color.sparkyText)
                    case .failed:
                        ContentUnavailableView(
                            "Couldn't open the book",
                            systemImage: "book.closed",
                            description: Text("Check your connection, then close this and try again.")
                        )
                    case .loaded:
                        EmptyView()
                    }
                } else {
                    ContentUnavailableView(
                        "Sign in to read",
                        systemImage: "person.crop.circle.badge.exclamationmark",
                        description: Text("This book is only available to your account.")
                    )
                }
            }
            .navigationTitle(target.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .fontWeight(.semibold)
                        .tint(Color.sparkyText)
                }
            }
        }
    }
}

enum LibraryReaderPhase: Equatable {
    case loading
    case loaded
    case failed
}

private struct LibraryWebView: UIViewRepresentable {
    let url: URL
    let token: String
    @Binding var phase: LibraryReaderPhase

    func makeCoordinator() -> Coordinator {
        Coordinator(bookURL: url, phase: $phase)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        // Private to this sheet: the book is never written to the web cache.
        configuration.websiteDataStore = .nonPersistent()
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.allowsLinkPreview = false
        webView.isOpaque = false
        webView.backgroundColor = .clear

        var request = URLRequest(url: url)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 60
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        webView.load(request)
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        private let bookURL: URL
        private let phase: Binding<LibraryReaderPhase>

        init(bookURL: URL, phase: Binding<LibraryReaderPhase>) {
            self.bookURL = bookURL
            self.phase = phase
        }

        /// The book and jumps inside it stay in the reader; any other link opens in the browser.
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let destination = navigationAction.request.url else {
                decisionHandler(.cancel)
                return
            }
            if Self.isSameDocument(destination, bookURL) {
                decisionHandler(.allow)
                return
            }
            if navigationAction.navigationType == .linkActivated,
               destination.scheme == "https" || destination.scheme == "http" {
                UIApplication.shared.open(destination)
            }
            decisionHandler(.cancel)
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationResponse: WKNavigationResponse,
            decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
        ) {
            if let response = navigationResponse.response as? HTTPURLResponse, response.statusCode != 200 {
                phase.wrappedValue = .failed
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            phase.wrappedValue = .loaded
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            fail(error)
        }

        func webView(
            _ webView: WKWebView,
            didFailProvisionalNavigation navigation: WKNavigation!,
            withError error: Error
        ) {
            fail(error)
        }

        private func fail(_ error: Error) {
            // Cancelling a response (above) reports itself here too; the phase is already set.
            if (error as NSError).code == NSURLErrorCancelled { return }
            if phase.wrappedValue != .loaded { phase.wrappedValue = .failed }
        }

        private static func isSameDocument(_ left: URL, _ right: URL) -> Bool {
            left.scheme == right.scheme && left.host == right.host && left.port == right.port && left.path == right.path
        }
    }
}
#endif
