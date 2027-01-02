import SwiftUI

/// "À partager": a thumbnail per list, the size of the covers above, each
/// opening its message.
struct ShareListTiles: View {
    let lists: [ShareListSummary]
    let onOpen: (ShareList) -> Void

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 13) {
                ForEach(lists) { summary in
                    Button { onOpen(summary.list) } label: { ShareListTile(summary: summary) }
                        .buttonStyle(.plain)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(Text("Partager : \(summary.list.title)"))
                        .accessibilityAddTraits(.isButton)
                        .accessibilityIdentifier("share-\(summary.list.rawValue)")
                        .transition(.homeCard)
                }
            }
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
    }
}

/// One list to share: its covers softened into a ground, its mark or its
/// number over them, its name at the foot as every cover's line.
struct ShareListTile: View {
    let summary: ShareListSummary

    @Environment(\.horizontalSizeClass) private var sizeClass

    private static let radius: CGFloat = 8

    private var width: CGFloat { PosterCover.railWidth(in: sizeClass) }
    private var scale: CGFloat { width / PosterCover.phoneWidth }

    var body: some View {
        SoftCoverWallImage(urls: summary.coverURLs, style: .thumbnail)
            .frame(width: width, height: width * 1.5)
            .overlay(alignment: .top) { mark }
            .overlay(alignment: .topTrailing) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 14 * scale, weight: .semibold))
                    .padding(9 * scale)
            }
            .overlay(alignment: .bottom) {
                Text(summary.list.caption)
                    .font(.system(size: 13 * scale, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .shadow(color: .black.opacity(0.55), radius: 2.5)
                    .padding(.horizontal, 4 * scale)
                    .padding(.bottom, 8 * scale)
            }
            .foregroundStyle(.white)
            .clipShape(.rect(cornerRadius: Self.radius))
            .overlay {
                RoundedRectangle(cornerRadius: Self.radius, style: .continuous)
                    .strokeBorder(.white.opacity(0.22), lineWidth: 1)
            }
            .contentShape(.rect(cornerRadius: Self.radius))
    }

    @ViewBuilder private var mark: some View {
        switch summary.list {
        case .wishlist, .loved:
            Image(systemName: summary.list.symbol)
                .font(.system(size: 42 * scale))
                .frame(height: 46 * scale)
                .opacity(0.88)
                .shadow(color: .black.opacity(0.4), radius: 4, y: 1)
                .padding(.top, 52 * scale)
        case .readLastYear:
            let isLong = summary.count > 99
            let size: CGFloat = (summary.count > 999 ? 36 : isLong ? 46 : 56) * scale
            VStack(spacing: 1) {
                Text(verbatim: "\(summary.count)")
                    .font(.system(size: size, weight: .heavy))
                    .tracking(-size / 20)
                    .fixedSize()
                    .frame(height: (isLong ? 48 : 58) * scale)
                    .contentTransition(.numericText(value: Double(summary.count)))
                Text(summary.count == 1 ? "livre lu" : "livres lus")
                    .font(.system(size: 13 * scale, weight: .semibold))
            }
            .shadow(color: .black.opacity(0.45), radius: 5, y: 1)
            .padding(.horizontal, 6 * scale)
            .padding(.top, (isLong ? 47 : 42) * scale)
            .animation(.smooth, value: summary.count)
        }
    }
}

#if DEBUG
#Preview("À partager") {
    ShareListTiles(lists: Showcase.shareLists) { _ in }
        .contentMargins(.horizontal, 20, for: .scrollContent)
}

#Preview("Peu de livres, beaucoup de livres") {
    HStack(spacing: 13) {
        ShareListTile(summary: ShareListSummary(list: .wishlist, count: 1, books: [SharedBook(coverURL: Showcase.cover("dune"))]))
        ShareListTile(summary: ShareListSummary(list: .readLastYear, count: 1, books: []))
        ShareListTile(summary: ShareListSummary(list: .readLastYear, count: 236, books: Showcase.shareLists[1].books))
    }
}
#endif
