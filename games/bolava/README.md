# Bola va!

*Bola va!* és un joc de mecanografia de Nadal per a principiants. Ets un gat entremaliat que fa caure les decoracions de l'arbre: cada decoració porta una lletra i, quan prems la tecla correcta, el gat li fa un cop de pota i la tira a terra.

És una pàgina web estàtica (HTML, CSS i JavaScript sense dependències), pensada per a ordinador i Chromebook amb teclat espanyol/català (inclou la Ñ).

## Com jugar

1. Obre `index.html` en un navegador, o publica el repositori amb GitHub Pages (vegeu més avall).
2. Prem **Comença**.
3. Posa els dits índex sobre la **F** i la **J** (tenen una ratlleta).
4. Prem la lletra de la decoració que brilla. El gat comença per baix i va pujant fins a l'estel.

Tecles: lletres per jugar, **Esc** per posar en pausa.

## Mecàniques

- **10 nivells progressius**: F J → D K → S L → A Ñ → G H → E I → R U → fila de dalt → fila de baix → paraules de Nadal. Una de cada tres decoracions repassa lletres de nivells anteriors.
- **Estrelles per precisió**: 3 estrelles amb un 95 % d'encerts, 2 amb un 85 %, 1 si acabes l'arbre. Calen **2 estrelles** per passar al nivell següent.
- **Repàs de lletres difícils**: el joc recorda les lletres on t'equivoques i les torna a posar als nivells següents.
- **Ajudes que es retiren**: fins al nivell 4 el teclat de la pantalla il·lumina la tecla correcta; després només ho fa quan t'equivoques. A la segona errada, un missatge diu quin dit cal fer servir.
- **Temps (a partir del nivell 5)**: una barra marca quan torna la mestressa. Si s'acaba, pots acabar l'arbre igualment, però com a molt amb 2 estrelles.
- **Velocitat**: al final de cada nivell es mostren les decoracions per minut i el rècord.
- **Variació**: les decoracions alternen boles, mitjons, llaços i regals, i el fons canvia a cada nivell (casa, poble nevat, pati de l'escola, museu Dalí, fira de Nadal, muralla).
- **Progrés desat** al navegador (`localStorage`): nivell actual, estrelles, rècords, lletres difícils i preferències de música i so.

## Estructura

```
index.html        el joc complet (estils i codi inclosos)
img/              fons, arbre, decoracions i fotogrames del gat (WebP)
audio/jingle.mp3  música de fons
```

Les fonts (Lilita One i Baloo 2) es carreguen de Google Fonts; sense connexió el joc funciona amb fonts del sistema.

## Publicar amb GitHub Pages

1. Puja el contingut d'aquesta carpeta a l'arrel d'un repositori.
2. A GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, tria la branca `main` i la carpeta `/ (root)`.
3. Al cap d'un minut el joc estarà a `https://<usuari>.github.io/bola-va/` (si el repositori es diu `bola-va`).

## Provar-ho en local

Alguns navegadors no carreguen bé l'àudio obrint el fitxer directament. Si passa, serveix la carpeta:

```bash
python3 -m http.server 8000
```

i obre `http://localhost:8000`.

## Crèdits i llicències

- Codi del joc: sense llicència definida encara (afegiu-ne una, per exemple MIT, si voleu que altres el puguin reutilitzar).
- Imatges (fons, arbre, decoracions i gat): aportades per l'autoria del projecte.
- Música: enregistrament de *Jingle Bells* aportat per l'autoria del projecte. La cançó és de domini públic, però l'enregistrament concret pot tenir llicència pròpia: comproveu-ho abans de publicar.
