# Meca Brawl: multijugador amb Firebase

Sense configuració, el joc funciona contra bots. Per jugar 3 contra 3, amb cada alumne al seu ordinador, cal un projecte de Firebase. És gratuït i només cal un compte de Google.

## 1. Crear el projecte (una sola vegada, uns 5 minuts)

1. Entra a https://console.firebase.google.com i fes **Crea un projecte**. Posa-li de nom `meca-brawl`. Google Analytics no cal: el pots desactivar.
2. Al menú de l'esquerra, ves a **Compilació → Realtime Database → Crea una base de dades**. Tria la ubicació **Bèlgica (europe-west1)** i el **mode bloquejat**.
3. A la pestanya **Regles**, esborra el que hi ha, enganxa això i prem **Publica**:

```json
{
  "rules": {
    "rooms": {
      "$room": {
        ".read": true,
        ".write": true,
        ".validate": "$room.length === 4"
      }
    }
  }
}
```

4. Ves a **Configuració del projecte** (la roda dentada) → **Les teves aplicacions** → la icona web `</>`. Registra l'app amb el nom `meca-brawl`. No cal activar Firebase Hosting.
5. Copia el bloc `firebaseConfig` que surt. Ha de portar la línia `databaseURL`. Si no hi és, copia també l'adreça que surt a dalt de la pàgina de la Realtime Database (comença per `https://meca-brawl-…firebasedatabase.app`).

## 2. Posar la configuració al joc

Busca aquesta línia a `index.html`:

```js
const FIREBASE_CONFIG = null;
```

Canvia `null` pel bloc que has copiat:

```js
const FIREBASE_CONFIG = {
  apiKey: "…",
  authDomain: "meca-brawl-….firebaseapp.com",
  databaseURL: "https://meca-brawl-…-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "meca-brawl-…",
  appId: "…"
};
```

## 3. Penjar-lo a GitHub Pages

L'enllaç de claude.ai no deixa connectar amb Firebase. Per jugar en multijugador, el joc s'ha d'obrir des de GitHub Pages:

1. Puja la carpeta sencera (`index.html` i `img/`) a un repositori de GitHub.
2. Ves a **Settings → Pages → Branch: main / (root)** i prem **Save**.
3. Al cap d'un minut, l'adreça queda així: `https://el-teu-usuari.github.io/meca-brawl/`.

## Com es juga en multijugador

- Una persona (un alumne o el professor) fa **Crear sala** i diu el codi de 4 lletres.
- La resta fan **Unir-me** amb aquest codi. Hi caben com a màxim 6 persones. Les places buides les ocupen bots.
- Qui crea la sala fa d'amfitrió: és qui prem **Començar** i qui fa funcionar els trofeus, els Mecapremis, els bots i el rellotge.
- Si l'amfitrió tanca la pestanya, un altre alumne passa a ser l'amfitrió i la partida continua.
- Si un alumne marxa a mitja partida, un bot ocupa el seu lloc.
- El nivell i les estadístiques de cada personatge es guarden a l'ordinador de cada alumne, no a Firebase.

## Coses a saber

- Amb aquestes regles, qualsevol persona que tingui la configuració pot llegir i escriure les sales. Per a la classe és suficient, però no hi guardeu res personal.
- De tant en tant podeu esborrar el node `rooms` des de la consola de Firebase.
- El pla gratuït (Spark) admet 100 connexions alhora, molt més del que necessita una classe.
