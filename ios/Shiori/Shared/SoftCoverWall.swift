import CoreImage
import SwiftUI
import UIKit

/// Nine covers edge to edge, three by row, softened into a ground of colours
/// white text stands on. Drawn once into a small image, off the main thread:
/// a live blur over nine covers would be paid again on every frame of a
/// scroll. Fewer than nine covers leave holes or repeat at a glance: one cover
/// then fills the whole ground.
enum SoftCoverWall {
    /// Sizes are in points at one pixel each: a blur holds no detail to lose.
    struct Style: Hashable, Sendable {
        let width: Int
        let height: Int
        /// The rows drawn: past three, the first covers come back.
        let rows: Int
        /// How far the wall runs past the edges, so no cover's side shows.
        let bleed: Int
        let blur: Int
        /// The dark grey laid over the covers, which lowers their contrast
        /// and their light at once.
        let veil: Double
        let veilOpacity: Double

        /// Behind a thumbnail the size of a cover.
        static let thumbnail = Style(width: 102, height: 153, rows: 3, bleed: 6, blur: 3, veil: 0.106, veilOpacity: 0.51)
        /// Behind a 9:16 poster, whose text runs longer.
        static let poster = Style(width: 270, height: 480, rows: 4, bleed: 14, blur: 7, veil: 0.076, veilOpacity: 0.59)
    }

    private static let columns = 3
    private static let covers = 9
    /// Blurred in the colours' own space, as the design was drawn.
    private static let context = CIContext(options: [.cacheIntermediates: false, .workingColorSpace: NSNull()])

    /// NSCache is thread-safe by contract, though not marked `Sendable`.
    private nonisolated(unsafe) static let memory: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.countLimit = 12
        return cache
    }()

    /// Forgets every wall. Called when the session ends, with the covers.
    static func clear() { memory.removeAllObjects() }

    /// The covers a wall is made of, whatever link serves them.
    static func key(_ urls: [URL], _ style: Style) -> String {
        urls.prefix(covers).map(CoverImages.key(for:)).joined(separator: "|") + "@\(style.width)"
    }

    /// The wall already drawn, read synchronously for the first frame.
    static func cached(_ urls: [URL], _ style: Style) -> UIImage? {
        memory.object(forKey: key(urls, style) as NSString)
    }

    /// The wall, or nil when no cover could be had. One that lacks a cover it
    /// could not fetch is drawn from a single one, and not kept.
    static func load(_ urls: [URL], _ style: Style) async -> UIImage? {
        let wanted = Array(urls.prefix(covers))
        guard !wanted.isEmpty else { return nil }
        if let image = cached(urls, style) { return image }
        let (images, isWhole) = wanted.count < covers ? await firstCover(wanted) : await everyCover(wanted)
        guard !images.isEmpty, !Task.isCancelled else { return nil }
        let wall = await Task.detached { drawn(images, style) }.value
        if let wall, isWhole { memory.setObject(wall, forKey: key(urls, style) as NSString) }
        return wall
    }

    /// The first cover that can be had, and whether it is the one wanted.
    private static func firstCover(_ urls: [URL]) async -> (images: [UIImage], isWhole: Bool) {
        for (index, url) in urls.enumerated() where !Task.isCancelled {
            if let image = try? await CoverImages.load(url, maxPixelSize: 540) { return ([image], index == 0) }
        }
        return ([], false)
    }

    /// The nine covers, or the first one had when any is missing: eight would
    /// repeat at a glance.
    private static func everyCover(_ urls: [URL]) async -> (images: [UIImage], isWhole: Bool) {
        let found = await withTaskGroup(of: (Int, UIImage?).self) { group in
            for (index, url) in urls.enumerated() {
                group.addTask { (index, try? await CoverImages.load(url, maxPixelSize: 180)) }
            }
            var found: [Int: UIImage] = [:]
            for await (index, image) in group { found[index] = image }
            return urls.indices.compactMap { found[$0] }
        }
        return found.count == urls.count ? (found, true) : (Array(found.prefix(1)), false)
    }

    private static func drawn(_ images: [UIImage], _ style: Style) -> UIImage? {
        let canvas = CGRect(x: 0, y: 0, width: style.width, height: style.height)
        let whole = images.count == 1
        let wall = canvas.insetBy(dx: -CGFloat(style.bleed), dy: -CGFloat(style.bleed))
        let across = whole ? 1 : columns
        let down = whole ? 1 : style.rows
        let cell = CGSize(width: wall.width / CGFloat(across), height: wall.height / CGFloat(down))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let sharp = UIGraphicsImageRenderer(size: canvas.size, format: format).image { renderer in
            for index in 0..<(across * down) {
                let rect = CGRect(
                    x: wall.minX + CGFloat(index % across) * cell.width,
                    y: wall.minY + CGFloat(index / across) * cell.height,
                    width: cell.width, height: cell.height
                )
                let image = images[index % images.count]
                renderer.cgContext.saveGState()
                renderer.cgContext.clip(to: rect)
                image.draw(in: filling(rect, with: image.size))
                renderer.cgContext.restoreGState()
            }
            UIColor(white: style.veil, alpha: style.veilOpacity).setFill()
            renderer.fill(canvas, blendMode: .normal)
        }
        guard let source = sharp.cgImage.map({ CIImage(cgImage: $0) }) else { return nil }
        let blurred = source.clampedToExtent().applyingGaussianBlur(sigma: Double(style.blur)).cropped(to: source.extent)
        return context.createCGImage(blurred, from: source.extent).map(UIImage.init(cgImage:))
    }

    /// The image's rectangle filling `rect`, centred, as `scaledToFill` draws it.
    private static func filling(_ rect: CGRect, with size: CGSize) -> CGRect {
        let ratio = max(rect.width / max(size.width, 1), rect.height / max(size.height, 1))
        let drawn = CGSize(width: size.width * ratio, height: size.height * ratio)
        return CGRect(x: rect.midX - drawn.width / 2, y: rect.midY - drawn.height / 2, width: drawn.width, height: drawn.height)
    }
}

/// A wall of covers over its dark ground, which shows alone until the wall is
/// drawn and when no cover could be had.
struct SoftCoverWallImage: View {
    let urls: [URL]
    let style: SoftCoverWall.Style

    @State private var wall: UIImage?

    var body: some View {
        ZStack {
            Color.softWallGround
            if let image = wall ?? SoftCoverWall.cached(urls, style) {
                Image(uiImage: image).resizable().scaledToFill().transition(.opacity)
            }
        }
        .animation(.smooth, value: wall == nil)
        .task(id: SoftCoverWall.key(urls, style)) { wall = await SoftCoverWall.load(urls, style) }
    }
}

extension Color {
    /// Under a wall of covers not drawn yet.
    static let softWallGround = Color(red: 0.078, green: 0.078, blue: 0.11)
}
