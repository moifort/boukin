import SwiftUI

/// The Audible library, to tick through. Pure and previewable: it takes what to
/// draw and what to call, and knows nothing about the network.
///
/// Titles already catalogued stay in the list, shown ticked off and untappable.
/// Hiding them would read as "the import lost some"; showing them as missing
/// would invite a reader to import a duplicate the server would refuse anyway.
struct AudibleLibraryPage: View {
    let books: [ImportableBook]
    let isLoading: Bool
    let isImporting: Bool
    let selectedCount: Int
    let canImport: Bool
    let isSelected: (ImportableBook) -> Bool
    /// Kept from friends: imported without being shared.
    let isHidden: (ImportableBook) -> Bool
    let sharesNothing: Bool
    let onToggle: (ImportableBook) -> Void
    let onToggleHidden: (ImportableBook) -> Void
    let onShareNothing: (Bool) -> Void
    let onSelectAll: () -> Void
    let onDeselectAll: () -> Void
    let onImport: () -> Void

    /// The row whose lock the bubble shows: the first ticked, kept once known,
    /// so the bubble never jumps from one row to the next.
    @State private var tipRow: String?

    var body: some View {
        Group {
            if isLoading && books.isEmpty {
                ProgressView("Lecture de votre bibliothèque Audible...")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if books.isEmpty {
                // Reachable only from a card that already said the library was
                // empty, so this states the fact without offering the fix again:
                // changing account lives one screen back.
                EmptyState(
                    systemImage: "headphones",
                    title: "Bibliothèque vide",
                    message: "Aucun livre audio sur ce compte."
                )
                .assetSymbol(ImportSource.audible.logo)
            } else {
                list
            }
        }
        .navigationTitle("Choisir des livres")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ImportOptionsMenu(
                    sharesNothing: sharesNothing,
                    identifier: "audible-options",
                    onSelectAll: onSelectAll,
                    onDeselectAll: onDeselectAll,
                    onShareNothing: onShareNothing
                )
            }
        }
        .safeAreaInset(edge: .bottom) { importBar }
    }

    private var list: some View {
        List {
            ForEach(books) { book in
                // Two buttons side by side: each plain, or a tap anywhere on
                // the list's row would press both.
                HStack(alignment: .top, spacing: 12) {
                    Button {
                        withAnimation(.snappy) { onToggle(book) }
                    } label: {
                        row(book)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .disabled(book.alreadyInLibrary)
                    if isSelected(book), !book.alreadyInLibrary {
                        ShareLockButton(isHidden: isHidden(book), identifier: "audible-lock-\(book.asin)", showsTip: book.asin == tipRow) {
                            onToggleHidden(book)
                        }
                        .padding(.top, -4)
                    }
                }
            }
        }
        .listStyle(.plain)
        .onChange(of: books.first { isSelected($0) && !$0.alreadyInLibrary }?.asin, initial: true) { _, first in
            if tipRow == nil { tipRow = first }
        }
    }

    private func row(_ book: ImportableBook) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: tickSymbol(for: book))
                .font(.title3)
                .foregroundStyle(book.alreadyInLibrary ? Color.secondary : Color.accentColor)
                .accessibilityHidden(true)
            BookCover(book: book.asCoverSubject, width: 44)
            VStack(alignment: .leading, spacing: 2) {
                Text(book.title)
                    .font(.subheadline.weight(.medium))
                    .lineLimit(2)
                Text(book.authorLine)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                if !book.detailLine.isEmpty {
                    Text(book.detailLine)
                        .font(.caption2)
                        .foregroundStyle(.tertiary)
                        .lineLimit(1)
                }
            }
            Spacer(minLength: 0)
            if book.alreadyInLibrary {
                Text("Déjà présent")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            } else if book.status != .toRead {
                Image(systemName: book.status.symbol)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .accessibilityLabel(book.status.label)
            }
        }
        .padding(.vertical, 2)
        .opacity(book.alreadyInLibrary ? 0.55 : 1)
    }

    private func tickSymbol(for book: ImportableBook) -> String {
        if book.alreadyInLibrary { return "checkmark.circle" }
        return isSelected(book) ? "checkmark.circle.fill" : "circle"
    }

    private var importBar: some View {
        VStack(spacing: 8) {
            Button(action: onImport) {
                WorkingLabel { Text(importLabel) }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.actionPrimary)
            .disabled(!canImport && !isImporting)
            .actionWorking(isImporting)
            .accessibilityIdentifier("audible-import")
            // The bar's material greys a solid fill: ready, it read as disabled.
            .environment(\.backgroundMaterial, nil)

            if isImporting {
                // A whole library is one request: it can take a minute, and a
                // silent button reads as a frozen screen.
                Text("Import en cours, gardez l'écran ouvert...")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding()
        .background(.bar)
    }

    private var importLabel: String {
        selectedCount == 0
            ? String(localized: "Sélectionnez des livres")
            : String(localized: "Importer \(selectedCount) livre(s)")
    }
}

#Preview {
    NavigationStack {
        AudibleLibraryPage(
            books: [
                ImportableBook(
                    asin: "B002V1OF70",
                    title: "Le Nom du vent",
                    authors: ["Patrick Rothfuss"],
                    narrators: ["Bernard Gabay"],
                    durationMinutes: 1770,
                    coverURL: nil,
                    seriesName: "Chronique du tueur de roi",
                    volume: 1,
                    status: .read,
                    finishedAt: nil,
                    alreadyInLibrary: false
                ),
                ImportableBook(
                    asin: "B00X57B4KE",
                    title: "La Peur du sage",
                    authors: ["Patrick Rothfuss"],
                    narrators: ["Bernard Gabay"],
                    durationMinutes: 2460,
                    coverURL: nil,
                    seriesName: "Chronique du tueur de roi",
                    volume: 2,
                    status: .toRead,
                    finishedAt: nil,
                    alreadyInLibrary: true
                ),
            ],
            isLoading: false,
            isImporting: false,
            selectedCount: 1,
            canImport: true,
            isSelected: { _ in true },
            isHidden: { $0.status == .read },
            sharesNothing: false,
            onToggle: { _ in },
            onToggleHidden: { _ in },
            onShareNothing: { _ in },
            onSelectAll: {},
            onDeselectAll: {},
            onImport: {}
        )
    }
}
