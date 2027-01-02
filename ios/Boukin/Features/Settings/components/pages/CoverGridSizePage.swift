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
    /// The preview's frame, which its covers are sized from.
    @State private var frame: CGSize = .zero
    /// The sizes whose grid is drawn, ready to zoom to.
    @State private var drawn: Set<CoverGridSize> = []

    /// Enough covers to fill the preview at the smallest size.
    static let previewCount = 63

    private var step: Binding<Double> {
        Binding { Double(size.step) } set: {
            // The slider writes all along a drag, not only at a new notch.
            let picked = CoverGridSize(step: Int($0.rounded()))
            if picked != size { onSelect(picked) }
        }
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
    ///
    /// One grid per size, each drawn once: a new notch zooms from one to the
    /// other, as Photos does. Resizing a single grid laid out every cover again
    /// on each frame, and lagged.
    private var preview: some View {
        Color(.secondarySystemGroupedBackground)
            .onGeometryChange(for: CGSize.self) { $0.size } action: { frame = $0 }
            .overlay(alignment: .topLeading) {
                if frame.width > 0 {
                    ZStack(alignment: .topLeading) {
                        ForEach(CoverGridSize.allCases.filter { $0 == size || drawn.contains($0) }, id: \.self) { sample in
                            let isShown = sample == size
                            CoverGridSample(size: sample, books: books, frame: frame)
                                .equatable()
                                .compositingGroup()
                                // Its first cover always as wide as the chosen size's.
                                .scaleEffect(
                                    reduceMotion ? 1 : size.tile(in: frame.width) / sample.tile(in: frame.width),
                                    anchor: .topLeading
                                )
                                .animation(.smooth(duration: 0.35), value: size)
                                .opacity(isShown ? 1 : 0)
                                // The new size fades in over the last one, which leaves
                                // once covered: two half-faded grids let the ground through.
                                .animation(isShown ? .easeOut(duration: 0.25) : .linear(duration: 0.05).delay(0.3), value: size)
                                .zIndex(isShown ? 1 : 0)
                        }
                    }
                }
            }
            .clipShape(.rect(cornerRadius: 26))
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            // The page opens on the chosen size alone; the others follow one at a
            // time, the nearest notches first, never all in one frame.
            .task {
                drawn.insert(size)
                let chosen = size.step
                for other in CoverGridSize.allCases.sorted(by: { abs($0.step - chosen) < abs($1.step - chosen) }) {
                    try? await Task.sleep(for: .seconds(0.15))
                    guard !Task.isCancelled else { return }
                    drawn.insert(other)
                }
            }
    }
}

private extension CoverGridSize {
    static let spacing: CGFloat = 2

    /// A cover's width in a grid that wide.
    func tile(in width: CGFloat) -> CGFloat {
        max(1, (width - Self.spacing * CGFloat(columns - 1)) / CGFloat(columns))
    }
}

/// The preview at one size, still: only the covers its frame shows, the last
/// row cut.
private struct CoverGridSample: View, Equatable {
    let size: CoverGridSize
    let books: [Book]
    let frame: CGSize

    nonisolated static func == (left: Self, right: Self) -> Bool {
        left.size == right.size && left.frame == right.frame && left.books == right.books
    }

    private var tile: CGFloat { size.tile(in: frame.width) }

    private var count: Int {
        let rows = (frame.height / (tile * 1.5 + CoverGridSize.spacing)).rounded(.up)
        return min(Int(rows) * size.columns, CoverGridSizePage.previewCount)
    }

    var body: some View {
        LazyVGrid(
            columns: Array(repeating: GridItem(.fixed(tile), spacing: CoverGridSize.spacing), count: size.columns),
            alignment: .leading,
            spacing: CoverGridSize.spacing
        ) {
            if books.isEmpty {
                ForEach(0..<count, id: \.self) { _ in
                    Rectangle().fill(.quaternary).frame(width: tile, height: tile * 1.5)
                }
            } else {
                ForEach(books.prefix(count)) { book in
                    BookCover(book: book, width: tile, showsAudioTag: false, cornerRadius: 0)
                        .overlay(alignment: .bottom) { MosaicRating(book: book) }
                        .clipped()
                }
            }
        }
        .frame(width: frame.width, height: frame.height, alignment: .topLeading)
        // Opaque, or the size before shows through blank covers and a short shelf.
        .background(Color(.secondarySystemGroupedBackground))
        .environment(\.coverGridSize, size)
        .animation(.smooth, value: books.isEmpty)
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
