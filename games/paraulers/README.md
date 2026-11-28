# Paraulers

Joc de mecanografia en català: cada paraula que escrius és un soldat que marxa cap al castell enemic. Per defensar-te, has d'escriure la paraula dels soldats enemics abans que arribin al teu castell.

## Com provar-ho

```bash
cd paraulers && python3 -m http.server 8000
```

Obre http://localhost:8000 (cal un servidor, perquè el joc carrega `paraules.txt` amb `fetch`).

## Publicar a GitHub Pages
1. Puja aquesta carpeta a un repositori de GitHub (la branca `main`).
2. Al repositori: **Settings → Pages → Build and deployment → Deploy from a branch**, tria `main` i la carpeta `/ (root)`.
3. Al cap d'un minut el joc és a `https://<usuari>.github.io/<repositori>/`.

## Multijugador
- Un jugador tria **Multijugador → Crea una partida** i passa el codi de 4 lletres; l'altre obre la mateixa pàgina, escriu el codi i prem **Entra**.
- La connexió és directa entre els dos navegadors (WebRTC amb [PeerJS](https://peerjs.com/)). El servidor públic gratuït de PeerJS només serveix per presentar-los; no cal cap servidor propi.
- Qui crea la partida (l'amfitrió) fa córrer la simulació i envia l'estat unes 20 vegades per segon; el convidat la veu girada (el seu castell a baix) i envia les paraules que escriu.
- Si un jugador tanca la pàgina o perd la connexió durant 6 segons, la partida s'atura. L'amfitrió pot començar la revenja.
- Algunes xarxes molt restrictives (empreses, escoles) poden bloquejar les connexions directes; en aquest cas caldria afegir un servidor TURN.
- Per provar-ho sense internet: `npx peerjs --port 9000` i obre la pàgina amb `?peerhost=127.0.0.1&peerport=9000`.

## Regles del prototip
- Cada bàndol té un castell (100 de vida) i dues torres (50). Els soldats van per un carril, ataquen la torre i, si cau, el castell.
- Quan dos soldats es troben al mateix carril lluiten 3 s: cavaller venç escuder, escuder venç bruixot, bruixot venç gegant, gegant venç cavaller (si són de la mateixa categoria cauen tots dos; si no hi ha relació, guanya el de més tinta). El guanyador continua ferit: si perd un altre combat, cau. Els soldats nous van al carril de l'enemic més avançat.
- Els soldats no desapareixen: colpegen cada segon fins que algú escriu la seva paraula. Llavors l'arquer més proper del defensor (n'hi ha un a cada torre i dos al castell) li dispara una fletxa: el soldat deixa d'atacar i perd l'etiqueta, i cau quan la fletxa l'atrapa.
- **Escuder**: 2–4 lletres, tinta 2, ràpid, 2 de dany per cop.
- **Cavaller**: 5–7 lletres, tinta 4, 4 de dany per cop.
- **Gegant**: 8+ lletres, tinta 6, lent, 6–10 de dany per cop.
- **Bruixot**: paraules amb accents, ç o l·l (es pot escriure `l.l`): tinta +1, dany +2.
- Les paraules no es poden repetir dins d'una partida. Cada enemic aturat retorna 1 de tinta.
- Partida de 3 minuts; el darrer minut la tinta es regenera el doble de ràpid.
- Guanya qui enderroca el castell; si s'acaba el temps, qui té més corones (torre = 1) i, si hi ha empat, més vida total.

## Fitxers
- `index.html`, `game.js`: el joc.
- `lib/peerjs.min.js`: PeerJS 1.5.5 (MIT), per al multijugador.
- `paraules.txt`: 736.402 formes en català (validades amb hunspell i sense paraulotes), en "front coding" (el primer caràcter indica quantes lletres es comparteixen amb la paraula anterior, sumant-hi 48).
- `assets/`: sprites seleccionats.

## Crèdits i llicències
- Gràfics i interfície (pergamins, cintes, botons, icones, cursor): **Tiny Swords** (Update 010) de Pixel Frog, versió marcada com a CC0 a https://pixelfrog-assets.itch.io/tiny-swords
- Multijugador: [PeerJS](https://github.com/peers/peerjs) (MIT), vegeu `lib/LICENSE-peerjs.txt`.
- Diccionari: generat a partir del diccionari ortogràfic de **Softcatalà** (paquet npm `dictionary-ca`), llicència GPL-2.0 o LGPL-2.1. Vegeu `LLICENCIA-diccionari.txt`.

## Paraulotes
`eines/paraulotes.txt` és la llista de paraules (lemes) que el joc no accepta; `eines/filtra.py` les treu del diccionari amb totes les seves formes i regenera `paraules.txt` i `paraules.js`. Per afegir-ne una, escriu-la a la llista i torna a executar l'script (vegeu-ne la capçalera).
