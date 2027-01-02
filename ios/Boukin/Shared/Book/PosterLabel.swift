import Foundation

/// The line a poster carries inside its foot, and the marks beside it, as the
/// Library tab draws them: always in white. A book being read wears the
/// bookmark ribbon and says how far it got, "60%", where its pages or its
/// player tell, else since the day it was started. A book read
/// shows its five stars — a white heart for a favourite — or the day it was
/// finished. A one-letter unit sticks to its figure, "6j", "68%"; a longer
/// one stands apart, "3 sem.".
struct PosterLabel: Hashable, Sendable {
    var caption: String
    /// The white bookmark hanging from the top edge: the book is open.
    var marksReading = false
    /// The stars drawn in place of the line, half a star included: the
    /// caption then only names them for VoiceOver.
    var rating: Double?
    /// A white heart drawn in place of the stars: the book is a favourite.
    /// Five stars given without a heart stay five stars.
    var isFavorite = false
    /// The stars or heart are lent by the book's saga: drawn with opacity.
    var ratingIsInherited = false
    /// How dark the cover is drawn: a book given up on is dimmed further.
    var dimming: Double = 0.12
    /// Drawn in black and white, as a saga no longer followed: a book given up on.
    var isGreyed = false
    /// An outlined word in the top corner in place of "Audio": the language
    /// of a work not held.
    var cornerTag: String?
    /// A release's day, `YYYY-MM-DD` or looser: a small calendar leaf in the
    /// top corner in place of the tags, the line then free for who announces
    /// it or whom it is announced for.
    var releaseDate: String?
    /// What VoiceOver says after the line that the cover's look says
    /// without words: "Indisponible" for a greyed edition of the wishlist.
    var spokenState: String?
    /// How many lines the caption may take: two for a reason that is a whole
    /// title, "comme Projet Dernière Chance", centred; one everywhere else.
    var captionLines = 1

    /// The dimming of a book given up on, or of a saga set aside.
    static let setAsideDimming = 0.5

    /// Where the poster is shown, which decides what its line says.
    enum Context: Sendable {
        /// What moved last, under rails: "Aujourd'hui", "Ajouté hier", "Il y a 3j",
        /// "depuis 6j", the stars.
        case recent
        /// The pile: how long the book has waited, "Aujourd'hui", "10 jours".
        case pile
        /// The books read: the stars, or "Lu le 3 oct.".
        case read
        /// The favourites on the entry screen: the month they were read,
        /// "Janv. 2025".
        case lovedByYear
    }

    /// The label of `book` in `context`, as of `now`.
    static func of(_ book: Book, in context: Context, now: Date = .now, calendar: Calendar = .current) -> PosterLabel {
        let since = book.shelvedAt ?? book.statusChangedAt
        switch context {
        case .pile:
            return PosterLabel(caption: since.map { waited($0, now: now, calendar: calendar) } ?? "")
        case .lovedByYear:
            if let date = since, book.status == .read {
                return PosterLabel(caption: monthRead(date, calendar: calendar))
            }
            return PosterLabel(caption: book.authorLine)
        case .read:
            return readLabel(book, now: now, calendar: calendar)
        case .recent:
            return movedLabel(book, since: since, now: now, calendar: calendar)
        }
    }

    private static func movedLabel(
        _ book: Book, since: Date?, now: Date, calendar: Calendar
    ) -> PosterLabel {
        switch book.status {
        case .toRead:
            guard let since else { return PosterLabel(caption: String(localized: "Ajouté")) }
            return PosterLabel(caption: added(since, now: now, calendar: calendar))
        case .reading:
            if let progress = book.progressUnderWay {
                return PosterLabel(caption: "\(progress)%", marksReading: true)
            }
            // "depuis…" counts from the day the book was opened, not from its
            // last page: `shelvedAt` moves with every page turned.
            guard let opened = book.startedAt ?? since else {
                return PosterLabel(caption: String(localized: "Commencé"), marksReading: true)
            }
            return PosterLabel(caption: open(opened, now: now, calendar: calendar), marksReading: true)
        case .read:
            return readLabel(book, now: now, calendar: calendar)
        case .dropped:
            return PosterLabel(
                caption: String(localized: "Abandonné"),
                dimming: setAsideDimming,
                isGreyed: true
            )
        }
    }

    private static func readLabel(_ book: Book, now: Date, calendar: Calendar) -> PosterLabel {
        if let opinion = book.shownOpinion {
            switch opinion {
            case let .favorite(inherited):
                return PosterLabel(
                    caption: inherited
                        ? String(localized: "Coup de cœur de la série")
                        : String(localized: "Coup de cœur"),
                    rating: 5,
                    isFavorite: true,
                    ratingIsInherited: inherited
                )
            case let .stars(rating, inherited):
                return PosterLabel(
                    caption: stars(rating),
                    rating: rating,
                    ratingIsInherited: inherited
                )
            }
        }
        guard let date = book.shelvedAt else { return PosterLabel(caption: String(localized: "Lu")) }
        if calendar.isDate(date, inSameDayAs: now) { return PosterLabel(caption: String(localized: "Lu aujourd'hui")) }
        if calendar.isDateInYesterday(date, relativeTo: now) { return PosterLabel(caption: String(localized: "Lu hier")) }
        return PosterLabel(caption: String(localized: "Lu le \(date.formatted(.dateTime.day().month(.abbreviated)))"))
    }

    /// The month a book was read, abbreviated, with its year: "Janv. 2025".
    static func monthRead(_ date: Date, calendar: Calendar = .current) -> String {
        var style = Date.FormatStyle.dateTime.month(.abbreviated).year()
        style.calendar = calendar
        style.locale = calendar.locale ?? .current
        style.timeZone = calendar.timeZone
        let month = date.formatted(style)
        return month.prefix(1).uppercased() + month.dropFirst()
    }

    /// Whole stars, and a half where the rating has one: "★★★★", "★★★½".
    static func stars(_ rating: Double) -> String {
        let whole = Int(rating.rounded(.down))
        let half = rating - Double(whole) >= 0.5
        return String(repeating: "★", count: max(0, min(whole, 5))) + (half ? "½" : "")
    }

    // MARK: - Spans

    /// How long a book has waited: "Aujourd'hui", "Hier", "10 jours", "3 sem.",
    /// "2 mois", "1 an".
    static func waited(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        switch Span(from: date, to: now, calendar: calendar) {
        case .today: String(localized: "Aujourd'hui")
        case .yesterday: String(localized: "Hier")
        case let .days(days): String(localized: "\(days) jours")
        case let .weeks(weeks): String(localized: "\(weeks) sem.")
        case let .months(months): String(localized: "\(months) mois")
        case let .years(years): years == 1 ? String(localized: "1 an") : String(localized: "\(years) ans")
        }
    }

    /// When a book was added: "Aujourd'hui", "Ajouté hier", "Il y a 3j",
    /// "Il y a 2 sem.", "Il y a 4 mois", "Il y a 1 an".
    static func added(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        switch Span(from: date, to: now, calendar: calendar) {
        case .today: String(localized: "Aujourd'hui")
        case .yesterday: String(localized: "Ajouté hier")
        case let .days(days): String(localized: "Il y a \(days)j")
        case let .weeks(weeks): String(localized: "Il y a \(weeks) sem.")
        case let .months(months): String(localized: "Il y a \(months) mois")
        case let .years(years): years == 1 ? String(localized: "Il y a 1 an") : String(localized: "Il y a \(years) ans")
        }
    }

    /// How long ago something happened, said bare: "Aujourd'hui", "Hier",
    /// "Il y a 3j", "Il y a 2 sem.", "Il y a 4 mois", "Il y a 1 an".
    static func since(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        switch Span(from: date, to: now, calendar: calendar) {
        case .today: String(localized: "Aujourd'hui")
        case .yesterday: String(localized: "Hier")
        default: added(date, now: now, calendar: calendar)
        }
    }

    /// Since when a book is open: "Commencé", "depuis hier", "depuis 6j",
    /// "depuis 3 sem.", "depuis 2 mois", "depuis 1 an".
    static func open(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        switch Span(from: date, to: now, calendar: calendar) {
        case .today: String(localized: "Commencé")
        case .yesterday: String(localized: "depuis hier")
        case let .days(days): String(localized: "depuis \(days)j")
        case let .weeks(weeks): String(localized: "depuis \(weeks) sem.")
        case let .months(months): String(localized: "depuis \(months) mois")
        case let .years(years): years == 1 ? String(localized: "depuis 1 an") : String(localized: "depuis \(years) ans")
        }
    }

    /// Since when a friend has been reading a book, spelled out for a hero:
    /// "Depuis 10 min", "Depuis 3 h", "Depuis hier", "Depuis 5 jours",
    /// "Depuis 1 semaine", "Depuis 2 mois", "Depuis 1 an".
    static func readingFor(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        let elapsed = max(0, now.timeIntervalSince(date))
        if elapsed < 3600 {
            return String(localized: "Depuis \(max(1, Int(elapsed / 60))) min")
        }
        if calendar.isDate(date, inSameDayAs: now) {
            return String(localized: "Depuis \(Int(elapsed / 3600)) h")
        }
        let start = calendar.startOfDay(for: date)
        let end = calendar.startOfDay(for: now)
        let days = max(1, calendar.dateComponents([.day], from: start, to: end).day ?? 1)
        let span = calendar.dateComponents([.month, .year], from: start, to: end)
        if days == 1 { return String(localized: "Depuis hier") }
        if days < 7 { return String(localized: "Depuis \(days) jours") }
        if let years = span.year, years > 0 {
            return years == 1 ? String(localized: "Depuis 1 an") : String(localized: "Depuis \(years) ans")
        }
        if let months = span.month, months > 0 { return String(localized: "Depuis \(months) mois") }
        let weeks = days / 7
        return weeks == 1 ? String(localized: "Depuis 1 semaine") : String(localized: "Depuis \(weeks) semaines")
    }

    /// How long a book has waited on the pile, as its page says it: "ajouté
    /// aujourd'hui", "à lire depuis hier", "à lire depuis 6j", "à lire depuis
    /// 3 sem.", "à lire depuis 2 mois", "à lire depuis 2 ans".
    static func toReadSince(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        switch Span(from: date, to: now, calendar: calendar) {
        case .today: String(localized: "ajouté aujourd'hui")
        case .yesterday: String(localized: "à lire depuis hier")
        case let .days(days): String(localized: "à lire depuis \(days)j")
        case let .weeks(weeks): String(localized: "à lire depuis \(weeks) sem.")
        case let .months(months): String(localized: "à lire depuis \(months) mois")
        case let .years(years): years == 1 ? String(localized: "à lire depuis 1 an") : String(localized: "à lire depuis \(years) ans")
        }
    }

    /// When a book was finished, as its page says it: "lu le 3 oct.", and
    /// past a year only the year, "lu en 2025".
    static func readOn(_ date: Date, now: Date, calendar: Calendar = .current) -> String {
        if case .years = Span(from: date, to: now, calendar: calendar) {
            return String(localized: "lu en \(String(calendar.component(.year, from: date)))")
        }
        return String(localized: "lu le \(date.formatted(.dateTime.day().month(.abbreviated)))")
    }

    /// A span between two days as a cover says it: in days under two weeks, in
    /// weeks under a month, in months under a year.
    enum Span: Equatable {
        case today, yesterday
        case days(Int), weeks(Int), months(Int), years(Int)

        init(from date: Date, to now: Date, calendar: Calendar = .current) {
            let start = calendar.startOfDay(for: date)
            let end = calendar.startOfDay(for: now)
            let days = max(0, calendar.dateComponents([.day], from: start, to: end).day ?? 0)
            let span = calendar.dateComponents([.month, .year], from: start, to: end)
            if days == 0 { self = .today }
            else if days == 1 { self = .yesterday }
            else if days < 14 { self = .days(days) }
            else if (span.month ?? 0) < 1, (span.year ?? 0) < 1 { self = .weeks(days / 7) }
            else if let years = span.year, years > 0 { self = .years(years) }
            else { self = .months(max(1, span.month ?? 1)) }
        }
    }
}

private extension Calendar {
    func isDateInYesterday(_ date: Date, relativeTo now: Date) -> Bool {
        guard let yesterday = self.date(byAdding: .day, value: -1, to: now) else { return false }
        return isDate(date, inSameDayAs: yesterday)
    }
}
