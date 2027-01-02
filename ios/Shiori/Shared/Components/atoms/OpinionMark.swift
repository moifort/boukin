import SwiftUI

/// What the reader thinks of something, in one glance: the heart when it is a
/// favourite, the stars otherwise, never both. A hearted book is kept close
/// whatever its score, so the heart says everything the row has room for; the
/// stars only speak for a book the reader judged without keeping.
///
/// Draws nothing when there is neither, so a list stays quiet about books the
/// reader has said nothing about.
struct OpinionMark: View {
    let rating: Double?
    let isFavorite: Bool
    var font: Font = .caption2
    /// The mark (heart or stars) is the saga's, lent to an unrated volume:
    /// drawn with opacity so it is not taken for the book's own.
    var ratingIsInherited: Bool = false

    var body: some View {
        if isFavorite {
            Image(systemName: "heart.fill")
                .font(font)
                .foregroundStyle(.primary)
                .opacity(ratingIsInherited ? RatingStars.inheritedOpacity : 1)
                .accessibilityLabel(ratingIsInherited ? Text("Série favorite") : Text("Favori"))
        } else if let rating {
            RatingStars(rating: rating, font: font, inherited: ratingIsInherited)
        }
    }
}

#Preview {
    VStack(alignment: .trailing, spacing: 12) {
        OpinionMark(rating: 4, isFavorite: true)
        OpinionMark(rating: 4, isFavorite: false)
        OpinionMark(rating: nil, isFavorite: false)
        OpinionMark(rating: nil, isFavorite: true, ratingIsInherited: true)
        OpinionMark(rating: 4, isFavorite: false, ratingIsInherited: true)
    }
    .padding()
}
