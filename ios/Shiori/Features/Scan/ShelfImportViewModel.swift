import SwiftUI

/// Drives one shelf photo: capture, detection, then the checklist, whose ticked
/// books go to the AI import (`AIImport`), which adds and prepares them after
/// the sheet has closed. A book not yet saved when the app is killed is simply
/// not there; importing the photo again shows the saved ones as already owned.
@MainActor
@Observable
final class ShelfImportViewModel {
    enum Step: Equatable {
        case camera
        case detecting
        case checklist
        case noResult
        case failed
    }

    /// The photo is sent at this size: a spine's title is a few pixels tall,
    /// where a cover's reads fine at 800. Split into two overlapping tiles on
    /// upload so Gemini keeps high pixel density on every spine.
    nonisolated static let photoDimension: CGFloat = 2400

    /// Covers are requested in small chunks while the checklist is on screen so
    /// the top visible rows fill in within a second or two.
    private static let coverBatchSize = 6

    private(set) var step: Step = .camera
    /// The very image the server saw, so the boxes crop what it read.
    private(set) var photo: UIImage?
    private(set) var jpeg: Data?
    private(set) var books: [DetectedBook] = []
    private(set) var ticked: Set<Int> = []
    private(set) var failure: String?
    var paywallShown = false
    @ObservationIgnored private var crops: [Int: UIImage] = [:]
    @ObservationIgnored private var coverTask: Task<Void, Never>?
    private let client: ScanClient

    init(client: ScanClient) {
        self.client = client
    }

    var tickedCount: Int { ticked.count }

    /// What a new photo ticks, and what "Tout sélectionner" ticks again: the
    /// books read, but those the reader has already.
    private var tickable: Set<Int> {
        Set(books.filter { !$0.owned && $0.isNamed }.map(\.id))
    }

    func detect(_ jpeg: Data) async {
        coverTask?.cancel()
        coverTask = nil
        self.jpeg = jpeg
        photo = UIImage(data: jpeg)
        crops = [:]
        failure = nil
        step = .detecting
        do {
            books = try await client.detectShelf(jpeg)
            track(.shelfDetected(books: books.count))
            ticked = tickable
            crops = await Self.cut(books, from: photo)
            step = books.isEmpty ? .noResult : .checklist
            if !books.isEmpty { startLoadingCovers() }
        } catch let error as APIError where error.opensSubscription {
            step = .camera
            paywallShown = true
        } catch {
            failure = reportError(error)
            step = .failed
        }
    }

    /// Runs the detection again on the photo that failed. It spends nothing:
    /// detection is free, only the books kept are counted.
    func retry() async {
        guard let jpeg else { return retake() }
        await detect(jpeg)
    }

    func retake() {
        coverTask?.cancel()
        coverTask = nil
        jpeg = nil
        photo = nil
        books = []
        ticked = []
        crops = [:]
        failure = nil
        step = .camera
    }

    /// An unreadable book cannot be ticked until the reader names it.
    func toggle(_ id: Int) {
        guard books.first(where: { $0.id == id })?.isNamed == true else { return }
        if ticked.contains(id) { ticked.remove(id) } else { tick(id) }
    }

    /// Ticks a book the photo did not propose. While nothing is shared, it is
    /// not shared either: its lock was not there to close.
    private func tick(_ id: Int) {
        if sharesNothing, let index = books.firstIndex(where: { $0.id == id }) { books[index].hidden = true }
        ticked.insert(id)
    }

    func tickAll() { ticked = tickable }

    func untickAll() { ticked = [] }

    /// Keeps a book from friends, or shares it again.
    func toggleHidden(_ id: Int) {
        guard let index = books.firstIndex(where: { $0.id == id }) else { return }
        books[index].hidden.toggle()
    }

    /// Whether every book to add is kept from friends: a spine not read yet or
    /// a book already owned only counts once ticked. A photo with nothing else
    /// is judged whole.
    var sharesNothing: Bool {
        let toAdd = tickable.union(ticked)
        let judged = toAdd.isEmpty ? books : books.filter { toAdd.contains($0.id) }
        return !judged.isEmpty && judged.allSatisfy(\.hidden)
    }

    /// Locks the whole photo, the unticked included: one ticked afterwards is
    /// not shared either.
    func shareNothing(_ hidden: Bool) {
        for index in books.indices { books[index].hidden = hidden }
    }

    /// The reader's reading of the spine replaces the model's, and ticks it.
    func correct(_ id: Int, title: String, authors: [String]) {
        guard let index = books.firstIndex(where: { $0.id == id }) else { return }
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        // Before the title: named, the book would count in `sharesNothing`.
        tick(id)
        books[index].title = trimmed
        books[index].authors = authors
        books[index].coverURL = nil
        let edited = books[index]
        guard !authors.isEmpty else { return }
        Task { [client] in
            guard let cover = (try? await client.shelfCovers([edited]))?.first ?? nil else { return }
            guard let current = self.books.firstIndex(where: { $0.id == id }),
                  self.books[current].title == trimmed
            else { return }
            self.books[current].coverURL = cover
        }
    }

    /// The book cut out of the reader's photo, cut once and kept.
    func crop(of book: DetectedBook) -> UIImage? {
        if let cached = crops[book.id] { return cached }
        let cropped = photo?.crop(to: book.box)
        crops[book.id] = cropped
        return cropped
    }

    /// Every spine cut away from the main thread, before the checklist shows:
    /// thirty cuts in a row's body froze the list for seconds.
    private nonisolated static func cut(_ books: [DetectedBook], from photo: UIImage?) async -> [Int: UIImage] {
        guard let photo else { return [:] }
        return await Task.detached(priority: .userInitiated) {
            books.reduce(into: [:]) { crops, book in crops[book.id] = photo.crop(to: book.box) }
        }.value
    }

    /// Resolves covers progressively in small chunks so the checklist opens at
    /// once and covers fade in as the reader reviews the list.
    private func startLoadingCovers() {
        let candidates = books.filter { $0.isNamed && !$0.authors.isEmpty && $0.coverURL == nil }
        guard !candidates.isEmpty else { return }
        let client = self.client
        coverTask = Task {
            for start in stride(from: 0, to: candidates.count, by: Self.coverBatchSize) {
                guard !Task.isCancelled else { return }
                let chunk = Array(candidates[start ..< min(start + Self.coverBatchSize, candidates.count)])
                guard let urls = try? await client.shelfCovers(chunk) else { continue }
                guard !Task.isCancelled else { return }
                for (book, url) in zip(chunk, urls) {
                    guard let url,
                          let index = self.books.firstIndex(where: { $0.id == book.id }),
                          self.books[index].title == book.title
                    else { continue }
                    self.books[index].coverURL = url
                }
            }
        }
    }

    /// The ticked books, handed to the AI import: they land in the library in
    /// one batch while the sheet closes.
    func addTicked() {
        coverTask?.cancel()
        coverTask = nil
        let chosen = books.filter { ticked.contains($0.id) }
        AIImport.shared.start(chosen, addBatch: client.addDetectedBatch)
    }
}
