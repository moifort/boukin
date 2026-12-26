import Foundation
import Testing
@testable import Shiori

@MainActor
struct NotificationSettingsViewModelTests {
    @Test func switchingOnAsksPermissionThenTheServer() async {
        let calls = Calls()
        var client = SettingsClient.preview
        client.requestNotificationPermission = { calls.record("permission") }
        client.setAlert = { kind, enabled in
            calls.record("\(kind)-\(enabled)")
            return NotificationSettings(enabled: [.translation, .digest], deviceCount: 1)
        }
        let viewModel = NotificationSettingsViewModel(client: client)
        await viewModel.load()

        await viewModel.set([.digest], enabled: true)

        #expect(calls.all == ["permission", "digest-true"])
        #expect(viewModel.settings?.enabled == [.translation, .digest])
    }

    @Test func refusedSwitchGoesBack() async {
        var client = SettingsClient.preview
        client.setAlert = { _, _ in throw Boom() }
        let viewModel = NotificationSettingsViewModel(client: client)
        await viewModel.load()

        await viewModel.set([.translation], enabled: false)

        #expect(viewModel.settings?.enabled == [.translation])
        #expect(viewModel.errorMessage != nil)
        #expect(viewModel.saving == false)
    }

    @Test func silencingAllAsksOnlyForWhatChanges() async {
        let calls = Calls()
        var client = SettingsClient.preview
        client.setAlert = { kind, enabled in
            calls.record("\(kind)-\(enabled)")
            return NotificationSettings(enabled: [], deviceCount: 1)
        }
        let viewModel = NotificationSettingsViewModel(client: client)
        await viewModel.load()

        await viewModel.set(AlertKind.allCases, enabled: false)

        #expect(calls.all == ["translation-false"])
        #expect(viewModel.settings?.enabled.isEmpty == true)
    }

    @Test func deniedPermissionBlocks() async {
        var client = SettingsClient.preview
        client.notificationAuthorization = { .denied }
        let viewModel = NotificationSettingsViewModel(client: client)

        await viewModel.load()

        #expect(viewModel.permission == .blocked)
    }

    @Test func neverAskedPermissionIsAskedFromThePage() async {
        let asked = Flag()
        var client = SettingsClient.preview
        client.notificationAuthorization = { asked.isOn ? .authorized : .notDetermined }
        client.requestNotificationPermission = { asked.isOn = true }
        let viewModel = NotificationSettingsViewModel(client: client)

        await viewModel.load()
        #expect(viewModel.permission == .notAsked)

        await viewModel.allow()
        #expect(viewModel.permission == .allowed)
    }
}

@MainActor
struct AudibleOnlyViewModelTests {
    @Test func opensOnWhatTheAccountHolds() async {
        var client = SettingsClient.preview
        client.audibleOnly = { true }
        let viewModel = AudibleOnlyViewModel(client: client)
        #expect(viewModel.isOn == false)

        await viewModel.load()

        #expect(viewModel.isOn)
    }

    @Test func choiceIsSentAndKept() async {
        let calls = Calls()
        var client = SettingsClient.preview
        client.setAudibleOnly = { calls.record("\($0)") }
        let viewModel = AudibleOnlyViewModel(client: client)
        await viewModel.load()

        await viewModel.set(true)
        // An answer read before the choice does not take it back.
        await viewModel.load()

        #expect(calls.all == ["true"])
        #expect(viewModel.isOn)
        #expect(viewModel.refusals == 0)
    }

    @Test func refusedChoiceGoesBack() async {
        var client = SettingsClient.preview
        client.audibleOnly = { true }
        client.setAudibleOnly = { _ in throw Boom() }
        let viewModel = AudibleOnlyViewModel(client: client)
        await viewModel.load()

        await viewModel.set(false)

        #expect(viewModel.isOn)
        #expect(viewModel.refusals == 1)
    }

    @Test func choiceRefusedWhileLoadingFallsBackOnTheAccount() async {
        let (answers, answer) = AsyncStream<Void>.makeStream()
        var client = SettingsClient.preview
        client.audibleOnly = { true }
        client.setAudibleOnly = { _ in
            for await _ in answers { break }
            throw Boom()
        }
        let viewModel = AudibleOnlyViewModel(client: client)

        async let choice: Void = viewModel.set(false)
        await Task.yield()
        await viewModel.load()
        answer.yield()
        await choice

        #expect(viewModel.isOn)
    }

    @Test func switchFlickedBackSendsTheLastChoice() async {
        let calls = Calls()
        let (answers, answer) = AsyncStream<Void>.makeStream()
        var client = SettingsClient.preview
        client.setAudibleOnly = { enabled in
            calls.record("\(enabled)")
            if enabled { for await _ in answers { break } }
        }
        let viewModel = AudibleOnlyViewModel(client: client)
        await viewModel.load()

        let first = Task { await viewModel.set(true) }
        while calls.all.isEmpty { await Task.yield() }
        await viewModel.set(false)
        answer.yield()
        await first.value

        #expect(calls.all == ["true", "false"])
        #expect(viewModel.isOn == false)
    }
}

@MainActor
struct ProfileSettingsViewModelTests {
    @Test func signOutForgetsTheDeviceFirst() async {
        let calls = Calls()
        var client = SettingsClient.preview
        client.forgetDevice = { calls.record("forget") }
        let viewModel = ProfileSettingsViewModel(client: client)

        await viewModel.signOut { calls.record("end") }

        #expect(calls.all == ["forget", "end"])
    }

    @Test func deletionEndsTheSession() async {
        let ended = Flag()
        let viewModel = ProfileSettingsViewModel(client: .preview)

        await viewModel.deleteAccount { ended.isOn = true }

        #expect(ended.isOn)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func lostAnswerOverAGoneAccountSaysNothing() async {
        var client = SettingsClient.preview
        client.deleteAccount = { throw Boom() }
        client.accountIsGone = { true }
        let viewModel = ProfileSettingsViewModel(client: client)

        await viewModel.deleteAccount {}

        #expect(viewModel.errorMessage == nil)
    }

    @Test func refusedDeletionSaysSoAndStops() async {
        let ended = Flag()
        var client = SettingsClient.preview
        client.deleteAccount = { throw Boom() }
        let viewModel = ProfileSettingsViewModel(client: client)

        await viewModel.deleteAccount { ended.isOn = true }

        #expect(ended.isOn == false)
        #expect(viewModel.errorMessage != nil)
        #expect(viewModel.isDeletingAccount == false)
    }
}

@MainActor
struct ChangelogViewModelTests {
    @Test func loadShowsTheEntries() async {
        let viewModel = ChangelogViewModel(client: .preview, caching: false)

        await viewModel.load()

        #expect(viewModel.entries.map(\.version) == ["1.4", "1.3", "1.2"])
        #expect(viewModel.isLoading == false)
    }

    @Test func failureIsSaid() async {
        var client = SettingsClient.preview
        client.changelog = { throw Boom() }
        let viewModel = ChangelogViewModel(client: client, caching: false)

        await viewModel.load()

        #expect(viewModel.entries.isEmpty)
        #expect(viewModel.errorMessage != nil)
    }
}
