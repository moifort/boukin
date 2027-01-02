import Foundation
import Testing
@testable import Boukin

/// What a tapped alert leaves for the root, which does not exist yet when the
/// alert launched the app.
@MainActor
struct PushRegistrarTests {
    @Test(arguments: ["shiori://discover", nil])
    func anAnnouncementWaitsForTheRoot(link: String?) {
        let registrar = PushRegistrar()

        registrar.open(link: link, kind: "digest", body: "")

        #expect(registrar.takePendingHomeRoute() == nil)
        #expect(registrar.takePendingNews())
        // Handed over once: the root appearing again leaves the reader where they are.
        #expect(!registrar.takePendingNews())
    }

    @Test func aReleaseOutWaitsForTheRootWithWhatItSaid() {
        let registrar = PushRegistrar()

        registrar.open(link: "shiori://home", kind: "translation", body: "« Silo » est sorti.")

        #expect(!registrar.takePendingNews())
        let route = registrar.takePendingHomeRoute()
        #expect(route?.destination == .release)
        #expect(route?.alert == "« Silo » est sorti.")
    }

    /// Its code is not taken up: the reader answers on the card.
    @Test func anInvitationWaitsForTheRootToOpenItsCard() {
        let registrar = PushRegistrar()

        registrar.open(link: "shiori://home", kind: "recommendation", body: "")
        registrar.open(link: "shiori://invite/ALIX2345", kind: "invitation", body: "")

        #expect(registrar.takePendingHomeRoute() == nil)
        #expect(!registrar.takePendingNews())
        #expect(registrar.takePendingInvitations())
        #expect(!registrar.takePendingInvitations())
    }

    @Test func theLastAlertTappedIsTheOneOpened() {
        let registrar = PushRegistrar()

        registrar.open(link: "shiori://home", kind: "recommendation", body: "")
        registrar.open(link: "shiori://discover", kind: "digest", body: "")

        #expect(registrar.takePendingHomeRoute() == nil)
        #expect(registrar.takePendingNews())
    }
}
