import SwiftUI

/// What stands behind the home screen before the first book: a wall of bold
/// covers, sharp under the status bar and melting below into their own
/// colours. It fills the screen edge to edge and stays put while the page
/// scrolls over it, so no edge of the page ever shows under it.
///
/// One image baked by `scripts/bake-empty-wall.swift`, blur included, so the
/// page never runs a live blur.
struct HomeEmptyWall: View {
    /// The baked image's height for a width of 1.
    private static let imageRatio: CGFloat = 2622 / 1206
    /// How much of the image's top an iPad leaves out: a white title stood
    /// right under its clock.
    private static let topTrim: CGFloat = 0.02

    var body: some View {
        GeometryReader { geometry in
            // Filled from the top: a wider screen crops the foot, never the
            // covers. A phone shows the image whole and has nothing to trim.
            let spare = max(geometry.size.width * Self.imageRatio - geometry.size.height, 0)
            Image("empty-home-wall")
                .resizable()
                .scaledToFill()
                .offset(y: -min(spare, geometry.size.width * Self.imageRatio * Self.topTrim))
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
