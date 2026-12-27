import Foundation
import UIKit

/// One book found in a shelf photo, as printed — nothing looked up yet. The
/// title and authors are the reader's to correct on the checklist.
struct DetectedBook: Identifiable, Hashable {
    /// Its place in reading order: stable for the life of the checklist.
    let id: Int
    var title: String?
    var authors: [String]
    let publisher: String?
    let language: BookLanguage?
    let format: BookFormat?
    /// Digital for a cover shown on a screen; empty when the photo did not say.
    var media: [BookMedium] = []
    let seriesName: String?
    let volume: Int?
    /// Where it sits, as fractions of the photo that was sent.
    let box: CGRect
    /// The reader already has this story: it comes unticked.
    let owned: Bool
    /// A published cover found by its title, nothing billed; nil draws the stand-in.
    var coverURL: URL?
    /// Added without being shared with friends.
    var hidden = false

    var byline: String? {
        authors.isEmpty ? nil : authors.joined(separator: ", ")
    }

    var seriesLabel: String? {
        seriesName.map { name in volume.map { "\(name) · Tome \($0)" } ?? name }
    }

    /// What a cover on the checklist draws: the image, else the stand-in
    /// lettered from its title and author.
    var asCoverBook: Book {
        Book(
            id: "detected-\(id)",
            title: title ?? "",
            authors: authors,
            format: format ?? .book,
            language: language,
            coverURL: coverURL,
            status: .toRead
        )
    }

    /// Whether the checklist can tick it: an unreadable spine needs a title first.
    var isNamed: Bool {
        title?.isEmpty == false
    }
}

enum ShelfAPI {
    /// Tiled shelf detection answers in seconds, with headroom for dense bookcases.
    private static let requestTimeout: TimeInterval = 120
    /// Minimum long side (px) to split a shelf photo into two overlapping tiles.
    private static let tilingThreshold: CGFloat = 1200
    /// Overlap between adjacent tiles so no spine on the cut line is lost.
    private static let tileFraction: CGFloat = 0.56
    private static let tileQuality: CGFloat = 0.85

    /// Throws `APIError.domain(code: "PREMIUM_REQUIRED")` for a free account.
    static func detect(jpeg: Data) async throws -> [DetectedBook] {
        let tiles = await Task.detached(priority: .userInitiated) {
            Self.tiles(from: jpeg)
        }.value
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.DetectShelfMutation(tiles: tiles),
            requestTimeout: requestTimeout,
            // A proposal: nothing reaches the library before `addDetectedBooks`.
            changesLibrary: false
        )
        return data.detectShelf.enumerated().map { index, book in
            DetectedBook(
                id: index,
                title: book.title,
                authors: book.authors,
                publisher: book.publisher,
                language: book.language?.asDomain,
                format: book.format?.asDomain,
                media: book.media.asDomain,
                seriesName: book.seriesName,
                volume: book.volume,
                box: CGRect(x: book.box.x, y: book.box.y, width: book.box.width, height: book.box.height),
                owned: book.owned
            )
        }
    }

    /// Look up published covers for a batch of books detected on a shelf photo,
    /// in the same order as `books`. Free catalogues only; never blocks detection.
    static func covers(for books: [DetectedBook]) async throws -> [URL?] {
        let inputs = books.map { book in
            ShioriGraphQL.ShelfCoverInput(
                authors: book.authors,
                language: GraphQLHelpers.graphQLNullable(book.language.map(LibraryAPI.graphQLLanguage)),
                publisher: GraphQLHelpers.graphQLNullable(book.publisher),
                title: book.title ?? "",
                volume: GraphQLHelpers.graphQLNullable(book.volume)
            )
        }
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.ShelfCoversQuery(books: inputs)
        )
        return data.shelfCovers.map { $0.flatMap(URL.init(string:)) }
    }

    /// Saves every ticked book in one batch from what its spine printed, reusing
    /// any cover already resolved on the checklist; `AIImport` describes them next.
    /// Spends nothing; throws `APIError.domain(code: "QUOTA_EXHAUSTED")` without Premium.
    static func addBatch(_ books: [DetectedBook]) async throws -> [Book] {
        let inputs = books.map { book in
            ShioriGraphQL.DetectedBookInput(
                authors: book.authors,
                coverUrl: GraphQLHelpers.graphQLNullable(book.coverURL?.absoluteString),
                format: GraphQLHelpers.graphQLNullable(book.format.map(LibraryAPI.graphQLFormat)),
                hidden: .some(book.hidden),
                language: GraphQLHelpers.graphQLNullable(book.language.map(LibraryAPI.graphQLLanguage)),
                media: book.media.isEmpty ? .none : .some(LibraryAPI.graphQLMedia(book.media)),
                publisher: GraphQLHelpers.graphQLNullable(book.publisher),
                seriesName: GraphQLHelpers.graphQLNullable(book.seriesName),
                title: book.title ?? "",
                volume: GraphQLHelpers.graphQLNullable(book.volume)
            )
        }
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.AddDetectedBooksMutation(books: inputs)
        )
        return data.addDetectedBooks.map(\.fragments.bookDetail.asBook)
    }

    /// Splits a large shelf photo along its longer axis into two overlapping tiles
    /// so Gemini reads each half at 2x effective pixel density and emits half as
    /// many tokens per parallel call. Falls back to one full-frame tile for small photos.
    private static func tiles(from jpeg: Data) -> [ShioriGraphQL.ShelfTileInput] {
        let full = ShioriGraphQL.ShelfTileInput(
            imageBase64: jpeg.base64EncodedString(),
            region: ShioriGraphQL.ShelfTileRegionInput(height: 1, width: 1, x: 0, y: 0)
        )
        guard let image = UIImage(data: jpeg),
              max(image.size.width, image.size.height) >= tilingThreshold
        else { return [full] }

        let regions: [CGRect] = image.size.width >= image.size.height
            ? [
                CGRect(x: 0, y: 0, width: tileFraction, height: 1),
                CGRect(x: 1 - tileFraction, y: 0, width: tileFraction, height: 1),
            ]
            : [
                CGRect(x: 0, y: 0, width: 1, height: tileFraction),
                CGRect(x: 0, y: 1 - tileFraction, width: 1, height: tileFraction),
            ]

        let cropped: [ShioriGraphQL.ShelfTileInput] = regions.compactMap { region in
            guard let tileData = image.crop(to: region)?.jpegData(compressionQuality: tileQuality) else {
                return nil
            }
            return ShioriGraphQL.ShelfTileInput(
                imageBase64: tileData.base64EncodedString(),
                region: ShioriGraphQL.ShelfTileRegionInput(
                    height: region.height,
                    width: region.width,
                    x: region.minX,
                    y: region.minY
                )
            )
        }
        return cropped.count == regions.count ? cropped : [full]
    }
}

extension UIImage {
    /// The part of the photo inside a box given as fractions of it. Drawn
    /// through a renderer so the photo's orientation is applied first — the
    /// box was measured on the upright image the server saw.
    func crop(to box: CGRect) -> UIImage? {
        let rect = CGRect(
            x: box.minX * size.width,
            y: box.minY * size.height,
            width: box.width * size.width,
            height: box.height * size.height
        ).integral
        guard rect.width > 0, rect.height > 0 else { return nil }
        return UIGraphicsImageRenderer(size: rect.size, format: .pixelExact).image { _ in
            draw(at: CGPoint(x: -rect.minX, y: -rect.minY))
        }
    }
}
