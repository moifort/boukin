import SwiftUI

/// The reading status as a small disc beside a row's text, where the word would
/// repeat a verdict on every row. Never on a cover: a cover wears no icon.
struct ReadingStatusBadge: View {
    let status: ReadingStatus

    var body: some View {
        StatusDisc(systemImage: status.symbol)
    }
}

/// The disc itself.
private struct StatusDisc: View {
    let systemImage: String

    var body: some View {
        Image(systemName: systemImage)
            .font(.system(size: 7, weight: .bold))
            .foregroundStyle(Color(.systemBackground))
            // Wider than the glyph needs, so the symbol sits in the disc with
            // air around it rather than filling it to the rim.
            .frame(width: 18, height: 18)
            .background(Color(.label), in: Circle())
            .overlay(Circle().strokeBorder(Color(.secondarySystemGroupedBackground), lineWidth: 1.5))
            .accessibilityHidden(true)
    }
}

extension ReadingStatus {
    /// The colour a status is drawn in — the badge on a cover, the tag on a
    /// library row — so the eye learns one hue per state.
    var tint: Color {
        switch self {
        case .toRead: .orange
        case .reading: .blue
        case .read: .green
        case .dropped: .red
        }
    }

    /// The status as a shelf of the library names it — the filter, a row's
    /// tag — in the picker's own words, so a book said "Lu" on its page is
    /// found under "Lu".
    var shelfTitle: String {
        switch self {
        case .toRead: String(localized: "À lire")
        case .reading: String(localized: "En cours")
        case .read: String(localized: "Lu")
        case .dropped: String(localized: "Abandonné")
        }
    }
}

#Preview {
    HStack(spacing: 16) {
        ForEach([ReadingStatus.toRead, .reading, .read, .dropped], id: \.self) { status in
            ReadingStatusBadge(status: status)
        }
    }
    .padding()
}
