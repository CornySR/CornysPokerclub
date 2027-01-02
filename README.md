# Cornys Pokerclub – Texas Hold'em offline

No-Limit Texas Hold'em gegen Computergegner – an Cash-Tischen oder im Sit & Go-Turnier.
Läuft komplett offline im Browser, ohne Konto, ohne Server, nur mit Spielgeld.

**Online ansehen und direkt spielen:** https://cornysr.github.io/CornysPokerclub/
(Startseite über GitHub Pages, das Spiel selbst liegt unter
[`play.html`](https://cornysr.github.io/CornysPokerclub/play.html)).
Nach dem ersten Besuch speichert ein Service Worker die Dateien der Seite, danach laden Startseite und Spiel
auch ohne Internet. Über „App installieren“ bzw. „Zum Startbildschirm hinzufügen“ lässt sich das Spiel
auf Handy oder Rechner als App ablegen.

## Herunterladen

Repository klonen:

```
git clone https://github.com/CornySR/CornysPokerclub.git
```

Oder auf GitHub über **Code → Download ZIP** herunterladen und entpacken.
Danach wird kein Internet mehr gebraucht: Alle Dateien (HTML, CSS, JavaScript)
liegen lokal, es werden keine externen Bibliotheken, Schriften oder Server geladen.

## Starten

Im geklonten bzw. entpackten Ordner einfach `play.html` doppelklicken (oder per Drag & Drop in Chrome, Edge oder Firefox ziehen) –
das ist das Offline-Spiel. Beim Öffnen per Doppelklick (`file://`) wird kein Service Worker angemeldet; dafür ist er dort auch
nicht nötig, weil ohnehin alles lokal liegt. `index.html` ist die Startseite mit Beschreibung, Tischen und Gegnern; sie funktioniert ebenfalls
offline und führt über **▶ Spiel starten** zu `play.html`.

Wer lieber einen lokalen Server nutzt, geht so vor (ebenfalls ohne Internet):

```
cd CornysPokerclub
python3 -m http.server 8080
```

und öffnet dann `http://localhost:8080/play.html` (oder `http://localhost:8080` für die Startseite).

## Tische

| Tisch               | Plätze | Blinds    | Buy-in            |
|---------------------|--------|-----------|-------------------|
| Anfängerbucht       | 6      | 1/2       | 40 – 200          |
| Hafenkneipe         | 6      | 5/10      | 200 – 1.000       |
| Duell am Deich      | 2      | 10/20     | 400 – 2.000       |
| Rheinterrasse       | 9      | 25/50     | 1.000 – 5.000     |
| Zum Goldenen Hirsch | 6      | 100/200   | 4.000 – 20.000    |
| Kristallsaal        | 6      | 500/1.000 | 20.000 – 100.000  |

Startkapital: 10.000 Chips (Spielgeld).

An einigen freien Tischen sitzt ein Stammgast aus dem Club: Tilda Kruse in der Anfängerbucht, Raimund Pell in der Hafenkneipe, Nika Holm am Heads-up (Cash-Tisch und Turnier), Martha Lenz beim Goldenen Hirsch und Lenz Ward im Kristallsaal. Die übrigen Plätze bleiben Zufallsgäste. Freies Konto und Kampagne bleiben getrennt. Rheinterrasse, Feierabend-Turnier und Großes Rheinturnier setzen weiter nur Zufallsgäste.

### Gratis-Chips

Gratis-Chips hängen vom Konto ab: Reicht dein Konto nicht mehr für das Mindest-Buy-in des Tisches oder Turniers,
das du spielen willst, **und** liegt es unter 5.000 Chips, wird es auf 5.000 aufgefüllt (du bekommst also 5.000 minus
Kontostand). Angeboten wird das in der Lobby (Knopf „Gratis-Chips holen“ bzw. „Gratis-Chips“ bei gesperrten Tischen)
und direkt im „Pleite!“-Dialog am Tisch. Praktisch heißt das: unter 4.000 Chips (dem Buy-in vom „Goldenen Hirsch“)
gibt es Nachschub; den Kristallsaal (ab 20.000) musst du dir erspielen. „Spielstand zurücksetzen“ in den Einstellungen
fragt vorher nach und setzt das Konto auf 10.000.

## Kampagne: Die Clubkarte

In der Lobby öffnet **Kampagne** eine Einzelspielergeschichte mit sechs Stationen. Gespielt wird mit einem eigenen Story-Konto, getrennt vom freien Konto. Die nächste Station öffnet sich erst, wenn der Auftrag erfüllt ist. Am Tisch stehen Stationsziel und Stand der Sitzung. Am Ende steht eine Einladungsrunde um die Clubkarte. Fortschritt, Story-Konto, eine kurze Kampagnenbilanz und die letzten 20 Kampagnenhände bleiben lokal im Browser. Das freie Spiel, das freie Konto, die freie Statistik und der freie Handverlauf bleiben daneben unverändert. Wer eine Kampagnen-Cash-Sitzung neu lädt, steht damit auf: die Chips gehen aufs Story-Konto, und ein schon erreichtes Sitzungsziel zählt.

## Sit & Go-Turniere

| Turnier             | Spieler | Buy-in | Startchips | Blinds steigen   | Preise                   |
|---------------------|---------|--------|------------|------------------|--------------------------|
| Heads-up-Turnier    | 2       | 500    | 1.500      | alle 8 Hände     | 1.000                    |
| Feierabend-Turnier  | 6       | 1.000  | 1.500      | alle 6 Hände     | 3.900 / 2.100            |
| Großes Rheinturnier | 9       | 2.500  | 2.000      | alle 7 Hände     | 11.250 / 6.750 / 4.500   |

Das Buy-in kommt vom Konto, gespielt wird mit Turnierchips. Blinds starten bei 10/20, es gibt kein Nachkaufen.
Wer keine Chips mehr hat, scheidet aus; ausgeschieden kannst du bis zum Sieger zuschauen. Die Preise sind die
Summe aller Buy-ins. Wer ein laufendes Turnier verlässt (auch durch Schließen der Seite), gibt auf.

## Fortschritt und Statistik

Alles bleibt lokal im Browser (localStorage), auch nach dem Neuladen:

- Kontostand, Einstellungen und Statistik (Hände, gewonnene Hände, größter Pot, beste Hand,
  Cash-Bilanz, Sit & Go-Ergebnisse, Anzahl Gratis-Chips)
- Bilanz der aktuellen Sitzung (seit Öffnen des Tabs, übersteht Neuladen)
- die letzten 60 Hände mit Karten, Board, Ergebnis und vollständigem Verlauf (Statistik-Symbol oben rechts)
- das kurze Bild, das die Bots von deinen sichtbaren Aktionen haben

In den Einstellungen lässt sich der Spielstand als Datei sichern und wieder einlesen: freies Konto, Statistik, Handverlauf und Kampagne. Die Datei bleibt auf dem Gerät, ohne Server. Am freien Tisch kann ein freiwilliges Sitzungsziel stehen, etwa aufstehen bei plus oder minus so vielen Chips.

## Bedienung

- **F** Passen, **C** Checken/Mitgehen, **R** Setzen/Erhöhen, **↑/↓** Einsatz ändern
- Vorab-Aktionen: Check/Passen, Check, Jeden Einsatz mitgehen
- „Aufstocken“ bucht sofort vom Konto ab; die Chips kommen vor der nächsten Hand auf den Stapel, höchstens bis zum
  Tisch-Maximum (ein Rest geht zurück aufs Konto)
- „Aussetzen“: Am Cash-Tisch bekommst du keine Karten und zahlst keine Blinds, dein Platz bleibt frei. Wer mitten in einer
  Hand aussetzt, spielt diese noch zu Ende. Im Sit & Go laufen deine Blinds weiter und deine Hände werden automatisch gepasst.
- „Pause“ hält den ganzen Tisch an, „← Lobby“ verlässt den Tisch
- Am Handy im Hochformat: eigenes, hohes Tischlayout mit großen Knöpfen
- Einstellungen (⚙): Name, Gesicht, Spieltempo, Sound an/aus, Lautstärke, Erinnerungston, wenn du am Zug bist,
  vierfarbiges Deck, Handstärke-Anzeige, Spielertyp der Gegner anzeigen, Spielstand sichern und einlesen
- Klänge (alle live erzeugt, keine Audiodateien): Karten, Chips, All-in, Gewinn, Verlust, steigende Blinds und
  ein Hinweis, wenn du am Zug bist

## Gegner

Jeder Computergegner hat einen Spielertyp (Fels, Hai, Draufgänger, Mitgeher, Solide, Fuchs).
Vor dem Flop entscheiden sie nach Stärke der Starthand, Position und Erhöhungen,
danach nach simulierter Gewinnchance gegen die wahrscheinlichen Hände der Gegner und den Pot-Odds.
Dazu kommen gelegentliche Bluffs und Slowplays je nach Typ.

Während einer Sitzung merken sich die Bots, wie oft du auf Einsätze passt, mitgehst oder erhöhst, und passen sich
behutsam an: Wer oft aufgibt, wird etwas öfter angeblufft, wer viel erhöht, wird etwas öfter bezahlt, wer jeden Einsatz
mitgeht, wird seltener angeblufft. Sie sehen dabei nur die Aktionen am Tisch, nie deine verdeckten Karten. Das kurze Bild
bleibt auch nach dem Neuladen erhalten, die Anpassung bleibt klein. Was sie gerade von dir halten, steht in der Statistik.

## Für Entwickler

`node tools/simulate.js 3000` spielt 3.000 Hände ohne Browser und prüft Handbewertung,
Nebenpots und dass keine Chips verloren gehen – auch mit Aussetzen und vorgemerktem Aufstocken (inklusive
Kappung am Tisch-Maximum). Danach spielt es mehrere Sit & Go-Turniere jeder Art bis zum Sieger und prüft, dass die
Chipsumme konstant bleibt, alle Plätze vergeben werden und die Preise genau den Buy-ins entsprechen.

Dateien für die installierbare Web-App: `manifest.webmanifest`, `sw.js` (Service Worker, speichert nur die eigenen
Dateien dieser Seite) und `icons/`. Angemeldet wird der Service Worker von `js/pwa.js`, nur über https oder localhost.
Wer Dateien ändert, erhöht in `sw.js` die Versionsnummer in `CACHE`, damit installierte Kopien die neuen Dateien laden.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
