import SwiftUI

/// The small heart after a name the reader hearted, in a list of people: in
/// the text's own colour, as every mark is off a cover.
struct FavoriteHeart: View {
    var body: some View {
        Image(systemName: "heart.fill")
            .font(.footnote)
            .foregroundStyle(.primary)
            .accessibilityLabel("Préféré")
    }
}

#Preview {
    HStack(spacing: 10) {
        Text(verbatim: "@lecturesdelea").font(.title3.weight(.bold))
        FavoriteHeart()
    }
    .padding()
}
