import SwiftUI

/// Genres still to discover, with a bookmark for books already on the pile.
/// Each opens the genre's page.
struct UnexploredGenresCard: View {
    let unexplored: [GenreInsights.Unexplored]
    let onOpen: (BookGenre) -> Void

    var body: some View {
        PillFlow(spacing: 8) {
            ForEach(unexplored) { item in
                Button { onOpen(item.genre) } label: { pill(item) }
                    .buttonStyle(PressedPill())
                    .accessibilityLabel(item.genre.label)
                    .accessibilityValue(item.pileCount > 0 ? Text("\(item.pileCount) sur la pile") : Text(""))
                    .accessibilityIdentifier("unexplored-\(item.genre.rawValue)")
                    .transition(.scale(scale: 0.8).combined(with: .opacity))
            }
        }
        .animation(.smooth, value: unexplored)
    }

    private func pill(_ item: GenreInsights.Unexplored) -> some View {
        let tint = item.genre.tint.mix(with: .white, by: 0.22)
        return HStack(spacing: 7) {
            item.genre.image.foregroundStyle(tint)
            Text(item.genre.label)
            if item.pileCount > 0 {
                HStack(spacing: 2) {
                    Image(systemName: "bookmark.fill")
                    Text(item.pileCount, format: .number)
                        .contentTransition(.numericText())
                }
                .font(.system(.footnote, design: .rounded, weight: .bold))
                .foregroundStyle(.orange.mix(with: .white, by: 0.35))
            }
        }
        .font(.subheadline.weight(.medium))
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .padding(.horizontal, 13)
        .frame(minHeight: 40)
        .background(tint.opacity(item.pileCount > 0 ? 0.38 : 0.17), in: Capsule())
        .contentShape(.capsule)
    }
}

/// The pill's own fill, with the press every action button shares.
private struct PressedPill: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.pressEffect(isPressed: configuration.isPressed)
    }
}

#Preview {
    UnexploredGenresCard(unexplored: GenreInsights.preview.unexplored) { _ in }
        .padding().background(.black)
        .environment(\.colorScheme, .dark)
}
