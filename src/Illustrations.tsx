export function CaptureIllustration() {
  return <svg className="capture-art" viewBox="0 0 410 248" fill="none" aria-hidden="true">
    <defs>
      <pattern id="paper-lines" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(23)">
        <path d="M0 0v5" stroke="#8b633c" strokeWidth=".55" opacity=".23"/>
      </pattern>
      <pattern id="carton-grain" width="12" height="13" patternUnits="userSpaceOnUse">
        <path d="m3 4 1.6.4m4.5 4.5.8.1m-7 2.3.7.2" stroke="#886a46" strokeWidth=".6" opacity=".4"/>
      </pattern>
      <pattern id="hero-grid" width="21" height="21" patternUnits="userSpaceOnUse">
        <path d="M21 0H0v21" stroke="#7b9a83" strokeWidth=".7" opacity=".26"/>
      </pattern>
      <linearGradient id="grid-fade"><stop stopColor="white" stopOpacity="0"/><stop offset=".35" stopColor="white"/></linearGradient>
      <mask id="grid-mask"><rect width="410" height="248" fill="url(#grid-fade)"/></mask>
    </defs>
    <rect width="410" height="248" fill="url(#hero-grid)" mask="url(#grid-mask)"/>
    <g stroke="#749782" strokeWidth="1.4" strokeLinecap="round">
      <path d="M80 74h7m-3.5-3.5v7M366 134h7m-3.5-3.5v7M154 215h6m-3-3v6"/>
      <path d="m329 34 2 3.4 3.9.6-2.9 2.7.8 3.9-3.8-1.8-3.3 1.8.6-4-2.8-2.5 3.8-.7Z" fill="#aac1a7" stroke="none"/>
    </g>
    <path d="m155 171 91-31 98 25c12 4 12 9 0 13l-92 34c-5 2-12 2-17 0l-81-28q-17-7 1-13Z" fill="#799780" opacity=".16"/>
    <g stroke="#5b573e" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
      <path d="m132 92 100-36 95 36-99 40Z" fill="#ecd3a7"/>
      <path d="m132 92 96 38v83l-96-40Z" fill="#dcb985"/>
      <path d="m228 130 99-38v80l-99 41Z" fill="#c89f70"/>
      <path d="m132 92 96 38v83l-96-40Zm96 38 99-38v80l-99 41Z" fill="url(#carton-grain)" stroke="none"/>
      <path d="m178 75 96 38 15-6-95-38Z" fill="#f3e4c7"/>
      <path d="m274 113 15-6v26l-3.4-.8-2.4 3.4-3.8-1.1-2.5 3.5-2.9-1.4Z" fill="#e1d1aa"/>
      <path d="m179 75 95 38 15-6-95-38Z" fill="url(#paper-lines)" stroke="none"/>
      <path d="m145 119 43 17v25l-43-17Z" fill="#fbf1d9" stroke="#7a684d" strokeWidth="1.2"/>
      <g stroke="#595d47" strokeWidth="1.7">
        <path d="M151 127v11m3-10v11m3-10v11m4-9v11m2-10v11m4-9.5v11m4-9.5v11m2.5-10v11m4-9.5v11m3.5-9.7v11"/>
      </g>
      <path d="m144 158 10 4m-10 .5 16 6.5M303 167v-9m-3 4 3-4 3 2m4 4v-9m-3 4 3-4 3 2" strokeWidth="1.3" opacity=".8"/>
      <path d="m134 170 91 38m6 .5 93-39" stroke="#94724e" strokeWidth=".7"/>
    </g>
    <g transform="translate(266 26) rotate(10 39 30)">
      <rect x="2.5" y="4" width="76" height="63" rx="8" fill="#516f5a" opacity=".13"/>
      <rect x="0" y="0" width="76" height="63" rx="8" fill="#fffdf6" stroke="#8b9d87" strokeWidth="1.3"/>
      <rect x="7" y="7" width="62" height="45" rx="4" fill="#d8e4ce"/>
      <circle cx="52" cy="19" r="5" fill="#ebc398"/>
      <path d="m7 43 17-17 18 17 9-9 18 13v1a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4Z" fill="#7f9b7a"/>
      <path d="m27 52 20-20 22 16a4 4 0 0 1-4 4Z" fill="#456d55"/>
      <path d="M10 57h23" stroke="#c4cbbc" strokeWidth="1.5" strokeLinecap="round"/>
    </g>
    <g transform="translate(72 160) rotate(-8 45 18)">
      <rect x="1.5" y="3.5" width="99" height="36" rx="10" fill="#47654c" opacity=".12"/>
      <rect width="99" height="36" rx="10" fill="#fffdf8" stroke="#91a58e" strokeWidth="1.3"/>
      <circle cx="18" cy="18" r="10.5" fill="#dce8d8"/>
      <g stroke="#345d45" strokeWidth="1.4" strokeLinecap="round">
        <rect x="16.1" y="11.7" width="3.8" height="8" rx="1.9"/><path d="M13.7 17.4a4.3 4.3 0 0 0 8.6 0M18 22v2"/>
      </g>
      <path d="M36 16v4m4-8v12m4-14v16m4-11v6m4-8v10m4-16v22m4-17v12m4-9v6m4-11v16m4-12v8m4-6v4m4-7v10m4-7v4m4-3v2" stroke="#63836a" strokeWidth="2" strokeLinecap="round"/>
    </g>
  </svg>
}

export function EmptyIllustration() {
  return <svg width="94" height="69" viewBox="0 0 94 69" fill="none" aria-hidden="true">
    <ellipse cx="46" cy="60" rx="34" ry="3.5" fill="#e4e9dd"/>
    <g stroke="#607760" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
      <path d="M24 48V20q0-3 3-3h12l5 5h24q3 0 3 3v25Z" fill="#c4d2b8"/>
      <rect x="35" y="9" width="28" height="36" rx="2.5" transform="rotate(10 35 9)" fill="#fbfaf3"/>
      <path d="m40 18 15 2.5m-16 2 10 1.7" stroke="#9fad98"/>
      <path d="m19 34 12-3 6 3 31-4q2-.3 2 2l-2 20q-.1 3-3 3.3l-39 4q-3 .3-3.5-2Z" fill="#e5ecda"/>
      <path d="m40 43 12-1.2" stroke="#8a9e81" strokeWidth="2"/>
    </g>
    <path d="m18 19-3-3m56-2 3-3m3 9 4-1M11 46h4m-2-2v4" stroke="#a6b69d" strokeWidth="1.35" strokeLinecap="round"/>
  </svg>
}
