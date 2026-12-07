# Cyber Threat Identification System — Design & Animation Guide

## 1. Visual Theme & Animated Background
- **Color Palette**:
  - Primary Background: Deep Obsidian (`#090D16`) with subtle radial slate glow (`#0F172A`).
  - Surface / Cards: Translucent glass (`rgba(15, 23, 42, 0.72)`) with `backdrop-filter: blur(12px)` and `1px solid rgba(56, 189, 248, 0.14)` borders.
  - Accent Colors:
    - Cyber Cyan (`#38BDF8`) for active navigation, primary actions, and live telemetry.
    - Threat Crimson (`#F43F5E`) for critical alerts and high-severity threats.
    - Amber Warning (`#F59E0B`) for medium-severity anomalies.
    - Emerald Safe (`#10B981`) for verified/mitigated states.
- **Animated Background**:
  - Subtle animated cyber-grid overlay (`background-size: 32px 32px`) with slow vertical drift (`@keyframes grid-drift`).
  - Soft ambient radial gradient orbs that pulse gently (`8s ease-in-out infinite`) behind the main dashboard without distracting from data tables or charts.

## 2. Layout & Alignment Standards
- **Viewport & Scrolling**:
  - `SidebarProvider` wraps the shell; `SidebarInset` uses `h-screen overflow-y-auto` so the main content area scrolls independently of the fixed sidebar.
  - Sticky header (`sticky top-0 z-40 h-14`) with `backdrop-blur` stays anchored while scrolling.
- **Spacing & Grid**:
  - Page container: `p-6 space-y-6 max-w-7xl mx-auto`.
  - KPI / Metric cards: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4` with consistent `items-stretch` alignment.
  - Tables & Charts: Full-width cards with `overflow-x-auto` for responsive horizontal safety on smaller viewports.

## 3. Motion & Micro-Interactions
- **Card Entrance**: Staggered fade-up (`opacity: 0 -> 1`, `translateY(8px -> 0)`, `200ms ease-out`).
- **Interactive Hover**: Subtle border-glow transition (`transition-colors duration-200`) and `1px` lift on actionable cards.
- **Live Status Indicators**: Pulsing dot (`animate-pulse`) on active threat feeds and real-time monitoring badges.
