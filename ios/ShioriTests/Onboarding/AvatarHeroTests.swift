import Testing
import UIKit
@testable import Shiori

@MainActor
struct AvatarHeroTests {
    @Test func fantasyStartsWithDungeonCrawlerCarl() {
        let portraits: [AvatarHero] = [.carl, .donut, .mongo, .katia, .mordecai]
        #expect(AvatarHero.Shelf.fantasy.heroes.starts(with: portraits))
    }

    @Test func everyPortraitIsOfferedOnceAndMatchesTheSchema() {
        let offered = AvatarHero.Shelf.allCases.flatMap(\.heroes)
        #expect(offered.count == AvatarHero.allCases.count)
        #expect(Set(offered) == Set(AvatarHero.allCases))
        for hero in offered {
            #expect(UIImage(named: hero.imageName) != nil)
            #expect(AvatarHero(graphQLName: hero.graphQLName) == hero)
            #expect(ShioriGraphQL.AvatarHero(rawValue: hero.graphQLName) != nil)
        }
    }
}
