import SwiftUI

/// Who announces a book to come, in plain text after its card's tags: the
/// platform or the publishing house, "Audible", "Bragelonne".
struct AnnouncerName: View {
    let name: String

    var body: some View {
        Text(verbatim: name)
            .font(.caption)
            .foregroundStyle(.white.opacity(0.75))
            .lineLimit(1)
    }
}

#Preview {
    AnnouncerName(name: "Bragelonne")
        .padding()
        .background(.black)
}
