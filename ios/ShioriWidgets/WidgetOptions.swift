import AppIntents
import SwiftUI

struct ReadingChoice: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Lecture en cours"
    static let defaultQuery = ReadingChoices()
    let id: String
    let title: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

struct ReadingChoices: EntityQuery {
    func suggestedEntities() async throws -> [ReadingChoice] {
        (WidgetFiles.shelf()?.reading ?? []).map { ReadingChoice(id: $0.id, title: $0.title) }
    }

    func entities(for identifiers: [String]) async throws -> [ReadingChoice] {
        try await suggestedEntities().filter { identifiers.contains($0.id) }
    }
}

protocol ShelfOptions: WidgetConfigurationIntent {
    static var name: LocalizedStringKey { get }
    static var summary: LocalizedStringKey { get }
    static var kind: ShelfKind { get }
    var variation: WidgetVariation { get }
    var blur: Bool { get }
    var selected: String? { get }
}

extension ShelfOptions {
    var selected: String? { nil }
}


enum ReadingStyle: String, AppEnum {
    case first, second
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static let caseDisplayRepresentations: [ReadingStyle: DisplayRepresentation] = [
        .first: "Pleine image", .second: "Marque-page",
    ]
}

struct ReadingOptions: ShelfOptions {
    static var name: LocalizedStringKey { "En cours" }
    static var summary: LocalizedStringKey { "Retrouvez votre page et mettez à jour votre progression." }
    static let kind = ShelfKind.reading
    static let title: LocalizedStringResource = "En cours"
    @Parameter(title: "Style", default: .first) var style: ReadingStyle
    @Parameter(title: "Flou derrière le texte", default: true) var blur: Bool
    var variation: WidgetVariation { style == .first ? .a : .b }
    @Parameter(title: "Livre") var book: ReadingChoice?
    var selected: String? { book?.id }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary { \.$book }
        } otherwise: {
            When(\.$style, .equalTo, .first) {
                Summary { \.$style; \.$book; \.$blur }
            } otherwise: {
                Summary { \.$style; \.$book }
            }
        }
    }
}

enum PileStyle: String, AppEnum {
    case first, second
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static let caseDisplayRepresentations: [PileStyle: DisplayRepresentation] = [
        .first: "Éventail", .second: "Au hasard",
    ]
}

struct PileOptions: ShelfOptions {
    static var name: LocalizedStringKey { "Pile à lire" }
    static var summary: LocalizedStringKey { "Choisissez votre prochaine lecture." }
    static let kind = ShelfKind.pile
    static let title: LocalizedStringResource = "Pile à lire"
    @Parameter(title: "Style", default: .first) var style: PileStyle
    @Parameter(title: "Flou derrière le texte", default: true) var blur: Bool
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            When(\.$style, .equalTo, .first) {
                Summary { \.$style; \.$blur }
            } otherwise: {
                Summary { \.$style }
            }
        }
    }
}

enum AudioStyle: String, AppEnum {
    case first, second
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static let caseDisplayRepresentations: [AudioStyle: DisplayRepresentation] = [
        .first: "Pochette", .second: "Chapitre",
    ]
}

struct AudioOptions: ShelfOptions {
    static var name: LocalizedStringKey { "Livre audio" }
    static var summary: LocalizedStringKey { "Reprenez votre écoute et changez de position." }
    static let kind = ShelfKind.audio
    static let title: LocalizedStringResource = "Livre audio"
    @Parameter(title: "Style", default: .first) var style: AudioStyle
    @Parameter(title: "Flou derrière le texte", default: true) var blur: Bool
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            When(\.$style, .equalTo, .first) {
                Summary { \.$style; \.$blur }
            } otherwise: {
                Summary { \.$style }
            }
        }
    }
}

enum ReleaseStyle: String, AppEnum {
    case first, second
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static let caseDisplayRepresentations: [ReleaseStyle: DisplayRepresentation] = [
        .first: "Compte à rebours", .second: "Affiche",
    ]
}

struct ReleaseOptions: ShelfOptions {
    static var name: LocalizedStringKey { "Prochaines sorties" }
    static var summary: LocalizedStringKey { "Suivez les dates de sortie des livres que vous attendez." }
    static let kind = ShelfKind.releases
    static let title: LocalizedStringResource = "Prochaines sorties"
    @Parameter(title: "Style", default: .first) var style: ReleaseStyle
    @Parameter(title: "Flou derrière le texte", default: true) var blur: Bool
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            When(\.$style, .equalTo, .first) {
                Summary { \.$style; \.$blur }
            } otherwise: {
                Summary { \.$style }
            }
        }
    }
}

enum StatisticsStyle: String, AppEnum {
    case first, second
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static let caseDisplayRepresentations: [StatisticsStyle: DisplayRepresentation] = [
        .first: "Par mois", .second: "Mosaïque",
    ]
}

struct StatisticsOptions: ShelfOptions {
    static var name: LocalizedStringKey { "Bilan de lecture" }
    static var summary: LocalizedStringKey { "Retrouvez vos lectures de l’année." }
    static let kind = ShelfKind.statistics
    static let title: LocalizedStringResource = "Bilan de lecture"
    @Parameter(title: "Style", default: .first) var style: StatisticsStyle
    @Parameter(title: "Flou derrière le texte", default: true) var blur: Bool
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            When(\.$style, .equalTo, .first) {
                Summary { \.$style; \.$blur }
            } otherwise: {
                Summary { \.$style }
            }
        }
    }
}

enum OverviewStyle: String, AppEnum {
    case first, second
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static let caseDisplayRepresentations: [OverviewStyle: DisplayRepresentation] = [
        .first: "Lecture et pile à lire", .second: "Découverte du mois",
    ]
}

struct OverviewOptions: ShelfOptions {
    static var name: LocalizedStringKey { "Boukin" }
    static var summary: LocalizedStringKey { "Affichez vos lectures et votre pile ou la découverte du mois." }
    static let kind = ShelfKind.overview
    static let title: LocalizedStringResource = "Boukin"
    @Parameter(title: "Style", default: .first) var style: OverviewStyle
    @Parameter(title: "Flou derrière le texte", default: true) var blur: Bool
    var variation: WidgetVariation { style == .first ? .a : .b }
    @Parameter(title: "Livre") var book: ReadingChoice?
    var selected: String? { book?.id }

    static var parameterSummary: some ParameterSummary {
        When(\.$style, .equalTo, .first) {
            Summary { \.$style; \.$book; \.$blur }
        } otherwise: {
            Summary { \.$style }
        }
    }
}
