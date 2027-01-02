import SwiftUI

/// A prize between its laurels, taller than its lines so they frame it: its
/// name, its year, what it crowns. White on an image; a page's hero gives it the
/// ink of its title.
struct AwardLaurels: View {
    let mention: AwardMention
    /// The small emblem a card's side wears over its title.
    var compact = false
    var ink: Color = .white

    var body: some View {
        HStack(spacing: compact ? 3 : 4) {
            Image(systemName: "laurel.leading").font(.system(size: compact ? 30 : 56))
            VStack(spacing: compact ? 0 : 1) {
                Text(mention.award.shortName)
                    .font(.system(size: compact ? 9 : 12, weight: .bold))
                    .textCase(.uppercase)
                    .tracking(1)
                Text(verbatim: String(mention.year))
                    .font(.system(size: compact ? 16 : 23, weight: .heavy))
                    .monospacedDigit()
                Text(mention.category?.name ?? mention.award.categoryName)
                    .font(.system(size: compact ? 10 : 12))
                    .foregroundStyle(ink.opacity(0.85))
            }
            .lineLimit(1)
            .fixedSize()
            Image(systemName: "laurel.trailing").font(.system(size: compact ? 30 : 56))
        }
        .foregroundStyle(ink)
        .accessibilityElement(children: .combine)
    }
}

extension LiteraryAward {
    /// What the prize crowns, under its year.
    var categoryName: String {
        switch self {
        case .locusScienceFiction: String(localized: "Meilleur roman de SF")
        case .locusFantasy: String(localized: "Meilleur roman de fantasy")
        default: String(localized: "Meilleur roman")
        }
    }
}

#Preview("Award laurels") {
    VStack(spacing: 24) {
        AwardLaurels(mention: AwardMention(award: .hugo, year: 2026))
        AwardLaurels(mention: AwardMention(award: .goodreads, year: 2026, category: .historicalFiction))
        AwardLaurels(mention: AwardMention(award: .goodreads, year: 2026, category: .horror), compact: true)
    }
        .padding()
        .background(.black)
}

#Preview("On a hero in light") {
    AwardLaurels(mention: AwardMention(award: .hugo, year: 2026), ink: .primary)
        .padding()
}
