# Desar els resultats a Google Drive

Cada vegada que s'acaba una partida, el servidor envia els resultats a un full de càlcul de Google.
Al full s'hi van acumulant totes les partides, de tots els grups, per fer els informes.

Només cal fer-ho un cop (uns 10 minuts).

## 1. Crea el full de càlcul

1. Entra a Google Drive amb el compte de l'escola i crea un **Full de càlcul** nou. Posa-hi un nom, per exemple *Repte – Resultats*.
2. Al menú: **Extensions → Apps Script**. S'obre un editor amb un fitxer `Codi.gs`.
3. Esborra el que hi hagi i enganxa-hi tot el contingut de [`apps-script.gs`](apps-script.gs).
4. A la línia `const CLAU = 'canvia-aquesta-clau';`, canvia `canvia-aquesta-clau` per una paraula secreta inventada (per exemple `repte-guash-7419`). Apunta-la.
5. Desa (icona del disquet).

## 2. Publica'l com a aplicació web

1. A dalt a la dreta: **Implementa → Nova implementació**.
2. A la rodeta ⚙ de *Selecciona el tipus*, tria **Aplicació web**.
3. *Executa com a:* **Jo**. *Qui hi té accés:* **Qualsevol** (el servidor no té compte de Google; la clau secreta és el que impedeix que ningú més hi escrigui).
4. **Implementa**. Google et demanarà permís per accedir als teus fulls de càlcul: accepta-ho (si surt *Google no ha verificat aquesta aplicació*, clica *Configuració avançada → Ves a …*; és el teu propi script).
5. Copia la **URL de l'aplicació web** (acaba en `/exec`).

Per comprovar-ho, obre aquesta URL al navegador. Hauria de dir `"El receptor de Repte! funciona."`.

## 3. Connecta-ho amb el joc

1. Obre la pàgina del professorat (`…/games/repte/host.html`).
2. A sota de **Crea la partida**, clica **📁 Desar els resultats al Drive**.
3. Enganxa-hi la **URL** (la que acaba en `/exec`) i la **contrasenya** (la `CLAU` del pas 1.4), i clica **Desa**.

Es guarda en aquest ordinador: si projectes des d'un altre ordinador, cal tornar-ho a fer allà.

## Què hi trobaràs

Al final de cada partida, a la pantalla del projector surt **✔ Resultats desats al Drive**. Si falla (per exemple, sense internet), surt l'avís i un botó **↻ Torna a desar al Drive**.

El full té dues pestanyes, que es creen soles:

- **Resultats** – una fila per alumne i partida: data, hora, joc (Grup 1 / Grup 2), partida (PIN), posició, nom, punts totals, punts de preguntes, encerts, % d'encerts, temps mitjà de resposta, punts d'escriptura, PPM i precisió general i de cada nivell (fila central, fila central + dalt, tot el teclat).
- **Detall** – una fila per alumne i ronda: la pregunta o frase, què ha respost, si és correcte, el temps, els punts, i a les frases PPM, precisió, errors i fins on ha arribat.

Idees per als informes:

- **Per alumne:** filtre per *Nom* a la pestanya Resultats, o *Insereix → Taula dinàmica* amb *Nom* a les files i la mitjana de *PPM general* i *Precisió general (%)* als valors.
- **Evolució al llarg del trimestre:** taula dinàmica amb *Nom* a les files i *Data* a les columnes.
- **Preguntes que costen més:** a Detall, taula dinàmica amb *Pregunta o frase* a les files i el recompte de *Correcte* (Sí / No).

Consell: perquè els informes per alumne quadrin, que cada alumne escrigui sempre el nom igual (per exemple *nom i primera lletra del cognom*).

## Si canvies el codi de l'script

Després de modificar `Codi.gs` cal fer **Implementa → Gestiona les implementacions → ✏ → Versió: Nova versió → Implementa**. La URL no canvia.
