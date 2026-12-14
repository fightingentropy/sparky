import SwiftUI
import WebKit

struct PracticeView: View {
    let returnTab: AppTab?
    @Environment(AppRouter.self) private var router
    @State private var failed = false

    var body: some View {
        VStack(spacing: 0) {
            SparkyPageHeader("Practice") {
                if let returnTab {
                    SparkyHeaderButton(systemImage: "xmark") { router.selectedTab = returnTab }
                        .accessibilityLabel("Close Practice")
                        .accessibilityHint("Returns to \(returnTab.title)")
                } else {
                    // Settings must remain reachable when Practice is the only tab.
                    SparkyAccountToolbarItem()
                }
            }
            .padding(.horizontal, SparkyLayout.pageInset)

            if !failed, let page = Bundle.main.url(forResource: "practice", withExtension: "html") {
                PracticeBoard(page: page, failed: $failed)
            } else {
                ContentUnavailableView {
                    Label("Couldn't open the board", systemImage: "cube")
                } actions: {
                    if failed {
                        Button("Try again") { failed = false }
                            .buttonStyle(SparkySecondaryButtonStyle())
                    }
                }
            }
        }
        .foregroundStyle(Color.sparkyText)
        .background(SparkyBackdrop())
    }
}

/// The entire exercise, including Three.js, is bundled in this single local file.
private struct PracticeBoard: UIViewRepresentable {
    let page: URL
    @Binding var failed: Bool
    @Environment(\.colorScheme) private var colorScheme

    func makeCoordinator() -> Coordinator {
        Coordinator(page: page, failed: $failed)
    }

    func makeUIView(context: Context) -> WKWebView {
        let webView = WKWebView()
        webView.navigationDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = .sparkyBackground
        webView.underPageBackgroundColor = .sparkyBackground
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.allowsLinkPreview = false
        updateUIView(webView, context: context)
        webView.loadFileURL(page, allowingReadAccessTo: page)
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        // WebKit updates prefers-color-scheme in place, preserving the current exercise.
        webView.overrideUserInterfaceStyle = colorScheme == .dark ? .dark : .light
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        private let page: URL
        @Binding private var failed: Bool

        init(page: URL, failed: Binding<Bool>) {
            self.page = page
            _failed = failed
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            decisionHandler(navigationAction.request.url == page ? .allow : .cancel)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            failed = true
        }

        func webView(
            _ webView: WKWebView,
            didFailProvisionalNavigation navigation: WKNavigation!,
            withError error: Error
        ) {
            failed = true
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            failed = true
        }
    }
}
