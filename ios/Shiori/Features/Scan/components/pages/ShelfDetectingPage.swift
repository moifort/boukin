import SwiftUI

/// Waiting for the books on a photographed shelf.
struct ShelfDetectingPage: View {
    /// The photo being read. Kept by the caller for the checklist; the orb
    /// does not draw it.
    let photo: UIImage?

    var body: some View {
        VStack(spacing: 14) {
            SiriOrb()
            Text("Analyse de l'étagère")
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

#if DEBUG
#Preview {
    NavigationStack {
        ShelfDetectingPage(photo: ShelfImportFixtures.photo)
    }
}
#endif
