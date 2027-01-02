import SwiftUI

/// The library's lists under the tabs of an iPad's sidebar, drawn as the
/// system draws its own rows and the title of a group: the one open on the
/// same plate (`sidebarPlate`), the one under a pointer on a paler one, both as
/// wide as the system's, which reach past the words on either side.
struct SidebarLists: View {
    let lists: [LibraryList]
    var selected: LibraryList?
    let onOpen: (LibraryList) -> Void

    /// How far a plate reaches past what a row holds.
    private static let reach: CGFloat = 16

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Rayons")
                .font(.body.weight(.medium))
                .foregroundStyle(.secondary)
                .frame(minHeight: 44)
                .padding(.top, 8)
                .accessibilityAddTraits(.isHeader)
            ForEach(lists) { list in
                Button { onOpen(list) } label: {
                    HStack(spacing: 12) {
                        list.image
                            .imageScale(.large)
                            .foregroundStyle(list == selected ? Color.white : .primary)
                            .frame(width: 26)
                        Text(verbatim: list.title)
                            .foregroundStyle(list == selected ? Color.white : .primary)
                            .lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .font(.body)
                    .frame(minHeight: 44)
                    .padding(.horizontal, Self.reach)
                    .background {
                        Capsule().fill(Color(.sidebarPlate)).opacity(list == selected ? 1 : 0)
                    }
                    .contentShape(.capsule)
                    .contentShape(.hoverEffect, .capsule)
                }
                .buttonStyle(.plain)
                .hoverEffect(.highlight)
                .padding(.horizontal, -Self.reach)
                .accessibilityAddTraits(list == selected ? .isSelected : [])
            }
        }
        .animation(.smooth(duration: 0.2), value: selected)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

#Preview {
    SidebarLists(lists: LibraryList.allCases, selected: .series) { _ in }
        .padding()
        .padding(.horizontal, 8)
        .frame(width: 280)
}
