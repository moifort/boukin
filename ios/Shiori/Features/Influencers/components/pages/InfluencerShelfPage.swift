import SwiftUI

/// Everything the Library's list of influencers can ask for.
enum InfluencerShelfAction {
    /// What the authors' and the narrators' lists ask for too.
    case shelf(PersonShelfAction<FollowedInfluencer>)
    /// A cover of the wishlist: its page, or off the list.
    case wishlist(WishlistEntryAction)
}

/// The accounts the reader scanned a post of, on the page the authors and the
/// narrators are listed on: the hearted alone, the one met last first, or A to
/// Z. An account's rail draws the books it recommended, the wishlist's between
/// those still to read and the others. Pure and previewable.
struct InfluencerShelfPage: View {
    let influencers: [FollowedInfluencer]
    let order: AuthorListOrder
    let isLoading: Bool
    let errorMessage: String?
    let onAction: (InfluencerShelfAction) -> Void

    var body: some View {
        PersonShelfPage(
            title: "Influenceurs",
            failureTitle: "Influenceurs indisponibles",
            noFavoritesTitle: "Aucun influenceur préféré",
            noFavoritesMessage: "Touchez le cœur sur la page d’un influenceur pour le retrouver ici.",
            emptySymbol: "megaphone",
            emptyTitle: "Aucun influenceur",
            emptyMessage: "Les comptes des captures d’écran scannées apparaîtront ici.",
            rowIdentifier: "influencer-row",
            people: influencers,
            order: order,
            isLoading: isLoading,
            errorMessage: errorMessage,
            // The server answers every account at once.
            hasMore: false,
            loadMoreFailed: false,
            posters: posters
        ) { onAction(.shelf($0)) }
    }

    private func posters(of influencer: FollowedInfluencer) -> [PosterRow.Item] {
        influencer.ahead.map(PosterRow.Item.shelved)
            + influencer.wishlist.entries.map { entry in
                .init(entry, in: .source(.scan)) { onAction(.wishlist($0)) }
            }
            + influencer.behind.map(PosterRow.Item.shelved)
    }
}

#if DEBUG
#Preview("Recent") {
    NavigationStack {
        InfluencerShelfPage(
            influencers: FollowedInfluencer.previews(order: .recent),
            order: .recent,
            isLoading: false,
            errorMessage: nil
        ) { _ in }
    }
}

#Preview("A to Z") {
    NavigationStack {
        InfluencerShelfPage(
            influencers: FollowedInfluencer.previews(order: .name),
            order: .name,
            isLoading: false,
            errorMessage: nil
        ) { _ in }
    }
}

#Preview("Favourites, none yet") {
    NavigationStack {
        InfluencerShelfPage(influencers: [], order: .loved, isLoading: false, errorMessage: nil) { _ in }
    }
}

#Preview("Nobody yet") {
    NavigationStack {
        InfluencerShelfPage(influencers: [], order: .recent, isLoading: false, errorMessage: nil) { _ in }
    }
}
#endif
