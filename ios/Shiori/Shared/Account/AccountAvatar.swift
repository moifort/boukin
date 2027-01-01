import CoreImage
import SwiftUI
import UIKit

/// Portraits are bundled with the app. Their identifiers also persist in
/// profiles and launch snapshots, independently of the localized captions.
enum AvatarHero: String, Codable, CaseIterable, Identifiable, Sendable {
    case ulysses, penelope, scheherazade, monkeyKing, mulan, merlin, arthur, morgan
    case quixote, elizabethBennet, janeEyre, jeanValjean, esmeralda, dantes, annaKarenina, dartagnan
    case littlePrince, fox, alice, cheshireCat, dorothy, peterPan, pippi, matilda
    case tintin, haddock, asterix, obelix, luckyLuke, gaston, spirou, smurfette
    case goku, naruto, luffy, nami, sailorMoon, nausicaa, guts, lightYagami
    case harry, hermione, gandalf, bilbo, frodo, galadriel, arya, tyrion
    case geralt, kvothe, vin, kaladin, lockeLamora, violet, carl, donut
    case dracula, creature, invisibleMan, dorianGray, phantom, raven, nemo, timeTraveller
    case holmes, lupin, poirot, marple, maigret, dupin, rouletabille, fatherBrown
    case lisbeth, adamsberg, harryHole, wallander, bosch, reacher, clarice, lecter
    case paulAtreides, chani, seldon, daneel, yeWenjie, luoJi, shrike, breq
    case katniss, ender, watney, rocky, murderbot, arthurDent, marvin, winston
    case mongo, katia, mordecai, fitz, fool, nighteyes, denna, vaelin
    case benvenuto, algernon, portia, grace, elea, nicholai, hamlet, cleopatra

    var id: String { rawValue }

    /// The portrait in the asset catalogue.
    var imageName: String { "avatar-\(rawValue)" }

    /// The server's enum case: `timeTraveller` is `TIME_TRAVELLER`.
    var graphQLName: String {
        rawValue.replacing(/([A-Z])/) { "_\($0.output.1)" }.uppercased()
    }

    init?(graphQLName: String) {
        guard let hero = Self.allCases.first(where: { $0.graphQLName == graphQLName }) else { return nil }
        self = hero
    }

    var name: LocalizedStringResource {
        switch self {
        case .ulysses: "Ulysse"
        case .penelope: "Pénélope"
        case .scheherazade: "Shéhérazade"
        case .monkeyKing: "Sun Wukong"
        case .mulan: "Mulan"
        case .merlin: "Merlin"
        case .arthur: "Arthur"
        case .morgan: "Morgane"
        case .quixote: "Don Quichotte"
        case .elizabethBennet: "Elizabeth Bennet"
        case .janeEyre: "Jane Eyre"
        case .jeanValjean: "Jean Valjean"
        case .esmeralda: "Esmeralda"
        case .dantes: "Edmond Dantès"
        case .annaKarenina: "Anna Karénine"
        case .dartagnan: "D’Artagnan"
        case .littlePrince: "Le Petit Prince"
        case .fox: "Le Renard"
        case .alice: "Alice"
        case .cheshireCat: "Le Chat du Cheshire"
        case .dorothy: "Dorothy"
        case .peterPan: "Peter Pan"
        case .pippi: "Fifi Brindacier"
        case .matilda: "Matilda"
        case .tintin: "Tintin"
        case .haddock: "Haddock"
        case .asterix: "Astérix"
        case .obelix: "Obélix"
        case .luckyLuke: "Lucky Luke"
        case .gaston: "Gaston Lagaffe"
        case .spirou: "Spirou"
        case .smurfette: "Schtroumpfette"
        case .goku: "Son Goku"
        case .naruto: "Naruto"
        case .luffy: "Luffy"
        case .nami: "Nami"
        case .sailorMoon: "Sailor Moon"
        case .nausicaa: "Nausicaä"
        case .guts: "Guts"
        case .lightYagami: "Light Yagami"
        case .harry: "Cerf de Harry"
        case .hermione: "Loutre d’Hermione"
        case .gandalf: "Gandalf"
        case .bilbo: "Bilbo"
        case .frodo: "Frodon"
        case .galadriel: "Galadriel"
        case .arya: "Arya"
        case .tyrion: "Tyrion"
        case .geralt: "Geralt"
        case .kvothe: "Kvothe"
        case .vin: "Vin"
        case .kaladin: "Kaladin"
        case .lockeLamora: "Locke Lamora"
        case .violet: "Violet"
        case .carl: "Carl"
        case .donut: "Princesse Donut"
        case .dracula: "Dracula"
        case .creature: "La Créature"
        case .invisibleMan: "L'Homme invisible"
        case .dorianGray: "Dorian Gray"
        case .phantom: "Le Fantôme"
        case .raven: "Le Corbeau"
        case .nemo: "Nemo"
        case .timeTraveller: "Le Voyageur"
        case .holmes: "Sherlock Holmes"
        case .lupin: "Arsène Lupin"
        case .poirot: "Hercule Poirot"
        case .marple: "Miss Marple"
        case .maigret: "Maigret"
        case .dupin: "Dupin"
        case .rouletabille: "Rouletabille"
        case .fatherBrown: "Père Brown"
        case .lisbeth: "Lisbeth Salander"
        case .adamsberg: "Adamsberg"
        case .harryHole: "Harry Hole"
        case .wallander: "Wallander"
        case .bosch: "Harry Bosch"
        case .reacher: "Jack Reacher"
        case .clarice: "Clarice Starling"
        case .lecter: "Hannibal Lecter"
        case .paulAtreides: "Paul Atréides"
        case .chani: "Chani"
        case .seldon: "Hari Seldon"
        case .daneel: "Daneel Olivaw"
        case .yeWenjie: "Ye Wenjie"
        case .luoJi: "Luo Ji"
        case .shrike: "Le Gritche"
        case .breq: "Breq"
        case .katniss: "Katniss"
        case .ender: "Ender"
        case .watney: "Mark Watney"
        case .rocky: "Rocky"
        case .murderbot: "AssaSynth"
        case .arthurDent: "Arthur Dent"
        case .marvin: "Marvin"
        case .winston: "Winston Smith"
        case .mongo: "Mongo"
        case .katia: "Katia Grim"
        case .mordecai: "Mordecai"
        case .fitz: "Fitz"
        case .fool: "Le Fou"
        case .nighteyes: "Œil-de-Nuit"
        case .denna: "Denna"
        case .vaelin: "Vaelin Al Sorna"
        case .benvenuto: "Benvenuto"
        case .algernon: "Algernon"
        case .portia: "Portia"
        case .grace: "Ryland Grace"
        case .elea: "Éléa"
        case .nicholai: "Nicholai Hel"
        case .hamlet: "Hamlet"
        case .cleopatra: "Cléopâtre"
        }
    }

    /// The portrait's background, read once from its top corner: every hero
    /// is drawn on one flat colour.
    @MainActor var aura: Color? {
        if let known = Self.auras[self] { return known }
        let color = UIImage(named: imageName).flatMap(Self.cornerColor)
        Self.auras[self] = color
        return color
    }

    @MainActor private static var auras: [AvatarHero: Color?] = [:]

    private static let context = CIContext(options: [.workingColorSpace: NSNull()])

    private static func cornerColor(of image: UIImage) -> Color? {
        guard let cgImage = image.cgImage else { return nil }
        let input = CIImage(cgImage: cgImage)
        let side = input.extent.width * 0.12
        let corner = CGRect(x: input.extent.minX, y: input.extent.maxY - side, width: side, height: side)
        guard let average = CIFilter(
            name: "CIAreaAverage",
            parameters: [kCIInputImageKey: input, kCIInputExtentKey: CIVector(cgRect: corner)]
        )?.outputImage else { return nil }
        var pixel = [UInt8](repeating: 0, count: 4)
        context.render(
            average,
            toBitmap: &pixel,
            rowBytes: 4,
            bounds: average.extent,
            format: .RGBA8,
            colorSpace: nil
        )
        return Color(red: Double(pixel[0]) / 255, green: Double(pixel[1]) / 255, blue: Double(pixel[2]) / 255)
    }

    enum Shelf: CaseIterable, Identifiable {
        case fantasy, scienceFiction, legends, classics, childhood, comics, manga, gothic, crime

        var id: Self { self }

        var title: LocalizedStringResource {
            switch self {
            case .fantasy: "Fantasy"
            case .scienceFiction: "Science-fiction"
            case .legends: "Mythes et légendes"
            case .classics: "Grands classiques"
            case .childhood: "Jeunesse"
            case .comics: "Bande dessinée"
            case .manga: "Manga"
            case .gothic: "Fantastique"
            case .crime: "Polar"
            }
        }

        var heroes: [AvatarHero] {
            switch self {
            case .fantasy:
                [
                    .carl, .donut, .mongo, .katia, .mordecai,
                    .kvothe, .denna, .fitz, .fool, .nighteyes, .vaelin,
                    .benvenuto, .geralt, .vin, .kaladin, .lockeLamora, .violet,
                    .gandalf, .bilbo, .frodo, .galadriel, .arya, .tyrion,
                    .harry, .hermione,
                ]
            case .scienceFiction:
                [
                    .rocky, .grace, .shrike, .seldon, .daneel, .yeWenjie,
                    .luoJi, .portia, .paulAtreides, .chani, .murderbot, .breq,
                    .katniss, .ender, .watney, .winston, .arthurDent, .marvin,
                    .elea, .algernon, .nemo, .timeTraveller,
                ]
            case .legends:
                [
                    .ulysses, .penelope, .scheherazade, .monkeyKing, .mulan, .merlin,
                    .arthur, .morgan,
                ]
            case .classics:
                [
                    .quixote, .elizabethBennet, .janeEyre, .jeanValjean, .esmeralda, .dantes,
                    .annaKarenina, .dartagnan, .hamlet, .cleopatra,
                ]
            case .childhood:
                [
                    .littlePrince, .fox, .alice, .cheshireCat, .dorothy, .peterPan,
                    .pippi, .matilda,
                ]
            case .comics:
                [
                    .tintin, .haddock, .asterix, .obelix, .luckyLuke, .gaston,
                    .spirou, .smurfette,
                ]
            case .manga:
                [
                    .goku, .naruto, .luffy, .nami, .sailorMoon, .nausicaa,
                    .guts, .lightYagami,
                ]
            case .gothic:
                [
                    .dracula, .creature, .invisibleMan, .dorianGray, .phantom, .raven,
                ]
            case .crime:
                [
                    .holmes, .lupin, .poirot, .marple, .maigret, .dupin,
                    .rouletabille, .fatherBrown, .lisbeth, .adamsberg, .harryHole, .wallander,
                    .bosch, .reacher, .clarice, .lecter, .nicholai,
                ]
            }
        }
    }
}

/// A colour the reader's initials may be drawn on, beside the default slate.
enum AvatarColor: String, Codable, CaseIterable, Identifiable, Sendable {
    case pink, green, blue, orange, purple, red

    var id: String { rawValue }

    /// The server's enum case.
    var graphQLName: String { rawValue.uppercased() }

    var name: LocalizedStringResource {
        switch self {
        case .pink: "Rose"
        case .green: "Vert"
        case .blue: "Bleu"
        case .orange: "Orange"
        case .purple: "Lilas"
        case .red: "Rouge"
        }
    }

    /// The system colour under the initials, which the disc draws with its
    /// standard gradient and which follows the phone's light or dark mode.
    var tint: Color {
        switch self {
        case .pink: .pink
        case .green: .green
        case .blue: .blue
        case .orange: .orange
        case .purple: .purple
        case .red: .red
        }
    }
}

/// What stands for the reader beside their name: their initials on slate or
/// on a colour, a hero, or a photo of their own — kept on the server, or just
/// picked and not sent yet.
enum AccountAvatar: Equatable, Sendable {
    case initials
    case tinted(AvatarColor)
    case hero(AvatarHero)
    case photo(URL)
    /// A 512-pixel square JPEG, chosen in the onboarding before the account
    /// exists to keep it.
    case pickedPhoto(Data)

    /// The colour the avatar's ring is tinted with: a hero's background, the
    /// initials' colour. None for slate and for a photo, whose glass stays
    /// plain.
    @MainActor var aura: Color? {
        switch self {
        case .initials, .photo, .pickedPhoto: nil
        case let .tinted(color): color.tint
        case let .hero(hero): hero.aura
        }
    }

    /// The 512-pixel square JPEG the server keeps, cropped to the middle of
    /// whatever the reader picked: a face is rarely at the edge of a photo.
    static func squarePhoto(from data: Data) -> Data? {
        guard let image = UIImage(data: data) else { return nil }
        let side = min(image.size.width, image.size.height)
        let target = CGSize(width: 512, height: 512)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let square = UIGraphicsImageRenderer(size: target, format: format).image { _ in
            let scale = target.width / side
            let drawn = CGSize(width: image.size.width * scale, height: image.size.height * scale)
            image.draw(in: CGRect(
                x: (target.width - drawn.width) / 2,
                y: (target.height - drawn.height) / 2,
                width: drawn.width,
                height: drawn.height
            ))
        }
        return square.jpegData(compressionQuality: 0.85)
    }
}

/// The initials of a first name, or of two names: "Thibaut" is "T",
/// "Jean-Marc" is "JM".
func initials(of name: String?) -> String {
    let words = (name ?? "")
        .split(whereSeparator: { $0 == " " || $0 == "-" })
        .prefix(2)
    return words.compactMap(\.first).map { String($0).uppercased() }.joined()
}

extension AccountAvatar {
    /// What somebody else wears, as the server names it; their initials on
    /// slate without one, or with one this build does not know.
    init(heroName: String?, colorName: String?) {
        if let hero = heroName.flatMap(AvatarHero.init(graphQLName:)) {
            self = .hero(hero)
        } else if let color = colorName.flatMap({ AvatarColor(rawValue: $0.lowercased()) }) {
            self = .tinted(color)
        } else {
            self = .initials
        }
    }
}
