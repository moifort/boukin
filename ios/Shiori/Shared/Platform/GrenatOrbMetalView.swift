import MetalKit
import SwiftUI

/// A transparent Metal surface. Reduce Motion draws the first pose once
/// and stops the display link, as does leaving the active scene.
struct GrenatOrbMetalView: UIViewRepresentable {
    let isActive: Bool
    let reduceMotion: Bool

    static var isSupported: Bool { Renderer.isSupported }

    func makeCoordinator() -> Renderer { Renderer() }

    func makeUIView(context: Context) -> MTKView {
        let view = MTKView(frame: .zero, device: Renderer.device)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        view.colorPixelFormat = .bgra8Unorm
        view.framebufferOnly = true
        // The orb is a soft volumetric glow on a 14 s loop: half native scale
        // and 30 fps cut fragment shader invocations by ~87% with no visible loss.
        view.contentScaleFactor = 1.5
        view.preferredFramesPerSecond = 30
        view.isPaused = true
        view.delegate = context.coordinator
        view.isAccessibilityElement = false
        return view
    }

    func updateUIView(_ view: MTKView, context: Context) {
        context.coordinator.reduceMotion = reduceMotion
        view.isPaused = !isActive || reduceMotion
        view.enableSetNeedsDisplay = isActive && reduceMotion
        if view.enableSetNeedsDisplay { view.setNeedsDisplay() }
    }

    static func dismantleUIView(_ view: MTKView, coordinator: Renderer) {
        view.isPaused = true
        view.delegate = nil
    }

    @MainActor
    final class Renderer: NSObject, MTKViewDelegate {
        static let device = MTLCreateSystemDefaultDevice()
        /// Compiled once per launch: the device compiler takes a few tens of
        /// milliseconds, the first time the analysis sheet opens.
        private static let pipeline: (any MTLRenderPipelineState)? = {
            guard let device else { return nil }
            do {
                let library = try device.makeLibrary(source: GrenatOrbShader.source, options: nil)
                let descriptor = MTLRenderPipelineDescriptor()
                descriptor.vertexFunction = library.makeFunction(name: "grenatOrbVertex")
                descriptor.fragmentFunction = library.makeFunction(name: "grenatOrbFragment")
                descriptor.colorAttachments[0].pixelFormat = .bgra8Unorm
                return try device.makeRenderPipelineState(descriptor: descriptor)
            } catch {
                _ = reportError(error)
                return nil
            }
        }()
        private static let queue = device?.makeCommandQueue()
        static var isSupported: Bool { pipeline != nil && queue != nil }

        private let start = CACurrentMediaTime()
        private let period: TimeInterval = 14
        private let firstPhase = 0.10
        var reduceMotion = false

        func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

        func draw(in view: MTKView) {
            guard let pipeline = Self.pipeline, let queue = Self.queue,
                  let pass = view.currentRenderPassDescriptor, let drawable = view.currentDrawable,
                  let buffer = queue.makeCommandBuffer(),
                  let encoder = buffer.makeRenderCommandEncoder(descriptor: pass)
            else { return }
            var time = Float(reduceMotion ? firstPhase : phase(at: CACurrentMediaTime()))
            encoder.setRenderPipelineState(pipeline)
            encoder.setFragmentBytes(&time, length: MemoryLayout<Float>.stride, index: 0)
            encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
            encoder.endEncoding()
            buffer.present(drawable)
            buffer.commit()
        }

        /// Loop position in radians: every time term of the shader is a whole
        /// multiple of it, so wrapping at 2π leaves no seam.
        private func phase(at now: CFTimeInterval) -> Double {
            let turn = ((now - start) / period).truncatingRemainder(dividingBy: 1)
            return (firstPhase + turn * 2 * .pi).truncatingRemainder(dividingBy: 2 * .pi)
        }
    }
}
