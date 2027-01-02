import SwiftUI

/// The next volume of a saga announced, drawn as the home's "En cours" lead
/// card: its cover edge to edge on the leading side, over the cover's own
/// colours the title, the author and the volume's place at the top, and at
/// the foot one white button that orders it from the store — Audible for a recording, Amazon
/// otherwise, else the seller its release names. Under the title, side by side,
/// the outlined tags: how long is left, "Audio" for a recording, the language
/// when it is not the phone's, and the binoculars for an edition awaited; then,
/// in plain text, who announces it; nothing on the cover. The day itself sits
/// in the corner as a white calendar leaf on glass. A tap elsewhere opens the
/// volume's page, as on Découvrir. No "wait for it": the saga's bell already
/// alerts on the day.
struct SeriesReleaseCard: View {
    let volume: DiscoveredVolume
    let author: String
    let isAudio: Bool
    /// The line over the title, in place of the author and the volume's place:
    /// an edition awaited outside any saga names its author and format.
    var place: String?
    /// The edition's language: tagged only when it is not the phone's.
    var language: BookLanguage?
    /// An edition the reader waits for: the binoculars among the tags.
    var isAwaited = false
    /// Larger cover and text on an iPad; nil follows the device.
    var isLarge: Bool? = nil
    let onOpen: () -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    /// The card's height: every card of a rail stands as tall, as the home's
    /// "En cours" cards do — two lines of title, and the room of the tags and
    /// of the button kept when a volume has neither. As tall as the cover, so
    /// the cover shows whole.
    private static let height: CGFloat = 150
    private static let largeHeight: CGFloat = 210
    /// A cover's 2:3 at the card's height: whole, not cropped.
    private static let coverWidth: CGFloat = 100
    private static let largeCoverWidth: CGFloat = ReadingFeatureCard.largeCoverWidth
    /// The calendar leaf's width and its margin, kept clear by the text.
    private static let leafRoom: CGFloat = 48

    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var resolvedHeight: CGFloat { resolvedLarge ? Self.largeHeight : Self.height }
    private var resolvedCoverWidth: CGFloat { resolvedLarge ? Self.largeCoverWidth : Self.coverWidth }
    /// Between a rail of these cards and the header over it — "À venir",
    /// "Prochaines sorties": more than a shelf's, so the title does not sit
    /// against the card.
    static let headerSpacing: CGFloat = 18

    /// A card's width in a rail of `count` cards, from the width
    /// `containerRelativeFrame` hands over — the rail's own, its 20 pt content
    /// margins already taken off. Cards that all fit share it; past that, each
    /// is narrower so the next one peeks in. Never past `maxRailWidth`, whatever
    /// the screen leaves empty beside it.
    static func railWidth(_ width: CGFloat, count: Int) -> CGFloat {
        let inView = CGFloat(cardsInView(width))
        let share = count > cardsInView(width)
            ? (width - peek) / inView - railSpacing
            : (width - railSpacing * (inView - 1)) / inView
        return min(share, maxRailWidth)
    }

    /// The widest a rail's large card stands: past it, its words and its button
    /// sit at one end of a band of colour.
    static let maxRailWidth: CGFloat = 490

    /// How many cards a rail that wide shows whole: one on a phone, more on a
    /// wide screen, where a single card would stretch across the page. Never two
    /// narrower than the smallest iPhone's one, whose buttons just fit.
    static func cardsInView(_ width: CGFloat) -> Int {
        width < 640 ? 1 : max(2, Int(width / 400))
    }

    /// Between two cards of a rail.
    static let railSpacing: CGFloat = 12
    /// How much of the next card shows at the edge.
    private static let peek: CGFloat = 38

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            // The cover runs the card's full height, cropped at its foot
            // rather than letterboxed.
            Color.clear
                .frame(width: resolvedCoverWidth)
                .frame(maxHeight: .infinity)
                .overlay(alignment: .top) {
                    BookCover(
                        book: book,
                        width: resolvedCoverWidth,
                        showsAudioTag: false,
                        minHeight: resolvedHeight,
                        cornerRadius: 0
                    )
                }
                .clipped()
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                // At the card's top, clear of the calendar leaf in its corner:
                // the author and the volume's place over the title, as the
                // book hero names the saga over the book.
                Text(verbatim: place ?? "\(author) · \(String(localized: "Tome \(volume.number)"))")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.75))
                    .lineLimit(1)
                    .padding(.trailing, volume.date == nil ? 0 : Self.leafRoom)
                Text(volume.title)
                    .font(.headline)
                    .lineLimit(2)
                    .padding(.trailing, volume.date == nil ? 0 : Self.leafRoom)
                // The tags side by side under the title. A volume with none
                // keeps their room.
                ZStack(alignment: .leading) {
                    OutlinedTag(text: "0", isFrosted: false).hidden()
                    // Where they do not fit side by side (an iPhone SE at a
                    // large text size), the countdown leaves first: the
                    // calendar leaf in the corner already dates the volume.
                    // Wider than the column, they pushed the card over the
                    // next one in the rail.
                    ViewThatFits(in: .horizontal) {
                        tags(showsCountdown: true)
                        tags(showsCountdown: false)
                    }
                }
                .padding(.top, 3)
                Spacer(minLength: 8)
                // The next step at the card's foot; with no store, its room.
                ZStack(alignment: .leading) {
                    preorderButton(UnownedBookStore(url: URL(string: "https://www.amazon.fr")!, seller: .amazon))
                        .hidden()
                        .accessibilityHidden(true)
                    if let store = volume.store(isAudio: isAudio, author: author) {
                        preorderButton(store)
                    }
                }
            }
            .largerText(isOn: resolvedLarge)
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 12)
            .padding(.trailing, 12)
        }
        // One height for every card of a rail, whatever its title.
        .frame(height: resolvedHeight)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardTapTarget(Text(volume.title), action: onOpen)
        .overlay(alignment: .topTrailing) {
            if let date = volume.date {
                ReleaseDateBadge(date: date, onGlass: true)
                    .padding(10)
            }
        }
        // Dark in both schemes: a card drawn over its cover.
        .environment(\.colorScheme, .dark)
        .background {
            CoverBackdrop(url: volume.coverURL, ground: .clear)
        }
        .clipShape(.rect(cornerRadius: 18))
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("series-releases")
    }

    private func tags(showsCountdown: Bool) -> some View {
        HStack(spacing: 6) {
            if showsCountdown, let countdown = volume.date.flatMap({ ReleaseDateText.countdown($0) }) {
                OutlinedTag(text: countdown, isFrosted: false)
            }
            if isAudio {
                OutlinedTag(text: String(localized: "Audio"), isFrosted: false)
            }
            if let language, language.isForeign {
                OutlinedTag(text: language.code, isFrosted: false)
                    .accessibilityLabel(Text(language.label))
            }
            if isAwaited {
                Image(systemName: "binoculars")
                    .font(.footnote.weight(.semibold))
                    .accessibilityLabel(Text("Suivi"))
            }
            if let announcer = volume.release.announcer {
                // Cut short before it costs the countdown its place.
                AnnouncerName(name: announcer)
                    .frame(idealWidth: 48, maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    private var book: Book {
        Book(
            id: "release-\(volume.number)",
            title: volume.title,
            authors: [author],
            format: isAudio ? .audiobook : .book,
            coverURL: volume.coverURL,
            status: .toRead
        )
    }

    private func preorderButton(_ store: UnownedBookStore) -> some View {
        Link(destination: store.url) {
            StoreButtonLabel(seller: store.seller, logo: CGSize(width: 20, height: 12), spacing: 6)
                .font(.caption.weight(.semibold))
        }
        .buttonStyle(.actionPrimary)
        .controlSize(.small)
        .accessibilityIdentifier("series-release-preorder")
    }
}

extension DiscoveredVolume {
    /// Where the volume is ordered: its recording on Audible for a saga
    /// heard, once Audible confirmed it, Amazon for anything else, and while
    /// that store does not sell it, the seller its release names.
    func store(isAudio: Bool, author: String) -> UnownedBookStore? {
        let known = isAudio
            ? audibleURL.map { UnownedBookStore(url: $0, seller: .audible) }
            : amazonURL(author: author).map { UnownedBookStore(url: $0, seller: .amazon) }
        return known ?? release.seller.map { UnownedBookStore(url: $0.url, seller: .named($0.name)) }
    }

    /// Where the volume can be ordered on amazon.fr, tagged, as the server's
    /// `amazonUrlOf` builds a book's: the printed edition's page when its
    /// ISBN has an ISBN-10, else a search on its ISBN, which lands on it. Nil
    /// while no ISBN is known: a search on its title could list anything.
    func amazonURL(author: String) -> URL? {
        let tag = "polyforms09-21"
        guard let isbn13 else { return nil }
        if let isbn10 = Self.isbn10(of: isbn13) {
            return URL(string: "https://www.amazon.fr/dp/\(isbn10)?tag=\(tag)")
        }
        var components = URLComponents(string: "https://www.amazon.fr/s")
        components?.queryItems = [
            URLQueryItem(name: "k", value: isbn13),
            URLQueryItem(name: "tag", value: tag),
        ]
        return components?.url
    }

    /// A 979 ISBN has no ISBN-10, the form Amazon's product pages answer to.
    private static func isbn10(of isbn13: String) -> String? {
        guard isbn13.count == 13, isbn13.hasPrefix("978") else { return nil }
        let body = isbn13.dropFirst(3).prefix(9)
        let digits = body.compactMap { $0.wholeNumberValue }
        guard digits.count == 9 else { return nil }
        let sum = digits.enumerated().reduce(0) { $0 + $1.element * (10 - $1.offset) }
        let check = (11 - sum % 11) % 11
        return String(body) + (check == 10 ? "X" : String(check))
    }
}

#Preview {
    SeriesReleaseCard(
        volume: DiscoveredVolume(
            number: 7,
            title: "Red God",
            date: Calendar.current.date(byAdding: .day, value: 10, to: .now)!
                .formatted(.iso8601.year().month().day()),
            isbn13: "9782017227311",
            coverURL: nil
        ),
        author: "Pierce Brown",
        isAudio: false
    ) {}
    .padding()
}
