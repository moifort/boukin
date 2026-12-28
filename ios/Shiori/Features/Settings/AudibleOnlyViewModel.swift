import Foundation

/// "Audible uniquement": whether a recording is said out only once Audible
/// sells it. Kept on the account, so it holds on every phone.
@MainActor
@Observable
final class AudibleOnlyViewModel {
    /// Where the switch stands: off until the server answered.
    private(set) var isOn = false
    /// Counts the choices the server turned down, each of which shakes the row.
    private(set) var refusals = 0

    /// What the server holds. Nil until it said so.
    private var kept: Bool?
    private var isSending = false
    private let client: SettingsClient

    init(client: SettingsClient) {
        self.client = client
    }

    func load() async {
        do {
            let answered = try await client.audibleOnly()
            // Read before a choice the server has since taken: out of date.
            guard kept == nil else { return }
            // Kept under a choice still on its way, for it to fall back on.
            kept = answered
            if !isSending { isOn = answered }
        } catch {
            _ = reportError(error)
        }
    }

    /// Moves the switch at once, and puts it back if the server refuses. A
    /// switch flicked while a choice is on its way sends the last one alone.
    func set(_ enabled: Bool) async {
        isOn = enabled
        guard !isSending else { return }
        isSending = true
        defer { isSending = false }
        while isOn != kept {
            let asked = isOn
            do {
                try await client.setAudibleOnly(asked)
                kept = asked
            } catch {
                isOn = kept ?? false
                refusals += 1
                _ = reportError(error)
                return
            }
        }
    }
}
