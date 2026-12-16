import SwiftUI

/// Waiting on a cover, a shared link or a chosen title.
struct ScanAnalyzingPage: View {
    /// The JPEG that was sent for analysis. Kept so the screen can retry with
    /// it; the orb does not draw it.
    var coverData: Data?

    var body: some View {
        VStack(spacing: 14) {
            SiriOrb()
            Text("Analyse de la couverture")
                .font(.headline)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black.ignoresSafeArea())
        // Dark in both schemes: over the black photo.
        .environment(\.colorScheme, .dark)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .navigationBarBackButtonHidden()
    }
}

#Preview {
    ScanAnalyzingPage()
}
