import Testing
@testable import Boukin

struct LibraryListTests {
    @Test(arguments: LibraryList.allCases)
    func aListIsToldFromThePageItOpens(list: LibraryList) {
        #expect(LibraryList(list.destination) == list)
    }

    @Test func aShelfNarrowedIsNoList() {
        #expect(LibraryList(.shelf(.all, ShelvesView(genre: .scienceFiction))) == nil)
        #expect(LibraryList(.shelf(.all, status: .reading)) == nil)
        #expect(LibraryList(.shelf(.read)) == nil)
        #expect(LibraryList(.seriesShelf(.inProgress)) == nil)
        #expect(LibraryList(.series("a")) == nil)
    }
}
