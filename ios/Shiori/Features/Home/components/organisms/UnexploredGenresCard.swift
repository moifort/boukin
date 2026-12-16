import SwiftUI

/// Genres still to discover, with a bookmark for books already on the pile.
struct UnexploredGenresCard: View {
    let unexplored: [GenreInsights.Unexplored]

    var body: some View {
        PillFlow(spacing: 8) {
            ForEach(unexplored) { item in
                let tint = item.genre.tint.mix(with: .white, by: 0.22)
                HStack(spacing: 7) {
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
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(item.genre.label)
                .accessibilityValue(item.pileCount > 0 ? Text("\(item.pileCount) sur la pile") : Text(""))
            }
        }
    }
}

#Preview {
    UnexploredGenresCard(unexplored: GenreInsights.preview.unexplored)
        .padding().background(.black)
        .environment(\.colorScheme, .dark)
}
