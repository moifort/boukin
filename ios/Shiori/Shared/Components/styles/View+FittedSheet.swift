import SwiftUI
import UIKit

extension View {
    /// The height of a sheet that holds a form or a page of its own. On an iPad
    /// it is what the sheet holds, never a half-empty screen, and it follows
    /// what the form unfolds; a phone keeps `detents`, or its whole screen
    /// without. Set on the sheet's root, over its navigation stack.
    func fittedSheet(_ detents: Set<PresentationDetent>? = nil) -> some View {
        modifier(FittedSheet(detents: detents))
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
    @State private var height: CGFloat?
    /// What the last row keeps from the sheet's rounded foot.
    private let foot: CGFloat = 16

    func body(content: Content) -> some View {
        content
            .fixedSize(horizontal: false, vertical: true)
            .onGeometryChange(for: CGFloat.self) { proxy in
                (proxy.size.height + proxy.safeAreaInsets.top).rounded(.up)
            } action: { height = $0 }
            .frame(maxHeight: .infinity, alignment: .top)
            .presentationDetents(height.map { [.height($0 + foot)] } ?? [.medium])
    }
}

private struct FittedSheet: ViewModifier {
    let detents: Set<PresentationDetent>?
    @State private var height: CGFloat?
    /// Room under a last line of words, off the sheet's rounded corners.
    private static let foot: CGFloat = 8
    /// The widest scroll seen: the sheet's own, a rail in a row is narrower.
    @State private var width: CGFloat = 0

    private struct Measure: Equatable {
        let height: CGFloat
        let width: CGFloat
        let scrollsSideways: Bool

        init(_ geometry: ScrollGeometry) {
            // The home indicator's room, never the keyboard's: the sheet does
            // not grow while something is typed.
            height = geometry.contentSize.height + geometry.contentInsets.top + min(geometry.contentInsets.bottom, 34)
            width = geometry.containerSize.width
            scrollsSideways = geometry.contentSize.width > geometry.containerSize.width + 1
        }
    }

    func body(content: Content) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            content
                // The form starts close under its title, as it ends close to the foot.
                .contentMargins(.top, 0, for: .scrollContent)
                .onScrollGeometryChange(for: Measure.self, of: Measure.init) { _, measured in
                    guard measured.height > 0, !measured.scrollsSideways, measured.width >= width - 1 else { return }
                    width = measured.width
                    height = measured.height.rounded(.up) + Self.foot
                }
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
