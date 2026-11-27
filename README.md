# Anzeigenerfassung

Mit der iPhone-Web-App sammelst du Arbeitstitel, Fotos und Sprachnachrichten auf deinem Gerät. Zum Sichern exportierst du deine Sammlung als ZIP-Datei.

## Auf dem iPhone installieren

1. Öffne die App in Safari. [Anzeigenerfassung starten](https://agentlennart003.github.io/kleinanzeigen-erfassen/)
2. Tippe auf **Teilen → Zu Home-Bildschirm hinzufügen**. Je nach Safari-Layout findest du **Teilen** im Menü **Mehr**. Aktiviere **Als Web-App öffnen**, falls die Option erscheint, und tippe auf **Hinzufügen**. [Apple-Anleitung](https://support.apple.com/de-de/guide/iphone/iphea86e5236/ios)
3. Starte die App über ihr neues Symbol einmal mit Internetverbindung, damit sie ihre Dateien für den Offline-Betrieb laden kann. Danach kannst du sie auch im Flugmodus öffnen. Für ein Update öffnest du sie online und schließt anschließend alle Fenster der App. Deine Artikel bleiben beim nächsten Start im selben Speicher.

## Erfassen und sichern

1. Tippe auf **Anzeige erstellen** und gib einen Arbeitstitel ein. Unter **Foto aufnehmen** kannst du jedes Bild wiederholen oder mit **Foto benutzen** übernehmen. Die Kamera bleibt für das nächste Bild offen. **Fertig** führt zum Artikel zurück. Alternativ stehen die Systemkamera und die Mehrfachauswahl unter **Aus Galerie** zur Verfügung.
2. Mit **Aufnahme starten** und **Aufnahme beenden** fügst du eine Sprachnachricht hinzu. Wiederhole das für weitere Aufnahmen. Jede lässt sich einzeln anhören und nach Bestätigung entfernen. Unter **Zusätzliche Informationen** kannst du freie Notizen und mehrere Produktlinks eintragen. Tippe auf **Artikel speichern**. Zum Bearbeiten öffnest du den Arbeitstitel in der Liste.
3. Wähle **Anzeigen exportieren → ZIP herunterladen**. Den Standardordner für Safari-Downloads wählst du auf dem iPhone unter **Einstellungen → Apps → Safari → Downloads**. iOS bestimmt die dort verfügbaren Speicherorte. [Safari-Downloadordner auswählen](https://support.apple.com/de-de/guide/iphone/iphb3100d149/ios)
4. Verschiebe die ZIP-Datei in der Dateien-App nach OneDrive oder wähle bei **ZIP teilen** die eingerichtete OneDrive-App aus. Falls OneDrive in der Dateien-App fehlt, aktiviere den Speicherort unter **Durchsuchen → Mehr → Bearbeiten**. Öffne das ZIP am Ziel und prüfe den Inhalt. Erst mit der Bestätigung und **Exportierte Artikel löschen** entfernst du die gesicherten Artikel. Später bearbeitete oder neu erstellte Artikel bleiben erhalten. [OneDrive in der Dateien-App einrichten](https://support.apple.com/de-de/102238)

Jeder Artikel hat im ZIP einen eigenen nummerierten Ordner. Die `artikel.json` enthält ID, Arbeitstitel, Erstellungsdatum, den Freitext samt Zeilenumbrüchen in `notizen` und die geordneten Dateinamen in `fotos` und `sprachaufnahmen`. Für ältere Auswertungen verweist `sprachaufnahme` auf die erste Aufnahme oder enthält `null`. Vorhandene Artikel aus der ersten App-Version lassen sich direkt öffnen und exportieren.

**Weiterverarbeitung mit Codex.** Entpacke das ZIP auf dem Computer und öffne den entpackten Ordner als lokales Projekt in Codex. Ein möglicher Auftrag lautet „Erstelle je Artikel einen Anzeigenentwurf mit Titel und Beschreibung. Nutze die in artikel.json zugeordneten Fotos und Sprachaufnahmen. Kennzeichne fehlende Angaben.“ [Lokale Projekte in Codex](https://developers.openai.com/codex/app/)

Gespeicherte Artikel liegen in IndexedDB. Verwende für deine Sammlung die installierte App oder ein normales Safari-Fenster. Private Sitzungen speichern Daten nur vorübergehend. Die App fordert, soweit verfügbar, dauerhaften Speicher an. Das Löschen der Websitedaten und Speicherknappheit können die Sammlung entfernen. Regelmäßige ZIP-Exporte sichern deine Arbeit unabhängig vom Gerät. [WebKit-Speicherverhalten](https://webkit.org/blog/14403/updates-to-storage-policy/)

## Kostenlos auf GitHub Pages veröffentlichen

1. Lege bei GitHub ein öffentliches Repository an und lade das Projekt einschließlich `.github/workflows/pages.yml` und `pnpm-lock.yaml` in den Branch `main`.
2. Wähle im Repository **Settings → Pages → Build and deployment → Source → GitHub Actions**. [GitHub-Pages-Anleitung](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. Starte unter **Actions → GitHub Pages → Run workflow** die Veröffentlichung von `main`. Weitere Pushes auf `main` testen, bauen und veröffentlichen die App automatisch. Die fertige HTTPS-Adresse steht im Deployment und unter **Settings → Pages**.

## Lokal starten oder testen

Voraussetzung ist Node.js 24 mit pnpm 11.25.0. Bei Bedarf installierst du pnpm mit `npm install --global pnpm@11.25.0`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Mit `pnpm test` startest du die Tests. Für den Offline-Test führe `pnpm build` und anschließend `pnpm preview` aus. Öffne die angezeigte localhost-Adresse einmal online und lade sie danach bei deaktiviertem Netzwerk erneut. Auf dem iPhone nutze die HTTPS-Adresse von GitHub Pages.
