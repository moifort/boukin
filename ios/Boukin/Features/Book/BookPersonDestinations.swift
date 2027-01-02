import SwiftUI

extension View {
    /// Leads the hero's author and "Lu par" lines to their pages, pushed over
    /// the page, as on the page of a book held. For the screen of any book the
    /// reader does not hold.
    func bookPersonDestinations(_ person: Binding<BookPerson?>) -> some View {
        environment(\.openBookPerson) { person.wrappedValue = $0 }
            .pushesDetail(item: person) { person in
                switch person {
                case let .author(author):
                    // The reader may hold nothing of theirs: the name goes
                    // along, and the page then lists it all to add.
                    AuthorScreen(key: author.key, name: author.name, isOffered: true)
                case let .narrator(narrator):
                    NarratorScreen(key: narrator.key, name: narrator.name)
                }
            }
    }
}
