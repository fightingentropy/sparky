#if !SPARKY_APP_STORE
import SwiftUI

/// Learn > Materials: the admin's private study materials, grouped by kind ("Books").
/// Draws nothing when there are none, which is the case for every other account.
/// A book opens in the in-app reader, fetched with the signed-in account's token.
struct LearnMaterialsSection: View {
    let materials: [LibraryMaterial]

    @State private var opened: LibraryReaderTarget?
    /// Starts folded to its header row; remembered on this device.
    @AppStorage("learnMaterialsOpen") private var isOpen = false

    private struct Shelf: Identifiable {
        let title: String
        var items: [LibraryMaterial]
        var id: String { title }
    }

    /// Materials that can be opened, under their shelf heading, in the order the API sent them.
    private var shelves: [Shelf] {
        var shelves: [Shelf] = []
        for material in materials where material.readingURL() != nil {
            if let index = shelves.firstIndex(where: { $0.title == material.shelfTitle }) {
                shelves[index].items.append(material)
            } else {
                shelves.append(Shelf(title: material.shelfTitle, items: [material]))
            }
        }
        return shelves
    }

    /// e.g. "1 book", "3 books", or "4 items" when the shelf holds more than books.
    private func summary(_ shelves: [Shelf]) -> String {
        let count = shelves.reduce(0) { $0 + $1.items.count }
        let noun = shelves.allSatisfy { $0.title == "Books" } ? "book" : "item"
        return "\(count) \(noun)\(count == 1 ? "" : "s")"
    }

    var body: some View {
        let shelves = shelves
        if !shelves.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Button {
                    Haptics.selection()
                    withAnimation(.snappy(duration: 0.3)) { isOpen.toggle() }
                } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text("Materials")
                            .sparkyFont(size: 18, weight: .semibold, relativeTo: .title3)
                            .tracking(-0.3)
                            .foregroundStyle(Color.sparkyText)
                        Text("\(summary(shelves)) · private to you")
                            .font(.sparky(.footnote))
                            .foregroundStyle(Color.sparkyMuted)
                            .lineLimit(1)
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.down")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(Color.sparkyMuted)
                            .rotationEffect(.degrees(isOpen ? 180 : 0))
                    }
                    .frame(maxWidth: .infinity, minHeight: 28, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Materials, \(summary(shelves))")
                .accessibilityValue(isOpen ? "Expanded" : "Collapsed")
                .accessibilityHint(isOpen ? "Hides your books" : "Shows your books")
                .accessibilityAddTraits(.isHeader)

                if isOpen {
                ForEach(shelves) { shelf in
                    VStack(alignment: .leading, spacing: 8) {
                        SparkyEyebrow(text: shelf.title)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(shelf.items) { material in
                            Button {
                                guard let target = LibraryReaderTarget(material: material) else { return }
                                Haptics.selection()
                                opened = target
                            } label: {
                                LearnBookRow(material: material)
                            }
                            .buttonStyle(LearnBookPressStyle())
                            .accessibilityLabel(material.spokenName)
                            .accessibilityHint("Opens the book")
                        }
                    }
                }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .sparkyCard(padding: 16)
            .fullScreenCover(item: $opened) { target in
                LibraryReaderSheet(target: target)
            }
        }
    }
}

private struct LearnBookPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.spring(duration: 0.2), value: configuration.isPressed)
    }
}

private struct LearnBookRow: View {
    let material: LibraryMaterial

    var body: some View {
        HStack(alignment: .center, spacing: 14) {
            LearnBookCover(material: material)

            VStack(alignment: .leading, spacing: 3) {
                Text(material.headline)
                    .sparkyFont(size: 16, weight: .semibold, relativeTo: .headline)
                    .foregroundStyle(Color.sparkyText)
                if let subheadline = material.subheadline {
                    Text(subheadline)
                        .font(.sparky(.subheadline))
                        .foregroundStyle(Color.sparkyText.opacity(0.82))
                }
                if let edition = material.edition {
                    Text(edition)
                        .sparkyMonoFont(size: 11.5, relativeTo: .caption)
                        .foregroundStyle(Color.sparkyMuted)
                }
                HStack(spacing: 4) {
                    Text("Open book")
                    Image(systemName: "arrow.up.right")
                        .font(.system(size: 11, weight: .bold))
                }
                .sparkyFont(size: 13.5, weight: .semibold, relativeTo: .footnote)
                .foregroundStyle(Color.sparkyText)
                .padding(.top, 5)
            }
            .multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)

            Spacer(minLength: 0)
        }
        .padding(.leading, 10)
        .padding(.trailing, 14)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.sparkySurfaceRaised, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// A drawn cover, not an image: white type on the book's board colour, with a band
/// across the foot. Decorative, so it stays a fixed size and is hidden from VoiceOver.
private struct LearnBookCover: View {
    let material: LibraryMaterial

    private static let fallbackBoard = Color(red: 0.23, green: 0.2, blue: 0.13)
    private static let fallbackBand = Color(red: 0.37, green: 0.32, blue: 0.21)

    var body: some View {
        let shape = UnevenRoundedRectangle(
            topLeadingRadius: 4, bottomLeadingRadius: 4, bottomTrailingRadius: 7, topTrailingRadius: 7,
            style: .continuous
        )
        VStack(alignment: .leading, spacing: 3) {
            if let series = material.series {
                Text(series.uppercased())
                    .font(.system(size: 6.5, weight: .bold))
                    .tracking(0.6)
            }
            Text(material.title)
                .font(.system(size: 11, weight: .heavy))
                .lineSpacing(-1)
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .multilineTextAlignment(.leading)
        .padding(.top, 12)
        .padding(.horizontal, 8)
        .frame(width: 78, height: 104, alignment: .topLeading)
        .background(alignment: .bottom) {
            (Color(learnHex: material.cover?.band) ?? Self.fallbackBand)
                .frame(height: 14)
                .padding(.bottom, 10)
        }
        .background(Color(learnHex: material.cover?.background) ?? Self.fallbackBoard)
        .overlay(alignment: .leading) {
            Color.black.opacity(0.16).frame(width: 3)
        }
        .clipShape(shape)
        .dynamicTypeSize(.large)
        .accessibilityHidden(true)
    }
}

private extension Color {
    /// A colour from a "#rrggbb" string, or nil for anything else.
    init?(learnHex: String?) {
        guard let learnHex, learnHex.count == 7, learnHex.hasPrefix("#"),
              let value = UInt32(learnHex.dropFirst(), radix: 16)
        else { return nil }
        self.init(
            red: Double((value >> 16) & 0xff) / 255,
            green: Double((value >> 8) & 0xff) / 255,
            blue: Double(value & 0xff) / 255
        )
    }
}
#endif
