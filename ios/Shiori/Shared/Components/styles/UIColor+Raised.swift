import UIKit

extension UIColor {
    /// The colour as the system draws it on a sheet: in dark its greys are a
    /// step lighter, which sets a panel laid over a page apart from that page.
    var raised: UIColor {
        UIColor { traits in
            self.resolvedColor(with: traits.modifyingTraits { $0.userInterfaceLevel = .elevated })
        }
    }
}
