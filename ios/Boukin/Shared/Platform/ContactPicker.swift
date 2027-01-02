import ImageIO
import SwiftUI
@preconcurrency import ContactsUI

/// A contact the reader picked: the name copied to the book, and their portrait, small,
/// which stays on this iPhone.
struct PickedContact: Equatable, Sendable {
    let name: String
    var portrait: Data?
}

/// The system contact picker, as in Vinarium: the reader picks a person and the
/// app gets that one contact, nothing else. It runs outside the app's process, so it
/// needs no access to the address book and asks for no permission.
struct ContactPicker: UIViewControllerRepresentable {
    let onSelect: (PickedContact) -> Void

    func makeUIViewController(context: Context) -> CNContactPickerViewController {
        let picker = CNContactPickerViewController()
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: CNContactPickerViewController, context: Context) {}

    func makeCoordinator() -> Coordinator {
        Coordinator(onSelect: onSelect)
    }

    final class Coordinator: NSObject, CNContactPickerDelegate {
        let onSelect: (PickedContact) -> Void

        init(onSelect: @escaping (PickedContact) -> Void) {
            self.onSelect = onSelect
        }

        func contactPicker(_ picker: CNContactPickerViewController, didSelect contact: CNContact) {
            let name = CNContactFormatter.string(from: contact, style: .fullName)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            guard !name.isEmpty else { return }
            onSelect(PickedContact(name: name, portrait: Self.portrait(of: contact)))
        }

        /// The thumbnail the contact carries, else its photo at that size.
        private static func portrait(of contact: CNContact) -> Data? {
            if contact.isKeyAvailable(CNContactThumbnailImageDataKey), let thumbnail = contact.thumbnailImageData {
                return thumbnail
            }
            guard contact.isKeyAvailable(CNContactImageDataKey), let photo = contact.imageData,
                  let source = CGImageSourceCreateWithData(photo as CFData, nil),
                  let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                      kCGImageSourceCreateThumbnailFromImageAlways: true,
                      kCGImageSourceCreateThumbnailWithTransform: true,
                      kCGImageSourceThumbnailMaxPixelSize: 180,
                  ] as CFDictionary)
            else { return nil }
            return UIImage(cgImage: image).jpegData(compressionQuality: 0.85)
        }
    }
}
