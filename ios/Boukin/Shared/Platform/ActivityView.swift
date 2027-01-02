import SwiftUI
import UIKit

/// A SwiftUI wrapper around `UIActivityViewController`, presented as a sheet:
/// the system share sheet for a text or a file only known once the reader
/// asked, which `ShareLink` cannot wait for.
struct ActivityView: UIViewControllerRepresentable {
    private let item: Any

    init(text: String) { item = text }

    init(file: URL) { item = file }

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [item], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
