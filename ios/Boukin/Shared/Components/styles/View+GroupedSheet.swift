import SwiftUI

extension View {
    /// The ground of every sheet lower than the screen: the grouped grey its
    /// white cells stand on, opaque, as the system's account sheet. Left alone,
    /// iOS draws such a sheet in clear glass, and the page's covers show through
    /// its rows.
    func groupedSheet() -> some View {
        presentationBackground(Color(.systemGroupedBackground))
    }
}

#Preview {
    LinearGradient(colors: [.orange, .indigo], startPoint: .top, endPoint: .bottom)
        .ignoresSafeArea()
        .sheet(isPresented: .constant(true)) {
            Form { Text("Série manquante") }
                .presentationDetents([.medium])
                .groupedSheet()
        }
}
