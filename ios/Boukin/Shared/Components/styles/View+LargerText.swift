import SwiftUI

extension View {
    /// Sets the text two steps above the reader's own size, for a phone's
    /// component drawn larger on an iPad: its cover grown alone, the words
    /// beside it would look lost. Every style keeps its proportion to the
    /// others, and a reader who chose larger text still gets it.
    func largerText(isOn: Bool = true) -> some View {
        transformEnvironment(\.dynamicTypeSize) { size in
            guard isOn else { return }
            size = size.largerForWideScreen
        }
    }
}

extension DynamicTypeSize {
    /// Two steps up, kept out of the accessibility sizes unless the reader
    /// already chose one: those change how a page is laid out.
    var largerForWideScreen: DynamicTypeSize {
        guard !isAccessibilitySize else { return self }
        let sizes = Self.allCases.filter { !$0.isAccessibilitySize }
        guard let index = sizes.firstIndex(of: self) else { return self }
        return sizes[min(index + 2, sizes.count - 1)]
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 12) {
        Text(verbatim: "La Peur du sage").font(.title2.weight(.bold))
        Text(verbatim: "La Peur du sage").font(.title2.weight(.bold)).largerText()
    }
    .padding()
}
