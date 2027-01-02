import SwiftUI

/// No book was recognized. An ordinary outcome, not a failure: a blurred shot or
/// a photo of something that is not a cover. It costs no scan, and saying so is
/// what keeps the reader trying again instead of assuming they were charged.
struct ScanNoResultPage: View {
    /// How to frame the next shot: a cover, or a whole shelf.
    var hint: LocalizedStringKey = "Cadrez la couverture entière, bien éclairée et sans reflet. Ce scan n'a pas été décompté."
    /// What to hand over instead: another photo, or a capture of what a link
    /// does not say.
    var retakeTitle: LocalizedStringKey = "Reprendre une photo"
    let onRetake: () -> Void
    /// The way out that is not another photo: the title typed, which the AI
    /// looks up.
    let onTypeTitle: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Aucun livre reconnu", systemImage: "book.closed")
        } description: {
            Text(hint)
        } actions: {
            Button(retakeTitle, action: onRetake)
                .buttonStyle(.actionPrimary)
                .accessibilityIdentifier("scan-no-result-retake")
            Button("Saisir le titre", action: onTypeTitle)
                .accessibilityIdentifier("scan-no-result-type-title")
        }
        .navigationBarBackButtonHidden()
    }
}

extension ScanNoResultPage {
    /// A page shared that names no book, a video above all: its picture shows
    /// the cover, its address says nothing of it.
    static func sharedLink(onChooseCapture: @escaping () -> Void, onTypeTitle: @escaping () -> Void) -> ScanNoResultPage {
        ScanNoResultPage(
            hint: "Ce lien ne dit pas quel livre on y voit. Faites une capture quand la couverture est à l'écran, puis partagez-la à Boukin.",
            retakeTitle: "Choisir une capture",
            onRetake: onChooseCapture,
            onTypeTitle: onTypeTitle
        )
    }
}

#Preview {
    ScanNoResultPage(onRetake: {}, onTypeTitle: {})
}

#Preview("Shared link") {
    ScanNoResultPage.sharedLink(onChooseCapture: {}, onTypeTitle: {})
}
