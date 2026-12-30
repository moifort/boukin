import CoreGraphics
import Testing

@testable import Shiori

/// How the home's cards share an iPad's row, at the three widths its margins leave.
struct ReadingFeatureCardTests {
    @Test("Cards that all fit share the row, a lone one takes it")
    func cardsThatFitShareTheRow() {
        #expect(ReadingFeatureCard.largeWidth(in: 704, count: 1) == 704)
        #expect(ReadingFeatureCard.largeWidth(in: 992, count: 2) == 490)
    }

    @Test("Past what fits, the next card shows past the edge")
    func nextCardShows() {
        #expect(ReadingFeatureCard.largeWidth(in: 704, count: 2) == 440)
        #expect(ReadingFeatureCard.largeWidth(in: 780, count: 4) == 440)
        #expect(ReadingFeatureCard.largeWidth(in: 992, count: 3) == 440)
    }
}
