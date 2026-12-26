import LinkPresentation
import SwiftUI
import UIKit

/// A SwiftUI wrapper around `UIActivityViewController`, presented as a sheet:
/// the system share sheet for a text, an image or a file only known once the reader
/// asked, which `ShareLink` cannot wait for.
struct ActivityView: UIViewControllerRepresentable {
    private let item: Any

    init(text: String) { item = text }

    /// - Parameter title: what the system's sheet calls the image, beside its
    ///   thumbnail; without them its header stays blank.
    init(image: UIImage, title: String) { item = TitledImage(image: image, title: title) }

    init(file: URL) { item = file }

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [item], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

private final class TitledImage: NSObject, UIActivityItemSource {
    private let image: UIImage
    private let title: String

    init(image: UIImage, title: String) {
        self.image = image
        self.title = title
    }

    func activityViewControllerPlaceholderItem(_ controller: UIActivityViewController) -> Any { image }

    func activityViewController(
        _ controller: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?
    ) -> Any? { image }

    func activityViewControllerLinkMetadata(_ controller: UIActivityViewController) -> LPLinkMetadata? {
        let metadata = LPLinkMetadata()
        metadata.title = title
        metadata.iconProvider = NSItemProvider(object: image)
        return metadata
    }
}
