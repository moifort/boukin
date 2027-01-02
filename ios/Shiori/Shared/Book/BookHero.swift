import SwiftUI

/// The top of a book's page, as the TV app opens a film: the cover large over
/// its own colours, which melt into the page well past the hero, and beside it
/// the text as the home's "En cours" card sets it — the format in outlined
/// tags, then the saga over the title, as the TV app names the show over the
/// episode, the author and who reads a recording, then where the reader stands
/// and how long the book runs, and how much of a recording is left on a small
/// bar — then the page's actions on Liquid Glass. The genre and the year are
/// left to the facts under it. The ground runs up under the toolbar, whose
/// glass buttons float over it; the text is drawn in the dark appearance
/// whatever the device's, since it sits on a darkened image either way.
struct BookHero<Actions: View>: View {
    let book: Book
    /// Where the reader stands, first on the detail line: "depuis 3j" on the
    /// reader's own page, "Pas encore paru" on a volume to come.
    var state: BookState?
    /// Where the edition stands, as a word in an outlined tag before the
    /// format's: "Pas annoncé" while nothing is.
    var stateTag: String? = nil
    /// Who publishes a release to come or just out, in an outlined tag after
    /// the format's. Nil on every other page: the facts say it.
    var publisherTag: String? = nil
    /// Why nothing sells a recording that is out, in an outlined tag after the
    /// publisher's: "Pas sur Audible".
    var storeTag: String? = nil
    /// The reader awaits an edition of it: "Guetté" joins the tags. Off where
    /// the page's own "Guetter" already says what is awaited.
    var isAwaited = false
    /// How long the book runs on the detail line — pages, or a recording's
    /// hours. Off where the facts under the hero say it and nothing else does.
    var showsLength = true
    /// Opens an author's page from the author line, a chevron after it. Nil
    /// leaves it to the screen's `openBookPerson`, and draws the line alone
    /// where there is none or the book came without its authors' keys.
    var onOpenAuthor: ((AuthorDestination) -> Void)? = nil
    /// Opens a narrator's page from the "Lu par" line, as the author line
    /// opens an author's, nil included.
    var onOpenNarrator: ((NarratorDestination) -> Void)? = nil
    /// Explicit cover width; nil follows the device — 108 pt on a phone, 200 pt on an iPad.
    var coverWidth: CGFloat? = nil
    /// Larger cover and text, with actions beside the cover on an iPad; nil follows the device.
    var isLarge: Bool? = nil
    /// The day a book to come is out, or one just out came out, as a calendar leaf on glass in the
    /// corner level with the cover's top, as the saga's release card pins it.
    var releaseDate: String? = nil
    /// How long is left until then — "2 mois", "20 jours" — tagged on the
    /// detail line after the format, as the format is.
    var countdown: String? = nil
    /// Opens the page sheet from the "page 214 · 32%" line. Nil draws the
    /// line alone.
    var onOpenProgress: (() -> Void)? = nil
    /// Set over the title, above the saga: a prize between its laurels.
    var overTitle: AnyView? = nil
    /// What the reader decided of it, in words under the detail line —
    /// "Pas intéressé" — while the button under says what a tap does.
    var status: HeroStatus? = nil
    /// Turned down by the reader: the cover and its colours turn black and
    /// white, as a saga set aside does.
    var isSetAside = false
    /// An Audible title kept on the iPhone: "Téléchargé" joins the tags. The
    /// player itself never says so, and nothing tells a title still on its
    /// way.
    var isDownloaded = false
    /// Drawn beside the hero, over the same colours: an iPad's discovery page
    /// sets there why the book was chosen.
    var aside: AnyView? = nil
    @ViewBuilder var actions: Actions

    /// The text's height and the cover's, to tell whether the text climbs
    /// past the calendar leaf.
    @State private var identityHeight: CGFloat = 0
    @Environment(\.communityRatingSource) private var communityRatingSource
    /// Set by the screen of a book the reader does not hold.
    @Environment(\.openBookPerson) private var openBookPerson
    @Environment(\.horizontalSizeClass) private var sizeClass
    /// What the source answered for a book its record does not rate yet.
    @State private var lookedUpRating: CommunityRating?
    @State private var coverHeight: CGFloat = 0
    /// The page's width, to decide whether `aside` stands beside or under the hero.
    @State private var heroWidth: CGFloat = 0

    static var phoneCoverWidth: CGFloat { 108 }
    static var tabletCoverWidth: CGFloat { 200 }

    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var resolvedCoverWidth: CGFloat {
        coverWidth ?? (resolvedLarge ? Self.tabletCoverWidth : Self.phoneCoverWidth)
    }
    /// Side by side once a wide screen leaves enough room for the enlarged cover,
    /// its text and the reason card; narrower upright iPads stack the card below.
    private var asideStandsBeside: Bool {
        guard aside != nil else { return false }
        return !resolvedLarge || heroWidth == 0 || heroWidth >= 840
    }

    /// The calendar leaf's side and the gap the text keeps from it.
    private static var leafRoom: CGFloat { 48 + 10 }

    /// How tall the fade into the page is: long and eased, so the colours
    /// melt into the page rather than stop at a line under the buttons.
    private static var fadeHeight: CGFloat { 320 }
    /// How far the backdrop runs on under the hero, behind the first block:
    /// the fade's lower half, so the buttons still sit on the colours.
    private static var fadeOverhang: CGFloat { 170 }

    var body: some View {
        Group {
            if let aside {
                if asideStandsBeside {
                    HStack(alignment: .top, spacing: 24) {
                        column.frame(maxWidth: .infinity, alignment: .leading)
                        aside.frame(maxWidth: resolvedLarge ? 420 : .infinity)
                    }
                } else {
                    VStack(alignment: .leading, spacing: 20) {
                        column
                        aside
                    }
                }
            } else {
                column
            }
        }
        .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
        .onGeometryChange(for: CGFloat.self, of: \.size.width) { heroWidth = $0 }
        .padding(.horizontal, 20)
        .padding(.top, 12)
        .padding(.bottom, 28)
        .background {
            CoverBackdrop(url: book.coverURL, fadeHeight: Self.fadeHeight, tint: book.coverGround)
                .saturation(isSetAside ? 0 : 1)
                .animation(.setAside, value: isSetAside)
                // Up under the bars, the toolbar's glass floating over it,
                // and on under the first block, which draws over it.
                .padding(.top, -400)
                .padding(.bottom, -Self.fadeOverhang)
        }
    }

    @ViewBuilder private var column: some View {
        if resolvedLarge {
            HStack(alignment: .top, spacing: 28) {
                cover
                VStack(alignment: .leading, spacing: 0) {
                    identity
                        .largerText()
                        .onGeometryChange(for: CGFloat.self, of: \.size.height) { identityHeight = $0 }
                    if Actions.self != EmptyView.self {
                        Spacer(minLength: 18)
                        actions
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
            // As tall as its tallest side, so the column fills the cover's height.
            .fixedSize(horizontal: false, vertical: true)
            .overlay(alignment: .topTrailing) {
                if let releaseDate {
                    ReleaseDateBadge(date: releaseDate, onGlass: true)
                        .font(.body)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .bottom, spacing: 16) {
                    cover
                    identity
                        .onGeometryChange(for: CGFloat.self, of: \.size.height) { identityHeight = $0 }
                }
                // In the corner over the text, level with the cover's top: the
                // day a book to come is out.
                .overlay(alignment: .topTrailing) {
                    if let releaseDate {
                        ReleaseDateBadge(date: releaseDate, onGlass: true)
                            .font(.body)
                    }
                }
                actions
            }
        }
    }

    private var cover: some View {
        // No format badge: the outlined tags over the saga say it.
        BookCover(book: book, width: resolvedCoverWidth, showsAudioTag: false)
            .saturation(isSetAside ? 0 : 1)
            .animation(.setAside, value: isSetAside)
            .shadow(color: .black.opacity(0.45), radius: 16, y: 10)
            .accessibilityHidden(true)
            .onGeometryChange(for: CGFloat.self, of: \.size.height) { coverHeight = $0 }
    }

    private var identity: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let overTitle {
                overTitle.padding(.bottom, 6)
            }
            tags
            if let series = book.series {
                // The saga's name gives way before the volume's number does.
                HStack(spacing: 4) {
                    Text(series.name)
                        .layoutPriority(-1)
                    if let volume = series.volume {
                        Text(verbatim: "· \(String(localized: "Tome \(volume)"))")
                    }
                }
                .font(.subheadline)
                .foregroundStyle(Color.primary.opacity(0.8))
                .lineLimit(1)
                .padding(.trailing, besideLeaf)
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("book-saga-line")
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(book.title)
                    .font(.title2.weight(.bold))
                    .lineLimit(4)
                    .minimumScaleFactor(0.8)
            }
            .foregroundStyle(Color.primary)
            .padding(.trailing, besideLeaf)
            BookAuthorLine(book: book, onOpen: onOpenAuthor ?? openBookPerson.map { open in { open(.author($0)) } })
            BookNarratorLine(book: book, onOpen: onOpenNarrator ?? openBookPerson.map { open in { open(.narrator($0)) } })
            communityLine
            detailLine
                .padding(.top, 5)
            if let status {
                StatusPill(text: status.text, systemImage: status.systemImage)
                    .padding(.top, 8)
                    .accessibilityIdentifier("book-status-pill")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task(id: CommunityRatingAsk(book: book)) { await lookUpCommunityRating() }
        .copyable([
            CopyableValue(title: "Copier le titre", value: book.title),
            CopyableValue(title: "Copier l'auteur", value: book.authors.joined(separator: ", ")),
            CopyableValue(title: "Copier le lecteur", value: book.narratorLine ?? ""),
        ])
    }

    /// Room kept for the calendar leaf beside the saga line and the title,
    /// once the text runs taller than the cover leaves under the leaf: it
    /// climbs beside it rather than under it. On an iPad the text starts at
    /// the cover's top, level with the leaf.
    private var besideLeaf: CGFloat {
        guard releaseDate != nil else { return 0 }
        if resolvedLarge { return Self.leafRoom }
        return identityHeight > coverHeight - Self.leafRoom ? Self.leafRoom : 0
    }

    /// What readers make of the book, under who wrote and who reads it: the
    /// stars as a row draws them, then the average and how many rated it.
    @ViewBuilder private var communityLine: some View {
        if let rating = book.shownCommunityRating ?? lookedUpRating {
            CommunityRatingLine(rating: rating)
                .padding(.top, 2)
                .transition(.opacity)
        }
    }

    /// Asks what readers make of a book its record does not rate yet. Set on
    /// the column, never on the line: a line not drawn yet is no view, and a
    /// task on it would never start.
    private func lookUpCommunityRating() async {
        guard book.shownCommunityRating == nil, let communityRatingSource else { return }
        lookedUpRating = nil
        let rating = await communityRatingSource(book)
        guard !Task.isCancelled else { return }
        withAnimation(.smooth) { lookedUpRating = rating }
    }

    /// What the edition is, in outlined tags over the saga: only a foreign
    /// edition and a recording are tagged, paper in the phone's language being
    /// what a book is taken to be, the house that brings out a release, and a
    /// recording kept on the iPhone. Then what the reader decided of it, a
    /// symbol before the word: kept out of the shared libraries, an edition
    /// awaited. Words only, never a button: the "…" changes them. Clear over
    /// the hero's colours: no glass behind the words.
    @ViewBuilder private var tags: some View {
        let cover = CoverTags(book: book, isFrosted: false)
        if !cover.isEmpty || publisherTag != nil || storeTag != nil || isDownloaded || book.hidden || isAwaited {
            // On a second line where the leaf leaves no room.
            PillFlow(spacing: 6, lineSpacing: 4) {
                if !cover.isEmpty { cover }
                if let publisherTag {
                    OutlinedTag(text: publisherTag, isFrosted: false, truncates: true)
                        .accessibilityLabel(Text(verbatim: "\(String(localized: "Éditeur")), \(publisherTag)"))
                        .accessibilityIdentifier("book-publisher-tag")
                        .transition(.opacity)
                }
                if let storeTag {
                    OutlinedTag(text: storeTag, isFrosted: false)
                        .accessibilityIdentifier("book-store-tag")
                }
                if isDownloaded {
                    OutlinedTag(text: String(localized: "Téléchargé"), isFrosted: false, trailingSystemImage: "arrow.down")
                        .accessibilityIdentifier("book-downloaded-tag")
                }
                if book.hidden {
                    OutlinedTag(text: String(localized: "Non partagé"), isFrosted: false, systemImage: "eye.slash")
                        .accessibilityIdentifier("book-hidden-tag")
                }
                if isAwaited {
                    OutlinedTag(text: String(localized: "Guetté"), isFrosted: false, systemImage: "binoculars.fill")
                        .accessibilityIdentifier("book-awaited-tag")
                }
            }
            .padding(.trailing, besideLeaf)
            .padding(.bottom, 3)
        }
    }

    /// Where the reader stands and how long the book runs, as the home's card
    /// says it — "depuis 3j · 16h09" — with the format in an outlined tag, as
    /// the TV app tags a film "4K", then a recording's time left on its bar.
    @ViewBuilder private var detailLine: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                let line = details
                if !line.isEmpty {
                    Text(line)
                        .font(.caption)
                        .foregroundStyle(Color.primary.opacity(0.75))
                        .lineLimit(2)
                        .accessibilityIdentifier("book-state")
                }
                if let stateTag {
                    OutlinedTag(text: stateTag, isFrosted: false)
                        .accessibilityIdentifier("book-state-tag")
                }
                if let countdown {
                    OutlinedTag(text: countdown, isFrosted: false)
                        .accessibilityLabel(Text("Dans \(countdown)"))
                        .accessibilityIdentifier("book-countdown")
                }
            }
            // Only while the book is under way, or where it was given up: a
            // finished one has nothing left.
            if let progress = book.unfinishedListeningProgress {
                ListeningProgressLine(progress: progress, durationMinutes: book.durationMinutes, ink: .primary)
            }
            // Always there, so the first page recorded rises off it too.
            ReadingPageLine(page: book.unfinishedReadingPage, pageCount: book.pageCount, ink: .primary, onOpen: onOpenProgress)
        }
    }

    private var details: String {
        var parts: [String] = []
        if let state { parts.append(state.text) }
        if showsLength {
            if let duration = book.durationLabel {
                parts.append(duration)
            } else if let pages = book.pageCount {
                parts.append(String(localized: "\(pages) pages"))
            }
        }
        return parts.joined(separator: " · ")
    }

}

extension BookHero where Actions == EmptyView {
    init(book: Book, state: BookState? = nil, isAwaited: Bool = false, coverWidth: CGFloat? = nil) {
        self.init(book: book, state: state, isAwaited: isAwaited, coverWidth: coverWidth) { EmptyView() }
    }
}

extension BookState {
    /// Where the reader's own copy stands, as the home's card says it, the
    /// in days, then weeks, months and years as the covers count them: "à lire
    /// depuis 6j", "à lire depuis 2 ans", "depuis 3 sem.", "lu le 3 oct.",
    /// "lu en 2025". The colour is the status's, for whoever draws it.
    static func reading(of book: Book) -> BookState {
        let tint = book.status.tint
        switch book.status {
        case .toRead:
            if book.forthcoming { return .forthcoming }
            guard let added = book.addedAt else { return BookState(text: book.status.label.lowercased(), tint: tint) }
            return BookState(text: PosterLabel.toReadSince(added, now: .now), tint: tint)
        case .reading:
            guard let started = book.startedAt else { return BookState(text: book.status.label.lowercased(), tint: tint) }
            let opened = started.daysAgo() == 0
                ? String(localized: "commencé aujourd'hui")
                : PosterLabel.open(started, now: .now)
            return BookState(text: opened, tint: tint)
        case .read:
            guard let finished = book.finishedAt else { return BookState(text: book.status.label.lowercased(), tint: tint) }
            return BookState(text: PosterLabel.readOn(finished, now: .now), tint: tint)
        case .dropped:
            return BookState(text: book.status.label.lowercased(), tint: tint)
        }
    }
}

#Preview("Reading") {
    ScrollView {
        BookHero(book: .preview, state: .reading(of: .preview)) {
            HStack {
                Button("Marquer lu", systemImage: "checkmark") {}
                    .buttonStyle(.actionPrimary)
                Button("Noter", systemImage: "star") {}
                    .buttonStyle(.actionGlass)
            }
        }
    }
    .background(Color(.systemGroupedBackground))
}

#Preview("No cover") {
    ScrollView {
        BookHero(book: .previewFromShelf, state: .reading(of: .previewFromShelf))
    }
}

#Preview("Announced, long publisher") {
    var book = Book.preview
    book.format = .audiobook
    return ScrollView {
        BookHero(
            book: book, publisherTag: "Les Éditions du Livre de Poche Jeunesse", storeTag: "Pas sur Audible",
            releaseDate: "2099-12-18", countdown: "1 mois"
        ) { EmptyView() }
    }
}

#Preview("Downloaded audiobook") {
    var book = Book.preview
    book.format = .audiobook
    return ScrollView {
        BookHero(book: book, state: .reading(of: book), isDownloaded: true) { EmptyView() }
    }
}
