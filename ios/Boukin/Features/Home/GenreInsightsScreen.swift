import SwiftUI

/// Opens on the saved genre figures and reuses the statistics page's covers.
/// Only the figures need a request here, on opening and after a write.
struct GenreInsightsScreen: View {
    /// Holds the figures and their snapshot.
    let model: StatisticsViewModel
    /// The genre to explore whose page is open.
    @State private var explored: BookGenre?

    @Environment(\.dismiss) private var dismissPresentation
    @Environment(\.detailClosing) private var closing

    /// Pops the screen, closes its sheet, or empties the detail column it
    /// fills on an unfolded iPhone Duo.
    private func dismiss() { closing.close(dismissPresentation) }

    var body: some View {
        // A ZStack: a Group would run `.task` again for each branch shown.
        ZStack {
            if let insights = model.genres {
                GenreInsightsPage(insights: insights, books: model.years?.flatMap(\.books) ?? []) {
                    explored = $0
                }
            } else if let errorMessage = model.genresError {
                EmptyState.failure("Genres indisponibles", message: errorMessage) { await reload() }
            } else {
                ProgressView()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .navigationTitle("Genres lus")
        .scrollAwayBar(
            String(localized: "Genres lus"),
            onClose: closing.showsCloseButton ? { dismiss() } : nil
        )
        .background(.black)
        // Dark in both schemes: the statistics wall continues behind the genres,
        // while they load as once they are drawn.
        .environment(\.colorScheme, .dark)
        .immersiveNavigationBar()
        .pushesDetail(item: $explored) { GenreScreen(genre: $0) }
        .refreshable { await reload() }
        .task { await reload() }
        .reloadsOnDataChange { await reload() }
    }

    private func reload() async { await model.loadGenres() }
}
