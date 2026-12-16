import SwiftUI

/// The two widest tiles alternate sides. Each takes its art from the
/// format's leading genre, falling back to another book of that format.
struct FormatsCard: View {
    let formats: [GenreInsights.FormatShare]
    let books: [BookFormat: [Book]]
    let figures: ReadingFigures

    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        VStack(spacing: 10) {
            ForEach(Array(stride(from: 0, to: formats.count, by: 2)), id: \.self) { start in
                if start + 1 == formats.count {
                    tile(formats[start])
                } else if typeSize.isAccessibilitySize {
                    tile(formats[start])
                    tile(formats[start + 1])
                } else {
                    GeometryReader { proxy in
                        HStack(spacing: 10) {
                            tile(formats[start])
                                .frame(width: (proxy.size.width - 10) * (start == 0 ? 0.59 : 0.41))
                            tile(formats[start + 1])
                        }
                    }
                    .frame(height: 137)
                }
            }
        }
    }

    private func tile(_ share: GenreInsights.FormatShare) -> some View {
        let color = tint(share.format)
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
                Image(systemName: share.format.symbol).symbolVariant(.fill)
                Text(share.format.label)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .font(.subheadline.weight(.semibold))
            Spacer(minLength: 0)
            Text(figures.display(share.count))
                .font(.system(size: figures.percentages ? 30 : 43, weight: .heavy, design: .rounded))
                .lineLimit(1)
                .minimumScaleFactor(0.55)
                .contentTransition(.numericText())
                .shadow(color: .black.opacity(0.45), radius: 5)
                .background {
                    if figures.percentages || share.count >= 100 {
                        Rectangle().fill(.black.opacity(0.4)).padding(-6).blur(radius: 10)
                    }
                }
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .padding(15)
        .frame(maxWidth: .infinity, alignment: .leading)
        .frame(height: 137)
        .background {
            GeometryReader { proxy in
                artwork(share, width: proxy.size.width)
            }
        }
        .background {
            LinearGradient(
                colors: [color.opacity(0.52), color, color.opacity(0.78)],
                startPoint: .topLeading, endPoint: .bottomTrailing
            )
        }
        .clipShape(.rect(cornerRadius: 21))
        .overlay { RoundedRectangle(cornerRadius: 21).strokeBorder(.white.opacity(0.12), lineWidth: 1) }
        .accessibilityElement(children: .combine)
        .accessibilityHint(share.topGenre.map { Text("Surtout \($0.label)") } ?? Text(""))
    }

    private func tint(_ format: BookFormat) -> Color {
        switch format {
        case .book: Color(red: 0.18, green: 0.41, blue: 0.72)
        case .audiobook: Color(red: 0.84, green: 0.36, blue: 0.12)
        case .bandeDessinee: Color(red: 0.52, green: 0.2, blue: 0.8)
        case .comic: .red
        case .manga: Color(red: 0.68, green: 0.24, blue: 0.44)
        }
    }

    @ViewBuilder private func artwork(_ share: GenreInsights.FormatShare, width: CGFloat) -> some View {
        let format = share.format
        if format == .audiobook {
            Canvas { context, size in
                for index in 0..<28 {
                    let i = Double(index)
                    let height = 8 + abs(sin(i * 0.72) * cos(i * 0.19)) * 66
                    let rect = CGRect(
                        x: size.width * i / 28, y: (size.height - height) / 2 + 5,
                        width: size.width / 46, height: height
                    )
                    context.fill(
                        Path(roundedRect: rect, cornerRadius: 2),
                        with: .color(.yellow.mix(with: .white, by: 0.58).opacity(i / 30))
                    )
                }
            }
        } else {
            let covers = artworkBooks(share)
            // Reserve the leading side for the figure and keep the rotated
            // top corner below the label, whichever format takes the narrow tile.
            let reserved: CGFloat = figures.percentages || share.count >= 10 ? 78 : 54
            let coverWidth = min(80, max(52, width - reserved))
            let spread = min(35, width - reserved - coverWidth - 5)
            ZStack(alignment: .bottomTrailing) {
                if format != .book { pattern(format) }
                if covers.isEmpty {
                    Image(systemName: format.symbol)
                        .font(.system(size: coverWidth, weight: .bold))
                        .opacity(0.17)
                        .rotationEffect(.degrees(15))
                        .offset(x: 10, y: 5)
                }
                ForEach(covers.enumerated(), id: \.element.id) { index, book in
                    let front = index == 0
                    if front || spread > 15 {
                        BookCover(book: book, width: coverWidth, showsFormatBadge: false)
                            .shadow(color: .black.opacity(0.45), radius: 7)
                            .rotationEffect(.degrees(front ? 15 : -5))
                            .offset(x: front ? 4 : -spread, y: max(8, coverWidth * 1.5 - 85) + (front ? 0 : 10))
                            .zIndex(front ? 1 : 0)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
    }

    private func artworkBooks(_ share: GenreInsights.FormatShare) -> [Book] {
        let shelf = books[share.format] ?? []
        let photos = shelf.filter { $0.coverURL != nil }
        let pool = photos.isEmpty ? shelf : photos
        let leading = pool.filter { $0.genre == share.topGenre }
        let others = pool.filter { $0.genre != share.topGenre }
        return Array((leading + others).prefix(share.format == .book ? 2 : 1))
    }

    private func pattern(_ format: BookFormat) -> some View {
        Canvas { context, size in
            if format == .manga {
                context.translateBy(x: size.width / 3, y: size.height * 0.75)
                for _ in 0..<30 {
                    var path = Path()
                    path.move(to: .zero)
                    path.addLine(to: CGPoint(x: size.width * 2, y: 0))
                    path.addLine(to: CGPoint(x: size.width * 2, y: 5))
                    context.fill(path, with: .color(.white.opacity(0.24)))
                    context.rotate(by: .degrees(12))
                }
            } else {
                for x in stride(from: 0, to: size.width, by: 7) {
                    for y in stride(from: 0, to: size.height, by: 7) {
                        context.fill(
                            Path(ellipseIn: CGRect(x: x, y: y, width: 3, height: 3)),
                            with: .color(.white.opacity(0.38))
                        )
                    }
                }
            }
        }
        .mask { LinearGradient(colors: [.clear, .white], startPoint: .leading, endPoint: .trailing) }
    }
}

#Preview {
    FormatsCard(formats: GenreInsights.preview.formats, books: [:], figures: ReadingFigures(total: 42))
        .padding().background(.black)
        .environment(\.colorScheme, .dark)
}
