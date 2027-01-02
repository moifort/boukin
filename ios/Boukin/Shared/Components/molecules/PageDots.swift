import SwiftUI

/// Where the reader stands among a carousel's pages: a dot each, the current
/// one drawn long.
struct PageDots: View {
    let count: Int
    let index: Int

    var body: some View {
        HStack(spacing: 7) {
            ForEach(0..<count, id: \.self) { page in
                Capsule()
                    .fill(Color.primary.opacity(page == index ? 0.95 : 0.4))
                    .frame(width: page == index ? 22 : 7, height: 7)
            }
        }
        .animation(.snappy, value: index)
        .accessibilityElement()
        .accessibilityLabel(Text("Page \(index + 1) sur \(count)"))
    }
}

#Preview {
    VStack(spacing: 20) {
        PageDots(count: 3, index: 0)
        PageDots(count: 3, index: 2)
    }
}
