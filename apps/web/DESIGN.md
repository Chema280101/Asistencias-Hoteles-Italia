# Presenxa Design System (`apps/web`)

## Mode & Surface Strategy
- **Primary Mode:** `Operate` (Command Center, Asistencias, Usuarios, Horarios, Kiosk)
- **Brand Identity:** Verde Hotel Italia (`#00A650` / `primary-500`), Rojo alerta (`#ED1B24` / `danger-500`), neutros puros (`surface-50` `#FEFEFE` a `surface-950` `#121212`).

## Color Tokens (`@theme` in `src/app/globals.css`)
- **Primary:** `primary-50..950` (`#00A650` at `500`)
- **Danger:** `danger-50..950` (`#ED1B24` at `500`)
- **Success / Warning / Info:** `success-*`, `warning-*`, `info-*`
- **Neutrals:** `surface-50`..`surface-950` (never mix `slate-*` or `gray-*` in app UI)

## Typography
- **Heading (`--font-heading`):** `Outfit` (`--font-outfit` via `next/font/google`)
- **Body (`--font-sans`):** `Work Sans` (`--font-work-sans` via `next/font/google`)
- **Mono (`--font-mono`):** `JetBrains Mono` (`tabular-nums` via `.font-tabular`)
- **Minimum readable size:** `11px`–`12px` (`text-[11px]` / `text-xs`) for metadata & table headers; `14px` (`text-sm`) for body/inputs.

## Components & Ergonomics
- **Buttons (`src/components/ui/Button.tsx`):** `primary`, `secondary`, `outline`, `ghost`, `danger`; `max-md:min-h-11` (44px touch target on mobile).
- **Forms (`src/components/ui/FormField.tsx`):** `label[htmlFor]`, `aria-invalid`, `aria-describedby`, `>= 4.5:1` contrast on helper text (`surface-500` / `surface-600` in light mode).
- **Modals (`src/components/ui/ModalShell.tsx`):** Focus trap, Escape close, focus restoration, `dialog` & `sheet` variants.
- **Tables (`src/components/ui/DataTable.tsx`):** Desktop table + `mobileContent` card layout below `md`.
