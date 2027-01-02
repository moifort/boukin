import SwiftUI

/// Where the home's short film of a capture shared stands: a video that shows
/// a book, its capture, the share to the app, and the book that arrives with
/// the account that recommends it.
enum CaptureDemoStep: Int, CaseIterable, Comparable {
    /// The book with its account, before and after the film.
    case rest
    /// The video plays.
    case watching
    /// The screen flashes white.
    case flash
    /// The capture, in its white frame.
    case captured
    /// It shrinks over the share sheet.
    case sharing
    /// A finger on the app's icon.
    case tapping
    /// The capture flies into the icon.
    case sending
    case landed
    /// The icon leaves the sheet and grows.
    case opening
    /// The book comes out of it.
    case arriving
    /// The account lands on the book.
    case credited

    static func < (a: Self, b: Self) -> Bool { a.rawValue < b.rawValue }

    /// How long the film stays on it: 7.6 s in all.
    var lasts: Duration {
        switch self {
        case .rest: .milliseconds(400)
        case .watching: .milliseconds(1650)
        case .flash: .milliseconds(120)
        case .captured: .milliseconds(220)
        case .sharing: .milliseconds(1110)
        case .tapping: .milliseconds(400)
        case .sending: .milliseconds(430)
        case .landed: .milliseconds(310)
        case .opening: .milliseconds(360)
        case .arriving: .milliseconds(700)
        case .credited: .milliseconds(1900)
        }
    }

    /// The part of the sentence beside the film it illustrates: the capture,
    /// the share, the book that arrives.
    var spokenPart: Int? {
        switch self {
        case .rest, .watching: nil
        case .flash, .captured: 0
        case .sharing, .tapping, .sending, .landed, .opening: 1
        case .arriving, .credited: 2
        }
    }
}

/// Plays the film three times a launch while its page is in sight, then rests
/// on the book. Held in a class, and read only by the film and its sentence,
/// so the carousel around them is not rebuilt at each step.
@MainActor
@Observable
final class CaptureDemoPlayback {
    static let loops = 3

    private(set) var step: CaptureDemoStep = .rest
    /// Grows when the reader asks for the film again.
    private(set) var replays = 0
    @ObservationIgnored private var loopsLeft = loops
    @ObservationIgnored private let wait: @Sendable (Duration) async throws -> Void

    init(wait: @escaping @Sendable (Duration) async throws -> Void = { try await Task.sleep(for: $0) }) {
        self.wait = wait
    }

    /// Once more, from its start, whatever was left to play.
    func replay() {
        loopsLeft = 1
        replays += 1
    }

    /// Plays what is left while the page is in sight. Out of sight, back to
    /// the book, a moment later: a page half swiped keeps its picture.
    func play(isInSight: Bool) async {
        do {
            guard isInSight else {
                try await wait(.milliseconds(500))
                step = .rest
                return
            }
            while loopsLeft > 0 {
                for next in CaptureDemoStep.allCases {
                    step = next
                    try await wait(next.lasts)
                }
                loopsLeft -= 1
            }
            step = .rest
        } catch {
            // The page left or came back: the next run takes over.
        }
    }
}
