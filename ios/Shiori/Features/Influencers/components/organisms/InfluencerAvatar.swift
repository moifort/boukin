import SwiftUI

/// An influencer's picture in a circle, or the first letter of their handle
/// on the slate disc an author without a portrait wears.
struct InfluencerAvatar: View {
    let initial: String
    let url: URL?
    var size: CGFloat = 40

    var body: some View {
        Group {
            if let url {
                CoverImage(url: url) { monogram } fallback: { monogram }
            } else {
                monogram
            }
        }
        .frame(width: size, height: size)
        .clipShape(.circle)
        .accessibilityHidden(true)
    }

    private var monogram: some View {
        Text(initial)
            .font(.system(size: size * 0.42, weight: .semibold))
            .foregroundStyle(.white.opacity(0.9))
            .frame(width: size, height: size)
            .background(
                LinearGradient(
                    colors: [Color(red: 0.23, green: 0.29, blue: 0.35), Color(red: 0.12, green: 0.16, blue: 0.2)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ),
                in: .circle
            )
    }
}

#if DEBUG
#Preview {
    HStack(spacing: 16) {
        InfluencerAvatar(initial: "L", url: InfluencerPage.preview.avatarURL, size: 60)
        InfluencerAvatar(initial: "P", url: nil, size: 60)
        InfluencerAvatar(initial: "B", url: nil, size: 24)
    }
    .padding()
}
#endif
