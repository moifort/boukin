import SwiftUI

/// A row of pills that narrow what is under them, as the TV app filters a
/// shelf: the one chosen in the label's colour, the others on a tile, scrolling
/// sideways past the edge. "Tout" leads and chooses nothing.
struct FilterPills: View {
    struct Pill: Identifiable, Hashable {
        let id: String
        let label: String
    }

    let pills: [Pill]
    /// The pill chosen, nil for the leading "Tout" when there is one.
    let selected: String?
    /// Leads the row with "Tout", which selects nothing.
    var allLabel: String? = String(localized: "Tout")
    let onSelect: (String?) -> Void
    /// An on/off pill right after "Tout", set apart by a hairline: it combines
    /// with whichever pill is picked, and "Tout" turns it off too.
    var toggle: Switch?
    var onToggle: (Bool) -> Void = { _ in }

    struct Switch: Hashable {
        let label: String
        let isOn: Bool
    }

    /// A choice made elsewhere (the toolbar's menu) that narrows the row too:
    /// it leads it, chosen, with a cross that takes it off.
    var chip: String?
    var onClearChip: () -> Void = {}

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                if let chip {
                    Button(action: onClearChip) {
                        HStack(spacing: 6) {
                            Text(chip)
                            Image(systemName: "xmark")
                                .font(.caption.weight(.bold))
                        }
                        .modifier(PillLook(isOn: true))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text("Retirer le filtre \(chip)"))
                    .transition(.scale(scale: 0.8).combined(with: .opacity))
                }
                if let allLabel {
                    pill(allLabel, isOn: selected == nil && toggle?.isOn != true) {
                        if toggle?.isOn == true { onToggle(false) }
                        onSelect(nil)
                    }
                }
                if let toggle {
                    pill(toggle.label, isOn: toggle.isOn) { onToggle(!toggle.isOn) }
                    if !pills.isEmpty {
                        Capsule()
                            .fill(.secondary.opacity(0.5))
                            .frame(width: 1, height: 20)
                            .padding(.horizontal, 2)
                    }
                }
                ForEach(pills) { item in
                    pill(item.label, isOn: selected == item.id) { onSelect(item.id) }
                        .id(item.id)
                }
            }
            .padding(.horizontal, 20)
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
        // A page opened on a pill far down the row brings it into view.
        .onAppear { if let selected { proxy.scrollTo(selected, anchor: .center) } }
        }
    }

    private func pill(_ label: String, isOn: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).modifier(PillLook(isOn: isOn))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// A pill's face: the label on a capsule, in the label's colour once chosen.
/// Drawn 34 points high, touched on 44.
private struct PillLook: ViewModifier {
    let isOn: Bool

    func body(content: Content) -> some View {
        content
            .font(.subheadline.weight(.semibold))
            .lineLimit(1)
            .padding(.horizontal, 15)
            .frame(height: 34)
            .foregroundStyle(isOn ? Color(.systemBackground) : .primary)
            .background(isOn ? Color.primary : Color(.secondarySystemGroupedBackground), in: .capsule)
            .contentShape(.rect.inset(by: -5))
    }
}

#Preview {
    VStack(spacing: 20) {
        FilterPills(
            pills: [.init(id: "book", label: "Livres"), .init(id: "manga", label: "Mangas"), .init(id: "bd", label: "BD")],
            selected: nil
        ) { _ in }
        FilterPills(
            pills: [.init(id: "all", label: "Toutes"), .init(id: "progress", label: "En cours")],
            selected: "all",
            allLabel: nil
        ) { _ in }
        FilterPills(
            pills: [.init(id: "fantasy", label: "Fantastique"), .init(id: "sf", label: "Science-fiction")],
            selected: "fantasy",
            onSelect: { _ in },
            toggle: .init(label: "Disponibles", isOn: true)
        )
    }
    .padding(.vertical)
    .background(.black)
}
