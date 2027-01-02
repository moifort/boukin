import SwiftUI

/// "Auteurs préférés" or "Narrateurs préférés" while none has a heart: under
/// the section's title, those the library holds the most books of, each with
/// the heart that brings their releases here. Several can be hearted in a row:
/// the card stays until the next visit. The title leads nowhere, the
/// favourites it would open being empty.
struct MissingFavoriteShelf: View {
    let title: LocalizedStringKey
    let offered: PeopleToHeart
    /// Who is hearted, by `PersonToHeart.id`.
    let hearted: Set<String>
    let onHeart: (PersonToHeart, Bool) async -> Void

    @Environment(\.dynamicTypeSize) private var typeSize

    /// Wider than the portraits, for the longest names; four and a bit fit a
    /// phone's width, so the rail says it goes on.
    private var columnWidth: CGFloat { typeSize.isAccessibilitySize ? 118 : 78 }
    /// Where the first portrait starts, under the first letter.
    private var lead: CGFloat { 16 - (columnWidth - PersonHeartTile.portraitSize) / 2 }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            NewsShelfHeader(title: title)
            VStack(alignment: .leading, spacing: 14) {
                Text("Liker pour voir leurs sorties")
                    .font(.subheadline.weight(.semibold))
                    .padding(.horizontal, 16)
                ScrollView(.horizontal) {
                    // A dozen at most, all laid out: the card is as tall as
                    // the longest name.
                    HStack(alignment: .top, spacing: 2) {
                        ForEach(offered.people) { person in
                            PersonHeartTile(
                                name: person.name,
                                initials: person.initials,
                                portraitURL: person.portraitURL,
                                isHearted: hearted.contains(person.id),
                                onHeart: { await onHeart(person, $0) }
                            )
                            .frame(width: columnWidth)
                        }
                    }
                    .padding(.horizontal, max(lead, 0))
                }
                .scrollIndicators(.hidden)
                // The ring of a hearted portrait passes the rail's top; the
                // card's own corners cut the sides.
                .scrollClipDisabled()
            }
            .padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(.white)
            // Dark in both schemes: over a cover.
            .environment(\.colorScheme, .dark)
            .background { CoverBackdrop(url: offered.coverURL, ground: .clear) }
            .clipShape(.rect(cornerRadius: 18))
            .padding(.horizontal, 20)
        }
        .accessibilityElement(children: .contain)
    }
}

/// A round portrait, its heart on the edge, the name under it: one button, the
/// heart alone being a small target. It answers as `ActionToggle` does: the
/// fill turns over at once while the heart beats, and shakes back if the
/// server refused.
private struct PersonHeartTile: View {
    let name: String
    let initials: String
    let portraitURL: URL?
    let isHearted: Bool
    let onHeart: (Bool) async -> Void

    static let portraitSize: CGFloat = 68

    /// The state as last drawn, read once the call settled.
    @State private var latest: Bool?
    @State private var turns = 0
    @State private var refusals = 0

    var body: some View {
        Button(action: turnOver) {
            VStack(spacing: 9) {
                AuthorAvatar(initials: initials, portraitURL: portraitURL, size: Self.portraitSize)
                    .overlay { ring }
                    .overlay(alignment: .bottomTrailing) { heart.offset(x: 5, y: 4) }
                Text(name)
                    .font(.caption.weight(.semibold))
                    .multilineTextAlignment(.center)
                    // In full, on as many lines as it takes.
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .onChange(of: isHearted, initial: true) { _, on in latest = on }
        .sensoryFeedback(trigger: isHearted) { _, on in on ? .success : .impact(weight: .light) }
        .accessibilityLabel(Text(verbatim: name))
        .accessibilityHint(isHearted ? Text("Retirer des préférés") : Text("Préféré"))
        .accessibilityAddTraits(isHearted ? .isSelected : [])
    }

    private func turnOver() {
        let wanted = !isHearted
        turns += 1
        let turn = turns
        Task {
            await onHeart(wanted)
            // A frame's wait lets the view take the settled state in first.
            try? await Task.sleep(for: .milliseconds(50))
            // Turned over again since, the state is that tap's to judge.
            if turn == turns, (latest ?? isHearted) != wanted { refusals += 1 }
        }
    }

    /// Glass, then white once given; the size of a small round button at
    /// every text size, to stay on the portrait's edge.
    private var heart: some View {
        Image(systemName: isHearted ? "heart.fill" : "heart")
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(isHearted ? .black : .white)
            .iconGesture(.beat, trigger: turns)
            .frame(width: 28, height: 28)
            .glassEffect(isHearted ? .identity : .regular, in: .circle)
            .background { Circle().fill(.white).opacity(isHearted ? 1 : 0) }
            .refusalShake(trigger: refusals)
    }

    /// A hairline lifting the portrait off the cover; a white ring once
    /// hearted.
    private var ring: some View {
        ZStack {
            Circle().strokeBorder(.white.opacity(0.22), lineWidth: 1)
            Circle()
                .strokeBorder(.white, lineWidth: 2.5)
                .padding(-2.5)
                .opacity(isHearted ? 1 : 0)
        }
    }
}

#Preview {
    @Previewable @State var hearted: Set<String> = [MissingFavorites.preview.narrators.people[0].id]
    let heart: (PersonToHeart, Bool) async -> Void = { person, on in
        if on { hearted.insert(person.id) } else { hearted.remove(person.id) }
    }
    ScrollView {
        VStack(spacing: 30) {
            MissingFavoriteShelf(title: "Auteurs préférés", offered: MissingFavorites.preview.authors, hearted: hearted, onHeart: heart)
            MissingFavoriteShelf(title: "Narrateurs préférés", offered: MissingFavorites.preview.narrators, hearted: hearted, onHeart: heart)
        }
    }
}
