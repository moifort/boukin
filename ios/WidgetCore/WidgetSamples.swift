#if WIDGET_EXTENSION || DEBUG
import Foundation

extension WidgetShelf {
    /// Only for gallery previews. Installed widgets never substitute sample books.
    static func sample(at now: Date) -> WidgetShelf {
        #if WIDGET_EXTENSION
        let bundle = Bundle.main
        #else
        let bundle = Bundle.main.builtInPlugInsURL.flatMap { Bundle(url: $0.appending(path: "ShioriWidgets.appex")) }
            ?? Bundle.main
        #endif
        var calendar = Calendar(identifier: .gregorian)
        func book(_ id: String, _ title: String, _ subtitle: String = "", days: Int? = nil) -> WidgetBook {
            let data = bundle.url(forResource: id, withExtension: "jpg").flatMap { try? Data(contentsOf: $0) }
            return WidgetBook(id: id, title: title, subtitle: subtitle, cover: data,
                              date: days.flatMap { calendar.date(byAdding: .day, value: $0, to: now) })
        }
        var result = WidgetShelf()
        var dune = book("dune", "Dune", "Frank Herbert")
        dune.page = 412
        dune.pages = 664
        result.reading = [dune]
        var choice = book("dernier-meurtre", "Dernier meurtre au bout du monde", "Stuart Turton")
        choice.reason = String(localized: "Une île, un meurtre et 107 heures pour sauver les derniers humains.")
        result.pile = [choice, book("trois-corps", "Le Problème à trois corps", "Liu Cixin"),
                       book("fr-peste", "La Peste", "Albert Camus"), book("sf-solaris", "Solaris", "Stanisław Lem")]
        result.pileCount = 18
        var audio = book("hyperion-audio-03", "Endymion", "Dan Simmons")
        audio.asin = audio.id
        result.audio = WidgetAudio(book: audio, elapsed: 36180, duration: 78600,
                                   chapter: 12, chapterElapsed: 1122, chapterLength: 1678)
        result.releases = [book("frieren-14", "Frieren", String(localized: "Tome 14"), days: 3),
                           book("dcc-06", "Dungeon Crawler Carl", String(localized: "Tome 6"), days: 6),
                           book("one-piece-114", "One Piece", String(localized: "Tome 114"), days: 22)]
        result.year = calendar.component(.year, from: now)
        result.read = 57
        result.months = [3, 5, 4, 7, 2, 4, 5, 8, 4, 6, 5, 4]
        result.pages = 18240
        result.hours = 40
        result.discoveries = [choice, book("nom-du-vent", "Le Nom du vent"), book("foret-sombre", "La Forêt sombre"),
                              book("demain-et-demain", "Demain, et demain, et demain"), result.pile[3]]
        result.finished = result.pile + result.releases + result.discoveries + [dune, audio] + result.pile
        calendar.timeZone = .gmt
        result.discoveryMonth = month(now, in: calendar)
        return result
    }
}
#endif
