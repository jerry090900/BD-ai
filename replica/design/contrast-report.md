# BD-ai contrast report (replica-design)

Palette roles from `src/theme/palettes.ts` + `@offgrid/design`, checked with the replica-design
`contrast.py` (WCAG 2.2: AA 4.5:1 normal text, AAA 7:1). AA is the floor.

| pair | before | after |
| --- | --- | --- |
| light-text on light-bg | 19.80 (AAA) | 19.80 (AAA) |
| light-text on light-surface | 18.49 (AAA) | 18.49 (AAA) |
| light-text on light-surface-light | 16.94 (AAA) | 16.94 (AAA) |
| light-text-secondary on light-bg | 10.94 (AAA) | 10.94 (AAA) |
| light-text-secondary on light-surface | 10.22 (AAA) | 10.22 (AAA) |
| light-text-secondary on light-surface-light | 9.36 (AAA) | 9.36 (AAA) |
| light-text-muted on light-bg | 3.44 (FAIL) | 5.30 (AA) **fixed** |
| light-text-muted on light-surface | 3.21 (FAIL) | 4.95 (AA) **fixed** |
| light-text-muted on light-surface-light | 2.94 (FAIL) | 4.54 (AA) **fixed** |
| light-on-primary on light-primary | 4.30 (FAIL) | 5.09 (AA) **fixed** |
| light-on-primary on light-primary-dark | 6.63 (AA) | 6.63 (AA) |
| light-primary on light-bg | 4.30 (FAIL) | 5.09 (AA) **fixed** |
| light-primary on light-surface | 4.02 (FAIL) | 4.75 (AA) **fixed** |
| light-error on light-bg | 4.77 (AA) | 5.92 (AA) |
| light-error on light-surface | 4.46 (FAIL) | 5.53 (AA) **fixed** |
| light-success on light-surface | 5.03 (AA) | 5.03 (AA) |
| light-warning on light-surface | 3.96 (FAIL) | 5.07 (AA) **fixed** |
| light-info on light-surface | 5.08 (AA) | 5.08 (AA) |
| dark-text on dark-bg | 17.72 (AAA) | 17.72 (AAA) |
| dark-text on dark-surface | 16.01 (AAA) | 16.01 (AAA) |
| dark-text on dark-surface-light | 14.19 (AAA) | 14.19 (AAA) |
| dark-text-secondary on dark-bg | 11.18 (AAA) | 11.18 (AAA) |
| dark-text-secondary on dark-surface | 10.11 (AAA) | 10.11 (AAA) |
| dark-text-secondary on dark-surface-light | 8.95 (AAA) | 8.95 (AAA) |
| dark-text-muted on dark-bg | 6.09 (AA) | 6.09 (AA) |
| dark-text-muted on dark-surface | 5.50 (AA) | 5.50 (AA) |
| dark-text-muted on dark-surface-light | 4.88 (AA) | 4.88 (AA) |
| dark-on-primary on dark-primary | 2.80 (FAIL) | 7.06 (AAA) **fixed** |
| dark-on-primary on dark-primary-dark | 4.30 (FAIL) | 4.60 (AA) **fixed** |
| dark-primary on dark-bg | 7.06 (AAA) | 7.06 (AAA) |
| dark-primary on dark-surface | 6.38 (AA) | 6.38 (AA) |
| dark-error on dark-bg | 7.10 (AAA) | 7.10 (AAA) |
| dark-error on dark-surface | 6.41 (AA) | 6.41 (AA) |
| dark-success on dark-surface | 8.63 (AAA) | 8.63 (AAA) |
| dark-warning on dark-surface | 10.05 (AAA) | 10.05 (AAA) |
| dark-info on dark-surface | 8.15 (AAA) | 8.15 (AAA) |

Before: 10 pairs failing AA. After: 0 of 36 pairs failing AA (exit 0).

Changed tokens: light `textMuted` #8A8A8E -> #6B6B70, light `primary` #4F6BFF -> #445FEF,
light `error` #D93025 -> #C0271D, light `warning` #B26A00 -> #9A5B00, dark `onPrimary`
#FFFFFF -> #0A0A0A. The same values are pinned by `__tests__/unit/theme/contrast.test.ts`.
