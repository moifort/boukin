import SwiftUI

/// Only records held by a genre take a place. A single record gets the full width.
struct GenreRecordsCard: View {
    let longest: GenreInsights.LongestRecord?
    let fastest: GenreInsights.FastestRecord?
    let mostDropped: GenreInsights.DroppedRecord?

    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(spacing: 9))
            : AnyLayout(HStackLayout(spacing: 9))
        layout {
            if let longest {
                record(
                    "books.vertical.fill", tint: .purple, genre: longest.genre,
                    value: longest.averagePages.formatted(), unit: longest.averagePages == 1 ? "page" : "pages"
                )
                .accessibilityLabel("Les plus longs, \(longest.genre.label), \(longest.averagePages) pages en moyenne")
            }
            if let fastest {
                record(
                    "hare.fill", tint: .mint, genre: fastest.genre,
                    value: fastest.averageDays.formatted(), unit: fastest.averageDays == 1 ? "jour" : "jours"
                )
                .accessibilityLabel("Les plus vite lus, \(fastest.genre.label), \(fastest.averageDays) jours en moyenne")
            }
            if let mostDropped {
                record(
                    "hand.thumbsdown.fill", tint: .red, genre: mostDropped.genre,
                    value: "\(mostDropped.droppedCount) / \(mostDropped.startedCount)",
                    unit: mostDropped.droppedCount == 1 ? "abandon" : "abandons"
                )
                .accessibilityLabel("Le plus abandonné, \(mostDropped.genre.label), \(mostDropped.droppedCount) sur \(mostDropped.startedCount) commencés")
            }
        }
    }

    private func record(
        _ symbol: String, tint: Color, genre: BookGenre, value: String, unit: LocalizedStringKey
    ) -> some View {
        VStack(spacing: 0) {
            Image(systemName: symbol)
                .font(.system(size: 29, weight: .semibold))
                .foregroundStyle(tint.mix(with: .white, by: 0.38))
                .frame(height: 33)
                .padding(.bottom, 14)
            Text(value)
                .font(.system(size: 28, weight: .heavy, design: .rounded))
                .minimumScaleFactor(0.45)
                .lineLimit(1)
                .contentTransition(.numericText())
            Text(unit)
                .font(.caption)
                .foregroundStyle(.white.opacity(0.78))
            Text(genre.shortLabel)
                .font(.subheadline.weight(.semibold))
                .padding(.top, 12)
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .lineLimit(1)
        .minimumScaleFactor(0.62)
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, minHeight: 159)
        .background {
            UnevenRoundedRectangle(
                topLeadingRadius: 50, bottomLeadingRadius: 20,
                bottomTrailingRadius: 20, topTrailingRadius: 50
            )
            .fill(.linearGradient(
                colors: [tint.mix(with: .white, by: 0.3).opacity(0.3), .white.opacity(0.065)],
                startPoint: .top, endPoint: .bottom
            ))
        }
        .accessibilityElement(children: .ignore)
    }
}

#Preview {
    GenreRecordsCard(
        longest: GenreInsights.preview.longest,
        fastest: GenreInsights.preview.fastest,
        mostDropped: GenreInsights.preview.mostDropped
    )
    .padding().background(.black)
    .environment(\.colorScheme, .dark)
}
