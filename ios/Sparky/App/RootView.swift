import SwiftUI

struct RootView: View {
    let contentStore: ContentStore
    let progressStore: ProgressStore
    let studyState: StudyStateStore
    let router: AppRouter

    @AppStorage(NavigationPreferences.storageKey)
    private var hiddenTabsStorage = NavigationPreferences.defaultStorageValue
    @Environment(KeyboardVisibility.self) private var keyboard

    private var visibleTabs: [AppTab] {
        NavigationPreferences.visibleTabs(from: hiddenTabsStorage)
    }

    // Only run the 3D board while it's open. Learn can also open it when
    // its tab bar button is hidden, without changing the user's preferences.
    private var mountedTabs: [AppTab] {
        let tabs = visibleTabs.filter { $0 != .practice }
        return router.selectedTab == .practice ? tabs + [.practice] : tabs
    }

    var body: some View {
        @Bindable var router = router

        // Reserve the bar's height outside the navigation stacks. A safe-area inset
        // alone can leave the last scrollable control behind a tab on iPhone.
        VStack(spacing: 0) {
            ZStack {
                ForEach(mountedTabs) { tab in
                    let isSelected = router.selectedTab == tab
                    tabContent(tab)
                        .environment(\.sparkyCurrentTab, tab)
                        .id(router.tabResetTokens[tab, default: 0])
                        // Keep navigation and scroll state alive when switching tabs.
                        .scrollDisabled(!isSelected)
                        .opacity(isSelected ? 1 : 0)
                        .allowsHitTesting(isSelected)
                        .accessibilityHidden(!isSelected)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            if showsTabBar {
                SparkyTabBar(tabs: visibleTabs, selection: $router.selectedTab) { tab in
                    Haptics.selection()
                    router.reselect(tab)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .background(SparkyBackdrop())
        .animation(.snappy(duration: 0.3), value: showsTabBar)
        .onChange(of: router.selectedTab) { _, _ in Haptics.selection() }
        .onChange(of: hiddenTabsStorage) { _, _ in selectVisibleTabIfNeeded() }
        .onAppear { selectVisibleTabIfNeeded() }
        .sheet(isPresented: $router.isPresentingSettings) {
            NavigationStack {
                SettingsView(
                    contentStore: contentStore,
                    studyState: studyState,
                    progressStore: progressStore
                )
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Done") { router.isPresentingSettings = false }
                            .fontWeight(.semibold)
                    }
                }
            }
        }
    }

    private var showsTabBar: Bool {
        router.selectedTab != .practice && !keyboard.isVisible && !router.isTabBarHidden(for: router.selectedTab)
    }

    @ViewBuilder
    private func tabContent(_ tab: AppTab) -> some View {
        switch tab {
        case .tools:
            ToolsView()
        case .notes:
            NotesView()
        case .learn:
            LearnView()
        case .practice:
            PracticeView(returnTab: router.practiceReturnTab(in: visibleTabs))
        case .exams:
            ExamsView(contentStore: contentStore, progressStore: progressStore)
        case .more:
            MoreView(
                contentStore: contentStore,
                studyState: studyState,
                progressStore: progressStore
            )
        }
    }

    private func selectVisibleTabIfNeeded() {
        guard !visibleTabs.contains(router.selectedTab) else { return }
        router.selectedTab = NavigationPreferences.preferredTab(from: hiddenTabsStorage)
    }
}
