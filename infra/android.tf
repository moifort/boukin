# The Android app: registered with Firebase so it signs in, reports analytics and receives the
# release alerts through FCM. Its config file is written next to the Gradle module, as the iOS
# plist is written next to the Xcode project; it stays out of git and CI writes it from a secret.
resource "google_firebase_android_app" "android" {
  provider      = google-beta
  project       = google_project.this.project_id
  display_name  = "Boukin Android"
  package_name  = var.android_package_name
  sha1_hashes   = var.android_cert_sha1
  sha256_hashes = var.android_cert_sha256

  depends_on = [google_firebase_project.this]
}

data "google_firebase_android_app_config" "android" {
  provider = google-beta
  project  = google_project.this.project_id
  app_id   = google_firebase_android_app.android.app_id
}

resource "local_file" "google_services_json" {
  filename        = "${path.root}/../android/app/google-services.json"
  content_base64  = data.google_firebase_android_app_config.android.config_file_contents
  file_permission = "0644"
}

# The end-to-end build (build type e2e, application id <package>.e2e): its own Firebase app, so it
# signs in beside the real install on the test Pixel. Signed with the debug key only.
resource "google_firebase_android_app" "android_e2e" {
  provider     = google-beta
  project      = google_project.this.project_id
  display_name = "Boukin Android E2E"
  package_name = "${var.android_package_name}.e2e"
  sha1_hashes  = var.android_cert_sha1

  depends_on = [google_firebase_project.this]
}

data "google_firebase_android_app_config" "android_e2e" {
  provider = google-beta
  project  = google_project.this.project_id
  app_id   = google_firebase_android_app.android_e2e.app_id
}

resource "local_file" "google_services_json_e2e" {
  filename        = "${path.root}/../android/app/src/e2e/google-services.json"
  content_base64  = data.google_firebase_android_app_config.android_e2e.config_file_contents
  file_permission = "0644"
}

# Sign in with Google: the Android app's only way in. The web OAuth client is the one Credential
# Manager asks an ID token for; Identity Platform checks the token against it.
locals {
  google_sign_in_configured = var.google_oauth_client_id != "" && var.google_oauth_client_secret != ""
}

resource "google_identity_platform_default_supported_idp_config" "google" {
  count = local.google_sign_in_configured ? 1 : 0

  provider      = google-beta
  project       = google_project.this.project_id
  enabled       = true
  idp_id        = "google.com"
  client_id     = var.google_oauth_client_id
  client_secret = var.google_oauth_client_secret

  depends_on = [google_identity_platform_config.this]
}

# What uploads the App Bundle to Google Play: Release Android impersonates it through the Workload
# Identity pool, so no key exists. It holds no role here; its rights are the ones Play Console gives
# it on this app: releasing, production included, and writing the store listing.
resource "google_service_account" "play_publisher" {
  project      = google_project.this.project_id
  account_id   = "shiori-play-publisher"
  display_name = "Boukin Google Play uploads"
}

# Only a job of the repository's `google-play` environment, which GitHub opens to `main` and the
# release tags alone: the other workflows, pull requests included, cannot take this account. The
# subject carries the owner's and the repository's ids, as GitHub issues it for this repository
# (`gh api repos/<owner>/<repo>/actions/oidc/customization/sub`).
resource "google_service_account_iam_member" "play_publisher_wif_user" {
  service_account_id = google_service_account.play_publisher.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principal://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/subject/repo:moifort@4958079/boukin@1369683805:environment:google-play"
}
