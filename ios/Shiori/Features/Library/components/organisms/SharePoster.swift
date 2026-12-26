import SwiftUI

/// The images a poster is drawn with, all in hand before it is drawn: a view
/// turned into an image cannot wait for one.
struct ShareArtwork: Sendable {
    var wall: UIImage?
    /// The books' covers, in the list's order; nil where none could be had.
    var covers: [UIImage?] = []

    /// The books a list's poster draws whole, and the longest side of their
    /// covers in the image sent: no more is fetched or decoded.
    static func drawn(for list: ShareList) -> (books: Int, pixels: Int) {
        switch list {
        case .wishlist: (6, 480)
        case .loved: (5, 780)
        case .readLastYear: (3, 260)
        }
    }

    static func of(_ summary: ShareListSummary) async -> ShareArtwork {
        async let wall = SoftCoverWall.load(summary.coverURLs, .poster)
        let drawn = drawn(for: summary.list)
        let books = Array(summary.books.prefix(drawn.books))
        let covers = await withTaskGroup(of: (Int, UIImage?).self) { group in
            for (index, book) in books.enumerated() {
                guard let url = book.coverURL else { continue }
                group.addTask { (index, try? await CoverImages.load(url, maxPixelSize: drawn.pixels)) }
            }
            var found = [UIImage?](repeating: nil, count: books.count)
            for await (index, image) in group { found[index] = image }
            return found
        }
        return ShareArtwork(wall: await wall, covers: covers)
    }
}

/// A list as a 9:16 image for a story or a chat: its covers softened into the
/// ground, its name, and what tells it best: the gifts side by side, the loved
/// books fanned out, the year's number over its best. Every size is a share of
/// the width, so the sheet's preview and the image sent are one drawing; the
/// reader's text size never moves it.
struct SharePoster: View {
    let summary: ShareListSummary
    var artwork = ShareArtwork()
    let width: CGFloat

    /// One hundredth of the width.
    private var unit: CGFloat { width / 100 }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            switch summary.list {
            case .wishlist: gifts
            case .loved: loved
            case .readLastYear: year
            }
            Spacer(minLength: 0)
            Text(verbatim: "boukin.polyforms.co")
                .font(.system(size: 4.2 * unit, weight: .semibold))
                .opacity(0.72)
                .frame(maxWidth: .infinity)
        }
        .padding(.top, 9 * unit)
        .padding(.horizontal, 8 * unit)
        .padding(.bottom, 7 * unit)
        .foregroundStyle(.white)
        .frame(width: width, height: width * 16 / 9, alignment: .topLeading)
        .background {
            ZStack {
                Color.softWallGround
                if let wall = artwork.wall { Image(uiImage: wall).resizable().scaledToFill() }
            }
        }
        .clipped()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("\(summary.list.title), \(countText)"))
    }

    // MARK: - The three lists

    @ViewBuilder private var gifts: some View {
        heading("Mes idées cadeaux")
        let drawn = Array(summary.books.prefix(ShareArtwork.drawn(for: .wishlist).books).enumerated())
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 3 * unit), count: 3), spacing: 3 * unit) {
            ForEach(drawn, id: \.offset) { index, _ in
                cover(index, width: 26 * unit, radius: 1.6 * unit)
                    .shadow(color: .black.opacity(0.4), radius: 2 * unit, y: 2 * unit)
            }
        }
        .padding(.top, 8 * unit)
        let others = summary.count - drawn.count
        if others > 0 {
            Text(others == 1 ? String(localized: "et 1 autre") : String(localized: "et \(others) autres"))
                .font(.system(size: 4.8 * unit, weight: .semibold))
                .opacity(0.85)
                .frame(maxWidth: .infinity)
                .padding(.top, 4 * unit)
        }
    }

    /// Where each cover of the fan stands, from the front one to the back.
    private static let fan: [(x: CGFloat, y: CGFloat, angle: Double)] = [
        (0, 0, 0), (17, 15, 7), (-15, 14, -6), (24, -12, 12), (-24, -14, -13),
    ]

    @ViewBuilder private var loved: some View {
        heading("Mes coups de cœur")
        ZStack {
            ForEach(Array(Self.fan.prefix(summary.books.count).enumerated()).reversed(), id: \.offset) { index, place in
                cover(index, width: 47 * unit, radius: 2.2 * unit)
                    .shadow(color: .black.opacity(0.5), radius: 3.5 * unit, y: 3 * unit)
                    .rotationEffect(.degrees(place.angle))
                    .offset(x: place.x * unit, y: place.y * unit)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: 88 * unit)
        .padding(.top, 15 * unit)
    }

    @ViewBuilder private var year: some View {
        // Its line height cut to its figures, so nothing may scale it: past
        // three figures it is set smaller.
        Text(verbatim: "\(summary.count)")
            .font(.system(size: (summary.count > 999 ? 34 : 42) * unit, weight: .heavy))
            .tracking(-2.5 * unit)
            .fixedSize()
            .frame(height: 35.7 * unit)
        Text(summary.count == 1 ? "livre lu en 12 mois" : "livres lus en 12 mois")
            .font(.system(size: 9 * unit, weight: .heavy))
            .tracking(-0.3 * unit)
            .lineLimit(2)
            .minimumScaleFactor(0.7)
            .padding(.top, 4 * unit)
        VStack(alignment: .leading, spacing: 4.5 * unit) {
            ForEach(Array(summary.books.prefix(ShareArtwork.drawn(for: .readLastYear).books).enumerated()), id: \.offset) { index, book in
                HStack(spacing: 4 * unit) {
                    cover(index, width: 15 * unit, radius: 1.2 * unit)
                    VStack(alignment: .leading, spacing: unit) {
                        Text(verbatim: book.title)
                            .font(.system(size: 5.4 * unit, weight: .bold))
                            .lineLimit(2)
                        if let rating = book.rating {
                            RatingStars(rating: rating, font: .system(size: 4 * unit), monochrome: true)
                        }
                    }
                }
            }
        }
        .padding(.top, 9 * unit)
    }

    // MARK: - Parts

    private func heading(_ title: LocalizedStringKey) -> some View {
        VStack(alignment: .leading, spacing: 2.5 * unit) {
            Text(title)
                .font(.system(size: 12 * unit, weight: .heavy))
                .tracking(-0.4 * unit)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
                .fixedSize(horizontal: false, vertical: true)
            Text(countText)
                .font(.system(size: 5.2 * unit, weight: .semibold))
                .opacity(0.8)
        }
    }

    private var countText: String {
        summary.count == 1 ? String(localized: "1 livre") : String(localized: "\(summary.count) livres")
    }

    /// A book's cover, or its typeset stand-in when there is none to draw.
    @ViewBuilder private func cover(_ index: Int, width: CGFloat, radius: CGFloat) -> some View {
        if artwork.covers.indices.contains(index), let image = artwork.covers[index] {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(width: width, height: width * 1.5)
                .clipShape(.rect(cornerRadius: radius))
        } else {
            let title = summary.books[index].title
            BookCover(
                book: Book(id: title, title: title, authors: [], status: .read),
                width: width, showsFormatBadge: false, cornerRadius: radius
            )
        }
    }
}

extension SharePoster {
    /// The poster as the image sent, 1080 by 1920.
    @MainActor
    static func image(_ summary: ShareListSummary, artwork: ShareArtwork) -> UIImage? {
        let renderer = ImageRenderer(content: SharePoster(summary: summary, artwork: artwork, width: 360))
        renderer.scale = 3
        renderer.isOpaque = true
        return renderer.uiImage
    }
}

#if DEBUG
#Preview("Les trois affiches") {
    @Previewable @State var artworks: [ShareList: ShareArtwork] = [:]
    ScrollView(.horizontal) {
        HStack(spacing: 14) {
            ForEach(Showcase.shareLists) { summary in
                SharePoster(summary: summary, artwork: artworks[summary.list] ?? ShareArtwork(), width: 262)
                    .task { artworks[summary.list] = await ShareArtwork.of(summary) }
            }
        }
    }
}
#endif
