import SwiftUI

/// An audiobook's square cover, as the player draws it, or a plain neutral
/// square while it loads or when there is none, never an icon. Round in the
/// accessory, where it follows the capsule's curve.
struct PlayerArtwork: View {
    let url: URL?
    let size: CGFloat
    var cornerRadius: CGFloat = 8
    var isRound = false

    @Environment(\.displayScale) private var displayScale

    var body: some View {
        Group {
            if let url {
                CoverImage(url: url) { placeholder } fallback: { placeholder }
                    .environment(\.coverMaxPixelSize, maxPixelSize)
            } else {
                placeholder
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: isRound ? size / 2 : cornerRadius, style: .continuous))
        .accessibilityHidden(true)
    }

    /// Whole past the largest bucket: an iPad draws it across the screen.
    private var maxPixelSize: Int? {
        size * displayScale > 1080 ? nil : CoverImages.bucketedPixelSize(points: size, scale: displayScale)
    }

    private var placeholder: some View {
        Rectangle()
            .fill(.quaternary)
    }
}

#Preview("Cover and empty") {
    HStack {
        PlayerArtwork(url: ListeningTitle.preview.coverURL, size: 120, cornerRadius: 12)
        PlayerArtwork(url: nil, size: 120, cornerRadius: 12)
        PlayerArtwork(url: ListeningTitle.preview.coverURL, size: 48, isRound: true)
    }
}
