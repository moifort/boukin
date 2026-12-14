import SwiftUI

/// A recording a hearted narrator lent their voice to, opened from its card:
/// its cover over its own colours, its title, its authors and its day, the
/// narrator in a pill that opens their page, and the card's own buttons —
/// "+ Ajouter" with the same choices.
struct NarratedRecordingPage: View {
    let card: NewsCard
    let news: NarratorNews
    var isWished = false
    var wishes: NewsWishes = []
    let onAction: (NewsAction) async -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                PosterCover(book: news.cover, caption: "", width: 190)
                    .shadow(color: .black.opacity(0.5), radius: 20, y: 12)
                    .padding(.top, 120)
                VStack(spacing: 4) {
                    Text(news.title)
                        .font(.title2.weight(.bold))
                        .multilineTextAlignment(.center)
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(.heroSecondary)
                        .multilineTextAlignment(.center)
                }
                .padding(.horizontal, 24)
                narratorPill
                NewsCardButtons(card: card, isWished: isWished, wishes: wishes, size: .page, onAction: onAction)
                    .padding(.top, 8)
            }
            .padding(.bottom, 32)
            .frame(maxWidth: .infinity)
            .foregroundStyle(.white)
            // White over the cover's colours, as a book page's hero.
            .background {
                CoverBackdrop(url: news.coverURL)
            }
            .environment(\.colorScheme, .dark)
        }
        .heroBarEdge()
        .ignoresSafeArea(edges: .top)
        .background(Color(.systemGroupedBackground))
        .navigationTitle(news.title)
        .navigationBarTitleDisplayMode(.inline)
    }

    /// "Stephen King · 12 nov.".
    private var subtitle: String {
        ([news.authors.joined(separator: ", ")] + [ReleaseDateText.short(news.date)])
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
    }

    /// The voice, which opens the narrator's page.
    private var narratorPill: some View {
        Button {
            Task { await onAction(.openPerson(.narrator(NarratorDestination(key: news.narratorKey, name: news.narrator)))) }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "mic.fill").font(.caption)
                Text(news.narrator).font(.subheadline.weight(.semibold))
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.white.opacity(0.75))
            }
            .padding(.horizontal, 12)
            .frame(height: 32)
            .glassEffect(.regular.interactive(), in: .capsule)
            .contentShape(.capsule.inset(by: -6))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Lu par \(news.narrator)"))
        .accessibilityHint(Text("Ouvre la page du narrateur"))
    }
}

#Preview {
    NavigationStack {
        NarratedRecordingPage(card: .released(.narrator(.preview, day: .now)), news: .preview) { _ in }
    }
}
