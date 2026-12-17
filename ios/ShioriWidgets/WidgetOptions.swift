import AppIntents
import SwiftUI

protocol ShelfOptions: WidgetConfigurationIntent {
    static var name: LocalizedStringKey { get }
    static var summary: LocalizedStringKey { get }
    static var kind: ShelfKind { get }
    var variation: WidgetVariation { get }
}

struct ReadingOptions: ShelfOptions {
    static var name: LocalizedStringKey { "Lecture en cours" }
    static var summary: LocalizedStringKey { "Retrouvez le dernier livre que vous avez lu ou écouté." }
    static let kind = ShelfKind.reading
    static let title: LocalizedStringResource = "Lecture en cours"
    var variation: WidgetVariation { .a }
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
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            Summary { \.$style }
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
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            Summary { \.$style }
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
    var variation: WidgetVariation { style == .first ? .a : .b }

    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .systemMedium) {
            Summary()
        } otherwise: {
            Summary { \.$style }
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
    var variation: WidgetVariation { style == .first ? .a : .b }
}
