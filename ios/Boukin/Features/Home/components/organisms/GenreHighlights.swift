import SwiftUI

/// The selected genre opens out into its last few covers. The other
/// genres stay in reading order, with the colours of the statistics rail.
struct GenreHighlights: View {
    let shares: [GenreInsights.Share]
    let books: [BookGenre: [Book]]
    let figures: ReadingFigures

    @State private var selection: BookGenre?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var isLarge: Bool { TabSelection.standAtTop(in: sizeClass) }
    private var selected: Int { shares.firstIndex { $0.genre == selection } ?? 0 }

    var body: some View {
        if shares.indices.contains(selected) {
            let current = shares[selected]
            let covers = covers(for: current)
            VStack(spacing: 0) {
                hero(current, covers: covers)
                if shares.count > 1 {
                    ScrollView(.horizontal) {
                        LazyHStack(spacing: 10) {
                            ForEach(shares.enumerated(), id: \.element.id) { rank, share in
                                if share.genre != current.genre {
                                    Button { choose(share.genre) } label: {
                                        poster(share, rank: rank)
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel(share.genre.label)
                                    .accessibilityValue(value(share))
                                }
                            }
                        }
                        .scrollTargetLayout()
                    }
                    .contentMargins(.horizontal, 20, for: .scrollContent)
                    .scrollTargetBehavior(.viewAligned)
                    .scrollIndicators(.hidden)
                    .accessibilityIdentifier("genre-posters")
                }
            }
            .background {
                CoverBackdrop(
                    url: covers.first?.coverURL,
                    fadeHeight: shares.count > 1 ? 180 : 90,
                    ground: .black, tint: current.genre.tint.opacity(0.55)
                )
                // Up under the bars, which an iPad's large title makes deeper.
                .padding(.top, TabSelection.standAtTop(in: sizeClass) ? -260 : -160)
                .id(current.genre)
            }
        }
    }

    private func covers(for share: GenreInsights.Share) -> [Book] {
        let shelf = books[share.genre] ?? []
        let photos = shelf.lazy.filter { $0.coverURL != nil }.prefix(min(5, share.count))
        if !photos.isEmpty { return Array(photos) }
        return [shelf.first ?? Book(
            id: "genre-\(share.id)", title: share.genre.label, authors: [], status: .read
        )]
    }

    private func choose(_ genre: BookGenre) {
        withAnimation(reduceMotion ? nil : .smooth(duration: 0.32)) { selection = genre }
    }

    private func step(_ delta: Int) {
        guard shares.count > 1 else { return }
        choose(shares[(selected + delta + shares.count) % shares.count].genre)
    }

    private func value(_ share: GenreInsights.Share) -> Text {
        if figures.percentages { return Text(figures.display(share.count)) }
        return share.count == 1 ? Text("1 livre") : Text("\(share.count) livres")
    }

    private func hero(_ share: GenreInsights.Share, covers: [Book]) -> some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            HStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(figures.display(share.count))
                        .font(.system(size: figures.percentages ? 55 : 68, weight: .heavy, design: .rounded))
                        .contentTransition(.numericText())
                        .lineLimit(1)
                        .minimumScaleFactor(0.48)
                    Text(share.genre.label)
                        .font(.title2.bold())
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                }
                .shadow(color: .black.opacity(0.4), radius: 5)
                .padding(.leading, 20)
                .frame(width: width * 0.45, alignment: .leading)
                fan(covers, width: min(isLarge ? 132 : 87, width * 0.22))
                    .frame(maxWidth: .infinity)
                    .id(share.genre)
                    .transition(.opacity.combined(with: .scale(0.93)))
            }
            .frame(width: width, height: proxy.size.height)
            .contentShape(.rect)
        }
        .frame(height: isLarge ? 230 : 160)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .simultaneousGesture(
            DragGesture(minimumDistance: 24).onEnded { drag in
                let move = drag.translation
                if abs(move.width) > max(36, abs(move.height)) { step(move.width < 0 ? 1 : -1) }
            }
        )
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(share.genre.label)
        .accessibilityValue(value(share))
        .accessibilityAdjustableAction { step($0 == .increment ? 1 : -1) }
        .accessibilityIdentifier("genre-featured")
    }

    private func fan(_ covers: [Book], width: CGFloat) -> some View {
        ZStack {
            ForEach(covers.enumerated(), id: \.element.id) { index, book in
                let position = offset(index, count: covers.count)
                BookCover(book: book, width: width, showsAudioTag: false, cornerRadius: 6, isBound: true)
                    .shadow(color: .black.opacity(0.52), radius: 8, y: 5)
                    .scaleEffect(1 - abs(position) * 0.09)
                    .rotationEffect(.degrees(position * 8))
                    .offset(x: position * width * 0.49, y: abs(position) * 7 - 7)
                    .zIndex(-Double(index))
            }
        }
    }

    /// The newest cover in front, older ones alternating left and right.
    private func offset(_ index: Int, count: Int) -> Double {
        if count.isMultiple(of: 2) {
            return (Double(index / 2) + 0.5) * (index.isMultiple(of: 2) ? 1 : -1)
        }
        return Double((index + 1) / 2) * (index.isMultiple(of: 2) ? 1 : -1)
    }

    private func poster(_ share: GenreInsights.Share, rank: Int) -> some View {
        let palette = DashboardPalette.genres
        let color = rank < palette.count ? palette[rank] : DashboardPalette.others
        let title = share.genre == .historicalFiction ? share.genre.shortLabel : share.genre.label
        let width: CGFloat = isLarge ? PosterCover.tabletWidth : 108
        let height: CGFloat = isLarge ? 206 : 139
        return PosterCover(
            book: covers(for: share)[0], caption: "", width: width, showsEditionTags: false, meltsFoot: true
        )
        .frame(height: height, alignment: .bottom)
        .clipShape(.rect(cornerRadius: 13))
        .overlay {
            RoundedRectangle(cornerRadius: 13).strokeBorder(.white.opacity(0.16), lineWidth: 0.5)
        }
        .overlay(alignment: .bottomLeading) {
            VStack(alignment: .leading, spacing: 2) {
                Text(figures.display(share.count))
                    .font(.system(size: 32, weight: .heavy, design: .rounded))
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.52)
                HStack(spacing: 4) {
                    Circle().fill(color).frame(width: 6, height: 6)
                    Text(title).font(.footnote.weight(.semibold))
                        .lineLimit(2).minimumScaleFactor(0.8)
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.large)
            .shadow(color: .black.opacity(0.65), radius: 4)
            .padding(9)
        }
        .contentShape(.rect)
    }
}

#Preview {
    GenreHighlights(
        shares: GenreInsights.preview.shares,
        books: Dictionary(grouping: ReadingYear.preview.flatMap(\.books), by: { $0.genre ?? .other }),
        figures: ReadingFigures(total: 42)
    )
    .background(.black)
    .environment(\.colorScheme, .dark)
}
