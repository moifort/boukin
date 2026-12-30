import SwiftUI

/// « Taille des grilles »: the reader's own covers as a grid draws them, and
/// under them the slider that sizes every grid of covers, a notch per size.
struct CoverGridSizePage: View {
    let size: CoverGridSize
    /// The reader's latest books; empty while they load or on an empty shelf,
    /// where blank covers stand in.
    let books: [Book]
    let onSelect: (CoverGridSize) -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Enough covers to fill the preview at the smallest size.
    static let previewCount = 49

    private var step: Binding<Double> {
        Binding { Double(size.step) } set: { onSelect(CoverGridSize(step: Int($0.rounded()))) }
    }

    var body: some View {
        VStack(spacing: 20) {
            preview
            VStack(spacing: 10) {
                Text(size.label)
                    .font(.headline)
                    .contentTransition(.opacity)
                    // The slider says it.
                    .accessibilityHidden(true)
                Slider(value: step, in: 0...Double(CoverGridSize.allCases.count - 1), step: 1) {
                    Text("Taille des grilles")
                } minimumValueLabel: {
                    Image(systemName: "square.grid.4x3.fill").imageScale(.small)
                } maximumValueLabel: {
                    Image(systemName: "square.grid.2x2.fill").imageScale(.large)
                }
                .foregroundStyle(.secondary)
                .accessibilityValue(Text(size.label))
                .accessibilityIdentifier("grid-size-slider")
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .background(Color(.secondarySystemGroupedBackground), in: .rect(cornerRadius: 26))
            Text("S'applique à vos livres, à votre pile, à vos envies et à celles de vos amis, sur cet iPhone. Les séries et les genres ne changent pas.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 20)
        }
        .padding(.horizontal, 16)
        .padding(.top, 12)
        .padding(.bottom, 20)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Taille des grilles")
        .navigationBarTitleDisplayMode(.inline)
        .sensoryFeedback(.selection, trigger: size)
    }

    /// The grid as « Livres » draws it, cut at the foot of its frame: it takes
    /// what the slider leaves, and neither scrolls nor opens a book.
    private var preview: some View {
        Color(.secondarySystemGroupedBackground)
            .overlay(alignment: .top) {
                LazyVGrid(columns: size.gridItems, spacing: 2) {
                    if books.isEmpty {
                        ForEach(0..<Self.previewCount, id: \.self) { _ in
                            Rectangle().fill(.quaternary).aspectRatio(2 / 3, contentMode: .fit)
                        }
                    } else {
                        ForEach(books.prefix(Self.previewCount)) { cover($0) }
                    }
                }
                .environment(\.coverGridSize, size)
                .animation(reduceMotion ? nil : .smooth, value: size)
                .animation(.smooth, value: books.isEmpty)
            }
            .clipShape(.rect(cornerRadius: 26))
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    private func cover(_ book: Book) -> some View {
        GeometryReader { proxy in
            BookCover(book: book, width: proxy.size.width, showsAudioTag: false, cornerRadius: 0)
        }
        .aspectRatio(2 / 3, contentMode: .fit)
        .overlay(alignment: .bottom) { MosaicRating(book: book) }
        .clipped()
    }
}

#Preview {
    @Previewable @State var size = CoverGridSize.standard
    NavigationStack {
        CoverGridSizePage(size: size, books: ReadingYear.preview.flatMap(\.books)) { size = $0 }
    }
}

#Preview("Empty shelf") {
    NavigationStack {
        CoverGridSizePage(size: .large, books: []) { _ in }
    }
}
