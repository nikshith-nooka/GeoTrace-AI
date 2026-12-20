// Guard for the intro: the splash screen, the welcome screen it hands off to (hero video, headline, navbar) and the
// video files must stay exactly as they are. If one of these hashes changes, the intro changed: revert the file.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const sha = (f: string) => createHash('sha256').update(readFileSync(resolve(root, f))).digest('hex');

export const PROTECTED: Record<string, string> = {
  'components/IntroSplash.tsx': '6eeacf68bee1df267611c386c2676cee151ec9ab93b3a291ea73c3ea77b38975',
  'pages/HomePage.tsx': '9260c5804758ae418518a5f60e66883bc166007eee57f6faea162c0082f17d32',
  // Changed 2026-12-20 with the owner's approval: the stale "Login" button was removed (no accounts).
  'components/Navbar.tsx': '82332d7bae22dd401ac0cbd2f5c026e858736296bdfe9ee230d3f90990d21656',
  'public/video/temelin.webm': '81f8cca512f7e9ddfad553fab55f89bc0d262d057678af96f6aa07961d50df9d',
  'public/video/temelin.mov': '1a05766e40bd41b976ba9b44fdf4767ce838765b8c9cfb6a6127ff7a7f5ff0f0',
  'public/video/temelin.jpg': '05f63a17db2e36cbd5784e83a531ba70ce51e365e4971c391c462904b89f6c40',
};

describe('the intro is unchanged', () => {
  for (const [file, hash] of Object.entries(PROTECTED)) {
    it(`${file} has its original SHA-256`, () => expect(sha(file)).toBe(hash));
  }
  it('the app still shows the splash for 4.5 s, then hands off', () => {
    const app = readFileSync(resolve(root, 'App.tsx'), 'utf8');
    expect(app).toContain('const [showSplash, setShowSplash] = useState(true);');
    expect(app).toContain('    const timer = setTimeout(() => {\n      setShowSplash(false);\n    }, 4500); \n    return () => clearTimeout(timer);\n  }, []);');
    expect(app).toContain('<div className="intro-legacy"><IntroSplash /></div>');
    expect(app).toMatch(/<Navbar \/>\s*<main className="flex-grow"><HomePage /);
    expect(readFileSync(resolve(root, 'components/Navbar.tsx'), 'utf8')).not.toMatch(/>\s*Log ?in\s*</i);
  });
  it('the intro keeps its original fonts and global type rules', () => {
    const css = readFileSync(resolve(root, 'index.css'), 'utf8');
    for (const w of [300, 400, 500, 600, 700, 800]) expect(css).toContain(`@import '@fontsource/plus-jakarta-sans/${w}.css';`);
    for (const w of [300, 400, 500, 600, 700]) expect(css).toContain(`@import '@fontsource/space-grotesk/${w}.css';`);
    expect(css).toMatch(/\.intro-legacy \{\s*font-family: 'Plus Jakarta Sans', sans-serif;/);
    expect(css).toContain(".intro-legacy h1, .intro-legacy h2, .intro-legacy h3, .intro-legacy .brand-font {\n  font-family: 'Space Grotesk', sans-serif;");
  });
});
