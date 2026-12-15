import Testing
@testable import Shiori

/// The id of a saga's other editions, read from the id of one of them.
struct SeriesEditionTests {
    @Test func anEditionIdIsTheSagaKeyItsRecordingAndItsLanguage() {
        #expect(SeriesEdition(language: .fr, format: .book).seriesId(from: "saga--a--audio~en") == "saga--a~fr")
        #expect(SeriesEdition(language: nil, format: .audiobook).seriesId(from: "saga--a") == "saga--a--audio")
        #expect(SeriesEdition(language: .fr, format: .book).seriesId(from: "firefall--peter-watts--audio~fr") == "firefall--peter-watts~fr")
    }

    @Test func aRecordingIsTold() {
        #expect("firefall--peter-watts--audio~fr".heardSaga)
        #expect(!"firefall--peter-watts~fr".heardSaga)
    }
}
