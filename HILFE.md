# Hilfe

## Einführung

`support` ist ein Werkzeug für **direkte Nachrichten** und ein kleines
**Ticketsystem**. Es ist Teil von ArbeitsschutzPortal und folgt denselben
Rollen.

## Rollen

| Rolle | Wer | Was geht |
|---|---|---|
| **Super-Admin** | Anthropic / Plattform-Betreiber | Sieht alle Plattform-Tickets, kann allen schreiben |
| **Support** | Software-Wartungssupport | Bearbeitet Plattform-Tickets, kann allen schreiben |
| **Owner** | Mandanten-Eigentümer | Eigene Organisation; kann auch Plattform-Tickets öffnen |
| **Koordinator** | Arbeitsschutz-Koordinator:in | Eigene Organisation; kann auch Plattform-Tickets öffnen |
| **Mitarbeiter** | Standard-Beschäftigte | Schreibt nur an eigenen Owner/Koordinator; eröffnet nur interne Tickets |

## Nachrichten

### Wem darf ich schreiben?

- **Owner / Koordinator** → eigene Org-Mitglieder + Plattform-Support
- **Mitarbeiter** → nur eigene Owner und Koordinator (keine anderen Kolleg:innen, kein Plattform-Support)
- **Plattform-Nutzer** → können allen schreiben

### Wann gilt eine Nachricht als gelesen?

Sobald du den Thread öffnest. Es gibt keinen separaten "Als gelesen markieren"-Knopf.

## Tickets

### Ticket-Nummern

Jedes Ticket bekommt eine kurze Referenz im Format **`TI-1`**, **`TI-2`**, …
Die Nummerierung ist **pro Mandant** — der erste Ticket in Mandant Acme
heißt `TI-1`, der erste in Mandant Beta auch `TI-1`, das sind aber
verschiedene Tickets.

Du kannst Tickets direkt über ihre Nummer aufrufen: `/tickets/TI-4711`.

### Welche Tickets kann ich öffnen?

| Rolle | Internes Ticket (eigene Org) | Plattform-Ticket (Software-Support) |
|---|---|---|
| Mitarbeiter | ✓ | ✗ |
| Koordinator / Owner | ✓ | ✓ |
| Plattform-Nutzer | – (sie bearbeiten Tickets, eröffnen keine) | – |

### Status-Werte

| Status | Bedeutung |
|---|---|
| **Offen** | Ticket eröffnet, noch nicht in Bearbeitung |
| **In Bearbeitung** | Jemand kümmert sich aktiv darum |
| **Wartend** | Bearbeiter:in wartet auf Rückmeldung der Person, die das Ticket eröffnet hat |
| **Gelöst** | Bearbeiter:in hat das Anliegen erledigt — du kannst es noch einmal öffnen, wenn nicht |
| **Geschlossen** | Endgültig erledigt. Keine weiteren Antworten möglich |

### Wieder öffnen?

Auf ein **gelöstes** Ticket kannst du nicht direkt antworten. Klicke auf
"Wieder öffnen" — dann landet es zurück bei **In Bearbeitung** und du
kannst antworten.

Auf ein **geschlossenes** Ticket kannst du gar nicht mehr schreiben. Bei
Bedarf eröffne ein neues Ticket.

### Neues Ticket eröffnen

Klicke in der Ticket-Liste oben rechts auf **Neues Ticket**. Pflichtfelder:
Betreff und Beschreibung. Owner und Koordinator wählen zusätzlich, ob
das Ticket **intern** (eigene Org) oder an die **Plattform** geht.

### Interne Notizen

Owner, Koordinator und Plattform-Bearbeiter:innen können beim Antworten
eine **interne Notiz** verfassen. Die ist für andere Bearbeiter:innen
sichtbar, **nicht** für die Person, die das Ticket geöffnet hat. Nützlich
für Abstimmungen zwischen Bearbeiter:innen am selben Ticket.
