import Foundation

/// Owns the Kindle connection from end to end: the sign-in in flight, the
/// proposed library and what the reader ticked. Kept on the main actor because
/// every property it exposes is read by a view.
@MainActor
@Observable
final class KindleImportViewModel {
    private let client: KindleClient

    init(client: KindleClient) {
        self.client = client
    }

    private(set) var account: KindleAccount?
    private(set) var books: [ImportableKindleBook] = []
    private(set) var isLoading = false
    private(set) var isImporting = false
    private(set) var isSyncing = false
    /// What the pass the reader asked for changed. Nil until they ask.
    private(set) var lastSyncOutcome: SyncOutcome?
    /// Whether Amazon has actually answered with a library — distinct from an
    /// empty `books`, which is also what a failed read looks like.
    private(set) var hasReadLibrary = false
    var errorMessage: String?

    /// The store to sign in on. Only read before the first connection.
    var marketplace: AmazonMarketplace = .suggested

    /// Non-nil while Amazon's page is on screen.
    var signIn: AmazonLogin?

    /// The ASINs the reader ticked.
    private(set) var selected: Set<String> = []

    /// The ASINs the reader keeps from friends, ticked or not: one ticked
    /// after "Ne rien partager" is not shared either.
    private(set) var hidden: Set<String> = []

    var importable: [ImportableKindleBook] { books.filter { !$0.alreadyInLibrary } }

    /// What starts ticked: everything importable but the titles whose book the
    /// reader deleted, which they took out once.
    private var preselected: Set<String> {
        Set(importable.filter { !$0.removedByReader }.map(\.asin))
    }

    var canImport: Bool { !selected.isEmpty && !isImporting }

    var totalCount: Int? { hasReadLibrary ? books.count : nil }
    var catalogedCount: Int? {
        hasReadLibrary ? books.count(where: { $0.alreadyInLibrary }) : nil
    }

    func isSelected(_ book: ImportableKindleBook) -> Bool { selected.contains(book.asin) }

    /// The connection, and the library behind it when there is one.
    func load() async {
        isLoading = true
        errorMessage = nil
        lastSyncOutcome = nil
        do {
            let connection = try await client.connection()
            account = connection?.account
            replaceLibrary(connection?.library ?? [])
            hasReadLibrary = connection != nil
        } catch {
            if (error as? APIError)?.domainCode == "KINDLE_NOT_CONNECTED" {
                account = nil
                books = []
            }
            hasReadLibrary = false
            errorMessage = reportError(error)
        }
        isLoading = false
    }

    /// Everything not already catalogued nor deleted starts ticked: unticking a
    /// handful beats ticking three hundred. While nothing is shared, a title
    /// that arrives with this reading is not shared either.
    private func replaceLibrary(_ library: [ImportableKindleBook]) {
        let sharedNothing = sharesNothing
        books = library
        if sharedNothing { hidden.formUnion(importable.map(\.asin)) }
        selected = preselected
    }

    func startSignIn() async {
        errorMessage = nil
        do {
            signIn = try await client.startSignIn(account?.marketplace ?? marketplace)
        } catch {
            errorMessage = reportError(error)
        }
    }

    /// Called with the code the web view caught. Closes the sheet first: the
    /// code is good for one exchange, and Amazon's page left up behind a spinner
    /// invites a second tap.
    func finishSignIn(code: String) async {
        signIn = nil
        isLoading = true
        errorMessage = nil
        do {
            account = try await client.completeSignIn(code)
        } catch {
            errorMessage = reportError(error)
            isLoading = false
            return
        }
        await load()
    }

    func cancelSignIn() {
        signIn = nil
    }

    func toggle(_ book: ImportableKindleBook) {
        guard !book.alreadyInLibrary else { return }
        if selected.contains(book.asin) {
            selected.remove(book.asin)
        } else {
            selected.insert(book.asin)
        }
    }

    func selectAll() { selected = Set(importable.map(\.asin)) }

    func deselectAll() { selected = [] }

    func isHidden(_ book: ImportableKindleBook) -> Bool { hidden.contains(book.asin) }

    func toggleHidden(_ book: ImportableKindleBook) {
        if hidden.contains(book.asin) { hidden.remove(book.asin) } else { hidden.insert(book.asin) }
    }

    /// Whether every title still to import is kept from friends.
    var sharesNothing: Bool {
        !importable.isEmpty && importable.allSatisfy { hidden.contains($0.asin) }
    }

    func shareNothing(_ hides: Bool) { hidden = hides ? Set(importable.map(\.asin)) : [] }

    /// Catalogues what was ticked, and returns the books created.
    func importSelected() async -> [Book] {
        guard canImport else { return [] }
        isImporting = true
        errorMessage = nil
        defer { isImporting = false }
        do {
            return try await client.importBooks(Array(selected), Array(selected.intersection(hidden)))
        } catch {
            errorMessage = reportError(error)
            return []
        }
    }

    /// Flips the nightly sync and keeps what the server stored.
    func setAutoSync(_ enabled: Bool) async {
        guard account != nil else { return }
        errorMessage = nil
        do {
            account = try await client.setAutoSync(enabled)
        } catch {
            errorMessage = reportError(error)
        }
    }

    /// Runs the nightly pass now, and redraws from its answer.
    func syncNow() async {
        guard account != nil, !isSyncing else { return }
        isSyncing = true
        errorMessage = nil
        defer { isSyncing = false }
        do {
            let (outcome, synced, library) = try await client.syncNow()
            account = synced
            replaceLibrary(library ?? [])
            hasReadLibrary = true
            lastSyncOutcome = outcome
        } catch {
            errorMessage = reportError(error)
        }
    }

    func disconnect() async {
        errorMessage = nil
        do {
            try await client.disconnect()
            account = nil
            books = []
            selected = []
            hidden = []
            lastSyncOutcome = nil
            hasReadLibrary = false
        } catch {
            errorMessage = reportError(error)
        }
    }
}
