import CoreGraphics
import Testing
@testable import Boukin

/// The size the reader gives the grids of covers.
struct CoverGridSizeTests {
    @Test func aReaderWhoChoseNothingKeepsFiveCoversToARow() {
        #expect(CoverGridSize.standard.columns == 5)
        #expect(CoverGridSize.standard.pickerColumns == 3)
        #expect(CoverGridSize.standard.footScale(isWide: false) == 1)
        #expect(CoverGridSize.standard.pickerScale == 1)
    }

    @Test func eachNotchOfTheSliderDrawsBiggerCovers() {
        let columns = CoverGridSize.allCases.map(\.columns)
        #expect(columns == [7, 5, 3, 2])
        #expect(CoverGridSize.allCases.map { $0.gridItems(in: 402, isWide: false).count } == columns)
    }

    @Test func aWideScreenHoldsMoreCoversNeverFewer() {
        // A 13-inch iPad, an iPhone Duo open, an iPad mini, a page beside another.
        for width: CGFloat in [1032, 859, 744, 430] {
            let columns = CoverGridSize.allCases.map { $0.columns(in: width, spacing: 2, isWide: true) }
            #expect(columns == columns.sorted(by: >))
            #expect(zip(columns, CoverGridSize.allCases).allSatisfy { $0 >= $1.columns })
        }
        #expect(CoverGridSize.standard.columns(in: 1032, spacing: 2, isWide: true) == 7)
        #expect(CoverGridSize.standard.columns(in: 402, spacing: 2, isWide: false) == 5)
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
