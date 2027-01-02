import SwiftUI

/// The rows that open the library's lists, as Music and TV draw their
/// library rows: a plain symbol, the title, a chevron, and a hairline under
/// the title. They sit between the bar's title and the format pills, which
/// narrow them too.
struct LibraryLinkRows: View {
    let lists: [LibraryList]
    let onAction: (LibraryShelvesAction) -> Void

    var body: some View {
        LinkRowGrid {
            ForEach(lists) { list in
                LibraryLinkRow(image: list.image, title: list.title) { onAction(action(of: list)) }
                    .accessibilityIdentifier(identifier(of: list))
            }
        }
        .padding(.horizontal, 20)
    }

    private func action(of list: LibraryList) -> LibraryShelvesAction {
        switch list {
        case .books: .openShelf(.all)
        case .series: .openSeriesShelf
        case .authors: .openAuthors
        case .narrators: .openNarrators
        case .influencers: .openInfluencers
        case .pile: .openShelf(.toRead)
        case .wishlist: .openWishlist
        }
    }

    /// The end-to-end suites find the rows by these.
    private func identifier(of list: LibraryList) -> String {
        list == .books ? "library-all-books" : "library-\(list)"
    }
}

/// One of the library's rows: the symbol, the title, the chevron, the hairline.
/// The Amis tab draws its own with it.
struct LibraryLinkRow: View {
    let image: Image
    let title: String
    let action: () -> Void

    init(image: Image, title: String, action: @escaping () -> Void) {
        self.image = image
        self.title = title
        self.action = action
    }

    init(symbol: String, title: String, action: @escaping () -> Void) {
        self.init(image: Image(systemName: symbol), title: title, action: action)
    }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 16) {
                image
                    .font(.title3)
                    .foregroundStyle(.primary)
                    .frame(width: 28)
                Text(title)
                    .font(.title3)
                    .foregroundStyle(.primary)
                Spacer(minLength: 8)
                Image(systemName: "chevron.right")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .frame(height: 52)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .overlay(alignment: .bottom) {
            Divider().padding(.leading, 44)
        }
    }
}

#Preview {
    LibraryLinkRows(lists: LibraryList.allCases) { _ in }
        .padding(.vertical)
        .background(.black)
        .environment(\.colorScheme, .dark)
}
