# Cyber Threat Intelligence — SOC Command Center Design System

## 1. Visual Identity & Theme Tokens
- **Theme Mode**: Dark SOC Command Center default (`.dark` on `<html>`), with Light Mode toggle persisted via `localStorage` (`soc-theme`).
- **Color Palette** (`app/src/index.css`):
  - **Dark Background**: Deep ink (`hsl(222 47% 5%)`), elevated slate cards (`hsl(222 40% 8%)`).
  - **Primary Accent**: Cyber Cyan (`hsl(190 95% 48%)`).
  - **Secondary Accent**: Electric Violet (`hsl(263 70% 64%)`).
  - **Severity Semantics**: Critical Crimson (`rose-500`), High (`orange-500`), Medium (`amber-500`), Low (`sky-500`), Safe/Mitigated (`emerald-500`).
- **Typography** (`app/index.html` & `app/tailwind.config.js`):
  - **UI & Headings**: `Inter`
  - **IPs, Ports, MITRE Technique IDs, Numeric Counters**: `JetBrains Mono` (`font-mono` + `tabular-nums`)

## 2. Login Experience (`app/src/pages/Login.tsx`)
- **Canvas Particle Network**: Interactive cyan/violet node-and-link canvas that pauses automatically when `document.hidden` is true (`visibilitychange`) and disables motion under `prefers-reduced-motion: reduce`.
- **Background Layers**: Animated radial mesh gradient (`.soc-mesh-bg`), subtle cyber grid overlay (`.soc-grid-overlay`), and floating geometric shapes (`.soc-float`).
- **Glassmorphic Card**: Translucent surface (`bg-card/75 backdrop-blur-xl`) with subtle cyan border highlight.
- **Authentication**: Standalone JWT session cookie authentication with username/password sign-in, plus optional quick Dev Demo buttons (`Demo Admin` / `Demo Analyst`) displayed only when `ENABLE_DEMO_LOGIN=true` and `NODE_ENV !== "production"`.

## 3. Site-Wide CSS Animations & Layout (`app/src/components/AuthLayout.tsx`)
- **Pure CSS Motion (zero animation libraries)**:
  - Page transitions (`.animate-page-enter`)
  - Staggered card reveals (`.animate-card-reveal` + `.stagger-1`..`.stagger-6`)
  - Card hover lift (`.hover-lift`)
  - Live SOC status indicator ring (`.live-pulse-ring`)
  - Animated KPI counters (`AnimatedNumber` via `requestAnimationFrame`)
  - Full `@media (prefers-reduced-motion: reduce)` support disabling all motion.
- **Shell & Resilience**: Working sidebar collapse toggle, live polling unread-alert badge, critical-alert toast notifications, vertical scrolling (`h-screen overflow-y-auto`), and React `ErrorBoundary` + query retry states.
