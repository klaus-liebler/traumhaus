# Traumhaus-Planer

Browserbasierter Einrichtungsplaner für Spielzeughäuser im bunten, runden Spielzeug-Look.
Gebaut mit **three.js**, **lit** und **TypeScript** (Vite).

## Starten

```bash
npm install
npm run dev      # Entwicklungsserver auf http://localhost:5173
npm run build    # statischer Build nach dist/
npm run check    # TypeScript-Prüfung
```

Direkt in ein Haus springen: `?haus=sonnenhaus`, `?haus=villa`, `?haus=strandhaus`, `?haus=schloss`, `?haus=stadion`.

## Deployment

Ziel: **https://liebler.iui.hs-osnabrueck.de/traumhaus/** – rein statisch, nginx liefert `/var/www/html/traumhaus` aus
(gleiches Schema wie `rgb/` und `factorycontrol/` auf demselben Server; keine eigene nginx-Konfiguration nötig).

```powershell
npm run deploy           # bauen, per scp hochladen, auf dem Server einspielen, Erreichbarkeit prüfen
npm run deploy:trocken   # bauen und nur anzeigen, was hochgeladen/ausgeführt würde
.\deploy\deploy.ps1 -Zurueck   # vorige Version wieder einspielen (~/traumhaus.vorher)
```

- Zugang als `srvadmin` per SSH-Schlüssel `%USERPROFILE%\.ssh\id_ed25519_liebler_iui_hs_osnabrueck` (nicht im Repository, wie bei podium); Server nur im Hochschul-VPN erreichbar.
- Beim allerersten Mal legt das Skript `/var/www/html/traumhaus` mit `sudo` an (fragt nach dem Passwort von srvadmin), danach läuft alles ohne sudo.
- `deploy/ausrollen.sh` spielt ohne Ausfall ein: erst neue Dateien, dann `index.html`, zuletzt Altes entfernen.

## Was geht schon

- **Hausauswahl**: drei unmöblierte Häuser im Rohbau (Sonnenhaus, Villa Sternschnuppe mit zwei Etagen und Treppe, Strandhaus Muschel in L-Form). Häuser sind in `src/houses.ts` als Räume + Türen/Fenster beschrieben; Wände, Böden, Decken, Treppen und Dach werden daraus erzeugt (`src/houseBuilder.ts`).
- **Kameras**: Drohne (Orbit, Rundflug), Figur (Third-Person) und Ich-Sicht (First-Person). Laufen mit WASD/Pfeilen oder dem Steuerkreuz, Treppen funktionieren, Wände und Möbel blockieren.
- **Katalog** (`src/catalog.ts`, `src/textures.ts`): Böden, Wandbeläge, Decken, Wohnzimmer, Schlafzimmer, Küche, Bad, Kinderzimmer, Elektrogeräte, Deko, Garten – alles prozedural modelliert, mit Farbvarianten.
- **Einrichten**: Drag & Drop aus dem Katalog (Maus und Touch), Gegenstände direkt ziehen oder per Gizmo verschieben/drehen. Dinge lassen sich auf Tische/Schränke stellen und wandern mit. Wandobjekte (Bild, Spiegel, Uhr, Vorhang …) rasten an Wänden ein, Lampen an der Decke.
- **Farbe & Muster**: „Farbe“ am ausgewählten Gegenstand öffnet Farbfelder, einen freien Farbwähler und Muster (Streifen, Karo, Punkte, Zickzack, Herzen, Sterne, Blumen). Muster landen auf allen Teilen, die die Möbelfarbe tragen (`src/patterns.ts`).
- **Fußballstadion**: Spielfeld mit Toren und Flutlicht; oben Haupt- und Gegentribüne, fest bestuhlt mit je 16 Reihen à 56 Sitzen (`src/stands.ts`). Der Sitzpinsel („Sitze bemalen“, vier Größen, Füllen, Zurück) färbt die Sitze beim Drüberfahren um, so entstehen Schriften und Logos. Unten Umkleiden, Duschen & WC, Spieler-Lounges.
- **Kollision**: Wände sperren die Bewegung (Gegenstand wird herausgeschoben bzw. bleibt stehen), Überschneidungen mit anderen Gegenständen leuchten rot. L-förmige Möbel (Ecksofas, Eckschreibtisch) bestehen aus zwei Teilboxen, die freie Ecke lässt sich also zustellen und betreten.
- **Ansicht**: Wände niedrig (Schnittansicht), Dach ein/aus, Etagen ausblenden.
- **Speichern**: automatisch pro Haus im `localStorage`. „Sichern“ lädt den Arbeitsstand zusätzlich als JSON-Datei herunter, „Öffnen“ liest sie wieder ein (`src/savefile.ts`, mit Prüfung und Rückfrage vor dem Ersetzen).
- **Märchenschloss** mit Türmen, Zinnen, Erkern und Tor.
- **Zusatzmöbel**: 116 Modelle aus dem Furniture Kit von Kenney (CC0, www.kenney.nl), Quelle in `assets-src/kenney/`, gebündelt mit `npm run models`.
- **Babyschaukel und Wal-Rutsche**: „Balançoire et toboggan Playmobil“ von LaWouattebete (Cults3D), Lizenz CC BY. Die Druckteile (STL) liegen in `assets-src/cults-schaukel/` und werden in `src/cults.ts` zusammengesetzt.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/app.ts` | lit-Oberfläche (Hausauswahl, Katalog, Werkzeugleiste, Steuerkreuz) |
| `src/editor.ts` | three.js-Szene, Kameras, Platzieren, Gizmo, Kollision, Laufen, Speichern |
| `src/houseBuilder.ts` | erzeugt Hausgeometrie, Kollider, Bodenhöhe (Treppen) |
| `src/houses.ts` | Hausdefinitionen |
| `src/stands.ts` | Stadiontribünen mit einzeln färbbaren Sitzen |
| `src/catalog.ts` | Möbel- und Deko-Modelle |
| `src/textures.ts` | prozedurale Boden-/Wand-/Deckentexturen |
| `src/savefile.ts` | Arbeitsstand als Datei sichern und öffnen |
| `src/figure.ts` | Spielfigur |
| `src/collision.ts` | Rechteck-Kollision (SAT) |
