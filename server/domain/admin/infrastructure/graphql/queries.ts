import { AdminMetricsType } from '~/domain/admin/infrastructure/graphql/types'
import { builder } from '~/domain/shared/graphql/builder'
import { forbidden } from '~/domain/shared/graphql/errors'

builder.queryField('adminMetrics', (t) =>
  t.field({
    type: AdminMetricsType,
    description:
      "The app's monthly economics, for the in-app admin screen, which is gone. Refuses " +
      'every caller with `FORBIDDEN`.',
    deprecationReason: 'The admin screen is gone: nothing replaces it.',
    resolve: () => forbidden('The admin screen is gone'),
  }),
)
