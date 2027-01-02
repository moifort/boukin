import SwiftUI

/// « Livres » and « Séries » at the top of the pile and of the wish list on an
/// iPad: a card each, side by side, over the blurred colours of a cover it
/// holds, its covers fanned at its trailing edge. Alone, a card takes the width.
struct ShelfEntryCards: View {
    struct Entry {
        /// What the list holds, the first in front.
        let covers: [Book]
        let identifier: String
        let onOpen: () -> Void
    }

    let books: Entry
    /// Nil draws no « Séries ».
    var series: Entry?

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let height: CGFloat = 156
    private static let coverWidth: CGFloat = 92
    private static let blue = Color(red: 0.18, green: 0.41, blue: 0.72)
    private static let purple = Color(red: 0.52, green: 0.2, blue: 0.8)

    var body: some View {
        HStack(spacing: 14) {
            card(books, title: "Livres", symbol: "book.pages.fill", ground: booksGround, tint: Self.blue)
            if let series {
                card(series, title: "Séries", symbol: "square.stack.fill", ground: seriesGround, tint: Self.purple)
                    .transition(.opacity)
            }
        }
        .animation(reduceMotion ? nil : .smooth, value: series == nil)
    }

    /// The cover whose colours a card stands on: the front one.
    private var booksGround: URL? { books.covers.lazy.compactMap(\.coverURL).first }

    /// Not the other card's, when both lists open on the same book: two cards
    /// of one colour read as one.
    private var seriesGround: URL? {
        let covers = (series?.covers ?? []).compactMap(\.coverURL)
        return covers.first { $0 != booksGround } ?? covers.first
    }

    /// `tint` stands in for the cover of a list that has none to show.
    private func card(
        _ entry: Entry, title: LocalizedStringKey, symbol: String, ground: URL?, tint: Color
    ) -> some View {
        Button(action: entry.onOpen) {
            VStack(alignment: .leading, spacing: 0) {
                Image(systemName: symbol)
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.85))
                    .accessibilityHidden(true)
                Spacer(minLength: 0)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(title)
                        .font(.system(.title, design: .rounded, weight: .heavy))
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                    Image(systemName: "chevron.right")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white.opacity(0.7))
                        .accessibilityHidden(true)
                }
            }
            .foregroundStyle(.white)
            .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .frame(height: Self.height)
            .background(alignment: .trailing) { fan(entry.covers, symbol: symbol) }
            .background { CoverBackdrop(url: ground, ground: .clear, tint: tint) }
            .clipShape(.rect(cornerRadius: 22))
            .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(.white.opacity(0.14), lineWidth: 1) }
            .contentShape(.rect(cornerRadius: 22))
        }
        .buttonStyle(PressedCard())
        .hoverEffect(.lift)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier(entry.identifier)
    }

    /// Three covers at most, opened like a hand of cards; the list's symbol
    /// large in their place while there is none to show.
    private func fan(_ covers: [Book], symbol: String) -> some View {
        let shown = Array(covers.prefix(3))
        return ZStack {
            if shown.isEmpty {
                Image(systemName: symbol)
                    .font(.system(size: 96, weight: .semibold))
                    .foregroundStyle(.white.opacity(0.16))
                    .rotationEffect(.degrees(-10))
                    .offset(y: 18)
            }
            ForEach(Array(shown.enumerated().reversed()), id: \.element.id) { index, book in
                BookCover(book: book, width: Self.coverWidth, showsAudioTag: false, cornerRadius: 6)
                    .shadow(color: .black.opacity(0.4), radius: 9, y: 6)
                    .rotationEffect(.degrees(8 - 11 * Double(index)))
                    .offset(x: -46 * CGFloat(index), y: 20 + 6 * CGFloat(index))
            }
        }
        .padding(.trailing, 26)
        .accessibilityHidden(true)
    }
}

/// The card's own fill, with the press every action button shares.
private struct PressedCard: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.pressEffect(isPressed: configuration.isPressed)
    }
}

#Preview {
    let books = ReadingYear.preview[0].books
    VStack(spacing: 20) {
        ShelfEntryCards(
            books: .init(covers: books, identifier: "books") {},
            series: .init(covers: Array(books.dropFirst(3)), identifier: "series") {}
        )
        ShelfEntryCards(books: .init(covers: [], identifier: "books") {})
    }
    .padding(20)
    .frame(width: 744)
}
