import PhotosUI
import SwiftUI

extension View {
    /// The reader's screenshots alone, where a book seen on a network waits:
    /// the one chosen comes back as data, ready for the scan.
    func capturePicker(isPresented: Binding<Bool>, onPick: @escaping (Data) async -> Void) -> some View {
        modifier(CapturePicker(isPresented: isPresented, onPick: onPick))
    }
}

private struct CapturePicker: ViewModifier {
    @Binding var isPresented: Bool
    let onPick: (Data) async -> Void

    @State private var picked: PhotosPickerItem?
    /// The one being read, which iCloud may take a while to hand over.
    @State private var reading: PhotosPickerItem?

    func body(content: Content) -> some View {
        content
            .photosPicker(isPresented: $isPresented, selection: $picked, matching: .screenshots)
            .onChange(of: picked) { _, item in
                guard let item else { return }
                picked = nil
                reading = item
            }
            // Gone with the view: a page closed meanwhile pays for no scan.
            .task(id: reading) {
                guard let item = reading else { return }
                // Let go in every case: chosen again it is read again, and a
                // page come back to does not take up an old choice.
                defer { reading = nil }
                guard let data = try? await item.loadTransferable(type: Data.self), !Task.isCancelled else { return }
                await onPick(data)
            }
    }
}
