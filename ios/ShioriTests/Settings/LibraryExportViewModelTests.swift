import Foundation
import Testing
@testable import Shiori

@MainActor
struct LibraryExportViewModelTests {
    /// A day long gone: the other tests export under the real day, and two
    /// exports of one day share one file, so a fixed day equal to today races.
    private nonisolated static let noon = Date(timeIntervalSince1970: 1_767_268_800)

    @Test func exportHandsOverAFileNamedAfterTheDay() async throws {
        var client = SettingsClient.preview
        client.libraryCsv = { "title\r\nL'Étranger\r\n" }
        let viewModel = LibraryExportViewModel(client: client, now: { Self.noon })

        await viewModel.export()

        let file = try #require(viewModel.file)
        let day = Self.noon.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
        #expect(file.url.lastPathComponent == "Boukin \(day).csv")
        #expect(try String(contentsOf: file.url, encoding: .utf8) == "title\r\nL'Étranger\r\n")
        #expect(viewModel.state == .ready)
    }

    @Test func failedExportSaysSoAndCanBeTriedAgain() async {
        let refused = Flag()
        refused.isOn = true
        var client = SettingsClient.preview
        client.libraryCsv = { if refused.isOn { throw Boom() } else { "title\r\n" } }
        let viewModel = LibraryExportViewModel(client: client)

        await viewModel.export()
        #expect(viewModel.state == .failed)
        #expect(viewModel.file == nil)

        refused.isOn = false
        await viewModel.export()
        #expect(viewModel.state == .ready)
        #expect(viewModel.file != nil)
    }

    @Test func emptyLibraryExportsNothing() async {
        let calls = Calls()
        var client = SettingsClient.preview
        client.libraryIsEmpty = { true }
        client.libraryCsv = { calls.record("csv"); return "" }
        let viewModel = LibraryExportViewModel(client: client)

        await viewModel.load()
        await viewModel.export()

        #expect(viewModel.state == .empty)
        #expect(calls.all.isEmpty)
    }

    @Test func unansweredOpeningLeavesTheRowTappable() async {
        var client = SettingsClient.preview
        client.libraryIsEmpty = { throw Boom() }
        let viewModel = LibraryExportViewModel(client: client)

        await viewModel.load()

        #expect(viewModel.state == .ready)
    }
}
