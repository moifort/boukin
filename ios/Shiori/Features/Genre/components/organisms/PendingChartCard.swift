import SwiftUI

/// The place of a genre's popular books while no store chart answers for it:
/// three glass covers fanned out, a star on the front one, beside what will
/// show there. As tall as the cards it stands for.
struct PendingChartCard: View {
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var isLarge: Bool { TabSelection.standAtTop(in: sizeClass) }
    private var coverWidth: CGFloat { isLarge ? NewsLargeCard.largeCoverWidth : NewsLargeCard.coverWidth }
    private var cardHeight: CGFloat { isLarge ? NewsLargeCard.largeHeight : NewsLargeCard.height }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            fan
                .frame(width: coverWidth)
                .frame(maxHeight: .infinity)
            VStack(alignment: .leading, spacing: 4) {
                Text("Pas encore de classement")
                    .font(.headline)
                Text("Les livres les mieux notés du genre s'afficheront ici.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .largerText(isOn: isLarge)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 16)
        }
        .padding(.horizontal, 14)
        .frame(minHeight: cardHeight)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 18))
        .accessibilityElement(children: .combine)
    }

    private var fan: some View {
        ZStack {
            cover.rotationEffect(.degrees(-7)).offset(x: -10, y: 3)
            cover.rotationEffect(.degrees(6)).offset(x: 10, y: 4)
            cover
                .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 7))
                .overlay { Image(systemName: "star.fill").font(.title3) }
        }
        .accessibilityHidden(true)
    }

    private var cover: some View {
        RoundedRectangle(cornerRadius: 7, style: .continuous)
            .fill(LinearGradient(
                colors: [Color.primary.opacity(0.2), Color.primary.opacity(0.06)],
                startPoint: .topLeading, endPoint: .bottomTrailing
            ))
            .strokeBorder(Color.primary.opacity(0.18), lineWidth: 0.5)
            .frame(width: 66, height: 99)
    }
}

#Preview {
    PendingChartCard().padding(20)
}
