# Cornys Pokerclub – Texas Hold'em offline

No-Limit Texas Hold'em gegen Computergegner. Läuft komplett offline im Browser,
ohne Internet, ohne Konto, ohne Server.

**Online ansehen und direkt spielen:** https://cornysr.github.io/CornysPokerclub/
(Startseite über GitHub Pages, das Spiel selbst liegt unter
[`play.html`](https://cornysr.github.io/CornysPokerclub/play.html)).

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
das ist das Offline-Spiel. `index.html` ist die Startseite mit Beschreibung, Tischen und Gegnern; sie funktioniert ebenfalls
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

Startkapital: 10.000 Chips (Spielgeld). Wer pleite ist, bekommt in der Lobby Gratis-Chips.
Kontostand und Statistik werden lokal im Browser gespeichert (localStorage).

## Bedienung

- **F** Passen, **C** Checken/Mitgehen, **R** Setzen/Erhöhen, **↑/↓** Einsatz ändern
- Vorab-Aktionen: Check/Passen, Check, Jeden Einsatz mitgehen
- „Aufstocken“ legt vor der nächsten Hand Chips nach, „← Lobby“ verlässt den Tisch
- Einstellungen (⚙): Name, Spieltempo, Sound, vierfarbiges Deck, Handstärke-Anzeige

## Gegner

Jeder Computergegner hat einen Spielertyp (Fels, Hai, Draufgänger, Mitgeher, Solide, Fuchs).
Vor dem Flop entscheiden sie nach Stärke der Starthand, Position und Erhöhungen,
danach nach simulierter Gewinnchance gegen die wahrscheinlichen Hände der Gegner und den Pot-Odds.
Dazu kommen gelegentliche Bluffs und Slowplays je nach Typ.

## Für Entwickler

`node tools/simulate.js 3000` spielt 3.000 Hände ohne Browser und prüft Handbewertung,
Nebenpots und dass keine Chips verloren gehen.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
