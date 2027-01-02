import SwiftUI

/// What stands in the reading hero's place when nobody shown has a book open:
/// the last book finished, in the same footprint, so the page keeps its shape
/// from one friend to the next.
struct FriendLastReadHero: View {
    let entry: FriendsShelfEntry
    let owner: Friend?
    /// One friend shown: they are between two books. Every friend: nobody reads.
    let isOne: Bool
    let onOpen: () -> Void
    let onProfile: (Friend) -> Void
    /// Larger cover and text on an iPad; nil follows the device.
    var isLarge: Bool? = nil

    @Environment(\.horizontalSizeClass) private var sizeClass
    @ScaledMetric(relativeTo: .body) private var textHeight: CGFloat = 120

    private var book: Book { entry.book.book }
    private var resolvedLarge: Bool { isLarge ?? TabSelection.standAtTop(in: sizeClass) }
    private var coverWidth: CGFloat {
        resolvedLarge ? BookHero<EmptyView>.tabletCoverWidth : BookHero<EmptyView>.phoneCoverWidth
    }
    private var profileRoom: CGFloat { resolvedLarge ? 56 : 48 }
    private var height: CGFloat { max(coverWidth * 1.5, textHeight + profileRoom) }

    var body: some View {
        HStack(alignment: .top, spacing: resolvedLarge ? 28 : 16) {
            Button(action: onOpen) {
                BookCover(book: book, width: coverWidth, showsAudioTag: false, isBound: true)
                    .saturation(0.75)
                    .brightness(-0.08)
                    .shadow(color: .black.opacity(0.35), radius: 12, y: 7)
                    .frame(width: coverWidth, height: height, alignment: .top)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 4) {
                Button(action: onOpen) {
                    details
                        .largerText(isOn: resolvedLarge)
                        .frame(
                            maxWidth: .infinity,
                            minHeight: resolvedLarge ? height - profileRoom : nil,
                            alignment: .topLeading
                        )
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("friend-last-read-book")
                if let owner {
                    FriendProfileButton(friend: owner) { onProfile(owner) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 20)
    }

    private var details: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Group {
                    if isOne {
                        Text("Entre deux lectures")
                    } else {
                        Text("Personne ne lit en ce moment")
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
            if let finished {
                Text(finished)
                    .font(.footnote.weight(.medium))
                    .lineLimit(1)
            }
        }
    }

    private var finished: String? {
        guard let date = book.finishedAt ?? book.shelvedAt else { return nil }
        switch date.daysAgo() {
        case 0: return String(localized: "Terminé aujourd'hui")
        case 1: return String(localized: "Terminé hier")
        case let days: return String(localized: "Terminé il y a \(days) jours")
        }
    }
}

#Preview {
    FriendLastReadHero(
        entry: FriendsShelf.preview.finished[0], owner: Friend.previews.first, isOne: true,
        onOpen: {}, onProfile: { _ in }
    )
}
