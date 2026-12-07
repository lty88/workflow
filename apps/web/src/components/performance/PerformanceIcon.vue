<script setup lang="tsx">
  defineProps<{ name: string; size?: number }>()
  const icons: Record<string, string> = {
    organization: 'M9 2h6v5H9z M2 17h6v5H2z M16 17h6v5h-6z M5 17v-5h14v5 M12 7v5',
    dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    projects: 'M3 7h7l2 2h9v12H3z M3 7V4h7l2 3 M8 13h8 M8 17h5',
    work: 'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 12h8 M8 16h5',
    activity: 'M5 3v18 M5 6h14 M5 12h10 M5 18h14',
    recycle: 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 10v7 M14 10v7',
    hall: 'M3 10h18 M5 10v10 M10 10v10 M14 10v10 M19 10v10 M3 21h18 M12 3l10 6H2z',
    team: 'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M18 8a3 3 0 0 1 0 6 M23 21v-2a4 4 0 0 0-3-4 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    collaboration: 'M8 3H3v5 M3 3l7 7 M16 21h5v-5 M21 21l-7-7 M16 3h5v5 M21 3l-7 7 M8 21H3v-5 M3 21l7-7',
    reviews: 'M20 13a8 8 0 1 1-5-9 M9 10l3 3 9-10',
    ledger: 'M4 3h16v18H4z M8 7h8 M8 12h3 M8 16h8 M15 12h1',
    insights: 'M4 3v18h17 M9 17v-6 M14 17V7 M19 17V4',
    settlement: 'M4 5h16v16H4z M7 3v4 M17 3v4 M4 10h16 M8 15l2 2 5-4',
    settings: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
    plus: 'M12 5v14 M5 12h14',
    clock: 'M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  }
</script>
<template>
  <svg
    :width="size || 20"
    :height="size || 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="icons[name] || icons.work" />
  </svg>
</template>
