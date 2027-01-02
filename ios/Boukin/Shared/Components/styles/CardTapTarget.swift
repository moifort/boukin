import SwiftUI

extension View {
    /// Makes a card open on a tap anywhere outside its own controls, through
    /// a real button laid under the whole card: VoiceOver finds it as a button
    /// named after the card, and the card's controls stay their own buttons,
    /// which a button wrapping the card would hide.
    func cardTapTarget(_ label: Text, action: @escaping () -> Void) -> some View {
        background {
            Button(action: action) {
                Color.clear.contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(label)
        }
    }
}
