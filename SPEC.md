# SPEC: Kanban-Board mit Backlog-Ansicht

Stand: 18.12.2026

## 1. Zweck

Ein kleines Team plant seine Aufgaben gemeinsam an einem Bildschirm, zum Beispiel im Team-Meeting.

- Das **Board** zeigt, woran gerade gearbeitet wird.
- Das **Backlog** sammelt alle Aufgaben, die noch nicht auf dem Board sind. Dort werden sie nach Wichtigkeit sortiert.
- Das **Reporting** zeigt in Zahlen und Diagrammen, wie es um die Arbeit steht.
- Das **Whiteboard** ist eine freie Fläche für Ideen, zum Beispiel im Brainstorming. Gute Ideen werden mit einem Klick zur Aufgabe.

Die App läuft ohne Installation und ohne Server direkt im Browser.

## 2. Nutzer

- **Ein kleines Team (etwa 2 bis 8 Personen) an einem gemeinsamen Gerät.** Eine Person bedient die App, die anderen schauen mit.
- Es gibt keine Anmeldung und keine Benutzerkonten. Wer eine Aufgabe übernimmt, wird als Name auf der Karte eingetragen.
- Die Nutzer haben keine technischen Vorkenntnisse. Die Bedienung muss ohne Anleitung klar sein.

## 3. Funktionen

### Muss

**Karten (Aufgaben)**
- M1: Eine Karte anlegen, bearbeiten und löschen. Vor dem Löschen kommt eine Rückfrage.
- M2: Eine Karte hat diese Felder:
  - **Titel**: Pflichtfeld
  - **Beschreibung**: optional, mehrzeiliger Text
  - **Zuständige Person**: optional, Freitext
  - **Priorität**: hoch, mittel oder niedrig, Standard ist mittel
  - **Fälligkeitsdatum**: optional
- M3: Auf der Karte sieht man Titel, Person, Priorität (als Farbe oder Symbol) und Fälligkeitsdatum. Ein Klick öffnet die Karte zum Bearbeiten.
- M4: Überfällige Karten sind deutlich markiert (Datum liegt vor heute und die Karte ist nicht in der letzten Spalte).
- M5: Beim Eintippen der Person schlägt die App die Namen vor, die schon auf anderen Karten stehen. Das verhindert Tippfehler.

**Board und Spalten**
- M6: Das Board zeigt alle Spalten nebeneinander mit ihren Karten. Jede Spalte zeigt, wie viele Karten sie hat.
- M7: Spalten sind frei anpassbar: anlegen, umbenennen, löschen und nach links oder rechts verschieben.
- M8: Eine Spalte mit Karten löschen: Nach einer Rückfrage wandern ihre Karten zurück ins Backlog. Es geht nie eine Karte verloren.
- M9: Beim ersten Start gibt es drei Spalten: „Zu erledigen“, „In Arbeit“ und „Erledigt“.
- M10: Eine Karte lässt sich ohne Maus-Ziehen verschieben: Im Bearbeiten-Fenster wählt man das Ziel aus einer Liste (Backlog oder eine Spalte).

**Backlog**
- M11: Das Backlog ist eine eigene Ansicht. Man wechselt oben über zwei Reiter: „Board“ und „Backlog“.
- M12: Das Backlog zeigt alle Karten, die nicht auf dem Board sind, als Liste. Sortiert wird nach Priorität (hoch zuerst), dann nach Fälligkeitsdatum (früheste zuerst, ohne Datum zuletzt).
- M13: Neue Karten landen standardmäßig im Backlog.
- M14: Jede Backlog-Karte hat einen Knopf „Aufs Board“. Er schiebt die Karte in die erste Spalte des Boards.
- M15: Eine Karte auf dem Board lässt sich zurück ins Backlog legen.

**Speichern**
- M16: Jede Änderung wird sofort automatisch im Browser gespeichert. Nach dem Neuladen ist alles noch da.
- M17: **Export**: Ein Knopf lädt den **aktuellen Space** als Datei herunter (JSON, Name z. B. `kanban-projekt-a-2026-12-18.json`). *Geändert mit den Spaces, siehe P6.*
- M18: **Import**: Ein Knopf liest eine solche Datei ein und legt daraus einen **neuen Space** an. Bestehende Spaces bleiben unberührt, darum gibt es keine Rückfrage. Eine ungültige Datei wird abgelehnt, mit einer verständlichen Meldung, und es ändert sich nichts. *Geändert mit den Spaces, siehe P7.*

### Soll: die zwei sichtbaren Highlights

**Highlight 1: Drag & Drop mit Animation**
- S1: Karten lassen sich mit der Maus zwischen Spalten und innerhalb einer Spalte ziehen.
- S2: Beim Ziehen zeigt ein Platzhalter, wo die Karte landen wird. Die Zielspalte leuchtet leicht auf.
- S3: Beim Loslassen gleitet die Karte weich an ihren Platz, die anderen Karten rücken sanft nach.
- S4: Die Reihenfolge innerhalb einer Spalte bleibt gespeichert.

**Highlight 2: Filter nach Person**
- S5: Über dem Board und dem Backlog steht eine Leiste mit allen Personen, die auf Karten vorkommen. Dazu kommt „Ohne Person“.
- S6: Jede Person bekommt automatisch eine eigene Farbe. Diese Farbe erscheint als kleines Namens-Kennzeichen auf ihren Karten.
- S7: Ein Klick auf eine Person hebt ihre Karten hervor. Alle anderen Karten werden blass, bleiben aber sichtbar. Ein zweiter Klick oder „Alle“ hebt den Filter auf.
- S8: Namen werden beim Vergleich großzügig behandelt: „Anna“, „anna“ und „ Anna “ gelten als dieselbe Person. Angezeigt wird die Schreibweise, die zuerst vorkam.

### Nachtrag: Reporting-Seite

Diese Seite kam nach dem ersten Bau dazu (18.12.2026).

- R1: Ein dritter Reiter „Reporting“ öffnet die Seite.
- R2: **Erledigt** heißt: Die Karte liegt in der letzten Spalte des Boards. Die Seite nennt diese Spalte beim Namen.
- R3: **Überblick in Zahlen:** Kacheln für Aufgaben gesamt, im Backlog, auf dem Board offen, erledigt (mit Anteil) und überfällig (mit Warnsymbol).
- R4: **Karten pro Ort:** waagerechte Balken für das Backlog und jede Spalte, mit der Zahl am Balkenende.
- R5: **Arbeit pro Person:** ein gestapelter Balken pro Person (offen und erledigt), sortiert nach Menge. Überfällige Aufgaben stehen mit Warnsymbol unter dem Namen. „Ohne Person“ erscheint als eigene Zeile.
- R6: **Verlauf:** Säulen für die letzten 8 Kalenderwochen, je eine für angelegte und eine für erledigte Aufgaben.
- R7: Jedes Diagramm lässt sich auf eine **Tabelle** umschalten. Zeigt man mit der Maus auf einen Balken oder springt man mit der Tabulator-Taste dorthin, erscheint ein **Hinweis** mit den genauen Werten.
- R8: Der **Filter nach Person** wirkt auf die Kacheln, „Karten pro Ort“ und den Verlauf. „Arbeit pro Person“ zeigt immer alle, die gefilterte Person ist dort fett.
- R9: Die App merkt sich, **wann eine Karte erledigt wurde** (siehe Daten: `doneAt`). Verlässt eine Karte die letzte Spalte, wird das Datum gelöscht.

### Nachtrag: Assistent unten rechts

Dieser Teil kam nach dem Reporting dazu (18.12.2026). Der Assistent arbeitet **ohne KI** mit festen Fragemustern. So braucht er keinen Server, keinen Schlüssel und keine Internetverbindung.

- C1: Ein runder Knopf unten rechts öffnet und schließt ein Chatfenster. Escape schließt es ebenfalls.
- C2: Beim ersten Öffnen begrüßt der Assistent. Unter dem Eingabefeld stehen anklickbare Vorschläge.
- C3: Er versteht diese Fragen, auch klein geschrieben und ohne Umlaute:
  - **Überfällig:** „Was ist überfällig?“
  - **Person:** „Was hat Anna offen?“, „Ist bei Anna etwas überfällig?“, „Was hat Anna erledigt?“, „ohne Person“
  - **Spalte:** „Was liegt in In Arbeit?“
  - **Backlog:** „Was ist im Backlog am wichtigsten?“ (die 5 wichtigsten)
  - **Bald fällig:** „Was ist diese Woche fällig?“ (nächste 7 Tage)
  - **Erledigt:** „Was ist erledigt?“
  - **Stand:** „Wie ist der Stand?“
  - **Suche:** „Suche Startseite“ (in Titel und Beschreibung)
  - **Hilfe:** „Hilfe“
- C4: Antworten nennen die passenden Aufgaben (höchstens 8, danach „… und N weitere“). Ein Klick auf eine Aufgabe öffnet sie im Bearbeiten-Fenster.
- C5: Versteht er eine Frage nicht, sagt er das freundlich und verweist auf die Vorschläge.
- C6: Der Gesprächsverlauf wird nicht gespeichert. Nach dem Neuladen beginnt er neu.

### Nachtrag: Whiteboard

Dieser Teil kam nach dem Assistenten dazu (18.12.2026).

- W1: Ein vierter Reiter „Whiteboard“ öffnet eine große Fläche (3000 × 2000 Pixel, scrollbar). Der Personen-Filter ist dort ausgeblendet.
- W2: **Mehrere Whiteboards:** Auswahlliste, „+ Neu“, umbenennen und löschen (mit Rückfrage). Beim ersten Öffnen gibt es „Whiteboard 1“. Wird das letzte gelöscht, entsteht ein neues, leeres.
- W3: **Werkzeuge:** Auswählen, Notiz, Rechteck, Ellipse, Text, Pfeil. Ein Klick auf die Fläche setzt das Element, danach kann man sofort schreiben. Ein Doppelklick auf eine freie Stelle setzt eine Notiz.
- W4: Elemente lassen sich **verschieben** (ziehen), in der **Größe ändern** (Griff unten rechts) und **beschriften** (Doppelklick oder Enter). Escape oder Strg + Enter beendet das Schreiben. Ein leeres Textfeld verschwindet wieder.
- W5: **Pfeile** zieht man von einem Element zu einem anderen. Sie hängen an den Elementen und wandern beim Verschieben mit. Ein Pfeil lässt sich anklicken und löschen. Löscht man ein Element, verschwinden seine Pfeile.
- W6: **Farben:** 7 Farben für Notizen und Formen. Die gewählte Farbe gilt für das ausgewählte Element und für neue Elemente.
- W7: **Als Aufgabe:** Die erste Textzeile wird zum Titel, der Rest zur Beschreibung. Die Aufgabe landet im Backlog, und das Element zeigt „✓ Aufgabe“.
- W8: **Rückgängig und Wiederholen:** Strg + Z und Strg + Y (oder Knöpfe) für die letzten 50 Schritte auf dem aktuellen Whiteboard. Beim Wechsel des Whiteboards beginnt die Liste neu.
- W9: **Tastatur:** Tab springt zu Elementen, Pfeiltasten verschieben (10 Pixel, mit Umschalt 1 Pixel), Entf löscht, Escape hebt die Auswahl auf. Kürzel: V, N, R, E, T, P für die Werkzeuge.
- W10: Whiteboards werden mit den übrigen Daten im Browser gespeichert und sind in Export und Import enthalten.

### Nachtrag: Spaces

Dieser Teil kam nach dem Whiteboard dazu (18.12.2026). Ein **Space** ist ein Projekt, zum Beispiel „Projekt A“. Jeder Space hat eigene Spalten, Karten (Board und Backlog), ein eigenes Reporting und eigene Whiteboards.

- P1: In der Kopfzeile steht links neben den Reitern die **Space-Auswahl** mit den Knöpfen ＋ (neu), ✎ (umbenennen) und ✕ (löschen). Die Liste ist alphabetisch sortiert.
- P2: **Neuer Space:** Ein Name wird abgefragt (Vorschlag „Projekt N“). Der neue Space startet mit den drei Standardspalten und leerem Backlog. Die App wechselt sofort hinein.
- P3: **Wechseln:** Board, Backlog, Reporting und Whiteboard zeigen danach die Daten des gewählten Space. Der gerade offene Reiter bleibt offen. Der Personen-Filter wird aufgehoben. Der Browser-Tab trägt den Namen des Space.
- P4: **Löschen** fragt vorher nach und empfiehlt einen Export. Wird der letzte Space gelöscht, entsteht ein neuer, leerer „Mein Projekt“.
- P5: Namen sind eindeutig. Ist ein Name schon vergeben, hängt die App „(2)“, „(3)“ … an.
- P6: **Export** enthält nur den aktuellen Space samt Whiteboards und seinem Namen.
- P7: **Import** legt immer einen neuen Space an. Sein Name kommt aus der Datei. Ältere Exporte ohne Namen bekommen den Dateinamen.
- P8: Der **Assistent** antwortet immer zum aktuellen Space und sagt beim Wechsel Bescheid.
- P9: **Umzug:** Daten aus der Zeit vor den Spaces werden beim ersten Start automatisch zum Space „Mein Projekt“. Der alte Speicher bleibt als Sicherung im Browser liegen.
- P10: Mehrere Tabs: Jeder Tab bleibt in seinem Space, übernimmt aber Änderungen aus anderen Tabs.

### Bewusst nicht

Diese Punkte bauen wir absichtlich nicht, damit die App in einer Runde fertig wird:

- Anmeldung, Benutzerkonten, Rechte
- Server, Cloud, gleichzeitiges Arbeiten auf mehreren Geräten (Übertragen nur per Export und Import)
- Mehrere Boards
- Feste Team-Liste mit Personen-Verwaltung (Personen sind Freitext, siehe M5 und S8)
- Drag & Drop auf Handy und Tablet (dort geht das Verschieben über M10)
- Drag & Drop zwischen Backlog und Board (dafür gibt es die Knöpfe aus M14 und M15)
- WIP-Limits, Fortschrittsbalken
- Reporting über frei wählbare Zeiträume, Ausdruck oder PDF-Export des Reportings
- Ein KI-Chatbot (bräuchte Server und geheimen Schlüssel) und Änderungen am Board per Chat
- Bei den Spaces: Export aller Spaces in einer Datei, Karten oder Whiteboards zwischen Spaces verschieben, Rechte oder Passwörter pro Space, eine Übersichtsseite mit Kacheln
- Auf dem Whiteboard: Freihand-Zeichnen, Zoomen, Bilder einfügen, Speichern als Bild, mehrere Elemente gleichzeitig auswählen, gemeinsames Arbeiten von mehreren Geräten
- Etiketten oder Tags, Unteraufgaben, Kommentare, Dateianhänge
- Rückgängig machen auf Board und Backlog (gibt es nur auf dem Whiteboard, siehe W8), Änderungsverlauf
- Ein eigenes Suchfeld auf dem Board (gesucht wird nur über den Assistenten, siehe C3)
- Dunkles Design (Dark Mode), mehrere Sprachen

## 4. Daten

Alle Spaces liegen als ein Objekt im `localStorage` des Browsers, unter dem Schlüssel `kanban-spaces-v1`:

```json
{
  "version": 2,
  "activeSpaceId": "s1",
  "spaces": [
    { "id": "s1", "name": "Projekt A", "createdAt": "2026-12-18T10:00:00.000Z", "data": { "version": 1, "columns": [], "cards": [], "whiteboards": [] } }
  ]
}
```

Das Feld `data` eines Space hat den Aufbau, der unten beschrieben ist. Die **Export-Datei** ist genau dieses `data`-Objekt plus `"name"` (Name des Space). Der frühere Schlüssel `kanban-board-v1` wird nur noch beim Umzug gelesen (P9).

Aufbau der Daten eines Space:

```json
{
  "version": 1,
  "columns": [
    { "id": "c1", "name": "Zu erledigen" },
    { "id": "c2", "name": "In Arbeit" },
    { "id": "c3", "name": "Erledigt" }
  ],
  "cards": [
    {
      "id": "k1",
      "title": "Startseite entwerfen",
      "description": "Erste Skizze für das Meeting",
      "assignee": "Anna",
      "priority": "hoch",
      "due": "2026-12-20",
      "location": "c2",
      "order": 0,
      "createdAt": "2026-12-18T10:00:00.000Z",
      "doneAt": null
    }
  ]
}
```

| Feld | Bedeutung |
|---|---|
| `columns` | Spalten in der Reihenfolge, wie sie auf dem Board stehen |
| `location` | `"backlog"` oder die `id` einer Spalte |
| `order` | Position der Karte in ihrer Spalte (0 = oben) |
| `priority` | `"hoch"`, `"mittel"` oder `"niedrig"` |
| `due` | Datum als `JJJJ-MM-TT` oder `null` |
| `assignee` | Freitext oder `""` |
| `doneAt` | Zeitpunkt, seit dem die Karte in der letzten Spalte liegt, sonst `null`. Ältere Exporte ohne dieses Feld bleiben gültig. |
| `whiteboards` | Liste der Whiteboards (siehe unten). Ältere Exporte ohne dieses Feld bleiben gültig. |

Aufbau eines Whiteboards:

```json
{
  "id": "w1",
  "name": "Retro Dezember",
  "createdAt": "2026-12-18T10:00:00.000Z",
  "items": [
    { "id": "i1", "type": "note", "x": 200, "y": 120, "w": 180, "h": 140,
      "text": "Idee A\nDetails", "color": "gelb", "cardId": "k7" }
  ],
  "arrows": [
    { "id": "a1", "from": "i1", "to": "i2" }
  ]
}
```

- `type`: `"note"`, `"rect"`, `"ellipse"` oder `"text"`
- `color`: `gelb`, `orange`, `rosa`, `gruen`, `blau`, `lila` oder `grau`
- `cardId`: die Aufgabe, die aus dem Element entstanden ist, sonst `null`
- Beim Import werden fehlerhafte Elemente und Pfeile ohne gültige Enden einzeln weggelassen. Der Rest wird übernommen.

Regeln:
- IDs werden von der App erzeugt und sind eindeutig.
- Die Personen-Liste für den Filter wird nicht gespeichert. Die App bildet sie jedes Mal aus den Karten.
- Beim Import prüft die App: Gibt es `version`, `columns` und `cards`? Hat jede Karte einen Titel und eine gültige `location`? Wenn nicht, wird die Datei abgelehnt.

## 5. Oberfläche

```
+--------------------------------------------------------------------+
|  Kanban-Board        [ Board | Backlog ]     [Export] [Import]     |
|  Person:  (Alle) (Anna) (Ben) (Clara) (Ohne Person)                |
+--------------------------------------------------------------------+
|  Zu erledigen (3) |  In Arbeit (2)    |  Erledigt (1)    | [+ Spalte]
|  +-------------+  |  +-------------+  |  +------------+  |
|  | Titel       |  |  | Titel    !  |  |  | Titel      |  |
|  | (Anna) 20.12|  |  | (Ben)       |  |  |            |  |
|  +-------------+  |  +-------------+  |  +------------+  |
+--------------------------------------------------------------------+
```

- **Kopfzeile:** App-Name, Space-Auswahl (P1), Reiter „Board“, „Backlog“, „Reporting“ und „Whiteboard“, Knöpfe „+ Neue Aufgabe“, „Export“ und „Import“.
- **Filterleiste:** Personen als farbige Knöpfe (Highlight 2).
- **Board:** Spalten nebeneinander. Bei vielen Spalten scrollt das Board waagerecht. Jede Spalte hat oben ihren Namen, die Kartenzahl und ein kleines Menü (umbenennen, nach links, nach rechts, löschen).
- **Backlog:** Eine Liste in voller Breite mit dem Knopf „+ Neue Aufgabe“ oben. Jede Zeile zeigt Titel, Person, Priorität, Datum und den Knopf „Aufs Board“.
- **Reporting:** oben fünf Kacheln, darunter „Karten pro Ort“ und „Arbeit pro Person“ nebeneinander, darunter der Verlauf in voller Breite. Ruhige Diagramme: Blau für Offen und Angelegt, Orange für Erledigt, Warnsymbol ⚠ für Überfälliges. Jeder Bereich hat einen Knopf „Als Tabelle“.
- **Bearbeiten-Fenster:** Ein Dialog über der Seite mit allen Feldern, dem Ziel aus M10 sowie den Knöpfen „Speichern“, „Abbrechen“ und „Löschen“.
- **Gestaltung:** Ruhig und hell, gut lesbar aus etwas Abstand (Bildschirm im Meeting). Priorität hoch ist rot, mittel gelb, niedrig grau. Überfällig wird mit rotem Rand und Datum hervorgehoben.
- **Sprache:** Alle Texte in der App sind auf Deutsch.
- **Tastatur:** Alle Knöpfe und Felder sind mit der Tabulator-Taste erreichbar. Escape schließt den Dialog.

## 6. Technik und Grenzen

**Technik**
- Nur HTML, CSS und JavaScript, ohne externe Bibliotheken, ohne CDN-Links und ohne Build-Schritt (siehe [CLAUDE.md](CLAUDE.md)).
- Drei Dateien: `index.html`, `style.css`, `app.js`. Die bisherige `index.html` mit „Hallo“ wird ersetzt.
- Die App startet per Doppelklick auf `index.html` (Adresse beginnt mit `file://`). Darum werden **keine JavaScript-Module** (`type="module"`) verwendet, denn die blockiert der Browser bei `file://`.
- Drag & Drop nutzt die eingebaute Drag-and-Drop-Funktion des Browsers. Die Animationen entstehen mit CSS-Übergängen.
- Datum: das eingebaute Datumsfeld des Browsers (`<input type="date">`).
- Keine Passwörter, Schlüssel oder Zugangsdaten in Dateien.

**Grenzen**
- Läuft in aktuellen Versionen von Chrome, Edge und Firefox auf dem Desktop.
- Die Daten gehören zu genau einem Browser auf einem Gerät. Wer die Browserdaten löscht, verliert sie, außer es gibt einen Export.
- Ausgelegt auf etwa 200 Karten und 10 Spalten. Darüber kann es langsamer werden.
- Zwei Browser-Tabs mit der App gleichzeitig können sich gegenseitig überschreiben. Hinweis: nur einen Tab offen halten.

## 7. Abnahmekriterien

Die App ist fertig, wenn alle Punkte zutreffen.

**Grundlagen**
- [ ] A1: Doppelklick auf `index.html` öffnet die App ohne Fehler in der Browser-Konsole.
- [ ] A2: Beim ersten Start gibt es die Spalten „Zu erledigen“, „In Arbeit“ und „Erledigt“ und ein leeres Backlog.
- [ ] A3: Im Projekt gibt es keine externen Links zu Skripten, Stylesheets oder Schriften.

**Karten und Backlog**
- [ ] A4: Ohne Titel lässt sich keine Karte speichern. Mit Titel landet die neue Karte im Backlog.
- [ ] A5: Drei Karten mit den Prioritäten niedrig, hoch und mittel stehen im Backlog in der Reihenfolge hoch, mittel, niedrig.
- [ ] A6: „Aufs Board“ verschiebt eine Karte in die erste Spalte. Im Backlog ist sie danach nicht mehr.
- [ ] A7: Eine Karte mit dem Datum von gestern in „In Arbeit“ ist als überfällig markiert. In „Erledigt“ ist sie es nicht.
- [ ] A8: Nach „Anna“ auf einer Karte wird beim Tippen von „An“ auf der nächsten Karte „Anna“ vorgeschlagen.

**Spalten**
- [ ] A9: Eine neue Spalte „In Prüfung“ lässt sich anlegen, umbenennen und zwischen „In Arbeit“ und „Erledigt“ schieben.
- [ ] A10: Wenn man eine Spalte mit zwei Karten löscht, stehen beide Karten danach im Backlog.

**Speichern**
- [ ] A11: Nach dem Neuladen der Seite (F5) sind alle Karten, Spalten und Reihenfolgen unverändert.
- [ ] A12: Exportiert man einen Space und importiert die Datei wieder, entsteht ein neuer Space mit genau demselben Inhalt (Karten, Spalten, Whiteboards). Der ursprüngliche Space bleibt unverändert.
- [ ] A13: Der Import einer beliebigen Textdatei zeigt eine Fehlermeldung und ändert nichts.

**Highlight 1: Drag & Drop**
- [ ] A14: Eine Karte lässt sich mit der Maus von „Zu erledigen“ nach „In Arbeit“ ziehen. Ein Platzhalter zeigt vorher die Landestelle.
- [ ] A15: Innerhalb einer Spalte lässt sich eine Karte von Platz 3 auf Platz 1 ziehen, und das bleibt nach dem Neuladen so.
- [ ] A16: Die Karte springt nicht, sondern gleitet sichtbar an ihren Platz.

**Highlight 2: Filter nach Person**
- [ ] A17: Bei Karten von „Anna“, „anna“ und „Ben“ zeigt die Filterleiste genau „Anna“, „Ben“ und „Ohne Person“ (sofern es Karten ohne Person gibt).
- [ ] A18: Ein Klick auf „Anna“ macht alle anderen Karten blass, auf dem Board und im Backlog. Ein zweiter Klick hebt das auf.
- [ ] A19: Alle Karten von „Anna“ tragen ein Kennzeichen in derselben Farbe, auch nach dem Neuladen.

**Bedienung**
- [ ] A20: Eine Karte lässt sich ohne Maus verschieben: mit Tabulator zur Karte, Enter öffnet den Dialog, Ziel wählen, speichern.

**Reporting**
- [ ] A21: Die Kacheln stimmen mit dem Board überein: gesamt = Backlog + offen auf dem Board + erledigt.
- [ ] A22: Eine Karte in die letzte Spalte ziehen: „Erledigt“ steigt um 1, und im Verlauf steigt die Erledigt-Säule der aktuellen Woche. Zieht man sie zurück, sinken beide wieder.
- [ ] A23: „Karten pro Ort“ hat genau eine Zeile für das Backlog und je eine pro Spalte.
- [ ] A24: „Als Tabelle“ zeigt dieselben Zahlen wie das Diagramm. Ein zweiter Klick zeigt wieder das Diagramm.
- [ ] A25: Zeigt man mit der Maus auf einen Balken, erscheint ein Hinweis mit Name und genauer Zahl.
- [ ] A26: Mit Filter „Anna“ zeigen die Kacheln nur Annas Aufgaben, und ein Hinweis nennt den Filter.
- [ ] A27: Ein alter Export ohne `doneAt` lässt sich weiterhin importieren.

**Assistent**
- [ ] A28: Ein Klick auf den runden Knopf unten rechts öffnet das Chatfenster, und der Cursor steht im Eingabefeld. Escape schließt es wieder.
- [ ] A29: „Was ist überfällig?“ nennt genau die rot markierten Karten des Boards.
- [ ] A30: „was hat anna offen“ (klein, ohne Satzzeichen) nennt Annas offene Aufgaben mit Anzahl.
- [ ] A31: „Wie ist der Stand?“ nennt dieselben Zahlen wie die Kacheln im Reporting ohne Filter.
- [ ] A32: Ein Klick auf eine Aufgabe in einer Antwort öffnet sie im Bearbeiten-Fenster.
- [ ] A33: Eine unbekannte Frage („Wie wird das Wetter?“) bekommt eine freundliche Antwort mit Hinweis auf „Hilfe“.
- [ ] A34: Der runde Knopf verdeckt im Backlog und im Reporting keinen Inhalt, auch ganz unten nicht.

**Whiteboard**
- [ ] A35: Beim ersten Öffnen gibt es „Whiteboard 1“. Notiz-Werkzeug wählen und auf die Fläche klicken: Die Notiz erscheint, und man kann sofort schreiben.
- [ ] A36: Ein Pfeil von einer Notiz zu einem Rechteck bleibt verbunden, wenn man die Notiz verschiebt.
- [ ] A37: Strg + Z macht das Verschieben rückgängig, Strg + Y stellt es wieder her.
- [ ] A38: Am Griff unten rechts lässt sich die Größe ändern.
- [ ] A39: „→ Als Aufgabe“ bei einer Notiz mit zwei Zeilen legt im Backlog eine Aufgabe an (Zeile 1 = Titel, Zeile 2 = Beschreibung), und die Notiz zeigt „✓ Aufgabe“.
- [ ] A40: Ein angeklickter Pfeil lässt sich mit Entf löschen, und Strg + Z holt ihn zurück.
- [ ] A41: Ein zweites Whiteboard lässt sich anlegen. Beim Hin- und Herwechseln bleibt der Inhalt beider erhalten, auch nach dem Neuladen.
- [ ] A42: Export und anschließender Import stellen auch die Whiteboards vollständig wieder her.

**Spaces**
- [ ] A43: Beim ersten Start gibt es genau einen Space „Mein Projekt“. Hatte man schon Daten aus der Zeit vor den Spaces, stecken sie vollständig darin.
- [ ] A44: Ein neuer Space „Projekt B“ startet mit drei leeren Spalten, leerem Backlog und leerem Whiteboard. Die App zeigt ihn sofort an.
- [ ] A45: Eine Aufgabe in „Projekt B“ taucht in „Projekt A“ nirgends auf: weder auf Board und Backlog noch im Reporting oder in Antworten des Assistenten.
- [ ] A46: Nach dem Neuladen ist derselbe Space wieder aktiv, und alle Spaces sind vollständig da.
- [ ] A47: Der Export-Dateiname enthält den Space-Namen, und die Datei enthält nur diesen Space.
- [ ] A48: Ein Space lässt sich umbenennen. Der neue Name steht in der Auswahl und im Browser-Tab.
- [ ] A49: Nach dem Löschen eines Space (mit Rückfrage) ist er aus der Auswahl verschwunden, und die App zeigt einen anderen Space.
