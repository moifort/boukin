import Testing
@testable import Shiori

/// The size the reader gives the grids of covers.
struct CoverGridSizeTests {
    @Test func aReaderWhoChoseNothingKeepsFiveCoversToARow() {
        #expect(CoverGridSize.standard.columns == 5)
        #expect(CoverGridSize.standard.pickerColumns == 3)
        #expect(CoverGridSize.standard.footScale == 1)
        #expect(CoverGridSize.standard.pickerScale == 1)
    }

    @Test func eachNotchOfTheSliderDrawsBiggerCovers() {
        let columns = CoverGridSize.allCases.map(\.columns)
        #expect(columns == [7, 5, 3, 2])
        #expect(CoverGridSize.allCases.map(\.gridItems.count) == columns)
    }

    @Test func aNotchGivesItsSizeBack() {
        for size in CoverGridSize.allCases { #expect(CoverGridSize(step: size.step) == size) }
        #expect(CoverGridSize(step: -1) == .small)
        #expect(CoverGridSize(step: 9) == .extraLarge)
    }

    /// Kept on the iPhone under these names: renaming one loses the choice.
    @Test func theNamesKeptOnTheIPhoneNeverChange() {
        #expect(CoverGridSize.allCases.map(\.rawValue) == ["small", "standard", "large", "extraLarge"])
        #expect(CoverGridSize.storageKey == "cover-grid-size")
    }
}
