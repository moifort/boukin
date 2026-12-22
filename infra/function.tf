resource "google_service_account" "function" {
  project      = google_project.this.project_id
  account_id   = "shiori-runtime"
  display_name = "Shiori runtime"
}

resource "google_project_iam_member" "function_firestore" {
  project = google_project.this.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.function.email}"
}

# Deleting an account ends with deleting its Firebase Auth user, which needs
# Firebase Authentication admin rights: without them the wipe stops at its last
# step with "insufficient permission", every trace of data already gone.
resource "google_project_iam_member" "function_firebase_auth" {
  project = google_project.this.project_id
  role    = "roles/firebaseauth.admin"
  member  = "serviceAccount:${google_service_account.function.email}"
}

# Android notifications go through Firebase Cloud Messaging, signed with the
# runtime's own credentials. Without this role every send was refused with a
# 403 on cloudmessaging.messages.create. The admin role is the narrowest
# predefined one holding that permission: the viewer role cannot send.
resource "google_project_iam_member" "function_fcm" {
  project = google_project.this.project_id
  role    = "roles/firebasecloudmessaging.admin"
  member  = "serviceAccount:${google_service_account.function.email}"
}

# The admin metrics read actual GCP spend from the billing export in BigQuery:
# the service runs the query job here. The export itself belongs to the billing
# account and lives in vinarium-prod (dataset billing_export), where reading it
# was granted by hand — this deploy account cannot grant on another project.
# The project-scoped viewer below covers an export moved here later.
resource "google_project_iam_member" "function_bigquery_job_user" {
  project = google_project.this.project_id
  role    = "roles/bigquery.jobUser"
  member  = "serviceAccount:${google_service_account.function.email}"
}

resource "google_project_iam_member" "function_bigquery_data_viewer" {
  project = google_project.this.project_id
  role    = "roles/bigquery.dataViewer"
  member  = "serviceAccount:${google_service_account.function.email}"
}

resource "google_secret_manager_secret_iam_member" "function" {
  for_each  = google_secret_manager_secret.this
  project   = google_project.this.project_id
  secret_id = each.value.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.function.email}"
}

# Declarative migration from Cloud Functions Gen 2 to Cloud Run v2 with zero
# downtime and the same URL: the deploy workflow detaches the Gen 2 wrapper first,
# this removed block drops it from state without destroying the service, and the
# import block below adopts the live Cloud Run service directly.
removed {
  from = google_cloudfunctions2_function.server
  lifecycle {
    destroy = false
  }
}

import {
  to = google_cloud_run_v2_service.server
  id = "projects/${var.project_id}/locations/${var.region}/services/shiori-server"
}

locals {
  server_env = {
    NITRO_FIREBASE_PROJECT_ID = google_project.this.project_id
    # Public, not credentials: the app's App Store id is printed on its store
    # page, and a Firebase uid names an account without opening it. Plain
    # environment variables, so Secret Manager holds only real secrets.
    NITRO_PREMIUM_USER_IDS    = var.premium_user_ids
    NITRO_PREMIUM_USER_EMAILS = var.premium_user_emails
    NITRO_TEST_USER_EMAILS    = var.test_user_emails
    # Admin metrics identifiers — the only real secret of the set, the .p8
    # key, rides the secret env vars below.
    NITRO_ASC_ISSUER_ID     = var.asc_issuer_id
    NITRO_ASC_KEY_ID        = var.asc_key_id
    NITRO_ASC_VENDOR_NUMBER = var.asc_vendor_number
    NITRO_GCP_BILLING_TABLE = var.gcp_billing_table
    NITRO_GA4_PROPERTY_ID   = var.ga4_property_id
    # Push notifications: the key id and its team are identifiers; the .p8
    # rides the secret env vars below.
    NITRO_APNS_KEY_ID  = var.apns_key_id
    NITRO_APNS_TEAM_ID = var.apns_key_id != "" ? var.apple_team_id : ""
    # The private bucket holding the cover and avatar photos (see storage.tf).
    NITRO_ATTACHMENTS_BUCKET = google_storage_bucket.attachments.name
    # The App Links file lists the certificates the Android app is signed with.
    NITRO_ANDROID_CERT_SHA256 = join(",", var.android_cert_sha256)
    # The queue the Goodreads cover passes chain through (tasks.tf), named
    # rather than referenced: the queue routes to this service's URI, so a
    # reference would loop. The service's own deterministic Cloud Run URL is
    # what a task falls back to; the queue's routing overrides it.
    NITRO_COVER_TASKS_QUEUE     = local.cover_tasks_queue
    NITRO_DISCOVERY_TASKS_QUEUE = local.discovery_tasks_queue
    NITRO_SELF_URL              = local.self_url
    # The accounts whose Google ID tokens open /admin/* (admin-callers.tf).
    # Public: an account's email opens nothing without Google's signature.
    NITRO_ADMIN_CALLERS = join(",", local.admin_callers)
  }
}

resource "google_cloud_run_v2_service" "server" {
  project             = google_project.this.project_id
  name                = "shiori-server"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false

  template {
    service_account = google_service_account.function.email
    # Sixteen concurrent requests per instance is bounded by memory: an idle
    # instance holds ~170 MB and a cover scan ~40 MB while decoding its photo.
    # Raise concurrency only together with memory.
    max_instance_request_concurrency = 16
    # A cold scan with grounded Gemini calls can approach 60 s; keep ample
    # headroom aligned with the app's timeout (ScanAPI.swift).
    timeout = "180s"

    scaling {
      min_instance_count = 0
      max_instance_count = 100
    }

    containers {
      image = var.server_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      dynamic "env" {
        for_each = local.server_env
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = google_secret_manager_secret.this
        content {
          name = "NITRO_${replace(upper(env.key), "-", "_")}"
          value_source {
            secret_key_ref {
              secret  = env.value.secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }

  lifecycle {
    # Metadata attached by gcloud or the prior Gen 2 wrapper is left alone so
    # fast image-only deploys and Terraform applies never fight over labels.
    ignore_changes = [
      client,
      client_version,
      labels,
      annotations,
      template[0].labels,
      template[0].annotations,
    ]
  }

  depends_on = [
    google_project_service.apis,
    google_project_iam_member.function_firestore,
    google_project_iam_member.function_fcm,
    google_storage_bucket_iam_member.function_attachments,
    google_service_account_iam_member.function_token_creator,
    google_secret_manager_secret_iam_member.function,
  ]
}

# Auth is enforced inside the service itself (server/middleware/auth.ts
# verifies the Firebase ID token), so the Cloud Run service is publicly invokable.
resource "google_cloud_run_service_iam_member" "invoker" {
  project  = google_project.this.project_id
  location = var.region
  service  = google_cloud_run_v2_service.server.name
  role     = "roles/run.invoker"
  member   = "allUsers"

  depends_on = [google_org_policy_policy.allow_public_iam]
}

# Every deploy pushes a container image into this repository. Keep the two
# latest versions so rollbacks stay possible without growing storage costs.
import {
  to = google_artifact_registry_repository.functions
  id = "projects/${var.project_id}/locations/${var.region}/repositories/gcf-artifacts"
}

resource "google_artifact_registry_repository" "functions" {
  project       = google_project.this.project_id
  location      = var.region
  repository_id = "gcf-artifacts"
  format        = "DOCKER"
  description   = "Container images for the Shiori Cloud Run server."

  cleanup_policy_dry_run = false

  cleanup_policies {
    id     = "delete-every-version"
    action = "DELETE"
    condition {
      tag_state = "ANY"
    }
  }

  cleanup_policies {
    id     = "keep-the-two-latest"
    action = "KEEP"
    most_recent_versions {
      keep_count = 2
    }
  }

  lifecycle {
    ignore_changes = [labels]
  }
}
