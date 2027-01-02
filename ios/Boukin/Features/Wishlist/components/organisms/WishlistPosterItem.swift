import SwiftUI

/// What a cover of the wishlist asks for, in whichever rail it is drawn.
enum WishlistEntryAction: Equatable {
    case openWish(Wish)
    case openEdition(AwaitedEdition)
    /// "Retirer", from the long press: off the list.
    case dropWish(Wish)
    case dropEdition(AwaitedEdition)
}

extension PosterRow.Item {
    /// A cover of the wishlist with what its rail wants at its foot. One not
    /// to be had yet is greyed, and VoiceOver says so. `recommenderAvatar` is what
    /// whoever recommended it wears in the "Conseillés" rail.
    init(
        _ entry: WishlistEntry,
        in rail: WishlistRail,
        now: Date = .now,
        recommenderAvatar: AccountAvatar? = nil,
        onAction: @escaping (WishlistEntryAction) -> Void
    ) {
        let foot = entry.foot(in: rail, now: now)
        let tag = rail == .recommended ? entry.recommendedBy.map(WishlistEntry.recommenderLabel) : nil
        switch entry {
        case let .wish(wish):
            self.init(
                book: wish.cover,
                caption: foot.text,
                tag: tag,
                tagAvatar: recommenderAvatar,
                open: { onAction(.openWish(wish)) },
                dropWished: { onAction(.dropWish(wish)) }
            )
        case let .edition(edition):
            self.init(
                book: edition.cover,
                caption: foot.text,
                greyed: edition.isUnavailable,
                spokenState: edition.isUnavailable ? String(localized: "Indisponible") : nil,
                tag: tag,
                tagAvatar: recommenderAvatar,
                open: { onAction(.openEdition(edition)) },
                dropWished: { onAction(.dropEdition(edition)) }
            )
        }
    }
}

#if DEBUG
#Preview {
    PosterRow(
        items: Wishlist.preview.entries.map { PosterRow.Item($0, in: .source(.scan)) { _ in } }
    ) { _ in }
        .contentMargins(.horizontal, 20, for: .scrollContent)
}
#endif
