import Foundation

/// The influencer a recommendation opens: the name it gives them, which the
/// page is asked by and titled with while it loads.
struct InfluencerDestination: Hashable, Identifiable {
    let name: String
    var id: String { name }
}
