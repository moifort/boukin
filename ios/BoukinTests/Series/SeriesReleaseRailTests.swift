import CoreGraphics
import Testing
@testable import Boukin

/// How wide the cards of a rail stand.
struct SeriesReleaseRailTests {
    @Test func aPhoneShowsOneCardAndTheEdgeOfTheNext() {
        #expect(SeriesReleaseCard.railWidth(362, count: 1) == 362)
        #expect(SeriesReleaseCard.railWidth(362, count: 4) == 312)
    }

    @Test func aWideScreenShowsSeveral() {
        #expect(SeriesReleaseCard.cardsInView(704) == 2)
        #expect(SeriesReleaseCard.cardsInView(992) == 2)
    }

    @Test func cardsThatAllFitShareTheWidth() {
        let card = SeriesReleaseCard.railWidth(992, count: 2)
        #expect(card * 2 + SeriesReleaseCard.railSpacing == 992)
        // A lone card keeps the size it has beside others.
        #expect(SeriesReleaseCard.railWidth(992, count: 1) == card)
    }

    @Test func noScreenStretchesACardAcrossThePage() {
        #expect(SeriesReleaseCard.railWidth(1190, count: 1) == SeriesReleaseCard.maxRailWidth)
        for width in stride(from: CGFloat(640), through: 1400, by: 1) {
            #expect(SeriesReleaseCard.railWidth(width, count: 2) <= SeriesReleaseCard.maxRailWidth)
        }
    }

    @Test func pastThatTheNextOnePeeksIn() {
        let card = SeriesReleaseCard.railWidth(992, count: 5)
        #expect((card + SeriesReleaseCard.railSpacing) * 2 < 992)
    }

    @Test func noWidthDrawsACardNarrowerThanTheSmallestPhone() {
        let smallest = SeriesReleaseCard.railWidth(335, count: 4)
        for width in stride(from: CGFloat(335), through: 1400, by: 1) {
            #expect(SeriesReleaseCard.railWidth(width, count: 9) >= smallest)
        }
    }
}
