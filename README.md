# Anzeigenerfassung

Mit der iPhone-Web-App sammelst du Arbeitstitel, Fotos und Sprachnachrichten auf deinem Gerät. Zum Sichern exportierst du deine Sammlung als ZIP-Datei.

## Auf dem iPhone installieren

1. Öffne die HTTPS-Adresse der veröffentlichten App in Safari.
2. Tippe auf **Teilen → Zu Home-Bildschirm hinzufügen**. Je nach Safari-Layout findest du **Teilen** im Menü **Mehr**. Aktiviere **Als Web-App öffnen**, falls die Option erscheint, und tippe auf **Hinzufügen**. [Apple-Anleitung](https://support.apple.com/de-de/guide/iphone/iphea86e5236/ios)
3. Starte die App über ihr neues Symbol einmal mit Internetverbindung. Sobald unten **Offline bereit** erscheint, kannst du sie auch im Flugmodus öffnen und Artikel erfassen.

## Erfassen und sichern

1. Tippe auf **Anzeige erstellen**, gib den Arbeitstitel ein und ergänze nach Bedarf Fotos oder eine Sprachnachricht. Für die Sprachaufnahme erteilst du beim ersten Mal den Mikrofonzugriff. Mit **Artikel speichern** legst du den Artikel in der Sammlung ab.
2. Öffne einen Arbeitstitel, um den Artikel zu bearbeiten oder zu löschen.
3. Tippe auf **ZIP exportieren → ZIP teilen**. Wähle im Teilen-Menü **OneDrive** und den Zielordner. Dafür muss OneDrive auf dem iPhone eingerichtet sein. Alternativ wähle **ZIP herunterladen** und verschiebe die Datei mit **Dateien** nach OneDrive. OneDrive lässt sich unter **Durchsuchen → Mehr → Bearbeiten** als Speicherort aktivieren. [OneDrive in der Dateien-App einrichten](https://support.apple.com/de-de/102238)
4. Öffne das ZIP am Ziel und prüfe den Inhalt. Bestätige die Sicherung in der App und tippe auf **Exportierte Artikel löschen**. Artikel, die du seit dem Erstellen des ZIPs geändert oder neu angelegt hast, bleiben erhalten.

Jeder Artikel hat im ZIP einen eigenen nummerierten Ordner. Darin liegen die Fotos, eine vorhandene Sprachaufnahme und die Datei `artikel.json` mit ID, Arbeitstitel, Erstellungsdatum und den zugehörigen Dateinamen.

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
