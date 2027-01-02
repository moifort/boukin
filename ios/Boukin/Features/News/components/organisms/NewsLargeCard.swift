import SwiftUI

/// A shelf of Découvrir under its title: up to three books, each as a large
/// card, a lone one across the page and the next one peeking in from two on;
/// more than three, the rail of covers.
struct NewsShelf: View {
    let title: LocalizedStringKey
    let items: [NewsShelfItem]
    var onMore: (() -> Void)?
    /// The cards' books just wished for, by `NewsCard.key`.
    var wished: NewsWishes = []
    /// On the rail of covers, each day in a leaf on the cover's corner.
    var datesInBox = false
    let onAction: (NewsAction) async -> Void

    /// How many books a shelf still draws as large cards.
    static let cardLimit = 3

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            NewsShelfHeader(title: title, onMore: onMore)
            if items.count <= Self.cardLimit {
                NewsCardRow(items: items, wished: wished, onAction: onAction)
            } else {
                NewsTileRow(items: items, datesInBox: datesInBox, onAction: onAction)
            }
        }
    }
}

/// Large cards side by side, scrolling sideways: a lone card spans the page,
/// from two on each is narrower so the next one peeks in.
struct NewsCardRow: View {
    let items: [NewsShelfItem]
    var wished: NewsWishes = []
    let onAction: (NewsAction) async -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var isLarge: Bool { TabSelection.standAtTop(in: sizeClass) }

    var body: some View {
        ScrollView(.horizontal) {
            LazyHStack(alignment: .top, spacing: 12) {
                ForEach(items) { item in
                    NewsLargeCard(
                        item: item, isWished: wished.isWished(item), wishes: wished,
                        height: NewsLargeCard.height(for: items, isLarge: isLarge), isLarge: isLarge,
                        onAction: onAction
                    )
                        .containerRelativeFrame(.horizontal) { width, _ in
                            isLarge
                                ? ReadingFeatureCard.largeWidth(in: width, count: items.count)
                                : SeriesReleaseCard.railWidth(width, count: items.count)
                        }
                }
            }
            .scrollTargetLayout()
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
        .keepsCardShown(of: items.map(\.id))
        .scrollIndicators(.hidden)
        // Dark in both schemes: over a cover.
        .environment(\.colorScheme, .dark)
    }
}

/// One book of a short shelf, large: its cover edge to edge on the leading
/// side, what happened at its foot, as the covers of a rail say it; beside
/// it the person it is shown for in a pill with a chevron, which opens them —
/// the Amis tab narrowed to a friend, an author's or a narrator's page —
/// then the author, the title, the outlined tags — how long is left, "Audio",
/// a foreign language —, who announces a release to come in plain text after
/// them, and at the foot "+ Ajouter", or "Ajouté" for a book the reader holds
/// already. A release's day sits in the corner as a calendar leaf.
struct NewsLargeCard: View {
    let item: NewsShelfItem
    var isWished = false
    /// What the cards' buttons made of their books, and the cards turned
    /// down, drawn black and white.
    var wishes: NewsWishes = []
    /// The row's height: every card of a row stands as tall as the others.
    var height: CGFloat? = nil
    /// Larger cover and text on an iPad; nil follows the device.
    var isLarge: Bool? = nil
    let onAction: (NewsAction) async -> Void

    @Environment(\.horizontalSizeClass) private var sizeClass

    /// The home's "En cours" card's height (ReadingFeatureCard), which every
    /// large card of Actualité stands at, whatever its title or its tags say.
    static let height: CGFloat = 149
    static let largeHeight: CGFloat = 210
    /// What a person's pill adds over the text: its height and the gap under
    /// it, less what it rises into the top margin, so the title keeps its two
    /// lines.
    static let pillRoom: CGFloat = 18
    static let largePillRoom: CGFloat = 22

    /// A row's height: taller by the pill's room when one of its cards
    /// carries a pill, so the cards stay the same height side by side.
    static func height(for items: [NewsShelfItem], isLarge: Bool = false) -> CGFloat {
        let base = isLarge ? largeHeight : height
        let pill = isLarge ? largePillRoom : pillRoom
        return items.contains { $0.pillName != nil } ? base + pill : base
    }
    /// The "En cours" card's cover width.
    static let coverWidth: CGFloat = ReadingFeatureCard.coverWidth
    static let largeCoverWidth: CGFloat = ReadingFeatureCard.largeCoverWidth
    /// The calendar leaf's width and its margin, kept clear by the text.
    private static let leafRoom: CGFloat = 58

    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var resolvedHeight: CGFloat { height ?? (resolvedLarge ? Self.largeHeight : Self.height) }
    private var resolvedCoverWidth: CGFloat { resolvedLarge ? Self.largeCoverWidth : Self.coverWidth }
    private var card: NewsCard { item.card }

    var body: some View {
        let day = item.day
        let tags = self.tags(for: day)
        HStack(alignment: .top, spacing: 14) {
            PosterCover(
                book: card.cover,
                label: PosterLabel(caption: item.word, rating: item.rating),
                width: resolvedCoverWidth,
                showsEditionTags: false,
                // Edge to edge over the card's whole height, no rim, as the
                // "En cours" card: its own corners round it.
                corner: 0,
                height: resolvedHeight
            )
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0) {
                if item.pillName != nil {
                    NewsPersonPill(item: item, isLarge: true) { target in
                        Task { await onAction(.openPerson(target)) }
                    }
                    .padding(.trailing, day == nil ? 0 : Self.leafRoom - 14)
                    // Its top on the date's: 10 pt from the card's edge, as
                    // the badge, not the column's 14.
                    .padding(.top, -4)
                    .padding(.bottom, 7)
                }
                // As the "En cours" card: who wrote it over the title, the
                // title on two lines at most, then the tags.
                Text(card.cover.authors.joined(separator: ", "))
                    .font(.subheadline)
                    .foregroundStyle(.white.opacity(0.8))
                    .lineLimit(1)
                    .padding(.trailing, day == nil ? 0 : Self.leafRoom)
                Text(card.cover.title)
                    .font(.title3.weight(.bold))
                    .lineLimit(2)
                    .layoutPriority(1)
                    .padding(.trailing, day == nil ? 0 : Self.leafRoom)
                if !tags.isEmpty || item.announcer != nil {
                    HStack(spacing: 6) {
                        ForEach(tags, id: \.self) { OutlinedTag(text: $0, isFrosted: false) }
                        if let announcer = item.announcer { AnnouncerName(name: announcer) }
                    }
                    .padding(.top, 4)
                }
                // No floor under the gap: two lines of title and the tags
                // keep their room at the "En cours" card's height.
                Spacer(minLength: 0)
                NewsCardButtons(card: card, isWished: isWished, wishes: wishes, onAction: onAction)
            }
            .largerText(isOn: resolvedLarge)
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 14)
            .padding(.trailing, 14)
        }
        .frame(height: resolvedHeight)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .topTrailing) {
            if let day {
                ReleaseDateBadge(date: day, onGlass: true)
                    .padding(10)
            }
        }
        .cardTapTarget(Text(card.cover.title)) { Task { await onAction(.open(card)) } }
        // Dark in both schemes: over a cover.
        .environment(\.colorScheme, .dark)
        .background { CoverBackdrop(url: card.cover.coverURL, ground: .clear, tint: card.cover.coverGround) }
        // Turned down from its eye: black and white until it leaves.
        .saturation(wishes.isTurnedDown(card) ? 0 : 1)
        .animation(.smooth, value: wishes.isTurnedDown(card))
        .clipShape(.rect(cornerRadius: 18))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text([item.person, card.cover.title, item.word, item.announcer].compactMap(\.self).joined(separator: ", ")))
        .accessibilityAddTraits(.isButton)
    }

    /// "Audio" first for a recording, what matters most, then how long is
    /// left before a release ahead, then the language when it is not the
    /// phone's.
    private func tags(for day: String?) -> [String] {
        var tags: [String] = []
        if card.cover.format == .audiobook { tags.append(String(localized: "Audio")) }
        if let day, let countdown = ReleaseDateText.countdown(day) { tags.append(countdown) }
        if let language = card.cover.language, language.isForeign { tags.append(language.code) }
        return tags
    }
}

/// The foot of a large card: "+ Ajouter", the one button every book page
/// shares (AddMenuButton), and for a prize or a discovery the closed eye.
/// Nothing for a release the reader keeps already (`isKeptRelease`).
/// Its menu offers each format the book may be taken in, the wish list, then
/// the editions to await; the action chosen is said in its place, a second
/// tap taking it back. A book the reader holds already says "Ajouté". The
/// eye turns the card black and white in one tap, « Masqué » filling until
/// it leaves, in the room "+ Ajouter" gave up; a second brings the colour
/// back. A choice made of "+ Ajouter" leaves the capsule saying it, without
/// the eye, until the reader leaves the page.
struct NewsCardButtons: View {
    let card: NewsCard
    var isWished = false
    var wishes: NewsWishes = []
    /// `.page` on a page of its own, as a book page's hero.
    var size: AddMenuButton<EmptyView>.Size = .card
    let onAction: (NewsAction) async -> Void

    /// « Ne pas partager », ticked in the menu.
    @State private var hidden = false

    private var isTurnedDown: Bool { wishes.isTurnedDown(card) }
    private var done: TakenState? { wishes.state(of: card, isWished: isWished) }
    /// On a page of its own the eye stays.
    private var isTakenHere: Bool { size != .page && wishes.isTakenHere(card) }

    var body: some View {
        if !card.isKeptRelease { buttons }
    }

    private var buttons: some View {
        HStack(spacing: 8) {
            if !isTurnedDown { addButton }
            if card.isDismissable, !isTakenHere {
                NotInterestedToggle(isOn: isTurnedDown, size: size, hiding: .init { act(.hide(card)) }) { turnDown in
                    await onAction(turnDown ? .dismiss(card) : .reconsider(card))
                }
                .disabled(done != nil && !isTurnedDown)
                .opacity(done != nil && !isTurnedDown ? 0.45 : 1)
                .transition(.addMenuLeaving)
            }
        }
        .animation(.snappy, value: isTakenHere)
    }

    private var addButton: some View {
        AddMenuButton(
            // The size is spelled per instance of the generic button.
            size: size == .page ? .page : .card,
            done: done,
            refusals: wishes.refusals(of: card),
            onUndo: done == .owned ? nil : {
                // A choice taken back takes its tick with it.
                hidden = false
                act(.undo(card, isWished: isWished))
            }
        ) {
            BookAddMenuItems(
                formats: formats,
                owned: false,
                awaitable: awaitable,
                hidden: $hidden,
                onAdd: { status, format, hidden in await onAction(.add(card, status, format, hidden: hidden)) },
                onAwait: { format in act(.awaitEdition(card, format)) },
                onWish: { format in await onAction(.wish(card, format)) },
                wishable: wishable,
                onKnown: { act(.known(card, $0)) }
            )
        }
        .transition(.addMenuLeaving)
    }

    private func act(_ action: NewsAction) {
        Task { await onAction(action) }
    }

    /// The formats the book may be taken in: the book and its recording
    /// once out; nothing for a book not out yet, which the wish list holds.
    private var formats: [BookFormat] {
        switch card {
        case .upcoming: []
        default: card.cover.format.takenAs
        }
    }

    /// The formats the book may be wished for in, as the server found them
    /// for a discovery, a prize and a friend's book: a recording only once it
    /// exists. A book to come and one just out, in their own format.
    private var wishable: [ReleaseFormat] {
        switch card {
        case let .suggestion(suggestion): suggestion.wishableFormats
        case let .award(winner): winner.wishableFormats
        case let .acclaimed(book): book.wishable
        case .upcoming: [card.cover.format == .audiobook ? .audiobook : .book]
        case let .friend(move): move.lead.wishableFormats ?? [.book]
        case .released: [card.cover.format == .audiobook ? .audiobook : .book]
        }
    }

    /// The editions that may be awaited: those the page of a discovery or a
    /// prize offers, otherwise the one in the phone's language for a book read
    /// in another.
    private var awaitable: [ReleaseFormat] {
        switch card {
        case let .suggestion(suggestion): return suggestion.awaitableFormats
        case let .award(winner): return winner.awaitableFormats
        // A friend's book in another language: its recording in the app's, or
        // its translation when it is drawn. In the app's, its page offers it.
        case let .friend(move):
            guard let language = move.lead.language, language != BookLanguage.app else { return [] }
            return move.lead.format.isDrawn ? [.book] : [.book, .audiobook]
        default: break
        }
        guard let language = card.cover.language, language.isForeign else { return [] }
        return [card.cover.format == .audiobook ? .audiobook : .book]
    }
}

/// The person a cover is shown for — a friend's face and first name, an
/// author's or a narrator's portrait and "M. Wells" — in a white pill on glass.
struct NewsPersonPill: View {
    let item: NewsShelfItem
    /// The large card's pill, over its title: larger, with a chevron, and a
    /// button when the card names someone it can open.
    var isLarge = false
    var maxWidth: CGFloat = .infinity
    var onOpen: ((NewsPersonTarget) -> Void)?

    private var avatarSize: CGFloat { isLarge ? 22 : 18 }

    var body: some View {
        if isLarge, let target = item.personTarget, let onOpen {
            Button { onOpen(target) } label: { pill }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(item.pillName ?? ""))
        } else {
            pill
        }
    }

    private var pill: some View {
        HStack(spacing: isLarge ? 6 : 5) {
            Group {
                if let avatar = item.avatar {
                    AccountAvatarView(avatar: avatar, firstName: item.person, size: avatarSize)
                } else {
                    AuthorAvatar(initials: initials(of: item.person), portraitURL: item.portraitURL, size: avatarSize)
                }
            }
            .clipShape(.circle)
            Text(item.pillName ?? "")
                .font(isLarge ? .subheadline.weight(.semibold) : .caption2.weight(.semibold))
                .lineLimit(1)
            if isLarge, item.personTarget != nil {
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.white.opacity(0.75))
            }
        }
        .padding(.leading, isLarge ? 3 : 4)
        .padding(.trailing, isLarge ? 10 : 9)
        // The large one stands as tall as the card's "Ajouter" button.
        .frame(height: isLarge ? 28 : 26)
        .foregroundStyle(.white)
        .glassEffect(.regular, in: .capsule)
        .contentShape(.capsule)
        // Dark in both schemes: over a cover.
        .environment(\.colorScheme, .dark)
        .frame(maxWidth: maxWidth, alignment: .leading)
    }
}

#Preview("Grandes cartes") {
    let shelves = NewsShelves(
        released: NewsFeedLayout.released(releases: UpcomingRelease.releasedPreviews, narrator: [.preview], format: nil),
        moves: NewsFeedLayout.friendSections(events: FeedEvent.previews).flatMap(\.moves),
        liked: Array(FeedEvent.likedPreviews.prefix(2)),
        upcoming: UpcomingRelease.previews,
        today: .now,
        calendar: .current
    )
    ScrollView {
        VStack(spacing: 16) {
            ForEach((shelves.liked + shelves.series).prefix(3)) { item in
                NewsLargeCard(item: item) { _ in }
            }
        }
        .padding(20)
    }
    .preferredColorScheme(.dark)
}
