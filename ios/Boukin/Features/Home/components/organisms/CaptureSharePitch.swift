import SwiftUI

/// What to do with a book seen on a network, in one sentence of three parts:
/// each lights up while the film beside it shows it.
struct CaptureSharePitch: View {
    let playback: CaptureDemoPlayback

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static var parts: [String] {
        [
            String(localized: "Faites une capture,"),
            String(localized: "partagez-la à Boukin :"),
            String(localized: "le livre arrive avec le compte qui le conseille."),
        ]
    }

    var body: some View {
        let parts = Self.parts
        Text(parts.joined(separator: " "))
            .foregroundStyle(.heroInk(0.68))
            .overlay {
                if !reduceMotion {
                    // The whole sentence each time, so the words lie exactly over
                    // the ones they light.
                    ForEach(parts.indices, id: \.self) { part in
                        Text(Self.sentence(parts, lighting: part))
                            .opacity(playback.step.spokenPart == part ? 1 : 0)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .animation(.smooth(duration: 0.35), value: playback.step.spokenPart)
                    .accessibilityHidden(true)
                }
            }
            // Always in full: the carousel grows to the page's height.
            .fixedSize(horizontal: false, vertical: true)
    }

    private static func sentence(_ parts: [String], lighting lit: Int) -> AttributedString {
        parts.indices.reduce(into: AttributedString()) { sentence, part in
            var words = AttributedString(part == 0 ? parts[part] : " " + parts[part])
            words.foregroundColor = part == lit ? .primary : .clear
            sentence += words
        }
    }
}

#Preview {
    @Previewable @State var playback = CaptureDemoPlayback()
    HStack(alignment: .top, spacing: 18) {
        CaptureShareDemo(playback: playback)
        CaptureSharePitch(playback: playback)
            .font(.subheadline)
    }
    .padding()
}
