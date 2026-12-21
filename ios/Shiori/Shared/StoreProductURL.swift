import Foundation

extension URL {
    /// The link itself when it leads to the book: an Audible recording's page
    /// (`/pd/<asin>`), an Amazon product page (`/dp/<asin>`), or an Amazon
    /// search for an ISBN, which lands on that one edition. Nil for a search on
    /// a title and an author, which may list anything: a store is offered only
    /// with a book behind it.
    var storeProductPage: URL? {
        guard let host = host()?.lowercased() else { return nil }
        let path = self.path()
        if host.contains("audible.") { return path.contains("/pd/") ? self : nil }
        guard host.contains("amazon.") else { return nil }
        if path.contains("/dp/") { return self }
        let keywords = URLComponents(url: self, resolvingAgainstBaseURL: false)?
            .queryItems?.first { $0.name == "k" }?.value ?? ""
        let isISBN = keywords.count == 13 && keywords.allSatisfy(\.isNumber)
        return path == "/s" && isISBN ? self : nil
    }
}
