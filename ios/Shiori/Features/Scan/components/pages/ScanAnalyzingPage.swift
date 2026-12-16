import SwiftUI

/// A cover, shared link, chosen title or shelf is being identified.
struct ScanAnalyzingPage: View {
    enum Subject { case cover, shelf }
    let subject: Subject

    var body: some View {
        VStack(spacing: 34) {
            GrenatOrb()
            (subject == .shelf ? Text("Analyse de l'étagère") : Text("Analyse de la couverture"))
                .font(.headline)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
        }
        // Balance the navigation bar above the orb.
        .padding(.bottom, 44)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black.ignoresSafeArea())
        // Dark in both schemes: the orb floats on black.
        .environment(\.colorScheme, .dark)
        .immersiveNavigationBar()
        .navigationBarBackButtonHidden()
    }
}

#Preview("Cover") {
    NavigationStack { ScanAnalyzingPage(subject: .cover) }
}

#Preview("Shelf") {
    NavigationStack { ScanAnalyzingPage(subject: .shelf) }
}
