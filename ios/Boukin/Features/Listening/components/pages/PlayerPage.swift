import SwiftUI

/// Everything the full-screen player can ask for.
enum PlayerAction {
    case togglePlay
    case skip(TimeInterval)
    case previousChapter
    case nextChapter
    case seek(TimeInterval)
    case sleep(minutes: Int)
    /// The book button or the title: the player gives way to the book's page.
    case openBook
    /// A book of the queue, played in place of this one.
    case play(ListeningTitle)
    /// The queue as the reader dragged it.
    case reorder([ListeningQueueEntry])
}

/// The full-screen player, over its cover's colours: the cover, the title and
/// the series, the chapter's bar with where the listener is in it, the chapter
/// and ±30 s controls, the time left in the book, and the sleep timer set in
/// one touch. Under it, the queue: pulled up, in the same sheet, the player
/// shrinks with the finger (the cover to a banner, the controls smaller, the
/// sleep timer gone) and the audiobooks that follow this one rise in its
/// place, each played with a touch.
///
/// On an iPad's whole screen the cover is the page: from edge to edge under the
/// status bar, melting at its foot into its own blur, where the title and the
/// controls stand (`PlayerCoverBleed`).
struct PlayerPage: View {
    struct Item: Hashable {
        let title: String
        let subtitle: String?
        let coverURL: URL?
        let progress: ListeningProgress
        var isPlaying: Bool
        let isLoading: Bool
        /// Why it does not play, in place of the time left.
        let failure: String?
        /// The sleep timer's choice, while it runs.
        var sleepMinutes: Int?
        /// When the sleep timer pauses the listening, while it runs.
        var sleepEndsAt: Date? = nil
        /// Whether the title has a book in the library to open.
        var hasBook = true
        /// What follows this title; nil while it loads.
        var queue: [ListeningQueueEntry]?
    }

    let item: Item
    let onAction: (PlayerAction) -> Void

    /// Where a finger dragging the bar holds it, from 0 to 1.
    @State private var scrubbing: Double?
    /// How far the queue is pulled up: 0 is the whole player, 1 the queue
    /// over the shrunk player. A finger on the handle moves it continuously.
    @State private var queueProgress: CGFloat
    /// Where the queue stood when the finger came down.
    @State private var dragStart: CGFloat?
    /// Whether the queue's list is scrolled to its top, where pulling it down
    /// folds the queue away.
    @State private var isListAtTop = true
    /// Where the moon rolls between the sleep choices and the countdown.
    @Namespace private var sleepSpace
    /// How many turns the moon has rolled: one more each time the timer is
    /// set, one less each time it is turned off.
    @State private var moonTurns: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass
    /// The queue as it stands under a finger dragging one of its titles.
    @State private var arranged: [ListeningQueueEntry] = []
    /// The title the finger holds by its grip.
    @State private var dragged: String?
    /// How far the finger moved since it took the title.
    @State private var dragOffset: CGFloat = 0
    /// Where the title stood when the finger took it.
    @State private var dragStartIndex = 0
    /// The queue's scroll, which a title held near an edge of the list moves.
    @State private var listScroll = ScrollPosition()
    @State private var listGeometry: ScrollGeometry?
    /// The list on screen, to know when the finger nears one of its edges.
    @State private var listFrame: CGRect = .zero
    /// Where the list was scrolled when the finger took the title.
    @State private var dragStartScroll: CGFloat = 0
    /// Where the finger holding a title is, on screen.
    @State private var fingerY: CGFloat = 0
    private static let queueRowHeight: CGFloat = 76
    /// The player's side margin, which the queue's rows keep and the lifted
    /// row's glass spans, from one edge of the screen to the other.
    private static let sideMargin: CGFloat = 32
    /// The widest the player is drawn.
    private static let columnWidth: CGFloat = 600
    /// The widest under a cover drawn from edge to edge.
    private static let bleedColumnWidth: CGFloat = 820
    /// The controls under such a cover, kept within one hand's reach.
    private static let bleedControlsWidth: CGFloat = 460
    /// The heading and the controls beside the cover, on an iPad held wide.
    private static let besideColumnWidth: CGFloat = 480
    /// How close to an edge of the list the finger scrolls it.
    private static let autoScrollZone: CGFloat = 70

    init(item: Item, isQueueOpen: Bool = false, onAction: @escaping (PlayerAction) -> Void) {
        self.init(item: item, queueProgress: isQueueOpen ? 1 : 0, onAction: onAction)
    }

    /// Opened partway, as a finger leaves it: for previews.
    init(item: Item, queueProgress: CGFloat, onAction: @escaping (PlayerAction) -> Void) {
        self.item = item
        self.onAction = onAction
        _queueProgress = State(initialValue: queueProgress)
    }

    var body: some View {
        GeometryReader { proxy in
            // A column on a wide screen: the controls stay under one hand.
            let foot = Self.coverFoot(in: proxy.size, hasCover: item.coverURL != nil, sizeClass: sizeClass)
            let bleeds = foot != nil
            let beside = Self.coverBeside(in: proxy.size, sizeClass: sizeClass)
            let column = if let beside {
                min(proxy.size.width, beside + QueueRevealLayout.besideGap + Self.besideColumnWidth + 2 * Self.sideMargin)
            } else if bleeds {
                min(proxy.size.width * 0.9, Self.bleedColumnWidth)
            } else {
                min(proxy.size.width, Self.columnWidth)
            }
            let width = column - 2 * Self.sideMargin
            let progress = queueProgress
            let full = bleeds
                ? proxy.size.width
                : beside ?? QueueRevealLayout.artworkSize(in: CGSize(width: width, height: proxy.size.height))
            // Beside the controls, the cover stays whole while the queue rises.
            let scale = beside == nil ? mix(1, QueueRevealLayout.bannerArtwork / full, progress) : 1
            // The handle travels from the foot of the page to under the
            // controls: the finger and the handle move together.
            let travel = max(240, proxy.size.height - 330)
            QueueRevealLayout(progress: progress, bleed: bleeds ? full : nil, beside: beside) {
                PlayerArtwork(
                    url: item.coverURL,
                    size: full,
                    cornerRadius: beside == nil ? mix(bleeds ? 0 : 12, 8, progress) / scale : 12
                )
                    .modifier(PlayerCoverBleed(
                        url: bleeds ? item.coverURL : nil,
                        side: full,
                        foot: foot ?? full,
                        progress: progress
                    ))
                    .shadow(color: .black.opacity(bleeds ? 0.45 * progress : 0.45), radius: mix(25, 10, progress) / scale, y: mix(22, 8, progress) / scale)
                    // Where it shows, for the sheet to fly it into the pill.
                    .background {
                        GeometryReader { cover in
                            Color.clear.preference(key: PlayerArtworkFrameKey.self, value: cover.frame(in: .global))
                        }
                    }
                    .scaleEffect(scale, anchor: .topLeading)
                heading
                    .opacity(ramp(progress, from: 0.3, to: 0))
                    .allowsHitTesting(progress < 0.3)
                banner
                    .opacity(ramp(progress, from: 0.55, to: 1))
                    .allowsHitTesting(progress >= 0.5)
                    .accessibilityHidden(progress < 0.5)
                chapterBar
                controls
                    .frame(maxWidth: bleeds ? Self.bleedControlsWidth : .infinity)
                    .frame(maxWidth: .infinity)
                    .scaleEffect(mix(1, QueueRevealLayout.controlsScale, progress), anchor: .top)
                VStack(spacing: 22) {
                    if item.failure != nil {
                        summary
                            .transition(.opacity)
                    }
                    sleepTimer
                }
                .animation(.smooth, value: item.failure)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .opacity(ramp(progress, from: 0.3, to: 0))
                .allowsHitTesting(progress == 0)
                .accessibilityHidden(progress > 0)
                openQueueHandle
                    .opacity(ramp(progress, from: 0.3, to: 0))
                    .allowsHitTesting(progress < 0.5)
                    .accessibilityHidden(progress >= 0.5)
                    .gesture(queueDrag(travel: travel))
                queueHeader
                    .opacity(ramp(progress, from: 0.2, to: 0.55))
                    .allowsHitTesting(progress >= 0.5)
                    .accessibilityHidden(progress < 0.5)
                    .gesture(queueDrag(travel: travel))
                // Only there once pulled: a scroll view in the sheet, even
                // hidden, takes over the sheet's own pull-down, and the player
                // no longer closes onto its pill.
                if progress > 0 {
                    queueList
                        .opacity(Double(progress))
                        .allowsHitTesting(progress == 1)
                        .accessibilityHidden(progress < 1)
                        .simultaneousGesture(listPullDown(travel: travel))
                } else {
                    Color.clear
                }
            }
            .padding(.horizontal, Self.sideMargin)
            .frame(width: column)
            .frame(width: proxy.size.width)
        }
        .foregroundStyle(.white)
        .background { backdrop }
        // Dark in both schemes: over the cover backdrop, the player is immersive.
        .environment(\.colorScheme, .dark)
    }

    /// Where the title starts over a cover that spans the page: on an iPad's
    /// whole screen, where the page is tall enough to show most of it over the
    /// controls. Nil where the cover is set in the page. The sheet asks it too:
    /// it covers the status bar only for such a cover.
    static func coverFoot(in size: CGSize, hasCover: Bool, sizeClass: UserInterfaceSizeClass?) -> CGFloat? {
        let foot = size.height - QueueRevealLayout.roomUnderHeading
        guard hasCover, size.width > 0, TabSelection.standAtTop(in: sizeClass), foot >= size.width * 0.8 else { return nil }
        return foot
    }

    /// The cover's side where it stands beside the controls: on an iPad's
    /// screen wider than tall, which has no room for both one under the other.
    static func coverBeside(in size: CGSize, sizeClass: UserInterfaceSizeClass?) -> CGFloat? {
        guard TabSelection.standAtTop(in: sizeClass), size.width > size.height else { return nil }
        return max(240, min(size.width * 0.42, size.height - 160))
    }

    // MARK: - Pulling the queue

    private func setQueueOpen(_ open: Bool) {
        withAnimation(.snappy) { queueProgress = open ? 1 : 0 }
    }

    /// On the handle, either way: the player shrinks and the queue rises with
    /// the finger; let go past halfway, or flicked, it finishes the trip.
    private func queueDrag(travel: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 6, coordinateSpace: .global)
            .onChanged { value in
                let start = dragStart ?? queueProgress
                dragStart = start
                queueProgress = clamp(start - value.translation.height / travel)
            }
            .onEnded { value in
                let start = dragStart ?? queueProgress
                dragStart = nil
                setQueueOpen(clamp(start - value.predictedEndTranslation.height / travel) > 0.5)
            }
    }

    /// The list pulled down from its top folds the queue away the same way.
    private func listPullDown(travel: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 10, coordinateSpace: .global)
            .onChanged { value in
                // A title held by its grip moves in the list, not the list.
                guard dragged == nil else { return }
                guard queueProgress > 0, dragStart != nil || (isListAtTop && value.translation.height > 0) else { return }
                let start = dragStart ?? 1
                dragStart = start
                queueProgress = clamp(start - max(0, value.translation.height) / travel)
            }
            .onEnded { value in
                guard let start = dragStart else { return }
                dragStart = nil
                setQueueOpen(clamp(start - value.predictedEndTranslation.height / travel) > 0.5)
            }
    }

    private func clamp(_ value: CGFloat) -> CGFloat { min(1, max(0, value)) }

    private func mix(_ from: CGFloat, _ to: CGFloat, _ progress: CGFloat) -> CGFloat {
        from + (to - from) * progress
    }

    /// An opacity along the pull. With `to` 0, it fades out until `from`;
    /// otherwise it fades in between `from` and `to`.
    private func ramp(_ progress: CGFloat, from start: CGFloat, to end: CGFloat) -> Double {
        if end == 0 { return Double(max(0, 1 - progress / start)) }
        return Double(min(1, max(0, (progress - start) / (end - start))))
    }

    // MARK: - Parts

    private var backdrop: some View {
        PlayerBackdrop(coverURL: item.coverURL)
            .ignoresSafeArea()
    }

    private var heading: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                titleButton(Text(item.title)
                    .font(.title2.bold())
                    .lineLimit(2))
                if let subtitle = item.subtitle {
                    Text(subtitle)
                        .font(.body)
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(1)
                }
                bookLeft
                    .padding(.top, 2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            bookButton
        }
    }

    /// The heading shrunk beside the small cover, over the pulled-up queue.
    private var banner: some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                titleButton(Text(item.title)
                    .font(.title3.bold())
                    .lineLimit(1))
                if let subtitle = item.subtitle {
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(1)
                }
                bookLeft
            }
            .animation(.smooth, value: item.failure == nil && item.progress.duration > 0)
            .frame(maxWidth: .infinity, alignment: .leading)
            bookButton
        }
    }

    /// "11h47 restantes · 46%", under the subtitle; nothing while the
    /// recording's length is unknown or it fails.
    @ViewBuilder
    private var bookLeft: some View {
        if item.failure == nil, item.progress.duration > 0 {
            Text(ListeningText.summary(item.progress))
                .contentTransition(.numericText())
                .font(.footnote.weight(.semibold).monospacedDigit())
                .foregroundStyle(.white.opacity(0.7))
                .lineLimit(1)
                .transition(.opacity)
        }
    }

    /// The title opens the book's page too, as the book beside it.
    private func titleButton(_ title: some View) -> some View {
        Button { onAction(.openBook) } label: { title }
            .buttonStyle(.plain)
            // Not disabled, which would dim the title: only untouchable.
            .allowsHitTesting(item.hasBook)
            .accessibilityHint(item.hasBook ? Text("Ouvre la fiche du livre") : Text(verbatim: ""))
    }

    /// An open book: it says where it leads, where three dots promised a menu.
    private var bookButton: some View {
        Button { onAction(.openBook) } label: {
            Image(systemName: "book")
                .font(.system(size: 16, weight: .semibold))
                .frame(width: 36, height: 36)
                .glassEffect(.regular.interactive(), in: .circle)
                // Touched on 44 pt, drawn on 36.
                .contentShape(.rect.inset(by: -4))
        }
        .buttonStyle(.plain)
        .disabled(!item.hasBook)
        .accessibilityLabel(Text("Fiche du livre"))
    }

    private var grabber: some View {
        Capsule()
            .fill(.white.opacity(0.5))
            .frame(width: 36, height: 5)
    }

    /// At the foot of the player: touched, it opens the queue; pulled up,
    /// the queue follows the finger.
    private var openQueueHandle: some View {
        VStack(spacing: 14) {
            grabber
            Text("À suivre")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.white.opacity(0.7))
        }
        .padding(.top, 12)
        .frame(maxWidth: .infinity, minHeight: 60, alignment: .top)
        .contentShape(.rect)
        // Not a Button: a button would fire at the end of a short pull and
        // open the queue the finger meant to let fall back.
        .onTapGesture { setQueueOpen(true) }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { setQueueOpen(true) }
    }

    /// Over the queue: touched, it folds the queue away; pulled down, the
    /// player grows back with the finger.
    private var queueHeader: some View {
        VStack(spacing: 8) {
            grabber
                .frame(maxWidth: .infinity, minHeight: 24)
            Text("À suivre")
                .font(.title3.bold())
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .contentShape(.rect)
        .onTapGesture { setQueueOpen(false) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Replier la file"))
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { setQueueOpen(false) }
    }

    @ViewBuilder
    private var queueList: some View {
        if let queue = item.queue {
            if queue.isEmpty {
                EmptyState(
                    systemImage: "text.line.first.and.arrowtriangle.forward",
                    title: "Rien à suivre",
                    message: "Les livres audio en cours et à lire s'enchaîneront ici, une fois ce livre fini."
                )
                .frame(maxHeight: .infinity, alignment: .top)
            } else {
                // Across the whole sheet, the rows kept in the player's margins:
                // the lifted row's glass runs from edge to edge, unclipped.
                ScrollView {
                    LazyVStack(spacing: 0) {
                        ForEach(dragged == nil ? queue : arranged) { entry in
                            queueRow(entry, in: queue)
                        }
                    }
                    .sensoryFeedback(.selection, trigger: arranged.map(\.id)) { _, _ in dragged != nil }
                    .sensoryFeedback(.impact(weight: .light), trigger: dragged) { old, new in old == nil && new != nil }
                }
                .scrollPosition($listScroll)
                .contentMargins(.horizontal, Self.sideMargin, for: .scrollContent)
                .scrollIndicators(.hidden)
                .onScrollGeometryChange(for: Bool.self) { geometry in
                    geometry.contentOffset.y <= -geometry.contentInsets.top + 1
                } action: { _, atTop in
                    isListAtTop = atTop
                }
                .onScrollGeometryChange(for: ScrollGeometry.self) { $0 } action: { _, geometry in
                    listGeometry = geometry
                }
                .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { listFrame = $0 }
                .padding(.horizontal, -Self.sideMargin)
            }
        } else {
            ProgressView()
                .tint(.white)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    /// A title of the queue: touched, it plays; held by its grip, it moves
    /// up and down the list, the others making room. The title on top, the
    /// subtitle under it, both against the cover's top; the share heard,
    /// on a title under way, right after the title, which gives way first.
    private func queueRow(_ entry: ListeningQueueEntry, in queue: [ListeningQueueEntry]) -> some View {
        let isDragged = dragged == entry.id
        let index = (dragged == nil ? queue : arranged).firstIndex { $0.id == entry.id } ?? 0
        return HStack(spacing: 0) {
            Button {
                setQueueOpen(false)
                onAction(.play(entry.title))
            } label: {
                HStack(alignment: .top, spacing: 14) {
                    PlayerArtwork(url: entry.title.coverURL, size: 56, cornerRadius: 6)
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 8) {
                            Text(entry.title.title)
                                .font(.body.weight(.semibold))
                                .lineLimit(1)
                            if let heard = entry.heard {
                                Pill(text: (Double(heard) / 100).formatted(.percent), font: .caption.weight(.semibold))
                                    .fixedSize()
                            }
                        }
                        if let subtitle = entry.title.subtitle {
                            Text(subtitle)
                                .font(.subheadline)
                                .foregroundStyle(.white.opacity(0.7))
                                .lineLimit(1)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.top, 10)
                .frame(maxHeight: .infinity, alignment: .top)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("Écouter \(entry.title.title)"))
            grip(entry, in: queue)
        }
        .frame(height: Self.queueRowHeight)
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(.white.opacity(isDragged ? 0 : 0.14))
                .frame(height: 0.5)
                .padding(.leading, 70)
        }
        .background {
            if isDragged {
                // Edge to edge: the glass lifts the whole line of the sheet.
                Rectangle()
                    .fill(.clear)
                    .glassEffect(.regular, in: .rect)
                    .shadow(color: .black.opacity(0.35), radius: 18, y: 10)
                    .padding(.horizontal, -Self.sideMargin)
            }
        }
        .scaleEffect(isDragged ? 1.03 : 1)
        .offset(y: isDragged ? heldOffset - CGFloat(index - dragStartIndex) * Self.queueRowHeight : 0)
        .zIndex(isDragged ? 1 : 0)
        .animation(.snappy, value: isDragged)
        .accessibilityActions {
            if index > 0 {
                Button("Monter") { move(entry, to: index - 1, in: queue) }
            }
            if index < queue.count - 1 {
                Button("Descendre") { move(entry, to: index + 1, in: queue) }
            }
        }
    }

    /// Three lines at the end of the row: a finger on them lifts the title
    /// and drags it where it should play.
    private func grip(_ entry: ListeningQueueEntry, in queue: [ListeningQueueEntry]) -> some View {
        Image(systemName: "line.3.horizontal")
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(.white.opacity(dragged == entry.id ? 1 : 0.45))
            .frame(width: 44, height: Self.queueRowHeight)
            .contentShape(.rect)
            .highPriorityGesture(
                DragGesture(minimumDistance: 0, coordinateSpace: .global)
                    .onChanged { value in
                        if dragged == nil {
                            arranged = queue
                            dragStartIndex = queue.firstIndex { $0.id == entry.id } ?? 0
                            dragStartScroll = listGeometry?.contentOffset.y ?? 0
                            dragged = entry.id
                            scrollNearEdges(holding: entry.id)
                        }
                        dragOffset = value.translation.height
                        fingerY = value.location.y
                        rearrange(around: entry.id)
                    }
                    .onEnded { _ in
                        let moved = arranged.map(\.id) != queue.map(\.id)
                        if moved { onAction(.reorder(arranged)) }
                        withAnimation(.snappy) {
                            dragged = nil
                            dragOffset = 0
                        }
                    }
            )
            .accessibilityHidden(true)
    }

    /// How far the held title has come in the list: the finger's way plus
    /// the way the list scrolled under it.
    private var heldOffset: CGFloat {
        dragOffset + (listGeometry?.contentOffset.y ?? dragStartScroll) - dragStartScroll
    }

    /// The others make room where the held title now stands.
    private func rearrange(around id: String) {
        let target = min(
            arranged.count - 1,
            max(0, dragStartIndex + Int((heldOffset / Self.queueRowHeight).rounded()))
        )
        if let current = arranged.firstIndex(where: { $0.id == id }), current != target {
            withAnimation(.snappy) {
                arranged.move(fromOffsets: [current], toOffset: target > current ? target + 1 : target)
            }
        }
    }

    /// While a title is held, a finger near the top or the foot of the list
    /// scrolls it that way, the faster the closer, and the title rides along.
    private func scrollNearEdges(holding id: String) {
        Task { @MainActor in
            // never cancelled: nothing holds this task, the end of the drag stops it
            while dragged == id {
                try? await Task.sleep(for: .milliseconds(16))
                guard dragged == id, let geometry = listGeometry, listFrame.height > 0 else { continue }
                let zone = min(Self.autoScrollZone, listFrame.height / 3)
                let intoTop = listFrame.minY + zone - fingerY
                let intoFoot = fingerY - (listFrame.maxY - zone)
                let speed: CGFloat = intoTop > 0
                    ? -12 * min(1, intoTop / zone)
                    : intoFoot > 0 ? 12 * min(1, intoFoot / zone) : 0
                guard speed != 0 else { continue }
                let top = -geometry.contentInsets.top
                let bottom = max(top, geometry.contentSize.height - geometry.containerSize.height + geometry.contentInsets.bottom)
                let next = min(bottom, max(top, geometry.contentOffset.y + speed))
                guard next != geometry.contentOffset.y else { continue }
                listScroll.scrollTo(y: next)
                rearrange(around: id)
            }
        }
    }

    /// One step up or down, for VoiceOver.
    private func move(_ entry: ListeningQueueEntry, to target: Int, in queue: [ListeningQueueEntry]) {
        var reordered = queue
        guard let current = reordered.firstIndex(where: { $0.id == entry.id }) else { return }
        reordered.move(fromOffsets: [current], toOffset: target > current ? target + 1 : target)
        withAnimation(.snappy) { onAction(.reorder(reordered)) }
    }

    /// Why it does not play; the time left in the book sits on the chapter's
    /// line. Downloading and waiting for the network show nothing: they
    /// happen in silence.
    private var summary: some View {
        Text(item.failure ?? "")
            .contentTransition(.numericText())
            .font(.footnote)
            .foregroundStyle(.white.opacity(0.7))
    }

    private var chapterBar: some View {
        let progress = item.progress
        let fraction = scrubbing ?? progress.chapterFraction
        let chapter = progress.chapter
        let shownElapsed = chapter.map { fraction * $0.length } ?? progress.chapterElapsed
        let shownRemaining = chapter.map { $0.length - shownElapsed } ?? progress.chapterRemaining
        return VStack(spacing: 8) {
            GeometryReader { bar in
                Capsule()
                    .fill(.white.opacity(0.25))
                    .overlay(alignment: .leading) {
                        Capsule()
                            .fill(.white)
                            .frame(width: bar.size.width * fraction)
                    }
                    .frame(height: scrubbing == nil ? 6 : 10)
                    .frame(maxHeight: .infinity)
                    .contentShape(.rect)
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .onChanged { value in
                                scrubbing = min(1, max(0, value.location.x / bar.size.width))
                            }
                            .onEnded { _ in
                                if let scrubbing, let chapter {
                                    onAction(.seek(chapter.start + scrubbing * chapter.length))
                                }
                                scrubbing = nil
                            }
                    )
                    .animation(.snappy, value: scrubbing == nil)
            }
            .frame(height: 22)
            .disabled(item.isLoading || chapter == nil)
            .accessibilityElement()
            .accessibilityLabel(Text("Position dans le chapitre"))
            .accessibilityValue(Text(ListeningText.clock(shownElapsed)))

            HStack {
                Text(ListeningText.clock(shownElapsed))
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let chapterLine = ListeningText.chapterOfCount(progress) {
                    Text(chapterLine)
                        .foregroundStyle(.white)
                        .layoutPriority(1)
                }
                Text("−\(ListeningText.clock(shownRemaining))")
                    .frame(maxWidth: .infinity, alignment: .trailing)
            }
            .font(.caption.weight(.semibold).monospacedDigit())
            .foregroundStyle(.white.opacity(0.7))
            .padding(.top, -6)
        }
    }

    private var controls: some View {
        HStack {
            controlButton("backward.end.fill", size: 26, label: "Chapitre précédent") {
                onAction(.previousChapter)
            }
            Spacer()
            controlButton("gobackward.30", size: 34, label: "Reculer de 30 secondes") {
                onAction(.skip(-AudiblePlayer.skipInterval))
            }
            Spacer()
            Button { onAction(.togglePlay) } label: {
                Group {
                    if item.isLoading {
                        WorkingRing().foregroundStyle(.white).environment(\.workingRingSize, 44)
                            .transition(.opacity)
                    } else {
                        Image(systemName: item.isPlaying ? "pause.fill" : "play.fill")
                            .font(.system(size: 50))
                            .contentTransition(.symbolEffect(.replace))
                            .transition(.opacity)
                    }
                }
                .animation(.smooth(duration: 0.3), value: item.isLoading)
                .animation(.smooth(duration: 0.3), value: item.isPlaying)
                .frame(width: 80, height: 80)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .disabled(item.isLoading)
            .accessibilityLabel(Text(item.isPlaying ? "Pause" : "Lecture"))
            Spacer()
            controlButton("goforward.30", size: 34, label: "Avancer de 30 secondes") {
                onAction(.skip(AudiblePlayer.skipInterval))
            }
            Spacer()
            controlButton("forward.end.fill", size: 26, label: "Chapitre suivant") {
                onAction(.nextChapter)
            }
            .disabled(item.progress.nextChapterStart == nil)
        }
        .padding(.horizontal, -2)
    }

    private func controlButton(
        _ symbol: String,
        size: CGFloat,
        label: LocalizedStringKey,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: size))
                .frame(width: 52, height: 52)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(item.isLoading)
        .accessibilityLabel(Text(label))
    }

    /// Off, the moon and the three choices; on, one white capsule counting
    /// down to the pause, which turns the timer off when touched. The choice
    /// touched grows into the capsule and the other choices fade where they
    /// stand, while the moon rolls along to it, a turn on itself and a little
    /// bounce as it lands, filling and turning black on the way; turned off,
    /// it rolls back to its place the other way. Under "Reduce Motion", a
    /// plain fade.
    private var sleepTimer: some View {
        let running: (minutes: Int, endsAt: Date)? = if let minutes = item.sleepMinutes,
            let endsAt = item.sleepEndsAt { (minutes, endsAt) } else { nil }
        return Group {
            if reduceMotion {
                Group {
                    if let running {
                        sleepChoice(running.minutes, endsAt: running.endsAt)
                    } else {
                        sleepChoices(running: nil)
                    }
                }
                .transition(.opacity)
            } else {
                sleepChoices(running: running)
                    .overlay { rollingMoon(isOn: running != nil) }
            }
        }
        .animation(reduceMotion ? .easeInOut(duration: 0.2) : .smooth(duration: 0.35), value: item.sleepMinutes)
        .onChange(of: item.sleepMinutes == nil) { _, isOff in
            // Rolling right turns it clockwise, rolling back the other way.
            guard !reduceMotion else { return }
            withAnimation(Self.moonRoll) { moonTurns += isOff ? -1 : 1 }
        }
    }

    /// The moon's roll: a playful spring, a touch longer than the capsule's
    /// growth, so the moon lands once the capsule is there.
    private static let moonRoll = Animation.spring(duration: 0.6, bounce: 0.35)

    /// The moon and the choices, or only the running one once set.
    private func sleepChoices(running: (minutes: Int, endsAt: Date)?) -> some View {
        HStack(spacing: 12) {
            if running == nil {
                moonSlot(isOn: false)
                    .padding(.trailing, 4)
                    .transition(.opacity)
            }
            ForEach(AudiblePlayer.sleepChoices, id: \.self) { minutes in
                if running == nil || running?.minutes == minutes {
                    sleepChoice(minutes, endsAt: running?.endsAt)
                        .transition(.scale(scale: 0.8).combined(with: .opacity))
                }
            }
        }
    }

    /// Where the moon rests, beside the choices or in the countdown. Under
    /// "Reduce Motion" it is drawn there; otherwise the one rolling moon
    /// lies over it.
    @ViewBuilder
    private func moonSlot(isOn: Bool) -> some View {
        let side: CGFloat = isOn ? 16 : 22
        if reduceMotion {
            moon(isOn: isOn)
                .frame(width: side, height: side)
                .accessibilityHidden(true)
        } else {
            Color.clear
                .frame(width: side, height: side)
                .matchedGeometryEffect(id: isOn ? "moon-on" : "moon-off", in: sleepSpace, properties: .position, isSource: true)
        }
    }

    /// The one moon, rolling from its slot beside the choices to the
    /// countdown's and back: the same view all along, so it turns on the way.
    private func rollingMoon(isOn: Bool) -> some View {
        moon(isOn: isOn)
            .rotationEffect(.degrees(moonTurns * 360))
            .matchedGeometryEffect(id: isOn ? "moon-on" : "moon-off", in: sleepSpace, properties: .position, isSource: false)
            .animation(Self.moonRoll, value: isOn)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    /// The moon: an outline in white beside the choices, filled and black,
    /// a little smaller, on the white countdown.
    private func moon(isOn: Bool) -> some View {
        ZStack {
            Image(systemName: "moon").opacity(isOn ? 0 : 1)
            Image(systemName: "moon.fill").opacity(isOn ? 1 : 0)
        }
        .font(.system(size: 20, weight: .medium))
        .foregroundStyle(isOn ? Color.black : Color.white)
        // Black only once on the white capsule, never over the backdrop;
        // white again as soon as it leaves.
        .animation(isOn ? .easeOut(duration: 0.2).delay(0.25) : .easeOut(duration: 0.15), value: isOn)
        .scaleEffect(isOn ? 0.78 : 1)
    }

    /// One choice: glass "20 min" while off; once it runs, the white capsule
    /// that counts itself down, with no timer driving the page.
    private func sleepChoice(_ minutes: Int, endsAt: Date?) -> some View {
        Button { onAction(.sleep(minutes: minutes)) } label: {
            Group {
                if let endsAt {
                    let left = Text(timerInterval: Date.now...max(Date.now, endsAt), countsDown: true)
                    HStack(spacing: 8) {
                        moonSlot(isOn: true)
                        Text("Arrêt dans \(left)")
                            .monospacedDigit()
                        Image(systemName: "xmark")
                            .font(.caption.weight(.bold))
                    }
                    .padding(.horizontal, 4)
                    .transition(.opacity)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(Text("Éteindre le minuteur"))
                    .accessibilityValue(left)
                } else {
                    Text("\(minutes) min")
                        .transition(.opacity)
                        .accessibilityLabel(Text("Arrêter dans \(minutes) minutes"))
                }
            }
            .font(.subheadline.weight(.semibold))
        }
        .buttonStyle(.action(endsAt == nil ? .glass : .white, height: 40))
    }
}

/// The player's ground: its cover, blown up and blurred, over black. The
/// sheet draws it too, so the colours stay while it shrinks into its pill.
struct PlayerBackdrop: View {
    let coverURL: URL?

    var body: some View {
        Color.black
            .overlay {
                if let coverURL {
                    CoverEffectImage(url: coverURL, effect: .backdrop) { Color.clear }
                        .scaleEffect(1.6)
                        .brightness(-0.1)
                }
            }
            .clipped()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

/// Lays the player out between its two states, `progress` from 0 (the whole
/// player, the queue's handle at the foot) to 1 (the cover shrunk beside the
/// title, the controls under it, the queue below). Every part is measured in
/// both states and placed in between, so a finger moves them all at once.
/// Subviews, in order: cover, heading, banner, chapter bar, controls, sleep
/// timer, the handle at the foot, the queue's header, the queue's list.
private struct QueueRevealLayout: Layout {
    var progress: CGFloat
    /// The cover's side when it spans the page, wider than the column: it then
    /// starts at the page's very top, and the parts under it hang from the foot.
    var bleed: CGFloat?
    /// The cover's side when it stands left of everything else, still while
    /// the queue rises on its right.
    var beside: CGFloat?

    var animatableData: CGFloat {
        get { progress }
        set { progress = newValue }
    }

    static let bannerArtwork: CGFloat = 64
    static let controlsScale: CGFloat = 0.8
    /// Between the cover and what stands beside it.
    static let besideGap: CGFloat = 56
    private static let handleHeight: CGFloat = 60

    /// The cover's side on the whole player. A phone keeps it at 300 points; in
    /// the wide column it spans the column, less where the height is short,
    /// so the controls and the queue's handle always keep their room under it.
    static func artworkSize(in size: CGSize) -> CGFloat {
        guard size.width >= wideColumn else { return min(300, size.width - 38) }
        return min(size.width, max(300, size.height - roomUnderCover))
    }

    /// Wider than the column of any phone held upright.
    private static let wideColumn: CGFloat = 480
    /// The cover's top margin, the heading, the bar, the controls, the sleep
    /// timer, a failure's line and the handle.
    private static let roomUnderCover: CGFloat = 540
    /// From the heading's top to the page's foot, under a cover that spans it.
    static let roomUnderHeading: CGFloat = 420

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        proposal.replacingUnspecifiedDimensions()
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard subviews.count == 9 else { return }
        let p = min(1, max(0, progress))
        func mix(_ from: CGFloat, _ to: CGFloat) -> CGFloat { from + (to - from) * p }
        func height(_ index: Int, width: CGFloat) -> CGFloat {
            subviews[index].sizeThatFits(ProposedViewSize(width: width, height: nil)).height
        }
        func place(_ index: Int, x: CGFloat = 0, y: CGFloat, width: CGFloat, height: CGFloat? = nil) {
            subviews[index].place(
                at: CGPoint(x: bounds.minX + x, y: bounds.minY + y),
                anchor: .topLeading,
                proposal: ProposedViewSize(width: width, height: height)
            )
        }

        // What stands beside the cover starts past it.
        let left = beside.map { $0 + Self.besideGap } ?? 0
        let width = max(0, bounds.width - left)
        let full = bleed ?? beside ?? Self.artworkSize(in: bounds.size)
        let small = Self.bannerArtwork
        let headingHeight = height(1, width: width)
        let bannerHeight = height(2, width: beside == nil ? width - small - 14 : width)
        let barHeight = height(3, width: width)
        let controlsHeight = height(4, width: width)
        let sleepHeight = height(5, width: width)
        let headerHeight = height(7, width: width)

        // The whole player.
        let foldedCover: CGFloat = bleed == nil ? 48 : 0
        let foldedHandle = bounds.height - Self.handleHeight
        // Under a cover that spans the page, large text or a failure's line
        // climbs over it rather than down onto the handle.
        let underHeading = headingHeight + 22 + barHeight + 26 + controlsHeight + 26 + sleepHeight + 12
        let foldedHeading: CGFloat = if beside != nil {
            // Centred on the cover, unless large text needs the room above.
            max(40, min((bounds.height - underHeading) / 2, foldedHandle - underHeading))
        } else if bleed != nil {
            min(bounds.height - Self.roomUnderHeading, foldedHandle - underHeading)
        } else {
            foldedCover + full + 30
        }
        // The queue pulled up.
        // Clear of the status bar and the grabber where the page starts under them.
        let openCover: CGFloat = bleed == nil ? 40 : 72
        let openBar = openCover + small + 30
        let openControls = openBar + barHeight + 14
        let openHeader = openControls + controlsHeight * Self.controlsScale + 10

        // Every part under the cover hangs from the one above it, so nothing
        // crosses on the way: the heading's room closes as it fades.
        let coverSide = mix(full, small)
        let coverY = mix(foldedCover, openCover)
        if beside != nil {
            place(0, y: (bounds.height - full) / 2, width: full, height: full)
        } else {
            place(0, x: mix((width - full) / 2, 0), y: coverY, width: full, height: full)
        }
        let headingY = mix(foldedHeading, openCover + small + 30)
        place(1, x: left, y: headingY, width: width)
        if beside != nil {
            place(2, x: left, y: openCover + (small - bannerHeight) / 2, width: width)
        } else {
            let bannerLeft = coverSide + 14
            place(2, x: bannerLeft, y: coverY + (coverSide - bannerHeight) / 2, width: max(0, width - bannerLeft))
        }
        let barY = headingY + mix(headingHeight + 22, 0)
        place(3, x: left, y: barY, width: width)
        let controlsY = barY + barHeight + mix(26, 14)
        place(4, x: left, y: controlsY, width: width)
        let controlsShown = controlsHeight * mix(1, Self.controlsScale)
        place(5, x: left, y: controlsY + controlsShown + 26, width: width)
        let handleY = mix(foldedHandle, openHeader)
        place(6, x: left, y: handleY, width: width, height: Self.handleHeight)
        place(7, x: left, y: handleY, width: width)
        let listY = handleY + headerHeight + 10
        place(8, x: left, y: listY, width: width, height: max(0, bounds.height - listY))
    }
}

/// A cover from edge to edge: its foot melts into its own blur, then into the
/// player's ground, by where the heading starts. Baked once like every melt.
/// It comes back whole as the queue shrinks it to a banner.
struct PlayerCoverBleed: ViewModifier {
    /// Nil leaves the cover as it is.
    let url: URL?
    let side: CGFloat
    /// Where the heading starts, from the cover's top.
    let foot: CGFloat
    var progress: CGFloat = 0

    /// How far over the heading the cover starts to melt.
    private static let melting: CGFloat = 190

    /// Never past the cover's own foot, which a tall window leaves over the heading.
    private var end: CGFloat { min(foot, side) }

    func body(content: Content) -> some View {
        if let url {
            content
                .overlay {
                    CoverEffectImage(url: url, effect: melt) { Color.clear }
                        .frame(width: side, height: side)
                        .clipped()
                        .opacity(Double(max(0, 1 - progress * 3)))
                        .allowsHitTesting(false)
                }
                .mask {
                    LinearGradient(
                        stops: [
                            .init(color: .black, location: 0),
                            .init(color: .black, location: min(1, (end - 70) / side)),
                            .init(color: .black.opacity(Double(min(1, progress * 3))), location: 1),
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }
        } else {
            content
        }
    }

    private var melt: CoverEffect {
        .melt(
            width: Int(side / 2),
            height: Int(side / 2),
            blur: 16,
            fadeStart: Double(max(0, end - Self.melting) / side),
            fadeEnd: Double(max(0, end - 20) / side),
            dimming: 0.15
        )
    }
}

extension PlayerPage.Item {
    static let preview = PlayerPage.Item(
        title: ListeningTitle.preview.title,
        subtitle: ListeningTitle.preview.subtitle,
        coverURL: ListeningTitle.preview.coverURL,
        progress: .preview,
        isPlaying: true,
        isLoading: false,
        failure: nil,
        sleepMinutes: nil
    )

    func with(queue: [ListeningQueueEntry]) -> Self {
        var item = self
        item.queue = queue
        return item
    }

    func withSleep(_ minutes: Int?, left: TimeInterval = 12 * 60 + 34) -> Self {
        var item = self
        item.sleepMinutes = minutes
        item.sleepEndsAt = minutes.map { _ in Date.now.addingTimeInterval(left) }
        return item
    }

    func withQueue(_ queue: [ListeningQueueEntry]?) -> Self {
        var item = self
        item.queue = queue
        return item
    }
}

#Preview("Queue") {
    PlayerPage(item: .preview.withQueue(ListeningQueueEntry.previews), isQueueOpen: true) { _ in }
}

#Preview("Queue empty") {
    PlayerPage(item: .preview.withQueue([]), isQueueOpen: true) { _ in }
}

#Preview("Queue halfway") {
    PlayerPage(item: .preview.withQueue(ListeningQueueEntry.previews), queueProgress: 0.45) { _ in }
}

#Preview("Playing") {
    PlayerPage(item: .preview) { _ in }
}

/// Beside the controls on an iPad's canvas alone.
#Preview("iPad held wide", traits: .fixedLayout(width: 1133, height: 744)) {
    PlayerPage(item: .preview.withQueue(ListeningQueueEntry.previews)) { _ in }
        .environment(\.horizontalSizeClass, .regular)
}

#Preview("Loading") {
    PlayerPage(
        item: PlayerPage.Item(
            title: "Endymion",
            subtitle: "Les Cantos d'Hypérion · Tome 3",
            coverURL: ListeningTitle.preview.coverURL,
            progress: ListeningProgress(elapsed: 0, duration: 0, chapters: []),
            isPlaying: false,
            isLoading: true,
            failure: nil,
            sleepMinutes: nil
        )
    ) { _ in }
}

#Preview("Sleep timer on") {
    PlayerPage(
        item: PlayerPage.Item(
            title: "Endymion",
            subtitle: "Les Cantos d'Hypérion · Tome 3",
            coverURL: ListeningTitle.preview.coverURL,
            progress: .preview,
            isPlaying: true,
            isLoading: false,
            failure: nil,
            sleepMinutes: 20,
            sleepEndsAt: .now.addingTimeInterval(12 * 60 + 34)
        )
    ) { _ in }
}
