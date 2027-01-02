import SwiftUI

/// What the reader made of the hero's releases and recommendations from their
/// "+ Ajouter", by page: the button says the choice at once, once the menu has
/// folded, and the call goes out behind it without a ring; refused, the button
/// goes back and shakes.
@MainActor
@Observable
final class HeroTakes {
    /// The choices made here; a nil value is one taken back, over what the
    /// server says of the book.
    private var states: [HomeHeroItem.ID: TakenState?] = [:]
    /// Bumped each time the server refused a choice.
    private(set) var refusals: [HomeHeroItem.ID: Int] = [:]
    private let writes = WriteQueue()

    /// The page's button: the choice made here, else what the server says.
    func state(of id: HomeHeroItem.ID, server: TakenState?) -> TakenState? {
        if let local = states[id] { return local }
        return server
    }

    /// A choice was made here and stands: the page is on its way out.
    func isTakenHere(_ id: HomeHeroItem.ID) -> Bool { states[id].map { $0 != nil } ?? false }

    /// A page put forward anew after it had left: what was made of it then no
    /// longer stands.
    func forget(_ id: HomeHeroItem.ID) {
        if !writes.isBusy(id) { states[id] = nil }
    }

    /// - Parameters:
    ///   - choice: what the menu chose, or nil to take the last one back.
    ///   - send: asks the server, and says whether it took it.
    func take(
        _ id: HomeHeroItem.ID, _ choice: RecommendationTake?, send: @escaping (RecommendationTake?) async -> Bool
    ) {
        let before = states[id]
        let sent = writes.send(id, undoes: choice == nil) { await send(choice) }
        if choice == nil { withAnimation(.snappy) { states[id] = .some(nil) } }
        Task {
            if let choice {
                // Drawn while the menu folds back into the button, it went unseen.
                try? await Task.sleep(for: .addMenuFold)
                withAnimation(.snappy) { states[id] = .some(choice.taken) }
            }
            guard await writes.isRefused(sent, id) else { return }
            withAnimation(.snappy) { states[id] = before }
            refusals[id, default: 0] += 1
        }
    }
}
