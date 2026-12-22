import type { StyleOption } from '#src/modules/catalog/style-option/models/style-option.model.js';

/** `audit_logs.entity_type` của Kiểu ve và Kiểu cổ; `kind` nằm trong `before`/`after` (ticket 89). */
export const STYLE_OPTION_AUDIT_ENTITY = 'style-option';

export const STYLE_OPTION_AUDIT_FIELDS = ['kind', 'name', 'imageStorageKey', 'isHidden'] as const satisfies readonly (keyof StyleOption)[];
