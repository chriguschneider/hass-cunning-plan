# Typed Calendar: Anleitung

Englische Fassung: [README](../../README.md).

Typed Calendar bringt Home-Assistant-Kalender, deren Termine einen Typ,
eigene Felder sowie geplante und tatsächliche Zeiten haben. Automationen
müssen so nicht mehr den Titel lesen.

## Installation

1. In HACS unter ⋮ → *Benutzerdefinierte Repositories* die Adresse
   `https://github.com/chriguschneider/hass-typed-calendar` als Typ
   *Integration* eintragen.
2. **Typed Calendar** herunterladen und Home Assistant neu starten.
3. Einstellungen → Geräte & Dienste → **Integration hinzufügen** →
   *Typed Calendar*.

Von Hand: den Ordner `custom_components/typed_calendar/` nach
`config/custom_components/` kopieren und neu starten.

## Einrichtung

Alles geschieht auf der Seite der Integration, ohne YAML. Es gibt zwei Arten
von Einträgen: Ereignistypen und Kalender.

### Ereignistypen

Ein Ereignistyp gilt für alle Kalender. Beispiele: *Schlaf*, *Schule*,
*Rasenmähen*. Er hat:

- einen **Namen**, ein **Symbol** und eine **Farbe**, die in der Karte
  erscheinen;
- die Option **Gilt als erledigt, wenn vorbei**: ein geplanter Termin dieses
  Typs zählt als erledigt, sobald sein Ende erreicht ist. Das passt für
  Dinge, die niemand meldet (Schule);
- eine Liste von **Feldern**. Jedes Feld hat einen Namen und eine Art: *Text*,
  *Auswahl* (mit Optionen), *Person* oder *Bereich*.

Typ und Felder bekommen einen **Schlüssel**, der aus dem Namen erzeugt wird
(`mowing`, `area`). Automationen verwenden den Schlüssel. Er ändert sich nie,
auch wenn du den Typ oder ein Feld umbenennst.

Beispiel: der Typ *Rasenmähen* mit den Feldern *Fläche* (Auswahl:
`front_lawn`, `back_lawn`) und *Notiz* (Text).

### Kalender

Ein Kalender hat einen Namen, die erlaubten Ereignistypen (keine Auswahl
heisst alle) und einen Standardtyp für Termine, die ohne Typ angelegt werden,
etwa im Kalender-Bereich von Home Assistant. Jeder Kalender wird zu einer
Kalender-Entität wie `calendar.alex` und erscheint im Kalender-Bereich. Dort
kannst du Termine wie gewohnt verschieben und umbenennen; Typ, Felder und
Fortschritt bleiben erhalten.

### Lokalen Kalender importieren

Beim Hinzufügen eines Kalenders **Aus einem lokalen Kalender importieren**
wählen, einen geladenen Kalender auswählen und Name, erlaubte Typen und
Standardtyp angeben. Alle Termine werden mit Serien, ausgelassenen Tagen,
verschobenen Terminen, Beschreibung, Ort und zusätzlichen Eigenschaften
kopiert. Der lokale Kalender wird nur gelesen und bleibt unverändert. Gibt es
keinen lokalen Kalender, wird die Auswahl nicht angeboten.

### Plan und Fortschritt

Ein Termin ist *geplant*, *laufend*, *erledigt* oder *übersprungen*. Was
wirklich geschah, wird neben dem Plan gespeichert und überschreibt ihn nie:
Eine Nacht, geplant 21:00 – 07:00 und erfasst 21:25 – 06:50, behält beides.

## Die Karte

Die Karte im Karten-Auswahldialog ("Typed Calendar") hinzufügen oder in YAML:

```yaml
type: custom:typed-calendar-card
entities:
  - calendar.alex
title: Alex
days_back: 1
days_ahead: 7
types:
  - mowing
views:
  - week
  - month
  - list
default_view: week
days_count: 3
```

| Option | Bedeutung |
|---|---|
| `entities` | Die anzuzeigenden Kalender. Pflicht. |
| `title` | Titel der Karte. Optional. |
| `days_back` | Tage vor heute in der Liste. Standard 1. |
| `days_ahead` | Tage nach heute in der Liste. Standard 7. |
| `types` | Schlüssel der anzuzeigenden Typen. Leer zeigt alle. |
| `views` | Die angebotenen Ansichten, in dieser Reihenfolge: `month`, `week`, `days`, `day`, `list`. Standard: alle fünf. |
| `default_view` | Die zuerst gezeigte Ansicht. Standard: `list`, oder die erste aus `views`, wenn `list` fehlt. |
| `days_count` | Wie viele Tage die Ansicht `days` zeigt, 2 bis 7. Standard 3. |

Die Karte hat fünf Ansichten, umgeschaltet mit den Knöpfen über den
Terminen (ausgeblendet, wenn nur eine Ansicht angeboten wird):

- **Monat**: ganze Wochen, jeder Tag mit seinen Terminen als kurze Zeilen
  (Farbe, Beginn, Titel) und "+2" für das, was nicht Platz hat. Auf einer
  schmalen Karte werden die Zeilen zu farbigen Balken. Antippen eines Tages
  öffnet ihn in der Tagesansicht.
- **Woche**: ein Zeitraster über sieben Tage von 0 bis 24 Uhr, der ganze
  Tag auf einmal. Jeder Termin ist ein Block in der Farbe seines Typs;
  überlappende Termine teilen sich die Spalte, eine Nacht erscheint in
  beiden Tagen, ganztägige Termine stehen in einer Zeile darüber, und eine
  Linie zeigt die aktuelle Zeit. Antippen eines Tageskopfs öffnet die
  Tagesansicht.
- **Nächste Tage** (Knopf "3"): dasselbe Raster über `days_count` Tage ab
  heute, nicht ab dem ersten Wochentag; an einem Freitag also Freitag bis
  Sonntag. Auf dem Handy besser lesbar als sieben Spalten. Um Mitternacht
  rückt sie mit heute weiter, ausser du hast woandershin geblättert.
- **Tag**: dasselbe Raster für einen Tag.
- **Liste**: der Verlauf nach Tagen, `days_back` vor und `days_ahead` nach
  dem gezeigten Tag.

Die Woche beginnt mit dem ersten Wochentag aus deinem Home-Assistant-Profil.
"Zurück", "Heute" und "Weiter" springen um einen Monat, eine Woche,
`days_count` Tage, einen Tag oder die Länge der Liste. Beim Wechsel zu den
nächsten Tagen beginnt die Ansicht heute, wenn der vorher gezeigte Zeitraum
heute enthält, sonst an seinem ersten Tag (dem 1. bei einem Monat). Die gewählte Ansicht und der Tag bleiben,
wenn sich der Kalender ändert.

Die Karte legt Termine an, bearbeitet und löscht sie: "Termin hinzufügen",
Antippen eines Termins sowie "Jetzt starten", "Jetzt beenden" und
"Überspringen" für das, was wirklich geschah. In der Monats-, Wochen-,
Mehrtages- und Tagesansicht beginnt ein neuer Termin am gezeigten Tag. Die Integration
lädt die Karte selbst, du musst keine Dashboard-Ressource eintragen.

## Aktionen

Alle Aktionen haben einen Typed-Calendar-Kalender als Ziel.

| Aktion | Wirkung |
|---|---|
| `typed_calendar.create_event` | Legt einen Termin an und gibt seine `uid` zurück. |
| `typed_calendar.get_events` | Gibt Termine mit Typ, Feldern und Fortschritt zurück, für einen oder mehrere Kalender. |
| `typed_calendar.update_event` | Ändert nur das Angegebene; ein einzelner Termin oder "diesen und alle folgenden" einer Serie. |
| `typed_calendar.delete_event` | Löscht einen Termin, einen einzelnen oder eine Serie. |
| `typed_calendar.start_event` | Meldet, dass ein Termin begonnen hat, jetzt oder zu einer vergangenen `time`. |
| `typed_calendar.finish_event` | Meldet, dass ein Termin zu Ende ist. |
| `typed_calendar.skip_event` | Markiert einen Termin als übersprungen, mit optionalem `reason`. |

```yaml
actions:
  - action: typed_calendar.create_event
    target:
      entity_id: calendar.alex
    data:
      event_type: mowing
      start_date_time: "2027-01-11 15:00:00"
      end_date_time: "2027-01-11 16:00:00"
      fields:
        area: front_lawn
    response_variable: mowing
  - action: typed_calendar.start_event
    target:
      entity_id: calendar.alex
    data:
      event_type: mowing
      fields:
        area: front_lawn
```

`start_event`, `finish_event` und `skip_event` finden den Termin über die
`uid` oder über Typ und Feldwerte: Start und Überspringen nehmen den
geplanten Termin, der jetzt am nächsten liegt (innerhalb von 3 Stunden oder
der angegebenen `tolerance`), Beenden nimmt den zuletzt begonnenen. Gibt es
nichts Geplantes, legt ein Start einen neuen laufenden Termin an.

## Auslöser

| Auslöser | Löst aus |
|---|---|
| `typed_calendar.event_started` | Wenn ein Termin beginnt. |
| `typed_calendar.event_ended` | Wenn ein Termin endet. |
| `typed_calendar.progress_changed` | Wenn ein Termin gestartet, beendet, übersprungen oder sein Fortschritt gesetzt wird. |

Alle drei haben einen Typed-Calendar-Kalender als Ziel und die Optionen
`event_type` und `fields` (nur Termine mit diesen Feldwerten). Beginn und
Ende haben zusätzlich `offset`; negativ heisst vor dem Zeitpunkt. Bei
Fortschritt gibt `to` eine Liste neuer Fortschrittswerte an, auf die reagiert
wird.

Beginn und Ende lösen zur geplanten Zeit aus, oder sofort, wenn ein Termin
früher gestartet oder beendet wird, und nie zweimal. Übersprungene Termine
lösen keines von beiden aus.

```yaml
triggers:
  - trigger: typed_calendar.event_started
    target:
      entity_id: calendar.alex
    options:
      event_type: mowing
      fields:
        area: front_lawn
      offset:
        minutes: -5
actions:
  - action: notify.notify
    data:
      message: >
        Mähen beginnt bald, Termin {{ trigger.calendar_event.uid }}
```

Der Termin steht in `trigger.calendar_event`, mit `event_type`, `fields` und
`progress`. Beim Fortschritt gibt es zusätzlich `trigger.from_progress` und
`trigger.to_progress`.

## Beispiel-Blueprints

Zum Importieren, im Ordner [`examples/`](../../examples/):

- [`set_switch_during_event.yaml`](../../examples/set_switch_during_event.yaml)
  schaltet einen `input_boolean` ein, wenn ein Termin eines Typs (und mit
  bestimmten Feldwerten) beginnt, und aus, wenn er endet.
- [`record_from_state.yaml`](../../examples/record_from_state.yaml) startet
  und beendet einen Termin, wenn eine Entität ein- und ausschaltet. So wird
  ein echter Mäherlauf neben dem Plan erfasst.

Zusammen am selben Schalter verwendet lösen sie sich nicht gegenseitig in
einer Schleife aus: Ein bereits laufender Termin wird nicht nochmals
gestartet, und das Beenden eines erledigten Termins bewirkt nichts.

## Wo die Daten liegen, Sicherung und Entfernen

Jeder Kalender ist eine normale iCalendar-Datei,
`.storage/typed_calendar.<id>.ics`, im Konfigurationsordner von Home
Assistant. Typ, Felder und Fortschritt eines Termins stehen in einer
zusätzlichen Eigenschaft `X-TYPED-CALENDAR`; andere Programme ignorieren sie
und behalten sie. Die Ereignistypen und die Liste der Kalender gehören zur
Konfiguration der Integration. Die Sicherungen von Home Assistant enthalten
beides.

- **Einen Kalender entfernen** auf der Seite der Integration lässt seine
  Datei bestehen, damit nichts versehentlich verloren geht.
- **Die Integration entfernen** löscht alle Kalenderdateien. Mach vorher eine
  Sicherung, wenn du sie behalten willst.
- Eine Datei, die nicht gelesen werden kann, macht nur diesen Kalender
  nicht verfügbar. Sie wird nie überschrieben.

## Grenzen

- Der eingebaute Termin-Dialog von Home Assistant zeigt Titel, Zeit,
  Beschreibung und Ort, aber nicht die Felder. Bearbeite sie in der Karte
  oder mit den Aktionen.
- Gedacht ist ein Verlauf für Dinge, die man nachschlagen oder planen will:
  Schlaf, Schule, Mähen, Heizen. Hochfrequente Daten wie Temperaturen oder
  Leistung gehören in den Verlauf von Home Assistant.
- Typed Calendar meldet Zeiten und steuert keine Geräte; das tun
  Automationen.
- Alles bleibt lokal. Es gibt keinen Netzwerkzugriff und keine Telemetrie.
- Es synchronisiert nicht mit Google- oder CalDAV-Kalendern.
