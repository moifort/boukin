import SwiftUI

/// The share sheet of one of the reader's lists, connected: its message, read
/// before it is handed to the system's sheet.
struct ShareListScreen: View {
    @State private var model: ShareListViewModel
    @State private var isSending = false

    init(list: ShareList, client: ShareListClient = .live) {
        _model = State(initialValue: ShareListViewModel(list: list, client: client))
    }

    var body: some View {
        ShareListPage(list: model.list, message: model.message, failed: model.failed) { action in
            switch action {
            case .share: isSending = true
            case .retry: await model.load()
            }
        }
        .task { await model.load() }
        .sheet(isPresented: $isSending) {
            ActivityView(text: model.message?.text ?? "")
                .presentationDetents([.medium, .large])
                .ignoresSafeArea()
        }
        .fittedSheet([.height(680)], holdsMore: true)
        .presentationDragIndicator(.visible)
        .groupedSheet()
    }
}

#if DEBUG
#Preview {
    Color.clear.sheet(isPresented: .constant(true)) {
        ShareListScreen(list: .wishlist, client: ShareListClient(library: .preview, wishlist: .preview))
    }
}
#endif
