# Ephemeral CI build cache (Swift packages, Xcode compilation cache, Gradle).
# GitHub Actions caps caches at 10 GiB per repository and isolates pull requests
# from one another; a dedicated GCS bucket removes both limits for pennies a month.
# A least-privilege service account (shiori-ci-cache) accesses this bucket alone,
# impersonated by GitHub Actions through the existing Workload Identity pool.

resource "google_storage_bucket" "ci_cache" {
  project = google_project.this.project_id
  name    = "${google_project.this.project_id}-ci-cache"
  # Regional rather than multi-region EU: an ephemeral 14-day build cache needs
  # no cross-region redundancy, and EU multi-region bills inter-region
  # replication on every CI upload plus higher Standard storage and Class A rates.
  location                    = var.region
  force_destroy               = true
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  soft_delete_policy {
    retention_duration_seconds = 0
  }

  lifecycle_rule {
    condition {
      age = 14
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.apis]
}

resource "google_service_account" "ci_cache" {
  project      = google_project.this.project_id
  account_id   = "shiori-ci-cache"
  display_name = "Boukin GitHub Actions CI cache"
}

resource "google_storage_bucket_iam_member" "ci_cache_rw" {
  bucket = google_storage_bucket.ci_cache.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.ci_cache.email}"
}

resource "google_service_account_iam_member" "ci_cache_wif_user" {
  for_each           = toset(var.github_repos)
  service_account_id = google_service_account.ci_cache.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${each.value}"
}
