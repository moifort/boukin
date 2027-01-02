import SwiftUI

/// A book's saga as a row of its volumes, as the TV app lists a season's
/// episodes under the one playing: the saga's name over the row, the way to
/// its screen, then each volume as the home's pile sets its covers — the
/// number inside the cover's blurred foot — the volume open on the page
/// ringed. The volumes the reader lacks sit between theirs, dimmed — an
/// announced one with its day in place of its number — and open their own
/// page, as the saga's screen opens them: a cover always opens its book. Only
/// a row that has no page to give them falls back on the saga's screen. They
/// come from a catalogue
/// already built: building one costs a model call this row must never make.
struct SeriesVolumesRow: View {
    let name: String
    /// The volumes in the order the saga runs, held or lacking.
    let volumes: [SeriesStripItem]
    /// The volume the page is about.
    let currentId: String
    let onOpenSeries: () -> Void
    let onOpenVolume: (Book) -> Void
    /// The page of a volume lacking, as the list knows it.
    let onOpenLacking: (DiscoveredVolume) -> Void
    /// The saga's catalogue is being built: a few covers wait after the
    /// volumes already known, so the row says more is on its way rather than
    /// looking complete. The volumes take their place as they arrive.
    var isCataloguing = false

    /// The cover the row is scrolled to: the volume open on the page, deep
    /// in a long saga too.
    @State private var position = ScrollPosition(idType: String.self)

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            RowHeader(title: LocalizedStringKey(name), style: .inline, action: onOpenSeries)
                .accessibilityIdentifier("book-series")
            ScrollView(.horizontal) {
                // Lazy: a long saga lacks a hundred volumes or more.
                LazyHStack(alignment: .top, spacing: 13) {
                    ForEach(volumes) { item in
                        switch item {
                        case let .owned(volume):
                            ownedCover(volume)
                        case let .missing(_, number, title, forthcoming, date, coverURL):
                            missingCover(
                                id: item.id,
                                number: number,
                                title: title,
                                forthcoming: forthcoming,
                                date: date,
                                coverURL: coverURL
                            )
                        }
                    }
                    if isCataloguing {
                        ForEach(0..<Self.waitingCount, id: \.self) { index in
                            WaitingCover(delay: Double(index) * 0.2, isAnnounced: index == 0)
                        }
                        .transition(.opacity)
                    }
                }
                .scrollTargetLayout()
            }
            // Room for the ring around the current cover. A margin, not a
            // padding: a saga that fits whole would open scrolled by the padding.
            .contentMargins(6, for: .scrollContent)
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
            .padding(-6)
            .scrollPosition($position, anchor: .center)
            .animation(.smooth, value: isCataloguing)
            .onChange(of: volumes.map(\.id), initial: true) {
                position.scrollTo(id: currentId, anchor: .center)
            }
        }
    }

    @ViewBuilder
    private func ownedCover(_ volume: Book) -> some View {
        let isCurrent = volume.id == currentId
        let caption = Self.caption(of: volume)
        Button {
            if !isCurrent { onOpenVolume(volume) }
        } label: {
            // No tags: on a book's page, its saga is in the same language and heard too.
            PosterCover(book: volume, caption: caption, showsEditionTags: false)
                .overlay {
                    if isCurrent {
                        RoundedRectangle(cornerRadius: PosterCover.cornerRadius + 3, style: .continuous)
                            .strokeBorder(.primary, lineWidth: 2)
                            .padding(-4)
                    }
                }
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("\(volume.title), \(caption)"))
        .accessibilityAddTraits(isCurrent ? [.isButton, .isSelected] : .isButton)
    }

    /// A volume the reader lacks, dimmed, with no badge: out, its number in
    /// the blurred foot; announced, its day in white there instead, as the
    /// saga's screen shows it.
    private func missingCover(
        id: String,
        number: Int?,
        title: String,
        forthcoming: Bool,
        date: String?,
        coverURL: URL?
    ) -> some View {
        let caption = number.map { String(localized: "Tome \($0)") } ?? title
        // An announced volume shows its day, or "Annoncé" before it has one.
        let day = forthcoming ? date.map(ReleaseDateText.short) ?? String(localized: "Annoncé") : nil
        // Its own page when the row has one to give and it has a number to be
        // filed at; else the saga's screen, where it is added.
        let page = number.flatMap { number in
            { onOpenLacking(DiscoveredVolume(
                number: number, title: title, date: date, isbn13: nil, coverURL: coverURL, isOut: !forthcoming
            )) }
        }
        return Button(action: page ?? onOpenSeries) {
            PosterCover(
                    book: Book(id: id, title: title, authors: [], coverURL: coverURL, status: .toRead),
                    caption: day ?? caption,
                    showsEditionTags: false,
                    dimming: day == nil ? 0.12 : 0.5
                )
                // A volume out the reader lacks is dimmed whole; an announced
                // one keeps its day bright.
                .opacity(day == nil ? 0.45 : 1)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(forthcoming ? "\(title), \(caption), à paraître" : "\(title), \(caption), à ajouter"))
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("book-series-missing")
    }

    /// How many covers wait while the catalogue is built: enough to run past
    /// the screen's edge, so the row reads as a saga still filling in.
    static let waitingCount = 3

    /// "Tome 3", or the kind of a volume outside the numbering: "Préquelle".
    static func caption(of volume: Book) -> String {
        guard let series = volume.series else { return volume.title }
        guard let number = series.volume else { return series.kind.label }
        return String(localized: "Tome \(number)")
    }
}

/// A volume not known yet, while the saga's catalogue is built: a cover's
/// shape, dimmed as a lacking volume, its line a blank bar, breathing slowly.
private struct WaitingCover: View {
    /// When its breath starts, so the covers breathe one after the other.
    let delay: Double
    /// The one cover VoiceOver reads, for the whole wait.
    let isAnnounced: Bool

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var isDim = false

    private var width: CGFloat { PosterCover.railWidth(in: sizeClass) }

    var body: some View {
        RoundedRectangle(cornerRadius: PosterCover.cornerRadius, style: .continuous)
            .fill(Color.secondary.opacity(0.22))
            .overlay(alignment: .bottom) {
                Capsule()
                    .fill(Color.secondary.opacity(0.35))
                    .frame(width: 46, height: 10)
                    .padding(.bottom, 11)
            }
            .overlay {
                RoundedRectangle(cornerRadius: PosterCover.cornerRadius, style: .continuous)
                    .strokeBorder(.white.opacity(0.18), lineWidth: 1)
            }
            .frame(width: width, height: width * 1.5)
            .opacity(isDim ? 0.5 : 1)
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.easeInOut(duration: 0.8).repeatForever().delay(delay)) { isDim = true }
            }
            .accessibilityElement()
            .accessibilityLabel(Text("Tomes de la série en chargement"))
            .accessibilityHidden(!isAnnounced)
    }
}

#Preview {
    SeriesVolumesRow(
        name: "One Piece",
        volumes: (7...10).map { number in
            .owned(Book(
                id: "op-\(number)",
                title: "One Piece",
                authors: ["Eiichiro Oda"],
                format: .manga,
                series: SeriesMembership(id: "op", name: "One Piece", volume: number, kind: .main),
                status: number < 9 ? .read : number == 9 ? .reading : .toRead
            ))
        } + [
            .missing(key: "op-11", number: 11, title: "One Piece", forthcoming: false),
            .missing(key: "op-12", number: 12, title: "One Piece", forthcoming: true, date: "2026-12-03"),
        ],
        currentId: "op-9",
        onOpenSeries: {},
        onOpenVolume: { _ in },
        onOpenLacking: { _ in }
    )
    .padding()
}

#Preview("Catalogue en cours") {
    SeriesVolumesRow(
        name: "Chronique du tueur de roi",
        volumes: [.owned(Book(
            id: "kkc-1",
            title: "Le Nom du vent",
            authors: ["Patrick Rothfuss"],
            series: SeriesMembership(id: "kkc", name: "Chronique du tueur de roi", volume: 1, kind: .main),
            status: .toRead
        ))],
        currentId: "kkc-1",
        onOpenSeries: {},
        onOpenVolume: { _ in },
        onOpenLacking: { _ in },
        isCataloguing: true
    )
    .padding(20)
}
