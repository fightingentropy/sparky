import Foundation

enum NavigationPreferences {
    static let storageKey = "sparky.hidden-navigation-tabs.v1"
    static let defaultHiddenTabs: Set<AppTab> = []

    static var defaultStorageValue: String {
        storageValue(for: defaultHiddenTabs)
    }

    static func hiddenTabs(from storageValue: String) -> Set<AppTab> {
        guard
            let data = storageValue.data(using: .utf8),
            let decoded = try? JSONDecoder().decode([String].self, from: data)
        else {
            return defaultHiddenTabs
        }

        // Unknown ids (from tabs a later or earlier version had) are dropped. If what is left
        // hides every tab, keep Tools visible so Settings and the tab bar agree on what is shown.
        let hidden = Set(decoded.compactMap(AppTab.init(rawValue:)))
        return hidden.count == AppTab.allCases.count ? hidden.subtracting([.tools]) : hidden
    }

    static func storageValue(for hiddenTabs: Set<AppTab>) -> String {
        let ids = hiddenTabs.map(\.rawValue).sorted()
        guard
            let data = try? JSONEncoder().encode(ids),
            let value = String(data: data, encoding: .utf8)
        else {
            return "[]"
        }
        return value
    }

    static func storageValue(revealing tab: AppTab, in storageValue: String) -> String {
        var hidden = hiddenTabs(from: storageValue)
        hidden.remove(tab)
        return Self.storageValue(for: hidden)
    }

    static func visibleTabs(from storageValue: String) -> [AppTab] {
        let hiddenTabs = hiddenTabs(from: storageValue)
        let visible = AppTab.allCases.filter { !hiddenTabs.contains($0) }

        // Invalid external edits must never leave the app without a destination.
        return visible.isEmpty ? [.tools] : visible
    }

    static func preferredTab(from storageValue: String) -> AppTab {
        // Adding a full-screen exercise shouldn't replace a user's existing landing page.
        visibleTabs(from: storageValue).first { $0 != .practice } ?? .practice
    }
}
