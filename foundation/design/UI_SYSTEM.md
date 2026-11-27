# Noirise UI system

`@kitchenflow/ui` is the implementation source of truth. Inventory is the visual baseline for management screens.

## Tokens

- Brand: `#5865E8`; accent: `#B832E8`.
- Page background: `#F3F6F9`; surface: white; border: `#DDE4EE`.
- Text: `#17181D`; muted text: `#747887`.
- Success, warning, and danger must use the shared semantic tokens.
- Radius scale: 6, 8, and 12 pixels. Cards and modals do not invent larger decorative radii.
- Compact body text is 12-14 pixels; page headings are 20 pixels. Operational screens may enlarge high-priority values and touch targets.

## Component ownership

Shared primitives live in `foundation/packages/ui`. A domain module may own components such as a table tile, kitchen ticket, purchase order row, or ingredient detail, but those components must be composed from shared primitives.

Do not create another local Button, Modal, Field, Panel, StatusBadge, FilterPopover, DataTable frame, or page shell.

## Standard patterns

- List: `PageShell` -> optional metrics -> `Panel` -> `PanelHeader` -> toolbar -> `DataTableFrame` -> pagination.
- Page headers use one clear title. Do not add uppercase eyebrow labels above page titles.
- Form: `Modal` -> `FormGrid` -> `Field` controls -> footer with secondary cancel and primary submit.
- Detail: page/drawer header -> grouped sections -> sticky actions only when the workflow needs them.
- Empty, loading, error, and confirmation states must be explicit and use shared semantic colors.

## Exceptions

POS, KDS, and staff screens optimize for speed and device size. They can change layout density, but may not fork colors, typography, controls, modal anatomy, or status semantics.
