import SwiftUI

/// How big the covers stand in every grid of covers, chosen in the settings and
/// kept on the iPhone: the books, the pile, the wishlist, the same three at a
/// friend's, a year enlarged and the pages that pick a cover or a portrait. The
/// cards of the series and the genres keep their own size.
///
/// Read through `@Environment(\.coverGridSize)`, set once at the app's root.
enum CoverGridSize: String, CaseIterable, Sendable {
    case small, standard, large, extraLarge

    /// Where the reader's choice is kept.
    static let storageKey = "cover-grid-size"

    /// The covers to a row, edge to edge.
    var columns: Int {
        switch self {
        case .small: 7
        case .standard: 5
        case .large: 3
        case .extraLarge: 2
        }
    }

    /// The images to a row on the pages that pick one, spaced out.
    var pickerColumns: Int {
        switch self {
        case .small: 4
        case .standard: 3
        case .large, .extraLarge: 2
        }
    }

    /// How much an image of those pages grows with its column.
    var pickerScale: CGFloat {
        switch self {
        case .small: 0.7
        case .standard: 1
        case .large, .extraLarge: 1.55
        }
    }

    /// How much a cover's foot, its stars or its line, grows with the cover.
    var footScale: CGFloat {
        switch self {
        case .small: 0.75
        case .standard: 1
        case .large: 1.5
        case .extraLarge: 2
        }
    }

    var label: String {
        switch self {
        case .small: String(localized: "Petite")
        case .standard: String(localized: "Normale")
        case .large: String(localized: "Grande")
        case .extraLarge: String(localized: "Très grande")
        }
    }

    /// The columns of a grid of covers, edge to edge.
    var gridItems: [GridItem] { Array(repeating: GridItem(.flexible(), spacing: 2), count: columns) }

    /// The columns of a page that picks an image.
    var pickerItems: [GridItem] {
        Array(repeating: GridItem(.flexible(), spacing: 14, alignment: .top), count: pickerColumns)
    }

    /// Its notch on the settings' slider.
    var step: Int { Self.allCases.firstIndex(of: self) ?? 0 }

    /// The size at a notch, the nearest one past either end.
    init(step: Int) {
        self = Self.allCases[min(max(step, 0), Self.allCases.count - 1)]
    }
}

extension EnvironmentValues {
    /// The size the reader gave the grids of covers.
    @Entry var coverGridSize: CoverGridSize = .standard
}
