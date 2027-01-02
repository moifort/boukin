import Foundation

extension BookFormat {
    /// The ways a book can be taken: in print — this format, or a plain book
    /// when this one is a recording — and as a recording, save for a drawn
    /// story, which has none.
    var takenAs: [BookFormat] {
        if isDrawn { return [self] }
        return [self == .audiobook ? .book : self, .audiobook]
    }

    /// The same once Audible was asked: no recording when it sells none, and
    /// the rare drawn story it does sell taken heard too.
    func takenAs(audio: AudioAvailability?) -> [BookFormat] {
        let print = takenAs.filter { $0 != .audiobook }
        let offersAudio = isDrawn ? audio == .available : audio != .unavailable
        return offersAudio ? print + [.audiobook] : print
    }
}

extension FriendSaga {
    /// What its first volume is, which is the one a "+" takes.
    var takenFormat: BookFormat {
        volumes.first?.format ?? (isAudio ? .audiobook : .book)
    }
}
