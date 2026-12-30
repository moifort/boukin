import SwiftUI

/// The library's lists under the tabs of an iPad's sidebar, drawn as the
/// system draws its own rows and the title of a group.
struct SidebarLists: View {
    let lists: [LibraryList]
    let onOpen: (LibraryList) -> Void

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
                            .foregroundStyle(.tint)
                            .frame(width: 26)
                        Text(verbatim: list.title)
                            .lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .font(.body)
                    .frame(minHeight: 44)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .hoverEffect(.highlight)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

#Preview {
    SidebarLists(lists: LibraryList.allCases) { _ in }
        .padding()
        .frame(width: 280)
}
