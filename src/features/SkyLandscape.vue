<template>
  <div class="calmSky" aria-hidden="true">
    <svg class="ribbon" viewBox="0 0 1024 684" preserveAspectRatio="none">
      <defs>
        <linearGradient id="swRidge" x2="0" y2="1"><stop stop-color="currentColor" /><stop offset=".82" stop-color="currentColor" stop-opacity="0" /></linearGradient>
        <linearGradient id="swCloud" x2="0" y2="1"><stop stop-color="var(--paper)" stop-opacity=".31" /><stop offset=".82" stop-color="var(--paper)" stop-opacity="0" /></linearGradient>
      </defs>
      <g fill="url(#swCloud)">
        <path d="M-70 160Q80 29 302 64T733 15Q893 -51 1111 53V364H-70Z" />
        <path opacity=".69" d="M-80 100Q49 2 309 41T749 7Q873 -23 1034 2V261H-80Z" />
      </g>
    </svg>
    <svg viewBox="0 0 1024 684" preserveAspectRatio="none">
      <g class="hills" fill="url(#swRidge)">
        <path d="M-10 338Q18 345 77 373T221 377T443 410T688 389L869 313Q916 338 976 311L1040 279V645H-10Z" />
        <path d="M-8 389Q58 374 124 406L245 460Q388 514 551 456L698 425Q719 410 744 420L925 393L1036 321V657H-8Z" />
        <path d="M-10 445L110 461Q230 537 353 539L727 527Q873 462 945 463L1033 412V696H-10Z" />
      </g>
    </svg>
  </div>
</template>
