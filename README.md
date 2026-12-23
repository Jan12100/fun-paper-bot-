# Pump Paper — iPad Trading Lab

Nur Spot-Paper-Trading. Keine Wallet, keine echten Aufträge, keine bezahlten API-Abos.
Startguthaben 1 virtueller SOL. Alle Zahlen sind Simulationen, keine Anlageberatung.
 
## Installation auf dem iPad (Safari)

1. ZIP in der App „Dateien“ öffnen und entpacken.
2. Auf https://github.com ein kostenloses Konto nutzen oder erstellen. Neues **privates** Repository anlegen (z. B. pump-paper).
3. Im Repository auf Add file → Upload files tippen. Alle entpackten sichtbaren Projektdateien gleichzeitig auswählen (sie liegen direkt im selben Ordner). Wichtig: package.json, package-lock.json, render.yaml, server.js, engine.js, market.js, index.html, style.css und app.js. Änderungen mit Commit changes speichern.
4. Bei https://dashboard.render.com anmelden und GitHub verbinden. „New“ → „Blueprint“ wählen, das private Repository auswählen und die Konfiguration aus render.yaml verwenden.
5. Vor Bestätigung **Free** (0 $/Monat für Compute) prüfen. Keine Upgrades, keine kostenpflichtigen Ressourcen und keine Zahlungsdaten hinterlegen, wenn du keinerlei Kosten riskieren willst. Falls ein kostenloser Tarif nicht verfügbar ist oder Zahlungsdaten verlangt werden, Einrichtung abbrechen.
6. Deploy starten. In den Environment-Einstellungen des Render-Webservices den automatisch erzeugten Wert DASHBOARD_PASSWORD anzeigen, privat kopieren und sicher aufbewahren. Nicht ins GitHub-Repository kopieren.
7. Öffentliche onrender.com-Adresse des Dienstes in Safari öffnen. Mit diesem Passwort anmelden. Auf „Start“ tippen.
8. Optional über Safari → Teilen → Zum Home-Bildschirm einen Schnellzugriff erstellen.

Alternativ: Render „New“ → „Web Service“, Repository wählen, Runtime Node, Build Command npm ci, Start Command npm start, Instance Type Free, Health Check Path /health, NODE_VERSION=24 und ein selbst gewähltes starkes DASHBOARD_PASSWORD (mindestens 12 Zeichen) als Environment Variables eintragen. Nur einen der beiden Wege verwenden.

## Daten, Strategie und Grenzen

* Kostenfreie PumpPortal-WebSocket-Methoden subscribeNewToken und subscribeMigration. Kein API-Key, keine subscribeTokenTrade- oder Account-Abos.
* DEX Screener: öffentliche Token-Paar-Abfrage alle 20 Sekunden für bis zu 30 beobachtete Mint-Adressen. Nur Paare, bei denen der Token Basis und Wrapped SOL Quote ist, werden verwendet. Keine garantierte Echtzeit-Tickversorgung. Aktuelle Abrufzeit ist nicht zwingend der Zeitpunkt der letzten Markttransaktion.
* Neue Coins ohne geeigneten DEX-Kurs werden nicht automatisch gekauft. Der begrenzte Beobachtungspool kann viele neue Coins verpassen. Manuell hinzugefügte Mint-Adressen werden nur angezeigt, sofern sie nicht auch in einem PumpPortal-Ereignis erkannt wurden.
* Beispielstrategie: Mindestliquidität 20.000 USD, fünfminütiges Volumen 3.000 USD, mindestens 20 Trades, davon mindestens 5 Verkäufe, Kaufanteil 55–80 %, Kursschwankung +1 bis +8 % über 5 Minuten, mindestens 15 Minuten bekanntes Paar, drei Kursproben und weitere Momentum-/Liquiditätsfilter. Nicht backgetestet, keine Rug-Pull- oder Smart-Contract-Auditfunktion.
* Maximal 2 Positionen, Einsatz höchstens 2 % des geschätzten Portfolio-Werts je Position, maximal 0,5 % modelliertes Risiko je Trade. Netto-Stop −10 %, Ziel +20 %, Zeitlimit 30 Minuten, 2 % Tagesverlustgrenze oder drei Verluste in Folge. Tageswechsel UTC setzt die Automatik auf Pause. Simulierte Gebühr 1 % und Slippage 1 % je Seite. Kurslücken können zu größeren Verlusten führen.
* Stopp pausiert neue Einstiege, überwacht offene Positionen weiter. Bei fehlenden Kursen werden keine neuen Trades eröffnet, wenn eine offene Position veraltet ist. Kein künstlicher Ausstieg ohne frischen Kurs. Kein echtes Geld, keine Shorts, kein Hebel.
* Render Free kann nach 15 Minuten ohne eingehenden Verkehr schlafen und bei Neustart gehen die **gesamten Sitzungsdaten** verloren. Es gibt keinen 24/7-Dauerbetrieb und keine Datenbank. Das Dashboard ruft Daten ab, solange es offen und aktiv ist (iPad kann Hintergrund-Abrufe anhalten). Exportiere Verlauf regelmäßig als JSON. Exporte dienen der Dokumentation und werden nicht wieder importiert. Keine künstlichen Keep-Alive-Dienste.
* Die Oberfläche und API sind durch ein Passwort geschützt (außer statischer Login-Seite und Health-Check); nutze Render HTTPS und ein zufälliges starkes Passwort.

Dokumentation: https://render.com/docs/free · https://render.com/docs/blueprint-spec · https://www.pumpportal.fun/fees/ · https://www.pumpportal.fun/data-api/real-time/ · https://docs.dexscreener.com/api/reference

## Lokal (Node 24)

npm ci
npm test
DASHBOARD_PASSWORD='ein-sehr-langes-privates-passwort' npm start

http://localhost:3000 öffnen. Die optionalen lokalen Tests verwenden ausschließlich synthetische Kurse.
