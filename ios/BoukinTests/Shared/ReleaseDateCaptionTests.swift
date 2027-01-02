import Foundation
import Testing
@testable import Boukin

/// One caption under every cover: the month alone for the coming one of its
/// name, with its year when it is a later one or a past year's.
struct ReleaseDateCaptionTests {
    private let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Paris")!
        calendar.locale = Locale(identifier: "fr_FR")
        return calendar
    }()
    private var today: Date { calendar.date(from: DateComponents(year: 2026, month: 12, day: 11))! }

    private func caption(_ date: String) -> String {
        ReleaseDateText.short(date, today: today, calendar: calendar)
    }

    private func day(_ year: Int, _ month: Int, _ day: Int = 1) -> Date {
        calendar.date(from: DateComponents(year: year, month: month, day: day))!
    }

    @Test func theLeafHoldsADayOfThePastYearOnly() {
        // Noon: the same day in every time zone the suite may run in.
        let today = calendar.date(from: DateComponents(year: 2026, month: 12, day: 11, hour: 12))!
        #expect(ReleaseDateText.isRecentDay("2026-12-11", today: today))
        #expect(!ReleaseDateText.isRecentDay("2026-12-12", today: today))
        #expect(ReleaseDateText.isRecentDay("2025-12-12", today: today))
        #expect(!ReleaseDateText.isRecentDay("2025-12-11", today: today))
        #expect(!ReleaseDateText.isRecentDay("2026-12", today: today))
    }

    /// Never a day on which the leaf falls between the two rules.
    @Test func aDayIsToComeOrRecentAtEveryHour() {
        for hour in 0..<24 {
            let now = calendar.date(from: DateComponents(year: 2026, month: 12, day: 11, hour: hour))!
            for date in ["2026-12-10", "2026-12-11", "2026-12-12"] {
                #expect(ReleaseDateText.isUpcoming(date, today: now) != ReleaseDateText.isRecentDay(date, today: now))
            }
        }
    }

    @Test func theComingMonthOfItsNameStandsAlone() {
        #expect(caption("2027-01") == day(2027, 1).formatted(.dateTime.month(.wide)))
        #expect(caption("2027-11") == day(2027, 11).formatted(.dateTime.month(.wide)))
        #expect(caption("2026-12") == day(2026, 12).formatted(.dateTime.month(.wide)))
    }

    @Test func aLaterOneOrAPastYearsCarriesItsYear() {
        #expect(caption("2027-12") == day(2027, 12).formatted(.dateTime.month(.abbreviated).year()))
        #expect(caption("2028-01") == day(2028, 1).formatted(.dateTime.month(.abbreviated).year()))
        #expect(caption("2025-10") == day(2025, 10).formatted(.dateTime.month(.abbreviated).year()))
    }

    @Test func aDayFollowsTheSameRule() {
        #expect(caption("2027-01-14") == day(2027, 1, 14).formatted(.dateTime.day().month(.abbreviated)))
        #expect(caption("2026-03-02") == day(2026, 3, 2).formatted(.dateTime.day().month(.abbreviated)))
        #expect(caption("2028-01-14") == day(2028, 1, 14).formatted(.dateTime.day().month(.abbreviated).year()))
    }

    @Test func aYearAloneStaysAYear() {
        #expect(caption("2027") == "2027")
    }
}
