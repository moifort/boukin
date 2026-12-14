import SwiftUI

/// A volume of the saga filed at no number — a prequel, a novella, a
/// companion — that the reader does not hold, opened from its cover as a main
/// volume opens its page: its cover over its own colours, its title, what it
/// is in the saga and its year, and "+ Ajouter" with the same choices as the
/// cover's long press.
struct AnnexVolume: Identifiable, Hashable {
    let volume: Volume
    /// The title and cover of the edition opened.
    let title: String
    let coverURL: URL?
    let author: String
    /// The formats it may be taken in, each "à lire" or "déjà lu".
    let formats: [BookFormat]

    var id: String { volume.id }
}

struct AnnexVolumePage: View {
    let annex: AnnexVolume
    let onAdd: (BookFormat, ReadingStatus) async -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                PosterCover(
                    book: Book(id: "annex-\(annex.id)", title: annex.title, authors: [annex.author], coverURL: annex.coverURL, status: .toRead),
                    caption: "",
                    width: 170
                )
                .shadow(color: .black.opacity(0.5), radius: 20, y: 12)
                .padding(.top, 120)
                VStack(spacing: 4) {
                    Text(annex.title)
                        .font(.title2.weight(.bold))
                        .multilineTextAlignment(.center)
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(.heroSecondary)
                }
                .padding(.horizontal, 24)
                AddMenuButton(size: .page) {
                    ForEach(annex.formats, id: \.self) { format in
                        Section(format.label) {
                            Button(format == .audiobook ? "À écouter" : "À lire", systemImage: "bookmark.fill") {
                                Task { await onAdd(format, .toRead) }
                            }
                            Button(format == .audiobook ? "Déjà écouté" : "Déjà lu", systemImage: "checkmark") {
                                Task { await onAdd(format, .read) }
                            }
                        }
                    }
                }
                .padding(.top, 8)
                .accessibilityIdentifier("annex-volume-add")
            }
            .padding(.bottom, 32)
            .frame(maxWidth: .infinity)
            // White over the cover's colours, as a book page's hero.
            .background {
                CoverBackdrop(url: annex.coverURL)
            }
        }
        .heroBarEdge()
        .ignoresSafeArea(edges: .top)
        .background(Color(.systemGroupedBackground))
        .navigationTitle(annex.title)
        .navigationBarTitleDisplayMode(.inline)
    }

    /// "Préquelle · Pierce Brown · 2023".
    private var subtitle: String {
        [annex.volume.kind.label, annex.author, annex.volume.publishedIn.map(String.init)]
            .compactMap(\.self)
            .joined(separator: " · ")
    }
}

#Preview {
    NavigationStack {
        AnnexVolumePage(
            annex: AnnexVolume(
                volume: Volume(number: nil, title: "Le Fils de l'aube", publishedIn: 2023, kind: .prequel),
                title: "Le Fils de l'aube",
                coverURL: nil,
                author: "Pierce Brown",
                formats: BookFormat.book.takenAs
            )
        ) { _, _ in }
    }
}
