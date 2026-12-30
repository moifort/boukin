@preconcurrency import AVFoundation
import SwiftUI

struct CameraView: UIViewControllerRepresentable {
    /// The long side of the photo handed back. Covers read sharply at 1000
    /// (preserving small publisher logos, ISBNs and social handles); a shelf's
    /// spines use 2400.
    var maxDimension: CGFloat = 1000
    let onCapture: @MainActor (Data) -> Void
    @Binding var shouldCapture: Bool

    func makeUIViewController(context: Context) -> CameraViewController {
        let controller = CameraViewController()
        controller.onCapture = onCapture
        controller.maxDimension = maxDimension
        return controller
    }

    func updateUIViewController(_ uiViewController: CameraViewController, context: Context) {
        if shouldCapture {
            uiViewController.capturePhoto()
            DispatchQueue.main.async { shouldCapture = false }
        }
    }

    /// The camera must not outlive the view: releasing the controller is not
    /// enough to guarantee the hardware is freed, so the session is closed here.
    static func dismantleUIViewController(_ uiViewController: CameraViewController, coordinator: ()) {
        uiViewController.releaseCamera()
    }
}

@MainActor
final class CameraViewController: UIViewController {
    var onCapture: (@MainActor (Data) -> Void)?
    var maxDimension: CGFloat = 1000

    private let captureSession = AVCaptureSession()
    private let photoOutput = AVCapturePhotoOutput()
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private let delegateHandler = PhotoCaptureDelegate()
    /// Which way up the camera is held, on an iPad, whose screen turns with it.
    /// The iPhone's stays upright, and so does its image.
    private var rotation: AVCaptureDevice.RotationCoordinator?
    private var rotationWatch: NSKeyValueObservation?
    /// Opening and closing a session blocks its caller, and both must stay
    /// ordered: they run one after the other on this queue, never on the main one.
    private let sessionQueue = DispatchQueue(label: "shiori.camera.session", qos: .userInitiated)

    override func viewDidLoad() {
        super.viewDidLoad()
        delegateHandler.viewController = self
        setupCamera()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        openSession()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
    }

    private func setupCamera() {
        captureSession.sessionPreset = .photo

        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: camera),
              captureSession.canAddInput(input),
              captureSession.canAddOutput(photoOutput) else { return }

        captureSession.addInput(input)
        captureSession.addOutput(photoOutput)

        let preview = AVCaptureVideoPreviewLayer(session: captureSession)
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)
        self.previewLayer = preview
        if traitCollection.userInterfaceIdiom == .pad { followRotation(of: camera, in: preview) }

        openSession()
    }

    private func followRotation(of camera: AVCaptureDevice, in preview: AVCaptureVideoPreviewLayer) {
        let coordinator = AVCaptureDevice.RotationCoordinator(device: camera, previewLayer: preview)
        rotation = coordinator
        levelPreview()
        rotationWatch = coordinator.observe(\.videoRotationAngleForHorizonLevelPreview) { [weak self] _, _ in
            Task { @MainActor in self?.levelPreview() }
        }
    }

    private func levelPreview() {
        guard let rotation else { return }
        turn(previewLayer?.connection, to: rotation.videoRotationAngleForHorizonLevelPreview)
    }

    private func turn(_ connection: AVCaptureConnection?, to angle: CGFloat) {
        guard let connection, connection.isVideoRotationAngleSupported(angle) else { return }
        connection.videoRotationAngle = angle
    }

    func capturePhoto() {
        // Shooting through a closed session raises: a tap landing after the stream
        // was cut, or before it is up, is simply ignored.
        guard captureSession.isRunning else { return }
        let settings = AVCapturePhotoSettings()
        delegateHandler.maxDimension = maxDimension
        if let rotation {
            turn(photoOutput.connection(with: .video), to: rotation.videoRotationAngleForHorizonLevelCapture)
        }
        photoOutput.capturePhoto(with: settings, delegate: delegateHandler)
    }

    func handleCapturedPhoto(_ data: Data) {
        // The shot is in: the analysis that follows has no use for a live camera,
        // so the stream is closed right away rather than at the end of the flow.
        closeSession()
        onCapture?(data)
    }

    func openSession() {
        let session = captureSession
        sessionQueue.async {
            // Nothing to open on a device without a usable camera: `setupCamera`
            // bailed out before wiring an input, and running empty logs for nothing.
            guard !session.isRunning, !session.inputs.isEmpty else { return }
            session.startRunning()
        }
    }

    func closeSession() {
        let session = captureSession
        sessionQueue.async {
            guard session.isRunning else { return }
            session.stopRunning()
        }
    }

    /// Closes the session and lets the preview go on the session queue, not the
    /// main one. A preview layer's dealloc reconfigures its session and waits
    /// for it: freed on the main thread while the session was still starting or
    /// stopping, it froze the app for ten seconds when the scanner was dismissed.
    /// Queued after the stop, the last reference dies once the session is idle.
    func releaseCamera() {
        rotationWatch = nil
        rotation = nil
        guard let preview = previewLayer else { return closeSession() }
        preview.removeFromSuperlayer()
        previewLayer = nil
        nonisolated(unsafe) let released = preview
        let session = captureSession
        sessionQueue.async {
            if session.isRunning { session.stopRunning() }
            withExtendedLifetime(released) {}
        }
    }
}

final class PhotoCaptureDelegate: NSObject, AVCapturePhotoCaptureDelegate, @unchecked Sendable {
    @MainActor weak var viewController: CameraViewController?
    var maxDimension: CGFloat = 1000

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard let data = photo.fileDataRepresentation() else { return }
        if let image = UIImage(data: data), let jpeg = image.resized(maxDimension: maxDimension).jpegData(compressionQuality: maxDimension > 1000 ? 0.85 : 0.8) {
            Task { @MainActor in
                self.viewController?.handleCapturedPhoto(jpeg)
            }
        }
    }
}
