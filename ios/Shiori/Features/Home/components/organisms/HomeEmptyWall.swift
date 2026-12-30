import SwiftUI

/// What stands behind the home screen before the first book: a wall of bold
/// covers, sharp under the status bar and melting below into their own
/// colours. It fills the screen edge to edge and stays put while the page
/// scrolls over it, so no edge of the page ever shows under it.
///
/// One image baked by `scripts/bake-empty-wall.swift`, blur included, so the
/// page never runs a live blur, and a second one for an iPad held wide, where
/// the first would melt under the promise rather than above it.
struct HomeEmptyWall: View {
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// The baked images' height for a width of 1.
    private static let imageRatio: CGFloat = 2622 / 1206
    private static let wideImageRatio: CGFloat = 1548 / 2064
    /// How much of the image's top an iPad leaves out: a white title stood
    /// right under its clock.
    private static let topTrim: CGFloat = 0.02

    var body: some View {
        GeometryReader { geometry in
            // Filled from the top: a wider screen crops the foot, never the
            // covers. A phone shows the image whole and has nothing to trim.
            let isWide = TabSelection.standAtTop(in: sizeClass) && geometry.size.width > geometry.size.height
            let height = geometry.size.width * (isWide ? Self.wideImageRatio : Self.imageRatio)
            let spare = max(height - geometry.size.height, 0)
            Image(isWide ? "empty-home-wall-wide" : "empty-home-wall")
                .resizable()
                .scaledToFill()
                .offset(y: -min(spare, height * Self.topTrim))
                .frame(width: geometry.size.width, height: geometry.size.height, alignment: .top)
                .clipped()
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

#Preview {
    HomeEmptyWall()
}

#Preview("iPad", traits: .fixedLayout(width: 744, height: 1133)) {
    HomeEmptyWall()
}

#Preview("iPad held wide", traits: .fixedLayout(width: 1133, height: 744)) {
    HomeEmptyWall()
        .environment(\.horizontalSizeClass, .regular)
}
