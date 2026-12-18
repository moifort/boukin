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

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .body) private var textHeight: CGFloat = 120
    @State private var drag: CGFloat = 0

    private var height: CGFloat { max(162, textHeight + 48) }
    private var hasPrevious: Bool { index > 0 }
    private var hasNext: Bool { index + 1 < entries.count }

    var body: some View {
        if entries.indices.contains(index) {
            HStack(alignment: .top, spacing: 16) {
                Button { onOpen(entries[index]) } label: {
                    pages(height: height) { entry, _ in
                        BookCover(book: entry.book.book, width: 108, isBound: true)
                    }
                    .frame(width: 108)
                    .contentShape(.rect)
                    .shadow(color: .black.opacity(0.35), radius: 12, y: 7)
                }
                .buttonStyle(.plain)
                .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 4) {
                    Button { onOpen(entries[index]) } label: {
                        pages(height: height - 48) { entry, position in
                            details(entry.book.book, position: position)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("friend-reading-book")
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
                if entries.count > 1 { controls.offset(x: 16) }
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
            Text(book.title)
                .font(.title2.bold())
                .lineLimit(2)
                .minimumScaleFactor(0.8)
            Text([book.authorLine, book.series?.volume.map { String(localized: "Tome \($0)") }]
                .compactMap { $0 }.joined(separator: " · "))
                .font(.subheadline)
                .foregroundStyle(.heroSecondary)
                .lineLimit(1)
            Label(duration(book), systemImage: "clock")
                .font(.footnote.weight(.medium))
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func duration(_ book: Book) -> String {
        guard let start = book.startedAt ?? book.shelvedAt else {
            return PosterLabel.of(book, in: .recent).caption
        }
        switch start.daysAgo() {
        case 0: return String(localized: "Aujourd'hui")
        case 1: return String(localized: "Depuis hier")
        case let days: return String(localized: "Depuis \(days) jours")
        }
    }

    private var controls: some View {
        VStack(spacing: 0) {
            Button { turn(-1) } label: {
                Image(systemName: "chevron.up").frame(width: 40, height: 44).contentShape(.rect)
            }
            .accessibilityLabel("Lecture précédente")
            .disabled(!hasPrevious)
            // Bound the dots even when every friend is shown.
            let start = max(0, min(index - 2, entries.count - 5))
            VStack(spacing: 5) {
                ForEach(start..<min(start + 5, entries.count), id: \.self) { position in
                    Capsule()
                        .fill(.primary.opacity(position == index ? 1 : 0.35))
                        .frame(width: 6, height: position == index ? 20 : 6)
                }
            }
            .accessibilityHidden(true)
            Button { turn(1) } label: {
                Image(systemName: "chevron.down").frame(width: 40, height: 44).contentShape(.rect)
            }
            .accessibilityLabel("Lecture suivante")
            .disabled(!hasNext)
        }
        .font(.caption.weight(.bold))
        .buttonStyle(.plain)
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
