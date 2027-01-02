import SwiftUI

/// Under a scanned book's identity, what the reader keeps of it already: their
/// copy or their wish, with its own cover, since when, and the way to its
/// page. On the hero's colours, so it is seen before "Ajouter".
struct HeldCard: View {
    enum Held: Equatable {
        /// Their copy, and what adding the scanned book does with it.
        case copy(Book, OwnedCopyFate)
        case wanted(WishlistEntry)

        /// The page the card opens.
        var page: LibraryDestination {
            switch self {
            case let .copy(copy, _): .book(copy)
            case let .wanted(.wish(wish)): .wish(wish)
            case let .wanted(.edition(edition)): .edition(edition)
            }
        }
    }

    let held: Held
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(alignment: .top, spacing: 12) {
                BookCover(book: cover, width: 50, showsAudioTag: false)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Image(systemName: symbol)
                            .imageScale(.small)
                            .accessibilityHidden(true)
                        Text(title)
                    }
                    .font(.headline)
                    .foregroundStyle(Color.primary)
                    details
                    if let fateLine {
                        Text(fateLine)
                    }
                }
                .font(.subheadline)
                .foregroundStyle(.heroSecondary)
                .multilineTextAlignment(.leading)
                .padding(.top, 2)
                .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.heroSecondary)
                    .frame(maxHeight: .infinity)
                    .accessibilityHidden(true)
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(11)
            .padding(.trailing, 3)
            .contentShape(.rect(cornerRadius: 18))
        }
        .buttonStyle(HeldCardStyle())
        .accessibilityIdentifier(identifier)
    }

    private var cover: Book {
        switch held {
        case let .copy(copy, _): copy
        case let .wanted(entry): entry.cover
        }
    }

    private var symbol: String {
        switch held {
        case .copy: "checkmark"
        case .wanted: "bookmark.fill"
        }
    }

    private var title: LocalizedStringKey {
        switch held {
        case .copy: "Déjà dans votre bibliothèque"
        case .wanted: "Déjà dans vos envies"
        }
    }

    private var identifier: String {
        switch held {
        case .copy: "review-owned-copy"
        case .wanted: "review-wanted"
        }
    }

    @ViewBuilder private var details: some View {
        if case let .copy(copy, _) = held, copy.status == .read, let opinion = copy.shownOpinion {
            // The verdict over the day once the text is too large for one line.
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 5) {
                    opinionMark(opinion)
                    Text(verbatim: "· \(line)").lineLimit(1)
                }
                VStack(alignment: .leading, spacing: 3) {
                    opinionMark(opinion)
                    Text(verbatim: line)
                }
            }
        } else {
            Text(verbatim: line)
        }
    }

    @ViewBuilder private func opinionMark(_ opinion: BookOpinion) -> some View {
        switch opinion {
        case let .favorite(inherited):
            Image(systemName: "heart.fill")
                .font(.footnote)
                .foregroundStyle(.primary)
                .opacity(inherited ? RatingStars.inheritedOpacity : 1)
                .accessibilityLabel(inherited ? Text("Coup de cœur de la série") : Text("Coup de cœur"))
        case let .stars(rating, inherited):
            RatingStars(rating: rating, font: .footnote, inherited: inherited, monochrome: true)
        }
    }

    private var line: String {
        switch held {
        case let .copy(copy, _): HeldLine.copy(copy)
        case let .wanted(entry): HeldLine.wanted(entry)
        }
    }

    private var fateLine: String? {
        guard case let .copy(_, fate) = held else { return nil }
        return switch fate {
        case .joins([.digital]): String(localized: "Le numérique rejoindra cette fiche.")
        case .joins: String(localized: "Le papier rejoindra cette fiche.")
        case .sameEdition: String(localized: "Même édition, une seule fiche.")
        case .secondCopy: nil
        }
    }
}

/// Where the reader stands with what they keep, in one line.
enum HeldLine {
    /// "Lu en mars 2026", "En cours · 46%", "À lire · Depuis le 12 novembre",
    /// the recording named first: it is not the book in hand.
    static func copy(_ copy: Book, now: Date = .now, calendar: Calendar = .current) -> String {
        let standing = switch copy.status {
        case .read:
            copy.finishedAt.map { String(localized: "Lu en \($0.formatted(.dateTime.month(.wide).year()))") }
                ?? copy.status.label
        case .reading: joined(copy.status.label, copy.progressUnderWayLabel)
        case .toRead: joined(copy.status.label, copy.addedAt.map { since($0, now: now, calendar: calendar) })
        case .dropped: copy.status.label
        }
        return copy.format == .audiobook ? joined(copy.format.label, standing) : standing
    }

    /// "Livre audio · Depuis le 12 novembre".
    static func wanted(_ entry: WishlistEntry, now: Date = .now, calendar: Calendar = .current) -> String {
        joined(entry.cover.format.label, entry.addedAt.map { since($0, now: now, calendar: calendar) })
    }

    /// The year said only when it is not this one.
    private static func since(_ date: Date, now: Date, calendar: Calendar) -> String {
        if calendar.isDate(date, inSameDayAs: now) { return String(localized: "Depuis aujourd'hui") }
        let day = Date.FormatStyle.dateTime.day().month(.wide)
        let isThisYear = calendar.isDate(date, equalTo: now, toGranularity: .year)
        return String(localized: "Depuis le \(date.formatted(isThisYear ? day : day.year()))")
    }

    private static func joined(_ first: String, _ second: String?) -> String {
        [first, second].compactMap(\.self).joined(separator: " · ")
    }
}

/// A pane of glass on the hero, sinking a little under the finger as the
/// action buttons do.
private struct HeldCardStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .glassEffect(.regular, in: .rect(cornerRadius: 18))
            .pressEffect(isPressed: configuration.isPressed, depth: 0.97)
    }
}

#if DEBUG
#Preview {
    ScrollView {
        VStack(spacing: 10) {
            HeldCard(held: .wanted(.wish(Wish.previews[0]))) {}
            HeldCard(held: .wanted(.edition(.preview))) {}
            HeldCard(held: .copy(.preview, .secondCopy)) {}
            HeldCard(held: .copy(.previewFromShelf, .joins([.print]))) {}
            HeldCard(held: .copy(.previewFromShelf, .sameEdition)) {}
        }
        .padding(20)
    }
    .background(.brown.gradient)
}
#endif
