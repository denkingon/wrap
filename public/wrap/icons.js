// Line-free flat drawings used on the cards (viewBox 0 0 200 200).
window.WRAP_ICONS = {
  negi: `<g transform="rotate(35 100 100)"><rect x="86" y="70" width="28" height="120" rx="12" fill="#f7fbe8"/><path d="M86 100 L70 -5 L92 40 L100 -20 L108 40 L130 -5 L114 100Z" fill="#35a34a"/><path d="M88 188l-8 16M100 190v18M112 188l8 16" stroke="#e8e2c4" stroke-width="4" stroke-linecap="round"/></g>`,
  pool: `<ellipse cx="100" cy="125" rx="98" ry="48" fill="#ff5d8f"/><path d="M2 100v28a98 48 0 0 0 196 0v-28z" fill="#ff5d8f"/><path d="M3 118a98 48 0 0 0 194 0" fill="none" stroke="#fff" stroke-width="9"/><ellipse cx="100" cy="98" rx="98" ry="46" fill="#ff86ad"/><ellipse cx="100" cy="98" rx="80" ry="35" fill="#4cc9ff"/><path d="M55 95q12-9 24 0t24 0t24 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  tank: `<rect x="5" y="35" width="190" height="135" rx="10" fill="#dff6ff"/><rect x="12" y="60" width="176" height="103" fill="#4cc9ff"/><path d="M12 150h176v13H12z" fill="#e7c27a"/><path d="M80 110q25-26 50 0l22-15v32l-22-14q-25 24-50-3z" fill="#ff8a1f"/><circle cx="92" cy="108" r="4" fill="#111"/><circle cx="60" cy="90" r="5" fill="#fff"/><circle cx="54" cy="74" r="3.5" fill="#fff"/>`,
  kota: `<path d="M20 92 L-8 175 Q100 200 208 175 L180 92Z" fill="#e23d3d"/><path d="M20 92L-8 175M60 92L48 186M100 92V188M140 92L152 186M180 92L208 175" stroke="#fff" stroke-width="5" opacity=".55"/><path d="M8 125Q100 143 192 125M0 152Q100 172 200 152" stroke="#fff" stroke-width="5" fill="none" opacity=".55"/><rect x="8" y="72" width="184" height="24" rx="8" fill="#a8693a"/><circle cx="86" cy="58" r="17" fill="#ff9d1f"/><circle cx="116" cy="60" r="15" fill="#ffae3d"/><path d="M84 42l10-6" stroke="#2c8d3c" stroke-width="6" stroke-linecap="round"/>`,
  onsen: `<path d="M52 92C-6 112-4 164 48 180Q100 194 152 180C204 164 206 112 148 92" fill="none" stroke="#ff5148" stroke-width="19" stroke-linecap="round"/><g class="steam" fill="none" stroke="#ff5148" stroke-width="17" stroke-linecap="round"><path d="M60 46q-17 21 0 42t0 42"/><path d="M100 14q-20 32 0 64t0 64"/><path d="M140 46q-17 21 0 42t0 42"/></g>`,
  bug: `<g stroke="#120c08" stroke-width="8" stroke-linecap="round" fill="none"><path d="M62 95L30 78L16 92M58 122L22 122L10 140M64 148L36 168L34 188M138 95L170 78L184 92M142 122L178 122L190 140M136 148L164 168L166 188"/></g><path d="M80 52Q52 30 66-4Q74 14 84 20Q82 34 94 48M120 52Q148 30 134-4Q126 14 116 20Q118 34 106 48" fill="#241711"/><rect x="72" y="42" width="56" height="32" rx="12" fill="#2d1d15"/><rect x="62" y="72" width="76" height="34" rx="14" fill="#38241a"/><path d="M62 104h76q10 50-38 88q-48-38-38-88z" fill="#452c1f"/><path d="M100 106v84" stroke="#1c110b" stroke-width="4"/><path d="M76 116q-2 30 12 52" stroke="#8a614a" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="78" cy="56" r="4" fill="#fff"/><circle cx="122" cy="56" r="4" fill="#fff"/>`,
  reporter: `<path d="M18 200c0-46 20-66 58-66s58 20 58 66z" fill="#15306e"/><path d="M58 134l18 26 18-26z" fill="#fff"/><path d="M71 146h10l5 34-10 12-10-12z" fill="#ff3b2f"/><rect x="62" y="108" width="28" height="34" rx="12" fill="#f0b48a"/><circle cx="76" cy="76" r="42" fill="#ffd0a8"/><path d="M32 78C26 34 52 20 80 22c30 2 46 24 39 58-6-18-16-26-28-28-18 10-40 8-48 4-6 6-9 12-11 22z" fill="#2a1a12"/><circle cx="66" cy="80" r="5" fill="#1d1000"/><circle cx="96" cy="80" r="5" fill="#1d1000"/><path d="M70 96q12 14 24 0z" fill="#c0312a"/><path d="M112 190q22-6 38-46" fill="none" stroke="#15306e" stroke-width="26" stroke-linecap="round"/><path d="M150 146l22-44" stroke="#1b1524" stroke-width="13" stroke-linecap="round"/><circle cx="178" cy="88" r="19" fill="#4b5160"/><path d="M166 78l24 20M176 70l16 14M162 90l14 14" stroke="#8b93a5" stroke-width="3"/><circle cx="151" cy="142" r="14" fill="#ffd0a8"/>`,
};
// The four spices the buildings are named after, in the order of "buildings" in
// content.json, each like a sticker with a white edge so that it stands out on its
// own colour. The fifth, for everyone else, stays a letter.
(function () {
  const pepper = 'M100 66C82 46 42 46 29 80C16 116 36 176 66 185C80 189 90 181 100 181C110 181 120 189 134 185C164 176 184 116 171 80C158 46 118 46 100 66Z';
  const cap = 'M58 68Q76 46 96 50Q92 28 108 10L126 20Q114 34 116 51Q132 50 144 68Q124 80 112 70Q100 84 88 70Q74 80 58 68Z';
  const big = 'M100 188C46 164 30 104 62 58C74 40 90 26 104 8C120 28 136 44 145 62C168 108 150 164 100 188Z';
  const left = 'M88 186C40 190 6 160 4 108C44 104 84 134 88 186Z', right = 'M112 186C160 190 194 160 196 108C156 104 116 134 112 186Z';
  const stem = 'M92 194C98 150 98 80 108 12';
  const needles = [[104, 40, 74, 14], [106, 42, 142, 22], [102, 66, 56, 38], [104, 68, 152, 50], [100, 92, 42, 66], [102, 94, 158, 80], [99, 118, 38, 96], [100, 120, 160, 110], [97, 144, 42, 126], [98, 146, 154, 140], [95, 168, 54, 156], [96, 170, 142, 168]].map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join('');
  const root = 'M22 128C8 104 24 82 48 84C58 84 62 78 60 64C54 34 84 16 104 32C116 42 112 58 120 66C130 74 146 62 162 66C190 72 196 108 172 122C162 128 158 134 158 146C158 178 118 190 102 166C94 154 84 152 70 154C48 158 32 146 22 128Z';
  const edge = (...d) => `<g fill="#fff" stroke="#fff" stroke-width="20" stroke-linejoin="round" stroke-linecap="round">${d.map((x) => `<path d="${x}"/>`).join('')}</g>`;
  Object.assign(window.WRAP_ICONS, {
    paprika: edge(pepper, cap) + `<path d="${pepper}" fill="#f2230f"/><path d="M100 70C92 100 92 150 100 180M66 62C52 96 54 150 74 184M134 62C148 96 146 150 126 184" fill="none" stroke="#a80f04" stroke-width="6" stroke-linecap="round"/><path d="M42 88C36 108 40 130 48 146" fill="none" stroke="#ffb3a6" stroke-width="11" stroke-linecap="round"/><path d="${cap}" fill="#1f9a45"/>`,
    basil: `<g transform="translate(12 13) scale(.88)">` + edge(left, right, big) + `<path d="${left}" fill="#0c7a36"/><path d="${right}" fill="#0c7a36"/><path d="M84 180C70 150 44 126 16 116M116 180C130 150 156 126 184 116" fill="none" stroke="#5fd98a" stroke-width="5" stroke-linecap="round"/><path d="${big}" fill="#17a34a"/><path d="M102 182C98 130 100 70 104 26M100 146L68 120M100 146L134 116M100 110L70 86M101 110L136 82M102 76L82 58M102 76L124 54" fill="none" stroke="#a6f0be" stroke-width="6" stroke-linecap="round"/></g>`,
    rosemary: `<g transform="translate(12 11) scale(.88)"><g fill="none" stroke-linecap="round"><path d="${stem}${needles}" stroke="#fff" stroke-width="32"/><path d="${needles}" stroke="#1c7a4a" stroke-width="15"/><path d="${stem}" stroke="#8a5a2b" stroke-width="9"/><path d="${needles}" stroke="#7fd6a4" stroke-width="3.5"/></g><g fill="#b79bff" stroke="#5b32d6" stroke-width="4"><circle cx="82" cy="58" r="12"/><circle cx="124" cy="84" r="12"/><circle cx="78" cy="112" r="12"/><circle cx="122" cy="134" r="12"/></g></g>`,
    turmeric: edge(root) + `<path d="${root}" fill="#b8651b"/><path d="M62 70Q82 80 104 66M36 90Q32 114 44 140M150 72Q144 96 160 118M84 40Q92 52 108 48" fill="none" stroke="#7a3d0c" stroke-width="6" stroke-linecap="round"/><ellipse cx="128" cy="146" rx="31" ry="27" fill="#ff8a00"/><ellipse cx="128" cy="146" rx="19" ry="16" fill="#ffb01f"/><ellipse cx="42" cy="112" rx="17" ry="22" transform="rotate(-18 42 112)" fill="#ff8a00"/><ellipse cx="42" cy="112" rx="9" ry="13" transform="rotate(-18 42 112)" fill="#ffb01f"/>`,
  });
  const SPICES = ['paprika', 'basil', 'rosemary', 'turmeric'], pictures = [];
  window.WRAP_SPICE = {
    // The picture of building b, or null for the one that has none.
    svg(b) {
      if (!SPICES[b]) return null;
      const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      n.setAttribute('viewBox', '0 0 200 200');
      n.setAttribute('class', 'spice');
      n.setAttribute('aria-hidden', 'true');
      n.innerHTML = window.WRAP_ICONS[SPICES[b]]; // our own static drawings
      return n;
    },
    // The same for a canvas, once it is ready. onReady is called when one is.
    image(b, onReady) {
      if (!SPICES[b]) return null;
      const x = pictures[b] ||= (() => {
        const img = new Image(400, 400);
        img.addEventListener('load', () => { img.ready = true; });
        img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">${window.WRAP_ICONS[SPICES[b]]}</svg>`);
        return img;
      })();
      if (!x.ready && onReady) x.addEventListener('load', onReady, { once: true });
      return x.ready ? x : null;
    },
  };
})();
