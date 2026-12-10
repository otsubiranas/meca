/**
 * Repte! – Rep els resultats de cada partida i els escriu en aquest full de càlcul.
 *
 * Com instal·lar-ho: vegeu informes/README-drive.md
 *   1. Canvia la CLAU de sota per una paraula secreta teva (la mateixa que posaràs a INFORMES_CLAU al servidor).
 *   2. Implementa → Nova implementació → Aplicació web (Executa com: jo · Accés: qualsevol).
 *
 * Crea dos fulls (pestanyes) si no hi són:
 *   - Resultats: una fila per alumne i partida (punts, encerts, velocitat i precisió per nivell).
 *   - Detall:    una fila per alumne i ronda (què ha respost, si és correcte, ppm de cada frase...).
 * Si un joc porta columnes noves (per exemple un nivell nou), s'afegeixen al final.
 */
const CLAU = 'canvia-aquesta-clau';

function doPost(e) {
  let dades;
  try {
    dades = JSON.parse(e.postData.contents);
  } catch (err) {
    return resposta({ ok: false, error: 'Dades il·legibles' });
  }
  if (dades.clau !== CLAU) return resposta({ ok: false, error: 'La clau no coincideix (INFORMES_CLAU)' });

  const lock = LockService.getScriptLock();
  lock.waitLock(30000); // dues partides que acaben alhora no es trepitgen
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let files = 0;
    for (const [nom, llista] of Object.entries(dades.fulls || {})) {
      files += afegeix(ss, nom, llista || []);
    }
    return resposta({ ok: true, files });
  } catch (err) {
    return resposta({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Afegeix les files (objectes) al full, posant cada valor a la columna amb el mateix nom
function afegeix(ss, nomFull, llista) {
  if (!llista.length) return 0;
  const full = ss.getSheetByName(nomFull) || ss.insertSheet(nomFull);
  let cap = full.getLastColumn() ? full.getRange(1, 1, 1, full.getLastColumn()).getValues()[0] : [];
  const noves = [];
  for (const fila of llista) for (const k of Object.keys(fila)) if (!cap.includes(k) && !noves.includes(k)) noves.push(k);
  if (noves.length) {
    full.getRange(1, cap.length + 1, 1, noves.length).setValues([noves]).setFontWeight('bold');
    cap = cap.concat(noves);
    full.setFrozenRows(1);
  }
  const valors = llista.map(fila => cap.map(k => (fila[k] === undefined || fila[k] === null ? '' : fila[k])));
  full.getRange(full.getLastRow() + 1, 1, valors.length, cap.length).setValues(valors);
  return valors.length;
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Per comprovar des del navegador que la URL funciona
function doGet() {
  return resposta({ ok: true, missatge: 'El receptor de Repte! funciona.' });
}
