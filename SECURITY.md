# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability** (GitHub security advisories: https://github.com/nikshith-nooka/GeoTrace-AI/security/advisories/new). Do not open a public issue for a security problem.

Include what you found, the steps to reproduce it, the browser you used and what an attacker could do with it. You should get a first answer within 7 days. Please give us a reasonable time to fix the problem before you disclose it.

## Supported versions

GeoTrace is a static site with no releases on a schedule. Only the latest code on the `main` branch gets fixes.

| Version | Supported |
|---|---|
| `main`, latest commit | Yes |
| Older commits and forks | No |

## Scope

In scope:

- The app's own code in this repository: script injection (for example through share links or place names), anything that sends personal data (location, places, notes) anywhere it should not go, Content Security Policy gaps, and weaknesses in Your data (download and delete).
- The build and CI configuration in this repository, and the optional container (`Dockerfile`, `deploy/nginx.conf`).

Out of scope:

- The public services the app calls (Open-Meteo, Nominatim, Overpass, Esri). Report problems with them to their operators.
- Someone with access to the device or the browser's storage tools reading local data. Data kept in the browser is not encrypted, and the app says so ([docs/security.md](docs/security.md) explains why).
- Denial of service against the public services, and findings that need a modified browser.

## How the app is protected

The threat model, the exact data each public service receives, the Content Security Policy and the dependency audit are in [docs/security.md](docs/security.md).
