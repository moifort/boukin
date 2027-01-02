import SwiftUI
import UIKit

extension View {
    /// The height of a sheet that holds a form or a page of its own. On an iPad
    /// it is what the sheet holds, never a half-empty screen, and it follows
    /// what the form unfolds; a phone keeps `detents`, or its whole screen
    /// without. Set on the sheet's root, over its navigation stack.
    /// - Parameter holdsMore: the sheet holds a title or a button around what
    ///   scrolls, whose room is added.
    func fittedSheet(_ detents: Set<PresentationDetent>? = nil, holdsMore: Bool = false) -> some View {
        modifier(FittedSheet(detents: detents, holdsMore: holdsMore))
    }

    /// The height of a sheet whose content does not scroll: on an iPad, what it
    /// holds and the bar over it, whatever its author's words or the text size
    /// make of it. Set on the content, inside its navigation stack; the phone's
    /// height stays beside it, through `phoneDetents`.
    @ViewBuilder func fittedToContent() -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            modifier(FittedToContent())
        } else {
            self
        }
    }

    /// A height set by the screen that opens a sheet, on a phone alone: on an
    /// iPad the sheet's own stands.
    @ViewBuilder func phoneDetents(_ detents: Set<PresentationDetent>) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            self
        } else {
            presentationDetents(detents)
        }
    }
}

private struct FittedToContent: ViewModifier {
    @State private var rows: CGFloat = 0
    @State private var bar: CGFloat = 0
    /// What the last row keeps from the sheet's rounded foot.
    private let foot: CGFloat = 16

    func body(content: Content) -> some View {
        // Scrolls only where the largest text makes it taller than the screen.
        ScrollView {
            content
                .frame(maxWidth: .infinity)
                .onGeometryChange(for: CGFloat.self, of: \.size.height) { rows = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .onGeometryChange(for: CGFloat.self, of: \.safeAreaInsets.top) { bar = $0 }
        .presentationDetents(rows > 0 ? [.height((rows + bar).rounded(.up) + foot)] : [.medium])
    }
}

private struct FittedSheet: ViewModifier {
    let detents: Set<PresentationDetent>?
    let holdsMore: Bool
    /// Room under a last line of words, off the sheet's rounded corners.
    private static let foot: CGFloat = 8
    /// The scrolls seen, by their width: the sheet's own is the widest it can
    /// hold, a rail in a row is narrower, and one measured before the window
    /// narrowed is wider than the sheet.
    @State private var measures: [CGFloat: Measure] = [:]
    @State private var sheet: CGSize = .zero

    private struct Measure: Equatable {
        let height: CGFloat
        let container: CGSize
        let scrollsSideways: Bool

        init(_ geometry: ScrollGeometry) {
            // The home indicator's room, never the keyboard's: the sheet does
            // not grow while something is typed.
            height = geometry.contentSize.height + geometry.contentInsets.top + min(geometry.contentInsets.bottom, 34)
            container = geometry.containerSize
            scrollsSideways = geometry.contentSize.width > geometry.containerSize.width + 1
        }
    }

    private var height: CGFloat? {
        guard let widest = measures.keys.filter({ $0 <= sheet.width + 1 }).max(), let own = measures[widest]
        else { return nil }
        let around = holdsMore ? max(0, sheet.height - own.container.height) : 0
        return (own.height + around).rounded(.up) + Self.foot
    }

    func body(content: Content) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            content
                // The form starts close under its title, as it ends close to the foot.
                .contentMargins(.top, 0, for: .scrollContent)
                .onScrollGeometryChange(for: Measure.self, of: Measure.init) { _, measured in
                    guard measured.height > 0, !measured.scrollsSideways else { return }
                    measures[measured.container.width.rounded()] = measured
                }
                .onGeometryChange(for: CGSize.self) { proxy in
                    CGSize(
                        width: proxy.size.width + proxy.safeAreaInsets.leading + proxy.safeAreaInsets.trailing,
                        height: proxy.size.height + proxy.safeAreaInsets.top + proxy.safeAreaInsets.bottom
                    )
                } action: { sheet = $0 }
                .presentationDetents(height.map { [.height($0)] } ?? detents ?? [.large])
                .presentationBackground(Color(.systemGroupedBackground))
        } else if let detents {
            content.presentationDetents(detents)
        } else {
            content
        }
    }
}

#Preview {
    Color.gray
        .sheet(isPresented: .constant(true)) {
            NavigationStack {
                Form { Text("Série manquante") }
                    .navigationTitle("Séries")
                    .navigationBarTitleDisplayMode(.inline)
            }
            .fittedSheet([.medium])
            .groupedSheet()
        }
}
