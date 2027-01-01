import SwiftUI

/// The scan flow, presented full screen over the tabs: camera, then a review of
/// what the model proposed. Its state is the session's: the review put away is
/// drawn afresh from it when taken up again.
///
/// The review step is not a formality. The model reads a cover it has never seen
/// under whatever light the reader had, and this is where a wrong title gets
/// fixed before it becomes a record they live with.
struct ScanScreen: View {
    /// Where the pass begins: on the camera, on a photo already taken, or on a
    /// title typed as remembered. The camera is what the tab bar opens; the
    /// other two come from the library's add sheet.
    enum Start: Identifiable {
        case camera
        case photo(Data)
        case title(String)
        /// A page shared from Safari or a bookshop app.
        case link(String)

        /// Where a book saved from this start came from, unless the caller
        /// knows better: a shared page or image says `.share` itself.
        var origin: BookOrigin.Kind {
            switch self {
            case .camera, .photo: .scan
            case .title: .search
            case .link: .share
            }
        }

        /// Whether the pass begins on the viewfinder: the other starts bring
        /// what to analyse with them.
        var opensCamera: Bool {
            if case .camera = self { true } else { false }
        }

        var id: String {
            switch self {
            case .camera: "camera"
            case let .photo(data): "photo-\(data.count)"
            case let .title(title): "title-\(title)"
            case let .link(link): "link-\(link)"
            }
        }
    }

    /// How the reader leaves the scan. The caller closes it at once and goes
    /// where each leads.
    enum Exit {
        case close
        /// Nothing was recognized and the reader would rather type the title:
        /// the add sheet, on its title field.
        case typeTitle
        /// The review put away as a floating cover.
        case putAway
        /// The same, on the page of what the reader keeps of the book already.
        case open(LibraryDestination)
        /// The book awaited rather than added: the caller sends the request,
        /// which may take a web search, behind the scan.
        case awaitEdition(BookDraft, ReleaseFormat)
        case added(Book)
        case wished(Wish)
    }

    let onExit: (Exit) -> Void
    @State private var session: ScanSession
    @State private var shouldCapture = false
    /// The reader's captures, offered once a link shared named no book.
    @State private var choosesCapture = false

    init(session: ScanSession, onExit: @escaping (Exit) -> Void) {
        self.onExit = onExit
        _session = State(initialValue: session)
    }

    private var viewModel: ScanViewModel { session.viewModel }

    var body: some View {
        NavigationStack {
            content
                .toolbar {
                    // The review draws its own, on the left of its name.
                    if viewModel.step != .review {
                        ToolbarItem(placement: .cancellationAction) {
                            ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel) { onExit(.close) }
                        }
                    }
                }
        }
        .allowanceSpent(
            isPresented: Bindable(viewModel).paywallShown,
            trigger: .scanAllowanceSpent,
            onDismiss: { onExit(.close) }
        )
        .capturePicker(isPresented: $choosesCapture) { await scan(imageData: $0) }
        .alert(
            "Le scan a échoué",
            isPresented: .init(
                get: { viewModel.error != nil },
                set: { if !$0 { viewModel.error = nil } }
            )
        ) {
            Button("OK", role: .cancel) { viewModel.error = nil }
        } message: {
            Text(viewModel.error ?? "")
        }
        .task {
            // Taken up again: the book is under review already.
            guard !session.hasBegun else { return }
            session.hasBegun = true
            switch session.start {
            case .camera: break
            case let .photo(data): await scan(imageData: data)
            case let .title(title): await viewModel.lookUp(title: title)
            case let .link(link): await viewModel.lookUp(link: link)
            }
        }
    }

    /// What a review asks — the scanned book's, or a volume's opened from its
    /// row —, carried out on its own model and said over the screen.
    private func perform(
        _ action: ScanReviewAction,
        on viewModel: ScanViewModel,
        open: @escaping @MainActor (DiscoveryVolume) -> Void
    ) async {
        switch action {
        case let .save(approved, series):
            if let book = await saving(on: viewModel, { await viewModel.save(approved, series: series) }) {
                onExit(.added(book))
            }
        case .close: onExit(.close)
        case .putAway: onExit(.putAway)
        case let .open(page): onExit(.open(page))
        case let .awaitEdition(draft, format):
            // Not in yet, so nothing claims it is: the floating cover does.
            onExit(.awaitEdition(draft, format))
        case let .wish(draft):
            if let wish = await saving(on: viewModel, { await viewModel.wish(draft) }) { onExit(.wished(wish)) }
        case let .languageOrFormatChanged(language, format):
            await viewModel.loadReview(language: language, format: format)
        case let .identityChanged(draft):
            await viewModel.loadHoldings(of: draft)
        case let .openLacking(volume):
            open(volume)
        }
    }

    /// Runs an addition the reader may walk away from: the floating cover says
    /// it is under way, and a volume's refusal, whose page they left, is said
    /// by the scan's own on their return.
    private func saving<Added>(on model: ScanViewModel, _ add: () async -> Added?) async -> Added? {
        session.isSaving = true
        defer { session.isSaving = false }
        let added = await add()
        if added == nil, session.isPutAway, model !== session.viewModel {
            session.viewModel.error = model.error
            model.error = nil
        }
        return added
    }

    @ViewBuilder
    private var content: some View {
        switch viewModel.step {
        case .camera:
            cameraScreen
        case .analyzing:
            ScanAnalyzingPage(subject: .cover)
        case .review:
            if let draft = viewModel.draft {
                ScanReviewPage(
                    draft: draft,
                    edits: session.edits(of: draft),
                    ownedCopy: viewModel.ownedCopy,
                    communityRating: viewModel.communityRating,
                    isSaving: viewModel.isSaving,
                    awaitable: viewModel.awaitable,
                    wishable: viewModel.wishable,
                    wanted: viewModel.wanted,
                    sagaVolumes: viewModel.sagaVolumes,
                    isCataloguingSaga: viewModel.isCataloguingSaga,
                    loadSubgenres: viewModel.subgenres,
                    loadVocabulary: viewModel.vocabulary
                ) { action in
                    await perform(action, on: viewModel) {
                        session.openLacking = ScanVolumeSession(lacking: $0, of: draft, client: session.client)
                    }
                }
                .pushesDetail(item: Bindable(session).openLacking) { volume in
                    ScanVolumeScreen(volume: volume) { action, volumeModel, open in
                        await perform(action, on: volumeModel, open: open)
                    }
                }
                .discoveryTips([.hideScanned])
            }
        case .noResult:
            if viewModel.sharedLink != nil {
                ScanNoResultPage.sharedLink(
                    onChooseCapture: { choosesCapture = true },
                    onTypeTitle: { onExit(.typeTitle) }
                )
            } else {
                ScanNoResultPage(onRetake: viewModel.retake, onTypeTitle: { onExit(.typeTitle) })
            }
        case .failed:
            ScanFailedPage(
                reason: viewModel.failure,
                onRetry: { Task { await viewModel.retry() } },
                onRetake: viewModel.retake
            )
        }
    }

    /// The viewfinder with the shutter over it; on an unfolded iPhone Duo, the
    /// viewfinder on one page and the controls on the other.
    private var cameraScreen: some View {
        TwoPages {
            viewfinder(leavesRoomForShutter: false)
        } second: {
            CameraControlsPage(
                title: "Scanner une couverture",
                hint: "Cadrez la couverture dans le viseur, bien éclairée.",
                shutterLabel: "Scanner la couverture",
                shutterIdentifier: "scan-shutter"
            ) { shouldCapture = true }
        } single: {
            singlePageCamera
        }
        .background(.black)
        .navigationTitle("Scanner une couverture")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(.hidden, for: .navigationBar)
    }

    private func viewfinder(leavesRoomForShutter: Bool) -> some View {
        ZStack {
            CameraView(
                onCapture: { jpeg in Task { await viewModel.capture(jpeg) } },
                shouldCapture: $shouldCapture
            )
            .ignoresSafeArea()

            ViewfinderOverlay(leavesRoomForShutter: leavesRoomForShutter)
        }
        .clipped()
    }

    private var singlePageCamera: some View {
        ZStack {
            viewfinder(leavesRoomForShutter: true)

            VStack {
                Spacer()
                Button { shouldCapture = true } label: {
                    Circle()
                        .strokeBorder(.white, lineWidth: 4)
                        .frame(width: 72, height: 72)
                        .overlay(Circle().fill(.white).padding(6))
                }
                .accessibilityLabel(Text("Scanner la couverture"))
                .accessibilityIdentifier("scan-shutter")
                .padding(.bottom, 48)
            }
        }
    }

    /// Downscales before sending. The model tiles the image into tokens, so a
    /// full-resolution photo costs several times more for no extra legibility on
    /// a cover.
    private func scan(imageData data: Data) async {
        let jpeg = await Task.detached(priority: .userInitiated) {
            UIImage(data: data)
                .flatMap { $0.resized(maxDimension: 1000).jpegData(compressionQuality: 0.8) }
        }.value
        // Closed meanwhile: no analysis is paid for.
        guard !Task.isCancelled else { return }
        guard let jpeg else { return viewModel.photoIsUnreadable() }
        await viewModel.capture(jpeg)
    }
}
