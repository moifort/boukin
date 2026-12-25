import { CoverCopyUseCase } from '~/domain/cover-copy/use-case'

/** The nightly pass over the images the app draws from other people's servers,
 *  called by Cloud Scheduler: copies the new ones, checks the others, and draws
 *  from its copy each one whose source is gone.
 *
 *  Gated like every `/admin/` route, and idempotent: an image copied is not
 *  copied again, and a second run the same night counts as the first. */
export default defineEventHandler(async () => CoverCopyUseCase.keepCopies())
