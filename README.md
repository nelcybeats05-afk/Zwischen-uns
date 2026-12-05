# Zwischen uns

Fragenabend für einen Host und bis zu zwei Mitspieler. Antworten bleiben privat, bis der Host sie freigibt.

## Lokal starten
```bash
npm install
npm start
```
Dann http://localhost:3000 öffnen.

## Online mit Render
Dieses Repository enthält `render.yaml`. In Render **New → Blueprint** wählen und dieses GitHub-Repository verbinden. Render richtet den Node-Webservice ein. Anschließend den HTTPS-Link öffnen; der Host erstellt einen Raum und teilt den Einladungslink mit `?room=CODE`.

Hinweis: Räume werden im Arbeitsspeicher gehalten und gehen bei einem Server-Neustart verloren.
