import Foundation
import Testing
@testable import Shiori

@MainActor
struct LibraryPreparationTests {
    /// How many times the wait looked at the pass.
    @MainActor
    private final class Looks {
        var count = 0
    }

    @Test func aWaitCalledOffStopsLookingAtThePass() async {
        let looks = Looks()
        let wait = Task { @MainActor in
            await LibraryPreparationView.passOutcome(
                deadline: .now + .seconds(2),
                isSyncing: {
                    looks.count += 1
                    return true
                },
                error: { nil }
            )
        }
        wait.cancel()
        _ = await wait.value
        // Once for the loop, once for the answer; thousands when the loop spins.
        #expect(looks.count <= 3)
    }

    @Test func aPassThatEndedAnswersAtOnce() async {
        let done = await LibraryPreparationView.passOutcome(
            deadline: .now + .seconds(2), isSyncing: { false }, error: { nil }
        )
        let failed = await LibraryPreparationView.passOutcome(
            deadline: .now + .seconds(2), isSyncing: { false }, error: { "refused" }
        )
        #expect(done == .done)
        #expect(failed == .failed)
    }
}
