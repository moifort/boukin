import SwiftUI

/// « Apparence »: the phone's own, light or dark, three buttons on the row, the
/// chosen one named under the title.
struct AppearanceRow: View {
    let appearance: AppAppearance
    let onSelect: (AppAppearance) -> Void

    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // At the largest text sizes the buttons go under the title, which keeps its width.
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(spacing: 12))
        layout {
            SettingsRow(icon: "circle.lefthalf.filled", title: "Apparence", subtitle: appearance.label)
                .contentTransition(.opacity)
                .animation(.smooth, value: appearance)
                // The buttons say it.
                .accessibilityHidden(true)
            Picker("Apparence", selection: Binding { appearance } set: { onSelect($0) }) {
                ForEach(AppAppearance.allCases, id: \.self) { choice in
                    Image(systemName: choice.symbol)
                        .accessibilityLabel(Text(verbatim: choice.label))
                        .tag(choice)
                }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .frame(width: 136)
            .accessibilityIdentifier("settings-appearance")
        }
        .sensoryFeedback(.selection, trigger: appearance)
    }
}

#Preview {
    @Previewable @State var appearance = AppAppearance.system
    List {
        AppearanceRow(appearance: appearance) { appearance = $0 }
    }
}

#Preview("Largest text") {
    List {
        AppearanceRow(appearance: .dark) { _ in }
    }
    .dynamicTypeSize(.accessibility5)
}
