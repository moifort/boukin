import SwiftUI

/// The share sheet of the reader's lists, connected: each list's image and
/// message, swiped from one to the next, then handed to the system's sheet.
struct ShareListsScreen: View {
    @State private var model: ShareListsViewModel

    /// - Parameter lists: the lists the page that opens the sheet already
    ///   holds; nil has them read here.
    init(
        opening: ShareList, lists: [ShareListSummary]? = nil, format: ShareFormat = .image,
        client: ShareListsClient = .live
    ) {
        _model = State(initialValue: ShareListsViewModel(opening: opening, lists: lists, format: format, client: client))
    }

    var body: some View {
        @Bindable var model = model
        ShareListsPage(
            lists: model.lists, selected: $model.selected, format: $model.format,
            artworks: model.artworks, messages: model.messages, unreadable: model.unreadable,
            errorMessage: model.errorMessage
        ) { action in
            switch action {
            case .share: await model.share()
            case .retry: await model.load()
            case let .retryMessage(list): await model.loadMessage(of: list)
            }
        }
        .task { await model.load() }
        // A message is read once its card is in front.
        .task(id: Shown(list: model.selected, format: model.format, isReady: model.lists?.isEmpty == false)) {
            guard model.format == .message, model.lists?.isEmpty == false else { return }
            await model.loadMessage(of: model.selected)
        }
        .alert(item: $model.notice) { notice in
            switch notice {
            case let .empty(list):
                Alert(
                    title: Text(list.emptyTitle),
                    message: Text("Rien à partager pour l'instant."),
                    dismissButton: .default(Text("OK"))
                )
            case .failed:
                Alert(
                    title: Text("Partage impossible"),
                    message: Text("La liste n'a pas pu être lue. Réessayez dans un instant."),
                    dismissButton: .default(Text("OK"))
                )
            }
        }
        .sheet(item: $model.shared) { shared in
            Group {
                switch shared.content {
                case let .image(image, list): ActivityView(image: image, title: list.title)
                case let .message(text): ActivityView(text: text)
                }
            }
            .presentationDetents([.medium, .large])
            .ignoresSafeArea()
        }
        .presentationDetents([.height(680)])
        .presentationDragIndicator(.visible)
        // Opaque: through the system's glass, the library's covers showed
        // around the images and greyed the button.
        .presentationBackground(Color(.systemGroupedBackground))
    }

    private struct Shown: Equatable {
        let list: ShareList
        let format: ShareFormat
        let isReady: Bool
    }
}

#if DEBUG
#Preview {
    Color.clear.sheet(isPresented: .constant(true)) {
        ShareListsScreen(opening: .wishlist, client: ShareListsClient(library: .preview, wishlist: .preview))
    }
}
#endif
