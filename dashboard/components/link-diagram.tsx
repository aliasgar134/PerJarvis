// The illuminated path represents the last successful end-to-end check, not device activity.
export function LinkDiagram({ connected }: { connected: boolean }) {
  return (
    <svg className="link-diagram" viewBox="0 0 600 240" fill="none" aria-hidden="true">
      <defs>
        <pattern id="lattice" x="0" y="0" width="80" height="44" patternUnits="userSpaceOnUse">
          <path d="M0 0 80 44M0 44 80 0" stroke="#c8c1ff" strokeOpacity=".12" strokeWidth=".7" />
          <circle cx="40" cy="22" r="1.3" fill="#c1b3ff" fillOpacity=".26" />
        </pattern>
        <linearGradient id="sides">
          <stop stopColor="#484362"/><stop offset=".08" stopColor="#26263c"/>
          <stop offset=".48" stopColor="#1b1a32"/><stop offset=".5" stopColor="#373451"/>
          <stop offset=".55" stopColor="#25243c"/><stop offset=".94" stopColor="#18192d"/>
          <stop offset="1" stopColor="#39374e"/>
        </linearGradient>
        <linearGradient id="face" x2=".6" y2="1">
          <stop stopColor="#4e4b65"/><stop offset=".36" stopColor="#2c2b41"/><stop offset="1" stopColor="#181829"/>
        </linearGradient>
        <linearGradient id="rim" x2=".8" y2="1">
          <stop stopColor="#e3e2ff"/><stop offset=".5" stopColor="#65637d"/><stop offset="1" stopColor="#a39ec2"/>
        </linearGradient>
        <linearGradient id="beam">
          <stop stopColor="#8f75ff"/><stop offset=".48" stopColor="#deccff"/><stop offset="1" stopColor="#73f9d2"/>
        </linearGradient>
        <linearGradient id="bolt" x1=".2" x2=".7" y2="1">
          <stop stopColor="#197453"/><stop offset=".75" stopColor="#42da99"/><stop offset="1" stopColor="#a8ffd7"/>
        </linearGradient>
        <filter id="glow" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="5"/></filter>
        <filter id="pool" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="19"/></filter>
        <path id="diamond" d="M-79 -6 -12 -43 Q0 -49 12 -43 L79 -6 Q90 0 79 6 L12 43 Q0 49 -12 43 L-79 6 Q-90 0 -79 -6Z"/>
        <path id="side" d="M-84.5 0V12 Q-84.5 16 -79 19L-12 56 Q0 62 12 56 L79 19Q84.5 16 84.5 12V0Z"/>
        <g id="node">
          <use href="#diamond" y="35" fill="currentColor" opacity=".38" filter="url(#pool)"/>
          <use href="#diamond" y="28" stroke="currentColor" opacity=".4"/>
          <use href="#diamond" y="21" fill="#191830" stroke="currentColor" strokeOpacity=".45"/>
          <use href="#diamond" y="17" stroke="currentColor" strokeWidth="4" filter="url(#glow)"/>
          <use href="#diamond" y="16" stroke="currentColor" strokeWidth="2"/>
          <use href="#side" fill="url(#sides)" stroke="#aba1ff" strokeOpacity=".28"/>
          <use href="#diamond" stroke="url(#rim)" strokeWidth="1.4" fill="url(#face)"/>
          <use href="#diamond" transform="scale(.94)" stroke="white" strokeOpacity=".08"/>
        </g>
        <g id="traces" strokeWidth="1.1" strokeLinecap="round">
          <path d="M-28 -5 -84 -36 Q-91 -40 -100 -40H-218 M27 -5 112 -52 Q126 -60 112 -68L62 -96M-15 18 -130 81H-226 M60 25 145 72Q156 78 145 84L88 116 M-62 12 -118 43H-200" />
          <circle cx="-147" cy="-40" r="2.3"/><circle cx="90" cy="-40" r="2.3"/>
          <circle cx="126" cy="62" r="2"/><circle cx="-82" cy="55" r="2.2"/>
        </g>
        <path id="wire" d="M177 124 244 87Q253 82 263 82H337Q347 82 356 87L423 124 M177 108H423 M177 92 244 129Q253 134 263 134H337Q347 134 356 129L423 92"/>
      </defs>
      <path fill="url(#lattice)" d="M-100 -10H680V250H-100z"/>
      <use href="#traces" transform="translate(149 106)" stroke="#9985ff" opacity=".54"/>
      <use href="#traces" transform="translate(451 106) scale(-1 1)" stroke="#7abdda" opacity=".43"/>
      <use href="#wire" stroke="url(#beam)" opacity={connected ? '.8' : '.36'} strokeWidth="1.4"/>
      {connected && <g>
        <use href="#wire" stroke="url(#beam)" strokeWidth="5" filter="url(#glow)"/>
        <use href="#wire" className="data-pulse" stroke="white" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 102"/>
      </g>}
      <g transform="translate(149 96)">
        <use href="#node" color="#9a78ff"/>
        <path d="M0 -22 34 13H-34Z" fill="white"/>
      </g>
      <g transform="translate(451 96)">
        <use href="#node" color="#53e1bc"/>
        <path d="M2 -27Q5 -29 5 -25L1 3H-30Q-35 3 -31 -1Z" fill="#45e9a0"/>
        <path d="M-2 27Q-5 29 -5 25L-1 -3H30Q35 -3 31 1Z" fill="url(#bolt)"/>
      </g>
      <g fill="#f3f2ff" textAnchor="middle" fontSize="15" fontWeight="530" letterSpacing="-.3">
        <text x="149" y="202">Vercel</text><text x="451" y="202">Supabase</text>
      </g>
    </svg>
  );
}
