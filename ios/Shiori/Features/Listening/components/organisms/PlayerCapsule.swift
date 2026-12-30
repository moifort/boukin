import SwiftUI

/// The title playing, on an iPad's whole screen: a short capsule at the foot
/// of the page, as Music's, rather than the phone's bar, which would span the
/// screen for three buttons. 30 s back, pause, 30 s forward, the cover and the
/// title, which open the player, and the book, which opens its page.
///
/// Its glass is drawn by whoever floats it: the page's foot, or the player's
/// sheet drawing itself back into it.
struct PlayerCapsule: View, Equatable {
    let item: PlayerAccessory.Item
    let onOpen: () -> Void
    let onTogglePlay: () -> Void
    let onSkipBack: () -> Void
    let onSkipForward: () -> Void
    let onOpenBook: () -> Void

    // As the phone's pill: the closures do not depend on `item`, and progress
    // ticks rebuild nothing until a text or a state changes.
    nonisolated static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.item == rhs.item
    }

    static let height: CGFloat = 58
    static let maxWidth: CGFloat = 480
    static let coverRadius: CGFloat = 8
    private static let coverSide: CGFloat = 42
    private static let leading: CGFloat = 12
    private static let buttonSide: CGFloat = 44
    private static let gap: CGFloat = 10

    /// Where the cover stands in the capsule, for the open player's cover to
    /// fly into it.
    static func coverFrame(in capsule: CGRect) -> CGRect {
        CGRect(
            x: capsule.minX + leading + 3 * buttonSide + gap,
            y: capsule.midY - coverSide / 2,
            width: coverSide,
            height: coverSide
        )
    }

    var body: some View {
        HStack(spacing: 0) {
            button("gobackward.30", size: 21, label: "Reculer de 30 secondes", action: onSkipBack)
                .disabled(item.isLoading)
            playButton
            button("goforward.30", size: 21, label: "Avancer de 30 secondes", action: onSkipForward)
                .disabled(item.isLoading)
            Button(action: onOpen) {
                HStack(spacing: Self.gap) {
                    PlayerArtwork(url: item.coverURL, size: Self.coverSide, cornerRadius: Self.coverRadius)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(item.title)
                            .font(.subheadline.weight(.semibold))
                            .lineLimit(1)
                        if let line = item.line {
                            Text(line)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .frame(maxHeight: .infinity)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .padding(.leading, Self.gap)
            .accessibilityLabel(Text(item.title))
            .accessibilityValue(Text(item.line ?? ""))
            .accessibilityHint(Text("Ouvre le lecteur"))
            if item.hasBook {
                button("book", size: 18, label: "Fiche du livre", action: onOpenBook)
            }
        }
        .padding(.leading, Self.leading)
        // Without its last button, the title ends before the round end.
        .padding(.trailing, item.hasBook ? 8 : 24)
        .frame(height: Self.height)
        // The capsule keeps its height: past this size its two lines are cut.
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private var playButton: some View {
        Button(action: onTogglePlay) {
            Group {
                if item.isLoading {
                    WorkingRing()
                } else {
                    Image(systemName: item.isPlaying ? "pause.fill" : "play.fill")
                        .font(.system(size: 26))
                        .contentTransition(.symbolEffect(.replace))
                }
            }
            .frame(width: Self.buttonSide, height: Self.buttonSide)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(item.isLoading)
        .hoverEffect(.highlight)
        .accessibilityLabel(Text(item.isPlaying ? "Pause" : "Lecture"))
    }

    private func button(
        _ symbol: String,
        size: CGFloat,
        label: LocalizedStringKey,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: size))
                .frame(width: Self.buttonSide, height: Self.buttonSide)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
        .accessibilityLabel(Text(label))
    }
}

#Preview {
    VStack(spacing: 24) {
        ForEach([ColorScheme.light, .dark], id: \.self) { scheme in
            PlayerCapsule(
                item: .preview, onOpen: {}, onTogglePlay: {}, onSkipBack: {}, onSkipForward: {}, onOpenBook: {}
            )
            .glassEffect(.regular, in: .capsule)
            .frame(maxWidth: PlayerCapsule.maxWidth)
            .padding(24)
            .background(Color(.systemGroupedBackground))
            .environment(\.colorScheme, scheme)
        }
    }
}
