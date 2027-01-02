# Cunning Plan: Anleitung

Englische Fassung: [Guide](../guide.md).

Cunning Plan bringt Home-Assistant-Kalender, deren Termine eine Terminart,
eigene Felder sowie geplante und tatsächliche Zeiten haben. Automationen
müssen so nicht mehr den Titel lesen.

## Installation

Benötigt Home Assistant 2026.10.0 oder neuer.

1. Unter Einstellungen → Marketplace (vor Home Assistant 2026.11: HACS) → ⋮ →
   *Benutzerdefinierte Repositories* die Adresse
   `https://github.com/chriguschneider/hass-cunning-plan` als Typ
   *Integration* eintragen.
2. Es gibt erst eine Beta: im Menü ⋮ von Cunning Plan zuerst die
   Vorabversionen einschalten (in HACS beim Herunterladen eine andere Version
   wählen). Dann herunterladen und Home Assistant neu starten.
3. Einstellungen → Geräte & Dienste → **Integration hinzufügen** →
   *Cunning Plan*.

Von Hand: den Ordner `custom_components/cunning_plan/` nach
`config/custom_components/` kopieren und neu starten.

## Einrichtung

Alles geschieht ohne YAML, im Reiter **Einrichten** der
[Kalenderseite](#die-kalenderseite) oder auf der Seite der Integration
(Einstellungen → Geräte & Dienste → Cunning Plan). Auf der Seite der
Integration gibt es zwei Arten von Einträgen: Terminarten und Kalender.

### Terminarten

Eine Terminart gilt für alle Kalender. Beispiele: *Schlaf*, *Schule*,
*Rasenmähen*. Sie hat:

- einen **Namen**, ein **Symbol** und eine **Farbe**, die in der Karte
  erscheinen;
- die Option **Gilt als erledigt, wenn er vorbei ist**: ein geplanter Termin
  dieser Art zählt als erledigt, sobald sein Ende erreicht ist. Das passt für
  Dinge, die niemand meldet (Schule);
- die Option **Alltag**: Termine dieser Art wiederholen sich fast jeden Tag,
  etwa Aufstehen oder Schule. Die Liste der Karte fasst sie pro Tag in einer
  Zeile zusammen, der Monat in einer kleinen Zeile;
- die **Anwesenheit**: wo die Person während eines solchen Termins ist,
  *Abwesend* oder *Zu Hause*, oder nicht gesetzt. Automationen können sie
  lesen; der Kalender selbst tut nichts damit. Ein einzelner Termin kann sie
  übersteuern (siehe [Anwesenheit](#anwesenheit));
- eine Liste von **Feldern**. Jedes Feld hat einen Namen und eine Art: *Text*,
  *Auswahl* (mit Optionen), *Person* oder *Bereich*.

Terminart und Felder bekommen einen **Schlüssel**, der aus dem Namen erzeugt
wird (`mowing`, `area`). Automationen verwenden den Schlüssel. Er ändert sich
nie, auch wenn du die Terminart oder ein Feld umbenennst.

Beispiel: die Terminart *Rasenmähen* mit den Feldern *Fläche* (Auswahl:
`front_lawn`, `back_lawn`) und *Notiz* (Text).

### Kalender

Ein Kalender hat einen Namen, die erlaubten Terminarten (keine Auswahl
heisst alle) und eine Standard-Terminart für Termine, die ohne Terminart
angelegt werden, etwa im Kalender-Bereich von Home Assistant. Jeder Kalender wird zu einer
Kalender-Entität wie `calendar.alex` und erscheint im Kalender-Bereich. Dort
kannst du Termine wie gewohnt verschieben und umbenennen; Terminart, Felder und
Fortschritt bleiben erhalten.

Ein Kalender kann ausserdem eine Person (eine `person`-Entität), eine Farbe und
ein Symbol haben, alle optional. Sie werden im selben Formular gesetzt, auch beim
Import, und an die Karte weitergegeben; ein geleertes Feld wird entfernt.

### Lokalen Kalender importieren

Beim Hinzufügen eines Kalenders **Aus einem lokalen Kalender importieren**
wählen, einen geladenen Kalender auswählen und Name, erlaubte Terminarten und
Standard-Terminart angeben. Alle Termine werden mit Serien, ausgelassenen Tagen,
verschobenen Terminen, Beschreibung, Ort und zusätzlichen Eigenschaften
kopiert. Der lokale Kalender wird nur gelesen und bleibt unverändert. Gibt es
keinen lokalen Kalender, wird die Auswahl nicht angeboten.

### Plan und Fortschritt

Ein Termin ist *geplant*, *laufend*, *erledigt* oder *übersprungen*. Was
wirklich geschah, wird neben dem Plan gespeichert und überschreibt ihn nie:
Eine Nacht, geplant 21:00 – 07:00 und erfasst 21:25 – 06:50, behält beides.

### Die Kalenderseite

Nach der Installation hat die Seitenleiste einen Eintrag **Kalender** (in der
Sprache jedes Benutzers, mit dem eigenen Symbol von Cunning Plan, damit er
sich vom Standardkalender unterscheidet), neben dem Kalender von Home
Assistant. Er öffnet die Karte auf einer ganzen Seite,
für alle Benutzer: zuerst deine Cunning-Plan-Kalender, dann alle anderen
Kalender, die nicht ausgeblendet sind, jeweils nach Namen. Ein anderer
Kalender, der nicht verfügbar ist, fehlt, bis er wieder da ist. Sie öffnet die
Woche, auf dem Telefon die nächsten Tage, und merkt sich auf jedem Gerät die
Ansicht und die ausgeschalteten Kalender.

Die Seite hat die Reiter **Kalender** und **Heute**. Auf einem breiten
Bildschirm stehen Kopf und Inhalt von Heute in der Mitte, höchstens 1240 px
breit; Kalender nutzt die ganze Breite. **Heute** zeigt den Tag des Haushalts
auf einen Blick, von oben nach unten:

- **Ein Statusfeld**: „Heute noch 3 Termine“ und darunter „Als Nächstes:
  Fussball um 16:00, Mia“ (ein Termin mehrerer Personen zählt einmal). Kommt
  nichts mehr, sagt es, was gerade läuft („Jetzt: Klavier, Alex“), oder was
  morgen ansteht („Morgen: 5 Termine“, „Morgen: nichts geplant“). An einem Tag
  ohne Termin ausser Alltag heisst es „Heute keine Termine“; „Heute nichts
  mehr“ steht an einem Tag, der vorbei ist. Kann ein
  Kalender nicht gelesen werden, ist das Feld rot und nennt ihn.
- **Braucht dich**: direkt unter dem Statusfeld, bei jeder Breite, die Frage
  „Hat das stattgefunden?“ für Termine, die vorbei sind und die niemand
  gemeldet hat: geplant, in den letzten 7 Tagen zu Ende gegangen, der neueste
  zuerst, aus Kalendern, die du ändern darfst (nicht Termine von Typen, die
  von selbst als erledigt zählen, nicht Alltag-Typen, nach denen niemand
  gefragt wird, und nicht untypisierte, fremde,
  übersprungene oder laufende). Jede Zeile hat das Bild, den Titel und „Heute,
  12:00 – 13:15“ (oder „Gestern“ oder das Datum). **Hat stattgefunden** beendet
  den Termin zur gezeigten Endzeit und lässt den geplanten Beginn stehen (ein
  ganztägiger Termin wird als erledigt markiert); **Ausgefallen** überspringt
  ihn ohne Grund. Ein Termin mehrerer Personen ist eine Zeile, und die Knöpfe
  gelten für alle, die noch nicht erfasst sind. Ein Tipp auf die Zeile öffnet
  den Termin im Kalender, wo die Zeit geändert werden kann. Die Zeile
  verschwindet, wenn Home Assistant geantwortet hat; schlägt der Aufruf fehl,
  bleibt sie mit der Meldung. Auf dem Telefon sind die Knöpfe zwei runde rechts,
  ein Kreuz und ein Haken. Die Anzahl der Zeilen steht neben „Braucht dich“ und
  auf dem Reiter Heute, auch bei einem anderen offenen Reiter; sie zählt alle
  Zeilen, gezeigt werden aber nur die neuesten fünf, bis du „Alle anzeigen“ tippst. Gibt es keine,
  wird der Block nicht gezeigt; hast du die letzte Zeile beantwortet, bleibt er
  mit „Alles beantwortet“ stehen, bis du den Reiter verlässt.
- **Eine Kachel pro Person**: Kalender mit derselben Person teilen sich eine;
  ein Kalender ohne Person bekommt nur an einem Tag mit Termin eine. Sie zeigt
  den Termin von jetzt in der Farbe des Kalenders, gefüllt, sobald er läuft
  oder gemeldet ist, sonst als Umriss, mit „Seit 13:35 · noch 15 Min.“ (oder
  den geplanten Zeiten) und einem Balken für die vergangene Zeit; ein
  ganztägiger Termin sagt „Bis Freitag“ oder „Ganztägig“. Darunter der nächste
  Termin von heute. Übersprungene Termine sind nie jetzt oder als Nächstes.
- **Morgen**: eine Zeile pro Termin mit Zeit oder „Ganztägig“, dem Symbol des
  Typs, dem Titel und den Bildern; übersprungene sind blass und
  durchgestrichen.

Auf dem Telefon werden die Kacheln zu einer Liste mit der restlichen Zeit als
Pille. Ein Tipp auf einen Termin öffnet ihn im Kalender. Heute zeigt dieselben
Kalender wie Kalender, ohne die auf diesem Gerät ausgeschalteten, und rückt
jede Minute weiter.

**Suchen**: Die Lupe neben den Ansichts-Knöpfen von Kalender öffnet ein
Suchfeld anstelle des Kalenders (`/cunning_plan/calendar/search`; Zurück im
Browser, Esc und der Pfeil schliessen es). Gesucht wird in allen Kalendern,
die die Seite zeigt, auch in ausgeschalteten, von vor einem Jahr bis in einem
Jahr, ab 2 Zeichen. Gross- und Kleinschreibung, Akzente und Umlaute zählen
nicht („zurich“ findet „Zürich“, `ß` ist `ss`), und mehrere Wörter müssen alle
vorkommen: im Titel, Ort, in der Beschreibung, in den Werten der Felder (eine
Person oder ein Bereich mit Namen), im Namen des Typs oder des Kalenders oder
der Person. Die Treffer sehen aus wie die Liste, mit Datum: zuerst was läuft
oder kommt, darunter unter **Vorbei** das Neueste zuerst, je 50 bis **Alle
anzeigen**. Eine Serie steht einmal da, mit ihrem nächsten passenden Termin
(sonst dem letzten) und „wiederholt sich“; ein Termin mehrerer Kalender
einmal. Ein Tipp öffnet den Termin an seinem Tag (sein Kalender wird zuerst
eingeschaltet, wenn er aus war), und Zurück führt zu denselben Treffern. Ein
Kalender, der nicht antwortet, bekommt eine Zeile; die anderen werden
gezeigt. Die Suche liest die Kalender einmal beim Öffnen, Tippen filtert nur.
Karten auf Dashboards haben keine Suche.

![Suche nach «football»: die kommenden Termine mit ihrem Stand, darunter unter «Past» der nicht erfasste (Oberfläche auf Englisch)](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/page-search.png)

**Provisorische Termine**: Ein Termin eines anderen Kalenders, der den Status
`tentative` meldet, wird mit einer **gepunkteten** Linie in seiner Farbe und
ohne Füllung gezeichnet, in jeder Ansicht der Karte und in Heute, auch wenn er
vorbei ist: er gilt nie als „stattgefunden“. Das Wort **Provisorisch** steht im
geöffneten Termin, als kleine Marke in den Zeilen von Liste und Heute und im
zugänglichen Namen von Blöcken, Chips und Monatseinträgen. Ein Termin ohne
Status oder mit `confirmed` sieht aus wie bisher, ebenso die Termine unserer
eigenen Kalender. Ein zusammengelegter Termin ist nur dann als Ganzes
provisorisch, wenn es jeder Kalender meldet; sonst sieht er aus wie bisher, und
im geöffneten Termin sagt die Zeile des provisorischen Kalenders das Wort. Das
ist der Status des *Termins*, wie ihn Google oder eine Local-Calendar-Datei
setzt, nicht dein eigenes „Vielleicht“ auf eine Einladung: Home Assistant gibt
das nicht weiter. Es wird nichts zurückgeschrieben; die Karte zeigt den Status
nur an.

Gibt es **gar keinen Kalender** (eigene, andere und ausgeblendete zählen alle),
zeigen Kalender und Heute statt ihres Inhalts eine erste Seite, ohne „Neuer
Termin“ und ohne Zahl am Reiter: „Noch kein Kalender“ und für Administratoren
die Tasten **Schritt für Schritt** (zum gespeicherten Schritt, sonst zum ersten)
und **Selber einrichten** (speichert, dass die Einrichtung fertig ist, und
öffnet die Übersicht). Wer Einstellungen ändern darf, aber kein Administrator
ist, sieht nur **Selber einrichten**, ohne etwas zu speichern; alle anderen
lesen „Das richtet ein Administrator ein.“ Eine Installation von früher gilt
als eingerichtet: mit Kalendern sieht niemand etwas davon.

**Schritt für Schritt** ist die geführte Einrichtung für Administratoren, in
vier Schritten mit einer Zusammenfassung. Oben in der Übersicht und in den
Schritten zeigt die Wahl **Übersicht | Schritt für Schritt**, wo du bist, und in
den Schritten „Schritt 2 von 4“. Die blosse Adresse `/cunning_plan/setup` öffnet
den gespeicherten Schritt, solange die Einrichtung nicht fertig ist, danach die
Übersicht; `/setup/overview` ist immer die Übersicht. Die Schritte haben die
Adressen `/setup/steps/1` bis `/setup/steps/4` und `/setup/steps/done`; die
Schrittleiste darüber zeigt erledigte (antippen führt zurück), den aktuellen und
die übergangenen. Jeder Schritt hat seine Haupttaste, ab Schritt 2 **Zurück** und
daneben eine schlichte Taste, die nur speichert, dass der Schritt nicht gemacht
wurde. Jeder
Schritt wird gleich gespeichert; du kannst jederzeit aufhören und später
weitermachen.

1. **Personen**: eine Zeile pro Person, die Home Assistant kennt, mit einem
   Ring in einer Farbe (für die Farbe auf das Bild tippen), dem Hinweis
   „bekommt den Kalender «Alex»“ und einem Schalter; wer schon einen Kalender
   hat, ist fest eingeschaltet. Die letzte Zeile, **Einer für alle**, legt einen
   Kalender «Familie» ohne Person an. Die Taste heisst „3 Kalender anlegen“.
2. **Kalender**: die Kalender, die Home Assistant schon hat. Ausgeschaltet
   heisst nur: nicht auf dieser Seite; die Auswahl sagt, wem einer gehört.
3. **Terminarten**: Schule, Schlafen, Klavier, Fussball, Schwimmen, Bibliothek
   und Essen als Vorlagen mit Symbol, Farbe, Alltag und Anwesenheit (Klavier hat
   ein Textfeld „Lehrperson“). Die ersten vier sind an; gibt es schon eine Art,
   starten die anderen aus, und eine mit gleichem Namen ist fest eingeschaltet.
4. **Diese Seite**: der Name in der Seitenleiste, **Den Standardkalender
   ersetzen** und, wenn es einen Benutzer gibt, der kein Administrator ist,
   **Wer sieht die Seite?** mit denselben Zeilen wie auf der eigenen Seite
   (siehe unten). Das alles gilt erst mit **Fertig**; die schlichte Taste,
   Zurück und die Reihe der Schritte senden nichts.

Die Zusammenfassung, **Cunning Plan ist eingerichtet**, sagt zu jedem Schritt,
was eingestellt ist („Kalender, neben dem Standardkalender, alle ausser Alex“,
wenn jemand ausgeschaltet ist), und wie viele Schritte nicht gemacht wurden; **Ändern** oder
**Nachholen** führt zu einem Schritt, **Ersten Termin eintragen** und **Zu
Heute** gehen weiter.

![Die Übersicht von Einrichten: links die Bereiche Terminarten, Kalender und Personen, verknüpfte Termine und Alltag, rechts der Kasten zur Seite selbst (Oberfläche auf Englisch)](https://raw.githubusercontent.com/chriguschneider/hass-cunning-plan/master/docs/images/page-setup.png)

Der letzte Reiter, **Einrichten**, ist für alle da, die die Einstellungen
ändern dürfen (siehe unten), und hat eine eigene Adresse,
`/cunning_plan/setup`. Er beginnt in jeder Breite mit einer **Übersicht**:
dem Kasten **Bereiche**, eine Zeile pro Bereich mit Symbol, Name, einer grauen
Zeile über das Eingestellte und einem Pfeil, und dem Kasten **Diese Seite** mit
einer Zeile pro Einstellung. Ein Tipp öffnet den Bereich als eigene Seite unter
dem Kopf, mit einem Pfeil zurück und dem Namen des Bereichs; „Zurück“ des
Browsers führt zur Übersicht. Die Adressen sind `/setup` und `/setup/overview`
für die Übersicht und `/setup/types`, `/setup/calendars`, `/setup/links`,
`/setup/routine` und `/setup/name` für die Seiten (das alte `/setup/page` zeigt
die Übersicht). Die Bereiche:

- **Terminarten**: eine Liste, die nur weiterführt, und eine Seite pro Art,
  auf jeder Breite gleich. Jede Seite hat ihre eigene Adresse und beginnt mit
  einem Pfeil zurück zur Seite darüber: `/setup/types` die Liste,
  `/setup/types/new`, `/setup/types/<key>` eine Art,
  `/setup/types/<key>/looks`, `/setup/types/<key>/field/new` und
  `/setup/types/<key>/field/<field key>`. Eine Adresse, die keine Art und kein
  Feld nennt, zeigt die Liste.
  - Die **Liste** hat eine Zeile pro Art: ihr Symbol in Weiss auf einem runden
    Abzeichen in ihrer Farbe, ihr Name, darunter in Grau „Alltag · Fach · Raum
    · unterwegs“ (der Alltag, wenn er an ist, die Felder, und unterwegs oder
    zuhause; „Keine Felder“, wenn nichts davon zutrifft) und ein Pfeil. Unter
    den Zeilen **Terminart hinzufügen**.
  - **Eine Art** hat im ersten Kasten eine Zeile **Name, Symbol und Farbe**,
    die dorthin führt, dann **Alltag** („In Monat und Liste zusammengefasst,
    nie in „Braucht dich“ nachgefragt“), **Erledigt, wenn es vorbei ist**
    („Niemand muss es bestätigen“) und **Anwesenheit** (unterwegs, sagt nichts
    oder zuhause). Der Kasten **Felder** listet die Felder (Name und Art, jedes
    führt zu seiner Seite) mit **Feld hinzufügen**. Den Kasten **Erlaubt in**
    gibt es nur, wenn Kalender ihre Arten beschränken: ein Schalter pro solchem
    Kalender (ein Kalender, den du nicht ändern darfst, wird gezeigt, ist aber
    ausgegraut). Administratoren sehen zudem am Ende der Seite **Terminart
    löschen**.
  - **Eine Terminart löschen** fragt vorher: Die Frage nennt die Art, ein Satz
    sagt, wie viele Termine sie haben und dass sich das nicht rückgängig
    machen lässt; die Knöpfe heissen **Behalten** und **Terminart löschen**.
    Ist die Art die einzige erlaubte Art eines Kalenders, nennt die Frage
    diesen Kalender: Dort lässt sich keine Terminart wählen, bis du eine andere
    erlaubst. Die Termine bleiben mit Titel und Feldwerten, verlieren aber
    Name, Symbol, Farbe und Regeln der Art: Die Karte zeigt den Schlüssel der
    Art statt des Namens, mit einem Fragezeichen-Symbol und ohne Farbe, Felder
    zeigen ihre Schlüssel. Tagesablauf, Anwesenheit und „Fertig, wenn er
    vorbei ist“ gelten nicht mehr; ein vergangener geplanter Termin einer
    solchen Art gilt also wieder als nicht erfasst. Eine neue Art mit demselben
    Namen bekommt denselben Schlüssel, und die Termine gehören wieder zu ihr.
    Danach zeigt die Liste „Gelöscht“.
  - Die Einstellungen einer Art wirken sofort: ein Tipp bewegt den Schalter,
    sendet eine Änderung mit nur dem, was sich geändert hat, wartet auf das
    Neuladen und sagt „Gespeichert“; lehnt der Server ab, geht das
    Bedienelement zurück und seine Meldung erscheint. Einen Kalender
    einschalten sendet `cunning_plan/type/save`, ausschalten
    `cunning_plan/calendar/save`. Die letzte Art eines Kalenders und die
    Standardart eines Kalenders lassen sich nicht herausnehmen.
  - **Name, Symbol und Farbe** und **Neue Terminart** sind Formulare: der Name,
    die Symbolauswahl und die Farben, bei einer neuen Art zudem Erlaubt in
    (alle an) und der Hinweis, dass Felder und der Rest nach dem Speichern
    eingestellt werden. Vor **Speichern** wird nichts gespeichert; eine neue
    Art öffnet danach ihre Seite.
  - Ein **Feld** ist ebenfalls ein Formular: sein Name (ein gespeichertes Feld
    zeigt „Schlüssel für Automationen: teacher“; der Schlüssel ändert sich nie),
    seine Art (Text, Auswahl, Person oder Bereich) und bei einer Auswahl die
    Optionen, eine pro Zeile. Ein gespeichertes Feld hat zudem
    **Reihenfolge** (nach oben oder unten, sofort gespeichert) und **Feld
    entfernen**, das vorher nachfragt; Termine behalten ihre Werte.
  - Ein Formular mit ungespeicherten Änderungen fragt, bevor der Pfeil zurück,
    Abbrechen, ein anderer Tab oder „Zurück“ des Browsers es verwirft. Ein
    Fehler des Servers steht an seinem Feld, die Eingabe bleibt.- **Kalender und Personen** ist eine Liste, die zu einer Seite pro Kalender
  führt, bei jeder Breite gleich, jede mit eigener Adresse
  (`/setup/calendars/<entity_id>`). Die Liste ist ein Kasten: eine Zeile pro
  gezeigtem Kalender in seiner Reihenfolge (das Bild der Person oder das
  Symbol in einem Ring in der Farbe des Kalenders, der Name, in Grau „Person:
  Alex“ oder „Keine Person, nur Symbol“; bei einem fremden Kalender zuerst,
  was er ist und kann, „Google-Kalender, anlegen und löschen“, gelesen aus der
  Plattform und den unterstützten Funktionen der Entität; ein Pfeil), dann
  „Nicht angezeigt“ mit den übrigen, blass, dann **Kalender hinzufügen**.
  Administratoren finden ausserdem **Lokalen Kalender in Home Assistant
  importieren**, das die Seite der Integration öffnet.
  - Die Seite **eines Kalenders** hat **Name, Symbol und Farbe** (bei einem
    fremden Kalender „Name auf der Seite, Symbol und Farbe“), **Person** (eine
    Liste der `person`-Entitäten, oder keine), **Auf der Seite zeigen** und
    **Reihenfolge** (nach oben oder unten, kein Ziehen; nicht an den Enden und
    nicht, solange der Kalender nicht gezeigt wird; ein ausgeblendeter und wieder
    gezeigter Kalender steht wieder an seinem Platz). Eigene Kalender haben
    einen Kasten **Terminarten**: welche erlaubt sind (alle, oder nur
    bestimmte als Chips; die letzte lässt sich nicht ausschalten) und die Art,
    die Termine aus dem Dialog von Home Assistant bekommen. Bei einem fremden
    Kalender sagt ein Hinweis, dass er nicht geändert wird, nur wie diese Seite
    ihn zeigt. Administratoren finden unter einem eigenen Kalender **Kalender
    löschen**, nie unter einem fremden.
  - **Einen Kalender löschen** fragt vorher und sagt, wie viele Termine mit
    ihm verschwinden (oder dass sie sich nicht zählen lassen, weil die Datei
    nicht lesbar ist), dass Automationen und Karten, die ihn nutzen, nicht mehr
    funktionieren, und dass sich das hier nicht rückgängig machen lässt; die
    Knöpfe heissen **Behalten** und **Kalender löschen**. Die Datei des
    Kalenders bleibt in `.storage`, bis die Integration entfernt wird, und wird
    von einem neuen Kalender nicht übernommen. Das Löschen auf der Seite der
    Integration geht weiterhin.
  - Jede Einstellung wirkt sofort: ein Tipp bewegt das Bedienelement, sendet
    eine Änderung mit nur dem Geänderten und sagt „Gespeichert“; lehnt der
    Server ab, geht das Bedienelement zurück und die Meldung steht da. Person
    und Terminarten eines eigenen Kalenders gehen über
    `cunning_plan/calendar/save` (die Integration lädt neu, die Seite wartet),
    Zeigen, die Reihenfolge sowie Person und Aussehen eines fremden Kalenders
    über `cunning_plan/settings/calendars`, ohne Neuladen. Einen Kalender, den
    du nicht steuern darfst, siehst du mit einem Hinweis und gesperrten
    Bedienelementen.
  - **Name, Symbol und Farbe** und **Neuer Kalender** (Name, Person, Symbol,
    Farbe) sind Formulare, gespeichert erst mit **Speichern**; ein neuer
    Kalender zeigt danach die Liste. Ein Formular mit ungespeicherten
    Änderungen fragt, bevor der Pfeil zurück, Abbrechen, ein anderer Tab oder
    „Zurück“ des Browsers es verwirft.- **Verknüpfte Termine** (eine Seite mit einer kleinen Zeile: „Derselbe Termin
  in einem eigenen und in einem anderen Kalender, gesucht in den nächsten 30
  Tagen.“): liest die nächsten 30 Tage aller Kalender, wenn die
  Übersicht oder diese Seite gezeigt wird (einmal für beide, nicht für die
  anderen Seiten), und zeigt zweierlei.
  Oben, wenn es etwas zu fragen gibt, ein Kasten in der Farbe für Hinweise
  (Orange zu 20 %) mit einem Ausrufezeichen neben der Überschrift **Derselbe
  Termin?** und immer einer Frage, bei mehreren „1 von 3“: ein Termin von uns
  und einer eines anderen Kalenders mit genau der gleichen Zeit und einem
  anderen Titel, weder verknüpft noch als „nicht derselbe“ gemerkt, beide Titel
  in Anführungszeichen mit Kalender, Tag und Zeit. **Verknüpfen**
  (`link_event`) verknüpft das Paar, **Nicht derselbe** (`keep_apart`) hört
  auf, danach zu fragen; dann folgt die nächste Frage. Ein fehlgeschlagener
  Aufruf lässt die Frage stehen und sagt unter den Knöpfen, warum. Welche
  Termine passen, bestimmt `linkOffers`, die Regel des geöffneten Termins, nicht
  ein zweites Mal geschrieben; eine Serie wird einmal gefragt, und Termine einer
  Art mit „Alltag“ werden nicht gefragt. Gefragt wird nur bei Kalendern, die du
  steuern darfst. Darunter eine Zeile pro Verknüpfung, eine Serie einmal und
  eine Verknüpfung zweier eigener Kalender einmal: die Bilder beider Kalender
  übereinander, der Titel unseres Termins, darunter in Grau `Gleich wie „Tanzen
  Alex“` (der Titel im anderen Kalender) und rechts eine Kette. Ein Tipp auf die
  Kette fragt „Trennen? Unser Termin behält seine letzten Zeiten.“ und ruft
  dann `unlink_event` auf. Ist der andere Termin weg, sagt die Zeile es. Gibt es
  nichts zu zeigen: „Keine verknüpften Termine“. Der geöffnete Termin im
  Kalender bietet weiterhin an, ein als „nicht derselbe“ gemerktes Paar zu
  verknüpfen: das ist der Weg zurück.
- **Alltag**: „Das wiederholt sich fast jeden Tag. Monat und Liste fassen es
  in einer Zeile zusammen.“ Eine Zeile pro Typ mit seinem Symbol auf einem
  runden Abzeichen in seiner Farbe, seinem Namen und einem Schalter. Ein
  Schalter bewegt sich sofort und springt mit der Meldung des Servers zurück,
  wenn dieser ablehnt; danach steht „Gespeichert“. Nach einer Änderung lädt die Integration neu; der
  Reiter behält seinen Inhalt und wartet, bis die Kalender zurück sind.

Die Zeilen der Übersicht: „6 Arten, davon 2 Alltag“; „7 Kalender für 4
Personen, 1 nicht angezeigt“ (Teile mit 0 entfallen); „2 verknüpft, 2 Fragen
offen“ oder „Keine verknüpften Termine“ (bis die Termine gelesen sind: „Gleiche
Termine in mehreren Kalendern“); und die Namen der Arten mit Alltag, „Schule
und Schlafen“, oder „Keine“.

**Diese Seite** hat diese Zeilen, in dieser Reihenfolge; jede wirkt sofort und
wird von „Gespeichert“ unter dem Kasten gefolgt, eine Ablehnung von ihrem
Grund:

- **In der Seitenleiste zeigen** (Schalter; ist er aus, sagt ein Hinweis, dass
  die Seite unter `/cunning_plan` bleibt und dass es den Schalter auch in Home
  Assistant gibt).
- **Wer die Seite sieht** (nur Administratoren): „Alle“, „Alle ausser Alex und
  Sam“, „Alle ausser 3“ oder „Nur Admins“ und ein Pfeil zur eigenen Seite
  (siehe [Wer die Seite sieht](#wer-die-seite-sieht)).
- **Name in der Seitenleiste**: der Name oder „Kalender“ und ein Pfeil zu einem
  eigenen Formular. Vor **Speichern** wird nichts gespeichert; Speichern geht
  zurück zur Übersicht und speichert dann; leer heisst „Kalender“ in der
  Sprache jedes Benutzers. Abbrechen und der Pfeil zurück fragen, bevor sie
  einen geänderten Namen verwerfen.
- **Den Standardkalender ersetzen** (Schalter, nur mit eingeschalteter
  Seitenleiste). Die Seite öffnet sich unter `/calendar`; der bisherige bleibt
  unter `/cunning-plan-standard`. Wird dies oder die Seitenleiste
  ausgeschaltet, während die Seite unter `/calendar` offen ist, geht sie zuerst
  nach `/cunning_plan/setup`.
- **Öffnet mit** Kalender oder Heute.
- **Wer die Einstellungen ändern darf**: Admins oder Alle (alle, die Termine
  ändern dürfen).
- **Mehr in Home Assistant** (nur Administratoren): die Seite der Integration,
  zum Importieren.
- **Ich verstehe keinen Humor**, immer zuletzt.

Seitenleiste, Ersetzen und „Wer“ kann nur ein Administrator ändern; für andere
werden sie gezeigt, sind aber ausgegraut.

Der Server entscheidet über die Rechte; wird dir das Recht entzogen, während
der Reiter offen ist, sagt das der nächste Speichervorgang und der Reiter
verschwindet.

### Wer die Seite sieht

Ein Administrator kann die Seite einzelnen Benutzern vorenthalten, etwa einem
Kind. Die Seite **Wer die Seite sieht** (`/cunning_plan/setup/who`) hat eine
Zeile pro Benutzer: den ersten Buchstaben in der Farbe des eigenen Kalenders
(grau ohne einen); Administratoren mit „immer“ und ohne Schalter, denn sie sehen
die Seite immer; alle anderen mit einem Schalter, der sofort gespeichert wird.
Bei einem ausgeschalteten Benutzer, dessen Browser seither nicht offen war,
steht „Noch in der Seitenleiste: Das ändert sich, wenn diese Person Home
Assistant das nächste Mal öffnet.“ Die Schalter gehen auch, wenn „In der
Seitenleiste zeigen“ aus ist.

Was der Schalter für einen ausgeschalteten Benutzer tut:

- Der Eintrag der Seite verschwindet aus seiner Seitenleiste (einmal; mit
  „Seitenleiste bearbeiten“ holt er ihn zurück, und er kommt wieder, wenn er
  wieder eingeschaltet, die Integration deaktiviert oder entfernt wird).
- `/cunning_plan` zeigt nur „Diese Seite ist für dich nicht eingeschaltet.“ und
  **Kalender öffnen**. Ist „Den Standardkalender ersetzen“ an, bleibt sein
  einziger Kalender-Eintrag (mit Name und Symbol der Seite), und `/calendar`
  führt weiter zum bisherigen Kalender unter `/cunning-plan-standard`; ist es
  aus, sieht er den Kalender von Home Assistant wie immer.
- Die Befehle der Seite, die Einstellungen, Kalender oder Arten ändern, lehnen
  ihn ab. Bis der Server geantwortet hat, sieht ein Benutzer, der kein
  Administrator ist, nur den Kopf der Seite, nie den Kalender.

Was er **nicht** schützt: Karten auf Dashboards bleiben genau, wie sie sind,
ebenso das, was Home Assistant dieser Person in den Kalendern selbst zu sehen
und zu ändern erlaubt (die Kalender-Entitäten, die Aktionen `cunning_plan.*`,
der Kalender von Home Assistant und seine Dialoge).

### Humor

Die Seite setzt hinter ein paar nüchterne Aussagen einen kurzen Ausdruck; die
Aussage steht immer auch da:

| Wo | Ausdruck |
|---|---|
| „Heute noch 3 Termine“ | Ein schlauer Plan |
| „Heute keine Termine“ | Hakuna Matata |
| „Zwei Termine gleichzeitig“ | Zeitumkehrer nötig |
| Der erste noch kommende Termin, der heute dazugekommen ist, in der Kachel seiner Person | Niemand erwartet die spanische Inquisition |
| „Alles beantwortet“ bei „Braucht dich“ | Ein Plan, der funktioniert |
| Die Alltagszeile von heute in der Liste im Kalender | Und täglich grüsst das Murmeltier |

Eine Überschneidung ist mindestens eine gemeinsame Minute zwischen jetzt und dem
Ende von heute; ganztägige, übersprungene und erledigte Termine, Alltag,
Kalender ohne Person und als einer gezeigte Termine zählen nicht. Karten auf
Dashboards, Knöpfe, Fehler und Entitäten haben nie einen Ausdruck.

Zwei Dinge von Heute sind nüchterne Aussagen, mit oder ohne Humor:

- **Zwei Termine einer Person gleichzeitig**: Das Statusfeld sagt „Zwei Termine
  gleichzeitig“ (bei mehreren Paaren „3 Mal zwei Termine gleichzeitig“) und
  darunter Person, Uhrzeit und Titel des nächsten, z. B. „Mia, 16:30: Football
  und Piano“. Es steht nach „Ein Kalender kann nicht gelesen werden“ und vor
  dem üblichen Satz.
- **Heute dazugekommen**: Ein noch kommender Termin, der heute in einen Kalender
  der Integration aufgenommen wurde, trägt ein kleines graues „Heute neu
  dazugekommen“ bei „Als Nächstes“ in der Kachel der Person und in der
  schmalen Liste. Fremde Kalender und Termine ohne verlässliches Datum (zweimal
  geänderter Termin, einzeln geänderter Termin einer Serie, alte Datei) sind
  nie neu. `get_events` und die Termine der Kalenderseite tragen es als
  `created` (UTC), `null` wo es nicht bekannt ist.

Die letzte Einstellung unter **Diese Seite**, **Ich verstehe keinen Humor** („Nur
klare Worte.“), nimmt alle Ausdrücke weg. Sie ist am
Anfang aus, liegt für den ganzen Haushalt auf dem Server und gilt sofort; andere
offene Browser-Tabs folgen, wenn sie neu geladen werden.

**Konfigurieren** auf der Seite der Integration hat drei Einstellungen dafür:

- **In der Seitenleiste zeigen**: standardmässig an. Aus verschwindet nur der
  Eintrag in der Seitenleiste: Die Seite bleibt unter `/cunning_plan`, wer sie
  offen hat, behält sie.
- **Name in der Seitenleiste**: leer heisst „Kalender“ in der Sprache jedes
  Benutzers; alles andere wird so gezeigt, wie du es tippst. Der Kopf der
  Seite heisst weiterhin „Cunning Plan“.
- **Den Standardkalender ersetzen**: standardmässig aus. Ist es an, nimmt die
  Seite den Platz von Home Assistants **Kalender** in der Seitenleiste ein und
  öffnet sich unter `/calendar`, mit dem Namen und Symbol von oben; „Mehr
  anzeigen“ im Dialog eines Kalenders und jeder Link auf `/calendar` (auch
  `/calendar/today`) öffnen dann sie. Ihr eigener Eintrag verschwindet aus der
  Seitenleiste, die Adresse `/cunning_plan` funktioniert weiter. Der
  Standardkalender bleibt unter `/cunning-plan-standard` erreichbar, ohne
  Eintrag in der Seitenleiste. Ersetzt wird nur die Seite: Kalender-Entitäten,
  Auslöser, Aktionen und die Dialoge von Home Assistant bleiben, wie sie sind.
  Wer „Kalender“ in seiner Seitenleiste ausgeblendet hat, sieht auch die Seite
  dort nicht; im eigenen Profil, wo die Einträge der Seitenleiste geordnet
  und ausgeblendet werden, lässt sie sich wieder einblenden. Zurück zur
  Standardseite geht es, indem du den Schalter ausschaltest, „In der
  Seitenleiste zeigen“ ausschaltest oder die Integration deaktivierst oder
  entfernst: Der Standardkalender kommt genau so, wie er war, zurück nach
  `/calendar`. Solange „In der Seitenleiste zeigen“ aus ist, bleibt der
  Schalter gespeichert, hat aber keine Wirkung; wieder eingeschaltet, ersetzt
  die Seite den Standardkalender wieder. Hat Home Assistant in dem Moment keine Standardkalenderseite, wird
  eine Warnung geloggt und die Seite bleibt unter `/cunning_plan`.

Alles gilt sofort, ohne dass die Kalender neu geladen werden. Bei einem neuen
Namen, und wenn die Seite nach `/calendar` oder zurück wechselt, wird eine
offene Seite neu aufgebaut, speichere also zuerst einen Termin, den du dort
gerade bearbeitest. Ein Name, den ein Administrator dem Eintrag in
Home Assistant selbst gegeben hat (`frontend/update_panel`), geht dieser
Einstellung vor.

## Die Karte

Die Karte im Karten-Auswahldialog ("Cunning Plan") hinzufügen oder in YAML:

```yaml
type: custom:cunning-plan-card
entities:
  - calendar.alex
  - entity: calendar.family_google
    person: person.sam
    color: "#ff9800"
    icon: mdi:google
    name: Sam
title: Alex und Sam
color_by: calendar
panel: auto
look: home-assistant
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
| `entities` | Die anzuzeigenden Kalender, als Entitäts-IDs oder als `{entity, person, color, icon, name}`. Pflicht. |
| `title` | Titel der Karte. Optional. |
| `color_by` | `type` (Farbe der Terminart) oder `calendar` (Farbe des Kalenders). Standard `type` mit einem Kalender, `calendar` mit mehreren. |
| `panel` | `auto` (die Leiste mit heute, nächstem Termin, kleinem Monat und den Kalendern) oder `off`. Standard `off` mit einem Kalender, `auto` mit mehreren. |
| `look` | `home-assistant` (folgt `ha-card` und dem Theme) oder `bubble` (kein Kartenrand, grosser Radius, Pillen, runde Symbole, ein Blatt mit grossen oberen Ecken). Bubble Card wird nicht gebraucht; setzt es `--bubble-*`-Variablen, folgen Hintergrund und Radius ihnen. Nur der Stil ändert sich. Standard `home-assistant`. |
| `days_back` | Tage vor heute in der Liste. Standard 1. |
| `days_ahead` | Tage nach heute in der Liste. Standard 7. |
| `types` | Schlüssel der anzuzeigenden Terminarten. Leer zeigt alle. |
| `views` | Die angebotenen Ansichten, in dieser Reihenfolge: `month`, `week`, `days`, `day`, `list`. Standard: alle fünf. |
| `default_view` | Die zuerst gezeigte Ansicht. Standard: `list`, oder die erste aus `views`, wenn `list` fehlt. |
| `days_count` | Wie viele Tage die Ansicht `days` zeigt, 2 bis 7. Standard 3. |

Die Karte hat fünf Ansichten, umgeschaltet mit den Knöpfen über den
Terminen (ausgeblendet, wenn nur eine Ansicht angeboten wird):

- **Monat**: ganze Wochen, lesbar, ohne etwas zu öffnen. Jeder Tag hat
  seine Termine als Zeilen mit Beginn und Titel auf der Farbe des Termins
  (ein Streifen pro Person, wenn mehrere ihn teilen) und "+2 weitere" für
  das, was nicht Platz hat. Ganztägige Termine über zwei Tage oder mehr sind
  ein Balken pro Woche über ihre Tage, mit Symbol und Titel, über den
  Zeilen; mehrere gleichzeitig liegen untereinander, und jeder Tag dieser
  Woche hält Platz für sie frei. Termine von Terminarten mit *Alltag*
  bekommen keine Zeile: unter den Zeilen stehen bis zu drei ihrer Symbole
  und "Alltag", einmal pro Tag. Auf einer schmalen Karte werden Zeilen und
  Balken zu dünnen farbigen Balken, höchstens drei pro Tag, ohne Alltag.

  **Tag wählen.** Antippen eines Tages wählt ihn und markiert ihn mit einem
  Ring; am Anfang ist heute gewählt, und ein anderer Monat beginnt ohne Wahl
  (heute, wenn er es enthält, sonst sein 1.). Die Tage sind Knöpfe, auch für
  die Tastatur. In einer Karte ab 900 px mit Leiste nimmt ein gewählter Tag
  den Platz der Leiste ein: seine Überschrift, alle Termine des Tages mit
  Zeit, Farbe, Symbol, Titel und Bildern (auch die des Alltags) und "Termin
  hinzufügen" für diesen Tag. Antippen eines Termins öffnet ihn dort und
  markiert seine Zeile; Zurück führt zum Tag und von dort zu heute und dem
  nächsten Termin. Sonst (schmale Karte, `panel: off`, ein Kalender) steht
  der gewählte Tag unter dem Monat, mit den Zeilen der Liste. Antippen der
  Überschrift des Tages öffnet die Tagesansicht, wenn `views` sie enthält.
- **Woche**: ein Zeitraster über sieben Tage von 0 bis 24 Uhr, der ganze
  Tag auf einmal. Jeder Termin ist ein Block in der Farbe seiner Terminart;
  überlappende Termine teilen sich die Spalte, eine Nacht erscheint in
  beiden Tagen, ganztägige Termine stehen in einer Zeile darüber, und eine
  Linie zeigt die aktuelle Zeit. Ein ganztägiger Termin über zwei Tage oder
  mehr ist ein Balken über seine Tage, mit den Bildern und dem Titel am
  Anfang und einem Pfeil, wo er vor oder nach den gezeigten Tagen
  weitergeht; Balken, die sich nicht berühren, teilen sich eine Zeile.
  Antippen eines Tageskopfs öffnet die Tagesansicht. Mit einer Leiste (mehrere Kalender) ist das Raster höher und
  scrollt in der Karte, neben der Leiste 48 px pro Stunde mit 15 sichtbaren
  Stunden, sonst 34 px mit 14 Stunden: Es öffnet bei 06:00 und bleibt danach
  dort, wohin du gescrollt hast, auch in einer anderen Ansicht oder Periode.
  Die Tagesköpfe und die ganztägige Zeile bleiben darüber stehen, die Achse
  hat alle 2 Stunden eine Beschriftung, ein Block zeigt seine Zeit unter dem
  Titel (nur den Beginn, wenn er schmal ist) und seine Bilder gestapelt
  unten rechts, nie über dem Text. Eine Karte mit einem Kalender oder
  `panel: off` zeigt den ganzen Tag weiter in 480 px.
- **Nächste Tage** (Knopf "3"): dasselbe Raster über `days_count` Tage ab
  heute, nicht ab dem ersten Wochentag; an einem Freitag also Freitag bis
  Sonntag. Auf dem Handy besser lesbar als sieben Spalten. Um Mitternacht
  rückt sie mit heute weiter, ausser du hast woandershin geblättert.
- **Tag**: dasselbe Raster für einen Tag.
- **Liste**: der Verlauf nach Tagen, `days_back` vor und `days_ahead` nach
  dem gezeigten Tag, die Überschrift von heute in der Akzentfarbe. Jeder
  Termin ist eine Zeile: das Symbol seiner Terminart auf einem runden
  Abzeichen in der Farbe des Termins (ein Streifen pro Person, wenn mehrere
  ihn teilen), Titel, Zeit, der Ort oder sonst das erste Feld mit einem
  Wert, der Stand und, bei mehreren Kalendern, die Bilder. Fand er zu einer
  anderen Zeit statt als geplant (ab 5 Minuten), steht "geplant 17:00 –
  18:30" in einer zweiten Farbe neben der tatsächlichen Zeit. Auf einer
  schmalen Karte steht der Ort in einer eigenen Zeile und der Stand in
  Worten entfällt; die Beschriftung der Zeile nennt ihn trotzdem.

  **Alltag.** Termine von Terminarten mit *Alltag* sind eine Zeile zuoberst
  in ihrem Tag: bis zu vier Symbole der Terminarten, "Alltag", der erste
  Beginn jeder Terminart und die Zahl der Termine. Antippen öffnet sie und
  zeigt deren Zeilen, nochmaliges Antippen schliesst sie. Welche Tage offen
  sind, merkt sich die Karte nur, solange sie gezeigt wird. Ein Tag mit nur
  einem solchen Termin zeigt ihn als normale Zeile.

**Mehrere Kalender.** `entities` kann jeden Kalender nennen, auch einen,
der nicht zu Cunning Plan gehört, etwa Google; was du dort ändern kannst, steht unten
bei *Geöffneter Termin* und *Neuer Termin*. Als Objekt bekommt ein Kalender in der Karte `person`, `color`,
`icon` und `name`, die vor den Einstellungen des Kalenders gelten. Name und
Bild kommen von der Person; ohne Bild steht der erste Buchstabe des Namens,
ohne Person das Symbol (Standard `mdi:home`). Ein Kalender ohne Farbe
bekommt eine aus einer festen Palette, nach seinem Platz in der Liste.

Derselbe Termin mehrerer Kalender erscheint einmal: verknüpfte Termine oder
solche mit gleichem Titel (Gross-/Kleinschreibung und Leerzeichen aussen
zählen nicht), beide ganztägig oder beide mit Zeit, werden ein Block, wenn
Beginn und Ende, die für sie gezeigt werden, auf die Minute gleich sind. Es
zählen die tatsächlichen Zeiten, wo es welche gibt, sonst die geplanten; ein
übersprungener Termin und einer eines fremden Kalenders zählen mit ihrem
Plan. Verschiedene Zeiten stehen getrennt, auch bei verknüpften Terminen;
verschiedene Felder, Beschreibung oder Ort nicht. Ein mit einem fremden
Kalender verknüpfter Termin nimmt dessen Kopie immer mit. Ein solcher Block
hat einen schrägen Streifen pro Person in der Reihenfolge von `entities`
(ein fremder Kalender ohne Person fügt nur sein Symbol hinzu), die Bilder
unten rechts und die Terminart als Symbol vor dem Titel; seine Beschriftung
nennt die Personen. Die Tagesansicht ist eine Fläche wie ein Tag der Woche,
überlappende Termine nebeneinander.

**Geplant ist eine Umrandung, geschehen ist gefüllt.** In jeder Ansicht,
auch mit einem Kalender, ist ein Termin eine Umrandung, bis er stattfindet:
ein 2 px breiter Rand in seiner Farbe um eine blasse Tönung davon, mit der
Textfarbe des Themes (mit mehreren Personen dieselben Bänder). Er füllt
sich, sobald er läuft oder als erledigt erfasst ist; eine Terminart, die
nach dem Ende als erledigt gilt, füllt sich zum Ende. Ein Termin, den
niemand meldet (fremder Kalender, Termin ohne Art), ist bis zu seinem Ende
eine Umrandung und danach gefüllt. Ein vorbeigegangener, nie gemeldeter
Termin und ein übersprungener bleiben Umrandungen, der übersprungene
verblasst und durchgestrichen. Ein zusammengeführter Termin ist gefüllt,
wenn jedes nicht übersprungene Mitglied gefüllt ist; durchgestrichen ist er
nur, wenn alle übersprungen sind, und eine einzelne übersprungene Person
erscheint als verblasstes Bild. Beschriftung und Titel jedes Blocks nennen
den Zustand ebenfalls, die Form ist nie der einzige Hinweis. Liste, Zeilen
und Balken des Monats und der Termin, der in der Leiste gerade läuft,
folgen derselben Regel; die kleinen Symbole des Tagesablaufs nicht.

**Leiste.** Mit mehreren Kalendern (oder `panel: auto`) hat die Karte eine
Leiste. Sie zeigt den Termin, der gerade läuft oder als Nächstes kommt, auch
über den gezeigten Zeitraum hinaus (bis 7 Tage voraus; ganztägige,
übersprungene und erledigte Termine zählen nicht), einen kleinen Monat mit
heute und den gezeigten Tagen markiert, und jeden Kalender mit Bild, Name
und Schalter. Antippen eines Tages im kleinen Monat zeigt diesen Tag in der
aktuellen Ansicht; die Monatsansicht hat keinen kleinen Monat. Ein
ausgeschalteter Kalender verschwindet aus jeder Ansicht, auch aus
zusammengeführten Terminen; die Wahl gilt, bis die Seite neu geladen wird,
nichts wird gespeichert.

- Ab 900 px Kartenbreite ist die Leiste eine Spalte links, mit dem heutigen
  Datum oben und "Termin hinzufügen" unten. Daneben eine Zeile: der gezeigte
  Zeitraum in grosser Schrift, "Zurück", "Heute", "Weiter" und am rechten
  Rand die Ansichten als Symbole (in der Reihenfolge von `views`); passen
  sie nicht, rücken sie in eine zweite Zeile.
- In einer schmaleren Karte stehen in der ersten Zeile der Name des
  gezeigten Zeitraums, "Zurück", "Heute" und "Weiter". Darunter die Bilder
  (eines antippen schaltet diesen Kalender aus oder ein) und der nächste
  Termin, dann die Ansichten als Symbole in einer Zeile gleich breiter
  Knöpfe. Antippen des Namens des gezeigten Zeitraums öffnet den kleinen
  Monat und die ganze Liste der Schalter, nochmaliges Antippen schliesst
  sie. Unter 350 px und bei Tagen über den Jahreswechsel lässt der Name das
  Jahr weg. Für Personen, die Termine anlegen dürfen, schwebt unten rechts
  ein **+** mit abgerundeten Ecken und bleibt beim Scrollen sichtbar; es
  tut, was "Termin hinzufügen" tut, ist versteckt, solange ein Termin, der
  neue Termin oder ein Dialog offen ist, und die Karte lässt am Ende Platz,
  damit sich der letzte Termin unter ihm hervorscrollen lässt.

Die Ansichten sind in jeder Karte ein Kalenderblatt mit der Zahl der Tage
(1 bis 7 für Tag, *n* Tage und Woche; 31 für Monat, Linien für
Liste). Jeder Knopf heisst in Worten (Tag, 3 Tage, Woche, Monat, Liste),
für Screenreader und als Hinweistext. Eine Karte mit einem Kalender oder
`panel: off` behält ihre Knopfzeile und den Knopf "Termin hinzufügen" unter
dem Kalender.

Die Breite der Karte entscheidet, nicht die des Bildschirms, und sie folgt
einer Änderung sofort.

Die Woche beginnt mit dem ersten Wochentag aus deinem Home-Assistant-Profil.
"Zurück", "Heute" und "Weiter" springen um einen Monat, eine Woche,
`days_count` Tage, einen Tag oder die Länge der Liste. Beim Wechsel zu den
nächsten Tagen beginnt die Ansicht heute, wenn der vorher gezeigte Zeitraum
heute enthält, sonst an seinem ersten Tag (dem 1. bei einem Monat). Die gewählte Ansicht und der Tag bleiben,
wenn sich der Kalender ändert.

**Geöffneter Termin.** Antippen eines Termins zeigt ihn; bearbeitet wird er
erst auf Wunsch. In einer Karte ab 900 px mit Leiste nimmt der Termin den
Platz der Leiste ein, mit einem Zurück-Knopf, und ein Ring markiert ihn im
Kalender. Sonst, auch in einer Karte mit einem Kalender, öffnet er sich als
Blatt von unten. Escape, der Zurück-Knopf und Antippen neben dem Blatt
schliessen ihn. Von oben nach unten, was leer ist, fehlt:

- Titel mit dem Symbol der Terminart, Datum und Zeit in einem Block, gemalt
  wie der Termin im Kalender: Bänder bei mehreren Personen, eine Umrandung,
  solange er geplant ist, gefüllt, sobald er stattgefunden hat. Ein Termin
  eines fremden Kalenders allein nennt seinen Kalender unter der Zeit.
- Ein übersprungener Termin sagt das mit seinem Grund ganz oben; bei
  mehreren Personen nur, wenn alle ihn übersprungen haben.
- Weichen die tatsächlichen Zeiten 5 Minuten oder mehr vom Plan ab: beide,
  der Unterschied in Worten und zwei Balken auf einer Skala.
- Was alle Personen teilen, einmal: Wiederholung, Ort, Felder, Beschreibung
  und Stand. Eine übersprungene Person zählt für den Stand der anderen nicht.
  `http://`- und `https://`-Adressen in Ort, Beschreibung und
  Textfeldern sind Links, die in einem neuen Tab öffnen; lange werden in der
  Anzeige gekürzt.
- Bei mehreren Personen eine Zeile pro Person mit Bild, Name und nur dem,
  was von den anderen abweicht (eigener Titel, geplante Zeit, Felder,
  Beschreibung). Geschlossen zeigt die Zeile das Erste davon in einer Zeile
  (bei einem Text aus mehreren Zeilen dessen erste Zeile). Eine
  übersprungene Person hat den Chip "Übersprungen". Antippen der Zeile zeigt
  alles mit Bezeichnung, vollem Text, Zeilenumbrüchen und Links, den Grund
  und "Bearbeiten" (und "Überspringen rückgängig") für diese Person allein.
- Ein fremder Termin, mit dem der Termin einer Person verknüpft ist, wird
  nicht verglichen: Seine Zeile zeigt seinen eigenen Titel, wenn er abweicht,
  und "Verknüpft mit …", und öffnet sich nur für eine eigene Beschreibung.
- Verknüpfungen: "Verknüpft mit …" mit "Verknüpfung lösen". Hat ein anderer
  gezeigter Kalender einen Termin zur genau gleichen geplanten Zeit unter
  einem anderen Titel und ist keiner der beiden verknüpft, fragt die Karte
  "Derselbe Termin?" und bietet "Verknüpfen" an; ein Vorkommen einer Serie
  verknüpft die ganze Serie.
- Die Aktionen, soweit der Termin sie zulässt: "Bearbeiten", "Jetzt
  starten", "Jetzt beenden", "Überspringen", "Überspringen rückgängig"
  (zurück auf geplant) und "Löschen". Zwei stehen als Knöpfe da, der Rest
  hinter "⋯"; bei einem übersprungenen Termin kommt "Überspringen
  rückgängig" zuerst. Bei mehreren Personen wirken sie auf alle
  ("Bearbeiten für alle"): ein Aufruf pro Kalender, Starten und Beenden mit
  derselben Zeit. Scheitert ein Kalender, nennt die Karte ihn; die anderen
  bleiben erledigt.
- **Löschen in einem fremden Kalender** (etwa Google): Ein geöffneter Termin
  eines fremden Kalenders hat "Löschen", wenn du den Kalender steuern darfst
  und er das Löschen unterstützt. Die Karte fragt zuerst und nennt den
  Kalender; bei einer Serie wählst du nur diesen, diesen und alle folgenden
  oder alle. Sie nutzt Home Assistants eigenes `calendar/event/delete`, und
  nichts von uns wird dort geschrieben. Bei einem zusammengeführten Termin
  listet "Löschen für alle" die Kalender, die fremden zuerst ausgeschaltet;
  aus der Zeile einer Person geht nur dieser. Folgt ein Termin von uns dem
  gelöschten, sagt die Karte, dass er bleibt und als übersprungen markiert
  wird. Lehnt der Kalender ab, bleibt der Termin und die Karte zeigt dessen
  Meldung; Google antwortet nur "Der Kalender hat den Termin nicht gelöscht".
- **Bearbeiten in einem fremden Kalender**: Ein geöffneter Termin eines
  fremden Kalenders hat "Bearbeiten", wenn du den Kalender steuern darfst und
  er das Ändern unterstützt (Home Assistants Local Calendar tut das). Google
  nicht: dort steht statt der Schaltfläche die graue Zeile "Google-Termine
  können hier nur angelegt und gelöscht werden", mit dem Namen der Plattform.
  Das Formular hat nur, was ein solcher Kalender kennt: Titel, Beginn, Ende
  oder ganztägig, Ort, Wiederholung und Beschreibung; keine Terminart, keine
  Felder, keine Anwesenheit, keinen Fortschritt. Es nutzt Home Assistants
  eigenes `calendar/event/update`, das den ganzen Termin braucht, darum gehen
  die unveränderten Werte mit. Bei einer Serie wählst du nur diesen oder
  diesen und alle folgenden; "alle" gibt es nicht, weil die Karte den Beginn
  der Serie nicht kennt und ihn auf diesen Termin verschieben würde; eine
  Wiederholung, die das Formular nicht zeigen kann, bleibt
  erhalten. Bei einem zusammengeführten Termin ändert "Bearbeiten für alle"
  nur unsere; der fremde Termin wird in seiner Zeile geändert.

Ein mit einem fremden Kalender verknüpfter Termin zeigt seine Zeiten im
Formular, aber sie kommen aus jenem Kalender und lassen sich dort nicht
ändern; lässt sich jener Kalender ändern, hat der Hinweis "Die Zeiten kommen
aus …" eine Schaltfläche "In … bearbeiten", die das Formular des fremden
Termins öffnet. Ein Termin nur eines fremden Kalenders, der sich nicht ändern
lässt, und jeder Termin für jemanden, der den Kalender nicht ändern darf,
zeigt seine Angaben ohne "Bearbeiten".

**Wiederholen.** Das Formular bietet die Wiederholungen des Dialogs von Home
Assistant, für neue und bestehende Termine, in unseren und in fremden
Kalendern:

- **Wiederholen**: nie, täglich, wöchentlich, monatlich oder jährlich.
- **Alle**: 1 bis 99 Tage, Wochen, Monate oder Jahre.
- **An diesen Tagen** (wöchentlich) oder **Monatlich am**: am Datum („Am
  15.“), am n-ten Wochentag („Am dritten Montag“, für die Tage 1 bis 28) oder
  am letzten Wochentag („Am letzten Montag“, für die letzten sieben Tage eines
  Monats). Die Auswahl kommt vom ersten Tag und folgt ihm, wenn er sich
  ändert. Monatlich am 29. bis 31. lässt Monate ohne diesen Tag aus, jährlich
  am 29. Februar die Jahre ohne ihn; eine graue Zeile sagt das.
- **Ende**: nie, an einem Datum oder nach 1 bis 999 Mal (zuerst 10).

Ein geöffneter Termin sagt seine Wiederholung in einem Satz: „Jeden Monat am
dritten Montag, 10 Mal“, „Alle 2 Wochen am Mo, Do, bis 31. Dezember 2027“.
Eine Regel, die das Formular nicht zeigen kann (etwa `BYSETPOS`, oder ein
Termin, der von seiner Regel weg verschoben wurde), steht als Text da und
bleibt, wie sie ist; ein Speichern, das die Wiederholung nicht anfasst,
schreibt sie nie neu. Einen Termin einer monatlichen Serie auf einen anderen
Tag zu verschieben ist keine neue Wiederholung, darum bleibt „Nur diesen“
angeboten; für die folgenden folgt die Regel dem neuen Tag. Wählst du bei
einem späteren Termin neu monatlich oder jährlich, oder eine neue Anzahl,
gilt das nur für „Diesen und die folgenden“. Bei einer Serie, die nach n Mal
endet, sagt die Frage nach dem Umfang, wie die Zahl gilt: unverändert bleibt
die Summe, die früheren mitgezählt; eine andere Zahl zählt ab diesem Termin.
In einem fremden Kalender bleibt die Summe nur, solange die Wiederholung
unverändert ist; ändert sich etwas daran, zählen die n Mal ab diesem Termin,
und die Karte schickt den Tag des n-ten als letzten Tag, weil ein solcher
Kalender eine Zahl als Summe der ganzen Serie lesen kann. Im schnellen
Formular eines neuen Termins hat die Liste Wiederholen alle fünf Einträge mit
den Vorgaben; alle
n, monatlich am und das Ende stehen unter «Mehr».

**Neuer Termin.** Antippen einer leeren Stelle in der Wochen-, Mehrtages-
oder Tagesansicht beginnt dort einen neuen Termin, zu dieser Zeit auf die
halbe Stunde abgerundet. Antippen eines Termins öffnet nur diesen, und
Scrollen legt nichts an. "Termin hinzufügen" beginnt einen zur nächsten vollen
Stunde, im Monat am gewählten Tag, in den anderen Ansichten am gezeigten Tag.
Der neue Termin öffnet sich dort, wo sich ein geöffneter Termin öffnet: in der
Leiste neben dem Kalender, sonst als Blatt von unten.

- **Wer**: die Cunning-Plan-Kalender, die du ändern darfst; wähle einen oder
  mehrere. Jeder bekommt einen eigenen Termin mit gleichem Titel und gleichen
  Zeiten, darum erscheinen sie als einer. Fremde Kalender wie Google werden
  danach angeboten, wenn du sie ändern darfst und der Kalender das Anlegen von
  Terminen unterstützt; einer wird nie von selbst gewählt, ausser die Karte hat
  keinen anderen. Sind nur solche gewählt, gibt es keine Kacheln für Terminarten
  und keine Felder, und der Titel, der dort nötig ist, steht oben statt unter
  «Mehr». Zusammen mit einem eigenen Kalender gelten Terminart und Felder für
  den eigenen, und die Karte sagt das in einer grauen Zeile («Terminart und
  Felder werden nur in Alex gespeichert»); der Titel ist nötig. Ein fremder
  Kalender bekommt Titel, Zeiten (mit der Zeitzone von Home Assistant), Ort,
  Beschreibung und die Wiederholung über den eigenen Befehl von Home Assistant;
  nichts von uns wird hineingeschrieben, und der neue Termin wird nicht von
  selbst verknüpft. Die Karte zeigt ihn, sobald der Kalender ihn meldet, spätestens
  nach einem weiteren Laden 5 Sekunden später. Scheitert ein Kalender, nennt ihn
  die Karte, und die anderen bleiben angelegt.
- **Was**: eine Kachel pro Terminart, die jeder gewählte Kalender erlaubt, und
  darunter die Felder der Terminart. Wer die Einstellungen der Seite ändern darf
  (Administratoren, oder alle, wenn die Einstellungen es so sagen), sieht
  zusätzlich die Kachel «Neue Terminart»: Name, Symbol und Farbe legen eine
  Terminart an, ohne die Karte zu verlassen. Für jeden gewählten Kalender, der
  seine Terminarten einschränkt, gibt es einen Schalter «Auch für Alex
  erlauben», standardmässig an. Die Karte behält, was du eingegeben hast,
  wartet nach dem Neuladen, bis die Kalender zurück sind, und wählt die neue
  Terminart. Dauert das 15 Sekunden, sagt sie, dass die Terminart erstellt
  wurde und nach dem Neuladen der Seite gewählt werden kann. Bei einem Kalender
  mit ausgeschaltetem Schalter ist die neue Terminart nicht erlaubt; die Karte
  nennt ihn, die Einschränkung bleibt. Felder und
  «gilt als erledigt, wenn er vorbei ist» stellst du danach auf der Seite der Art in
  [Einrichten](#die-kalenderseite) oder auf der Seite der Integration ein.
- **Wann**: der Tag, der Beginn (− und + verschieben ihn um 15 Minuten, oder
  gib eine Zeit ein) und die Dauer (30 Min., 1 Std., 2 Std. oder eine
  Endzeit). Die Dauer beginnt mit der des letzten geladenen Termins dieser
  Art, sonst mit einer Stunde. Ganztägig und Wiederholen wie im Formular.
- **Mehr**: Titel, Ort und Beschreibung; mit einer Wiederholung auch alle n,
  monatlich am und das Ende.
- **Oder übernehmen**: die noch nicht verknüpften Termine der gezeigten
  fremden Kalender im gezeigten Zeitraum. Wählst du einen, übernimmt der neue
  Termin Titel, Zeiten und Ort; beim Speichern wird jeder neue Termin mit ihm
  verknüpft und folgt dann den Zeiten dieses Kalenders. Schlägt eine
  Verknüpfung fehl, bleibt der Termin, und die Karte sagt es.

Alles ist mit der Tastatur erreichbar; Escape schliesst. Die Integration lädt
die Karte selbst, du musst keine Dashboard-Ressource eintragen.

## Aktionen

Alle Aktionen haben einen Cunning-Plan-Kalender als Ziel.

| Aktion | Wirkung | Felder (Standard) |
|---|---|---|
| `cunning_plan.create_event` | Legt einen Termin an und gibt seine `uid` zurück. | `start_date_time` und `end_date_time`, oder `start_date` (und `end_date`); `event_type` (die Standard-Terminart des Kalenders), `fields`, `summary` (der Name der Terminart), `description`, `location`, `rrule`, `progress`, `reason`, `presence` (`inherit`) |
| `cunning_plan.get_events` | Gibt die `events` jedes angegebenen Kalenders zurück, mit allen Eigenschaften und dem Plan. | `start_date_time` (jetzt), `end_date_time` oder `duration` (ein Tag); Filter `event_type`, `fields`, `progress` |
| `cunning_plan.update_event` | Ändert das Angegebene; der Rest bleibt. | `uid`, `recurrence_id` (ein Vorkommen), `recurrence_range: THISANDFUTURE` (und die folgenden); die Felder von create; `fields` werden zusammengeführt, eines mit `null` wird entfernt |
| `cunning_plan.delete_event` | Löscht einen Termin oder eine Serie, ein Vorkommen oder dieses und die folgenden. | `uid`, `recurrence_id`, `recurrence_range` |
| `cunning_plan.start_event` | Meldet, dass ein Termin begonnen hat. | `time` (jetzt), `tolerance` (3 Stunden), `summary` |
| `cunning_plan.finish_event` | Meldet, dass ein Termin zu Ende ist. | `time` (jetzt) |
| `cunning_plan.skip_event` | Markiert einen geplanten Termin als übersprungen. | `tolerance` (3 Stunden), `reason` |
| `cunning_plan.link_event` | Verknüpft einen Termin mit einem Termin eines anderen Kalenders. | `uid`, `recurrence_id` (ein Vorkommen, sonst die ganze Serie), `with_calendar`, `with_uid`, `with_recurrence_id` |
| `cunning_plan.unlink_event` | Löst die Verknüpfung; der Termin behält seine letzten Zeiten. | `uid`, `recurrence_id` |
| `cunning_plan.keep_apart` | Merkt sich, dass zwei Termine nicht derselbe sind, damit die Kalenderseite nicht erneut fragt. Immer die ganze Serie; Verknüpfen der beiden hebt es auf; verknüpfte Termine werden abgelehnt. | `uid`, `with_calendar`, `with_uid` |

Beginnen, Beenden und Überspringen finden den Termin über die `uid` (und
`recurrence_id`) oder über `event_type` und `fields`: Beginnen und
Überspringen nehmen den geplanten Termin, dessen Beginn dem Zeitpunkt am
nächsten liegt, innerhalb der `tolerance`, oder einen, der gerade im Gang ist,
wie lange sein Beginn auch zurückliegt; Beenden nimmt den zuletzt begonnenen.
Gibt es nichts Geplantes, legt Beginnen einen laufenden Termin an, der eine
Stunde später endet; `event_ended` löst also nach einer Stunde aus, wenn ihn
niemand vorher beendet. Alle drei geben `uid`, `recurrence_id` und den
aktualisierten `event` zurück.

Eine Verknüpfung mit einem Kalender, der nicht zu Cunning Plan gehört, etwa
Google, lässt diesen Termin die Zeiten vorgeben: Neue Zeiten für den
verknüpften Termin werden abgelehnt, alles andere lässt sich weiter ändern.
Zwei Termine von Cunning-Plan-Kalendern teilen stattdessen eine `group`;
verknüpft man zwei Gruppen, werden sie eine. In den anderen Kalender wird
nichts geschrieben. Du brauchst Steuerrechte für jeden Cunning-Plan-Kalender,
der sich ändert, und Leserechte für einen fremden. `source` und `group`
gehören zu jedem Termin in `get_events`, der Kalender-API und den Auslösern;
`source.calendar` ist die Entitäts-ID des anderen Kalenders, auch nachdem er
umbenannt wurde.

Ein verknüpfter Termin folgt dem fremden: Beginn, Ende und Ort kommen von
dort. Home Assistant liest den fremden Kalender für die nächsten 60 Tage beim
Start, wenn sich dieser Kalender ändert, alle 15 Minuten und gleich nach dem
Verknüpfen. Nur geplante Vorkommen verschieben sich; ein laufendes,
erledigtes oder ausgelassenes bleibt, wie es erfasst ist. Die Vorkommen einer
Serie folgen dem fremden Vorkommen am selben Tag, sonst dem nächstgelegenen,
höchstens drei Tage entfernt. Bevor ein fremder Termin als weg gilt, wird er
von einem Jahr zurück bis zwei Jahre voraus gesucht; einem weit verschobenen
folgt unserer dorthin. Fehlt der fremde Termin in zwei Abfragen, die
mindestens 15 Minuten auseinanderliegen, wird unserer `skipped`, mit dem
Grund „Removed in" und dem Namen des Kalenders und `source.missing` auf true;
einmal am Tag wird er im selben Bereich wieder gesucht, und taucht er wieder
auf, ist unserer wieder geplant, mit den neuen Zeiten.
Solange der fremde Kalender nicht lesbar ist, ändert sich nichts, und im Log
steht eine Warnung.

### Anwesenheit

Ein Termin sagt, wo seine Person sein soll. Seine Terminart gibt den Standard
vor (*Anwesenheit* im Formular der Terminart); `create_event` und
`update_event` können ihn für einen Termin mit `presence` übersteuern:

| Wert | Bedeutung |
|---|---|
| `inherit` | Wie die Terminart (Standard; es wird nichts gespeichert). |
| `away` | Abwesend, was auch immer die Terminart sagt. |
| `home` | Zu Hause, was auch immer die Terminart sagt. |
| `none` | Keine Angabe, obwohl die Terminart etwas sagt. |

In einer Serie verhält es sich wie `fields`: ein Vorkommen, dieses und die
folgenden, oder alle. Jeder Termin in `get_events` und in Auslösern hat zwei
Schlüssel: `presence`, was gilt (`away`, `home` oder `null`), und
`presence_override`, was der Termin selbst speichert (`away`, `home`, `none`
oder `null`). Was gilt, wird beim Lesen bestimmt; ändert sich eine Terminart,
ändern sich also alle ihre Termine, die ihr folgen. Ein Termin ohne Terminart
oder mit einer gelöschten hat `null`, ausser er hat einen eigenen Wert. Die
Integration nennt die Anwesenheit nur; sie vergleicht sie nie mit einer
Person.

Die Karte zeigt sie auch. Das Formular eines Termins hat unter den Feldern
der Terminart die Auswahl **Anwesenheit**: *Wie die Terminart* (mit dem, was
die Terminart sagt), *Abwesend*, *Zu Hause* oder *Nichts*. Der geöffnete
Termin hat eine Zeile mit Symbol, «Abwesend» oder «Zu Hause», die entfällt,
wenn nichts gesagt wird; ein eigener Wert, der von der Terminart abweicht,
hat «(nur dieser Termin)» dahinter. Bei mehreren Kalendern steht die Zeile
einmal oben, wenn sie für alle gleich ist, sonst in der Zeile der Person. In
Monat, Woche, Tag und Liste erscheint sie nicht.

Eine Regel für beide Richtungen, etwa in einer Template-Bedingung über die
Termine von `get_events`:

```yaml
# Alex sollte abwesend oder zu Hause sein und ist es nicht
{{ e.progress != 'skipped' and e.presence in ['away', 'home']
   and (states('person.alex') == 'home') != (e.presence == 'home') }}
```

Das Beispiel lässt eine Karenzzeit nach dem Beginn weg, und `unknown` oder
`unavailable` der Person, was nicht „abwesend" heisst.

Einen Mähtermin planen:

```yaml
action: cunning_plan.create_event
target:
  entity_id: calendar.alex
data:
  event_type: mowing
  start_date_time: "2027-01-11 15:00:00"
  end_date_time: "2027-01-11 16:00:00"
  fields:
    area: front_lawn
```

Festhalten, dass er begonnen hat:

```yaml
action: cunning_plan.start_event
target:
  entity_id: calendar.alex
data:
  event_type: mowing
  fields:
    area: front_lawn
```

## Auslöser

| Auslöser | Löst aus |
|---|---|
| `cunning_plan.event_started` | Wenn ein Termin beginnt. |
| `cunning_plan.event_ended` | Wenn ein Termin endet. |
| `cunning_plan.progress_changed` | Wenn ein Termin gestartet, beendet, übersprungen oder sein Fortschritt gesetzt wird. |

Alle drei haben einen Cunning-Plan-Kalender als Ziel und die Optionen
`event_type` und `fields` (nur Termine mit diesen Feldwerten). Beginn und
Ende haben zusätzlich `offset`; negativ heisst vor dem Zeitpunkt. Bei
Fortschritt gibt `to` eine Liste neuer Fortschrittswerte an, auf die reagiert
wird.

Beginn und Ende lösen zur geplanten Zeit aus, oder sofort, wenn ein Termin
früher gestartet oder beendet wird, und nie zweimal. Übersprungene Termine
lösen keines von beiden aus.

```yaml
triggers:
  - trigger: cunning_plan.event_started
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

Der Termin steht in `trigger.calendar_event`, mit `event_type`, `fields`,
`progress`, `presence` und `presence_override`. Beim Fortschritt gibt es zusätzlich `trigger.from_progress` und
`trigger.to_progress`.

## Beispiel-Blueprints

Zum Importieren, im Ordner [`examples/`](../../examples/):

- [`set_switch_during_event.yaml`](../../examples/set_switch_during_event.yaml)
  schaltet einen `input_boolean` ein, wenn ein Termin einer Terminart (und mit
  bestimmten Feldwerten) beginnt, und aus, wenn er endet.
- [`record_from_state.yaml`](../../examples/record_from_state.yaml) startet
  und beendet einen Termin, wenn eine Entität ein- und ausschaltet. So wird
  ein echter Mäherlauf neben dem Plan erfasst.

Zusammen am selben Schalter verwendet lösen sie sich nicht gegenseitig in
einer Schleife aus: Ein bereits laufender Termin wird nicht nochmals
gestartet, und das Beenden eines erledigten Termins bewirkt nichts. Ist
nichts geplant, hält das Einschalten einen Termin von einer Stunde fest: Ist
der Schalter nach dieser Stunde noch an, schaltet ihn der erste Blueprint aus.

## Wo die Daten liegen, Sicherung und Entfernen

Jeder Kalender ist eine normale iCalendar-Datei,
`.storage/cunning_plan.<id>.ics`, im Konfigurationsordner von Home
Assistant. Terminart, Felder und Fortschritt eines Termins stehen in einer
zusätzlichen Eigenschaft `X-CUNNING-PLAN`; andere Programme ignorieren sie
und behalten sie. Die Terminarten und die Liste der Kalender gehören zur
Konfiguration der Integration. Die Sicherungen von Home Assistant enthalten
beides.

- **Einen Kalender löschen**, in Setup oder auf der Seite der Integration,
  lässt seine Datei bestehen, damit nichts versehentlich verloren geht. Ein
  neuer Kalender übernimmt sie nicht.
- **Die Integration entfernen** löscht alle Kalenderdateien. Mach vorher eine
  Sicherung, wenn du sie behalten willst.
- Eine Datei, die nicht gelesen werden kann, macht nur diesen Kalender
  nicht verfügbar. Sie wird nie überschrieben.

Der Diagnose-Download enthält nur Zählungen, keine Termintexte, Namen oder
Zeiten.

## Grenzen

- Der eingebaute Termin-Dialog von Home Assistant zeigt Titel, Zeit,
  Beschreibung und Ort, aber nicht die Felder. Bearbeite sie in der Karte
  oder mit den Aktionen.
- Gedacht ist ein Verlauf für Dinge, die man nachschlagen oder planen will:
  Schlaf, Schule, Mähen, Heizen. Hochfrequente Daten wie Temperaturen oder
  Leistung gehören in den Verlauf von Home Assistant.
- Cunning Plan meldet Zeiten und steuert keine Geräte; das tun
  Automationen.
- Alles bleibt lokal. Es gibt keinen Netzwerkzugriff und keine Telemetrie.
- Es synchronisiert nicht mit Google- oder CalDAV-Kalendern. Ein verknüpfter
  Termin übernimmt Zeiten und Ort aus einem Kalender, den Home Assistant
  schon hat; zurückgeschrieben wird nichts, und fremde Termine werden nie von
  selbst übernommen. Nur dein Antippen legt in
  einem solchen Kalender einen Termin an, ändert oder löscht ihn, über die
  eigenen Befehle von Home Assistant und nur, wenn der Kalender es
  unterstützt; Terminart und Felder von uns werden dort nie gespeichert, und
  ein neuer Termin dort wird nicht von selbst verknüpft.
