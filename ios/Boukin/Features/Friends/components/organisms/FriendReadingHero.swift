import SwiftUI

/// The open books of one friend or everyone. The cover and copy move
/// together, while the link below the copy stays within the reader's reach.
struct FriendReadingHero: View {
    let entries: [FriendsShelfEntry]
    let index: Int
    let owner: Friend?
    let onTurn: (String) -> Void
    let onOpen: (FriendsShelfEntry) -> Void
    let onProfile: (Friend) -> Void
    /// Larger cover and text on an iPad; nil follows the device.
    var isLarge: Bool? = nil

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass
    @ScaledMetric(relativeTo: .body) private var textHeight: CGFloat = 120
    @State private var drag: CGFloat = 0

    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var coverWidth: CGFloat {
        resolvedLarge ? BookHero<EmptyView>.tabletCoverWidth : BookHero<EmptyView>.phoneCoverWidth
    }
    private var profileRoom: CGFloat { resolvedLarge ? 56 : 48 }
    private var height: CGFloat { max(coverWidth * 1.5, textHeight + profileRoom) }
    private var hasPrevious: Bool { index > 0 }
    private var hasNext: Bool { index + 1 < entries.count }

    var body: some View {
        if entries.indices.contains(index) {
            HStack(alignment: .top, spacing: resolvedLarge ? 28 : 16) {
                Button { onOpen(entries[index]) } label: {
                    pages(height: height) { entry, _ in
                        BookCover(book: entry.book.book, width: coverWidth, showsAudioTag: false, isBound: true)
                    }
                    .frame(width: coverWidth)
                    .contentShape(.rect)
                    .shadow(color: .black.opacity(0.35), radius: 12, y: 7)
                }
                .buttonStyle(.plain)
                .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 4) {
                    Button { onOpen(entries[index]) } label: {
                        pages(height: height - profileRoom) { entry, position in
                            details(entry.book.book, position: position)
                                .largerText(isOn: resolvedLarge)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("friend-reading-book")
                    .accessibilityActions {
                        if hasPrevious {
                            Button("Lecture précédente") { turn(-1) }
                        }
                        if hasNext {
                            Button("Lecture suivante") { turn(1) }
                        }
                    }
                    if let owner {
                        FriendProfileButton(friend: owner) { onProfile(owner) }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.trailing, entries.count > 1 ? 24 : 0)
            }
            .contentShape(.rect)
            .gesture(VerticalPagePan(
                canGoBack: hasPrevious, canGoForward: hasNext,
                onDrag: { distance in
                    guard !reduceMotion else { return }
                    drag = min(hasPrevious ? height : 0, max(hasNext ? -height : 0, distance))
                },
                onEnd: { distance in
                    turn(abs(distance) < 38 ? 0 : (distance < 0 ? 1 : -1))
                }
            ))
            .overlay(alignment: .trailing) {
                if entries.count > 1 { pageIndicator }
            }
            .padding(.horizontal, 20)
        }
    }

    /// Keep just the visible book and its neighbours mounted, even on a
    /// large shared shelf. Each page keeps its identity as it moves.
    private func pages<Content: View>(
        height pageHeight: CGFloat,
        @ViewBuilder content: @escaping (FriendsShelfEntry, Int) -> Content
    ) -> some View {
        let range = max(0, index - 1)..<min(entries.count, index + 2)
        return ZStack(alignment: .topLeading) {
            ForEach(range, id: \.self) { position in
                content(entries[position], position)
                    .frame(height: pageHeight, alignment: .topLeading)
                    .offset(y: reduceMotion ? 0 : CGFloat(position - index) * height + drag)
                    .opacity(reduceMotion && position != index ? 0 : 1)
                    .accessibilityHidden(position != index)
                    .transition(.identity)
            }
        }
        .frame(height: pageHeight, alignment: .topLeading)
        .clipped()
    }

    private func details(_ book: Book, position: Int) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Group {
                    if entries.count == 1 {
                        Text("Lecture en cours")
                    } else {
                        Text("En cours · \(position + 1) sur \(entries.count)")
                    }
                }
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .glassEffect(.clear, in: .capsule)
                CoverTags(book: book, isFrosted: false)
            }
            Text(book.title)
                .font(.title2.bold())
                .lineLimit(2)
                .minimumScaleFactor(0.8)
            Text([book.authorLine, book.series?.volume.map { String(localized: "Tome \($0)") }]
                .compactMap { $0 }.joined(separator: " · "))
                .font(.subheadline)
                .foregroundStyle(.heroSecondary)
                .lineLimit(1)
            Text(duration(book))
                .font(.footnote.weight(.medium))
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func duration(_ book: Book) -> String {
        guard let start = book.startedAt ?? book.shelvedAt else {
            return PosterLabel.of(book, in: .recent).caption
        }
        return PosterLabel.readingFor(start, now: .now)
    }

    private var pageIndicator: some View {
        // Bound the dots even when every friend is shown.
        let start = max(0, min(index - 2, entries.count - 5))
        return VStack(spacing: 5) {
            ForEach(start..<min(start + 5, entries.count), id: \.self) { position in
                Capsule()
                    .fill(.primary.opacity(position == index ? 1 : 0.35))
                    .frame(width: 6, height: position == index ? 20 : 6)
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func turn(_ step: Int) {
        withAnimation(reduceMotion ? .easeOut(duration: 0.15) : .snappy) {
            drag = 0
            if step != 0, entries.indices.contains(index + step) {
                onTurn(entries[index + step].id)
            }
        }
    }
}

#Preview {
    FriendReadingHero(
        entries: FriendsShelf.preview.reading, index: 0, owner: Friend.previews.first,
        onTurn: { _ in }, onOpen: { _ in }, onProfile: { _ in }
    )
}
