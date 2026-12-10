# Repte! – Joc de mecanografia per a la classe

Joc en temps real que barreja preguntes i curses d'escriptura. Funciona com el Tour de France: no cal cap servidor,
la pantalla del professorat i els ordinadors dels alumnes es connecten a través de Firebase.

- **Professorat (projector):** `https://meca.stepupfigueres.com/games/repte/host.html`
- **Alumnes:** `https://meca.stepupfigueres.com/games/repte/` (l'adreça i el PIN surten a la pantalla del projector)

## Posar-lo en marxa (un sol cop): regla de Firebase

El Repte! fa servir la mateixa base de dades de Firebase que el Tour de France (`tour-de-france-2225c`), però en una
carpeta pròpia, `repte`. Cal donar-li permís:

1. Entra a <https://console.firebase.google.com> amb el compte del Tour i obre el projecte **tour-de-france-2225c**.
2. Menú de l'esquerra: **Realtime Database → Regles** (*Rules*).
3. Hi veuràs alguna cosa com `{ "rules": { "rooms": { … } } }`. Just després del bloc de `"rooms"` (abans de l'última
   clau `}` de `"rules"`), afegeix una coma i aquest bloc:

   ```json
   "repte": {
     "$sala": { ".read": true, ".write": true, ".validate": "$sala.matches(/^[0-9]{6}$/)" }
   }
   ```
4. Clica **Publica**. No toca res del Tour.

## Com es juga

1. Obre la pàgina del professorat al projector, tria el joc (Grup 1, Grup 2…) i clica **Crea la partida**.
2. Els alumnes obren la seva adreça, escriuen el PIN i el seu nom, i trien personatge.
3. **Comença!** Amb **Següent ▶** (o la barra d'espai) es passa de ronda.
4. Al final hi ha l'entrega de premis, les taules de resultats i el botó **Descarrega CSV**.

Important: la partida viu dins de la pantalla del professorat. **No la recarreguis ni la tanquis** fins que s'acabi
(el navegador t'avisarà). Si un alumne recarrega la seva pàgina, torna a entrar sol amb els seus punts.

## Editar les preguntes

Els jocs són a la carpeta `data/`:

- `grup1.json` – 1r Trimestre Guash - Grup 1
- `grup2.json` – 1r Trimestre Guash - Grup 2
- `llista.json` – la llista de jocs que surten al desplegable. Si afegeixes un fitxer nou, posa'l també aquí.

Cada ronda és un d'aquests tipus:

```json
{ "tipus": "pregunta", "text": "Amb quin dit premem l'espai?", "opcions": ["Índex", "Polze"], "correcta": 1, "explicacio": "…" }
{ "tipus": "pregunta", "text": "Aquesta postura és correcta?", "imatge": "img/postura-correcta.svg", "opcions": ["Cert", "Fals"], "correcta": 0 }
{ "tipus": "escriptura", "nivell": "Fila central", "text": "Escriu només amb la fila central", "frase": "la fada fa la salsa" }
{ "tipus": "drecera", "text": "Prem ara la drecera per COPIAR", "combinacio": "ctrl+c" }
```

`correcta` compta des de 0 (la primera opció és 0). A `config` hi ha el temps de cada pregunta i frase i les
paraules per minut que donen els punts de velocitat sencers (`ppmObjectiu`).

## Puntuació

- **Preguntes:** fins a 1000 punts; com més ràpid, més punts (mínim 500 si és correcta).
- **Frases:** fins a 1000 punts: 2/3 per la precisió i 1/3 per la velocitat (sencers en arribar a `ppmObjectiu`).

## Resultats a Google Drive (opcional)

Al final de cada partida, els resultats es poden afegir sols a un full de càlcul del teu Drive. Instruccions a
[`informes/README-drive.md`](informes/README-drive.md).

## Mode de prova

Afegint `?prova` a l'adreça (`host.html?prova` i `?prova` a la dels alumnes) funciona sense internet, entre
pestanyes del mateix navegador. Serveix per provar canvis.

## Fitxers

```
host.html, index.html   pantalla del professorat i dels alumnes
js/servidor.js          la lògica del joc (corre dins del navegador del professorat)
js/xarxa.js             la connexió per Firebase (carpeta repte/<PIN> de la base de dades del Tour)
js/host.js, player.js   les dues pantalles
data/                   els jocs
img/riders/             els personatges
informes/               l'script del full de càlcul de Google
```
