import SwiftUI

/// The home's name and the day, at the head of a wide page: the bar keeps its
/// title out of sight, an iPad's holding the tabs in its middle.
struct HomeHeading: View {
    let date: Date

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text("Accueil")
                .font(.largeTitle.weight(.bold))
                .accessibilityAddTraits(.isHeader)
            Text(date.formatted(.dateTime.weekday(.wide).day().month(.wide)))
                .font(.subheadline)
                .foregroundStyle(.heroSecondary)
                .lineLimit(1)
        }
    }
}

#Preview {
    HomeHeading(date: .now).padding()
}
