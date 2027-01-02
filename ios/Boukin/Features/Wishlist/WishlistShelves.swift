import Foundation

/// Where a book of the wishlist came from, as the "Livres" page's menu narrows
/// it and its covers say it: the wish's origin, or for an edition
/// awaited, the page it was awaited from — the reader's own shelf, a friend's,
/// a scan.
enum WishlistSource: String, CaseIterable, Identifiable, Sendable {
    case library, friend, discovery, award, author, scan, goodreads

    var id: String { rawValue }

    var label: String {
        switch self {
        case .library: String(localized: "Bibliothèque")
        case .friend: String(localized: "Amis")
        case .discovery: String(localized: "Découvertes")
        case .award: String(localized: "Primés")
        case .author: String(localized: "Auteurs")
        case .scan: String(localized: "Scans")
        case .goodreads: "Goodreads"
        }
    }

    /// Where one book came onto the list, in a word or two: what VoiceOver
    /// reads beside a cover of the "Livres" mosaic, whose foot may say the
    /// genre instead, and what a wish's page says it came from. A scan of what
    /// was shared to the app says the network, "TikTok", else "Partagé".
    func caption(award: String? = nil, sharedOn: SocialPlatform? = nil) -> String {
        switch self {
        case .library: String(localized: "Bibliothèque")
        case .friend: String(localized: "Un ami")
        case .discovery: String(localized: "Découverte")
        case .award: award ?? String(localized: "Primé")
        case .author: String(localized: "Auteur")
        case .scan:
            if let sharedOn { sharedOn.name ?? String(localized: "Partagé") } else { String(localized: "Scanné") }
        case .goodreads: "Goodreads"
        }
    }
}

extension Wish {
    /// Where it came onto the list, as its source words it for one book.
    var sourceCaption: String {
        origin.source.caption(award: origin == .award ? originLabel : nil, sharedOn: sharedOn)
    }
}

extension Wish.Origin {
    var source: WishlistSource {
        switch self {
        case .friend: .friend
        case .discovery: .discovery
        case .award: .award
        case .author: .author
        case .scan: .scan
        case .goodreads: .goodreads
        }
    }
}

extension WishlistEntry {
    var source: WishlistSource {
        switch self {
        case let .wish(wish): wish.origin.source
        case let .edition(edition): edition.source
        }
    }

    /// Drawn as the shelves draw a book.
    var cover: Book {
        switch self {
        case let .wish(wish): wish.cover
        case let .edition(edition): edition.cover
        }
    }

    var genre: BookGenre? {
        switch self {
        case let .wish(wish): wish.genre
        case let .edition(edition): edition.genre
        }
    }

    /// Who recommended it — a friend, or the account that posted the
    /// screenshot it was scanned from —: what "Conseillés" and the "Livres"
    /// page sorted by "Conseillé par" go by.
    var recommendedBy: String? {
        let name = switch self {
        case let .wish(wish): wish.recommendedBy
        case let .edition(edition): edition.recommendedBy
        }
        guard let name = name?.trimmingCharacters(in: .whitespaces), !name.isEmpty else { return nil }
        return name
    }

    /// Whom the reader named, or the account that posted the screenshot it was
    /// scanned from: whose page its section of "Conseillé par" opens. Nil for
    /// the friend it was seen at, who has a page of their own.
    var postedBy: String? {
        switch self {
        case let .wish(wish): wish.recommender?.accountName == nil ? nil : recommendedBy
        case let .edition(edition): edition.recommender?.accountName == nil ? nil : recommendedBy
        }
    }

    /// The saga it belongs to, by name: what the "Séries" page groups by.
    var seriesName: String? {
        switch self {
        case let .wish(wish): wish.seriesName
        case let .edition(edition): edition.release.series?.name
        }
    }

    /// At its foot in one rail of the list — since when it can be had or was
    /// added —, and in the "Livres" mosaic under its own way in: what that way
    /// in wants to know of it, the friend, the award, the author, else the
    /// genre. An edition announced says its release day everywhere, in plain
    /// white like every foot; one not to be had yet says what its neighbours
    /// say, the grey telling the rest.
    func foot(in rail: WishlistRail, now: Date = .now, calendar: Calendar = .current) -> WishlistFoot {
        if case let .edition(edition) = self, let date = edition.announcedDate {
            return WishlistFoot(text: ReleaseDateText.short(date))
        }
        let listedDay = listedAt.map { $0.formatted(.dateTime.day().month(.abbreviated)) } ?? ""
        let text: String = switch rail {
        case .availability(.available): hadSince.map { PosterLabel.since($0, now: now, calendar: calendar) } ?? listedDay
        case .availability: addedAt.map { PosterLabel.added($0, now: now, calendar: calendar) } ?? listedDay
        case .recommended, .recommender: genre?.shortLabel ?? listedDay
        case .source(.friend): friendName.map(PileSection.firstName) ?? listedDay
        case .source(.award): awardName ?? listedDay
        case .source(.author): authors.first.map { NewsPersonTile.shortName($0) } ?? listedDay
        case .source(.library), .source(.discovery), .source(.scan), .source(.goodreads): genre?.shortLabel ?? listedDay
        }
        return WishlistFoot(text: text)
    }

    /// A recommender as a cover's foot has room for: an account's handle
    /// whole, "@lecturesdelea", a friend by their first name.
    static func recommenderLabel(_ name: String) -> String {
        name.hasPrefix("@") ? name : PileSection.firstName(name)
    }

    /// Since when the reader could have it: the day an edition came out for
    /// them, the day a book was wished for, which was always to be had.
    var hadSince: Date? {
        if case let .edition(edition) = self { return edition.availableSince ?? edition.addedAt }
        return addedAt
    }

    /// What files a dated edition by its release: a month or a year alone
    /// comes after every day it holds.
    var releaseOrder: String {
        guard case let .edition(edition) = self, let date = edition.date else { return "~" }
        return date + "~"
    }

    /// The day it went on the list: wished for, or awaited.
    private var listedAt: Date? {
        switch self {
        case let .wish(wish): wish.wishedAt
        case let .edition(edition): edition.awaitedAt
        }
    }

    /// The friend it came from, whole name.
    private var friendName: String? {
        switch self {
        case let .wish(wish): wish.origin == .friend ? wish.originLabel : nil
        case let .edition(edition): edition.recommendedBy
        }
    }

    /// The award it won, as "Hugo 2022": kept for a wish only. A wish made
    /// before the year was kept holds the award's whole name, "Prix Hugo",
    /// shortened to "Hugo" to fit the foot.
    private var awardName: String? {
        guard case let .wish(wish) = self, wish.origin == .award, let label = wish.originLabel else { return nil }
        return LiteraryAward.allCases.first { $0.name == label }?.shortName ?? label
    }

    private var authors: [String] {
        switch self {
        case let .wish(wish): wish.authors
        case let .edition(edition): edition.authors
        }
    }

    /// At its foot in the "Livres" mosaic: what its own way in says, whatever
    /// the page is narrowed to.
    var mosaicFoot: WishlistFoot { foot(in: .source(source)) }

    /// At its foot in the home's rail, which no header sorts by way in: where
    /// it came from, "Camille", "Découverte", "Bibliothèque" — an edition
    /// announced says its day instead.
    var homeFoot: String {
        switch self {
        case let .wish(wish): return wish.originCaption
        case let .edition(edition):
            if let date = edition.announcedDate { return ReleaseDateText.short(date) }
            if edition.source == .friend, let friend = edition.recommendedBy { return friend }
            return edition.sourceCaption
        }
    }

    /// An edition awaited with no day to come out on: drawn greyed, as a
    /// volume a series still lacks. One dated stays bright under its day.
    var isUnavailable: Bool {
        if case let .edition(edition) = self { return edition.isUnavailable }
        return false
    }

    /// Whether it can be had: the page's sections, and what a header or
    /// "Disponibles" narrows "Livres" to. A wish always can.
    var availability: WishlistAvailability {
        guard case let .edition(edition) = self else { return .available }
        return edition.availability
    }
}

extension AwaitedEdition {
    /// Where it was awaited from: the origin the server kept, as a wish's
    /// files it — a friend's shelf, Découvrir, an award, an author, a scan —,
    /// else the reader's own shelf, or a scan for a book on none awaited
    /// before origins were kept.
    var source: WishlistSource {
        if let origin { return origin.source }
        if recommendedBy != nil, recommendation?.recommenderName == nil { return .friend }
        return bookId == nil ? .scan : .library
    }

    /// Where it was awaited from, as its source words it for one book.
    var sourceCaption: String { source.caption(sharedOn: sharedOn) }

    var availability: WishlistAvailability {
        if state == .available { return .available }
        return announcedDate == nil ? .undated : .dated
    }

    /// Not out and not dated: nothing to get, no day to wait for.
    var isUnavailable: Bool { availability == .undated }

    /// Where it stands while it is not out, as VoiceOver reads it beside a
    /// cover: the day it comes, or that it cannot be had — never the
    /// language it is awaited in. Out, nothing: being out is what a wish
    /// normally is.
    var wishlistCaption: String? {
        guard state != .available else { return nil }
        return announcedDate.map(ReleaseDateText.short) ?? String(localized: "Indisponible")
    }
}

/// Whether a book of the wishlist can be had: what the page is cut by.
enum WishlistAvailability: String, CaseIterable, Sendable {
    /// Out, or a book wished for.
    case available
    /// Announced for a day.
    case dated
    /// Neither out nor dated.
    case undated

    /// Its section's title, and the chip "Livres" wears when opened from it.
    var label: String {
        switch self {
        case .available: String(localized: "Disponibles")
        case .dated: String(localized: "À paraître")
        case .undated: String(localized: "Pas encore sortis")
        }
    }
}

/// A rail of the wishlist page, which decides what a cover's foot says.
enum WishlistRail: Hashable, Sendable {
    /// What can be had, since when; what is announced, its day; what is not
    /// out, since when it is on the list.
    case availability(WishlistAvailability)
    /// "Conseillés": the recommender in a pill across the top, the genre at
    /// the foot.
    case recommended
    /// A recommender's section of "Livres" sorted by "Conseillé par": the
    /// header names them, the foot says the genre.
    case recommender
    /// One way in, as a cover of the "Livres" mosaic says it.
    case source(WishlistSource)
}

/// What a cover of the wishlist says at its foot.
struct WishlistFoot: Hashable, Sendable {
    let text: String
}

/// A saga of the wishlist: the books wished for or awaited in it.
struct WishlistSeries: Identifiable, Hashable {
    let name: String
    let entries: [WishlistEntry]
    var id: String { name }

    /// Drawn with its first cover, as a saga always is.
    var progress: Dashboard.SeriesProgress {
        let books = entries.map(\.cover)
        let languages = Set(books.compactMap(\.language))
        return Dashboard.SeriesProgress(
            id: "wishlist-\(name)",
            name: name,
            isAudio: books.allSatisfy { $0.format == .audiobook },
            language: languages.count == 1 ? languages.first : nil,
            readCount: 0,
            totalCount: 0,
            coverURL: books.lazy.compactMap(\.coverURL).first
        )
    }

    /// "2 envies", under its name.
    var countLine: String {
        entries.count == 1 ? String(localized: "1 envie") : String(localized: "\(entries.count) envies")
    }
}

/// One section of the "Livres" page: the books added in one month, or
/// those one person recommended.
struct WishlistMonth: Identifiable, Hashable {
    let title: String
    let entries: [WishlistEntry]
    /// What its covers say at their foot; nil, what their way in says.
    var rail: WishlistRail? = nil
    /// The account whose influencer page the section's title opens: a
    /// recommender met on a screenshot. Nil draws a plain title.
    var account: String? = nil
    var id: String { title }
}

/// How the "Livres" page orders the list: by the day each book came onto
/// it, or under whoever recommended it.
enum WishlistOrder: String, CaseIterable, Identifiable, Sendable {
    case added, recommender

    var id: String { rawValue }

    var label: String {
        switch self {
        case .added: String(localized: "Date d’ajout")
        case .recommender: String(localized: "Conseillé par")
        }
    }
}

extension Wishlist {
    /// Every cover of the list, the latest added first.
    var entries: [WishlistEntry] {
        (wishes.map(WishlistEntry.wish) + awaited.map(WishlistEntry.edition))
            .sorted { ($0.addedAt ?? .distantPast) > ($1.addedAt ?? .distantPast) }
    }

    /// The ways the list's books came onto it, in the menu's order.
    var sources: [WishlistSource] {
        let held = Set(entries.map(\.source))
        return WishlistSource.allCases.filter(held.contains)
    }

    /// The list narrowed to one way in; nil keeps every one.
    func narrowed(source: WishlistSource?) -> Wishlist {
        guard let source else { return self }
        return Wishlist(
            wishes: wishes.filter { $0.origin.source == source },
            awaited: awaited.filter { $0.source == source }
        )
    }

    /// The list narrowed to what can be had now, what is announced or what is
    /// not out; nil keeps it whole.
    func narrowed(availability: WishlistAvailability?) -> Wishlist {
        guard let availability else { return self }
        return Wishlist(
            wishes: availability == .available ? wishes : [],
            awaited: awaited.filter { $0.availability == availability }
        )
    }

    /// How many covers a rail of the page holds at most: its header opens
    /// the rest.
    static let railLimit = 20

    /// One section of the page: what the reader could have last first, what
    /// comes soonest first, what is not out the latest added first.
    func rail(_ availability: WishlistAvailability) -> [WishlistEntry] {
        let entries = narrowed(availability: availability).entries
        let ordered = switch availability {
        case .available: entries.sorted { ($0.hadSince ?? .distantPast) > ($1.hadSince ?? .distantPast) }
        case .dated: entries.sorted { $0.releaseOrder < $1.releaseOrder }
        case .undated: entries
        }
        return Array(ordered.prefix(Self.railLimit))
    }

    /// "Conseillés" on the page, the latest added first.
    var recommendedRail: [WishlistEntry] { Array(recommended.prefix(Self.railLimit)) }

    /// The list narrowed to one saga.
    func narrowed(series name: String) -> Wishlist {
        Wishlist(
            wishes: wishes.filter { $0.seriesName == name },
            awaited: awaited.filter { $0.release.series?.name == name }
        )
    }

    /// The books someone recommended, the latest added first.
    var recommended: [WishlistEntry] {
        entries.filter { $0.recommendedBy != nil }
    }

    /// The covers under whoever recommended them, the one recommended to
    /// last first, each the latest added first; the rest last under "Sans
    /// conseil", saying what their way in says.
    func recommenders() -> [WishlistMonth] {
        var sections: [(name: String, entries: [WishlistEntry])] = []
        var rest: [WishlistEntry] = []
        for entry in entries {
            guard let name = entry.recommendedBy else { rest.append(entry); continue }
            if let index = sections.firstIndex(where: { $0.name == name }) {
                sections[index].entries.append(entry)
            } else {
                sections.append((name, [entry]))
            }
        }
        var result = sections.map { section in
            WishlistMonth(
                title: section.name,
                entries: section.entries,
                rail: .recommender,
                account: section.entries.contains { $0.postedBy != nil } ? section.name : nil
            )
        }
        if !rest.isEmpty { result.append(WishlistMonth(title: String(localized: "Sans conseil"), entries: rest)) }
        return result
    }

    /// The covers as the "Livres" page orders them.
    func sections(by order: WishlistOrder) -> [WishlistMonth] {
        switch order {
        case .added: months()
        case .recommender: recommenders()
        }
    }

    /// The sagas on the list, alphabetical.
    var series: [WishlistSeries] {
        Dictionary(grouping: entries.filter { $0.seriesName != nil }) { $0.seriesName ?? "" }
            .map { WishlistSeries(name: $0.key, entries: $0.value) }
            .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    /// The covers by month added, the latest first; those with no date
    /// last. One not to be had yet keeps its place and is greyed:
    /// "Disponibles" is what leaves it out.
    func months(calendar: Calendar = .current) -> [WishlistMonth] {
        var months: [(month: ShelfMonth?, title: String, entries: [WishlistEntry])] = []
        for entry in entries {
            let month = entry.addedAt.map { ShelfMonth($0, calendar: calendar) }
            if let last = months.indices.last, months[last].month == month {
                months[last].entries.append(entry)
            } else {
                let title = entry.addedAt.map {
                    $0.formatted(.dateTime.month(.wide).year()).capitalized(with: .current)
                } ?? String(localized: "Plus ancien")
                months.append((month, title, [entry]))
            }
        }
        return months.map { WishlistMonth(title: $0.title, entries: $0.entries) }
    }
}
