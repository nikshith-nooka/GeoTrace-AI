# Limitations and future work

The full list of known limits, and what is planned.

- **Model data, not a sensor next to you.** A busy road, a fire or a valley can be worse than shown.
- **The model sometimes reads 0 for every pollutant**, as it did in parts of Europe on 15 December 2026. GeoTrace shows "Data probably missing" for those places (no AQI, advice or forecast) and counts them separately on the map, rankings, search and saved places.
- **The public Overpass servers were down** (502 errors or HTML error pages) throughout testing on 14 and 15 December 2026. Nearby places then come from a bounded Nominatim search, which finds fewer places.
- **Data is kept in this browser only and is not encrypted.** Clearing the browser removes it; there is no sync between devices.
- **The protected welcome navbar still says "Login".** That file is guarded unchanged (see the intro section); the button now opens the app, there is no sign-in.
- **The photo check is an estimate** ([MODEL_CARD_HAZE.md](../MODEL_CARD_HAZE.md)); fog, cloud and sunsets can look like haze.
- **The chat** knows 40 notes and live data for one place per message ([MODEL_CARD_CHAT.md](../MODEL_CARD_CHAT.md)).
- **The chat can miss an emergency.** It finds emergencies by fixed word patterns. Wordings it had not seen were often missed in testing, so the Ask page and the "not sure" reply always say to call the local emergency number for trouble breathing or chest pain.
- **One button on the protected welcome page** (white text on sky blue) is below the WCAG AA contrast level. It is part of the original design and was left alone.
- **The intro splash plays for 4.5 seconds** on the welcome page, as in the original design.

## Future work (roadmap)

- Test the chat's emergency wording on a new, larger set written by other people.
- Show readings from real sensors next to the model values where they exist.
- Update `vite-plugin-pwa` when `workbox-build` fixes the four build-time audit findings.
