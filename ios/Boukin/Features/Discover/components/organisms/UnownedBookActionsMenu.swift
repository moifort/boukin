import SwiftUI

/// The "…" in the corner of a book nobody here holds, as on a book of the
/// library: what the page does not draw. A cover picked here is the book's
/// for every reader; « Signaler une erreur » sends what is wrong with the page
/// to the nightly catch-up; "Retirer de la liste", last and in red, takes a
/// wish off the list once asked, as a book's "Supprimer" is.
struct UnownedBookActionsMenu<Extra: View>: View {
    /// Nil draws no "Couverture".
    let onChooseCover: (() -> Void)?
    /// Who recommended it, for a book on the wish list. Nil draws no
    /// « Conseillé par ».
    var onRecommend: (() -> Void)? = nil
    /// The book « Signaler une erreur » is about; nil draws no such line.
    var report: DataReportSubject? = nil
    /// Nil draws no "Retirer de la liste".
    var onRemoveFromList: (() async -> Void)? = nil
    /// « Signaler une erreur » opened, or closed.
    var onReporting: (Bool) -> Void = { _ in }
    /// What a page adds over the cover: a discovery's eye, when "Guetter"
    /// took its place in the hero.
    @ViewBuilder var extra: () -> Extra

    @State private var confirmsRemoval = false
    @State private var reporting: DataReportSubject?

    var body: some View {
        Menu {
            PutAwayMenuButton()
            extra()
            if let onChooseCover {
                Button("Couverture", systemImage: "photo", action: onChooseCover)
                    .accessibilityIdentifier("unowned-cover")
            }
            if let onRecommend {
                Button("Conseillé par", systemImage: "person.badge.plus", action: onRecommend)
                    .accessibilityIdentifier("unowned-recommend")
            }
            if let report {
                Button("Signaler une erreur", systemImage: "exclamationmark.bubble") {
                    reporting = report
                }
                .accessibilityIdentifier("unowned-report-error")
            }
            if onRemoveFromList != nil {
                Button("Retirer de la liste", systemImage: "bookmark.slash", role: .destructive) {
                    confirmsRemoval = true
                }
                .tint(.red)
                .accessibilityIdentifier("unowned-remove")
            }
        } label: {
            Image(systemName: "ellipsis")
        }
        .accessibilityLabel(Text("Plus d'actions"))
        .accessibilityIdentifier("unowned-menu")
        .dataReportSheet($reporting)
        .discoveryTipTarget(report == nil ? [] : [.reportError])
        .onChange(of: reporting != nil) { _, isReporting in onReporting(isReporting) }
        // Attached to the menu, as a book's "Supprimer": the dialog rises from
        // the "…" that asked.
        .confirmationDialog(
            "Retirer de la liste d'envies ?",
            isPresented: $confirmsRemoval,
            titleVisibility: .visible
        ) {
            Button("Retirer", role: .destructive) {
                guard let onRemoveFromList else { return }
                Task { await onRemoveFromList() }
            }
            .accessibilityIdentifier("unowned-confirm-remove")
            Button("Annuler", role: .cancel) {}
        }
    }
}

extension UnownedBookActionsMenu where Extra == EmptyView {
    init(
        onChooseCover: (() -> Void)?,
        onRecommend: (() -> Void)? = nil,
        report: DataReportSubject? = nil,
        onRemoveFromList: (() async -> Void)? = nil,
        onReporting: @escaping (Bool) -> Void = { _ in }
    ) {
        self.init(
            onChooseCover: onChooseCover, onRecommend: onRecommend, report: report,
            onRemoveFromList: onRemoveFromList, onReporting: onReporting
        ) { EmptyView() }
    }
}

#Preview {
    NavigationStack {
        Color.clear
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    UnownedBookActionsMenu(
                        onChooseCover: {},
                        onRecommend: {},
                        report: DataReportSubject(book: .preview, place: .discovery),
                        onRemoveFromList: {}
                    )
                }
            }
    }
}
