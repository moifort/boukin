import SwiftUI

/// Everything the Découvrir page can ask for.
enum NewsAction {
    /// A card's book, on the page the rest of the app opens it on.
    case open(NewsCard)
    /// "Envies": the card's book onto the wish list.
    case wish(NewsCard, ReleaseFormat)
    /// "Dans vos envies" tapped again: off the wish list.
    case unwish(NewsCard)
    /// "Pas intéressé" on a discovery or a prize: black and white.
    case dismiss(NewsCard)
    /// The eye pressed again: in colour again.
    case reconsider(NewsCard)
    /// Turned down and not taken back in time: the card leaves.
    case hide(NewsCard)
    /// A card's capsule pressed: what its "+ Ajouter" did is taken back.
    case undo(NewsCard, isWished: Bool)
    /// The "+" of a large card: onto the pile or among the books read, in
    /// the format given.
    /// `hidden`: « Ne pas partager » was ticked in the menu.
    case add(NewsCard, CopiedStatus, BookFormat, hidden: Bool)
    /// The "+" of a large card: the edition in the phone's language awaited.
    case awaitEdition(NewsCard, ReleaseFormat)
    /// The "+" of a large card: the story known already, no book of it kept.
    case known(NewsCard, KnownAs)
    /// A rail's title: the Library view that answers it, already filtered —
    /// "Séries suivies ›" the series, "Auteurs préférés ›" and "Narrateurs
    /// préférés ›" the hearted ones, "Liste d'envies ›" the wish list.
    case openLibrary(LibraryDestination)
    /// A large card's pill: the friend on the Amis tab, alone, or the
    /// author's or the narrator's page.
    case openPerson(NewsPersonTarget)
    /// A heart given, or taken back, on a portrait of "Auteurs préférés" or
    /// "Narrateurs préférés" while they have none.
    case heart(PersonToHeart, Bool)
    case refresh
}

/// The Découvrir tab, pure: only books the reader does not hold yet. What
/// the follows announce, "Sorties à venir", each day in a leaf on its cover;
/// the year's prizes, one winner a page; what the friends liked; the new
/// books of the favourite authors and narrators. Every rail is left out when
/// empty, but the authors' and the narrators' while none has a heart: a card
/// there offers whom to heart.
struct NewsPage: View {
    let agenda: NewsAgenda
    /// The cards' books just wished for, by `NewsCard.key`.
    var wished: NewsWishes = []
    /// Whom to heart, and who was from here on this visit, by id.
    var missingFavorites = MissingFavorites.none
    var hearted: Set<String> = []
    let isLoading: Bool
    let errorMessage: String?
    let onAction: (NewsAction) async -> Void
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.playerPillPlacement) private var placement

    /// Under an iPad's tabs no name is drawn over the first rail, whose title
    /// would touch the bar without some air.
    private var startsUnderTabs: Bool { TabSelection.fillBar(in: sizeClass, placement) }

    private func heart(_ person: PersonToHeart, _ isHearted: Bool) async {
        await onAction(.heart(person, isHearted))
    }

    private func act(_ action: NewsAction) {
        Task { await onAction(action) }
    }

    var body: some View {
        content
            .navigationTitle("Découvrir")
            // The home's bar: the name on the left, the settings on the
            // right, sent away together by scrolling down.
            .scrollAwayBar(String(localized: "Découvrir")) {
                AccountSettingsButton()
            }
    }

    @ViewBuilder
    private var content: some View {
        if let errorMessage, isBlank, !isLoading {
            EmptyState.failure("Découvrir indisponible", message: errorMessage) {
                await onAction(.refresh)
            }
        } else if isLoading, isBlank {
            ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if isBlank {
            EmptyState(
                systemImage: "sparkles",
                title: "Rien de neuf pour l'instant",
                message: "Cette page se remplit toute seule à partir de votre bibliothèque et de vos amis."
            )
            .accessibilityIdentifier("news-empty")
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    shelves
                }
                .padding(.top, startsUnderTabs ? 14 : 0)
                // The first cover's colours run up under the bar and fade
                // into the page.
                .background(alignment: .top) {
                    CoverBackdrop(url: backdropCard?.cover.coverURL, fadeHeight: 160, ground: Color(.systemBackground))
                        .frame(height: 760)
                        .offset(y: -300)
                }
                .padding(.bottom, 32)
            }
            .refreshable { await onAction(.refresh) }
            #if DEBUG
            .showcaseDemoScroll("news")
            #endif
        }
    }

    /// Nothing in any rail: the news the page no longer draws — the past
    /// days, the friends' other moves — does not fill it.
    private var isBlank: Bool {
        let shelves = agenda.shelves
        return agenda.prizes.isEmpty && agenda.readersChoice.isEmpty && agenda.acclaimed.isEmpty && shelves.upcoming.isEmpty && shelves.liked.isEmpty
            && shelves.authors.isEmpty && shelves.narrators.isEmpty && missingFavorites.isEmpty
    }

    /// The cover whose colours run under the title: the first of the first
    /// rail shown.
    private var backdropCard: NewsCard? {
        let shelves = agenda.shelves
        return shelves.upcoming.first?.card ?? agenda.prizes.first ?? agenda.readersChoice.first ?? agenda.acclaimed.first ?? shelves.liked.first?.card
            ?? shelves.authors.first?.card ?? shelves.narrators.first?.card
    }

    /// What is to come, the prizes, the readers' vote, what the store charts acclaim, the
    /// friends' favourites, then the favourite authors and narrators, each
    /// left out when it holds nothing.
    @ViewBuilder
    private var shelves: some View {
        let shelves = agenda.shelves
        if !shelves.upcoming.isEmpty {
            NewsShelf(
                title: "Sorties à venir", items: shelves.upcoming, wished: wished, datesInBox: true, onAction: onAction
            )
        }
        if !agenda.prizes.isEmpty {
            NewsPrizesSlider(cards: agenda.prizes, wished: wished, onAction: onAction)
        }
        if case let .award(first) = agenda.readersChoice.first, let year = first.mentions.first?.year {
            NewsPrizesSlider(
                title: LocalizedStringKey(NewsCardText.readersChoiceTitle(year: year)), cards: agenda.readersChoice,
                wished: wished, onAction: onAction
            )
            .accessibilityIdentifier("discover-readers-choice")
        }
        if !agenda.acclaimed.isEmpty {
            NewsPrizesSlider(
                title: LocalizedStringKey(NewsCardText.popularTitle()), cards: agenda.acclaimed, wished: wished,
                onAction: onAction
            )
                .accessibilityIdentifier("discover-acclaimed")
        }
        if !shelves.liked.isEmpty {
            NewsShelf(
                title: shelves.soleLiker.map { "\($0) a aimé" } ?? "Ils ont aimé", items: shelves.liked, wished: wished,
                onAction: onAction
            )
        }
        // A card just hearted from stays over the news it brought until the
        // next visit.
        if !missingFavorites.authors.people.isEmpty {
            MissingFavoriteShelf(title: "Auteurs préférés", offered: missingFavorites.authors, hearted: hearted, onHeart: heart)
                .accessibilityIdentifier("discover-no-favorite-author")
        } else if !shelves.authors.isEmpty {
            NewsShelf(title: "Auteurs préférés", items: shelves.authors, onMore: { act(.openLibrary(.authors(.loved))) }, wished: wished, onAction: onAction)
        }
        if !missingFavorites.narrators.people.isEmpty {
            MissingFavoriteShelf(title: "Narrateurs préférés", offered: missingFavorites.narrators, hearted: hearted, onHeart: heart)
                .accessibilityIdentifier("discover-no-favorite-narrator")
        } else if !shelves.narrators.isEmpty {
            NewsShelf(title: "Narrateurs préférés", items: shelves.narrators, onMore: { act(.openLibrary(.narrators(.loved))) }, wished: wished, onAction: onAction)
        }
    }
}

// MARK: - Large cards

/// A day's first news, large: its cover edge to edge on the leading side,
/// over the cover's own colours the emblem of what brought it — the prize
/// between its laurels, the friend, the follow — the title, the author, and
/// at the foot the large cards' buttons: "+ Ajouter", and the closed eye for
/// a prize.
struct NewsAgendaLead: View {
    let card: NewsCard
    let isWished: Bool
    var wishes: NewsWishes = []
    /// Explicit cover width; nil follows the device — 96 pt on a phone, 140 pt on an iPad.
    var coverWidth: CGFloat? = nil
    /// Larger cover and text on an iPad; nil follows the device.
    var isLarge: Bool? = nil
    /// An acclaimed book's genre on its cover's foot. Off on the genre's own
    /// page, which is titled by it.
    var namesGenre = true
    let onAction: (NewsAction) async -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var resolvedCoverWidth: CGFloat {
        coverWidth ?? (resolvedLarge ? NewsLargeCard.largeCoverWidth : NewsLargeCard.coverWidth)
    }
    private var resolvedHeight: CGFloat { resolvedLarge ? NewsLargeCard.largeHeight : NewsLargeCard.height }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            NewsAgendaCover(book: card.cover, width: resolvedCoverWidth, height: resolvedHeight, caption: coverCaption)
            VStack(alignment: .leading, spacing: 0) {
                NewsCardEmblem(card: card)
                // As the "En cours" card: who wrote it over the title, the
                // title on one line under the laurels.
                Text(card.cover.authors.joined(separator: ", "))
                    .font(.subheadline)
                    .foregroundStyle(.white.opacity(0.8))
                    .lineLimit(1)
                    // Nothing over a popular book's author: flush with the top.
                    .padding(.top, card.isAcclaimed ? 0 : 4)
                Text(card.cover.title)
                    .font(.title3.weight(.bold))
                    // A popular book's title in full on two lines: nothing
                    // stands over it.
                    .lineLimit(card.isAcclaimed ? 2 : 1)
                    .fixedSize(horizontal: false, vertical: true)
                // A popular book's readers, as its page says them.
                if case let .acclaimed(book) = card {
                    CommunityRatingLine(rating: CommunityRating(stars: book.stars, count: book.ratingsCount))
                        .padding(.top, 4)
                }
                Spacer(minLength: 8)
                NewsCardButtons(card: card, isWished: isWished, wishes: wishes, onAction: onAction)
            }
            .largerText(isOn: resolvedLarge)
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, card.isAcclaimed ? 8 : 14)
            .padding(.bottom, 14)
            .padding(.trailing, 14)
        }
        // Every large card of the page stands at one height, whatever its
        // title or its prizes say.
        .frame(height: resolvedHeight)
        .modifier(NewsAgendaCard(card: card, onAction: onAction))
        // Turned down from its eye: black and white until it leaves.
        .saturation(wishes.isTurnedDown(card) ? 0 : 1)
        .animation(.smooth, value: wishes.isTurnedDown(card))
    }

    /// The line on the cover's foot: an acclaimed book's genre, "SF".
    private var coverCaption: String? {
        if namesGenre, case let .acclaimed(book) = card { return book.genre.shortLabel }
        return nil
    }
}

/// A cover filling its card's height on the leading side, cropped at its
/// foot rather than letterboxed.
private struct NewsAgendaCover: View {
    let book: Book
    let width: CGFloat
    let height: CGFloat
    /// A line on the cover's foot, over its blur, as the "En cours" card
    /// says how long a book has waited.
    var caption: String?

    var body: some View {
        Color.clear
            .frame(width: width)
            .frame(maxHeight: .infinity)
            .overlay(alignment: .top) {
                // The card's whole height, as the "En cours" card stretches its
                // cover: at its 2:3 alone it stopped short of the foot.
                if let caption {
                    PosterCover(
                        book: book, label: PosterLabel(caption: caption), width: width,
                        showsEditionTags: false, corner: 0, height: height
                    )
                } else {
                    BookCover(book: book, width: width, showsAudioTag: false, minHeight: height, cornerRadius: 0)
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

/// What every card of the day shares: the cover's colours behind it, the
/// rounded corners, a tap anywhere but its buttons opening the book.
private struct NewsAgendaCard: ViewModifier {
    let card: NewsCard
    let onAction: (NewsAction) async -> Void

    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardTapTarget(Text(card.cover.title)) { Task { await onAction(.open(card)) } }
            // Dark in both schemes: a card drawn over its cover.
            .environment(\.colorScheme, .dark)
            .background { CoverBackdrop(url: card.cover.coverURL, ground: .clear, tint: card.cover.coverGround) }
            .clipShape(.rect(cornerRadius: 18))
            .accessibilityElement(children: .contain)
            .accessibilityLabel(Text(card.cover.title))
    }
}

/// What brought a card, over its title on the story's side: the prize between
/// its laurels — both, when it won two — or the line with its symbol or its
/// friends' faces.
private struct NewsCardEmblem: View {
    let card: NewsCard

    var body: some View {
        if case .acclaimed = card {
            // Its rating stands under its title: no emblem over it.
            EmptyView()
        } else if case let .award(winner) = card, !winner.mentions.isEmpty {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 6) {
                    ForEach(winner.mentions.prefix(2), id: \.self) { AwardLaurels(mention: $0, compact: true) }
                }
                AwardLaurels(mention: winner.mentions[0], compact: true)
            }
        } else {
            NewsCardKicker(card: card, style: .fiche)
        }
    }
}

// MARK: - Prix de l'année, Populaires

/// A rail of large cards, one book a page — the year's prizes, what the
/// store charts acclaim: the day's large card, its cover the
/// card's height, the prize between its laurels — both, when it won two —
/// "+ Ajouter" and the closed eye; the next card peeks at the edge,
/// which says enough that more follow.
struct NewsPrizesSlider: View {
    var title: LocalizedStringKey = "Prix de l'année"
    let cards: [NewsCard]
    var wished: NewsWishes = []
    let onAction: (NewsAction) async -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var isLarge: Bool { TabSelection.standAtTop(in: sizeClass) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            NewsShelfHeader(title: title)
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(cards) { card in
                        NewsAgendaLead(
                            card: card, isWished: wished.contains(card.key), wishes: wished,
                            isLarge: isLarge, onAction: onAction
                        )
                            .containerRelativeFrame(.horizontal) { width, _ in
                                isLarge
                                    ? ReadingFeatureCard.largeWidth(in: width, count: cards.count)
                                    : SeriesReleaseCard.railWidth(width, count: cards.count)
                            }
                            .transition(.scale(scale: 0.9).combined(with: .opacity))
                    }
                }
                .scrollTargetLayout()
            }
            .contentMargins(.horizontal, 20, for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
            .keepsCardShown(of: cards.map(\.id))
            .scrollIndicators(.hidden)
            // Dark in both schemes: a card drawn over its cover.
            .environment(\.colorScheme, .dark)
        }
    }
}

// MARK: - The parts every card shares

/// Who or what brought a card, in white: a friend's face and name, a prize
/// between laurels, a release's day, the month's "comme …".
struct NewsCardKicker: View {
    /// `story`: on glass, under a carousel. `fiche`: bare, over a story's
    /// title, its symbol in a disc. `tile`: on a cover's foot.
    enum Style { case story, fiche, tile }

    let card: NewsCard
    let style: Style

    private var isLong: Bool { style != .tile }

    var body: some View {
        Group {
            switch style {
            case .story:
                content
                    .font(.footnote.weight(.semibold))
                    .padding(.horizontal, 11)
                    .frame(height: 30)
                    .glassEffect(.regular, in: .capsule)
            case .fiche:
                content
                    .font(.footnote.weight(.semibold))
                    .frame(minHeight: 25)
            case .tile:
                content
                    .font(.caption.weight(.semibold))
                    .shadow(color: .black.opacity(0.45), radius: 4)
            }
        }
        .foregroundStyle(.white)
        .lineLimit(1)
    }

    @ViewBuilder
    private var content: some View {
        HStack(spacing: style == .tile ? 4 : 6) {
            switch card {
            case let .friend(move):
                HStack(spacing: -6) {
                    ForEach(([move.lead] + move.others).prefix(style == .fiche ? 3 : 2)) { event in
                        AccountAvatarView(avatar: event.avatar, firstName: event.friendName, size: style == .tile ? 18 : 22)
                    }
                }
                Text(NewsCardText.friend(move, long: isLong))
                if move.lead.kind == .loved {
                    Image(systemName: "heart.fill").font(.caption2)
                }
            case .award:
                Image(systemName: "laurel.leading")
                Text(NewsCardText.label(card, long: isLong))
                Image(systemName: "laurel.trailing")
            default:
                if style == .fiche {
                    Image(systemName: NewsCardText.symbol(card))
                        .font(.system(size: 11, weight: .semibold))
                        .frame(width: 22, height: 22)
                        .background(.white.opacity(0.16), in: .circle)
                } else {
                    Image(systemName: NewsCardText.symbol(card)).font(.caption2)
                }
                Text(NewsCardText.label(card, long: isLong))
            }
        }
    }
}

/// What a card says of itself, in words.
enum NewsCardText {
    /// The day over a story: "Aujourd'hui", "Hier", "Il y a 3 jours"; "À la
    /// une" for what has no day.
    static func when(_ card: NewsCard, now: Date = .now, calendar: Calendar = .current) -> String {
        guard let date = card.date else { return String(localized: "À la une") }
        let days = calendar.dateComponents(
            [.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now)
        ).day ?? 0
        switch days {
        case ...0: return String(localized: "Aujourd'hui")
        case 1: return String(localized: "Hier")
        default: return String(localized: "Il y a \(days) jours")
        }
    }

    /// "Marc a adoré", "Sophie et Léa ont commencé"; on a tile, the names alone.
    static func friend(_ move: FriendMove, long: Bool) -> String {
        let names = ([move.lead] + move.others).map(\.friendName)
        let who = names.count > 2
            ? String(localized: "\(names[0]) et \(names.count - 1) autres")
            : names.joined(separator: String(localized: " et "))
        guard long else {
            if move.lead.kind == .finished, let rating = move.lead.rating, rating > 0 {
                return "\(who) \(UpcomingRelease.stars(rating))"
            }
            return who
        }
        let plural = names.count > 1
        switch move.lead.kind {
        case .loved: return plural ? String(localized: "\(who) ont adoré") : String(localized: "\(who) a adoré")
        case .finished: return plural ? String(localized: "\(who) ont terminé") : String(localized: "\(who) a terminé")
        case .started: return plural ? String(localized: "\(who) ont commencé") : String(localized: "\(who) a commencé")
        case .recommended: return plural ? String(localized: "\(who) vous le conseillent") : String(localized: "\(who) vous le conseille")
        }
    }

    static func symbol(_ card: NewsCard) -> String {
        switch card {
        case let .released(.release(release, _)), let .upcoming(release):
            switch release.source {
            case .saga: "books.vertical.fill"
            case .author: "person.fill"
            case .awaited: "binoculars.fill"
            case .narrator: "mic.fill"
            }
        case .released(.narrator): "mic.fill"
        case .suggestion: "sparkles"
        case .award: "laurel.leading"
        case .acclaimed: "star.fill"
        case .friend: "person.2.fill"
        }
    }

    /// The line beside the symbol.
    static func label(_ card: NewsCard, long: Bool, now: Date = .now) -> String {
        switch card {
        case let .released(.release(_, day)):
            let when = dayText(day, now: now)
            return long ? String(localized: "Sorti \(when)") : when
        case let .released(.narrator(news, _)):
            return long ? String(localized: "\(news.narrator) prête sa voix") : news.narrator
        case let .upcoming(release):
            return release.date.map(shortDate) ?? String(localized: "Annoncé")
        case let .suggestion(suggestion):
            return suggestion.short
        case let .award(winner):
            guard let mention = winner.mentions.first else { return "" }
            return long ? "\(mention.award.name) \(mention.year)" : "\(mention.award.stripName) \(mention.year)"
        case let .friend(move):
            return friend(move, long: long)
        case let .acclaimed(book):
            return book.genre.shortLabel
        }
    }

    /// Which follow brought a release, out or to come: "votre série", "votre
    /// auteur", "guetté", the narrator.
    static func follow(_ card: NewsCard) -> (symbol: String, text: String)? {
        let release: UpcomingRelease
        switch card {
        case let .upcoming(announced), let .released(.release(announced, _)): release = announced
        case let .released(.narrator(news, _)): return (symbol(card), news.narrator)
        default: return nil
        }
        let text = switch release.source {
        case .saga: String(localized: "votre série")
        case .author: String(localized: "votre auteur")
        case .awaited: String(localized: "guetté")
        case .narrator: release.narrator ?? String(localized: "votre voix")
        }
        return (symbol(card), text)
    }

    /// The sentence under a story's cover, when the card has one to say.
    static func reason(_ card: NewsCard) -> String? {
        switch card {
        case let .suggestion(suggestion): suggestion.reason
        case let .released(.release(release, _)), let .upcoming(release): release.reason.isEmpty ? nil : release.reason
        // Two prizes stand as two emblems over the title; a third is said.
        case let .award(winner): winner.mentions.count > 2 ? winner.awardsLine : nil
        default: nil
        }
    }

    /// "aujourd'hui", "hier", "le 4 nov.".
    private static func dayText(_ day: Date, now: Date, calendar: Calendar = .current) -> String {
        if calendar.isDate(day, inSameDayAs: now) { return String(localized: "aujourd'hui") }
        if let yesterday = calendar.date(byAdding: .day, value: -1, to: now), calendar.isDate(day, inSameDayAs: yesterday) {
            return String(localized: "hier")
        }
        return day.formatted(.dateTime.day().month(.abbreviated))
    }

    /// The readers' vote by its own name and year, in any language.
    static func readersChoiceTitle(year: Int) -> String {
        "\(LiteraryAward.goodreads.name) \(year)"
    }

    /// The popular rail's title, the month its charts were read in:
    /// "Populaires de décembre", "Populaires d'avril".
    static func popularTitle(now: Date = .now, locale: Locale = .current) -> String {
        let month = now.formatted(.dateTime.month(.wide).locale(locale))
        return month.first.map { "aeiouy".contains($0.lowercased()) } == true
            ? String(localized: "Populaires d'\(month)")
            : String(localized: "Populaires de \(month)")
    }

    /// The caption rule of every cover: `ReleaseDateText.short`.
    private static func shortDate(_ date: String) -> String {
        ReleaseDateText.short(date)
    }
}

// MARK: - Previews

private struct NewsPagePreview: View {
    var events: [FeedEvent] = FeedEvent.previews + FeedEvent.sameStartPreviews
    var released = true
    var isLoading = false
    var errorMessage: String?
    var empty = false
    var missingFavorites = MissingFavorites.none

    private var agenda: NewsAgenda {
        guard !empty else { return .empty() }
        return NewsAgenda(
            released: NewsFeedLayout.released(
                releases: released ? UpcomingRelease.releasedPreviews : [],
                narrator: released ? [.preview] : [],
                format: nil
            ),
            events: events,
            liked: events.isEmpty ? [] : FeedEvent.likedPreviews,
            upcoming: ReleaseCalendar(releases: UpcomingRelease.previews, now: .now).dated,
            announced: UpcomingRelease.previews,
            suggestions: MonthlyDiscoveries.preview.suggestions,
            awards: AwardSection.previews,
            readersChoice: AwardWinner.readersChoicePreviews,
            acclaimed: AcclaimedBook.previews
        )
    }

    var body: some View {
        NavigationStack {
            NewsPage(
                agenda: agenda,
                missingFavorites: missingFavorites,
                isLoading: isLoading,
                errorMessage: errorMessage,
                onAction: { _ in }
            )
        }
    }
}

#Preview("Découvrir") { NewsPagePreview() }
#Preview("Sans amis") { NewsPagePreview(events: []) }
#Preview("Vide") { NewsPagePreview(empty: true) }
#Preview("Aucun préféré") {
    NewsPagePreview(empty: true, missingFavorites: .preview)
}
#Preview("Loading") { NewsPagePreview(isLoading: true, empty: true) }
#Preview("Failed") { NewsPagePreview(errorMessage: "Le réseau est indisponible.", empty: true) }
