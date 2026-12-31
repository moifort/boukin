import CoreImage
import CoreImage.CIFilterBuiltins
import ImageIO
import SwiftUI
import UIKit

/// The covers already fetched, in memory and on disk, keyed by what the image
/// *is* rather than by the URL that served it. A photographed cover comes
/// through a URL the server signs for one hour, so every answer names the same
/// photo differently: keyed by URL, each refresh fetched it again and the row
/// blinked through its grey loading state, and a relaunch over last session's
/// snapshot showed the initials of every expired link before the fresh ones
/// arrived.
///
/// The disk half lives in the caches directory, which the system may reclaim
/// at will, and is cleared with the snapshots when the session ends. It holds
/// each cover as it was served; the memory half holds it decoded at the size
/// it is drawn, so a mosaic's narrow tiles keep every cover on screen in
/// memory rather than a few full-size ones.
///
/// A download, once started, runs to the end and lands on disk even when the
/// tile that asked for it scrolls away: a fast scroll through the mosaic
/// otherwise threw away every cover it passed, and paid for each again on the
/// way back.
enum CoverImages {
    /// NSCache is thread-safe by contract, though not marked `Sendable`.
    private nonisolated(unsafe) static let memory: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        // Counted in decoded bytes: some fifteen hundred mosaic tiles, or a
        // few dozen covers drawn full width.
        cache.totalCostLimit = 200 * 1024 * 1024
        return cache
    }()

    private static let downloads = Downloads()

    private static let folder = URL.cachesDirectory.appending(path: "covers", directoryHint: .isDirectory)
    private static let effectsFolder = folder.appending(path: "effects", directoryHint: .isDirectory)

    /// Rounds a view's longest side in points up to one of a few pixel buckets
    /// so covers decode near their drawn size without fragmenting the memory
    /// cache across slight layout differences.
    static func bucketedPixelSize(points: CGFloat, scale: CGFloat) -> Int {
        let pixels = Int((max(points, 1) * max(scale, 1)).rounded(.up))
        switch pixels {
        case ...180: return 180
        case ...360: return 360
        case ...540: return 540
        case ...720: return 720
        default: return 1080
        }
    }

    /// The URL without its signature: a signed Cloud Storage link keeps the
    /// object in its path and the expiry in `X-Goog-*` query items. Any other
    /// query is kept, since it may name the image itself.
    static func key(for url: URL) -> String {
        guard var components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { return url.absoluteString }
        let kept = components.queryItems?.filter { !$0.name.lowercased().hasPrefix("x-goog-") }
        components.queryItems = kept?.isEmpty == true ? nil : kept
        return components.string ?? url.absoluteString
    }

    /// The image already in memory at that size, read synchronously so a row
    /// redrawn with a fresh link shows its cover on the very first frame.
    static func cached(_ url: URL, maxPixelSize: Int? = nil) -> UIImage? {
        memory.object(forKey: memoryKey(key(for: url), maxPixelSize))
    }

    /// Preparing the widget gallery before the reader has installed any
    /// widgets should never initiate downloads.
    static func hasLocalCopy(_ url: URL) -> Bool {
        FileManager.default.fileExists(atPath: file(for: key(for: url)).path)
    }

    /// The image from memory, else from disk, else from the network — decoded
    /// off the main thread, its longest side brought down to `maxPixelSize`
    /// when one is given.
    static func load(_ url: URL, maxPixelSize: Int? = nil) async throws -> UIImage {
        let key = key(for: url)
        let memoryKey = memoryKey(key, maxPixelSize)
        if let image = memory.object(forKey: memoryKey) { return image }
        let file = file(for: key)
        let data: Data
        if let stored = await Task.detached(operation: { try? Data(contentsOf: file) }).value {
            data = stored
        } else {
            data = try await downloads.data(from: url, to: file)
        }
        guard let image = await Task.detached(operation: { decoded(data, maxPixelSize: maxPixelSize) }).value
        else { throw URLError(.cannotDecodeContentData) }
        memory.setObject(image, forKey: memoryKey, cost: image.decodedBytes)
        return image
    }

    /// The cover as `effect` draws it, already in memory.
    static func cached(_ url: URL, effect: CoverEffect) -> UIImage? {
        memory.object(forKey: memoryKey(key(for: url), effect))
    }

    /// The cover with `effect` computed once, off the main thread, and kept on
    /// disk across launches: drawn as a plain image, nothing is blurred again
    /// on each frame of a scroll or on the next launch.
    static func load(_ url: URL, effect: CoverEffect) async throws -> UIImage {
        let key = key(for: url)
        let memoryKey = memoryKey(key, effect)
        if let image = memory.object(forKey: memoryKey) { return image }
        let effectFile = effectsFolder.appending(path: fileName(for: "\(key)@\(effect.cacheKey)"))
        if let stored = await Task.detached(operation: {
            guard let data = try? Data(contentsOf: effectFile) else { return nil as UIImage? }
            return UIImage(data: data)?.preparingForDisplay()
        }).value {
            memory.setObject(stored, forKey: memoryKey, cost: stored.decodedBytes)
            return stored
        }
        let source = try await load(url, maxPixelSize: effect.sourcePixelSize)
        guard let image = await Task.detached(operation: { effect.applied(to: source) }).value
        else { throw URLError(.cannotDecodeContentData) }
        memory.setObject(image, forKey: memoryKey, cost: image.decodedBytes)
        Task.detached(priority: .utility) {
            guard let encoded = effect.encode(image) else { return }
            try? FileManager.default.createDirectory(at: effectsFolder, withIntermediateDirectories: true)
            try? encoded.write(to: effectFile, options: .atomic)
        }
        return image
    }

    /// Fetches to disk, a few at a time, the covers of rows not drawn yet, so
    /// they show at once when scrolled to. Skips the ones already stored and
    /// skips speculative downloads in Low Power Mode.
    static func prefetch(_ urls: [URL]) {
        guard !ProcessInfo.processInfo.isLowPowerModeEnabled else { return }
        Task.detached(priority: .utility) {
            var seen = Set<String>()
            var missing: [(URL, URL)] = []
            for url in urls {
                let imageKey = key(for: url)
                guard seen.insert(imageKey).inserted else { continue }
                let target = file(for: imageKey)
                if !FileManager.default.fileExists(atPath: target.path()) {
                    missing.append((url, target))
                }
            }
            guard !missing.isEmpty else { return }
            await withTaskGroup(of: Void.self) { group in
                for (index, (url, file)) in missing.enumerated() {
                    if index >= 4 { await group.next() }
                    // A cover that cannot be fetched now is asked again when drawn.
                    group.addTask { _ = try? await downloads.data(from: url, to: file) }
                }
            }
        }
    }

    /// Forget every cover. Called when the session ends, with the snapshots:
    /// the next account must not be handed the last reader's photos.
    static func clear() {
        memory.removeAllObjects()
        try? FileManager.default.removeItem(at: folder)
    }

    private static func memoryKey(_ key: String, _ maxPixelSize: Int?) -> NSString {
        "\(key)@\(maxPixelSize ?? 0)" as NSString
    }

    private static func memoryKey(_ key: String, _ effect: CoverEffect) -> NSString {
        "\(key)@\(effect)" as NSString
    }

    private static func file(for key: String) -> URL {
        folder.appending(path: fileName(for: key))
    }

    /// Decoded straight to the size asked for: the full image is never held
    /// in memory on the way.
    private static func decoded(_ data: Data, maxPixelSize: Int?) -> UIImage? {
        guard let maxPixelSize else { return UIImage(data: data)?.preparingForDisplay() }
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary).map(UIImage.init(cgImage:))
    }

    /// A stable, filesystem-safe name: an FNV-1a hash of the key, so a long URL
    /// never exceeds the name limit.
    private static func fileName(for key: String) -> String {
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in key.utf8 {
            hash = (hash ^ UInt64(byte)) &* 0x100_0000_01b3
        }
        return String(hash, radix: 16)
    }
}

/// A blur a cover carries wherever it is drawn. A live `.blur` is computed by
/// the GPU on every frame of a scroll, and with a mask over it, once per cover
/// on screen: on the home, that alone made one frame in five late on an
/// iPhone 15 Pro. Computed once, the result is a small image like any other.
enum CoverEffect: Hashable, Sendable {
    /// A hero's colours: small, blurred and saturated.
    case backdrop
    /// The foot of a cover melting into a blur, transparent above it. Sizes
    /// are in points, at one pixel each: a blur holds no detail to lose. The
    /// fade runs from `fadeStart` to `fadeEnd` of the height, along a smoothstep.
    case melt(width: Int, height: Int, blur: Int, fadeStart: Double, fadeEnd: Double, dimming: Double)
    /// The strip a mosaic cover's mark sits on (`CoverFoot`): the cover's last
    /// rows melted, one small image for every grid size, stretched to the foot.
    case foot

    /// The mosaic cover the foot is cut from, and the rows kept of it.
    private static let footCanvas = CGRect(x: 0, y: 0, width: 96, height: 144)
    private static let footHeight: CGFloat = 32

    /// Drawn to its frame's own proportions rather than filling it: the foot's
    /// fade must start at the frame's top, whatever its height.
    fileprivate var stretches: Bool { self == .foot }

    private static let context = CIContext(options: [.cacheIntermediates: false])

    /// Stable disk cache identifier independent of Swift's debug formatting.
    fileprivate var cacheKey: String {
        switch self {
        case .backdrop:
            "v1-backdrop"
        case let .melt(width, height, blur, fadeStart, fadeEnd, dimming):
            "v1-melt-\(width)x\(height)-\(blur)-\(Int((fadeStart * 100).rounded()))-\(Int((fadeEnd * 100).rounded()))-\(Int((dimming * 100).rounded()))"
        case .foot: "v1-foot"
        }
    }

    /// Opaque backdrops store as compact JPEG; alpha-masked melts keep PNG alpha.
    fileprivate func encode(_ image: UIImage) -> Data? {
        switch self {
        case .backdrop: image.jpegData(compressionQuality: 0.82)
        case .melt, .foot: image.pngData()
        }
    }

    /// The largest side the cover is decoded at: enough to fill the canvas
    /// whichever way the photo's proportions crop it.
    fileprivate var sourcePixelSize: Int {
        switch self {
        case .backdrop: 120
        case let .melt(width, height, _, _, _, _): max(width, height) * 3 / 2
        // A size the small covers are decoded at too, so one image serves both.
        case .foot: 180
        }
    }

    fileprivate func applied(to source: UIImage) -> UIImage? {
        guard let cover = source.cgImage.map({ CIImage(cgImage: $0) }) else { return nil }
        let output: CIImage? = switch self {
        case .backdrop:
            cover
                .clampedToExtent()
                .applyingGaussianBlur(sigma: 8)
                .applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 1.5])
                .cropped(to: cover.extent)
        case let .melt(width, height, blur, fadeStart, fadeEnd, dimming):
            Self.melted(
                cover,
                canvas: CGRect(x: 0, y: 0, width: width, height: height),
                blur: Double(blur),
                fadeStart: fadeStart,
                fadeEnd: fadeEnd,
                dimming: dimming
            )
        case .foot:
            Self.melted(
                cover,
                canvas: Self.footCanvas,
                blur: 7,
                fadeStart: 1 - Self.footHeight / Self.footCanvas.height,
                fadeEnd: 1 - Self.footHeight / Self.footCanvas.height / 2,
                dimming: 0.3
            )?
            // Core Image counts from the foot.
            .cropped(to: CGRect(x: 0, y: 0, width: Self.footCanvas.width, height: Self.footHeight))
        }
        return output
            .flatMap { Self.context.createCGImage($0, from: $0.extent) }
            .map(UIImage.init(cgImage:))
    }

    private static func melted(
        _ cover: CIImage,
        canvas: CGRect,
        blur: Double,
        fadeStart: Double,
        fadeEnd: Double,
        dimming: Double
    ) -> CIImage? {
        // Filled and centred, as `scaledToFill` draws the cover under it.
        // Extended before it is scaled: the edge of a scaled image is half
        // transparent, and the blur would carry that into the foot.
        let scale = max(canvas.width / cover.extent.width, canvas.height / cover.extent.height)
        let keep = CGFloat(1 - dimming)
        let dimmed = cover
            .clampedToExtent()
            .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
            .transformed(by: CGAffineTransform(
                translationX: (canvas.width - cover.extent.width * scale) / 2,
                y: (canvas.height - cover.extent.height * scale) / 2
            ))
            .applyingGaussianBlur(sigma: blur)
            .applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": CIVector(x: keep, y: 0, z: 0, w: 0),
                "inputGVector": CIVector(x: 0, y: keep, z: 0, w: 0),
                "inputBVector": CIVector(x: 0, y: 0, z: keep, w: 0),
            ])
            .cropped(to: canvas)
        // Core Image counts from the foot.
        let fade = CIFilter.smoothLinearGradient()
        fade.point0 = CGPoint(x: 0, y: canvas.height * (1 - fadeStart))
        fade.point1 = CGPoint(x: 0, y: canvas.height * (1 - fadeEnd))
        fade.color0 = CIColor.clear
        fade.color1 = CIColor.white
        return fade.outputImage.map { mask in
            dimmed.applyingFilter("CIBlendWithAlphaMask", parameters: [
                kCIInputBackgroundImageKey: CIImage.empty(),
                kCIInputMaskImageKey: mask.cropped(to: canvas),
            ])
        }
    }
}

/// The downloads in flight, one per cover however many tiles ask for it at
/// once. Each runs in a task of its own, which a caller that gives up waiting
/// does not cancel.
private actor Downloads {
    private var running: [URL: Task<Data, Error>] = [:]

    func data(from url: URL, to file: URL) async throws -> Data {
        if let task = running[file] { return try await task.value }
        let task = Task<Data, Error> {
            let (data, response) = try await URLSession.shared.data(from: url)
            if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                throw URLError(.badServerResponse)
            }
            // A cover that cannot be written costs a download next time, nothing more.
            try? FileManager.default.createDirectory(
                at: file.deletingLastPathComponent(), withIntermediateDirectories: true
            )
            try? data.write(to: file, options: .atomic)
            return data
        }
        running[file] = task
        defer { running[file] = nil }
        return try await task.value
    }
}

private extension UIImage {
    /// What the image weighs once decoded, which is what the memory cache holds.
    var decodedBytes: Int {
        cgImage.map { $0.bytesPerRow * $0.height } ?? 0
    }
}

extension EnvironmentValues {
    /// The longest side, in pixels, the covers below are drawn at: set where
    /// covers are small, as on a mosaic's tiles, so each is decoded no larger.
    /// Nil decodes them whole.
    @Entry var coverMaxPixelSize: Int? = nil
}

/// A remote cover drawn from `CoverImages`: the cached image on the first
/// frame when there is one, `loading` while it is fetched, `fallback` when it
/// cannot be — an expired link with nothing cached, or a publisher cover that
/// has since vanished from its source.
struct CoverImage<Loading: View, Fallback: View>: View {
    let url: URL
    @ViewBuilder let loading: () -> Loading
    @ViewBuilder let fallback: () -> Fallback

    private enum Phase {
        case loaded(UIImage)
        /// The link that failed: the same image signed again deserves another try.
        case failed(URL)
    }

    @State private var phase: Phase?
    /// The picture `phase` draws, whatever size it was decoded at.
    @State private var loadedKey: String?
    @State private var attempt = 0
    @Environment(\.coverMaxPixelSize) private var maxPixelSize

    private var failedOnAnotherLink: Bool {
        if case let .failed(tried) = phase { tried != url } else { false }
    }

    var body: some View {
        // A ZStack: a Group would run `.task` again once the image replaced the placeholder.
        ZStack {
            switch phase ?? CoverImages.cached(url, maxPixelSize: maxPixelSize).map(Phase.loaded) {
            case let .loaded(image):
                Image(uiImage: image).resizable().scaledToFill()
            case .failed:
                fallback()
            case nil:
                loading()
            }
        }
        // Keyed on the image, not the link: a refresh that re-signs the same
        // photo does not start over, unless the link before had expired.
        .onChange(of: failedOnAnotherLink) { if failedOnAnotherLink { attempt += 1 } }
        .task(id: "\(CoverImages.key(for: url))@\(maxPixelSize ?? 0)#\(attempt)") {
            let key = CoverImages.key(for: url)
            if let image = CoverImages.cached(url, maxPixelSize: maxPixelSize) {
                phase = .loaded(image)
                loadedKey = key
                return
            }
            // The same picture asked larger, a cover growing in place: the one
            // on screen stays until the sharper one is there.
            let keepsShown = loadedKey == key
            if !keepsShown {
                phase = nil
                loadedKey = nil
            }
            do {
                let image = try await CoverImages.load(url, maxPixelSize: maxPixelSize)
                // A load given up on still ends: it never covers the one that
                // replaced it, another picture or another size.
                guard !Task.isCancelled else { return }
                phase = .loaded(image)
                loadedKey = key
            } catch {
                guard !Task.isCancelled, !keepsShown else { return }
                phase = .failed(url)
                loadedKey = nil
            }
        }
    }
}

/// A remote cover with a `CoverEffect` computed once: `fallback` when it cannot
/// be had, nothing while it is on its way.
struct CoverEffectImage<Fallback: View>: View {
    let url: URL
    let effect: CoverEffect
    @ViewBuilder let fallback: () -> Fallback

    private enum Phase {
        case loaded(UIImage)
        /// The link that failed: the same image signed again deserves another try.
        case failed(URL)
    }

    @State private var phase: Phase?
    @State private var attempt = 0

    private var failedOnAnotherLink: Bool {
        if case let .failed(tried) = phase { tried != url } else { false }
    }

    var body: some View {
        // A ZStack, for the same reason as above.
        ZStack {
            switch phase ?? CoverImages.cached(url, effect: effect).map(Phase.loaded) {
            case let .loaded(image):
                if effect.stretches {
                    Image(uiImage: image).resizable()
                } else {
                    Image(uiImage: image).resizable().scaledToFill()
                }
            case .failed:
                fallback()
            case nil:
                Color.clear
            }
        }
        .onChange(of: failedOnAnotherLink) { if failedOnAnotherLink { attempt += 1 } }
        .task(id: "\(CoverImages.key(for: url))@\(effect)#\(attempt)") {
            do {
                let image = try await CoverImages.load(url, effect: effect)
                // A load given up on still ends: it never covers the one that replaced it.
                guard !Task.isCancelled else { return }
                phase = .loaded(image)
            } catch {
                guard !Task.isCancelled else { return }
                phase = .failed(url)
            }
        }
    }
}
